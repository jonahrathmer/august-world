// Cloud worlds: every nation is stored in a shared table so it can be opened from any browser.
//   listWorlds()            -> [{id,name,leader,location,pop,day,updated_at}]  (newest first, hidden ones excluded)
//   loadWorld(id)           -> {meta, data} | null   (data = {state, world, t} like a local save)
//   saveWorld(id, data)     -> true | false          (upsert, gzip-compressed when the browser supports it)
//   patchWorld(id, fields)  -> true | false          (rename / hide)
//   currentWorldId() / setCurrentWorldId(id) / newWorldId()
// Everything fails soft: when the network is down the game keeps running on its local save.
const BASE = 'https://awkznjtlgtxsrslyffoh.supabase.co/rest/v1/august_worlds';
const KEY = 'sb_publishable_ESKi2GpyXJJJroQu6Mfung_ef8hwqEp';
const ID_KEY = 'august-world-id';

const headers = (extra = {}) => ({ apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', ...extra });

async function req(url, opts = {}, ms = 8000) {
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = ac ? setTimeout(() => ac.abort(), ms) : null;
  try {
    const r = await fetch(url, { ...opts, signal: ac?.signal });
    if (!r.ok) throw new Error('cloud ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
    return r;
  } finally { if (t) clearTimeout(t); }
}

export function currentWorldId() { try { return localStorage.getItem(ID_KEY) || null; } catch { return null; } }
export function setCurrentWorldId(id) { try { if (id) localStorage.setItem(ID_KEY, id); else localStorage.removeItem(ID_KEY); } catch {} }
export function newWorldId() {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch {}
  return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

// ---- compression (gzip + base64), with a plain-JSON fallback
async function pack(obj) {
  const json = JSON.stringify(obj);
  try {
    if (typeof CompressionStream === 'undefined') return json;
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
    const buf = new Uint8Array(await new Response(stream).arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return 'gz:' + btoa(bin);
  } catch { return json; }
}
async function unpack(text) {
  if (!text) return null;
  if (!text.startsWith('gz:')) return JSON.parse(text);
  const bin = atob(text.slice(3)); const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}

export async function listWorlds() {
  const r = await req(`${BASE}?select=id,name,leader,location,pop,day,updated_at&hidden=eq.false&order=updated_at.desc&limit=200`, { headers: headers() });
  return r.json();
}

export async function loadWorld(id) {
  if (!id) return null;
  const r = await req(`${BASE}?select=id,name,leader,location,pop,day,updated_at,data&id=eq.${encodeURIComponent(id)}`, { headers: headers() }, 15000);
  const rows = await r.json();
  if (!rows.length || !rows[0].data) return null;
  const { data, ...meta } = rows[0];
  return { meta, data: await unpack(data) };
}

let inflight = null;
export async function saveWorld(id, data) {
  if (!id || !data?.state) return false;
  if (inflight) return inflight; // one upload at a time; the next autosave carries newer state
  inflight = (async () => {
    try {
      const s = data.state;
      const row = {
        id, name: String(s.nation?.name || 'Free Republic of August').slice(0, 80), leader: String(s.nation?.leader || 'August').slice(0, 40),
        location: String(s.nation?.location || '').slice(0, 40), pop: Math.round(s.stats?.pop || 0), day: Math.round(s.day || 0),
        data: await pack(data), hidden: false,
      };
      await req(`${BASE}?on_conflict=id`, { method: 'POST', headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(row) }, 20000);
      return true;
    } catch (e) { console.warn('[cloud] save failed', e); return false; }
    finally { inflight = null; }
  })();
  return inflight;
}

export async function patchWorld(id, fields) {
  try {
    await req(`${BASE}?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: headers({ Prefer: 'return=minimal' }), body: JSON.stringify(fields) });
    return true;
  } catch (e) { console.warn('[cloud] patch failed', e); return false; }
}
