(function () {
  "use strict";
  var APP_VERSION = "2.0.0";
  var C = window.CrunchCore, $ = function (id) { return document.getElementById(id); };
  var KEY = "crunchmap.v1";
  var COLORS = ["#2b4597", "#e5306f", "#f3c24e", "#1f8a70", "#ec8a3a", "#7b4bb7", "#5a6b7d", "#b5651d"];
  var DAY = 86400000;
  var FRIEND_PATTERN = "0469856a3279b4e7c20"; // sample friend's hours per week, used only with the sample semester
  function sampleFriend() { return "CM1." + state.termStart.replace(/-/g, "") + ".12." + FRIEND_PATTERN; }
  var L = window.CrunchLife;
  var state = load() || { termStart: "", termEnd: "", capacity: 16, courses: [] };
  if (!(state.capacity > 0)) state.capacity = 16;
  if (!Array.isArray(state.lifeEvents)) state.lifeEvents = [];
  // v1.3 saved free hours minus weekly commitments; v2 saves coursework hours and models the rest of the week.
  if (Array.isArray(state.commitments)) {
    var used = state.commitments.reduce(function (s, c) { return s + (parseFloat(c.hours) || 0); }, 0);
    state.capacity = Math.max(3, state.capacity - used);
    state.activities = (state.activities || []).concat(state.commitments.map(function (c) { return { title: c.title, when: "", hours: c.hours }; }));
    delete state.commitments;
  }
  L.ensure(state);
  function coursework() { return state.capacity; }
  function capFn() { return L.capacityFn(state); }
  var editing = null, current = null, friend = null, plans = [], dayplan = null, cash = null, plannerWeek = null;

  $("ver").textContent = APP_VERSION;

  // ---------- helpers ----------
  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function fmt(d) { return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
  function fmtDay(d) { return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); }
  function fmtRange(a, b) { return fmt(a) + "–" + (a.getMonth() === b.getMonth() ? b.getDate() : fmt(b)); }
  function code(name) { name = name.trim(); if (name === "Life & admin") return "life & admin"; var m = /^([A-Za-z]{2,5}\s?-?\d{2,4}[A-Za-z]?)/.exec(name); return m ? m[1] : name.split(/\s+/).slice(0, 2).join(" ").replace(/\s*&$/, ""); }
  function h(n) { return (Math.round(n * 2) / 2).toString().replace(/\.0$/, "") + " h"; }
  function today() { var t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
  function daysUntil(d) { return Math.round((d - today()) / DAY); }
  function inDays(n) { return n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n < 0 ? (-n) + " days ago" : "in " + n + " days"; }
  function label(t) { return (C.TYPES[t] || C.TYPES.assignment).label; }
  function lvl(i) { return C.LEVELS[i].label; }
  function evId(c, i) { return "done-" + c.id + "-" + i; }

  function defaultTerm() {
    var t = new Date(), y = t.getFullYear(), m = t.getMonth();
    if (m >= 7) return [y + "-08-24", y + "-12-18"];
    if (m <= 4) return [y + "-01-12", y + "-05-08"];
    return [y + "-06-22", y + "-08-14"];
  }
  function termDates() {
    if (!state.termStart || !state.termEnd) { var d = defaultTerm(); state.termStart = d[0]; state.termEnd = d[1]; }
    return [C.parseYmd(state.termStart), C.parseYmd(state.termEnd)];
  }
  function edition(ts) {
    var m = ts.getMonth(), season = m >= 7 ? "Fall" : m <= 4 ? "Spring" : "Summer";
    return season + " " + ts.getFullYear() + " edition";
  }
  // Hours of item x that fall inside week w.
  function shareIn(x, w) {
    var s = x.start, e = x.end || x.date, t = today();
    if (!x.done) { if (s < t) s = t; if (e <= s) e = C.addDays(s, 1); }
    var days = Math.max(1, Math.round((e - s) / DAY)), per = x.hours / days, n = 0;
    for (var k = 0; k < days; k++) { var d = C.addDays(s, k); if (d >= w.start && d < C.addDays(w.end, 1)) n++; }
    return per * n;
  }
  function worst(a) { return a.weeks.slice().sort(function (x, y) { return y.hours - x.hours || x.start - y.start; })[0]; }
  function nowIndex(a) { var t = today(); for (var i = 0; i < a.weeks.length; i++) if (t >= a.weeks[i].start && t < C.addDays(a.weeks[i].end, 1)) return i; return -1; }

  // ---------- render ----------
  function render(focusId) {
    var has = state.courses.length > 0;
    var td = termDates();
    $("edition").textContent = state.sample && has ? "Sample semester · dates set around today" : edition(td[0]);
    $("empty").hidden = has;
    $("results").hidden = !has;
    $("courses-sec").hidden = !has && !editing;
    $("term-start").value = state.termStart; $("term-end").value = state.termEnd;
    $("cap").value = state.capacity;
    renderCourses(); renderWeekSetup();
    if (has) {
      current = C.analyzeTerm(state.courses, td[0], td[1], capFn(), today(), state.lifeEvents);
      plans = C.studyPlans(current, today());
      dayplan = L.planDays(state, current, plans, today());
      cash = L.money(state, today(), C.addDays(td[1], 31));
      renderStripes(current, $("stripes"), true);
      renderAxis(current); renderLegend();
      renderStory(current); renderAlerts(); renderTiles(current); renderPlanner(); renderSoon(current); renderWeeks(current);
      if (!$("report").hidden) renderReport();
      $("my-code").value = C.encodeForecast(current);
      if (friend) renderCompare();
    }
    if (focusId && $(focusId)) $(focusId).focus();
  }

  function renderStripes(a, box, interactive, levels) {
    box.textContent = "";
    var ni = nowIndex(a);
    a.weeks.forEach(function (w, i) {
      var lv = levels ? levels[i] : w.level;
      var s = el(interactive ? "button" : "span", null, "stripe l" + (lv == null ? 0 : lv) + (interactive && i === ni ? " now" : ""));
      var col = el("span", null, "col");
      if (!levels && w.doneHours >= 0.25) { var dn = el("span", null, "donefill"); dn.style.height = Math.round(100 * w.doneHours / a.max) + "%"; col.appendChild(dn); }
      var f = el("span", null, "fill");
      var hh = levels ? (lv == null ? 0 : [3, 30, 55, 80, 100][lv]) : (w.hours < 0.25 && w.doneHours >= 0.25 ? 0 : Math.max(3, Math.round(100 * w.hours / a.max)));
      f.style.height = hh + "%";
      col.insertBefore(f, col.firstChild);
      s.appendChild(col);
      if (interactive) {
        s.type = "button";
        s.setAttribute("aria-label", "Week " + w.n + ", " + fmtRange(w.start, w.end) + ": " + lvl(w.level) + ", " + h(w.hours) + " of work left" + (w.doneHours >= 0.25 ? ", " + h(w.doneHours) + " done" : "") + (i === ni ? ", this week" : ""));
        s.addEventListener("click", function () { openWeek(i); });
      } else s.setAttribute("aria-hidden", "true");
      box.appendChild(s);
    });
  }
  function renderAxis(a) {
    var ax = $("stripe-axis"); ax.textContent = "";
    ax.style.gridTemplateColumns = "repeat(" + a.weeks.length + ", 1fr)";
    var last = -1;
    a.weeks.forEach(function (w) {
      var mid = C.addDays(w.start, 3), sp = el("span", mid.getMonth() !== last ? mid.toLocaleDateString("en-US", { month: "short" }) : "");
      last = mid.getMonth(); ax.appendChild(sp);
    });
  }
  function renderLegend() {
    var lg = $("legend"); lg.textContent = "";
    [1, 2, 3, 4].forEach(function (i) { var s = el("span"); var sw = el("i", null, "sw l" + i); s.appendChild(sw); s.appendChild(document.createTextNode(lvl(i))); lg.appendChild(s); });
    var d = el("span"); d.appendChild(el("i", null, "sw done")); d.appendChild(document.createTextNode("Done")); lg.appendChild(d);
    var n = el("span", "▲ this week"); lg.appendChild(n);
  }

  function renderStory(a) {
    var box = $("story"); box.textContent = "";
    var w = worst(a);
    if (!w || w.hours < 0.25) {
      box.className = "story calm";
      box.appendChild(el("p", "Forecast", "kicker"));
      var hh = el("h2", "Clear skies. No open work on the map."); hh.id = "story-head"; box.appendChild(hh);
      box.appendChild(el("p", "Add dates to your courses, or untick finished items, to see your weeks."));
      return;
    }
    box.className = "story" + (w.crunch ? "" : " calm");
    box.appendChild(el("p", (w.crunch ? "Storm warning" : "Busiest week") + " · Week " + w.n, "kicker"));
    var head = el("h2", fmtRange(w.start, w.end) + ": " + h(w.hours) + " of work. You have " + h(w.cap).replace(" h", "") + "."); head.id = "story-head";
    box.appendChild(head);
    var g = el("div", null, "gauge"), tr = el("span", null, "track"), fill = el("span"), cap = el("i");
    fill.style.width = Math.min(100, 100 * w.hours / a.max) + "%"; cap.style.left = (100 * w.cap / a.max) + "%";
    tr.appendChild(fill); tr.appendChild(cap); tr.setAttribute("aria-hidden", "true");
    g.appendChild(tr); g.appendChild(el("span", (w.cap > 0 ? Math.round(100 * w.hours / w.cap) + "% of your time" : "no free time that week"), "mono"));
    if (w.life.length) box.appendChild(el("p", "That week you also lose " + w.life.map(function (l) { return h(l.hours) + " to " + l.title.toLowerCase(); }).join(" and ") + ".", "help"));
    box.appendChild(g);
    var items = w.work.map(function (x) { return { x: x, s: shareIn(x, w) }; }).filter(function (o) { return o.s >= 0.5; }).sort(function (p, q) { return q.s - p.s; });
    box.appendChild(el("p", "What's piling up", "start-title"));
    var ul = el("ul");
    items.slice(0, 5).forEach(function (o) {
      var li = el("li"); li.appendChild(el("span", o.x.ev.title + " · " + code(o.x.course.name) + " (due " + fmt(o.x.date) + ")"));
      li.appendChild(el("span", h(o.s), "mono")); ul.appendChild(li);
    });
    if (items.length > 5) ul.appendChild(el("li", "+ " + (items.length - 5) + " smaller items"));
    box.appendChild(ul);
    var starts = a.plan.filter(function (p) { return p.start <= w.end && p.due >= w.start; }).slice(0, 4);
    if (starts.length) {
      box.appendChild(el("p", "To get through it, start:", "start-title"));
      var ul2 = el("ul");
      starts.forEach(function (p) {
        var li = el("li"); li.appendChild(el("span", p.ev.title + " · " + code(p.course.name) + (p.finish ? " · finish by " + fmt(p.finish) : p.pulled ? " · a week early" : "")));
        li.appendChild(el("span", fmtDay(p.start), "mono")); ul2.appendChild(li);
      });
      box.appendChild(ul2);
    }
    var planned = state.courses.some(function (c) { return c.events.some(function (e) { return e.start || e.finish; }); });
    var stormAhead = a.weeks.some(function (x) { return x.crunch && x.end >= today(); });
    var row = el("div", null, "row");
    if (stormAhead) {
      var fb = el("button", "Flatten my storms", "btn primary"); fb.type = "button"; fb.id = "flatten";
      fb.addEventListener("click", runFlatten); row.appendChild(fb);
    }
    if (planned) {
      var ub = el("button", "Undo my plan", "btn"); ub.type = "button"; ub.id = "unplan";
      ub.addEventListener("click", function () { state.courses.forEach(function (c) { c.events.forEach(function (e) { delete e.start; delete e.finish; }); }); save(); render("story"); $("act-status").textContent = "Plan removed. Back to the default schedule."; });
      row.appendChild(ub);
      row.appendChild(el("span", "Using your flattened plan.", "help"));
    }
    if (row.children.length) box.appendChild(row);
  }

  // ---------- flatten ----------
  var pending = null;
  function runFlatten() {
    var td = termDates(), b = $("flatten");
    if (b) { b.disabled = true; b.textContent = "Planning…"; }
    setTimeout(function () {
      pending = C.flatten(state.courses, td[0], td[1], capFn(), today(), state.lifeEvents);
      renderFlatten();
    }, 30);
  }
  function renderFlatten() {
    var out = $("flat-out"); out.textContent = "";
    $("flat").hidden = false;
    var f = pending, bf = f.before, af = f.after;
    if (!f.moves.length) {
      $("flat-summary").textContent = "Nothing to move: the storms ahead are too close to spread out, or there's no lighter week before them. Try a few more hours a week, or ask for an extension.";
      $("flat-apply").hidden = true;
    } else {
      var msg = "Start " + f.moves.length + " item" + (f.moves.length > 1 ? "s" : "") + " sooner and your peak week drops from " + h(bf.peak) + " to " + h(af.peak) +
        " (a normal week gives you " + coursework() + "). Hours over your limit: " + bf.over + " → " + af.over + ".";
      if (af.over === 0) msg += " Storm weeks ahead: " + bf.storms + " → 0.";
      else {
        var need = Math.ceil(af.peak);
        msg += " Even the best plan leaves " + af.over + " hours more than you have. That's not a planning problem: there isn't enough time for all of it at " + coursework() +
          " hours a week. Plan for about " + need + " hours a week for coursework, or lighten the load (an extension, a dropped commitment, a talk with your advisor).";
      }
      $("flat-summary").textContent = msg;
      $("flat-apply").hidden = false;
    }
    [["Now", f.beforeAnalysis], ["Planned", f.afterAnalysis]].forEach(function (r) {
      var d = el("div", null, "cmp-row"); d.appendChild(el("span", r[0], "mono"));
      var s = el("div", null, "stripes"); renderStripes(r[1], s, false); d.appendChild(s); out.appendChild(d);
    });
    if (f.moves.length) {
      var ul = el("ul", null, "moves");
      f.moves.forEach(function (m) {
        var li = el("li"), to = C.parseYmd(m.to), from = C.parseYmd(m.from);
        li.appendChild(el("span", fmtDay(to), "mono"));
        li.appendChild(el("span", (to < from ? "Start " : "Start a little later: ") + m.title + " (" + code(m.course) + ")" + (m.finish ? ", finish by " + fmt(C.parseYmd(m.finish)) : "") + ". Was " + fmt(from) + ", due " + fmt(C.parseYmd(m.due)) + "."));
        ul.appendChild(li);
      });
      out.appendChild(ul);
    }
    $("h-flat").focus();
    var b = $("flatten"); if (b) { b.disabled = false; b.textContent = "Flatten my storms"; }
  }
  $("flat-apply").addEventListener("click", function () {
    pending.moves.forEach(function (m) {
      var c = state.courses.filter(function (x) { return x.id === m.courseId; })[0]; if (!c) return;
      var e = c.events[m.index]; if (!e) return;
      e.start = m.to; if (m.finish) e.finish = m.finish; else delete e.finish;
    });
    state.flattened = (state.flattened || 0) + 1;
    save(); $("flat").hidden = true; pending = null; render("story");
    $("act-status").textContent = "Plan saved. Start and finish-by dates are in your checklist and calendar file.";
  });
  $("flat-cancel").addEventListener("click", function () { $("flat").hidden = true; pending = null; $("story").focus(); });

  function tile(k, v, s, meter) {
    var t = el("div", null, "tile"); t.appendChild(el("p", k, "k")); t.appendChild(el("p", v, "v")); if (s) t.appendChild(el("p", s, "s"));
    if (meter != null) { var m = el("div", null, "meter"), sp = el("span"); sp.style.width = meter + "%"; m.appendChild(sp); m.setAttribute("aria-hidden", "true"); t.appendChild(m); }
    return t;
  }
  function renderTiles(a) {
    var box = $("tiles"); box.textContent = "";
    var t = today();
    var next = a.items.filter(function (x) { return !x.done && x.date >= t; }).sort(function (p, q) { return p.date - q.date; })[0];
    box.appendChild(next ? tile("Next deadline", inDays(daysUntil(next.date)), next.ev.title + " · " + code(next.course.name) + " · " + fmtDay(next.date))
      : tile("Next deadline", "None left", "Nothing open with a date."));
    var ni = nowIndex(a), storm = null;
    for (var i = Math.max(0, ni); i < a.weeks.length; i++) if (a.weeks[i].crunch) { storm = a.weeks[i]; break; }
    if (!storm) box.appendChild(tile("Next storm", "None ahead", "No week over your hours from here on."));
    else if (ni >= 0 && storm === a.weeks[ni]) box.appendChild(tile("Next storm", "This week", "Week " + storm.n + " · " + h(storm.hours) + " of work"));
    else box.appendChild(tile("Next storm", ni < 0 && t < storm.start ? "Week " + storm.n : inDays(daysUntil(storm.start)), "Week " + storm.n + " · " + fmtRange(storm.start, storm.end) + " · " + h(storm.hours)));
    var horizon = C.addDays(t, 31), coming = cash.events.filter(function (e) { return e.date <= horizon; });
    if (coming.length || state.bills.length) {
      var low = coming.reduce(function (m, e) { return Math.min(m, e.balance); }, +state.money.balance || 0);
      var nb = coming.filter(function (e) { return e.kind === "bill" && !e.paid; })[0];
      box.appendChild(tile("Money, next 30 days", (low < 0 ? "−$" : "$") + Math.abs(Math.round(low)), "lowest balance" + (nb ? " · next bill " + nb.title + " $" + (-nb.amount) + " " + fmt(nb.date) : "")));
    }
    var total = a.items.length;
    box.appendChild(tile("Done", a.done + " of " + total, total ? Math.round(100 * a.done / total) + "% of this term's deadlines" : "", total ? 100 * a.done / total : 0));
  }

  function doneBox(item, labelText) {
    var c = item.course, i = c.events.indexOf(item.ev);
    var cb = el("input"); cb.type = "checkbox"; cb.id = evId(c, i); cb.checked = !!item.ev.done;
    cb.setAttribute("aria-label", "Done: " + labelText);
    cb.addEventListener("change", function () { item.ev.done = cb.checked; if (cb.checked) item.ev.doneAt = C.ymd(today()); else delete item.ev.doneAt; save(); render(cb.id); });
    return cb;
  }
  function renderSoon(a) {
    var ul = $("soon"); ul.textContent = "";
    var t = today(), end = C.addDays(t, 14), rows = [];
    a.items.forEach(function (x) {
      if ((x.date >= t && x.date < end) || (x.date < t && x.date >= C.addDays(t, -7))) rows.push({ d: x.date, x: x, kind: x.date < t ? "late" : "due" });
    });
    a.plan.forEach(function (p) { if (p.start >= t && p.start < end) rows.push({ d: p.start, p: p, kind: "start" }); });
    plans.forEach(function (s) { var d = s.placedOn || s.date; if (d >= t && d < end) rows.push({ d: d, s: s, kind: "study" }); });
    cash.events.forEach(function (e) { if (e.kind === "bill" && e.date >= t && e.date < end) rows.push({ d: e.date, b: e, kind: "bill" }); });
    rows.sort(function (p, q) { return p.d - q.d; });
    if (!rows.length) { ul.appendChild(el("li", t > C.parseYmd(state.termEnd) ? "The term is over. Nice work." : "Nothing due or to start in the next two weeks.")); return; }
    rows.forEach(function (r) {
      var li = el("li");
      if (r.kind === "bill") {
        var bcb = el("input"); bcb.type = "checkbox"; bcb.id = "paid-" + r.b.key.replace(/[^a-z0-9]/gi, "-"); bcb.checked = r.b.paid; bcb.setAttribute("aria-label", "Paid: " + r.b.title);
        bcb.addEventListener("change", function () { if (bcb.checked) state.paid[r.b.key] = true; else delete state.paid[r.b.key]; save(); render(bcb.id); });
        if (r.b.paid) li.className = "done";
        li.appendChild(bcb); li.appendChild(el("span", fmt(r.d), "when mono"));
        var wb = el("span", null, "what"); wb.appendChild(el("span", "Bill", "tag admin")); wb.appendChild(document.createTextNode(r.b.title + " $" + (-r.b.amount)));
        wb.appendChild(el("small", r.b.paid ? "Paid" : "Balance after: " + (r.b.balance < 0 ? "−$" : "$") + Math.abs(Math.round(r.b.balance))));
        li.appendChild(wb);
      } else if (r.kind === "study") {
        var sk = r.s.item.course.id + "|" + r.s.item.course.events.indexOf(r.s.item.ev) + "|" + r.s.n;
        var scb = el("input"); scb.type = "checkbox"; scb.id = "study-" + sk.replace(/[^a-z0-9]/gi, "-"); scb.checked = !!state.sessDone[sk]; scb.setAttribute("aria-label", "Done: study session " + r.s.n + " for " + r.s.item.ev.title);
        scb.addEventListener("change", function () { if (scb.checked) state.sessDone[sk] = C.ymd(today()); else delete state.sessDone[sk]; save(); render(scb.id); });
        if (state.sessDone[sk]) li.className = "done";
        li.appendChild(scb);
        li.appendChild(el("span", fmt(r.d), "when mono"));
        var ws = el("span", null, "what"); ws.appendChild(el("span", "Study " + r.s.n + "/" + r.s.of, "tag study"));
        if (r.s.placedOn && +r.s.placedOn !== +r.s.date) ws.appendChild(el("span", "moved", "tag admin"));
        ws.appendChild(document.createTextNode(r.s.item.ev.title + " · " + code(r.s.item.course.name)));
        ws.appendChild(el("small", r.s.step + " · about " + h(r.s.hours) + " · exam " + fmtDay(r.s.item.date)));
        li.appendChild(ws);
      } else if (r.kind === "start") {
        li.appendChild(el("span"));
        li.appendChild(el("span", fmt(r.d), "when mono"));
        var w = el("span", null, "what"); var tg = el("span", "Start", "tag start"); w.appendChild(tg);
        w.appendChild(document.createTextNode(r.p.ev.title + " · " + code(r.p.course.name)));
        w.appendChild(el("small", (r.p.finish ? "Finish by " + fmtDay(r.p.finish) + " · due " : "Due ") + fmtDay(r.p.due) + " · about " + h(r.p.hours) + " of work"));
        li.appendChild(w);
      } else {
        var x = r.x, txt = x.ev.title + " (" + code(x.course.name) + ")";
        if (x.done) li.className = "done";
        li.appendChild(doneBox(x, txt));
        li.appendChild(el("span", fmt(r.d), "when mono"));
        var w2 = el("span", null, "what"); var lb = el("label", txt); lb.htmlFor = evId(x.course, x.course.events.indexOf(x.ev)); w2.appendChild(lb);
        w2.appendChild(el("small", (r.kind === "late" && !x.done ? "Was due " + inDays(daysUntil(x.date)).replace(/^yesterday$/, "yesterday").replace(/^(\d+ days ago)$/, "$1") + ". Done?" : label(x.ev.type) + " · " + inDays(daysUntil(x.date)))));
        li.appendChild(w2);
      }
      ul.appendChild(li);
    });
  }

  function renderWeeks(a) {
    var ol = $("weeks"); ol.textContent = "";
    var ni = nowIndex(a);
    a.weeks.forEach(function (w, i) {
      var li = el("li"), det = el("details"), sum = el("summary");
      det.id = "week-" + w.n;
      if (i === ni) li.className = "now";
      if (w.crunch) li.className += " hot";
      var wk = el("span", null, "wk"); wk.appendChild(el("b", "Week " + w.n + (i === ni ? " ▲" : ""))); wk.appendChild(document.createTextNode(fmtRange(w.start, w.end)));
      var bar = el("span", null, "hbar l" + w.level), fill = el("span"), cap = el("i");
      fill.style.width = Math.min(100, 100 * w.hours / a.max) + "%"; cap.style.left = (100 * w.cap / a.max) + "%";
      bar.appendChild(fill);
      if (w.doneHours >= 0.25) { var dn = el("span", null, "donebar"); dn.style.width = Math.min(100, 100 * w.doneHours / a.max) + "%"; bar.appendChild(dn); }
      bar.appendChild(cap); bar.setAttribute("aria-hidden", "true");
      var past = w.hours < 0.25 && w.doneHours >= 0.25;
      var ld = el("span", null, "load mono"); ld.appendChild(el("b", past ? "Done" : lvl(w.level)));
      ld.appendChild(document.createTextNode(past ? h(w.doneHours) + " done" : h(w.hours) + " / " + Math.round(w.cap)));
      ld.appendChild(el("span", past ? " of work, " + w.events.length + " due" : " hours of work left, " + w.events.length + " due", "visually-hidden"));
      sum.appendChild(wk); sum.appendChild(bar); sum.appendChild(ld);
      det.appendChild(sum);
      var body = el("div", null, "week-body");
      if (w.events.length) {
        body.appendChild(el("h3", "Due this week"));
        var ul = el("ul");
        w.events.forEach(function (x) {
          var item = el("li"); if (x.done) item.className = "done";
          var dot = el("span", null, "dot"); dot.style.background = x.course.color; dot.setAttribute("aria-hidden", "true"); item.appendChild(dot);
          item.appendChild(document.createTextNode(fmtDay(x.date) + " · " + x.ev.title + " (" + code(x.course.name) + ", " + label(x.ev.type).toLowerCase() + ")" + (x.ev.approx ? " · date approximate" : "") + (x.done ? " · done" : "")));
          ul.appendChild(item);
        });
        body.appendChild(ul);
      }
      var work = w.work.map(function (x) { return { x: x, s: shareIn(x, w) }; }).filter(function (o) { return o.s >= 0.5; }).sort(function (p, q) { return q.s - p.s; });
      if (work.length) {
        body.appendChild(el("h3", "Working on"));
        var ul2 = el("ul");
        work.forEach(function (o) { ul2.appendChild(el("li", "~" + h(o.s) + " · " + o.x.ev.title + " (" + code(o.x.course.name) + "), due " + fmt(o.x.date))); });
        body.appendChild(ul2);
      }
      var ses = plans.filter(function (s) { return s.date >= w.start && s.date < C.addDays(w.end, 1); });
      if (ses.length) {
        body.appendChild(el("h3", "Study sessions"));
        var ul4 = el("ul");
        ses.forEach(function (s) { ul4.appendChild(el("li", fmtDay(s.date) + " · " + s.item.ev.title + " (" + code(s.item.course.name) + ") " + s.n + "/" + s.of + ": " + s.step.toLowerCase() + ", ~" + h(s.hours))); });
        body.appendChild(ul4);
      }
      if (w.life.length) body.appendChild(el("p", "Busy: " + w.life.map(function (l) { return l.title + " (−" + h(l.hours) + ")"; }).join(", ") + ". " + h(w.cap) + " left for coursework.", "help"));
      if (w.end >= today()) { var wf = L.weekFree(state, w.start); body.appendChild(el("p", "Free time that week after sleep, classes, shifts and activities: " + h(wf) + ". Coursework can use up to " + h(w.cap) + ".", "help")); }
      if (w.starts.length) {
        body.appendChild(el("h3", "Start this week"));
        var ul3 = el("ul");
        w.starts.forEach(function (p) { ul3.appendChild(el("li", fmtDay(p.start) + " · " + p.ev.title + " (" + code(p.course.name) + ")")); });
        body.appendChild(ul3);
      }
      if (!w.events.length && !work.length) body.appendChild(el("p", "Clear. Nothing due, nothing in progress.", "help"));
      det.appendChild(body); li.appendChild(det); ol.appendChild(li);
    });
  }
  function openWeek(i) {
    var d = $("week-" + current.weeks[i].n); if (!d) return;
    d.open = true; d.scrollIntoView({ block: "center" }); d.querySelector("summary").focus();
  }

  function renderCourses() {
    var ul = $("courses"); ul.textContent = "";
    state.courses.forEach(function (c) {
      var li = el("li"); var dot = el("span", null, "dot"); dot.style.background = c.color; dot.setAttribute("aria-hidden", "true");
      li.appendChild(dot); li.appendChild(el("span", c.name, "name"));
      var dated = c.events.filter(function (e) { return e.date; }).length;
      var hrs = c.events.reduce(function (s, e) { return s + (e.date ? C.hoursOf(e) : 0); }, 0);
      li.appendChild(el("span", dated + " deadlines · ~" + Math.round(hrs) + " h" + (dated < c.events.length ? " · " + (c.events.length - dated) + " without a date" : ""), "n mono"));
      var ed = el("button", "Edit", "btn small"); ed.type = "button"; ed.setAttribute("aria-label", "Edit " + c.name);
      ed.addEventListener("click", function () { openEditor(c); });
      var rm = el("button", "Remove", "link"); rm.type = "button"; rm.setAttribute("aria-label", "Remove " + c.name);
      rm.addEventListener("click", function () { if (confirm("Remove " + c.name + "?")) { state.courses = state.courses.filter(function (x) { return x !== c; }); save(); render(); } });
      li.appendChild(ed); li.appendChild(rm); ul.appendChild(li);
    });
  }

  // ---------- editor ----------
  function openEditor(course) {
    editing = { id: course ? course.id : null };
    $("editor").hidden = false; $("courses-sec").hidden = false;
    $("h-editor").textContent = course ? "Edit " + course.name : "Add a course";
    $("c-name").value = course ? course.name : "";
    $("c-text").value = course ? (course.text || "") : "";
    if (course) showRows(course.events.map(function (e) { return Object.assign({ keep: true }, e); }), "Edit, untick, or add deadlines. Hours are your estimate of the work each one needs.");
    else $("confirm").hidden = true;
    $("h-editor").focus();
    $("editor").scrollIntoView({ block: "start" });
  }
  function closeEditor() { editing = null; $("editor").hidden = true; render(); }

  var TYPE_KEYS = Object.keys(C.TYPES);
  function rowEl(e, i) {
    var tr = el("tr"); if (!e.date) tr.className = "nodate";
    var n = " (row " + (i + 1) + ")";
    var k = el("input"); k.type = "checkbox"; k.checked = e.keep !== false; k.setAttribute("aria-label", "Keep " + (e.title || "row " + (i + 1)));
    k.addEventListener("change", function () { tr.classList.toggle("off", !k.checked); });
    var t = el("input"); t.type = "text"; t.value = e.title || ""; t.setAttribute("aria-label", "What" + n);
    var s = el("select"); s.setAttribute("aria-label", "Type" + n);
    TYPE_KEYS.forEach(function (key) { var o = el("option", C.TYPES[key].label); o.value = key; if (key === e.type) o.selected = true; s.appendChild(o); });
    var d = el("input"); d.type = "date"; d.value = e.date || ""; d.setAttribute("aria-label", "Due date" + n + (e.date ? "" : ", missing"));
    d.addEventListener("change", function () { tr.classList.toggle("nodate", !d.value); });
    var hr = el("input"); hr.type = "number"; hr.min = "0"; hr.max = "200"; hr.step = "0.5"; hr.value = C.hoursOf(e); hr.setAttribute("aria-label", "Hours of work" + n);
    var touched = e.hours != null;
    hr.addEventListener("input", function () { touched = true; });
    s.addEventListener("change", function () { if (!touched) hr.value = C.TYPES[s.value].hours; });
    var dn = el("input"); dn.type = "checkbox"; dn.checked = !!e.done; dn.setAttribute("aria-label", "Done" + n);
    [k, t, s, d, hr, dn].forEach(function (x) { var td = el("td"); td.appendChild(x); tr.appendChild(td); });
    tr._get = function () {
      var hv = parseFloat(hr.value);
      return { keep: k.checked, title: t.value.trim(), type: s.value, date: d.value, approx: !!e.approx && d.value === e.date,
        hours: isFinite(hv) && hv !== C.TYPES[s.value].hours ? hv : undefined, done: dn.checked };
    };
    if (!k.checked) tr.classList.add("off");
    return tr;
  }
  function showRows(list, note) {
    var tb = $("rows"); tb.textContent = "";
    list.forEach(function (e, i) { tb.appendChild(rowEl(e, i)); });
    $("confirm-note").textContent = note;
    $("confirm").hidden = false;
  }
  $("find").addEventListener("click", function () {
    var td = termDates();
    var found = C.parseSchedule($("c-text").value, td[0]);
    var noDate = found.filter(function (e) { return !e.date; }).length;
    var approx = found.filter(function (e) { return e.approx; }).length;
    var off = found.filter(function (e) { return e.keep === false; }).length;
    var dated = found.filter(function (e) { return e.date; }).length;
    // Deadlines already behind you count as done, so they don't pile onto this week. Untick "done" later in the checklist if not.
    var passed = 0;
    found.forEach(function (e) { if (e.date && C.parseYmd(e.date) < today()) { e.done = true; passed++; } });
    var note = found.length ? "We found " + dated + " dated deadline" + (dated === 1 ? "" : "s") + (found.length > dated ? " and " + (found.length - dated) + " other possible line" + (found.length - dated === 1 ? "" : "s") : "") + "." +
      (passed ? " " + passed + " already passed, so " + (passed === 1 ? "it's" : "they're") + " marked done." : "") +
      (off ? " " + off + (off === 1 ? " looks like a syllabus sentence, so it starts" : " look like syllabus sentences, so they start") + " unticked." : "") +
      (noDate - off > 0 ? " Add dates to the dashed rows you keep." : "") + (approx ? " \"Week N\" dates are set to that Friday; adjust if needed." : "") + " Hours are a starting estimate; change them to fit you."
      : "We couldn't find dated deadlines in that text. Add them below.";
    var rank = function (e) { return e.keep === false ? 2 : e.date ? 0 : 1; };
    found = found.map(function (e, i) { e._i = i; return e; }).sort(function (p, q) { return rank(p) - rank(q) || p._i - q._i; });
    showRows(found.length ? found : [{ title: "", type: "assignment", date: "" }], note);
    $("h-confirm").focus();
  });
  // ---------- syllabus file ----------
  function readFile(file) {
    if (!file) return;
    var st = $("file-status"), isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
    st.textContent = "Reading " + file.name + "…";
    var p = isPdf ? file.arrayBuffer().then(function (b) { return window.CrunchPDF.extract(b); }) : file.text();
    p.then(function (text) {
      if (!text.trim()) { st.textContent = "No text found in " + file.name + ". If it's a scanned image, paste the dates instead."; return; }
      $("c-text").value = text;
      if (!$("c-name").value.trim()) $("c-name").value = file.name.replace(/\.(pdf|txt)$/i, "").replace(/[_-]+/g, " ").slice(0, 60);
      st.textContent = "Read " + file.name + " (" + text.split("\n").length + " lines).";
      $("find").click();
    }, function (err) { st.textContent = "Couldn't read " + file.name + ": " + err.message + ". Paste the schedule instead."; });
  }
  $("c-file").addEventListener("change", function () { readFile(this.files[0]); this.value = ""; });
  $("sample-pdf").addEventListener("click", function () {
    var td = termDates(), pdf = window.CrunchSamplePDF.makeSyllabusPdf(C.mondayOf(td[0]));
    var f = new Blob([pdf.bytes], { type: "application/pdf" }); f.name = pdf.name;
    $("c-name").value = "BIO 120 Cell Biology";
    readFile(f);
  });
  ["dragover", "drop"].forEach(function (evt) {
    $("c-text").addEventListener(evt, function (e) {
      if (!e.dataTransfer || !e.dataTransfer.types || Array.prototype.indexOf.call(e.dataTransfer.types, "Files") < 0) return;
      e.preventDefault();
      if (evt === "drop") readFile(e.dataTransfer.files[0]);
    });
  });

  $("add-row").addEventListener("click", function () {
    var tb = $("rows"), tr = rowEl({ title: "", type: "assignment", date: "" }, tb.children.length);
    tb.appendChild(tr); tr.querySelector("input[type=text]").focus();
  });
  $("save-course").addEventListener("click", function () {
    var name = $("c-name").value.trim() || "Course " + (state.courses.length + 1);
    var events = Array.prototype.map.call($("rows").children, function (tr) { return tr._get(); })
      .filter(function (e) { return e.keep && e.title; })
      .map(function (e) { var o = { title: e.title, type: e.type, date: e.date, approx: e.approx, done: e.done }; if (e.hours != null) o.hours = e.hours; return o; });
    if (editing && editing.id) {
      var c = state.courses.filter(function (x) { return x.id === editing.id; })[0];
      c.name = name; c.events = events; c.text = $("c-text").value;
    } else {
      state.courses.push({ id: "c" + Date.now(), name: name, color: COLORS[state.courses.length % COLORS.length], events: events, text: $("c-text").value });
    }
    save(); closeEditor();
    $("story").focus();
  });
  $("cancel").addEventListener("click", closeEditor);
  $("add-course").addEventListener("click", function () { openEditor(null); });
  $("start-own").addEventListener("click", function () { termDates(); save(); $("courses-sec").hidden = false; openEditor(null); });
  $("term-start").addEventListener("change", function () { if (this.value) { state.termStart = this.value; save(); render(); } });
  $("term-end").addEventListener("change", function () { if (this.value) { state.termEnd = this.value; save(); render(); } });
  $("reset").addEventListener("click", function () {
    if (confirm("Remove all courses from this device?")) { state = L.ensure({ termStart: "", termEnd: "", capacity: 16, lifeEvents: [], courses: [] }); friend = null; plannerWeek = null; save(); $("card-wrap").hidden = true; $("compare").hidden = true; render(); $("demo").focus(); }
  });
  $("demo").addEventListener("click", function () {
    var D = window.CRUNCH_DEMO, ts = C.parseYmd(D.termStart);
    // Shift the sample so that today falls in its week 9: the storms are always ahead, whenever it's opened.
    var newStart = C.addDays(C.mondayOf(today()), -8 * 7), shift = Math.round((newStart - C.mondayOf(ts)) / DAY);
    var mv = function (s) { return s ? C.ymd(C.addDays(C.parseYmd(s), shift)) : s; };
    friend = null; $("compare-out").textContent = ""; $("friend-code").value = "";
    var life = (D.life || []).map(function (e) { return { title: e.title, type: e.type, date: mv(e.date), hours: e.hours }; });
    life.forEach(function (e) { if (C.parseYmd(e.date) < C.addDays(today(), -7)) e.done = true; });
    plannerWeek = null;
    state = { termStart: mv(D.termStart), termEnd: mv(D.termEnd), capacity: D.target || 16, sample: true,
      body: JSON.parse(JSON.stringify(D.body)), jobs: JSON.parse(JSON.stringify(D.jobs || [])), activities: JSON.parse(JSON.stringify(D.activities || [])),
      bills: JSON.parse(JSON.stringify(D.bills || [])), money: { balance: D.balance || 0 },
      lifeEvents: (D.busy || []).map(function (e) { return { title: e.title, date: mv(e.date), hours: e.hours, kind: e.kind || "lose" }; }),
      courses: D.courses.map(function (c, i) {
      var evs = C.parseSchedule(c.text, ts);
      evs.forEach(function (e) { e.date = mv(e.date); if (e.date && C.parseYmd(e.date) < C.addDays(today(), -7)) e.done = true; }); // past work counts as done in the sample
      return { id: "demo" + i, name: c.name, color: COLORS[i], text: "", meets: (D.meets || [])[i] || "", events: evs };
    }) };
    L.ensure(state);
    if (life.length) state.courses.push({ id: "life", name: "Life & admin", color: "#1c2238", text: "", events: life });
    save(); render(); $("story").focus();
  });

  // capacity
  function setCap(v) { v = Math.max(3, Math.min(80, Math.round(v) || 15)); state.capacity = v; save(); render(); }

  // ---------- your week: sleep, class times, jobs, activities, busy weeks, money ----------
  function chip(text, sub, onRemove, labelText) {
    var li = el("li"); li.appendChild(el("span", text)); if (sub) li.appendChild(el("span", sub, "mono"));
    var b = el("button", "×"); b.type = "button"; b.setAttribute("aria-label", "Remove " + labelText); b.addEventListener("click", onRemove);
    li.appendChild(b); return li;
  }
  function slotsText(str) { return L.parseSlots(str).map(function (s) { return L.DAYS[s.d] + " " + L.hm(s.s) + "–" + L.hm(s.e); }).join(", "); }
  function renderWeekSetup() {
    L.ensure(state);
    var nw = L.normalWeek(state, C.mondayOf(today()));
    var sum = $("week-sum");
    sum.textContent = "A normal week: " + h(nw.free) + " free after sleep " + h(nw.sleep) + (nw.classes ? " · classes " + h(nw.classes) : "") + (nw.shifts ? " · shifts " + h(nw.shifts) : "") +
      (nw.activities ? " · activities " + h(nw.activities) : "") + " · meals and travel " + h(nw.personal) + (nw.rest ? " · rest day " + h(nw.rest) : "") + ". You plan " + state.capacity + " h of coursework" +
      (state.capacity > nw.free ? ", more than you have." : " (" + Math.round(100 * state.capacity / Math.max(1, nw.free)) + "% of it).");
    sum.className = "captotal mono" + (state.capacity > nw.free ? " warn" : "");
    // body
    if (document.activeElement !== $("b-sleep")) $("b-sleep").value = state.body.sleep;
    if (document.activeElement !== $("b-wake")) $("b-wake").value = state.body.wake;
    if (document.activeElement !== $("b-personal")) $("b-personal").value = state.body.personal;
    $("b-rest").value = state.body.rest == null ? "-1" : String(state.body.rest);
    // class times
    var mt = $("meets"); mt.textContent = "";
    state.courses.filter(function (c) { return c.id !== "life"; }).forEach(function (c) {
      var li = el("li"), id = "meets-" + c.id;
      var lb = el("label", c.name); lb.htmlFor = id; li.appendChild(lb);
      var inp = el("input"); inp.type = "text"; inp.id = id; inp.value = c.meets || ""; inp.placeholder = "e.g. MWF 10:00-10:50"; inp.autocomplete = "off";
      inp.addEventListener("change", function () { c.meets = inp.value.trim(); save(); render(id); });
      li.appendChild(inp);
      var ok = el("span", c.meets ? (slotsText(c.meets) || "Couldn't read that. Try \"MWF 10:00-10:50\".") : "", "ok"); li.appendChild(ok);
      mt.appendChild(li);
    });
    if (!mt.children.length) mt.appendChild(el("li", "Add a course first.", "help"));
    // jobs
    var jl = $("jobs"); jl.textContent = "";
    state.jobs.forEach(function (j, i) {
      var hrs = L.slotHours(L.parseSlots(j.shifts));
      jl.appendChild(chip(j.title, slotsText(j.shifts) + " · " + h(hrs) + "/wk" + (j.wage ? " · $" + j.wage + "/h, paid " + (j.payday === "weekly" ? "weekly" : "every 2 weeks") : ""), function () { state.jobs.splice(i, 1); save(); render("j-title"); }, j.title));
    });
    // activities
    var al = $("acts"); al.textContent = "";
    state.activities.forEach(function (x, i) {
      al.appendChild(chip(x.title, x.when ? slotsText(x.when) : (x.hours ? h(x.hours) + "/wk, add a time" : "add a time"), function () { state.activities.splice(i, 1); save(); render("a-title"); }, x.title));
    });
    // busy weeks
    var ul2 = $("life-events"); ul2.textContent = "";
    state.lifeEvents.forEach(function (e, i) {
      ul2.appendChild(chip(e.title, "week of " + fmt(C.mondayOf(C.parseYmd(e.date))) + " · " + (e.kind === "extra" ? "+" + h(e.hours) + " shifts" : "−" + h(e.hours)), function () { state.lifeEvents.splice(i, 1); save(); render("le-name"); }, e.title));
    });
    // money
    if (document.activeElement !== $("m-balance")) $("m-balance").value = state.money.balance;
    var bl = $("bills"); bl.textContent = "";
    state.bills.forEach(function (b, i) {
      bl.appendChild(chip(b.title, "$" + b.amount + (b.repeat === "once" ? " on " + b.date : " on day " + b.day + " each month"), function () { state.bills.splice(i, 1); save(); render("bl-title"); }, b.title));
    });
    var sel = $("lf-preset");
    if (!sel.options.length) C.LIFE_PRESETS.forEach(function (p) { var o = el("option", p.title || "Something else"); o.value = p.key; sel.appendChild(o); });
  }
  function bodyChange() {
    var s = parseFloat($("b-sleep").value), p = parseFloat($("b-personal").value), w = $("b-wake").value.trim(), r = +$("b-rest").value;
    if (s >= 4 && s <= 12) state.body.sleep = s;
    if (p >= 0 && p <= 10) state.body.personal = p;
    if (/^\d{1,2}(:\d{2})?\s*(am|pm)?$/i.test(w)) state.body.wake = w;
    state.body.rest = r < 0 ? null : r;
    save(); render();
  }
  ["b-sleep", "b-wake", "b-personal", "b-rest"].forEach(function (id) { $(id).addEventListener("change", function () { bodyChange(); $(id).focus(); }); });
  $("j-add").addEventListener("click", function () {
    var t = $("j-title").value.trim() || "Job", s = $("j-shifts").value.trim();
    if (!L.parseSlots(s).length) { $("j-status").textContent = "Add shift times like \"Tu Th 5-9pm\"."; $("j-shifts").focus(); return; }
    state.jobs.push({ title: t, shifts: s, wage: parseFloat($("j-wage").value) || 0, payday: $("j-pay").value });
    $("j-title").value = ""; $("j-shifts").value = ""; $("j-status").textContent = "Added " + t + "."; save(); render("j-title");
  });
  $("a-add").addEventListener("click", function () {
    var t = $("a-title").value.trim(), w = $("a-when").value.trim();
    if (!t) { $("a-title").focus(); return; }
    if (!L.parseSlots(w).length) { $("a-status").textContent = "Add a time like \"W 7-9pm\"."; $("a-when").focus(); return; }
    state.activities.push({ title: t, when: w }); $("a-title").value = ""; $("a-when").value = ""; $("a-status").textContent = "Added " + t + "."; save(); render("a-title");
  });
  $("le-add").addEventListener("click", function () {
    var kind = $("le-kind").value, n = $("le-name").value.trim() || (kind === "extra" ? "Extra shifts" : "Busy week"), d = $("le-date").value, hr = parseFloat($("le-hours").value);
    if (!d || !(hr > 0)) { $("le-date").focus(); return; }
    state.lifeEvents.push({ title: n, date: d, hours: hr, kind: kind }); $("le-name").value = ""; save(); render("le-name");
  });
  $("m-balance").addEventListener("change", function () { state.money.balance = parseFloat(this.value) || 0; save(); render("m-balance"); });
  $("bl-add").addEventListener("click", function () {
    var t = $("bl-title").value.trim(), amt = parseFloat($("bl-amount").value), day = parseInt($("bl-day").value, 10);
    if (!t || !(amt > 0)) { $("bl-title").focus(); return; }
    state.bills.push({ title: t, amount: amt, day: day >= 1 && day <= 28 ? day : 1 }); $("bl-title").value = ""; $("bl-amount").value = ""; save(); render("bl-title");
  });

  // ---------- heads up: alerts with fixes ----------
  function renderAlerts() {
    var list = L.alerts(state, current, dayplan, cash, today()), ul = $("alerts-list"); ul.textContent = "";
    $("alerts-count").textContent = list.length ? list.length + " thing" + (list.length > 1 ? "s" : "") + " to look at, most urgent first." : "Nothing needs your attention right now.";
    list.forEach(function (al, i) {
      var li = el("li", null, al.level);
      li.appendChild(el("p", al.title, "t")); if (al.body) li.appendChild(el("p", al.body, "b"));
      if (al.actions.length) {
        var row = el("div", null, "row");
        al.actions.forEach(function (ac, k) {
          var b = el("button", ac.label, "btn small" + (k === 0 ? " primary" : "")); b.type = "button"; b.id = "alert-" + i + "-" + k;
          b.addEventListener("click", function () { doAction(ac); });
          row.appendChild(b);
        });
        li.appendChild(row);
      }
      ul.appendChild(li);
    });
  }
  function doAction(ac) {
    if (ac.act === "flatten") { $("story").scrollIntoView({ block: "start" }); runFlatten(); return; }
    if (ac.act === "week") { plannerWeek = C.mondayOf(ac.arg); render(); $("planner").scrollIntoView({ block: "start" }); $("h-plan").focus(); return; }
    if (ac.act === "skip") { state.skips[ac.arg] = true; save(); render("alerts-head"); $("act-status").textContent = "Marked as swapped. That shift is off your plan and your pay forecast."; return; }
    if (ac.act === "extra") { state.lifeEvents.push({ title: "Extra shifts", kind: "extra", date: ac.arg.date, hours: ac.arg.hours }); save(); render("alerts-head"); $("act-status").textContent = "Added " + ac.arg.hours + " h of extra shifts. Your pay forecast and that week's coursework time are updated."; return; }
  }

  // ---------- week plan ----------
  var T0 = 7 * 60, SPAN = 17 * 60;
  function renderPlanner() {
    var t = today(), td = termDates();
    // Late in the week (Sat/Sun), open on the week ahead: that's the one to plan.
    if (!plannerWeek) plannerWeek = C.mondayOf(t < td[0] ? td[0] : t > td[1] ? td[1] : ((t.getDay() + 6) % 7 >= 5 ? C.addDays(t, 3) : t));
    var mon = plannerWeek, end = C.addDays(mon, 6), wk = current.weeks.filter(function (w) { return +w.start === +mon; })[0];
    $("plan-label").textContent = (wk ? "Week " + wk.n + " · " : "") + fmtRange(mon, end) + (+mon === +C.mondayOf(t) ? " · this week" : "");
    var grid = $("plan-grid"); grid.textContent = "";
    for (var i = 0; i < 7; i++) {
      var d = C.addDays(mon, i), past = d < t, info = !past ? dayplan.dayInfo(d) : null, f = L.dayFree(state, d);
      var col = el("section", null, "daycol" + (+d === +t ? " today" : "") + (f.rest ? " rest" : ""));
      col.setAttribute("aria-label", fmtDay(d));
      col.appendChild(el("h3", fmtDay(d)));
      col.appendChild(el("p", f.rest ? "Rest day" : past ? "Past" : h(f.hours) + " free · " + h(info.used) + " planned", "fh"));
      var due = current.items.filter(function (x) { return +x.date === +d; });
      if (due.length) { var dl = el("ul", null, "dues"); due.forEach(function (x) { dl.appendChild(el("li", (x.done ? "✓ " : "Due: ") + x.ev.title + " (" + code(x.course.name) + ")", "due")); }); col.appendChild(dl); }
      var ol = el("ol"); var lines = el("span", null, "lines"); lines.setAttribute("aria-hidden", "true"); ol.appendChild(lines);
      var blocks = f.blocks.concat(info ? info.blocks : []).sort(function (p, q) { return p.s - q.s; });
      blocks.forEach(function (b) {
        var li = el("li", L.hm(b.s) + "–" + L.hm(b.e) + " " + (b.kind === "class" ? code(b.label) : b.kind === "study" ? b.label.replace(/^Study (\d+\/\d+): /, "Study $1 · ") : b.label), b.kind);
        li.style.setProperty("--t", Math.max(0, (b.s - T0) / SPAN)); li.style.setProperty("--h", Math.max(0.02, (Math.min(b.e, T0 + SPAN) - Math.max(b.s, T0)) / SPAN));
        ol.appendChild(li);
      });
      col.appendChild(ol); grid.appendChild(col);
    }
  }
  $("plan-prev").addEventListener("click", function () { plannerWeek = C.addDays(plannerWeek, -7); renderPlanner(); });
  $("plan-next").addEventListener("click", function () { plannerWeek = C.addDays(plannerWeek, 7); renderPlanner(); });
  $("plan-today").addEventListener("click", function () { plannerWeek = C.mondayOf(today()); renderPlanner(); });

  // ---------- semester report ----------
  function reportText(r) {
    return "My semester with Crunch Map: " + r.done + " of " + r.deadlines + " deadlines done (" + r.onTime + " on time), " + r.hoursDone + " h of coursework finished, " +
      r.studyDone + " study sessions done, " + (r.shiftsWorked ? r.shiftsWorked + " h of shifts ($" + r.earned + ")," : "") + " storms flattened " + r.flattened + " time" + (r.flattened === 1 ? "" : "s") + ".";
  }
  function renderReport() {
    if (!current) return;
    var r = L.report(state, current, plans, today()), box = $("report-tiles"); box.textContent = "";
    $("report-sub").textContent = r.ended ? "The term is over. Here's how it went." : "So far this term. It fills in as you tick things off.";
    box.appendChild(tile("Deadlines", r.done + " of " + r.deadlines, r.onTime + " of " + r.pastDue + " past deadlines done on time", r.deadlines ? 100 * r.done / r.deadlines : 0));
    box.appendChild(tile("Coursework", h(r.hoursDone) + " done", h(r.hoursLeft) + " still planned"));
    box.appendChild(tile("Exam study", r.studyDone + " sessions", r.studyPlanned ? "of " + r.studyPlanned + " planned so far" : "none planned"));
    if (r.shiftsWorked) box.appendChild(tile("Work", h(r.shiftsWorked), "of shifts so far · about $" + r.earned));
    box.appendChild(tile("Storms", r.stormsAhead ? r.stormsAhead + " ahead" : "None ahead", "flattened " + r.flattened + " time" + (r.flattened === 1 ? "" : "s") + " · busiest: week " + r.busiest.n));
    if (state.bills.length) box.appendChild(tile("Bills", r.billsPaid + " paid", "ticked off in your checklist"));
    var tb = $("report-courses").querySelector("tbody"); tb.textContent = "";
    Object.keys(r.perCourse).forEach(function (k) {
      var p = r.perCourse[k], tr = el("tr");
      [k, h(p.done), h(p.total), Math.round(100 * p.done / Math.max(1, p.total)) + "%"].forEach(function (v) { tr.appendChild(el("td", v)); });
      tb.appendChild(tr);
    });
    $("report-copy").onclick = function () { copy(reportText(r), "report-status", "Copied."); };
  }
  $("report-open").addEventListener("click", function () {
    var p = $("report"), open = p.hidden; p.hidden = !open; this.setAttribute("aria-expanded", String(open));
    if (open) { renderReport(); $("h-report").focus(); }
  });
  function lifePreset() { var k = $("lf-preset").value; return C.LIFE_PRESETS.filter(function (p) { return p.key === k; })[0]; }
  $("lf-preset").addEventListener("change", function () { var p = lifePreset(); $("lf-title").value = p.title; $("lf-hours").value = p.hours; });
  $("lf-add").addEventListener("click", function () {
    var p = lifePreset() || C.LIFE_PRESETS[0], title = $("lf-title").value.trim() || p.title, d = $("lf-date").value;
    if (!title) { $("lf-title").focus(); return; }
    if (!d) { $("lf-status").textContent = "Add the due date first."; $("lf-date").focus(); return; }
    var life = state.courses.filter(function (c) { return c.id === "life"; })[0];
    if (!life) { life = { id: "life", name: "Life & admin", color: "#1c2238", text: "", events: [] }; state.courses.push(life); }
    var ev = { title: title, type: p.type, date: d }; var hr = parseFloat($("lf-hours").value); if (isFinite(hr) && hr !== C.TYPES[p.type].hours) ev.hours = hr;
    life.events.push(ev); save(); render("lf-title");
    $("lf-status").textContent = "Added " + title + " (due " + fmt(C.parseYmd(d)) + ").";
    $("lf-title").value = ""; $("lf-date").value = "";
  });
  $("cap").addEventListener("change", function () { setCap(+this.value); $("cap").focus(); });
  $("cap-down").addEventListener("click", function () { setCap(state.capacity - 1); $("cap-down").focus(); });
  $("cap-up").addEventListener("click", function () { setCap(state.capacity + 1); $("cap-up").focus(); });

  // ---------- calendar ----------
  $("ics").addEventListener("click", function () {
    var blob = new Blob([C.toICS(state.courses, current, $("ics-starts").checked, $("ics-study").checked ? plans : [])], { type: "text/calendar" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "crunch-map.ics";
    document.body.appendChild(a); a.click(); a.remove();
    $("act-status").textContent = "Saved crunch-map.ics. Open it to add your deadlines to any calendar app.";
  });

  // ---------- compare ----------
  $("compare-open").addEventListener("click", function () {
    var p = $("compare"), open = p.hidden; p.hidden = !open; this.setAttribute("aria-expanded", String(open));
    if (open) $("h-compare").focus();
  });
  $("copy-code").addEventListener("click", function () { copy($("my-code").value, "compare-status", "Your code is copied. Send it to a friend."); });
  $("compare-go").addEventListener("click", function () {
    var v = $("friend-code").value.trim();
    if (!v && state.courses.some(function (c) { return /^demo/.test(c.id); })) { v = sampleFriend(); $("friend-code").value = v; }
    var f = C.decodeForecast(v);
    if (!f) { friend = null; $("compare-out").textContent = ""; $("compare-status").textContent = "That doesn't look like a Crunch Map code. It starts with CM1."; return; }
    friend = f; renderCompare(); $("compare-status").textContent = "Compared.";
  });
  function renderCompare() {
    var out = $("compare-out"); out.textContent = "";
    var r = C.compare(current, friend);
    [["You", null], ["Friend", r.rows.map(function (x) { return x.theirs; })]].forEach(function (row) {
      var d = el("div", null, "cmp-row"); d.appendChild(el("span", row[0], "mono"));
      var s = el("div", null, "stripes"); renderStripes(current, s, false, row[1] || current.weeks.map(function (w) { return w.level; })); d.appendChild(s);
      out.appendChild(d);
    });
    var t = today();
    var study = r.studyWeeks.filter(function (x) { return x.week.end >= t; }).slice(0, 4);
    out.appendChild(el("h3", "Good weeks for a study group"));
    var ul = el("ul", null, "cmp-list");
    (study.length ? study : r.studyWeeks.slice(0, 3)).forEach(function (x) { ul.appendChild(el("li", "Week " + x.week.n + " · " + fmtRange(x.week.start, x.week.end) + " (you: " + lvl(x.mine) + ", friend: " + lvl(x.theirs) + ")")); });
    if (!r.studyWeeks.length) ul.appendChild(el("li", "No week is light for both of you."));
    out.appendChild(ul);
    out.appendChild(el("h3", "Storms you'll go through together"));
    var ul2 = el("ul", null, "cmp-list");
    r.sharedCrunch.forEach(function (x) { ul2.appendChild(el("li", "Week " + x.week.n + " · " + fmtRange(x.week.start, x.week.end))); });
    if (!r.sharedCrunch.length) ul2.appendChild(el("li", "None. Your worst weeks don't line up."));
    out.appendChild(ul2);
    if (!$("friend-code").value) $("friend-code").placeholder = "Paste a friend's code (CM1.…)";
  }

  function copy(text, statusId, msg) {
    var done = function () { $(statusId).textContent = msg; };
    var fb = function () { var ta = el("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e) {} ta.remove(); done(); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fb); else fb();
  }

  // ---------- forecast card ----------
  function cardText() {
    var a = current, w = worst(a);
    var t = "🌩 My " + edition(a.weeks[0].start).replace(" edition", "") + " forecast (Crunch Map)\n";
    t += (w.crunch ? "Storm warning" : "Busiest week") + ": Week " + w.n + ", " + fmtRange(w.start, w.end) + ". " + h(w.hours) + " of work, " + a.capacity + " h to give.\n";
    var items = w.work.map(function (x) { return { x: x, s: shareIn(x, w) }; }).sort(function (p, q) { return q.s - p.s; }).slice(0, 3);
    if (items.length) t += "Piling up: " + items.map(function (o) { return o.x.ev.title + " (" + code(o.x.course.name) + ")"; }).join(", ") + "\n";
    t += "What's your crunch week? " + (/^https?:$/.test(location.protocol) ? location.origin + location.pathname.replace(/index\.html$/, "") : "");
    return t;
  }
  function wrapText(ctx, text, maxW) {
    var words = text.split(/\s+/), lines = [], line = "";
    words.forEach(function (w) { var t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line); return lines;
  }
  function drawCard() {
    var a = current, w = worst(a), W = 1080, H = 1350, P = 72;
    var cv = document.createElement("canvas"); cv.width = W; cv.height = H; var x = cv.getContext("2d");
    var D = function (wt, s) { return wt + " " + s + "px 'Bricolage Grotesque', 'Arial Narrow', sans-serif"; };
    var M = function (wt, s) { return wt + " " + s + "px 'JetBrains Mono', Consolas, monospace"; };
    var INK = "#1c2238", PAPER = "#f2ecdf", PINK = "#e5306f", LV = ["#e3dbc8", "#f6e7a6", "#f3c24e", "#ec8a3a", "#e5306f"];
    x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
    // grain
    for (var g = 0; g < 9000; g++) { x.fillStyle = "rgba(28,34,56," + (Math.random() * 0.06).toFixed(3) + ")"; x.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    // masthead
    x.fillStyle = INK; x.font = M("700", 24);
    x.fillText("VOL. 1", P, 78); var ed = edition(a.weeks[0].start).toUpperCase(); x.fillText(ed, W - P - x.measureText(ed).width, 78);
    x.fillRect(P, 96, W - 2 * P, 3);
    x.font = D("800", 132); x.fillStyle = "rgba(229,48,111,.45)"; x.fillText("Crunch Map", P + 7, 228); x.fillStyle = INK; x.fillText("Crunch Map", P, 222);
    x.fillRect(P, 258, W - 2 * P, 2); x.fillRect(P, 264, W - 2 * P, 2);
    x.font = D("500", 34); x.fillStyle = "#4b4f62"; x.fillText("The weather report for my semester", P, 318);
    // stripes
    var top = 360, sh = 330, n = a.weeks.length, gap = 6, bw = (W - 2 * P - gap * (n - 1)) / n;
    a.weeks.forEach(function (wk, i) {
      var dh = sh * wk.doneHours / a.max, bx = P + i * (bw + gap);
      if (dh > 1) { x.fillStyle = "#cfc6b2"; x.fillRect(bx, top + sh - dh, bw, dh); }
      var hh = wk.hours < 0.25 && dh > 1 ? 0 : Math.max(10, sh * wk.hours / a.max), by = top + sh - dh - hh;
      x.fillStyle = LV[wk.level]; x.fillRect(bx, by, bw, hh);
      if (wk.level === 4) { x.save(); x.beginPath(); x.rect(bx, by, bw, hh); x.clip(); x.strokeStyle = "rgba(0,0,0,.22)"; x.lineWidth = 4; for (var s = -hh; s < bw + hh; s += 14) { x.beginPath(); x.moveTo(bx + s, by + hh); x.lineTo(bx + s + hh, by); x.stroke(); } x.restore(); }
    });
    x.fillStyle = INK; x.fillRect(P, top + sh, W - 2 * P, 3);
    var capY = top + sh - sh * a.capacity / a.max; x.setLineDash([10, 8]); x.strokeStyle = INK; x.lineWidth = 2; x.beginPath(); x.moveTo(P, capY); x.lineTo(W - P, capY); x.stroke(); x.setLineDash([]);
    x.font = M("700", 22); x.fillText(a.capacity + " H/WEEK", W - P - x.measureText(a.capacity + " H/WEEK").width, capY - 10);
    var wi = a.weeks.indexOf(w), cx = P + wi * (bw + gap) + bw / 2, cyTop = top + sh - sh * w.doneHours / a.max - Math.max(10, sh * w.hours / a.max);
    x.fillStyle = INK; x.beginPath(); x.moveTo(cx, cyTop - 10); x.lineTo(cx - 14, cyTop - 34); x.lineTo(cx + 14, cyTop - 34); x.closePath(); x.fill();
    x.font = M("500", 22); x.fillStyle = "#4b4f62";
    x.fillText(fmt(a.weeks[0].start).toUpperCase(), P, top + sh + 38); var el2 = fmt(a.weeks[n - 1].end).toUpperCase(); x.fillText(el2, W - P - x.measureText(el2).width, top + sh + 38);
    // story
    var y = top + sh + 116;
    x.fillStyle = PINK; x.font = M("800", 28); x.fillText((w.crunch ? "STORM WARNING" : "BUSIEST WEEK") + " · WEEK " + w.n, P, y); y += 74;
    x.fillStyle = INK; x.font = D("800", 72); x.fillText(fmtRange(w.start, w.end), P, y); y += 62;
    x.font = D("600", 40); x.fillText(h(w.hours) + " of work · " + a.capacity + " h to give", P, y); y += 64;
    x.font = D("500", 34);
    var items = w.work.map(function (o) { return { x: o, s: shareIn(o, w) }; }).sort(function (p, q) { return q.s - p.s; }).slice(0, 3);
    items.forEach(function (o) {
      var line = wrapText(x, o.x.ev.title + " · " + code(o.x.course.name), W - 2 * P - 160)[0];
      x.fillStyle = INK; x.fillText("— " + line, P, y);
      x.font = M("600", 30); var hs = h(o.s); x.fillText(hs, W - P - x.measureText(hs).width, y); x.font = D("500", 34);
      y += 50;
    });
    x.fillStyle = INK; x.fillRect(P, H - 116, W - 2 * P, 3);
    x.font = D("700", 36); x.fillText("What's your crunch week?", P, H - 58);
    x.font = M("500", 22); x.fillStyle = "#4b4f62"; var mk = "MADE OFFLINE WITH CRUNCH MAP"; x.fillText(mk, W - P - x.measureText(mk).width, H - 60);
    return cv;
  }
  $("share").addEventListener("click", function () {
    var go = function () {
      var cv = drawCard(), url = cv.toDataURL("image/png"), w = worst(current);
      $("card-img").src = url;
      $("card-img").alt = "Forecast card: a stripe for each week of the term, colored by hours of work. Worst week is week " + w.n + ", " + fmtRange(w.start, w.end) + ", with " + h(w.hours) + " of work against " + current.capacity + " available.";
      $("card-download").href = url; $("card-wrap").hidden = false; $("card-share").hidden = true; $("card-status").textContent = "";
      cv.toBlob(function (blob) {
        if (!blob || !navigator.canShare || typeof File === "undefined") return;
        var f = new File([blob], "crunch-map-forecast.png", { type: "image/png" });
        if (navigator.canShare({ files: [f] })) { $("card-share").hidden = false; $("card-share").onclick = function () { navigator.share({ files: [f], text: cardText() }).catch(function () {}); }; }
      }, "image/png");
      $("h-card").focus();
    };
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load("800 72px 'Bricolage Grotesque'"), document.fonts.load("700 24px 'JetBrains Mono'")]).then(go, go); else go();
  });
  $("card-copy").addEventListener("click", function () { copy(cardText(), "card-status", "Copied."); });

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
  render();
  window.CrunchApp = { version: APP_VERSION, state: function () { return state; }, analysis: function () { return current; } };
})();
