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
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' /* the policy test rewrites index.html */ });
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
  console.log('\n[new edition of the whole set, with scanned Thai pages, under the CSP of the security PR]');
  /* the policy of the security PR, as the <meta> it adds (no 'wasm-unsafe-eval'): the OCR runs in its own worker file, which a
     page's <meta> policy does not cover, so the reader must work without loosening it */
  const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
  const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push(e.message)); const csp = []; p2.on('console', m => { if (/Content Security Policy/.test(m.text())) csp.push(m.text()); });
  await p2.route(u => /\/(index\.html)?$/.test(u.pathname), async r => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="' + CSP + '">') }); });
  await p2.goto(BASE + 'index.html#/drawings', { waitUntil: 'networkidle' }); await p2.waitForTimeout(1200);
  const S2 = (f, a) => p2.evaluate(f, a);
  const until2 = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await S2(fn)) return true; await p2.waitForTimeout(200); } return false; };
  /* S1-01 unchanged, S1-02 changed (one dimension), S2-04 and A2-02A and EE-05 missing, two pages drawn as pictures only */
  const b2 = await S2(async () => {
    await new Promise((ok, no) => { if (window.jspdf) return ok(); const s = document.createElement('script'); s.src = './libs/jspdf.umd.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a3', orientation: 'landscape' });
    [['S1-01', 'FOUNDATION PLAN'], ['S1-02', '1ST FLOOR STRUCTURAL PLAN', 'REV. B']].forEach((p, i) => { if (i) pdf.addPage('a3', 'landscape');
      pdf.setFontSize(10); pdf.rect(10, 10, 400, 277); pdf.setFontSize(9); pdf.text('A3-01', 120, 120); pdf.circle(124, 118, 8);
      pdf.text('DRAWING TITLE', 352, 250); pdf.setFontSize(12); pdf.text(p[1], 352, 258); pdf.setFontSize(8); if (p[2]) pdf.text(p[2], 385, 270); pdf.text('DWG NO', 352, 270); pdf.setFontSize(18); pdf.text(p[0], 375, 280); });
    for (const p of [['S2-05', 'แบบขยายคาน ชั้น 2'], ['A2-03', 'แปลนพื้น ชั้น 2']]) { pdf.addPage('a3', 'landscape'); const c = document.createElement('canvas'); c.width = 3360; c.height = 2376; const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.strokeRect(80, 80, 3200, 2216); g.font = '44px Loma, "Noto Sans Thai", Tahoma, sans-serif'; g.fillText(p[1], 2816, 2064); g.font = 'bold 60px Arial, sans-serif'; g.fillText(p[0], 3000, 2240);
      pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 420, 297); }
    return pdf.output('datauristring').split(',')[1];
  });
  await p2.click('.qa-ds button:has-text("นำเข้าฉบับใหม่ทั้งเล่ม")'); await p2.waitForSelector('.qds input[type=file]');
  await p2.setInputFiles('.qds input[type=file]', { name: 'set-b.pdf', mimeType: 'application/pdf', buffer: Buffer.from(b2, 'base64') });
  ok(await until2(() => !!document.querySelector('.qds-cmp'), 90000), 'review of the new edition');
  const cmp = await S2(() => (document.querySelector('.qds-cmp') || {}).textContent);
  ok(/เปลี่ยน 1 · เหมือนเดิม 1 · ใหม่ 2 · หายไป 3/.test(cmp), 'compared by number: ' + cmp);
  const ocr = await S2(() => [...document.querySelectorAll('.qds-card.flag')].map(c => [c.querySelector('[aria-label="เลขแบบ"]').value, c.querySelector('[aria-label="ชื่อแผ่น"]').value, c.querySelector('[aria-label="ชั้น"]').value]));
  ok(JSON.stringify(ocr.map(o => o[0]).sort()) === '["A2-03","S2-05"]', 'numbers read from the pictures, flagged for a person: ' + JSON.stringify(ocr));
  ok(ocr.length === 2 && ocr.every(o => /[ก-๙]{4}/.test(o[1]) && o[2] === '2'), 'Thai sheet names and floor read from the pictures');
  const seen = csp.slice(), applied = await S2(() => new Promise(r => { document.addEventListener('securitypolicyviolation', () => r(true), { once: true }); new Image().src = 'https://blocked.invalid/x.png'; setTimeout(() => r(false), 3000); }));
  ok(applied && seen.length === 0, 'reader runs under the security PR\'s CSP' + (applied ? '' : ' (policy not active)') + (seen.length ? ': ' + seen[0] : ''));
  ok(await S2(() => [...document.querySelectorAll('.qds-card')].some(c => /ฉบับใหม่/.test(c.textContent) && c.querySelector('[aria-label="ฉบับ"]').value === 'B')), 'edition B read from the title block of the changed sheet');
  await p2.check('.qds-miss input[aria-label="ยกเลิก EE-05"]');
  await p2.click('.qds-card.flag button:has-text("ถูกต้องแล้ว")');
  ok(await S2(() => document.querySelectorAll('.qds-card.flag').length === 1 && document.querySelector('.qds-miss input[aria-label="ยกเลิก EE-05"]').checked), 'one tap accepts a flagged sheet; the cancel choice stays');
  /* drag the picture of A2-03 (or S2-05) onto the group of S1-01 */
  const moved = await S2(() => { const im = document.querySelector('.qds-card.flag img'), no = im.closest('.qds-card').querySelector('[aria-label="เลขแบบ"]').value, sec = [...document.querySelectorAll('section.qds-drop')].find(s => /โครงสร้าง › ฐานราก/.test(s.textContent)), dt = new DataTransfer();
    im.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); sec.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); sec.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const c = [...document.querySelectorAll('.qds-card')].find(c => c.querySelector('[aria-label="เลขแบบ"]').value === no); return [c.querySelector('[aria-label="หมวดแบบ"]').value, c.querySelector('[aria-label="ชั้น"]').value].join(); });
  ok(moved === 'โครงสร้าง,F', 'drag and drop onto a group: ' + moved);
  await p2.click('.qds-foot button:has-text("ยืนยันทั้งชุด")'); await until2(() => !document.querySelector('.qds-back'), 8000);
  const set = await S2(async () => { const s = await window.QCDrawset.getSet('default'); return { files: s.files.length, by: s.sheets.filter(x => !x.notSheet).map(x => [x.sheetNo, x.gone ? 'gone' : 'use', (x.prev || []).length].join(':')).sort() }; });
  ok(JSON.stringify(set) === JSON.stringify({ files: 2, by: ['A2-02A:use:0', 'A2-03:use:0', 'EE-05:gone:0', 'S1-01:use:0', 'S1-02:use:1', 'S2-04:use:0', 'S2-05:use:0'] }), 'merged register: ' + JSON.stringify(set));
  await p2.click('.qa-ds button:has-text("ดูแบบในชุด")'); await p2.click('.qds .qds-pick:has-text("S1-02")');
  await p2.waitForSelector('.qds select[aria-label="ฉบับของแบบ"]'); await p2.selectOption('.qds select[aria-label="ฉบับของแบบ"]', '1');
  ok(await until2(() => /ห้ามใช้ก่อสร้าง/.test(document.querySelector('.qds').textContent) && (document.querySelector('.qds-body img') || {}).naturalWidth > 1000, 15000), 'earlier edition opens with a warning');
  await p2.keyboard.press('Escape'); ok(await S2(() => !document.querySelector('.qds-back')), 'Escape closes');
  /* the sub-item page offers the drawings of its own work and floor */
  await S2(() => { location.hash = '#/newproject' }); await p2.waitForSelector('select[aria-label="แม่แบบแผนงาน"]'); await p2.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'house');
  await p2.fill('input[aria-label="ชื่อโครงการ"]', 'บ้านมีแบบ'); await p2.fill('input[aria-label="จำนวนชั้น"]', '2'); await p2.click('#qa-main button.qa-btn.pri.big'); await p2.waitForTimeout(2500);
  const zone = () => S2(() => { const a = [...document.querySelectorAll('.qa-ch')].find(x => x.textContent.replace(/^[#!]/, '').trim().startsWith('เสา-คาน-พื้น ชั้น 2')); if (a) location.hash = a.getAttribute('href'); return !!a; });
  await zone(); await p2.waitForTimeout(1000);
  ok(await S2(() => !!document.querySelector('.zb-ctas') && !document.querySelector('.zb-draw')), 'another project without a set: no drawings button, and not the other project\'s set');
  await S2(async () => { const D = window.QCDrawset, s = await D.getSet('default'); s.project = 'บ้านมีแบบ'; await D.putSet(s); localStorage.setItem('qc-drawset-has:บ้านมีแบบ', '6'); window.__qcApp.render(); });
  ok(await until2(() => !!document.querySelector('.zb-draw'), 5000), 'sub-item page offers “ดูแบบ”');
  await p2.click('.zb-draw'); await p2.waitForSelector('.qds .qds-pick');
  const zs = await S2(() => { const g = [...document.querySelectorAll('.qds-body .qds-g')].find(x => /^แนะนำสำหรับ/.test(x.textContent)); return g && g.textContent + ': ' + [...g.nextSibling.querySelectorAll('b')].map(b => b.textContent).join(','); });
  ok(/ชั้น 2: .*S2-04/.test(zs || '') && !/EE-05/.test(zs || ''), 'suggested by work and floor: ' + zs);
  await p2.keyboard.press('Escape');
  await S2(() => { location.hash = '#/drawings' }); await p2.waitForTimeout(600);
  /* stop while reading: nothing opens afterwards */
  await p2.click('.qa-ds button:has-text("นำเข้าฉบับใหม่ทั้งเล่ม")'); await p2.waitForSelector('.qds input[type=file]');
  await p2.setInputFiles('.qds input[type=file]', { name: 'set-b.pdf', mimeType: 'application/pdf', buffer: Buffer.from(b2, 'base64') });
  await p2.click('.qds-foot button:has-text("ยกเลิก")'); await p2.waitForTimeout(4000);
  ok(await S2(() => !document.querySelector('.qds-back')), 'cancel while reading: no review opens later');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`); await browser.close(); process.exit(fail ? 1 : 0);
})();
