// Run: python3 -m http.server 8911 (repo root) & node tests/export.e2e.js [path]
// W11 (work order "bluebeam gap", 23 Dec 2569): ข้อมูลในเครื่อง › "ส่งออกจุดตรวจทั้งโครงการ (Excel)" writes every
// checked item of the open project to one sheet — 15 columns in a fixed order, one row per item, items carried to a
// newer report left out (their newer copy is listed), Thai text kept, file named <project>_จุดตรวจ_<date>.xlsx.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const COLS = ['เลขที่เอกสาร', 'วันที่ตรวจ', 'งาน', 'โซน', 'ตำแหน่ง', 'รายการตรวจ', 'ผล', 'สถานะ', 'ความรุนแรง', 'ผู้รับเหมา', 'กำหนดแก้', 'ผลตรวจซ้ำ', 'วันที่ตรวจซ้ำ', 'ผู้ตรวจ', 'หมายเหตุ', 'รหัสจุด', 'รอบ', 'พบครั้งแรก'];

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const day = k => { const x = new Date(); x.setDate(x.getDate() + k); return x.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);

  /* one project, two reports: passed, to fix (late, critical), failed, rechecked ok, not applicable,
     one item carried to the newer report (listed once) — 5 rows; not applicable is not a checked item */
  const PJ = 'อาคารส่งออก 4 ชั้น';
  /* W2: the scores are an optional feature: switched on in the project's calendar on this device, before the app asks for it */
  await S(() => { const g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return /^qc-loc-cal:/.test(k) ? JSON.stringify({ feat: { scores: true, docs: { daily: true } } }) : g.call(this, k); }; });
  await S(async (a) => {
    const db = await window.claude.use('db'), now = new Date().toISOString(), col = db.collection('data/users/local');
    const it = (id, loc, res, x) => Object.assign({ id, loc, chk: 'ตรวจ ' + id + ' ระยะหุ้มคอนกรีต', res, note: '', cat: 'เหล็กเสริม', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }, x || {});
    await col.doc('e1').set({ v: 2, meta: { project: a.pj, docno: 'EX-1', date: a.d5, work: 'เหล็กคาน-พื้น ชั้น 2', inspector: 'วิศวกร สมชาย' }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [it('a1', 'ชั้น 2 · คาน B1', 'ok'), it('a2', 'ชั้น 2 · คาน B2', 'fix', { sev: 'critical', asg: 'ช่างเหล็ก สมศักดิ์', due: a.dm1, note: 'เพิ่มลูกปูน' }),
        it('a3', 'ชั้น 2 · พื้น S1', 'bad', { sev: 'major' }), it('a4', 'ชั้น 2 · คาน B3', 'fix', { rres: 'ok', rdate: a.d1 }),
        it('a5', 'ชั้น 2 · บันได', 'na'), it('a6', 'ชั้น 2 · คาน B4', 'fix', { cto: 'e2.b1' })] });
    await col.doc('e2').set({ v: 2, meta: { project: a.pj, docno: 'EX-2', date: a.d1, work: 'เหล็กคาน-พื้น ชั้น 2', inspector: 'วิศวกร สมชาย' }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [it('b1', 'ชั้น 2 · คาน B4', 'fix', { due: a.dp3 })] });
  }, { pj: PJ, d5: day(-5), d1: day(-1), dm1: day(-1), dp3: day(3) });
  await page.waitForTimeout(800);
  const pid = await S(n => window.__qcApp.model().projects.find(p => p.name === n).id, PJ);
  await S(id => window.__qcApp.ws().switchProject(id), pid); await page.waitForTimeout(1200);
  const expected = await S(() => window.__qcApp.model().items.filter(x => x.st.k !== 'carried' && x.st.k !== 'none').length);

  /* record what the export hands to the workbook writer */
  await S(() => { const o = window.QCU.xlsx; window.__xl = null; window.QCU.xlsx = function (rows, name) { window.__xl = { rows: JSON.parse(JSON.stringify(rows)), name }; return o.apply(this, arguments); }; });

  console.log('\n[ตั้งค่าโครงการ › ส่งออกจุดตรวจทั้งโครงการ]');
  await hash('#/me/project');
  const btn = page.locator('#qa-main button:has-text("ส่งออกจุดตรวจทั้งโครงการ (Excel)")');
  ok(await btn.count() === 1, 'project settings have the export row');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), btn.click()]);
  await until(() => !!window.__xl);
  const xl = await S(() => window.__xl);
  ok(xl && JSON.stringify(xl.rows[0]) === JSON.stringify(COLS), 'header: the 18 columns in order');
  ok(xl && xl.rows.length - 1 === expected && expected === 5, 'one row per checked item (not-applicable and the carried copy left out) (' + (xl ? xl.rows.length - 1 : '-') + ' rows, expected ' + expected + ')');
  ok(xl && xl.rows.filter(r => r[4] === 'ชั้น 2 · คาน B4').length === 1 && xl.rows.some(r => r[0] === 'EX-2' && r[4] === 'ชั้น 2 · คาน B4'), 'the carried item appears once, from the newer report');
  const r2 = xl && xl.rows.find(r => r[4] === 'ชั้น 2 · คาน B2');
  ok(r2 && r2[0] === 'EX-1' && r2[2] === 'เหล็กคาน-พื้น ชั้น 2' && r2[6] === 'ต้องแก้' && r2[8] === 'วิกฤต' && r2[9] === 'ช่างเหล็ก สมศักดิ์' && r2[13] === 'วิศวกร สมชาย' && r2[14] === 'เพิ่มลูกปูน', 'Thai text intact: work, result, severity, who fixes it, inspector, note');
  const r4 = xl && xl.rows.find(r => r[4] === 'ชั้น 2 · คาน B3');
  ok(r4 && r4[11] === 'ผ่าน' && r4[12] === await S(() => { const x = new Date(); x.setDate(x.getDate() - 1); return x.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); }), 'recheck result and date');
  ok(xl && xl.name === 'จุดตรวจ', 'sheet named จุดตรวจ');
  const today = await S(() => window.QCU.today());
  const fname = dl ? dl.suggestedFilename() : '';
  const xb = dl ? require('fs').readFileSync(await dl.path()) : null;
  ok(xb && xb[0] === 0x50 && xb[1] === 0x4b && xb.includes(Buffer.from('xl/worksheets/sheet1.xml')), 'a real .xlsx workbook is downloaded');
  ok(fname === PJ + '_จุดตรวจ_' + today + '.xlsx' || fname === 'download', 'file named <project>_จุดตรวจ_<date>.xlsx (' + fname + ')');
  ok(await until(() => /ส่งออก 5 จุดแล้ว/.test(document.body.innerText), null, 3000), 'says how many were exported');

  /* the other two Excel buttons (search, contractor scores) must hand the browser a link that is in the page when it is
     clicked — some browsers download nothing from a link that was never added — and must not leave it behind */
  await S(() => { window.__aClicks = []; const o = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.download) window.__aClicks.push({ name: this.download, inPage: this.isConnected }); return o.apply(this, arguments); }; });
  const dlLinksGone = () => S(() => !document.querySelector('a[download]'));
  console.log('\n[ค้นหา › Excel ทั้งหมดที่แสดง]');
  await hash('#/search'); await page.fill('#qa-main input[type="search"]', 'ระยะหุ้ม'); await page.waitForTimeout(600);
  const sx = page.locator('#qa-s-xlsx');
  ok(await sx.count() === 1, 'search shows the Excel button');
  const [sdl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), sx.click()]);
  ok(!!sdl && /^ผลค้นหา_.*\.xlsx$|^download$/.test(sdl.suggestedFilename()), 'search export downloads a file (' + (sdl ? sdl.suggestedFilename() : '-') + ')');
  ok(await S(() => window.__aClicks.some(c => /^ผลค้นหา_/.test(c.name) && c.inPage)), 'search export: the link is in the page when clicked');
  ok(await dlLinksGone(), 'search export: no link left in the page');

  console.log('\n[คะแนนผู้รับเหมา › ส่งออก Excel]');
  await S(async (a) => { const db = await window.claude.use('db'), now = new Date().toISOString();
    await db.collection('data/users/local').doc('e4').set({ v: 2, meta: { project: a.pj, docno: 'EX-4', date: a.d1, work: 'งานผนัง' }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [{ id: 'c1', loc: 'ชั้น 1 · ผนัง W1', chk: 'ผนังได้ดิ่ง', res: 'fix', asg: 'ผู้รับเหมา ทดสอบ', due: a.dp3, note: '', cat: 'ผนัง', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }] });
  }, { pj: PJ, d1: day(-1), dp3: day(3) });
  await page.waitForTimeout(800); await hash('#/me'); await hash('#/scores'); await page.waitForTimeout(800);
  const scb = page.locator('#qa-main button.qa-btn.sm:has-text("ส่งออก Excel")');
  ok(await scb.count() === 1, 'scores page shows the Excel button');
  if (await scb.count()) {
    const [cdl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), scb.click()]);
    ok(!!cdl && /^คะแนนผู้รับเหมา\.xlsx$|^download$/.test(cdl.suggestedFilename()), 'score export downloads a file (' + (cdl ? cdl.suggestedFilename() : '-') + ')');
    ok(await S(() => window.__aClicks.some(c => c.name === 'คะแนนผู้รับเหมา.xlsx' && c.inPage)), 'score export: the link is in the page when clicked');
    ok(await dlLinksGone(), 'score export: no link left in the page');
  }
  /* QCU.saveBlob without the shell's downloads.save (the fallback path) also adds the link first */
  const [fdl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null),
    S(() => { const d = window.__qc.downloads; delete window.__qc.downloads; return window.QCU.saveBlob(new Blob(['x']), 'fallback.txt').finally(() => { window.__qc.downloads = d; }); })]);
  ok(!!fdl && await S(() => window.__aClicks.some(c => c.name === 'fallback.txt' && c.inPage)) && await dlLinksGone(), 'fallback without downloads.save: link in the page, removed after, file downloaded');

  console.log('\n[a project with nothing checked]');
  await S(async () => { const db = await window.claude.use('db'), now = new Date().toISOString();
    await db.collection('data/users/local').doc('e3').set({ v: 2, meta: { project: 'โครงการว่าง', docno: 'EX-3' }, sign: {}, createdAt: now, updatedAt: now, rev: 1, items: [] }); });
  await page.waitForTimeout(800);
  const pid2 = await S(() => window.__qcApp.model().projects.find(p => p.name === 'โครงการว่าง').id);
  await S(id => window.__qcApp.ws().switchProject(id), pid2); await page.waitForTimeout(1000);
  await S(() => { window.__xl = null; }); await hash('#/me/project');
  await page.locator('#qa-main button:has-text("ส่งออกจุดตรวจทั้งโครงการ (Excel)")').click(); await page.waitForTimeout(600);
  ok(await S(() => !window.__xl && /ยังไม่มีจุดตรวจในโครงการนี้/.test(document.body.innerText)), 'no file, says there is nothing to export');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
