// Run: python3 -m http.server 8911 (repo root) & node tests/matlib.e2e.js [path]
// A5 คลังเอกสารวัสดุ (pwa-matlib.js, docs/design/worktype-addons-A1-A7.md A5) + PDF files in work-form attachments.
// Offline (app shell, IndexedDB files): add a document to the library, attach it to two reports without uploading again,
// the requirement counts as met, the PDF lists it, "ใช้ในรายงาน", a PDF file for one report only, delete from the
// library keeps the reports' label. Online with the fake server (material_docs, schema 27; older server → explained).
// (tests/library.e2e.js is the older report-list library test; this file is the material library.)
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  let ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  let page = await ctx.newPage(); let errs = [];
  page.on('pageerror', e => errs.push(e.message));
  let S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  async function pickForm(id) {
    await hash('#/'); await hash('#/new'); await page.waitForTimeout(800);
    if (!(await S(() => !!document.querySelector('#qh-sheet')))) { await S(() => window.__qcHome.picker()); await page.waitForTimeout(400); }
    await page.click('#qh-sheet button[data-form="' + id + '"]'); await page.waitForTimeout(1200);
    await until(() => window.__qcHome.view() === 'form');
  }
  async function choosePdf(btnSel, name) {
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(btnSel)]);
    await fc.setFiles({ name, mimeType: 'application/pdf', buffer: PDF });
    await page.waitForTimeout(400);
  }
  const docno = v => S(x => { const n = document.getElementById('m-docno'); n.value = x; n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); }, v).then(() => page.waitForTimeout(800));
  const pdfHtml = async () => { await S(() => window.__qcActions.pdfBlob('full')); return S(() => window.__qcLastPlanPages || ''); };
  const noSideways = () => S(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && [...document.querySelectorAll('.qlb')].every(b => b.scrollWidth <= b.clientWidth + 1));
  const small = () => S(() => [...document.querySelectorAll('.qlb button, .qlb input:not([type=file]), .qlb select')].filter(n => n.offsetParent).filter(n => n.getBoundingClientRect().height < 43.5).map(n => n.textContent || n.getAttribute('aria-label')));

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);
  await hash('#/newproject');
  await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'house');
  await page.fill('input[aria-label="ชื่อโครงการ"]', 'บ้านคลังวัสดุ'); await page.fill('input[aria-label="จำนวนชั้น"]', '2');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(2500);

  console.log('\n[library page (offline): #/docs → คลังเอกสารวัสดุ]');
  await hash('#/docs');
  ok(await S(() => !!document.querySelector('#qa-main a[data-mod="matlib"]')), 'documents menu has คลังเอกสารวัสดุ (works offline, unlike the server documents)');
  await page.click('#qa-main a[data-mod="matlib"]'); await page.waitForTimeout(700);
  ok(/ยังไม่มีเอกสารในคลัง/.test(await page.textContent('#qa-main')), 'empty library explains how to add');
  await page.click('#qlb-add'); await page.waitForTimeout(300);
  ok(await S(() => !!document.querySelector('#qlb-edit')), 'add form opens');
  await page.click('#qlb-edit [data-k="save"]'); await page.waitForTimeout(200);
  ok(/อย่างน้อยหนึ่งช่อง/.test(await page.textContent('#qlb-edit .qlb-msg')), 'empty form: asks for a title, material or lot');
  await page.selectOption('#qlb-edit [data-k="kind"]', 'cert');
  await page.fill('#qlb-edit [data-k="mat"]', 'เหล็กเสริม'); await page.fill('#qlb-edit [data-k="title"]', 'ใบรับรองเหล็ก SD40');
  await page.fill('#qlb-edit [data-k="lot"]', 'L-6612'); await page.fill('#qlb-edit [data-k="maker"]', 'โรงเหล็ก ก');
  await page.click('#qlb-edit [data-k="save"]'); await page.waitForTimeout(200);
  ok(/เลือกไฟล์/.test(await page.textContent('#qlb-edit .qlb-msg')), 'a new document needs its file');
  const [fc0] = await Promise.all([page.waitForEvent('filechooser'), page.click('#qlb-edit [data-k="addfile"]')]);
  await fc0.setFiles({ name: 'mill-L6612.pdf', mimeType: 'application/pdf', buffer: PDF });
  await page.waitForTimeout(200);
  ok(await noSideways(), 'add form fits 390 px (no sideways scroll)');
  const sm = await small(); ok(sm.length === 0, 'every control in the form is at least 44 px' + (sm.length ? ': ' + sm.join(', ') : ''));
  await page.click('#qlb-edit [data-k="save"]');
  ok(await until(() => !document.querySelector('#qlb-edit') && !!document.querySelector('.qlb-item')), 'saved: listed in the library');
  const lib1 = await S(() => document.querySelector('.qlb-item').dataset.lib);
  ok(/L-6612/.test(await page.textContent('.qlb-item')) && /รอพิจารณา/.test(await page.textContent('.qlb-item')), 'row shows lot and status รอพิจารณา');
  const fileId = await S(id => { const l = JSON.parse(Object.keys(localStorage).filter(k => k.indexOf('qc-matlib:') === 0).map(k => localStorage.getItem(k))[0]); return l[0].files[0].a; }, lib1);
  ok(await S(async a => { const b = await window.__qcBlob(a); return !!b && b.size > 10; }, fileId), 'file stored once in the photo / file store');

  console.log('\n[report 1: เลือกจากคลัง satisfies the required attachment]');
  await pickForm('wf:เหล็กเสริม');
  ok(/ใบรับรอง/.test(await S(() => document.getElementById('wf-miss')?.textContent || '')), 'before: mill certificate listed as missing');
  ok(await S(() => !!document.querySelector('[data-wflib="millCert"]') && !!document.querySelector('[data-wfpdf="millCert"]')), 'attachment row offers “แนบไฟล์ PDF” and “เลือกจากคลัง”');
  ok(await S(() => [...document.querySelectorAll('.wf-doc .btn')].every(b => b.getBoundingClientRect().height >= 43.5)), 'attachment buttons ≥ 44 px');
  await page.click('[data-wflib="millCert"]'); await page.waitForTimeout(600);
  ok(await S(() => /ตรงกับแบบฟอร์มนี้ \(เหล็กเสริม\)/.test(document.querySelector('#qlb-pick').textContent)), 'picker: documents of this form\'s material first');
  await page.click('#qlb-pick [data-lib="' + lib1 + '"]'); await page.waitForTimeout(300);
  await page.click('#qlb-pick [data-k="done"]'); await page.waitForTimeout(500);
  ok(await S(() => !document.getElementById('wf-miss')), 'library pick counts: nothing missing');
  ok(await S(id => !!document.querySelector('[data-wflibref="' + id + '"]'), lib1), 'the pick shows in the attachment row');
  await docno('RB-01');
  const h1 = await pdfHtml();
  ok(/เอกสารอ้างอิงจากคลังวัสดุ/.test(h1) && /ใบรับรองวัสดุ[^<]*เหล็กเสริม[^<]*ล็อต L-6612/.test(h1), 'PDF lists the library document (kind · material · lot)');
  ok(!/เอกสารที่ยังไม่แนบ/.test(h1), 'PDF: no “not attached” line');

  console.log('\n[report 2: same document, no second upload]');
  const blobs0 = await S(() => new Promise(r => { const q = indexedDB.open('qc-offline'); q.onsuccess = () => { const c = q.result.transaction('blobs').objectStore('blobs').count(); c.onsuccess = () => r(c.result); }; }));
  await pickForm('wf:เหล็กเสริม');
  await page.click('[data-wflib="millCert"]'); await page.waitForTimeout(600);
  await page.click('#qlb-pick [data-lib="' + lib1 + '"]'); await page.click('#qlb-pick [data-k="done"]'); await page.waitForTimeout(300);
  await docno('RB-02');
  ok(await S(() => !document.getElementById('wf-miss')), 'second report satisfied too');
  const blobs1 = await S(() => new Promise(r => { const q = indexedDB.open('qc-offline'); q.onsuccess = () => { const c = q.result.transaction('blobs').objectStore('blobs').count(); c.onsuccess = () => r(c.result); }; }));
  ok(blobs1 === blobs0, 'no file copied (blob count unchanged: ' + blobs1 + ')');
  ok(await S(id => window.QCLIB.usedIn(id).length === 2, lib1), 'library knows it is used in 2 reports');

  console.log('\n[แนบไฟล์ PDF: for this report only, and into the library]');
  await choosePdf('[data-wfpdf="millCert"]', 'tensile-test.pdf');
  ok(await until(() => !!document.querySelector('#qlb-edit [data-k="only"]')), 'choosing a PDF offers: keep in the library, or this report only');
  ok(await S(() => document.querySelector('#qlb-edit [data-k="mat"]').value === 'เหล็กเสริม' && document.querySelector('#qlb-edit [data-k="kind"]').value === 'cert'), 'prefilled from the form (material, kind)');
  await page.click('#qlb-edit [data-k="only"]');
  ok(await until(() => !!document.querySelector('[data-wffile="millCert"]')), 'file attached to this report only');
  const fOnly = await S(() => [...document.querySelectorAll('[data-wffile]')].map(n => n.textContent).join());
  ok(/tensile-test\.pdf/.test(fOnly), 'shows its name');
  await S(() => { window.__qclibOpened = 0; window.open = () => ({}); });
  await page.click('[data-wffile="millCert"] .act button'); await page.waitForTimeout(500);
  ok(await S(() => window.__qclibOpened === 1), 'the file opens');
  await choosePdf('[data-wfpdf="millCert"]', 'second-lot.pdf');
  await until(() => !!document.querySelector('#qlb-edit'));
  await page.fill('#qlb-edit [data-k="lot"]', 'L-7001');
  await page.click('#qlb-edit [data-k="save"]');
  ok(await until(() => document.querySelectorAll('[data-wflibref]').length === 2), '“เก็บเข้าคลังและแนบ”: added to the library and referenced');
  await page.waitForTimeout(800);
  const h2 = await pdfHtml();
  ok(await S(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'report with long library labels fits 390 px');
  ok(/ไฟล์ tensile-test\.pdf/.test(h2) && /ล็อต L-7001/.test(h2) && /ล็อต L-6612/.test(h2), 'PDF lists the file and both library documents');

  console.log('\n[library: used in, delete keeps the reports\' label]');
  await hash('#/docs/matlib'); await page.waitForTimeout(800);
  ok(await S(() => document.querySelectorAll('.qlb-item').length === 2), 'library has 2 documents');
  ok(/ใช้ใน 2 รายงาน/.test(await S(id => document.querySelector('.qlb-item[data-lib="' + id + '"]').textContent, lib1)), 'row: “ใช้ใน 2 รายงาน”');
  await page.click('.qlb-item[data-lib="' + lib1 + '"]'); await page.waitForTimeout(400);
  ok(await S(() => document.querySelectorAll('#qlb-detail [data-report]').length === 2), 'detail: the 2 reports that use it');
  ok(await noSideways(), 'detail fits 390 px');
  await page.click('#qlb-detail [data-k="del"]'); await page.waitForTimeout(200);
  ok(/ยังเก็บชื่อเอกสาร/.test(await page.textContent('.qc-ask')), 'delete warns that reports keep the name');
  await page.click('#qc-ask-ok'); await page.waitForTimeout(600);
  ok(await S(() => document.querySelectorAll('.qlb-item').length === 1), 'gone from the library list');
  await pickForm('wf:เหล็กเสริม');
  await page.click('[data-wflib="millCert"]'); await page.waitForTimeout(600);
  ok(await S(id => !document.querySelector('#qlb-pick [data-lib="' + id + '"]'), lib1), 'deleted document cannot be picked again');
  await S(() => document.querySelector('#qlb-pick .qlb-x').click());
  const rb1 = await S(() => window.__qcDocs().find(r => r.data.meta.docno === 'RB-01').id);
  await S(id => window.__qcActions.openRecord(id), rb1); await page.waitForTimeout(1200);
  ok(/ลบจากคลังแล้ว/.test(await S(() => document.querySelector('[data-wflibref]')?.textContent || '')), 'report 1 keeps the reference, marked “ลบจากคลังแล้ว”');
  ok(await S(() => !document.getElementById('wf-miss')), 'requirement still met');
  ok(/ล็อต L-6612/.test(await pdfHtml()), 'PDF still prints its label');
  await S(() => { window.__qclibOpened = 0; window.open = () => ({}); });
  await page.click('[data-wflibref] .act button'); await page.waitForTimeout(600);
  ok(await S(() => window.__qclibOpened === 1), 'its file still opens');

  console.log('\n[material receiving records (บันทึกตรวจรับวัสดุ) are in the library]');
  await S(async () => { const d = await window.__qcForms.newDoc('material'); window.__qcForms.close(); const h = d.form.widgets.find(w => w.type === 'fields'), L = h.fields.map(f => f.label);
    d.values[h.id][L.indexOf('โครงการ')] = 'บ้านคลังวัสดุ'; d.values[h.id][L.indexOf('ชื่อวัสดุ')] = 'เหล็กเสริม'; d.values[h.id][L.indexOf('เลขที่ใบส่งของ')] = 'DN-55';
    d.updatedAt = new Date().toISOString(); await window.__qcForms.putDocs([d]); });
  ok(await S(() => window.QCLIB.list(window.QCLIB.keyFor('บ้านคลังวัสดุ')).then(l => l.some(e => e.src === 'mr' && e.lot === 'DN-55' && e.mat === 'เหล็กเสริม'))), 'a material receiving record of the project is listed (read-only)');
  ok(await S(() => window.QCLIB.list(window.QCLIB.keyFor('โครงการอื่น')).then(l => !l.length)), 'not in another project\'s library');
  await page.click('[data-wflib="millCert"]'); await page.waitForTimeout(600);
  ok(await S(() => [...document.querySelectorAll('#qlb-pick [data-lib^="mr:"]')].some(n => /DN-55/.test(n.textContent))), 'and can be picked in a rebar form');
  await S(() => document.querySelector('#qlb-pick .qlb-x').click());

  console.log('\n[dark mode]');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.click('[data-wflib="millCert"]'); await page.waitForTimeout(500);
  ok(await S(() => { const c = getComputedStyle(document.querySelector('#qlb-pick')); return c.backgroundColor !== 'rgb(255, 255, 255)' && c.color !== 'rgb(16, 24, 40)'; }), 'picker follows dark mode');
  await S(() => document.querySelector('#qlb-pick .qlb-x').click());
  ok(errs.length === 0, 'no page errors offline' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await ctx.close();

  console.log('\n[online: material_docs on the fake server]');
  ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('qa-shell', 'off'); if (!sessionStorage.getItem('fk-schema')) sessionStorage.setItem('fk-schema', '27'); } catch (e) {} });
  await ctx.addInitScript(FAKE);
  page = await ctx.newPage(); errs = [];
  page.on('pageerror', e => errs.push(e.message));
  S = (f, a) => page.evaluate(f, a);
  await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  await page.click('button.qh-tile.primary'); await page.click('#qh-sheet [data-form="wf:คอนกรีต"]'); await page.waitForTimeout(800);
  await page.fill('#m-project', 'Tower A'); await page.fill('#m-docno', 'ON-CC-1');
  await choosePdf('[data-wfpdf="cube"]', 'cube-7d.pdf');
  ok(await until(() => !!document.querySelector('#qlb-edit')), 'online: PDF → library form');
  ok(await S(() => document.querySelector('#qlb-edit [data-k="kind"]').value === 'test' && document.querySelector('#qlb-edit [data-k="mat"]').value === 'คอนกรีต'), 'kind ผลทดสอบ, material คอนกรีต');
  await page.fill('#qlb-edit [data-k="lot"]', 'ตัวอย่าง C-12');
  await page.click('#qlb-edit [data-k="save"]');
  ok(await until(() => Object.values((window.__fake.S.pb || { t: {} }).t.material_docs || {}).length === 1), 'row inserted into material_docs');
  const row = await S(() => Object.values(window.__fake.S.pb.t.material_docs)[0]);
  ok(row.project_id === 'p1' && row.kind === 'test' && row.lot === 'ตัวอย่าง C-12' && row.status === 'pending' && row.files.length === 1 && /^[0-9a-f-]{36}\/[0-9a-f]+$/.test(row.files[0].p) && row.files[0].n === 'cube-7d.pdf', 'row: project, kind, lot, pending, file stored as a storage path');
  ok(await until(p => !!window.__fake.S.blobs[p], row.files[0].p, 12000), 'file uploaded once to storage');
  ok(await until(id => Object.values(window.__fake.S.insp).some(h => h.docno === 'ON-CC-1' && h.meta.wfdocs && h.meta.wfdocs.cube && (h.meta.wfdocs.cube.lib || []).some(x => x.id === id)), row.id, 12000), 'report header on the server keeps the reference (meta.wfdocs.cube.lib)');
  /* another member's approved document arrives; pick it in a second report */
  await S(() => { const P = window.__fake.S.pb; P.t.material_docs.md_other = { id: 'md_other', project_id: 'p1', kind: 'ticket', material: 'คอนกรีต', title: 'ใบส่งคอนกรีต', lot: 'DN-889', maker: 'CPAC', received_on: '2026-12-12', status: 'approved', note: '', files: [], created_by: window.__fake.OTHER, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null }; });
  await page.click('[data-wflib="ticket"]'); await page.waitForTimeout(800);
  ok(await S(() => !!document.querySelector('#qlb-pick [data-lib="md_other"]') && /อนุมัติ/.test(document.querySelector('#qlb-pick [data-lib="md_other"]').textContent)), 'picker lists another member\'s approved document');
  await page.click('#qlb-pick [data-lib="md_other"]'); await page.click('#qlb-pick [data-k="done"]'); await page.waitForTimeout(500);
  ok(await S(() => !document.getElementById('wf-miss')), 'ticket + cube test from the library: nothing missing');
  ok(/ใบส่งของ · คอนกรีต · ใบส่งคอนกรีต · ล็อต DN-889 · CPAC/.test(await pdfHtml()), 'PDF lists the picked delivery note');
  /* approval needs sm_review */
  await S(() => { window.__fake.S.pbPerms = ['ins_create']; });
  const er = await S(id => { const k = window.QCLIB.keyFor(); return window.QCLIB.update(k, id, { status: 'ok' }).then(() => '', e => e.message); }, row.id);
  ok(/sm_review/.test(er), 'server refuses approval without sm_review');
  await S(() => { window.__fake.S.pbPerms = ['*']; });
  ok(await S(id => { const k = window.QCLIB.keyFor(); return window.QCLIB.update(k, id, { status: 'ok' }).then(e => e.status === 'ok'); }, row.id), 'a reviewer approves');
  ok(await S(id => window.QCLIB.remove(window.QCLIB.keyFor(), id).then(() => !!window.__fake.S.pb.t.material_docs[id].deleted_at), row.id), 'delete = deleted_at on the server (row kept)');
  ok(await S(() => window.QCLIB.list(window.QCLIB.keyFor()).then(l => l.length === 1 && l[0].id === 'md_other')), 'removed row hidden from the list');
  ok(errs.length === 0, 'no page errors online' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));

  console.log('\n[online, older server (schema 25)]');
  await S(() => sessionStorage.setItem('fk-schema', '25'));
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  await page.click('button.qh-tile.primary'); await page.click('#qh-sheet [data-form="wf:เหล็กเสริม"]'); await page.waitForTimeout(800);
  await page.fill('#m-project', 'Tower A');
  await page.click('[data-wflib="millCert"]'); await page.waitForTimeout(800);
  ok(/ยังไม่รองรับคลังเอกสาร/.test(await page.textContent('#qlb-pick .qlb-msg')), 'picker explains the server is older');
  await S(() => document.querySelector('#qlb-pick .qlb-x').click());
  await choosePdf('[data-wfpdf="millCert"]', 'old-server.pdf');
  ok(await until(() => !!document.querySelector('[data-wffile="millCert"]')), 'PDF attach still works (report only)');
  ok(await S(() => !document.getElementById('wf-miss')), 'and satisfies the requirement');
  ok(errs.length === 0, 'no page errors (older server)' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
