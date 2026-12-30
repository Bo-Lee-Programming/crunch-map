# Crunch Map

**The command center for your semester.** Classes, job shifts, clubs, money and sleep in one plan that warns you before a week breaks, and helps you fix it. Offline, no account.

## What it does
- **Everything in once:** syllabus PDFs or pasted schedules (checked in a table), class times, job shifts with pay, clubs, a rest day, sleep, bills and balance, busy weeks (trips, extra shifts), and life & admin deadlines (scholarships, financial aid, registration, visas).
- **Term forecast:** every deadline becomes hours of work spread before it's due. Each week's coursework time comes from your real week. Storm weeks are flagged; finished work stays on the map in grey.
- **Week plan:** classes, shifts and clubs are fixed; coursework and exam study fill the free time, earliest deadline first. Nothing goes into sleep or your rest day.
- **Exam study plans:** 3–6 spaced sessions ending in practice tests (Dunlosky et al., 2013). They move to an earlier day when the planned day is full.
- **Heads up:** alerts with one-tap fixes:
  - storm weeks → *Flatten my storms*;
  - a shift the night before an exam → *I swapped this shift*;
  - a bill that would overdraw you → extra shifts in the week that can spare them, or a clear "ask for grace";
  - deadlines that can't fit, and admin deadlines due this week.
  - It is honest when the hours simply aren't there.
- **Tracking:** one two-week checklist (starts, deadlines, study sessions, bills), plus a semester report (deadlines met on time, hours per course, study done, shifts worked and earned, storms flattened).
- **Share:** forecast card, friend comparison code (no course names), calendar export.

Everything runs in your browser; nothing is uploaded. Installable PWA.

## Try it
- Online: the GitHub Pages site (the root redirects to `app/`). Click **See a sample semester**. The sample's dates are set around today (you are in its week 9), so its storms are always ahead; items more than a week past are already ticked done. Then press **Flatten my storms**. To try PDF import without a syllabus, press **Map my own classes** → **No PDF handy? Try a sample** (it builds a made-up syllabus PDF fitted to your term). Under *Compare with a friend*, press **Compare** with the box empty to use a sample friend.
- Downloaded: unzip and double-click `app/index.html`. For offline install, serve over http: `node tools/serve.cjs 8782`, then open http://127.0.0.1:8782/.

## Design
A risograph-printed almanac: warm newsprint paper with grain, two spot inks (federal blue and fluorescent pink), a heat ramp from pale yellow to hatched pink for storm weeks, Bricolage Grotesque for display and text, and JetBrains Mono for every date and number. Light and dark themes. Hatching and text labels carry the meaning, not color alone.

## How well the parser reads real syllabi
Checked on public course pages it was **not** tuned on (details in `app/about-parser.html` and `eval/EXTERNAL_RESULTS.md`):
- BU CS 111: 24 of 24 deadlines found with the right date, plus 5 extra rows to untick.
- CU ASTR 5110: all ~19 deadlines dated, about 4 extra rows.
- MIT OCW 14.661: uses "Session 9" instead of dates, so dates must be typed in.
- Syllabus PDFs (U. Hawaii CEE 381: 11/11 deadlines with the right dates; Caltech Ch 112: its due-dates table plus extra prose rows). These two were used to make fixes, so they are no longer blind tests.

It rarely misses a dated deadline but often suggests extras, which is why every import goes through the confirm table. The sample semester (`app/demo.js`) was used to develop the rules (21/21 after tuning), so it isn't a test.

## Testing
- `node eval/parse_test.cjs`: parser on the sample semester.
- `node tools/record_demo.mjs http://127.0.0.1:8782/ demo.webm`: records the captioned demo video (needs Playwright's ffmpeg).
- `node tools/pdf_check.mjs http://127.0.0.1:8782/ <file.pdf> <term start>`: opens a PDF through the app's file input and lists the table.
- `node tools/cm_check.mjs http://127.0.0.1:8782/ <outDir>`: headless Edge end-to-end run. Covers the sample, compare, done tick, capacity change, .ics, card, the add-a-course flow, mobile layout, dark mode, offline reload, and axe-core (when `app/_axe_tmp.min.js` is present). Last run: `eval/ui_check_v1.0.0.json`, 0 axe violations in every state.

## Limitations
- English schedules; US-style dates (10/7 means October 7).
- Hour estimates are defaults to adjust, not measurements of how long work takes you.
- "Week N" dates become that week's Friday and are marked approximate.

## How it was builtAll code was written November 13–23, 2026. It shares patterns with my other project, RedFlag Reader. The only third-party code in the app is Mozilla pdf.js 3.11.174 (Apache-2.0, `app/vendor/pdfjs/`), loaded only when a PDF is opened. Fonts: Bricolage Grotesque and JetBrains Mono (SIL OFL). axe-core was used for testing only. AI assistance: Claude (Anthropic) helped write code and copy; everything was tested with the scripts in `tools/` and `eval/`.
