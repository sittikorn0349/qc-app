// Run: python3 -m http.server 8911 (repo root) & npm i playwright; node tests/sign-measure.e2e.js [path]
// Review 11.1 (licence in the signature block, filled from the settings) and 11.2 (measured value + spec → result).
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { try { window.__qcNoApp = 1; } catch (e) {} });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (f, a) => page.evaluate(f, a);
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  /* settings: name + licence */
  const p2 = await ctx.newPage(); await p2.addInitScript(() => { delete window.__qcNoApp; localStorage.setItem('qa-welcomed', '1'); }); await p2.goto(BASE + 'index.html#/me/set', { waitUntil: 'networkidle' });
  await p2.fill('#st-name', 'สมชาย ใจดี');
  await p2.click('[role=radio]:has-text("สามัญวิศวกร")');
  await p2.fill('#st-lic', 'สย.12345');
  await p2.click('.u2-foot button:has-text("บันทึก"), button.u2-b.pri:has-text("บันทึก")'); await p2.waitForTimeout(400); await p2.close();
  ok(await S(() => localStorage.getItem('qc-lic') === 'สย.12345' && localStorage.getItem('qc-lic-type') === 'สามัญวิศวกร'), 'licence saved in settings');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  /* a new report: inspector box filled, others left alone */
  await page.evaluate(() => window.__qcHome.picker()); await page.click('#qh-sheet [data-form="qc-inspection"]'); await page.waitForTimeout(500);
  await S(() => window.__qcHome.go('form')); await page.waitForTimeout(300);
  ok(await page.inputValue('[data-path="sign.inspector.name"]') === 'สมชาย ใจดี', 'inspector name filled');
  ok(await page.inputValue('[data-path="sign.inspector.lic"]') === 'สย.12345' && await page.inputValue('[data-path="sign.inspector.lt"]') === 'สามัญวิศวกร', 'inspector licence filled');
  ok(await page.inputValue('[data-path="sign.supervisor.lic"]') === '', 'other boxes stay empty');
  await page.selectOption('[data-path="sign.supervisor.lt"]', 'วุฒิวิศวกร');
  await page.fill('[data-path="sign.supervisor.lic"]', 'วย.999');

  /* measurement */
  await page.fill('#m-project', 'Tower M'); await page.fill('#m-docno', 'M-001');
  const r = page.locator('.item').nth(0);
  await r.locator('textarea[aria-label="รายการตรวจ"]').fill('ระยะหุ้มคอนกรีต');
  await r.locator('.meas-add').click();
  const m = page.locator('.item').nth(0).locator('.meas');
  await m.locator('.meas-v').fill('32'); await m.locator('.meas-u').fill('มม.');
  await m.locator('.meas-lo').fill('25'); await m.locator('.meas-hi').fill('40');
  ok(await m.locator('.meas-vd').textContent() === 'อยู่ในเกณฑ์' && await page.locator('.item').nth(0).getAttribute('data-res') === 'ok', 'in spec → ผ่าน');
  await m.locator('.meas-v').fill('20');
  ok(await m.locator('.meas-vd').textContent() === 'นอกเกณฑ์' && await page.locator('.item').nth(0).getAttribute('data-res') === 'bad'
    && await page.locator('.item').nth(0).locator('.irow .seg button[data-k="bad"]').getAttribute('aria-pressed') === 'true', 'out of spec → ไม่ผ่าน (buttons follow)');
  await page.waitForTimeout(1200);

  /* stored, and survives a reload */
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  const d = await S(() => window.__qcDocs().find(x => x.data.meta.docno === 'M-001'));
  ok(d && d.data.items[0].ms && d.data.items[0].ms.v === '20' && d.data.items[0].ms.lo === '25', 'measurement saved with the report');
  ok(d && d.data.sign.supervisor.lic === 'วย.999' && d.data.sign.inspector.lt === 'สามัญวิศวกร', 'licences saved with the report');

  /* PDF sheet shows both */
  await S(id => window.__qcActions.openRecord(id), d.id); await page.waitForTimeout(500);
  await S(() => window.__qcHome.go('form')); await page.waitForTimeout(300);
  await page.click('.js-pdf').catch(() => {}); await page.waitForTimeout(800);
  const sheet = await S(() => (document.querySelector('.sheet') || {}).textContent || '');
  ok(/วัดได้ 20 มม\. \(เกณฑ์ 25–40 มม\.\) · นอกเกณฑ์/.test(sheet), 'PDF: measured value, spec and verdict');
  ok(/สามัญวิศวกร เลขทะเบียน สย\.12345/.test(sheet) && /วุฒิวิศวกร เลขทะเบียน วย\.999/.test(sheet), 'PDF: licence under each name');

  /* item 9: inspector and supervisor signed → content locked, recheck still open; Rev.1 is a new unsigned copy */
  await page.keyboard.press('Escape').catch(() => {}); await S(() => { document.querySelectorAll('#pdfroot,.pv-back,.dlg-back').forEach(n => { if (n.id !== 'pdfroot') n.remove(); }); window.__qcHome.go('form'); }); await page.waitForTimeout(300);
  ok(await S(() => document.getElementById('signlock').hidden), 'not locked before signing');
  const ctr = () => S(() => { const b = document.querySelectorAll('.sign .box')[2]; return { shown: b.offsetParent !== null, img: !!b.querySelector('.line img'), btn: !!b.querySelector('.line button') }; });
  ok(!(await ctr()).shown, 'contractors do not sign: no box for them');
  await S(() => window.__qcForm.applySign('contractor', { name: 'ช่างเก่า', img: 'data:image/png;base64,iVBORw0KGgo=' }));
  const c0 = await ctr(); ok(c0.shown && c0.img && !c0.btn, 'a contractor signature from before is shown, without buttons');
  for (let i = 0; i < 2; i++) {
    await page.locator('.sign .box').nth(i).locator('.line button').first().click(); await page.waitForTimeout(200);
    const b = await page.locator('.sp-back canvas').boundingBox();
    await page.mouse.move(b.x + 40, b.y + 60); await page.mouse.down(); await page.mouse.move(b.x + 160, b.y + 120, { steps: 5 }); await page.mouse.up();
    await page.click('.sp-back button:has-text("บันทึกลายเซ็น")'); await page.waitForTimeout(250);
  }
  ok(await S(() => !document.getElementById('signlock').hidden && document.body.classList.contains('signed')), 'both signed → lock banner shows');
  ok(await S(() => { const t = document.querySelector('#items .item textarea[aria-label="ตำแหน่ง"]'); return t.disabled && getComputedStyle(t).backgroundColor === 'rgb(244, 243, 255)'; }), 'signed fields are disabled and visibly different');
  ok(await S(() => [...document.querySelectorAll('#items .item .irow .seg button')].every(b => b.disabled)), 'results cannot be changed');
  ok(await S(() => document.getElementById('m-docno').disabled), 'header locked');
  ok(await S(() => [...document.querySelectorAll('#items .item .act-re button, #items .item .act-re input, #items .item .act-re textarea')].some(n => !n.disabled)), 'recheck area stays usable');
  await page.click('#btn-rev'); await page.click('#btn-rev'); await page.waitForTimeout(1200);
  ok(await S(() => document.getElementById('m-docno').value === 'M-001 Rev.1' && !document.getElementById('m-docno').disabled), 'Rev.1 opens editable with its own number');
  ok(await S(() => !document.body.classList.contains('signed') && !document.querySelector('.sign .box .line img')), 'Rev.1 starts unsigned'); ok(!(await ctr()).shown, 'and without a contractor box');
  ok(await S(() => /ฉบับแก้ไข Rev\.1/.test(document.getElementById('signlock').textContent)), 'Rev.1 says what it is');
  const orig = await S(() => window.__qcDocs().find(x => x.data.meta.docno === 'M-001'));
  ok(orig && orig.data.meta.revByNo === 1 && orig.data.sign.contractor.img, 'signed original kept with its old contractor signature, pointing to Rev.1');
  ok(await S(() => { const ds = window.__qcDocs(); const a = ds.find(x => x.data.meta.docno === 'M-001'), b = ds.find(x => x.data.meta.docno === 'M-001 Rev.1'); return a && b && !a.data.items.some(i => b.data.items.some(j => j.id === i.id)); }), 'Rev.1 items have their own ids');

  /* item 8: ITP template → measured checks come with unit + reference; the project's criterion is remembered */
  const cover = 'ระยะหุ้มคอนกรีต (ลูกปูน) เพียงพอ';
  const coverRows = () => S(c => [...document.querySelectorAll('#items .item')].filter(a => [...a.querySelectorAll('textarea')].some(t => t.value === c)).map(a => ({ id: a.dataset.id, u: (a.querySelector('.meas-u') || {}).value, s: (a.querySelector('.meas-s') || {}).value, lo: (a.querySelector('.meas-lo') || {}).value, hi: (a.querySelector('.meas-hi') || {}).value })), cover);
  await page.selectOption('#tpl', 'เหล็กเสริม'); await page.waitForTimeout(500);
  let cr = await coverRows();
  ok(cr.length === 1 && cr[0].u === 'มม.' && /วสท\. 1008-38/.test(cr[0].s) && cr[0].lo === '' && cr[0].hi === '', 'ITP check comes with unit and reference, criterion left for the project');
  await page.fill(`#items .item[data-id="${cr[0].id}"] .meas-lo`, '25'); await page.fill(`#items .item[data-id="${cr[0].id}"] .meas-hi`, '40'); await page.waitForTimeout(300);
  await page.selectOption('#tpl', 'เหล็กเสริม'); await page.waitForTimeout(500);
  cr = await coverRows();
  ok(cr.length === 2 && cr[1].lo === '25' && cr[1].hi === '40' && cr[1].u === 'มม.', 'next time the project criterion is filled in by itself');
  await page.fill(`#items .item[data-id="${cr[1].id}"] .meas-v`, '20'); await page.waitForTimeout(300);
  ok(await S(id => document.querySelector(`#items .item[data-id="${id}"]`).dataset.res === 'bad', cr[1].id), 'measured outside the criterion → ไม่ผ่าน');
  await page.waitForTimeout(1200);
  ok(await S(() => { const d = window.__qcDocs().find(x => x.data.meta.docno === 'M-001 Rev.1'); return d && d.data.items.some(i => i.ms && i.ms.v === '20' && i.ms.lo === '25' && /วสท\. 1008-38/.test(i.ms.s || '')); }), 'reference saved with the measurement');

  console.log('\n[delighters in the report form]');
  await S(() => window.__qcActions.newRecord()); await page.waitForTimeout(800);
  const rws = page.locator('#items .item');
  await rws.nth(0).locator('textarea[aria-label="ตำแหน่ง"]').fill('เสา C-1'); await rws.nth(0).locator('textarea[aria-label="รายการตรวจ"]').fill('ระยะเหล็กปลอก');
  await rws.nth(0).locator('button.rep').click(); await page.waitForTimeout(300);
  ok(await S(() => { const its = [...document.querySelectorAll('#items .item')]; return its.length >= 2 && its[1].querySelector('textarea[aria-label="รายการตรวจ"]').value === 'ระยะเหล็กปลอก' && document.activeElement === its[1].querySelector('textarea[aria-label="ตำแหน่ง"]'); }), '“↻ จุดถัดไป” repeats the check and jumps to the location');
  await rws.nth(1).locator('textarea[aria-label="ตำแหน่ง"]').fill('เสา C-2');
  await rws.nth(0).locator('.irow .seg button[data-k="ok"]').click(); await page.waitForTimeout(150);
  ok(await S(() => !document.querySelector('.qc-cele')), 'no celebration while checks are left');
  await rws.nth(1).locator('.irow .seg button[data-k="ok"]').click(); await page.waitForTimeout(200);
  ok(await S(() => { const c = document.querySelector('.qc-cele'); return c && /ผ่านครบทุกรายการ/.test(c.textContent); }), 'every check passed → a short check-mark');
  await page.waitForTimeout(1500);
  ok(await S(() => !!document.querySelector('.qc-saved') || /บันทึกในเครื่องแล้ว/.test(document.getElementById('status').textContent)), 'soft “บันทึกอัตโนมัติแล้ว” reassurance');
  for (const n of [0, 1]) { const ta = rws.nth(n).locator('textarea[aria-label="หมายเหตุ"]'); if (await ta.count()) { await ta.fill('ตรวจตามแบบ S-03 เรียบร้อย'); await ta.evaluate(t => t.blur()); } }
  await S(() => { const h = JSON.parse(localStorage.getItem('qc-note-hist') || '{}'); h['ตรวจตามแบบ S-03 เรียบร้อย'] = Math.max(2, h['ตรวจตามแบบ S-03 เรียบร้อย'] || 0); localStorage.setItem('qc-note-hist', JSON.stringify(h)); });
  await S(() => window.__qcActions.newRecord()); await page.waitForTimeout(800);
  await page.locator('#items .item').nth(0).locator('.irow .seg button[data-k="fix"]').click(); await page.waitForTimeout(300);
  await page.locator('#items .item').nth(0).locator('textarea[aria-label="หมายเหตุ"]').focus(); await page.waitForTimeout(150);
  ok(await S(() => [...document.querySelectorAll('#items .item .qc-chip')].some(c => /ตรวจตามแบบ S-03/.test(c.textContent))), 'notes typed often come back as one-tap chips');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
