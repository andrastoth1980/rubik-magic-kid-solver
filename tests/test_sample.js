// mintavétel: márkajel a fehér közepén, csillanás és elcsúszott kocka mellett is a matrica színét kapjuk-e
const V = require('../js/vision.js');
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const N = V.NOMINAL, S = 300; let bad = 0, n = 0;
for (let t = 0; t < 60; t++) {
  const cols = [...Array(9)].map(() => Math.floor(rnd() * 6)); cols[4] = 3;
  const dx = Math.round((rnd() - .5) * 20), dy = Math.round((rnd() - .5) * 20), d = new Uint8ClampedArray(S * S * 4);
  const glare = Math.floor(rnd() * 9), gx = 15 + rnd() * 60, gy = 15 + rnd() * 60;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const X = x - dx, Y = y - dy, c = Math.floor(X / 100), r = Math.floor(Y / 100), u = X - c * 100, v = Y - r * 100;
    let p = [20, 20, 20];
    if (c >= 0 && c < 3 && r >= 0 && r < 3 && u > 7 && u < 93 && v > 7 && v < 93) {
      const i = r * 3 + c; p = N[cols[i]];
      if (i === 4 && Math.abs(u - 50) < 28 && Math.abs(v - 50) < 14) p = (u + v) % 14 < 8 ? [200, 30, 45] : [30, 70, 180]; // felirat
      if (i === glare && Math.hypot(u - gx, v - gy) < 17) p = [255, 255, 255];
    }
    for (let k = 0; k < 3; k++) d[(y * S + x) * 4 + k] = p[k] + (rnd() - .5) * 24;
  }
  V.sampleSquare(d, S, S, { x: 0, y: 0, size: S }).forEach((s, i) => { n++; if (V.dist(V.rgb2lab(s), V.rgb2lab(N[cols[i]])) > 8) bad++; });
}
console.log('hibás minta: ' + bad + '/' + n); console.log(bad ? 'sample: HIBA' : 'sample: rendben'); process.exit(bad ? 1 : 0);
