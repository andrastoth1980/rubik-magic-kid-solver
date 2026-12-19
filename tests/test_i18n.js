const I = require('../js/i18n.js');
const keys = Object.keys(I.D.en); let bad = 0;
for (const l of I.LANGS) {
  const k = Object.keys(I.D[l]);
  const miss = keys.filter(x => !(x in I.D[l])), extra = k.filter(x => !(x in I.D.en));
  // a {helyőrzők} egyezzenek
  const ph = s => (s.match(/\{\w+\}/g) || []).sort().join();
  const mism = keys.filter(x => x in I.D[l] && ph(I.D[l][x]) !== ph(I.D.en[x]));
  if (miss.length || extra.length || mism.length) { bad++; console.log(l, 'hiányzik', miss, 'felesleg', extra, 'helyőrző-eltérés', mism); }
  else console.log(l, k.length, 'kulcs rendben');
}
process.exit(bad ? 1 : 0);
