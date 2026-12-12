// Cult of August — DOM side: beat cards, the coin popup, floating banknotes, gold confetti, the
// Hall of August gallery, the national-anthem karaoke (with a tiny procedural melody) and the postcard maker.
import { POSTERS, posterURL, coinURL, noteURL, stampCanvas, URL_HEAD, URL_BODY, SERIF, SANS, artReady, onArtReady } from './art.js';
import { ANTHEM, RANKS } from './content.js';
import './cult.css';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const stripTags = (s) => String(s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

export class CultUI {
  constructor(game, cult) {
    this.game = game; this.cult = cult;
    this.layer = document.createElement('div'); this.layer.className = 'cult-layer';
    (document.getElementById('ui') || document.body).appendChild(this.layer);
    this.bubbleLayer = document.createElement('div'); this.bubbleLayer.className = 'cult-bubbles';
    this.layer.appendChild(this.bubbleLayer);
    this.cards = document.createElement('div'); this.cards.className = 'cult-cards';
    this.layer.appendChild(this.cards);
  }

  // ---------------------------------------------------------------- beat card
  card({ icon = '🙇', title = 'The Cult of August', msg, buttons = [], big = false, life = 13 }) {
    const el = document.createElement('div');
    el.className = 'cult-card' + (big ? ' big' : '');
    el.innerHTML = `
      <button class="cx" title="Dismiss">✕</button>
      <div class="cc-face"><img src="${URL_HEAD}" alt="August"/><span class="cc-ico">${icon}</span></div>
      <div class="cc-body">
        <small>${esc(title)}</small>
        <p>${msg}</p>
        ${buttons.length ? `<div class="cc-btns">${buttons.map((b, i) => `<button class="btn ${i === 0 ? 'gold' : ''}" data-i="${i}">${b.label}</button>`).join('')}</div>` : ''}
      </div>
      <i class="cc-timer" style="animation-duration:${life}s"></i>`;
    const close = () => { if (!el.isConnected) return; el.classList.add('out'); setTimeout(() => el.remove(), 500); };
    el.querySelector('.cx').onclick = (e) => { e.stopPropagation(); close(); };
    el.querySelectorAll('.cc-btns button').forEach(b => { b.onclick = (e) => { e.stopPropagation(); this.game.emit('sfx', 'click'); try { buttons[+b.dataset.i].onClick?.(); } catch (err) { console.error(err); } close(); }; });
    let hover = false, left = life;
    el.onmouseenter = () => { hover = true; el.classList.add('hold'); }; el.onmouseleave = () => { hover = false; el.classList.remove('hold'); };
    const iv = setInterval(() => { if (!el.isConnected) { clearInterval(iv); return; } if (!hover && !this.game.paused) left -= 0.25; if (left <= 0) { clearInterval(iv); close(); } }, 250);
    this.cards.prepend(el);
    while (this.cards.children.length > 2) this.cards.lastChild.remove();
    return { el, close };
  }

  // ---------------------------------------------------------------- coin popup
  coinPopup() {
    const show = () => {
      const el = document.createElement('div'); el.className = 'cult-coinpop';
      el.innerHTML = `<div class="coin3d"><img class="front" src="${coinURL()}"/><div class="back">₳</div></div>
        <div class="cap"><b>The August Coin</b><span>Now 100% more August. Legal tender in your heart.</span></div>`;
      this.layer.appendChild(el);
      el.onclick = () => el.remove();
      setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 700); }, 6200);
    };
    if (artReady()) show(); else onArtReady(show);
  }
  coinIcon() {
    const ico = document.querySelector('#tb-money-wrap .ico');
    if (!ico || ico.dataset.cult) return;
    const set = () => { ico.dataset.cult = '1'; ico.innerHTML = `<img class="cult-coin-ico" src="${coinURL()}" alt="₳"/>`; };
    if (artReady()) set(); else onArtReady(set);
  }

  // ---------------------------------------------------------------- banknotes floating from the treasury
  banknotes(n = 4) {
    const src = document.querySelector('#tb-money-wrap'); if (!src) return;
    const r = src.getBoundingClientRect(); const url = noteURL();
    for (let k = 0; k < n; k++) {
      const im = document.createElement('img'); im.className = 'cult-note'; im.src = url;
      im.style.left = (r.left + r.width * 0.3 + Math.random() * r.width * 0.5) + 'px'; im.style.top = (r.bottom - 6) + 'px';
      im.style.setProperty('--dx', ((Math.random() - 0.5) * 140).toFixed(0) + 'px');
      im.style.setProperty('--rot', ((Math.random() - 0.5) * 70).toFixed(0) + 'deg');
      im.style.animationDelay = (k * 0.18) + 's';
      this.layer.appendChild(im);
      setTimeout(() => im.remove(), 3200 + k * 200);
    }
  }

  // ---------------------------------------------------------------- gold confetti burst (DOM, cheap)
  confetti(n = 70) {
    const box = document.createElement('div'); box.className = 'cult-confetti';
    const cols = ['#ffd34d', '#e8b931', '#fff3b0', '#ff3d7f', '#ffffff'];
    let h = '';
    for (let k = 0; k < n; k++) {
      const left = Math.random() * 100, d = 2.6 + Math.random() * 2.4, dl = Math.random() * 1.2, s = 6 + Math.random() * 8;
      h += `<i style="left:${left.toFixed(1)}%;width:${s.toFixed(0)}px;height:${(s * 0.45).toFixed(0)}px;background:${cols[k % cols.length]};animation-duration:${d.toFixed(2)}s;animation-delay:${dl.toFixed(2)}s;--sx:${((Math.random() - 0.5) * 200).toFixed(0)}px"></i>`;
    }
    box.innerHTML = h; this.layer.appendChild(box);
    setTimeout(() => box.remove(), 6500);
  }

  // ---------------------------------------------------------------- Hall of August
  openHall() {
    const g = this.game, c = this.cult;
    const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    const A = Math.round(c.level());
    const rank = RANKS.slice().reverse().find(r => A >= r.at) || RANKS[0];
    const st = c.stats();
    const el = document.createElement('div'); el.className = 'cult-hall';
    const posters = POSTERS.map((p, i) => `<figure data-i="${i}"><img src="${posterURL(i)}" alt=""/><figcaption>${esc(p.title)}</figcaption></figure>`).join('');
    const log = (c.m.log || []).slice().reverse().map(l => `<li><span>${l.icon || '🙇'}</span><div><b>${esc(l.date || '')}</b> ${esc(l.text)}</div></li>`).join('') || '<li><span>🙂</span><div>The cult is just getting started. Give it a minute.</div></li>';
    el.innerHTML = `
      <div class="ch-hero">
        <img class="ch-body" src="${URL_BODY}" alt=""/>
        <div class="ch-txt">
          <small>THE OFFICIAL</small><h1>Hall of August</h1>
          <div class="ch-meter"><div class="ch-lbl"><span>Augustism</span><b>${A}%</b></div><div class="ch-bar"><i style="width:${Math.min(100, A)}%"></i></div></div>
          <div class="ch-rank"><b>${esc(rank.name)}</b> — ${esc(rank.desc)}</div>
          <div class="ch-stats">
            <span>📢 ${pl(st.billboards, 'billboard')}</span><span>🎌 ${pl(st.banners, 'banner')}</span><span>🗿 ${pl(st.busts, 'bust')}</span><span>🎈 ${pl(st.blimps, 'blimp')}</span><span>🍔 ${st.burgers} McAugust’s</span>
          </div>
        </div>
      </div>
      <div class="ch-actions">
        <button class="btn gold" data-a="postcard">📸 Make a postcard</button>
        <button class="btn" data-a="anthem">🎤 Sing the anthem</button>
        <button class="btn" data-a="coin">🪙 Admire the coin</button>
        <button class="btn" data-a="build">🙇 Build worship stuff</button>
      </div>
      <h3>Propaganda Gallery <small>(${POSTERS.length} masterpieces, all of the same guy)</small></h3>
      <div class="ch-gallery">${posters}</div>
      <h3>Chronicle of Glory</h3>
      <ul class="ch-log">${log}</ul>`;
    const m = g.ui.openModal({ title: '🖼️ Hall of August', el, width: 860, kind: 'cult-hall' });
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const a = b.dataset.a; g.emit('sfx', 'click');
      if (a === 'postcard') this.postcard();
      else if (a === 'anthem') { g.ui.closeModal(); setTimeout(() => this.openAnthem(), 60); }
      else if (a === 'coin') { g.ui.closeModal(); this.coinPopup(); }
      else if (a === 'build') { g.ui.closeModal(); this.cult.openBuildMenu(); }
    });
    el.querySelectorAll('figure').forEach(f => f.onclick = () => {
      const i = +f.dataset.i; const big = document.createElement('div'); big.className = 'cult-zoom';
      big.innerHTML = `<img src="${posterURL(i)}"/><p>${esc(POSTERS[i].title)}</p>`; big.onclick = () => big.remove();
      el.appendChild(big);
    });
    return m;
  }

  // ---------------------------------------------------------------- anthem karaoke
  openAnthem() {
    const g = this.game;
    const el = document.createElement('div'); el.className = 'cult-anthem';
    let html = `<div class="an-head"><img src="${URL_HEAD}"/><div><h2>${esc(ANTHEM.title)}</h2><small>${esc(ANTHEM.sub)}</small></div></div><div class="an-lyrics">`;
    let wi = 0;
    for (const v of ANTHEM.verses) {
      html += `<div class="an-verse ${v.chorus ? 'chorus' : ''}"><em>${esc(v.tag)}</em>`;
      for (const line of v.lines) html += `<div class="an-line">${line.split(' ').map(w => `<span data-w="${wi++}">${esc(w)}</span>`).join(' ')}</div>`;
      html += '</div>';
    }
    html += `</div><div class="an-ball"><img src="${URL_HEAD}"/></div>
      <div class="an-foot"><button class="btn gold" data-a="again">🔁 Again! (from the top)</button><button class="btn" data-a="skip">Skip (technically treason, but legal here)</button></div>`;
    el.innerHTML = html;
    const words = [...el.querySelectorAll('[data-w]')];
    const ball = el.querySelector('.an-ball');
    const lyr = el.querySelector('.an-lyrics');
    let i = -1, timer = null, music = null;
    const stop = () => { clearTimeout(timer); timer = null; try { music?.stop(); } catch { /* ignore */ } music = null; };
    const step = () => {
      if (i >= 0 && words[i]) { words[i].classList.remove('on'); words[i].classList.add('done'); }
      i++;
      if (i >= words.length) { ball.style.opacity = 0; finale(); return; }
      const w = words[i]; w.classList.add('on');
      const r = w.getBoundingClientRect(), R = el.getBoundingClientRect();
      ball.style.opacity = 1;
      ball.style.transform = `translate(${(r.left - R.left + r.width / 2 - 14).toFixed(0)}px, ${(r.top - R.top - 30).toFixed(0)}px)`;
      ball.classList.remove('hop'); void ball.offsetWidth; ball.classList.add('hop');
      // keep the current line in view
      const lr = w.parentElement.getBoundingClientRect(), Lr = lyr.getBoundingClientRect();
      if (lr.bottom > Lr.bottom - 10 || lr.top < Lr.top) lyr.scrollTop += lr.top - Lr.top - 60;
      const chorus = w.closest('.chorus');
      music?.note(i, !!chorus, w.textContent);
      timer = setTimeout(step, (chorus ? 430 : 520) + (/[,.!?]$/.test(w.textContent) ? 260 : 0));
    };
    const finale = () => {
      g.emit('sfx', 'fanfare'); this.confetti(90);
      g.emit('fx', { type: 'fireworks' });
      this.cult.onAnthemSung();
    };
    const start = () => { stop(); words.forEach(w => w.classList.remove('on', 'done')); i = -1; lyr.scrollTop = 0; music = this.melody(); timer = setTimeout(step, 700); };
    const m = g.ui.openModal({ title: '🎤 National Anthem — Karaoke Edition', el, width: 640, kind: 'cult-anthem', onClose: stop });
    el.querySelector('[data-a="again"]').onclick = () => { g.emit('sfx', 'click'); start(); };
    el.querySelector('[data-a="skip"]').onclick = () => { g.emit('sfx', 'click'); stop(); g.ui.closeModal(); };
    start();
    return m;
  }

  // a tiny procedural anthem melody (WebAudio, respects the audio module's mute/volume)
  melody() {
    try {
      const st = this.game.audio?.settings; if (st && (st.muted || st.music <= 0.01)) return null;
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      const ctx = this._ac || (this._ac = new AC());
      if (ctx.state === 'suspended') ctx.resume();
      const vol = (st ? st.music : 0.6) * 0.16;
      const out = ctx.createGain(); out.gain.value = vol; out.connect(ctx.destination);
      // G major hymn contour, chorus a fourth higher & brassier
      const verse = [67, 71, 74, 72, 71, 69, 67, 69, 71, 72, 74, 76, 74, 72, 71, 69];
      const chorus = [74, 74, 79, 78, 76, 74, 76, 78, 79, 81, 79, 76, 74, 76, 78, 79];
      const bass = [43, 47, 50, 48];
      const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
      const play = (n, dur, type, g0) => {
        const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = type; o.frequency.value = hz(n);
        const t = ctx.currentTime; gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g0, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        o.connect(gn); gn.connect(out); o.start(t); o.stop(t + dur + 0.05);
      };
      return {
        note: (i, ch, word) => {
          const seq = ch ? chorus : verse; const n = seq[i % seq.length];
          play(n, 0.42, ch ? 'square' : 'triangle', ch ? 0.32 : 0.6);
          if (i % 2 === 0) play(bass[(i >> 2) % 4], 0.8, 'sine', 0.5);
          if (ch && /AU-GUST/.test(word)) play(n + 7, 0.5, 'sawtooth', 0.18);
        },
        stop: () => { try { out.gain.setTargetAtTime(0, ctx.currentTime, 0.05); setTimeout(() => out.disconnect(), 400); } catch { /* ignore */ } },
      };
    } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- postcard
  postcard() {
    const g = this.game, gfx = g.gfx;
    let shot = null;
    try {
      if (gfx.composer) gfx.composer.render(0); else gfx.renderer.render(gfx.scene, gfx.camera);
      shot = gfx.renderer.domElement.toDataURL('image/jpeg', 0.92);
    } catch (e) { console.warn('postcard capture failed', e); }
    if (!shot) { g.notify('The camera is shy today. Try again!', 'bad'); return; }
    const im = new Image();
    im.onload = () => {
      const W = 1500, H = 1000, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      // card
      x.fillStyle = '#f6efdc'; x.fillRect(0, 0, W, H);
      x.strokeStyle = '#d9c9a0'; x.lineWidth = 2; x.strokeRect(14, 14, W - 28, H - 28);
      // photo (cover)
      const PX = 50, PY = 50, PWd = W - 100, PHt = 700;
      const s = Math.max(PWd / im.width, PHt / im.height);
      x.save(); x.beginPath(); x.rect(PX, PY, PWd, PHt); x.clip();
      x.drawImage(im, PX + (PWd - im.width * s) / 2, PY + (PHt - im.height * s) / 2, im.width * s, im.height * s);
      // warm vintage grade
      x.fillStyle = 'rgba(255,190,90,0.10)'; x.fillRect(PX, PY, PWd, PHt);
      const vg = x.createRadialGradient(W / 2, PY + PHt / 2, PHt * 0.3, W / 2, PY + PHt / 2, PWd * 0.65); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(40,20,0,0.35)');
      x.fillStyle = vg; x.fillRect(PX, PY, PWd, PHt);
      x.restore();
      // big retro title over the photo
      const nation = (g.state.nation && g.state.nation.name) || 'the August Republic';
      x.save(); x.translate(PX + 40, PY + PHt - 60); x.rotate(-0.04);
      x.font = `italic 700 44px ${SERIF}`; x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 12; x.fillText('Greetings from', 6, -96);
      let fs = 104; x.font = `900 ${fs}px ${SERIF}`; while (x.measureText(nation).width > PWd - 330 && fs > 40) { fs -= 4; x.font = `900 ${fs}px ${SERIF}`; }
      x.lineWidth = 14; x.strokeStyle = '#7a1010'; x.lineJoin = 'round'; x.strokeText(nation, 0, 0);
      const gr = x.createLinearGradient(0, -fs, 0, 0); gr.addColorStop(0, '#fff6c8'); gr.addColorStop(1, '#e8b931'); x.fillStyle = gr; x.fillText(nation, 0, 0);
      x.restore();
      // stamp + postmark
      const stp = stampCanvas();
      x.save(); x.translate(W - 230, 80); x.rotate(0.06); x.shadowColor = 'rgba(0,0,0,0.3)'; x.shadowBlur = 8; x.drawImage(stp, 0, 0, 150, 180); x.restore();
      x.save(); x.translate(W - 250, 210); x.rotate(-0.25); x.strokeStyle = 'rgba(60,40,120,0.7)'; x.lineWidth = 3;
      x.beginPath(); x.arc(0, 0, 62, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, 48, 0, 7); x.stroke();
      x.font = `800 13px ${SANS}`; x.fillStyle = 'rgba(60,40,120,0.8)'; x.textAlign = 'center'; x.fillText('TAX FREE', 0, -8); x.fillText(g.date?.label || '', 0, 12);
      for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(70, -24 + k * 16); x.bezierCurveTo(110, -34 + k * 16, 150, -14 + k * 16, 200, -24 + k * 16); x.stroke(); }
      x.restore();
      // message
      x.fillStyle = '#3a2a14'; x.font = `italic 500 30px ${SERIF}`;
      x.fillText('Wish you were here! No taxes, no visas, no forms.', 60, 810);
      x.fillText('The weather is great and everyone has my face on their roof.', 60, 856);
      x.font = `italic 700 34px ${SERIF}`; x.fillText('— August ♥', 60, 918);
      x.strokeStyle = '#cdb98a'; x.lineWidth = 2; x.beginPath(); x.moveTo(1000, 790); x.lineTo(1000, 950); x.stroke();
      for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(1040, 840 + k * 40); x.lineTo(1440, 840 + k * 40); x.stroke(); }
      x.font = `600 22px ${SANS}`; x.fillStyle = '#7a6a4a'; x.fillText('To: Denmark (with love, and zero VAT)', 1040, 830);
      const url = c.toDataURL('image/jpeg', 0.9);
      const el = document.createElement('div'); el.className = 'cult-postcard';
      el.innerHTML = `<img src="${url}"/><div class="pc-btns"><a class="btn gold" download="greetings-from-august.jpg" href="${url}">⬇️ Download postcard</a><span class="hint">Send it to the Danish tax authority. They’ll love it.</span></div>`;
      g.ui.openModal({ title: '📸 Postcard from the Republic', el, width: 820, kind: 'cult-postcard' });
      g.emit('sfx', 'cash');
    };
    im.src = shot;
  }
}
