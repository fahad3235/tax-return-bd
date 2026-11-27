// Tax Return BD — static content data (checklist, e-Return steps, notes).
// No DOM access. Bilingual strings live in js/i18n.js; this file holds structure.
(function (root) {
  'use strict';

  var CHECKLIST = [
    { id: 'tin', group: 'docs' },
    { id: 'salary_cert', group: 'docs' },
    { id: 'bank_statements', group: 'docs' },
    { id: 'investment_proofs', group: 'docs' },
    { id: 'salary_income', group: 'income' },
    { id: 'business_income', group: 'income' },
    { id: 'house_income', group: 'income' },
    { id: 'other_income', group: 'income' },
    { id: 'rebate_entries', group: 'filing' },
    { id: 'challan_entries', group: 'filing' },
    { id: 'submitted', group: 'filing' },
    { id: 'acknowledgement', group: 'filing' }
  ];

  var GUIDE_STEPS = [
    { id: 's1' }, { id: 's2' }, { id: 's3' }, { id: 's4' },
    { id: 's5' }, { id: 's6' }, { id: 's7' }
  ];

  var api = { CHECKLIST: CHECKLIST, GUIDE_STEPS: GUIDE_STEPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TaxReturnData = api;
})(typeof window !== 'undefined' ? window : globalThis);
