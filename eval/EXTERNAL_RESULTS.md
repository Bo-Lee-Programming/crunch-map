# Parser external check (2026-11-13, parser v0.9.0, not tuned on these pages)

Pages were copied as a browser would (table cells -> tabs, rows -> lines) by `eval/external_check.cjs`. Hand review:

| Page | True deadlines (hand count) | Found with the right date | Extra rows to delete |
|---|---|---|---|
| BU CS 111 schedule (cs.bu.edu/courses/cs111/schedule.shtml, fetched 11/13) | 24 | 24 | 5 (header line, a lecture topic "Overview of the final project", 3 sentence fragments about exam conflicts) |
| CU ASTR 5110 Fall 2022 timetable (jila.colorado.edu) | ~19 (problem sets 1–11, midterm, final, final paper, presentation, project summaries) | all dated | ~4 ("No class (exam day)", "Midterm available", "Assign reviewers", "Final Projects week" typed as a final exam) |
| MIT OCW 14.661 schedule | — | 0 | Page lists "Session 9" instead of dates, so nothing can be dated automatically. Use the table to add dates. |

Takeaway: few misses, several extras. That is why every import goes through an editable confirm table before it counts.
The demo courses (`app/demo.js`) are the development set: 21/21 found with the right date and type after tuning.

## Syllabus PDFs (2026-11-21, parser v1.1.0, via the app's "Open a syllabus PDF" in headless Edge: tools/pdf_check.mjs)
| PDF | Real dated deadlines | Found with the right date | Extras |
|---|---|---|---|
| Caltech Ch 112, Fall 2025 syllabus | 4 in its Due Dates table | midterm, report, take-home final (the in-class final date is inside the same row) | 4 dated prose rows; 18 undated lines, 16 auto-unticked |
| U. Hawaii CEE 381, Fall 2025 syllabus | 11 (HW #0–#7, Midterm I/II, Final) | 11/11 | 7 undated lines, 5 auto-unticked; review sessions skipped |

Changes made after looking at these two PDFs (so they are no longer blind tests): "HW #1" spelling, skipping review sessions, table header rows, and starting undated sentences unticked.
