// Tax Return BD — Node unit tests for js/tax.js + js/data.js + js/i18n.js.
// Run from the project root:  node tests/test.js
// Exits non-zero if any check fails.
'use strict';
const T = require('../js/tax.js');
const D = require('../js/data.js');
const I = require('../js/i18n.js');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
function near(a, b, eps) { return Math.abs(a - b) <= (eps || 0.001); }

// ---- Thresholds + slabs (Finance Ordinance 2025, TBS News Jun 2025) ----
check('threshold general 375000', T.THRESHOLDS.general === 375000);
check('threshold women/senior 425000', T.THRESHOLDS.women_senior === 425000);
check('threshold third-gender/disabled 500000', T.THRESHOLDS.third_gender_disabled === 500000);
check('threshold freedom fighter 525000', T.THRESHOLDS.freedom_fighter === 525000);
check('5 slabs, rates 10/15/20/25/30', JSON.stringify(T.SLABS.map(function (s) { return s[1]; })) === JSON.stringify([0.10, 0.15, 0.20, 0.25, 0.30]));
check('min tax existing 5000 / fresh 1000', T.MIN_TAX.existing === 5000 && T.MIN_TAX.fresh === 1000);

// ---- computeTax: hand-checked slab math ----
check('income at threshold = 0 tax', T.computeTax(375000, 'general').gross === 0);
check('income 0 = 0 tax', T.computeTax(0, 'general').gross === 0);
check('675k general = 30000 (300k @10%)', T.computeTax(675000, 'general').gross === 30000);
check('1075k general = 90000 (30k + 60k)', T.computeTax(1075000, 'general').gross === 90000);
check('1575k general = 190000 (30k+60k+100k)', T.computeTax(1575000, 'general').gross === 190000);
check('3575k general = 690000', T.computeTax(3575000, 'general').gross === 690000);
check('3675k general = 720000 (690k + 100k @30%)', T.computeTax(3675000, 'general').gross === 720000);
check('425k women_senior = 0', T.computeTax(425000, 'women_senior').gross === 0);
check('525k women_senior: 100k @10% = 10000', T.computeTax(525000, 'women_senior').gross === 10000);
check('500k third-gender/disabled = 0', T.computeTax(500000, 'third_gender_disabled').gross === 0);
check('breakdown rows sum to gross', (function () {
  var r = T.computeTax(1575000, 'general');
  return r.breakdown.reduce(function (s, b) { return s + b.tax; }, 0) === r.gross && r.breakdown.length === 3;
})());
check('breakdown first row from=threshold', T.computeTax(675000, 'general').breakdown[0].from === 375000);
check('unknown category falls back to general', T.computeTax(675000, 'nope').gross === 30000);

// ---- Investment rebate: 15% of allowable (max 20% of income), capped at 3% of income ----
check('rebate 1,000,000 x 150,000 = 22500', T.computeRebate(1000000, 150000).rebate === 22500);
check('rebate allowable capped at 20%: 500k inv -> 30000', T.computeRebate(1000000, 500000).rebate === 30000);
check('rebate allowable = 200000 at cap', T.computeRebate(1000000, 500000).allowable === 200000);
check('rebate 0 investment = 0', T.computeRebate(1000000, 0).rebate === 0);
check('rebate 375k x 100k: allowable 75000 -> 11250', T.computeRebate(375000, 100000).rebate === 11250);

// ---- Filing windows (Finance Act 2026) ----
check('2026-11-27 is window 2', T.windowFor('2026-11-27').id === 'w2');
check('2026-11-27: 34 days left in window 2', T.windowFor('2026-11-27').daysLeft === 34);
check('2026-09-15 is window 1, 15 days left', T.windowFor('2026-09-15').id === 'w1' && T.windowFor('2026-09-15').daysLeft === 15);
check('2027-02-01 is window 3', T.windowFor('2027-02-01').id === 'w3');
check('2027-05-01 is window 4', T.windowFor('2027-05-01').id === 'w4');
check('2027-07-15 is delayed', T.windowFor('2027-07-15').id === 'delayed');
check('2026-06-30 (before tax year) = null', T.windowFor('2026-06-30') === null);
check('bad date = null', T.windowFor('not-a-date') === null);
check('window adj w1: 50000 -> -2500', T.windowAdjustment(50000, '2026-08-01').adjustment === -2500);
check('window adj w1 capped at 25000', T.windowAdjustment(1000000, '2026-08-01').adjustment === -25000);
check('window adj w3: 50000 -> +3000 (floor beats 2%)', T.windowAdjustment(50000, '2027-02-01').adjustment === 3000);
check('window adj w3: 500000 -> +10000 (2%)', T.windowAdjustment(500000, '2027-02-01').adjustment === 10000);
check('window adj w4: 50000 -> +5000 (floor beats 5%)', T.windowAdjustment(50000, '2027-05-01').adjustment === 5000);
check('window adj w2 = 0', T.windowAdjustment(50000, '2026-11-27').adjustment === 0);
check('window adj delayed: 50000 -> +5000', T.windowAdjustment(50000, '2027-08-01').adjustment === 5000);

// ---- Full estimate ----
(function () {
  var r = T.estimate({ income: 675000, category: 'general', investment: 0, taxpayerType: 'existing', filingDate: '2026-11-27', paid: 0 });
  check('estimate 675k: payable 30000, balance 30000', r.payable === 30000 && r.balance === 30000);
  check('estimate 675k: effective 4.44%', near(r.effectiveRate, 4.44, 0.01));
})();
(function () {
  var r = T.estimate({ income: 375000, category: 'general', investment: 0, taxpayerType: 'existing', filingDate: '2026-11-27', paid: 0 });
  check('estimate at threshold: min tax 5000 applies', r.payable === 5000);
})();
(function () {
  var r = T.estimate({ income: 0, category: 'general', investment: 0, taxpayerType: 'existing', filingDate: '2026-11-27', paid: 0 });
  check('estimate 0 income: payable 0 (no min tax)', r.payable === 0);
})();
(function () {
  var r = T.estimate({ income: 675000, category: 'general', investment: 150000, taxpayerType: 'existing', filingDate: '2026-11-27', paid: 10000 });
  check('estimate rebate case: payable 9750', r.payable === 9750);
  check('estimate rebate case: refund 250', r.balance === -250);
})();
(function () {
  var r = T.estimate({ income: 1075000, category: 'general', investment: 0, taxpayerType: 'existing', filingDate: '2026-08-15', paid: 0 });
  check('estimate w1: 90000 - 4500 = 85500', r.payable === 85500);
})();
(function () {
  var r = T.estimate({ income: 1075000, category: 'general', investment: 0, taxpayerType: 'existing', filingDate: '2027-02-15', paid: 0 });
  check('estimate w3: 90000 + 3000 = 93000', r.payable === 93000);
})();
(function () {
  var r = T.estimate({ income: 1075000, category: 'general', investment: 0, taxpayerType: 'fresh', filingDate: '2026-11-27', paid: 90000 });
  check('estimate fresh taxpayer: floor 1000, paid in full -> 0', r.payable === 90000 && r.balance === 0);
})();

// ---- Validation ----
var good = { income: 1200000, category: 'general', investment: 100000, taxpayerType: 'existing', filingDate: '2026-11-27', paid: 5000 };
check('valid estimate input = no errors', T.validateEstimateInput(good).length === 0);
check('income -1 rejected', T.validateEstimateInput(Object.assign({}, good, { income: -1 })).indexOf('income') >= 0);
check('income 100000001 rejected', T.validateEstimateInput(Object.assign({}, good, { income: 100000001 })).indexOf('income') >= 0);
check('income 1.5 (non-integer) rejected', T.validateEstimateInput(Object.assign({}, good, { income: 1.5 })).indexOf('income') >= 0);
check('bad category rejected', T.validateEstimateInput(Object.assign({}, good, { category: 'x' })).indexOf('category') >= 0);
check('filing date before tax year rejected', T.validateEstimateInput(Object.assign({}, good, { filingDate: '2026-06-30' })).indexOf('filingDate') >= 0);
check('filing date 2028 rejected', T.validateEstimateInput(Object.assign({}, good, { filingDate: '2028-01-01' })).indexOf('filingDate') >= 0);
check('paid -5 rejected', T.validateEstimateInput(Object.assign({}, good, { paid: -5 })).indexOf('paid') >= 0);

var goodCh = { challanNo: 'CH-2026-114', date: '2026-11-20', amount: 5000, bank: 'Sonali Bank', type: 'advance' };
check('valid challan = no errors', T.validateChallan(goodCh, '2026-11-27').length === 0);
check('challan future date rejected', T.validateChallan(Object.assign({}, goodCh, { date: '2026-11-28' }), '2026-11-27').indexOf('date') >= 0);
check('challan date before tax year rejected', T.validateChallan(Object.assign({}, goodCh, { date: '2026-06-15' }), '2026-11-27').indexOf('date') >= 0);
check('challan amount 0 rejected', T.validateChallan(Object.assign({}, goodCh, { amount: 0 }), '2026-11-27').indexOf('amount') >= 0);
check('challan amount 10000001 rejected', T.validateChallan(Object.assign({}, goodCh, { amount: 10000001 }), '2026-11-27').indexOf('amount') >= 0);
check('challan bad bank rejected', T.validateChallan(Object.assign({}, goodCh, { bank: 'X Bank' }), '2026-11-27').indexOf('bank') >= 0);
check('challan bad type rejected', T.validateChallan(Object.assign({}, goodCh, { type: 'x' }), '2026-11-27').indexOf('type') >= 0);
check('challan empty no. rejected', T.validateChallan(Object.assign({}, goodCh, { challanNo: '  ' }), '2026-11-27').indexOf('challanNo') >= 0);
check('challan 31-char no. rejected', T.validateChallan(Object.assign({}, goodCh, { challanNo: 'x'.repeat(31) }), '2026-11-27').indexOf('challanNo') >= 0);
check('challanTotal 5000+3000=8000', T.challanTotal([{ amount: 5000 }, { amount: 3000 }]) === 8000);
check('challanTotal empty = 0', T.challanTotal([]) === 0);

// ---- Dates / formatting ----
check('daysBetween 2026-11-27 -> 2026-12-31 = 34', T.daysBetween('2026-11-27', '2026-12-31') === 34);
check('daysBetween same day = 0', T.daysBetween('2026-11-27', '2026-11-27') === 0);
check('parseDate 2026-02-30 = null', T.parseDate('2026-02-30') === null);
check('parseDate 2026-13-01 = null', T.parseDate('2026-13-01') === null);
check('parseDate valid', T.parseDate('2026-11-27') instanceof Date);
check('fmtTaka EN 1200000', T.fmtTaka(1200000, 'en') === '৳1,200,000');
check('fmtTaka BN 1200000', T.fmtTaka(1200000, 'bn') === '৳১,২০০,০০০');
check('toBnDigits 123', T.toBnDigits('123') === '১২৩');
check('toBnDigits leaves non-digits', T.toBnDigits('a1b') === 'a১b');

// ---- Data integrity ----
check('checklist has 12 items', D.CHECKLIST.length === 12);
check('checklist ids unique', new Set(D.CHECKLIST.map(function (c) { return c.id; })).size === 12);
check('checklist groups valid', D.CHECKLIST.every(function (c) { return ['docs', 'income', 'filing'].indexOf(c.group) >= 0; }));
check('checklist 4 docs / 4 income / 4 filing', (function () {
  var g = { docs: 0, income: 0, filing: 0 };
  D.CHECKLIST.forEach(function (c) { g[c.group]++; });
  return g.docs === 4 && g.income === 4 && g.filing === 4;
})());
check('guide has 7 steps', D.GUIDE_STEPS.length === 7);
check('guide step ids unique', new Set(D.GUIDE_STEPS.map(function (s) { return s.id; })).size === 7);

// ---- i18n completeness ----
(function () {
  var enKeys = Object.keys(I.STR.en).sort();
  var bnKeys = Object.keys(I.STR.bn).sort();
  check('i18n: EN and BN have identical keys', JSON.stringify(enKeys) === JSON.stringify(bnKeys));
  check('i18n: no empty strings', enKeys.every(function (k) { return I.STR.en[k].length > 0 && I.STR.bn[k].length > 0; }));
  check('i18n: checklist/guide keys exist for all data ids', D.CHECKLIST.every(function (c) { return I.STR.en['cl_' + c.id]; }) && D.GUIDE_STEPS.every(function (s) { return I.STR.en['g_' + s.id]; }));
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed.');
process.exit(fail ? 1 : 0);
