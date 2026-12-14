// Run: python3 -m http.server 8911 (repo root) & node tests/workforms.e2e.js [path]
// Work-specific inspection forms (design worktype-menu-system r3 §10, acceptance 7–8) + add-ons A3 (engineer licence at
// structural hold points) and A6 (use data from the previous floor). Offline app shell, then online with the fake server.
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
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
  const chks = () => S(() => [...document.querySelectorAll('#items .item textarea[aria-label="รายการตรวจ"]')].map(t => t.value));
  const wfv = k => S(k => { const n = document.querySelector('[data-wf="' + k + '"]'); return n ? n.value : null; }, k);
  async function setWf(k, v) { const n = page.locator('[data-wf="' + k + '"]'); if (await n.evaluate(e => e.tagName === 'SELECT')) await n.selectOption(v); else { await n.fill(v); await n.dispatchEvent('change'); } }
  async function pickForm(id) {
    await hash('#/'); await hash('#/new'); await page.waitForTimeout(800);
    if (!(await S(() => !!document.querySelector('#qh-sheet')))) { await S(() => window.__qcHome.picker()); await page.waitForTimeout(400); }
    await page.click('#qh-sheet button[data-form="' + id + '"]'); await page.waitForTimeout(1200);
    await until(() => window.__qcHome.view() === 'form');
  }

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);
  await hash('#/newproject');
  await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'house');
  await page.fill('input[aria-label="ชื่อโครงการ"]', 'บ้านฟอร์มเฉพาะงาน'); await page.fill('input[aria-label="จำนวนชั้น"]', '2');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(2500);

  console.log('\n[form picker: work forms grouped on top, record-only duplicates at the bottom]');
  await hash('#/'); await S(() => window.__qcHome.picker()); await page.waitForTimeout(400);
  const pk = await S(() => { const sh = document.querySelector('#qh-sheet'); const all = [...sh.querySelectorAll('.qh-lbl, button[data-form]')].map(n => n.getAttribute('data-form') || n.textContent.trim());
    return { all, groups: [...sh.querySelectorAll('[data-wfgroup]')].map(n => n.textContent.trim()), wf: sh.querySelectorAll('button[data-form^="wf:"]').length,
      icons: [...sh.querySelectorAll('button[data-form^="wf:"] .qh-ic svg')].every(s => s.innerHTML.length > 20), txt: sh.textContent }; });
  ok(pk.all[0] === 'ตรวจงานตามหมวด' && pk.groups.join('|') === 'งานโครงสร้าง|งานสถาปัตย์|งานระบบ|ส่งมอบ', 'top group “ตรวจงานตามหมวด”: ' + pk.groups.join(' / '));
  ok(pk.wf === 16 && pk.icons, '16 work forms, each with its own drawn icon');
  ok(/แบบฟอร์มตรวจงานก่อสร้าง \(ทั่วไป\)/.test(pk.txt), 'general form stays, labelled (ทั่วไป)');
  const iOld = pk.all.indexOf('แบบฟอร์มเดิม (บันทึกอย่างเดียว)'), iDaily = pk.all.indexOf('daily');
  ok(iOld > iDaily && ['waterproof', 'pressure', 'elec', 'handover'].every(id => pk.all.indexOf(id) > iOld), 'กันซึม / ทดสอบแรงดันท่อ / ไฟฟ้าก่อนปิดฝ้า / ตรวจรับห้อง moved to the bottom group “แบบฟอร์มเดิม (บันทึกอย่างเดียว)”');
  ok(pk.all.indexOf('daily') > 0 && pk.all.indexOf('pour') > 0, 'other ready-made forms unchanged');
  await S(() => document.querySelector('#qh-sheet .qh-card > button.btn:last-child').click()); await page.waitForTimeout(300);

  console.log('\n[acceptance 7: plan task “ตรวจเหล็กคาน-พื้น” → แบบฟอร์มตรวจงานเหล็กเสริม]');
  await pickForm('qc-inspection');
  await S(() => { document.getElementById('m-task-w').hidden = false; document.getElementById('m-task').click(); });
  await until(() => !!document.querySelector('#phsheet-b .tp-row'));
  await page.click('#phsheet-b .tp-row:has-text("ตรวจเหล็กคาน-พื้น") >> nth=0'); await page.waitForTimeout(900);
  ok((await page.textContent('.top h1')).trim() === 'แบบฟอร์มตรวจงานเหล็กเสริม', 'form title “แบบฟอร์มตรวจงานเหล็กเสริม”');
  ok(await S(() => !document.getElementById('wf-card').hidden && /ข้อมูลเฉพาะงาน/.test(document.getElementById('wf-h').textContent)), '“ข้อมูลเฉพาะงาน” box shown after the project box');
  ok(await S(() => { const c = document.getElementById('wf-card'), p = document.getElementById('meta-box').closest('section'); return p.nextElementSibling === c; }), 'box sits right after “ข้อมูลโครงการ”');
  ok(await S(() => { const b = document.querySelector('#wf-body [data-wfstage="pre"]'); return b && b.getAttribute('aria-pressed') === 'true' && /H/.test(b.textContent); }), 'stage ก่อนเท (H) chosen from the task');
  const c1 = await chks();
  ok(c1.length === 6 && c1.some(x => /ระยะหุ้มคอนกรีต/.test(x)) && c1.some(x => /ระยะต่อทาบ/.test(x)), 'rebar checklist for the H stage (' + c1.length + ' checks)');
  ok(await S(() => ['steelGr', 'cover', 'grid', 'elem', 'dwg'].every(k => !!document.querySelector('[data-wf="' + k + '"]'))), 'fields: องค์อาคาร, กริดไลน์, ชั้นคุณภาพเหล็ก, ระยะหุ้ม, แบบอ้างอิง');
  ok(await S(() => /มม\./.test(document.querySelector('[data-wf="cover"]').parentNode.textContent)), 'number field shows its unit');
  ok(await S(() => !!document.querySelector('[data-wfdoc="millCert"]') && /ยังไม่แนบ/.test(document.getElementById('wf-body').textContent)), 'required attachment listed, missing one warned');
  ok(await S(() => document.getElementById('m-wf').value === 'เหล็กเสริม'), 'form type picker shows the work form');

  console.log('\n[acceptance 8: values persist; PDF; failed items follow the main form]');
  await setWf('steelGr', 'SD40'); await setWf('cover', '40'); await setWf('grid', 'C/2-3');
  await page.fill('#m-docno', 'RB-001');
  await page.locator('#items .item').nth(0).locator('.irow .seg button[data-k="fix"]').click(); await page.waitForTimeout(400);
  await page.locator('#items .item').nth(1).locator('.irow .seg button[data-k="ok"]').click(); await page.waitForTimeout(1500);
  const rid = await S(() => window.__qcForm.cur());
  const stored = await S(id => { const d = window.__qcGetDoc(id); return d && d.meta; }, rid);
  ok(stored && stored.wf === 'เหล็กเสริม' && stored.stage === 'pre' && stored.wfx.steelGr === 'SD40' && stored.wfx.cover === '40', 'saved in the report header: meta.wf, meta.stage, meta.wfx');
  const bk = await S(async id => {   /* backup → data.json keeps the work-form fields; import rebuilds them */
    const d = window.__qcGetDoc(id);
    const r = await QC.buildBackup({ records: [{ id, data: d }], folders: [], trashRecs: [], trashFolders: [], getPhoto: () => null });
    const z = await QC.readZip(r.blob), data = JSON.parse(await (await z.read('data.json')).text());
    const x = data.inspections[0].metaX || {}; return { wf: x.wf, stage: x.stage, gr: x.wfx && x.wfx.steelGr, dup: 'project' in x };
  }, rid);
  ok(bk.wf === 'เหล็กเสริม' && bk.stage === 'pre' && bk.gr === 'SD40' && !bk.dup, 'backup keeps form type, stage and work fields ' + JSON.stringify(bk));
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await S(id => window.__qcActions.openRecord(id).then(() => window.__qcHome.go('form')), rid); await page.waitForTimeout(800);
  ok((await page.textContent('.top h1')).trim() === 'แบบฟอร์มตรวจงานเหล็กเสริม' && await wfv('steelGr') === 'SD40' && await wfv('cover') === '40' && await wfv('grid') === 'C/2-3', 'after reload: title and work fields back');
  ok(await S(() => document.querySelectorAll('#items .item').length === 6), 'checklist kept');
  /* recheck of a failed item, exactly as in the main form */
  const r0 = page.locator('#items .item').nth(0);
  await r0.locator('.re .seg button[data-k="ok"]').click(); await page.waitForTimeout(1200);
  ok(await S(id => { const d = window.__qcGetDoc(id); return d.items[0].res === 'fix' && d.items[0].rres === 'ok' && !!d.items[0].rdate; }, rid), 'failed item rechecked (ผ่าน, dated) like the main form');
  await S(() => window.__qcActions.pdfBlob('full')); const html = await S(() => window.__qcLastPlanPages || '');
  ok(/แบบฟอร์มตรวจงานเหล็กเสริม/.test(html) && !/<h1>แบบฟอร์มตรวจงานก่อสร้าง<\/h1>/.test(html), 'PDF title is the work form');
  ok(/ข้อมูลเฉพาะงาน/.test(html) && /SD40/.test(html) && /40 มม\./.test(html) && /ก่อนเท/.test(html), 'PDF has the work box with values and stage');
  ok(/เอกสารที่ยังไม่แนบ: ใบรับรอง/.test(html), 'PDF lists the attachment still missing');
  await S(() => { document.querySelector('[data-wfdoc="millCert"]').click(); }); await page.waitForTimeout(600);
  await S(() => window.__qcActions.pdfBlob('full')); const html2 = await S(() => window.__qcLastPlanPages || '');
  ok(!/เอกสารที่ยังไม่แนบ/.test(html2) && /เอกสารแนบ: ใบรับรอง/.test(html2), 'ticked attachment → listed as attached, no missing line');

  console.log('\n[A3: H stage of a structural form needs the supervising engineer\'s licence]');
  const supBtn = () => S(() => { const b = document.querySelectorAll('.sign .box')[1].querySelector('.line button'); return b ? { t: b.textContent, d: b.disabled } : null; });
  let sb = await supBtn();
  ok(sb && sb.d && /ประเภทใบอนุญาตวิศวกร/.test(sb.t) && /เลขทะเบียน/.test(sb.t), 'supervisor sign button disabled and says what is missing: ' + (sb && sb.t));
  ok(await S(() => /ผู้ควบคุมงานต้องมีประเภทใบอนุญาตวิศวกร/.test(document.getElementById('wf-a3').textContent)), 'the work box explains the rule');
  await page.fill('input[data-path="sign.supervisor.name"]', 'วิศวกร ควบคุม'); await page.dispatchEvent('input[data-path="sign.supervisor.name"]', 'change');
  await page.selectOption('select[data-path="sign.supervisor.lt"]', 'สามัญวิศวกร'); await page.waitForTimeout(300);
  sb = await supBtn(); ok(sb && sb.d && /เลขทะเบียน/.test(sb.t) && !/ประเภท/.test(sb.t), 'type given → only the number is still missing');
  await page.fill('input[data-path="sign.supervisor.lic"]', 'สย.12345'); await page.dispatchEvent('input[data-path="sign.supervisor.lic"]', 'change'); await page.waitForTimeout(300);
  sb = await supBtn(); ok(sb && !sb.d && /เซ็นชื่อ/.test(sb.t), 'type + number → can sign');
  ok(await S(() => (JSON.parse(localStorage.getItem('qc-lic-book') || '{}')['วิศวกร ควบคุม'] || {}).lic === 'สย.12345'), 'number remembered for that person on this device');
  await page.fill('input[data-path="sign.supervisor.lic"]', ''); await page.dispatchEvent('input[data-path="sign.supervisor.lic"]', 'change'); await page.waitForTimeout(300);
  sb = await supBtn(); ok(sb && sb.d, 'number removed → blocked again');
  await page.uncheck('#wf-a3-on'); await page.waitForTimeout(300);
  sb = await supBtn(); ok(sb && !sb.d, 'project setting off → supervisor can sign without the number');
  ok(await S(() => localStorage.getItem('qc-a3:บ้านฟอร์มเฉพาะงาน') === 'off'), 'setting kept per project');
  await page.check('#wf-a3-on'); await page.waitForTimeout(200);
  /* recall: typing the remembered name again fills the number */
  await page.fill('input[data-path="sign.supervisor.name"]', 'วิศวกร ควบคุม'); await page.dispatchEvent('input[data-path="sign.supervisor.name"]', 'change'); await page.waitForTimeout(300);
  ok(await S(() => document.querySelector('input[data-path="sign.supervisor.lic"]').value === 'สย.12345'), 'remembered number filled back for that name');
  await page.locator('.sign .box').nth(1).locator('.line button').click(); await page.waitForTimeout(200);
  const cv = await page.locator('.sp-card canvas').boundingBox();
  await page.mouse.move(cv.x + 30, cv.y + 120); await page.mouse.down(); for (let k = 0; k < 8; k++) await page.mouse.move(cv.x + 30 + k * 30, cv.y + 120 + (k % 2 ? -40 : 40)); await page.mouse.up();
  await page.locator('.sp-card button:has-text("บันทึกลายเซ็น")').click(); await page.waitForTimeout(800);
  await S(() => window.__qcActions.pdfBlob('full')); const html3 = await S(() => window.__qcLastPlanPages || '');
  ok(/สามัญวิศวกร เลขทะเบียน สย\.12345/.test(html3), 'PDF prints licence type + number under the signature');
  ok(await S(() => document.getElementById('m-wf').disabled), 'form type cannot change once signed');
  /* a non-hold stage of a structural form does not ask */
  await pickForm('wf:คอนกรีต');
  ok((await page.textContent('.top h1')).trim() === 'แบบฟอร์มตรวจงานคอนกรีต' && await S(() => !!document.querySelector('#wf-body [data-wfstage="during"]')), 'concrete form from the picker, stages to choose');
  await page.click('#wf-body [data-wfstage="during"]'); await page.waitForTimeout(500);
  ok((await chks()).length === 3 && !(await S(() => !!document.getElementById('wf-a3'))), 'ระหว่างเท (W): 3 checks, no licence rule');

  console.log('\n[A6: concrete floor 2 uses the data of floor 1]');
  await pickForm('wf:คอนกรีต');
  const zones = await S(() => [...document.querySelectorAll('#m-zone option')].map(o => o.value).filter(Boolean));
  const z1 = zones.find(z => /ชั้น 1/.test(z)), z2 = zones.find(z => /ชั้น 2/.test(z));
  await page.selectOption('#m-zone', z1); await page.waitForTimeout(300);
  await page.click('#wf-body [data-wfstage="pre"]'); await page.waitForTimeout(400);
  await setWf('plant', 'ซีแพค บางนา'); await setWf('fc', '240'); await setWf('slump', '10'); await setWf('dn', 'DN-7781'); await setWf('vol', '12.5'); await setWf('tStart', '2026-12-10T08:30'); await setWf('cure', 'บ่มน้ำ / ขังน้ำ');
  await page.fill('#m-docno', 'CN-F1'); await page.waitForTimeout(1500);
  await pickForm('wf:คอนกรีต');
  await page.selectOption('#m-zone', z2); await page.waitForTimeout(500);
  ok(await wfv('plant') === '' , 'another zone: nothing filled by itself');
  await setWf('fc', '280'); await page.waitForTimeout(300);
  const cb = page.locator('#wf-carry');
  ok(await cb.count() === 1 && new RegExp('ใช้ข้อมูลจาก ' + z1).test(await cb.textContent()), 'button “' + (await cb.textContent()).trim() + '”');
  await cb.click(); await page.waitForTimeout(500);
  ok(await wfv('plant') === 'ซีแพค บางนา' && await wfv('slump') === '10' && await wfv('cure') === 'บ่มน้ำ / ขังน้ำ', 'plant, slump, curing filled');
  ok(await wfv('dn') === '' && await wfv('vol') === '' && await wfv('tStart') === '', 'delivery note, volume, time not copied');
  ok(await wfv('fc') === '280', 'field already typed (strength 280) not overwritten');
  /* 10.3: a new report in the same zone starts from the last values of that zone */
  await page.waitForTimeout(1200);
  await pickForm('wf:คอนกรีต');
  await page.selectOption('#m-zone', z1); await page.waitForTimeout(500);
  ok(await wfv('plant') === 'ซีแพค บางนา' && await wfv('fc') === '240' && await wfv('dn') === '', 'same zone: last values are the defaults (no delivery note)');

  console.log('\n[change the form type while unsigned; values of the old type kept]');
  await page.selectOption('#m-wf', 'เหล็กเสริม'); await page.waitForTimeout(400);
  ok((await page.textContent('.top h1')).trim() === 'แบบฟอร์มตรวจงานเหล็กเสริม' && await S(() => !!document.querySelector('[data-wf="steelGr"]')), 'switched to rebar form');
  await page.selectOption('#m-wf', 'คอนกรีต'); await page.waitForTimeout(400);
  ok(await wfv('plant') === 'ซีแพค บางนา', 'back to concrete: its values are still there');
  await page.selectOption('#m-wf', ''); await page.waitForTimeout(400);
  ok((await page.textContent('.top h1')).trim() === 'แบบฟอร์มตรวจงานก่อสร้าง' && await S(() => document.getElementById('wf-card').hidden), 'general form: no work box');

  console.log('\n[masonry: works with the combined category and the split one]');
  ok(await S(() => { const W = window.QCWF; return W.get('งานก่ออิฐ / ฉาบ', 'ตรวจผนังก่อและช่องเปิดก่อนฉาบ').title === 'แบบฟอร์มตรวจงานก่ออิฐ' && W.get('งานก่ออิฐ / ฉาบ', 'ฉาบ ชั้น 2').title === 'แบบฟอร์มตรวจงานฉาบ' && W.get('งานก่ออิฐ').id === 'งานก่ออิฐ' && W.get('งานฉาบ').id === 'งานฉาบ'; }), 'combined name → masonry (plastering task → plastering form); split names map directly');
  await pickForm('qc-inspection');
  await S(() => { document.getElementById('m-task-w').hidden = false; document.getElementById('m-task').click(); });
  await until(() => !!document.querySelector('#phsheet-b .tp-row'));
  await page.click('#phsheet-b .tp-row:has-text("ตรวจแนวผนัง ช่องเปิด เสาเอ็น-ทับหลัง") >> nth=0'); await page.waitForTimeout(900);
  ok((await page.textContent('.top h1')).trim() === 'แบบฟอร์มตรวจงานก่ออิฐ', 'task “ตรวจแนวผนัง ช่องเปิด…” (template since step 1) → แบบฟอร์มตรวจงานก่ออิฐ');
  const mc = await chks();
  ok(mc.length >= 5 && mc.some(x => /แนวและระดับผนัง/.test(x)) && !mc.some(x => /ผิวฉาบ/.test(x)), 'masonry checklist (' + mc.length + ' checks, no plastering checks)');

  console.log('\n[layout: phone 390×844 dark]');
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(300);
  const lay = await S(() => { const b = document.getElementById('wf-card'), r = b.getBoundingClientRect(); const small = [...b.querySelectorAll('button,input:not([type=checkbox]):not([type=file]),select')].filter(n => n.offsetParent && n.getBoundingClientRect().height < 43.5).length;
    return { over: r.right > window.innerWidth + 1 || document.documentElement.scrollWidth > window.innerWidth + 1, small }; });
  ok(!lay.over, 'work box fits the phone width');
  ok(lay.small === 0, 'targets ≥ 44 px (' + lay.small + ' smaller)');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await ctx.close();

  console.log('\n[online: the header JSON round-trips through the server]');
  ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.addInitScript(() => { try { localStorage.setItem('qa-shell', 'off'); } catch (e) {} });
  await ctx.addInitScript(FAKE);
  page = await ctx.newPage(); const oerr = [];
  page.on('pageerror', e => oerr.push(e.message));
  await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  await page.click('button.qh-tile.primary'); await page.click('#qh-sheet [data-form="wf:เหล็กเสริม"]'); await page.waitForTimeout(800);
  ok((await page.textContent('.top h1')).trim() === 'แบบฟอร์มตรวจงานเหล็กเสริม' && (await chks()).length === 6, 'rebar form from the picker (one stage → checklist loaded)');
  await page.fill('#m-project', 'Tower A'); await page.fill('#m-docno', 'ON-RB-1');
  await setWf('steelGr', 'SD50'); await setWf('cover', '25'); await setWf('grid', 'B/1-2');
  const o0 = page.locator('#items .item').nth(0);
  await o0.locator('textarea[aria-label="ตำแหน่ง"]').fill('คาน B1');
  await o0.locator('button[data-k="fix"]').first().click(); await page.waitForTimeout(400);
  const sel = o0.locator('select[aria-label^="มอบหมายรายการที่ 1"]');
  ok(await sel.count() === 1, 'failed item can be assigned (same as the main form)');
  await sel.selectOption({ label: 'เฮดแมน สมศักดิ์ (เฮดแมน)' });
  ok(await until(() => Object.values(window.__fake.S.insp).some(h => h.docno === 'ON-RB-1' && h.meta.wf === 'เหล็กเสริม' && h.meta.stage === 'pre' && h.meta.wfx && h.meta.wfx.steelGr === 'SD50' && h.meta.wfx.cover === '25'), undefined, 12000), 'server header has meta.wf, meta.stage, meta.wfx');
  ok(await until(() => Object.values(window.__fake.S.items).some(i => i.loc === 'คาน B1' && i.assignee_id === window.__fake.HM), undefined, 12000), 'assignment reached the server');
  /* another device changes a value on the server → shows here */
  await S(() => { const h = Object.values(window.__fake.S.insp).find(h => h.docno === 'ON-RB-1'); h.meta = Object.assign({}, h.meta, { wfx: Object.assign({}, h.meta.wfx, { dwg: 'S-201' }) }); h.rev++; h.updated_at = new Date(Date.now() + 5000).toISOString(); window.__fake.fire(); });
  ok(await until(() => { const n = document.querySelector('[data-wf="dwg"]'); return n && n.value === 'S-201'; }, undefined, 12000), 'value typed on another device arrives in the work box');
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  const oid = await S(() => (Object.values(window.__fake.S.insp).find(h => h.docno === 'ON-RB-1') || {}).id);
  await S(id => window.__qcActions.openRecord(id), oid); await page.waitForTimeout(800);
  ok(await wfv('steelGr') === 'SD50' && await wfv('grid') === 'B/1-2' && (await page.textContent('.top h1')).trim() === 'แบบฟอร์มตรวจงานเหล็กเสริม', 'after reload (online) the work form and its values are back');
  ok(oerr.length === 0, 'no page errors online' + (oerr.length ? ': ' + oerr.slice(0, 3).join(' | ') : ''));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
