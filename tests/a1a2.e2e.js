// Run: python3 -m http.server 8911 (repo root) & node tests/a1a2.e2e.js [path]
// Add-ons A1 (inspection request → the work form; the report's result closes the request; failed → recheck → passes),
// A2 (compressive tests 7 / 28 days of a pour) and the concrete pre-pour check (formwork + rebar of the same sub-item).
// Offline app shell first (A2 + pre-pour), then online with the fake server (A1).
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
const { newProject } = require('./np.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  let ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  let page = await ctx.newPage(); let errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  async function setWf(k, v) { const n = page.locator('[data-wf="' + k + '"]'); if (await n.evaluate(e => e.tagName === 'SELECT')) await n.selectOption(v); else { await n.fill(v); await n.dispatchEvent('change'); } }
  async function pickForm(id) {
    await hash('#/'); await hash('#/new'); await page.waitForTimeout(800);   /* a new report of the open project (project name filled) */
    if (!(await S(() => !!document.querySelector('#qh-sheet')))) { await S(() => window.__qcHome.picker()); await page.waitForTimeout(400); }
    await page.click('#qh-sheet button[data-form="' + id + '"]'); await page.waitForTimeout(1200);
    await until(() => window.__qcHome.view() === 'form' && !!document.getElementById('m-project').value);
  }
  async function results(list) { for (let k = 0; k < list.length; k++) { await page.locator('#items .item').nth(k).locator('.irow .seg button[data-k="' + list[k] + '"]').click(); await page.waitForTimeout(100); } }
  const nItems = () => S(() => document.querySelectorAll('#items .item').length);
  async function signInspector() {
    await page.locator('.sign .box').first().locator('.line button').first().click(); await page.waitForTimeout(200);
    const cv = await page.locator('.sp-card canvas').boundingBox();
    await page.mouse.move(cv.x + 30, cv.y + 100); await page.mouse.down(); for (let k = 0; k < 6; k++) await page.mouse.move(cv.x + 40 + k * 30, cv.y + 100 + (k % 2 ? -30 : 30)); await page.mouse.up();
    await page.locator('.sp-card button:has-text("บันทึกลายเซ็น")').click(); await page.waitForTimeout(700);
  }
  const pdf = async () => { await S(() => window.__qcActions.pdfBlob('full')); return S(() => window.__qcLastPlanPages || ''); };

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);
  await hash('#/newproject');
  await newProject(page, { tpl: 'house', name: 'บ้านทดสอบ A1A2', floors: 2 }); await page.waitForTimeout(2500);
  const Z1 = 'เสา-คาน-พื้น ชั้น 1';

  console.log('\n[3: concrete before the pour — formwork and rebar of the same sub-item, from signed reports]');
  await pickForm('wf:คอนกรีต');
  await page.selectOption('#m-zone', Z1); await page.waitForTimeout(300);
  await page.click('#wf-body [data-wfstage="pre"]'); await page.waitForTimeout(500);
  await page.fill('#m-docno', 'CN-PRE'); await page.waitForTimeout(300);
  const cnPre = await S(() => window.__qcForm.cur());
  ok(await S(() => { const b = document.getElementById('wf-pp'); return !!b && b.querySelectorAll('.wf-pp-row.bad').length === 2; }), 'pre-pour box: แบบหล่อ and เหล็กเสริม not passed yet');
  ok(await S(() => /ยังไม่ผ่าน · ควรตรวจให้ผ่านก่อนเท/.test((document.getElementById('wf-pp-warn') || {}).textContent || '')), 'clear warning, saving goes on');
  ok(await until(id => { const d = window.__qcGetDoc(id); return d && d.meta.pp && d.meta.pp.zone === 'เสา-คาน-พื้น ชั้น 1' && d.meta.pp.r.length === 2; }, cnPre), 'the finding is kept in the report header (meta.pp)');
  let html = await pdf();
  ok(/ตรวจก่อนเท \(ระบบตรวจจากรายงานที่ลงนามแล้ว · เสา-คาน-พื้น ชั้น 1\)/.test(html) && /แบบหล่อ: ยังไม่มีรายงานตรวจ/.test(html) && /เทก่อนผ่าน/.test(html), 'PDF says the pre-pour check failed');

  /* formwork: passed and signed · rebar: one check to fix, signed */
  await pickForm('wf:แบบหล่อ / นั่งร้าน');
  await page.selectOption('#m-zone', Z1); await page.waitForTimeout(300);
  await page.click('#wf-body [data-wfstage="pre"]'); await page.waitForTimeout(400);
  await page.fill('#m-docno', 'FW-1'); await results(Array(await nItems()).fill('ok')); await signInspector();
  await pickForm('wf:เหล็กเสริม');
  await page.selectOption('#m-zone', Z1); await page.waitForTimeout(300);
  await page.fill('#m-docno', 'RB-1'); const n = await nItems(); await results(['fix'].concat(Array(n - 1).fill('ok'))); await signInspector();
  const rb = await S(() => window.__qcForm.cur()); await page.waitForTimeout(1200);
  await S(id => window.__qcActions.openRecord(id).then(() => window.__qcHome.go('form')), cnPre); await page.waitForTimeout(900);
  ok(await S(() => { const r = document.querySelector('#wf-pp [data-pp="fw"]'); return r && r.classList.contains('ok') && /FW-1/.test(r.textContent); }), 'formwork passed (FW-1)');
  ok(await S(() => { const r = document.querySelector('#wf-pp [data-pp="rb"]'); return r && r.classList.contains('bad') && /มีจุดค้าง/.test(r.textContent) && /RB-1/.test(r.textContent); }), 'rebar signed but a check is still open → not passed: ' + await S(() => (document.querySelector('#wf-pp [data-pp="rb"]') || {}).textContent));
  /* recheck the rebar item → passes */
  await S(id => window.__qcActions.openRecord(id).then(() => window.__qcHome.go('form')), rb); await page.waitForTimeout(800);
  await page.locator('#items .item').nth(0).locator('.re .seg button[data-k="ok"]').click(); await page.waitForTimeout(900);
  await S(id => window.__qcActions.openRecord(id).then(() => window.__qcHome.go('form')), cnPre); await page.waitForTimeout(900);
  ok(await S(() => document.querySelectorAll('#wf-pp .wf-pp-row.ok').length === 2 && !document.getElementById('wf-pp-warn')), 'after the recheck: both passed, no warning');
  html = await pdf();
  ok(/แบบหล่อ: ผ่านแล้ว · FW-1/.test(html) && /เหล็กเสริม: ผ่านแล้ว · RB-1/.test(html) && !/เทก่อนผ่าน/.test(html), 'PDF lists both as passed');
  await results(Array(await nItems()).fill('ok')); await signInspector();
  ok(await S(() => document.querySelectorAll('#wf-pp .wf-pp-row.ok').length === 2), 'signed: the finding at signing time stays');

  console.log('\n[A2: compressive tests 7 / 28 days of a pour]');
  await pickForm('wf:คอนกรีต');
  await page.selectOption('#m-zone', Z1); await page.waitForTimeout(300);
  await page.click('#wf-body [data-wfstage="during"]'); await page.waitForTimeout(400);
  await page.fill('#m-docno', 'CN-POUR'); await setWf('fc', '240'); await setWf('cyl', '6'); await setWf('tStart', '2026-11-01T08:30'); await setWf('elem', 'คาน-พื้น');
  const cn = await S(() => window.__qcForm.cur());
  ok(await S(() => /7 วัน \(ครบ 8 พ\.ย\. 69\) และ 28 วัน \(ครบ 29 พ\.ย\. 69\)/.test((document.getElementById('wf-cs-wait') || {}).textContent || '')), 'before signing: says which results will be due and when (pour + 7 / + 28)');
  await results(Array(await nItems()).fill('ok')); await signInspector();
  ok(await S(() => { const b = document.getElementById('wf-cs'); return b && b.querySelectorAll('.wf-cs-age').length === 2 && b.querySelectorAll('[data-age="7"] input[data-cs]').length === 3 && b.querySelectorAll('[data-age="28"] input[data-cs]').length === 3; }), 'signed: 7-day and 28-day results open, 3 samples each (6 on the form)');
  ok(await S(() => /เลยกำหนด/.test(document.querySelector('#wf-cs [data-age="7"] .wf-cs-st').textContent)), 'overdue result says so');
  await hash('#/tasks/cube'); await page.waitForTimeout(400);
  ok(await S(id => !!document.querySelector('#qa-main [data-cube="' + id + '"]') && /ผลกดคอนกรีต 7 วัน/.test(document.querySelector('#qa-main').innerText), cn), '“งานของฉัน” lists the test due');
  await hash('#/noti'); ok(await S(id => !!document.querySelector('#qa-main [data-cube="' + id + '"]'), cn), 'and the notifications page (due date passed)');
  await hash('#/tasks/cube'); await page.click('#qa-main [data-cube="' + cn + '"]');
  await page.waitForTimeout(1200);
  await until(() => window.__qcHome.view() === 'form' && !!document.getElementById('wf-cs'));
  for (const [j, v] of [['7:0', '170'], ['7:1', '180'], ['7:2', '175']]) { await page.fill('[data-cs="' + j + '"]', v); await page.dispatchEvent('[data-cs="' + j + '"]', 'change'); await page.waitForTimeout(150); }
  ok(await S(() => /73% ของที่สั่ง/.test(document.querySelector('#wf-cs [data-age="7"] .wf-cs-st').textContent)), '7 days: shown as % of the ordered strength (175 / 240 = 73%)');
  ok(await S(() => !/ผ่าน|ไม่ผ่าน/.test(document.querySelector('#wf-cs [data-age="7"] .wf-cs-st').textContent)), '7 days: no automatic pass / fail');
  ok(await until(id => { const d = window.__qcGetDoc(id); return d.meta.cs && d.meta.cs.d7 && d.meta.cs.d7.v.join() === '170,180,175'; }, cn), 'saved in the report header (meta.cs)');
  const items0 = await nItems();
  for (const [j, v] of [['28:0', '230'], ['28:1', '235'], ['28:2', '240']]) { await page.fill('[data-cs="' + j + '"]', v); await page.dispatchEvent('[data-cs="' + j + '"]', 'change'); await page.waitForTimeout(150); }
  ok(await S(() => /ไม่ผ่าน/.test(document.querySelector('#wf-cs [data-age="28"] .wf-cs-st').textContent)), '28 days below the ordered strength (avg 235 < 240) → ไม่ผ่าน');
  await until(id => window.__qcGetDoc(id).items.some(i => /ผลกดคอนกรีต 28 วัน/.test(i.chk)), cn);
  const fit = await S(id => { const d = window.__qcGetDoc(id); return d.items.filter(i => /ผลกดคอนกรีต 28 วัน ต่ำกว่า/.test(i.chk)).map(i => ({ res: i.res, sev: i.sev, due: !!i.due, loc: i.loc })); }, cn);
  ok(fit.length === 1 && fit[0].res === 'bad' && fit[0].sev === 'critical' && /เสา-คาน-พื้น ชั้น 1/.test(fit[0].loc), 'one failed, critical item opened for the engineer to decide on ' + JSON.stringify(fit));
  ok(await nItems() === items0 + 1, 'the item shows in the report');
  await page.fill('[data-cs="28:2"]', '241'); await page.dispatchEvent('[data-cs="28:2"]', 'change'); await page.waitForTimeout(300);
  await page.waitForTimeout(1200);
  ok(await S(id => window.__qcGetDoc(id).items.filter(i => /ผลกดคอนกรีต 28 วัน/.test(i.chk)).length === 1, cn), 'changing a value does not open a second item');
  html = await pdf();
  ok(/id="wft-cs"/.test(html) && /170, 180, 175 · เฉลี่ย 175\.0 \(73%\)/.test(html) && /ไม่ผ่าน · ต่ำกว่าค่าที่สั่ง/.test(html), 'PDF has both results, % and the 28-day verdict');
  await page.waitForTimeout(1200); await page.click('#qa-back-bar button'); await page.waitForTimeout(600); await hash('#/tasks/cube'); await page.waitForTimeout(600);
  ok(await S(id => !document.querySelector('#qa-main [data-cube="' + id + '"]'), cn), 'nothing due any more once both are in');
  ok(errs.length === 0, 'no page errors offline' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await ctx.close();

  console.log('\n[online A1: request → the work form → the report decides the request]');
  ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['เสา-คาน-พื้น ชั้น 1', 'ก่ออิฐ ชั้น 1'] }));
    sessionStorage.setItem('fk-schema', '30'); localStorage.setItem('qa-welcomed', '1');
  });
  await ctx.addInitScript(FAKE);
  /* the fake server as migration 030: a failed request may still pass */
  await ctx.addInitScript(() => { const api = window.__qcOnlineApi, S = window.__fake.S;
    api.answerRequest = function (id, action, note) { S.calls.push('answerRequest:' + action); const r = (S.reqs || {})[id]; if (!r) return Promise.resolve('gone');
      if ((action === 'pass' && r.status === 'passed') || (action === 'fail' && r.status === 'failed')) return Promise.resolve('already');
      if (r.status !== 'requested' && r.status !== 'accepted' && !(action === 'pass' && r.status === 'failed')) return Promise.resolve('closed');
      if (action === 'accept') r.status = 'accepted'; else if (action === 'pass' || action === 'fail') { r.status = action === 'pass' ? 'passed' : 'failed'; r.result_note = (r.result_note ? r.result_note + '\n' : '') + (note || ''); r.result_at = new Date().toISOString(); }
      else if (action === 'cancel') r.status = 'cancelled'; return Promise.resolve('ok'); }; });
  page = await ctx.newPage(); errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await until(() => !document.getElementById('qa').hidden && window.__qcApp && window.__qcApp.model().channels.some(c => c.name === 'เสา-คาน-พื้น ชั้น 1'), null, 10000);
  await S(() => { const w = window.__fake.S.w; w.plan.tkR = { id: 'tkR', project_id: 'p1', name: 'ตรวจเหล็กคาน-พื้น', dur: 2, lvl: 0, position: 10, pct: 0, weight: 0, channel_id: 'ch_เสา-คาน-พื้น ชั้น 1', preds: [{ $d: { cat: 'เหล็กเสริม' } }] };
    w.plan.tkC = { id: 'tkC', project_id: 'p1', name: 'เทคอนกรีตคาน-พื้น', dur: 1, lvl: 0, position: 20, pct: 0, weight: 0, channel_id: 'ch_เสา-คาน-พื้น ชั้น 1', preds: [{ id: 'tkR', type: 'FS', lag: 0 }, { $d: { cat: 'คอนกรีต' } }] };
    const title = window.QCWF.reqTitle(window.QCWF.get('เหล็กเสริม'), 'pre');
    window.__fake.addRequest({ id: 'req_rb', project_id: 'p1', title: title, loc: 'เสา-คาน-พื้น ชั้น 1', cat: 'เหล็กเสริม', hold: true, task_id: 'tkC', next_step: 'เทคอนกรีตคาน-พื้น',
      inspector_id: window.__fake.ME, requested_by: window.__fake.OTHER, scheduled_at: new Date(Date.now() + 3600000).toISOString() });
    window.__fake.fire(); window.__qcOnline.sync(); });
  ok(await until(() => window.__qcOnline.requests().some(r => r.id === 'req_rb')), 'request from the contractor pulled (title “' + await S(() => window.QCWF.reqTitle(window.QCWF.get('เหล็กเสริม'), 'pre')) + '”)');
  await hash('#/tasks/req/req_rb'); await page.click('#qa-main button:has-text("รับนัด")');
  await page.waitForFunction(() => /^#\/tasks\/booked/.test(location.hash)); await hash('#/tasks/req/req_rb'); await page.waitForSelector('#qa-main button:has-text("เริ่มตรวจ")');
  ok(await S(() => ![...document.querySelectorAll('#qa-main button')].some(b => /^(ผ่าน|ไม่ผ่าน)$/.test(b.textContent.trim()))),
    'work-form request: no manual ผ่าน / ไม่ผ่าน on the request, only “เริ่มตรวจ”; the result comes from the report');
  await page.click('#qa-main button:has-text("เริ่มตรวจ")');
  ok(await until(() => window.__qcHome.view() === 'form' && (document.querySelector('.top h1') || {}).textContent === 'แบบฟอร์มตรวจงานเหล็กเสริม', null, 8000), 'opens แบบฟอร์มตรวจงานเหล็กเสริม directly');
  ok(await S(() => !document.querySelector('#qh-sheet')), 'no form picker in between');
  ok(await until(() => { const e = document.getElementById('m-req'); return e && !e.hidden && /ตรวจงานเหล็กเสริม/.test(e.textContent) && /ไม่ต้องกดผลที่ใบขอตรวจ/.test(e.textContent); }), 'report says it follows the request and how it closes');
  ok(await until(() => /ตรวจเหล็กคาน-พื้น|เทคอนกรีตคาน-พื้น/.test(document.getElementById('m-task-h').textContent)), 'linked to the request\'s plan task');
  ok(await S(() => { const b = document.querySelector('#wf-body [data-wfstage="pre"]'); return b && b.getAttribute('aria-pressed') === 'true'; }), 'stage ก่อนเท (H) chosen from the request');
  ok(await S(() => [...document.querySelectorAll('#items .item textarea[aria-label="ตำแหน่ง"]')].every(t => t.value.startsWith('เสา-คาน-พื้น ชั้น 1'))) && await nItems() === 6, 'rebar checklist (6) in the sub-item');
  await page.waitForFunction(() => /^#\/tasks\/check\//.test(location.hash)); await page.waitForTimeout(500);
  ok(await S(() => window.__qcHome.view() === 'home' && /1 .*\n/.test(document.querySelector('#qa-main').innerText)), 'online the checklist page opens; the full form is one step behind it');
  await S(() => window.__qcHome.go('form')); await page.waitForTimeout(500);
  await page.fill('#m-docno', 'ON-RB-A1');
  await results(['fix'].concat(Array(5).fill('ok'))); await page.waitForTimeout(800);
  ok(await S(() => window.__fake.S.reqs.req_rb.status === 'accepted'), 'results alone do not close it');
  await signInspector();
  ok(await until(() => window.__fake.S.reqs.req_rb.status === 'failed', null, 10000), 'signed with a check to fix → the request fails by itself (ไม่ผ่าน · รอแก้)');
  ok(await S(() => /รอแก้ 1 รายการ/.test(window.__fake.S.reqs.req_rb.result_note)), 'its note lists what is left to fix');
  await hash('#/plan'); await page.waitForTimeout(900);
  ok(await until(() => [...document.querySelectorAll('[data-flt="held"]')].some(b => /ตรวจงานเหล็กเสริม/.test(b.title)), null, 6000), 'the plan task is still held');
  await hash('#/tasks/req/req_rb');
  ok(await until(() => /ตรวจแล้ว · รอแก้/.test(document.querySelector('#qa-main').innerText)), 'the request says it was checked and waits for the fix');
  await S(() => window.__qcApp.open(window.__qcDocs().find(d => d.data.meta.docno === 'ON-RB-A1').id)); await page.waitForTimeout(900);
  ok(await until(() => window.__qcHome.view() === 'form' && document.getElementById('m-docno').value === 'ON-RB-A1'), 'recheck opens the report');
  await page.locator('#items .item').nth(0).locator('.re .seg button[data-k="ok"]').click();
  ok(await until(() => window.__fake.S.reqs.req_rb.status === 'passed', null, 12000), 'recheck ok → the same request passes by itself');
  ok(await S(() => /ผ่านหลังตรวจซ้ำ/.test(window.__fake.S.reqs.req_rb.result_note)), 'note says it passed after the recheck');
  await page.click('#qa-back-bar button'); await page.waitForTimeout(500);
  await hash('#/plan'); await page.waitForTimeout(1200);
  ok(await until(() => ![...document.querySelectorAll('[data-flt="held"]')].some(b => /ตรวจงานเหล็กเสริม/.test(b.title)), null, 8000), 'the hold on the plan task is released');

  console.log('\n[online A1: a clean report passes the request at signing; an older server keeps the old path]');
  await S(() => { window.__fake.addRequest({ id: 'req_ok', project_id: 'p1', title: 'ตรวจงานแบบหล่อ / นั่งร้าน · ก่อนเท', loc: 'เสา-คาน-พื้น ชั้น 1', cat: 'แบบหล่อ / นั่งร้าน', hold: false,
      inspector_id: window.__fake.ME, requested_by: window.__fake.OTHER, scheduled_at: new Date(Date.now() + 7200000).toISOString() });
    window.__fake.addRequest({ id: 'req_old', project_id: 'p1', title: 'ตรวจงานเหล็กเสริม', loc: 'ก่ออิฐ ชั้น 1', cat: 'เหล็กเสริม', hold: false,
      inspector_id: window.__fake.ME, requested_by: window.__fake.OTHER, scheduled_at: new Date(Date.now() + 9000000).toISOString() }); window.__fake.fire(); window.__qcOnline.sync(); });
  await until(() => window.__qcOnline.requests().some(r => r.id === 'req_old'));
  await S(() => window.__qcApp.reportForRequest(window.__qcOnline.requests().find(r => r.id === 'req_ok'))); await page.waitForTimeout(1500);
  ok(await until(() => (document.querySelector('.top h1') || {}).textContent === 'แบบฟอร์มตรวจงานแบบหล่อ / นั่งร้าน' && document.querySelector('#wf-body [data-wfstage="pre"]').getAttribute('aria-pressed') === 'true'), 'formwork request (no plan task) → formwork form, stage ก่อนเท');
  await page.waitForTimeout(600); await S(() => window.__qcHome.go('form')); await page.waitForTimeout(300);
  await page.fill('#m-docno', 'ON-FW'); await results(Array(await nItems()).fill('ok')); await signInspector();
  ok(await until(() => window.__fake.S.reqs.req_ok.status === 'passed', null, 10000), 'all passed + signed → passed at once');
  await S(() => window.__qcOnline._schema(26));
  await S(() => window.__qcApp.reportForRequest(window.__qcOnline.requests().find(r => r.id === 'req_old'))); await page.waitForTimeout(1500);
  await until(() => (document.querySelector('.top h1') || {}).textContent === 'แบบฟอร์มตรวจงานเหล็กเสริม');
  await page.waitForTimeout(600); await S(() => window.__qcHome.go('form')); await page.waitForTimeout(300);
  await page.fill('#m-docno', 'ON-OLD'); await results(['bad'].concat(Array(5).fill('ok'))); await signInspector();
  ok(await until(() => window.__fake.S.reqs.req_old.status === 'failed', null, 10000), 'older server: fails as before · ' + await S(() => [window.__fake.S.reqs.req_old.status, (document.querySelector('.top h1') || {}).textContent, window.__qcForm.cur(), JSON.stringify(window.__qcGetDoc(window.__qcForm.cur()).meta.req)].join(' | ')));
  const np = await S(() => window.__fake.S.calls.filter(c => c === 'answerRequest:pass').length);
  await page.locator('#items .item').nth(0).locator('.re .seg button[data-k="ok"]').click(); await page.waitForTimeout(2500);
  ok(await S(n => window.__fake.S.reqs.req_old.status === 'failed' && window.__fake.S.calls.filter(c => c === 'answerRequest:pass').length === n, np), 'older server (before 030): no pass is sent for a failed request (the requester asks again)');
  ok(errs.length === 0, 'no page errors online' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
