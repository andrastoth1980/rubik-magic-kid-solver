// seedelt véletlen: hiba esetén a SEED környezeti változóval reprodukálható
const SEED = +process.env.SEED || (Date.now() % 1e9); (function () { let a = SEED; Math.random = function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
process.on('exit', c => { if (c) console.log('seed:', SEED); });
const C = require('../js/cube.js'), V = require('../js/vision.js');
const mv = C.ALL_MOVES;
function rnd() { return Math.random(); }
function gauss() { return (rnd() + rnd() + rnd() + rnd() - 2) * 1.7; }
function scramble() { let x = C.solved(); for (let j = 0; j < 40; j++) x = C.applyMove(x, mv[Math.floor(rnd() * mv.length)]); return x; }
// szintetikus beolvasás: laponként saját fény (erősítés + színezet), zaj, néha fényes folt
function scan(state, sigma, cast, glare) {
  const out = [];
  for (let f = 0; f < 6; f++) {
    const gain = 0.75 + rnd() * 0.45, cr = 1 + (rnd() - 0.5) * 2 * cast, cg = 1 + (rnd() - 0.5) * 2 * cast, cb = 1 + (rnd() - 0.5) * 2 * cast;
    for (let i = 0; i < 9; i++) {
      const c = V.NOMINAL[state[f * 9 + i]];
      let p = [c[0] * gain * cr, c[1] * gain * cg, c[2] * gain * cb].map(v => v + gauss() * sigma);
      if (glare && rnd() < 0.04) p = p.map(v => v + 50);
      out.push(p.map(v => Math.max(0, Math.min(255, v))));
    }
  }
  return out;
}
// laptop-kamera: laponként automatikus fehéregyensúly (a lap átlagszínét semlegesre húzza, strength erősséggel)
function awb(samples, strength) {
  const out = samples.map(p => p.slice());
  for (let f = 0; f < 6; f++) {
    const m = [0, 0, 0];
    for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) m[k] += samples[f * 9 + i][k] / 9;
    const g = (m[0] + m[1] + m[2]) / 3;
    for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) out[f * 9 + i][k] = Math.min(255, samples[f * 9 + i][k] * (1 + strength * (g / m[k] - 1)));
  }
  return out;
}
function run(name, sigma, cast, glare, n, minAcc, opts) {
  opts = opts || {};
  let wrong = 0, total = 0, bad = 0;
  for (let t = 0; t < n; t++) {
    let sm; const st = scramble(); sm = scan(st, sigma, cast, glare); if (opts.awb) sm = awb(sm, opts.awb);
    const r = V.classify(sm, { wb: opts.wb });
    let w = 0; for (let i = 0; i < 54; i++) if (r.labels[i] !== st[i]) w++;
    wrong += w; total += 54; if (w) bad++;
  }
  const acc = 1 - wrong / total;
  console.log(`${name}: pontosság ${(acc * 100).toFixed(2)}%, hibás kockák ${bad}/${n}`);
  return acc >= minAcc;
}
let ok = true;
ok &= run('jó fény (zaj 6, szín ±3%)', 6, 0.03, false, 300, 0.999);
ok &= run('közepes (zaj 12, szín ±8%)', 12, 0.08, false, 300, 0.99);
ok &= run('nehéz (zaj 15, szín ±12%, fény)', 15, 0.12, true, 300, 0.95);
// fehéregyensúly-illesztés hatása (laponkénti automatikus fehéregyensúly mellett)
{
  const a = run('AWB 0.8, illesztés nélkül', 8, 0.05, false, 300, 0, { awb: 0.8, wb: false });
  const b = run('AWB 0.8, illesztéssel   ', 8, 0.05, false, 300, 0.97, { awb: 0.8 });
  ok &= b;
}
// automatikus fotózás segédei
{
  const face = [0, 1, 2, 3, 4, 5, 0, 1, 2].map(i => V.NOMINAL[i].slice());
  const noisy = face.map(p => p.map(v => v + (rnd() - 0.5) * 8));
  ok &= V.frameDiff(face, noisy) < 8;
  const moved = face.map(p => p.map(v => 255 - v));
  ok &= V.frameDiff(face, moved) > 100;
  const med = V.medianOf([face, noisy, face]); ok &= V.frameDiff(face, med) < 8;
  const L = V.looksLikeFace(face); ok &= L.face && L.distinct >= 5;
  ok &= !V.looksLikeFace(face.map(() => [20, 20, 25])).face;
  // egyszínű kép (fal, bőrszín, faasztal, kész oldal) nem sül el automatikusan: distinct < 2
  [[185, 185, 185], [170, 130, 100], [120, 120, 125], V.NOMINAL[3]].forEach(c => { const r = V.looksLikeFace(face.map(() => c.slice())); ok &= r.distinct < 2; });
  ok &= V.medianOf([face]).length === 9;
  // tűrő eltérés: egy kiugró cella nem számít, két kiugró már igen
  const one = face.map((p, i) => i === 0 ? p.map(v => 255 - v) : p.slice()), two = face.map((p, i) => i < 2 ? p.map(v => 255 - v) : p.slice());
  ok &= V.frameDiffRobust(face, one) < 10 && V.frameDiffRobust(face, two) > 100;
  // a közép ellenőrzése: minden szín magára illik, a másikra nem; színeltolódás mellett is elfogadja a várt narancsot
  for (let i = 0; i < 6; i++) { ok &= V.centreMatches(V.NOMINAL[i], i).ok; ok &= !V.centreMatches(V.NOMINAL[i], (i + 1) % 6).ok || i === 1 || i === 4; }
  ok &= !V.centreMatches(V.NOMINAL[4], 1, [1, 5, 4, 0, 3]).ok; // piros a narancs helyett: elutasít
  ok &= V.centreMatches([240 * 1.0, 96, 21], 1, [1, 5, 0, 3]).ok;  // meleg fényben pirosas narancs: a piros már be van olvasva (nincs a listában)
  // egyetlen engedélyezett lap: a rossz színt akkor is elutasítja; a jó (kissé eltolt) színt elfogadja
  ok &= !V.centreMatches(V.NOMINAL[2], 3, [3]).ok;
  ok &= !V.centreMatches([30, 90, 200], 3, [3]).ok;
  ok &= V.centreMatches([225, 225, 220], 3, [3]).ok;
  ok &= V.centreMatches([240, 96, 21], 1, [1]).ok;
  console.log('auto-segédek', ok ? 'rendben' : 'HIBA');
}
// rögzített (kézzel javított) matricák: megmaradnak, és a darabszám minden színből 9
{
  let good = 0, n = 40;
  for (let t = 0; t < n; t++) {
    const st = scramble(), sm = scan(st, 8, 0.05, false);
    let a, b; do { a = Math.floor(rnd() * 54); b = Math.floor(rnd() * 54); } while (a % 9 === 4 || b % 9 === 4 || st[a] === st[b]);
    const fixed = {}; fixed[a] = st[b]; fixed[b] = st[a];
    const r = V.classify(sm, { fixed });
    const cnt = [0, 0, 0, 0, 0, 0]; r.labels.forEach(v => cnt[v]++);
    if (r.labels[a] === st[b] && r.labels[b] === st[a] && cnt.every(c => c === 9)) good++;
  }
  console.log(`rögzített matricák: ${good}/${n}`); ok &= good === n;
  // teljesíthetetlen rögzítés (10 egyforma szín): ne omoljon össze, a darabszám maradjon 9
  const st2 = scramble(), f2 = {}; let k2 = 0; for (let i = 0; i < 54 && k2 < 10; i++) if (i % 9 !== 4) { f2[i] = 0; k2++; }
  const r2 = V.classify(scan(st2, 8, 0.05, false), { fixed: f2 }); const c2 = [0, 0, 0, 0, 0, 0]; r2.labels.forEach(v => c2[v]++); ok &= c2.every(c => c === 9);
}
// nominalGuess
let g = 0; for (let i = 0; i < 6; i++) if (V.nominalGuess(V.NOMINAL[i]) === i) g++;
console.log('nominalGuess ' + g + '/6'); ok &= g === 6;
// Hungarian egyszerű
const h = V.hungarian([[4, 1, 3], [2, 0, 5], [3, 2, 2]], 3, 3); console.log('hungarian', h.join(',')); ok &= h.join(',') === '1,0,2';
console.log(ok ? 'vision: rendben' : 'vision: HIBA'); process.exit(ok ? 0 : 1);
