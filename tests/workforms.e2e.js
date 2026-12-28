// Run: python3 -m http.server 8911 (repo root) & node tests/workforms.e2e.js [path]
// Work-specific inspection forms (design worktype-menu-system r3 §10, acceptance 7–8) + add-ons A3 (engineer licence at
// structural hold points) and A6 (use data from the previous floor). Offline app shell, then online with the fake server.
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
const { newProject } = require('./np.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  let ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  let page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  let T = require('./rep.js')(page); const info = async i => { await hash('#/'); await hash('#/reports/info/' + i); await page.waitForSelector('#rep-zone'); };
  const names = async i => (await T.doc(i)).items.map(x => x.chk).filter(Boolean), html = async i => (await T.pdf(i)).html;
  const wfv = k => S(k => { const n = document.querySelector('[data-wf="' + k + '"]'); return n ? n.value : null; }, k);
  async function setWf(k, v) { const n = page.locator('[data-wf="' + k + '"]'); if (await n.evaluate(e => e.tagName === 'SELECT')) await n.selectOption(v); else { await n.fill(v); await n.dispatchEvent('change'); } }
  async function pickForm(id) { await hash('#/tasks/forms'); await S(f => { const b = document.querySelector('#qa-main [data-form="' + f + '"]'); b.closest('details') && (b.closest('details').open = true); b.click(); }, id); await until(() => /^#\/reports\/info\//.test(location.hash) && !!document.querySelector('#rep-zone')); return decodeURIComponent((await S(() => location.hash)).split('/')[3]); }

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);
  await hash('#/newproject');
  await newProject(page, { tpl: 'house', name: 'บ้านฟอร์มเฉพาะงาน', floors: 2 }); await page.waitForTimeout(2500);

  console.log('\n[form picker: work forms by group]');
  await hash('#/tasks/forms');
  const pk = await S(() => ({ groups: [...document.querySelectorAll('#qa-main .u2-grp')].map(n => n.textContent.trim().slice(0, 40)), wf: document.querySelectorAll('#qa-main [data-form^="wf:"]').length, all: [...document.querySelectorAll('#qa-main [data-form]')].map(n => n.getAttribute('data-form')) }));
  ok(['งานโครงสร้าง', 'งานสถาปัตย์', 'งานระบบ', 'ส่งมอบ'].every(g => pk.groups.some(x => x.indexOf(g) === 0)), 'by kind of work: ' + pk.groups.join(' / '));
  ok(pk.wf === 16, '16 work forms'); ok(['qc-inspection', 'safety', 'daily', 'pour', 'material', 'waterproof', 'pressure', 'elec', 'handover'].every(f => pk.all.indexOf(f) >= 0), 'the general form and the ready-made forms are still there');

  console.log('\n[acceptance 7: plan task “ตรวจเหล็กคาน-พื้น” → แบบฟอร์มตรวจงานเหล็กเสริม]');
  const ts = await S(() => window.__qcApp.planTasks()), task = re => ts.filter(t => re.test(t.name))[0].id;
  const rid = await pickForm('qc-inspection'); await page.waitForFunction(() => document.querySelectorAll('#rep-task option').length > 5); await page.selectOption('#rep-task', task(/^ตรวจเหล็กคาน-พื้น/)); await page.waitForTimeout(900);
  let d = await T.doc(rid); ok(d.meta.wf === 'เหล็กเสริม' && await S(() => document.getElementById('rep-wf').value === 'เหล็กเสริม'), 'the task opens the rebar form');
  ok(d.meta.stage === 'pre' && await S(() => /H/.test(document.querySelector('#rep-stage').selectedOptions[0].textContent) || /หยุดรอ/.test(document.querySelector('#rep-stage').selectedOptions[0].textContent)), 'stage ก่อนเท (hold point) chosen from the task');
  const c1 = await names(rid); ok(c1.length === 6 && c1.some(x => /ระยะหุ้มคอนกรีต/.test(x)) && c1.some(x => /ระยะต่อทาบ/.test(x)), 'rebar checklist for the H stage (' + c1.length + ' checks)');
  ok(await S(() => ['steelGr', 'cover', 'grid', 'elem', 'dwg'].every(k => !!document.querySelector('[data-wf="' + k + '"]'))), 'boxes: องค์อาคาร, กริดไลน์, ชั้นคุณภาพเหล็ก, ระยะหุ้ม, แบบอ้างอิง');
  ok(await S(() => /มม\./.test(document.querySelector('[data-wf="cover"]').closest('.u2-f').textContent)), 'number box shows its unit');
  ok(await S(() => !!document.querySelector('[data-doc="millCert"]') && /ยังไม่แนบ/.test(document.getElementById('rep-miss').textContent)), 'required attachment listed, missing one warned');

  console.log('\n[acceptance 8: values persist; PDF]');
  await setWf('steelGr', 'SD40'); await setWf('cover', '40'); await setWf('grid', 'C/2-3'); await T.meta(rid, { docno: 'RB-001' }); await T.item(rid, 0, { res: 'fix' }); await T.item(rid, 1, { res: 'ok' });
  const stored = (await T.doc(rid)).meta; ok(stored.wf === 'เหล็กเสริม' && stored.stage === 'pre' && stored.wfx.steelGr === 'SD40' && stored.wfx.cover === '40', 'saved in the report header: meta.wf, meta.stage, meta.wfx');
  const bk = await S(async id => {   /* backup → data.json keeps the work-form fields; import rebuilds them */
    const d = window.__qcGetDoc(id);
    const r = await QC.buildBackup({ records: [{ id, data: d }], folders: [], trashRecs: [], trashFolders: [], getPhoto: () => null });
    const z = await QC.readZip(r.blob), data = JSON.parse(await (await z.read('data.json')).text());
    const x = data.inspections[0].metaX || {}; return { wf: x.wf, stage: x.stage, gr: x.wfx && x.wfx.steelGr, dup: 'project' in x };
  }, rid);
  ok(bk.wf === 'เหล็กเสริม' && bk.stage === 'pre' && bk.gr === 'SD40' && !bk.dup, 'backup keeps form type, stage and work fields ' + JSON.stringify(bk));
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await info(rid);
  ok(await wfv('steelGr') === 'SD40' && await wfv('cover') === '40' && await wfv('grid') === 'C/2-3' && (await names(rid)).length === 6, 'after reload: boxes and checklist back');
  let h = await html(rid);
  ok(/แบบฟอร์มตรวจงานเหล็กเสริม/.test(h) && !/<h1>แบบฟอร์มตรวจงานก่อสร้าง<\/h1>/.test(h), 'PDF title is the work form');
  ok(/ข้อมูลเฉพาะงาน/.test(h) && /SD40/.test(h) && /40 มม\./.test(h) && /ก่อนเท/.test(h), 'PDF has the work box with values and stage');
  ok(/เอกสารที่ยังไม่แนบ: ใบรับรอง/.test(h), 'PDF lists the attachment still missing');
  await page.check('[data-doc="millCert"] input[type=checkbox]'); await page.waitForTimeout(500); h = await html(rid);
  ok(!/เอกสารที่ยังไม่แนบ/.test(h) && /เอกสารแนบ: ใบรับรอง/.test(h), 'ticked attachment → listed as attached, no missing line');
  const cid = await pickForm('wf:คอนกรีต'); await page.selectOption('#rep-stage', 'during'); await page.waitForTimeout(500); ok((await names(cid)).length === 3, 'concrete form, ระหว่างเท (W): 3 checks');

  console.log('\n[A6: concrete floor 2 uses the data of floor 1]');
  const f1 = await pickForm('wf:คอนกรีต'), zones = await S(() => [...document.querySelectorAll('#rep-zone option')].map(o => o.value).filter(Boolean)), z1 = zones.find(z => /ชั้น 1/.test(z)), z2 = zones.find(z => /ชั้น 2/.test(z));
  await page.selectOption('#rep-zone', z1); await page.waitForTimeout(500); await page.selectOption('#rep-stage', 'pre'); await page.waitForTimeout(500);
  await setWf('plant', 'ซีแพค บางนา'); await setWf('fc', '240'); await setWf('slump', '10'); await setWf('dn', 'DN-7781'); await setWf('vol', '12.5'); await setWf('tStart', '2026-12-10T08:30'); await setWf('cure', 'บ่มน้ำ / ขังน้ำ'); await T.meta(f1, { docno: 'CN-F1' }); await T.doc(f1);
  await pickForm('wf:คอนกรีต'); await page.selectOption('#rep-zone', z2); await page.waitForTimeout(500);
  ok(await wfv('plant') === '', 'another zone: nothing filled by itself'); await setWf('fc', '280'); await page.waitForTimeout(400);
  const cb = page.locator('#qa-main button', { hasText: 'ใช้ข้อมูลจาก' }); ok(await cb.count() === 1 && (await cb.textContent()).indexOf('ใช้ข้อมูลจาก ' + z1) === 0, 'button “' + (await cb.textContent()).trim() + '”');
  await cb.click(); await page.waitForTimeout(600); ok(await wfv('plant') === 'ซีแพค บางนา' && await wfv('slump') === '10' && await wfv('cure') === 'บ่มน้ำ / ขังน้ำ', 'plant, slump, curing filled');
  ok(await wfv('dn') === '' && await wfv('vol') === '' && await wfv('tStart') === '', 'delivery note, volume, time not copied'); ok(await wfv('fc') === '280', 'field already typed (strength 280) not overwritten');
  /* 10.3: a new report in the same zone starts from the last values of that zone */
  const f3 = await pickForm('wf:คอนกรีต'); await page.selectOption('#rep-zone', z1); await page.waitForTimeout(600);
  ok(await wfv('plant') === 'ซีแพค บางนา' && await wfv('fc') === '240' && await wfv('dn') === '', 'same zone: last values are the defaults (no delivery note)');

  console.log('\n[change the form type while unsigned; values of the old type kept]');
  await page.selectOption('#rep-wf', 'เหล็กเสริม'); await page.waitForTimeout(500); ok(await S(() => !!document.querySelector('[data-wf="steelGr"]')), 'switched to rebar form');
  await page.selectOption('#rep-wf', 'คอนกรีต'); await page.waitForTimeout(500); ok(await wfv('plant') === 'ซีแพค บางนา', 'back to concrete: its values are still there');
  await page.selectOption('#rep-wf', ''); await page.waitForTimeout(500); ok(!(await S(() => document.querySelector('[data-wf]'))) && !(await T.doc(f3)).meta.wf, 'general form: no work box');

  console.log('\n[masonry: works with the combined category and the split one]');
  ok(await S(() => { const W = window.QCWF; return W.get('งานก่ออิฐ / ฉาบ', 'ตรวจผนังก่อและช่องเปิดก่อนฉาบ').title === 'แบบฟอร์มตรวจงานก่ออิฐ' && W.get('งานก่ออิฐ', '').title === 'แบบฟอร์มตรวจงานก่ออิฐ' && W.get('งานฉาบ', '').title === 'แบบฟอร์มตรวจงานฉาบ'; }), 'combined name → masonry (plastering task → plastering form); split names map directly');
  const bid = await pickForm('qc-inspection'); await page.waitForFunction(() => document.querySelectorAll('#rep-task option').length > 5); await page.selectOption('#rep-task', task(/ตรวจแนวผนัง ช่องเปิด/)); await page.waitForTimeout(900); const mc = await names(bid);
  ok((await T.doc(bid)).meta.wf === 'งานก่ออิฐ' && mc.length >= 5 && mc.some(x => /แนวและระดับผนัง/.test(x)) && !mc.some(x => /ผิวฉาบ/.test(x)), 'task “ตรวจแนวผนัง ช่องเปิด…” → masonry form and checklist (' + mc.length + ' checks, no plastering checks)');

  console.log('\n[layout: phone 390×844]');
  await page.setViewportSize({ width: 390, height: 844 }); await info(rid);
  const lay = await S(() => ({ over: document.documentElement.scrollWidth > window.innerWidth + 1, small: [...document.querySelectorAll('#qa-main button, #qa-main input:not([type=checkbox]):not([type=file]), #qa-main select')].filter(n => n.offsetParent && n.getBoundingClientRect().height < 43.5).map(n => n.outerHTML.slice(0, 60)) }));
  ok(!lay.over, 'fits the phone width'); ok(!lay.small.length, 'targets ≥ 44 px ' + lay.small.slice(0, 3).join(' '));
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await ctx.close();

  console.log('\n[online: the header JSON round-trips through the server]');
  ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.addInitScript(() => { try { localStorage.setItem('qa-welcomed', '1'); } catch (e) {} });
  await ctx.addInitScript(FAKE);
  page = await ctx.newPage(); const oerr = [];
  page.on('pageerror', e => oerr.push(e.message));
  await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  T = require('./rep.js')(page); const oid = await pickForm('wf:เหล็กเสริม');
  ok((await names(oid)).length === 6, 'rebar form from the picker (one stage → checklist loaded)');
  await T.meta(oid, { docno: 'ON-RB-1' }); await setWf('steelGr', 'SD50'); await setWf('cover', '25'); await setWf('grid', 'B/1-2'); await T.item(oid, 0, { loc: 'คาน B1', res: 'fix', asg: await S(() => window.__fake.HM), st: 'assigned' }); await T.doc(oid);
  ok(await until(() => Object.values(window.__fake.S.insp).some(h => h.docno === 'ON-RB-1' && h.meta.wf === 'เหล็กเสริม' && h.meta.stage === 'pre' && h.meta.wfx && h.meta.wfx.steelGr === 'SD50' && h.meta.wfx.cover === '25'), undefined, 12000), 'server header has meta.wf, meta.stage, meta.wfx');
  ok(await until(() => Object.values(window.__fake.S.items).some(i => i.loc === 'คาน B1' && i.assignee_id === window.__fake.HM), undefined, 12000), 'assignment reached the server');
  /* another device changes a value on the server → shows here */
  await S(() => { const h = Object.values(window.__fake.S.insp).find(h => h.docno === 'ON-RB-1'); h.meta = Object.assign({}, h.meta, { wfx: Object.assign({}, h.meta.wfx, { dwg: 'S-201' }) }); h.rev++; h.updated_at = new Date(Date.now() + 5000).toISOString(); window.__fake.fire(); });
  ok(await until(i => { const d = window.__qcForm.doc(i); return d && d.meta.wfx.dwg === 'S-201'; }, oid, 12000), 'value typed on another device arrives');
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await info(oid);
  ok(await wfv('steelGr') === 'SD50' && await wfv('grid') === 'B/1-2' && await wfv('dwg') === 'S-201', 'after reload (online) the work form and its values are back');
  ok(oerr.length === 0, 'no page errors online' + (oerr.length ? ': ' + oerr.slice(0, 3).join(' | ') : ''));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
