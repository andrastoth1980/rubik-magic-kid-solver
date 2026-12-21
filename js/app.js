(function () {
  'use strict';
  var T = I18n.t, Cube = window.Cube, root = document.getElementById('app');
  var PAL = Render3D.PALETTE;

  var S = {
    screen: 'home', lang: 'en',
    stream: null, scanIdx: 0, scanned: [], pending: null,
    auto: true, pieceTurned: false, advOpen: false, scanMode: 'free', freeFailed: false, freeToken: null, advanced: false, asks: 0, lastAskFace: null, debug: /[?&]debug\b/.test(location.search), mirror: null, frame: 0.72, speed: 'normal', guidePos: 0, undo: [], scanToken: null, ac: null, samples: null, margin: null, edited: {}, sug: null, sugTimer: null, mode: 'paint', swapFirst: null, rescan: null, wbLocked: false,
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
  // a hangot felhasználói érintésből kell létrehozni/feléleszteni (mobil böngészők), különben az automata csippanása néma
  function warmAudio() { try { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; S.ac = S.ac || new AC(); if (S.ac.state === 'suspended' && S.ac.resume) S.ac.resume(); } catch (e) { } }
  function stopCamera() { if (S.stream) { S.stream.getTracks().forEach(function (t) { t.stop(); }); S.stream = null; } S.wbLocked = false; }
  // a kamera automatikus fehéregyensúlyát az első oldal után rögzítjük, ha a kamera engedi (a laponkénti eltérés rontja a színeket)
  function lockWB() {
    try {
      var tr = S.stream && S.stream.getVideoTracks()[0];
      if (!tr || S.wbLocked || !tr.getCapabilities) return;
      var cap = tr.getCapabilities(), set = tr.getSettings();
      if ((cap.whiteBalanceMode || []).indexOf('manual') >= 0 && set.colorTemperature) {
        S.wbLocked = true;
        tr.applyConstraints({ advanced: [{ whiteBalanceMode: 'manual', colorTemperature: set.colorTemperature }] }).catch(function () { S.wbLocked = false; });
      }
    } catch (e) { }
  }
  function reclassify(fixed) {
    fixed = fixed || {};
    var r = Vision.classify(S.samples, { fixed: fixed });
    S.state = r.labels; S.margin = r.margin; S.sug = null; S.mode = 'paint'; S.swapFirst = null; S.undo = []; S.advanced = false; S.asks = 0; S.lastAskFace = null;
    S.edited = {}; Object.keys(fixed).forEach(function (k) { S.edited[k] = true; }); // a kézzel javítottak védettek maradnak
  }
  function stopPlay() { if (S.token) S.token.stop = true; S.token = null; S.playing = false; }

  function detectLang() {
    var saved = null; try { saved = localStorage.getItem('rubik-lang'); } catch (e) { }
    if (saved && I18n.D[saved]) return saved;
    var n = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return I18n.D[n] ? n : 'en';
  }
  function header() {
    var opts = I18n.LANGS.map(function (l) { return '<option value="' + l + '"' + (l === S.lang ? ' selected' : '') + '>' + I18n.NAMES[l] + '</option>'; }).join('');
    var hb = (S.screen === 'check' || S.screen === 'guide' || S.screen === 'free') ? '<button type="button" class="mode homebtn" id="bHome" aria-label="' + esc(T('btnHome')) + '" title="' + esc(T('btnHome')) + '">🏠</button>' : '';
    return '<header>' + hb + '<h1>🧊 ' + esc(T('title')) + '</h1><label class="muted"><span class="langtxt">' + esc(T('langLabel')) + '</span> <select id="lang">' + opts + '</select></label></header>';
  }
  function shell(inner) {
    root.innerHTML = header() + '<main>' + inner + '</main>';
    document.documentElement.lang = S.lang;
    document.title = T('title');
    var hb = document.getElementById('bHome'); if (hb) hb.onclick = function () { go('home'); };
    document.getElementById('lang').addEventListener('change', function (e) {
      S.lang = e.target.value; I18n.setLang(S.lang);
      try { localStorage.setItem('rubik-lang', S.lang); } catch (_) { }
      go(S.screen, true);
      var ls = document.getElementById('lang'); if (ls) ls.focus();
    });
  }

  /* ---------- kézi színezés indítása (kezdőlapról vagy kamerahibánál) ---------- */
  function blankState() { var st = []; for (var i = 0; i < 54; i++) st[i] = (i % 9 === 4) ? Math.floor(i / 9) : -1; return st; }
  // a kézzel megadott színek megmaradnak újratöltés után is (ne kelljen elölről bekattintani)
  function loadDraft() {
    try {
      var d = JSON.parse(localStorage.getItem('rubik-draft') || 'null');
      if (Array.isArray(d) && d.length === 54 && d.every(function (v, i) { return i % 9 === 4 ? v === Math.floor(i / 9) : (v >= -1 && v <= 5 && v === Math.floor(v)); })) return d;
    } catch (e) { }
    return null;
  }
  function startManual() {
    var st = loadDraft() || blankState();
    S.state = st; S.samples = null; S.margin = null; S.edited = {}; S.rescan = null; S.mode = 'paint'; S.swapFirst = null; S.sug = null; S.undo = []; S.advanced = true; S.pieceTurned = false;
    stopCamera(); go('check');
  }

  /* ---------- a kirakás állásának mentése: újratöltés vagy kilépés után innen folytatható ---------- */
  function saveGuide() {
    try { localStorage.setItem('rubik-guide', JSON.stringify({ state: S.states[0], step: S.stepIdx, pos: S.guidePos, n: S.solution.steps.length, turned: S.pieceTurned })); } catch (e) { }
  }
  function clearGuide() { try { localStorage.removeItem('rubik-guide'); } catch (e) { } }
  function loadGuide() {
    try {
      var g = JSON.parse(localStorage.getItem('rubik-guide') || 'null');
      if (g && Array.isArray(g.state) && g.state.length === 54 && Cube.validate(g.state).ok && g.step >= 0 && g.step < g.n && g.pos >= 0) return g;
    } catch (e) { }
    return null;
  }
  // kirakás közben a kéz a kockán van: a telefon képernyője ne aludjon el (ahol a böngésző engedi)
  var wake = null;
  function keepAwake() {
    if (wake || !navigator.wakeLock || document.visibilityState !== 'visible') return;
    wake = navigator.wakeLock.request('screen').then(function (w) {
      w.addEventListener('release', function () { wake = null; });
      if (S.screen !== 'guide') w.release();
      return w;
    }).catch(function () { wake = null; });
  }
  function letSleep() { if (wake) wake.then(function (w) { if (w && S.screen !== 'guide') w.release(); }); }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (S.screen === 'guide') keepAwake();
    var v = document.getElementById('video'); // háttérből visszatérve a mobil böngésző megállítva hagyhatja a kameraképet
    if (S.screen === 'scan' && v && v.srcObject) { var p = v.play(); if (p && p.catch) p.catch(function () { }); }
  });

  /* ---------- kezdőlap ---------- */
  function home() {
    stopCamera(); stopPlay();
    var saved = loadGuide();
    shell('<div class="card"><h2>' + esc(T('title')) + '</h2><p>' + esc(T('subtitle')) + '</p>' +
      (saved ? '<button class="btn big go" id="bResume">' + esc(T('btnResume', { n: saved.step + 1, m: saved.n })) + '</button>' : '') +
      '<button class="btn big" id="bCam">' + esc(T('btnCamera')) + '</button>' +
      '<button class="btn big sec" id="bMan">' + esc(T('btnManual')) + '</button>' +
      '<button class="btn big sec" id="bDemo">' + esc(T('btnDemo')) + '</button>' +
      '<p class="muted">🔒 ' + esc(T('privacy')) + '</p></div>' +
      '<div class="card"><details><summary>' + esc(T('helpTitle')) + '</summary><p>' + esc(T('helpBody')) + '</p></details></div>');
    if (saved) document.getElementById('bResume').onclick = function () { S.state = saved.state.slice(); S.samples = null; S.margin = null; S.edited = {}; S.undo = []; S.pieceTurned = !!saved.turned; startGuide(saved); };
    document.getElementById('bCam').onclick = function () { warmAudio(); resetScan(); go('scan'); };
    document.getElementById('bMan').onclick = startManual;
    document.getElementById('bDemo').onclick = function () {
      var st = Cube.solved(), mv = Cube.ALL_MOVES;
      for (var j = 0; j < 30; j++) st = Cube.applyMove(st, mv[Math.floor(Math.random() * mv.length)]);
      S.state = st; S.samples = null; S.margin = null; S.edited = {}; S.mode = 'paint'; S.swapFirst = null; S.pieceTurned = false; startGuide();
    };
  }

  /* ---------- kis animált kocka: az EGÉSZ kockát forgatja/billenti (nem rétegforgatás) ---------- */
  function miniCube(host, kind, token) {
    if (!host) return;
    var v = new Render3D.CubeView(host, { size: 26, mini: true });
    v.setState(Cube.solved());
    var baseRx = v.rx, baseRy = v.ry, step = 0, iv = null;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; // csökkentett mozgás: álló ábra
    function tick() {
      if (S.scanToken !== token) { clearInterval(iv); return; }
      if (step % 2 === 0) {
        v.cube.style.transition = 'transform .9s ease-in-out';
        if (kind === 'left') v.ry = baseRy - 90; else v.rx = baseRx - (kind === 'tilt2' ? 180 : 90); // balra fordítás: a jobb oldal kerül elő; billentés: a teteje jön előre
      } else { v.cube.style.transition = 'none'; v.rx = baseRx; v.ry = baseRy; }
      v.applyView(); step++;
    }
    void v.cube.offsetWidth; // a kiinduló állapot érvényesítése, hogy az első fordulás is animálódjon
    tick(); iv = setInterval(tick, 1300);
  }

  /* ---------- beolvasás ---------- */
  function scan() {
    stopPlay(); S.pending = null; // egy korábbi figyelmeztetés ne ragadjon be (pl. nyelvváltás után)
    var rescan = S.rescan != null, targetFace = S.rescan;
    var free = S.scanMode === 'free' && !rescan; // szabad sorrend: a gép a középső színből ismeri fel az oldalt, a tájolást az érvényesség dönti el
    var corner = S.scanMode === 'corner' && !rescan; // sarok-nézet: egyszerre 3 oldal, 2 átellenes sarokból
    var loose = free || corner; // nincs előírt oldal/tartás
    if (rescan) S.scanIdx = SCAN_ORDER.findIndex(function (o) { return o.f === targetFace; });
    else if (free) S.scanIdx = S.scanned.length;
    else if (corner) S.scanIdx = Math.floor(S.scanned.length / 3);
    var cur = loose ? { f: null, top: null } : SCAN_ORDER[S.scanIdx];
    // vezetett forgatás: melyik mozdulattal jön elő a következő oldal (szabványos tartás: zöld elöl, sárga felül)
    var moveKey = rescan || loose || S.scanIdx === 0 ? '' : S.scanIdx <= 3 ? 'kidTurnLeft' : S.scanIdx === 4 ? 'kidTiltFwd' : 'kidTiltMore';
    var moveKind = S.scanIdx <= 3 ? 'left' : S.scanIdx === 4 ? 'tilt' : 'tilt2';
    var myToken = {}; S.scanToken = myToken;
    // hat pötty: kész = a közép színe + pipa, aktuális = nagyobb és lüktet, hátralévő = szürke
    var dots = corner ? [0, 1].map(function (i) {
      var done = i < S.scanIdx, on = i === S.scanIdx, c = done ? S.scanned[i * 3 + 2][4].map(Math.round).join(',') : '';
      var light = done && Vision.rgb2lab(S.scanned[i * 3 + 2][4])[0] > 70;
      return '<b class="dot' + (done ? ' done' : on ? ' on' : '') + (light ? ' lt' : '') + '" aria-hidden="true"' + (done ? ' style="background:rgb(' + c + ')"' : '') + '>' + (done ? '✓' : '') + '</b>';
    }).join('') : free ? [0, 1, 2, 3, 4, 5].map(function (i) {
      var done = i < S.scanned.length, on = i === S.scanned.length, c = done ? S.scanned[i][4].map(Math.round).join(',') : '';
      var light = done && Vision.rgb2lab(S.scanned[i][4])[0] > 70; // világos pöttyön sötét pipa
      return '<b class="dot' + (done ? ' done' : on ? ' on' : '') + (light ? ' lt' : '') + '" aria-hidden="true"' + (done ? ' style="background:rgb(' + c + ')"' : '') + '>' + (done ? '✓' : '') + '</b>';
    }).join('') : SCAN_ORDER.map(function (o, i) {
      var done = rescan ? i !== S.scanIdx : i < S.scanIdx, on = i === S.scanIdx;
      return '<b class="dot' + (done ? ' done' : on ? ' on' : '') + (o.f === 0 || o.f === 3 ? ' lt' : '') + '" aria-hidden="true"' + (done || on ? ' style="background:' + PAL[o.f] + '"' : '') + '>' + (done ? '✓' : '') + '</b>';
    }).join('');
    var adultMove = S.scanIdx === 0 || rescan || loose ? '' : '<p class="muted">' + esc(T(S.scanIdx <= 3 ? 'autoMoveY' : S.scanIdx === 4 ? 'autoMoveU' : 'autoMoveD')) + '</p>';
    shell('<div class="card scan">' +
      '<div class="topbar"><button type="button" class="mode" id="bBack" aria-label="' + esc(T('btnBack')) + '">↩</button><div class="dots" role="img" aria-label="' + esc(rescan ? I18n.color(cur.f) : corner ? T('cornerProgress', { n: S.scanIdx + 1 }) : T('scanProgress', { n: S.scanIdx + 1 })) + '">' + dots + '</div></div>' +
      '<p class="kidline">' + (corner ? esc(T(S.scanIdx === 0 ? 'cornerHint1' : 'cornerHint2')) : free ? esc(T('freeHint')) : tc('kidCenterTop', { c: cur.f, t: cur.top })) + '</p>' +
      (moveKey ? '<div class="turnrow"><div id="miniCube"></div><p class="kidmove" id="moveHint">' + esc(T(moveKey)) + '</p></div>' : '') +
      '<div class="vid' + (corner ? ' corner' : '') + '" id="vid"><video id="video" playsinline muted autoplay></video>' + (corner ? '<svg class="hexov" id="hexov" preserveAspectRatio="xMidYMid meet" aria-hidden="true"></svg>' : '<div class="frame" id="frame"></div>') + '<div class="ring" id="ring"></div><div class="vstatus" id="vstatus" role="status" aria-live="polite"></div></div>' +
      '<div id="warn"></div><div id="camErr"></div>' +
      '<button type="button" class="btn big" id="bShot">' + esc(T('scanShot')) + '</button>' +
      '<details class="adv"' + (S.advOpen ? ' open' : '') + '><summary>' + esc(T('kidSettings')) + '</summary>' +
      (rescan ? '' : '<label class="autoopt">' + esc(T('scanModeLabel')) + ' <select id="scanModeSel">' + [['free', 'modeFree'], ['corner', 'modeCorner'], ['guided', 'modeGuided']].map(function (o) { return '<option value="' + o[0] + '"' + (S.scanMode === o[0] ? ' selected' : '') + '>' + esc(T(o[1])) + '</option>'; }).join('') + '</select></label>') +
      '<label class="autoopt"><input type="checkbox" id="auto"' + (S.auto ? ' checked' : '') + '> ' + esc(T('autoShot')) + '</label>' +
      '<label class="autoopt"><input type="checkbox" id="mir"> ' + esc(T('mirrorView')) + '</label>' +
      '<label class="autoopt">' + esc(T('frameSize')) + ' <input type="range" id="fsz" min="30" max="95" value="' + Math.round(S.frame * 100) + '"></label>' +
      '<div class="row"' + (corner ? ' hidden' : '') + '><span class="muted">' + esc(T('scanSeen')) + '</span><div class="seen" id="seen"></div><span class="muted">' + esc(T('scanGuess')) + '</span><div class="seen" id="guess"></div></div>' +
      (S.debug ? '<small class="muted" id="autoDbg"></small>' : '') +
      '<details class="adult"><summary>' + esc(T('kidAdult')) + '</summary><p>' + (corner ? esc(T('cornerAdult')) : free ? esc(T('freeAdult')) : tc('scanShow', { c: cur.f, t: cur.top })) + '</p>' + adultMove + (loose ? '' : '<p class="muted">' + esc(T('scanAim')) + '</p>') + '</details>' +
      '</details></div>');
    if (moveKey) miniCube(document.getElementById('miniCube'), moveKind, myToken);
    var advEl = document.querySelector('details.adv'); if (advEl) advEl.addEventListener('toggle', function () { S.advOpen = advEl.open; });
    var fo = document.getElementById('scanModeSel');
    if (fo) fo.onchange = function (e) { S.scanMode = e.target.value; S.advOpen = true; try { localStorage.setItem('rubik-scanmode', S.scanMode); } catch (_) { } resetScan(); go('scan', true); var nf = document.getElementById('scanModeSel'); if (nf) nf.focus(); };
    document.getElementById('bBack').onclick = function () {
      // fotó éppen elfogadás alatt (700 ms): először csak azt vonjuk vissza, az előző, már elfogadott oldalt nem töröljük
      if (acceptTimer) { clearTimeout(acceptTimer); acceptTimer = null; captured = false; resetAuto(); showAuto('', ''); try { var pb = video.play(); if (pb && pb.catch) pb.catch(function () { }); } catch (x) { } return; }
      if (rescan) { S.rescan = null; S.pending = null; go('check'); }
      else if (free) { if (S.scanned.length) { S.scanned.pop(); S.pending = null; go('scan', true); } else go('home'); }
      else if (corner) { if (S.scanned.length) { S.scanned.splice(-3, 3); S.pending = null; go('scan', true); } else go('home'); }
      else if (S.scanIdx > 0) { S.scanIdx--; S.scanned.pop(); S.pending = null; go('scan', true); } else go('home');
    };
    var video = document.getElementById('video'), seen = document.getElementById('seen'), guessEl = document.getElementById('guess');
    var cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    function geom() {
      var vw = video.videoWidth, vh = video.videoHeight; if (!vw) return null;
      var size = S.frame * Math.min(vw, vh);
      return { vw: vw, vh: vh, sq: { x: (vw - size) / 2, y: (vh - size) / 2, size: size } };
    }
    function grab() {
      var g = geom(); if (!g || video.readyState < 2) return null;
      if (corner) { // sarok-nézet: a teljes képből a hatszög-sablon 27 cellája (3 oldal x 9), kicsinyített képen
        var sc = Math.min(1, 480 / Math.max(g.vw, g.vh)), w = Math.round(g.vw * sc), h = Math.round(g.vh * sc);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        cx.drawImage(video, 0, 0, w, h);
        var id = cx.getImageData(0, 0, w, h), geo = Corner.geometry(w / 2, h / 2, S.frame * Math.min(w, h) * 0.5);
        return Corner.sample(id.data, w, h, geo).reduce(function (acc, f) { return acc.concat(f); }, []);
      }
      var z = Math.round(g.sq.size);
      if (cv.width !== z) { cv.width = z; cv.height = z; }
      cx.drawImage(video, g.sq.x, g.sq.y, g.sq.size, g.sq.size, 0, 0, z, z);
      var d = cx.getImageData(0, 0, z, z);
      return Vision.sampleSquare(d.data, z, z, { x: 0, y: 0, size: z });
    }
    // a hatszög-sablon rajza (SVG a videó pixel-koordinátáiban; ugyanúgy tükröződik, mint a kép)
    function drawHex(g) {
      var ov = document.getElementById('hexov'); if (!ov) return;
      var geo = Corner.geometry(g.vw / 2, g.vh / 2, S.frame * Math.min(g.vw, g.vh) * 0.5), sw = Math.max(2, geo.L * 0.02), html = '';
      var pt = function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); };
      geo.faces.forEach(function (f) {
        html += '<polygon points="' + f.poly.map(pt).join(' ') + '" fill="none" stroke-width="' + sw + '"/>';
        f.lines.forEach(function (l) { html += '<line x1="' + l[0].x.toFixed(1) + '" y1="' + l[0].y.toFixed(1) + '" x2="' + l[1].x.toFixed(1) + '" y2="' + l[1].y.toFixed(1) + '" stroke-width="' + sw / 2 + '" stroke-dasharray="' + sw * 2 + ' ' + sw * 2 + '"/>'; });
      });
      ov.setAttribute('viewBox', '0 0 ' + g.vw + ' ' + g.vh); ov.innerHTML = html;
    }
    function layoutFrame() {
      var g = geom(); if (!g) return;
      var vid = document.getElementById('vid'); if (!vid) return; vid.style.aspectRatio = g.vw + ' / ' + g.vh;
      // álló telefonon a kamerakép ne tolja a fotógombot a képernyőn kívülre: a szélesség korlátja a magasságból adódik (az arány pontos marad)
      vid.style.maxWidth = Math.max(220, Math.round(window.innerHeight * 0.56 * g.vw / g.vh)) + 'px'; vid.style.marginLeft = 'auto'; vid.style.marginRight = 'auto';
      if (corner) return drawHex(g);
      var fr = document.getElementById('frame'); if (!fr) return;
      fr.style.left = (g.sq.x / g.vw * 100) + '%'; fr.style.top = (g.sq.y / g.vh * 100) + '%';
      fr.style.width = (g.sq.size / g.vw * 100) + '%'; fr.style.height = (g.sq.size / g.vh * 100) + '%';
    }
    video.addEventListener('loadedmetadata', layoutFrame);
    video.addEventListener('resize', layoutFrame);
    window.addEventListener('resize', function onWin() { if (S.scanToken !== myToken) { window.removeEventListener('resize', onWin); return; } layoutFrame(); }); // pl. mobil elforgatásakor a keret követi a képet
    // tükrözött megjelenítés (laptop-kamerán a kép így mozog természetesen); a mintavétel a nyers képen marad, a rácsok a képernyővel egyeznek
    function mirrored() { return S.mirror === null ? true : S.mirror; }
    function applyMirror() { video.classList.toggle('mirror', mirrored()); var hv = document.getElementById('hexov'); if (hv) hv.classList.toggle('mirror', mirrored()); document.getElementById('mir').checked = mirrored(); }
    function disp(arr) { if (!mirrored()) return arr; var o = []; for (var r = 0; r < 3; r++) for (var c = 2; c >= 0; c--) o.push(arr[r * 3 + c]); return o; }
    document.getElementById('mir').onchange = function (e) { S.mirror = e.target.checked; try { localStorage.setItem('rubik-mirror', S.mirror ? '1' : '0'); } catch (_) { } applyMirror(); };
    applyMirror();
    var frameEl = document.getElementById(corner ? 'hexov' : 'frame'), autoMsg = document.getElementById('vstatus'), shotBtn = document.getElementById('bShot'), ringEl = document.getElementById('ring');
    var hist = [], mmHist = [], prev = null, mismatchN = 0, captured = false, warned = false, tick = 0;
    var acceptTimer = null;
    document.getElementById('auto').onchange = function (e) { S.auto = e.target.checked; if (acceptTimer) { clearTimeout(acceptTimer); acceptTimer = null; captured = false; try { var pp = video.play(); if (pp && pp.catch) pp.catch(function () { }); } catch (x) { } } resetAuto(); if (!S.pending) document.getElementById('warn').innerHTML = ''; showAuto('', ''); };
    var lastMsg = null;
    function showAuto(text, cls, html) { // csak változáskor írunk a DOM-ba (a képernyőolvasó ne kapjon 150 ms-onként ismétlést)
      var key = (html || text) + '|' + (cls || '');
      if (key === lastMsg) return; lastMsg = key;
      if (html) autoMsg.innerHTML = html; else autoMsg.textContent = text;
      frameEl.setAttribute('class', (corner ? 'hexov' : 'frame') + (mirrored() && corner ? ' mirror' : '') + (cls ? ' ' + cls : ''));
    }
    var dbgEl = document.getElementById('autoDbg') || { textContent: '' };
    function setRing(p) { ringEl.classList.toggle('on', p > 0); ringEl.style.setProperty('--p', p); }
    // elakadás: 3 mp után a nagy gomb lüktet és a felirata is szól; egyszínű oldalnál azonnal
    var pulseT = setTimeout(function () { pulseBtn(); }, 3000);
    function pulseBtn() { if (S.scanToken !== myToken || captured || S.pending || document.getElementById('camErr').innerHTML) return; shotBtn.classList.add('pulse'); shotBtn.textContent = T('kidPress'); }
    document.getElementById('fsz').oninput = function (e) { S.frame = e.target.value / 100; try { localStorage.setItem('rubik-frame', String(S.frame)); } catch (_) { } layoutFrame(); resetAuto(); };
    // a még be nem olvasott lapok: a középső szín ezek közül a legközelebbi legyen a várt (a már látott színekkel nem téveszthető össze)
    function remaining() { return rescan ? [targetFace] : SCAN_ORDER.slice(S.scanIdx).map(function (o) { return o.f; }); }
    function beep() {
      try {
        var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        var ac = S.ac || (S.ac = new AC()); if (ac.state === 'suspended' && ac.resume) ac.resume();
        var o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = 880; g.gain.value = 0.06; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.12);
      } catch (e) { }
    }
    // automatikus fotózás: ha a keretben a várt oldal van, és a kép egy ideig nyugodt, magától elkészül
    function resetAuto() { hist = []; mmHist = []; prev = null; mismatchN = 0; warned = false; }
    // szabad sorrend: nincs várt oldal; új (még nem látott), nyugodt, többszínű kép elég
    function seenFace(m) { return S.scanned.some(function (f) { return Free.sameFace(m, f); }); }
    function autoStepFree(s) {
      var L = Vision.looksLikeFace(s);
      var dPrev = prev ? Vision.frameDiffRobust(prev, s) : 99, dFirst = hist.length ? Vision.frameDiffRobust(hist[0], s) : 0;
      var calm = !!prev && dPrev < 18 && dFirst < 30;
      prev = s; setRing(0);
      dbgEl.textContent = 'Δ ' + Math.round(dPrev) + ' · ' + L.near + '/9 · ' + hist.length + '/5 · ' + S.scanned.length + '/6';
      if (!L.face) { hist = []; showAuto(T('kidPut'), ''); return; }
      if (seenFace(s)) { hist = []; showAuto(T('freeSeen'), ''); return; } // ezt az oldalt már beolvastuk
      if (L.distinct < 2) { hist = []; showAuto(T('autoUniform'), ''); pulseBtn(); return; }
      if (calm) { hist.push(s); if (hist.length > 8) hist.shift(); } else hist = [s];
      if (hist.length < 5) { showAuto(T('kidHold'), calm ? 'holding' : ''); setRing(calm ? hist.length / 5 : 0); return; }
      var med = Vision.medianOf(hist), chk = Vision.looksLikeFace(med);
      if (!chk.face || chk.distinct < 2 || seenFace(med)) { hist = []; return; }
      commit(med);
    }
    // sarok-nézet: a hatszögben 3 oldal látszik; új (még nem látott közepű), nyugodt, kockaszerű kép elég
    function seenCorner(m) { // a három oldal valamelyike már megvan (közép + minta, a fényváltozást is tűri)
      var f3 = [m.slice(0, 9), m.slice(9, 18), m.slice(18, 27)];
      return f3.some(function (f) { return S.scanned.some(function (g) { return Free.sameFace(f, g); }); });
    }
    function autoStepCorner(s) {
      var L = Corner.looksLikeCorner(s);
      var dPrev = prev ? Vision.frameDiffRobust(prev, s) : 99, dFirst = hist.length ? Vision.frameDiffRobust(hist[0], s) : 0;
      var calm = !!prev && dPrev < 22 && dFirst < 34;
      prev = s; setRing(0);
      dbgEl.textContent = 'Δ ' + Math.round(dPrev) + ' · ' + L.near + '/27 · ' + L.distinct + ' szín · ' + hist.length + '/5 · ' + S.scanned.length + '/6';
      if (!L.ok) { hist = []; showAuto(T('kidPut'), ''); return; }
      if (seenCorner(s)) { hist = []; showAuto(T('freeSeen'), ''); return; } // ezt a sarkot (oldalakat) már beolvastuk
      if (calm) { hist.push(s); if (hist.length > 8) hist.shift(); } else hist = [s];
      if (hist.length < 5) { showAuto(T('kidHold'), calm ? 'holding' : ''); setRing(calm ? hist.length / 5 : 0); return; }
      var med = Vision.medianOf(hist), chk = Corner.looksLikeCorner(med);
      if (!chk.ok || seenCorner(med)) { hist = []; return; }
      commit(med);
    }
    function autoStep(s) {
      if (corner) return autoStepCorner(s);
      if (free) return autoStepFree(s);
      var L = Vision.looksLikeFace(s), cm = L.face ? Vision.centreMatches(s[4], cur.f, remaining()) : { ok: false, guess: -1 }, guess = cm.guess, centreOk = L.face && cm.ok;
      // nyugodt = a szomszédos kép és az ablak első képe is alig tér el (egy-egy kiugró cellát, pl. kézremegést, eltűr)
      var first = hist.length ? hist[0] : (mmHist.length ? mmHist[0] : null);
      var dPrev = prev ? Vision.frameDiffRobust(prev, s) : 99, dFirst = first ? Vision.frameDiffRobust(first, s) : 0;
      var calm = !!prev && dPrev < 18 && dFirst < 30;
      prev = s;
      setRing(0);
      dbgEl.textContent = 'Δ ' + Math.round(dPrev) + ' · ' + L.near + '/9 · ' + (L.face ? 'közép: ' + guess + ' (kell ' + cur.f + ')' : 'nincs kocka') + ' · ' + hist.length + '/5';
      if (!L.face) { hist = []; mmHist = []; mismatchN = 0; showAuto(T('kidPut'), ''); return; }
      // az előző (már beolvasott) oldal még a keretben van: nem hiba, csak fordítani kell
      if (!centreOk && dupCentre(s[4])) { hist = []; mmHist = []; mismatchN = 0; showAuto(T('kidTurn'), ''); return; }
      if (!centreOk) {
        // a várttól eltérő közép: csak a nyugodt, ilyen képek számítanak (a fotózáshoz használt előzmény ürül)
        hist = []; showAuto('', '', tc('autoWrongSide', { c: cur.f, x: guess }));
        if (calm) { mismatchN++; mmHist.push(s); if (mmHist.length > 8) mmHist.shift(); }
        else { mismatchN = 0; mmHist = [s]; warned = false; if (!S.pending) document.getElementById('warn').innerHTML = ''; }
        // ~2 másodpercig nyugodt, de a közép nem a várt: ha nem az előző oldal van még a keretben, a felhasználó döntsön
        if (mismatchN >= 14 && !warned && !S.pending && L.distinct >= 2) {
          var m2 = Vision.medianOf(mmHist);
          if (!dupCentre(m2[4])) { warned = true; showWarn('scanWarn', m2, false); }
        }
        return;
      }
      mismatchN = 0; mmHist = [];
      if (L.distinct < 2) { hist = []; showAuto(T('autoUniform'), ''); pulseBtn(); return; } // egyszínű képnél (fal, kéz, kész oldal) nem találgatunk: a kézi gomb kell
      // csak a megfelelő (várt közép, többszínű) és nyugodt képek gyűlnek az előzménybe
      if (calm) { hist.push(s); if (hist.length > 8) hist.shift(); }
      else { hist = [s]; warned = false; if (!S.pending) document.getElementById('warn').innerHTML = ''; }
      if (hist.length < 5) { showAuto(T('kidHold'), calm ? 'holding' : ''); setRing(calm ? hist.length / 5 : 0); return; }
      var med = Vision.medianOf(hist), chk = Vision.looksLikeFace(med);
      if (!chk.face || chk.distinct < 2 || !Vision.centreMatches(med[4], cur.f, remaining()).ok) { hist = []; return; }
      if (dupCentre(med[4])) {
        hist = []; showAuto('', '');
        if (!warned) { warned = true; document.getElementById('warn').innerHTML = '<div class="warn">' + esc(T('scanDup')) + '</div>'; }
        return;
      }
      commit(med);
    }
    // egységes sikerjelzés (kézi és automatikus fotó): zöld keret, felirat, hang, a kép megáll, majd tovább
    function commit(med) {
      captured = true; setRing(0); document.getElementById('warn').innerHTML = '';
      shotBtn.classList.remove('pulse'); shotBtn.style.display = '';
      showAuto(T('kidDone', { n: rescan ? 6 : corner ? S.scanned.length + 3 : S.scanIdx + 1 }), 'ok'); beep();
      try { video.pause(); } catch (e) { }
      acceptTimer = setTimeout(function () { acceptTimer = null; if (S.scanToken === myToken) accept(med); }, 700);
    }
    var timer = setInterval(function () {
      if (S.screen !== 'scan' || S.scanToken !== myToken) { clearInterval(timer); return; }
      if (captured) return; // a kép megállt (sikerjelzés alatt): nincs mit mintavételezni
      var s = grab(); if (!s) return;
      if ((tick++ & 1) === 0) {
        var s9 = s.length > 9 ? s.slice(18, 27) : s; // sarok-nézetben a felső oldal (a hatszög tetején)
        seen.innerHTML = disp(s9).map(function (c) { return '<i style="background:rgb(' + c.map(Math.round).join(',') + ')"></i>'; }).join('');
        guessEl.innerHTML = disp(s9).map(function (c) { return '<i style="background:' + PAL[Vision.nominalGuess(c)] + '"></i>'; }).join('');
      }
      if (S.auto && !captured && !S.pending) autoStep(s);
    }, 150);
    // a kamera megszakadása minden beolvasó képernyőn látszik (nem csak az első stream-nél)
    function watchStream(st) {
      var tr = st.getVideoTracks()[0];
      if (S.mirror === null) { S.mirror = !(tr && tr.getSettings && tr.getSettings().facingMode === 'environment'); applyMirror(); }
      S.camFailFn = camFail; // mindig az éppen látható beolvasó képernyő kezeli a megszakadást
      if (tr && !st.__watched) { st.__watched = true; tr.addEventListener('ended', function () { if (S.stream === st) S.stream = null; if (S.camFailFn) S.camFailFn(); }); }
    }
    // kamerahiba: nem zsákutca – újrapróbálás vagy kézi színezés (a már beolvasott oldalak megmaradnak)
    function camFail() {
      var e = document.getElementById('camErr'); if (S.scanToken !== myToken || !e) return;
      clearTimeout(pulseT); shotBtn.style.display = 'none'; shotBtn.classList.remove('pulse');
      e.innerHTML = '<div class="warn"><p>' + esc(T('camFail')) + '</p><div class="row"><button class="btn" id="bCamRetry">' + esc(T('kidRetry')) + '</button><button class="btn sec" id="bCamManual">' + esc(T('btnManual')) + '</button></div></div>';
      document.getElementById('bCamRetry').onclick = function () { stopCamera(); go('scan', true); };
      // újrafotózás közben a már beolvasott többi oldal ne vesszen el: vissza a haladó szerkesztőbe, a meglévő állással
      document.getElementById('bCamManual').onclick = function () { if (rescan && S.samples) { S.rescan = null; S.advanced = true; stopCamera(); go('check'); } else startManual(); };
      document.getElementById('bCamRetry').focus();
    }
    function startStream() {
      if (S.stream) {
        if (S.stream.getVideoTracks().every(function (t) { return t.readyState === 'ended'; })) { S.stream = null; camFail(); return; }
        video.srcObject = S.stream; watchStream(S.stream);
        var pr2 = video.play && video.play(); if (pr2 && pr2.catch) pr2.catch(function () { }); // az előző oldal sikerjelzése megállította a lejátszást
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camFail(); return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false })
        .then(function (st) {
          // közben elhagyták ezt a képernyőt (vagy újrarajzolták): a kamerát azonnal el kell engedni
          if (S.scanToken !== myToken) { if (S.stream !== st) st.getTracks().forEach(function (t) { t.stop(); }); return; }
          S.stream = st; video.srcObject = st;
          var pr = video.play && video.play(); if (pr && pr.catch) pr.catch(function () { });
          watchStream(st);
        })
        .catch(function () { camFail(); });
    }
    startStream();
    document.getElementById('bShot').onclick = function () {
      if (captured || S.pending) return; // már folyamatban van egy elfogadás / egy figyelmeztetés vár döntésre
      captured = true; // az automatikus fotózást is tiltja, amíg a kézi felvétel tart
      var shots = [], n = 0;
      (function take() {
        if (S.scanToken !== myToken) return;
        var s = grab(); if (s) shots.push(s);
        if (++n < 5) return setTimeout(take, 120);
        if (!shots.length) { captured = false; camFail(); return; }
        var med = Vision.medianOf(shots);
        if (corner) {
          if (seenCorner(med)) showWarn('scanDup', med, true);
          else if (!Corner.looksLikeCorner(med).ok) showWarn('put', med, false); // nem látszik jól a sarok: a gyerek dönthet (a feldolgozás úgyis ellenőriz)
          else commit(med);
          return;
        }
        if (free) { if (seenFace(med)) showWarn('scanDup', med, true); else commit(med); }
        else if (dupCentre(med[4])) showWarn('scanDup', med, true);
        else if (!Vision.centreMatches(med[4], cur.f, remaining()).ok) showWarn('scanWarn', med, false);
        else commit(med);
      })();
    };
    // más (már beolvasott) oldal közepével majdnem azonos színű-e az új közép
    function dupCentre(rgb) {
      var lab = Vision.rgb2lab(rgb), others = [];
      if (rescan) { for (var f = 0; f < 6; f++) if (f !== targetFace && S.samples) others.push(S.samples[f * 9 + 4]); }
      else S.scanned.forEach(function (m, i) { if (i !== S.scanIdx && m) others.push(m[4]); });
      return others.some(function (o) { return Vision.dist(lab, Vision.rgb2lab(o)) < 10; });
    }
    function showWarn(key, med, dup) {
      S.pending = med;
      var msg = key === 'put' ? esc(T('kidPut')) : dup ? esc(T('scanDup')) : tc('scanWarn', { c: cur.f });
      document.getElementById('warn').innerHTML = '<div class="warn">' + msg + '<div class="row" style="margin-top:8px"><button class="btn sec" id="bUse">' + esc(T('scanUse')) + '</button><button class="btn" id="bRetry">' + esc(T('scanRetry')) + '</button></div></div>';
      shotBtn.style.display = 'none'; // a döntési gombok a fotógomb helyére kerülnek
      document.getElementById('bUse').onclick = function () { var m = S.pending; S.pending = null; commit(m); };
      document.getElementById('bRetry').onclick = function () { S.pending = null; captured = false; shotBtn.style.display = ''; shotBtn.classList.remove('pulse'); shotBtn.textContent = T('scanShot'); resetAuto(); document.getElementById('warn').innerHTML = ''; shotBtn.focus(); };
      document.getElementById('bRetry').focus();
    }
    function accept(med) {
      if (S.scanToken !== myToken) return; // elavult hívás (a képernyő közben megváltozott)
      S.pending = null; lockWB();
      if (rescan) {
        for (var i = 0; i < 9; i++) S.samples[targetFace * 9 + i] = med[i];
        // a többi oldalon kézzel javított matricák a kiosztás rögzített korlátai: a darabszám nem borul fel
        var keep = {}; Object.keys(S.edited).forEach(function (k) { if (Math.floor(k / 9) !== targetFace) keep[k] = S.state[k]; });
        S.rescan = null; reclassify(keep);
        stopCamera(); return go('check');
      }
      if (corner) {
        S.scanned = S.scanned.concat([med.slice(0, 9), med.slice(9, 18), med.slice(18, 27)]);
        if (S.scanned.length < 6) return go('scan', true);
        stopCamera(); return finishFree();
      }
      if (free) {
        S.scanned.push(med);
        if (S.scanned.length < 6) return go('scan', true);
        stopCamera(); return finishFree();
      }
      S.scanned[S.scanIdx] = med; S.scanIdx++;
      if (S.scanIdx < 6) return go('scan', true);
      var samples = [];
      for (var f = 0; f < 6; f++) { var idx = SCAN_ORDER.findIndex(function (o) { return o.f === f; }); samples = samples.concat(S.scanned[idx]); }
      S.samples = samples; reclassify();
      stopCamera(); go('check');
    }
  }

  /* ---------- szabad sorrendű beolvasás feldolgozása ---------- */
  function renderFreeFail() {
    shell('<div class="card"><h2>' + esc(T('freeFailTitle')) + '</h2><p>' + esc(T('freeFailText')) + '</p>' +
      '<button type="button" class="btn big" id="bGuided">' + esc(T('freeGuided')) + '</button>' +
      '<p><button type="button" class="mode" id="bFreeAgain">' + esc(T(S.scanMode === 'corner' ? 'cornerAgain' : 'freeAgain')) + '</button> <button type="button" class="mode" id="bFreeManual">' + esc(T('btnManual')) + '</button></p></div>');
    var fg = document.getElementById('bGuided'); if (fg) fg.focus();
    document.getElementById('bGuided').onclick = function () { S.scanMode = 'guided'; try { localStorage.setItem('rubik-scanmode', 'guided'); } catch (_) { } resetScan(); go('scan'); };
    document.getElementById('bFreeAgain').onclick = function () { resetScan(); go('scan'); };
    document.getElementById('bFreeManual').onclick = startManual;
  }
  function finishFree() {
    stopCamera(); S.scanToken = null; S.screen = 'free';
    if (S.freeFailed) return renderFreeFail(); // nyelvváltás a hibaképernyőn: csak újrarajzolunk, nem számolunk újra
    var token = S.freeToken = {}, faces = S.scanned.slice();
    shell('<div class="card"><h2 role="status">' + esc(T('freeWorking')) + '</h2></div>');
    setTimeout(function () { // előbb kirajzoljuk az üzenetet, utána jön a (szinkron) 4096 tájolás átvizsgálása
      if (S.freeToken !== token || S.screen !== 'free') return; // közben elnavigáltak / újraindították
      var r; try { r = Free.solveFaces(faces, { strict: S.scanMode === 'corner' }); } catch (e) { r = { ok: false, reason: 'internal' }; }
      if (S.freeToken !== token) return;
      if (r.ok) {
        S.samples = r.samples; S.state = r.state; S.margin = r.margin; S.edited = {}; S.undo = []; S.sug = null; S.mode = 'paint'; S.swapFirst = null;
        S.advanced = false; S.asks = 0; S.lastAskFace = null; S.scanned = []; S.freeFailed = false;
        return go('check');
      }
      S.freeFailed = true; renderFreeFail();
    }, 60);
  }
  // közös nullázás: új beolvasás indulásakor semmi nem maradhat a régiből
  function resetScan() { S.pieceTurned = false; S.scanIdx = 0; S.scanned = []; S.pending = null; S.rescan = null; S.freeFailed = false; S.freeToken = null; }

  /* ---------- eredmény: gyerekbarát nézet (Kezdjük / javítási javaslat / egyenkénti kérdés) ---------- */
  function snapState() { S.undo.push({ state: S.state.slice(), edited: Object.assign({}, S.edited), samples: S.samples, margin: S.margin, turned: S.pieceTurned }); if (S.undo.length > 100) S.undo.shift(); }
  function effMargin() { return S.state.map(function (_, i) { return S.edited[i] ? 99 : (S.margin ? S.margin[i] : 10); }); }
  // a matrica valószínű másik színe: a többi matrica színenkénti átlagához legközelebbi (opcionálisan csak az engedélyezettek közül)
  function altColour(i, allowed) {
    var sum = [], cnt = [0, 0, 0, 0, 0, 0], c, k;
    for (c = 0; c < 6; c++) sum.push([0, 0, 0]);
    S.state.forEach(function (col, j) { if (j === i || col < 0 || col > 5) return; var l = Vision.rgb2lab(S.samples[j]); cnt[col]++; for (k = 0; k < 3; k++) sum[col][k] += l[k]; });
    var me = Vision.rgb2lab(S.samples[i]), best = -1, bd = 1e9;
    for (c = 0; c < 6; c++) {
      if (c === S.state[i] || !cnt[c] || (allowed && allowed.indexOf(c) < 0)) continue;
      var d = Vision.dist(me, [sum[c][0] / cnt[c], sum[c][1] / cnt[c], sum[c][2] / cnt[c]]);
      if (d < bd) { bd = d; best = c; }
    }
    return best < 0 ? (S.state[i] + 1) % 6 : best;
  }
  // melyik matricáról kérdezzünk: a hibás darabok / a felesleges színűek közül a legbizonytalanabb, a már megválaszoltakat kihagyva
  function pickQuestion(v) {
    var cnt = [0, 0, 0, 0, 0, 0], pool = [], i;
    S.state.forEach(function (c) { if (c >= 0 && c <= 5) cnt[c]++; });
    if ((v.code === 'piece' || v.code === 'twist' || v.code === 'flip') && v.bad && v.bad.length) pool = v.bad.slice();
    else if (v.code === 'count') { for (i = 0; i < 54; i++) if (cnt[S.state[i]] > 9) pool.push(i); }
    else for (i = 0; i < 54; i++) pool.push(i);
    var m = S.margin || [];
    pool = pool.filter(function (j, n, a) { return j % 9 !== 4 && !S.edited[j] && a.indexOf(j) === n; });
    pool.sort(function (a, b) { return (m[a] === undefined ? 10 : m[a]) - (m[b] === undefined ? 10 : m[b]); });
    return pool.length ? pool[0] : null;
  }
  function faceHtml(f, ask) {
    var h = '<div class="bigface" role="img" aria-label="' + esc(I18n.color(f)) + '">';
    for (var k = 0; k < 9; k++) { var idx = f * 9 + k; h += '<div class="bf' + (idx === ask ? ' ask' : '') + '" style="background:' + (PAL[S.state[idx]] || '#9aa3ad') + '"></div>'; }
    return h + '</div>';
  }
  function applySuggestion(sg) {
    snapState();
    if (sg.perm && S.samples) { // elforgatás/tükrözés: a mintákat, a bizonytalanságot és a védett jelölést is ugyanígy mozgatjuk
      S.samples = sg.perm.map(function (j) { return S.samples[j]; });
      if (S.margin) S.margin = sg.perm.map(function (j) { return S.margin[j]; });
      var oldEd = S.edited; S.edited = {};
      sg.perm.forEach(function (j, i) { if (oldEd[j]) S.edited[i] = true; });
    } else sg.changed.forEach(function (i) { S.edited[i] = true; });
    S.state = sg.state.slice();
  }
  function checkKid() {
    stopCamera(); stopPlay(); clearTimeout(S.sugTimer);
    var v = Cube.validate(S.state), body = '', sug = null, q = null;
    if (v.ok) {
      body = '<h2>' + esc(T('kidOk')) + '</h2><div id="net" class="netsmall"></div>' +
        '<button type="button" class="btn big" id="bStart">' + esc(T('kidStart')) + '</button>' +
        '<p><button type="button" class="mode" id="bCheck">' + esc(T('kidCheck')) + '</button></p>';
    } else {
      sug = v.code !== 'count' ? Fix.suggest(S.state, effMargin()) : null;
      if (!sug && (v.code === 'twist' || v.code === 'flip')) { // fizikailag lehetetlen állás (egy darab csavart/fordított): nem színkérdés, hanem a darab javítása a hálón
        body = '<h2>' + esc(T('kidTwistTitle')) + '</h2><p>' + esc(T('err_' + v.code)) + '</p><div id="net" class="netsmall"></div>' +
          '<button type="button" class="btn big" id="bTwistGo">' + esc(T('kidTwistGo')) + '</button>' +
          (S.samples ? '<p><button type="button" class="mode" id="bRescanAll">' + esc(T('checkRescan')) + '</button></p>' : '');
      } else if (sug) {
        body = '<h2>' + esc(T('kidFixTitle')) + '</h2><p>' + esc(sug.kind === 'rot' ? T('fixRot') : T('fixSwap', { n: sug.changed.length })) + '</p><div id="net" class="netsmall"></div>' +
          '<button type="button" class="btn big" id="bFix">' + esc(T('fixApply')) + '</button>' +
          '<p><button type="button" class="mode" id="bCheck">' + esc(T('kidLook')) + '</button>' + (S.undo.length ? ' <button type="button" class="mode" id="bUndoK">' + esc(T('undo')) + '</button>' : '') + '</p>';
      } else {
        q = S.asks >= 3 ? null : pickQuestion(v);
        if (q === null) { // nincs több értelmes kérdés (vagy 3 válasz után sem jó): oldal újrafotózása
          if (S.lastAskFace === null) { var mm = S.margin || [], bi2 = 0; for (var z = 0; z < 54; z++) if (z % 9 !== 4 && (mm[z] === undefined ? 10 : mm[z]) < (mm[bi2] === undefined || bi2 % 9 === 4 ? 1e9 : mm[bi2])) bi2 = z; S.lastAskFace = Math.floor(bi2 / 9); }
          body = '<h2>' + esc(T('kidFixTitle')) + '</h2><p>' + tc('kidFaceOf', { c: S.lastAskFace }) + '</p><p>' + esc(T('kidRescan')) + '</p>' +
            '<button type="button" class="btn big" id="bRescanFace">' + esc(T('kidRescanBtn')) + '</button>' +
            '<p><button type="button" class="mode" id="bCheck">' + esc(T('kidLook')) + '</button>' + (S.undo.length ? ' <button type="button" class="mode" id="bUndoK">' + esc(T('undo')) + '</button>' : '') + '</p>';
        } else {
          var cnt = [0, 0, 0, 0, 0, 0]; S.state.forEach(function (c) { if (c >= 0 && c <= 5) cnt[c]++; });
          var deficit = v.code === 'count' ? [0, 1, 2, 3, 4, 5].filter(function (c) { return cnt[c] < 9; }) : null;
          var cur0 = S.state[q], alt = S.samples ? altColour(q, deficit && deficit.length ? deficit : null) : (cur0 + 1) % 6, face = Math.floor(q / 9);
          var cb = function (c) { return '<button type="button" class="cbtn" data-c="' + c + '"><i style="background:' + PAL[c] + '"></i>' + esc(I18n.color(c)) + '</button>'; };
          var others = PAL.map(function (c, i) { return '<button type="button" class="sw" data-c="' + i + '" style="background:' + c + '" aria-label="' + esc(I18n.color(i)) + '"></button>'; }).join('');
          body = '<h2>' + esc(T('kidWhat')) + '</h2><p>' + tc('kidCenterTop', { c: face, t: (SCAN_ORDER.filter(function (o) { return o.f === face; })[0] || { top: 0 }).top }) + '</p>' + faceHtml(face, q) +
            '<div class="cbtns">' + cb(cur0) + cb(alt) + '</div>' +
            '<p><button type="button" class="mode" id="bOther" aria-expanded="false" aria-controls="others">' + esc(T('kidOther')) + '</button></p><div class="palette" id="others" hidden>' + others + '</div>' +
            '<p>' + (S.undo.length ? '<button type="button" class="mode" id="bUndoK">' + esc(T('undo')) + '</button> ' : '') + '<button type="button" class="mode" id="bRescanFace">' + esc(T('kidRescanBtn')) + '</button> <button type="button" class="mode" id="bCheck">' + esc(T('kidCheck')) + '</button></p>';
        }
      }
    }
    shell('<div class="card">' + body + '<p class="err" id="verr" role="status" aria-live="polite"></p></div>');
    var $ = function (id) { return document.getElementById(id); };
    if ($('net')) Render3D.renderNet($('net'), S.state, { hint: sug ? sug.changed : [], bad: (!sug && !v.ok && (v.code === 'twist' || v.code === 'flip') && v.bad) ? v.bad : [] });
    if ($('bStart')) $('bStart').onclick = function () { startGuide(); };
    if ($('bTwistGo')) $('bTwistGo').onclick = function () { S.advanced = true; S.mode = v.code === 'twist' ? 'corner' : 'edge'; S.swapFirst = null; check(); };
    if ($('bRescanAll')) $('bRescanAll').onclick = function () { resetScan(); go('scan'); };
    if ($('bCheck')) $('bCheck').onclick = function () { S.advanced = true; check(); };
    if ($('bFix')) $('bFix').onclick = function () { applySuggestion(sug); checkKid(); };
    if ($('bUndoK')) $('bUndoK').onclick = function () { var u = S.undo.pop(); if (!u) return; S.state = u.state; S.edited = u.edited; S.samples = u.samples; S.margin = u.margin; S.pieceTurned = !!u.turned; S.asks = Math.max(0, S.asks - 1); checkKid(); };
    if ($('bRescanFace')) $('bRescanFace').onclick = function () { S.rescan = q !== null ? Math.floor(q / 9) : S.lastAskFace; S.pending = null; go('scan'); };
    if ($('bOther')) $('bOther').onclick = function () { $('others').hidden = !$('others').hidden; $('bOther').setAttribute('aria-expanded', $('others').hidden ? 'false' : 'true'); };
    function choose(c) { snapState(); S.state[q] = c; S.edited[q] = true; S.asks++; S.lastAskFace = Math.floor(q / 9); checkKid(); }
    document.querySelectorAll('.cbtn, #others .sw').forEach(function (b) { b.onclick = function () { choose(+b.getAttribute('data-c')); }; });
  }

  /* ---------- színek ellenőrzése / kézi megadás (haladó) ---------- */
  function check() {
    if (S.samples && !S.advanced) return checkKid();
    return checkAdvanced();
  }
  function checkAdvanced() {
    stopCamera(); stopPlay();
    var sw = PAL.map(function (c, i) { return '<button type="button" class="sw' + (i === S.paint ? ' sel' : '') + '" data-c="' + i + '" style="background:' + c + '" title="' + esc(I18n.color(i)) + '" aria-label="' + esc(I18n.color(i)) + '" aria-pressed="' + (i === S.paint ? 'true' : 'false') + '"><span class="n"></span></button>'; }).join('');
    var rs = S.samples ? '<div class="rescan"><span class="muted">' + esc(T('rescanFace')) + '</span>' + PAL.map(function (c, i) { return '<button type="button" data-f="' + i + '" style="background:' + c + '" title="' + esc(I18n.color(i)) + '" aria-label="' + esc(T('rescanFace') + ' ' + I18n.color(i)) + '">↻</button>'; }).join('') + '</div>' : '';
    shell('<div class="card"><h2>' + esc(T('checkTitle')) + '</h2><p>' + esc(T('checkHelp')) + '</p>' +
      '<div class="modes"><button type="button" class="mode" id="mPaint">' + esc(T('paintMode')) + '</button><button type="button" class="mode" id="mSwap">' + esc(T('swapMode')) + '</button><button type="button" class="mode" id="mCorner">' + esc(T('cornerMode')) + '</button><button type="button" class="mode" id="mEdge">' + esc(T('edgeMode')) + '</button></div>' +
      '<div class="muted" id="modeHelp"></div><div class="palette" id="pal">' + sw + '</div>' +
      '<div id="fix"></div><div id="net"></div><p class="err" id="verr" role="status" aria-live="polite"></p>' + rs +
      '<p><button type="button" class="mode" id="bUndo">' + esc(T('undo')) + '</button></p>' +
      '<div class="row"><button class="btn sec" id="bRe">' + esc(T('checkRescan')) + '</button><button class="btn" id="bGo">' + esc(T('checkSolve')) + '</button></div>' +
      (!S.samples ? '<p><button type="button" class="mode" id="bClear">' + esc(T('clearAll')) + '</button></p>' : '') +
      (S.samples ? '<p><button type="button" class="mode" id="bExp">' + esc(T('exportData')) + '</button> <button type="button" class="mode" id="bSimple">' + esc(T('kidSimple')) + '</button></p>' : '') + '</div>');
    var bc = document.getElementById('bClear');
    if (bc) bc.onclick = function () { S.undo.push({ state: S.state.slice(), edited: Object.assign({}, S.edited), samples: S.samples, margin: S.margin, turned: S.pieceTurned }); S.state = blankState(); S.edited = {}; S.pieceTurned = false; S.sug = null; S.swapFirst = null; try { localStorage.removeItem('rubik-draft'); } catch (_) { } draw(); };
    var bs = document.getElementById('bSimple'); if (bs) bs.onclick = function () { clearTimeout(S.sugTimer); S.advanced = false; S.asks = 0; S.lastAskFace = null; check(); };
    document.querySelectorAll('.sw').forEach(function (e) {
      e.onclick = function () { S.mode = 'paint'; S.swapFirst = null; S.paint = +e.getAttribute('data-c'); draw(true); };
    });
    function setMode(m) { S.mode = m; S.swapFirst = null; draw(true); } // az állás nem változik: a javaslat marad (nem ugrál az elrendezés)
    document.getElementById('mPaint').onclick = function () { setMode('paint'); };
    document.getElementById('mSwap').onclick = function () { setMode('swap'); };
    document.getElementById('mCorner').onclick = function () { setMode('corner'); };
    document.getElementById('mEdge').onclick = function () { setMode('edge'); };
    function snap() { S.undo.push({ state: S.state.slice(), edited: Object.assign({}, S.edited), samples: S.samples, margin: S.margin, turned: S.pieceTurned }); if (S.undo.length > 100) S.undo.shift(); }
    document.getElementById('bUndo').onclick = function () {
      var u = S.undo.pop(); if (!u) return;
      S.state = u.state; S.edited = u.edited; S.samples = u.samples; S.margin = u.margin; S.pieceTurned = !!u.turned; S.sug = null; S.swapFirst = null; draw();
    };
    function tap(i) {
      if (S.mode === 'corner' || S.mode === 'edge') { // egy darab elforgatása / megfordítása a helyén (szétszedett kockánál előfordulhat)
        var pc = Cube.pieceOf(i);
        if (pc.length !== (S.mode === 'corner' ? 3 : 2)) return;
        S.sug = null; snap();
        var t1 = Cube.turnPiece(S.state, i), t2 = Cube.turnPiece(t1, i);
        S.state = (pc.length === 3 && !Cube.validate(t1).ok && Cube.validate(t2).ok) ? t2 : t1; // saroknál a jó irányt választjuk: egy koppintás elég
        S.pieceTurned = true; pc.forEach(function (j) { S.edited[j] = true; });
        return draw();
      }
      if (S.mode === 'swap') {
        if (S.swapFirst === null) { S.swapFirst = i; return draw(true); }
        S.sug = null;
        if (S.swapFirst !== i) {
          snap();
          var t = S.state[i]; S.state[i] = S.state[S.swapFirst]; S.state[S.swapFirst] = t;
          S.edited[i] = true; S.edited[S.swapFirst] = true;
        }
        S.swapFirst = null; return draw();
      }
      S.sug = null; snap(); S.state[i] = S.paint; S.edited[i] = true; draw();
    }
    function suggestLater(v) {
      clearTimeout(S.sugTimer);
      if (v.ok || v.code === 'count' || !S.samples) return; // kézi megadásnál nincs mérési adat: nem találgatunk
      S.sugTimer = setTimeout(function () {
        if (S.screen !== 'check') return;
        var eff = S.state.map(function (_, i) { return S.edited[i] ? 99 : (S.margin ? S.margin[i] : 10); });
        var r = Fix.suggest(S.state, eff);
        if (r && !Cube.validate(S.state).ok) { S.sug = r; draw(true); }
      }, 150);
    }
    function draw(keepSug) {
      if (!keepSug) S.sug = null;
      var v = Cube.validate(S.state), cnt = [0, 0, 0, 0, 0, 0];
      S.state.forEach(function (c) { if (c >= 0 && c <= 5) cnt[c]++; });
      document.querySelectorAll('.sw').forEach(function (e) {
        var c = +e.getAttribute('data-c'), n = e.querySelector('.n');
        n.textContent = cnt[c] + '/9'; n.classList.toggle('off', cnt[c] !== 9);
        e.classList.toggle('sel', S.mode === 'paint' && c === S.paint);
        e.setAttribute('aria-pressed', S.mode === 'paint' && c === S.paint ? 'true' : 'false');
      });
      document.getElementById('mPaint').classList.toggle('on', S.mode === 'paint'); document.getElementById('mPaint').setAttribute('aria-pressed', S.mode === 'paint' ? 'true' : 'false');
      document.getElementById('mSwap').classList.toggle('on', S.mode === 'swap'); document.getElementById('mSwap').setAttribute('aria-pressed', S.mode === 'swap' ? 'true' : 'false');
      ['Corner', 'Edge'].forEach(function (n) { var b = document.getElementById('m' + n); b.classList.toggle('on', S.mode === n.toLowerCase()); b.setAttribute('aria-pressed', S.mode === n.toLowerCase() ? 'true' : 'false'); });
      document.getElementById('modeHelp').textContent = S.mode === 'swap' ? T('swapHelp') : S.mode === 'corner' ? T('cornerHelp') : S.mode === 'edge' ? T('edgeHelp') : '';
      var hint = S.sug ? S.sug.changed : [];
      var bad = (!S.sug && !v.ok && (v.code === 'piece' || v.code === 'twist' || v.code === 'flip') && v.bad) ? v.bad : []; // javaslat esetén csak a javaslat villog; csavar/fordítás hibánál a gyanús (nem alap-tájolású) darabok
      Render3D.renderNet(document.getElementById('net'), S.state, { onTap: tap, bad: bad, hint: hint, sel: S.swapFirst === null ? -1 : S.swapFirst });
      if (!S.samples) { try { localStorage.setItem('rubik-draft', JSON.stringify(S.state)); } catch (_) { } } // kézi állás mentése
      var msg = v.ok ? '' : T('err_' + v.code) + (bad.length ? ' ' + T(v.code === 'piece' ? 'badNote' : 'suspectNote') : '');
      document.getElementById('verr').textContent = msg;
      document.getElementById('bGo').disabled = !v.ok;
      document.getElementById('bUndo').disabled = !S.undo.length;
      var fx = document.getElementById('fix');
      if (S.sug) {
        fx.innerHTML = '<div class="warn"><p>' + esc(S.sug.kind === 'rot' ? T('fixRot') : T('fixSwap', { n: S.sug.changed.length })) + '</p><button class="btn" id="bFix">' + esc(T('fixApply')) + '</button></div>';
        document.getElementById('bFix').onclick = function () {
          var sg = S.sug; snap();
          if (sg.perm && S.samples) { // elforgatás/tükrözés: a mintákat, a bizonytalanságot és a védett jelölést is ugyanígy mozgatjuk
            S.samples = sg.perm.map(function (j) { return S.samples[j]; });
            if (S.margin) S.margin = sg.perm.map(function (j) { return S.margin[j]; });
            var oldEd = S.edited; S.edited = {};
            sg.perm.forEach(function (j, i) { if (oldEd[j]) S.edited[i] = true; });
          } else sg.changed.forEach(function (i) { S.edited[i] = true; }); // az elfogadott csere is védett
          S.state = sg.state.slice(); S.sug = null; S.swapFirst = null; draw();
        };
      } else fx.innerHTML = '';
      if (!keepSug) suggestLater(v);
    }
    draw();
    document.querySelectorAll('.rescan button').forEach(function (b) {
      b.onclick = function () { S.rescan = +b.getAttribute('data-f'); S.pending = null; go('scan'); };
    });
    var ex = document.getElementById('bExp');
    if (ex) ex.onclick = function () {
      var data = JSON.stringify({ samples: S.samples.map(function (p) { return p.map(Math.round); }), labels: S.state, margin: S.margin ? S.margin.map(function (m) { return Math.round(m * 10) / 10; }) : null });
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = 'cube-scan.json';
      document.body.appendChild(a); a.click(); a.remove();
    };
    document.getElementById('bRe').onclick = function () { resetScan(); go('scan'); };
    document.getElementById('bGo').onclick = function () { startGuide(); };
  }

  /* ---------- útmutató ---------- */
  function startGuide(resume) {
    var r = Solver.solve(S.state);
    if (!r.ok) { S.solution = null; S.advanced = true; go('check'); setTimeout(function () { var e = document.getElementById('verr'); if (e) e.textContent = T('err_' + (r.code === 'solver' ? 'solver' : r.code)); }, 0); return; }
    S.solution = r; S.stepIdx = 0; S.guidePos = 0;
    S.states = [S.state.slice()];
    r.steps.forEach(function (st) { S.states.push(Cube.applyAlg(S.states[S.states.length - 1], st.moves)); });
    if (resume && resume.step < r.steps.length) { S.stepIdx = resume.step; S.guidePos = Math.min(resume.pos, r.steps[resume.step].moves.length); }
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
    if (!S.solution || !S.states) { return go('home'); }
    keepAwake();
    var sol = S.solution, n = sol.steps.length, cubeSize = window.innerWidth <= 480 ? 46 : 56;
    var head = '<p class="holdline">' + tc('holdShort', { b: 3, f: 2 }) + '</p>';
    if (n === 0) {
      clearGuide();
      shell('<div class="card"><h2>' + esc(T('alreadySolved')) + '</h2><button class="btn" id="bAgain">' + esc(T('btnAgain')) + '</button></div>');
      document.getElementById('bAgain').onclick = function () { go('home'); }; return;
    }
    if (S.stepIdx >= n) {
      clearGuide();
      shell('<div class="card"><div id="cube"></div><h2>' + esc(T('doneTitle')) + '</h2><p>' + esc(T('doneText')) + '</p>' + (S.pieceTurned ? '<p class="warn">' + esc(T('pieceTurnedNote')) + '</p>' : '') + '<button class="btn" id="bAgain">' + esc(T('btnAgain')) + '</button></div>');
      S.view = new Render3D.CubeView(document.getElementById('cube'), { size: cubeSize }); S.view.setState(S.states[n]);
      document.getElementById('bAgain').onclick = function () { go('home'); }; return;
    }
    var st = sol.steps[S.stepIdx], N = st.moves.length;
    var items = st.items.map(function (it) {
      var title = T('it_' + it.kind) + (it.repeat > 1 ? ' (' + T('repeatN', { n: it.repeat }) + ')' : '');
      var mv = it.moves.map(function (m) { return '<div class="mv" data-m><code>' + esc(m) + '</code><span>' + esc(I18n.moveText(m)) + '</span></div>'; }).join('');
      return '<div class="item"><h4>' + esc(title) + '<span class="rep"></span></h4>' + mv + '</div>';
    }).join('');
    var speeds = [['slow', 'speedSlow'], ['normal', 'speedNormal'], ['fast', 'speedFast']].map(function (p) {
      return '<button type="button" class="mode" data-speed="' + p[0] + '" aria-pressed="false">' + esc(T(p[1])) + '</button>';
    }).join('');
    // a kocka, az aktuális mozdulat és a gombok telefonon is egyszerre látszanak; a magyarázat alattuk van
    shell('<div class="card guide">' +
      '<div class="prog"><i style="width:' + Math.round(S.stepIdx / n * 100) + '%"></i></div>' +
      '<div class="muted">' + esc(T('stepOf', { n: S.stepIdx + 1, m: n })) + '</div>' +
      '<div class="stage">' + stageTitle(st) + '</div>' + head +
      '<div id="cube"></div>' +
      '<div class="nowline" role="status" aria-live="polite"><div class="mvcount" id="mvCount"></div><div class="mvnow" id="mvNow"></div><div id="stepCheck"></div></div>' +
      '<div class="player"><button type="button" class="btn sec" id="bReset" aria-label="' + esc(T('btnReplay')) + '" title="' + esc(T('btnReplay')) + '">↻</button>' +
      '<button type="button" class="btn sec" id="bMvBack" aria-label="' + esc(T('mvBack')) + '" title="' + esc(T('mvBack')) + '">◀ 1</button>' +
      '<button type="button" class="btn" id="bPlay">' + esc(T('btnPlay')) + '</button>' +
      '<button type="button" class="btn sec" id="bMvFwd" aria-label="' + esc(T('mvFwd')) + '" title="' + esc(T('mvFwd')) + '">1 ▶</button></div>' +
      '<div class="row between stepnav"><button class="btn sec" id="bPrev">' + esc(T('btnPrev')) + '</button><button class="btn" id="bNext">' + esc(T('btnNext')) + '</button></div>' +
      '<p>' + stageText(st) + '</p>' +
      (S.stepIdx === 0 ? '<div class="hold">' + tc('hold', { b: 3, f: 2 }) + '</div>' : '') +
      items +
      '<div class="speed"><span class="muted">' + esc(T('speedLabel')) + '</span>' + speeds + '</div></div>' +
      '<div class="card"><details><summary>' + esc(T('helpTitle')) + '</summary><p>' + esc(T('helpBody')) + '</p></details></div>');
    S.view = new Render3D.CubeView(document.getElementById('cube'), { size: cubeSize });
    var rows = [].slice.call(document.querySelectorAll('[data-m]')), reps = [].slice.call(document.querySelectorAll('.rep'));
    // az item-sorok a repeat miatt kevesebbek, mint a mozdulatok: az aktív sort az ismétlésen belüli indexszel jelöljük
    var perItem = []; st.items.forEach(function (it, ii) { for (var k = 0; k < it.repeat; k++) it.moves.forEach(function (m, j) { perItem.push({ ii: ii, it: it, j: j, k: k }); }); });
    var rowBase = []; var acc = 0; st.items.forEach(function (it) { rowBase.push(acc); acc += it.moves.length; });
    function rowOf(i) { var p = perItem[i]; return p ? rows[rowBase[p.ii] + p.j] : null; }
    var view = S.view; // ehhez a nézethez kötött lejátszó: egy újrarajzolás után a régi időzítők nem nyúlhatnak az újhoz
    function alive() { return S.screen === 'guide' && S.view === view; }
    var pos = Math.min(S.guidePos || 0, N), busy = false, playing = false, runId = 0, activeMove = null, activeIdx = null, nextTimer = null;
    function msPerMove() { return S.speed === 'slow' ? 1100 : S.speed === 'fast' ? 260 : 520; }
    function stateAt(p) { return Cube.applyAlg(S.states[S.stepIdx], st.moves.slice(0, p)); }
    function tok() { if (!S.token) S.token = { stop: false }; return S.token; }
    function setDisabled(el, off) { el.setAttribute('aria-disabled', off ? 'true' : 'false'); } // nem `disabled`: a fókusz ne vesszen el
    function refresh() {
      S.guidePos = pos; saveGuide();
      // animáció közben az éppen mozgó lépést jelöljük (visszalépésnél az inverz mozdulatot), különben a következőt
      var idx = busy ? activeIdx : pos, mvNow = busy ? activeMove : (pos < N ? st.moves[pos] : null);
      rows.forEach(function (r) { r.classList.remove('active'); r.removeAttribute('aria-current'); });
      reps.forEach(function (r) { r.textContent = ''; });
      var cur = idx !== null && idx < N ? perItem[idx] : null, r = idx !== null ? rowOf(idx) : null;
      if (r) { r.classList.add('active'); r.setAttribute('aria-current', 'step'); }
      if (cur && cur.it.repeat > 1) reps[cur.ii].textContent = '(' + (cur.k + 1) + '/' + cur.it.repeat + ')';
      view.highlight(mvNow);
      document.getElementById('mvNow').innerHTML = mvNow ? '<code>' + esc(mvNow) + '</code><span>' + esc(I18n.moveText(mvNow)) + '</span>' : '';
      document.getElementById('mvCount').textContent = (pos >= N && !busy) ? '' : T('moveOf', { i: Math.min((idx === null ? pos : idx) + 1, N), n: N });
      document.getElementById('stepCheck').innerHTML = (pos >= N && !busy) ? '<div class="stepcheck">' + esc(T('stepCheck')) + '</div>' : '';
      setDisabled(document.getElementById('bMvBack'), busy || pos <= 0);
      setDisabled(document.getElementById('bMvFwd'), busy || pos >= N);
      setDisabled(document.getElementById('bPlay'), busy && !playing); // szünet közben a folyamatban lévő mozdulat végéig nem indítható újra
      setDisabled(document.getElementById('bPrev'), busy || S.stepIdx === 0);
      setDisabled(document.getElementById('bNext'), busy);
      document.getElementById('bPlay').textContent = playing ? T('btnPause') : T('btnPlay');
      document.querySelectorAll('[data-speed]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-speed') === S.speed); b.setAttribute('aria-pressed', b.getAttribute('data-speed') === S.speed ? 'true' : 'false'); });
    }
    view.setState(stateAt(pos)); refresh();
    // egy mozdulat animálása előre (dir=1) vagy vissza (dir=-1); a Promise true-val oldódik, ha lefutott
    function doMove(dir) {
      if (!alive() || busy || (dir > 0 && pos >= N) || (dir < 0 && pos <= 0)) return Promise.resolve(false);
      var m = dir > 0 ? st.moves[pos] : Cube.invertMove(st.moves[pos - 1]);
      busy = true; activeMove = m; activeIdx = dir > 0 ? pos : pos - 1; refresh();
      return view.move(m, msPerMove(), tok()).then(function (ok) {
        if (!ok || !alive()) return false; // a képernyőt elhagyták / újrakezdték: a nézet már másé
        busy = false; activeMove = activeIdx = null; pos += dir; refresh(); return true;
      });
    }
    function pause() { playing = false; runId++; clearTimeout(nextTimer); refresh(); } // a folyamatban lévő mozdulat még befejeződik
    function play() {
      if (!alive() || busy) return;
      if (pos >= N) { view.setState(stateAt(0)); pos = 0; }
      playing = true; var my = ++runId; refresh();
      (function next() {
        if (!alive() || !playing || my !== runId) return;
        if (pos >= N) { playing = false; refresh(); return; }
        doMove(1).then(function (ok) { if (ok && alive() && my === runId) nextTimer = setTimeout(next, 80); });
      })();
    }
    function resetView() { stopPlay(); clearTimeout(nextTimer); playing = false; busy = false; activeMove = activeIdx = null; runId++; pos = 0; view.setState(stateAt(0)); refresh(); }
    function goStep(delta) {
      if (busy) return;
      // be nem fejezett lépésnél a Tovább előbb a lépés végállapotát mutatja (ezt kell a kockádon látnod), csak utána lép tovább
      if (delta > 0 && pos < N) { pause(); stopPlay(); view.setState(stateAt(N)); pos = N; refresh(); return; }
      stopPlay(); clearTimeout(nextTimer); S.guidePos = 0; S.focusStage = true; S.stepIdx += delta; guide();
    }
    var elOf = function (id) { return document.getElementById(id); };
    elOf('bPlay').onclick = function () { if (elOf('bPlay').getAttribute('aria-disabled') === 'true') return; if (playing) pause(); else play(); };
    elOf('bMvFwd').onclick = function () { if (playing) pause(); doMove(1); };
    elOf('bMvBack').onclick = function () { if (playing) pause(); doMove(-1); };
    elOf('bReset').onclick = function () { resetView(); play(); };
    document.querySelectorAll('[data-speed]').forEach(function (b) { b.onclick = function () { S.speed = b.getAttribute('data-speed'); try { localStorage.setItem('rubik-speed', S.speed); } catch (_) { } refresh(); }; });
    elOf('bPrev').onclick = function () { goStep(-1); };
    elOf('bNext').onclick = function () { goStep(1); };
    if (S.focusStage) { S.focusStage = false; var sg = document.querySelector('.stage'); if (sg) { sg.setAttribute('tabindex', '-1'); sg.focus(); } window.scrollTo(0, 0); }
  }

  function go(screen, keepScroll) {
    stopPlay(); clearTimeout(S.sugTimer); if (screen !== 'free') S.freeToken = null; S.screen = screen; letSleep(); S.scanToken = null; // a scan() új tokent állít; más képernyőn a régi időzítők elhalnak
    ({ home: home, scan: scan, check: check, guide: guide, free: finishFree })[screen]();
    if (!keepScroll) window.scrollTo(0, 0);
  }

  try {
    var sm = localStorage.getItem('rubik-scanmode');
    if (sm === 'free' || sm === 'corner' || sm === 'guided') S.scanMode = sm;
    else if (localStorage.getItem('rubik-free') === '0') S.scanMode = 'guided'; // régi beállítás átvétele
  } catch (e) { }
  try { var mv = localStorage.getItem('rubik-mirror'); if (mv === '1' || mv === '0') S.mirror = mv === '1'; } catch (e) { }
  try { var fz = parseFloat(localStorage.getItem('rubik-frame')); if (fz >= 0.3 && fz <= 0.95) S.frame = fz; } catch (e) { }
  try { var sp = localStorage.getItem('rubik-speed'); if (sp === 'slow' || sp === 'fast' || sp === 'normal') S.speed = sp; } catch (e) { }
  S.lang = detectLang(); I18n.setLang(S.lang);
  window.__app = { S: S, go: go }; // hibakereséshez
  go('home');
})();
