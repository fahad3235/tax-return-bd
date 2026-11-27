// Tax Return BD — pure calculation logic (AY 2026-27, individual taxpayers).
// No DOM access: safe for node unit tests and the browser (window.TaxReturnBD).
// Figures: thresholds + slabs per Finance Ordinance 2025 as reported by TBS News,
// June 2025 (same table verified in factory run #27, income-tax-bd).
// Filing windows per Finance Act 2026 (NBR announcement 2 Aug 2026; reported by
// vatax.bd / trw.co / mediabangladesh.net, Oct–Nov 2026).
// Everything is an ESTIMATE — the e-Return portal computes the official figure.
(function (root) {
  'use strict';

  var THRESHOLDS = {
    general: 375000,
    women_senior: 425000,
    third_gender_disabled: 500000,
    freedom_fighter: 525000
  };

  // Slabs apply to income ABOVE the threshold: [width, rate].
  var SLABS = [
    [300000, 0.10],
    [400000, 0.15],
    [500000, 0.20],
    [2000000, 0.25],
    [Infinity, 0.30]
  ];

  var MIN_TAX = { existing: 5000, fresh: 1000, none: 0 };

  // Filing windows for AY 2026-27 (individuals + HUF).
  // W1 rebate: 5% of tax payable, capped at Tk 25,000.
  // W3 additional: 2% of tax payable or Tk 3,000, whichever is higher.
  // W4 additional: 5% of tax payable or Tk 5,000, whichever is higher.
  // After 30 Jun 2027: delayed return, 10% or Tk 5,000 (15% / Tk 10,000 only
  // after a reassessment notice — not computed here, noted in the UI).
  var WINDOWS = [
    { id: 'w1', start: '2026-07-01', end: '2026-09-30', kind: 'rebate', pct: 0.05, cap: 25000, min: 0 },
    { id: 'w2', start: '2026-10-01', end: '2026-12-31', kind: 'normal', pct: 0, cap: 0, min: 0 },
    { id: 'w3', start: '2027-01-01', end: '2027-03-31', kind: 'additional', pct: 0.02, cap: 0, min: 3000 },
    { id: 'w4', start: '2027-04-01', end: '2027-06-30', kind: 'additional', pct: 0.05, cap: 0, min: 5000 }
  ];
  var DELAYED_AFTER = '2027-06-30'; // returns filed after this date
  var TAX_YEAR_START = '2026-07-01';
  var TAX_YEAR_END = '2027-06-30';

  function parseDate(s) {
    if (typeof s !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return d;
  }

  function daysBetween(a, b) {
    var da = parseDate(a), db = parseDate(b);
    if (!da || !db) return null;
    return Math.round((db - da) / 86400000);
  }

  function todayStr(now) {
    var d = now || new Date();
    var y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    return y + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function computeTax(taxableIncome, category) {
    var threshold = THRESHOLDS[category];
    if (threshold === undefined) threshold = THRESHOLDS.general;
    var income = Math.max(0, Math.floor(taxableIncome || 0));
    var above = Math.max(0, income - threshold);
    var remaining = above;
    var breakdown = [];
    var gross = 0;
    for (var i = 0; i < SLABS.length; i++) {
      var width = SLABS[i][0], rate = SLABS[i][1];
      if (remaining <= 0) break;
      var portion = Math.min(remaining, width);
      var tax = portion * rate;
      breakdown.push({ from: threshold + (above - remaining), to: threshold + (above - remaining) + portion, portion: portion, rate: rate, tax: Math.round(tax) });
      gross += tax;
      remaining -= portion;
    }
    return { income: income, threshold: threshold, above: above, breakdown: breakdown, gross: Math.round(gross) };
  }

  // Investment rebate: allowable investment capped at 20% of taxable income;
  // rebate = 15% of allowable, capped at 3% of taxable income.
  function computeRebate(taxableIncome, investment) {
    var income = Math.max(0, Math.floor(taxableIncome || 0));
    var inv = Math.max(0, Math.floor(investment || 0));
    var allowable = Math.min(inv, Math.round(income * 0.20));
    var rebate = Math.min(Math.round(allowable * 0.15), Math.round(income * 0.03));
    return { investment: inv, allowable: allowable, rebate: rebate };
  }

  function windowFor(dateStr) {
    if (!parseDate(dateStr)) return null;
    for (var i = 0; i < WINDOWS.length; i++) {
      var w = WINDOWS[i];
      if (dateStr >= w.start && dateStr <= w.end) {
        return { id: w.id, kind: w.kind, pct: w.pct, cap: w.cap, min: w.min, start: w.start, end: w.end, daysLeft: daysBetween(dateStr, w.end) };
      }
    }
    if (dateStr > DELAYED_AFTER) {
      return { id: 'delayed', kind: 'delayed', pct: 0.10, cap: 0, min: 5000, start: '2027-07-01', end: null, daysLeft: null };
    }
    return null; // before the tax year opened
  }

  // Window adjustment on the tax payable (after rebate + minimum-tax floor).
  // Returns { adjustment, label } where adjustment is negative for a rebate.
  function windowAdjustment(payable, dateStr) {
    var w = windowFor(dateStr);
    if (!w) return { window: null, adjustment: 0 };
    if (w.kind === 'rebate') {
      return { window: w, adjustment: -Math.min(Math.round(payable * w.pct), w.cap) };
    }
    if (w.kind === 'additional' || w.kind === 'delayed') {
      return { window: w, adjustment: Math.max(Math.round(payable * w.pct), w.min) };
    }
    return { window: w, adjustment: 0 };
  }

  function estimate(opts) {
    var tax = computeTax(opts.income, opts.category);
    var reb = computeRebate(opts.income, opts.investment);
    var floor = MIN_TAX[opts.taxpayerType] || 0;
    var afterRebate = tax.gross - reb.rebate;
    var payableBeforeWindow = 0;
    if (tax.income > 0) payableBeforeWindow = Math.max(afterRebate, floor);
    var win = windowAdjustment(payableBeforeWindow, opts.filingDate);
    var payable = Math.max(0, payableBeforeWindow + win.adjustment);
    var paid = Math.max(0, Math.floor(opts.paid || 0));
    var balance = payable - paid; // >0 due, <0 refund
    var effective = tax.income > 0 ? (payable / tax.income) * 100 : 0;
    return {
      tax: tax, rebate: reb, floor: floor, afterRebate: Math.max(0, afterRebate),
      payableBeforeWindow: payableBeforeWindow, window: win.window,
      windowAdjustment: win.adjustment, payable: payable, paid: paid,
      balance: balance, effectiveRate: Math.round(effective * 100) / 100
    };
  }

  // ---- Validation ----
  function isWholeTaka(v, min, max) {
    return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= min && v <= max;
  }

  function validateEstimateInput(o) {
    var errs = [];
    if (!isWholeTaka(o.income, 0, 100000000)) errs.push('income');
    if (!THRESHOLDS.hasOwnProperty(o.category)) errs.push('category');
    if (!isWholeTaka(o.investment, 0, 10000000)) errs.push('investment');
    if (!MIN_TAX.hasOwnProperty(o.taxpayerType)) errs.push('taxpayerType');
    if (!parseDate(o.filingDate) || o.filingDate < TAX_YEAR_START || o.filingDate > '2027-12-31') errs.push('filingDate');
    if (!isWholeTaka(o.paid, 0, 100000000)) errs.push('paid');
    return errs;
  }

  var BANKS = ['Sonali Bank', 'Janata Bank', 'Agrani Bank', 'Rupali Bank', 'Pubali Bank', 'Dutch-Bangla Bank', 'BRAC Bank', 'Islami Bank', 'Other'];
  var CHALLAN_TYPES = ['advance', 'return', 'surcharge', 'other'];

  function validateChallan(c, today) {
    var errs = [];
    if (typeof c.challanNo !== 'string' || c.challanNo.trim().length < 1 || c.challanNo.trim().length > 30) errs.push('challanNo');
    if (!parseDate(c.date) || c.date > today || c.date < TAX_YEAR_START) errs.push('date');
    if (!isWholeTaka(c.amount, 1, 10000000)) errs.push('amount');
    if (BANKS.indexOf(c.bank) < 0) errs.push('bank');
    if (CHALLAN_TYPES.indexOf(c.type) < 0) errs.push('type');
    return errs;
  }

  function challanTotal(challans) {
    return (challans || []).reduce(function (s, c) { return s + (c.amount || 0); }, 0);
  }

  // ---- Formatting ----
  var BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  function toBnDigits(s) {
    return String(s).replace(/[0-9]/g, function (d) { return BN_DIGITS[+d]; });
  }
  function fmtTaka(n, lang) {
    var s = Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return lang === 'bn' ? '৳' + toBnDigits(s) : '৳' + s;
  }
  function fmtNum(n, lang) {
    var s = String(n);
    return lang === 'bn' ? toBnDigits(s) : s;
  }

  var api = {
    THRESHOLDS: THRESHOLDS, SLABS: SLABS, MIN_TAX: MIN_TAX, WINDOWS: WINDOWS,
    TAX_YEAR_START: TAX_YEAR_START, TAX_YEAR_END: TAX_YEAR_END,
    BANKS: BANKS, CHALLAN_TYPES: CHALLAN_TYPES,
    parseDate: parseDate, daysBetween: daysBetween, todayStr: todayStr,
    computeTax: computeTax, computeRebate: computeRebate,
    windowFor: windowFor, windowAdjustment: windowAdjustment, estimate: estimate,
    validateEstimateInput: validateEstimateInput, validateChallan: validateChallan,
    challanTotal: challanTotal, toBnDigits: toBnDigits, fmtTaka: fmtTaka, fmtNum: fmtNum
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TaxReturnBD = api;
})(typeof window !== 'undefined' ? window : globalThis);
