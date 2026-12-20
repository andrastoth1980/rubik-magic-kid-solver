/* Rubik-kocka modell: 54 matrica, lapsorrend U R F D L B, laponként 9 (sor-folytonos).
   Egy matrica értéke a "színe": annak a lapnak a száma (0..5), amelynek a közepén van a megoldott kockán.
   Koordináták: x jobbra, y fel, z a néző felé. */
(function (root) {
  'use strict';
  var FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
  var NORMAL = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
  var CENTER = [4, 13, 22, 31, 40, 49];

  function facePos(f, r, c) {
    switch (f) {
      case 'U': return [c - 1, 1, r - 1];
      case 'D': return [c - 1, -1, 1 - r];
      case 'F': return [c - 1, 1 - r, 1];
      case 'B': return [1 - c, 1 - r, -1];
      case 'R': return [1, 1 - r, 1 - c];
      case 'L': return [-1, 1 - r, c - 1];
    }
  }

  var FL = []; // {face, pos, normal}
  var KEY = {};
  function k(p, n) { return p.join(',') + '|' + n.join(','); }
  FACES.forEach(function (f, fi) {
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      var o = { face: fi, pos: facePos(f, r, c), normal: NORMAL[f] };
      FL[fi * 9 + r * 3 + c] = o;
      KEY[k(o.pos, o.normal)] = fi * 9 + r * 3 + c;
    }
  });

  function find(pos, normal) { return KEY[k(pos, normal)]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  // óramutató járása szerint (kívülről nézve) = -90 fok a kifelé mutató tengely körül
  function rotCW(n, v) {
    var c = cross(n, v), d = dot(n, v);
    return [-c[0] + n[0] * d, -c[1] + n[1] * d, -c[2] + n[2] * d];
  }

  var DEST = {}; // DEST['R'] = tömb: i. matrica hová kerül
  FACES.forEach(function (f) {
    var n = NORMAL[f], d = [];
    for (var i = 0; i < 54; i++) {
      if (dot(FL[i].pos, n) === 1) d[i] = find(rotCW(n, FL[i].pos), rotCW(n, FL[i].normal));
      else d[i] = i;
    }
    DEST[f] = d;
  });
  function invert(d) { var o = []; for (var i = 0; i < 54; i++) o[d[i]] = i; return o; }
  function compose(a, b) { var o = []; for (var i = 0; i < 54; i++) o[i] = b[a[i]]; return o; } // előbb a, aztán b
  var MOVEPERM = {};
  FACES.forEach(function (f) {
    MOVEPERM[f] = DEST[f];
    MOVEPERM[f + "'"] = invert(DEST[f]);
    MOVEPERM[f + '2'] = compose(DEST[f], DEST[f]);
  });
  var ALL_MOVES = Object.keys(MOVEPERM);

  function solved() { var s = []; for (var i = 0; i < 54; i++) s[i] = Math.floor(i / 9); return s; }
  function applyMove(s, m) {
    var p = MOVEPERM[m]; if (!p) throw new Error('rossz lépés: ' + m);
    var o = new Array(54);
    for (var i = 0; i < 54; i++) o[p[i]] = s[i];
    return o;
  }
  function parse(a) { return typeof a === 'string' ? a.split(/\s+/).filter(Boolean) : a; }
  function applyAlg(s, a) { parse(a).forEach(function (m) { s = applyMove(s, m); }); return s; }
  function invertMove(m) { return m.length === 1 ? m + "'" : (m[1] === "'" ? m[0] : m); }
  function invertAlg(a) { return parse(a).slice().reverse().map(invertMove); }
  function isSolved(s) { for (var i = 0; i < 54; i++) if (s[i] !== Math.floor(i / 9)) return false; return true; }

  /* --- Érvényesség: darabok, csavarás, fordítás, paritás --- */
  var EDGE_POS = [], CORNER_POS = [];
  (function () {
    for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++) {
      var nz = (x ? 1 : 0) + (y ? 1 : 0) + (z ? 1 : 0);
      if (nz === 2) EDGE_POS.push([x, y, z]);
      if (nz === 3) CORNER_POS.push([x, y, z]);
    }
  })();
  function facelets(pos) {
    var out = [];
    FACES.forEach(function (f) { if (dot(pos, NORMAL[f]) === 1) out.push(find(pos, NORMAL[f])); });
    return out; // lapsorrendben
  }
  function setKey(a) { return a.slice().sort(function (x, y) { return x - y; }).join(''); }
  function perm_parity(p) {
    var seen = [], par = 0;
    for (var i = 0; i < p.length; i++) {
      if (seen[i]) continue;
      var len = 0, j = i;
      while (!seen[j]) { seen[j] = true; j = p[j]; len++; }
      if (len % 2 === 0) par ^= 1;
    }
    return par;
  }
  /* Egy darab (él: 2, sarok: 3, közép: 1 matrica) matricáinak indexei: az azonos cellapozíciójú matricák. */
  var PIECE_OF = [];
  (function () { for (var i = 0; i < 54; i++) { var p = []; for (var j = 0; j < 54; j++) if (FL[j].pos.join() === FL[i].pos.join()) p.push(j); PIECE_OF[i] = p; } })();
  function pieceOf(i) { return PIECE_OF[i].slice(); }
  /* A darab elforgatása/megfordítása a helyén: sarok = a 3 matrica színének ciklikus körbeforgatása (csavarás), él = a 2 szín cseréje (fordítás).
     Valódi kockán ez csak szétszedéssel lehetséges; a szerkesztő ezzel lehet javítani, ha egy sarkot/élt rosszul adtak meg. */
  function turnPiece(s, i) {
    var p = PIECE_OF[i], o = s.slice();
    if (p.length === 3) { o[p[0]] = s[p[1]]; o[p[1]] = s[p[2]]; o[p[2]] = s[p[0]]; }
    else if (p.length === 2) { o[p[0]] = s[p[1]]; o[p[1]] = s[p[0]]; }
    return o;
  }

  /* Előszámított táblák (helyenként egyszer): a validate() sokszor fut (pl. 4096 tájolás), ezért nem építünk újra semmit hívásonként. */
  var TABLES = {};
  function firstIdxOf(fl) { // él: a hely "elsődleges" matricája (U/D lap, különben F/B lap)
    var fi2 = fl.map(function (f) { return FL[f].face; });
    var q3 = fi2.findIndex(function (f) { return f === 0 || f === 3; });
    if (q3 < 0) q3 = fi2.findIndex(function (f) { return f === 2 || f === 5; });
    return q3;
  }
  function tablesFor(posList, size) {
    if (TABLES[size]) return TABLES[size];
    var T = { homeIdx: {}, fsList: posList.map(facelets), cyc: [], homeCols: [], firstIdx: [], homeFirst: [] };
    posList.forEach(function (p, idx) {
      var fs = T.fsList[idx], m = 0;
      fs.forEach(function (f) { m |= 1 << FL[f].face; });
      T.homeIdx[m] = idx;
      var n = fs.map(function (f) { return FL[f].normal; });
      T.cyc[idx] = dot(cross(n[0], n[1]), p) > 0 ? [0, 1, 2] : [0, 2, 1];
      if (size === 3) T.homeCols[idx] = T.cyc[idx].map(function (ix) { return FL[fs[ix]].face; });
      else { T.firstIdx[idx] = firstIdxOf(fs); T.homeFirst[idx] = FL[fs[T.firstIdx[idx]]].face; }
    });
    return (TABLES[size] = T);
  }
  /* Visszaad: {ok:true} vagy {ok:false, code:'count'|'piece'|'twist'|'flip'|'swap'} */
  function validate(s) {
    var cnt = [0, 0, 0, 0, 0, 0], i;
    if (!Array.isArray(s) || s.length !== 54) return { ok: false, code: 'count' };
    for (i = 0; i < 54; i++) {
      if (typeof s[i] !== 'number' || s[i] !== Math.floor(s[i]) || s[i] < 0 || s[i] > 5) return { ok: false, code: 'count' };
      cnt[s[i]]++;
    }
    for (i = 0; i < 6; i++) if (cnt[i] !== 9) return { ok: false, code: 'count', counts: cnt };
    for (i = 0; i < 6; i++) if (s[CENTER[i]] !== i) return { ok: false, code: 'count', counts: cnt };
    var bad = []; // a hibás darabok matricái (a 'piece' hibához)
    var oriented = []; // a nem alap-tájolású (csavart sarok / fordított él) darabok matricái (a 'twist'/'flip' hibához: ezek a gyanús darabok)
    function build(posList, size) {
      var T = tablesFor(posList, size), homeIdx = T.homeIdx, orient = [];
      var used = {}, usedFs = {}, perm = [], failed = false;
      for (var a = 0; a < posList.length; a++) {
        var fs = T.fsList[a];
        var cols = fs.map(function (f) { return s[f]; });
        var cm = 0; for (var qq = 0; qq < cols.length; qq++) cm |= 1 << cols[qq]; // színhalmaz bitmaszkja (ismétlődő szín kevesebb bitet ad: nem létező darab)
        var h = homeIdx[cm];
        if (h === undefined || used[h]) {
          bad.push.apply(bad, fs); if (h !== undefined && usedFs[h]) bad.push.apply(bad, usedFs[h]); // ütközésnél mindkét példány
          failed = true; perm.push(0); orient.push(0); continue;
        }
        used[h] = true; usedFs[h] = fs; perm.push(h);
        // fordulat: az U/D-színű (0 vagy 3) matrica helye; élnél az U/D, ill. F/B szín
        var o;
        if (size === 3) {
          var ud = -1;
          for (var q = 0; q < 3; q++) if (cols[q] === 0 || cols[q] === 3) ud = q;
          // fs lapsorrend szerinti; a ciklikus sorrendet a normálisok keresztszorzata adja
          var order = T.cyc[a];
          var slotUD = -1;
          for (var q2 = 0; q2 < 3; q2++) { var fc = FL[fs[q2]].face; if (fc === 0 || fc === 3) slotUD = q2; }
          o = ((order.indexOf(ud) - order.indexOf(slotUD)) % 3 + 3) % 3;
          // a három szín ciklikus sorrendje egyezzen a hazai hely sorrendjével (tükrözött sarok nem létezik)
          var homeCols = T.homeCols[h];
          var curCols = order.map(function (ix) { return cols[ix]; });
          var sh = curCols.indexOf(homeCols[0]);
          if (sh < 0 || curCols[(sh + 1) % 3] !== homeCols[1] || curCols[(sh + 2) % 3] !== homeCols[2]) { bad.push.apply(bad, fs); failed = true; orient.push(0); continue; }
        } else {
          // él: a hely "elsődleges" matricája (U/D lap, különben F/B lap) legyen a darab elsődleges színe
          o = (cols[T.firstIdx[a]] === T.homeFirst[h]) ? 0 : 1;
        }
        if (o !== 0) oriented.push({ size: size, fs: fs });
        orient.push(o);
      }
      return failed ? null : { perm: perm, orient: orient };
    }
    var e = build(EDGE_POS, 2), c = build(CORNER_POS, 3);
    if (!e || !c) return { ok: false, code: 'piece', bad: bad };
    var ts = 0, fl = 0;
    c.orient.forEach(function (o) { ts += o; });
    e.orient.forEach(function (o) { fl += o; });
    function suspects(size) { var out = []; oriented.forEach(function (p) { if (p.size === size) out.push.apply(out, p.fs); }); return out; }
    if (ts % 3 !== 0) return { ok: false, code: 'twist', bad: suspects(3) };
    if (fl % 2 !== 0) return { ok: false, code: 'flip', bad: suspects(2) };
    if (perm_parity(e.perm) !== perm_parity(c.perm)) return { ok: false, code: 'swap' };
    return { ok: true };
  }

  var API = {
    FACES: FACES, NORMAL: NORMAL, CENTER: CENTER, FL: FL, find: find, dot: dot, cross: cross,
    MOVEPERM: MOVEPERM, ALL_MOVES: ALL_MOVES, solved: solved, applyMove: applyMove, applyAlg: applyAlg,
    parse: parse, invertMove: invertMove, invertAlg: invertAlg, isSolved: isSolved, validate: validate,
    facelets: facelets, pieceOf: pieceOf, turnPiece: turnPiece
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Cube = API;
})(typeof window !== 'undefined' ? window : globalThis);
