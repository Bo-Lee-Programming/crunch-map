/* Crunch Map core: parse pasted course schedules, score weekly load, plan start dates, export .ics.
 * Plain script: works from file://, a web server, or Node (require). No network. */
(function (root) {
  "use strict";

  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  var DAY = 86400000;

  // ---------- event types ----------
  // hours = default work estimate (editable per item); lead = days of work before the deadline.
  var TYPES = {
    final:        { label: "Final exam",   hours: 12, lead: 10, big: true },
    exam:         { label: "Exam",         hours: 8,  lead: 7,  big: true },
    project:      { label: "Project",      hours: 15, lead: 14, big: true },
    paper:        { label: "Paper",        hours: 10, lead: 8,  big: true },
    presentation: { label: "Presentation", hours: 5,  lead: 5,  big: false },
    quiz:         { label: "Quiz",         hours: 2,  lead: 2,  big: false },
    assignment:   { label: "Assignment",   hours: 4,  lead: 4,  big: false },
    application:  { label: "Application",  hours: 6,  lead: 14, big: true },
    admin:        { label: "Admin deadline", hours: 1, lead: 5, big: false }
  };
  // Quick-add presets for deadlines that aren't from a course.
  var LIFE_PRESETS = [
    { key: "scholarship", title: "Scholarship application", type: "application", hours: 8 },
    { key: "internship", title: "Internship / job application", type: "application", hours: 4 },
    { key: "grad", title: "Grad school or transfer application", type: "application", hours: 12 },
    { key: "aid", title: "Financial aid form (FAFSA / CSS)", type: "admin", hours: 3 },
    { key: "registration", title: "Course registration opens", type: "admin", hours: 1 },
    { key: "drop", title: "Add / drop or withdraw deadline", type: "admin", hours: 1 },
    { key: "housing", title: "Housing application", type: "admin", hours: 2 },
    { key: "visa", title: "Visa / I-20 travel signature", type: "admin", hours: 1 },
    { key: "other", title: "", type: "admin", hours: 1 }
  ];
  var TYPE_RULES = [
    ["final", /\bfinal (exam|examination|test)\b|\bfinals?\s*(week|period)\b/i],
    ["exam", /\b(mid-?term|exam|examination|test|prelim)\b/i],
    ["project", /\b(project|capstone|prototype|portfolio)\b/i],
    ["paper", /\b(paper|essay|report|thesis|literature review|lab write-?up|writeup|write-up|draft)\b/i],
    ["presentation", /\b(presentation|present|poster|demo day|pitch)\b/i],
    ["final", /^(?!.*\b(essay|paper|project|draft|report|presentation|portfolio)\b).*\bfinal\b/i],
    ["application", /\b(scholarship|fellowship|internship application|job application|grad(uate)? school application|application due|apply by)\b/i],
    ["admin", /\b(registration|add\/drop|add-drop|withdraw(al)? deadline|fafsa|financial aid|housing application|visa|i-20|tuition due)\b/i],
    ["quiz", /\bquiz(zes)?\b/i],
    ["assignment", /\b(problem set|pset|p-set|homework|hw ?\d*|assignment|lab ?\d*|worksheet|exercise|reading response|response paper|discussion post|due)\b/i]
  ];
  var EVENT_HINT = /\b(due|mid-?term|exam|final|quiz|test|prelim|project|paper|essay|report|presentation|problem set|pset|homework|hw ?#? ?\d|assignment|lab ?#? ?\d|draft|poster)\b/i;
  var NOT_EVENT = /\b(no class|holiday|break|recess|office hours|lecture|reading:|readings?:|topic|chapter|ch\.|introduction|review session)\b/i;

  function classify(text) {
    for (var i = 0; i < TYPE_RULES.length; i++) if (TYPE_RULES[i][1].test(text)) return TYPE_RULES[i][0];
    return "assignment";
  }

  // ---------- dates ----------
  var RE_MDY = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/;
  var RE_MON = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s*(\d{4}))?/i;
  var RE_DMON = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\b/i;
  var RE_WEEK = /\bweek\s*(\d{1,2})\b/i;

  function ymd(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function parseYmd(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; }
  function mondayOf(d) { var wd = (d.getDay() + 6) % 7; return addDays(d, -wd); }

  // Pick the year that puts month/day inside the term (term start - 3 weeks .. +9 months).
  function withYear(month, day, year, termStart) {
    if (year) { year = +year; if (year < 100) year += 2000; return new Date(year, month, day); }
    var y = termStart.getFullYear();
    for (var k = -1; k <= 1; k++) {
      var d = new Date(y + k, month, day);
      var diff = (d - termStart) / DAY;
      if (diff >= -21 && diff <= 270) return d;
    }
    return new Date(y, month, day);
  }

  var RE_DUE = /\b(due|by|until)\b[^\n]{0,12}?((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/i;
  function findDate(line, termStart) {
    var due = RE_DUE.exec(line);
    if (due) { var inner = findDateRaw(due[2], termStart); if (inner) { inner.text = due[2]; return inner; } }
    return findDateRaw(line, termStart);
  }
  function findDateRaw(line, termStart) {
    var m;
    if ((m = RE_MON.exec(line))) return { date: withYear(MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2], m[3], termStart), text: m[0] };
    if ((m = RE_DMON.exec(line))) return { date: withYear(MONTHS[m[2].slice(0, 3).toLowerCase()], +m[1], null, termStart), text: m[0] };
    if ((m = RE_MDY.exec(line))) {
      var mo = +m[1] - 1, da = +m[2];
      if (mo >= 0 && mo < 12 && da >= 1 && da <= 31) return { date: withYear(mo, da, m[3], termStart), text: m[0] };
    }
    if ((m = RE_WEEK.exec(line))) {
      var w = +m[1];
      if (w >= 1 && w <= 20) return { date: addDays(mondayOf(termStart), (w - 1) * 7 + 4), text: m[0], approx: true }; // Friday of that week
    }
    return null;
  }

  function cleanTitle(line, dateText) {
    var t = line.replace(dateText || "", " ")
      .replace(/\b(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(day)?\b\.?,?/gi, " ")
      .replace(/\b(due( on| by)?|on|by)\s*$/i, " ")
      .replace(/\s*[|\t]+\s*/g, " — ")
      .replace(/^[\s—:,.\-–]+|[\s—:,.\-–]+$/g, "")
      .replace(/\s{2,}/g, " ");
    return t.length > 90 ? t.slice(0, 87) + "…" : t;
  }

  // Parse pasted schedule text into candidate events. A date seen on a line with no event
  // (e.g. a table's date column copied on its own line) carries to the following lines.
  function parseSchedule(text, termStart) {
    var lines = String(text || "").replace(/\r/g, "").split(/\n/);
    var out = [], carry = null, carryAge = 0;
    lines.forEach(function (raw) {
      var line = raw.replace(/\s+/g, " ").trim();
      if (!line) { carryAge++; return; }
      var found = findDate(line, termStart);
      // A line can hold several "X due 9/17; Y due 9/20" pieces.
      var pieces = line.split(/;\s+(?=[A-Za-z])/);
      var anyEvent = false;
      pieces.forEach(function (piece) {
        if (!EVENT_HINT.test(piece)) return;
        if (/^(week|wk|date|day|lecture|topic|topics|due|dues|homework|or|exams?|assignments?|readings?|notes|session|class|[\s#\/—-])+$/i.test(piece.replace(/[\t|,]/g, " "))) return;
        var lead = /^\s*(reading|lecture|topic)/i.test(piece);
        if (NOT_EVENT.test(piece) && !/\b(due|exam|mid-?term|final|quiz|test)\b/i.test(piece)) return;
        if (lead && !/\bdue\b/i.test(piece)) return;
        if (/\bassigned\b/i.test(piece) && !/\bdue\b/i.test(piece)) return;
        if (/\b(review|practice|solutions?|sign-?up|office hours)\b/i.test(piece) && !/\bdue\b/i.test(piece)) return;
        var f = findDate(piece, termStart) || found || (carry && carryAge <= 2 ? carry : null);
        anyEvent = true;
        // Table rows (cells separated by tabs or pipes): title comes only from the cells that name the deadline.
        var cells = raw.split(/\t|\s\|\s/).map(function (c) { return c.trim(); }).filter(Boolean);
        var titleSrc = piece;
        if (cells.length > 1) {
          var ev = cells.filter(function (c) { return EVENT_HINT.test(c) && !/^(due|week|date)$/i.test(c); });
          // Prefer the cell that says "due", else the right-most one (usually the Due column); never repeat a cell.
          if (ev.length) titleSrc = ev.filter(function (c) { return /\bdue\b/i.test(c); }).pop() || ev[ev.length - 1];
        }
        var title = cleanTitle(titleSrc, f && f.text).replace(/^\d{1,2}\s+(?=[A-Za-z])/, "");
        if (!title) return;
        // Undated sentences (policies, grading notes) are suggested but start unticked.
        var prose = !f && (title.length > 45 || /%/.test(piece) || /\b(will|must|should|may|are|is|be|you|your)\b/i.test(piece));
        out.push({ title: title, type: classify(piece), date: f ? ymd(f.date) : "", approx: !!(f && f.approx), keep: !prose, source: line.slice(0, 160) });
      });
      if (found && !anyEvent) { carry = found; carryAge = 0; } else if (found) { carry = found; carryAge = 0; } else carryAge++;
    });
    // de-duplicate identical (title, date)
    var seen = {};
    return out.filter(function (e) { var k = e.title.toLowerCase() + "|" + e.date; if (seen[k]) return false; seen[k] = 1; return true; });
  }

  // ---------- load per week ----------
  function weeksOf(termStart, termEnd) {
    var weeks = [], m = mondayOf(termStart), n = 1;
    while (m <= termEnd && n <= 30) { weeks.push({ n: n, start: m, end: addDays(m, 6), events: [], hours: 0, doneHours: 0, starts: [], work: [] }); m = addDays(m, 7); n++; }
    return weeks;
  }
  function weekIndexOf(weeks, d) {
    for (var i = 0; i < weeks.length; i++) if (d >= weeks[i].start && d < addDays(weeks[i].end, 1)) return i;
    return -1;
  }
  function hoursOf(ev) { var h = parseFloat(ev.hours); return isFinite(h) && h >= 0 ? h : (TYPES[ev.type] || TYPES.assignment).hours; }

  // Spread an item's hours evenly over the days from its start date up to the day before it is due.
  // With `now`, unfinished work can't happen in the past: it is spread from today (overdue work lands today).
  function spread(weeks, x, field, now) {
    field = field || "hours";
    var s = x.start, e = x.end || x.date;
    if (now && field === "hours") { if (s < now) s = now; if (e <= s) e = addDays(s, 1); }
    var days = Math.max(1, Math.round((e - s) / DAY));
    var per = x.hours / days;
    for (var k = 0; k < days; k++) {
      var i = weekIndexOf(weeks, addDays(s, k));
      if (i >= 0) { weeks[i][field] += per; if (field === "hours" && weeks[i].work.indexOf(x) < 0) weeks[i].work.push(x); }
    }
  }

  // Forecast levels by hours of work against the hours you said you have each week.
  var LEVELS = [
    { key: "clear", label: "Clear" },     // no work
    { key: "fair", label: "Fair" },       // under 50% of capacity
    { key: "cloudy", label: "Cloudy" },   // 50–85%
    { key: "stormy", label: "Stormy" },   // 85–110%
    { key: "warning", label: "Storm warning" } // over 110%: this is a crunch week
  ];
  function levelOf(hours, capacity) {
    if (hours < 0.25) return 0;
    if (!(capacity > 0)) return 4;
    var r = hours / capacity;
    return r < 0.5 ? 1 : r < 0.85 ? 2 : r <= 1.1 ? 3 : 4;
  }

  // courses: [{ id, name, color, events: [{title,type,date,hours?,done?}] }]; capacity = hours/week available.
  // lifeEvents: [{ title, date (any day of that week), hours }] = hours a week loses to trips, extra shifts, etc.
  function analyzeTerm(courses, termStart, termEnd, capacity, now, lifeEvents) {
    var capFn = typeof capacity === "function" ? capacity : null;
    if (!capFn) capacity = capacity >= 0 ? capacity : 15;
    var weeks = weeksOf(termStart, termEnd);
    // capacity may be a number (same every week) or a function(week) giving that week's coursework hours.
    weeks.forEach(function (w) { w.cap = capFn ? Math.max(0, capFn(w.start, w)) : capacity; w.life = []; });
    (lifeEvents || []).forEach(function (le) {
      if (!le || !le.date) return;
      var i = weekIndexOf(weeks, parseYmd(le.date)); if (i < 0) return;
      var hrs = Math.max(0, parseFloat(le.hours) || 0);
      if (!capFn) weeks[i].cap = Math.max(0, weeks[i].cap - hrs); // a capacity function already accounts for busy weeks
      weeks[i].life.push({ title: le.title || "Busy week", hours: hrs, kind: le.kind || "lose" });
    });
    var all = [];
    courses.forEach(function (c) {
      c.events.forEach(function (e) {
        if (!e.date) return;
        var d = parseYmd(e.date), t = TYPES[e.type] || TYPES.assignment;
        var planned = !!e.start;
        var start = planned ? parseYmd(e.start) : addDays(d, -t.lead);
        if (start < termStart) start = new Date(termStart);
        if (start >= d) start = addDays(d, -1);
        var end = e.finish ? parseYmd(e.finish) : d;
        if (end > d) end = d;
        if (end <= start) end = addDays(start, 1);
        all.push({ course: c, ev: e, date: d, end: end, t: t, hours: hoursOf(e), start: start, pulled: false, planned: planned, done: !!e.done });
      });
    });
    all.forEach(function (x) { var i = weekIndexOf(weeks, x.date); if (i >= 0) weeks[i].events.push(x); });
    var open = all.filter(function (x) { return !x.done; });
    open.forEach(function (x) { spread(weeks, x, "hours", now); });
    // Start big items a week earlier when their work window runs into an overloaded week.
    open.filter(function (x) { return x.t.big && !x.planned; }).forEach(function (x) {
      var i0 = weekIndexOf(weeks, x.start), i1 = weekIndexOf(weeks, addDays(x.date, -1));
      var over = false;
      for (var i = Math.max(0, i0); i <= i1 && i >= 0; i++) if (weeks[i].hours > weeks[i].cap * 1.1) over = true;
      var earlier = addDays(x.start, -7);
      if (over && earlier >= termStart && (!now || earlier >= now)) { x.start = earlier; x.pulled = true; }
    });
    weeks.forEach(function (w) { w.hours = 0; w.work = []; });
    open.forEach(function (x) { spread(weeks, x, "hours", now); });
    all.filter(function (x) { return x.done; }).forEach(function (x) { spread(weeks, x, "doneHours"); });
    var max = Math.max.apply(null, weeks.map(function (w) { return Math.max(w.hours + w.doneHours, w.cap * 1.25); }).concat([1]));
    weeks.forEach(function (w) {
      w.hours = Math.round(w.hours * 10) / 10;
      w.doneHours = Math.round(w.doneHours * 10) / 10;
      w.level = levelOf(w.hours, w.cap);
      w.crunch = w.level === 4;
      w.events.sort(function (a, b) { return a.date - b.date; });
    });
    var plan = open.filter(function (x) { return x.t.big || x.planned; }).map(function (x) {
      return { course: x.course, ev: x.ev, due: x.date, start: x.start, finish: x.end < x.date ? x.end : null, pulled: x.pulled, planned: x.planned, hours: x.hours };
    });
    plan.forEach(function (p) { var i = weekIndexOf(weeks, p.start); if (i >= 0) weeks[i].starts.push(p); });
    plan.sort(function (a, b) { return a.start - b.start; });
    return { weeks: weeks, max: max, plan: plan, count: all.length, done: all.length - open.length, capacity: capFn ? Math.round(weeks.reduce(function (s, w) { return s + w.cap; }, 0) / Math.max(1, weeks.length)) : capacity, items: all };
  }

  // ---------- flatten the storms ----------
  // Greedy leveling: repeatedly move the start of one open item a week earlier (never before `notBefore`)
  // when that lowers the total overload (hours above capacity, squared) the most. Returns the moves.
  function overload(a, fromIdx) {
    var s = 0;
    a.weeks.forEach(function (w, i) { if (i >= fromIdx) { var o = w.hours - w.cap; if (o > 0) s += o * o; } });
    return s;
  }
  function stats(a, fromIdx) {
    var ws = a.weeks.filter(function (w, i) { return i >= fromIdx; });
    return { storms: ws.filter(function (w) { return w.crunch; }).length,
      peak: Math.max.apply(null, ws.map(function (w) { return w.hours; }).concat([0])),
      over: Math.round(ws.reduce(function (s, w) { return s + Math.max(0, w.hours - w.cap); }, 0)) };
  }
  function flatten(courses, termStart, termEnd, capacity, notBefore, lifeEvents) {
    var work = JSON.parse(JSON.stringify(courses));
    var floor = notBefore && notBefore > termStart ? notBefore : termStart;
    var base = analyzeTerm(work, termStart, termEnd, capacity, notBefore, lifeEvents);
    var fromIdx = Math.max(0, weekIndexOf(base.weeks, floor));
    var original = {};
    base.items.forEach(function (x) { original[x.course.id + "|" + x.course.events.indexOf(x.ev)] = ymd(x.start) + "/" + ymd(x.end); });
    var best = overload(base, fromIdx), cur = base;
    for (var iter = 0; iter < 60 && best > 0; iter++) {
      var pick = null;
      cur.items.forEach(function (x) {
        if (x.done) return;
        // only items whose work touches an overloaded week
        var touches = cur.weeks.some(function (w, i) { return i >= fromIdx && w.hours > w.cap && w.work.indexOf(x) >= 0; });
        if (!touches) return;
        var ci = work.indexOf(x.course), ei = x.course.events.indexOf(x.ev), ev = work[ci].events[ei];
        var earlier = addDays(x.start, -7);
        if (earlier < floor) earlier = new Date(floor);
        if (x.start < floor) return; // already under way: its start can't move
        var cands = [];
        if (earlier < x.start) cands.push({ start: ymd(earlier), finish: ev.finish }); // start sooner, same finish
        var endEarlier = addDays(x.end, -7);
        if (endEarlier > addDays(earlier, 2) && endEarlier > floor) cands.push({ start: ymd(earlier < x.start ? earlier : x.start), finish: ymd(endEarlier) }); // whole window a week sooner
        var prevS = ev.start, prevF = ev.finish;
        cands.forEach(function (cd) {
          ev.start = cd.start; ev.finish = cd.finish;
          var score = overload(analyzeTerm(work, termStart, termEnd, capacity, notBefore, lifeEvents), fromIdx);
          if (score < best - 0.01 && (!pick || score < pick.score)) pick = { ci: ci, ei: ei, start: cd.start, finish: cd.finish, score: score };
        });
        ev.start = prevS; ev.finish = prevF;
        if (ev.start === undefined) delete ev.start; if (ev.finish === undefined) delete ev.finish;
      });
      if (!pick) break;
      work[pick.ci].events[pick.ei].start = pick.start;
      if (pick.finish) work[pick.ci].events[pick.ei].finish = pick.finish; else delete work[pick.ci].events[pick.ei].finish;
      best = pick.score;
      cur = analyzeTerm(work, termStart, termEnd, capacity, notBefore, lifeEvents);
    }
    // Report only what the planner itself set (not side effects of the default rules).
    var moves = [];
    cur.items.forEach(function (x) {
      var ci = work.indexOf(x.course), ei = x.course.events.indexOf(x.ev), orig = courses[ci] && courses[ci].events[ei];
      if (!orig || (orig.start === x.ev.start && orig.finish === x.ev.finish)) return;
      var k = x.course.id + "|" + ei, now = ymd(x.start) + "/" + ymd(x.end);
      if (!x.done && original[k] && original[k] !== now) moves.push({ courseId: x.course.id, index: x.course.events.indexOf(x.ev), title: x.ev.title, course: x.course.name,
        from: original[k].split("/")[0], to: ymd(x.start), finish: x.end < x.date ? ymd(x.end) : null, due: ymd(x.date), hours: x.hours });
    });
    moves.sort(function (a, b) { return a.to < b.to ? -1 : 1; });
    return { moves: moves, before: stats(base, fromIdx), after: stats(cur, fromIdx), beforeAnalysis: base, afterAnalysis: cur, fromIdx: fromIdx };
  }

  // ---------- exam study plans ----------
  var STEPS = [
    "Review notes and list what you don't get yet",
    "Practice problems on the weakest topics",
    "Past exam or practice test, untimed",
    "Fix mistakes from the practice test",
    "Timed practice test, then light review",
    "Light review and sleep"
  ];
  // Sessions get closer together near the exam. Past days are dropped. Returns [{ date, n, of, hours, step }].
  function studySessions(x, now) {
    if (!x || x.done || !(x.t && (x.ev.type === "exam" || x.ev.type === "final"))) return [];
    var first = x.start, last = addDays(x.date, -1);
    var span = Math.max(1, Math.round((last - first) / DAY));
    var count = Math.max(3, Math.min(6, Math.round(x.hours / 2)));
    var fr = [0, 0.3, 0.55, 0.75, 0.9, 1].slice(0, count);
    if (count < 6) fr = fr.slice(0, count - 1).concat([1]);
    var days = [];
    fr.forEach(function (f) { var d = addDays(first, Math.round(f * span)); if (!days.length || +d !== +days[days.length - 1]) days.push(d); });
    var per = Math.round(x.hours / days.length * 2) / 2;
    return days.map(function (d, i) {
      var step = STEPS[Math.min(STEPS.length - 1, Math.round(i * (STEPS.length - 1) / Math.max(1, days.length - 1)))];
      return { date: d, n: i + 1, of: days.length, hours: per, step: step, item: x };
    }).filter(function (s) { return !now || s.date >= now; });
  }
  function studyPlans(analysis, now) {
    var out = [];
    analysis.items.forEach(function (x) { studySessions(x, now).forEach(function (s) { out.push(s); }); });
    return out.sort(function (a, b) { return a.date - b.date; });
  }

  // ---------- compare with a friend ----------
  // A share code holds only the term start and hours per week (no course names or titles).
  function encodeForecast(analysis) {
    var w = analysis.weeks;
    return "CM2." + ymd(w[0].start).replace(/-/g, "") + "." + w.map(function (x) { return x.level; }).join("");
  }
  function decodeForecast(code) {
    var m2 = /^CM2\.(\d{8})\.([0-4]{1,30})$/i.exec(String(code || "").trim());
    if (m2) { var s2 = m2[1]; return { start: new Date(+s2.slice(0, 4), +s2.slice(4, 6) - 1, +s2.slice(6, 8)), levels: m2[2].split("").map(Number) }; }
    var m = /^CM1\.(\d{8})\.(\d{1,3})\.([0-9a-z]{1,30})$/i.exec(String(code || "").trim());
    if (!m) return null;
    var s = m[1], start = new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
    return { start: start, capacity: +m[2], hours: m[3].toLowerCase().split("").map(function (c) { return parseInt(c, 36); }) };
  }
  // Align a friend's weeks to yours by date. Returns per-week { mine, theirs, both } levels and suggestions.
  function compare(analysis, friend) {
    var rows = analysis.weeks.map(function (w) {
      var k = Math.round((w.start - mondayOf(friend.start)) / (7 * DAY));
      var arr = friend.levels || friend.hours, th = k >= 0 && k < arr.length ? arr[k] : null;
      return { week: w, mine: w.level, theirs: th == null ? null : friend.levels ? th : levelOf(th, friend.capacity) };
    });
    var shared = rows.filter(function (r) { return r.mine === 4 && r.theirs === 4; });
    var study = rows.filter(function (r) { return r.theirs != null && r.mine <= 2 && r.theirs <= 2 && r.week.n > 1; });
    return { rows: rows, sharedCrunch: shared, studyWeeks: study };
  }

  // ---------- .ics ----------
  function icsEscape(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }
  function icsDate(d) { return ymd(d).replace(/-/g, ""); }
  function toICS(courses, analysis, includeStarts, sessions) {
    var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Crunch Map//EN", "CALSCALE:GREGORIAN"];
    var uid = 0;
    var add = function (date, summary, desc) {
      L.push("BEGIN:VEVENT", "UID:crunchmap-" + (++uid) + "-" + icsDate(date) + "@local", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + icsDate(date), "DTEND;VALUE=DATE:" + icsDate(addDays(date, 1)),
        "SUMMARY:" + icsEscape(summary), "DESCRIPTION:" + icsEscape(desc || ""), "END:VEVENT");
    };
    courses.forEach(function (c) {
      c.events.forEach(function (e) { if (e.date) add(parseYmd(e.date), c.name + ": " + e.title, (TYPES[e.type] || TYPES.assignment).label + (e.approx ? " (approximate date)" : "")); });
    });
    (sessions || []).forEach(function (s) { add(s.date, "Study " + s.n + "/" + s.of + ": " + s.item.course.name + " " + s.item.ev.title, s.step + " (about " + s.hours + " h). Spaced practice planned by Crunch Map."); });
    if (includeStarts) analysis.plan.forEach(function (p) { add(p.start, "Start: " + p.course.name + " " + p.ev.title, "Due " + ymd(p.due) + ", about " + Math.round(p.hours) + " hours of work. Planned by Crunch Map."); });
    L.push("END:VCALENDAR");
    return L.join("\r\n") + "\r\n";
  }

  var api = { TYPES: TYPES, classify: classify, parseSchedule: parseSchedule, analyzeTerm: analyzeTerm, toICS: toICS,
    ymd: ymd, parseYmd: parseYmd, addDays: addDays, mondayOf: mondayOf, LEVELS: LEVELS, hoursOf: hoursOf,
    flatten: flatten, studySessions: studySessions, studyPlans: studyPlans, LIFE_PRESETS: LIFE_PRESETS, encodeForecast: encodeForecast, decodeForecast: decodeForecast, compare: compare, version: "1.0.0" };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.CrunchCore = api;
})(typeof window !== "undefined" ? window : globalThis);