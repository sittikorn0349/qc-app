// Run: python3 -m http.server 8911 (repo root) & npm i playwright; node tests/carry.e2e.js [path] [offline]
// Phase 1 (migration 007): the same defect continues into the follow-up report (round, who fixes, due date),
// the earlier item stops counting as open, the person who fixed an item cannot close it, dates are Thai dates.
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const OFFLINE = process.argv[3] === 'offline';

(async () => {
  const browser = await chromium.launch();
  /* a phone whose clock is set to another zone: dates must still be Thai dates */
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, timezoneId: 'America/Los_Angeles' });
  await ctx.addInitScript(() => { try { localStorage.setItem('qa-shell', 'off'); } catch (e) {} });
  if (!OFFLINE) await ctx.addInitScript(FAKE);
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  page.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (expr, arg) => page.evaluate(expr, arg);
  async function until(fn, arg, ms = 10000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const bkk = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
  const yest = new Date(Date.now() - 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });

  await page.goto(BASE + 'index.html' + (OFFLINE ? '' : '?mode=online'), { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  console.log('\n[Thai date on a phone set to another time zone]');
  ok(await S(() => window.QCU && window.QCU.today()) === bkk, 'QCU.today() is the Bangkok date ' + bkk);

  console.log('\n[a report with one defect]');
  await page.click('button.qh-tile.primary'); await page.click('#qh-sheet [data-form="qc-inspection"]'); await page.waitForTimeout(600);
  await page.fill('#m-project', 'Tower A'); await page.fill('#m-docno', 'QC-CR-001');
  const r0 = page.locator('.item').nth(0);
  await r0.locator('textarea[aria-label="ตำแหน่ง"]').fill('เสา C-3');
  await r0.locator('textarea[aria-label="รายการตรวจ"]').fill('ระยะหุ้มเหล็ก');
  await r0.locator('button[data-k="fix"]').first().click();
  if (!OFFLINE) {
    await r0.locator('select[aria-label^="มอบหมายรายการที่ 1"]').selectOption({ label: 'เฮดแมน สมศักดิ์ (เฮดแมน)' });
    await r0.locator('input[aria-label^="กำหนดแก้เสร็จรายการที่ 1"]').fill(yest);
    await r0.locator('input[aria-label^="กำหนดแก้เสร็จรายการที่ 1"]').dispatchEvent('change');
    ok(await until(() => Object.values(window.__fake.S.items).some(i => i.loc === 'เสา C-3' && i.status === 'assigned')), 'item reaches the server assigned');
  }
  await page.waitForTimeout(800);
  const oldId = await S(() => window.__qcDocs().find(d => d.data.meta && d.data.meta.docno === 'QC-CR-001').id);
  ok(!!oldId, 'report saved: ' + oldId);

  console.log('\n[follow-up carries the same defect]');
  ok(await S(() => window.__qcActions.followUp()), 'follow-up report created');
  await page.waitForTimeout(1200);
  const docs = await S(() => window.__qcDocs().map(d => ({ id: d.id, items: d.data.items, remarks: d.data.remarks })));
  const old = docs.find(d => d.id === oldId), nw = docs.find(d => d.id !== oldId && /QC-CR-001/.test(d.remarks || ''));
  ok(!!nw, 'new report exists');
  const oi = old && old.items.find(i => i.loc === 'เสา C-3'), ni = nw && nw.items.find(i => i.loc === 'เสา C-3');
  ok(ni && +ni.rnd === 2, 'new item is round 2');
  ok(ni && ni.cfrom === oldId + '.' + oi.id, 'new item points back to the earlier item');
  ok(oi && oi.cto === nw.id + '.' + ni.id, 'earlier item points to the new one: ' + (oi && oi.cto));
  ok(ni && ni.res === 'fix', 'result carried (still needs fixing)');
  if (!OFFLINE) {
    ok(ni && ni.asg === await S(() => window.__fake.HM) && ni.due === yest, 'who fixes and the due date carried');
    ok(await until((a) => { const S = window.__fake.S, o = S.items[a.o], n = S.items[a.n]; return o && n && o.status === 'carried' && o.carried_to === a.n && n.round === 2 && n.defect_id === a.o && n.carried_from === a.o; },
      { o: oldId + '.' + oi.id, n: nw.id + '.' + ni.id }), 'server: earlier item carried, new item round 2 with the same defect id');
  }
  ok(await S(() => /รอบที่ 2/.test(document.querySelector('.item').textContent)), 'new item shows "รอบที่ 2"');

  console.log('\n[the earlier report]');
  ok(await S((id) => window.__qcActions.openRecord(id), oldId), 'earlier report opens');
  await page.waitForTimeout(600);
  ok(await S(() => /ตามต่อในฉบับใหม่/.test(document.querySelector('.item').textContent)), 'earlier item says it continues in the new report');
  ok(await S(() => !document.querySelector('.item [data-k][aria-label*="ตรวจซ้ำ"], .item .rres button')), 'no recheck buttons on the carried item');
  if (!OFFLINE) {
    await page.click('.qo-tb'); await page.waitForTimeout(300);
    await page.click('.qo-tab:has-text("เลยกำหนด")');
    const txt = await page.textContent('.qo-tasks');
    ok((txt.match(/ระยะหุ้มเหล็ก/g) || []).length === 1, 'the defect is counted once in "เลยกำหนด", not twice');
    await page.click('.qo-tasks button:has-text("ปิด")');
  }
  ok(await S(() => { const b = [...document.querySelectorAll('.item button')].find(x => /ไปที่ฉบับใหม่|เปิดฉบับใหม่/.test(x.textContent)); if (b) b.click(); return !!b; }), 'button opens the new report');
  await page.waitForTimeout(600);
  ok(await S(() => /รอบที่ 2/.test(document.querySelector('.item').textContent)), 'back on the new report');

  if (!OFFLINE) {
    console.log('\n[the person who fixed an item cannot close it]');
    await S(() => { window.__fake.addShared('ipm3', 'PM-030', window.__fake.ME); window.__fake.fixedBy('ipm3.x1', 'แก้แล้ว'); window.__fake.fire(); });
    ok(await until(async () => { await window.__qcForm.openDoc('ipm3', 'x1'); return window.__qcForm.viewing() && [...document.querySelectorAll('.item textarea')].some(t => t.value === 'คาน B1'); }, null, 15000), 'shared report opens');
    await page.waitForTimeout(800);
    const t = await S(() => document.querySelector('.item').textContent);
    ok(/ปิดงานเองไม่ได้/.test(t), 'fixer sees why they cannot recheck');
    const q = await S(() => window.__qcOnline.recheck('ipm3', 'x1', 'ok', '', []).then(() => 'queued', e => e.message));
    ok(/ปิดงานเองไม่ได้/.test(q), 'queue refuses the fixer\'s own recheck: ' + q);
    await S(() => { window.__fake.S.noAssign = true; });
    const a = await S(() => Promise.resolve(window.__qcOnline.assign('ipm3', 'x1', window.__fake.OTHER, '')).then(() => 'queued', e => e.message));
    ok(a === 'queued', 'assign is queued');
    ok(await until(() => /มอบหมายงานไม่สำเร็จ: ยศของคุณไม่มีสิทธิ์มอบหมายงาน/.test(document.body.textContent)), 'server refusal shown in plain Thai');
  }

  if (!OFFLINE) {
    console.log('\n[a project made in the new screens is visible to the person who made it]');
    const np = await S(() => window.__qcWS.createProject('โครงการใหม่ทดสอบ', '').then(r => ({ id: r.id, listed: window.__qcWS.projects().some(p => p.id === r.id) })));
    ok(np.listed, 'creator is the PM and the project is listed');
  }
  ok(!errs.length, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
