// Run: python3 -m http.server 8911 (repo root) & node tests/sign-page.e2e.js [path]
// Item 22: sign.html — signing one report through a one-time link, no account. Server calls are mocked here
// (the RPCs themselves are covered by the PGlite tests in supabase/tests/rls.test.mjs).
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const T = 'a'.repeat(64);
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  let state = 'open', sent = null;
  await page.route('**/rest/v1/rpc/sign_request_info*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ summary: { docno: 'QC-123', work: 'โครงสร้างชั้น 3', date: '2026-12-07', ok: 5, fix: 2, bad: 1, role: 'ผู้รับเหมา', failed: [['ชั้น 3 · เสา C-3', 'ระยะหุ้มคอนกรีต', 'ลูกปูนหลุด', 'fix']] }, signer_role: 'contractor', signer_hint: 'บริษัท ก', project: 'อาคาร A', valid: state === 'open', signed: state === 'signed' }]) }));
  await page.route('**/rest/v1/rpc/submit_signature*', r => { sent = JSON.parse(r.request().postData() || '{}'); state = 'signed'; r.fulfill({ status: 200, contentType: 'application/json', body: 'true' }); });
  await page.goto(BASE + 'sign.html?t=' + T, { waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  const tx = await page.evaluate(() => document.body.innerText);
  ok(/รายงานตรวจงาน QC-123/.test(tx) && /อาคาร A/.test(tx) && /ระยะหุ้มคอนกรีต/.test(tx), 'shows the summary the owner shared');
  ok(/ลงนามในฐานะ ผู้รับเหมา/.test(tx) && await page.inputValue('#nm') === 'บริษัท ก', 'role and the name hint');
  ok(await page.isDisabled('button.pri'), 'cannot confirm before signing');
  const b = await page.locator('canvas').boundingBox();
  await page.mouse.move(b.x + 40, b.y + 60); await page.mouse.down(); await page.mouse.move(b.x + 220, b.y + 140, { steps: 8 }); await page.mouse.up();
  await page.fill('#nm', 'นายสมศักดิ์ ผู้รับเหมา'); await page.click('button.pri'); await page.waitForTimeout(500);
  ok(sent && sent.t === T && sent.name === 'นายสมศักดิ์ ผู้รับเหมา' && /^data:image\/png;base64,/.test(sent.img), 'sends name + PNG signature with the token');
  ok(/ลงนามแล้ว ขอบคุณครับ/.test(await page.evaluate(() => document.body.innerText)), 'thanks the signer');
  await page.goto(BASE + 'sign.html?t=' + T, { waitUntil: 'networkidle' }); await page.waitForTimeout(400);
  ok(/รายงานนี้ได้รับลายเซ็นทางลิงก์นี้แล้ว/.test(await page.evaluate(() => document.body.innerText)) && !(await page.$('canvas')), 'reopening a used link cannot sign again');
  state = 'expired'; await page.goto(BASE + 'sign.html?t=' + T, { waitUntil: 'networkidle' }); await page.waitForTimeout(400);
  ok(/หมดอายุ/.test(await page.evaluate(() => document.body.innerText)), 'expired link says so');
  await page.goto(BASE + 'sign.html?t=xyz', { waitUntil: 'networkidle' });
  ok(/ลิงก์ไม่ถูกต้อง/.test(await page.evaluate(() => document.body.innerText)), 'malformed link refused without calling the server');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`); await browser.close(); process.exit(fail ? 1 : 0);
})();
