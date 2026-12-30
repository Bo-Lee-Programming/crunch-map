// Offline cache: everything the app needs is local.
var CACHE = "crunchmap-2.0.0";
var FILES = ["./", "index.html", "styles.css", "core.js", "life.js", "demo.js", "app.js", "about-parser.html", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png",
  "fonts/bricolage-grotesque-latin.woff2", "fonts/jetbrains-mono-latin.woff2",
  "pdfimport.js", "samplepdf.js", "vendor/pdfjs/pdf.min.js", "vendor/pdfjs/pdf.worker.min.js"];
self.addEventListener("install", function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener("fetch", function (e) { if (e.request.method !== "GET") return; e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (h) { return h || fetch(e.request); })); });
