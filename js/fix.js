/* Automatikus javítási javaslat érvénytelen állásra:
   1) elforgatott / tükrözött lapok keresése (a legkevesebb elforgatott lappal, egyértelműen),
   2) a legbizonytalanabb matricák cseréje (2-es csere, 3-as körcsere, két külön csere).
   Mindig csak javaslat: a felhasználó fogadja el. */
(function (root) {
  'use strict';
  var Cube = (typeof require === 'function' && typeof module !== 'undefined') ? require('./cube.js') : root.Cube;
  var ROT = [6, 3, 0, 7, 4, 1, 8, 5, 2];   // egy lap 90°-os forgatása (soronként olvasott 3x3)
  var MIR = [2, 1, 0, 5, 4, 3, 8, 7, 6];   // vízszintes tükrözés

  function permFace(s, f, idx) {
    var o = s.slice();
    for (var i = 0; i < 9; i++) o[f * 9 + i] = s[f * 9 + idx[i]];
    return o;
  }
  function rotTimes(s, f, k) { var x = s; for (var j = 0; j < k; j++) x = permFace(x, f, ROT); return x; }

  // ROTK[k][i]: k negyedfordulat után az i. matrica a lapon az eredeti ROTK[k][i]. helyről jön (előre kiszámított indextáblák)
  var ROTK = [[0, 1, 2, 3, 4, 5, 6, 7, 8]];
  for (var kk = 1; kk < 4; kk++) ROTK.push(ROTK[kk - 1].map(function (_, i) { return ROTK[kk - 1][ROT[i]]; }));
  // a 6 lap tükrözése (mirror) és laponkénti elforgatása (m: 2 bit lapnként, 0..3 negyedfordulat) tetszőleges 54 elemű tömbön; egyetlen menetben
  function transform(arr, mirror, m) {
    var out = new Array(54), f, i, k, tab;
    for (f = 0; f < 6; f++) {
      k = (m >> (2 * f)) & 3; tab = ROTK[k];
      var base = f * 9;
      if (mirror) for (i = 0; i < 9; i++) out[base + i] = arr[base + MIR[tab[i]]];
      else for (i = 0; i < 9; i++) out[base + i] = arr[base + tab[i]];
    }
    return out;
  }
  function popRot(m) { var n = 0; for (var f = 0; f < 6; f++) if ((m >> (2 * f)) & 3) n++; return n; }
  var MAX_ROT = 3; // legfeljebb ennyi elforgatott lapot feltételezünk (több lapnál a javaslat már megbízhatatlan)

  /* Elforgatott lapok keresése: előbb tükrözés nélkül, és csak ha ott nincs egyértelmű találat, tükrözve.
     A legkevesebb elforgatott lappal érvényes állást adja, csak ha egyértelmű. */
  function findOrientation(state) {
    var perms = [];
    for (var m = 0; m < 4096; m++) if (popRot(m) <= MAX_ROT) perms.push(m);
    for (var pass = 0; pass < 2; pass++) {
      var mirror = pass === 1, best = null, ambiguous = false;
      for (var q = 0; q < perms.length; q++) {
        var mm = perms[q], n = popRot(mm);
        if (best && n > best.n) continue;
        var x = transform(state, mirror, mm);
        if (!Cube.validate(x).ok) continue;
        if (!best || n < best.n) { best = { state: x, n: n, m: mm }; ambiguous = false; }
        else if (n === best.n && x.join('') !== best.state.join('')) ambiguous = true;
      }
      if (best && !ambiguous) {
        var ident = []; for (var i0 = 0; i0 < 54; i0++) ident.push(i0);
        var perm = transform(ident, mirror, best.m); // új[i] = régi[perm[i]]
        var changed = [];
        for (var i2 = 0; i2 < 54; i2++) if (best.state[i2] !== state[i2]) changed.push(i2);
        return { kind: 'rot', state: best.state, changed: changed, faces: best.n, mirror: mirror, perm: perm };
      }
      if (best && ambiguous) return AMBIGUOUS; // kétértelmű tájolás: ne találgassunk matricacserével sem
    }
    return null;
  }
  var AMBIGUOUS = { kind: 'ambiguous' };

  function counts(state) { var c = [0, 0, 0, 0, 0, 0]; state.forEach(function (v) { if (v >= 0 && v <= 5) c[v]++; }); return c; }

  /* Matricacsere a bizonytalan (kis margójú) matricák között. margin[i] kicsi = bizonytalan; 99 = biztos. */
  function findSwap(state, margin, K, pairsOnly) {
    var c = counts(state);
    for (var q = 0; q < 6; q++) if (c[q] !== 9) return null; // a cserék megtartják a darabszámot
    var ids = [];
    for (var i = 0; i < 54; i++) if (i % 9 !== 4 && margin[i] < 99) ids.push(i); // a kézzel javított (99) matricákhoz nem nyúlunk
    ids.sort(function (a, b) { return margin[a] - margin[b]; });
    ids = ids.slice(0, K || 14);
    var hits = [];
    function consider(t, ch) {
      if (!Cube.validate(t).ok) return;
      var sc = 0; ch.forEach(function (i) { sc += Math.min(margin[i], 40); });
      hits.push({ state: t, changed: ch, score: sc });
    }
    var a, b, d, t, n = ids.length;
    var pairs = [];
    for (a = 0; a < n; a++) for (b = a + 1; b < n; b++) {
      if (state[ids[a]] === state[ids[b]]) continue;
      t = state.slice(); t[ids[a]] = state[ids[b]]; t[ids[b]] = state[ids[a]];
      pairs.push([ids[a], ids[b]]);
      consider(t, [ids[a], ids[b]]);
    }
    if (pairsOnly) return hits.length ? { kind: 'swap', changed: hits[0].changed } : null;
    if (!hits.length) { // 3-as körcsere
      for (a = 0; a < n; a++) for (b = a + 1; b < n; b++) for (d = b + 1; d < n; d++) {
        var x = ids[a], y = ids[b], z = ids[d];
        if (state[x] === state[y] && state[y] === state[z]) continue;
        t = state.slice(); t[x] = state[y]; t[y] = state[z]; t[z] = state[x]; consider(t, [x, y, z]);
        t = state.slice(); t[x] = state[z]; t[z] = state[y]; t[y] = state[x]; consider(t, [x, y, z]);
      }
    }
    if (!hits.length) { // két külön csere
      for (var p1 = 0; p1 < pairs.length; p1++) for (var p2 = p1 + 1; p2 < pairs.length; p2++) {
        var A = pairs[p1], B = pairs[p2];
        if (A[0] === B[0] || A[0] === B[1] || A[1] === B[0] || A[1] === B[1]) continue;
        t = state.slice();
        t[A[0]] = state[A[1]]; t[A[1]] = state[A[0]]; t[B[0]] = state[B[1]]; t[B[1]] = state[B[0]];
        consider(t, [A[0], A[1], B[0], B[1]]);
      }
    }
    if (!hits.length) return null;
    // ugyanaz a végállapot több úton is előállhat: csak a legjobb pontszámú példányt tartjuk meg
    var uniq = {};
    hits.forEach(function (h) { var key = h.state.join(''); if (!uniq[key] || h.score < uniq[key].score) uniq[key] = h; });
    hits = Object.keys(uniq).map(function (k) { return uniq[k]; });
    hits.sort(function (u, v) { return u.score - v.score; });
    // kétértelmű: a második legjobb csaknem ugyanolyan jó (a pontszám negatív is lehet: abszolút érték a tűréshez)
    if (hits.length > 1 && hits[1].score - hits[0].score <= 0.5 + Math.abs(hits[0].score) * 0.05) return null;
    return { kind: 'swap', state: hits[0].state, changed: hits[0].changed, alternatives: hits.length };
  }

  function suggest(state, margin) {
    if (Cube.validate(state).ok) return null;
    var c = counts(state), okCounts = c.every(function (x) { return x === 9; });
    if (!okCounts) return null;
    var m = margin || state.map(function () { return 10; });
    var o = findOrientation(state);
    if (o === AMBIGUOUS) return null;
    // ha a forgatás ÉS egy bizonytalan matricapár cseréje is érvényes állást ad, nem tudjuk, melyik az igazi: nem találgatunk
    if (o) return findSwap(state, m, 14, true) ? null : o;
    return findSwap(state, m);
  }

  var API = { suggest: suggest, findOrientation: findOrientation, findSwap: findSwap, transform: transform, popRot: popRot, ROT: ROT, MIR: MIR };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Fix = API;
})(typeof window !== 'undefined' ? window : globalThis);
