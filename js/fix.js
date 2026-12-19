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

  /* Lapok elforgatása/tükrözése: a legkevesebb elforgatott lap, csak ha egyértelmű. */
  function findOrientation(state) {
    var best = null, ambiguous = false;
    [false, true].forEach(function (mirror) {
      var base = state;
      if (mirror) for (var f0 = 0; f0 < 6; f0++) base = permFace(base, f0, MIR);
      // laponként a 4 elforgatás előre kiszámítva
      var variants = [];
      for (var f = 0; f < 6; f++) { variants[f] = []; for (var k = 0; k < 4; k++) variants[f][k] = rotTimes(base, f, k); }
      for (var m = 0; m < 4096; m++) {
        var x = base.slice(), n = 0;
        for (var ff = 0; ff < 6; ff++) {
          var kk = (m >> (2 * ff)) & 3;
          if (kk) n++;
          for (var i = 0; i < 9; i++) x[ff * 9 + i] = variants[ff][kk][ff * 9 + i];
        }
        if (best && n > best.n) continue;
        if (!Cube.validate(x).ok) continue;
        if (!best || n < best.n) { best = { state: x, n: n, mirror: mirror }; ambiguous = false; }
        else if (n === best.n && x.join('') !== best.state.join('')) ambiguous = true;
      }
    });
    if (!best || ambiguous) return null;
    var changed = [];
    for (var i2 = 0; i2 < 54; i2++) if (best.state[i2] !== state[i2]) changed.push(i2);
    return { kind: 'rot', state: best.state, changed: changed, faces: best.n, mirror: best.mirror };
  }

  function counts(state) { var c = [0, 0, 0, 0, 0, 0]; state.forEach(function (v) { if (v >= 0 && v <= 5) c[v]++; }); return c; }

  /* Matricacsere a bizonytalan (kis margójú) matricák között. margin[i] kicsi = bizonytalan; 99 = biztos. */
  function findSwap(state, margin, K) {
    var c = counts(state);
    for (var q = 0; q < 6; q++) if (c[q] !== 9) return null; // a cserék megtartják a darabszámot
    var ids = [];
    for (var i = 0; i < 54; i++) if (i % 9 !== 4) ids.push(i);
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
    hits.sort(function (u, v) { return u.score - v.score; });
    return { kind: 'swap', state: hits[0].state, changed: hits[0].changed, alternatives: hits.length };
  }

  function suggest(state, margin) {
    if (Cube.validate(state).ok) return null;
    var c = counts(state), okCounts = c.every(function (x) { return x === 9; });
    if (!okCounts) return null;
    return findOrientation(state) || findSwap(state, margin || state.map(function () { return 10; }));
  }

  var API = { suggest: suggest, findOrientation: findOrientation, findSwap: findSwap, ROT: ROT, MIR: MIR };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Fix = API;
})(typeof window !== 'undefined' ? window : globalThis);
