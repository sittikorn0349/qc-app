// Phase 1 and 2 of the work order of 2026-12-25 on the server: migrations 041 and later. Same harness as phase0.test.mjs.
//   cd tests && npm i && cp ../supabase/tests/phase1.test.mjs . && node phase1.test.mjs        (MIG_DIR to use another folder)
import { PGlite } from '@electric-sql/pglite';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const migDir = process.env.MIG_DIR || [join(here, '..', 'migrations'), join(here, '..', 'supabase', 'migrations')].find(existsSync);
const files = readdirSync(migDir).filter(f => f.endsWith('.sql')).sort();
const numberOf = f => +/^\d{8}(\d{6})_/.exec(f)[1];

const STUBS = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
create schema storage; grant usage on schema storage to anon, authenticated;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant execute on function storage.foldername(text) to authenticated;`;

const id = n => '00000000-0000-0000-0000-0000000000' + n;
const U = { admin: id('0a'), pm: id('01'), pm2: id('02'), qc: id('03'), qc2: id('04'), fm: id('05'), hm: id('06'), vw: id('07'), stranger: id('08'), out: id('09') };
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
let pass = 0, fail = 0, db;
const ok = (c, m) => { if (c) pass++; else fail++; console.log(c ? '  ✓' : '  ✗', m); };
const q = (s, p) => db.query(s, p);
async function as(u, s, p, role = u ? 'authenticated' : null) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${u ?? ''}', false); ${role ? `set role ${role};` : ''}`);
  try { return (await q(s, p)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
}
const val = async (u, s, p) => { const r = (await as(u, s, p))[0]; return r && Object.values(r)[0]; };
/* refused by the server, for the reason we expect (not because of a typo in the test) */
async function no(u, s, p, why, m, role) {
  let e = null; try { await as(u, s, p, role); } catch (x) { e = x; }
  ok(e && why.test(e.message), m + (e ? why.test(e.message) ? '' : ' → WRONG REASON: ' + e.message.split('\n')[0] : ' (did NOT fail)'));
}
const DENIED = /permission denied|row-level security/;
const anon = (s, p) => as(null, s, p, 'anon');
const run = async list => { for (const f of list) { try { await db.exec(readFileSync(join(migDir, f), 'utf8')); } catch (e) { throw new Error(f + ': ' + e.message); } } };
async function users() {
  for (const k in U) await q(`insert into auth.users(id, email, raw_user_meta_data) values ($1,$2,$3)`, [U[k], k + '@x.com', { full_name: k.toUpperCase() }]);
  await q(`update profiles set org_role='admin' where id=$1`, [U.admin]);
  await q(`update profiles set joined = true where id <> $1`, [U.stranger]);
}
const setRoles = (by, u, r, p = 'p1') => as(by, `select set_member_roles($1,$2,$3)`, [p, u, r]);
async function fresh() {
  db = new PGlite(); await db.exec(STUBS); await run(files); await users();
  await q(`update company set plan='org', project_quota=null, trial_until=null, join_open=true`);   // a customer that pays; the plan itself is tested under 046
  await as(U.admin, `insert into projects(id, name) values ('p1','อาคาร A')`);
  for (const [u, r] of [[U.pm, 'pm'], [U.pm2, 'pm'], [U.qc, 'qc'], [U.qc2, 'qc'], [U.fm, 'foreman'], [U.hm, 'headman'], [U.vw, 'everyone']]) await setRoles(U.admin, u, [r]);
}
const report = async (u, doc, items, meta = {}) => {
  await as(u, `insert into inspections(id, project_id, docno, meta) values ($1,'p1',$1,$2)`, [doc, JSON.stringify(meta)]);
  for (const [k, res, x = {}] of items) await as(u, `insert into inspection_items(id, inspection_id, loc, chk, res, assignee_id, carried_from) values ($1,$2,$3,'ระยะหุ้ม',$4,$5,$6)`,
    [doc + '.' + k, doc, 'ชั้น 1', res, x.asg || null, x.from || null]);
};
const sign = (u, doc, role = 'inspector', x = {}) => val(u, `select sign_report($1,$2,coalesce($3,report_sha($1)),$4,$5,$6,$7)`,
  [doc, role, x.sha || null, x.img === undefined ? PNG : x.img, x.name || '', JSON.stringify(x.fields || {}), x.at || null]);
const it = async k => (await q(`select * from inspection_items where id=$1`, [k])).rows[0];

await fresh();

console.log('[041 revisions]');
const dead = async d => as(U.qc, `update inspections set deleted_at = now() where id=$1`, [d]), back = async d => as(U.qc, `update inspections set deleted_at = null where id=$1`, [d]);
{
  await report(U.qc, 'r0', [['a', 'fix', { asg: U.fm }], ['b', 'fix', { asg: U.fm }], ['c', 'bad'], ['d', 'ok']]);
  ok(await sign(U.qc, 'r0') === 'ok', 'the original is signed');
  await as(U.fm, `update inspection_items set status='fixed', fixed_note='แก้แล้ว' where id='r0.a'`).catch(() => {});
  await q(`select set_config('request.jwt.claim.sub', $1, false)`, [U.fm]); await q(`update inspection_items set status='fixed', fixed_note='แก้แล้ว' where id in ('r0.a','r0.b')`);
  await val(U.qc, `select recheck_item('r0.a','ok','')`);
  ok((await it('r0.a')).status === 'approved' && (await it('r0.b')).status === 'fixed', 'one point closed, one reported fixed');
  const seal0 = await val(U.qc, `select code from evidence_seals where inspection_id='r0'`);
  ok(/^[0-9A-F]{12}$/.test(seal0), 'signing made a seal: ' + seal0);
  ok((await anon(`select verify_seal($1) v`, [seal0.toLowerCase().replace(/(....)/g, '$1-')]))[0].v.state === 'current', 'anyone can check it, typed in any way');

  await report(U.qc, 'r1', [['a', 'fix', { from: 'r0.a' }], ['b', 'fix', { from: 'r0.b' }], ['c', 'bad', { from: 'r0.c' }], ['d', 'ok']], { revOf: 'r0', revNo: 7 });
  const [a, b, c] = [await it('r1.a'), await it('r1.b'), await it('r1.c')];
  ok(a.status === 'approved' && a.rchk_by === U.qc && a.defect_id === (await it('r0.a')).defect_id && a.round === 1, 'a closed point stays closed in the revision, same defect, same round');
  ok(b.status === 'fixed' && b.fixed_by === U.fm && b.fixed_note === 'แก้แล้ว' && b.assignee_id === U.fm, 'a point reported fixed stays so');
  ok(c.status === 'open' && (await it('r0.c')).status === 'carried', 'an open one goes on in the revision only');
  const r0 = async () => (await q(`select * from inspections where id='r0'`)).rows[0], r1 = (await q(`select * from inspections where id='r1'`)).rows[0];
  ok(r1.revision_of === 'r0' && r1.rev_no === 1, 'tied to the original, numbered by the server');
  ok((await r0()).superseded_by === null && (await anon(`select verify_seal($1) v`, [seal0]))[0].v.state === 'current', 'the original counts until the revision is signed');
  await as(U.qc, `update inspections set superseded_by='r1' where id='r0'`).catch(() => {}); ok((await r0()).superseded_by === null, 'the app cannot mark it replaced');

  await as(U.qc, `select recheck_item('r1.b','bad','ยังไม่ครบ')`);
  await dead('r1');
  ok((await it('r0.a')).status === 'approved' && (await it('r0.b')).status === 'rejected' && (await it('r0.b')).rnote === 'ยังไม่ครบ' && (await it('r0.c')).status === 'open', 'the revision goes to the bin: the points go back with what happened to them');
  ok((await it('r1.b')).status === 'carried' && (await it('r0.b')).carried_to === null, '  and count once');
  await back('r1');
  ok((await it('r1.b')).status === 'rejected' && (await it('r0.b')).status === 'carried' && (await r0()).meta.revBy === 'r1', 'out of the bin again: the other way');

  await report(U.qc, 'r1x', [['z', 'ok']], { revOf: 'r0' });
  ok(await sign(U.qc, 'r1') === 'ok', 'the revision is signed');
  ok((await r0()).superseded_by === 'r1', 'now the original is replaced');
  await no(U.qc, `select sign_report('r1x','inspector',report_sha('r1x'),$1)`, [PNG], /already has a signed revision/, 'one original has one signed revision');
  const v = (await anon(`select verify_seal($1) v`, [seal0]))[0].v;
  ok(v.state === 'replaced' && v.by.docno === 'r1' && /^[0-9A-F]{12}$/.test(v.by.code) && v.fix === 3 && v.ok === 1, 'its page names the new one', v);
  ok(!/ระยะหุ้ม|ชั้น 1/.test(JSON.stringify(v)), 'and shows no details of the defects');
}

console.log('\n[041 follow-up reports]');
{
  await report(U.qc, 'k0', [['a', 'fix', { asg: U.fm }], ['b', 'fix']]);
  await q(`select set_config('request.jwt.claim.sub', $1, false)`, [U.fm]); await q(`update inspection_items set status='fixed' where id='k0.a'`);
  await report(U.qc, 'k1', [['a', 'fix', { from: 'k0.a' }], ['b', 'fix', { from: 'k0.b' }]]);
  ok((await it('k1.a')).status === 'fixed' && (await it('k1.a')).round === 2, 'reported fixed stays reported fixed in the next round');
  await dead('k1'); ok((await it('k0.a')).status === 'fixed' && (await it('k0.b')).status === 'open', 'a follow-up in the bin gives its points back');
  await report(U.qc, 'k2', [['a', 'fix', { from: 'k0.a' }]]); await back('k1');
  ok((await it('k1.a')).status === 'carried' && (await it('k1.a')).carried_to === 'k2.a' && (await it('k1.b')).status === 'open', 'taken over by another report meanwhile: this copy points there');
  ok(await val(null, `select count(*)::int from inspection_items where defect_id='k0.a' and status <> 'carried'`) === 1, 'a defect is open in one place only');
}

console.log('\n[041 seals]');
{
  await no(U.qc, `insert into evidence_seals(code, kind, project_id, inspection_id, content_sha256, snapshot) values ('AAAAAAAAAAAA','report','p1','k1','x','{}')`, [], DENIED, 'the app cannot write a seal');
  await no(U.qc, `select new_seal_code()`, [], DENIED, 'nor ask for a code');
  ok((await as(U.stranger, `select * from evidence_seals`)).length === 0, 'others do not see them');
  ok((await anon(`select verify_seal('000000000000') v`))[0].v === null, 'an unknown code finds nothing');
  const f1 = await val(U.pm, `select seal_file('p1','ch1','เหล็กคาน ชั้น 2',array['r1'])`);
  ok(f1 === await val(U.qc, `select seal_file('p1','ch1','เหล็กคาน ชั้น 2',array['r1'])`), 'an evidence file: the same reports, the same code');
  const f2 = await val(U.pm, `select seal_file('p1','ch1','เหล็กคาน ชั้น 2',array['r0','r1'])`), v = (await anon(`select verify_seal($1) v`, [f1]))[0].v;
  ok(f2 !== f1 && v.state === 'replaced' && v.by.code === f2 && v.parts.length === 1, 'a newer file replaces it');
  ok((await anon(`select verify_seal($1) v`, [f2]))[0].v.parts.filter(p => p.replaced).length === 1, 'and says which report in it was replaced');
  await no(U.qc, `select seal_file('p1','ch1','x',array['k1'])`, [], /has to be signed/, 'an unsigned report cannot be in a file');
  await no(U.stranger, `select seal_file('p1','ch1','x',array['r1'])`, [], /not a member/, 'nor can an outsider make one');
  const ch = (await as(U.pm, `insert into channels(project_id, name) values ('p1','ชั้น 2') returning id`))[0].id, at = await val(U.qc, `select code from evidence_seals where inspection_id='r1'`);
  await as(U.fm, `insert into messages(client_id, project_id, channel_id, inspection_id, body) values ('ack_r1_abc12_00000000','p1',$1,'r1','รับทราบ')`, [ch]);
  ok((await anon(`select verify_seal($1) v`, [at]))[0].v.ack.name === 'FM', 'the page says which foreman has seen the result');
  await q(`alter table inspections disable trigger user`); await q(`update inspections set work='อื่น' where id='r1'`); await q(`alter table inspections enable trigger user`);
  ok((await anon(`select verify_seal($1) v`, [at]))[0].v.state === 'changed', 'a report changed behind the lock shows');
}

console.log('\n[042 due dates, assigning, numbers]');
const day = n => new Date(Date.now() + 7 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
{
  await report(U.qc, 'd1', [['a', 'fix', { asg: U.fm }], ['b', 'fix'], ['c', 'fix']]);
  await as(U.qc, `update inspection_items set due_date=$1 where id in ('d1.a','d1.b')`, [day(3)]);
  await as(U.qc, `update inspection_items set due_date=$1 where id='d1.b'`, [day(5)]);
  ok(String((await q(`select due_date::text d, original_due::text o from inspection_items where id='d1.b'`)).rows[0].d) === day(5), 'before the contractor is told the inspector moves the date freely');
  await as(U.qc, `select item_note('d1.a','notified','แจ้ง-001','')`);
  await as(U.qc, `update inspection_items set due_date=$1, note='x' where id='d1.a'`, [day(9)]);
  let r = (await q(`select due_date::text d, original_due::text o, note from inspection_items where id='d1.a'`)).rows[0];
  ok(r.d === day(3) && r.note === 'x', 'afterwards the date stays, the rest of the write goes through');
  await no(U.qc, `select assign_item('d1.a',$1,$2)`, [U.fm, day(9)], /ask the PM/, 'nor through assign_item');
  await no(U.fm, `select item_note('d1.a','extend_req',$1,'รอของ')`, [day(-1)], /already passed/, 'no request for a day that has passed');
  ok(await val(U.fm, `select item_note('d1.a','extend_req',$1,'รอของ')`, [day(6)]) === 'ok' && await val(U.pm, `select item_note('d1.a','extend_ok','','')`) === 'ok', 'the foreman asks, the PM agrees');
  r = (await q(`select due_date::text d, original_due::text o from inspection_items where id='d1.a'`)).rows[0];
  ok(r.d === day(6) && r.o === day(3), 'the date moves and the first one is kept');
  await no(U.qc, `select assign_item('d1.c',$1,null)`, [U.vw], /cannot report fixes/, 'a point is not given to somebody who cannot report it fixed');
  await no(U.qc, `select assign_item('d1.c',$1,$2)`, [U.fm, day(-2)], /already passed/, 'nor with a date in the past');
  await as(U.fm, `select report_fixed('d1.a','เสร็จ')`).catch(async () => { await q(`select set_config('request.jwt.claim.sub', $1, false)`, [U.fm]); await q(`update inspection_items set status='fixed' where id='d1.a'`); });
  ok((await it('d1.a')).status === 'fixed', 'reported fixed');
  await no(U.qc, `select assign_item('d1.a',$1,null)`, [U.hm], /waits for a recheck/, 'not handed over while it waits for a recheck');
  ok(await val(U.fm, `select item_note('d1.a','extend_req',$1,'x')`, [day(8)]) === 'closed', 'and no more time is asked for');
  await report(U.qc, 'd2', [['a', 'fix', { from: 'd1.a' }]]);
  ok((await q(`select original_due::text o from inspection_items where id='d2.a'`)).rows[0].o === day(3), 'the first date goes along into the next report');

  for (const x of ['n1', 'n2']) await as(U.qc, `insert into inspections(id, project_id, docno) values ($1,'p1','QC-0099')`, [x]);
  ok((await q(`select docno from inspections where id='n2'`)).rows[0].docno === 'QC-0099-2', 'the same number twice: the second gets -2');
  await as(U.qc, `update inspections set docno='QC-0099', work='ก่อ' where id='n2'`);
  ok((await q(`select docno from inspections where id='n2'`)).rows[0].docno === 'QC-0099-2', 'also when the phone sends it again');
  await no(U.fm, `insert into inspection_requests(id, project_id, title, requested_by, inspector_id, scheduled_at) values ('q0','p1','x',$1,$2,now() - interval '3 days')`, [U.fm, U.qc], /already passed/, 'no booking in the past');
  ok(!/current_date/i.test(await val(null, `select pg_get_functiondef('qc_matrix(text)'::regprocedure)`)), 'the matrix uses the day in Thailand');
}

console.log('\n[043 notifications]');
const notes = async (u, k) => (await q(`select * from notifications where user_id=$1 and ($2::text is null or kind=$2) order by id`, [u, k || null])).rows;
{
  await q(`delete from notifications`);
  await report(U.qc, 'm1', [['a', 'fix', { asg: U.fm }]]);
  ok((await notes(U.fm, 'assign')).length === 1, 'told once when it is assigned');
  await report(U.qc, 'm2', [['a', 'fix', { from: 'm1.a' }]]); await dead('m2');
  ok((await notes(U.fm)).length === 1, 'not again when it goes on in a new report, or comes back');
  await no(U.fm, `update notifications set read_at = now()`, [], DENIED, 'the app does not write the table');
  ok(await val(U.fm, `select read_notifications(null)`) === 1 && await val(U.fm, `select read_notifications(null)`) === 0, 'read is marked by the person');
  await q(`update profiles set line_user_id = 'L' || id where id=$1`, [U.fm]);
  const claim = async () => (await q(`select * from claim_notifications(50)`)).rows, one = async id => (await q(`select * from notifications where id=$1`, [id])).rows[0];
  let c = await claim(); ok(c.length === 1 && c[0].line_user_id && c[0].retry_key, 'the sender takes it');
  await q(`select finish_notifications($1,'line_500: x')`, [[c[0].id]]);
  ok((await claim()).length === 0 && (await one(c[0].id)).next_try_at > new Date(), 'LINE was down: tried again later');
  await q(`update notifications set next_try_at = null, tries = 4`); c = await claim(); await q(`select finish_notifications($1,'line_500: x')`, [[c[0].id]]);
  let r = await one(c[0].id); ok(r.failed_at && !r.sent_at, 'after five times it is given up, and says so');
  await q(`insert into notifications(user_id, kind, project_id, title) values ($1,'escalate','p1','a'),($1,'critical','p1','b'),($2,'overdue','p1','c')`, [U.fm, U.pm]);
  c = await claim(); ok(c.find(x => x.title === 'b') && c.length === 3, 'three wait');
  await q(`select finish_notifications($1,'no_line')`, [c.filter(x => x.user_id === U.pm).map(x => x.id)]); await q(`select finish_notifications($1,'line_403: blocked')`, [c.filter(x => x.title === 'a').map(x => x.id)]); await q(`select finish_notifications($1)`, [c.filter(x => x.title === 'b').map(x => x.id)]);
  r = (await q(`select title, sent_at is not null s, failed_at is not null f from notifications where title in ('a','b','c') order by title`)).rows;
  ok(!r[0].s && r[0].f && r[1].s && !r[2].s && r[2].f, 'refused by LINE or no LINE: not counted as sent', r);
  const h = await val(U.pm, `select notify_health('p1')`); ok(h.month === 1 && h.failed === 2 && h.no_line.some(x => x.name === 'PM') && !h.no_line.some(x => x.name === 'FM'), 'the PM sees what did not arrive', h);
  await no(U.fm, `select notify_health('p1')`, [], /not allowed/, 'others do not');
  await q(`insert into notifications(user_id, kind, project_id, item_id, title) values ($1,'fixed','p1','m1.a','z')`, [U.qc]); ok((await claim()).length === 0, 'what is no longer true is not sent');
  await no(U.pm, `select claim_notifications(1)`, [], DENIED, 'the queue is not for the app');

  await q(`delete from notifications`); await q(`update inspections set signed_at = now() - interval '5 days' where id = 'r1'`);
  await q(`select queue_escalations()`); r = (await notes(U.pm, 'escalate')); const lines = r[0].body.split('\n');
  ok(r.length === 1 && lines.some(l => l.includes('[ยังไม่มอบหมาย]')), 'one morning message, with the point nobody was given');
  ok(new Set((await q(`select defect_id from inspection_items where res in ('fix','bad') and coalesce(status,'open') not in ('approved','carried')`)).rows.map(x => x.defect_id)).size >= lines.length, 'each point once');

  await as(U.pm, `insert into plan_tasks(id, project_id, name, dur) values ('th','p1','เทคาน',1)`);
  await as(U.fm, `insert into inspection_requests(id, project_id, title, hold, task_id, requested_by, inspector_id, scheduled_at) values ('qh','p1','เหล็กคาน',true,'th',$1,$2,now())`, [U.fm, U.qc]);
  await as(U.qc, `insert into inspections(id, project_id, docno, meta) values ('hh','p1','hh','{"req":"qh"}')`); await as(U.qc, `insert into inspection_items(id, inspection_id, chk, res) values ('hh.a','hh','เหล็ก','ok')`);
  await sign(U.qc, 'hh'); await q(`delete from notifications`);
  ok(await val(U.qc, `select answer_inspection_request('qh','pass')`) === 'ok' && (await notes(U.fm, 'hold_released'))[0].title === 'อนุญาตให้ทำต่อ: เทคาน', 'the foreman is told that the work may go on');
  await val(U.qc, `select answer_inspection_request('qh','fail','เหล็กขยับ')`); ok((await notes(U.fm, 'hold_back')).length === 1, 'and when it is held again');
}

console.log('\n[044 plan]');
{
  const T = async id => (await q(`select *, astart::text a, afinish::text f from plan_tasks where id=$1`, [id])).rows[0], today = day(0);
  await q(`delete from plan_tasks where project_id='p1'`);
  const rows = [{ id: 'k0', name: 'โครงสร้าง', lvl: 0, position: 10, weight: 900 }, { id: 'k1', name: 'เหล็ก', lvl: 1, position: 20, dur: 6 }, { id: 'k2', name: 'เท', lvl: 1, position: 30, dur: 3, cons: { type: 'SNET', date: '2030-01-01' } },
    { id: 'k3', name: 'ก่อ', lvl: 0, position: 40, dur: 4, weight: 100 }];
  ok(await val(U.pm, `select plan_apply('p1',$1)`, [JSON.stringify(rows)]) === 4, 'a whole plan is saved in one step, without a start date');
  const pc = async () => +(await q(`select pct from project_actual_pct('p1')`)).rows[0].pct;
  await as(U.pm, `select plan_apply('p1',$1)`, [JSON.stringify([{ id: 'k1', pct: 50 }])]);
  let t = await T('k1'); ok(+t.pct === 50 && t.name === 'เหล็ก' && t.dur === 6 && (await T('k2')).cons.date === '2030-01-01', 'a row that gives one column changes only that');
  ok(await pc() === 30, 'the value of a category is spread over its tasks by days', await pc());
  ok(+(await q(`select pct from plan_progress_daily where project_id='p1'`)).rows[0].pct === 30, 'and the day is recorded once, at the end');
  await no(U.pm, `select plan_apply('p1',$1)`, [JSON.stringify([{ id: 'k3', name: 'ใหม่' }, { id: 'zz', name: 'x', pct: 900 }])], /pct_check/, 'one bad row');
  ok((await T('k3')).name === 'ก่อ', 'and nothing is saved');
  await no(U.fm, `select plan_apply('p1','[]')`, [], /no permission/, 'only who may edit the plan');
  await q(`insert into projects(id, name) values ('p9','อื่น')`); await q(`insert into plan_tasks(id, project_id, name) values ('o1','p9','o')`);
  await no(U.pm, `select plan_apply('p1',$1)`, [JSON.stringify([{ id: 'o1', name: 'แย่ง' }])], /violates|another project|duplicate/, 'not a task of another project');
  await q(`update projects set weighting='days' where id='p1'`); ok(await pc() === 23.08, 'weighted by days: 3 of 13', await pc()); await q(`update projects set weighting='boq' where id='p1'`);
  ok(await val(U.pm, `select plan_apply('p1','[]','{k3}')`) === 1 && !await T('k3'), 'deleting goes the same way');

  const link = async (id, task, items) => { await as(U.qc, `insert into inspections(id, project_id, docno, insp_date, meta) values ($1,'p1',$1,$2,$3)`, [id, day(-2), JSON.stringify({ task })]);
    for (const [k, res] of items) await as(U.qc, `insert into inspection_items(id, inspection_id, chk, res, sev, "asg") values ($1,$2,'x',$3,$4,$5)`.replace(', sev, "asg"', '').replace(',$4,$5', ''), [id + '.' + k, id, res]); };
  await as(U.pm, `select plan_apply('p1',$1)`, [JSON.stringify([{ id: 'k1', pct: 0, astart: null, auto_mode: 'insp' }, { id: 'k2', auto_mode: 'off' }])]);
  await link('g1', 'k1', [['a', 'ok'], ['c', 'fix']]);
  t = await T('k1'); ok(!t.a, 'a draft moves nothing');
  await sign(U.qc, 'g1'); t = await T('k1');
  ok(t.a === day(-2) && +t.pct === 0, 'a signed report: the task has started, and is not finished while a point is open', [t.a, t.pct]);
  await q(`update inspection_items set rres='ok', status='approved', rdate=$1 where id='g1.c'`, [day(-1)]); t = await T('k1');
  ok(+t.pct === 100 && t.f === day(-1), 'the last recheck passed: finished on that day', [t.pct, t.f]);
  await link('g2', 'k2', [['a', 'ok']]); await sign(U.qc, 'g2'); t = await T('k2'); ok(+t.pct === 0 && t.a === day(-2), 'switched off: only the start');

  ok(await val(U.fm, `select site_progress('k2',50)`) === 'ok', 'the foreman says how far it is, without being given the task');
  t = await T('k2'); ok(+t.pct === 50 && t.progress_by === U.fm && t.progress_at, 'who and when is kept');
  await no(U.vw, `select site_progress('k2',60)`, [], /not allowed/, 'a viewer does not');
  await no(U.fm, `select site_progress('k0',60)`, [], /adds up/, 'not for a category');
  await no(U.fm, `select site_progress('k2',50,'blocked','')`, [], /say why/, 'a problem needs words');
  await q(`delete from notifications`); await as(U.fm, `select site_progress('k2',50,'blocked','รอเหล็ก')`);
  ok((await notes(U.pm, 'plan_blocked')).length === 1 && (await notes(U.qc, 'plan_blocked')).length === 1, 'the PM and the inspector hear of it');
  let c = (await q(`select state, blocker, self, extract(isodow from week)::int d from plan_commitments where task_id='k2'`)).rows; ok(c.length === 1 && c[0].state === 'blocked' && c[0].self && c[0].d === 1, 'one line for the week, from Monday');
  await as(U.pm, `insert into plan_commitments(task_id, week, user_id) values ('k2', date_trunc('week', now() at time zone 'Asia/Bangkok')::date, $1)`, [U.fm]);
  c = (await q(`select self from plan_commitments where task_id='k2'`)).rows; ok(c.length === 1 && !c[0].self, 'the PM can still give the task');
  await no(U.pm, `insert into plan_commitments(task_id, week, user_id) values ('k2', '2030-01-01', $1)`, [U.fm], /monday/, 'a week is a Monday');
  await as(U.fm, `insert into inspection_requests(id, project_id, title, hold, task_id, requested_by, inspector_id, scheduled_at) values ('qk','p1','ก่อนเท',true,'k2',$1,$2,now())`, [U.fm, U.qc]);
  ok(await val(U.fm, `select site_progress('k2',75)`) === 'held' && await val(U.fm, `select site_progress('k2',50,'blocked','รอตรวจ')`) === 'ok', 'held: no further, but a problem can be told');

  await q(`update projects set progress_every='day' where id='p1'`); await q(`update plan_tasks set progress_at = now() - interval '2 days' where id='k2'`); await q(`delete from notifications`);
  const n = +(await q(`select queue_progress_due() n`)).rows[0].n, sunday = new Date(day(0)).getUTCDay() === 0;
  ok(sunday ? n === 0 : (await notes(U.fm, 'progress_due')).length === 1 && !(await notes(U.pm)).length, 'reminded on the day it is due');
  await q(`update projects set progress_every='off' where id='p1'`); ok(+(await q(`select queue_progress_due() n`)).rows[0].n === 0, 'unless it is switched off');

  await no(U.pm, `select approve_baseline('p1','','{}')`, [], /say why/, 'a new baseline needs a reason');
  await as(U.pm, `select approve_baseline('p1')`); await as(U.pm, `select approve_baseline('p1','เพิ่มงาน','{"R":{}}')`);
  ok(JSON.stringify((await q(`select no, reason from plan_baselines where project_id='p1' order by no`)).rows.map(x => [x.no, x.reason]).slice(-2)).includes('เพิ่มงาน'), 'baselines are numbered');
  await no(U.pm, `insert into public_holidays(day, name) values ('2029-01-01','x')`, [], DENIED, 'holidays belong to the company admin');
  await as(U.admin, `insert into public_holidays(day, name) values ('2029-01-01','ปีใหม่')`); ok((await as(U.fm, `select * from public_holidays`)).length === 1, 'and everybody uses them');
}

console.log('\n[045 chat and files]');
{
  const ch = await val(U.pm, `select ensure_channels('p1')`).catch(() => null); let z = (await q(`select id from channels where project_id='p1' order by position limit 1`)).rows[0]?.id;
  if (!z) { await as(U.pm, `insert into channels(id, project_id, name, kind) values ('c1','p1','ห้อง','zone')`); z = 'c1'; }
  const un = async u => (await as(u, `select n, threads from unread_counts('p1') where channel_id=$1`, [z]))[0];
  await as(U.pm, `select mark_read($1)`, [z]); await as(U.pm, `select mark_read($1,'threads')`, [z]);
  await as(U.qc, `insert into messages(client_id, project_id, channel_id, body) values ('m-1','p1',$1,'x')`, [z]); await as(U.qc, `insert into messages(client_id, project_id, channel_id, item_id, body) values ('m-2','p1',$1,'r1.a','y')`, [z]);
  let r = await un(U.pm); ok(r.n === 1 && r.threads === 1, 'the room and the talk about a point are counted apart', r);
  await as(U.pm, `select mark_read($1)`, [z]); r = await un(U.pm); ok(r.n === 0 && r.threads === 1, 'reading the room leaves the talk unread', r);
  await as(U.qc, `insert into inspections(id, project_id, docno, channel_id) values ('u1','p1','u1',$1)`, [z]); await as(U.pm, `select mark_read($1)`, [z]);
  await as(U.qc, `update inspections set work='แก้คำ' where id='u1'`); ok((await un(U.pm)).n === 0, 'saving a report again is not news');
  await no(U.out, `select mark_read($1)`, [z], /not allowed/, 'not a room of somebody else');

  await q(`insert into channels(id, project_id, name, kind) values ('c9','p9','ห้อง','zone') on conflict do nothing`); await setRoles(U.admin, U.out, ['foreman'], 'p9');
  const path = U.qc + '/abc.jpg'; await as(U.qc, `update inspection_items set before=$1 where id='m1.a'`, [[path]]);
  ok((await q(`select project_id from assets where path=$1`, [path])).rows[0]?.project_id === 'p1', 'a file belongs to the project that used it first');
  await q(`insert into daily_logs(id, project_id, day, photos, created_by) values ('dl9','p9','2026-12-01',$1,$2)`, [[path], U.out]);
  ok(await val(U.pm, `select photo_visible($1)`, [path]) === true && await val(U.out, `select photo_visible($1)`, [path]) === false, 'naming it in another project opens nothing');
  await no(U.pm, `insert into assets(path, project_id) values ('x','p1')`, [], DENIED, 'the app does not write the list');
  await as(U.pm, `select set_member_floors('p1',$1,'{2,3}')`, [U.fm]); ok((await q(`select floors from project_members where project_id='p1' and user_id=$1`, [U.fm])).rows[0].floors.length === 2, 'the PM sets the floors of a foreman');
  await no(U.fm, `select set_member_floors('p1',$1,'{}')`, [U.fm], /not allowed/, 'he does not himself');
}

console.log('\n[046 what is paid for]');
{
  const plan = (...a) => q(`select set_company_plan($1,$2,$3,$4)`, a), RO = /readonly/;
  await no(U.admin, `update company set plan='org'`, [], DENIED, 'the customer does not set the plan');
  await no(U.admin, `select set_company_plan('org',null,null,null)`, [], DENIED, 'nor through the function');
  await no(U.fm, `select join_code from company`, [], DENIED, 'and the code is not for everybody');
  await as(U.admin, `update company set progress_every='day', name='บจก. ก'`); ok((await q(`select name from company`)).rows[0].name === 'บจก. ก', 'its own settings it does');
  const used = +(await q(`select count(*) n from projects where archived_at is null`)).rows[0].n;
  await plan('team', used, null, day(20));
  await no(U.admin, `insert into projects(id, name) values ('px','เกิน')`, [], /plan_limit_projects/, 'no more projects than paid for');
  await q(`update projects set archived_at = now() where id='p9'`); await as(U.admin, `insert into projects(id, name) values ('px','แทน')`); ok(true, 'closing one makes room');
  await no(U.admin, `update projects set archived_at = null where id='p9'`, [], /plan_limit_projects/, 'opening it again counts');
  await no(U.out, `insert into messages(client_id, project_id, channel_id, body) values ('m-9','p9','c9','x')`, [], RO, 'a closed project is read-only');
  await no(U.admin, `update projects set name='x' where id='p9'`, [], RO, 'its name too');
  await plan('team', 5, null, day(-7)); ok(await val(U.qc, `select effective_plan()`) === 'team' && (await val(U.pm, `select plan_state()`)).grace === true, 'seven days of grace');
  await plan('team', 5, null, day(-8)); ok((await val(U.fm, `select plan_state()`)).readonly === true, 'then read-only');
  await no(U.qc, `insert into inspections(id, project_id, docno) values ('late','p1','late')`, [], RO, 'no new report');
  await no(U.qc, `update inspection_items set note='x' where id='m1.a'`, [], RO, 'no change');
  await no(U.fm, `select site_progress('k2',50)`, [], RO, 'also not through a function');
  await no(U.pm, `select plan_apply('p1','[{"id":"k2","name":"x"}]')`, [], RO, 'nor the plan');
  await no(U.pm, `select create_invite('p1','foreman')`, [], RO, 'nobody new');
  ok((await as(U.qc, `select id from inspections where project_id='p1'`)).length > 0 && await val(U.pm, `select plan_state()->>'price'`) === null, 'everything can still be read');
  await as(U.pm, `select request_plan('renew')`); await as(U.pm, `select request_plan('renew')`); ok((await q(`select * from plan_requests`)).rows.length === 1, 'asking the seller, once');
  ok((await val(U.admin, `select plan_state()`)).asked.want === 'renew', 'the admin sees that it was asked');
  await plan('trial', 1, day(-1), null); ok(await val(U.qc, `select effective_plan()`) === 'readonly', 'a trial ends without grace');
  await plan('org', null, null, null); ok(await val(U.qc, `select effective_plan()`) === 'org', 'paid again: goes on');
  await q(`update company set join_open=false`); await no(U.stranger, `select join_company('x')`, [], /join_closed/, 'joining by code is off unless the admin opens it');
  await q(`update company set join_open=true`); for (let i = 0; i < 5; i++) await as(U.stranger, `select join_company('x')`);
  await no(U.stranger, `select join_company('x')`, [], /too many/, 'and guessing is stopped after five');
}

console.log('\n[047 keeping and deleting, 048 consent]');
{
  await q(`insert into inspections(id, project_id, docno, owner_id, deleted_at) values ('bin1','p1','bin1',$1, now() - interval '31 days'), ('bin2','p1','bin2',$1, now() - interval '29 days')`, [U.qc]);
  await q(`update inspections set deleted_at = now() - interval '40 days' where id='bin1'`); await q(`update inspections set deleted_at = now() - interval '29 days' where id='bin2'`);
  await q(`select retention_daily()`); const pg = (await q(`select id, purged_at is not null p from inspections where id like 'bin%' order by id`)).rows; ok(pg[0].p && !pg[1].p, 'the bin is emptied after 30 days', pg);
  await as(U.admin, `update projects set handover_date=$1 where id='px'`, [day(-3650 + 60)]); await q(`delete from notifications`); await q(`select retention_daily()`); await q(`select retention_daily()`);
  ok((await notes(U.admin, 'retention')).length === 1, 'the admin is told 90 days before, once');
  await no(U.admin, `select agree_purge('px','แทน')`, [], /has to be kept/, 'not deleted before its time');
  await as(U.admin, `update projects set handover_date='2010-01-01' where id='px'`); await no(U.admin, `select agree_purge('px','ผิด')`, [], /type the name/, 'the name is typed');
  await as(U.admin, `select set_legal_hold('px','คดี 1/2570')`); await no(U.admin, `select agree_purge('px','แทน')`, [], /legal_hold/, 'not under legal hold'); await as(U.admin, `select set_legal_hold('px','')`);
  await no(U.pm, `select agree_purge('px','แทน')`, [], /not allowed/, 'only the admin'); await as(U.admin, `select agree_purge('px','แทน')`);
  let e = null; try { await q(`select * from purge_project('px')`); } catch (x) { e = x; } ok(e && /not agreed/.test(e.message), 'and 30 more days to change one’s mind');
  await q(`insert into plan_tasks(id, project_id, name) values ('pxt','px','x')`); await q(`insert into inspections(id, project_id, docno, owner_id) values ('pxi','px','pxi',$1)`, [U.qc]); await q(`insert into inspection_items(id, inspection_id, before) values ('pxi.a','pxi',$1)`, [[U.admin + '/z.jpg']]);
  await q(`update projects set purge_after = current_date - 1 where id='px'`); const f = (await q(`select purge_project('px') f`)).rows; ok(f.length === 1 && !(await q(`select 1 from projects where id='px'`)).rows.length, 'then it goes with everything in it, and the files are listed', f);
  await no(U.admin, `select purge_project('p1')`, [], DENIED, 'never from the app');

  await as(U.fm, `select request_deletion('ลาออก')`); await as(U.fm, `select request_deletion('ลาออก')`); ok((await as(U.admin, `select * from deletion_requests`)).length === 1 && (await notes(U.admin, 'delete_request')).length === 1, 'a person asks to be deleted, the admin is told once');
  ok((await as(U.qc, `select * from deletion_requests`)).length === 0, 'nobody else sees it');
  await no(U.pm, `select anonymize_user($1)`, [U.fm], /not allowed/, 'only the admin does it');
  await sign(U.qc, 'u1').catch(() => {}); ok(await val(U.admin, `select anonymize_user($1)`, [U.fm]) === 'ok', 'done');
  const p = (await q(`select * from profiles where id=$1`, [U.fm])).rows[0]; ok(!p.email && !p.line_user_id && !p.joined && p.anonymized_at && !(await q(`select 1 from project_members where user_id=$1`, [U.fm])).rows.length, 'name, e-mail, LINE and access are gone');
  ok((await q(`select state from deletion_requests`)).rows[0].state === 'done' && (await q(`select signer_name_snap n from inspection_signatures where role='inspector' limit 1`)).rows[0].n === 'QC', 'signed reports keep their names');
  ok(await val(U.admin, `select anonymize_user($1)`, [U.admin]) === 'self', 'not oneself');

  await as(U.qc, `select accept_policies('2','2')`); await as(U.qc, `select accept_policies('2','2')`); ok((await as(U.qc, `select * from policy_consents`)).length === 2, 'what was accepted is kept with the server’s time');
  await no(U.qc, `insert into policy_consents(doc, version) values ('terms','9')`, [], DENIED, 'and not written by hand'); ok((await as(U.pm, `select * from policy_consents`)).length === 0, 'each sees their own');
}

//NEXT
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
