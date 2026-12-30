// Open syllabus PDFs through the real file input in headless Edge and list what the confirm table gets.
// Usage: node tools/pdf_check.mjs http://127.0.0.1:8782/ <file.pdf> [term-start YYYY-MM-DD] [more.pdf ...]
import { spawn, execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [url, ...rest] = process.argv.slice(2);
const files = [], terms = [];
for (const r of rest) { if (/^\d{4}-\d{2}-\d{2}$/.test(r)) terms[files.length - 1] = r; else files.push(resolve(r)); }
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = 9400 + Math.floor(Math.random() * 500), profile = mkdtempSync(join(tmpdir(), "rfr-edge-"));
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws;
try {
  let t; for (let i = 0; i < 50; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  ws = new WebSocket(t.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r, { once: true }));
  let id = 0; const p = new Map(); ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
  await send("Page.enable"); await send("DOM.enable"); await send("Runtime.enable");
  for (let k = 0; k < files.length; k++) {
    await send("Page.navigate", { url }); await sleep(1200);
    await js(`localStorage.clear(); true`); await send("Page.reload", {}); await sleep(1200);
    if (terms[k]) await js(`localStorage.setItem('crunchmap.v1', JSON.stringify({ termStart: '${terms[k]}', termEnd: '${terms[k].slice(0, 4)}-12-20', capacity: 15, courses: [] })); true`);
    await send("Page.reload", {});
    for (let i = 0; i < 30; i++) { await sleep(300); if (await js(`!!document.getElementById('start-own') && document.readyState === 'complete'`)) break; }
    await js(`document.getElementById('start-own').click(); true`); await sleep(300);
    const doc = await send("DOM.getDocument", {});
    const q = await send("DOM.querySelector", { nodeId: doc.result.root.nodeId, selector: "#c-file" });
    await send("DOM.setFileInputFiles", { nodeId: q.result.nodeId, files: [files[k]] });
    console.log("files set:", await js(`document.getElementById('c-file').files.length + ' editor hidden=' + document.getElementById('editor').hidden + ' pdf=' + typeof window.CrunchPDF`));
    // Some headless builds don't fire change for setFileInputFiles; fire it ourselves if nothing started.
    await sleep(300);
    if (!(await js(`document.getElementById('file-status').textContent`))) await js(`document.getElementById('c-file').dispatchEvent(new Event('change')); true`);
    let out;
    for (let i = 0; i < 40; i++) { await sleep(500); out = await js(`document.getElementById('file-status').textContent`); if (/^Read |Couldn|No text/.test(out)) break; }
    const res = await js(`({ status: document.getElementById('file-status').textContent, name: document.getElementById('c-name').value, note: document.getElementById('confirm-note').textContent,
      rows: [...document.querySelectorAll('#rows tr')].map(tr => { const g = tr._get(); return (g.date || '----------') + '  ' + g.type.padEnd(12) + ' ' + g.title; }) })`);
    if (process.env.DUMP) console.log(await js(`document.getElementById('c-text').value.split(String.fromCharCode(10)).filter(l => new RegExp(process_env_DUMP, 'i').test(l)).join(String.fromCharCode(10))`.replace("process_env_DUMP", JSON.stringify(process.env.DUMP))));
    console.log("== " + files[k]); console.log(res.status); console.log(res.note);
    res.rows.forEach(r => console.log("   " + r));
  }
} catch (e) { console.log("ERROR " + (e.stack || e)); }
finally { try { ws && ws.close(); } catch {} try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: "ignore" }); } catch { edge.kill(); } }
