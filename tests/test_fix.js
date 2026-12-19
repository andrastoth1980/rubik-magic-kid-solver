// seedelt véletlen: hiba esetén a SEED környezeti változóval reprodukálható
const SEED = +process.env.SEED || (Date.now() % 1e9); (function () { let a = SEED; Math.random = function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
process.on('exit', c => { if (c) console.log('seed:', SEED); });
const C = require('../js/cube.js'), V = require('../js/vision.js'), F = require('../js/fix.js');
const mv = C.ALL_MOVES; let ok = true;
function scramble() { let x = C.solved(); for (let j = 0; j < 40; j++) x = C.applyMove(x, mv[Math.floor(Math.random() * mv.length)]); return x; }
function ri(n) { return Math.floor(Math.random() * n); }
// 1) elforgatott lapok (1-2 lap) -> javítás
let good = 0, none = 0, wrong = 0, T = 60, tms = 0, stillValid = 0;
for (let t = 0; t < T; t++) {
  const st = scramble(); let x = st.slice(); const nf = 1 + ri(2), used = {};
  for (let q = 0; q < nf; q++) { let f; do { f = ri(6); } while (used[f]); used[f] = 1; const k = 1 + ri(3); for (let j = 0; j < k; j++) { const y = x.slice(); for (let i = 0; i < 9; i++) y[f * 9 + i] = x[f * 9 + F.ROT[i]]; x = y; } }
  if (C.validate(x).ok) { stillValid++; continue; } // ritka: a forgatás érvényes maradt (pl. szimmetrikus lap), ez nem javítás
  const t0 = Date.now(), r = F.suggest(x, x.map(() => 10)); tms = Math.max(tms, Date.now() - t0);
  if (!r) none++; else if (r.state.join('') === st.join('')) good++; else wrong++;
}
console.log(`forgatás: jó ${good}/${T} (érvényes maradt ${stillValid}), nincs javaslat ${none}, téves ${wrong}, leglassabb ${tms} ms`); ok &= wrong === 0 && good >= (T - stillValid) * 0.9;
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
// 5) validate: bad (mindkét ütköző darab) és counts
{
  let tested = 0, bothOk = 0;
  for (let t = 0; t < 200 && tested < 40; t++) {
    const st = scramble(), y = st.slice(); let a, b; do { a = ri(54); b = ri(54); } while (a % 9 === 4 || b % 9 === 4 || st[a] === st[b]);
    y[a] = st[b]; y[b] = st[a]; const v = C.validate(y);
    if (v.ok || v.code !== 'piece') continue;
    tested++; ok &= Array.isArray(v.bad) && v.bad.length > 0 && v.bad.every(i => i >= 0 && i < 54);
    if (v.bad.indexOf(a) >= 0 && v.bad.indexOf(b) >= 0) bothOk++;
  }
  console.log(`bad: ${tested} eset, a két érintett matrica mindkettő jelölve ${bothOk}`); ok &= tested >= 20 && bothOk >= tested * 0.7;
  const st = scramble(), z = st.slice(); z[0] = (z[0] + 1) % 6; const vz = C.validate(z); ok &= vz.code === 'count' && Array.isArray(vz.counts);
}
// 6) 3-as körcsere és két külön csere
{
  let g3 = 0, n3 = 0, g22 = 0, n22 = 0, w3 = 0, w22 = 0;
  for (let t = 0; t < 150 && n3 < 25; t++) {
    const st = scramble(), x = st.slice(), margin = st.map(() => 30); const ids = []; while (ids.length < 3) { const i = ri(54); if (i % 9 !== 4 && ids.indexOf(i) < 0) ids.push(i); }
    if (new Set(ids.map(i => st[i])).size < 3) continue;
    x[ids[0]] = st[ids[1]]; x[ids[1]] = st[ids[2]]; x[ids[2]] = st[ids[0]]; ids.forEach((i, k) => margin[i] = 1 + k);
    if (C.validate(x).ok) continue; n3++;
    const r = F.suggest(x, margin); if (r && r.state.join('') === st.join('')) g3++; else if (r) w3++;
  }
  for (let t = 0; t < 150 && n22 < 15; t++) {
    const st = scramble(), x = st.slice(), margin = st.map(() => 30); const ids = []; while (ids.length < 4) { const i = ri(54); if (i % 9 !== 4 && ids.indexOf(i) < 0) ids.push(i); }
    if (st[ids[0]] === st[ids[1]] || st[ids[2]] === st[ids[3]]) continue;
    x[ids[0]] = st[ids[1]]; x[ids[1]] = st[ids[0]]; x[ids[2]] = st[ids[3]]; x[ids[3]] = st[ids[2]]; ids.forEach((i, k) => margin[i] = 1 + k);
    if (C.validate(x).ok) continue; n22++;
    const r = F.suggest(x, margin); if (r && r.state.join('') === st.join('')) g22++; else if (r) w22++;
  }
  console.log(`3-as körcsere: jó ${g3}/${n3} (téves ${w3}), két csere: jó ${g22}/${n22} (téves ${w22})`);
  // ritka, hogy egy érvényes, de más csere nyer; ez csak javaslat, de ne legyen gyakori
  ok &= n3 >= 10 && g3 >= n3 * 0.5 && w3 <= Math.max(1, n3 * 0.1) && g22 >= n22 * 0.4 && w22 <= Math.max(2, n22 * 0.2);
}
// 7) kézzel javított (99) matricákhoz nem nyúl; kétértelmű esetben nincs javaslat
{
  const st = scramble(), x = st.slice(); let a, b; do { a = ri(54); b = ri(54); } while (a % 9 === 4 || b % 9 === 4 || st[a] === st[b]);
  x[a] = st[b]; x[b] = st[a]; const margin = st.map(() => 99);
  if (!C.validate(x).ok) ok &= F.suggest(x, margin) === null;
  const flat = st.map(() => 10); const r = F.suggest(x, flat); // minden margó egyforma: ha több jelölt is jó, nincs javaslat; ha egyetlen, az az eredeti
  if (r) ok &= r.state.join('') === st.join('') || r.alternatives === 1;
}
// 8) a rot javaslat perm-je a mintákra is alkalmazható: új[i] = régi[perm[i]]
{
  const st = scramble(); let x = st.slice(); for (let i = 0; i < 9; i++) x[2 * 9 + i] = st[2 * 9 + F.ROT[i]];
  if (!C.validate(x).ok) { const r = F.suggest(x, x.map(() => 10)); ok &= !!r && r.kind === 'rot' && !r.mirror && r.perm.map(j => x[j]).join('') === r.state.join('') && r.state.join('') === st.join(''); }
}
console.log(ok ? 'fix: rendben' : 'fix: HIBA'); process.exit(ok ? 0 : 1);
