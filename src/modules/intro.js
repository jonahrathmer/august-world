// Module: intro (stub) — must resolve to {mode:'continue'} or {mode:'new', opts:{name,motto,location,climate,colors,seed}}
export async function run(game, { hasSave }) {
  if (hasSave) return { mode: 'continue' };
  return { mode: 'new', opts: { name: 'Free Republic of August', climate: 'tropical', location: 'thailand' } };
}
export async function afterStart(game, choice) {}
