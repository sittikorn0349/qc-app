// The sample project of design board J0-Data for the tests of the new front end's pages (ui2-jobs.e2e.js), on the fake server.
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const ME = '11111111-2222-3333-4444-555555555555', OTHER = '99999999-8888-7777-6666-555555555555', FM = '77777777-6666-5555-4444-333333333333';
const ROLES = [{ id: 'pm', name: 'PM', color: '#1F5FA8', position: 80, base: 'pm', perms: ['*'], builtin: true },
  { id: 'qc', name: 'วิศวกร QC', color: '#0E7C66', position: 70, base: 'foreman', perms: ['ins_view', 'ins_create', 'ins_edit_own', 'ins_recheck', 'ins_assign', 'ch_post', 'dw_upload', 'req_answer', 'req_create', 'ins_fix'], builtin: true },
  { id: 'foreman', name: 'โฟร์แมน', color: '#B26B00', position: 60, base: 'foreman', perms: ['ins_view', 'ins_create', 'ins_edit_own', 'ch_post', 'req_create', 'pl_progress', 'ins_fix'], builtin: true }];
const day = k => { const d = new Date(Date.now() + 7 * 3600e3); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
/* who = the signed-in role (ME): pm | qc | foreman. The reports are the inspector's, the foreman (FM) fixes C3-1 and C3-2 */
function state(who) {
  const now = new Date().toISOString(), qc = who === 'qc' ? ME : OTHER, fm = who === 'foreman' ? ME : FM, pm = who === 'pm' ? ME : who === 'qc' ? OTHER : 'aaaaaaaa-0000-4000-8000-000000000001', S = { insp: {}, items: {} };
  const ch = (id, name, category, position, hold) => ({ id, project_id: 'p1', name, category, kind: 'zone', hold: hold || '', standard_ref: '', position });
  const rep = (id, docno, ago, work, contractor, ntf) => { S.insp[id] = { id, project_id: 'p1', owner_id: qc, docno, insp_date: day(-ago), site: '', work, weather: '', meta: { project: 'อาคารพักอาศัย 8 ชั้น', docno, work, contractor, date: day(-ago) }, sign: { inspector: { name: 'วิศวกรสมชาย', date: day(-ago) } }, summary: '', remarks: '', rev: 1, folder_id: null, deleted_at: null, extra: { v: 2, ntf }, created_at: now, updated_at: now }; };
  let ord = 0;
  const it = (doc, id, loc, chk, o) => { S.items[doc + '.' + id] = Object.assign({ id: doc + '.' + id, inspection_id: doc, project_id: 'p1', ord: ord++, loc, chk, res: 'fix', note: '', cat: 'เหล็กเสริม', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '', rchk_at: null, assignee_id: null, contractor_id: null, due_date: null, fixed_note: '', severity: 'major', status: 'open', updated_at: now }, o); };
  const told = { at: now, by: qc, ct: 'ct_ksd', n: 'แจ้ง-001' };
  rep('rb2', 'QC-2F-RB-001', 0, 'เหล็กคาน-พื้น ชั้น 2', 'บจก. ก่อสร้างดี', { b23: told, s205: told });
  it('rb2', 'ok1', 'เสา-คาน-พื้น ชั้น 2 · B2-1', 'จำนวนเหล็กคาน', { res: 'ok', status: null, severity: '' });
  it('rb2', 'b23', 'เสา-คาน-พื้น ชั้น 2 · B2-3', 'ระยะหุ้มคอนกรีตคาน', { note: 'วัด 2.0 ซม. · แบบ 2.5 ซม.', due_date: day(3), contractor_id: 'ct_ksd' });
  it('rb2', 's205', 'เสา-คาน-พื้น ชั้น 2 · S2-05', 'ระยะทาบเหล็กพื้น', { note: 'วัด 0.40 ม. · แบบ 0.48 ม.', due_date: day(3), contractor_id: 'ct_ksd' });
  rep('rc3', 'QC-3F-RB-004', 3, 'เหล็กเสา ชั้น 3', 'บจก. ก่อสร้างดี', { c31: told, c32: told });
  it('rc3', 'c31', 'เสา-คาน-พื้น ชั้น 3 · C3-1', 'เหล็กยืนเสา', { res: 'bad', severity: 'critical', due_date: day(-1), assignee_id: fm, contractor_id: 'ct_ksd', status: 'assigned' });
  it('rc3', 'c32', 'เสา-คาน-พื้น ชั้น 3 · C3-2', 'แนวแบบหล่อเสา', { due_date: day(-1), assignee_id: fm, contractor_id: 'ct_ksd', status: 'fixed', fixed_note: 'ปรับแนวแล้ว' });
  rep('el1', 'QC-1F-EL-003', 1, 'ไฟฟ้า-สุขาภิบาล ชั้น 1', 'หจก. ไฟฟ้ารุ่งเรือง');
  ['ห้อง 101', 'ห้อง 102', 'ทางเดิน'].forEach((l, i) => it('el1', 'e' + (i + 1), 'ไฟฟ้า-สุขาภิบาล ชั้น 1 · ' + l, 'ท่อร้อยสายไฟ', { cat: 'งานไฟฟ้า', severity: 'minor', due_date: day(2), contractor_id: 'ct_el' }));
  const rq = (id, title, zone, d, hm, status, by, hold, task) => ({ id, project_id: 'p1', title, loc: zone, cat: 'เหล็กเสริม', next_step: '', note: '', status, hold, task_id: task || null, scheduled_at: new Date(day(d) + 'T' + hm + ':00+07:00').toISOString(), inspector_id: qc, requested_by: by, result_note: '', result_photos: [], created_at: now });
  const pt = (id, name, lvl, position, c, o) => [id, Object.assign({ id, project_id: 'p1', name, lvl, position, start: day(-3), dur: 5, pct: 0, preds: [], channel_id: c || null, hold_channel_id: null, weight: 0 }, o)];
  const w = { chs: { ch_ann: { id: 'ch_ann', project_id: 'p1', name: 'ประกาศ', category: 'ทั่วไป', kind: 'announce', position: -1 }, ch_room: { id: 'ch_room', project_id: 'p1', name: 'ห้องรวม', category: 'แชท', kind: 'topic', position: 100 },
      s2: ch('s2', 'เสา-คาน-พื้น ชั้น 2', 'งานโครงสร้าง', 1, 'H'), s3: ch('s3', 'เสา-คาน-พื้น ชั้น 3', 'งานโครงสร้าง', 2, 'H'), m1: ch('m1', 'ไฟฟ้า-สุขาภิบาล ชั้น 1', 'งานระบบ', 3, 'W') },
    msgs: [], roles: ROLES, reads: {}, bl: [], cm: {}, audit: [], access: {}, joined: true, code: 'x', co: { name: 'บริษัท ทดสอบ', plan: 'team', standards: [] }, my: { p1: [who] },
    people: [{ id: pm, name: 'คุณสมศักดิ์', email: 'a@x', base: 'pm', roles: ['pm'] }, { id: qc, name: 'วิศวกรสมชาย', email: 'b@x', base: 'foreman', roles: ['qc'] }, { id: fm, name: 'โฟร์แมนวิชัย', email: 'c@x', base: 'foreman', roles: ['foreman'] }].filter((p, i, a) => a.findIndex(x => x.id === p.id) === i),
    firms: [{ id: 'ct_ksd', name: 'บจก. ก่อสร้างดี', contact: 'คุณบุญมี', phone: '081-234-5678', trades: ['งานโครงสร้าง'] }, { id: 'ct_el', name: 'หจก. ไฟฟ้ารุ่งเรือง', contact: 'คุณวิทยา', phone: '089-111-2222', trades: ['งานระบบ'] }, { id: 'ct_sm', name: 'ร้านช่างสีมานะ', contact: 'คุณมานะ', phone: '086-333-4444', trades: ['งานสถาปัตย์'] }],
    plan: Object.fromEntries([pt('g1', 'งานโครงสร้าง', 0, 0), pt('ps2', 'เสา-คาน-พื้น ชั้น 2', 1, 1, 's2'), pt('fw2', 'แบบหล่อคาน-พื้น ชั้น 2', 2, 2, 's2', { pct: 100 }), pt('rb2', 'เหล็กคาน-พื้น ชั้น 2', 2, 3, 's2', { pct: 80 }), pt('co2', 'เทคอนกรีตคาน-พื้น ชั้น 2', 2, 4, 's2', { start: day(3), dur: 1, hold_channel_id: 's2' }),
      pt('ps3', 'เสา-คาน-พื้น ชั้น 3', 1, 5, 's3'), pt('rc3', 'เหล็กเสา ชั้น 3', 2, 6, 's3', { pct: 90 }), pt('sh3', 'ค้ำยันคาน-พื้น ชั้น 3', 2, 7, 's3'), pt('fw3', 'แบบหล่อคาน-พื้น ชั้น 3', 2, 8, 's3', { start: day(0) })]) };
  return Object.assign(S, { reqs: { q1: rq('q1', 'เหล็กเสา ชั้น 3', 'เสา-คาน-พื้น ชั้น 3', 0, '23:00', 'accepted', pm, true, 'rc3'), q2: rq('q2', 'ค้ำยันคาน-พื้น ชั้น 3', 'เสา-คาน-พื้น ชั้น 3', -1, '15:00', 'accepted', pm, false, 'sh3'), q3: rq('q3', 'แบบหล่อคาน-พื้น ชั้น 3', 'เสา-คาน-พื้น ชั้น 3', 1, '13:00', 'requested', fm, false, 'fw3') },
    folders: {}, blobs: {}, events: [], calls: [], zones: [], cals: { p1: { feat: {}, th: false, work: [0, 1, 2, 3, 4, 5, 6] } }, w });
}
async function run(name, body) {
  const browser = await chromium.launch(), errs = [], T = { pass: 0, fail: 0 };
  const ok = (c, m, x) => { if (c) { T.pass++; console.log('  ✓', m); } else { T.fail++; console.log('  ✗', m, x === undefined ? '' : JSON.stringify(x)); } };
  async function open(who, o) {
    o = o || {}; const s = state(who); if (o.change) o.change(s);
    const ctx = await browser.newContext({ timezoneId: 'Asia/Bangkok', viewport: o.pc ? { width: 1440, height: 900 } : { width: 390, height: 844 } });
    await ctx.addInitScript(([s, v]) => { if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', s); sessionStorage.setItem('fk-schema', v); localStorage.setItem('qa-ui', 'new'); localStorage.setItem('qa-welcomed', '1'); localStorage.setItem('qc-mode', 'online'); }, [JSON.stringify(s), String(o.schema || 32)]);
    await ctx.addInitScript(FAKE);
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    await p.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
    await p.waitForFunction(n => window.__qcApp && window.__qcApp.model().items.length === n && window.__qcApp.model().perms.length, o.items || Object.keys(s.items).length, { timeout: 15000 }).catch(async e => { throw Error(e.message + " · items: " + await p.evaluate(() => window.__qcApp && window.__qcApp.model().items.length)); });
    await p.waitForTimeout(500);
    return Object.assign(p, { ctx, go: h => p.evaluate(x => { location.hash = x; }, h).then(() => p.waitForTimeout(500)), rows: sel => p.$$eval((sel || '#qa .u2-pg') + ' .u2-row', a => a.map(e => e.innerText.replace(/\s+/g, ' ').trim())), text: () => p.$eval('#qa .qa-main', e => e.innerText), fake: f => p.evaluate('(' + f + ')(window.__fake.S)'),
      wide: () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth), shot: async n => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); } });
  }
  try { await body({ open, ok, day, ME, OTHER, FM }); } catch (e) { ok(false, name + ' stopped: ' + e.message.split('\n')[0]); }
  ok(!errs.length, 'no page errors', errs.slice(0, 5));
  await browser.close(); console.log(`${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
}
module.exports = { run };
