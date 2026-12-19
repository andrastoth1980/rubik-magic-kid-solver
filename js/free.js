/* Sorrend- és tartásfüggetlen beolvasás feldolgozása: a hat oldalt bármilyen sorrendben, bármilyen negyedfordulatnyi
   elforgatásban kapjuk meg (9 RGB-minta oldalanként). A közép színéből kiderül, melyik oldal; a tájolást (melyik él van felül)
   a kocka fizikai érvényessége dönti el: a hat oldal 4-4 forgatását (4^6 = 4096) próbáljuk végig a Cube.validate-tel. */
(function (root) {
  'use strict';
  var req = (typeof require === 'function' && typeof module !== 'undefined');
  var Vision = req ? require('./vision.js') : root.Vision, Cube = req ? require('./cube.js') : root.Cube, Fix = req ? require('./fix.js') : root.Fix;

  function rgb2lab(p) { return Vision.rgb2lab(p); }

  /* Kétféle oldal-azonosság: a közép ugyanaz-e, ill. (bizonytalan közepeknél) a 3x3 minta valamelyik negyedfordulatban egyezik-e. */
  function sameFace(a, b) {
    var cd = Vision.dist(rgb2lab(a[4]), rgb2lab(b[4]));
    if (cd > 35) return false;
    var la = a.map(rgb2lab), lb = b.map(rgb2lab), best = 1e9;
    var perm = []; for (var i = 0; i < 9; i++) perm.push(i);
    for (var r = 0; r < 4; r++) {
      var d = []; for (var k = 0; k < 9; k++) if (k !== 4) d.push(Vision.dist(la[k], lb[perm[k]]));
      d.sort(function (x, y) { return x - y; });
      best = Math.min(best, d[6]); // legalább 7 a 8 oldalmatricából egyezzen (egy-egy kiugró, pl. csillanás, nem számít)
      perm = perm.map(function (_, q) { return perm[Fix.ROT[q]]; });
    }
    // azonos színű közép: a mintának is egyeznie kell (két eltérő oldal közepe csak ritkán hasonlít ennyire); távolabbi középnél szigorúbb a minta
    if (cd < 10 ? best < 28 : best < 14) return true;
    // erős fényváltozásnál (pl. meleg lámpa) a színek elmozdulnak, de a cellák színosztálya (melyik kockaszínhez a legközelebbi) marad: legalább 8/9 egyezés valamelyik forgatásban
    var ca = a.map(function (c) { return Vision.nominalGuess(c); }), cb = b.map(function (c) { return Vision.nominalGuess(c); }), pm = []; for (var q0 = 0; q0 < 9; q0++) pm.push(q0);
    for (var r2 = 0; r2 < 4; r2++) {
      var same = 0; for (var k2 = 0; k2 < 9; k2++) if (ca[k2] === cb[pm[k2]]) same++;
      if (same >= 8) return true;
      pm = pm.map(function (_, q) { return pm[Fix.ROT[q]]; });
    }
    return false;
  }

  /* A 6 mért közép hozzárendelése a 6 színhez (lapszámhoz): 6x6-os minimális költségű párosítás, így minden szín pontosan egyszer
     szerepel, és a piros/narancs, fehér/sárga egymáshoz képest válik szét. Fehéregyensúly a legsemlegesebb világos középből. */
  function matchCentres(centres) {
    var lab0 = centres.map(rgb2lab);
    var adj = centres;
    // fehér jelölt: a 3 legvilágosabb közül a legkisebb krómájú; ha elég semleges, ehhez igazítunk (lineáris RGB-ben)
    var idx = [0, 1, 2, 3, 4, 5].sort(function (x, y) { return lab0[y][0] - lab0[x][0]; }).slice(0, 3);
    var wi = idx.sort(function (x, y) { return Math.hypot(lab0[x][1], lab0[x][2]) - Math.hypot(lab0[y][1], lab0[y][2]); })[0];
    if (Math.hypot(lab0[wi][1], lab0[wi][2]) < 40) {
      var wl = Vision.toLin(centres[wi]), tl = Vision.toLin(Vision.NOMINAL[3]);
      var g = [0, 1, 2].map(function (k) { return Math.max(0.5, Math.min(2, tl[k] / Math.max(0.01, wl[k]))); });
      adj = centres.map(function (c) { var l = Vision.toLin(c); return Vision.fromLin([l[0] * g[0], l[1] * g[1], l[2] * g[2]]); });
    }
    var nom = Vision.NOMINAL.map(rgb2lab);
    function costFor(arr) { return arr.map(rgb2lab).map(function (l) { return nom.map(function (n) { return Vision.dist(l, n); }); }); }
    var perms = allPerms6(), merged = [];
    // a két ágat (WB-vel / nyers) külön a saját optimumukhoz mérjük, így egyik sem szorítja ki a másikat
    [adj, centres].forEach(function (arr) {
      var cost = costFor(arr), list = [];
      perms.forEach(function (pm) { var t = 0, mx = 0; for (var i = 0; i < 6; i++) { var c = cost[i][pm[i]]; t += c; if (c > mx) mx = c; } list.push({ ids: pm, cost: t, max: mx }); });
      list.sort(function (x, y) { return x.cost - y.cost; });
      var own = list[0].cost;
      list.filter(function (o) { return o.cost <= own + 25; }).slice(0, 3).forEach(function (o) { merged.push(o); });
    });
    var seen = {}, uniq = [];
    merged.sort(function (x, y) { return x.cost - y.cost; }).forEach(function (o) { var key = o.ids.join(','); if (!seen[key]) { seen[key] = 1; uniq.push(o); } });
    return uniq.slice(0, 5);
  }
  var PERMS6 = null;
  function allPerms6() {
    if (PERMS6) return PERMS6;
    PERMS6 = [];
    (function rec(cur, left) { if (!left.length) { PERMS6.push(cur); return; } left.forEach(function (x, i) { rec(cur.concat([x]), left.slice(0, i).concat(left.slice(i + 1))); }); })([], [0, 1, 2, 3, 4, 5]);
    return PERMS6;
  }

  function arrange(faces, ids) { var out = new Array(54); faces.forEach(function (f, k) { for (var i = 0; i < 9; i++) out[ids[k] * 9 + i] = f[i]; }); return out; }

  /* Mind a 4096 tájolás: érvényes állások (állapot szerint egyedítve) + a legjobb nem érvényes pontszáma (hibás darabok száma). */
  function resolve(labels) {
    var valid = {}, nValid = 0, best1 = null, best2 = null;
    for (var m = 0; m < 4096; m++) {
      var x = Fix.transform(labels, false, m), v = Cube.validate(x);
      if (v.ok) { var key = x.join(''); if (!valid[key]) { valid[key] = { state: x, m: m }; nValid++; } continue; }
      // hibapont: lehetetlen darabnál az érintett matricák (egyedi) száma; ha minden darab létezik, csak csavar/fordítás/paritás a hiba: közel érvényes
      var sc = (v.code === 'piece' && v.bad) ? new Set(v.bad).size : (v.code === 'count' ? 99 : 1);
      if (best1 && best2 && sc > best1.score && sc >= best2.score) continue; // nem javít a két legjobbon: nem kell kulcs
      var k2 = x.join('');
      if (!best1 || sc < best1.score) { if (best1 && best1.key !== k2) best2 = best1; best1 = { state: x, m: m, score: sc, key: k2 }; }
      else if (k2 !== best1.key && (!best2 || sc < best2.score)) best2 = { state: x, m: m, score: sc, key: k2 };
    }
    return { valid: Object.keys(valid).map(function (k) { return valid[k]; }), nValid: nValid, best1: best1, best2: best2 };
  }

  /* faces: 6 db 9 elemű RGB-minta tömb (érkezési sorrendben, tetszőleges negyedfordulatnyi forgatással).
     Visszaad: {ok:true, status:'valid'|'fixme', samples, state, margin, ids} vagy {ok:false, reason}. */
  function solveFaces(faces, opts) {
    if (!Array.isArray(faces) || faces.length !== 6) return { ok: false, reason: 'input' };
    var assigns = matchCentres(faces.map(function (f) { return f[4]; }));
    if (assigns[0].cost / 6 > 70 || assigns[0].max > 120) return { ok: false, reason: 'centres' };
    function evalOpt(o) { var samples = arrange(faces, o.ids), cl = Vision.classify(samples); return { o: o, samples: samples, cl: cl, r: resolve(cl.labels) }; }
    function build(t, hit, status) {
      var ident = []; for (var i = 0; i < 54; i++) ident.push(i);
      var perm = Fix.transform(ident, false, hit.m);
      return { ok: true, status: status, ids: t.o.ids, state: hit.state, samples: perm.map(function (j) { return t.samples[j]; }), margin: perm.map(function (j) { return t.cl.margin[j]; }) };
    }
    // az összes elég valószínű hozzárendelés érvényes állásait együtt nézzük: két különböző érvényes állás = többértelmű
    var hits = {}, nHits = 0, winner = null, cands = [];
    for (var q = 0; q < assigns.length; q++) {
      var t = evalOpt(assigns[q]);
      if (t.r.best1) cands.push({ t: t, h: t.r.best1 }); if (t.r.best2) cands.push({ t: t, h: t.r.best2 });
      t.r.valid.forEach(function (h) { var key = h.state.join(''); if (!hits[key]) { hits[key] = 1; nHits++; if (!winner) winner = { t: t, h: h }; } });
      if (nHits > 1) return { ok: false, reason: 'ambiguous' };
    }
    if (nHits === 1) return build(winner.t, winner.h, 'valid');
    // közel érvényes: az összes hozzárendelés legjobb tájolásai közül a legkisebb hibájú, ha egyértelműen jobb a következőnél
    cands.sort(function (x, y) { return x.h.score - y.h.score; });
    var c1 = cands[0], c2 = cands.filter(function (c) { return c.h.key !== (c1 && c1.h.key); })[0];
    if (!(opts && opts.strict) && c1 && c1.h.score <= 10 && (!c2 || c2.h.score - c1.h.score >= 4)) return build(c1.t, c1.h, 'fixme'); // mérve: a hibás tájolások ennél rosszabb vagy kisebb különbségű pontot kapnak
    return { ok: false, reason: 'unclear' };
  }

  var API = { sameFace: sameFace, matchCentres: matchCentres, solveFaces: solveFaces, resolve: resolve, arrange: arrange };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Free = API;
})(typeof window !== 'undefined' ? window : globalThis);
