// Phase 0 security (work order 2026-12-25, P0-01 … P0-12): every hole that was reproduced on 030 is tried again and must stay shut.
// Runs the migrations on PGlite with Supabase's own default privileges (new functions and tables are open to anon and
// authenticated unless a migration closes them), once on an empty database and once on one that already has data.
//
//   cd tests && npm i && cp ../supabase/tests/phase0.test.mjs . && node phase0.test.mjs        (MIG_DIR to use another folder)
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
  db = new PGlite(); await db.exec(STUBS); await run(files); await users(); await q(`update company set plan='org', project_quota=null, trial_until=null, join_open=true`);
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

console.log('[migrations]');
{
  const ns = files.map(numberOf);
  ok(ns.every((n, i) => !i || n > ns[i - 1]), 'file order = number order, no number used twice');
  ok(ns.every(n => n !== 28), 'there is no 028');
}
await fresh();
ok(await val(null, `select qc_schema()`) === numberOf(files[files.length - 1]), 'qc_schema() = number of the newest migration');
await run(files.filter(f => numberOf(f) >= 34));
ok(await val(null, `select count(*)::int from project_members where project_id='p1'`) === 8, '034 and later can run a second time without changing members');

console.log('\n[P0-12 functions]');
{
  const allow = 'invite_info,qc_schema,report_warranty_defect,sign_request_info,submit_signature,verify_seal,warranty_info'.split(',');
  const open = (await q(`select distinct proname from pg_proc where pronamespace='public'::regnamespace and has_function_privilege('anon', oid, 'execute')`)).rows.map(r => r.proname);
  ok(open.every(n => allow.includes(n)), 'people who are not signed in can call only the public pages\' functions: ' + open.join(', '));
  const bad = (await q(`select proname from pg_proc where pronamespace='public'::regnamespace and prosecdef and not coalesce(proconfig::text,'') like '%search_path=public, pg_temp%'`)).rows;
  ok(!bad.length, 'every security definer function has search_path = public, pg_temp ' + bad.map(r => r.proname).join(','));
  for (const f of [`user_roles('p1','${U.qc}')`, `notify_users(array['${U.qc}']::uuid[],'x','p1','x','x')`, `next_doc_no('p1','X')`, `harden_functions()`, `inspection_sha('x')`])
    await no(U.vw, `select ${f}`, [], DENIED, 'the app cannot call ' + f.split('(')[0]);
}

console.log('\n[P0-01 removed members]');
{
  const inv = await val(U.pm2, `select create_invite('p1','viewer')`), t = (await as(U.pm, `insert into plan_tasks(id, project_id, name, dur) values ('t1','p1','ก่อผนัง',1) returning id`))[0].id;
  await as(U.pm, `insert into plan_commitments(task_id, week, user_id) values ($1,'2026-12-21',$2)`, [t, U.fm]);
  await setRoles(U.admin, U.pm2, []); await setRoles(U.pm, U.fm, []);
  ok(await val(U.pm2, `select has_perm('p1','mem_manage')`) === false && await val(U.pm2, `select is_member('p1')`) === false, 'a removed PM has no rights');
  ok(await val(null, `select count(*)::int from member_roles where user_id=$1`, [U.pm2]) === 0, 'and no role rows are left');
  await no(U.pm2, `select create_invite('p1','viewer')`, [], /not allowed/, 'cannot make an invite');
  await no(U.pm2, `select accept_invite($1)`, [inv], /invite not valid/, 'nor use the one made before');
  const other = await val(U.pm, `select create_invite('p1','headman')`);
  await q(`update project_invites set created_at = now() - interval '1 day' where token=$1`, [other]);
  await no(U.pm2, `select accept_invite($1)`, [other], /removed from this project/, 'nor somebody else\'s older one');
  ok((await as(U.pm2, `update project_invites set revoked_at = null where token=$1 returning token`, [inv])).length === 0, 'nor revive it');
  await no(U.fm, `select answer_commitment('t1','2026-12-21','done')`, [], /not your task/, 'a removed foreman cannot report 100%');
  await no(U.pm, `insert into plan_commitments(task_id, week, user_id) values ('t1','2026-12-28',$1)`, [U.fm], /must be a member/, 'and gets no new work');
  await no(U.pm, `update project_invites set revoked_at = null where token=$1`, [inv], DENIED, 'a revoked invite stays revoked, for the PM too');
  await setRoles(U.pm, U.fm, ['foreman']); await setRoles(U.admin, U.pm2, ['pm']);
  ok(await val(U.fm, `select project_role('p1')`) === 'foreman', 'the PM can take somebody back');
}

console.log('\n[P0-02 a foreman is not an inspector]');
{
  const inv = await val(U.pm, `select create_invite('p1','foreman')`);
  await as(U.stranger, `select accept_invite($1)`, [inv]);
  await report(U.qc, 'f0', [['a', 'fix', { asg: U.fm }], ['b', 'fix']]);
  for (const [u, n] of [[U.stranger, 'foreman who came by invite link'], [U.fm, 'foreman given the role by the PM']]) {
    ok((await as(u, `select array_agg(x) r from unnest(array['ins_create','ins_recheck','ins_assign','ins_edit_own']) x where has_perm('p1', x)`))[0].r === null, n + ': no inspector rights');
    ok(await val(u, `select has_perm('p1','ins_fix') and has_perm('p1','req_create') and has_perm('p1','pl_progress')`) === true, '  can report fixes, ask for an inspection and update progress');
    await no(u, `insert into inspections(id, project_id) values ('x','p1')`, [], DENIED, '  cannot make a report');
    await no(u, `select recheck_item('f0.b','ok','ดูแล้ว')`, [], /permission to recheck/, '  cannot recheck');
    await no(u, `select assign_item('f0.b',$1,'2027-01-01')`, [u], /permission to assign/, '  cannot move a due date');
  }
  ok((await as(U.pm, `select base from project_people('p1') where id=$1`, [U.qc]))[0].base === 'inspector', 'QC is on the base "inspector"');
  await no(U.pm, `insert into inspections(id, project_id) values ('x','p1')`, [], DENIED, 'a PM makes no inspection report (8-2)');
  await no(U.pm, `select recheck_item('f0.b','ok','ดูแล้ว')`, [], /permission to recheck/, 'a PM closes no defect (8-2)');
  await setRoles(U.admin, U.pm2, ['pm', 'qc']);
  ok(await val(U.pm2, `select is_inspector('p1')`) === false, 'whoever is a PM of the project is not its inspector, whatever other role they have');
  await setRoles(U.admin, U.pm2, ['pm']);
}

console.log('\n[P0-03 members only through set_member_roles]');
{
  await no(U.pm, `update project_members set role='pm' where user_id=$1`, [U.hm], DENIED, 'a PM cannot write the member table');
  await no(U.pm, `insert into project_members(project_id, user_id, role) values ('p1',$1,'pm')`, [U.out], DENIED, 'nor add to it');
  await no(U.pm, `delete from project_members where user_id=$1`, [U.pm2], DENIED, 'nor delete from it');
  await no(U.pm, `select set_member_roles('p1',$1,array['pm'])`, [U.hm], /below your own/, 'nor make a headman a PM');
  await setRoles(U.pm, U.qc2, ['everyone']);
  ok(await val(U.qc2, `select has_perm('p1','ins_create')`) === false, 'a QC made a viewer loses the rights');
  await setRoles(U.pm, U.qc2, ['qc']);
  await q(`update profiles set joined=false where id=$1`, [U.out]);
  await no(U.admin, `select set_member_roles('p1',$1,array['foreman'])`, [U.out], /has not joined/, 'somebody who has not joined the company cannot be added');
  await setRoles(U.admin, U.pm2, []); await setRoles(U.admin, U.pm, ['foreman']);       // the admin who made the project is still its PM
  await no(U.admin, `select set_member_roles('p1',$1,'{}')`, [U.admin], /at least one PM/, 'the last PM cannot be removed');
  await no(U.admin, `select set_member_roles('p1',$1,array['qc'])`, [U.admin], /at least one PM/, 'nor made something else');
  await setRoles(U.admin, U.pm, ['pm']); await setRoles(U.admin, U.pm2, ['pm']);
  let e = null; try { await q(`update project_members set role='pm' where user_id=$1`, [U.hm]); } catch (x) { e = x; }
  ok(e && /follows member_roles/.test(e.message), 'not even SQL can write a project role that differs from the roles');
}

console.log('\n[P0-04 life of a defect]');
{
  await report(U.qc, 'd1', [['a', 'fix', { asg: U.qc }], ['b', 'fix'], ['c', 'bad', { asg: U.fm }], ['e', '']]);
  for (const c of [`status='approved'`, `rres='ok'`, `rchk_by=null`, `fixed_by=null`, `carried_to='x'`, `defect_id='x'`, `inspection_id='f0'`, `project_id='p2'`])
    await no(U.qc, `update inspection_items set ${c} where id='d1.a'`, [], DENIED, 'the owner cannot write ' + c.split('=')[0]);
  await as(U.qc, `select report_fixed('d1.a')`);
  await as(U.qc, `update inspection_items set assignee_id=null where id='d1.a'`);
  await no(U.qc, `select recheck_item('d1.a','ok','ผ่าน')`, [], /who fixed an item cannot close/, 'who fixed it cannot close it, even after taking their name off');
  await no(U.qc, `update inspection_items set res='ok' where id='d1.c'`, [], /handed over/, 'a defect somebody works on cannot be turned into "ผ่าน"');
  await as(U.qc, `update inspection_items set res='ok' where id='d1.b'`); await as(U.qc, `update inspection_items set res='fix' where id='d1.b'`);
  ok((await it('d1.b')).status === 'open', 'before that, a mistake can still be corrected');
  await as(U.qc, `insert into inspection_items(id, inspection_id, chk, res, rres, rchk_by, status, fixed_by) values ('d1.f','d1','x','fix','ok',$1,'approved',$1)`, [U.pm]);
  const f = await it('d1.f'); ok(f.status === 'open' && f.rres === '' && !f.rchk_by && !f.fixed_by, 'a new check cannot arrive already closed');
  await no(U.qc2, `select recheck_item('d1.c','ok')`, [], /reason required/, 'closing a point nobody reported fixed needs a reason (8-10)');
  ok(await val(U.qc2, `select recheck_item('d1.c','ok','แก้เสร็จต่อหน้า')`) === 'ok' && await val(null, `select count(*)::int from item_events where item_id='d1.c' and kind='inspector_verified_without_fix' and note='แก้เสร็จต่อหน้า'`) === 1, 'with a reason it closes, and the history says so');
  await no(U.fm, `select report_fixed('d1.c')`, [], /cannot report fixed/, 'a closed point is not reported fixed again');
  ok(await val(U.qc2, `select recheck_item('d1.c','bad','พบรอยร้าวซ้ำ','{}',(select rchk_at from inspection_items where id='d1.c'))`) === 'ok' && (await it('d1.c')).status === 'rejected', 'an inspector can open it again, with a reason');
  ok(await val(U.fm, `select report_fixed('d1.c')`) === 'ok' && await val(U.qc2, `select recheck_item('d1.c','ok','','{}',(select rchk_at from inspection_items where id='d1.c'))`) === 'ok', 'rejected → fixed → approved, no reason needed');
  // taking over somebody else's defect
  await q(`insert into inspections(id, project_id, owner_id) values ('fmdoc','p1',$1)`, [U.fm]);   // a report from before 034
  await as(U.fm, `insert into inspection_items(id, inspection_id, chk, res, carried_from) values ('fmdoc.x','fmdoc','x','','d1.b')`);
  ok((await it('d1.b')).status === 'open' && (await it('fmdoc.x')).carried_from === null, 'a foreman cannot make an inspector\'s defect disappear by "carrying" it');
  await no(U.fm, `update inspection_items set res='ok' where id='fmdoc.x'`, [], /only an inspector records results/, 'nor record results in an old report');
  await report(U.qc2, 'd2', [['b', 'ok', { from: 'd1.b' }]]);
  const c = await it('d2.b'); ok(c.res === 'fix' && c.status === 'open' && c.defect_id === 'd1.b' && c.round === 2 && (await it('d1.b')).status === 'carried', 'an inspector\'s follow-up report takes it over, still as a defect');
}

console.log('\n[P0-06 signing and the lock]');
{
  await report(U.qc, 's1', [['a', 'fix', { asg: U.fm }], ['b', 'ok']]);
  await as(U.qc, `update inspections set created_at='2020-01-01' where id='s1'`);
  ok(await val(null, `select created_at > now() - interval '1 minute' from inspections where id='s1'`) === true, 'when a report was made is the server\'s time');
  await no(U.qc, `update inspections set sign=$1 where id='s1'`, [JSON.stringify({ inspector: { name: 'QC', img: PNG, date: '2020-01-01' } })], /sign_report/, 'a signature cannot be written into the report');
  await no(U.qc, `insert into inspections(id, project_id, sign) values ('s1x','p1',$1)`, [JSON.stringify({ contractor: { img: PNG } })], /sign_report/, 'nor come with a new one');
  await no(U.qc, `insert into inspection_signatures(inspection_id, role, mode, content_sha256) values ('s1','inspector','self','x')`, [], DENIED, 'nor into the signature table');
  await no(U.qc2, `select sign_report('s1','inspector',report_sha('s1'),$1)`, [PNG], /only the owner/, 'another inspector cannot sign this report');
  await no(U.pm, `select sign_report('s1','inspector',report_sha('s1'),$1)`, [PNG], /only the owner/, 'nor a PM');
  await no(U.fm, `select sign_report('fmdoc','inspector',report_sha('fmdoc'),$1)`, [PNG], /only an inspector signs/, 'a foreman cannot sign as inspector in his own old report');
  const old = await val(U.qc, `select report_sha('s1')`);
  await as(U.qc, `update inspection_items set note='เพิ่ม' where id='s1.a'`);
  ok(await sign(U.qc, 's1', 'inspector', { sha: old }) === 'stale', 'the report changed since it was read → stale');
  await as(U.qc, `insert into inspection_items(id, inspection_id, chk) values ('s1.c','s1','ยังไม่ลงผล')`);
  await no(U.qc, `select sign_report('s1','inspector',report_sha('s1'),$1)`, [PNG], /every check needs a result/, 'not while a check has no result');
  await as(U.qc, `select remove_items(array['s1.c'])`);
  await report(U.qc, 's0', []);
  await no(U.qc, `select sign_report('s0','inspector',report_sha('s0'),$1)`, [PNG], /every check needs a result/, 'an empty report cannot be signed');
  await as(U.qc, `update profiles set license_no='กว.12345', license_expires='2020-01-01' where id=$1`, [U.qc]);
  await no(U.qc, `select sign_report('s1','inspector',report_sha('s1'),$1)`, [PNG], /licence expired/, 'an expired licence cannot sign (8-16)');
  await as(U.qc, `update profiles set license_expires='2099-01-01' where id=$1`, [U.qc]);
  await no(U.qc, `select confirm_license('p1',$1)`, [U.qc], /only the PM/, 'the inspector does not confirm the licence');
  ok(await val(U.pm, `select confirm_license('p1',$1)`, [U.qc]) === true, 'the PM does');
  ok(await sign(U.qc, 's1', 'supervisor', { name: 'นาย ก' }) === 'ok', 'the supervisor may sign first …');
  await as(U.qc, `update inspection_items set note='แก้อีก' where id='s1.a'`);
  ok(await val(null, `select voided_at is not null from inspection_signatures where inspection_id='s1' and role='supervisor'`) === true, '… but the report changed afterwards, so that signature no longer counts');
  ok(await sign(U.qc, 's1', 'inspector', { name: 'คนอื่น', at: '2020-01-01T00:00:00Z' }) === 'ok', 'the inspector signs');
  const s = (await as(U.vw, `select * from inspection_signatures where inspection_id='s1' and role='inspector'`))[0];
  ok(s.signer_id === U.qc && s.signer_name_snap === 'QC' && s.license_no_snap === 'กว.12345' && s.license_ok === true, 'name and licence come from the account, not from what was typed');
  ok(Date.now() - new Date(s.server_at) < 60000 && new Date(s.device_at).getFullYear() === 2020, 'server time and device time are both kept');
  ok(await sign(U.qc, 's1') === 'already', 'signing twice is harmless');
  for (const [w, c] of [['the result', `res='fix'`], ['the text', `chk='x'`], ['the photos', `before=array['x']`], ['photos after the fix', `after=array['x']`]])
    await no(U.qc, `update inspection_items set ${c} where id='s1.b'`, [], /issue a revision/, 'locked: ' + w);
  await no(U.qc, `insert into inspection_items(id, inspection_id, chk) values ('s1.z','s1','x')`, [], /issue a revision/, 'locked: no new check');
  await no(U.qc, `update inspections set summary='ผ่านหมด' where id='s1'`, [], /issue a revision/, 'locked: the summary');
  await no(U.qc, `update inspections set meta = meta || '{"date":"2020-01-01"}' where id='s1'`, [], /issue a revision/, 'locked: the head');
  await as(U.qc, `update inspections set signed_at=null, folder_id='f' where id='s1'`);
  ok(await val(null, `select signed_at is not null and folder_id='f' from inspections where id='s1'`) === true, 'the lock cannot be taken off; filing the report still works');
  await as(U.qc, `update inspections set meta = meta || '{"revBy":"s2","revByNo":1}' where id='s1'`); ok(true, 'and so does the mark that a revision exists');
  ok(await val(U.fm, `select report_fixed('s1.a', array['${U.fm}/after.jpg'])`) === 'ok' && await val(U.qc2, `select recheck_item('s1.a','ok')`) === 'ok', 'fixing and rechecking go on after signing');
  ok(await sign(U.qc, 's1', 'supervisor', { name: 'นาย ก' }) === 'ok', 'the supervisor may still sign after the inspector');
  await no(U.qc, `select sign_report('s1','contractor',report_sha('s1'),$1,'นาย ข')`, [PNG], /contractors do not sign/, 'a contractor does not sign (27 Dec 2026)');
  await no(U.qc, `insert into sign_requests(project_id, doc_id, signer_role) values ('p1','s1','contractor')`, [], /contractors do not sign/, 'nor through a link');
  ok(await val(null, `select count(*)::int from inspection_signatures where inspection_id='s1' and role='contractor'`) === 0, 'the report is signed and locked with no contractor, reason or witness');
}

console.log('\n[P0-08 signature by link]');
{
  await report(U.qc, 'l1', [['a', 'fix'], ['b', 'ok']]); await report(U.qc, 'l2', [['a', 'ok']]);
  const link = (doc, role = 'supervisor') => as(U.qc, `insert into sign_requests(project_id, doc_id, signer_role, summary) values ('p1',$1,$2,'{"ok":99,"docno":"หลอก"}') returning token`, [doc, role]).then(r => r[0].token);
  const put = (t, nm = 'นาย ก') => anon(`select submit_signature($1,$2,$3) r`, [t, nm, PNG]).then(r => r[0].r);
  const t1 = await link('l1'), info = (await anon(`select * from sign_request_info($1)`, [t1]))[0];
  ok(info.summary.docno === 'l1' && info.summary.ok === 1 && info.summary.fix === 1 && info.summary.failed.length === 1, 'the signer sees what the server has, not what the sender wrote');
  await as(U.qc, `update inspection_items set res='ok' where id='l1.a'`);
  await no(null, `select submit_signature($1,'นาย ก',$2)`, [t1, PNG], /link not valid/, 'the report was changed after the link was sent: it no longer works', 'anon');
  const t2 = await link('l1'), t3 = await link('l1');
  await no(null, `select submit_signature($1,'นาย ก',$2)`, [t2, PNG], /link not valid/, 'only the newest link of a box works', 'anon');
  await no(U.qc, `update sign_requests set revoked_at=null where token=$1`, [t2], DENIED, 'a dead link cannot be revived');
  ok(await put(t3) === true && await val(null, `select mode from inspection_signatures where inspection_id='l1' and role='supervisor' and voided_at is null`) === 'link', 'signing by link lands in the report on the server');
  await no(U.qc, `select sig_img from sign_requests`, [], DENIED, 'the sender does not get the image out of the request');
  await no(U.qc, `update inspections set sign=jsonb_build_object('supervisor',jsonb_build_object('img',(select sig_img from inspection_signatures where inspection_id='l1' limit 1))) where id='l2'`, [], /sign_report/, 'and cannot put it on another report');
  const t4 = await link('l2'); await as(U.qc, `insert into inspections(id, project_id, meta) values ('l2r1','p1','{"revOf":"l2","revNo":1}')`);
  await no(null, `select submit_signature($1,'นาย ก',$2)`, [t4, PNG], /link not valid/, 'a link to R0 dies when R1 is issued', 'anon');
  const t5 = await link('l2'); await as(U.qc, `update inspections set deleted_at=now() where id='l2'`);
  await no(null, `select submit_signature($1,'นาย ก',$2)`, [t5, PNG], /link not valid/, 'and when the report goes to the bin', 'anon');
}

console.log('\n[P0-05 hold points]');
{
  const task = (k, x = {}) => as(U.pm, `insert into plan_tasks(id, project_id, name, dur, preds) values ($1,'p1',$1,1,$2)`, [k, JSON.stringify(x.preds || [])]);
  const ask = async (k, t, x = {}) => (await as(U.fm, `insert into inspection_requests(id, project_id, title, cat, inspector_id, scheduled_at, hold, task_id, replaces_request_id) values ($1,'p1',$2,$3,$4,now(),$5,$6,$7) returning id`,
    [k, x.title || 'ตรวจ', x.cat || '', x.ins || U.qc, x.hold !== false, t, x.old || null]))[0].id;
  const answer = (u, r, a, n = '') => val(u, `select answer_inspection_request($1,$2,$3)`, [r, a, n]);
  const held = t => val(U.fm, `select task_is_held($1)`, [t]);
  await task('h1'); await task('h2', { preds: [{ id: 'h1', type: 'FS', lag: 0 }] });
  await as(U.pm, `insert into plan_commitments(task_id, week, user_id) values ('h1','2026-12-21',$1)`, [U.fm]);
  for (const [u, n] of [[U.fm, 'foreman'], [U.hm, 'headman'], [U.pm, 'PM']])
    await no(U.fm, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at) values ('p1','x',$1,now())`, [u], /not an inspector|someone else to inspect/, `a ${n} cannot be chosen as inspector`);
  await ask('r1', 'h1', { cat: 'เหล็กเสริม' }); await ask('r2', 'h1', { cat: 'แบบหล่อ' });
  ok(await answer(U.qc, 'r1', 'pass') === 'not_ready', '1 · no pass without a report');
  await no(U.pm, `select answer_inspection_request('r1','pass')`, [], /only the inspector/, '2 · a PM cannot pass it');
  await no(U.fm, `select release_hold('h1',(select topic from task_hold_points where request_id='r1'),'รีบ')`, [], /only an inspector/, '    nor a foreman let it go');
  await report(U.qc, 'hr1', [['a', 'fix', { asg: U.fm }], ['b', 'ok']], { req: 'r1' });
  ok(await answer(U.qc, 'r1', 'pass') === 'not_ready', '    nor with a report that is not signed');
  await sign(U.qc, 'hr1');
  ok(await answer(U.qc, 'r1', 'pass') === 'not_ready', '5 · nor while its defect is open');
  ok(await answer(U.qc, 'r1', 'fail', 'ระยะหุ้มไม่พอ') === 'ok', '    it fails');
  await report(U.qc2, 'hr2', [['a', 'fix', { from: 'hr1.a' }]]);
  ok(await answer(U.qc, 'r1', 'pass') === 'not_ready', '3 · carrying the defect to another report does not release anything');
  await report(U.qc, 'hf', [['a', 'ok']], { req: 'r2' }); await sign(U.qc, 'hf');
  ok(await answer(U.qc, 'r2', 'pass') === 'ok' && await held('h1') === true, '6 · formwork passed, reinforcement not: the task is still held');
  ok(await val(U.fm, `select answer_commitment('h1','2026-12-21','done')`) === 'held' && await val(U.fm, `select answer_commitment('h1','2026-12-21','promised','',30)`) === 'held', '7 · "done" and progress are refused');
  ok(await val(null, `select pct::int || state from plan_tasks t join plan_commitments c on c.task_id=t.id where t.id='h1'`) === '0assigned', '    and nothing was written');
  await no(U.pm, `update plan_tasks set pct=100 where id='h1'`, [], /held/, '    the plan page cannot either (8-3)');
  await as(U.pm, `update plan_tasks set name='เทพื้น', note='เลื่อน' where id='h1'`); ok(true, '    other plan edits go on');
  await no(U.fm, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at, task_id) values ('p1','x',$1,now(),'h2')`, [U.qc], /step before is still held/, '    the next step cannot be asked for');
  const pour = await val(U.qc, `insert into pour_permits(project_id, location, planned_at, fc, task_id) values ('p1','ชั้น 1',now(),240,'h1') returning id`);
  await no(U.pm, `select pour_act($1,'approve')`, [pour], /held/, '    no pour, even when the permit names no request');
  await answer(U.fm, 'r1', 'cancel');
  ok(await held('h1') === true, '8 · cancelling the failed request releases nothing');
  await no(U.fm, `insert into task_hold_points(task_id, topic, project_id) values ('h1','x','p1')`, [], DENIED, '    the hold rows cannot be written');
  ok(await val(U.qc, `select release_hold('h1',(select topic from task_hold_points where request_id='r1'),'ยกเลิก')`) === 'not_ready', '    not even an inspector lets it go while the defect is open');
  await ask('r3', 'h1', { title: 'ขอตรวจใหม่', old: 'r1' });
  ok(await val(null, `select count(*)::int from task_hold_points where task_id='h1'`) === 2, '    a new request takes the place of the old one');
  await val(U.fm, `select report_fixed('hr2.a')`); await as(U.qc, `select recheck_item('hr2.a','ok')`);
  await report(U.qc, 'hr3', [['a', 'ok']], { req: 'r3' }); await sign(U.qc, 'hr3');
  ok(await answer(U.qc, 'r3', 'pass') === 'ok' && await held('h1') === false, 'fixed, rechecked, new report signed → passed and released');
  ok(await val(U.fm, `select answer_commitment('h1','2026-12-21','promised','',30)`) === 'ok', 'work goes on');
  ok(await val(U.pm, `select pour_act($1,'approve')`, [pour]) === 'approved', 'the pour is approved');
  ok(await ask('r4', 'h2') === 'r4', 'and the next step can be asked for');
  // back again
  await report(U.qc, 'hr4', [['a', 'fix']], { req: 'r4' }); await sign(U.qc, 'hr4');
  await as(U.qc, `select recheck_item('hr4.a','ok','แก้ต่อหน้า')`); await answer(U.qc, 'r4', 'pass');
  ok(await held('h2') === false, 'the next step passes too');
  await as(U.qc2, `select recheck_item('hr4.a','bad','หลุดร่อนอีก','{}',(select rchk_at from inspection_items where id='hr4.a'))`);
  ok(await val(null, `select status from inspection_requests where id='r4'`) === 'failed' && await held('h2') === true, '9 · a point opened again takes the pass back and holds the task');
  ok((await as(U.vw, `select event from hold_events where task_id='h2' order by id`)).map(r => r.event).join() === 'held,released,reopened', '    every step is in the hold log');
  await no(U.qc, `select answer_inspection_request('r3','fail')`, [], /say why/, '    taking a pass back by hand needs a reason');
  ok(await answer(U.qc, 'r3', 'fail', 'ตรวจผิดชั้น') === 'ok' && await held('h1') === true, '    with one it works');
  await no(U.pm, `select pour_act($1,'poured')`, [pour], /held/, '    and the approved pour stops too');
  await task('h5'); await ask('r5', 'h5'); await answer(U.fm, 'r5', 'cancel');
  ok(await val(U.qc, `select release_hold('h5',(select topic from task_hold_points where task_id='h5'),'ขอผิดงาน')`) === 'ok' && await held('h5') === false, 'a request made by mistake and cancelled is let go by an inspector, with a reason');
}

console.log('\n[P0-09 evidence]');
{
  await no(U.qc, `delete from inspections where id='s1'`, [], DENIED, 'reports cannot be deleted'); await no(U.qc, `delete from inspection_items where id='f0.b'`, [], DENIED, 'nor checks');
  await no(U.qc, `update inspections set deleted_at=now() where id='s1'`, [], /cannot go to the bin/, 'a signed report cannot go to the bin (8-13)');
  ok(await val(U.qc, `select purge_inspection('s1')`) === 'signed', 'nor be deleted for good');
  await report(U.qc, 'e1', [['a', 'fix'], ['b', 'fix', { asg: U.fm }], ['c', 'ok']]);
  ok((await val(U.qc, `select remove_items(array['e1.a','e1.b','e1.c'])`)).join() === 'e1.b', 'a draft\'s checks can be removed, one somebody works on stays');
  ok(await val(U.pm, `select count(*)::int from inspection_items_deleted where inspection_id='e1'`) === 2, 'what was removed is kept');
  await no(U.qc2, `select remove_items(array['e1.b'])`, [], /not your report/, 'nobody removes from another\'s report');
  await as(U.qc, `update inspections set deleted_at='2020-01-01' where id='e1'`);
  ok(await val(null, `select deleted_at > now() - interval '1 minute' from inspections where id='e1'`) === true, 'the 30 days in the bin count from the server\'s clock');
  ok(await val(U.qc, `select purge_inspection('e1')`) === 'ok' && !(await as(U.qc, `select 1 from inspections where id='e1'`)).length && (await as(U.admin, `select 1 from inspections where id='e1'`)).length === 1, 'deleting for good hides it; the org admin still has it');
  await as(U.fm, `insert into storage.objects(bucket_id, name) values ('inspection-photos','${U.fm}/a.jpg')`);
  ok((await as(U.fm, `update storage.objects set name=name where bucket_id='inspection-photos' returning id`)).length === 0, 'a photo cannot be overwritten');
  ok((await as(U.fm, `delete from storage.objects where bucket_id='inspection-photos' returning id`)).length === 0, 'nor deleted');
  await report(U.qc, 'e2', [['a', 'fix']]); await as(U.qc, `update inspection_items set before=array['p/1.jpg','p/2.jpg'] where id='e2.a'`); await as(U.qc, `update inspection_items set before='{}' where id='e2.a'`);
  ok(await val(U.vw, `select count(*)::int from item_events where item_id='e2.a' and note='before' and from_value like '%p/2.jpg%' and to_value='{}'`) === 1, 'taking photos out of a check is in its history');
  await as(U.pm, `select ensure_channels('p1')`); const ch = await val(U.fm, `select id from channels where project_id='p1' and kind='topic' limit 1`);
  const m = await val(U.fm, `insert into messages(client_id, project_id, channel_id, body, created_at) values ('m1','p1',$1,'อนุญาตให้เทได้','2020-01-01') returning id`, [ch]);
  await as(U.fm, `update messages set body='ห้ามเท', edited_at=null where id=$1`, [m]);
  const g = (await q(`select * from messages where id=$1`, [m])).rows[0];
  ok(g.edited_at && Date.now() - new Date(g.created_at) < 60000, 'an edited message always says so; its time is the server\'s');
  ok(await val(U.pm, `select body from message_edits where message_id=$1`, [m]) === 'อนุญาตให้เทได้', 'the PM can read the earlier text');
  await as(U.fm, `update messages set deleted_at='2020-01-01' where id=$1`, [m]); await as(U.fm, `update messages set deleted_at=null, body='x' where id=$1`, [m]);
  ok(await val(null, `select deleted_at > now() - interval '1 minute' and body='ห้ามเท' from messages where id=$1`, [m]) === true, 'a deleted message stays deleted');
  ok(await val(U.pm, `select retention_years from company`) === 10, 'records are kept 10 years unless the company changes it');
}

console.log('\n[running 034+ on a database that already has data]');
{
  db = new PGlite(); await db.exec(STUBS); await run(files.filter(f => numberOf(f) < 34)); await users();
  await q(`insert into projects(id, name) values ('p1','A'),('p2','B')`);
  await q(`insert into project_members(project_id, user_id, role) values ('p1',$1,'pm'),('p1',$2,'foreman'),('p1',$3,'foreman'),('p1',$4,'headman'),('p1',$5,'pm'),('p2',$6,'pm')`, [U.pm, U.qc, U.fm, U.vw, U.hm, U.pm2]);
  await q(`insert into member_roles(project_id, user_id, role_id) values ('p1',$1,'qc'),('p1',$2,'headman'),('p1',$3,'pm'),('p2',$4,'qc')`, [U.qc, U.hm, U.out, U.pm2]);
  const sg = (k, x) => q(`insert into inspections(id, project_id, owner_id, docno, sign) values ($1,'p1',$2,$1,$3)`, [k, U.qc, JSON.stringify(x)]);
  await sg('o1', { inspector: { name: 'วิศวกร', lic: 'กว.1', img: PNG, date: '2026-01-02' }, contractor: { name: 'ช่าง' } }); await sg('o3', { inspector: { name: 'วิศวกร', img: PNG }, contractor: { name: 'ช่าง', img: PNG } }); await sg('o2', { contractor: { name: 'ช่าง', img: PNG } });
  await q(`insert into inspection_items(id, inspection_id, chk, res) values ('o1.a','o1','x','ok'),('o2.a','o2','x','ok'),('o3.a','o3','x','ok')`);
  await as(U.qc, `insert into sign_requests(token, project_id, doc_id, signer_role) values ('k1','p1','o1','contractor'),('k2','p1','o1','contractor'),('k3','p1','o2','supervisor')`);
  await q(`update sign_requests set signed_at=now(), signer_name='ผู้คุม', sig_img=$1 where token='k3'`, [PNG]);
  await q(`insert into plan_tasks(id, project_id, name, dur) values ('t1','p1','เท',1)`);
  const rq = (k, cat, st, h) => q(`insert into inspection_requests(id, project_id, title, cat, requested_by, inspector_id, scheduled_at, hold, task_id, status, created_at) values ($1,'p1','ตรวจ',$2,$3,$4,now(),true,'t1',$5, now() + $6 * interval '1 hour')`, [k, cat, U.fm, U.qc, st, h]);
  await rq('a1', 'เหล็ก', 'failed', 1); await rq('a2', 'แบบหล่อ', 'passed', 2); await rq('a3', 'ท่อ', 'failed', 3); await rq('a4', 'ท่อ', 'passed', 4);
  await run(files.filter(f => numberOf(f) >= 34));
  const m = Object.fromEntries((await q(`select user_id, role from project_members where project_id='p1'`)).rows.map(r => [r.user_id, r.role]));
  ok(m[U.qc] === 'inspector' && m[U.fm] === 'foreman', 'who had the QC role is an inspector; a "foreman" with no role becomes a foreman');
  ok(m[U.hm] === 'headman' && m[U.pm] === 'pm' && !m[U.out], 'a project role written higher than the roles is taken back; leftovers of non-members are gone');
  ok(await val(null, `select role from project_members where project_id='p2'`) === 'pm', 'but a project never ends up without a PM');
  ok((await as(U.pm, `select user_id from role_review where project_id='p1'`)).map(r => r.user_id).sort().join() === [U.fm, U.hm].sort().join(), 'the PM gets the list of people to look at');
  ok(await val(null, `select count(*)::int from project_members m where not exists (select 1 from member_roles r where r.project_id=m.project_id and r.user_id=m.user_id)`) === 0, 'every member has a role');
  const s = (await q(`select inspection_id || role || mode x from inspection_signatures order by 1`)).rows.map(r => r.x).join();
  ok(s === 'o1inspectorlegacy,o2contractorlegacy,o2supervisorlegacy,o3contractorlegacy,o3inspectorlegacy', 'signatures already there are kept, marked "legacy", with one that was waiting');
  await no(U.qc, `update inspection_items set res='bad' where id='o1.a'`, [], /issue a revision/, 'a report its inspector had signed is locked now');
  await as(U.qc, `update inspections set folder_id='f', sign='{}' where id='o3'`);
  const old = (await as(U.vw, `select s.signer_name_snap n, s.sig_img g, s.voided_at v, i.sign #>> '{contractor,img}' j, s.content_sha256 = report_sha('o3') same from inspection_signatures s join inspections i on i.id = s.inspection_id where i.id='o3' and s.role='contractor'`))[0];
  ok(old.n === 'ช่าง' && old.g === PNG && old.j === PNG && old.v === null && old.same === true, 'a contractor signature from before stays on its report, readable and valid');
  await as(U.qc, `update inspection_items set note='x' where id='o2.a'`); ok(true, 'one that was not is still open');
  await as(U.qc, `update inspections set sign='{"inspector":{"name":"วิศวกร"}}' where id='o1'`);
  ok(await val(null, `select sign #>> '{inspector,img}' from inspections where id='o1'`) === PNG, 'the old image in the report cannot be wiped');
  ok(await val(null, `select count(*)::int from sign_requests where revoked_at is null and signed_at is null`) === 0, 'open links have to be sent again');
  ok((await q(`select status from task_hold_points where task_id='t1' order by topic`)).rows.map(r => r.status).sort().join() === 'held,released,released', 'each topic is judged by its own newest request: the failed reinforcement holds the task');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
