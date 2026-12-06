// Run: python3 -m http.server 8911 (repo root) & npm i playwright; node tests/sign-measure.e2e.js [path]
// Review 11.1 (licence in the signature block, filled from the settings) and 11.2 (measured value + spec → result).
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('qa-shell', 'off'); } catch (e) {} });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (f, a) => page.evaluate(f, a);
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  /* settings: name + licence */
  await S(() => window.__qcHome.settings()); await page.waitForTimeout(300);
  await page.fill('#qs-name', 'สมชาย ใจดี');
  await page.selectOption('#qs-lt', 'สามัญวิศวกร');
  await page.fill('#qs-lic', 'สย.12345');
  await page.click('#qh-sheet button:has-text("บันทึกการตั้งค่า")');
  ok(await S(() => localStorage.getItem('qc-lic') === 'สย.12345' && localStorage.getItem('qc-lic-type') === 'สามัญวิศวกร'), 'licence saved in settings');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  /* a new report: inspector box filled, others left alone */
  await page.click('#qh-t-new'); await page.click('#qh-sheet [data-form="qc-inspection"]'); await page.waitForTimeout(500);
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

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
