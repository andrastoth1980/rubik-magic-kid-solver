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
  console.log('auto-segédek', ok ? 'rendben' : 'HIBA');
}
// nominalGuess
let g = 0; for (let i = 0; i < 6; i++) if (V.nominalGuess(V.NOMINAL[i]) === i) g++;
console.log('nominalGuess ' + g + '/6'); ok &= g === 6;
// Hungarian egyszerű
const h = V.hungarian([[4, 1, 3], [2, 0, 5], [3, 2, 2]], 3, 3); console.log('hungarian', h.join(',')); ok &= h.join(',') === '1,0,2';
console.log(ok ? 'vision: rendben' : 'vision: HIBA'); process.exit(ok ? 0 : 1);
