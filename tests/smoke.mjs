// Headless-Chrome smoke test for Tax Return BD.
// Drives the Playwright-cached headless_shell over CDP with Node's built-in
// WebSocket (no npm deps). Run from the project root:
//   node tests/smoke.mjs [1280|390]
// Exits 0 only if every check passes.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = path.join(process.env.HOME, '.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell');
const PORT = 9235;
const WIDTH = parseInt(process.argv[2] || '1280', 10);
const HEIGHT = WIDTH <= 480 ? 844 : 800;
const URL = 'file://' + path.join(ROOT, 'index.html');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeout = 15000, label = 'condition') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await fn()) return true; } catch { /* retry */ }
    await sleep(150);
  }
  throw new Error('timeout waiting for ' + label);
}

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--remote-debugging-port=' + PORT,
  '--window-size=' + WIDTH + ',' + HEIGHT,
  'about:blank',
], { stdio: 'ignore' });

let ws;
let dialogText = 'DELETE'; // text the harness supplies to window.prompt
try {
  let targets = null;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      targets = await res.json();
      break;
    } catch { await sleep(250); }
  }
  if (!targets) throw new Error('DevTools endpoint never came up');

  const pageTarget = targets.find((t) => t.type === 'page');
  ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0;
  const pending = new Map();
  const consoleErrors = [];
  const failedReqs = [];
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    }
    if (msg.method === 'Network.loadingFailed') {
      failedReqs.push(msg.params.errorText);
    }
    if (msg.method === 'Page.javascriptDialogOpening') {
      // Auto-answer window.prompt with the harness-supplied word.
      send('Page.handleJavaScriptDialog', { accept: true, promptText: dialogText });
    }
  };
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error('page JS error: ' + JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  };
  const setVal = async (elId, value) => {
    await evalJs(`document.getElementById("${elId}").value = ${JSON.stringify(value)}`);
    await evalJs(`document.getElementById("${elId}").dispatchEvent(new Event("input", { bubbles: true }))`);
  };
  const setSel = async (elId, value) => {
    await evalJs(`document.getElementById("${elId}").value = ${JSON.stringify(value)}`);
    await evalJs(`document.getElementById("${elId}").dispatchEvent(new Event("change", { bubbles: true }))`);
  };
  const clickTab = async (tab) => {
    await evalJs(`document.querySelector('[data-tab="${tab}"]').click()`);
    await sleep(300);
  };
  const getStore = () => evalJs('JSON.parse(localStorage.getItem("taxReturnBD.v1") || "{}")');

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: WIDTH <= 480 });
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'page load');
  await sleep(500);
  await evalJs('localStorage.clear()');
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'reload');
  await sleep(500);

  console.log(`smoke @ ${WIDTH}x${HEIGHT}: ${URL}`);
  check('page title', (await evalJs('document.title')).includes('Tax Return BD'));
  check('app heading rendered', (await evalJs('document.querySelector("h1").textContent')).includes('Tax Return BD'));
  check('tagline EN', (await evalJs('document.querySelector(".tagline").textContent')).includes('Assessment Year 2026'));
  check('5 tabs', (await evalJs('document.querySelectorAll(".tab-btn").length')) === 5);
  check('4 dashboard stats', (await evalJs('document.querySelectorAll(".stat").length')) === 4);
  check('days-left stat = 34', (await evalJs('document.getElementById("stat-days").textContent')) === '34');
  check('window stat = W2', (await evalJs('document.getElementById("stat-window").textContent')) === 'W2');
  check('checklist stat 0/12', (await evalJs('document.getElementById("stat-checklist").textContent')) === '0/12');
  check('no console errors on load', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no failed requests on load', failedReqs.length === 0, failedReqs.join(' | '));

  // ---- Estimate: empty state + validation ----
  check('empty result state', (await evalJs('document.getElementById("est-result").textContent')).includes('Fill in the form'));
  await setVal('in-income', '-1');
  await evalJs('document.getElementById("calc-btn").click()');
  await sleep(300);
  check('income -1 shows error', (await evalJs('document.getElementById("err-income").textContent')).length > 0);
  check('no result after failed calc', (await evalJs('document.getElementById("est-result").textContent')).includes('Fill in the form'));

  // ---- Estimate: 675,000 general, no investment, no payment -> 30,000 due ----
  await setVal('in-income', '675000');
  await setSel('in-category', 'general');
  await setVal('in-investment', '0');
  await setSel('in-taxpayer', 'existing');
  await setVal('in-filing-date', '2026-11-27');
  await setVal('in-paid', '0');
  await evalJs('document.getElementById("calc-btn").click()');
  await sleep(400);
  check('gross tax 30,000 shown', (await evalJs('document.getElementById("est-result").textContent')).includes('৳30,000'));
  check('payable 30,000 shown', (await evalJs('document.getElementById("est-result").textContent')).includes('৳30,000'));
  check('balance due label', (await evalJs('document.getElementById("est-result").textContent')).includes('Balance due'));
  check('slab breakdown has 1 row', (await evalJs('document.querySelectorAll(".slab-table tr").length')) === 2); // header + 1
  check('result persisted', (await getStore()).lastResult && (await getStore()).lastResult.payable === 30000);

  // ---- Estimate: rebate + payment -> 9,750 payable, 250 refund ----
  await setVal('in-investment', '150000');
  await setVal('in-paid', '10000');
  await evalJs('document.getElementById("calc-btn").click()');
  await sleep(400);
  check('payable 9,750 after rebate', (await evalJs('document.getElementById("est-result").textContent')).includes('৳9,750'));
  check('refund label shown', (await evalJs('document.getElementById("est-result").textContent')).includes('Refund due to you'));

  // ---- Estimate: window 1 rebate -> 85,500 ----
  await setVal('in-income', '1075000');
  await setVal('in-investment', '0');
  await setVal('in-paid', '0');
  await setVal('in-filing-date', '2026-08-15');
  await evalJs('document.getElementById("calc-btn").click()');
  await sleep(400);
  check('w1 filing: payable 85,500', (await evalJs('document.getElementById("est-result").textContent')).includes('৳85,500'));
  await setVal('in-filing-date', '2026-11-27');

  // ---- Deadlines tab ----
  await clickTab('deadlines');
  check('5 deadline rows (4 windows + delayed)', (await evalJs('document.querySelectorAll(".dl-table tr").length')) === 6); // header + 5
  check('current window row highlighted', (await evalJs('document.querySelectorAll(".dl-table tr.current").length')) === 1);
  check('w2 row shows 34 days left', (await evalJs('document.querySelector(".dl-table tr.current").textContent')).includes('34'));
  check('w1 effect text present', (await evalJs('document.getElementById("panel-deadlines").textContent')).includes('5% rebate'));

  // ---- Checklist tab ----
  await clickTab('checklist');
  check('12 checklist items', (await evalJs('document.querySelectorAll(".check-item").length')) === 12);
  check('3 checklist groups', (await evalJs('document.querySelectorAll("#cl-list h3").length')) === 3);
  await evalJs('document.querySelector(".check-item input").click()');
  await sleep(300);
  check('progress 1/12 after one tick', (await evalJs('document.getElementById("cl-progress-text").textContent')).includes('1/12'));
  check('checklist stat updates to 1/12', (await evalJs('document.getElementById("stat-checklist").textContent')) === '1/12');
  check('tick persists in storage', (await getStore()).checklist && Object.values((await getStore()).checklist).filter(Boolean).length === 1);

  // ---- Challans tab ----
  await clickTab('challans');
  check('challans empty state', (await evalJs('document.getElementById("ch-list").textContent')).includes('No payments logged yet.'));
  await setVal('ch-no', 'CH-2026-114');
  await setVal('ch-date', '2026-11-20');
  await setVal('ch-amount', '0');
  await evalJs('document.getElementById("ch-add-btn").click()');
  await sleep(300);
  check('amount 0 shows challan error', (await evalJs('document.getElementById("err-ch-amount").textContent')).length > 0);
  await setVal('ch-amount', '5000');
  await evalJs('document.getElementById("ch-add-btn").click()');
  await sleep(300);
  check('challan card appears', (await evalJs('document.getElementById("ch-list").textContent')).includes('CH-2026-114'));
  check('challan total 5,000', (await evalJs('document.getElementById("ch-total").textContent')).includes('৳5,000'));
  check('challan stored', (await getStore()).challans.length === 1);
  check('dashboard challan stat 5,000', (await evalJs('document.getElementById("stat-challan").textContent')).includes('৳5,000'));

  // ---- Use challan total in estimate ----
  await clickTab('estimate');
  await evalJs('document.getElementById("use-challan-btn").click()');
  await sleep(300);
  check('use-challan copies 5000 into paid', (await evalJs('document.getElementById("in-paid").value')) === '5000');

  // ---- Guide tab ----
  await clickTab('guide');
  check('7 guide steps', (await evalJs('document.querySelectorAll("#g-steps li").length')) === 7);
  check('portal link is etaxnbr.gov.bd', (await evalJs('document.querySelector("#panel-guide a").href')) === 'https://etaxnbr.gov.bd/');
  check('hotline shown', (await evalJs('document.getElementById("panel-guide").textContent')).includes('09643-717171'));

  // ---- Export / import ----
  await evalJs('document.getElementById("export-btn").click()');
  await sleep(300);
  check('export toast shown', (await evalJs('document.getElementById("toast").textContent')).includes('exported'));
  await evalJs(`(() => {
    const f = new File([JSON.stringify({ app: 'wrong' })], 'bad.json', { type: 'application/json' });
    const dt = new DataTransfer(); dt.items.add(f);
    const input = document.getElementById('import-file');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(500);
  check('bad import rejected, challan kept', (await getStore()).challans.length === 1);
  await evalJs(`(() => {
    const payload = { app: 'tax-return-bd', version: 1, data: {
      lang: 'en', tab: 'estimate',
      estimate: { income: '', category: 'general', investment: '', taxpayerType: 'existing', filingDate: '2026-11-27', paid: '' },
      lastResult: null, checklist: {}, challans: [{ challanNo: 'IMP-1', date: '2026-11-10', amount: 7000, bank: 'Janata Bank', type: 'return' }]
    }};
    const f = new File([JSON.stringify(payload)], 'good.json', { type: 'application/json' });
    const dt = new DataTransfer(); dt.items.add(f);
    const input = document.getElementById('import-file');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(500);
  check('good import replaces challans', (await getStore()).challans.length === 1 && (await getStore()).challans[0].challanNo === 'IMP-1');

  // ---- Reload persistence ----
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'reload 2');
  await sleep(500);
  check('imported challan survives reload', (await getStore()).challans.length === 1);
  await clickTab('challans');
  check('challan total 7,000 after reload', (await evalJs('document.getElementById("ch-total").textContent')).includes('৳7,000'));

  // ---- Language toggle ----
  await evalJs('document.getElementById("lang-btn").click()');
  await sleep(400);
  check('BN tagline after toggle', (await evalJs('document.querySelector(".tagline").textContent')).includes('করবর্ষ'));
  check('BN tab label', (await evalJs('document.querySelector(\'[data-tab="estimate"]\').textContent')) === 'হিসাব');
  check('BN days stat uses Bengali digits', (await evalJs('document.getElementById("stat-days").textContent')) === '৩৪');
  check('language persisted', (await getStore()).lang === 'bn');
  await evalJs('document.getElementById("lang-btn").click()');
  await sleep(400);
  check('back to EN tagline', (await evalJs('document.querySelector(".tagline").textContent')).includes('Assessment Year 2026'));

  // ---- Erase (window.prompt via CDP dialog handler) ----
  dialogText = 'nope';
  await evalJs('document.getElementById("erase-btn").click()');
  await sleep(400);
  check('wrong erase word keeps data', (await getStore()).challans.length === 1);
  dialogText = 'DELETE';
  await evalJs('document.getElementById("erase-btn").click()');
  await sleep(400);
  check('DELETE erases challans', (await getStore()).challans.length === 0);
  check('DELETE resets lang to en', (await getStore()).lang === 'en');
  const storeAfterErase = await getStore();
  check('DELETE clears checklist', Object.keys(storeAfterErase.checklist || {}).filter((k) => storeAfterErase.checklist[k]).length === 0);

  // ---- Layout / errors ----
  const overflow = await evalJs('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  check('no horizontal overflow', overflow === 0, 'overflow=' + overflow);
  check('no console errors during whole run', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no failed requests during whole run', failedReqs.length === 0, failedReqs.join(' | '));

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ROOT, 'tests', `smoke-${WIDTH}.png`), Buffer.from(shot.result.data, 'base64'));
  console.log(`screenshot saved: tests/smoke-${WIDTH}.png`);
} catch (e) {
  console.log('  FAIL smoke harness error :: ' + (e && e.message ? e.message : e));
  fail++;
} finally {
  try { if (ws) ws.close(); } catch { /* ignore */ }
  chrome.kill();
}

console.log(`\nsmoke @ ${WIDTH}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
