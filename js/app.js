(function () {
  'use strict';
  var T = I18n.t, Cube = window.Cube, root = document.getElementById('app');
  var PAL = Render3D.PALETTE;

  var S = {
    screen: 'home', lang: 'en',
    stream: null, scanIdx: 0, scanned: [], pending: null,
    state: null, paint: 0, view: null, solution: null, stepIdx: 0, token: null, playing: false
  };
  // beolvasási sorrend és a "felül lévő középső négyzet" lapja
  var SCAN_ORDER = [{ f: 2, top: 0 }, { f: 1, top: 0 }, { f: 5, top: 0 }, { f: 4, top: 0 }, { f: 0, top: 5 }, { f: 3, top: 2 }];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function chip(face) { return '<span class="facechip" style="background:' + PAL[face] + '"></span>'; }
  function cname(face) { return chip(face) + '<b>' + esc(I18n.color(face)) + '</b>'; }
  function tc(key, faces) { // szöveg színnevekkel (a {a},{b},{c} helyén színes jelölő + név)
    var p = {}; Object.keys(faces).forEach(function (k) { p[k] = cname(faces[k]); });
    return T(key, p);
  }
  function stopCamera() { if (S.stream) { S.stream.getTracks().forEach(function (t) { t.stop(); }); S.stream = null; } }
  function stopPlay() { if (S.token) S.token.stop = true; S.token = null; S.playing = false; }

  function detectLang() {
    var saved = null; try { saved = localStorage.getItem('rubik-lang'); } catch (e) { }
    if (saved && I18n.D[saved]) return saved;
    var n = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return I18n.D[n] ? n : 'en';
  }
  function header() {
    var opts = I18n.LANGS.map(function (l) { return '<option value="' + l + '"' + (l === S.lang ? ' selected' : '') + '>' + I18n.NAMES[l] + '</option>'; }).join('');
    return '<header><h1>🧊 ' + esc(T('title')) + '</h1><label class="muted">' + esc(T('langLabel')) + ' <select id="lang">' + opts + '</select></label></header>';
  }
  function shell(inner) {
    root.innerHTML = header() + '<main>' + inner + '</main>';
    document.documentElement.lang = S.lang;
    document.title = T('title');
    document.getElementById('lang').addEventListener('change', function (e) {
      S.lang = e.target.value; I18n.setLang(S.lang);
      try { localStorage.setItem('rubik-lang', S.lang); } catch (_) { }
      go(S.screen, true);
    });
  }

  /* ---------- kezdőlap ---------- */
  function home() {
    stopCamera(); stopPlay();
    shell('<div class="card"><h2>' + esc(T('title')) + '</h2><p>' + esc(T('subtitle')) + '</p>' +
      '<button class="btn big" id="bCam">' + esc(T('btnCamera')) + '</button>' +
      '<button class="btn big sec" id="bMan">' + esc(T('btnManual')) + '</button>' +
      '<button class="btn big sec" id="bDemo">' + esc(T('btnDemo')) + '</button>' +
      '<p class="muted">🔒 ' + esc(T('privacy')) + '</p></div>' +
      '<div class="card"><details><summary>' + esc(T('helpTitle')) + '</summary><p>' + esc(T('helpBody')) + '</p></details></div>');
    document.getElementById('bCam').onclick = function () { S.scanIdx = 0; S.scanned = []; S.pending = null; go('scan'); };
    document.getElementById('bMan').onclick = function () {
      var st = []; for (var i = 0; i < 54; i++) st[i] = (i % 9 === 4) ? Math.floor(i / 9) : -1;
      S.state = st; go('check');
    };
    document.getElementById('bDemo').onclick = function () {
      var st = Cube.solved(), mv = Cube.ALL_MOVES;
      for (var j = 0; j < 30; j++) st = Cube.applyMove(st, mv[Math.floor(Math.random() * mv.length)]);
      S.state = st; startGuide();
    };
  }

  /* ---------- beolvasás ---------- */
  function scan() {
    stopPlay();
    var cur = SCAN_ORDER[S.scanIdx];
    var dots = SCAN_ORDER.map(function (o, i) { return '<b class="' + (i < S.scanIdx ? 'done' : i === S.scanIdx ? 'on' : '') + '"></b>'; }).join('');
    shell('<div class="card"><h2>' + esc(T('scanTitle')) + '</h2><div class="dots">' + dots + '</div>' +
      '<p class="muted">' + esc(T('scanProgress', { n: S.scanIdx + 1 })) + '</p>' +
      '<p>' + tc('scanShow', { c: cur.f, t: cur.top }) + '</p>' +
      '<div class="vid" id="vid"><video id="video" playsinline muted autoplay></video><div class="frame" id="frame"></div></div>' +
      '<p class="muted" id="aim">' + esc(T('scanAim')) + '</p>' +
      '<div class="row"><span class="muted">' + esc(T('scanSeen')) + '</span><div class="seen" id="seen"></div></div>' +
      '<div id="warn"></div><p class="err" id="camErr"></p>' +
      '<div class="row"><button class="btn sec" id="bBack">' + esc(T('btnBack')) + '</button><button class="btn" id="bShot">' + esc(T('scanShot')) + '</button></div></div>');
    document.getElementById('bBack').onclick = function () {
      if (S.scanIdx > 0) { S.scanIdx--; S.scanned.pop(); S.pending = null; go('scan', true); } else go('home');
    };
    var video = document.getElementById('video'), seen = document.getElementById('seen');
    var cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    function geom() {
      var vw = video.videoWidth, vh = video.videoHeight; if (!vw) return null;
      var size = 0.7 * Math.min(vw, vh);
      return { vw: vw, vh: vh, sq: { x: (vw - size) / 2, y: (vh - size) / 2, size: size } };
    }
    function grab() {
      var g = geom(); if (!g || video.readyState < 2) return null;
      cv.width = g.vw; cv.height = g.vh; cx.drawImage(video, 0, 0, g.vw, g.vh);
      var d = cx.getImageData(0, 0, g.vw, g.vh);
      return Vision.sampleSquare(d.data, g.vw, g.vh, g.sq);
    }
    function layoutFrame() {
      var g = geom(); if (!g) return;
      var vid = document.getElementById('vid'); vid.style.aspectRatio = g.vw + ' / ' + g.vh;
      var fr = document.getElementById('frame');
      fr.style.left = (g.sq.x / g.vw * 100) + '%'; fr.style.top = (g.sq.y / g.vh * 100) + '%';
      fr.style.width = (g.sq.size / g.vw * 100) + '%'; fr.style.height = (g.sq.size / g.vh * 100) + '%';
    }
    video.addEventListener('loadedmetadata', layoutFrame);
    var timer = setInterval(function () {
      if (S.screen !== 'scan') { clearInterval(timer); return; }
      var s = grab(); if (!s) return;
      seen.innerHTML = s.map(function (c) { return '<i style="background:rgb(' + c.map(Math.round).join(',') + ')"></i>'; }).join('');
    }, 300);
    function startStream() {
      if (S.stream) { video.srcObject = S.stream; return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { document.getElementById('camErr').textContent = T('camFail'); return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false })
        .then(function (st) { S.stream = st; video.srcObject = st; video.play && video.play(); })
        .catch(function () { document.getElementById('camErr').textContent = T('camFail'); });
    }
    startStream();
    document.getElementById('bShot').onclick = function () {
      var shots = [], n = 0;
      (function take() {
        var s = grab(); if (s) shots.push(s);
        if (++n < 5) return setTimeout(take, 60);
        if (!shots.length) { document.getElementById('camErr').textContent = T('camFail'); return; }
        var med = [];
        for (var i = 0; i < 9; i++) { var ch = []; for (var c = 0; c < 3; c++) { var v = shots.map(function (x) { return x[i][c]; }).sort(function (a, b) { return a - b; }); ch.push(v[v.length >> 1]); } med.push(ch); }
        var guess = Vision.nominalGuess(med[4]);
        if (guess !== cur.f && !S.pending) {
          S.pending = med;
          document.getElementById('warn').innerHTML = '<div class="warn">' + tc('scanWarn', { c: cur.f }) + '<div class="row" style="margin-top:8px"><button class="btn sec" id="bUse">' + esc(T('scanUse')) + '</button><button class="btn" id="bRetry">' + esc(T('scanRetry')) + '</button></div></div>';
          document.getElementById('bUse').onclick = function () { var m = S.pending; S.pending = null; accept(m); };
          document.getElementById('bRetry').onclick = function () { S.pending = null; document.getElementById('warn').innerHTML = ''; };
        } else accept(med);
      })();
    };
    function accept(med) {
      S.scanned[S.scanIdx] = med; S.scanIdx++; S.pending = null;
      if (S.scanIdx < 6) return go('scan', true);
      var samples = [];
      for (var f = 0; f < 6; f++) { var idx = SCAN_ORDER.findIndex(function (o) { return o.f === f; }); samples = samples.concat(S.scanned[idx]); }
      S.state = Vision.classify(samples).labels;
      stopCamera(); go('check');
    }
  }

  /* ---------- színek ellenőrzése / kézi megadás ---------- */
  function check() {
    stopCamera(); stopPlay();
    var sw = PAL.map(function (c, i) { return '<div class="sw' + (i === S.paint ? ' sel' : '') + '" data-c="' + i + '" style="background:' + c + '" title="' + esc(I18n.color(i)) + '"></div>'; }).join('');
    shell('<div class="card"><h2>' + esc(T('checkTitle')) + '</h2><p>' + esc(T('checkHelp')) + '</p>' +
      '<div class="muted">' + esc(T('paletteLabel')) + '</div><div class="palette" id="pal">' + sw + '</div>' +
      '<div id="net"></div><p class="err" id="verr"></p>' +
      '<div class="row"><button class="btn sec" id="bRe">' + esc(T('checkRescan')) + '</button><button class="btn" id="bGo">' + esc(T('checkSolve')) + '</button></div></div>');
    document.querySelectorAll('.sw').forEach(function (e) {
      e.onclick = function () { S.paint = +e.getAttribute('data-c'); document.querySelectorAll('.sw').forEach(function (x) { x.classList.toggle('sel', x === e); }); };
    });
    function draw() {
      Render3D.renderNet(document.getElementById('net'), S.state, { onTap: function (i) { S.state[i] = S.paint; draw(); } });
      var v = Cube.validate(S.state);
      document.getElementById('verr').textContent = v.ok ? '' : T('err_' + v.code);
      document.getElementById('bGo').disabled = !v.ok;
    }
    draw();
    document.getElementById('bRe').onclick = function () { S.scanIdx = 0; S.scanned = []; S.pending = null; go('scan'); };
    document.getElementById('bGo').onclick = startGuide;
  }

  /* ---------- útmutató ---------- */
  function startGuide() {
    var r = Solver.solve(S.state);
    if (!r.ok) { S.solution = null; go('check'); setTimeout(function () { var e = document.getElementById('verr'); if (e) e.textContent = T('err_' + (r.code === 'solver' ? 'solver' : r.code)); }, 0); return; }
    S.solution = r; S.stepIdx = 0;
    S.states = [S.state.slice()];
    r.steps.forEach(function (st) { S.states.push(Cube.applyAlg(S.states[S.states.length - 1], st.moves)); });
    go('guide');
  }
  function stageTitle(st) {
    var c = st.info.colors;
    switch (st.stage) {
      case 'cross': return tc('s_cross', { c: 3 });
      case 'corner': return tc('s_corner', { c: 3 });
      case 'middle': return esc(T('s_middle'));
      case 'ycross': return tc('s_ycross', { c: 0 });
      case 'yedges': return esc(T('s_yedges'));
      case 'ycpos': return esc(T('s_ycpos'));
      case 'ycori': return esc(T('s_ycori'));
    }
    return '';
  }
  function stageText(st) {
    var c = st.info.colors || [];
    switch (st.stage) {
      case 'cross': return tc('sub_cross', { a: c[0], b: c[1] });
      case 'corner': return tc('sub_corner', { a: c[0], b: c[1], c: c[2] });
      case 'middle': return tc('sub_middle', { a: c[0], b: c[1] });
      case 'ycross': return tc('sub_ycross', { c: 0 });
      case 'yedges': return esc(T('sub_yedges'));
      case 'ycpos': return esc(T('sub_ycpos'));
      case 'ycori': return tc('sub_ycori', { c: 0 });
    }
    return '';
  }
  function guide() {
    stopCamera();
    var sol = S.solution, n = sol.steps.length;
    if (!S.states) { return go('home'); }
    var head = '<div class="card hold">' + tc('hold', { b: 3, f: 2 }) + '</div>';
    if (n === 0) {
      shell(head + '<div class="card"><h2>' + esc(T('alreadySolved')) + '</h2><button class="btn" id="bAgain">' + esc(T('btnAgain')) + '</button></div>');
      document.getElementById('bAgain').onclick = function () { go('home'); }; return;
    }
    if (S.stepIdx >= n) {
      shell(head + '<div class="card"><div id="cube"></div><h2>' + esc(T('doneTitle')) + '</h2><p>' + esc(T('doneText')) + '</p><button class="btn" id="bAgain">' + esc(T('btnAgain')) + '</button></div>');
      S.view = new Render3D.CubeView(document.getElementById('cube')); S.view.setState(S.states[n]);
      document.getElementById('bAgain').onclick = function () { go('home'); }; return;
    }
    var st = sol.steps[S.stepIdx];
    var items = st.items.map(function (it) {
      var title = T('it_' + it.kind) + (it.repeat > 1 ? ' (' + T('repeatN', { n: it.repeat }) + ')' : '');
      var mv = it.moves.map(function (m) { return '<div class="mv" data-m><code>' + esc(m) + '</code><span>' + esc(I18n.moveText(m)) + '</span></div>'; }).join('');
      return '<div class="item"><h4>' + esc(title) + '</h4>' + mv + '</div>';
    }).join('');
    shell(head + '<div class="card"><div id="cube"></div>' +
      '<div class="prog"><i style="width:' + Math.round(S.stepIdx / n * 100) + '%"></i></div>' +
      '<div class="muted">' + esc(T('stepOf', { n: S.stepIdx + 1, m: n })) + '</div>' +
      '<div class="stage">' + stageTitle(st) + '</div><p>' + stageText(st) + '</p>' +
      '<div class="row"><button class="btn" id="bPlay">' + esc(T('btnPlay')) + '</button><button class="btn sec" id="bReset">' + esc(T('btnReplay')) + '</button></div>' +
      items +
      '<div class="row between" style="margin-top:12px"><button class="btn sec" id="bPrev"' + (S.stepIdx === 0 ? ' disabled' : '') + '>' + esc(T('btnPrev')) + '</button><button class="btn" id="bNext">' + esc(T('btnNext')) + '</button></div></div>' +
      '<div class="card"><details><summary>' + esc(T('helpTitle')) + '</summary><p>' + esc(T('helpBody')) + '</p></details></div>');
    S.view = new Render3D.CubeView(document.getElementById('cube'));
    S.view.setState(S.states[S.stepIdx]);
    var rows = [].slice.call(document.querySelectorAll('[data-m]'));
    function resetView() { stopPlay(); S.view.setState(S.states[S.stepIdx]); rows.forEach(function (r) { r.classList.remove('active'); }); }
    // az item-sorok a repeat miatt kevesebbek, mint a mozdulatok: az aktív sort az ismétlésen belüli indexszel jelöljük
    var perItem = []; st.items.forEach(function (it) { for (var k = 0; k < it.repeat; k++) it.moves.forEach(function (m, j) { perItem.push({ it: it, j: j }); }); });
    var rowBase = []; var acc = 0; st.items.forEach(function (it) { rowBase.push(acc); acc += it.moves.length; });
    function rowOf(i) { var p = perItem[i]; return rows[rowBase[st.items.indexOf(p.it)] + p.j]; }
    function play() {
      resetView(); S.token = { stop: false }; S.playing = true;
      var tok = S.token;
      S.view.play(st.moves, function (i) { rows.forEach(function (r) { r.classList.remove('active'); }); var r = rowOf(i); if (r) r.classList.add('active'); }, tok, 520)
        .then(function (done) { if (done) rows.forEach(function (r) { r.classList.remove('active'); }); S.playing = false; });
    }
    document.getElementById('bPlay').onclick = play;
    document.getElementById('bReset').onclick = function () { resetView(); play(); };
    document.getElementById('bPrev').onclick = function () { stopPlay(); S.stepIdx--; guide(); };
    document.getElementById('bNext').onclick = function () { stopPlay(); S.stepIdx++; guide(); };
  }

  function go(screen, keepScroll) {
    S.screen = screen;
    ({ home: home, scan: scan, check: check, guide: guide })[screen]();
    if (!keepScroll) window.scrollTo(0, 0);
  }

  S.lang = detectLang(); I18n.setLang(S.lang);
  window.__app = { S: S, go: go }; // hibakereséshez
  go('home');
})();
