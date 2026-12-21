const C = require('../js/cube.js'), F = require('../js/fast.js');
let seed = +(process.env.SEED || Date.now() % 1e9), s0 = seed;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
let t = Date.now(); F.init(); console.log('táblák:', Date.now() - t, 'ms');
let bad = 0, sum = 0, max = 0, tmax = 0; const n = +(process.argv[2] || 60), hist = {};
for (let i = 0; i < n; i++) {
  let s = C.solved(); const k = i < 12 ? i : 40;
  for (let j = 0; j < k; j++) s = C.applyMove(s, C.ALL_MOVES[Math.floor(rnd() * 18)]);
  t = Date.now(); const r = F.solve(s); tmax = Math.max(tmax, Date.now() - t);
  if (!r.ok || !C.isSolved(C.applyAlg(s, r.moves)) || r.moves.length > 24) { bad++; console.log('HIBA', k, r); continue; }
  if (k === 40) { sum += r.moves.length; max = Math.max(max, r.moves.length); hist[r.moves.length] = (hist[r.moves.length] || 0) + 1; }
}
if (F.solve(C.turnPiece(C.solved(), 0)).ok) { bad++; console.log('HIBA: lehetetlen állást fogadott el'); }
console.log('átlag', (sum / (n - 12)).toFixed(1), 'max', max, JSON.stringify(hist), 'leglassabb', tmax, 'ms');
console.log(bad ? 'fast: HIBA (SEED=' + s0 + ')' : 'fast: rendben'); process.exit(bad ? 1 : 0);
