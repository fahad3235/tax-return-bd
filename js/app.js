// Tax Return BD — UI (classic script, no build step).
(function () {
  'use strict';
  var T = window.TaxReturnBD;
  var DATA = window.TaxReturnData;
  var I18N = window.TaxReturnI18N.STR;
  var KEY = 'taxReturnBD.v1';
  var NO_EXTRA_TAX_DAY = '2026-12-31'; // last day of window 2

  function defaultState() {
    return {
      lang: 'en',
      tab: 'estimate',
      estimate: { income: '', category: 'general', investment: '', taxpayerType: 'existing', filingDate: T.todayStr(), paid: '' },
      lastResult: null,
      checklist: {},
      challans: []
    };
  }

  var state = defaultState();
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state = Object.assign(defaultState(), parsed);
        state.estimate = Object.assign(defaultState().estimate, parsed.estimate || {});
        state.checklist = parsed.checklist || {};
        state.challans = Array.isArray(parsed.challans) ? parsed.challans : [];
      }
    }
  } catch (e) { /* corrupted storage -> fresh state */ }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
  }

  function t(key) {
    var lang = state.lang === 'bn' ? 'bn' : 'en';
    return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
  }

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  var toastTimer = null;
  function toast(msg) {
    var n = $('toast');
    n.textContent = msg;
    n.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { n.classList.remove('show'); }, 2600);
  }

  // ---------- Dashboard ----------
  function renderDashboard() {
    var today = T.todayStr();
    var daysLeft = T.daysBetween(today, NO_EXTRA_TAX_DAY);
    $('stat-days').textContent = daysLeft !== null && daysLeft >= 0 ? T.fmtNum(daysLeft, state.lang) : '—';
    var w = T.windowFor(today);
    $('stat-window').textContent = w ? (w.id === 'delayed' ? '—' : 'W' + w.id.slice(1)) : '—';
    var done = DATA.CHECKLIST.filter(function (c) { return state.checklist[c.id]; }).length;
    $('stat-checklist').textContent = T.fmtNum(done, state.lang) + '/' + T.fmtNum(DATA.CHECKLIST.length, state.lang);
    $('stat-challan').textContent = T.fmtTaka(T.challanTotal(state.challans), state.lang);
  }

  // ---------- Tabs ----------
  function setTab(name) {
    state.tab = name;
    save();
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === name);
      b.setAttribute('aria-selected', b.dataset.tab === name ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'panel-' + name);
    });
    if (name === 'estimate') renderEstimateResult();
    if (name === 'deadlines') renderDeadlines();
    if (name === 'checklist') renderChecklist();
    if (name === 'challans') renderChallans();
    if (name === 'guide') renderGuide();
  }

  // ---------- Estimate ----------
  function readEstimateInputs() {
    return {
      income: parseInt($('in-income').value, 10),
      category: $('in-category').value,
      investment: parseInt($('in-investment').value, 10),
      taxpayerType: $('in-taxpayer').value,
      filingDate: $('in-filing-date').value,
      paid: parseInt($('in-paid').value, 10)
    };
  }

  function showEstimateErrors(errs) {
    var map = { income: 'err-income', investment: 'err-investment', filingDate: 'err-filing-date', paid: 'err-paid' };
    ['in-income', 'in-investment', 'in-filing-date', 'in-paid'].forEach(function (id) { $(id).classList.remove('invalid'); });
    ['err-income', 'err-investment', 'err-filing-date', 'err-paid'].forEach(function (id) { $(id).textContent = ''; });
    errs.forEach(function (e) {
      var inputId = { income: 'in-income', investment: 'in-investment', filingDate: 'in-filing-date', paid: 'in-paid' }[e];
      if (inputId) $(inputId).classList.add('invalid');
      var errId = map[e];
      if (errId) $(errId).textContent = t('err_' + e);
    });
  }

  function calculateEstimate() {
    var o = readEstimateInputs();
    if (isNaN(o.income)) o.income = -1;
    if (isNaN(o.investment)) o.investment = -1;
    if (isNaN(o.paid)) o.paid = -1;
    var errs = T.validateEstimateInput(o);
    showEstimateErrors(errs);
    if (errs.length) { state.lastResult = null; save(); renderEstimateResult(); return; }
    state.estimate = o;
    state.lastResult = T.estimate(o);
    save();
    renderEstimateResult();
    toast(t('saved'));
  }

  function row(label, value, strong) {
    var tr = el('tr');
    var td1 = el('td', null, label);
    var td2 = el('td', 'num' + (strong ? ' strong' : ''), value);
    tr.appendChild(td1); tr.appendChild(td2);
    return tr;
  }

  function renderEstimateResult() {
    var box = $('est-result');
    box.innerHTML = '';
    var r = state.lastResult;
    if (!r) { box.appendChild(el('p', 'empty', t('no_result'))); return; }
    var lang = state.lang;

    var tbl = el('table', 'res-table');
    tbl.appendChild(row(t('res_threshold'), T.fmtTaka(r.tax.threshold, lang)));
    tbl.appendChild(row(t('res_taxable_above'), T.fmtTaka(r.tax.above, lang)));
    tbl.appendChild(row(t('res_gross'), T.fmtTaka(r.tax.gross, lang)));
    tbl.appendChild(row(t('res_rebate'), '− ' + T.fmtTaka(r.rebate.rebate, lang)));
    var note = el('p', 'fine', t('res_rebate_note') + ' — ' + T.fmtTaka(r.rebate.allowable, lang) + ' ' + (lang === 'bn' ? 'অনুমোদনযোগ্য' : 'allowable'));
    tbl.appendChild(row(t('res_min_tax'), T.fmtTaka(r.floor, lang)));
    var winLabel = r.window ? (r.window.kind === 'rebate' ? t('res_window_rebate') : r.window.kind === 'normal' ? t('dl_w2_effect') : r.window.kind === 'delayed' ? t('dl_delayed_effect') : t('res_window_additional')) : t('res_window');
    var winVal = (r.windowAdjustment < 0 ? '− ' : r.windowAdjustment > 0 ? '+ ' : '') + T.fmtTaka(Math.abs(r.windowAdjustment), lang);
    tbl.appendChild(row(t('res_window') + ' — ' + winLabel, winVal));
    tbl.appendChild(row(t('res_payable'), T.fmtTaka(r.payable, lang), true));
    tbl.appendChild(row(t('res_paid'), T.fmtTaka(r.paid, lang)));
    var balLabel = r.balance >= 0 ? t('res_balance_due') : t('res_refund');
    tbl.appendChild(row(balLabel, T.fmtTaka(Math.abs(r.balance), lang), true));
    tbl.appendChild(row(t('res_effective'), (lang === 'bn' ? T.toBnDigits(r.effectiveRate.toFixed(2)) : r.effectiveRate.toFixed(2)) + '%'));
    box.appendChild(tbl);
    box.appendChild(note);

    if (r.tax.breakdown.length) {
      var h = el('h3', null, lang === 'bn' ? 'স্ল্যাব অনুযায়ী হিসাব' : 'Slab-by-slab breakdown');
      box.appendChild(h);
      var st = el('table', 'res-table slab-table');
      var head = el('tr');
      [t('slab_from'), t('slab_to'), t('slab_portion'), t('slab_rate'), t('slab_tax')].forEach(function (x) { head.appendChild(el('th', null, x)); });
      st.appendChild(head);
      r.tax.breakdown.forEach(function (b) {
        var tr = el('tr');
        tr.appendChild(el('td', 'num', T.fmtTaka(b.from, lang)));
        tr.appendChild(el('td', 'num', T.fmtTaka(b.to, lang)));
        tr.appendChild(el('td', 'num', T.fmtTaka(b.portion, lang)));
        tr.appendChild(el('td', 'num', (lang === 'bn' ? T.toBnDigits(Math.round(b.rate * 100)) : Math.round(b.rate * 100)) + '%'));
        tr.appendChild(el('td', 'num', T.fmtTaka(b.tax, lang)));
        st.appendChild(tr);
      });
      box.appendChild(st);
    }
  }

  // ---------- Deadlines ----------
  function renderDeadlines() {
    var box = $('dl-table-wrap');
    box.innerHTML = '';
    var today = T.todayStr();
    var lang = state.lang;
    var tbl = el('table', 'res-table dl-table');
    var head = el('tr');
    [t('dl_window'), t('dl_dates'), t('dl_effect'), t('dl_days_left')].forEach(function (x) { head.appendChild(el('th', null, x)); });
    tbl.appendChild(head);
    var winEffects = { w1: 'dl_w1_effect', w2: 'dl_w2_effect', w3: 'dl_w3_effect', w4: 'dl_w4_effect' };
    T.WINDOWS.forEach(function (w, i) {
      var cur = T.windowFor(today);
      var isCur = cur && cur.id === w.id;
      var tr = el('tr', isCur ? 'current' : '');
      tr.appendChild(el('td', null, (lang === 'bn' ? T.toBnDigits(i + 1) : String(i + 1)) + (isCur ? ' — ' + t('dl_current') : '')));
      tr.appendChild(el('td', null, w.start + ' → ' + w.end));
      tr.appendChild(el('td', null, t(winEffects[w.id])));
      var days = T.daysBetween(today, w.end);
      var cell;
      if (today > w.end) cell = t('dl_closed');
      else if (isCur) cell = T.fmtNum(days, lang) + ' ' + t('dl_days_left');
      else cell = T.fmtNum(T.daysBetween(today, w.start), lang) + ' ' + (lang === 'bn' ? 'দিন পর শুরু' : 'days to start');
      tr.appendChild(el('td', 'num', cell));
      tbl.appendChild(tr);
    });
    var trD = el('tr');
    trD.appendChild(el('td', null, lang === 'bn' ? 'বিলম্বিত' : 'Delayed'));
    trD.appendChild(el('td', null, '2027-07-01 →'));
    trD.appendChild(el('td', null, t('dl_delayed_effect')));
    trD.appendChild(el('td', 'num', '—'));
    tbl.appendChild(trD);
    box.appendChild(tbl);
    $('dl-note').textContent = t('dl_note');
  }

  // ---------- Checklist ----------
  function renderChecklist() {
    var box = $('cl-list');
    box.innerHTML = '';
    var done = 0;
    ['docs', 'income', 'filing'].forEach(function (g) {
      box.appendChild(el('h3', null, t('cl_group_' + g)));
      DATA.CHECKLIST.filter(function (c) { return c.group === g; }).forEach(function (c) {
        var checked = !!state.checklist[c.id];
        if (checked) done++;
        var lab = el('label', 'check-item' + (checked ? ' done' : ''));
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = checked;
        cb.setAttribute('aria-label', t('cl_' + c.id));
        cb.addEventListener('change', function () {
          state.checklist[c.id] = cb.checked;
          save();
          renderChecklist();
          renderDashboard();
        });
        lab.appendChild(cb);
        lab.appendChild(el('span', null, t('cl_' + c.id)));
        box.appendChild(lab);
      });
    });
    $('cl-progress-text').textContent = T.fmtNum(done, state.lang) + '/' + T.fmtNum(DATA.CHECKLIST.length, state.lang) + ' ' + t('cl_progress');
    $('cl-progress-bar').style.width = Math.round((done / DATA.CHECKLIST.length) * 100) + '%';
    $('cl-progress-bar').setAttribute('aria-valuenow', String(done));
  }

  // ---------- Challans ----------
  function renderChallans() {
    var list = $('ch-list');
    list.innerHTML = '';
    var total = T.challanTotal(state.challans);
    $('ch-total').textContent = t('ch_total') + ': ' + T.fmtTaka(total, state.lang);
    if (!state.challans.length) {
      list.appendChild(el('p', 'empty', t('ch_empty')));
      return;
    }
    state.challans.forEach(function (c, idx) {
      var card = el('div', 'challan-card');
      var head = el('div', 'challan-head');
      head.appendChild(el('strong', null, c.challanNo));
      head.appendChild(el('span', 'challan-amount', T.fmtTaka(c.amount, state.lang)));
      card.appendChild(head);
      var meta = el('div', 'challan-meta', c.date + ' · ' + c.bank + ' · ' + t('ch_type_' + c.type));
      card.appendChild(meta);
      var del = el('button', 'btn btn-danger btn-small', t('ch_delete'));
      del.addEventListener('click', function () {
        state.challans.splice(idx, 1);
        save();
        renderChallans();
        renderDashboard();
      });
      card.appendChild(del);
      list.appendChild(card);
    });
  }

  function addChallan() {
    var today = T.todayStr();
    var c = {
      challanNo: $('ch-no').value.trim(),
      date: $('ch-date').value,
      amount: parseInt($('ch-amount').value, 10),
      bank: $('ch-bank').value,
      type: $('ch-type').value
    };
    if (isNaN(c.amount)) c.amount = -1;
    var errs = T.validateChallan(c, today);
    ['ch-no', 'ch-date', 'ch-amount', 'ch-bank'].forEach(function (id) { $(id).classList.remove('invalid'); });
    ['err-ch-no', 'err-ch-date', 'err-ch-amount', 'err-ch-bank'].forEach(function (id) { $(id).textContent = ''; });
    errs.forEach(function (e) {
      var map = { challanNo: ['ch-no', 'err-ch-no'], date: ['ch-date', 'err-ch-date'], amount: ['ch-amount', 'err-ch-amount'], bank: ['ch-bank', 'err-ch-bank'] };
      if (map[e]) {
        $(map[e][0]).classList.add('invalid');
        $(map[e][1]).textContent = t('err_challan_' + e);
      }
    });
    if (errs.length) return;
    state.challans.push(c);
    state.challans.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    save();
    $('ch-no').value = '';
    $('ch-amount').value = '';
    renderChallans();
    renderDashboard();
    toast(t('saved'));
  }

  // ---------- Guide ----------
  function renderGuide() {
    var list = $('g-steps');
    list.innerHTML = '';
    DATA.GUIDE_STEPS.forEach(function (s, i) {
      var li = el('li');
      li.appendChild(el('strong', null, (state.lang === 'bn' ? T.toBnDigits(i + 1) : String(i + 1)) + '. '));
      li.appendChild(document.createTextNode(t('g_' + s.id)));
      list.appendChild(li);
    });
  }

  // ---------- Data tools ----------
  function exportData() {
    var payload = { app: 'tax-return-bd', version: 1, exportedAt: new Date().toISOString(), data: state };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tax-return-bd-export.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast(t('exported'));
  }

  function importData(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(reader.result);
        var d = parsed && parsed.data ? parsed.data : parsed;
        if (!d || typeof d !== 'object' || !Array.isArray(d.challans) || typeof d.checklist !== 'object') throw new Error('bad shape');
        d.challans.forEach(function (c) {
          if (T.validateChallan(c, T.todayStr()).length) throw new Error('bad challan');
        });
        state = Object.assign(defaultState(), d);
        state.estimate = Object.assign(defaultState().estimate, d.estimate || {});
        save();
        applyLanguage();
        fillEstimateForm();
        setTab('estimate');
        renderDashboard();
        toast(t('imported'));
      } catch (e) {
        toast(t('import_bad'));
      }
    };
    reader.readAsText(file);
  }

  // ---------- Selects (rebuilt on language change so labels translate) ----------
  function buildSelects() {
    var keep = {
      category: $('in-category').value || state.estimate.category,
      taxpayer: $('in-taxpayer').value || state.estimate.taxpayerType,
      bank: $('ch-bank').value || 'Sonali Bank',
      type: $('ch-type').value || 'advance'
    };
    var cat = $('in-category');
    cat.innerHTML = '';
    [['general', 'cat_general'], ['women_senior', 'cat_women_senior'], ['third_gender_disabled', 'cat_third_gender_disabled'], ['freedom_fighter', 'cat_freedom_fighter']].forEach(function (p) {
      var o = document.createElement('option');
      o.value = p[0]; o.textContent = t(p[1]);
      cat.appendChild(o);
    });
    cat.value = keep.category;
    var tp = $('in-taxpayer');
    tp.innerHTML = '';
    [['existing', 'tp_existing'], ['fresh', 'tp_fresh'], ['none', 'tp_none']].forEach(function (p) {
      var o = document.createElement('option');
      o.value = p[0]; o.textContent = t(p[1]);
      tp.appendChild(o);
    });
    tp.value = keep.taxpayer;
    var bank = $('ch-bank');
    bank.innerHTML = '';
    T.BANKS.forEach(function (b) {
      var o = document.createElement('option');
      o.value = b; o.textContent = b;
      bank.appendChild(o);
    });
    bank.value = keep.bank;
    var ctype = $('ch-type');
    ctype.innerHTML = '';
    T.CHALLAN_TYPES.forEach(function (ty) {
      var o = document.createElement('option');
      o.value = ty; o.textContent = t('ch_type_' + ty);
      ctype.appendChild(o);
    });
    ctype.value = keep.type;
  }

  // ---------- Language ----------
  function applyLanguage() {
    var lang = state.lang === 'bn' ? 'bn' : 'en';
    document.documentElement.lang = lang === 'bn' ? 'bn' : 'en';
    document.querySelectorAll('[data-i18n]').forEach(function (n) {
      n.textContent = t(n.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (n) {
      n.placeholder = t(n.dataset.i18nPh);
    });
    $('lang-btn').textContent = t('lang_btn');
    buildSelects();
    renderDashboard();
    renderEstimateResult();
    renderDeadlines();
    renderChecklist();
    renderChallans();
    renderGuide();
  }

  function fillEstimateForm() {
    var e = state.estimate;
    $('in-income').value = e.income === '' || e.income === undefined ? '' : e.income;
    $('in-category').value = e.category;
    $('in-investment').value = e.investment === '' || e.investment === undefined ? '' : e.investment;
    $('in-taxpayer').value = e.taxpayerType;
    $('in-filing-date').value = e.filingDate || T.todayStr();
    $('in-paid').value = e.paid === '' || e.paid === undefined ? '' : e.paid;
  }

  // ---------- Init ----------
  function init() {
    fillEstimateForm();
    if (!state.estimate.filingDate) $('in-filing-date').value = T.todayStr();

    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.tab); });
    });
    $('calc-btn').addEventListener('click', calculateEstimate);
    $('use-challan-btn').addEventListener('click', function () {
      $('in-paid').value = T.challanTotal(state.challans);
    });
    $('ch-add-btn').addEventListener('click', addChallan);
    $('cl-reset-btn').addEventListener('click', function () {
      state.checklist = {};
      save();
      renderChecklist();
      renderDashboard();
    });
    $('lang-btn').addEventListener('click', function () {
      state.lang = state.lang === 'bn' ? 'en' : 'bn';
      save();
      applyLanguage();
    });
    $('export-btn').addEventListener('click', exportData);
    $('import-btn').addEventListener('click', function () { $('import-file').click(); });
    $('import-file').addEventListener('change', function (ev) {
      if (ev.target.files && ev.target.files[0]) importData(ev.target.files[0]);
      ev.target.value = '';
    });
    $('erase-btn').addEventListener('click', function () {
      var word = window.prompt(t('erase_prompt'));
      if (word === null) return;
      if (word.trim() !== 'DELETE') { toast(t('erase_wrong')); return; }
      state = defaultState();
      save();
      fillEstimateForm();
      applyLanguage();
      setTab('estimate');
      toast(t('erased'));
    });

    applyLanguage();
    setTab(state.tab || 'estimate');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
