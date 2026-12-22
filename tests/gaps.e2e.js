// Run: python3 -m http.server 8911 (repo root) & node tests/gaps.e2e.js [path]
// Gaps left after the work-type menu / A1–A7 / P2-13 rounds:
//  1 floor filter on the overview and on the defect map of a drawing (the floor of each item's sub-item, QCU.FLOOR);
//    the category view (#/cat/…) lists its sub-items lower floors first
//  2 the open items on a sub-item page swipe like “งานของฉัน” (right = passed with undo; buttons for mouse / keyboard)
//  3 the backup ZIP carries the offline material library and the PDF / other files of work-form attachments;
//    restore brings them back (PDFs accepted); a backup from before still imports
//  4 online: the library's “ใช้ในรายงาน” counts the team's reports the user can see, not only this device's
//  5 the sample project is marked when made (offline: list on this device · online: sample:true in the project's
//    calendar, kept by calConf); the name prefix decides only for projects made before
// Offline first, then online with the fake server of online-mode.e2e.js (schema 29).
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const PDF = '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n';

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  /* a phone with touch: the swipe works, the buttons give way to it */
  let ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  let page = await ctx.newPage(); let errs = [];
  page.on('pageerror', e => errs.push(e.message));
  let S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const noHScroll = () => S(() => { const d = document.documentElement; return d.scrollWidth <= d.clientWidth + 1 && [...document.querySelectorAll('#qa .qa-scroll')].every(s => s.scrollWidth <= s.clientWidth + 1); });
  const swipe = (sel, dx) => S(([sel, dx]) => { const n = document.querySelector(sel); if (!n) return false; const r = n.getBoundingClientRect(), y = r.top + r.height / 2, x0 = r.left + r.width / 2;
    const ev = (t, x) => n.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }));
    ev('pointerdown', x0); for (let k = 1; k <= 8; k++) ev('pointermove', x0 + dx * k / 8); ev('pointerup', x0 + dx); n.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return true; }, [sel, dx]);
  const chips = () => S(() => [...document.querySelectorAll('#qa-main .qa-flbar button')].map(b => b.dataset.floor));
  const pick = async k => { await page.click('#qa-main .qa-flbar button[data-floor="' + k + '"]'); await page.waitForTimeout(500); };
  const small = () => S(() => [...document.querySelectorAll('#qa-main .qa-flbar button, #qa-main .zb-open button')].filter(n => n.offsetParent).filter(n => n.getBoundingClientRect().height < 43.5).map(n => n.textContent));
  const d = k => { const x = new Date(); x.setDate(x.getDate() + k); return x.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);

  /* a project with four floors; open items on ชั้น 1 and ชั้น 2; pins on one drawing. The first item names หลังคา,
     so the sub-items are not made in floor order */
  const PJ = 'อาคารทดสอบชั้น';
  await S(async (a) => {
    const db = await window.claude.use('db'), now = new Date().toISOString(), col = db.collection('data/users/local');
    const it = (id, loc, cat, res) => ({ id, loc, chk: 'ตรวจ ' + id, res, note: '', cat, ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' });
    await col.doc('g1').set({ v: 2, meta: { project: a.pj, docno: 'G-1', date: a.d1 }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [it('r1', 'หลังคา · แป', 'เหล็กเสริม', 'ok'), it('w1', 'ชั้น 2 · ผนัง', 'เหล็กเสริม', 'fix'), it('w2', 'ชั้น 2 · ช่องเปิด', 'งานก่ออิฐ', 'bad'),
        it('s1', 'ชั้น 1 · คาน B1', 'เหล็กเสริม', 'fix'), it('f1', 'ฐานราก · F1', 'เหล็กเสริม', 'ok')],
      plan: { sheets: [{ a: 'nosuchsheet', name: 'ผัง A', w: 100, h: 100 }], pins: { s1: [{ s: 0, x: 0.2, y: 0.2 }], w1: [{ s: 0, x: 0.5, y: 0.5 }], w2: [{ s: 0, x: 0.7, y: 0.7 }] } } });
  }, { pj: PJ, d1: d(-2) });
  await page.waitForTimeout(800);
  const pid = await S(n => window.__qcApp.model().projects.find(p => p.name === n).id, PJ);
  await S(id => window.__qcApp.ws().switchProject(id), pid); await page.waitForTimeout(1200);

  console.log('\n[1: floor filter on the overview]');
  await hash('#/overview');
  const ch = await chips();
  ok(JSON.stringify(ch) === JSON.stringify(['all', '0', '1', '2', '99']), 'chips: ทุกชั้น · ฐานราก · ชั้น 1 · ชั้น 2 · หลังคา, lower floors first (' + ch.join(',') + ')');
  const kpi0 = () => S(() => +document.querySelector('#qa-main .qa-kpi b').textContent);
  const rows = () => S(() => [...document.querySelectorAll('#qa-main .qa-ov-z')].map(a => a.dataset.zone));
  ok(await kpi0() === 3 && (await rows()).length === 4, 'all floors: 3 open items, 4 sub-items');
  await pick('2');
  ok(await kpi0() === 2 && JSON.stringify(await rows()) === '["ชั้น 2"]', 'ชั้น 2: 2 open items, only its sub-item (' + (await rows()).join(',') + ')');
  ok(await S(() => document.querySelector('#qa-main .qa-flbar button[data-floor="2"]').getAttribute('aria-pressed') === 'true'), 'the chosen chip is pressed');
  ok(/ความคืบหน้าตามแผนแสดงทั้งโครงการ/.test(await page.textContent('#qa-main .qa-flfilter')), 'says what the filter covers');
  await hash('#/'); await hash('#/overview');
  ok(await kpi0() === 2, 'the choice stays for this project (back on the overview: still ชั้น 2)');
  await pick('1'); ok(await kpi0() === 1, 'ชั้น 1: 1 open item');
  const sm = await small(); ok(sm.length === 0, 'floor chips ≥ 44 px' + (sm.length ? ': ' + sm.join(', ') : ''));
  ok(await S(() => parseFloat(getComputedStyle(document.querySelector('#qa-main .qa-flbar button')).fontSize) >= 14), 'chip text ≥ 14 px');
  ok(await noHScroll(), 'overview with the filter fits 390 px');

  console.log('\n[1: floor filter on the defect map of a drawing]');
  await hash('#/dmap/' + encodeURIComponent('ผัง A'));
  const dch = await chips();
  ok(JSON.stringify(dch) === JSON.stringify(['all', '1', '2']), 'only the floors that have pins on this sheet (' + dch.join(',') + ')');
  const dots = () => S(() => document.querySelectorAll('#qa-dmap .qa-dot').length);
  ok(await dots() === 1, 'the overview\'s choice (ชั้น 1) applies here too: 1 pin');
  await pick('2'); ok(await dots() === 2, 'ชั้น 2: 2 pins');
  ok(/ค้างแก้ 2/.test(await page.textContent('#qa-main .qa-dmap-legend')) && /เลยกำหนด 0/.test(await page.textContent('#qa-main .qa-dmap-legend')), 'legend counts follow the floor');
  await pick('all'); ok(await dots() === 3, 'ทุกชั้น: 3 pins');

  console.log('\n[1: the category view lists its sub-items by floor]');
  await hash('#/cat/' + encodeURIComponent('เหล็กเสริม'));
  const secs = await S(() => [...document.querySelectorAll('#qa-main .qa-catfl')].map(s => s.dataset.zone));
  const zorder = await S(() => window.__qcApp.model().channels.filter(c => c.kind === 'zone').map(c => c.name));
  ok(JSON.stringify(secs) === JSON.stringify(['ฐานราก', 'ชั้น 1', 'ชั้น 2', 'หลังคา']), 'ฐานราก › ชั้น 1 › ชั้น 2 › หลังคา (' + secs.join(',') + '; project order ' + zorder.join(',') + ')');

  console.log('\n[2: swipe on the sub-item page]');
  const z2 = await S(() => window.__qcApp.model().channels.find(c => c.kind === 'zone' && c.name === 'ชั้น 2').id);
  await hash('#/c/' + encodeURIComponent(z2)); await page.waitForTimeout(400);
  const cards = await S(() => [...document.querySelectorAll('#qa-main .zb-open .qs-item')].map(n => n.dataset.item));
  ok(cards.length === 2, 'the 2 open items are swipe cards (' + cards.join(',') + ')');
  ok(await S(() => { const h = document.querySelector('#qa-main .zb-open .qs-hint'); return !!h && getComputedStyle(h).display !== 'none'; }), 'phone: the hint “ปัดซ้าย = มอบหมาย · ปัดขวา = ผ่าน”');
  ok(await S(() => !!document.querySelector('#qa-main .zb-open .qs-acts [data-act="pass"]') && !!document.querySelector('#qa-main .zb-open .qs-acts [data-act="assign"]')), 'the same actions as buttons (mouse / keyboard)');
  const sel = '#qa-main .zb-open .qs-item[data-item="' + cards[0] + '"] .qs-card';
  const rres = id => S(id => { const [doc, it] = id.split('/'); const x = (window.__qcDocs().find(r => r.id === doc) || { data: { items: [] } }).data.items.find(i => i.id === it); return x ? x.rres || '' : '?'; }, id);
  await swipe(sel, 260); await page.waitForTimeout(300);
  ok(await S(s => document.querySelector(s).closest('.qs-item').classList.contains('qs-gone'), sel), 'swipe right: the item leaves the list');
  ok(await S(() => !!document.querySelector('.qc-snack button')), 'a snackbar offers เลิกทำ');
  await page.click('.qc-snack button'); await page.waitForTimeout(5400);
  ok(await S(s => !document.querySelector(s).closest('.qs-item').classList.contains('qs-gone'), sel) && await rres(cards[0]) === '', 'เลิกทำ: back, nothing saved');
  await swipe(sel, 260); await page.waitForTimeout(5800);
  ok(await rres(cards[0]) === 'ok', 'swipe right, no undo: saved as passed on recheck');
  ok(await until(c => !document.querySelector('#qa-main .zb-open .qs-item[data-item="' + c + '"]'), cards[0]), 'gone from the sub-item page');
  ok(await noHScroll(), 'sub-item page fits 390 px');

  console.log('\n[3: backup ZIP carries the material library and work-form files]');
  const B = await S(async (pdf) => {
    const L = window.QCLIB, key = L.keyFor('อาคารทดสอบชั้น');
    const f1 = await L.upload(new File([pdf], 'mill-cert.pdf', { type: 'application/pdf' }));
    const e = await L.add(key, { kind: 'cert', mat: 'เหล็กเสริม', title: 'ใบรับรอง SD40', lot: 'L-1', files: [f1] });
    const f2 = await L.upload(new File([pdf + '%report-only'], 'slump.pdf', { type: 'application/pdf' }));
    const db = await window.claude.use('db'), now = new Date().toISOString();
    await db.collection('data/users/local').doc('g2').set({ v: 2, meta: { project: 'อาคารทดสอบชั้น', docno: 'G-2', date: '2026-12-01', wf: 'เหล็กเสริม',
      wfdocs: { millCert: { ok: true, ph: [], lib: [{ id: e.id, l: 'ใบรับรอง SD40' }], f: [{ a: f2.a, n: 'slump.pdf', t: 'application/pdf', s: f2.s }] } } }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [{ id: 'k1', loc: 'ชั้น 1 · เสา', chk: 'ตรวจ', res: 'ok', note: '', cat: 'เหล็กเสริม', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }] });
    const records = window.__qcDocs().map(r => ({ id: r.id, data: r.data }));
    const r = await QC.buildBackup({ records, folders: [], trashRecs: [], trashFolders: [], source: 'pwa', zones: QC.zonesAll(), matlib: QC.matlibAll(),
      getPhoto: id => fetch('./_blob/' + id).then(x => { if (!x.ok) throw new Error('http'); return x.blob() }) });
    const z = await QC.readZip(r.blob), dj = JSON.parse(await (await z.read('data.json')).text());
    window.__bk = r.blob;
    return { lib: e.id, f1: f1.a, f2: f2.a, names: z.names, files: dj.files, matlib: dj.matlib, counts: r.counts, missing: r.missing,
      pdfHead: await (await z.read('files/' + f1.a + '.pdf')).slice(0, 4).text() };
  }, PDF);
  ok(B.names.indexOf('files/' + B.f1 + '.pdf') >= 0 && B.names.indexOf('files/' + B.f2 + '.pdf') >= 0, 'files/: the library PDF and the report-only PDF');
  ok(B.pdfHead === '%PDF' && B.files.every(f => f.mime === 'application/pdf'), 'stored as PDF, listed in data.files');
  ok(Object.keys(B.matlib).length === 1 && B.matlib[Object.keys(B.matlib)[0]].some(e => e.id === B.lib), 'data.matlib holds the project\'s library entries');
  ok(B.counts.files === 2 && B.counts.matlib === 1 && B.missing === 1, 'counts: 2 files · 1 library entry · only the (test) drawing image missing (' + JSON.stringify(B.counts) + ' missing ' + B.missing + ')');
  /* this device loses everything, then the backup is imported */
  await S(async (b) => {
    const as = await window.claude.use('assets'); await as.delete(b.f1); await as.delete(b.f2);
    Object.keys(localStorage).filter(k => k.indexOf('qc-matlib:') === 0).forEach(k => localStorage.removeItem(k));
    const db = await window.claude.use('db'); await db.collection('data/users/local').doc('g2').delete();
  }, B);
  ok(await S(async b => !(await window.__qcBlob(b.f1)) && !(await window.__qcBlob(b.f2)), B), 'wiped: no files, no library, no report');
  const msg = await S(async () => { let last = ''; await window.__qcImport(new File([window.__bk], 'qc-backup-test.zip', { type: 'application/zip' }), t => { last = t }); return last; });
  ok(/นำเข้าแล้ว/.test(msg) && /ไฟล์แนบใหม่ 2/.test(msg) && /คลังเอกสารวัสดุ 1/.test(msg), 'import says what came back: ' + msg);
  const R = await S(async b => {
    const x1 = await window.__qcBlob(b.f1), x2 = await window.__qcBlob(b.f2), key = QCLIB.keyFor('อาคารทดสอบชั้น'), l = await QCLIB.list(key), g2 = window.__qcGetDoc('g2');
    return { t1: x1 && x1.type, h1: x1 && await x1.slice(0, 4).text(), t2: x2 && x2.type, lib: l.some(e => e.id === b.lib), wf: !!(g2 && g2.meta.wfdocs && g2.meta.wfdocs.millCert.f[0].a === b.f2 && g2.meta.wfdocs.millCert.lib[0].id === b.lib), used: QCLIB.usedIn(b.lib).length };
  }, B);
  ok(R.t1 === 'application/pdf' && R.h1 === '%PDF' && R.t2 === 'application/pdf', 'both PDFs back in the file store as PDFs (the photo check did not reject them)');
  ok(R.lib && R.wf && R.used === 1, 'library entry back, the report points at it and its own PDF (ใช้ในรายงาน 1)');
  const again = await S(async () => { let last = ''; await window.__qcImport(new File([window.__bk], 'b.zip'), t => { last = t }); return { last, n: (JSON.parse(Object.keys(localStorage).filter(k => k.indexOf('qc-matlib:n:') === 0).map(k => localStorage.getItem(k))[0]) || []).length }; });
  ok(again.n === 1, 'importing the same backup again adds nothing to the library (union by id)');
  /* a backup from before (no files, no matlib) still imports */
  const old = await S(async () => {
    const data = { format: 'qc-inspection-backup', version: 1, exportedAt: new Date().toISOString(), source: 'pwa', projects: [{ id: 'P1', name: 'โครงการเก่า' }], parties: [], folders: [],
      inspections: [{ id: 'old1', projectId: 'P1', docno: 'OLD-1', date: '2026-11-01', updatedAt: '2026-11-01T00:00:00Z', createdAt: '2026-11-01T00:00:00Z' }],
      items: [{ id: 'o1', inspectionId: 'old1', order: 0, loc: 'ชั้น 1', chk: 'ตรวจ', res: 'ok', note: '', cat: '', ref: '', before: [], after: [] }], photos: [] };
    const zip = await QC.makeZip([{ name: 'data.json', blob: new Blob([JSON.stringify(data)], { type: 'application/json' }) }]);
    let last = ''; await window.__qcImport(new File([zip], 'old.zip'), t => { last = t }); return { last, doc: !!window.__qcGetDoc('old1') };
  });
  ok(old.doc && /นำเข้าแล้ว 1 ฉบับ/.test(old.last), 'an older backup (no data.files / data.matlib) still imports: ' + old.last);

  console.log('\n[4 offline: ใช้ในรายงาน = reports on this device]');
  ok(await S(b => QCLIB.usedIn(b.lib).every(r => r.shared === false), B), 'offline entries are this device\'s reports');

  console.log('\n[5: the sample project is marked, not told by its name]');
  /* a project made before this change, named like the sample: the prefix still decides */
  await S(() => { const a = JSON.parse(localStorage.getItem('qc-loc-projects') || '[]'); a.push('โครงการตัวอย่าง · อาคาร 8 ชั้น (ลบได้)'); localStorage.setItem('qc-loc-projects', JSON.stringify(a)); window.__qcApp.reload(); });
  await page.waitForTimeout(800);
  ok(await S(() => window.__qcApp.isSample(window.__qcApp.model().projects.find(p => p.name === 'โครงการตัวอย่าง · อาคาร 8 ชั้น (ลบได้)'))), 'an old sample (no mark, the sample\'s name): still a sample');
  ok(await S(n => !window.__qcApp.isSample(window.__qcApp.model().projects.find(p => p.name === n)), PJ), 'an ordinary project: not a sample');
  /* a real project that happens to start like the sample's name */
  await hash('#/newproject');
  await page.fill('input[aria-label="ชื่อโครงการ"]', 'โครงการตัวอย่างบ้านคุณสมชาย'); await page.fill('input[aria-label="จำนวนชั้น"]', '2');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(2500);
  const real = await S(() => { const p = window.__qcApp.model().projects.find(x => x.name === 'โครงการตัวอย่างบ้านคุณสมชาย'); return { id: p && p.id, s: p && window.__qcApp.isSample(p), cur: window.__qcApp.model().project, band: !!document.getElementById('qa-sample-bar') }; });
  ok(real.id && real.s === false && !real.band, 'a real project named “โครงการตัวอย่าง…” made in “สร้างโครงการ”: no sample band');
  /* the sample made with the button: marked on this device */
  await S(() => localStorage.removeItem('qc-loc-projects')); await S(() => { const a = JSON.parse(localStorage.getItem('qc-loc-projects') || '[]').filter(n => n.indexOf('โครงการตัวอย่าง · ') !== 0); localStorage.setItem('qc-loc-projects', JSON.stringify(a.concat(['โครงการตัวอย่างบ้านคุณสมชาย']))); window.__qcApp.reload(); });
  await page.waitForTimeout(600); await hash('#/today');
  const tryB = await until(() => !!document.getElementById('qa-sample-try'), null, 4000);
  if (!tryB) console.log(await S(() => JSON.stringify({ h: location.hash, cur: window.__qcApp.model().project, docs: window.__qcApp.model().docs.length, ps: window.__qcApp.model().projects.map(p => p.name), main: document.getElementById('qa-main').textContent.slice(0, 300) })));
  ok(tryB, 'an empty project offers “ลองกับโครงการตัวอย่าง”');
  if (tryB) {
    await page.click('#qa-sample-try'); await page.waitForTimeout(3500);
    const sp = await S(() => { const M = window.__qcApp.model(), p = M.projects.find(x => x.id === M.project); return { id: p && p.id, name: p && p.name, marks: JSON.parse(localStorage.getItem('qa-sample-ids') || '[]'), band: !!document.getElementById('qa-sample-bar') }; });
    ok(sp.marks.indexOf(sp.id) >= 0 && sp.band, 'made with the button: its id is marked on this device and the band shows (' + sp.name + ')');
    await page.click('#qa-sample-del'); await page.waitForTimeout(400);
    const okb = await S(() => { const b = [...document.querySelectorAll('.qc-ask button')].find(x => /ลบโครงการตัวอย่าง/.test(x.textContent)); if (b) b.click(); return !!b; });
    await page.waitForTimeout(1500);
    ok(okb && await S(id => JSON.parse(localStorage.getItem('qa-sample-ids') || '[]').indexOf(id) < 0, sp.id), 'deleting the sample clears its mark');
  }
  ok(errs.length === 0, 'no page errors offline' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await ctx.close();

  /* ---------------- online (fake server) ---------------- */
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['ชั้น 1', 'ชั้น 2'] })); sessionStorage.setItem('fk-schema', '29'); });
  await ctx.addInitScript(FAKE);
  page = await ctx.newPage(); errs = [];
  page.on('pageerror', e => errs.push(e.message));
  S = (f, a) => page.evaluate(f, a);
  await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await until(() => location.hash === '#/welcome', null, 3000);
  if (await S(() => location.hash === '#/welcome')) { await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300); }
  await S(() => { window.__fake.S.w = window.__fake.S.w || {}; });
  await S(() => { const w = window.__fake.S.w; if (w.my) w.my.p1 = ['pm']; }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800);

  console.log('\n[4 online: ใช้ในรายงาน counts the team\'s reports]');
  await S(() => { window.__fake.addShared('sh1', 'TEAM-1', null); window.__fake.S.insp.sh1.meta.wfdocs = { millCert: { ok: true, ph: [], lib: [{ id: 'mlTEAM', l: 'ใบรับรองของทีม' }] } }; });
  await S(async () => { const db = await window.claude.use('db'), uid = await (await window.claude.use('user')).id(), now = new Date().toISOString();
    await db.collection('data/users/' + uid).doc('own1').set({ v: 2, meta: { project: 'Tower A', docno: 'OWN-1', date: '2026-12-01', wfdocs: { millCert: { ok: true, ph: [], lib: [{ id: 'mlTEAM', l: 'x' }] } } }, sign: {}, createdAt: now, updatedAt: now, rev: 1, items: [] }); });
  await S(() => { window.__qcOnline.sync(); }); await page.waitForTimeout(2500);
  const used = await until(() => QCLIB.usedIn('mlTEAM').length === 2, null, 8000);
  const u = await S(() => QCLIB.usedIn('mlTEAM'));
  ok(used && u.some(r => r.shared) && u.some(r => !r.shared), 'own report + a teammate\'s report: ใช้ใน 2 รายงาน (' + u.map(r => r.title + (r.shared ? ' (ทีม)' : '')).join(', ') + ')');
  ok(await S(() => QCLIB.usedIn('mlNONE').length === 0), 'an entry nobody points at: 0');

  console.log('\n[5 online: the mark travels in the project calendar]');
  ok(await S(() => window.__qcApp.calConf({ sample: true, a3: 'off' }).sample === true && window.__qcApp.calConf({ sample: false }).sample === false && window.__qcApp.calConf({}).sample === undefined), 'calConf keeps sample (like a3), so saving the work calendar does not drop it');
  ok(await S(() => !document.getElementById('qa-sample-bar')), 'Tower A (no mark): no sample band');
  await S(() => window.__qcWS.setCalendar({ sample: true }, 'p1'));
  /* the fake keeps its workspace tables in memory: store them, so the reload is “another device” on the same server */
  await S(() => { const x = JSON.parse(sessionStorage.getItem('fakeS')); x.w = JSON.parse(JSON.stringify(window.__fake.S.w)); sessionStorage.setItem('fakeS', JSON.stringify(x)); }); await S(() => { localStorage.removeItem('qa-sample-ids'); Object.keys(localStorage).filter(k => k.indexOf('qc-wsc:') === 0 && /cal:/.test(k)).forEach(k => localStorage.removeItem(k)); });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await S(() => { location.hash = '#/today' });
  ok(await until(() => !!document.getElementById('qa-sample-bar'), null, 6000), 'another device: sample:true in the calendar → the band shows, though the name is “Tower A”');
  ok(await S(() => JSON.parse(localStorage.getItem('qa-sample-ids') || '[]').indexOf('p1') >= 0), 'the mark is copied to this device (draws at once next time)');
  ok(errs.length === 0, 'no page errors online' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
