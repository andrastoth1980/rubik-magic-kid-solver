/* Internet nélküli működés: mindig a friss fájlt kéri a hálózatról, és csak ha nincs net, akkor adja a mentett példányt. */
var CACHE = 'rubik-1';
var FILES = ['./', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'js/cube.js', 'js/solver.js', 'js/fast.js', 'js/vision.js', 'js/fix.js', 'js/free.js', 'js/corner.js', 'js/i18n.js', 'js/render3d.js', 'js/app.js'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'no-cache' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return k.indexOf('rubik-') === 0 && k !== CACHE ? caches.delete(k) : null; })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  var key = u.origin + u.pathname; // a ?v=... nélkül, hogy fájlonként egy példány legyen
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(function (r) {
    if (r.ok) { var copy = r.clone(); e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(key, copy); })); }
    return r;
  }).catch(function () { return caches.open(CACHE).then(function (c) { return c.match(key); }).then(function (r) { return r || Response.error(); }); }));
});
