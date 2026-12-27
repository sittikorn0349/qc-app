// Run: python3 -m http.server 8911 (repo root) & npm i playwright; node tests/library.e2e.js [path]
// Document library (docs: PLAN-DOCS-INSPECTION): search inside items and notes, status filters (several at once),
// date range, one list with other report forms, export of the ticked documents only.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { window.__qcNoApp = 1; } catch (e) {} });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (f, a) => page.evaluate(f, a);
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const yest = await S(() => { const d = new Date(Date.now() - 864e5); return d.toLocaleDateString('sv-SE'); });

  async function makeDoc(docno, date, loc, chk, note, res, safety) {
    await page.evaluate(() => window.__qcHome.picker()); await page.click('#qh-sheet [data-form="' + (safety ? 'safety' : 'qc-inspection') + '"]').catch(() => page.click('#qh-sheet [data-form="qc-inspection"]'));
    await page.waitForTimeout(500);
    await page.fill('#m-project', 'Tower L'); await page.fill('#m-docno', docno); await page.fill('#m-date', date);
    const r = page.locator('.item').nth(0);
    await r.locator('textarea[aria-label="ตำแหน่ง"]').fill(loc);
    await r.locator('textarea[aria-label="รายการตรวจ"]').fill(chk);
    if (note) await r.locator('textarea[aria-label="หมายเหตุ"]').fill(note);
    await r.locator('button[data-k="' + res + '"]').first().click();
    await page.waitForTimeout(900);
    await S(() => window.__qcHome.go('home')); await page.waitForTimeout(300);
  }
  await makeDoc('L-001', '2026-10-05', 'เสา C-1', 'ระยะหุ้มเหล็ก', 'พบรอยร้าวที่โคนเสา', 'fix');
  await makeDoc('L-002', '2026-11-10', 'คาน B-2', 'ระยะเรียงเหล็ก', '', 'ok');
  await makeDoc('L-003', '2026-11-20', 'พื้น S-3', 'ความหนาพื้น', 'ไม้แบบโก่ง', 'bad');
  /* a due date in the past on L-003 */
  await S(async (y) => { const d = window.__qcDocs().find(x => x.data.meta.docno === 'L-003'); await window.__qcActions.openRecord(d.id); }, yest);
  await page.waitForTimeout(500);
  await S(() => window.__qcHome.go('home'));
  await S(async () => { const d = await window.__qcForms.newDoc('pour'); window.__qcForms.close(); d.updatedAt = new Date().toISOString(); await window.__qcForms.putDocs([d]); });

  await S(() => window.__qcActions.openList()); await page.waitForTimeout(700);
  await S(() => { const b = document.querySelector('#lib-tip-ok'); if (b && b.offsetParent) b.click(); });
  const rows = () => S(() => [...document.querySelectorAll('#reclist .rec')].map(r => r.querySelector('.rec-t').textContent));
  await S(() => { const a = [...document.querySelectorAll('#foldlist button, #foldlist [role=button]')].find(b => /ทั้งหมด/.test(b.textContent)); if (a) a.click(); });
  await page.waitForTimeout(400);

  console.log('\n[one list]');
  const all = await rows();
  ok(all.some(t => /L-001/.test(t)) && all.some(t => /ใบขออนุญาตเทคอนกรีต/.test(t)), 'inspections and other report forms in one list: ' + all.length);
  ok(await S(() => [...document.querySelectorAll('#reclist .c-type')].length === document.querySelectorAll('#reclist .rec').length), 'every row says what kind of document it is');

  console.log('\n[search inside items and notes]');
  await page.fill('#q', 'รอยร้าว'); await page.waitForTimeout(400);
  let r = await rows(); ok(r.length === 1 && /L-001/.test(r[0]), 'a word from a note finds its report: ' + r.join(','));
  await page.fill('#q', 'ระยะเรียงเหล็ก'); await page.waitForTimeout(400);
  r = await rows(); ok(r.length === 1 && /L-002/.test(r[0]), 'a checklist item finds its report');
  await page.fill('#q', ''); await page.waitForTimeout(300);

  console.log('\n[status filters and dates]');
  await page.check('#f-pend'); await page.waitForTimeout(300);
  r = await rows(); ok(r.length === 2 && !r.some(t => /L-002|เทคอนกรีต/.test(t)), 'มีรายการค้าง: only reports with open items: ' + r.join(','));
  await page.fill('#f-from', '2026-11-01'); await page.dispatchEvent('#f-from', 'change'); await page.waitForTimeout(300);
  r = await rows(); ok(r.length === 1 && /L-003/.test(r[0]), 'filters combine with the date range');
  await page.fill('#f-from', ''); await page.dispatchEvent('#f-from', 'change');
  await page.uncheck('#f-pend'); await page.waitForTimeout(300);
  await page.fill('#f-to', '2026-10-31'); await page.dispatchEvent('#f-to', 'change'); await page.waitForTimeout(300);
  r = await rows(); ok(r.length === 1 && /L-001/.test(r[0]), 'date range alone');
  await page.fill('#f-to', ''); await page.dispatchEvent('#f-to', 'change'); await page.waitForTimeout(300);

  console.log('\n[export only the ticked documents]');
  await page.click('#sel-mode'); await page.waitForTimeout(300);
  await S(() => { const row = [...document.querySelectorAll('#reclist .rec')].find(x => /L-003/.test(x.textContent)); row.querySelector('.rec-cb').click(); });
  await page.waitForTimeout(300);
  ok(/ที่เลือก/.test(await page.textContent('#exp-csv')), 'export buttons say they use the selection');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), page.click('#exp-csv')]);
  let csv = '';
  if (dl) { const fs = require('fs'); csv = fs.readFileSync(await dl.path(), 'utf8'); }
  ok(csv && /L-003/.test(csv) && !/L-001/.test(csv), 'CSV holds only the ticked report');

  console.log('\n[Excel (.xlsx) export (item 32)]');
  const [dx] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), page.click('#exp-xlsx')]);
  let xb = null; if (dx) xb = require('fs').readFileSync(await dx.path());
  ok(xb && xb[0] === 0x50 && xb[1] === 0x4b && xb.includes(Buffer.from('xl/worksheets/sheet1.xml')), 'Excel export is a real .xlsx workbook (headless names blob downloads “download”)');
  ok(xb && xb.includes(Buffer.from('L-003')) && !xb.includes(Buffer.from('L-001')), 'Excel holds only the ticked report');

  console.log('\n[drawing revisions (item 16)]');
  const dw = await S(() => [window.__qcDwg.of('A-101 Rev.B ชั้น 2'), window.__qcDwg.newer('A-101 Rev.A', ['A-101 Rev.A', 'A-101 Rev.B', 'A-102 Rev.C']), window.__qcDwg.newer('A-101 Rev.B', ['A-101 Rev.A', 'A-101 Rev.B']), window.__qcDwg.newer('S-03', ['S-03', 'S-03 Rev.1']), window.__qcDwg.newer('S-03 Rev.10', ['S-03 Rev.9']), window.__qcDwg.of('review ผนัง')]);
  ok(dw[0] && dw[0].no === 'A101' && dw[0].rev === 'B', 'reads drawing number and revision from the sheet name');
  ok(dw[1] === 'A-101 Rev.B' && dw[2] === '', 'older revision is superseded, the newest is not');
  ok(dw[3] === 'S-03 Rev.1' && dw[4] === '', 'no revision < Rev.1; Rev.10 > Rev.9 (numbers compare as numbers)');
  ok(dw[5] === null, 'ordinary names are not drawing numbers');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
