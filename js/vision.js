/* Színfelismerés: 54 beolvasott matrica (RGB) -> a matrica "színe" (0..5 = annak a lapnak a száma, amelynek a közepe ilyen színű).
   A közép-matricák adják a hat referenciát, a többit kapacitás-korlátos (laponként 8) hozzárendeléssel osztjuk be. */
(function (root) {
  'use strict';
  var CENTER = [4, 13, 22, 31, 40, 49];

  // a megoldott keret színei: U sárga, R narancs, F zöld, D fehér, L piros, B kék
  var NOMINAL = [
    [235, 215, 40],  // U sárga
    [240, 120, 30],  // R narancs
    [30, 150, 70],   // F zöld
    [235, 235, 235], // D fehér
    [190, 30, 40],   // L piros
    [30, 80, 190]    // B kék
  ];

  function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function rgb2lab(p) {
    var r = lin(p[0]), g = lin(p[1]), b = lin(p[2]);
    var x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
    var y = (0.2126 * r + 0.7152 * g + 0.0722 * b);
    var z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    function f(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
    var fx = f(x), fy = f(y), fz = f(z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  var NOM_LAB = NOMINAL.map(rgb2lab); // előszámítva (a mintavétel 150 ms-onként sokszor hívja)
  var LW = 0.6; // a világosság súlya kisebb: a fény változik, a árnyalat kevésbé
  function dist(a, b) {
    var dl = (a[0] - b[0]) * LW, da = a[1] - b[1], db = a[2] - b[2];
    return Math.sqrt(dl * dl + da * da + db * db);
  }

  /* Hungarian (min költség), n sor <= m oszlop; cost[i][j]. Visszaad: assign[i] = oszlop */
  function hungarian(cost, n, m) {
    var INF = 1e18, u = new Array(n + 1).fill(0), v = new Array(m + 1).fill(0), p = new Array(m + 1).fill(0), way = new Array(m + 1).fill(0);
    for (var i = 1; i <= n; i++) {
      p[0] = i; var j0 = 0;
      var minv = new Array(m + 1).fill(INF), used = new Array(m + 1).fill(false);
      do {
        used[j0] = true;
        var i0 = p[j0], delta = INF, j1 = 0;
        for (var j = 1; j <= m; j++) if (!used[j]) {
          var cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
        for (var j2 = 0; j2 <= m; j2++) {
          if (used[j2]) { u[p[j2]] += delta; v[j2] -= delta; } else minv[j2] -= delta;
        }
        j0 = j1;
      } while (p[j0] !== 0);
      do { var j3 = way[j0]; p[j0] = p[j3]; j0 = j3; } while (j0);
    }
    var res = new Array(n);
    for (var jj = 1; jj <= m; jj++) if (p[jj]) res[p[jj] - 1] = jj - 1;
    return res;
  }

  function toLin(p) { return [lin(p[0]), lin(p[1]), lin(p[2])]; }
  function fromLin(v) {
    function g(x) { x = Math.max(0, Math.min(1, x)); return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055); }
    return [g(v[0]), g(v[1]), g(v[2])];
  }

  /* Egy besorolási kör: a középső matricák a referenciák, a többit kapacitás-korlátos (laponként 8) kiosztás adja. */
  function assign(lab, fixed) {
    var ref = CENTER.map(function (i) { return lab[i].slice(); });
    var labels = new Array(54), others = [], left = [8, 8, 8, 8, 8, 8], i;
    // a kézzel rögzített matricák a kiosztás korlátai: a hátralévő helyek száma csökken, a darabszám sosem borul fel
    var useFixed = fixed && Object.keys(fixed).every(function (k) { return k % 9 !== 4 && fixed[k] >= 0 && fixed[k] <= 5; });
    if (useFixed) {
      Object.keys(fixed).forEach(function (k) { left[fixed[k]]--; });
      if (left.some(function (x) { return x < 0; })) useFixed = false; // egy színből 9-nél több rögzítve: nem lehet teljesíteni
    }
    if (!useFixed) left = [8, 8, 8, 8, 8, 8];
    for (i = 0; i < 54; i++) {
      var ci = CENTER.indexOf(i);
      if (ci >= 0) labels[i] = ci;
      else if (useFixed && fixed[i] !== undefined) labels[i] = fixed[i];
      else others.push(i);
    }
    var slots = [];
    left.forEach(function (cnt, c) { for (var q2 = 0; q2 < cnt; q2++) slots.push(c); });
    var margin = new Array(54).fill(99);
    for (var iter = 0; iter < 4; iter++) {
      var n = others.length, m = slots.length; // m === n
      var cost = others.map(function (si) {
        var row = new Array(m);
        for (var j = 0; j < m; j++) row[j] = dist(lab[si], ref[slots[j]]);
        return row;
      });
      var asg = n ? hungarian(cost, n, m) : [];
      others.forEach(function (si, k) { labels[si] = slots[asg[k]]; });
      // referenciák frissítése: a csoport mediánja (a közép-matrica 25%-os súlyával), így egy téves matrica nem húzza el
      for (var c = 0; c < 6; c++) {
        var grp = [];
        for (var q = 0; q < 54; q++) if (labels[q] === c) grp.push(lab[q]);
        if (!grp.length) continue;
        var cen = lab[CENTER[c]];
        ref[c] = [0, 1, 2].map(function (k) { return 0.75 * med(grp.map(function (x) { return x[k]; })) + 0.25 * cen[k]; });
      }
    }
    // bizonytalanság a végső referenciákkal: a második legjobb szín távolsága mínusz a kiosztotté
    others.forEach(function (si) {
      var ds = ref.map(function (r) { return dist(lab[si], r); });
      var own = ds[labels[si]], other = 1e9;
      ds.forEach(function (d, c) { if (c !== labels[si] && d < other) other = d; });
      margin[si] = other - own;
    });
    return { labels: labels, margin: margin };
  }

  /* samples: 54 db [r,g,b] (lapsorrend U R F D L B, soronként). Visszaad: {labels:[54], margin:[54]}.
     A kamera automatikus fehéregyensúlya lapról lapra változik: besorolás után laponként csatornánkénti
     erősítést (von Kries) illesztünk a színek globális átlagához, és újra besorolunk. opts.wb === false kikapcsolja. */
  var LAMBDA = 0.01;
  function classify(samples, opts) {
    var wb = !(opts && opts.wb === false);
    var linS = samples.map(toLin);
    var gains = [0, 1, 2, 3, 4, 5].map(function () { return [1, 1, 1]; });
    var res = null;
    for (var round = 0; round < (wb ? 3 : 1); round++) {
      var adj = linS.map(function (p, i) { var g = gains[Math.floor(i / 9)]; return [p[0] * g[0], p[1] * g[1], p[2] * g[2]]; });
      res = assign(adj.map(function (p) { return rgb2lab(fromLin(p)); }), opts && opts.fixed);
      if (round === (wb ? 2 : 0)) break;
      // globális átlagszín színenként (a korrigált mintákból)
      var mean = [], cnt = [0, 0, 0, 0, 0, 0];
      for (var c = 0; c < 6; c++) mean.push([0, 0, 0]);
      adj.forEach(function (p, i) { var l = res.labels[i]; cnt[l]++; for (var k = 0; k < 3; k++) mean[l][k] += p[k]; });
      for (var c2 = 0; c2 < 6; c2++) for (var k2 = 0; k2 < 3; k2++) mean[c2][k2] /= Math.max(1, cnt[c2]);
      for (var f = 0; f < 6; f++) for (var ch = 0; ch < 3; ch++) {
        var num = 0, den = 0;
        for (var i2 = f * 9; i2 < f * 9 + 9; i2++) { num += adj[i2][ch] * mean[res.labels[i2]][ch]; den += adj[i2][ch] * adj[i2][ch]; }
        // kis regularizáció (LAMBDA): a sötét csatornák (pl. kék a sárga/narancs lapon) zaja ne lendítse ki az erősítést
        gains[f][ch] = Math.max(0.5, Math.min(2, gains[f][ch] * ((num + LAMBDA) / (den + LAMBDA))));
      }
    }
    return res;
  }

  // melyik szabványos színhez van a legközelebb (a közép-matrica ellenőrzéséhez): visszaad egy lapszámot.
  // allowed (opcionális): csak ezek közül választ (pl. a még be nem olvasott lapok), így a már látott színekkel nem tévesztheti össze
  function nominalGuess(rgb, allowed) {
    var l = rgb2lab(rgb), best = -1, bd = 1e9;
    NOMINAL.forEach(function (n, i) {
      if (allowed && allowed.indexOf(i) < 0) return;
      var d = dist(l, NOM_LAB[i]); if (d < bd) { bd = d; best = i; }
    });
    return best < 0 ? 0 : best;
  }

  /* Képből mintavétel: data = ImageData.data, w, h; négyzet {x,y,size} (képpont). Cellánként a középső ~35% mediánja. */
  function sampleSquare(data, w, h, sq) {
    var out = [], cell = sq.size / 3;
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      var cx = sq.x + (c + 0.5) * cell, cy = sq.y + (r + 0.5) * cell, half = cell * 0.3;
      var P = [];
      var step = Math.max(1, half / 5);
      for (var j = -5; j <= 5; j++) for (var i = -5; i <= 5; i++) {
        var x = Math.round(cx + i * step), y = Math.round(cy + j * step);
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        var o = (y * w + x) * 4; P.push([data[o], data[o + 1], data[o + 2]]);
      }
      out.push(dominant(P));
    }
    return out;
  }
  /* A képpontok leggyakoribb színe: a legtöbb hasonló szomszéddal bíró pont környezetének átlaga. A kisebbségben lévő zavarokat
     (márkajel a fehér közepén, fénycsillanás, fekete rés) így nem keveri bele, míg a sima medián igen. */
  function dominant(P) {
    if (!P.length) return [0, 0, 0];
    var best = -1, res = P[0], i, j;
    for (i = 0; i < P.length; i++) {
      var n = 0, r = 0, g = 0, b = 0, p = P[i];
      for (j = 0; j < P.length; j++) {
        var q = P[j], dr = p[0] - q[0], dg = p[1] - q[1], db = p[2] - q[2];
        if (dr * dr + dg * dg + db * db < 1600) { n++; r += q[0]; g += q[1]; b += q[2]; }
      }
      if (n > best) { best = n; res = [r / n, g / n, b / n]; }
    }
    return res;
  }
  function med(a) { if (!a.length) return 0; a.sort(function (x, y) { return x - y; }); return a[a.length >> 1]; }

  /* A középső matrica a várt lapé-e? Az engedélyezett lapok közül a legközelebbi nyer, de ha a várt szín távolsága legfeljebb
     1,3-szorosa a legjobbénak, azt is elfogadjuk (színeltolódás: pl. meleg fényben a narancs a pirosra hasonlít). */
  function centreMatches(rgb, expected, allowed) {
    var l = rgb2lab(rgb), best = 1e9, bi = -1, de = 1e9, bestAll = 1e9;
    NOMINAL.forEach(function (n, i) {
      var d = dist(l, NOM_LAB[i]); if (d < bestAll) bestAll = d;
      if (allowed && allowed.indexOf(i) < 0) return;
      if (i === expected) de = d; if (d < best) { best = d; bi = i; }
    });
    // egyetlen engedélyezett lapnál (utolsó oldal, újrafotózás) is utasítson el, ha a várt szín távol van, a többi szín közül valamelyik viszont közel
    return { ok: (bi === expected || de <= best * 1.3 + 2) && de <= bestAll * 1.8 + 12, guess: bi < 0 ? 0 : bi };
  }

  /* Automatikus fotózás segédei */
  // két minta (9 db [r,g,b]) legnagyobb csatornánkénti eltérése
  function frameDiff(a, b) {
    var m = 0;
    for (var i = 0; i < a.length; i++) for (var k = 0; k < 3; k++) { var d = Math.abs(a[i][k] - b[i][k]); if (d > m) m = d; }
    return m;
  }
  // tűrő eltérés: cellánként a legnagyobb csatorna-eltérés, és a SORBAN MÁSODIK legnagyobbat adjuk vissza,
  // így egyetlen cella (pl. a matrica széle, csillanás, kézremegés) nem billenti ki az egész képet
  function frameDiffRobust(a, b) {
    var d = [];
    for (var i = 0; i < a.length; i++) { var m = 0; for (var k = 0; k < 3; k++) { var x = Math.abs(a[i][k] - b[i][k]); if (x > m) m = x; } d.push(m); }
    d.sort(function (x, y) { return y - x; });
    // a tűrt kiugró cellák száma a cellaszámmal arányos (9 cellánál 1, 27-nél 3)
    return d[Math.min(d.length - 1, Math.max(1, Math.floor(d.length / 9)))];
  }
  // több minta cellánkénti, csatornánkénti mediánja
  function medianOf(list) {
    if (!list || !list.length) return [];
    var out = [];
    for (var i = 0; i < list[0].length; i++) {
      var px = [];
      for (var k = 0; k < 3; k++) px.push(med(list.map(function (x) { return x[i][k]; })));
      out.push(px);
    }
    return out;
  }
  // kockalapnak látszik-e: a cellák nem sötétek (nem háttér/kéz árnyéka), és legalább 6 cella a kocka valamelyik színéhez
  // közel esik (valódi kamerán a színek eltérnek a névlegestől, ezért tág a küszöb). near: a közeli cellák száma.
  function looksLikeFace(s) {
    var distinct = {}, near = 0, dark = 0;
    for (var i = 0; i < 9; i++) {
      if (Math.max(s[i][0], s[i][1], s[i][2]) < 40) { dark++; continue; }
      var lab = rgb2lab(s[i]), best = 1e9, bi = 0;
      for (var n = 0; n < 6; n++) { var d = dist(lab, NOM_LAB[n]); if (d < best) { best = d; bi = n; } }
      if (best < 85) { near++; distinct[bi] = 1; }
    }
    var nd = Object.keys(distinct).length, face = dark <= 1 && near >= 6;
    // distinct = hány különböző kockaszín látszik: egyszínű képnél (fal, kéz, vagy egy kész oldal) 1, ezért az
    // automatikus fotózás ilyenkor nem sül el, hanem a kézi gombot kéri.
    return { face: face, distinct: face ? nd : 0, near: near, dark: dark };
  }

  var API = { dominant: dominant, toLin: toLin, fromLin: fromLin, centreMatches: centreMatches, frameDiff: frameDiff, frameDiffRobust: frameDiffRobust, medianOf: medianOf, looksLikeFace: looksLikeFace, classify: classify, nominalGuess: nominalGuess, sampleSquare: sampleSquare, rgb2lab: rgb2lab, NOMINAL: NOMINAL, hungarian: hungarian, dist: dist };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Vision = API;
})(typeof window !== 'undefined' ? window : globalThis);
