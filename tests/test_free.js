// seedelt véletlen: hiba esetén a SEED környezeti változóval reprodukálható
const SEED = +process.env.SEED || (Date.now() % 1e9); (function () { let a = SEED; Math.random = function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
process.on('exit', c => { if (c) console.log('seed:', SEED); });
const C = require('../js/cube.js'), V = require('../js/vision.js'), F = require('../js/fix.js'), R = require('../js/free.js');
const mv = C.ALL_MOVES;
function rnd() { return Math.random(); }
function gauss() { return (rnd() + rnd() + rnd() + rnd() - 2) * 1.7; }
function scramble() { let x = C.solved(); for (let j = 0; j < 40; j++) x = C.applyMove(x, mv[Math.floor(rnd() * mv.length)]); return x; }
function rotN(face, k) { let f = face; for (let j = 0; j < k; j++) f = F.ROT.map(i => f[i]); return f; }
// szimulált kamera: laponként saját fény, zaj, és véletlen sorrend + véletlen negyedfordulatnyi forgatás
function capture(state, sigma, cast, glare) {
  const faces = [];
  for (let f = 0; f < 6; f++) {
    const gain = 0.8 + rnd() * 0.4, cr = 1 + (rnd() - 0.5) * 2 * cast, cg = 1 + (rnd() - 0.5) * 2 * cast, cb = 1 + (rnd() - 0.5) * 2 * cast, face = [];
    for (let i = 0; i < 9; i++) {
      const c = V.NOMINAL[state[f * 9 + i]];
      let p = [c[0] * gain * cr, c[1] * gain * cg, c[2] * gain * cb].map(v => v + gauss() * sigma);
      if (glare && rnd() < 0.03) p = p.map(v => v + 50);
      face.push(p.map(v => Math.max(0, Math.min(255, v))));
    }
    faces.push(rotN(face, Math.floor(rnd() * 4)));
  }
  for (let i = 5; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [faces[i], faces[j]] = [faces[j], faces[i]]; }
  return faces;
}
let ok = true;
function run(name, sigma, cast, glare, n, minExact) {
  let exact = 0, wrongValid = 0, fixme = 0, fail = 0, maxMs = 0; const reasons = {};
  for (let t = 0; t < n; t++) {
    const st = scramble(), faces = capture(st, sigma, cast, glare), t0 = Date.now(), r = R.solveFaces(faces); maxMs = Math.max(maxMs, Date.now() - t0);
    if (!r.ok) { fail++; reasons[r.reason] = (reasons[r.reason] || 0) + 1; continue; }
    const same = r.state.join('') === st.join('');
    if (r.status === 'valid') { if (same) exact++; else wrongValid++; }
    else { fixme++; if (same) exact++; }
  }
  console.log(`${name}: pontos ${exact}/${n}, téves érvényes ${wrongValid}, javítandó ${fixme}, elutasítva ${fail} ${JSON.stringify(reasons)}, leglassabb ${maxMs} ms`);
  return wrongValid === 0 && exact >= minExact * n;
}
ok &= run('jó fény (zaj 6, szín ±3%)', 6, 0.03, false, 40, 0.95);
ok &= run('közepes (zaj 12, szín ±8%)', 12, 0.08, false, 40, 0.85);
ok &= run('nehéz (zaj 15, szín ±12%, csillanás)', 15, 0.12, true, 40, 0.6);
// 1-2 teljesen téves színű matrica a beolvasásban: soha ne legyen téves, de érvényes elfogadás; javítható ('fixme') vagy elutasított lehet
{
  let wrongValid = 0, fixme = 0, fixmeOrient = 0, fail = 0, valid = 0, n = 60;
  for (let t = 0; t < n; t++) {
    const st = scramble(), faces = capture(st, 6, 0.03, false);
    for (let e = 0; e < 1 + (t % 2); e++) { const f = faces[Math.floor(rnd() * 6)]; let i; do { i = Math.floor(rnd() * 9); } while (i === 4); f[i] = V.NOMINAL[Math.floor(rnd() * 6)].slice(); }
    const r = R.solveFaces(faces);
    if (!r.ok) fail++;
    else if (r.status === 'valid') { valid++; if (r.state.join('') !== st.join('')) wrongValid++; }
    else { fixme++; let diff = 0; for (let i = 0; i < 54; i++) if (r.state[i] !== st[i]) diff++; if (diff <= 4) fixmeOrient++; }
  }
  console.log(`téves matricák: érvényes ${valid} (téves ${wrongValid}), javítandó ${fixme} (jó tájolású ${fixmeOrient}), elutasítva ${fail}`);
  ok &= wrongValid <= 1 && (fixme === 0 || fixmeOrient >= fixme * 0.8);
}
// kész kocka: egyértelmű. 1 lépéssel kevert kocka: valóban kétértelmű lehet (két eltérő érvényes állás ugyanazokat a lapképeket adja, csak elforgatva),
// ilyenkor az elutasítás helyes; téves, de érvényesnek mondott állás viszont nem lehet
{ let good = 0, wrong = 0, amb = 0, n = 12;
  for (let t = 0; t < n; t++) { let st = C.solved(); if (t % 2) st = C.applyMove(st, mv[Math.floor(rnd() * mv.length)]); const r = R.solveFaces(capture(st, 6, 0.03, false));
    if (r.ok && r.status === 'valid') { if (r.state.join('') === st.join('')) good++; else wrong++; } else amb++; }
  console.log(`kész / 1 lépéses: jó ${good}, kétértelmű/elutasított ${amb}, téves ${wrong}`); ok &= wrong === 0 && good >= n / 2 - 1; }
// ismételt oldal felismerése
{ const st = scramble(), f = capture(st, 6, 0.03, false);
  ok &= R.sameFace(f[0], f[0]) && R.sameFace(f[0], rotN(f[0], 1)) && !R.sameFace(f[0], f[1]);
  // ugyanaz az oldal más fénnyel (világosabb/melegebb) és elforgatva: még ismétlés; kis zaj sem téveszt
  const warm = rotN(f[0], 2).map(p => [Math.min(255, p[0] * 1.15), Math.min(255, p[1] * 1.05), p[2] * 0.9]); ok &= R.sameFace(f[0], warm);
  // közeli (piros/narancs-szerű) középű, de eltérő mintájú oldal nem ismétlés
  const A = [0, 1, 2, 3, 4, 5, 0, 1, 2].map(i => V.NOMINAL[i].slice()), B2 = [3, 0, 1, 2, 3, 2, 5, 4, 0].map(i => V.NOMINAL[i].slice()); A[4] = V.NOMINAL[4].slice(); B2[4] = [215, 70, 40]; ok &= !R.sameFace(A, B2);
  console.log('sameFace rendben'); }
console.log(ok ? 'free: rendben' : 'free: HIBA'); process.exit(ok ? 0 : 1);
