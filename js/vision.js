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

  /* samples: 54 db [r,g,b] (lapsorrend U R F D L B, soronként). Visszaad: {labels:[54], conf:[54]} */
  function classify(samples) {
    var lab = samples.map(rgb2lab);
    var ref = CENTER.map(function (i) { return lab[i].slice(); });
    var labels = new Array(54), others = [];
    for (var i = 0; i < 54; i++) { var ci = CENTER.indexOf(i); if (ci >= 0) labels[i] = ci; else others.push(i); }
    var margin = new Array(54).fill(99);
    for (var iter = 0; iter < 4; iter++) {
      var n = others.length, m = n; // 48 oszlop = 6 szín x 8
      var cost = others.map(function (si) {
        var row = new Array(m);
        for (var j = 0; j < m; j++) row[j] = dist(lab[si], ref[Math.floor(j / 8)]);
        return row;
      });
      var asg = hungarian(cost, n, m);
      others.forEach(function (si, k) {
        labels[si] = Math.floor(asg[k] / 8);
        // bizonytalanság: a második legjobb szín távolsága mínusz a kiosztotté
        var ds = ref.map(function (r) { return dist(lab[si], r); });
        var own = ds[labels[si]], other = 1e9;
        ds.forEach(function (d, c) { if (c !== labels[si] && d < other) other = d; });
        margin[si] = other - own;
      });
      // referenciák frissítése az átlagukra
      for (var c = 0; c < 6; c++) {
        var sum = [0, 0, 0], cnt = 0;
        for (var q = 0; q < 54; q++) if (labels[q] === c) { sum[0] += lab[q][0]; sum[1] += lab[q][1]; sum[2] += lab[q][2]; cnt++; }
        if (cnt) ref[c] = [sum[0] / cnt, sum[1] / cnt, sum[2] / cnt];
      }
    }
    return { labels: labels, margin: margin };
  }

  // melyik szabványos színhez van a legközelebb (a közép-matrica ellenőrzéséhez): visszaad egy lapszámot
  function nominalGuess(rgb) {
    var l = rgb2lab(rgb), best = 0, bd = 1e9;
    NOMINAL.forEach(function (n, i) { var d = dist(l, rgb2lab(n)); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  /* Képből mintavétel: data = ImageData.data, w, h; négyzet {x,y,size} (képpont). Cellánként a középső ~35% mediánja. */
  function sampleSquare(data, w, h, sq) {
    var out = [], cell = sq.size / 3;
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      var cx = sq.x + (c + 0.5) * cell, cy = sq.y + (r + 0.5) * cell, half = cell * 0.18;
      var R = [], G = [], B = [];
      var step = Math.max(1, Math.floor(half / 4));
      for (var y = Math.floor(cy - half); y <= cy + half; y += step) for (var x = Math.floor(cx - half); x <= cx + half; x += step) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        var o = (y * w + x) * 4; R.push(data[o]); G.push(data[o + 1]); B.push(data[o + 2]);
      }
      out.push([med(R), med(G), med(B)]);
    }
    return out;
  }
  function med(a) { if (!a.length) return 0; a.sort(function (x, y) { return x - y; }); return a[a.length >> 1]; }

  var API = { classify: classify, nominalGuess: nominalGuess, sampleSquare: sampleSquare, rgb2lab: rgb2lab, NOMINAL: NOMINAL, hungarian: hungarian, dist: dist };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Vision = API;
})(typeof window !== 'undefined' ? window : globalThis);
