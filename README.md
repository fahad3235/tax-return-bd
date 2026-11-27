# Tax Return BD

Offline bilingual (EN/বাংলা) Bangladesh income tax return filing companion for
**Assessment Year 2026–27** — estimate your tax, see which filing window you are
in, work through the filing checklist, log challan payments, and follow the
e-Return steps. No build step, no dependencies, no network requests: open
`index.html` and it works. All data stays in your browser (localStorage).

## Features

1. **Tax estimate** — total taxable income + taxpayer category (4 tax-free
   thresholds) → slab-by-slab breakdown, investment rebate (15% of allowable
   investment, allowable capped at 20% of income, rebate capped at 3% of
   income), minimum-tax floor (existing ৳5,000 / new ৳1,000), filing-window
   adjustment, net payable vs already paid → balance due or refund.
2. **Filing windows + countdown** — the Finance Act 2026 replaced the single
   30 November Tax Day with four windows; the app shows the live window, days
   left in it, and the effect of filing in each window (5% early rebate, then
   normal, then 2% / 5% additional tax, then delayed-return rates).
3. **Filing checklist** — 12 items in 3 groups (documents, income, filing)
   with progress bar, persisted across reloads.
4. **Challan / payment log** — CRUD for challan payments (challan no., date,
   amount, bank, type) with strict validation and totals; one tap copies the
   challan total into the estimate's "already paid" field.
5. **e-Return guide** — 7 steps for filing on the official portal
   (etaxnbr.gov.bd), TIN registration note, mandatory e-filing note, and the
   NBR hotline 09643-717171.
6. **Bilingual EN/বাংলা** — full UI translation with Bengali digits, persisted;
   JSON export / strict validated import; typed-DELETE erase; responsive down
   to 390px.

## Tax rules used (AY 2026–27)

| Taxpayer category | Tax-free threshold |
|---|---|
| General individual | ৳375,000 |
| Woman / senior citizen 65+ | ৳425,000 |
| Third gender / person with disability | ৳500,000 |
| Gazetted war-wounded freedom fighter / July fighter | ৳525,000 |

Slabs apply to income **above** the threshold:

| Slab above threshold | Rate |
|---|---|
| Next ৳300,000 | 10% |
| Next ৳400,000 | 15% |
| Next ৳500,000 | 20% |
| Next ৳2,000,000 | 25% |
| Remainder | 30% |

Filing windows (Finance Act 2026; NBR announcement 2 Aug 2026):

| Window | Effect |
|---|---|
| 1 Jul – 30 Sep 2026 | 5% rebate on tax payable (capped ৳25,000) |
| 1 Oct – 31 Dec 2026 | Normal tax — no rebate, no additional tax |
| 1 Jan – 31 Mar 2027 | Additional tax: 2% of tax payable or ৳3,000, whichever is higher |
| 1 Apr – 30 Jun 2027 | Additional tax: 5% of tax payable or ৳5,000, whichever is higher |
| After 30 Jun 2027 | Delayed return: 10% or ৳5,000 (15% / ৳10,000 after a reassessment notice) |

Sources: thresholds + slabs per the Finance Ordinance 2025 as reported by TBS
News (June 2025) — the same table verified in factory run #27
(income-tax-bd); windows per NBR's 2 Aug 2026 announcement as reported by
vatax.bd, trw.co and mediabangladesh.net (Oct–Nov 2026). The rules live in one
data-driven place (`TAX_RULES`-style constants in `js/tax.js`), so updating
them for a new assessment year is a one-place edit.

> ⚠️ **Estimate only for planning — not tax advice.** Verify the exact
> thresholds, windows and deadline on etaxnbr.gov.bd or with a tax
> professional before you file.

## Stack

- Plain HTML + CSS + vanilla JavaScript (classic scripts, no framework)
- `js/tax.js` — pure calculation logic (usable from Node and the browser)
- `js/data.js` — checklist / guide structure
- `js/i18n.js` — EN/বাংলা strings
- `js/app.js` — UI, persistence, import/export

## Run it

```bash
# just open it — no server or install needed
open index.html
# or serve locally
python3 -m http.server 8000
```

## Testing

```bash
node tests/test.js        # unit tests (tax math, windows, validation, i18n)
node tests/smoke.mjs 1280 # headless-Chrome smoke test, desktop 1280x800
node tests/smoke.mjs 390  # headless-Chrome smoke test, mobile 390x844
```

The smoke test drives the Playwright-cached `headless_shell` over CDP with
Node's built-in WebSocket — no npm dependencies.

## Limitations

- Estimates only: the official figure is whatever the e-Return portal
  computes. Rates and windows change with each Finance Act — update
  `js/tax.js` for a new assessment year.
- The investment-rebate rule implemented is the standard one (15% of
  allowable investment, allowable ≤ 20% of taxable income, rebate ≤ 3% of
  taxable income); special cases (e.g. approved securities, provident-fund
  treatment) are not modelled.
- Data lives in one browser's localStorage; use JSON export to move it.
- No live NBR data: deadlines are the published Finance Act 2026 windows,
  not a live feed.

## Status

Complete MVP — built, unit-tested and smoke-tested in a real browser.
