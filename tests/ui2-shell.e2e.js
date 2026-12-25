// Run: python3 -m http.server 8911 (repo root) & node tests/ui2-shell.e2e.js [path]
// New front end, PR 1.1 (pwa-ui2.js): the switch new/old, the bottom bar per role, the chat button and its count on
// every page, the four-column computer layout, the words the new pages must not use. Online with the fake server (schema 25), and offline.
// env SHOTS=<folder> also saves the screenshots for the pull request.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const { FAKE } = require('./online-mode.e2e.js');
const ME = '11111111-2222-3333-4444-555555555555', OTHER = '99999999-8888-7777-6666-555555555555';
const PHONE = { width: 390, height: 844 }, TABLET = { width: 960, height: 800 }, PC = { width: 1440, height: 900 };
const BANNED = ['ผู้ขอ', 'รอรับนัด', 'ใบขอตรวจ', 'ผู้รับเหมาแจ้งว่าแก้แล้ว'];
const ROLES = [{ id: 'pm', name: 'PM', color: '#1F5FA8', position: 80, base: 'pm', perms: ['*'], builtin: true },
  { id: 'qc', name: 'วิศวกร QC', color: '#0E7C66', position: 70, base: 'foreman', perms: ['ins_view', 'ins_create', 'ins_edit_own', 'ins_recheck', 'ins_assign', 'ch_post', 'dw_upload', 'req_answer', 'ins_fix'], builtin: true },
  { id: 'foreman', name: 'โฟร์แมน', color: '#B26B00', position: 60, base: 'foreman', perms: ['ins_view', 'ins_create', 'ins_edit_own', 'ch_post', 'req_create', 'pl_progress', 'ins_fix'], builtin: true }];

function day(k) { const d = new Date(Date.now() + 7 * 3600e3); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); }
function state(role) {
  const now = new Date().toISOString(), Z = (id, name, category, position, hold) => ({ id, project_id: 'p1', name, category, kind: 'zone', hold: hold || '', standard_ref: '', position });
  const it = (id, o) => Object.assign({ id: 'r1.' + id, inspection_id: 'r1', project_id: 'p1', ord: 0, loc: '', chk: '', res: 'fix', note: '', cat: '', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '', rchk_at: null, assignee_id: null, due_date: null, fixed_note: '', status: 'open', severity: '' }, o);
  const rq = (id, o) => Object.assign({ id, project_id: 'p1', title: '', status: 'requested', scheduled_at: day(0) + 'T06:00:00.000Z', inspector_id: role === 'foreman' ? OTHER : ME, requested_by: role === 'foreman' ? ME : OTHER, hold: true, loc: 'เสา-คาน-พื้น ชั้น 3', cat: '', next_step: '', note: '', inspection_id: null, result_note: '', result_photos: [], created_at: now }, o);
  const msg = (id, ch, author) => ({ id, client_id: id, project_id: 'p1', channel_id: ch, item_id: null, author, body: 'ข้อความ ' + id, kind: 'msg', photos: [], created_at: now });
  return {
    insp: { r1: { id: 'r1', project_id: 'p1', owner_id: ME, docno: 'QC-1', insp_date: day(-3), site: '', work: 'งานโครงสร้าง', weather: '', meta: { project: 'Tower A', docno: 'QC-1', work: 'งานโครงสร้าง', date: day(-3) }, sign: {}, summary: '', remarks: '', rev: 0, created_at: now, updated_at: now, deleted_at: null, folder_id: null, extra: { v: 2 } } },
    items: {
      'r1.i1': it('i1', { loc: 'เสา-คาน-พื้น ชั้น 2 · B2-3', chk: 'ระยะหุ้มคอนกรีตคาน', assignee_id: ME, due_date: day(3), status: 'assigned' }),
      'r1.i2': it('i2', { ord: 1, loc: 'เสา-คาน-พื้น ชั้น 3 · C3-1', chk: 'เหล็กเสา', res: 'bad', assignee_id: OTHER, due_date: day(-1), status: 'assigned', severity: 'critical' }),
      'r1.i3': it('i3', { ord: 2, loc: 'ก่ออิฐ ชั้น 1 · W1', chk: 'แนวก่อ', assignee_id: OTHER, due_date: day(4), status: 'fixed' })
    },
    reqs: { q1: rq('q1', { title: 'เหล็กเสา ชั้น 3' }), q2: rq('q2', { title: 'แบบหล่อคาน-พื้น ชั้น 3', status: 'accepted', hold: false }) },
    folders: {}, blobs: {}, events: [], calls: [], zones: [],
    w: { chs: { z2: Z('z2', 'เสา-คาน-พื้น ชั้น 2', 'งานโครงสร้าง', 0, 'H'), z3: Z('z3', 'เสา-คาน-พื้น ชั้น 3', 'งานโครงสร้าง', 1), a1: Z('a1', 'ก่ออิฐ ชั้น 1', 'งานสถาปัตย์', 2), m1: Z('m1', 'ไฟฟ้า-สุขาภิบาล ชั้น 1', 'งานระบบ', 3),
      ch_room: { id: 'ch_room', project_id: 'p1', name: 'ห้องรวม', category: 'แชท', kind: 'topic', hold: '', position: 100 }, ch_ann: { id: 'ch_ann', project_id: 'p1', name: 'ประกาศ', category: 'ทั่วไป', kind: 'announce', hold: '', position: 0 } },
    /* unread for me: 2 in the room + 1 announcement; my own message and the sub-item's message are not team chat */
    msgs: [msg('m1', 'ch_room', OTHER), msg('m2', 'ch_room', OTHER), msg('m3', 'ch_ann', OTHER), msg('m4', 'ch_room', ME), msg('m5', 'z2', OTHER)],
    roles: ROLES, reads: {}, plan: {}, bl: [], cm: {}, audit: [], code: 'SCC-4K7', joined: true, co: { name: 'บริษัท ทดสอบ', plan: 'team', standards: [] }, my: { p1: [role] }, access: {} }
  };
}

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m, x === undefined ? '' : JSON.stringify(x)); } };
  const errs = [];
  async function open(role, viewport, query, saved) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript(([s, saved]) => { if (!sessionStorage.getItem('fakeS')) { sessionStorage.setItem('fakeS', s); if (saved) localStorage.setItem('qa-ui', saved); }
      sessionStorage.setItem('fk-schema', '25'); localStorage.setItem('qa-welcomed', '1'); localStorage.setItem('qc-mode', 'online'); }, [JSON.stringify(state(role)), saved || '']);
    await ctx.addInitScript(FAKE);
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(role + ': ' + e.message)); page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    await page.goto(BASE + 'index.html' + (query || ''), { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__qcApp && window.__qcApp.model().items.length === 3 && window.__qcApp.model().channels.length === 6 && Object.keys(window.__qcApp.model().unread).length === 3, null, { timeout: 15000 });
    await page.waitForTimeout(400);
    const hash = h => page.evaluate(x => { location.hash = x; }, h).then(() => page.waitForTimeout(400));
    const nav = () => page.$$eval('.qa-nav > *', a => a.map(x => (x.lastChild.textContent || '').trim()));
    const chat = () => page.$eval('.u2-top [data-chat]', a => ({ n: a.dataset.chat, text: a.textContent, href: a.getAttribute('href'), seen: a.getBoundingClientRect().height >= 40 })).catch(() => null);
    const seen = s => page.$$eval(s, a => a.some(x => x.getBoundingClientRect().width > 0));
    const words = () => page.evaluate(b => { const t = document.getElementById('qa').innerText; return b.filter(w => t.includes(w)); }, BANNED);
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const shot = async n => { if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
    return { ctx, page, hash, nav, chat, seen, words, wide, shot };
  }

  console.log('\n[phone: bottom bar per role, chat on every page]');
  await Promise.all([['pm', '+ ตรวจงาน', 'inspect'], ['qc', '+ ตรวจงาน', 'inspect'], ['foreman', '+ ขอตรวจ', 'request']].map(async ([role, plus, kind]) => {
    const t = await open(role, PHONE, '?ui=new');
    ok(JSON.stringify(await t.nav()) === JSON.stringify(['วันนี้', 'โครงการ', plus, 'ฉัน']), role + ': วันนี้ · โครงการ · ' + plus + ' · ฉัน', await t.nav());
    const roleName = { pm: 'ผู้จัดการโครงการ', qc: 'ผู้ตรวจ', foreman: 'โฟร์แมน' }[role];
    ok((await t.page.textContent('.qa-main > .qa-hd')).includes('(' + roleName + ')'), role + ': the title says ' + roleName);
    ok(await t.seen('.u2-top a[href="#/noti"]'), role + ': notifications open from the Today page');
    await t.shot('phone-today-' + role);
    for (const h of ['#/today', '#/', '#/me', '#/overview', '#/drawings', '#/tasks', '#/c/z2', '#/t/r1/i1']) {
      await t.hash(h); const c = await t.chat();
      ok(c && c.n === '3' && /3/.test(c.text) && c.href === '#/chat' && c.seen, role + ' ' + h + ': chat button with 3 unread', c);
      if (['#/today', '#/', '#/me'].includes(h)) { const w = await t.words(); ok(!w.length, role + ' ' + h + ': none of the old words', w); }
      ok(await t.wide() <= 0, role + ' ' + h + ': no sideways scroll');
      if (h === '#/') await t.shot('phone-project-' + role);
      if (h === '#/me') await t.shot('phone-me-' + role);
    }
    await t.hash('#/today'); await t.page.click('.u2-plus');
    if (kind === 'request') ok(await t.page.waitForFunction(() => location.hash === '#/tasks/ask', null, { timeout: 5000 }).then(() => true, () => false), role + ': + opens the request form');
    else ok(await t.page.waitForFunction(() => location.hash === '#/tasks/inspect', null, { timeout: 5000 }).then(() => true, () => false), role + ': + lists the work to inspect');
    await t.ctx.close();
  }));
  {
    const t = await open('qc', PHONE, '?ui=new');
    await t.page.click('.u2-top [data-chat]'); await t.page.waitForTimeout(600);
    ok(/^#\/c\/(ch_room|ch_ann)$/.test(await t.page.evaluate(() => location.hash)), 'the chat button opens the team chat');
    ok(!(await t.chat()) && !(await t.page.$('.qa-nav [aria-current]')), 'in the chat: no chat button, no tab marked');
    await t.ctx.close();
  }

  console.log('\n[computer: four columns, team chat first]');
  await Promise.all(['pm', 'qc', 'foreman'].map(async role => {
    const t = await open(role, PC, '?ui=new');
    const L = await t.page.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), side = document.querySelector('.u2-side');
      return { first: side.firstElementChild.textContent, rail: r('.qa-rail').width, sideX: r('.qa-side').x, mainX: r('.qa-main').x, cuts: [...side.querySelectorAll('.u2-cut')].map(x => x.textContent), groups: [...side.querySelectorAll('[data-group]')].map(x => x.dataset.group),
        unread: [...side.querySelectorAll('.u2-chat [data-unread]')].reduce((n, x) => n + +x.dataset.unread, 0), order: [...side.children].map(x => x.className || x.dataset.group) }; });
    ok(/^แชททีม/.test(L.first) && L.unread === 3, role + ': แชททีม is first in the side menu, 3 unread', L);
    ok(L.rail === 144 && L.sideX === 144 && L.mainX === 434, role + ': rail, menu and page side by side', L);
    ok(L.cuts.join() === 'ภาพรวม,แผนงาน,แบบ,รายงาน' || (role === 'qc' && L.cuts.join() === 'ภาพรวม,แบบ,รายงาน'), role + ': shortcuts', L.cuts);
    ok(L.groups.join() === 'งานโครงสร้าง,งานสถาปัตย์,งานระบบ' && L.order.indexOf('u2-cuts') < L.order.indexOf('งานโครงสร้าง'), role + ': work groups after the shortcuts', L.groups);
    ok(!(await t.seen('.qa-nav')) && !(await t.seen('.u2-top')), role + ': no phone bars');
    ok(!(await t.words()).length && await t.wide() <= 0, role + ': none of the old words, no sideways scroll', await t.words());
    ok(await t.seen('.qa-main > .qa-hd a[href="#/noti"]') && await t.seen('.qa-main > .qa-hd a[href="#/search"]'), role + ': search and notifications in the Today title');
    await t.shot('pc-today-' + role);
    await t.hash('#/c/z2'); ok(await t.seen('.qa-aside') && await t.page.$eval('[data-zone="z2"]', a => a.getAttribute('aria-current') === 'page'), role + ': a sub-item opens with the detail panel, marked in the menu');
    if (role === 'pm') await t.shot('pc-zone-pm');
    await t.ctx.close();
  }));
  {
    const t = await open('pm', PC, '?ui=new');
    const z = await t.page.$$eval('.u2-zone', a => Object.fromEntries(a.map(x => [x.dataset.zone, x.textContent])));
    ok(/ยังห้ามทำต่อ.*ต้องแก้ 1/.test(z.z2) && /เลยกำหนด/.test(z.z3) && /รอตรวจซ้ำ/.test(z.a1) && z.m1 === 'ไฟฟ้า-สุขาภิบาล ชั้น 1', 'each sub-item says its state in words', z);
    await t.ctx.close();
    const m = await open('pm', TABLET, '?ui=new'); await m.hash('#/');
    ok(await m.seen('.qa-nav') && await m.seen('.u2-side') && !(await m.seen('.qa-rail')) && await m.page.evaluate(() => location.hash) === '#/', '960px: the phone layout, and the project tab stays open');
    await m.hash('#/today'); ok(await m.seen('.qa-main') && !(await m.seen('.qa-side')), '960px: one page at a time');
    await m.ctx.close();
  }

  console.log('\n[the switch]');
  {
    const t = await open('qc', PHONE);
    const isOld = () => t.page.evaluate(() => !window.QAui2 && !document.querySelector('.ui2,.u2-top') && !!document.querySelector('.qa-nav .qa-fab') && document.querySelectorAll('.qa-nav > *').length === 5);
    ok(await isOld(), 'the old front end is the default, and pwa-ui2.js is not loaded');
    const before = await t.page.$eval('#qa', a => a.innerHTML);
    await t.hash('#/me');
    await Promise.all([t.page.waitForNavigation({ waitUntil: 'networkidle' }), t.page.click('#qa-ui-switch')]);
    ok(await t.page.waitForSelector('#qa.ui2 .u2-plus', { timeout: 10000 }).then(() => true, () => false) && await t.page.evaluate(() => localStorage.getItem('qa-ui')) === 'new', 'ฉัน › ลองหน้าใหม่ switches, and is remembered');
    await t.page.waitForTimeout(1200);
    await Promise.all([t.page.waitForNavigation({ waitUntil: 'networkidle' }), t.page.click('#qa-ui-switch')]);
    await t.page.waitForSelector('.qa-nav .qa-fab', { timeout: 10000 }); await t.hash('#/today'); await t.page.waitForTimeout(1200);
    ok(await isOld(), 'กลับไปหน้าเดิม switches back');
    const strip = s => s.replace(/อัปเดต[^<]*/g, '');
    ok(strip(await t.page.$eval('#qa', a => a.innerHTML)) === strip(before), 'the old Today page is exactly as before the visit');
    await t.ctx.close();
    const u = await open('qc', PHONE, '?ui=new'); await u.hash('#/me');
    ok(await u.page.evaluate(() => localStorage.getItem('qa-ui')) === null, '?ui=new is for this page load only');
    await Promise.all([u.page.waitForNavigation({ waitUntil: 'networkidle' }), u.page.click('#qa-ui-switch')]);
    ok(await u.page.waitForSelector('.qa-nav .qa-fab', { timeout: 10000 }).then(() => true, () => false) && !/ui=/.test(u.page.url()), 'switching back also drops ?ui=new');
    await u.ctx.close();
    const o = await open('qc', PHONE, '?ui=old', 'new');
    ok(await o.page.evaluate(() => !window.QAui2), '?ui=old wins over the saved choice');
    await o.ctx.close();
  }

  console.log('\n[offline]');
  {
    const ctx = await browser.newContext({ viewport: PHONE });
    await ctx.addInitScript(() => { localStorage.setItem('qa-welcomed', '1'); localStorage.setItem('qc-loc-projects', '["Tower A"]'); });
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push('offline: ' + e.message));
    await page.goto(BASE + 'index.html?mode=offline&ui=new#/today', { waitUntil: 'networkidle' }); await page.waitForSelector('.u2-plus', { timeout: 10000 });
    ok(!(await page.$('[data-chat]')) && (await page.$$('.qa-nav > *')).length === 4, 'no chat button, the same four tabs');
    await ctx.close();
  }

  ok(!errs.length, 'no page errors', errs);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
