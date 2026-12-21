/* Rövid megoldás (legtöbbször 19-22 mozdulat) kétfázisú kereséssel.
   1. fázis: minden sarok és él jó irányba áll, a középső réteg élei a középső rétegben vannak; 2. fázis: csak U, D és fél fordulatok.
   A táblák egyszer épülnek fel (kb. 1 mp), ezért böngészőben háttérszálon (Worker) fut; ugyanez a fájl a Worker programja is. */
(function (root) {
  'use strict';
  var isNode = typeof module !== 'undefined' && module.exports;
  var isWorker = !isNode && typeof window === 'undefined' && typeof importScripts === 'function';
  if (isWorker) importScripts('cube.js' + (root.location.search || ''));
  var Cube = isNode ? require('./cube.js') : root.Cube;

  var MOVES = []; ['U', 'R', 'F', 'D', 'L', 'B'].forEach(function (f) { MOVES.push(f, f + '2', f + "'"); });
  var P2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16]; // U* D* R2 F2 L2 B2
  var CF = [], EF = []; // helyenként a matricák: sarok = U/D matrica, majd óramutató szerint; él = elsődleges (U/D, különben F/B) matrica, majd a másik

  (function () {
    var cs = [], es = [];
    for (var y = 1; y >= -1; y--) for (var x = -1; x <= 1; x++) for (var z = -1; z <= 1; z++) {
      var n = Math.abs(x) + Math.abs(y) + Math.abs(z);
      if (n === 3) cs.push([x, y, z]);
      if (n === 2) es.push([x, y, z]);
    }
    es.sort(function (a, b) { return (a[1] === 0) - (b[1] === 0); }); // a középső réteg 4 éle a végére (8..11)
    var face = function (i) { return Cube.FL[i].face; }, nor = function (i) { return Cube.FL[i].normal; };
    cs.forEach(function (p) {
      var f = Cube.facelets(p), a = f.filter(function (i) { return face(i) === 0 || face(i) === 3; })[0];
      var r = f.filter(function (i) { return i !== a; });
      CF.push(Cube.dot(Cube.cross(nor(a), nor(r[0])), p) > 0 ? [a, r[0], r[1]] : [a, r[1], r[0]]);
    });
    es.forEach(function (p) {
      var f = Cube.facelets(p);
      var a = f.filter(function (i) { return p[1] ? (face(i) === 0 || face(i) === 3) : (face(i) === 2 || face(i) === 5); })[0];
      EF.push([a, f[0] === a ? f[1] : f[0]]);
    });
  })();

  function toCubie(s) {
    var c = { cp: [], co: [], ep: [], eo: [] }, i, h, o;
    var fc = function (i) { return Cube.FL[i].face; };
    for (i = 0; i < 8; i++) for (h = 0; h < 8; h++) for (o = 0; o < 3; o++)
      if (s[CF[i][o]] === fc(CF[h][0]) && s[CF[i][(o + 1) % 3]] === fc(CF[h][1]) && s[CF[i][(o + 2) % 3]] === fc(CF[h][2])) { c.cp[i] = h; c.co[i] = o; }
    for (i = 0; i < 12; i++) for (h = 0; h < 12; h++) for (o = 0; o < 2; o++)
      if (s[EF[i][o]] === fc(EF[h][0]) && s[EF[i][1 - o]] === fc(EF[h][1])) { c.ep[i] = h; c.eo[i] = o; }
    return c;
  }
  var MC = MOVES.map(function (m) { return toCubie(Cube.applyMove(Cube.solved(), m)); });
  function mul(a, m) { // az a állás után az m mozdulat
    var r = { cp: [], co: [], ep: [], eo: [] }, i;
    for (i = 0; i < 8; i++) { r.cp[i] = a.cp[m.cp[i]]; r.co[i] = (a.co[m.cp[i]] + m.co[i]) % 3; }
    for (i = 0; i < 12; i++) { r.ep[i] = a.ep[m.ep[i]]; r.eo[i] = (a.eo[m.ep[i]] + m.eo[i]) % 2; }
    return r;
  }

  /* ---- koordináták ---- */
  function encTwist(co) { var t = 0; for (var i = 0; i < 7; i++) t = t * 3 + co[i]; return t; }
  function decTwist(t) { var c = [], s = 0; for (var i = 6; i >= 0; i--) { c[i] = t % 3; s += c[i]; t = (t - c[i]) / 3; } c[7] = (3 - s % 3) % 3; return c; }
  function encFlip(eo) { var t = 0; for (var i = 0; i < 11; i++) t = t * 2 + eo[i]; return t; }
  function decFlip(t) { var c = [], s = 0; for (var i = 10; i >= 0; i--) { c[i] = t & 1; s += c[i]; t >>= 1; } c[11] = s & 1; return c; }
  var SL = [], SLI = {}; // melyik 4 helyen vannak a középső réteg élei (12 alatt a 4)
  for (var mk = 0; mk < 4096; mk++) { var bc = 0; for (var bb = 0; bb < 12; bb++) bc += mk >> bb & 1; if (bc === 4) { SLI[mk] = SL.length; SL.push(mk); } }
  function encSlice(ep) { var m = 0; for (var i = 0; i < 12; i++) if (ep[i] >= 8) m |= 1 << i; return SLI[m]; }
  var SLICE0 = SLI[0xF00];
  function encPerm(p, off, n) { var r = 0; for (var i = 0; i < n; i++) { var c = 0; for (var j = i + 1; j < n; j++) if (p[off + j] < p[off + i]) c++; r = r * (n - i) + c; } return r; }
  function decPerm(r, n) {
    var d = [], i; for (i = n - 1; i >= 0; i--) { d[i] = r % (n - i); r = Math.floor(r / (n - i)); }
    var left = [], p = []; for (i = 0; i < n; i++) left.push(i);
    for (i = 0; i < n; i++) p.push(left.splice(d[i], 1)[0]);
    return p;
  }

  var T = null;
  function moveTable(n, moves, dec, enc) {
    var t = new Uint16Array(n * moves.length);
    for (var i = 0; i < n; i++) { var c = dec(i); for (var k = 0; k < moves.length; k++) t[i * moves.length + k] = enc(c, MC[moves[k]]); }
    return t;
  }
  function prune(nA, nB, tA, tB, k, start) { // két koordináta együttes távolsága a céltól
    var d = new Int8Array(nA * nB).fill(-1), q = new Uint32Array(nA * nB), h = 0, e = 0;
    d[start] = 0; q[e++] = start;
    while (h < e) {
      var x = q[h++], b = x % nB, a = (x - b) / nB, dd = d[x] + 1;
      for (var m = 0; m < k; m++) { var y = tA[a * k + m] * nB + tB[b * k + m]; if (d[y] < 0) { d[y] = dd; q[e++] = y; } }
    }
    return d;
  }
  function init() {
    if (T) return T;
    var all = MOVES.map(function (_, i) { return i; }), i;
    var id12 = []; for (i = 0; i < 12; i++) id12.push(i);
    var t = {};
    t.tw = moveTable(2187, all, decTwist, function (co, m) { var r = []; for (var i = 0; i < 8; i++) r[i] = (co[m.cp[i]] + m.co[i]) % 3; return encTwist(r); });
    t.fl = moveTable(2048, all, decFlip, function (eo, m) { var r = []; for (var i = 0; i < 12; i++) r[i] = (eo[m.ep[i]] + m.eo[i]) % 2; return encFlip(r); });
    t.sl = moveTable(495, all, function (x) { return SL[x]; }, function (mask, m) { var r = 0; for (var i = 0; i < 12; i++) if (mask >> m.ep[i] & 1) r |= 1 << i; return SLI[r]; });
    t.cp = moveTable(40320, P2, function (x) { return decPerm(x, 8); }, function (p, m) { var r = []; for (var i = 0; i < 8; i++) r[i] = p[m.cp[i]]; return encPerm(r, 0, 8); });
    t.ep = moveTable(40320, P2, function (x) { return decPerm(x, 8); }, function (p, m) { var r = []; for (var i = 0; i < 8; i++) r[i] = p[m.ep[i]]; return encPerm(r, 0, 8); });
    t.sp = moveTable(24, P2, function (x) { return decPerm(x, 4); }, function (p, m) { var r = []; for (var i = 0; i < 4; i++) r[i] = p[m.ep[8 + i] - 8]; return encPerm(r, 0, 4); });
    t.pTS = prune(2187, 495, t.tw, t.sl, 18, SLICE0);
    t.pFS = prune(2048, 495, t.fl, t.sl, 18, SLICE0);
    t.pCS = prune(40320, 24, t.cp, t.sp, 10, 0);
    t.pES = prune(40320, 24, t.ep, t.sp, 10, 0);
    return (T = t);
  }

  // ugyanaz a lap kétszer egymás után, ill. szemközti lapok fordított sorrendben: felesleges
  function skip(last, f) { return last === f || last - 3 === f; }

  /* Visszaad: {ok, moves} – a legrövidebb, amit az időkereten belül talál */
  function solve(state, opts) {
    var v = Cube.validate(state); if (!v.ok) return { ok: false, code: v.code };
    if (Cube.isSolved(state)) return { ok: true, moves: [] };
    var t = init(), start = toCubie(state), budget = (opts && opts.ms) || 600, good = (opts && opts.good) || 20;
    var t0 = Date.now(), best = null, path = [], nodes = 0, stop = false;

    function phase2(d1) {
      var c = start, i;
      for (i = 0; i < d1; i++) c = mul(c, MC[path[i]]);
      var cp = encPerm(c.cp, 0, 8), ep = encPerm(c.ep, 0, 8), sp = encPerm(c.ep, 8, 4);
      var max2 = best ? Math.min(10, best.length - 1 - d1) : 14, last = d1 ? Math.floor(path[d1 - 1] / 3) : -9;
      var tail = [];
      function rec(cp, ep, sp, left, last) {
        if (!left) return cp === 0 && ep === 0 && sp === 0;
        if ((++nodes & 4095) === 0 && best && Date.now() - t0 > budget) { stop = true; return false; }
        for (var k = 0; k < 10; k++) {
          var f = Math.floor(P2[k] / 3); if (skip(last, f)) continue;
          var a = t.cp[cp * 10 + k], b = t.ep[ep * 10 + k], s = t.sp[sp * 10 + k];
          if (t.pCS[a * 24 + s] >= left || t.pES[b * 24 + s] >= left) continue;
          tail.push(P2[k]); if (rec(a, b, s, left - 1, f)) return true; tail.pop();
          if (stop) return false;
        }
        return false;
      }
      for (var L = Math.max(t.pCS[cp * 24 + sp], t.pES[ep * 24 + sp]); L <= max2 && !stop; L++) {
        tail.length = 0;
        if (rec(cp, ep, sp, L, last)) { best = path.slice(0, d1).concat(tail); if (best.length <= good) stop = true; return; }
      }
    }
    function phase1(tw, fl, sl, d, left, last) {
      if (!left) { if (tw === 0 && fl === 0 && sl === SLICE0) phase2(d); return; }
      if ((++nodes & 4095) === 0 && best && Date.now() - t0 > budget) { stop = true; return; }
      for (var m = 0; m < 18 && !stop; m++) {
        var f = Math.floor(m / 3); if (skip(last, f)) continue;
        var a = t.tw[tw * 18 + m], b = t.fl[fl * 18 + m], s = t.sl[sl * 18 + m];
        if (t.pTS[a * 495 + s] >= left || t.pFS[b * 495 + s] >= left) continue;
        path[d] = m; phase1(a, b, s, d + 1, left - 1, f);
      }
    }
    var tw0 = encTwist(start.co), fl0 = encFlip(start.eo), sl0 = encSlice(start.ep);
    for (var d = 0; !stop && d <= 20 && (!best || d < best.length); d++) phase1(tw0, fl0, sl0, 0, d, -9);
    if (!best) return { ok: false, code: 'solver' };
    var moves = best.map(function (i) { return MOVES[i]; });
    return Cube.isSolved(Cube.applyAlg(state, moves)) ? { ok: true, moves: moves } : { ok: false, code: 'solver' };
  }

  if (isWorker) {
    root.onmessage = function (e) {
      if (e.data.warm) { init(); return; }
      var r; try { r = solve(e.data.state); } catch (x) { r = { ok: false, code: 'solver' }; }
      root.postMessage({ id: e.data.id, r: r });
    };
    return;
  }

  /* ---- böngésző: háttérszálon, ha lehet; különben a fő szálon ---- */
  var worker = null, workerBad = false, waiting = {}, nextId = 1;
  var SRC = (typeof document !== 'undefined' && document.currentScript) ? document.currentScript.src : '';
  function local(state, done) { setTimeout(function () { var r; try { r = solve(state); } catch (e) { r = { ok: false, code: 'solver' }; } done(r); }, 60); }
  function getWorker() {
    if (worker || workerBad) return worker;
    try {
      worker = new Worker(SRC);
      worker.onmessage = function (e) { var w = waiting[e.data.id]; delete waiting[e.data.id]; if (w) w.done(e.data.r); };
      worker.onerror = function () { workerBad = true; worker = null; var w = waiting; waiting = {}; Object.keys(w).forEach(function (k) { local(w[k].state, w[k].done); }); };
    } catch (e) { workerBad = true; worker = null; }
    return worker;
  }
  function warm() { var w = getWorker(); if (w) w.postMessage({ warm: true }); }
  function solveAsync(state) {
    return new Promise(function (done) {
      var w = getWorker(); if (!w) return local(state, done);
      var id = nextId++; waiting[id] = { state: state, done: done }; w.postMessage({ id: id, state: state });
    });
  }

  var API = { solve: solve, solveAsync: solveAsync, warm: warm, init: init };
  if (isNode) module.exports = API; else root.Fast = API;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : globalThis);
