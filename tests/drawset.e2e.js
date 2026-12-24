// Run: python3 -m http.server 8911 (repo root) & node tests/drawset.e2e.js [path]
// Full drawing set (pwa-drawset.js): a synthetic 6-page PDF (cover, 3 structural sheets, 1 architectural, 1 electrical,
// each with a title block "DWG NO" + number bottom-right and a section bubble elsewhere) is imported from the drawings page;
// the pages are read and sorted; the review screen flags the unsure page, edits and confirms; the drawing-set card
// counts the sheets; the picker filters by discipline and opens a sheet; the report's plan editor adds a sheet from the set.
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
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(600);

  /* the synthetic set, made with the app's own jsPDF (A3 landscape pages, text layer like CAD exports) */
  const b64 = await S(async () => {
    await new Promise((ok, no) => { if (window.jspdf) return ok(); const s = document.createElement('script'); s.src = './libs/jspdf.umd.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a3', orientation: 'landscape' });
    const pages = [['', 'DRAWING LIST', ['S1-01 FOUNDATION PLAN', 'S1-02 1ST FLOOR STRUCTURAL PLAN', 'S2-04 BEAM DETAIL', 'A2-02A 1ST FLOOR PLAN', 'EE-05 2ND FLOOR LIGHTING PLAN']],
      ['S1-01', 'FOUNDATION PLAN'], ['S1-02', '1ST FLOOR STRUCTURAL PLAN'], ['S2-04', 'BEAM DETAIL'], ['A2-02A', '1ST FLOOR PLAN'], ['EE-05', '2ND FLOOR LIGHTING PLAN']];
    pages.forEach((p, i) => { if (i) pdf.addPage('a3', 'landscape');
      pdf.setFontSize(10); pdf.rect(10, 10, 400, 277);
      if (!p[0]) { pdf.setFontSize(22); pdf.text(p[1], 160, 40); pdf.setFontSize(12); p[2].forEach((l, k) => pdf.text(l, 60, 70 + k * 12)); return; }
      pdf.setFontSize(9); pdf.text('A3-01', 120, 120); pdf.circle(124, 118, 8);           /* a section bubble: not the sheet number */
      pdf.text('DRAWING TITLE', 352, 250); pdf.setFontSize(12); pdf.text(p[1], 352, 258);
      pdf.setFontSize(8); pdf.text('DWG NO', 352, 270); pdf.setFontSize(18); pdf.text(p[0], 375, 280); });
    return pdf.output('datauristring').split(',')[1];
  });

  console.log('\n[import from the drawings page]');
  await S(() => { location.hash = '#/drawings' }); await page.waitForTimeout(700);
  ok(await S(() => !!document.querySelector('.qa-ds') && /ชุดแบบทั้งเล่ม/.test(document.querySelector('.qa-ds').textContent)), 'drawing-set card on the drawings page');
  ok(await S(() => !window.QCDrawset), 'the module is not loaded before it is needed');
  await page.click('.qa-ds button.qa-btn.pri');
  await page.waitForSelector('.qds input[type=file]');
  ok(await S(() => !!window.QCDrawset), 'loaded on first use');
  await page.setInputFiles('.qds input[type=file]', { name: 'set.pdf', mimeType: 'application/pdf', buffer: Buffer.from(b64, 'base64') });
  ok(await until(() => /ตรวจการคัดแยก/.test(document.querySelector('.qds h2') ? document.querySelector('.qds h2').textContent : ''), null, 30000), 'review screen after reading');
  const groups = await S(() => [...document.querySelectorAll('.qds .qds-g')].map(g => g.textContent));
  ok(groups.some(g => /^โครงสร้าง › ฐานราก/.test(g)) && groups.some(g => /^โครงสร้าง › ชั้น 1/.test(g)) && groups.some(g => /^สถาปัตย์ › ชั้น 1/.test(g)) && groups.some(g => /^ไฟฟ้า › ชั้น 2/.test(g)), 'grouped discipline › floor: ' + groups.join(' | '));
  ok(groups.some(g => /ไม่ใช่แผ่นแบบ \(1\)/.test(g)), 'cover page set aside as not a sheet');
  const nos = await S(() => [...document.querySelectorAll('.qds-card input[aria-label="เลขแบบ"]')].map(i => i.value).filter(Boolean).sort());
  ok(JSON.stringify(nos) === JSON.stringify(['A2-02A', 'EE-05', 'S1-01', 'S1-02', 'S2-04']), 'numbers from the title block, not the section bubble: ' + nos.join(','));
  /* edit: move S2-04 (a detail without floor) to ชั้น 2 with the multi-select bar */
  await S(() => { const c = [...document.querySelectorAll('.qds-card')].find(c => c.querySelector('input[aria-label="เลขแบบ"]').value === 'S2-04'); c.querySelector('input[type=checkbox]').click(); });
  await page.selectOption('.qds-foot select[aria-label="ชั้น"]', '2'); await page.click('.qds-foot button:has-text("ย้ายที่เลือก")');
  ok(await S(() => [...document.querySelectorAll('.qds .qds-g')].some(g => /^โครงสร้าง › ชั้น 2 \(1\)/.test(g.textContent))), 'moved to ชั้น 2');
  await page.click('.qds-foot button:has-text("ยืนยันทั้งชุด")'); await page.waitForTimeout(600);
  ok(await S(() => !document.querySelector('.qds-back')), 'confirmed and closed');
  ok(await until(() => /5 แผ่น/.test((document.querySelector('.qa-ds') || {}).textContent || '')), 'card counts 5 sheets');

  console.log('\n[picker]');
  await page.click('.qa-ds button:has-text("ดูแบบในชุด")'); await page.waitForSelector('.qds .qds-pick');
  ok(await S(() => document.querySelectorAll('.qds .qds-pick').length === 5), 'all 5 sheets listed');
  await page.click('.qds .qds-chip:has-text("โครงสร้าง")');
  ok(await S(() => document.querySelectorAll('.qds .qds-pick').length === 3), 'filter by discipline');
  await page.fill('.qds input[type=search]', 'S1-0'); await page.waitForTimeout(200);
  ok(await S(() => document.querySelectorAll('.qds .qds-pick').length === 2), 'search by number');
  await page.click('.qds .qds-pick'); await page.waitForTimeout(300);
  ok(await until(() => { const i = document.querySelector('.qds img[alt^="S1-0"]'); return i && i.naturalWidth > 1000; }, null, 15000), 'sheet opens as a large image');
  await page.click('.qds-foot button:has-text("ปิด")');
  const sug = await S(async () => { const D = window.QCDrawset; const key = document.querySelector('.qa-ds') ? undefined : undefined; const s = await D.getSet('default');
    return s.sheets.filter(x => !x.notSheet && x.qcCats.includes('S4')).map(x => x.sheetNo).sort(); });
  ok(sug.includes('S1-02') && sug.includes('S2-04') && !sug.includes('EE-05'), 'S4 (เหล็กเสริม) suggests structural sheets: ' + sug.join(','));

  console.log('\n[report plan editor: + จากชุดแบบ]');
  const pjName = await S(() => { const m = window.__qcApp.model(), p = m.projects.find(p => p.id === m.project); return p ? p.name : '' });
  await S(async (pj) => { const db = await window.claude.use('db'), now = new Date().toISOString();
    await db.collection('data/users/local').doc('ds1').set({ v: 2, meta: { project: pj, docno: 'DS-1', date: now.slice(0, 10) }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [{ id: 'i1', loc: 'ชั้น 1 · คาน', chk: 'เหล็กเสริม', res: 'fix', note: '', cat: 'เหล็กเสริม', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }] }); }, pjName);
  await page.waitForTimeout(800);
  const opened = await S(async () => { const A = window.__qcActions; if (!A || !A.openRecord || !window.__qcPlan) return false; await A.openRecord('ds1'); window.__qcHome.go('form'); await new Promise(r => setTimeout(r, 400)); window.__qcPlan.open(null); return true });
  if (opened) {
    const tab = await until(() => [...document.querySelectorAll('.pl-tab')].some(b => /จากชุดแบบ/.test(b.textContent)), null, 8000);
    ok(tab, 'plan editor offers "+ จากชุดแบบ"');
    if (tab) {
      await S(() => [...document.querySelectorAll('.pl-tab')].find(b => /จากชุดแบบ/.test(b.textContent)).click());
      await page.waitForSelector('.qds .qds-pick');
      ok(await S(() => /แนะนำสำหรับ เหล็กเสริม/.test(document.querySelector('.qds-body').textContent)), 'suggestions for the item\'s work category');
      await page.click('.qds .qds-pick'); await page.click('.qds-foot button.pri');
      ok(await until(() => [...document.querySelectorAll('.pl-tab')].some(b => /S1-0|S2-04/.test(b.textContent)), null, 20000), 'sheet added to the report as an image sheet');
    }
  } else console.log('  (plan editor hooks not exposed in this build)');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`); await browser.close(); process.exit(fail ? 1 : 0);
})();
