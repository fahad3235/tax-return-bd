# TEST_RESULTS.md — Tax Return BD (factory run, 2026-11-27 17:00 Asia/Dhaka)

## Unit tests — `node tests/test.js`

**85 passed, 0 failed.**

Coverage: thresholds (375,000 / 425,000 / 500,000 / 525,000) and slab rates
(10/15/20/25/30%); hand-checked slab math (675k → ৳30,000; 1,075k →
৳90,000; 1,575k → ৳190,000; 3,575k → ৳690,000; 3,675k → ৳720,000;
breakdown rows sum to gross); investment rebate (1,000,000 × 150,000 →
৳22,500; 20% allowable cap; 3% income cap); filing windows (27 Nov 2026 is
W2 with 34 days left; W1/W3/W4/delayed boundaries; adjustments: W1 −2,500,
capped −25,000; W3 +3,000 floor / +10,000 at 2%; W4 +5,000; W2 0; delayed
+5,000); full estimates (675k → payable ৳30,000; at-threshold min tax
৳5,000; 0 income → ৳0; rebate case → payable ৳9,750, refund ৳250; W1
1,075k → ৳85,500; W3 1,075k → ৳93,000); validation (estimate inputs,
challan fields incl. future/old dates, banks, types, 31-char challan no.);
challan totals; date parsing (2026-02-30 rejected); Bengali digits and
taka formatting; checklist/guide data integrity (12 items, 4+4+4 groups,
7 steps); i18n key parity EN↔BN with no empty strings.

## Headless-Chrome smoke — `node tests/smoke.mjs 1280` and `390`

**57 passed, 0 failed at 1280×800. 57 passed, 0 failed at 390×844.**

Verified live in the page: title/heading/tagline, 5 tabs, 4 dashboard stats
(34 days left, W2, 0/12, ৳0); estimate validation (income −1 shows error,
no result rendered); estimate 675,000 → gross/payable ৳30,000 with 1 slab
row, result persisted; rebate + payment case → payable ৳9,750 + refund
label; W1 filing date → payable ৳85,500; deadlines tab (5 rows, current
row highlighted, 34 days left, 5% rebate text); checklist (12 items,
3 groups, tick → 1/12 progress + dashboard stat, persisted); challans
(empty state, amount 0 error, add CH-2026-114 ৳5,000, totals + dashboard
stat, stored); use-challan-total copies 5,000 into the paid field; guide
(7 steps, etaxnbr.gov.bd link, hotline 09643-717171); export toast; bad
import rejected with data kept; good import replaces challans; imported
challan survives reload (total ৳7,000); Bangla toggle (tagline, tab label
হিসাব, Bengali digits ৩৪, language persisted) and back to English; erase
via window.prompt (wrong word keeps data, DELETE erases challans/checklist
and resets language); no horizontal overflow; 0 console errors; 0 failed
network requests at both widths.

Screenshots read and verified: `tests/smoke-1280.png`, `tests/smoke-390.png`
(clean layout, correct figures; the "All data erased." toast visible in
both shots is the final erase step of the test itself).

## Repairs

0 app-code repairs. Unit tests passed on first run (85/85); smoke passed on
first run at both widths (57/57) after one test-harness fix (an `await`
inside a non-async arrow callback in smoke.mjs — test-side only).
