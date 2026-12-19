const C = require('../js/cube.js'), V = require('../js/vision.js'), F = require('../js/fix.js');
const mv = C.ALL_MOVES; let ok = true;
function scramble() { let x = C.solved(); for (let j = 0; j < 40; j++) x = C.applyMove(x, mv[Math.floor(Math.random() * mv.length)]); return x; }
function ri(n) { return Math.floor(Math.random() * n); }
// 1) elforgatott lapok (1-2 lap) -> javítás
let good = 0, none = 0, wrong = 0, T = 60, tms = 0;
for (let t = 0; t < T; t++) {
  const st = scramble(); let x = st.slice(); const nf = 1 + ri(2), used = {};
  for (let q = 0; q < nf; q++) { let f; do { f = ri(6); } while (used[f]); used[f] = 1; const k = 1 + ri(3); for (let j = 0; j < k; j++) { const y = x.slice(); for (let i = 0; i < 9; i++) y[f * 9 + i] = x[f * 9 + F.ROT[i]]; x = y; } }
  if (C.validate(x).ok) { good++; continue; } // ritka: a forgatás érvényes maradt (pl. szimmetrikus lap)
  const t0 = Date.now(), r = F.suggest(x, x.map(() => 10)); tms = Math.max(tms, Date.now() - t0);
  if (!r) none++; else if (r.state.join('') === st.join('')) good++; else wrong++;
}
console.log(`forgatás: jó ${good}/${T}, nincs javaslat ${none}, téves ${wrong}, leglassabb ${tms} ms`); ok &= wrong === 0 && good >= T * 0.9;
// 2) tükrözött lapok
{
  let g = 0, n2 = 20;
  for (let t = 0; t < n2; t++) { const st = scramble(); let x = st.slice(); for (let f = 0; f < 6; f++) for (let i = 0; i < 9; i++) x[f * 9 + i] = st[f * 9 + F.MIR[i]];
    const r = F.suggest(x, x.map(() => 10)); if (r && r.state.join('') === st.join('')) g++; }
  console.log(`tükrözés: jó ${g}/${n2}`); ok &= g >= n2 * 0.9;
}
// 3) matricacsere: egy pár felcserélve, a két bizonytalan matrica a legkisebb margójú
{
  let g = 0, w = 0, n3 = 60;
  for (let t = 0; t < n3; t++) {
    const st = scramble(); const x = st.slice(); const margin = st.map(() => 30);
    let a, b; do { a = ri(54); b = ri(54); } while (a % 9 === 4 || b % 9 === 4 || st[a] === st[b]);
    x[a] = st[b]; x[b] = st[a]; margin[a] = 1; margin[b] = 2;
    if (C.validate(x).ok) { g++; continue; }
    const r = F.suggest(x, margin);
    if (r && r.state.join('') === st.join('')) g++; else if (r) w++;
  }
  console.log(`csere: jó ${g}/${n3}, téves ${w}`); ok &= w === 0 && g >= n3 * 0.9;
}
// 4) érvényes állásra nincs javaslat; hibás darabszámra nincs
{ const st = scramble(); ok &= F.suggest(st, st.map(() => 5)) === null; const y = st.slice(); y[0] = y[0] === 0 ? 1 : 0; ok &= F.suggest(y, y.map(() => 5)) === null; }
// 5) validate: bad és counts
{ const st = scramble(); const y = st.slice(); const a = 0, b = 1; if (y[a] !== y[b]) { y[a] = st[b]; y[b] = st[a]; } const v = C.validate(y);
  if (!v.ok && v.code === 'piece') { console.log('bad:', v.bad.length > 0 && v.bad.every(i => i >= 0 && i < 54)); ok &= v.bad.length > 0; }
  const z = st.slice(); z[0] = (z[0] + 1) % 6; const vz = C.validate(z); ok &= vz.code === 'count' && Array.isArray(vz.counts); }
console.log(ok ? 'fix: rendben' : 'fix: HIBA'); process.exit(ok ? 0 : 1);
