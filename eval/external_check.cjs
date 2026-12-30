// External check on public course schedule pages (not tuned on). Converts HTML tables to text the way a
// browser copy does (cells -> tabs, rows -> lines), parses, and lists every result for a by-hand review.
const fs = require("fs"), path = require("path");
const core = require(path.join(__dirname, "..", "app", "core.js"));
const [file, termStart] = process.argv.slice(2);
const html = fs.readFileSync(file, "utf8");
const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "")
  .replace(/<\/t[dh]>\s*/gi, "\t").replace(/<\/tr>|<br\s*\/?>|<\/p>|<\/li>|<\/h\d>|<\/div>/gi, "\n")
  .replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/[ ]+/g, " ").replace(/\n\s*\n+/g, "\n");
const [y, m, d] = termStart.split("-").map(Number);
const ev = core.parseSchedule(text, new Date(y, m - 1, d));
console.log(`${path.basename(file)}: ${ev.length} events, ${ev.filter(e => e.date).length} dated`);
ev.forEach(e => console.log(`  ${e.date || "----------"}  ${e.type.padEnd(12)} ${e.title}`));
