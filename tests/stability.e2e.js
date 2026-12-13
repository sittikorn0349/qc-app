// Run: python3 -m http.server 8911 (repo root) & node tests/stability.e2e.js [path]
// Stability for site use: the app opens with no signal after the first visit (service worker), a project with many
// reports stays quick, and a long session of moving around does not leak memory, DOM nodes or listeners.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(250));
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);
  await hash('#/newproject');
  await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'bldg');
  await page.fill('input[aria-label="ชื่อโครงการ"]', 'อาคารทดสอบความเสถียร'); await page.fill('input[aria-label="จำนวนชั้น"]', '8');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(2500);

  console.log('\n[many reports: 60 reports × 30 items in one project]');
  const t0 = Date.now();
  await S(async () => {
    const zones = ['ฐานราก', 'ชั้น 1', 'ชั้น 2', 'ชั้น 3', 'ชั้น 4', 'ชั้น 5', 'ชั้น 6', 'ชั้น 7', 'ชั้น 8', 'หลังคา'], cats = QCU.WORK.cats, today = new Date();
    for (let r = 0; r < 60; r++) {
      const items = []; for (let k = 0; k < 30; k++) { const due = new Date(today); due.setDate(due.getDate() + (k % 7) - 3);
        items.push({ id: 'it' + r + '_' + k, loc: zones[(r + k) % zones.length] + ' · จุด ' + k, chk: 'รายการตรวจ ' + k, cat: cats[k % cats.length], res: ['ok', 'fix', 'bad', 'ok'][k % 4], note: '', before: [], after: [], due: due.toISOString().slice(0, 10), rres: k % 8 === 1 ? 'ok' : '' }); }
      await window.__qcCommit({ docs: [{ id: 'stab' + r, data: { v: 1, meta: { project: 'อาคารทดสอบความเสถียร', docno: 'ST-' + String(r).padStart(3, '0'), date: today.toISOString().slice(0, 10), work: 'ทดสอบ' }, items, savedAt: new Date().toISOString() } }] });
    }
  }).catch(e => errs.push('seed: ' + e.message));
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  const nItems = await S(() => (window.__qcApp.sig(), window.__qcApp.model().items.length));
  ok(nItems >= 1500, nItems + ' report items loaded (seeding + reload ' + (Date.now() - t0) + ' ms)');
  const timings = {};
  for (const h of ['#/overview', '#/matrix', '#/tasks/all', '#/plan', '#/']) {
    const t = Date.now(); await S(x => { location.hash = x }, h);
    await until(() => !document.querySelector('#qa-main .qa-empty') || !/กำลังโหลด/.test(document.querySelector('#qa-main').innerText), null, 8000);
    await page.waitForTimeout(100); timings[h] = Date.now() - t;
  }
  ok(Object.values(timings).every(v => v < 3000), 'each main page draws in under 3 s with 1,800 items: ' + Object.entries(timings).map(([h, v]) => h + ' ' + v + 'ms').join(' · '));
  ok(await S(() => document.querySelectorAll('.qa-mx-c').length > 20) || await hash('#/matrix').then(() => S(() => document.querySelectorAll('.qa-mx-c').length > 20)), 'QC matrix filled from the seeded items');

  console.log('\n[long session: 300 page changes]');
  const snap = () => S(() => ({ nodes: document.getElementsByTagName('*').length, heap: performance.memory ? performance.memory.usedJSHeapSize : 0, sheets: document.querySelectorAll('.qa-sheet').length }));
  const routes = ['#/overview', '#/tasks/all', '#/matrix', '#/me', '#/plan', '#/', '#/tasks/fix', '#/noti', '#/plan/3w', '#/overview'];
  for (let i = 0; i < 30; i++) await hash(routes[i % routes.length]);
  await S(() => { if (window.gc) window.gc(); }); const a = await snap();
  for (let i = 0; i < 270; i++) { await S(x => { location.hash = x }, routes[i % routes.length]); if (i % 10 === 0) await page.waitForTimeout(120); }
  await page.waitForTimeout(800); await hash('#/overview'); await page.waitForTimeout(500);
  const b = await snap();
  ok(b.nodes < a.nodes * 1.5 + 500, 'DOM nodes stay level (' + a.nodes + ' → ' + b.nodes + ')');
  ok(!a.heap || b.heap < a.heap * 2 + 20e6, 'memory stays level (' + Math.round(a.heap / 1e6) + ' → ' + Math.round(b.heap / 1e6) + ' MB)');
  ok(b.sheets === 0, 'no sheets left open behind the pages');

  console.log('\n[no signal: the app opens from the phone after the first visit]');
  const swOk = await until(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, 10000);
  ok(swOk, 'service worker in control after the first visit');
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await page.waitForTimeout(3000);
  ok(await until(() => !!window.__qcApp && (window.__qcApp.sig(), window.__qcApp.model().items.length) > 1000, null, 10000), 'offline reload: app and all reports open');
  await hash('#/matrix'); await page.waitForTimeout(600);
  ok(await S(() => document.querySelectorAll('.qa-mx-c').length > 20), 'offline: QC matrix still works');
  await hash('#/new'); await page.waitForTimeout(1500);
  if (await S(() => !!document.querySelector('#qh-sheet button[data-form]'))) { await page.click('#qh-sheet button[data-form="qc-inspection"]'); await page.waitForTimeout(1000); }
  ok(await until(() => window.__qcHome.view() === 'form'), 'offline: a new report opens');
  await ctx.setOffline(false);

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
