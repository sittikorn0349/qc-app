// Run: python3 -m http.server 8911 (repo root) & node tests/feat.e2e.js [path]
// W2 optional features per project (pwa-app-feat.js): defaults of a new project by template, what a project made before
// the switches keeps, turning a type on reaches another device, off = read old documents but make no new ones
// (button, link and function), contractors as users, conditional result, remote signature, scores. Screens in SHOTS.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const { FAKE } = require('./online-mode.e2e.js');
const SHOTS = process.env.SHOTS || '';
const DOCS = ['submittals', 'rfi', 'vo', 'claims', 'meetings', 'delays', 'transmittals', 'warranty', 'daily', 'concrete', 'incidents', 'permits'];
const feat = (o, docs) => Object.assign({ ctr_users: false, conditional: false, remote_sign: false, scores: false, rfi: false }, o, { docs: Object.fromEntries(DOCS.map(k => [k, (docs || []).includes(k)])) });
const HM = '77777777-6666-5555-4444-333333333333', OTHER = '99999999-8888-7777-6666-555555555555';

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const errs = [];
  /* one device: its own storage and fake server, starting from state */
  async function device(state, o = {}) {
    const ctx = await browser.newContext({ viewport: o.wide ? { width: 1440, height: 900 } : { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    await ctx.addInitScript(([st, role]) => {
      window.__qcFeatEvery = 300;
      if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify(Object.assign({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['ชั้น 1'], cals: {},
        w: { chs: {}, msgs: [], roles: null, reads: {}, plan: {}, bl: [], cm: {}, audit: [], joined: true, co: { name: 'บริษัท ทดสอบ', plan: 'team', standards: [] }, my: { p1: [role] }, access: {} } }, st)));
      if (!sessionStorage.getItem('fk-schema')) sessionStorage.setItem('fk-schema', '30');
      try { localStorage.setItem('qa-welcomed', '1'); localStorage.setItem('qa-discover-off', 'true'); } catch (e) {}
    }, [state, o.role || 'pm']);
    await ctx.addInitScript(FAKE + (o.base ? `;(function(){var f=window.__qcOnlineApi.myProjects;window.__qcOnlineApi.myProjects=function(){return f().then(function(ps){ps[0].role='${o.base}';return ps})}})()` : ''));
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' });
    const S = (f, a) => page.evaluate(f, a);
    const until = async (fn, arg, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await S(fn, arg).catch(() => false)) return true; await page.waitForTimeout(120); } return false; };
    const hash = async h => { await S(x => { document.querySelectorAll('.qa-sheet').forEach(n => { n.setAttribute('data-quiet', '1'); n.remove(); }); if (location.hash === x) window.__qcApp.render(); else location.hash = x; }, h); await page.waitForTimeout(500); };
    await until(() => !!window.__qcApp && window.__qcApp.model().project && window.__qcApp.model().perms.length > 0);
    await page.waitForTimeout(900);
    return { ctx, page, S, until, hash,
      mods: () => S(() => [...document.querySelectorAll('#qa-main a[data-mod]:not([data-mod="matlib"])')].map(a => a.dataset.mod)),
      flash: () => S(() => { const f = document.getElementById('qa-flash'); return f && !f.hidden ? f.textContent : ''; }),
      shot: async n => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + n + '.png' }); } };
  }
  const row = (o) => Object.assign({ project_id: 'p1', created_at: new Date().toISOString(), attachments: [] }, o);
  const RFI = { rfis: { q1: row({ id: 'q1', doc_no: 'RFI-0001', subject: 'ระดับพื้นห้องน้ำ', question: 'x', status: 'open', asked_by: OTHER, assignee_id: null, answer: '', answer_files: [] }) } };

  console.log('\n[a house project: one document type, no optional features]');
  let A = await device({ cals: { p1: { a3: 'off', off: [{ d: '2026-12-31', n: 'หยุดโครงการ' }], feat: feat({}, ['daily']) } } });
  await A.hash('#/docs'); await A.until(() => !!document.querySelector('#qa-main a[data-mod="daily"]'));
  ok((await A.mods()).join() === 'daily', 'document menu: รายงานประจำวัน only (' + (await A.mods()).join() + ')');
  await A.hash('#/me');
  ok(await A.S(() => !document.querySelector('a[href="#/scores"]')), 'no คะแนนผู้รับเหมา under ฉัน');
  await A.hash('#/scores'); ok(await A.S(() => !document.getElementById('qa-scores') && /ปิดคะแนนผู้รับเหมาไว้/.test(document.querySelector('#qa-main').innerText)), '#/scores says it is off');
  await A.hash('#/docs/rfi/new'); await A.page.waitForTimeout(600);
  ok(await A.S(() => !document.querySelector('.qa-sheet') && !document.getElementById('qdc-new')) && /ปิด “คำถามเรื่องแบบ/.test(await A.flash()), 'the direct link …/rfi/new makes nothing and says why');
  ok(await A.S(() => window.__qcOnline.askSign('x', 'contractor', '', {}).then(() => false, e => /ปิดส่วนนี้ไว้/.test(e.message))), 'askSign is refused in the function too');
  ok(await A.S(() => window.__qcOnline.inviteLink('headman', null, 14).then(() => false, e => /ปิดส่วนนี้ไว้/.test(e.message))), 'an invite as contractor is refused in the function too');
  ok(await A.S(() => window.__qcOnline.inviteLink('foreman', null, 14).then(u => /invite=/.test(u))), 'a foreman can still be invited');
  await A.hash('#/members'); await A.until(() => !!document.getElementById('qa-invite')); await A.page.click('#qa-invite'); await A.page.waitForTimeout(300);
  ok(await A.S(() => { const o = [...document.querySelectorAll('.qa-sheet select option')].map(x => x.value); return o.includes('foreman') && !o.includes('headman'); }), 'invite: no contractor role to choose');
  ok(await A.S(() => !document.querySelector('[data-firm-edit]')), 'members: no “ระบุบริษัทผู้รับเหมา”');

  console.log('\n[the report form]');
  const openForm = async d => { await d.hash('#/'); await d.S(() => window.__qcHome.start('qc-inspection')); await d.until(() => !!document.querySelector('.sign .box') && !document.body.classList.contains('qc-home-on')); await d.page.waitForTimeout(700); };
  await openForm(A);
  const sum = d => d.S(() => [...document.querySelectorAll('#sum option')].map(o => o.value).join('|'));
  ok(await sum(A) === '|ผ่าน|ไม่ผ่าน', 'result: ผ่าน / ไม่ผ่าน only (' + await sum(A) + ')');
  ok(await A.S(() => !document.querySelector('[data-remote-sign]')), 'no “ขอลายเซ็นทางลิงก์”');

  console.log('\n[the PM turns features on; another device gets them after a sync]');
  await A.S(() => window.__qcHome.go('home')); await A.hash('#/me');
  const openSheet = async d => { await d.hash('#/me'); await d.page.locator('#qa-main button.qa-row', { hasText: 'ฟีเจอร์เสริม' }).click(); await d.until(() => !!document.getElementById('qa-feat-save')); };
  await openSheet(A); await A.shot('feat-sheet-390');
  ok(await A.S(() => document.querySelectorAll('.qa-sheet [data-feat]').length === 16), 'settings: 4 features + 12 document types');
  ok(await A.S(() => [...document.querySelectorAll('.qa-sheet [data-feat][aria-checked="true"]')].map(b => b.dataset.feat).join() === 'docs.daily'), 'only docs.daily is on');
  ok(await A.S(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'fits 390 px');
  for (const k of ['docs.rfi', 'conditional', 'remote_sign']) await A.page.click('[data-feat="' + k + '"]');
  /* meanwhile someone else changes the calendar and another switch: both must survive */
  await A.S(() => { const c = window.__fake.S.cals.p1; c.off.push({ d: '2027-01-02', n: 'หยุดเพิ่ม' }); c.feat.scores = true; });
  await A.page.click('#qa-feat-save');
  ok(await A.until(() => !document.querySelector('.qa-sheet')), 'saved');
  const cal = await A.S(() => window.__fake.S.cals.p1);
  ok(cal.feat.docs.rfi && cal.feat.conditional && cal.feat.remote_sign && !cal.feat.docs.vo && !cal.feat.ctr_users, 'the switches are in the project calendar');
  ok(cal.a3 === 'off' && cal.off.length === 2 && cal.feat.scores === true, 'the rest of the calendar and the other person’s switch are kept');
  await A.hash('#/docs'); ok(await A.until(() => !!document.querySelector('a[data-mod="rfi"]')), 'this device: RFI in the menu');
  let B = await device({ cals: { p1: { feat: feat({}, ['daily']) } } });
  await B.hash('#/docs'); await B.until(() => !!document.querySelector('a[data-mod="daily"]')); ok((await B.mods()).join() === 'daily', 'device B before: daily only');
  await B.S(f => { window.__fake.S.cals.p1.feat = f; }, cal.feat); await B.page.waitForTimeout(350); await B.S(() => window.__qcOnline.sync());
  ok(await B.until(() => !!document.querySelector('a[data-mod="rfi"]')), 'device B after a sync: RFI appears by itself');
  await B.hash('#/docs/rfi'); ok(await B.until(() => !!document.getElementById('qdc-new')), 'and can be created there');
  await openForm(A);
  ok(await sum(A) === '|ผ่าน|ผ่านโดยมีเงื่อนไข|ไม่ผ่าน', 'report: ผ่านโดยมีเงื่อนไข is back, in its place');
  ok(await A.S(() => !!document.querySelector('[data-remote-sign="contractor"]')), 'report: ขอลายเซ็นทางลิงก์ is back');
  await A.page.selectOption('#sum', 'ผ่านโดยมีเงื่อนไข'); await A.page.waitForTimeout(300);
  await A.S(() => { window.__fake.S.cals.p1.feat.conditional = false; window.__qcOnline.sync(); });
  ok(await A.until(() => window.__qcApp.feat('conditional') === false) && await A.S(() => document.getElementById('sum').value === 'ผ่านโดยมีเงื่อนไข'), 'switched off later: a report that has the result keeps it');
  await A.S(() => window.__qcHome.go('home'));
  /* the calendar sheet does not wipe the switches */
  await A.S(() => { window.__fake.S.cals.p1.feat.docs.vo = true; });
  ok(await A.S(async () => { await window.__qcWS.updateCalendar(c => Object.assign(c, { th: false }), 'p1'); const c = window.__fake.S.cals.p1; return c.th === false && c.feat.docs.vo === true; }), 'changing work days keeps the switches');
  await A.ctx.close(); await B.ctx.close();

  console.log('\n[turning off a type that has documents]');
  let C = await device({ cals: { p1: { feat: feat({}, ['daily', 'rfi']) } }, pb: { t: RFI, ev: [], cnt: { RFI: 1 }, evn: 0 } }, { wide: true });
  await openSheet(C); await C.page.click('[data-feat="docs.rfi"]');
  ok(await C.until(() => [...document.querySelectorAll('.qa-feat-warn')].some(n => !n.hidden && n.textContent === 'มี 1 ฉบับ ยังเปิดอ่านได้จากคลัง แต่สร้างใหม่ไม่ได้')), 'warns: มี 1 ฉบับ …');
  await C.page.locator('[data-feat="docs.rfi"]').scrollIntoViewIfNeeded(); await C.shot('feat-off-warning-1440');
  await C.page.click('#qa-feat-save'); await C.until(() => !document.querySelector('.qa-sheet'));
  await C.hash('#/docs'); ok(await C.until(() => !!document.querySelector('a[data-old="rfi"]')) && !(await C.mods()).includes('rfi'), 'menu: under “ฉบับเดิม” only'); await C.shot('docs-old-1440');
  await C.page.click('a[data-old="rfi"]');
  ok(await C.until(() => document.querySelectorAll('.qdc-row').length === 1), 'the list still opens');
  ok(await C.S(() => !document.getElementById('qdc-new') && !!document.querySelector('.qdc-offnote')), 'no create button, and it says why');
  await C.page.click('.qdc-row'); ok(await C.until(() => /ระดับพื้นห้องน้ำ/.test((document.querySelector('.qa-sheet[data-qd]') || {}).innerText || '')), 'the document opens to read');
  await C.ctx.close();

  console.log('\n[a project made before the switches: nothing people use disappears]');
  let D = await device({ pb: { t: Object.assign({ variations: { v1: row({ id: 'v1', doc_no: 'VO-0001', title: 'ย้ายผนัง', status: 'requested', requested_by: OTHER, task_ids: [] }) } }, RFI), ev: [], cnt: {}, evn: 0 } });
  await D.hash('#/docs'); await D.until(() => !!document.querySelector('a[data-mod="rfi"]'));
  ok((await D.mods()).sort().join() === 'daily,rfi,vo', 'on: the types with documents + daily (' + (await D.mods()).join() + ')');
  ok(await D.S(() => window.__qcApp.feat('ctr_users') === true), 'a contractor is a member → contractors stay users');
  ok(await D.S(() => !(window.__fake.S.cals.p1 || {}).feat && !window.__fake.S.calls.includes('setProjectCalendar')), 'working it out writes nothing');
  await openSheet(D); await D.page.click('[data-feat="docs.meetings"]'); await D.page.click('#qa-feat-save'); await D.until(() => !document.querySelector('.qa-sheet'));
  const f = await D.S(() => window.__fake.S.cals.p1.feat);
  ok(f.docs.rfi && f.docs.vo && f.docs.daily && f.docs.meetings && f.ctr_users, 'the first save stores everything that was on, plus the change');
  await D.ctx.close();
  let D2 = await device({ pb: { t: RFI, ev: [], cnt: {}, evn: 0 } }, { role: 'headman', base: 'headman' });
  ok(await D2.S(() => window.__qcApp.can('ins_fix') && window.__qcApp.can('req_create')), 'the contractor there can still request and report fixes');
  await D2.ctx.close();

  console.log('\n[contractors as users: off]');
  let E = await device({ cals: { p1: { feat: feat({}, ['daily']) } } }, { role: 'headman', base: 'headman' });
  await E.hash('#/today'); ok(await E.S(() => !document.getElementById('qa-today-req') && !window.__qcApp.can('ins_fix')), 'a contractor: no ขอตรวจงาน, no แจ้งแก้แล้ว');
  await E.S(() => window.__qcOnline.requestForm({})); await E.page.waitForTimeout(300);
  ok(await E.S(() => ![...document.querySelectorAll('h2')].some(h => h.textContent === 'ขอตรวจงาน')), 'requestForm does not open');
  ok(await E.S(() => window.__qcOnline.reportFixed('d', 'i', '', []).then(() => false, e => /ปิดส่วนนี้ไว้/.test(e.message))), 'reportFixed is refused');
  await E.ctx.close();
  let G = await device({ cals: { p1: { feat: feat({}, ['daily']) } } }, { role: 'qc' });
  ok(await G.S(() => window.__qcApp.can('req_create') && window.__qcApp.can('ins_fix')), 'our own foreman / inspector is not affected');
  await G.S(() => window.__qcOnline.requestForm({})); ok(await G.until(() => [...document.querySelectorAll('h2')].some(h => h.textContent === 'ขอตรวจงาน')), 'and can request an inspection');
  await G.hash('#/me'); ok(await G.S(() => ![...document.querySelectorAll('#qa-main button.qa-row')].some(b => /ฟีเจอร์เสริม/.test(b.textContent))), 'an inspector does not get the settings row');
  await G.ctx.close();

  console.log('\n[a new project starts from its template (offline)]');
  for (const [tpl, want] of [['house', 'daily'], ['bldg', 'daily,delays,meetings,rfi,submittals']]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('qa-welcomed', '1'); } catch (e) {} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html#/newproject', { waitUntil: 'networkidle' }); await p.waitForSelector('[aria-label="ชื่อโครงการ"]');
    await p.fill('[aria-label="ชื่อโครงการ"]', 'โครงการ ' + tpl); await p.selectOption('[aria-label="แม่แบบแผนงาน"]', tpl);
    await p.click('button:has-text("สร้างโครงการ")'); await p.waitForTimeout(2500);
    const got = await p.evaluate(t => { const c = JSON.parse(localStorage.getItem('qc-loc-cal:L:โครงการ ' + t) || '{}').feat; return c && { on: Object.keys(c.docs).filter(k => c.docs[k]).sort().join(), x: c.ctr_users || c.conditional || c.remote_sign || c.scores, left: localStorage.getItem('qa-feat-new') }; }, tpl);
    ok(got && got.on === want && !got.x && !got.left, tpl + ': ' + (got && got.on));
    await ctx.close();
  }
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
