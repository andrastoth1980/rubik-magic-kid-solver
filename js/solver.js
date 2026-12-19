/* Kezdő (rétegenkénti) megoldó, gyerekbarát lépésekre bontva.
   Keret: D (alul) = fehér, F = zöld, U (felül) = sárga. A matrica értéke = a lap száma (U0 R1 F2 D3 L4 B5).
   Kimenet: {ok, steps:[{stage, info, items:[{kind, moves, repeat}], moves}], moves, total} */
(function (root) {
  'use strict';
  var Cube = (typeof module !== 'undefined' && module.exports) ? require('./cube.js') : root.Cube;
  var U = 0, R = 1, F = 2, D = 3, L = 4, B = 5;
  var FN = Cube.FACES;
  var N = Cube.NORMAL;
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function fl(pos, face) { return Cube.find(pos, N[FN[face]]); }
  // a hely (pos) matricái a megadott lapokon
  function slot(faces) {
    var pos = [0, 0, 0];
    faces.forEach(function (f) { pos = add(pos, N[FN[f]]); });
    return faces.map(function (f) { return fl(pos, f); });
  }
  var SIDES = [[F, R], [R, B], [B, L], [L, F]]; // (f, r) párok: r a f jobb szomszédja
  function ch(f) { return FN[f]; }

  function apply(s, moves) { return Cube.applyAlg(s, moves); }

  /* Általános BFS makrókon: alphabet [{kind, moves}], goal(state)->bool. Visszaad: item-lista vagy null */
  function bfsMacros(state, alphabet, goal, maxDepth) {
    if (goal(state)) return [];
    var seen = {}; seen[state.join('')] = true;
    var layer = [{ s: state, path: [] }];
    for (var d = 0; d < maxDepth; d++) {
      var next = [];
      for (var i = 0; i < layer.length; i++) {
        for (var a = 0; a < alphabet.length; a++) {
          var ns = apply(layer[i].s, alphabet[a].moves);
          var key = ns.join('');
          if (seen[key]) continue;
          seen[key] = true;
          var path = layer[i].path.concat([a]);
          if (goal(ns)) return path.map(function (x) { return alphabet[x]; });
          next.push({ s: ns, path: path });
        }
      }
      layer = next;
    }
    return null;
  }

  function mergeItems(list) {
    var out = [];
    list.forEach(function (it) {
      var last = out[out.length - 1];
      if (last && last.kind === it.kind && last.moves.join(' ') === it.moves.join(' ') && it.kind !== 'u') last.repeat++;
      else if (last && last.kind === 'u' && it.kind === 'u') {
        // egymás utáni U-fordítások összevonása
        last.moves = simplifyU(last.moves.concat(it.moves));
        if (!last.moves.length) out.pop();
      } else out.push({ kind: it.kind, moves: it.moves.slice(), repeat: 1 });
    });
    return out;
  }
  function simplifyU(ms) {
    var n = 0;
    ms.forEach(function (m) { n += m === 'U' ? 1 : m === "U'" ? 3 : 2; });
    n %= 4;
    return n === 0 ? [] : n === 1 ? ['U'] : n === 2 ? ['U2'] : ["U'"];
  }
  function flat(items) {
    var out = [];
    items.forEach(function (it) { for (var i = 0; i < it.repeat; i++) out = out.concat(it.moves); });
    return out;
  }
  function stepOf(stage, info, items) {
    items = items.filter(function (it) { return it.moves.length; });
    return { stage: stage, info: info, items: items, moves: flat(items) };
  }

  var UMOVES = [{ kind: 'u', moves: ['U'] }, { kind: 'u', moves: ["U'"] }, { kind: 'u', moves: ['U2'] }];

  /* 1. kereszt: élenként, követett matricákon végzett BFS (a már kész élek nem sérülhetnek) */
  function crossEdge(state, side, placedHomes) {
    // az él két matricája jelenleg hol van?
    var wantD = D, wantS = side;
    var posD = -1, posS = -1;
    var edgeSlots = [];
    for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++) {
      if ((x ? 1 : 0) + (y ? 1 : 0) + (z ? 1 : 0) === 2) edgeSlots.push([x, y, z]);
    }
    edgeSlots.forEach(function (p) {
      var f = Cube.facelets(p);
      var c = f.map(function (i) { return state[i]; });
      if ((c[0] === wantD && c[1] === wantS) || (c[0] === wantS && c[1] === wantD)) {
        f.forEach(function (i) { if (state[i] === wantD) posD = i; if (state[i] === wantS) posS = i; });
      }
    });
    var homeD = slot([D, side])[0], homeS = slot([D, side])[1];
    var tracked = [posD, posS], goal = [homeD, homeS];
    placedHomes.forEach(function (h) { tracked.push(h); goal.push(h); });
    var key = function (a) { return a.join(','); };
    var goalKey = key(goal);
    if (key(tracked) === goalKey) return [];
    var seen = {}; seen[key(tracked)] = true;
    var layer = [{ p: tracked, path: [] }];
    var moves = Cube.ALL_MOVES;
    for (var d = 0; d < 10; d++) {
      var next = [];
      for (var i = 0; i < layer.length; i++) {
        var last = layer[i].path.length ? layer[i].path[layer[i].path.length - 1][0] : '';
        for (var m = 0; m < moves.length; m++) {
          if (moves[m][0] === last) continue;
          var perm = Cube.MOVEPERM[moves[m]];
          var np = layer[i].p.map(function (q) { return perm[q]; });
          var k = key(np);
          if (seen[k]) continue;
          seen[k] = true;
          var path = layer[i].path.concat([moves[m]]);
          if (k === goalKey) return path;
          next.push({ p: np, path: path });
        }
      }
      layer = next;
    }
    return null;
  }

  function solve(state0) {
    try { return solveInner(state0); } catch (e) { return { ok: false, code: 'solver', where: String(e && e.message || e) }; }
  }
  function solveInner(state0) {
    var v = Cube.validate(state0);
    if (!v.ok) return { ok: false, code: v.code };
    var s = state0.slice();
    var steps = [];
    var done = []; // kész matrica-helyek: ezeknek a végén a lapjuk színét kell mutatniuk
    function good(list) { return function (st) { for (var i = 0; i < list.length; i++) if (st[list[i]] !== Math.floor(list[i] / 9)) return false; return true; }; }
    function fail(where) { return { ok: false, code: 'solver', where: where }; }

    // ---- 1. kereszt ----
    var placed = [];
    for (var i = 0; i < 4; i++) {
      var side = SIDES[i][0];
      var path = crossEdge(s, side, placed);
      if (!path) return fail('cross');
      var items = path.length ? [{ kind: 'free', moves: path, repeat: 1 }] : [];
      s = apply(s, path);
      var hs = slot([D, side]);
      placed = placed.concat(hs);
      if (items.length) steps.push(stepOf('cross', { colors: [D, side] }, items));
    }
    done = placed.slice();

    // ---- 2. első réteg sarkai ----
    SIDES.forEach(function (sd) {
      var f = sd[0], r = sd[1];
      var homes = slot([D, f, r]);
      var goalList = done.concat(homes);
      var alpha = UMOVES.slice();
      SIDES.forEach(function (sd2) {
        var rr = ch(sd2[1]);
        alpha.push({ kind: 'sexy', moves: [rr, 'U', rr + "'", "U'"] });
        alpha.push({ kind: 'sexy', moves: ['U', rr, "U'", rr + "'"] });
      });
      var items = bfsMacros(s, alpha, good(goalList), 7);
      if (!items) throw new Error('corners');
      s = apply(s, flat(items.map(function (x) { return { moves: x.moves, repeat: 1 }; })));
      done = goalList;
      var merged = mergeItems(items);
      if (merged.length) steps.push(stepOf('corner', { colors: [D, f, r] }, merged));
    });

    // ---- 3. középső réteg ----
    SIDES.forEach(function (sd) {
      var f = sd[0], r = sd[1];
      var homes = slot([f, r]);
      var goalList = done.concat(homes);
      var alpha = UMOVES.slice();
      SIDES.forEach(function (sd2) {
        var ff = ch(sd2[0]), rr = ch(sd2[1]);
        alpha.push({ kind: 'insR', moves: ['U', rr, "U'", rr + "'", "U'", ff + "'", 'U', ff] });
        alpha.push({ kind: 'insL', moves: ["U'", ff + "'", 'U', ff, 'U', rr, "U'", rr + "'"] });
      });
      var items = bfsMacros(s, alpha, good(goalList), 6);
      if (!items) throw new Error('middle');
      s = apply(s, flat(items.map(function (x) { return { moves: x.moves, repeat: 1 }; })));
      done = goalList;
      var merged = mergeItems(items);
      if (merged.length) steps.push(stepOf('middle', { colors: [f, r] }, merged));
    });

    // ---- 4. felső kereszt ----
    (function () {
      var topEdges = [1, 3, 5, 7];
      var goal = function (st) { return topEdges.every(function (i) { return st[i] === U; }); };
      var alpha = UMOVES.concat([{ kind: 'cross', moves: ['F', 'R', 'U', "R'", "U'", "F'"] },
        { kind: 'cross', moves: ['F', 'U', 'R', "U'", "R'", "F'"] }]);
      var items = bfsMacros(s, alpha, goal, 8);
      if (!items) throw new Error('ycross');
      s = apply(s, flat(items.map(function (x) { return { moves: x.moves, repeat: 1 }; })));
      var merged = mergeItems(items);
      if (merged.length) steps.push(stepOf('ycross', { colors: [U] }, merged));
    })();

    // ---- 5. felső élek a helyükre ----
    (function () {
      var sideFl = [slot([U, F])[1], slot([U, R])[1], slot([U, B])[1], slot([U, L])[1]];
      var goal = function (st) { return sideFl.every(function (i) { return st[i] === Math.floor(i / 9); }); };
      var alpha = UMOVES.concat([{ kind: 'sune', moves: ['R', 'U', "R'", 'U', 'R', 'U2', "R'", 'U'] }]);
      var items = bfsMacros(s, alpha, goal, 8);
      if (!items) throw new Error('yedges');
      s = apply(s, flat(items.map(function (x) { return { moves: x.moves, repeat: 1 }; })));
      var merged = mergeItems(items);
      if (merged.length) steps.push(stepOf('yedges', {}, merged));
    })();

    // ---- 6. felső sarkok a helyükre (elforgatva még lehetnek) ----
    (function () {
      var corners = [[F, R], [R, B], [B, L], [L, F]].map(function (p) { return [U, p[0], p[1]]; });
      var edgeFl = [slot([U, F])[1], slot([U, R])[1], slot([U, B])[1], slot([U, L])[1]];
      var goal = function (st) {
        if (!edgeFl.every(function (i) { return st[i] === Math.floor(i / 9); })) return false;
        return corners.every(function (fc) {
          var cols = slot(fc).map(function (i) { return st[i]; }).sort().join('');
          return cols === fc.slice().sort().join('');
        });
      };
      var alpha = UMOVES.concat([{ kind: 'cyc', moves: ['U', 'R', "U'", "L'", 'U', "R'", "U'", 'L'] },
        { kind: 'cyc', moves: Cube.invertAlg(['U', 'R', "U'", "L'", 'U', "R'", "U'", 'L']) }]);
      var items = bfsMacros(s, alpha, goal, 8);
      if (!items) throw new Error('ycpos');
      s = apply(s, flat(items.map(function (x) { return { moves: x.moves, repeat: 1 }; })));
      var merged = mergeItems(items);
      if (merged.length) steps.push(stepOf('ycpos', {}, merged));
    })();

    // ---- 7. felső sarkok elforgatása ----
    (function () {
      var urf = slot([U, F, R])[0];
      var items = [];
      var twistA = ["R'", "D'", 'R', 'D'], twistB = ["D'", "R'", 'D', 'R'];
      for (var c = 0; c < 4; c++) {
        // a kisebb ismétlésszámú irányt választjuk
        var best = null;
        [twistA, twistB].forEach(function (tw) {
          var t = s, n = 0;
          while (t[urf] !== U && n < 7) { t = apply(t, tw); n++; }
          if (t[urf] === U && (!best || n < best.n)) best = { tw: tw, n: n };
        });
        if (!best) throw new Error('ycori');
        for (var q0 = 0; q0 < best.n; q0++) { s = apply(s, best.tw); items.push({ kind: 'twist', moves: best.tw.slice() }); }
        s = apply(s, ['U']);
        items.push({ kind: 'u', moves: ['U'] });
      }
      // az utolsó réteg-illesztés: alsó és felső réteg forgatása
      var found = null;
      for (var du = 0; du < 4 && !found; du++) for (var dd = 0; dd < 4 && !found; dd++) {
        var t = s;
        var mv = [];
        for (var q = 0; q < du; q++) mv.push('U');
        for (var q2 = 0; q2 < dd; q2++) mv.push('D');
        t = apply(t, mv);
        if (Cube.isSolved(t)) found = mv;
      }
      if (!found) throw new Error('final');
      s = apply(s, found);
      var merged = mergeItems(items);
      var ali = [];
      var nu = found.filter(function (m) { return m === 'U'; }).length;
      var nd = found.length - nu;
      var uSimple = simplifyU(Array(nu).fill('U'));
      var dSimple = nd === 0 ? [] : nd === 1 ? ['D'] : nd === 2 ? ['D2'] : ["D'"];
      if (uSimple.length) ali.push({ kind: 'align', moves: uSimple, repeat: 1 });
      if (dSimple.length) ali.push({ kind: 'align', moves: dSimple, repeat: 1 });
      // a 4 db U-fordítás a ciklus végén összegezve nulla: a végső U-t a merged lista már tartalmazza
      var finalItems = merged.concat(ali);
      if (finalItems.length) steps.push(stepOf('ycori', {}, finalItems));
    })();

    var all = [];
    steps.forEach(function (st) { all = all.concat(st.moves); });
    var chk = apply(state0, all);
    if (!Cube.isSolved(chk)) return fail('final-check');
    return { ok: true, steps: steps, moves: all, total: all.length };
  }

  var API = { solve: solve };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Solver = API;
})(typeof window !== 'undefined' ? window : globalThis);
