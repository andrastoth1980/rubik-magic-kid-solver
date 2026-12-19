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
function run(name, sigma, cast, glare, n, minAcc) {
  let wrong = 0, total = 0, bad = 0;
  for (let t = 0; t < n; t++) {
    const st = scramble(), r = V.classify(scan(st, sigma, cast, glare));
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
// nominalGuess
let g = 0; for (let i = 0; i < 6; i++) if (V.nominalGuess(V.NOMINAL[i]) === i) g++;
console.log('nominalGuess ' + g + '/6'); ok &= g === 6;
// Hungarian egyszerű
const h = V.hungarian([[4, 1, 3], [2, 0, 5], [3, 2, 2]], 3, 3); console.log('hungarian', h.join(',')); ok &= h.join(',') === '1,0,2';
console.log(ok ? 'vision: rendben' : 'vision: HIBA'); process.exit(ok ? 0 : 1);
