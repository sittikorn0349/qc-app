// Run: python3 -m http.server 8911 (repo root) & node tests/today.e2e.js [path]
// Usability review 14 Dec, P3-14/15/16: the “วันนี้” page per role (landing page online), the main menu per role,
// and the sample project (create, “ตัวอย่าง” band, delete) — online with the fake server, and offline.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const { FAKE } = require('./online-mode.e2e.js');
const ME = '11111111-2222-3333-4444-555555555555', OTHER = '99999999-8888-7777-6666-555555555555', HM = '77777777-6666-5555-4444-333333333333';

function day(k) { const d = new Date(Date.now() + 7 * 3600e3); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); }
/* one report of mine on p1: i1 late + assigned to me, i2 critical (HM), i3 fixed by HM → waiting for my recheck, i4 assigned to me */
function state(roles) {
  const now = new Date().toISOString(), T = day(0);
  const it = (id, o) => Object.assign({ id: 'r1.' + id, inspection_id: 'r1', project_id: 'p1', ord: 0, loc: '', chk: '', res: 'fix', note: '', cat: '', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '', rchk_at: null, assignee_id: null, due_date: null, fixed_note: '', status: 'open', severity: '' }, o);
  return {
    insp: { r1: { id: 'r1', project_id: 'p1', owner_id: ME, docno: 'TD-1', insp_date: day(-3), site: '', work: 'งานโครงสร้าง', weather: '', meta: { project: 'Tower A', docno: 'TD-1', work: 'งานโครงสร้าง', date: day(-3) }, sign: {}, summary: '', remarks: '', rev: 0, created_at: now, updated_at: now, deleted_at: null, folder_id: null, extra: { v: 2 } } },
    items: {
      'r1.i1': it('i1', { ord: 0, loc: 'ชั้น 1 · เสา A', chk: 'ลูกปูนหลุด', assignee_id: ME, due_date: day(-2), status: 'assigned', severity: 'major' }),
      'r1.i2': it('i2', { ord: 1, loc: 'ชั้น 1 · นั่งร้าน', chk: 'ไม่มีราวกันตก', res: 'bad', assignee_id: HM, due_date: day(3), status: 'assigned', severity: 'critical' }),
      'r1.i3': it('i3', { ord: 2, loc: 'ชั้น 2 · ห้องน้ำ', chk: 'ลาดเอียงท่อ', assignee_id: HM, due_date: day(4), status: 'fixed' }),
      'r1.i4': it('i4', { ord: 3, loc: 'ชั้น 2 · ผนัง', chk: 'ฉาบไม่เรียบ', assignee_id: ME, due_date: day(5), status: 'assigned' })
    },
    reqs: {
      q1: { id: 'q1', project_id: 'p1', title: 'ตรวจเหล็กเสาชั้น 1', status: 'requested', scheduled_at: T + 'T03:00:00.000Z', inspector_id: roles[0] === 'headman' ? OTHER : ME, requested_by: roles[0] === 'headman' ? ME : OTHER, hold: true, loc: 'ชั้น 1', cat: '', next_step: '', note: '', inspection_id: null, result_note: '', result_photos: [], created_at: now },
      q2: { id: 'q2', project_id: 'p1', title: 'ตรวจพรุ่งนี้', status: 'requested', scheduled_at: day(1) + 'T03:00:00.000Z', inspector_id: ME, requested_by: OTHER, hold: false, loc: '', cat: '', next_step: '', note: '', inspection_id: null, result_note: '', result_photos: [], created_at: now }
    },
    folders: {}, blobs: {}, events: [], calls: [], zones: ['ชั้น 1', 'ชั้น 2'],
    w: { chs: { 'ch_ชั้น 1': { id: 'ch_ชั้น 1', project_id: 'p1', name: 'ชั้น 1', category: 'โซนงาน', kind: 'zone', hold: 'H', standard_ref: '', position: 0 } }, msgs: [], roles: null, reads: {}, plan: {}, bl: [], cm: {}, audit: [], code: 'SCC-4K7', joined: true,
      co: { name: 'บริษัท ทดสอบ', plan: 'team', standards: [] }, my: { p1: roles }, access: {} }
  };
}
/* fake server additions for this test only: channels per project, a new project's creator is its PM, archived projects leave the list */
const PATCH = `(function(){var A=window.__qcOnlineApi,S=window.__fake.S,ws=A.ws;
  var mp=A.myProjects;A.myProjects=function(){return mp().then(function(ps){return ps.filter(function(p){return !(S.archived||{})[p.id]})})};
  var am=A.addMember;A.addMember=function(p,u,r){S.w.my[p]=['pm'];return am(p,u,r)};
  var sc=ws.saveChannel;ws.saveChannel=function(r){if(r.project_id&&r.project_id!=='p1'&&!r.id)r=Object.assign({},r,{id:'ch_'+r.project_id+'_'+r.name});return sc(r)};
  /* the fake keeps its state in sessionStorage every 100 ms; the sample reloads the page at once, so save now */
  function saveNow(){var x=Object.assign({},S);delete x.rt;var b={};Object.keys(S.blobs).forEach(function(k){b[k]=true});x.blobs=b;sessionStorage.setItem('fakeS',JSON.stringify(x))}
  var cp=A.createProject;A.createProject=function(n,s){return cp(n,s).then(function(r){saveNow();return r})};
  var am2=A.addMember;A.addMember=function(p,u,r){return am2(p,u,r).then(function(x){saveNow();return x})};
  ws.setProject=function(p,patch){if(patch&&patch.archived_at){S.archived=S.archived||{};S.archived[p]=patch.archived_at;saveNow()}return Promise.resolve(null)};
})();`;

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };

  async function open(roles, viewport) {
    const ctx = await browser.newContext({ viewport: viewport || { width: 390, height: 844 } });
    await ctx.addInitScript(s => { if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', s); sessionStorage.setItem('fk-schema', '25'); localStorage.setItem('qa-welcomed', '1'); localStorage.setItem('qc-mode', 'online'); }, JSON.stringify(state(roles)));
    await ctx.addInitScript(FAKE); await ctx.addInitScript(PATCH);
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('native dialog: ' + d.message()); d.dismiss(); });
    await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1800);
    return { ctx, page, errs };
  }
  const tools = page => {
    const S = (f, a) => page.evaluate(f, a);
    const until = async (fn, arg, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; };
    const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(500));
    const secN = k => S(k => { const b = document.querySelector('[data-today="' + k + '"] .qa-today-n'); return b ? +b.dataset.n : -1; }, k);
    const secRows = k => S(k => document.querySelectorAll('[data-today="' + k + '"] .qa-task').length, k);
    const listN = async tab => { await hash('#/tasks/' + tab); const n = await S(() => document.querySelectorAll('#qa-main .qa-task').length); await hash('#/today'); return n; };
    const nav = () => S(() => [...document.querySelectorAll('.qa-nav > a, .qa-nav > button')].map(a => a.textContent.replace(/[\d+]+/g, '').trim()));
    const chips = () => S(() => [...document.querySelectorAll('.qa-side .qa-chip')].map(a => a.textContent.trim()));
    return { S, until, hash, secN, secRows, listN, nav, chips };
  };

  /* ---------- contractor ---------- */
  console.log('\n[online · contractor (หัวหน้าช่าง): lands on วันนี้]');
  {
    const { ctx, page, errs } = await open(['headman']); const { S, until, hash, secN, secRows, listN, nav, chips } = tools(page);
    ok(await until(() => location.hash === '#/today' && !!document.querySelector('.qa-today')), 'opening the app lands on #/today');
    ok(await S(() => document.querySelector('.qa-today').dataset.role === 'ct'), 'Today page for the contractor role');
    ok(await until(() => !!document.querySelector('[data-today="fix"] .qa-task')), 'งานที่ต้องแก้ listed');
    ok((await S(() => [...document.querySelectorAll('[data-today]')].map(s => s.dataset.today).join(','))) === 'fix,req', 'sections: งานที่ต้องแก้, นัดตรวจวันนี้');
    const nFix = await secN('fix'); ok(nFix === 2 && await secRows('fix') === 2, 'งานที่ต้องแก้ count 2 = rows 2');
    ok(nFix === await listN('fix'), 'count = the “ฉันต้องแก้” list (' + nFix + ')');
    ok(await S(() => /ลูกปูนหลุด/.test(document.querySelector('[data-today="fix"] .qa-task').textContent)), 'sorted by due date (the overdue one first)');
    ok(await secN('req') === 1 && await secRows('req') === 1, 'นัดตรวจวันนี้: only today’s request (not tomorrow’s)');
    ok(await S(() => !!document.getElementById('qa-today-req')), 'big “ขอตรวจงาน” button');
    await page.click('#qa-today-req'); ok(await until(() => !!document.querySelector('.qo-ov, .dlg-back, [role="dialog"]')), 'it opens the request form');
    await S(() => document.querySelectorAll('.qo-ov, .dlg-back').forEach(n => n.remove()));
    const nv = await nav(); ok(nv.join(',') === 'วันนี้,โครงการ,แชท,ฉัน', 'contractor main menu: 4 tabs, no report button (' + nv.join(',') + ')');
    await hash('#/'); const ch = await chips(); ok(ch.join(',') === 'ใบขอตรวจ,แผนงาน', 'project shortcuts: ใบขอตรวจ + แผนงาน (contractor reports progress, rule 3.1) (' + ch.join(',') + ')');
    await hash('#/me'); ok(await S(() => ['#/today', '#/tasks', '#/tasks/req', '#/overview', '#/drawings', '#/members'].every(h => !!document.querySelector('#qa-main a[href="' + h + '"]'))), 'hidden pages are still under “ฉัน”');
    await hash('#/today'); await page.click('[data-today="fix"] .qa-task'); await page.waitForTimeout(500);
    ok(await S(() => /^#\/t\/r1\//.test(location.hash)), 'tapping a row opens that item');
    await hash('#/today'); await page.click('[data-today="req"] .qa-task'); ok(await until(() => !!document.querySelector('.qo-tasks')), 'tapping my request opens the request list');
    ok(!errs.length, 'no page errors ' + errs.join(' | '));
    await ctx.close();
  }

  /* ---------- inspector ---------- */
  console.log('\n[online · inspector (QC)]');
  {
    const { ctx, page, errs } = await open(['qc']); const { S, until, hash, secN, secRows, listN, nav, chips } = tools(page);
    ok(await until(() => location.hash === '#/today' && document.querySelector('.qa-today') && document.querySelector('.qa-today').dataset.role === 'qc'), 'lands on Today, QC role');
    ok(await until(() => !!document.querySelector('[data-today="re"] .qa-task')), 'รอตรวจซ้ำ listed');
    ok((await S(() => [...document.querySelectorAll('[data-today]')].map(s => s.dataset.today).join(','))) === 'req,re,fix', 'sections: นัดวันนี้, รอตรวจซ้ำ (+ งานแก้ของฉัน)');
    const nRe = await secN('re'); ok(nRe === 1 && await secRows('re') === 1 && nRe === await listN('re'), 'รอตรวจซ้ำ count = rows = #/tasks/re (' + nRe + ')');
    ok(await secN('req') === 1, 'นัดวันนี้ 1');
    const nv = await nav(); ok(nv.join(',') === 'วันนี้,โครงการ,รายงาน,แชท,ฉัน', 'QC menu keeps the report button (' + nv.join(',') + ')');
    await hash('#/'); const ch = await chips(); ok(ch.includes('ภาพรวม') && !ch.includes('สมาชิก'), 'shortcuts without สมาชิก (' + ch.join(',') + ')');
    await hash('#/today'); await page.click('[data-today="req"] .qa-task');
    ok(await until(() => !!document.querySelector('#qh-sheet button[data-form]') || (window.__qcHome && window.__qcHome.view() === 'form')), 'tapping today’s inspection starts its report');
    ok(!errs.length, 'no page errors ' + errs.join(' | '));
    await ctx.close();
  }

  /* ---------- PM + sample project ---------- */
  console.log('\n[online · PM: overdue, critical, holds; view as contractor; sample project]');
  {
    const { ctx, page, errs } = await open(['pm'], { width: 1280, height: 900 }); const { S, until, hash, secN, secRows, listN, nav, chips } = tools(page);
    ok(await until(() => location.hash === '#/today' && document.querySelector('.qa-today') && document.querySelector('.qa-today').dataset.role === 'pm'), 'desktop too lands on Today, PM role');
    ok(await until(() => !!document.querySelector('[data-today="hold"] .qa-task')), 'hold point listed');
    ok((await S(() => [...document.querySelectorAll('[data-today]')].map(s => s.dataset.today).join(','))).startsWith('late,crit,hold'), 'sections: เลยกำหนด, วิกฤต, Hold');
    const nL = await secN('late'), nC = await secN('crit'), nH = await secN('hold');
    ok(nL === 1 && nL === await secRows('late') && nL === await listN('late'), 'เลยกำหนด count = rows = #/tasks/late (' + nL + ')');
    ok(nC === 1 && nC === await secRows('crit') && nC === await listN('crit'), 'วิกฤต count = rows = #/tasks/crit (' + nC + ')');
    await hash('#/overview'); const oH = await S(() => [...document.querySelectorAll('#qa-main .qa-note.bad')].filter(a => /จุดหยุดตรวจ/.test(a.textContent)).length); await hash('#/today');
    ok(nH === 1 && nH === oH, 'Hold count = the overview’s hold notes (' + nH + ')');
    await page.click('[data-today="hold"] .qa-task'); await page.waitForTimeout(400); ok(await S(() => decodeURIComponent(location.hash) === '#/c/ch_ชั้น 1'), 'tapping the hold opens its zone');
    await hash('#/today'); await page.click('[data-today="crit"] .qa-task'); await page.waitForTimeout(400); ok(await S(() => location.hash === '#/t/r1/i2' || /^#\/t\/r1\//.test(location.hash)), 'tapping a critical item opens it');
    const ch = await chips(); ok(['ใบขอตรวจ', 'แบบล่าสุด', 'สมาชิก', 'ภาพรวม'].every(c => ch.includes(c)), 'PM shortcuts: all (' + ch.join(',') + ')');
    await S(() => window.__qcApp.previewAs('ผู้รับเหมา', ['ins_view', 'ins_fix', 'ch_post', 'req_create'])); await hash('#/today');
    ok(await S(() => document.querySelector('.qa-today').dataset.role === 'ct' && /ดูในฐานะ/.test(document.querySelector('#qa-main').innerText)), 'view as contractor: the contractor’s Today');
    const nv = await nav(); ok(nv.join(',') === 'วันนี้,โครงการ,แชท,ฉัน', 'and the contractor’s menu (' + nv.join(',') + ')');
    await S(() => window.__qcApp.previewAs(null)); await hash('#/today');
    ok((await nav()).includes('รายงาน'), 'back as PM: report button again');

    console.log('\n[online · sample project: only on the button, under the company, deletable]');
    ok(await S(() => !window.__fake.S.newProjects), 'no sample project made by itself');
    await hash('#/welcome'); ok(await S(() => !!document.getElementById('qa-sample-try') && /ลองกับโครงการตัวอย่าง/.test(document.getElementById('qa-sample-try').textContent)), 'welcome offers “ลองกับโครงการตัวอย่าง”');
    await page.click('#qa-sample-try');
    await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(2500);
    ok(await S(() => (window.__fake.S.newProjects || []).length === 1 && /^โครงการตัวอย่าง.*ลบได้/.test(window.__fake.S.newProjects[0].name)), 'one project made, clearly named (' + await S(() => (window.__fake.S.newProjects || [{}])[0].name) + ')');
    ok(await until(() => window.__qcApp.model().project === 'pn0', null, 8000), 'the app switches to it');
    ok(await until(() => !!document.getElementById('qa-sample-bar') && /ตัวอย่าง/.test(document.getElementById('qa-sample-bar').textContent), null, 8000), '“ตัวอย่าง” band shown');
    ok(await until(() => window.__qcApp.model().docs.length === 2, null, 10000), 'filled with the two sample reports');
    ok(await until(() => window.__qcApp.model().channels.some(c => c.name === 'ชั้น 3' && c.hold === 'H')), 'and its zones (ชั้น 3 = hold point)');
    await S(() => window.__qcOnline.sync()); ok(await until(() => Object.values(window.__fake.S.insp).filter(h => h.project_id === 'pn0').length === 2, null, 10000), 'sample reports reached the server under that project');
    ok(await until(() => { location.hash = '#/today'; const b = document.querySelector('[data-today="late"] .qa-today-n'); return b && +b.dataset.n >= 1; }, null, 6000), 'Today of the sample has something to show');
    for (const h of ['#/today', '#/overview', '#/me']) { await hash(h); ok(await S(() => !!document.getElementById('qa-sample-bar')), 'band on ' + h); }
    ok(await S(() => window.__qcApp.model().projects.find(p => p.id === 'p1')) && await S(() => !Object.values(window.__fake.S.insp).some(h => h.project_id === 'p1' && /DEMO/.test(h.docno))), 'the real project is untouched');
    await page.click('#qa-sample-del'); await page.waitForTimeout(300);
    ok(await S(() => !!document.getElementById('qc-ask-ok')), 'delete asks first');
    await page.click('#qc-ask-ok');
    await page.waitForTimeout(3000); await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(1500);
    ok(await S(() => !!(window.__fake.S.archived || {}).pn0), 'sample project archived on the server');
    ok(await S(() => !Object.values(window.__fake.S.insp).some(h => h.project_id === 'pn0')), 'its reports deleted');
    ok(await until(() => window.__qcApp && window.__qcApp.model().project === 'p1' && !document.getElementById('qa-sample-bar')), 'back on the real project, no band');
    ok(!errs.length, 'no page errors ' + errs.join(' | '));
    await ctx.close();
  }

  /* ---------- offline ---------- */
  console.log('\n[offline: Today, sample project built on this device]');
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => { localStorage.setItem('qa-welcomed', '1'); });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('native dialog: ' + d.message()); d.dismiss(); });
    await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
    const { S, until, hash, secN, secRows, listN, nav } = tools(page);
    ok(await S(() => location.hash === '#/'), 'offline still opens on the project page');
    ok((await nav())[0] === 'วันนี้', '“วันนี้” is the first tab');
    await hash('#/today'); ok(await S(() => !!document.getElementById('qa-sample-try')), 'empty device: Today offers the sample project');
    await page.click('#qa-sample-try');
    ok(await until(() => !!document.getElementById('qa-sample-bar') && window.__qcApp.model().docs.length === 2, null, 8000), 'sample built locally: band + 2 reports');
    ok(await until(() => location.hash === '#/today' && !!document.querySelector('[data-today="hold"] .qa-task')), 'Today of the sample (hold ชั้น 3 listed)');
    const nL = await secN('late'), nC = await secN('crit');
    ok(nL === 1 && nL === await secRows('late') && nL === await listN('late'), 'เลยกำหนด count = rows = list (' + nL + ')');
    ok(nC === 1 && nC === await listN('crit'), 'วิกฤต count = list (' + nC + ')');
    ok(await S(() => !!document.querySelector('[data-today="re"]')), 'offline also shows รอตรวจซ้ำ (one person does everything)');
    const nv = await nav(); ok(nv.join(',') === 'วันนี้,โครงการ,รายงาน,แจ้งเตือน,ฉัน', 'offline menu (' + nv.join(',') + ')');
    await page.click('[data-today="crit"] .qa-task'); await page.waitForTimeout(400); ok(await S(() => /^#\/t\//.test(location.hash)), 'tap opens the item');
    await hash('#/today'); await page.click('#qa-sample-del'); await page.click('#qc-ask-ok');
    ok(await until(() => !document.getElementById('qa-sample-bar') && !(window.__qcDocs() || []).length && !window.__qcApp.model().projects.some(p => /ตัวอย่าง/.test(p.name)), null, 6000), 'delete: band, reports and project gone');
    ok(await S(() => !Object.keys(localStorage).some(k => /ตัวอย่าง/.test(k))), 'nothing of it left in local storage');
    await page.setViewportSize({ width: 390, height: 844 }); await hash('#/today');
    ok(await S(() => [...document.querySelectorAll('#qa-main button, #qa-main a, .qa-nav a, .qa-nav button')].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().height >= 44)), 'touch targets ≥ 44px');
    ok(!errs.length, 'no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`); await browser.close(); process.exit(fail ? 1 : 0);
})();
