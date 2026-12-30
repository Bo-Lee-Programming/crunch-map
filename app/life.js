/* Crunch Map life engine: the rest of a student's week.
 * Class times, job shifts, activities, sleep and a rest day become free time per day; coursework is scheduled
 * into those free slots; pay and bills become a cash-flow forecast; everything feeds one list of alerts with
 * fixes; and a semester report sums it up. Plain script, no network; works in the browser and in Node. */
(function (root) {
  "use strict";
  var C = root.CrunchCore || (typeof require !== "undefined" ? require("./core.js") : null);
  var DAY = 86400000;
  var DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  // ---------- time slots: "MWF 10:00-10:50; Tu Th 4-8pm; Sat 10am-4pm" ----------
  function parseTime(t, ampmHint) {
    var m = /^\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?\s*$/i.exec(t || "");
    if (!m) return null;
    var h = +m[1], mi = +(m[2] || 0), ap = (m[3] || ampmHint || "").toLowerCase();
    if (ap[0] === "p" && h < 12) h += 12;
    if (ap[0] === "a" && h === 12) h = 0;
    if (h > 24 || mi > 59) return null;
    return h * 60 + mi;
  }
  function parseDays(str) {
    var s = str.toLowerCase().replace(/[^a-z]/g, " "), out = [];
    var words = { mon: 0, monday: 0, tue: 1, tues: 1, tuesday: 1, wed: 2, weds: 2, wednesday: 2, thu: 3, thur: 3, thurs: 3, thursday: 3, fri: 4, friday: 4, sat: 5, saturday: 5, sun: 6, sunday: 6, weekdays: -1, daily: -2, weekends: -3 };
    s.split(/\s+/).filter(Boolean).forEach(function (tok) {
      if (tok in words) { var v = words[tok]; if (v === -1) out.push(0, 1, 2, 3, 4); else if (v === -2) out.push(0, 1, 2, 3, 4, 5, 6); else if (v === -3) out.push(5, 6); else out.push(v); return; }
      // letter codes: M T W R F S U, and "th"/"tu"/"sa"/"su"
      var i = 0;
      while (i < tok.length) {
        var two = tok.substr(i, 2);
        if (two === "th") { out.push(3); i += 2; continue; }
        if (two === "tu") { out.push(1); i += 2; continue; }
        if (two === "sa") { out.push(5); i += 2; continue; }
        if (two === "su") { out.push(6); i += 2; continue; }
        var ch = tok[i], map = { m: 0, t: 1, w: 2, r: 3, f: 4, s: 5, u: 6 };
        if (ch in map) out.push(map[ch]);
        i++;
      }
    });
    return out.filter(function (d, k) { return out.indexOf(d) === k; }).sort();
  }
  function parseSlots(str) {
    var out = [];
    String(str || "").split(/[;\n]+/).forEach(function (part) {
      var m = /^(.*?)(\d{1,2}(?::\d{2})?\s*(?:am|pm|a|p)?)\s*(?:-|–|—|to)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm|a|p)?)\s*$/i.exec(part.trim());
      if (!m) return;
      var endAp = (/(am|pm|a|p)\s*$/i.exec(m[3]) || [])[1];
      var e = parseTime(m[3]), sNoHint = parseTime(m[2]);
      var s = /(am|pm|a|p)\s*$/i.test(m[2]) ? sNoHint : parseTime(m[2], endAp);
      if (s != null && e != null && endAp && !/(am|pm|a|p)\s*$/i.test(m[2]) && s > e) s = parseTime(m[2]); // "11-1pm"
      // "MW 2:00-3:15" with no am/pm: class and shift times before 7 are afternoon times
      if (s != null && e != null && !/(am|pm|a|p)s*$/i.test(m[2]) && !endAp && s < 7 * 60) { s += 720; if (e < s) e += 720; }
      if (s == null || e == null || e <= s) return;
      parseDays(m[1]).forEach(function (d) { out.push({ d: d, s: s, e: e }); });
    });
    return out;
  }
  function hm(min) { var h = Math.floor(min / 60), m = min % 60, ap = h >= 12 && h < 24 ? "pm" : "am", h12 = h % 12 === 0 ? 12 : h % 12; return h12 + (m ? ":" + String(m).padStart(2, "0") : "") + ap; }
  function slotHours(slots) { return slots.reduce(function (s, x) { return s + (x.e - x.s) / 60; }, 0); }
  function dow(d) { return (d.getDay() + 6) % 7; }
  function ymd(d) { return C.ymd(d); }

  // ---------- defaults ----------
  function ensure(state) {
    state.body = state.body || { sleep: 8, wake: "7:30", personal: 2.5, rest: 6 };
    state.jobs = state.jobs || [];
    state.activities = state.activities || [];
    state.bills = state.bills || [];
    state.money = state.money || { balance: 0 };
    state.skips = state.skips || {};
    state.paid = state.paid || {};
    state.sessDone = state.sessDone || {};
    state.lifeEvents = state.lifeEvents || [];
    return state;
  }

  // ---------- fixed blocks on a date ----------
  function fixedBlocks(state, date) {
    var d = dow(date), key = ymd(date), out = [];
    (state.courses || []).forEach(function (c) {
      parseSlots(c.meets).forEach(function (sl) { if (sl.d === d) out.push({ s: sl.s, e: sl.e, kind: "class", label: c.name, ref: c.id }); });
    });
    (state.jobs || []).forEach(function (j, ji) {
      if (state.skips[key + "|" + ji]) return;
      parseSlots(j.shifts).forEach(function (sl) { if (sl.d === d) out.push({ s: sl.s, e: sl.e, kind: "shift", label: j.title, ref: ji }); });
    });
    (state.activities || []).forEach(function (a) {
      parseSlots(a.when).forEach(function (sl) { if (sl.d === d) out.push({ s: sl.s, e: sl.e, kind: "activity", label: a.title }); });
    });
    return out.sort(function (a, b) { return a.s - b.s; });
  }
  function awake(state) {
    var w = parseTime(state.body.wake || "7:30") || 450, sl = +state.body.sleep || 8;
    return { s: w, e: Math.min(24 * 60 + w, w + Math.round((24 - sl) * 60)) };
  }
  // Free intervals on a date (minutes from midnight; may run past 24:00 for late bedtimes).
  function dayFree(state, date) {
    var a = awake(state), blocks = fixedBlocks(state, date), rest = state.body.rest != null && +state.body.rest === dow(date);
    // An hour to get going after waking and half an hour to wind down before bed are never scheduled.
    var free = rest ? [] : [[a.s + 60, a.e - 30]];
    blocks.forEach(function (b) {
      var next = [];
      free.forEach(function (f) {
        if (b.e <= f[0] || b.s >= f[1]) { next.push(f); return; }
        if (b.s > f[0]) next.push([f[0], b.s]);
        if (b.e < f[1]) next.push([b.e, f[1]]);
      });
      free = next;
    });
    free = free.filter(function (f) { return f[1] - f[0] >= 20; });
    var mins = free.reduce(function (s, f) { return s + f[1] - f[0]; }, 0);
    var personal = rest ? 0 : (+state.body.personal || 0) * 60; // meals, getting ready, travel: kept free
    return { blocks: blocks, free: free, hours: Math.max(0, (mins - personal) / 60), rest: rest, awake: a };
  }
  // A normal week (no busy-week changes) as numbers for the setup panel.
  function normalWeek(state, monday) {
    var t = { sleep: 7 * (+state.body.sleep || 8), classes: 0, shifts: 0, activities: 0, personal: 0, rest: 0, free: 0 };
    for (var i = 0; i < 7; i++) {
      var day = C.addDays(monday, i), f = dayFree(state, day);
      f.blocks.forEach(function (b) { var h = (b.e - b.s) / 60; if (b.kind === "class") t.classes += h; else if (b.kind === "shift") t.shifts += h; else t.activities += h; });
      if (f.rest) t.rest += (f.awake.e - f.awake.s) / 60; else t.personal += +state.body.personal || 0;
      t.free += f.hours;
    }
    Object.keys(t).forEach(function (k) { t[k] = Math.round(t[k] * 2) / 2; });
    return t;
  }
  function extraShiftHours(state, monday) {
    return state.lifeEvents.filter(function (e) { return e.kind === "extra" && +C.mondayOf(C.parseYmd(e.date)) === +monday; }).reduce(function (s, e) { return s + (+e.hours || 0); }, 0);
  }
  function lostHours(state, monday) {
    return state.lifeEvents.filter(function (e) { return +C.mondayOf(C.parseYmd(e.date)) === +monday; }).reduce(function (s, e) { return s + (+e.hours || 0); }, 0);
  }
  function weekFree(state, monday) {
    var h = 0; for (var i = 0; i < 7; i++) h += dayFree(state, C.addDays(monday, i)).hours;
    return Math.max(0, h - lostHours(state, monday));
  }
  // Coursework hours a given week can really hold: your normal target, minus that week's busy-week losses,
  // and never more than the free time left after sleep, classes, shifts, activities and your rest day.
  function capacityFn(state) {
    ensure(state);
    var cache = {};
    return function (monday) {
      var k = +monday; if (k in cache) return cache[k];
      var target = Math.max(0, (+state.capacity || 15) - lostHours(state, monday));
      return (cache[k] = Math.round(Math.min(target, weekFree(state, monday)) * 2) / 2);
    };
  }

  // ---------- day-by-day schedule ----------
  // Places exam study sessions on their days first (moving them to the nearest earlier day with room when a day is
  // full of shifts or classes), then fills free slots earliest-deadline-first, spreading each item across its window.
  function planDays(state, analysis, sessions, today, until) {
    ensure(state);
    var days = {}, risks = [], moved = [];
    var end = until || C.addDays(analysis.weeks[analysis.weeks.length - 1].end, 1);
    var weekCap = {}; analysis.weeks.forEach(function (w) { weekCap[+w.start] = w.cap; });
    function dayInfo(d) {
      var k = ymd(d);
      if (!days[k]) {
        var f = dayFree(state, d), mon = +C.mondayOf(d), cap = weekCap[mon];
        var activeDays = 0; for (var i = 0; i < 7; i++) if (!dayFree(state, C.addDays(C.mondayOf(d), i)).rest) activeDays++;
        var budget = Math.min(f.hours, cap == null ? f.hours : cap / Math.max(1, activeDays) * 1.6);
        days[k] = { date: d, fixed: f.blocks, free: f.free.map(function (x) { return x.slice(); }), freeHours: f.hours, budget: budget, used: 0, blocks: [], rest: f.rest };
      }
      return days[k];
    }
    function place(info, hours, label, kind, item, maxChunk) {
      var need = Math.round(hours * 60), placed = 0;
      for (var i = 0; i < info.free.length && need > 0; i++) {
        var f = info.free[i], len = f[1] - f[0];
        if (len < 25) continue;
        var take = Math.min(len, need, maxChunk ? maxChunk * 60 : 9999);
        take = Math.round(take / 15) * 15; if (take < 15) continue;
        info.blocks.push({ s: f[0], e: f[0] + take, kind: kind, label: label, item: item });
        f[0] += take + (take >= 90 ? 15 : 0); need -= take; placed += take;
      }
      info.used += placed / 60;
      return placed / 60;
    }
    // 1. study sessions
    (sessions || []).forEach(function (s) {
      if (s.date < today || s.date >= end) return;
      var d = s.date, info = dayInfo(d), got = 0, tries = 0;
      while (tries < 4) {
        info = dayInfo(d);
        if (!info.rest && info.free.some(function (f) { return f[1] - f[0] >= s.hours * 60; })) { got = place(info, s.hours, "Study " + s.n + "/" + s.of + ": " + s.item.ev.title, "study", s, s.hours); break; }
        var prev = C.addDays(d, -1); if (prev < today) break; d = prev; tries++;
      }
      if (+d !== +s.date && got) moved.push({ session: s, to: d, why: dayFree(state, s.date).rest ? "your rest day" : "no room that day" });
      s.placedOn = got ? d : null;
    });
    // 2. coursework, earliest deadline first
    var tasks = analysis.items.filter(function (x) { return !x.done && x.date > today; }).map(function (x) {
      var st = x.start < today ? today : x.start, en = x.end || x.date;
      var sesH = (sessions || []).filter(function (s) { return s.item === x && s.placedOn; }).reduce(function (a, s) { return a + s.hours; }, 0);
      return { x: x, start: st, end: en, left: Math.max(0, x.hours - sesH) };
    }).sort(function (a, b) { return a.end - b.end; });
    for (var d = new Date(today); d < end; d = C.addDays(d, 1)) {
      var info = dayInfo(d);
      if (info.rest) continue;
      var room = Math.max(0, info.budget - info.used);
      tasks.forEach(function (t) {
        if (room < 0.25 || t.left < 0.25 || d < t.start || d >= t.end) return;
        var daysLeft = Math.max(1, Math.round((t.end - d) / DAY));
        var want = Math.min(t.left, Math.max(t.left / daysLeft * 1.3, 0.5), 2.5, room);
        var got = place(info, want, t.x.ev.title, "work", t.x, 2.5);
        t.left -= got; room -= got;
      });
    }
    tasks.forEach(function (t) { if (t.left >= 0.5 && t.end <= end) risks.push({ item: t.x, left: Math.round(t.left * 2) / 2 }); });
    Object.keys(days).forEach(function (k) { days[k].blocks.sort(function (a, b) { return a.s - b.s; }); });
    return { days: days, risks: risks, moved: moved, dayInfo: dayInfo };
  }

  // ---------- money: pay and bills ----------
  function money(state, today, end) {
    ensure(state);
    var ev = [];
    state.jobs.forEach(function (j, ji) {
      var wage = +j.wage || 0; if (!wage) return;
      var period = j.payday === "weekly" ? 7 : 14, payDow = 4; // paid on Fridays
      var first = C.addDays(C.mondayOf(today), payDow); if (first < today) first = C.addDays(first, 7);
      for (var p = first; p <= end; p = C.addDays(p, period)) {
        var hours = 0;
        for (var k = 1; k <= period; k++) {
          var d = C.addDays(p, -k - 2); // pay covers the period ending the Wednesday before payday
          if (state.skips[ymd(d) + "|" + ji]) continue;
          parseSlots(j.shifts).forEach(function (sl) { if (sl.d === dow(d)) hours += (sl.e - sl.s) / 60; });
        }
        for (var w = 0; w < period / 7; w++) hours += ji === 0 ? extraShiftHours(state, C.mondayOf(C.addDays(p, -7 * (w + 1)))) : 0;
        if (hours > 0) ev.push({ date: p, kind: "pay", title: j.title + " pay", amount: Math.round(hours * wage), hours: hours });
      }
    });
    state.bills.forEach(function (b) {
      var amt = +b.amount || 0; if (!amt) return;
      if (b.repeat === "once" && b.date) { var d = C.parseYmd(b.date); if (d >= today && d <= end) ev.push({ date: d, kind: "bill", title: b.title, amount: -amt, key: b.title + "|" + b.date }); return; }
      var day = Math.max(1, Math.min(28, +b.day || 1));
      for (var m = new Date(today.getFullYear(), today.getMonth(), day); m <= end; m = new Date(m.getFullYear(), m.getMonth() + 1, day)) {
        if (m < today) continue;
        ev.push({ date: m, kind: "bill", title: b.title, amount: -amt, key: b.title + "|" + ymd(m) });
      }
    });
    ev.sort(function (a, b) { return a.date - b.date || (a.kind === "pay" ? -1 : 1); });
    var bal = +state.money.balance || 0, low = [];
    ev.forEach(function (e) {
      e.paid = e.kind === "bill" && !!state.paid[e.key];
      if (!e.paid) bal += e.amount;
      e.balance = bal;
      if (e.kind === "bill" && !e.paid && bal < 0) low.push(e);
    });
    return { events: ev, low: low, end: bal };
  }

  // ---------- alerts with fixes ----------
  function alerts(state, a, plan, cash, today) {
    var out = [], ni = -1;
    a.weeks.forEach(function (w, i) { if (today >= w.start && today < C.addDays(w.end, 1)) ni = i; });
    // storms ahead
    a.weeks.forEach(function (w, i) {
      if (!w.crunch || w.end < today) return;
      var over = Math.round((w.hours - w.cap) * 2) / 2, why = [];
      if (w.life.length) why.push(w.life.map(function (l) { return (l.kind === "extra" ? "extra shifts" : l.title.toLowerCase()) + " (−" + l.hours + " h)"; }).join(", "));
      out.push({ level: "high", kind: "storm", week: w, title: "Week " + w.n + " (" + fmtR(w) + ") needs " + w.hours + " h; you have " + w.cap + ".",
        body: "Going " + over + " h over usually comes out of sleep." + (why.length ? " That week also has " + why.join(", ") + "." : ""),
        actions: [{ label: "Flatten my storms", act: "flatten" }, { label: "Open week " + w.n, act: "week", arg: w.start }] });
    });
    // deadlines the schedule can't fit
    plan.risks.forEach(function (r) {
      out.push({ level: "high", kind: "risk", title: r.item.ev.title + " (" + r.item.course.name + "): about " + r.left + " h won't fit before " + C.parseYmd(C.ymd(r.item.date)).toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ".",
        body: "Your free slots before the deadline are already full. Start it sooner, lower its hours, or free a slot (swap a shift, skip a club meeting).",
        actions: [{ label: "Flatten my storms", act: "flatten" }, { label: "Open its week", act: "week", arg: C.mondayOf(r.item.date) }] });
    });
    // shifts right before exams
    a.items.forEach(function (x) {
      if (x.done || !(x.ev.type === "exam" || x.ev.type === "final") || x.date < today) return;
      [0, -1].forEach(function (off) {
        var d = C.addDays(x.date, off);
        fixedBlocks(state, d).forEach(function (b) {
          if (b.kind !== "shift") return;
          if (off === -1 && b.e < 19 * 60) return; // only evening shifts the night before
          out.push({ level: "med", kind: "shift-exam", title: "Shift " + DAYS[dow(d)] + " " + hm(b.s) + "–" + hm(b.e) + (off ? " the night before " : " on the day of ") + x.ev.title + " (" + x.course.name + ").",
            body: "Try to swap it. If you do, mark it here: your schedule and pay forecast will update.",
            actions: [{ label: "I swapped this shift", act: "skip", arg: ymd(d) + "|" + b.ref }] });
        });
      });
    });
    // money: the first bill that would overdraw you, plus whether it keeps happening
    var monthlyBills = state.bills.filter(function (b) { return b.repeat !== "once"; }).reduce(function (s, b) { return s + (+b.amount || 0); }, 0);
    var pays = cash.events.filter(function (p) { return p.kind === "pay"; }), monthlyPay = 0;
    if (pays.length >= 2) monthlyPay = pays.reduce(function (s, p) { return s + p.amount; }, 0) / Math.max(1, (pays[pays.length - 1].date - pays[0].date) / DAY + 14) * 30.4;
    cash.low.slice(0, 1).forEach(function (e) {
      var nextPay = cash.events.filter(function (p) { return p.kind === "pay" && p.date > e.date; })[0];
      var deficit = -e.balance, job = state.jobs[0], need = job && +job.wage ? Math.ceil(deficit / +job.wage) : 0;
      var actions = [];
      if (need) {
        // the week before the bill with the most room left for coursework
        var best = null;
        a.weeks.forEach(function (w) {
          if (C.addDays(w.end, 1) - today < 3 * DAY || C.addDays(w.start, 11) > e.date) return; // enough days left, and paid in time
          var slack = w.cap - w.hours - need; if (!best || slack > best.slack) best = { w: w, slack: slack };
        });
        if (best) actions.push({ label: "Add " + need + " h of shifts in week " + best.w.n, act: "extra", arg: { date: ymd(best.w.start), hours: need } });
      }
      out.push({ level: "high", kind: "money", title: e.title + " $" + (-e.amount) + " due " + fmtD(e.date) + " would leave you at −$" + Math.round(deficit) + ".",
        body: (nextPay ? "Next pay is " + fmtD(nextPay.date) + " ($" + nextPay.amount + "). " : "") +
          (cash.low.length > 1 ? "It happens " + cash.low.length + " times before the term ends" + (monthlyPay && monthlyBills > monthlyPay ? ": your bills run about $" + Math.round(monthlyBills - monthlyPay) + " a month more than your pay" : "") + ". " : "") + (need ? (actions.length ? "About " + need + " h of extra shifts would cover it; the plan picks the week with the most room, and those hours come out of that week's coursework." : "Shifts picked up now would be paid after it's due. Ask about a few days' grace or a payment plan, or move money from savings.") : "Update your balance or bills if this is off."),
        actions: actions });
    });
    // admin deadlines this week
    a.items.forEach(function (x) {
      if (x.done || (x.ev.type !== "admin" && x.ev.type !== "application")) return;
      var n = Math.round((x.date - today) / DAY);
      if (n >= 0 && n <= 7) out.push({ level: "med", kind: "admin", title: x.ev.title + " is due " + (n === 0 ? "today" : n === 1 ? "tomorrow" : "in " + n + " days") + ".", body: "Admin deadlines are hard stops: no late days.", actions: [] });
    });
    // study sessions that had to move (one summary)
    var mv = plan.moved.filter(function (m) { return m.to >= today; });
    if (mv.length) out.push({ level: "info", kind: "moved", title: mv.length + " study session" + (mv.length > 1 ? "s" : "") + " moved to an earlier day.",
      body: mv.slice(0, 4).map(function (m) { return m.session.item.ev.title + " → " + fmtD(m.to) + " (" + m.why + ")"; }).join("; ") + (mv.length > 4 ? "; …" : "") + ".", actions: [] });
    var rank = { high: 0, med: 1, info: 2 };
    return out.sort(function (p, q) { return rank[p.level] - rank[q.level]; });
  }
  function fmtD(d) { return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); }
  function fmtR(w) { return w.start.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + "–" + w.end.toLocaleDateString("en-US", { month: "short", day: "numeric" }); }

  // ---------- semester report ----------
  function report(state, a, sessions, today) {
    ensure(state);
    var items = a.items, done = items.filter(function (x) { return x.done; });
    var past = items.filter(function (x) { return x.date < today; });
    var onTime = past.filter(function (x) { return x.done && (!x.ev.doneAt || x.ev.doneAt <= C.ymd(x.date)); }).length;
    var perCourse = {};
    items.forEach(function (x) { var k = x.course.name; perCourse[k] = perCourse[k] || { done: 0, total: 0 }; perCourse[k].total += x.hours; if (x.done) perCourse[k].done += x.hours; });
    var worked = 0, earned = 0;
    state.jobs.forEach(function (j, ji) {
      for (var d = C.parseYmd(state.termStart); d < today; d = C.addDays(d, 1)) {
        if (state.skips[ymd(d) + "|" + ji]) continue;
        parseSlots(j.shifts).forEach(function (sl) { if (sl.d === dow(d)) { worked += (sl.e - sl.s) / 60; earned += (sl.e - sl.s) / 60 * (+j.wage || 0); } });
      }
    });
    var busiest = a.weeks.slice().sort(function (p, q) { return (q.hours + q.doneHours) - (p.hours + p.doneHours); })[0];
    var sesTotal = Object.keys(state.sessDone).length;
    return {
      deadlines: items.length, done: done.length, pastDue: past.length, onTime: onTime,
      hoursDone: Math.round(done.reduce(function (s, x) { return s + x.hours; }, 0)), hoursLeft: Math.round(items.filter(function (x) { return !x.done; }).reduce(function (s, x) { return s + x.hours; }, 0)),
      perCourse: perCourse, shiftsWorked: Math.round(worked), earned: Math.round(earned),
      busiest: busiest, stormsAhead: a.weeks.filter(function (w) { return w.crunch && w.end >= today; }).length,
      flattened: state.flattened || 0, studyDone: sesTotal, studyPlanned: (sessions || []).length + sesTotal,
      billsPaid: Object.keys(state.paid).length, sleep: state.body.sleep, ended: today > C.parseYmd(state.termEnd)
    };
  }

  var api = { DAYS: DAYS, parseSlots: parseSlots, parseDays: parseDays, hm: hm, slotHours: slotHours, ensure: ensure, fixedBlocks: fixedBlocks, dayFree: dayFree,
    normalWeek: normalWeek, weekFree: weekFree, capacityFn: capacityFn, planDays: planDays, money: money, alerts: alerts, report: report };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.CrunchLife = api;
})(typeof window !== "undefined" ? window : globalThis);
