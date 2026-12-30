// Parser check. dev = the demo courses (tuned on). external = public course schedule pages fetched live,
// converted to text the way a student would copy them; scored by counting assessment rows by hand-written rules.
const path = require("path");
const core = require(path.join(__dirname, "..", "app", "core.js"));
require(path.join(__dirname, "..", "app", "demo.js"));
const demo = globalThis.CRUNCH_DEMO;
const term = new Date(2026, 7, 24);

// Expected events in the demo (title fragment, date, type).
const EXPECT = {
  "CS 201 Data Structures": [["HW 1", "2026-09-04", "assignment"], ["HW 2", "2026-09-18", "assignment"], ["HW 3", "2026-10-02", "assignment"],
    ["Midterm 1", "2026-10-07", "exam"], ["HW 4", "2026-10-23", "assignment"], ["HW 5", "2026-11-06", "assignment"],
    ["Midterm 2", "2026-11-11", "exam"], ["Final project", "2026-12-04", "project"], ["Final exam", "2026-12-11", "final"]],
  "ECON 110 Microeconomics": [["Problem Set 1", "2026-09-09", "assignment"], ["Problem Set 2", "2026-09-23", "assignment"], ["Midterm", "2026-10-07", "exam"],
    ["Problem Set 3", "2026-10-21", "assignment"], ["Policy brief", "2026-11-11", "paper"], ["Problem Set 4", "2026-11-18", "assignment"], ["Final exam", "2026-12-09", "final"]],
  "WRIT 150 Writing Seminar": [["Essay 1 draft", "2026-09-11", "paper"], ["Essay 1 final", "2026-09-25", "paper"], ["Essay 2", "2026-11-13", "paper"],
    ["Group presentation", "2026-12-02", "presentation"], ["Portfolio project", "2026-12-10", "project"]]
};

let exp = 0, found = 0, rightDate = 0, rightType = 0, extra = 0;
for (const c of demo.courses) {
  const got = core.parseSchedule(c.text, term);
  const want = EXPECT[c.name];
  exp += want.length;
  const used = new Set();
  for (const [frag, date, type] of want) {
    const i = got.findIndex((g, k) => !used.has(k) && g.title.toLowerCase().includes(frag.toLowerCase()));
    if (i < 0) { console.log("  MISSING", c.name, frag); continue; }
    used.add(i); found++;
    if (got[i].date === date) rightDate++; else console.log("  DATE", c.name, frag, got[i].date, "!=", date);
    if (got[i].type === type) rightType++; else console.log("  TYPE", c.name, frag, got[i].type, "!=", type);
  }
  got.forEach((g, k) => { if (!used.has(k)) { extra++; console.log("  EXTRA", c.name, JSON.stringify(g.title), g.date); } });
}
console.log(`demo (dev): found ${found}/${exp}, date right ${rightDate}/${exp}, type right ${rightType}/${exp}, extra rows ${extra}`);
module.exports = { found, exp };
