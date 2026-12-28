// Run: python3 -m http.server 8911 (repo root) & node tests/online-requests.e2e.js [path]
// Inspection requests (ขอตรวจ / รับนัด / ผ่าน / ไม่ผ่าน, offline queue), cross-document search, safety form.
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.addInitScript(() => { try { window.__qcNoApp = 1; } catch (e) {} });   // these suites drive the classic home
  await ctx.addInitScript(FAKE);
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  page.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  page.on('dialog', d => d.accept());
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (expr, arg) => page.evaluate(expr, arg);
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }

  await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);

  console.log('\n[safety form from the form picker]');
  await page.evaluate(() => window.__qcHome.picker());
  ok(/แบบตรวจความปลอดภัย/.test(await page.textContent('#qh-sheet')), '"สร้างรายงาน" picker lists the safety form');
  await page.click('#qh-sheet [data-form="safety"]'); await page.waitForTimeout(600);
  ok((await page.textContent('.top h1')).trim() === 'แบบตรวจความปลอดภัย', 'form header reads "แบบตรวจความปลอดภัย"');
  const chks = await S(() => [...document.querySelectorAll('textarea[aria-label="รายการตรวจ"]')].map(t => t.value));
  ok(chks.length >= 15 && chks.some(c => /ค้ำยันทแยง/.test(c)) && chks.some(c => /ช่องเปิดพื้น/.test(c)) && chks.some(c => /ประชุมก่อนเริ่มงาน/.test(c)), 'checklist pre-filled: scaffold, guardrail/openings, toolbox talk (' + chks.length + ')');
  const cats = await S(() => [...document.querySelector('.item select').options].map(o => o.value));
  ok(cats.includes('นั่งร้าน') && cats.includes('ราวกันตก / ช่องเปิด') && !cats.includes('คอนกรีต'), 'category list is the safety one, not QC');
  await page.fill('#m-project', 'Tower A'); await page.fill('#m-docno', 'SF-001');
  const r0 = page.locator('.item').nth(0);
  await r0.locator('textarea[aria-label="ตำแหน่ง"]').fill('นั่งร้านด้านทิศเหนือ ชั้น 3');
  await r0.locator('button[data-k="bad"]').first().click();
  ok(await until(() => Object.values(window.__fake.S.insp).some(h => h.docno === 'SF-001' && h.meta.form === 'safety'), undefined, 12000), 'safety document synced with its form marker');
  await S(() => window.__qcHome.go('home')); await page.waitForTimeout(300);
  await page.evaluate(() => window.__qcHome.picker()); await page.click('#qh-sheet [data-form="qc-inspection"]'); await page.waitForTimeout(600);
  ok((await page.textContent('.top h1')).trim() === 'แบบฟอร์มตรวจงานก่อสร้าง', 'switching back gives the QC form');
  await page.fill('#m-docno', 'QC-100');
  const q0 = page.locator('.item').nth(0);
  await q0.locator('textarea[aria-label="ตำแหน่ง"]').fill('คาน B2 ชั้น 3');
  await q0.locator('textarea[aria-label="รายการตรวจ"]').fill('ระยะหุ้มเหล็ก');
  await q0.locator('select').first().selectOption('เหล็กเสริม');
  await q0.locator('button[data-k="bad"]').first().click();
  const q1 = page.locator('.item').nth(1);
  await q1.locator('textarea[aria-label="ตำแหน่ง"]').fill('เสา C1 ชั้น 2');
  await q1.locator('select').first().selectOption('เหล็กเสริม');
  await q1.locator('button[data-k="ok"]').first().click();
  ok(await until(() => Object.values(window.__fake.S.insp).some(h => h.docno === 'QC-100'), undefined, 12000), 'QC document synced');

  console.log('\n[inspection request: foreman asks, PM inspects]');
  const doc = await S(() => window.__qcForm.cur());
  await ctx.setOffline(true); await page.waitForTimeout(200);
  await S((d) => window.__qcOnline.requestCreate({ title: 'ตรวจเหล็กเสริม คาน-พื้น', loc: 'ชั้น 3 โซน A', inspector: window.__fake.OTHER, hold: true, next: 'เทคอนกรีตพื้นชั้น 3', doc: d, at: new Date(Date.now() + 86400000).toISOString() }), doc);
  ok(await S(() => { const r = window.__qcOnline.requests()[0]; return r && r.title === 'ตรวจเหล็กเสริม คาน-พื้น' && !!r.pend; }), 'request shows at once, marked as waiting to send while offline');
  ok(await S(() => !Object.keys(window.__fake.S.reqs || {}).length), 'nothing sent while offline');
  await ctx.setOffline(false);
  ok(await until((d) => { const r = Object.values(window.__fake.S.reqs || {})[0]; return r && r.inspector_id === window.__fake.OTHER && r.hold === true && r.next_step === 'เทคอนกรีตพื้นชั้น 3' && r.inspection_id === d; }, doc, 12000), 'sent when back online, with the inspector, the hold point, the next step and the report');
  await S(() => { const r = Object.values(window.__fake.S.reqs)[0]; r.status = 'failed'; r.result_note = 'ระยะหุ้มไม่พอ 2 จุด'; window.__fake.fire(); });
  ok(await until(() => window.__qcOnline.requests().some(r => r.status === 'failed' && /ระยะหุ้มไม่พอ/.test(r.result_note))), 'result pulled in: failed, with the reason');
  await S(() => { const o = window.__qcOnline.requests()[0]; return window.__qcOnline.requestCreate({ title: o.title, loc: o.loc, inspector: o.inspector_id, hold: o.hold, next: o.next_step, replaces: o.id, at: new Date(Date.now() + 86400000).toISOString() }); });
  ok(await until(() => Object.keys(window.__fake.S.reqs).length === 2, undefined, 8000), 'second request sent');

  console.log('\n[I am the inspector]');
  await S(() => { window.__fake.addRequest({ id: 'req_x1', project_id: 'p1', title: 'ตรวจแบบหล่อเสา', loc: 'ชั้น 4', inspector_id: window.__fake.ME, requested_by: window.__fake.OTHER, scheduled_at: new Date(Date.now() + 3600000).toISOString(), next_step: 'เทเสาชั้น 4' }); window.__fake.fire(); });
  ok(await until(() => window.__qcOnline.requests().some(r => r.id === 'req_x1')), 'request for me pulled');
  await S(() => window.__qcOnline.requestAnswer('req_x1', 'accept'));
  ok(await until(() => window.__fake.S.reqs.req_x1.status === 'accepted', undefined, 8000), 'accept reaches the server');
  await S(() => window.__qcOnline.requestAnswer('req_x1', 'pass', 'ผ่าน ดิ่งได้ตามเกณฑ์'));
  ok(await until(() => window.__fake.S.reqs.req_x1.status === 'passed' && window.__fake.S.reqs.req_x1.result_note === 'ผ่าน ดิ่งได้ตามเกณฑ์', undefined, 8000), 'pass with note recorded');
  ok(await until(() => window.__qcOnline.requests().some(r => r.id === 'req_x1' && r.status === 'passed' && !r.pend)), 'shown as passed here too');

  console.log('\n[reload: nothing re-sent]');
  const n0 = await S(() => window.__fake.S.calls.length);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500);
  const w = await S((n) => window.__fake.S.calls.slice(n).filter(c => /insert|update|recheck|upload|answer|Request/.test(c)), n0);
  ok(w.length === 0, 'no redundant writes ' + JSON.stringify(w));
  ok(await S(() => window.__qcOnline.requests().length === 3), 'requests available after reload');

  console.log('\n--- page errors ---'); console.log(errs.length ? errs.join('\n') : '(none)');
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
