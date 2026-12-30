/* Syllabus PDF -> text, on this device. Loads the bundled pdf.js (Mozilla, Apache-2.0) only when a PDF is opened.
 * The worker script is loaded first so pdf.js runs in the page (works from file:// too). Text runs are rebuilt
 * into lines by position, with tabs between columns, so schedule tables read like a pasted table. */
(function (root) {
  "use strict";
  var ready = null;
  function script(src) {
    return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = function () { no(new Error("Could not load " + src)); }; document.head.appendChild(s); });
  }
  function load() {
    if (!ready) ready = script("vendor/pdfjs/pdf.worker.min.js").then(function () { return script("vendor/pdfjs/pdf.min.js"); }).then(function () { return root.pdfjsLib; });
    return ready;
  }
  function pageLines(content) {
    var rows = [];
    content.items.forEach(function (it) {
      if (!it.str || !it.str.trim()) return;
      var x = it.transform[4], y = it.transform[5], hgt = Math.abs(it.transform[3]) || 10;
      var row = null;
      for (var i = 0; i < rows.length; i++) if (Math.abs(rows[i].y - y) <= Math.max(2, hgt * 0.35)) { row = rows[i]; break; }
      if (!row) { row = { y: y, h: hgt, items: [] }; rows.push(row); }
      row.items.push({ x: x, w: it.width || it.str.length * hgt * 0.5, s: it.str });
    });
    rows.sort(function (a, b) { return b.y - a.y; });
    return rows.map(function (r) {
      r.items.sort(function (a, b) { return a.x - b.x; });
      var out = "", end = null;
      r.items.forEach(function (it) {
        if (end != null) {
          var gap = it.x - end;
          out += gap > r.h * 1.6 ? "\t" : gap > r.h * 0.12 ? " " : "";
        }
        out += it.s; end = it.x + it.w;
      });
      return out.replace(/[ ]{2,}/g, " ").trim();
    }).filter(Boolean);
  }
  function extract(buffer) {
    return load().then(function (lib) {
      return lib.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise;
    }).then(function (doc) {
      var pages = [];
      for (var p = 1; p <= Math.min(doc.numPages, 40); p++) pages.push(p);
      return pages.reduce(function (chain, p) {
        return chain.then(function (acc) { return doc.getPage(p).then(function (pg) { return pg.getTextContent(); }).then(function (tc) { return acc.concat(pageLines(tc)); }); });
      }, Promise.resolve([]));
    }).then(function (lines) { return lines.join("\n"); });
  }
  root.CrunchPDF = { extract: extract };
})(typeof window !== "undefined" ? window : globalThis);
