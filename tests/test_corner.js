// seedelt véletlen: hiba esetén a SEED környezeti változóval reprodukálható
const SEED = +process.env.SEED || (Date.now() % 1e9); (function () { let a = SEED; Math.random = function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
process.on('exit', c => { if (c) console.log('seed:', SEED); });
const C = require('../js/cube.js'), V = require('../js/vision.js'), R = require('../js/free.js'), K = require('../js/corner.js');
const mv = C.ALL_MOVES; let ok = true;
function rnd() { return Math.random(); }
function scramble() { let x = C.solved(); for (let j = 0; j < 40; j++) x = C.applyMove(x, mv[Math.floor(rnd() * mv.length)]); return x; }
// geometria: a keretek jobbsodrásúak, a pontok a saját négyszögükön belül vannak
{ const g = K.geometry(240, 240, 170);
  g.faces.forEach(f => { ok &= (f.u[0] * f.v[1] - f.u[1] * f.v[0]) > 0; ok &= f.pts.length === 9; });
  console.log('geometria rendben'); }

/* Független szimuláció: a kocka egy sarokból nézve (izometrikus vetítés), pixelenként visszafelé leképezve.
   Nézeti tér: x jobbra, y fel, z a néző felé; a legközelebbi csúcs (1,1,1). rot: a kocka elforgatása a nézeti térbe (v -> rot(v)). */
function render(state, rot, W, H, cx, cy, L, tint, noise) {
  const data = new Uint8ClampedArray(W * H * 4), c30 = K.C30, s30 = K.S30;
  const D = [0, L], UL = [-c30 * L, -s30 * L], UR = [c30 * L, -s30 * L];
  // látható lapok: normál (nézeti térben), 3D élirányok az (1,1,1) csúcsból, képernyő-élvektorok
  const faces = [
    { n: [0, 0, 1], dA: [0, -1, 0], dB: [-1, 0, 0], a: D, b: UL },   // elülső (bal lent)
    { n: [1, 0, 0], dA: [0, -1, 0], dB: [0, 0, -1], a: D, b: UR },   // jobb
    { n: [0, 1, 0], dA: [-1, 0, 0], dB: [0, 0, -1], a: UL, b: UR }   // felső
  ];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let col = [43, 43, 48]; const px = x - cx, py = y - cy;
    for (const f of faces) {
      const det = f.a[0] * f.b[1] - f.a[1] * f.b[0], s = (px * f.b[1] - py * f.b[0]) / det, t = (f.a[0] * py - f.a[1] * px) / det;
      if (s < 0 || s > 1 || t < 0 || t > 1) continue;
      const ka = Math.min(2, Math.floor(3 * s)), kb = Math.min(2, Math.floor(3 * t));
      // a cella középpontja nézeti térben egész koordinátákban (-1,0,1), a normál tengelyen ±1
      const cell = [0, 0, 0];
      for (let ax = 0; ax < 3; ax++) {
        if (f.n[ax]) cell[ax] = 1;
        else { const d = f.dA[ax] ? f.dA[ax] : (f.dB[ax] ? f.dB[ax] : 0); const k = f.dA[ax] ? ka : kb; cell[ax] = 1 + d * k; } // 1, 0, -1 az él irányában
      }
      const cubePos = rot(cell), cubeN = rot(f.n), idx = C.find(cubePos.map(Math.round), cubeN.map(Math.round));
      col = V.NOMINAL[state[idx]].map((v, k) => v * tint[k] + (rnd() - 0.5) * noise);
      break;
    }
    const o = (y * W + x) * 4; data[o] = col[0]; data[o + 1] = col[1]; data[o + 2] = col[2]; data[o + 3] = 255;
  }
  return data;
}
const ID = v => v.slice();
const n = [1, -1, 0].map(q => q / Math.SQRT2);
const R180 = v => { const d = n[0] * v[0] + n[1] * v[1] + n[2] * v[2]; return v.map((q, i) => 2 * d * n[i] - q); }; // 180° a (1,-1,0) tengely körül: a (-1,-1,-1) csúcsot a nézőhöz hozza
function run(name, trials, dxy, dscale, noise) {
  let exact = 0, wrongValid = 0, fixme = 0, fail = 0;
  for (let t = 0; t < trials; t++) {
    const st = scramble(), W = 480, H = 480, L = 0.36 * 480, cx = 240, cy = 240;
    const faces = [];
    [ID, R180].forEach(rot => {
      const tint = [0.9 + rnd() * 0.2, 0.9 + rnd() * 0.2, 0.9 + rnd() * 0.2];
      const img = render(st, rot, W, H, cx + (rnd() - 0.5) * 2 * dxy * 0, cy, L, tint, noise); // a kép középen áll; a SABLON tér el (alább)
      const geo = K.geometry(cx + (rnd() - 0.5) * 2 * dxy, cy + (rnd() - 0.5) * 2 * dxy, L * (1 + (rnd() - 0.5) * 2 * dscale), { d: Infinity }); // az izometrikus kép ortografikus sablonnal
      K.sample(img, W, H, geo).forEach(f => faces.push(f));
    });
    for (let i = 5; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [faces[i], faces[j]] = [faces[j], faces[i]]; }
    const r = R.solveFaces(faces);
    if (!r.ok) fail++; else if (r.status === 'valid') { if (r.state.join('') === st.join('')) exact++; else wrongValid++; } else { fixme++; if (r.state.join('') === st.join('')) exact++; }
  }
  console.log(`${name}: pontos ${exact}/${trials}, téves érvényes ${wrongValid}, javítandó ${fixme}, elutasítva ${fail}`);
  return wrongValid === 0 && exact >= trials * 0.8;
}
ok &= run('pontos sablon', 12, 0, 0, 6);
ok &= run('kisebb eltérés (±5 px, ±4% méret)', 12, 5, 0.04, 8);
ok &= run('nagyobb eltérés (±10 px, ±8% méret)', 12, 10, 0.08, 8);
console.log(ok ? 'corner: rendben' : 'corner: HIBA'); process.exit(ok ? 0 : 1);
