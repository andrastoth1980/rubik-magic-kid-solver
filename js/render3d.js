/* 3D kocka CSS-sel (a 27 kiskocka egyenként) + lapos hálónézet. */
(function (root) {
  'use strict';
  var Cube = (typeof module !== 'undefined' && module.exports) ? require('./cube.js') : root.Cube;
  var PALETTE = ['#f4d000', '#ff7f1e', '#16a34a', '#f5f5f5', '#d62839', '#1d5fd6']; // lapszám szerint: sárga narancs zöld fehér piros kék
  var GREY = '#9aa3ad';
  var FACE_CSS = { F: 'translateZ(CS)', B: 'rotateY(180deg) translateZ(CS)', R: 'rotateY(90deg) translateZ(CS)', L: 'rotateY(-90deg) translateZ(CS)', U: 'rotateX(90deg) translateZ(CS)', D: 'rotateX(-90deg) translateZ(CS)' };

  function CubeView(host, opts) {
    opts = opts || {};
    var S = opts.size || 56, self = this;
    this.S = S;
    host.innerHTML = '<div class="cv-scene"><div class="cv-cube"></div></div>';
    this.scene = host.firstChild;
    if (opts.mini) host.firstChild.classList.add('mini');
    this.cube = this.scene.firstChild;
    this.rx = -28; this.ry = -38;
    this.cubies = [];
    this.state = Cube.solved();
    this.busy = false;
    this.speed = 1;
    for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++) {
      var el = document.createElement('div');
      el.className = 'cv-cubie';
      var c = { el: el, pos: [x, y, z], faces: {} };
      Cube.FACES.forEach(function (f) {
        var n = Cube.NORMAL[f];
        if (n[0] * c.pos[0] + n[1] * c.pos[1] + n[2] * c.pos[2] !== 1) return;
        var fe = document.createElement('div');
        fe.className = 'cv-f';
        fe.style.cssText = 'width:' + S + 'px;height:' + S + 'px;left:' + (-S / 2) + 'px;top:' + (-S / 2) + 'px;transform:' + FACE_CSS[f].replace('CS', (S / 2) + 'px');
        var st = document.createElement('div');
        st.className = 'cv-st';
        fe.appendChild(st);
        el.appendChild(fe);
        c.faces[f] = { el: st, idx: Cube.find(c.pos, n) };
      });
      this.cube.appendChild(el);
      this.cubies.push(c);
    }
    this.place();
    this.applyView();
    if (opts.mini) { this.scene.setAttribute('aria-hidden', 'true'); return; } // díszítő ábra: nem fókuszálható, nincs kezelő
    // húzással forgatható a nézet
    var drag = null;
    this.scene.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY }; try { self.scene.setPointerCapture(e.pointerId); } catch (_) { } });
    this.scene.addEventListener('pointermove', function (e) {
      if (!drag) return;
      self.ry += (e.clientX - drag.x) * 0.5; self.rx -= (e.clientY - drag.y) * 0.5;
      self.rx = Math.max(-80, Math.min(80, self.rx));
      drag = { x: e.clientX, y: e.clientY }; self.applyView();
    });
    var end = function () { drag = null; };
    this.scene.addEventListener('pointerup', end); this.scene.addEventListener('pointercancel', end);
    // billentyűzettel is forgatható (nyilak), Home: alapnézet
    this.scene.tabIndex = 0; this.scene.setAttribute('role', 'img');
    this.scene.addEventListener('keydown', function (e) {
      var k = e.key, d = 10;
      if (k === 'ArrowLeft') self.ry -= d; else if (k === 'ArrowRight') self.ry += d;
      else if (k === 'ArrowUp') self.rx = Math.min(80, self.rx + d); else if (k === 'ArrowDown') self.rx = Math.max(-80, self.rx - d);
      else if (k === 'Home') { self.rx = -28; self.ry = -38; } else return;
      e.preventDefault(); self.applyView();
    });
  }
  CubeView.prototype.applyView = function () { this.cube.style.transform = 'rotateX(' + this.rx + 'deg) rotateY(' + this.ry + 'deg)'; };
  CubeView.prototype.cubieTransform = function (c, extra) {
    var S = this.S;
    return (extra || '') + ' translate3d(' + (c.pos[0] * S) + 'px,' + (-c.pos[1] * S) + 'px,' + (c.pos[2] * S) + 'px)';
  };
  CubeView.prototype.place = function () {
    var self = this;
    this.cubies.forEach(function (c) { c.el.style.transition = 'none'; c.el.style.transform = self.cubieTransform(c); });
  };
  CubeView.prototype.setState = function (state) {
    this.state = state.slice();
    this.cubies.forEach(function (c) {
      Object.keys(c.faces).forEach(function (f) {
        var v = state[c.faces[f].idx];
        c.faces[f].el.style.background = (v >= 0 && v <= 5) ? PALETTE[v] : GREY;
      });
    });
    this.place();
  };
  /* egy lépés animációja; Promise */
  CubeView.prototype.move = function (m, ms, token) {
    var self = this, f = m[0], mod = m.length > 1 ? m[1] : '';
    var turns = mod === "'" ? -1 : mod === '2' ? 2 : 1;
    var n = Cube.NORMAL[f], k = n[0] ? 0 : n[1] ? 1 : 2, sg = n[k];
    var phi = -90 * sg * turns;                 // jobbsodrású forgatás a (saját) tengely körül
    var theta = (k === 1) ? phi : -phi;         // CSS: y lefelé, ezért x és z előjele fordul
    var axis = 'XYZ'[k];
    var dur = (ms || 450) * (Math.abs(turns) === 2 ? 1.5 : 1);
    var layer = this.cubies.filter(function (c) { return c.pos[k] === sg; });
    if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) dur = 60; // csökkentett mozgás: gyakorlatilag azonnali
    return new Promise(function (resolve) {
      // a kezdő és a cél átalakítás szerkezete azonos (rotate + translate), különben a böngésző mátrixot interpolál,
      // és a kiskockák körív helyett húron mozognak (félúton a tengelytől mért távolság ~29%-kal kisebb)
      layer.forEach(function (c) {
        c.el.style.transition = 'none';
        c.el.style.transform = self.cubieTransform(c, 'rotate' + axis + '(0deg)');
      });
      void self.cube.offsetWidth; // a kezdőállapot érvényesítése
      layer.forEach(function (c) {
        c.el.style.transition = 'transform ' + dur + 'ms ease-in-out';
        c.el.style.transform = self.cubieTransform(c, 'rotate' + axis + '(' + theta + 'deg)');
      });
      setTimeout(function () {
        if (token && token.stop) return resolve(false); // közben leállították/újraindították: ne módosítsuk az új animáció állapotát
        self.setState(Cube.applyMove(self.state, m));
        resolve(true);
      }, dur + 30);
    });
  };
  /* kiemeli azt a réteget, amelyik a következő mozdulatnál fordul (m === null: kiemelés törlése) */
  CubeView.prototype.highlight = function (m) {
    this.cubies.forEach(function (c) { Object.keys(c.faces).forEach(function (f) { c.faces[f].el.classList.remove('cv-hl'); }); });
    if (!m) return;
    var n = Cube.NORMAL[m[0]], k = n[0] ? 0 : n[1] ? 1 : 2, sg = n[k];
    this.cubies.forEach(function (c) {
      if (c.pos[k] !== sg) return;
      Object.keys(c.faces).forEach(function (f) { c.faces[f].el.classList.add('cv-hl'); });
    });
  };
  /* megjelöl néhány matricát (index szerint) */
  CubeView.prototype.mark = function (idxs) {
    this.cubies.forEach(function (c) { Object.keys(c.faces).forEach(function (f) { c.faces[f].el.classList.toggle('cv-hl', idxs.indexOf(c.faces[f].idx) >= 0); }); });
  };
  /* több lépés egymás után; onStep(i) minden lépés előtt; cancelToken: {stop:false} */
  CubeView.prototype.play = function (moves, onStep, token, ms) {
    var self = this, i = 0;
    return new Promise(function (resolve) {
      (function next() {
        if (token && token.stop) return resolve(false);
        if (i >= moves.length) return resolve(true);
        if (onStep) onStep(i);
        self.move(moves[i], ms, token).then(function (ok) { if (!ok || (token && token.stop)) return resolve(false); i++; setTimeout(next, 80); });
      })();
    });
  };

  /* lapos háló: U felül, L F R B középen, D alul */
  function renderNet(host, state, opts) {
    opts = opts || {};
    var lay = { U: [3, 0], L: [0, 3], F: [3, 3], R: [6, 3], B: [9, 3], D: [3, 6] };
    var html = '<div class="net"' + (opts.onTap ? '' : ' aria-hidden="true"') + '>';
    Cube.FACES.forEach(function (f, fi) {
      var o = lay[f];
      html += '<div class="net-face" style="grid-column:' + (o[0] + 1) + ' / span 3;grid-row:' + (o[1] + 1) + ' / span 3">';
      for (var i = 0; i < 9; i++) {
        var idx = fi * 9 + i, v = state[idx], center = i === 4;
        var cls = (center ? ' center' : '') + (opts.bad && opts.bad.indexOf(idx) >= 0 ? ' bad' : '') + (opts.hint && opts.hint.indexOf(idx) >= 0 ? ' hint' : '') + (opts.sel === idx ? ' sel' : '');
        var cname = (v >= 0 && v <= 5 && root.I18n) ? root.I18n.color(v) : '';
        // koppintás nélküli (csak megjelenítő) háló: nem fókuszálható elemek, hogy a billentyűzet ne akadjon el 48 halott gombon
        if (opts.onTap) html += '<button type="button" class="net-st' + cls + '" data-i="' + idx + '" style="background:' + ((v >= 0 && v <= 5) ? PALETTE[v] : GREY) + '"' + (center ? ' disabled' : '') + ' aria-label="' + f + (i + 1) + (cname ? ': ' + cname : '') + '"></button>';
        else html += '<div class="net-st' + cls + '" data-i="' + idx + '" style="background:' + ((v >= 0 && v <= 5) ? PALETTE[v] : GREY) + ';cursor:default"></div>';
      }
      html += '</div>';
    });
    html += '</div>';
    // a billentyűzetfókusz ne vesszen el az újrarajzolásnál
    var focusIdx = (typeof document !== 'undefined' && document.activeElement && host.contains(document.activeElement)) ? document.activeElement.getAttribute('data-i') : null;
    host.innerHTML = html;
    if (focusIdx !== null) { var fb = host.querySelector('[data-i="' + focusIdx + '"]'); if (fb && !fb.disabled) fb.focus(); }
    if (opts.onTap) host.querySelectorAll('.net-st:not(.center)').forEach(function (b) {
      b.addEventListener('click', function () { opts.onTap(+b.getAttribute('data-i'), b); });
    });
  }

  var API = { CubeView: CubeView, renderNet: renderNet, PALETTE: PALETTE };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Render3D = API;
})(typeof window !== 'undefined' ? window : globalThis);
