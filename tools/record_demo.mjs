// Record a captioned demo video of Crunch Map in headless Edge (DevTools screencast) and encode it to WebM (VP8)
// with Playwright's bundled ffmpeg. Usage: node tools/record_demo.mjs http://127.0.0.1:8782/ out.webm [ffmpeg.exe]
import { spawn, execSync } from "node:child_process";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const url = process.argv[2] || "http://127.0.0.1:8782/";
const out = process.argv[3] || "crunch-map-demo.webm";
const FFMPEG = process.argv[4] || join(homedir(), "AppData/Local/ms-playwright/ffmpeg-1011/ffmpeg-win64.exe");
if (!existsSync(FFMPEG)) { console.error("ffmpeg not found: " + FFMPEG); process.exit(1); }
const W = 1280, H = 720, FPS = 15;
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = 9400 + Math.floor(Math.random() * 500), profile = mkdtempSync(join(tmpdir(), "rfr-edge-"));
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = []; // { t: ms, data: base64 jpeg }
let t0 = 0, ws;

const CAPTION = `(() => { window.__cap = function (t) {
  var d = document.getElementById('__cap'); if (!d) { d = document.createElement('div'); d.id = '__cap'; d.setAttribute('aria-hidden', 'true');
  d.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:1040px;width:calc(100% - 80px);background:#1c2238;color:#f2ecdf;font:600 25px/1.3 "Bricolage Grotesque",system-ui,sans-serif;padding:14px 22px;box-shadow:5px 5px 0 #e5306f;z-index:99999;text-align:center;letter-spacing:-.01em';
  document.body.appendChild(d); } d.textContent = t; d.style.display = t ? 'block' : 'none'; }; })();`;

try {
  let targets; for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", e => {
    const m = JSON.parse(e.data);
    if (m.method === "Page.screencastFrame") {
      frames.push({ t: Date.now() - t0, data: m.params.data });
      ws.send(JSON.stringify({ id: ++id, method: "Page.screencastFrameAck", params: { sessionId: m.params.sessionId } }));
    }
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
  const ready = async () => { for (let i = 0; i < 40; i++) { await sleep(250); if (await js(`document.readyState === 'complete' && typeof CrunchApp === 'object'`).catch(() => false)) break; } await sleep(300); };
  const cast = () => send("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  const cap = (t) => js(`__cap(${JSON.stringify(t)}); true`);
  const scrollTo = (sel, block = "start") => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (e) { const y = e.getBoundingClientRect().top + scrollY - ${block === "start" ? 24 : 160}; window.scrollTo({ top: y, behavior: 'smooth' }); } return true; })()`);
  const click = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click(); true`);

  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable"); await send("DOM.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: CAPTION });
  await send("Page.navigate", { url }); await ready();
  await js(`localStorage.clear(); true`); await send("Page.reload", {}); await ready();
  await js(`document.fonts.ready.then(() => true)`);
  // Let the service worker install so the offline scene at the end is real.
  await js(`navigator.serviceWorker.ready.then(() => true)`); await sleep(800);

  t0 = Date.now(); await cast();
  const txt = (sel) => js(`(document.querySelector(${JSON.stringify(sel)}) || {}).textContent || ""`);
  await cap("Every syllabus lists its own deadlines. None of them knows about your job, your club, your rent, or your sleep."); await sleep(6000);
  await cap("Crunch Map is the command center for your whole semester."); await sleep(3500);
  await click("#demo"); await js(`window.scrollTo(0,0); true`);
  await cap("A sample student: three classes, a library job, a robotics club, rent to pay."); await sleep(5500);
  await scrollTo("#story"); await sleep(900);
  await cap("The worst week is a storm. " + (await txt("#story-head"))); await sleep(5000);
  await scrollTo("#alerts"); await sleep(900);
  await cap("Heads up: it checks everything against everything. Storms, a shift the night before an exam, a bill that would overdraw you."); await sleep(8000);
  await js(`(() => { const b = [...document.querySelectorAll('#alerts-list button')].find(b => /swapped/.test(b.textContent)); if (b) b.click(); return true; })()`); await sleep(600);
  await cap("Swapped that shift? Mark it. The plan and the pay forecast update."); await sleep(4500);
  await scrollTo("#story"); await sleep(600);
  await cap("One tap: Flatten my storms."); await sleep(1200);
  await click("#flatten"); await sleep(1800); await scrollTo("#flat"); await sleep(900);
  const summary = (await txt("#flat-summary")).split(". ").slice(0, 1).join(". ").replace(/\s*\(a normal week gives you \d+(\.\d+)?\)/, "");
  await cap(summary + ". Deadlines never move."); await sleep(6500);
  await click("#flat-apply"); await sleep(600);
  await scrollTo("#planner"); await sleep(1000);
  await cap("The week plan: classes, shifts and the club are fixed. Coursework and exam study fill the free time, earliest deadline first. Sunday stays a rest day."); await sleep(9000);
  await click("#plan-next"); await sleep(1500);
  await scrollTo(".yourweek"); await sleep(800);
  await js(`document.getElementById('busy').open = true; document.getElementById('d-work').open = true; true`); await sleep(600);
  await cap("Your week: sleep, class times, job shifts, clubs, money. Everything else is built on it."); await sleep(5500);
  const mon = await js(`CrunchCore.ymd(CrunchCore.addDays(CrunchCore.mondayOf(new Date()), 21))`);
  await js(`(() => { document.getElementById('le-kind').value = 'extra'; document.getElementById('le-name').value = 'Extra shifts'; document.getElementById('le-date').value = ${JSON.stringify("")} || ${JSON.stringify(mon)}; document.getElementById('le-hours').value = '6'; document.getElementById('le-add').click(); return true; })()`);
  await sleep(700); await js(`document.getElementById('busy').open = true; document.getElementById('busy').scrollIntoView({ block: 'start' }); window.scrollBy(0, -12); true`); await sleep(1200);
  await cap("Pick up 6 h of extra shifts in one week: more pay, 6 fewer hours for coursework that week, and the forecast adjusts."); await sleep(7500);
  await js(`document.querySelectorAll('.setup').forEach(d => d.open = false); true`);
  await scrollTo("#h-soon"); await sleep(900);
  await cap("Next two weeks in one list: what to start, what's due, spaced exam study, and bills. Tick things off as you go."); await sleep(6500);
  await click("#soon input[type=checkbox]"); await sleep(1500);
  await scrollTo(".life"); await sleep(900);
  await cap("Scholarships, financial aid, registration: the deadlines no syllabus lists join the same forecast."); await sleep(6000);
  await scrollTo(".actions", "center"); await sleep(600);
  await click("#report-open"); await sleep(800); await scrollTo("#report"); await sleep(900);
  await cap("The semester report: deadlines met, hours finished, study done, shifts worked, storms flattened."); await sleep(6500);
  await click("#report-open"); await sleep(300);
  await click("#add-course"); await sleep(800); await scrollTo("#editor"); await sleep(800);
  await cap("Add a class from its syllabus PDF. It's read on your device, and nothing is uploaded."); await sleep(3000);
  await click("#sample-pdf");
  for (let i = 0; i < 40; i++) { await sleep(300); if (await js(`/^Read /.test(document.getElementById('file-status').textContent)`)) break; }
  await sleep(500); await scrollTo("#confirm"); await sleep(900);
  await cap("Every deadline lands in a table you check. Past ones are already marked done."); await sleep(5000);
  await click("#save-course"); await sleep(700);
  await scrollTo("#story"); await sleep(800); await click("#flatten"); await sleep(2500); await scrollTo("#flat"); await sleep(900);
  await cap("A fourth class on top of a job: even the best plan doesn't fit, and Crunch Map says so, before the drop deadline does."); await sleep(7500);
  await click("#flat-cancel"); await sleep(300); await js(`window.scrollTo({ top: 0, behavior: 'smooth' }); true`); await sleep(800);
  await send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await cap("Offline now. Reload…"); await sleep(1600);
  await send("Page.reload", {}); await ready(); await cast();
  await cap("Still works. No account, no server, no AI service. Everything stays on your device."); await sleep(5000);
  await cap("Crunch Map: the command center for your semester."); await sleep(4000);
  await send("Page.stopScreencast"); const total = Date.now() - t0;

  // Resample to a constant frame rate (repeat the latest frame) and encode.
  frames.sort((a, b) => a.t - b.t);
  const n = Math.ceil(total / 1000 * FPS);
  const ff = spawn(FFMPEG, ["-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "pipe:0",
    "-c:v", "libvpx", "-b:v", "2500k", "-crf", "8", "-qmin", "2", "-qmax", "30", "-pix_fmt", "yuv420p", "-auto-alt-ref", "0", out], { stdio: ["pipe", "ignore", "pipe"] });
  let err = ""; ff.stderr.on("data", d => err += d);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const t = i * 1000 / FPS;
    while (k + 1 < frames.length && frames[k + 1].t <= t) k++;
    if (!ff.stdin.write(Buffer.from(frames[k].data, "base64"))) await new Promise(r => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  const code = await new Promise(r => ff.on("close", r));
  console.log(JSON.stringify({ seconds: Math.round(total / 1000), capturedFrames: frames.length, encodedFrames: n, ffmpeg: code, out, tail: code ? err.slice(-600) : "" }));
} catch (e) {
  console.log("ERROR " + (e.stack || e));
} finally {
  try { ws && ws.close(); } catch {}
  try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: "ignore" }); } catch { edge.kill(); }
}
