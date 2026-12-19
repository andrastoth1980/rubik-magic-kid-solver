/* Sarok-nézet: a kockát egyik sarkával a kamera felé tartjuk, így egyszerre HÁROM oldal látszik (felül, balra lent, jobbra lent).
   Egy hatszög alakú sablont rajzolunk a képre; a 27 cella középpontját a sablon geometriájából számoljuk és ott mintát veszünk.
   Két átellenes sarok mind a hat oldalt megadja. Minden látható oldal (u, v) kerete úgy van választva, hogy a keret jobbsodrású legyen
   (kívülről nézve, mint egy szemből látott oldal): így a 3x3-as minta nem tükrözött, csak elforgatott lehet (a tájolást a Free keresi meg). */
(function (root) {
  'use strict';
  var C30 = Math.cos(Math.PI / 6), S30 = 0.5;
  var Vision = (typeof require === 'function' && typeof module !== 'undefined') ? require('./vision.js') : root.Vision;

  /* Pinhole-modell a (1,1,1) irányból nézett kockához (oldal = 2, a kocka közepe az origó): a kamera távolsága d (a kocka
     félélének többszöröse; Infinity = ortografikus/izometrikus). Visszaadja a 3D pontot a képre vetítő függvényt. */
  function projector(d) {
    var s3 = Math.sqrt(3), f = [-1 / s3, -1 / s3, -1 / s3], r = [f[1] * 0 - f[2] * 1 * -1, 0, 0]; // r = f x up (up = (0,1,0))
    r = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0]; // (−f2, 0, f0)
    var rl = Math.hypot(r[0], r[1], r[2]); r = r.map(function (q) { return q / rl; });
    var up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]; // r x f
    var dot = function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };
    var cp = isFinite(d) ? [d / s3, d / s3, d / s3] : null;
    return function (p) {
      if (!cp) return [dot(p, r), -dot(p, up)];
      var v = [p[0] - cp[0], p[1] - cp[1], p[2] - cp[2]], z = dot(v, f);
      return [dot(v, r) / z * d, -dot(v, up) / z * d];
    };
  }
  /* cx, cy: a legközelebbi csúcs (a hatszög középpontja) a képen; L: a hatszög csúcsainak átlagos sugara képpontban;
     opts.d: a feltételezett kameratávolság (alapérték 6,5 = kb. 3 kockaél távolság). Mind a 3 oldalhoz: 9 cellaközéppont (sor-folytonos,
     jobbsodrású keretben), a négyszög és a rácsvonalak. */
  var DEFAULT_D = 6; // mérve (tests/test_persp.js): d=5..6,5 között a legpontosabb, 5 kockaél-közeli távolságig is
  function geometry(cx, cy, L, opts) {
    var d = opts && opts.d !== undefined ? opts.d : DEFAULT_D, P = projector(d);
    var O3 = [1, 1, 1], O = P(O3);
    var hex3 = [[-1, 1, 1], [-1, 1, -1], [1, 1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]; // a hat szélső csúcs (a közeli él végpontjai + a távoli sarkok)
    var rad = hex3.map(function (p) { var q = P(p); return Math.hypot(q[0] - O[0], q[1] - O[1]); });
    var sc = L / (rad.reduce(function (a, b) { return a + b; }, 0) / 6);
    function img(p) { var q = P(p); return { x: cx + (q[0] - O[0]) * sc, y: cy + (q[1] - O[1]) * sc }; }
    // oldalak: normál, a két él az (1,1,1) csúcsból (3D irányvektorok, hosszuk 2)
    var defs = [{ dA: [0, -2, 0], dB: [-2, 0, 0] }, { dA: [0, -2, 0], dB: [0, 0, -2] }, { dA: [-2, 0, 0], dB: [0, 0, -2] }]; // elülső (bal lent), jobb, felső
    var faces = defs.map(function (e) {
      var o = img(O3), ea = img([O3[0] + e.dA[0], O3[1] + e.dA[1], O3[2] + e.dA[2]]), eb = img([O3[0] + e.dB[0], O3[1] + e.dB[1], O3[2] + e.dB[2]]);
      var ua = [ea.x - o.x, ea.y - o.y], ub = [eb.x - o.x, eb.y - o.y], cr = ua[0] * ub[1] - ua[1] * ub[0];
      var U3 = cr > 0 ? e.dA : e.dB, V3 = cr > 0 ? e.dB : e.dA; // jobbsodrású keret: cross(u, v) > 0 (a kép y tengelye lefelé)
      function at(s, t) { return img([O3[0] + U3[0] * s + V3[0] * t, O3[1] + U3[1] * s + V3[1] * t, O3[2] + U3[2] * s + V3[2] * t]); }
      var pts = [];
      for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) pts.push(at((c + 0.5) / 3, (r + 0.5) / 3));
      var poly = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], lines = [];
      for (var k = 1; k < 3; k++) { var q0 = at(k / 3, 0), q1 = at(k / 3, 1), q2 = at(0, k / 3), q3 = at(1, k / 3); lines.push([q0, q1], [q2, q3]); }
      var u = [poly[1].x - poly[0].x, poly[1].y - poly[0].y], v = [poly[3].x - poly[0].x, poly[3].y - poly[0].y];
      return { pts: pts, poly: poly, lines: lines, u: u, v: v };
    });
    var hex = hex3.map(img);
    return { faces: faces, hex: hex, L: L, cx: cx, cy: cy };
  }

  function med(a) { a.sort(function (x, y) { return x - y; }); return a[a.length >> 1]; }
  /* Mintavétel: minden cella körül kis négyzet mediánja. data/w/h: ImageData. Visszaad: 3 db 9 elemű [r,g,b] tömb. */
  function sample(data, w, h, geo) {
    var half = Math.max(1, geo.L / 3 * (geo.patch || 0.18)), out = [];
    geo.faces.forEach(function (f) {
      var face = [];
      f.pts.forEach(function (p) {
        var R = [], G = [], B = [], step = Math.max(1, Math.floor(half / 3));
        for (var y = Math.floor(p.y - half); y <= p.y + half; y += step) for (var x = Math.floor(p.x - half); x <= p.x + half; x += step) {
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          var o = (y * w + x) * 4; R.push(data[o]); G.push(data[o + 1]); B.push(data[o + 2]);
        }
        face.push(R.length ? [med(R), med(G), med(B)] : [0, 0, 0]);
      });
      out.push(face);
    });
    return out;
  }

  /* A 27 minta (3 oldal x 9) tényleg egy sarokból nézett kockának látszik-e: mindhárom oldal kockaszerű, a három közép különböző színű
     (és különböző névleges színhez tartozik), és legalább 3 különböző kockaszín látszik. */
  function looksLikeCorner(s27) {
    var near = 0, distinct = {}, okFaces = 0, i, f;
    for (f = 0; f < 3; f++) { var L = Vision.looksLikeFace(s27.slice(f * 9, f * 9 + 9)); near += L.near; if (L.face) okFaces++; }
    s27.forEach(function (c) { distinct[Vision.nominalGuess(c)] = 1; });
    var cs = [s27[4], s27[13], s27[22]], labs = cs.map(Vision.rgb2lab), apart = true;
    for (i = 0; i < 3; i++) for (var j = i + 1; j < 3; j++) if (Vision.dist(labs[i], labs[j]) < 18) apart = false;
    var guesses = {}; cs.forEach(function (c) { guesses[Vision.nominalGuess(c)] = 1; });
    var nd = Object.keys(distinct).length;
    return { ok: okFaces === 3 && apart && Object.keys(guesses).length === 3 && nd >= 3 && near >= 20, near: near, distinct: nd, apart: apart };
  }

  var API = { looksLikeCorner: looksLikeCorner, geometry: geometry, sample: sample, C30: C30, S30: S30 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Corner = API;
})(typeof window !== 'undefined' ? window : globalThis);
