const C = require('../js/cube.js'), S = require('../js/solver.js');
let fail = 0, maxM = 0, sum = 0, n = 0, maxT = 0;
const mv = C.ALL_MOVES;
function scr(len) { let x = C.solved(); for (let j = 0; j < len; j++) x = C.applyMove(x, mv[Math.floor(Math.random() * mv.length)]); return x; }
const N = +process.argv[2] || 300;
for (let i = 0; i < N; i++) {
  const s = scr(i < 20 ? 3 + i : 40);
  const t0 = Date.now();
  let r; try { r = S.solve(s); } catch (e) { r = { ok: false, code: 'throw ' + e.message }; }
  maxT = Math.max(maxT, Date.now() - t0);
  if (!r.ok) { fail++; if (fail < 6) console.log('HIBA', r.code, r.where || '', s.join('')); continue; }
  if (!C.isSolved(C.applyAlg(s, r.moves))) { fail++; console.log('nem oldja meg'); continue; }
  maxM = Math.max(maxM, r.total); sum += r.total; n++;
}
// megoldott kocka
const r0 = S.solve(C.solved()); if (!r0.ok || r0.total !== 0) { fail++; console.log('megoldott kocka', r0); }
console.log(`megoldva ${n}/${N}, hiba ${fail}, átlag ${(sum / Math.max(n, 1)).toFixed(1)} lépés, max ${maxM}, leglassabb ${maxT} ms`);
process.exit(fail ? 1 : 0);
