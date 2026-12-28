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
  let T = require('./rep.js')(page);
  /* a new report of a form, on its head page: zone and stage chosen there */
  async function pickForm(id, zone, stage, no) {
    await hash('#/tasks/forms'); await S(f => { const b = document.querySelector('#qa-main [data-form="' + f + '"]'); b.closest('details') && (b.closest('details').open = true); b.click(); }, id);
    await until(() => /^#\/reports\/info\//.test(location.hash) && !!document.querySelector('#rep-zone')); const i = decodeURIComponent((await S(() => location.hash)).split('/')[3]);
    if (zone) { await page.selectOption('#rep-zone', zone); await page.waitForTimeout(500); } if (stage) { await page.selectOption('#rep-stage', stage); await page.waitForTimeout(500); }
    await T.meta(i, { docno: no }); return i;
  }
  const results = async (i, first) => S(([i, f]) => window.__qcForm.patchDoc(i, s => { s.items.filter(x => x.chk).forEach((x, k) => { x.res = k ? 'ok' : f; }); }), [i, first || 'ok']);
  const info = async i => { await hash('#/'); await hash('#/reports/info/' + i); await page.waitForTimeout(300); };
  const recheck = i => T.item(i, 0, { rres: 'ok', rdate: new Date().toISOString().slice(0, 10), st: 'closed' }).then(() => T.doc(i));
  const pp = () => S(() => [...document.querySelectorAll('#qa-main [data-pp]')].map(n => n.dataset.pp + ': ' + n.textContent));

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);
  await hash('#/newproject');
  await newProject(page, { tpl: 'house', name: 'บ้านทดสอบ A1A2', floors: 2 }); await page.waitForTimeout(2500);
  const Z1 = 'เสา-คาน-พื้น ชั้น 1';

  console.log('\n[3: concrete before the pour — formwork and rebar of the same sub-item, from signed reports]');
  const cnPre = await pickForm('wf:คอนกรีต', Z1, 'pre', 'CN-PRE'); let q = await pp();
  ok(q.length === 2 && q.every(x => /ยังไม่ผ่าน/.test(x)), 'pre-pour box: แบบหล่อ and เหล็กเสริม not passed yet');
  ok(/ยังไม่ผ่าน · ควรตรวจให้ผ่านก่อนเท/.test(await page.textContent('#qa-main')), 'clear warning, saving goes on');
  ok(await until(id => { const d = window.__qcGetDoc(id); return d && d.meta.pp && d.meta.pp.zone === 'เสา-คาน-พื้น ชั้น 1' && d.meta.pp.r.length === 2; }, cnPre), 'the finding is kept in the report header (meta.pp)');
  let html = (await T.pdf(cnPre)).html;
  ok(/ตรวจก่อนเท \(ระบบตรวจจากรายงานที่ลงนามแล้ว · เสา-คาน-พื้น ชั้น 1\)/.test(html) && /แบบหล่อ: ยังไม่มีรายงานตรวจ/.test(html) && /เทก่อนผ่าน/.test(html), 'PDF says the pre-pour check failed');

  /* formwork: passed and signed · rebar: one check to fix, signed */
  const fw = await pickForm('wf:แบบหล่อ / นั่งร้าน', Z1, 'pre', 'FW-1'); await results(fw); await T.sign(fw); await T.doc(fw);
  const rb = await pickForm('wf:เหล็กเสริม', Z1, '', 'RB-1'); await results(rb, 'fix'); await T.sign(rb); await T.doc(rb);
  await info(cnPre); q = await pp();
  ok(q.some(x => /แบบหล่อ/.test(x) && !/ยังไม่ผ่าน/.test(x) && /FW-1/.test(x)), 'formwork passed (FW-1)');
  ok(q.some(x => /เหล็กเสริม/.test(x) && /ยังไม่ผ่าน/.test(x) && /มีจุดค้าง/.test(x) && /RB-1/.test(x)), 'rebar signed but a check is still open → not passed: ' + q.join(' | '));
  /* recheck the rebar item → passes */
  await recheck(rb); await info(cnPre); q = await pp();
  ok(q.length === 2 && !q.some(x => /ยังไม่ผ่าน/.test(x)) && !/ควรตรวจให้ผ่านก่อนเท/.test(await page.textContent('#qa-main')), 'after the recheck: both passed, no warning');
  html = (await T.pdf(cnPre)).html;
  ok(/แบบหล่อ: ผ่านแล้ว · FW-1/.test(html) && /เหล็กเสริม: ผ่านแล้ว · RB-1/.test(html) && !/เทก่อนผ่าน/.test(html), 'PDF lists both as passed');
  await results(cnPre); await T.sign(cnPre); await T.item(rb, 0, { rres: '', st: '' }); await T.doc(rb);
  ok((await T.doc(cnPre)).meta.pp.r.every(r => r.ok) && !/เทก่อนผ่าน/.test((await T.pdf(cnPre)).html), 'signed: the finding at signing time stays');

  console.log('\n[A2: compressive tests 7 / 28 days of a pour]');
  const cn = await pickForm('wf:คอนกรีต', Z1, 'during', 'CN-POUR'); await setWf('fc', '240'); await setWf('cyl', '6'); await setWf('tStart', '2026-11-01T08:30'); await setWf('elem', 'คาน-พื้น'); await results(cn); await T.doc(cn);
  await hash('#/reports/cubes/' + cn); let tx = await page.textContent('#qa-main');
  ok(/ผล 7 วันครบ 8 พ\.ย\./.test(tx) && /ผล 28 วันครบ 29 พ\.ย\./.test(tx) && !(await S(() => document.querySelector('[data-age]'))), 'before signing: says which results will be due and when (pour + 7 / + 28)');
  await T.sign(cn); await T.doc(cn); const cubes = async () => { await hash('#/'); await hash('#/reports/cubes/' + cn); };
  await cubes(); ok(await S(() => document.querySelectorAll('[data-age="7"] input').length === 3 && document.querySelectorAll('[data-age="28"] input').length === 3), 'signed: 7-day and 28-day results open, 3 samples each (6 on the form)');
  ok(await S(() => /เลยกำหนด/.test(document.querySelector('[data-age="7"]').textContent)), 'overdue result says so');
  await hash('#/tasks/cube'); ok(await S(id => !!document.querySelector('#qa-main [data-cube="' + id + '"]') && /ผลกดคอนกรีต 7 วัน/.test(document.querySelector('#qa-main').innerText), cn), '“งานของฉัน” lists the test due');
  await hash('#/noti'); ok(await S(id => !!document.querySelector('#qa-main [data-cube="' + id + '"]'), cn), 'and the notifications page (due date passed)');
  await hash('#/tasks/cube'); await page.click('#qa-main [data-cube="' + cn + '"]'); ok(await until(() => /^#\/reports\/cubes\//.test(location.hash) && !!document.querySelector('[data-age="7"]')), 'which opens the results');
  const put = async (age, l) => { for (let k = 0; k < l.length; k++) await page.locator('[data-age="' + age + '"] input').nth(k).fill(l[k]); await page.locator('[data-age="' + age + '"] button', { hasText: 'บันทึกผล ' + age }).click(); await page.waitForTimeout(700); };
  const age = a => S(a => document.querySelector('[data-age="' + a + '"]').textContent, a);
  await put(7, ['170', '180', '175']); tx = await age(7); ok(/เฉลี่ย 175\.0/.test(tx) && /73% ของที่สั่ง/.test(tx), '7 days: shown as % of the ordered strength (175 / 240 = 73%)');
  ok(/กรอกแล้ว/.test(tx) && /ผู้ตรวจเป็นคนตัดสิน/.test(tx), '7 days: no automatic pass / fail');
  ok((await T.doc(cn)).meta.cs.d7.v.join() === '170,180,175', 'saved in the report header (meta.cs)');
  const items0 = (await T.doc(cn)).items.length; await put(28, ['230', '235', '240']); ok(/ไม่ผ่าน/.test(await age(28)), '28 days below the ordered strength (avg 235 < 240) → ไม่ผ่าน');
  const cube28 = async () => (await T.doc(cn)).items.filter(i => /ผลกดคอนกรีต 28 วัน/.test(i.chk)); let fit = await cube28();
  ok(fit.length === 1 && fit[0].res === 'bad' && fit[0].sev === 'critical' && /เสา-คาน-พื้น ชั้น 1/.test(fit[0].loc) && (await T.doc(cn)).items.length === items0 + 1, 'one failed, critical item opened for the engineer to decide on ' + JSON.stringify(fit.map(i => [i.res, i.sev, i.loc])));
  await put(28, ['230', '235', '241']); ok((await cube28()).length === 1, 'changing a value does not open a second item');
  html = (await T.pdf(cn)).html;
  ok(/id="wft-cs"/.test(html) && /170, 180, 175 · เฉลี่ย 175\.0 \(73%\)/.test(html) && /ไม่ผ่าน · ต่ำกว่าค่าที่สั่ง/.test(html), 'PDF has both results, % and the 28-day verdict');
  await hash('#/tasks/cube'); ok(await S(id => !document.querySelector('#qa-main [data-cube="' + id + '"]'), cn), 'nothing due any more once both are in');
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
  page = await ctx.newPage(); errs = []; T = require('./rep.js')(page);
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
  ok(await until(() => /^#\/tasks\/check\//.test(location.hash), null, 8000), 'opens the checklist directly, no form picker in between');
  const onId = decodeURIComponent((await S(() => location.hash)).split('/')[3]); let d = await T.doc(onId);
  ok(d.meta.wf === 'เหล็กเสริม' && d.meta.stage === 'pre', 'the rebar form at stage ก่อนเท (H), chosen from the request');
  ok(d.meta.req === 'req_rb' && /ตรวจงานเหล็กเสริม/.test(d.meta.reqTitle || ''), 'the report follows the request');
  ok(['tkC', 'tkR'].indexOf(d.meta.task) >= 0, 'linked to the request\'s plan task');
  ok(d.items.filter(i => i.chk).length === 6 && d.items.every(i => i.loc.startsWith('เสา-คาน-พื้น ชั้น 1')), 'rebar checklist (6) in the sub-item');
  await T.meta(onId, { docno: 'ON-RB-A1' }); await results(onId, 'fix'); await T.doc(onId); await page.waitForTimeout(1200);
  ok(await S(() => window.__fake.S.reqs.req_rb.status === 'accepted'), 'results alone do not close it');
  await T.sign(onId);
  ok(await until(() => window.__fake.S.reqs.req_rb.status === 'failed', null, 10000), 'signed with a check to fix → the request fails by itself (ไม่ผ่าน · รอแก้)');
  ok(await S(() => /รอแก้ 1 รายการ/.test(window.__fake.S.reqs.req_rb.result_note)), 'its note lists what is left to fix');
  await hash('#/plan'); await page.waitForTimeout(900);
  ok(await until(() => [...document.querySelectorAll('[data-flt="held"]')].some(b => /ตรวจงานเหล็กเสริม/.test(b.title)), null, 6000), 'the plan task is still held');
  await hash('#/tasks/req/req_rb');
  ok(await until(() => /ตรวจแล้ว · รอแก้/.test(document.querySelector('#qa-main').innerText)), 'the request says it was checked and waits for the fix');
  await recheck(onId);
  ok(await until(() => window.__fake.S.reqs.req_rb.status === 'passed', null, 12000), 'recheck ok → the same request passes by itself');
  ok(await S(() => /ผ่านหลังตรวจซ้ำ/.test(window.__fake.S.reqs.req_rb.result_note)), 'note says it passed after the recheck');
  await hash('#/plan'); await page.waitForTimeout(1200);
  ok(await until(() => ![...document.querySelectorAll('[data-flt="held"]')].some(b => /ตรวจงานเหล็กเสริม/.test(b.title)), null, 8000), 'the hold on the plan task is released');

  console.log('\n[online A1: a clean report passes the request at signing; an older server keeps the old path]');
  await S(() => { window.__fake.addRequest({ id: 'req_ok', project_id: 'p1', title: 'ตรวจงานแบบหล่อ / นั่งร้าน · ก่อนเท', loc: 'เสา-คาน-พื้น ชั้น 1', cat: 'แบบหล่อ / นั่งร้าน', hold: false,
      inspector_id: window.__fake.ME, requested_by: window.__fake.OTHER, scheduled_at: new Date(Date.now() + 7200000).toISOString() });
    window.__fake.addRequest({ id: 'req_old', project_id: 'p1', title: 'ตรวจงานเหล็กเสริม', loc: 'ก่ออิฐ ชั้น 1', cat: 'เหล็กเสริม', hold: false,
      inspector_id: window.__fake.ME, requested_by: window.__fake.OTHER, scheduled_at: new Date(Date.now() + 9000000).toISOString() }); window.__fake.fire(); window.__qcOnline.sync(); });
  await until(() => window.__qcOnline.requests().some(r => r.id === 'req_old'));
  const from = async r => { const h0 = await S(() => location.hash); await S(r => window.__qcApp.reportForRequest(window.__qcOnline.requests().find(x => x.id === r)), r); await until(h => /^#\/tasks\/check\//.test(location.hash) && location.hash !== h, h0, 8000); return decodeURIComponent((await S(() => location.hash)).split('/')[3]); };
  const fwId = await from('req_ok'); d = await T.doc(fwId); ok(d.meta.wf === 'แบบหล่อ / นั่งร้าน' && d.meta.stage === 'pre', 'formwork request (no plan task) → formwork form, stage ก่อนเท');
  await T.meta(fwId, { docno: 'ON-FW' }); await results(fwId); await T.sign(fwId);
  ok(await until(() => window.__fake.S.reqs.req_ok.status === 'passed', null, 10000), 'all passed + signed → passed at once');
  await S(() => window.__qcOnline._schema(26));
  const old = await from('req_old'); await T.meta(old, { docno: 'ON-OLD' }); await results(old, 'bad'); await T.sign(old);
  ok(await until(() => window.__fake.S.reqs.req_old.status === 'failed', null, 10000), 'older server: fails as before');
  const np = await S(() => window.__fake.S.calls.filter(c => c === 'answerRequest:pass').length);
  await recheck(old); await page.waitForTimeout(2500);
  ok(await S(n => window.__fake.S.reqs.req_old.status === 'failed' && window.__fake.S.calls.filter(c => c === 'answerRequest:pass').length === n, np), 'older server (before 030): no pass is sent for a failed request (the requester asks again)');
  ok(errs.length === 0, 'no page errors online' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
