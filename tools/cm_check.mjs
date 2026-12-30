// End-to-end check of Crunch Map in headless Edge (DevTools protocol, no extra packages):
// demo semester, add-your-own flow (paste -> confirm table -> save), .ics content, forecast card,
// offline reload, axe-core (if app/_axe_tmp.min.js is present), keyboard focus, and screenshots.
// Usage: node tools/cm_check.mjs http://127.0.0.1:8782/ <outDir>
import { spawn, execSync } from "node:child_process";
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.argv[2] || "http://127.0.0.1:8782/";
const outDir = process.argv[3] || "shots";
mkdirSync(outDir, { recursive: true });
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = 9400 + Math.floor(Math.random() * 500), profile = mkdtempSync(join(tmpdir(), "rfr-edge-"));
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const R = {};
let ws;
try {
  let targets;
  for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result?.result?.value; };
  const view = async (w, h, dark = false) => {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await sleep(250);
  };
  const shot = async (name, full) => { const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: !!full }); writeFileSync(join(outDir, name), Buffer.from(r.result.data, "base64")); };
  const go = async u => { await send("Page.navigate", { url: u }); await sleep(600); for (let i = 0; i < 40; i++) { const ok = await js(`document.readyState === 'complete' && (location.pathname.endsWith('about-parser.html') || typeof CrunchApp === 'object')`).catch(() => false); if (ok) break; await sleep(250); } await sleep(300); };
  const AXE = `(async () => { if (!window.axe) { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '_axe_tmp.min.js'; s.onload = ok; s.onerror = () => ok(); document.head.appendChild(s); }); }
    if (!window.axe) return 'axe not available';
    const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice'] } });
    return r.violations.map(v => v.id + ' x' + v.nodes.length + ' @ ' + v.nodes[0].target.join(' ') + ' :: ' + v.nodes[0].failureSummary.slice(0, 140)); })()`;

  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "window.addEventListener('error', e => { window.__err = (window.__err || '') + e.message + ' @' + e.filename + ':' + e.lineno + '; '; }, true);" });
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await view(1280, 900);
  await go(url);
  await js(`localStorage.clear(); true`); await go(url);
  R.sw = await js(`navigator.serviceWorker.ready.then(r => !!r.active)`);
  R.axeHome = await js(AXE);
  await shot("01_home_desktop.png", false);

  // Demo semester
  await js(`document.getElementById('demo').click(); true`); await sleep(400);
  R.demo = await js(`({ focus: document.activeElement.id, story: document.getElementById('story').innerText.split(String.fromCharCode(10)).filter(Boolean).slice(0, 9), tiles: document.getElementById('tiles').innerText.split(String.fromCharCode(10)).filter(Boolean), soon: document.getElementById('soon').innerText.split(String.fromCharCode(10)).filter(Boolean).slice(0, 8), stripes: document.querySelectorAll('#stripes .stripe').length, fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family) })`);
  await js(`document.getElementById('compare-open').click(); document.getElementById('compare-go').click(); true`); await sleep(300);
  R.compare = await js(`({ code: document.getElementById('my-code').value, out: document.getElementById('compare-out').innerText.split(String.fromCharCode(10)).filter(Boolean) })`);
  R.axeCompare = await js(AXE);
  await shot('03b_compare_desktop.png', false);
  await js(`document.getElementById('compare-open').click(); true`);
  R.done = await js(`(async () => { const cb = document.querySelector('#soon input[type=checkbox]'); if (!cb) return 'no checkbox'; const before = document.querySelector('#tiles .tile:nth-child(3) .v').textContent; cb.click(); await new Promise(r => setTimeout(r, 200)); return { before, after: document.querySelector('#tiles .tile:nth-child(3) .v').textContent, focus: document.activeElement.id }; })()`);
  R.cap = await js(`(async () => { const w0 = document.getElementById('story-head').textContent; document.getElementById('cap-up').click(); document.getElementById('cap-up').click(); await new Promise(r => setTimeout(r, 100)); return { before: w0, after: document.getElementById('story-head').textContent, cap: document.getElementById('cap').value }; })()`);
  await js(`document.getElementById('cap-down').click(); document.getElementById('cap-down').click(); true`);
  await shot("02_demo_results_desktop.png", false);
  // Your week (v2): extra shifts shrink a week, a job and a club change the plan, alerts act on the plan
  R.week = await js(`(async () => { const sum0 = document.getElementById('week-sum').textContent;
    document.querySelectorAll('.setup').forEach(d => d.open = true);
    document.getElementById('a-title').value = 'Choir'; document.getElementById('a-when').value = 'M 6-8pm'; document.getElementById('a-add').click(); await new Promise(r => setTimeout(r, 150));
    const sum1 = document.getElementById('week-sum').textContent;
    document.querySelector('#acts li:last-child button').click(); await new Promise(r => setTimeout(r, 150));
    const mon = CrunchCore.ymd(CrunchCore.addDays(CrunchCore.mondayOf(new Date()), 14)), wk = CrunchApp.analysis().weeks.find(w => CrunchCore.ymd(w.start) === mon);
    const cap0 = wk ? wk.cap : null;
    document.getElementById('le-kind').value = 'extra'; document.getElementById('le-date').value = mon; document.getElementById('le-hours').value = '6'; document.getElementById('le-add').click(); await new Promise(r => setTimeout(r, 150));
    const wk2 = CrunchApp.analysis().weeks.find(w => CrunchCore.ymd(w.start) === mon), cap1 = wk2 ? wk2.cap : null;
    document.querySelector('#life-events li:last-child button').click(); await new Promise(r => setTimeout(r, 150));
    return { sum0, sum1, capBefore: cap0, capWithExtraShifts: cap1,
      alerts: [...document.querySelectorAll('#alerts-list li')].map(l => l.className + ': ' + l.querySelector('.t').textContent),
      planDays: [...document.querySelectorAll('.daycol')].map(c => c.querySelector('h3').textContent + ' ' + c.querySelectorAll('ol li').length),
      study: document.querySelectorAll('#soon .tag.study').length, bills: document.querySelectorAll('#soon .tag.admin').length,
      lifeRows: (CrunchApp.state().courses.find(c => c.id === 'life') || { events: [] }).events.length }; })()`);
  R.lifeAdd = await js(`(async () => { const sel = document.getElementById('lf-preset'); sel.value = 'aid'; sel.dispatchEvent(new Event('change'));
    document.getElementById('lf-date').value = CrunchCore.ymd(CrunchCore.addDays(new Date(), 12)); document.getElementById('lf-add').click(); await new Promise(r => setTimeout(r, 150));
    const life = CrunchApp.state().courses.find(c => c.id === 'life'); const last = life.events[life.events.length - 1];
    const st = document.getElementById('lf-status').textContent; life.events.pop(); localStorage.setItem('crunchmap.v1', JSON.stringify(CrunchApp.state()));
    return { added: last, status: st }; })()`);
  R.skip = await js(`(async () => { const b = [...document.querySelectorAll('#alerts-list button')].find(b => /swapped/.test(b.textContent)); if (!b) return 'no shift alert'; const n = document.querySelectorAll('#alerts-list li').length; b.click(); await new Promise(r => setTimeout(r, 150)); const m = document.querySelectorAll('#alerts-list li').length; CrunchApp.state().skips = {}; localStorage.setItem('crunchmap.v1', JSON.stringify(CrunchApp.state())); return n + ' -> ' + m; })()`);
  await send("Page.reload", {}); for (let i = 0; i < 40; i++) { await sleep(250); if (await js(`document.readyState === 'complete' && typeof CrunchApp === 'object'`).catch(() => false)) break; }
  await js(`document.querySelectorAll('.setup').forEach(d => d.open = true); true`);
  R.axeWeek = await js(AXE);
  await js(`document.querySelector('.yourweek').scrollIntoView(); true`); await shot("02a_your_week_desktop.png", false);
  await js(`document.querySelectorAll('.setup').forEach(d => d.open = false); document.getElementById('alerts').scrollIntoView(); true`); await shot("02f_alerts_desktop.png", false);
  await js(`document.getElementById('planner').scrollIntoView(); true`); await shot("02g_week_plan_desktop.png", false);
  R.axePlanner = await js(AXE);
  await js(`document.getElementById('h-soon').scrollIntoView(); true`); await shot("02d_next_two_weeks_desktop.png", false);
  await js(`document.querySelector('.life').scrollIntoView(); true`); await shot("02e_life_admin_desktop.png", false);
  R.report = await js(`(async () => { document.getElementById('report-open').click(); await new Promise(r => setTimeout(r, 150)); return document.getElementById('report-tiles').innerText.split(String.fromCharCode(10)).filter(Boolean).join(' / '); })()`);
  R.axeReport = await js(AXE);
  await js(`document.getElementById('report').scrollIntoView(); true`); await shot("02h_report_desktop.png", false);
  await js(`document.getElementById('report-open').click(); window.scrollTo(0,0); true`);
  // Flatten my storms
  R.flatten = await js(`(async () => { const b = document.getElementById('flatten'); if (!b) return 'no flatten button';
    const t0 = performance.now(); b.click();
    for (let i = 0; i < 60 && document.getElementById('flat').hidden; i++) await new Promise(r => setTimeout(r, 100));
    return { ms: Math.round(performance.now() - t0), summary: document.getElementById('flat-summary').textContent, moves: document.querySelectorAll('#flat-out .moves li').length, focus: document.activeElement.id }; })()`);
  R.axeFlatten = await js(AXE);
  await js(`document.getElementById('flat').scrollIntoView(); true`); await shot("02b_flatten_desktop.png", false);
  R.applied = await js(`(async () => { const b = document.getElementById('flat-apply'); if (b.hidden) return 'nothing to apply'; b.click(); await new Promise(r => setTimeout(r, 200));
    return { head: document.getElementById('story-head').textContent, kicker: document.querySelector('#story .kicker').textContent, undo: !!document.getElementById('unplan'), stormWeeks: document.querySelectorAll('#stripes .stripe.l4').length }; })()`);
  await js(`window.scrollTo(0,0); true`); await shot("02c_after_flatten_desktop.png", false);
  R.undone = await js(`(async () => { document.getElementById('unplan').click(); await new Promise(r => setTimeout(r, 200)); return { head: document.getElementById('story-head').textContent, stormWeeks: document.querySelectorAll('#stripes .stripe.l4').length }; })()`);
  await js(`document.querySelectorAll('#weeks details').forEach(d => d.open = true); true`);
  R.axeResults = await js(AXE);
  await js(`document.querySelectorAll('#weeks details').forEach(d => d.open = false); document.querySelector('#weeks > li.hot details').open = true; document.getElementById('h-map').scrollIntoView(); true`);
  await shot("03_semester_map_desktop.png", false);

  // .ics content (capture the blob instead of downloading)
  R.ics = await js(`(async () => { let text = ''; const orig = URL.createObjectURL; URL.createObjectURL = b => { b.text().then(t => text = t); return 'blob:x'; };
    HTMLAnchorElement.prototype._click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () {};
    document.getElementById('ics').click(); await new Promise(r => setTimeout(r, 300));
    URL.createObjectURL = orig; HTMLAnchorElement.prototype.click = HTMLAnchorElement.prototype._click;
    return { events: (text.match(/BEGIN:VEVENT/g) || []).length, starts: (text.match(/SUMMARY:Start:/g) || []).length, first: text.split('\\r\\n').slice(0, 12).join(' | ') }; })()`);

  // Forecast card
  await js(`document.getElementById('share').click(); true`); await sleep(700);
  R.card = await js(`({ shown: !document.getElementById('card-wrap').hidden, w: document.getElementById('card-img').naturalWidth, h: document.getElementById('card-img').naturalHeight, focus: document.activeElement.id, alt: document.getElementById('card-img').alt })`);
  const dataUrl = await js(`document.getElementById('card-img').src`);
  writeFileSync(join(outDir, "04_forecast_card.png"), Buffer.from(dataUrl.split(",")[1], "base64"));
  R.axeCard = await js(AXE);

  // Add your own course: paste -> confirm -> save
  await js(`document.getElementById('add-course').click(); document.getElementById('c-name').value = 'BIO 120 Cell Biology';
    document.getElementById('c-text').value = 'Lab report 1 due Oct 2\\nWeek 15: Midterm 2\\nQuiz 3 - Dec 8\\nReading: chapter 4\\nFinal project due December 9'; true`);
  await js(`document.getElementById('find').click(); true`); await sleep(300);
  R.confirm = await js(`({ focus: document.activeElement.id, note: document.getElementById('confirm-note').textContent, rows: [...document.querySelectorAll('#rows tr')].map(tr => tr._get()) })`);
  R.axeEditor = await js(AXE);
  await js(`document.getElementById('editor').scrollIntoView(); true`);
  await shot("05_confirm_table_desktop.png", false);
  await js(`document.getElementById('save-course').click(); true`); await sleep(400);
  R.afterSave = await js(`({ courses: CrunchApp.state().courses.map(c => c.name + ':' + c.events.length), crunch: document.getElementById('story').innerText.split('\\n').filter(Boolean).slice(0, 3), persisted: !!localStorage.getItem('crunchmap.v1') })`);

  // Mobile first screen + dark
  await view(390, 844);
  await go(url); await sleep(300);
  R.mobile = await js(`(() => { const q = id => Math.round(document.getElementById(id).getBoundingClientRect().bottom); return { stripesBottom: q('stripes'), storyHeadBottom: q('story-head'), storyBottom: q('story'), vh: innerHeight, overflowX: document.documentElement.scrollWidth > innerWidth }; })()`);
  await js(`window.scrollTo(0, document.getElementById('story').offsetTop - 10); true`); await shot('06b_story_mobile.png', false); await js(`window.scrollTo(0,0); true`);
  await shot("06_results_mobile.png", false);
  await view(390, 844, true);
  await go(url); await sleep(300);
  R.axeDark = await js(AXE);
  await shot("07_results_mobile_dark.png", false);
  await view(1280, 900);
  await go(new URL("about-parser.html", url).href);
  R.axeAbout = await js(AXE);
  await shot("08_about_parser.png", true);

  // Offline
  await go(url);
  await send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await send("Page.reload", {}); for (let i = 0; i < 40; i++) { await sleep(250); if (await js(`document.readyState === 'complete' && typeof CrunchApp === 'object'`).catch(() => false)) break; }
  R.offline = await js(`(async () => ({ online: navigator.onLine, core: typeof CrunchCore, app: typeof CrunchApp, pdf: typeof CrunchPDF, err: window.__err || null, title: document.title, results: !document.getElementById('results').hidden, story: document.getElementById('story-head') ? document.getElementById('story-head').textContent : null, courses: (JSON.parse(localStorage.getItem('crunchmap.v1') || '{}').courses || []).length, caches: await caches.keys(), cached: (await Promise.all((await caches.keys()).map(n => caches.open(n).then(c => c.keys())))).map(k => k.length) }))()`);
  await send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
} catch (e) {
  R.error = String(e && e.stack || e);
} finally {
  console.log(JSON.stringify(R, null, 1));
  try { ws && ws.close(); } catch {}
  try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: "ignore" }); } catch { edge.kill(); }
}
