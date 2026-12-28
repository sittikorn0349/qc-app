// Run: python3 -m http.server 8911 (repo root) & node tests/plan.e2e.js [path] [online]
// 8.1 plan pins (optional; placed by hand in ui2-rep.e2e.js): drawings and pins survive save / backup / send / online sync,
// the drawing is never collected as an orphan photo, and the A3 crew sheet lists only items still to fix.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const ONLINE = process.argv[3] === 'online';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.addInitScript(() => { try { window.__qcNoApp = 1; } catch (e) {} });   // these suites drive the classic home
  if (ONLINE) { const { FAKE } = require('./online-mode.e2e.js'); await ctx.addInitScript(FAKE); }
  await ctx.addInitScript(`window.__qcNoPrint=true;`);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  let pass = 0, fail = 0;
  const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m, x === undefined ? '' : JSON.stringify(x)); } };
  const S = (f, a) => page.evaluate(f, a);
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(200); } return false; }
  await page.goto(BASE + 'index.html' + (ONLINE ? '?mode=online' : ''), { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  const T = require('./rep.js')(page), id = await T.start(); await T.meta(id, { project: 'Tower A', docno: 'PL-1' });
  await T.items(id, [{ id: 'x1', loc: 'เสา C-1', chk: 'ระยะหุ้ม', res: 'fix' }, { id: 'x2', loc: 'คาน B-2', chk: 'ระยะเรียง', res: 'bad' }, { id: 'x3', loc: 'พื้น S-3', chk: 'ความหนา', res: 'ok' }]);

  console.log('\n[drawings and pins]');
  /* a picture and a 2-page PDF drawing: each page becomes a sheet */
  const sh = await S(async i => {
    const P = window.__qcRep.plan, c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 300, 200); x.strokeRect(20, 20, 260, 160);
    const d = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' }); d.rect(20, 20, 250, 160); d.addPage(); d.rect(30, 30, 200, 120);
    const l = [await P.keep(await new Promise(r => c.toBlob(r)), 'แปลนชั้น 1')], pg = await P.pages(new File([d.output('blob')], 'plan-2p.pdf', { type: 'application/pdf' }));
    for (const q of pg) l.push(await P.keep(q.blob || q, q.name || 'หน้า'));
    await window.__qcForm.patchDoc(i, s => { s.plan = { sheets: l, pins: { x1: [{ s: 0, x: 0.25, y: 0.4 }], x2: [{ s: 0, x: 0.7, y: 0.6 }], x3: [{ s: 0, x: 0.55, y: 0.25 }] } }; }); return l.map(q => [q.w, q.h]);
  }, id);
  ok(sh.length === 3 && sh[1][0] > 1000, 'PDF drawing: both pages added as sharp sheets', sh);
  const saved = (await T.doc(id)).plan; ok(saved.sheets.length === 3 && saved.sheets.every(q => q.a) && saved.pins.x1[0].x === 0.25, 'saved with the document: 3 sheets, pins as a fraction of the sheet');

  console.log('\n[the drawing goes everywhere the document goes]');
  const send = await S(async () => { const d = window.__qcGetDoc(window.__qcForm.cur()); const pkg = await window.__qcSend.build([window.__qcForm.cur()]); const an = await window.__qcSend.analyze(pkg.blob);
    const c = JSON.parse(JSON.stringify(d)); delete c.plan; return { ok: an.ok, files: pkg.manifest.files.length, photo: pkg.photos, differs: await window.__qcSend.hashDoc(d) !== await window.__qcSend.hashDoc(c) }; });
  ok(send.ok && send.photo >= 1, 'send package includes the drawing and passes the check');
  ok(send.differs, 'pins are part of the document hash');
  if (!ONLINE) {
    const bk = await S(async () => { const r = await QC.buildBackup({ records: [{ id: window.__qcForm.cur(), data: window.__qcGetDoc(window.__qcForm.cur()) }], folders: [], trashRecs: [], trashFolders: [], getPhoto: id => window.__qcBlob(id) });
      const z = await QC.readZip(r.blob), data = JSON.parse(await (await z.read('data.json')).text()); const insp = data.inspections[0];
      return { plan: insp.plan && insp.plan.sheets.length, inPhotos: data.photos.some(p => p.id === insp.plan.sheets[0].a), back: QC.implode(insp, data.items.filter(i => i.inspectionId === insp.id)).plan }; });
    ok(bk.plan === 3 && bk.inPhotos, 'backup: plan in data.json, drawing in photos/');
    ok(bk.back && Object.keys(bk.back.pins).length === 3, 'restore (implode) keeps the pins');
  } else {
    await page.waitForTimeout(2500);
    const srv = await S(() => { const h = Object.values(window.__fake.S.insp).find(x => x.docno === 'PL-1'); return h && h.extra && h.extra.plan; });
    ok(srv && srv.sheets.length === 3 && /\//.test(srv.sheets[0].a), 'online: plan in the header (drawing as a storage path)');
    ok(srv && Object.keys(srv.pins).length === 3, 'online: pins synced');
    ok(await S(() => { const h = Object.values(window.__fake.S.insp).find(x => x.docno === 'PL-1'); return !!window.__fake.S.blobs[h.extra.plan.sheets[0].a]; }), 'online: drawing uploaded');
  }

  console.log('\n[report PDF carries the marked drawing]');
  const pages = async k => (await T.pdf(id, k)).n;
  const nFull = await pages('full');
  ok(nFull === 2, 'full report PDF: report page + 1 drawing page with pins (' + nFull + ' pages)');
  const html = await S(() => window.__qcLastPlanPages || '');
  const nPend = await pages('pend');
  ok(nPend === 2, 'pending-items PDF also includes the drawing page (' + nPend + ' pages)');
  ok(((await S(() => window.__qcLastPlanPages || '')).match(/pl-pdf-pin/g) || []).length === 2, 'pending PDF pins only the 2 items still to fix');
  ok(/ตำแหน่งบนแบบ · แปลนชั้น 1/.test(html) && (html.match(/pl-pdf-pin/g) || []).length === 3, 'drawing page titled with the sheet name, 3 numbered pins');
  ok(/ดูบนแบบ: แปลนชั้น 1/.test(html), 'item rows say which sheet to look at');
  ok(!/\[object /.test(html) && /ต้องแก้/.test(html), 'legend and table text render as text (no [object …])');

  console.log('\n[A3 sheet for the crew]');
  await S(i => window.__qcRep.crewSheet(window.__qcForm.doc(i), i), id); await page.waitForTimeout(800);
  const h = await S(() => window.__qcPlanHTML || '');
  ok(/size:A3 landscape/.test(h), 'A3 landscape page');
  ok((h.match(/class="pin"/g) || []).length === 2, 'only the 2 items still to fix are pinned (the passed one is left out)');
  ok(/เสา C-1/.test(h) && /คาน B-2/.test(h) && !/พื้น S-3/.test(h), 'table lists the items to fix only');
  ok(/แผ่นแผนผังสำหรับช่าง/.test(h) && /PL-1/.test(h) && /☐/.test(h), 'title block with the report number and tick boxes');

  console.log('\n[follow-up keeps the pins of open items]');
  await S(i => window.__qcRep.round(i), id); await page.waitForTimeout(600);
  const fu = await S(() => { const d = window.__qcGetDoc(window.__qcForm.cur()); return d && d.plan && { s: d.plan.sheets.length, p: Object.keys(d.plan.pins).length, n: d.items.length }; });
  ok(fu && fu.s === 3 && fu.p === 2 && fu.n === 2, 'follow-up document: same drawing, pins for its 2 items (' + JSON.stringify(fu) + ')');

  console.log('\n[the drawing is never cleaned up as an unused photo]');
  ok(await S(async () => { const d = window.__qcGetDoc(window.__qcForm.cur()); const b = await window.__qcBlob(d.plan.sheets[0].a); return !!b; }), 'drawing still stored');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
