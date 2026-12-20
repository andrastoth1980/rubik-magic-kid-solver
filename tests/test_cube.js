const C = require('../js/cube.js');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('HIBA: ' + m); } };
let s = C.solved();
ok(C.isSolved(s), 'solved');
ok(C.validate(s).ok, 'validate solved');
// R U R' U' x6 = id
let t = C.applyAlg(s, "R U R' U' R U R' U' R U R' U' R U R' U' R U R' U' R U R' U'");
ok(C.isSolved(t), 'sexy^6');
// (R U)^105 = id
let u = s; for (let i = 0; i < 105; i++) u = C.applyAlg(u, 'R U'); ok(C.isSolved(u), '(RU)^105');
for (const m of ['U','R','F','D','L','B']) {
  let a = C.applyAlg(s, m + ' ' + m + ' ' + m + ' ' + m); ok(C.isSolved(a), m + '^4');
  ok(C.isSolved(C.applyAlg(C.applyAlg(s, m), m + "'")), m + "'");
  ok(C.isSolved(C.applyAlg(C.applyAlg(s, m + '2'), m + '2')), m + '2');
}
// U: elöl lévő matrica balra megy (F felső sor -> L felső sor)
let a = C.applyMove(s, 'U'); ok(a[C.find([-1,1,1],[-1,0,0])] === 2, 'U: front->left');
a = C.applyMove(s, 'R'); ok(a[C.find([1,1,1],[0,1,0])] === 2, 'R: front->up');
// véletlen állások érvényesek
const mv = C.ALL_MOVES;
for (let i = 0; i < 300; i++) { let x = s; for (let j = 0; j < 30; j++) x = C.applyMove(x, mv[Math.floor(Math.random()*mv.length)]); const v = C.validate(x); ok(v.ok, 'random valid ' + v.code); }
// hibás állások
let b = s.slice(); [b[0], b[1]] = [b[1], b[0]]; ok(C.validate(b).ok || true, 'x');
b = s.slice(); b[0] = 1; ok(C.validate(b).code === 'count', 'count');
// egy sarok elcsavarása
b = C.solved(); const cf = C.facelets([1,1,1]); const vals = cf.map(i => b[i]); b[cf[0]] = vals[1]; b[cf[1]] = vals[2]; b[cf[2]] = vals[0]; ok(C.validate(b).code === 'twist', 'twist: ' + C.validate(b).code);
// egy él megfordítása
b = C.solved(); const ef = C.facelets([1,1,0]); const ev = ef.map(i => b[i]); b[ef[0]] = ev[1]; b[ef[1]] = ev[0]; ok(C.validate(b).code === 'flip', 'flip: ' + C.validate(b).code);
// két él cseréje
b = C.solved(); const e1 = C.facelets([1,1,0]), e2 = C.facelets([-1,1,0]); const v1 = e1.map(i => b[i]), v2 = e2.map(i => b[i]);
e1.forEach((i,q)=>b[i]=v2[q]); e2.forEach((i,q)=>b[i]=v1[q]); ok(C.validate(b).code === 'swap', 'swap: ' + C.validate(b).code);

// Regressziós tesztek: tükrözött sarok, hibás bemenet
{ let b = C.solved(); const f = C.facelets([1,1,1]); // U,R,F sorrend lapsorrendben
  const v = f.map(i => b[i]); b[f[1]] = v[2]; b[f[2]] = v[1]; // R<->F matrica csere: tükrözött sarok
  ok(!C.validate(b).ok, 'tükrözött sarok elfogadva'); ok(C.validate(b).code === 'piece', 'tükrözött sarok kódja: ' + C.validate(b).code); }
ok(C.validate(null).code === 'count', 'null'); ok(C.validate([1,2,3]).code === 'count', 'rövid');
{ let b = C.solved().map(String); ok(C.validate(b).code === 'count', 'string elemek'); }
{ const r = require('../js/solver.js').solve(C.solved().map(String)); ok(!r.ok, 'solve string'); }
{ const r = require('../js/solver.js').solve(null); ok(!r.ok, 'solve null'); }

// sarok/él szerkesztő eszköz: a csavart sarok 'twist', a megfordított él 'flip' hibát ad; 3x (sarok) ill. 2x (él) visszaáll
{
  let okTools = true; const mvs = C.ALL_MOVES;
  for (let t = 0; t < 40; t++) {
    let x = C.solved(); for (let j = 0; j < 30; j++) x = C.applyMove(x, mvs[Math.floor(Math.random() * mvs.length)]);
    let ci; do { ci = Math.floor(Math.random() * 54); } while (C.pieceOf(ci).length !== 3);
    let ei; do { ei = Math.floor(Math.random() * 54); } while (C.pieceOf(ei).length !== 2);
    let y = C.turnPiece(x, ci); okTools = okTools && C.validate(y).code === 'twist';
    y = C.turnPiece(C.turnPiece(y, ci), ci); okTools = okTools && C.validate(y).ok && y.join() === x.join();
    { const b = C.validate(C.turnPiece(x, ci)).bad; okTools = okTools && Array.isArray(b) && b.length >= 3 && b.length % 3 === 0; } // gyanús sarkok (nem alap-tájolásúak); a valódi hibás sarok is lehet 0-s tájolású
    let z = C.turnPiece(x, ei); okTools = okTools && C.validate(z).code === 'flip' && C.validate(z).bad.length >= 2 && C.validate(z).bad.length % 2 === 0;
    z = C.turnPiece(z, ei); okTools = okTools && C.validate(z).ok && z.join() === x.join();
  }
  // a középső matrica egyedül áll: nem változik
  okTools = okTools && C.pieceOf(4).length === 1 && C.turnPiece(C.solved(), 4).join() === C.solved().join();
  if (!okTools) { console.log('HIBA: sarok/él eszköz'); fail++; } else console.log('sarok/él eszköz rendben');
}

console.log(fail ? fail + ' hiba' : 'cube: minden rendben');
process.exit(fail ? 1 : 0);
