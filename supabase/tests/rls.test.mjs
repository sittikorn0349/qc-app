// Runs the Phase 1 migration in PGlite (real Postgres compiled to WASM) with
// minimal stand-ins for Supabase's auth/storage schemas, then checks the
// ownership rules, every role's permissions, the item workflow and the
// offline conflict rules.
//
//   npm i @electric-sql/pglite
//   node supabase/tests/rls.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const migDir = process.env.MIG_DIR || join(here, '..', 'migrations');

const STUBS = `
create role anon nologin; create role authenticated nologin;
grant usage on schema public to anon, authenticated;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
create schema storage; grant usage on schema storage to anon, authenticated;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant execute on function storage.foldername(text) to authenticated;
`;

const U = {
  ceo: '00000000-0000-0000-0000-00000000000c',
  admin: '00000000-0000-0000-0000-00000000000a',
  pm: '00000000-0000-0000-0000-000000000001',
  foreman: '00000000-0000-0000-0000-000000000002',   // owner of i1
  foreman2: '00000000-0000-0000-0000-000000000005',
  headman: '00000000-0000-0000-0000-000000000003',
  viewer: '00000000-0000-0000-0000-000000000006',
  outsider: '00000000-0000-0000-0000-000000000009',
};

const db = new PGlite();
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ✓', msg); } else { fail++; console.log('  ✗', msg); } };

async function as(user, fn) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ''}', false); ${user ? 'set role authenticated;' : ''}`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
}
const q = (sql, p) => db.query(sql, p);
async function fails(user, sql, p, msg) {
  let err = null;
  try { await as(user, () => q(sql, p)); } catch (e) { err = e; }
  ok(!!err, `${msg}${err ? ' → ' + err.message.split('\n')[0] : ' (did NOT fail)'}`);
}
const rows = async (user, sql, p) => (await as(user, () => q(sql, p))).rows;
const one = async (user, sql, p) => (await rows(user, sql, p))[0];
// a report started from a request, with one passed check, signed by its inspector (036)
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
async function signedReport(u, id, p, req) {
  await as(u, async () => {
    await q(`insert into inspections(id, project_id, docno, meta) values ($1,$2,$1,jsonb_build_object('req',$3::text))`, [id, p, req]);
    await q(`insert into inspection_items(id, inspection_id, chk, res) values ($1||'.1',$1,'ตรวจแล้ว','ok')`, [id]);
    await q(`select sign_report($1,'inspector',report_sha($1),$2)`, [id, PNG]);
  });
}
const item = (id) => one(null, `select * from inspection_items where id=$1`, [id]);

await db.exec(STUBS);
for (const f of readdirSync(migDir).filter(f => f.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(join(migDir, f), 'utf8'));
  console.log('applied', f);
}
await db.exec(`update company set plan='org', project_quota=null, trial_until=null, join_open=true`);   // no limits here; plans are tested in phase1.test.mjs (046)
for (const [k, id] of Object.entries(U)) {
  await q(`insert into auth.users(id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, `${k}@example.com`, { full_name: k.toUpperCase() }]);
}
await q(`update profiles set org_role='ceo' where id=$1`, [U.ceo]);
await q(`update profiles set org_role='admin' where id=$1`, [U.admin]);

console.log('\n[profiles]');
ok((await q(`select count(*)::int n from profiles`)).rows[0].n === 8, 'trigger created a profile per auth user');
await fails(U.pm, `update profiles set org_role='ceo' where id=$1`, [U.pm], 'staff cannot promote themselves');

console.log('\n[projects & members]');
await fails(U.pm, `insert into projects(id, name) values ('p1','Tower A')`, [], 'staff cannot create projects');
await fails(U.ceo, `insert into projects(id, name) values ('p1','Tower A')`, [], 'CEO is read-only');
await as(U.admin, () => q(`insert into projects(id, name) values ('p1','Tower A'),('p2','Mall B')`));
await q(`update profiles set joined=true`);
const setRoles = (by, p, u, r) => as(by, () => q(`select set_member_roles($1,$2,$3)`, [p, u, r]));
await setRoles(U.admin, 'p1', U.pm, ['pm']);
// U.foreman and U.foreman2 are inspectors (role qc) all through this file: since 034 a site foreman records no results
for (const [u, r] of [[U.foreman, 'qc'], [U.foreman2, 'qc'], [U.headman, 'headman'], [U.viewer, 'everyone']]) await setRoles(U.pm, 'p1', u, [r]);
ok(true, 'admin creates projects; pm adds foremen, headman, viewer');
await fails(U.foreman, `insert into project_members(project_id, user_id, role) values ('p1',$1,'viewer')`, [U.outsider], 'foreman cannot add members');
ok((await rows(U.ceo, `select id from projects`)).length === 2, 'CEO sees all projects');
ok((await rows(U.outsider, `select id from projects`)).length === 0, 'outsider sees no projects');

console.log('\n[ownership: create & edit]');
await as(U.foreman, async () => {
  await q(`insert into inspections(id, project_id, docno) values ('i1','p1','QC-001')`);
  await q(`insert into inspection_items(id, inspection_id, ord, loc, chk, res) values
           ('a','i1',0,'C-3','ระยะหุ้มเหล็ก','fix'), ('b','i1',1,'B-2','ระดับคาน','ok'), ('c','i1',2,'S2','รอยร้าว','bad')`);
});
ok((await one(null, `select owner_id from inspections where id='i1'`)).owner_id === U.foreman, 'creator becomes owner');
await fails(U.headman, `insert into inspections(id, project_id) values ('ih','p1')`, [], 'headman cannot create documents');
await fails(U.viewer, `insert into inspections(id, project_id) values ('iv','p1')`, [], 'viewer cannot create documents');
await fails(U.foreman2, `insert into inspections(id, project_id, owner_id) values ('ix','p1',$1)`, [U.foreman], 'cannot create a document in someone else\'s name');
for (const u of ['foreman2', 'pm', 'headman', 'viewer', 'ceo']) {
  ok((await rows(U[u], `update inspections set summary='hack' where id='i1' returning id`)).length === 0, `${u} cannot edit owner's header`);
  ok((await rows(U[u], `update inspection_items set note='hack' where id='a' returning id`)).length === 0, `${u} cannot edit owner's items`);
}
await fails(U.foreman2, `insert into inspection_items(id, inspection_id, res) values ('x','i1','fix')`, [], 'non-owner cannot add items');
await fails(U.foreman2, `delete from inspections where id='i1'`, [], 'nobody deletes a document (038)');
ok((await rows(U.foreman, `update inspections set summary='ok' where id='i1' returning rev`))[0].rev === 1, 'owner edits header (rev bumps)');
await fails(U.foreman, `update inspections set owner_id=$1 where id='i1'`, [U.foreman2], 'owner cannot give the document away directly');

console.log('\n[everyone in project sees, nobody outside]');
for (const u of ['pm', 'foreman2', 'headman', 'viewer', 'ceo', 'admin'])
  ok((await rows(U[u], `select id from inspection_items`)).length === 3, `${u} sees all items of i1`);
ok((await rows(U.outsider, `select id from inspections`)).length === 0, 'outsider sees nothing');

console.log('\n[assignment by owner only]');
await fails(U.foreman, `update inspection_items set assignee_id=$1 where id='a'`, [U.outsider], 'cannot assign to non-member');
await as(U.foreman, () => q(`update inspection_items set assignee_id=$1, due_date='2026-12-01' where id='a'`, [U.headman]));
ok((await item('a')).status === 'assigned', 'owner assigns → assigned');
ok((await rows(U.pm, `update inspection_items set assignee_id=$1 where id='c' returning id`, [U.headman])).length === 0, 'pm cannot assign on someone else\'s document');

console.log('\n[headman: report fixed, then recheck rules]');
ok((await rows(U.headman, `select * from my_tasks()`)).length === 1, 'my_tasks shows assigned item');
await fails(U.headman, `select report_fixed('c')`, [], 'cannot report fixed on unassigned item');
ok((await one(U.headman, `select report_fixed('a', array['p1/i1/after/h1.jpg'], 'แก้แล้ว') r`)).r === 'ok', 'headman reports fixed');
ok((await item('a')).status === 'fixed', 'status fixed (not closed)');
ok((await one(U.headman, `select report_fixed('a') r`)).r === 'already_fixed', 'reporting twice is harmless (offline retry)');

console.log('\n[recheck: needs the permission (007)]');
await fails(U.ceo, `select recheck_item('a','ok')`, [], 'CEO (not a member) cannot recheck');
await fails(U.outsider, `select recheck_item('a','ok')`, [], 'outsider cannot recheck');
await fails(U.pm, `select recheck_item('b','ok')`, [], 'items that passed first time need no recheck');
await fails(U.viewer, `select recheck_item('a','bad')`, [], 'viewer has no recheck permission');
await fails(U.pm, `select recheck_item('a','bad','ยังไม่ได้ระยะ')`, [], 'a PM records no results (034, owner decision 8-2)');
ok((await one(U.foreman, `select recheck_item('a','bad','ยังไม่ได้ระยะ', array['p1/i1/after/v1.jpg']) r`)).r === 'ok', 'an inspector rechecks: fail');
let a = await item('a');
ok(a.status === 'rejected' && a.rres === 'bad' && a.rnote === 'ยังไม่ได้ระยะ' && a.rchk_by === U.foreman && a.after.length === 2, 'rejected, legacy rres=bad, who/photos recorded');
const seenBeforeFix = a.rchk_at;   // someone looked at the rejected item, then went offline
await as(U.headman, () => q(`select report_fixed('a', array['p1/i1/after/h2.jpg'])`));
ok((await item('a')).rchk_at.getTime() === seenBeforeFix.getTime(), 'report_fixed does not count as a recheck');
await fails(U.headman, `select recheck_item('a','ok','', '{}', $1)`, [seenBeforeFix], 'the person who fixed it cannot close it');
ok((await one(U.foreman2, `select recheck_item('a','ok','', '{}', $1) r`, [seenBeforeFix])).r === 'ok', 'another inspector rechecks, using the view from before the fix');
a = await item('a');
ok(a.status === 'approved' && a.rres === 'ok' && a.rchk_by === U.foreman2, 'approved, recorded as that inspector');

console.log('\n[offline conflict: two rechecks of the same item]');
const seen = (await item('c')).rchk_at;  // null: never rechecked
ok((await one(U.foreman, `select recheck_item('c','bad','PM: ไม่ผ่าน','{}',$1) r`, [seen])).r === 'ok', 'first recheck to reach server applies');
const late = await one(U.foreman2, `select recheck_item('c','ok','F2: ผ่าน','{}',$1) r`, [seen]);
ok(late.r === 'conflict', 'second recheck with stale view → conflict');
const c = await item('c');
ok(c.rres === 'bad' && c.rnote === 'PM: ไม่ผ่าน', 'late result did NOT overwrite');
const conf = await rows(U.foreman, `select actor, to_value, note from item_events where item_id='c' and kind='recheck_conflict'`);
ok(conf.length === 1 && conf[0].actor === U.foreman2 && conf[0].note === 'F2: ผ่าน', 'late result kept in history for review');
ok((await one(U.foreman2, `select recheck_item('c','ok','F2 อีกครั้ง','{}',$1) r`, [c.rchk_at])).r === 'ok', 'after seeing latest state, recheck applies');

console.log('\n[owner edits vs recheck on same item]');
await as(U.foreman, () => q(`update inspection_items set note='เพิ่มหมายเหตุ' where id='c'`));
const c2 = await item('c');
ok(c2.note === 'เพิ่มหมายเหตุ' && c2.rres === 'ok' && c2.rnote === 'F2 อีกครั้ง', 'owner note + other\'s recheck both survive');

console.log('\n[deleted item]');
await as(U.foreman, () => q(`insert into inspection_items(id, inspection_id, res) values ('d','i1','fix')`));
await as(U.foreman, () => q(`select remove_items(array['d'])`));
ok((await one(U.viewer, `select recheck_item('d','ok') r`)).r === 'gone', 'recheck of deleted item → gone');
ok((await rows(U.pm, `select kind from item_events where item_id='d' order by id`)).map(r => r.kind).join() === 'created,deleted', 'deletion kept in history');

console.log('\n[the owner cannot write a recheck directly (035)]');
await fails(U.foreman, `update inspection_items set rres='' where id='c'`, [], 'clearing the recheck is refused');
await fails(U.foreman, `update inspection_items set status='approved' where id='c'`, [], 'so is setting the status');

console.log('\n[transfer by PM]');
await fails(U.foreman, `select transfer_inspection('i1',$1)`, [U.foreman2], 'owner (foreman) cannot transfer');
await fails(U.pm, `select transfer_inspection('i1',$1)`, [U.headman], 'cannot transfer to a headman');
await as(U.pm, () => q(`select transfer_inspection('i1',$1)`, [U.foreman2]));
ok((await rows(U.foreman, `update inspections set summary='x' where id='i1' returning id`)).length === 0, 'old owner can no longer edit');
ok((await rows(U.foreman2, `update inspections set summary='y' where id='i1' returning id`)).length === 1, 'new owner edits');
ok((await rows(U.viewer, `select kind from inspection_events where inspection_id='i1'`)).length === 1, 'transfer recorded');

console.log('\n[owner removed from project loses edit]');
await setRoles(U.pm, 'p1', U.foreman2, []);
ok((await rows(U.foreman2, `update inspections set summary='z' where id='i1' returning id`)).length === 0, 'removed owner cannot edit');
ok((await rows(U.foreman2, `select id from inspections`)).length === 0, 'removed owner cannot see');
await setRoles(U.pm, 'p1', U.foreman2, ['qc']);

console.log('\n[storage: uploader-keyed photos (migration 0002)]');
const up = (u, path) => as(u, () => q(`insert into storage.objects(bucket_id, name) values ('inspection-photos', $1) returning id`, [path]));
const fPath = `${U.foreman2}/f1.jpg`, hPath = `${U.headman}/h9.jpg`, loose = `${U.foreman2}/unused.jpg`;
ok((await up(U.foreman2, fPath)).rows.length === 1, 'user uploads into own folder');
ok((await up(U.headman, hPath)).rows.length === 1, 'headman uploads into own folder');
await as(U.foreman2, () => q(`insert into storage.objects(bucket_id, name) values ('inspection-photos',$1)`, [loose]));
await fails(U.headman, `insert into storage.objects(bucket_id, name) values ('inspection-photos',$1)`, [`${U.foreman2}/x.jpg`], 'cannot upload into someone else\'s folder');
await fails(U.outsider, `insert into storage.objects(bucket_id, name) values ('inspection-photos','p1/x.jpg')`, [], 'cannot upload outside own folder');
ok((await rows(U.viewer, `select name from storage.objects`)).length === 0, 'unreferenced photos are private to uploader');
await as(U.foreman2, () => q(`update inspection_items set before = array[$1] where id='a'`, [fPath]));
await as(U.headman, () => q(`update inspection_items set after = array[$1] where id='a' returning id`, [hPath])); // ignored: headman not owner
ok((await rows(U.foreman, `select recheck_item('c','bad','เปิดใหม่', array[$1]::text[], (select rchk_at from inspection_items where id='c')) r`, [hPath]))[0].r === 'ok', 'a photo attached through a recheck');
const seenBy = async (u) => (await rows(u, `select name from storage.objects order by name`)).map(r => r.name);
ok((await seenBy(U.viewer)).join() === [fPath, hPath].sort().join(), 'member sees photos referenced by project items (not the unused one)');
ok((await seenBy(U.foreman2)).length === 3, 'uploader always sees own photos');
ok((await seenBy(U.outsider)).length === 0, 'outsider sees no photos');
ok((await rows(U.headman, `delete from storage.objects where name=$1 returning id`, [fPath])).length === 0, 'cannot delete someone else\'s photo');
ok((await rows(U.foreman2, `delete from storage.objects where name=$1 returning id`, [loose])).length === 0, 'photos are evidence: not even the uploader deletes one (038)');

console.log('\n[folders & my_projects (migration 0002)]');
await as(U.foreman2, () => q(`insert into folders(id, name) values ('f1','Tower A ชั้น 1-5')`));
ok((await rows(U.foreman2, `select id from folders`)).length === 1, 'owner sees own folder');
ok((await rows(U.pm, `select id from folders`)).length === 0, 'folders are private');
await fails(U.pm, `insert into folders(id, name, owner_id) values ('f2','x',$1)`, [U.foreman2], 'cannot create folder for someone else');
const mp = await rows(U.headman, `select * from my_projects()`);
ok(mp.length === 1 && mp[0].id === 'p1' && mp[0].role === 'headman', 'my_projects returns membership with role');
ok((await rows(U.outsider, `select * from my_projects()`)).length === 0, 'outsider has no projects');

console.log('\n[LINE notifications (migration 0003)]');
const notes = async () => (await q(`select user_id, kind, title, body from notifications order by id`)).rows;
const before = (await notes()).length;
await as(U.foreman, async () => {
  await q(`insert into inspections(id, project_id, docno) values ('n1','p1','QC-N1')`);
  await q(`insert into inspection_items(id, inspection_id, ord, loc, chk, res, assignee_id, due_date) values ('n1.a','n1',0,'เสา C-1','ระยะหุ้ม','fix',$1,'2026-01-05')`, [U.headman]);
  await q(`insert into inspection_items(id, inspection_id, ord, loc, res) values ('n1.b','n1',1,'คาน','ok')`);
});
let N = (await notes()).slice(before);
ok(N.length === 1 && N[0].user_id === U.headman && N[0].kind === 'assign', 'assigning (on insert) notifies the assignee only');
ok(/Tower A · QC-N1/.test(N[0].body) && /เสา C-1 · ระยะหุ้ม/.test(N[0].body) && /05\/01\/2026/.test(N[0].body) && /โดย FOREMAN/.test(N[0].body), 'message names project, document, item, due date and who: ' + JSON.stringify(N[0].body));
await as(U.foreman, () => q(`update inspection_items set note='x' where id='n1.a'`));
ok((await notes()).length === before + 1, 'editing other fields sends nothing');
await as(U.headman, () => q(`select report_fixed('n1.a', '{}', 'เสร็จแล้วครับ')`));
N = (await notes()).slice(before);
ok(N.length === 2 && N[1].user_id === U.foreman && N[1].kind === 'fixed' && /เสร็จแล้วครับ/.test(N[1].body) && /โดย HEADMAN/.test(N[1].body), 'headman "แจ้งแก้แล้ว" notifies the document owner');
await as(U.foreman2, () => q(`select recheck_item('n1.a','bad','ยังไม่ได้', '{}', (select rchk_at from inspection_items where id='n1.a'))`));
N = (await notes()).slice(before);
ok(N.length === 3 && N[2].user_id === U.headman && N[2].kind === 'rejected' && /ยังไม่ได้/.test(N[2].body), 'failed recheck notifies the assignee');
await as(U.headman, () => q(`select report_fixed('n1.a', '{}', '')`));
await fails(U.headman, `select recheck_item('n1.a','ok','', '{}', (select rchk_at from inspection_items where id='n1.a'))`, [], 'the fixer cannot close it (007)');
N = (await notes()).slice(before);
ok(!N.slice(3).some(n => n.user_id === U.headman && n.kind === 'approved'), 'no message about your own recheck');
await as(U.foreman, () => q(`update inspection_items set assignee_id=$1 where id='n1.a'`, [U.foreman]));
ok(!(await notes()).slice(before).some(n => n.kind === 'assign' && n.user_id === U.foreman), 'assigning to yourself sends nothing');
await as(U.foreman, async () => {
  await q(`insert into inspection_items(id, inspection_id, ord, loc, res, assignee_id, due_date) values ('n1.c','n1',2,'พื้น','bad',$1,'2020-01-01'),('n1.d','n1',3,'ผนัง','fix',$1,'2020-01-02')`, [U.headman]);
});
const dg = (await q(`select queue_overdue_digest() n`)).rows[0].n;
const D = (await notes()).filter(n => n.kind === 'overdue');
ok(dg === 1 && D.length === 1 && D[0].user_id === U.headman && /เลยกำหนด 2 รายการ/.test(D[0].title) && /พื้น/.test(D[0].body) && /ผนัง/.test(D[0].body), 'morning digest: one message per person listing overdue items');

console.log('\n[LINE linking + privacy]');
ok((await rows(U.headman, `select * from notifications`)).every(n => n.user_id === U.headman), 'people only read their own notifications');
await fails(U.headman, `insert into notifications(user_id, kind, title) values ($1,'assign','x')`, [U.pm], 'app cannot write notifications');
const st = await one(U.headman, `select line_link_start() s`);
ok(/^\d{6}$/.test(st.s.code) && st.s.linked === false, 'app gets a 6-digit link code');
ok((await one(null, `select line_link_complete($1, 'Uabc') n`, [st.s.code])).n === 'HEADMAN', 'LINE webhook completes linking with the code');
ok((await one(null, `select line_link_complete($1, 'Uzzz') n`, [st.s.code])).n === null, 'a code works only once');
ok((await one(U.headman, `select line_status() s`)).s.linked === true, 'app sees "linked"');
await fails(U.pm, `select line_user_id from profiles where id=$1`, [U.headman], 'teammates cannot read LINE ids');
await fails(U.pm, `update profiles set line_user_id='Uhack' where id=$1`, [U.pm], 'LINE id cannot be set from the app');
ok((await rows(U.pm, `select display_name from profiles where id=$1`, [U.headman])).length === 1, 'teammates still see names');
await fails(U.headman, `select * from claim_notifications(10)`, [], 'app cannot claim the send queue');
const cl = (await q(`select * from claim_notifications(100)`)).rows;
ok(cl.length >= 6 && cl.filter(r => r.user_id === U.headman).every(r => r.line_user_id === 'Uabc'), 'sender gets the batch with LINE ids');
ok((await q(`select * from claim_notifications(100)`)).rows.length === 0, 'claimed rows are not handed out twice');
await q(`select finish_notifications($1::bigint[], null)`, [cl.map(r => r.id)]);
ok((await q(`select count(*)::int n from notifications where sent_at is null and failed_at is null`)).rows[0].n === 0, 'finished rows marked sent');
await as(U.headman, () => q(`select line_unlink()`));
ok((await one(U.headman, `select line_status() s`)).s.linked === false, 'unlink works');

console.log('\n[inspection requests (migration 0004)]');
const nb = (await q(`select count(*)::int n from notifications`)).rows[0].n;
const tomorrow = new Date(Date.now() + 86400000).toISOString();
const mkReq = (u, extra = '') => as(u, () => q(`insert into inspection_requests(project_id, title, loc, inspector_id, scheduled_at, next_step, inspection_id${extra ? ', note' : ''})
   values ('p1','ตรวจเหล็กเสริม คาน-พื้น','ชั้น 3 โซน A',$1,$2,'เทคอนกรีตพื้นชั้น 3','n1'${extra ? `, '${extra}'` : ''}) returning id, status`, [U.foreman2, tomorrow]));
const r1 = (await mkReq(U.foreman)).rows[0];
ok(r1.status === 'requested', 'foreman creates a request (status requested)');
await fails(U.headman, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at) values ('p1','x',$1,$2)`, [U.foreman2, tomorrow], 'headman cannot request');
await fails(U.foreman, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at) values ('p1','x',$1,$2)`, [U.outsider, tomorrow], 'inspector must be a project member');
if ((await one(null, `select qc_schema() v`)).v < 32) await fails(U.foreman, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at) values ('p1','x',$1,$2)`, [U.foreman, tomorrow], 'cannot pick yourself as inspector');
await fails(U.foreman, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at, requested_by) values ('p1','x',$1,$2,$3)`, [U.pm, tomorrow, U.foreman2], 'cannot request in someone else\'s name');
await fails(U.foreman, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at) values ('p2','x',$1,$2)`, [U.pm, tomorrow], 'cannot request in another project');
ok((await rows(U.outsider, `select id from inspection_requests`)).length === 0, 'outsider sees no requests');
ok((await rows(U.viewer, `select id from inspection_requests`)).length === 1, 'project members see requests');
await fails(U.foreman, `update inspection_requests set status='passed' where id=$1`, [r1.id], 'no direct updates (must use the function)');
let N2 = (await notes()).slice(nb);
ok(N2.length === 1 && N2[0].user_id === U.foreman2 && N2[0].kind === 'request' && /ตรวจเหล็กเสริม คาน-พื้น · ชั้น 3 โซน A/.test(N2[0].body) && /เทคอนกรีตพื้นชั้น 3/.test(N2[0].body) && /จุดหยุดตรวจ/.test(N2[0].title), 'inspector notified with work, place, time and next step');
await fails(U.pm, `select answer_inspection_request($1,'pass')`, [r1.id], 'someone else cannot record the result');
await fails(U.headman, `select answer_inspection_request($1,'pass')`, [r1.id], 'nor a contractor');
ok((await one(U.foreman2, `select answer_inspection_request($1,'accept') r`, [r1.id])).r === 'ok', 'inspector accepts');
const later = new Date(Date.now() + 2 * 86400000).toISOString();
ok((await one(U.foreman, `select answer_inspection_request($1,'reschedule','', '{}', $2) r`, [r1.id, later])).r === 'ok', 'requester reschedules');
ok((await one(null, `select status from inspection_requests where id=$1`, [r1.id])).status === 'requested', 'moved request goes back to "requested"');
ok((await one(U.foreman2, `select answer_inspection_request($1,'fail','ระยะหุ้มไม่พอ 2 จุด') r`, [r1.id])).r === 'ok', 'inspector records fail');
ok((await one(U.foreman2, `select answer_inspection_request($1,'fail') r`, [r1.id])).r === 'already', 'double tap answers "already"');
if ((await one(null, `select qc_schema() v`)).v < 30) ok((await one(U.foreman2, `select answer_inspection_request($1,'pass') r`, [r1.id])).r === 'closed', 'closed request cannot change');   // 030: a failed request may pass after its recheck (tested below)
N2 = (await notes()).slice(nb);
ok(N2.some(n => n.kind === 'request_accepted' && n.user_id === U.foreman), 'requester told it was accepted');
ok(N2.filter(n => n.kind === 'request_moved').map(n => n.user_id).join() === U.foreman2, 'reschedule tells the other party only');
const res = N2.find(n => n.kind === 'request_result');
ok(res && res.user_id === U.foreman && res.title === 'ตรวจไม่ผ่าน' && /ยังเริ่มไม่ได้: เทคอนกรีตพื้นชั้น 3/.test(res.body) && /ระยะหุ้มไม่พอ/.test(res.body), 'fail result tells the requester the next step is still blocked');
const r2 = (await mkReq(U.foreman, 'แก้แล้ว ขอตรวจใหม่')).rows[0];
ok((await one(U.foreman2, `select answer_inspection_request($1,'pass') r`, [r2.id])).r === 'not_ready', 'no pass while its report is not signed (037)');
await q(`update inspection_requests set inspection_id=null, hold=false where id=$1`, [r2.id]);
await as(U.foreman2, () => q(`select answer_inspection_request($1,'pass','ผ่าน', array[$2]::text[])`, [r2.id, `${U.foreman2}/res1.jpg`]));
N2 = (await notes()).slice(nb);
ok(N2.some(n => n.kind === 'request_result' && n.title === 'ตรวจผ่าน' && /เริ่มงานถัดไปได้: เทคอนกรีตพื้นชั้น 3/.test(n.body)), 'pass result unlocks the next step');
await as(U.foreman2, () => q(`insert into storage.objects(bucket_id, name) values ('inspection-photos', $1)`, [`${U.foreman2}/res1.jpg`]));
ok((await rows(U.viewer, `select name from storage.objects where name=$1`, [`${U.foreman2}/res1.jpg`])).length === 1, 'result photos visible to the project');
const r3 = (await mkReq(U.foreman)).rows[0];
await fails(U.headman, `select answer_inspection_request($1,'cancel')`, [r3.id], 'others cannot cancel');
ok((await one(U.foreman, `select answer_inspection_request($1,'cancel') r`, [r3.id])).r === 'ok', 'requester cancels');
ok((await notes()).slice(nb).some(n => n.kind === 'request_cancelled' && n.user_id === U.foreman2), 'inspector told about the cancellation');
await as(U.foreman, () => q(`insert into inspection_requests(project_id, title, inspector_id, scheduled_at) values ('p1','ตรวจแบบหล่อ',$1, now())`, [U.foreman2]));
ok((await q(`select queue_inspection_reminders() n`)).rows[0].n === 1 && (await notes()).some(n => n.kind === 'request_today' && n.user_id === U.foreman2 && /ตรวจแบบหล่อ/.test(n.body)), 'morning reminder lists today\'s appointments');

console.log('\n[005 form documents, team templates, project zones]');
await as(U.foreman, () => q(`insert into form_docs(id, project_id, form_id, title, data) values ('fd1','p1','daily','รายงานประจำวัน','{"v":1}')`));
ok((await rows(U.viewer, `select id from form_docs where id='fd1'`)).length === 1, 'project member sees the document');
ok((await rows(U.outsider, `select id from form_docs where id='fd1'`)).length === 0, 'outsider does not');
ok((await rows(U.foreman2, `update form_docs set title='x' where id='fd1' returning id`)).length === 0, 'another member cannot change it');
await fails(U.outsider, `insert into form_docs(id, project_id, data) values ('fd2','p1','{}')`, [], 'outsider cannot add to the project');
await fails(U.foreman, `insert into form_docs(id, project_id, owner_id, data) values ('fd3','p1',$1,'{}')`, [U.foreman2], 'cannot write as someone else');
ok((await one(U.foreman, `update form_docs set deleted_at=now() where id='fd1' returning id`)).id === 'fd1', 'owner soft-deletes');
await as(U.foreman, () => q(`insert into form_templates(id, project_id, name, data) values ('ft1','p1','ตรวจกันซึมของทีม','{"widgets":[]}')`));
ok((await rows(U.headman, `select id from form_templates where id='ft1'`)).length === 1, 'team sees the template');
ok((await rows(U.pm, `update form_templates set name='ตรวจกันซึม v2' where id='ft1' returning id`)).length === 1, 'PM can edit a team template');
ok((await rows(U.headman, `update form_templates set name='x' where id='ft1' returning id`)).length === 0, 'headman cannot');
ok((await one(U.pm, `select set_project_zones('p1', array['ชั้น 1',' ชั้น 2 ','','ชั้น 1']) z`)).z.length === 2, 'PM sets zones (trimmed, unique)');
await fails(U.headman, `select set_project_zones('p1', array['x'])`, [], 'headman cannot set zones');
ok((await rows(U.viewer, `select zones from my_projects() where id='p1'`))[0].zones.length === 2, 'my_projects returns the zones');

console.log('\n[006 company, roles, channels, messages, plan, shares]');
await q(`update profiles set joined=true`);   // the migration marks everyone already signed up as joined
ok((await one(U.pm, `select joined from company_info()`)).joined === true, 'people already in the company count as joined');
await q(`insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000000a1','new@x.com')`);
const NEW = '00000000-0000-0000-0000-0000000000a1';
ok((await one(NEW, `select joined from company_info()`)).joined === false, 'a new sign-up has not joined the company');
ok((await one(U.pm, `select company_code() c`)).c === null, 'only admins see the join code');
const code = (await one(U.admin, `select company_code() c`)).c;
ok(/^([2-9A-HJ-NP-Z]{4}-){2}[2-9A-HJ-NP-Z]{4}$/.test(code), 'admin sees the code ' + code);
ok((await one(NEW, `select join_company('nope') r`)).r === false, 'wrong code refused');
ok((await one(NEW, `select join_company($1) r`, [code.toLowerCase()])).r === true && (await one(NEW, `select joined from company_info()`)).joined, 'right code (any case) joins');
await fails(U.pm, `select rotate_join_code()`, [], 'only admin rotates the code');

ok((await rows(U.pm, `select id from roles where builtin`)).length === 9, '9 builtin roles');
await fails(U.pm, `insert into roles(name) values ('x')`, [], 'PM cannot create company roles');
const nr = await one(U.admin, `insert into roles(name, color, position, base, perms) values ('ผู้ควบคุมงาน','#123456',65,'foreman',array['ins_view','ins_recheck']) returning id`);
ok(!!nr.id, 'admin creates a custom role');
await fails(U.admin, `delete from roles where id='qc'`, [], 'builtin roles cannot be deleted');
await fails(U.admin, `update roles set perms=array['ins_view'] where id='owner'`, [], 'owner role is locked');
ok((await rows(U.admin, `select action from role_audit where target=$1`, [nr.id])).length >= 1, 'role change is in the audit log');

ok((await one(U.pm, `select has_perm('p1','pl_baseline') v`)).v === true, 'PM (by base role) may approve the baseline');
ok((await one(U.foreman, `select has_perm('p1','pl_baseline') v`)).v === false, 'QC/foreman may not');
ok((await one(U.pm, `select set_member_roles('p1',$1,array['sub']) b`, [U.headman])).b === 'headman', 'PM gives headman the subcontractor role (base headman)');
await fails(U.pm, `select set_member_roles('p1',$1,array['pm'])`, [U.foreman], 'PM cannot give a role as senior as their own');
await fails(U.foreman, `select set_member_roles('p1',$1,array['everyone'])`, [U.viewer], 'foreman cannot manage roles');
ok((await one(U.admin, `select set_member_roles('p1',$1,array['qc',$2]) b`, [U.foreman2, nr.id])).b === 'inspector', 'admin gives two roles → the higher base (inspector)');
ok((await rows(U.pm, `select roles from project_people('p1') where id=$1`, [U.foreman2]))[0].roles.length === 2, 'project_people lists both roles');
ok((await one(U.foreman2, `select has_perm('p1','ins_recheck') v`)).v === true, 'permissions are the union of roles');
ok((await one(U.admin, `select set_member_roles('p1',$1,array['qc']) b`, [U.foreman2])).b === 'inspector', 'roles can be narrowed again');

ok((await one(U.foreman, `select ensure_channels('p1') n`)).n === 4, 'first visit makes ประกาศ + one channel per zone + the chat room');
ok((await one(U.foreman, `select ensure_channels('p1') n`)).n === 0, 'only once');
const chs = await rows(U.viewer, `select id, name, kind from channels where project_id='p1' order by position`);
ok(chs.length === 4 && chs[0].kind === 'announce' && chs[3].kind === 'topic', 'members see the channels ' + chs.map(c => c.name).join(','));
ok((await rows(U.outsider, `select id from channels where project_id='p1'`)).length === 0, 'outsiders do not');
const zone = chs[1].id, ann = chs[0].id;
await fails(U.foreman, `insert into channels(project_id, name) values ('p1','ชั้น 9')`, [], 'QC cannot create channels');
const sec = (await one(U.pm, `insert into channels(project_id, name, category, kind, hold) values ('p1','#เหล็กเสริม','โครงสร้าง','topic','H') returning id`)).id;
ok(!!sec, 'PM creates a channel with a hold point');
await as(U.pm, () => q(`insert into channel_access(channel_id, role_id, see) values ($1,'everyone','deny'),($1,'qc','allow')`, [sec]));
ok((await rows(U.viewer, `select id from channels where id=$1`, [sec])).length === 0, 'denied to @ทุกคน: viewer cannot see it');
ok((await rows(U.foreman, `select id from channels where id=$1`, [sec])).length === 1, 'allowed for QC: foreman (QC by default) sees it');

const msg = (u, ch, txt, item) => as(u, () => q(`insert into messages(client_id, project_id, channel_id, item_id, body) values ($1,'p1',$2,$3,$4) returning id`, ['m' + Math.random(), ch, item || null, txt]));
await msg(U.foreman, zone, 'เริ่มตรวจชั้น 1');
await msg(U.headman, zone, 'แก้แล้วครับ', 'a');
ok((await rows(U.viewer, `select body from messages where channel_id=$1`, [zone])).length === 2, 'members read the channel');
ok((await rows(U.viewer, `select body from messages where item_id='a'`)).length === 1, 'item thread readable');
await fails(U.viewer, `insert into messages(client_id, project_id, channel_id, body) values ('v1','p1',$1,'x')`, [zone], 'viewer (@ทุกคน) cannot post');
await fails(U.foreman, `insert into messages(client_id, project_id, channel_id, body) values ('f9','p1',$1,'x')`, [ann], 'only managers post in ประกาศ');
await as(U.pm, () => q(`insert into messages(client_id, project_id, channel_id, body) values ('pm1','p1',$1,'ประชุมพรุ่งนี้')`, [ann]));
ok(true, 'PM posts in ประกาศ');
await fails(U.viewer, `insert into messages(client_id, project_id, channel_id, body) values ('v2','p1',$1,'x')`, [sec], 'cannot post where you cannot see');
await fails(U.foreman, `insert into messages(client_id, project_id, channel_id, author, body) values ('f8','p1',$1,$2,'x')`, [zone, U.headman], 'cannot post as someone else');
await fails(U.foreman, `insert into messages(client_id, project_id, channel_id, body) values ('f7','p2',$1,'x')`, [zone], 'channel must belong to the project');
ok((await rows(U.headman, `update messages set body='แก้ไขแล้วครับ', edited_at=now() where item_id='a' returning id`)).length === 1, 'author edits own message');
ok((await rows(U.foreman, `update messages set body='x' where item_id='a' returning id`)).length === 0, 'others cannot');
const un0 = (await rows(U.viewer, `select n + threads n from unread_counts('p1') where channel_id=$1`, [zone]))[0].n;
ok(un0 >= 2, 'unread counts messages from others (' + un0 + ')');
await as(U.viewer, () => q(`insert into channel_reads(channel_id) values ($1) on conflict (user_id, channel_id) do update set last_read=now()`, [zone]));
ok((await rows(U.viewer, `select n from unread_counts('p1') where channel_id=$1`, [zone]))[0].n === 0, 'marking read clears it');

const t1 = (await one(U.pm, `insert into plan_tasks(project_id, wbs, name, dur, weight, hold_channel_id) values ('p1','1.4','เทพื้นชั้น 3',2,500000,$1) returning id`, [sec])).id;
await fails(U.foreman, `insert into plan_tasks(project_id, name) values ('p1','x')`, [], 'QC cannot edit the plan');
await fails(U.foreman, `select approve_baseline('p1')`, [], 'baseline needs the permission');
ok(Number((await one(U.pm, `select approve_baseline('p1') i`)).i) > 0, 'PM approves the baseline');
await as(U.pm, () => q(`insert into plan_commitments(task_id, week, user_id) values ($1, date_trunc('week', now())::date, $2)`, [t1, U.foreman]));
await fails(U.headman, `select answer_commitment($1, date_trunc('week', now())::date, 'promised')`, [t1], 'only the assignee answers');
await fails(U.foreman, `select answer_commitment($1, date_trunc('week', now())::date, 'blocked', '')`, [t1], 'blocked needs a reason');
await as(U.foreman, () => q(`insert into inspections(id, project_id, docno, channel_id) values ('ih1','p1','QC-H',$1)`, [sec]));
await as(U.foreman, () => q(`insert into inspection_items(id, inspection_id, ord, chk, res) values ('h1','ih1',0,'ระยะหุ้ม','fix')`));
ok((await one(U.foreman, `select answer_commitment($1, date_trunc('week', now())::date, 'promised', '', 20) r`, [t1])).r === 'held', 'held: the H zone has open items');
ok(Number((await one(U.pm, `select pct from plan_tasks where id=$1`, [t1])).pct) === 0, '…and nothing was written (037)');

await as(U.foreman, () => q(`insert into share_links(project_id, doc_id, path, expires_at) values ('p1','i1',$1, now() + interval '7 days')`, [`${U.foreman}/i1.pdf`]));
ok((await rows(U.pm, `select id from share_links where doc_id='i1'`)).length === 1, 'PM sees shares of the project');
ok((await rows(U.headman, `select id from share_links where doc_id='i1'`)).length === 0, 'others do not');
ok((await rows(U.foreman, `insert into storage.objects(bucket_id, name) values ('shares',$1) returning id`, [`${U.foreman}/i1.pdf`])).length === 1, 'PDF goes to own folder in shares');
await fails(U.foreman, `insert into storage.objects(bucket_id, name) values ('shares',$1)`, [`${U.pm}/x.pdf`], 'not into someone else\'s folder');

console.log('\n[007 defects carried across reports, zones by id, permissions]');
await as(U.foreman, async () => {
  await q(`insert into inspections(id, project_id, docno) values ('r1','p1','QC-R1')`);
  await q(`insert into inspection_items(id, inspection_id, ord, loc, chk, res) values ('r1.a','r1',0,'ชั้น 2 · เสา C-3','ระยะหุ้ม','fix'),('r1.b','r1',1,'ชั้น 1','รอยร้าว','bad')`);
});
const z2 = (await one(U.pm, `select id from channels where project_id='p1' and name='ชั้น 2'`)).id;
let ra = await item('r1.a');
ok(ra.defect_id === 'r1.a' && ra.round === 1, 'a new item is its own defect, round 1');
ok(ra.zone_id === z2, 'zone filled from the location text');
const z1 = (await rows(U.pm, `select id from channels where project_id='p1' and name='ชั้น 1'`))[0];
ok((await item('r1.b')).zone_id === (z1 ? z1.id : null), 'exact zone name matches too');
await as(U.pm, () => q(`update channels set name='ชั้น 2 (ใหม่)' where id=$1`, [z2]));
await as(U.foreman, () => q(`update inspection_items set note='เพิ่ม' where id='r1.a'`));
ok((await item('r1.a')).zone_id === z2, 'renaming the zone keeps its items (zone kept when the text names no zone)');
await as(U.pm, () => q(`update channels set name='ชั้น 2' where id=$1`, [z2]));
const late9 = (await one(U.pm, `insert into channels(project_id, name, category, kind) values ('p1','ชั้น 9','โซนงาน','zone') returning id`)).id;
await as(U.foreman, () => q(`insert into inspection_items(id, inspection_id, ord, loc, res) values ('r1.c','r1',2,'ชั้น 9 · ผนัง','fix')`));
ok((await item('r1.c')).zone_id === late9, 'a zone added later is found by new items');

await fails(U.headman, `select assign_item('r1.a',$1)`, [U.headman], 'headman cannot assign');
ok((await one(U.pm, `select assign_item('r1.a',$1,'2030-12-05') r`, [U.headman])).r === 'ok', 'PM assigns an item in the foreman report (ins_assign)');
ra = await item('r1.a');
ok(ra.status === 'assigned' && ra.assignee_id === U.headman, 'assigned through the RPC');
ok((await rows(U.foreman, `select id from item_events where item_id='r1.a' and kind='assign'`)).length === 1, 'assignment logged once');

await as(U.foreman, async () => {
  await q(`insert into inspections(id, project_id, docno) values ('r2','p1','QC-R2')`);
  await q(`insert into inspection_items(id, inspection_id, ord, loc, chk, res, carried_from) values ('r2.a','r2',0,'ชั้น 2 · เสา C-3','ระยะหุ้ม','fix','r1.a')`);
});
const r2a = await item('r2.a'); ra = await item('r1.a');
ok(r2a.defect_id === 'r1.a' && r2a.round === 2, 'follow-up item continues the same defect, round 2');
ok(r2a.assignee_id === U.headman && String(r2a.due_date) !== 'null', 'assignee and due date carry over');
ok(ra.status === 'carried' && ra.carried_to === 'r2.a', 'the earlier item is carried, not open');
ok((await rows(U.headman, `select item_id from my_tasks()`)).every(r => r.item_id !== 'r1.a'), 'a carried item drops out of my tasks');
await fails(U.foreman, `update inspection_items set rres='ok' where id='r1.a'`, [], 'no direct recheck');
ok((await item('r1.a')).status === 'carried', 'editing the old report cannot reopen or close a carried item');
await as(U.foreman, () => q(`insert into inspection_items(id, inspection_id, res, carried_from) values ('r2.x','r2','fix','r1.a')`));
ok((await item('r2.x')).carried_from === null && (await item('r2.x')).defect_id === 'r2.x' && (await item('r1.a')).carried_to === 'r2.a', 'carrying twice makes a plain new item (the sync never fails); the first carry stands');
ok((await one(U.foreman2, `select recheck_item('r1.a','ok') r`)).r === 'carried', 'recheck on the old item says where it went');
await fails(U.foreman, `update inspection_items set status='carried' where id='r1.b'`, [], 'status carried only through a follow-up');

await fails(U.viewer, `insert into inspections(id, project_id) values ('rv','p1')`, [], 'creating reports needs ins_create');
await as(U.admin, () => q(`select set_member_roles('p1',$1,array['sub'])`, [U.headman]));
await as(U.admin, () => q(`update roles set perms=array['ins_view','ch_post'] where id='sub'`));
await fails(U.headman, `select report_fixed('r2.a')`, [], 'a role without ins_fix cannot report fixed');
await as(U.admin, () => q(`update roles set perms=array['ins_view','ins_fix','ch_post'] where id='sub'`));
ok((await one(U.headman, `select report_fixed('r2.a') r`)).r === 'ok', 'with ins_fix it can');
ok((await one(U.admin, `select bool_and('ins_fix' = any(perms)) b from roles where id in ('qc','foreman')`)).b === true, 'inspector and foreman roles may report fixes');
await fails(U.headman, `select recheck_item('r2.a','ok','','{}',null)`, [], 'the fixer cannot close it');
ok((await one(U.foreman, `select recheck_item('r2.a','ok','','{}',null) r`)).r === 'ok', 'the report owner (who found it) closes it');
ok((await item('r2.a')).status === 'approved', 'defect closed in round 2');
await as(U.foreman, async () => {
  await q(`insert into inspection_items(id, inspection_id, ord, loc, res, assignee_id) values ('r2.s','r2',5,'ชั้น 1','fix',$1)`, [U.foreman]);
});
await fails(U.foreman, `select recheck_item('r2.s','ok','ปิดเอง')`, [], 'owner who is also the assignee cannot close it');
ok((await item('r2.s')).status === 'assigned', 'and it stays open');
console.log('\n[008 plan schedule]');
const t8 = (await one(U.pm, `insert into plan_tasks(project_id, name, dur, lvl, cons, astart, preds) values ('p1','งานหลัก',0,0,'{"type":"ASAP"}',null,'[]') returning id`)).id;
await as(U.pm, () => q(`insert into plan_tasks(project_id, name, dur, lvl, cons, astart, preds) values ('p1','ย่อย',5,1,'{"type":"SNET","date":"2027-03-01"}','2027-03-01','[{"id":"${t8}","type":"SF","lag":-2}]')`));
const r8 = await one(U.pm, `select lvl, cons->>'type' c, astart::text a, preds->0->>'type' ty from plan_tasks where name='ย่อย'`);
ok(r8.lvl === 1 && r8.c === 'SNET' && r8.a === '2027-03-01' && r8.ty === 'SF', 'outline level, constraint, actual start and SF link stored');
await fails(U.foreman, `select set_project_calendar('p1','{"work":[1,2,3,4,5]}')`, [], 'calendar needs pl_edit');
await as(U.pm, () => q(`select set_project_calendar('p1','{"work":[1,2,3,4,5,6],"th":true}')`));
ok((await one(U.foreman, `select project_calendar('p1') c`)).c.work.length === 6, 'members read the project calendar');
{ // rows that existed before 007 get their defect id from the backfill (the trigger must not keep the null)
  const any1 = (await one(U.admin, `select id from inspection_items limit 1`)).id;
  await as(null, () => db.exec(`alter table inspection_items disable trigger user; update inspection_items set defect_id = null where id = '${any1}'; alter table inspection_items enable trigger user;`));
  await as(null, () => db.exec(`update public.inspection_items set defect_id = id where defect_id is null;`));
  ok((await one(U.admin, `select defect_id from inspection_items where id = $1`, [any1])).defect_id === any1, 'backfill gives old rows a defect id');
}
{ // weekly answers: hold point on a summary task holds its sub-tasks; actual dates recorded
  const sm = (await one(U.pm, `insert into plan_tasks(project_id, name, dur, lvl, position, hold_channel_id) values ('p1','งานหลักชั้น 3',0,0,1000,$1) returning id`, [sec])).id;
  const ch = (await one(U.pm, `insert into plan_tasks(project_id, name, dur, lvl, position) values ('p1','ผูกเหล็กชั้น 3',3,1,1010) returning id`)).id;
  await as(U.pm, () => q(`insert into plan_commitments(task_id, week, user_id) values ($1, date_trunc('week', now())::date, $2)`, [ch, U.foreman]));
  await as(U.foreman, () => q(`insert into inspections(id, project_id, docno, channel_id) values ('ih8','p1','QC-H8',$1)`, [sec]));
  await as(U.foreman, () => q(`insert into inspection_items(id, inspection_id, ord, chk, res) values ('h8','ih8',0,'ระยะหุ้ม','fix')`));
  ok((await one(U.foreman, `select answer_commitment($1, date_trunc('week', now())::date, 'promised', '', 10) r`, [ch])).r === 'held', 'H on the summary task holds the sub-task');
  await fails(U.pm, `update plan_tasks set pct=50 where id=$1`, [ch], 'the plan page cannot raise the % of a held task (037)');
  await as(U.foreman, () => q(`update inspection_items set res='ok' where id in ('h8','h1')`));
  await as(U.foreman, () => q(`select answer_commitment($1, date_trunc('week', now())::date, 'promised', '', 10)`, [ch]));
  const a1 = await one(U.pm, `select astart, afinish from plan_tasks where id=$1`, [ch]);
  ok(a1.astart && !a1.afinish, 'progress > 0 records the actual start');
  await as(U.foreman, () => q(`select answer_commitment($1, date_trunc('week', now())::date, 'done')`, [ch]));
  const a2 = await one(U.pm, `select pct, afinish from plan_tasks where id=$1`, [ch]);
  ok(Number(a2.pct) === 100 && a2.afinish, 'done = 100% with the actual finish');
}
{ // 009: every project has one chat room, made once
  const before = await rows(U.pm, `select id from channels where project_id='p1' and kind='topic'`);
  ok(before.length >= 1, 'project has its chat room: ' + before.length);
  await as(U.pm, () => q(`select ensure_channels('p1')`));
  ok((await rows(U.pm, `select id from channels where project_id='p1' and kind='topic'`)).length === before.length, 'not made twice');
  ok((await one(U.foreman, `select public.can_post_channel($1) ok`, [before[0].id])).ok === true, 'members can post in the room');
}
{ // rows packed by a new client before 008 ran are unpacked by the migration's own statements
  await as(U.pm, () => q(`insert into plan_tasks(id, project_id, name, dur, preds) values ('pk1','p1','แพ็ก',3,'[{"id":"${t8}","type":"FS","lag":0},{"$x":{"lvl":2,"cons":{"type":"MSO","date":"2027-04-01"},"astart":"2027-04-01"}}]')`));
  await as(U.pm, () => q(`insert into plan_tasks(id, project_id, name, dur, position, preds) values ('pcal_p1','p1','ปฏิทินโครงการ',0,-1,'[{"$cal":{"work":[1,2,3,4,5],"th":false}}]')`));
  const fs_ = await import('fs');
  const sql = fs_.readFileSync(process.env.MIG_DIR + '/20261201000008_plan_schedule.sql', 'utf8');
  const unpack = sql.slice(sql.indexOf('update public.plan_tasks t set'), sql.indexOf('-- editors of the plan'));
  await as(null, () => db.exec(unpack.replace("where p.calendar is null and", "where (p.calendar is null or true) and")));
  const pk = await one(U.pm, `select lvl, cons->>'type' c, astart::text a, jsonb_array_length(preds) n from plan_tasks where id='pk1'`);
  ok(pk.lvl === 2 && pk.c === 'MSO' && pk.a === '2027-04-01' && pk.n === 1, 'packed fields unpacked into columns, link kept');
  ok((await one(U.pm, `select project_calendar('p1') c`)).c.work.length === 5 && !(await rows(U.pm, `select 1 from plan_tasks where id='pcal_p1'`)).length, 'hidden calendar row moved to the project');
}
{ // 010: content edits after the first send are kept as an audit trail, typing folded into one event
  await as(U.foreman, () => q(`insert into inspections(id, project_id, docno) values ('ie10','p1','QC-E10')`));
  await as(U.foreman, () => q(`insert into inspection_items(id, inspection_id, chk, res, note) values ('e10','ie10','ระยะหุ้ม 25 มม.','ok','')`));
  const ev = () => rows(U.pm, `select from_value f, to_value t, note n, actor from item_events where item_id='e10' and kind='edited' order by id`);
  ok((await ev()).length === 0, 'first send is not an edit');
  await as(U.foreman, () => q(`update inspection_items set note='ไม้' where id='e10'`));
  await as(U.foreman, () => q(`update inspection_items set note='ไม้แบบรั่ว' where id='e10'`));
  let e = await ev();
  ok(e.length === 1 && e[0].f === '' && e[0].t === 'ไม้แบบรั่ว' && e[0].n === 'note' && e[0].actor === U.foreman, 'typing folds into one event: from first to latest, with who');
  await as(U.foreman, () => q(`update inspection_items set res='bad', chk='ระยะหุ้ม 20 มม.' where id='e10'`));
  e = await ev();
  ok(e.length === 3 && e.some(x => x.n === 'res' && x.f === 'ok' && x.t === 'bad') && e.some(x => x.n === 'chk' && x.t === 'ระยะหุ้ม 20 มม.'), 'result and check text changes recorded');
  await as(U.foreman, () => q(`update inspection_items set res='ok' where id='e10'`));
  ok(!(await ev()).some(x => x.n === 'res'), 'changed back: no edit left');
  await as(U.pm, () => q(`update inspection_items set rres='bad' where id='e10'`)).catch(() => {});
  ok((await ev()).length === 2, 'recheck fields are not content edits');
  ok((await rows(U.foreman, `select 1 from item_events where item_id='e10' and kind='edited'`)).length === 2, 'members read the trail');
}
{ // 011: a hold-point request names the plan task it unlocks; pass → the task is free, with no plan edit
  const tk = (await one(U.pm, `insert into plan_tasks(project_id, name, dur, lvl, position) values ('p1','เทพื้นชั้น 5',2,0,3000) returning id`)).id;
  const wk = (await one(null, `select date_trunc('week', now())::date w`)).w;
  await as(U.pm, () => q(`insert into plan_commitments(task_id, week, user_id) values ($1, $2, $3)`, [tk, wk, U.foreman]));
  const rq = (await one(U.foreman, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at, hold, next_step, task_id) values ('p1','ตรวจเหล็กพื้นชั้น 5',$1,$2,true,'เทพื้นชั้น 5',$3) returning id`, [U.foreman2, tomorrow, tk])).id;
  ok((await one(U.foreman, `select answer_commitment($1, $2, 'promised') r`, [tk, wk])).r === 'held', 'open hold request holds its task');
  await as(U.foreman2, () => q(`select answer_inspection_request($1,'fail','ยังไม่ผ่าน')`, [rq]));
  ok((await one(U.foreman, `select answer_commitment($1, $2, 'promised') r`, [tk, wk])).r === 'held', 'failed: still held');
  const rq2 = (await one(U.foreman, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at, hold, task_id, replaces_request_id) values ('p1','ตรวจใหม่',$1,$2,true,$3,$4) returning id`, [U.foreman2, tomorrow, tk, rq])).id;
  await signedReport(U.foreman2, 'rep011', 'p1', rq2);
  await as(U.foreman2, () => q(`select answer_inspection_request($1,'pass','ผ่าน')`, [rq2]));
  ok((await one(U.foreman, `select answer_commitment($1, $2, 'promised') r`, [tk, wk])).r === 'ok', 're-request passed: the task is free by itself (the old fail no longer counts)');
  await as(U.pm, () => q(`delete from plan_tasks where id=$1`, [tk]));
  ok((await one(null, `select task_id from inspection_requests where id=$1`, [rq2])).task_id === null, 'deleting the task keeps the request');
}
{ // 012: task details in real columns; old devices' {"$d":..} in preds is copied across; schema number
  ok((await one(null, `select qc_schema() v`)).v >= 12, 'qc_schema() says 12 or later');
  const r = await one(U.pm, `insert into plan_tasks(project_id, name, dur, lvl, position, preds) values ('p1','ผูกเหล็ก',3,0,5000,'[{"id":"x1","type":"FS","lag":0},{"$d":{"cat":"เหล็กเสริม","resp":"ช่างสม","qty":"12","unit":"ตัน","note":"ระวังระยะหุ้ม","auto":"insp"}}]') returning id, cat, resp, qty, unit, note, auto_mode, preds`);
  ok(r.cat === 'เหล็กเสริม' && r.resp === 'ช่างสม' && Number(r.qty) === 12 && r.unit === 'ตัน' && r.note === 'ระวังระยะหุ้ม' && r.auto_mode === 'insp', 'old-style $d lands in the columns');
  ok(Array.isArray(r.preds) ? r.preds.length === 1 && r.preds[0].id === 'x1' : JSON.parse(r.preds).length === 1, 'preds keeps only predecessors');
  const r2 = await one(U.pm, `update plan_tasks set preds='[{"$d":{"qty":"ประมาณ 40","note":""}}]' where id=$1 returning qty, note`, [r.id]);
  ok(r2.qty === null && r2.note === 'ปริมาณ: ประมาณ 40', 'a quantity that is not a number is kept in the note');
  const r3 = await one(U.pm, `update plan_tasks set cat='คอนกรีต', preds='[]' where id=$1 returning cat`, [r.id]);
  ok(r3.cat === 'คอนกรีต', 'new devices write the columns directly');
  await as(U.pm, () => q(`delete from plan_tasks where id=$1`, [r.id]));
}
if ((await one(null, `select qc_schema() v`)).v >= 13) { // 013 (draft until approved): severity; only ins_critical may set critical
  console.log('\n[013 severity]');
  ok((await one(null, `select qc_schema() v`)).v >= 13, 'qc_schema() says 13 or later');
  // since 034 the QC role has ins_critical (PMs write no reports): taken away here to test the guard, then given back
  await q(`update roles set perms = array_remove(perms, 'ins_critical') where id='qc'`);
  ok((await one(U.foreman2, `select has_perm('p1','ins_critical') h`)).h === false && (await one(U.pm, `select has_perm('p1','ins_critical') h`)).h === true, 'ins_critical: PM yes, a role without it no');
  await as(U.foreman2, async () => {
    await q(`insert into inspections(id, project_id, docno) values ('i13f','p1','SEV-F')`);
    await q(`insert into inspection_items(id, inspection_id, res) values ('f13','i13f','fix')`);
  });
  const s1 = await one(U.foreman2, `update inspection_items set severity='major' where id='f13' returning severity`);
  ok(s1 && s1.severity === 'major', 'a plain foreman sets major on his own item');
  await fails(U.foreman2, `update inspection_items set severity='critical' where id='f13'`, [], 'a plain foreman cannot mark critical');
  await fails(U.foreman2, `insert into inspection_items(id, inspection_id, res, severity) values ('f14','i13f','bad','critical')`, [], 'nor add an item already critical');
  await fails(U.foreman2, `update inspection_items set severity='huge' where id='f13'`, [], 'unknown severity refused');
  await q(`update roles set perms = array_append(perms, 'ins_critical') where id='qc'`);
  await as(U.foreman, async () => {
    await q(`insert into inspections(id, project_id, docno) values ('i13','p1','SEV-1')`);
    await q(`insert into inspection_items(id, inspection_id, res, severity) values ('s13','i13','bad','critical')`);
  });
  ok((await one(null, `select severity from inspection_items where id='s13'`)).severity === 'critical', 'an inspector with ins_critical marks critical');
  const s2 = await one(U.foreman, `update inspection_items set note='ตรวจแล้ว' where id='s13' returning severity`);
  ok(s2 && s2.severity === 'critical', 'other edits keep the critical mark');
  ok((await one(null, `select severity from inspection_items where id='f13'`)).severity === 'major', 'refused changes left it as it was');
}
if ((await one(null, `select qc_schema() v`)).v >= 14) { // 014: critical → PMs at once; escalation digest
  console.log('\n[014 severity alerts]');
  await q(`insert into member_roles(project_id, user_id, role_id) values ('p1',$1,'pm') on conflict do nothing`, [U.viewer]);
  const before = (await one(null, `select count(*)::int n from notifications where kind='critical'`)).n;
  await as(U.foreman, () => q(`insert into inspection_items(id, inspection_id, res, severity, chk) values ('c14','i13','bad','critical','ค้ำยันทรุด')`));
  const crit = await rows(null, `select user_id, title from notifications where kind='critical' and item_id='c14'`);
  ok(crit.some(r => r.user_id === U.viewer && /วิกฤต/.test(r.title)), 'another PM is told at once');
  ok(crit.some(r => r.user_id === U.pm) && !crit.some(r => r.user_id === U.foreman), 'every PM, not the one who marked it');
  await as(U.foreman, () => q(`update inspection_items set note='ยังไม่แก้' where id='c14'`));
  ok((await one(null, `select count(*)::int n from notifications where kind='critical'`)).n === before + crit.length, 'other edits do not repeat the alert');
  await q(`update inspection_items set due_date = (now() at time zone 'Asia/Bangkok')::date - 5 where id='f13'`);
  const n = (await one(null, `select queue_escalations() n`)).n;
  const esc = await rows(null, `select user_id, body from notifications where kind='escalate'`);
  ok(n >= 1 && esc.some(r => r.user_id === U.viewer && /\[วิกฤต\] ค้ำยันทรุด/.test(r.body)), 'morning escalation lists critical + >3 days late for PMs');
  ok(esc.some(r => r.user_id === U.viewer && /กำหนด/.test(r.body)), 'late item listed with its due date');
}
if ((await one(null, `select qc_schema() v`)).v >= 15) { // 015: a member of a contractor firm sees only that firm's work
  console.log('\n[015 contractor scope]');
  await as(U.foreman2, async () => {
    await q(`insert into inspections(id, project_id, docno) values ('i15','p1','CT-1')`);
    await q(`insert into inspection_items(id, inspection_id, ord, chk, res) values ('k1','i15',0,'งานผนังบริษัท ก','fix'),('k2','i15',1,'งานไฟบริษัท ข','fix'),('k3','i15',2,'ยังไม่มอบ','fix')`);
  });
  const before = (await rows(U.headman, `select id from inspection_items where inspection_id='i15'`)).length;
  ok(before === 3, 'without a firm the member sees every item (as before)');
  await fails(U.foreman2, `select set_member_contractor('p1',$1,'บริษัท ก')`, [U.headman], 'only mem_manage may set a firm');
  const cid = (await one(U.pm, `select set_member_contractor('p1',$1,'บริษัท ก') c`, [U.headman])).c;
  ok(!!cid, 'PM puts the member in firm “บริษัท ก”');
  await q(`update inspection_items set assignee_id=$1 where id='k1'`, [U.headman]);
  await q(`update inspection_items set assignee_id=$1 where id='k2'`, [U.foreman]);
  ok((await one(null, `select contractor_id c from inspection_items where id='k1'`)).c === cid, 'assigning stamps the assignee’s firm');
  const seen = (await rows(U.headman, `select id from inspection_items where inspection_id='i15' order by id`)).map(r => r.id);
  ok(seen.length === 1 && seen[0] === 'k1', 'scoped member sees only his firm’s item: ' + seen.join(','));
  ok((await rows(U.headman, `select id from inspections where id='i15'`)).length === 1, '…and the report it is in');
  ok((await rows(U.headman, `select id from inspections where id='i1'`)).length === 0 || (await rows(U.headman, `select id from inspection_items where inspection_id='i1' and contractor_id is distinct from $1 and assignee_id is distinct from $2`, [cid, U.headman])).length === 0, 'other reports’ items stay hidden');
  ok((await rows(U.foreman, `select id from inspection_items where inspection_id='i15'`)).length === 3, 'members without a firm still see everything');
  ok((await rows(U.headman, `select id from item_events where item_id='k2'`)).length === 0, 'history of hidden items hidden too');
  await as(U.pm, () => q(`select set_member_contractor('p1',$1,'')`, [U.headman]));
  ok((await rows(U.headman, `select id from inspection_items where inspection_id='i15'`)).length === 3, 'clearing the firm restores the full view');
}
if ((await one(null, `select qc_schema() v`)).v >= 16) { // 016: daily progress snapshots; announcement read / acknowledge
  console.log('\n[016 progress snapshots + acknowledgements]');
  await q(`insert into projects(id, name) values ('p16','ทดสอบ 016') on conflict do nothing`).catch(e => console.log('p16', e.message));
  await q(`insert into plan_tasks(id, project_id, name, dur, lvl, position, pct, weight) values ('g1','p16','หมวด A',0,0,1,0,0),('g2','p16','งาน 1',3,1,2,0,100),('g3','p16','งาน 2',3,1,3,0,300)`).catch(e => console.log('g', e.message));
  const pj = (await one(null, `select project_id from plan_tasks where id='g2'`) || {}).project_id;
  if (pj) {
    await q(`update plan_tasks set pct=100 where id='g2'`); await q(`update plan_tasks set pct=50 where id='g3'`);
    const s = await one(null, `select pct, tasks from plan_progress_daily where project_id=$1`, [pj]);
    ok(s && Number(s.pct) === 62.5 && s.tasks === 2, 'today’s row is weighted by value and skips the summary: ' + (s && s.pct));
    ok((await rows(U.outsider, `select * from plan_progress_daily where project_id=$1`, [pj])).length === 0, 'outsiders cannot read progress');
    ok((await one(null, `select snapshot_all_progress() n`)).n >= 1, 'nightly job runs');
    await fails(U.pm, `insert into plan_progress_daily(project_id, day, pct) values ($1, current_date - 1, 99)`, [pj], 'nobody writes history by hand');
  } else ok(false, 'plan fixture for 016 not created');
  const ann = (await one(U.pm, `insert into channels(project_id, name, kind) values ('p1','ประกาศ 016','announce') returning id`)).id;
  const m = (await one(U.pm, `insert into messages(client_id, project_id, channel_id, body) values ('ann16','p1',$1,'เปลี่ยนแบบชั้น 5') returning id`, [ann])).id;
  await as(U.foreman, () => q(`insert into channel_reads(channel_id, last_read) values ($1, now() + interval '1 second') on conflict (user_id, channel_id) do update set last_read = excluded.last_read`, [ann]));
  await as(U.headman, () => q(`insert into message_acks(message_id) values ($1)`, [m]));
  await fails(U.headman, `insert into message_acks(message_id, user_id) values ($1, $2)`, [m, U.foreman], 'cannot acknowledge for someone else');
  await fails(U.outsider, `insert into message_acks(message_id) values ($1)`, [m], 'outsiders cannot acknowledge');
  const st = await rows(U.pm, `select user_id, read_at, ack_at from announce_status($1)`, [m]);
  ok(st.some(r => r.user_id === U.foreman && r.read_at && !r.ack_at), 'status: foreman read, not acknowledged');
  ok(st.some(r => r.user_id === U.headman && r.ack_at), 'status: headman acknowledged');
  ok((await rows(U.outsider, `select * from announce_status($1)`, [m])).length === 0, 'outsiders see no status');
}
if ((await one(null, `select qc_schema() v`)).v >= 17) { // 017: invite links; signing without an account
  console.log('\n[017 invites + remote signing]');
  const anon = async (sql, p) => { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`); try { return (await q(sql, p)).rows; } finally { await db.exec('reset role;'); } };
  const anonFails = async (sql, p, msg) => { let e = null; try { await anon(sql, p); } catch (x) { e = x; } ok(!!e, msg + (e ? ' → ' + e.message.split('\n')[0] : ' (did NOT fail)')); };
  const tok = (await one(U.pm, `select create_invite('p1','foreman') t`)).t;
  ok(/^[0-9a-f]{64}$/.test(tok), 'PM creates an invite link (64 hex)');
  await fails(U.pm, `select create_invite('p1','pm')`, [], 'an invite never makes a PM');
  await fails(U.foreman2, `select create_invite('p1','foreman')`, [], 'members without mem_manage or a firm cannot invite');
  const info = await anon(`select * from invite_info($1)`, [tok]);
  ok(info.length === 1 && info[0].valid === true && info[0].role === 'foreman' && !!info[0].project, 'invite page info readable without signing in');
  await anonFails(`select * from project_invites`, [], 'the invite table itself is not readable anonymously');
  const nu = '00000000-0000-0000-0000-0000000000b7';
  await q(`insert into auth.users(id, email) values ($1,'crew@x.com')`, [nu]);
  ok((await one(nu, `select accept_invite($1) p`, [tok])).p === 'p1', 'signed-in person accepts → member of the project');
  ok((await one(null, `select role from project_members where project_id='p1' and user_id=$1`, [nu])).role === 'foreman', '…with the invite’s role');
  const cid = (await one(U.pm, `select set_member_contractor('p1',$1,'บริษัท ข') c`, [U.headman])).c;
  const ct = (await one(U.headman, `select create_invite('p1','viewer') t`)).t;
  const ci = await one(null, `select base_role, contractor_id from project_invites where token=$1`, [ct]);
  ok(ci.base_role === 'headman' && ci.contractor_id === cid, 'a contractor invites own crew: role headman, own firm (whatever they asked)');
  const nu2 = '00000000-0000-0000-0000-0000000000b8';
  await q(`insert into auth.users(id, email) values ($1,'crew2@x.com')`, [nu2]);
  await one(nu2, `select accept_invite($1)`, [ct]);
  ok((await one(null, `select contractor_id from project_members where user_id=$1 and project_id='p1'`, [nu2])).contractor_id === cid, 'crew joins scoped to the firm');
  await as(U.pm, () => q(`update project_invites set revoked_at=now() where token=$1`, [tok]));
  await fails('00000000-0000-0000-0000-0000000000a1', `select accept_invite($1)`, [tok], 'revoked invite refused');
  await as(U.pm, () => q(`select set_member_contractor('p1',$1,'')`, [U.headman]));
  // remote signing
  await fails(U.foreman, `insert into sign_requests(project_id, doc_id, signer_role) values ('p1','i13f','supervisor')`, [], 'only the report owner asks for a signature');
  const st = (await one(U.foreman2, `insert into sign_requests(project_id, doc_id, signer_role, signer_hint, summary) values ('p1','i13f','supervisor','ผู้ควบคุมงาน','{"docno":"SEV-F","items":1}') returning token`)).token;
  const si = await anon(`select * from sign_request_info($1)`, [st]);
  ok(si.length === 1 && si[0].valid && si[0].summary.docno === 'SEV-F', 'signer sees the summary without an account');
  await anonFails(`select submit_signature($1,'นาย ก','javascript:alert(1)')`, [st], 'only PNG signatures accepted');
  await anonFails(`select submit_signature($1,'','data:image/png;base64,AAAA')`, [st], 'name required');
  ok((await anon(`select submit_signature($1,'นาย ก ผู้คุม','data:image/png;base64,iVBORw0KGgo=') r`, [st]))[0].r === true, 'signs once');
  await anonFails(`select submit_signature($1,'คนอื่น','data:image/png;base64,iVBORw0KGgo=')`, [st], 'the link cannot sign twice');
  const got = await one(U.foreman2, `select signer_name_snap, sig_img from inspection_signatures where inspection_id='i13f' and role='supervisor'`);
  ok(got && got.signer_name_snap === 'นาย ก ผู้คุม' && /^data:image\/png/.test(got.sig_img), 'the owner receives the signature');
  ok((await rows(U.outsider, `select token from sign_requests`)).length === 0, 'others cannot read sign requests');
  await anonFails(`select * from sign_requests`, [], 'nor anonymously');
}
if ((await one(null, `select qc_schema() v`)).v >= 18) { // 018: originals behind marked-up photos follow the item's visibility
  console.log('\n[018 markup originals]');
  await as(U.foreman2, async () => {
    await q(`insert into inspections(id, project_id, docno, extra) values ('i18','p1','MK-1', $1)`, [JSON.stringify({ mk: { m1: { 'p1/x/shown.jpg': { o: 'p1/x/orig.jpg', s: [{ t: 'rect' }] } } } })]);
    await q(`insert into inspection_items(id, inspection_id, res, before) values ('m1','i18','fix', array['p1/x/shown.jpg'])`);
  });
  ok((await one(U.foreman, `select photo_visible('p1/x/orig.jpg') v`)).v === true, 'a teammate sees the original behind a marked photo');
  ok((await one(U.outsider, `select photo_visible('p1/x/orig.jpg') v`)).v === false, 'an outsider does not');
  ok((await one(U.foreman, `select photo_visible('p1/x/other.jpg') v`)).v === false, 'unrelated paths stay hidden');
  const cid = (await one(U.pm, `select set_member_contractor('p1',$1,'บริษัท ค') c`, [U.headman])).c;
  ok((await one(U.headman, `select photo_visible('p1/x/orig.jpg') v`)).v === false, 'a contractor scoped to another firm does not see it (015 rule)');
  await q(`update inspection_items set assignee_id=$1 where id='m1'`, [U.headman]);
  ok((await one(U.headman, `select photo_visible('p1/x/orig.jpg') v`)).v === true, '…until the item is assigned to them');
  await as(U.pm, () => q(`select set_member_contractor('p1',$1,'')`, [U.headman]));
}
if ((await one(null, `select qc_schema() v`)).v >= 19) { // 019: submittals and RFIs
  console.log('\n[019 submittals + RFI]');
  const crew2 = '00000000-0000-0000-0000-0000000000b8';   // joined in 017 as a plain headman (no sm_submit)
  // the [roles] block above overwrote the sub role's perms by hand; put back what 019 grants it
  await q(`update roles set perms = perms || array['sm_submit','rfi_ask'] where id='sub' and not ('sm_submit' = any(perms))`);
  const notes = (kind, ref) => rows(null, `select user_id, title, body from notifications where kind=$1 and item_id=$2`, [kind, ref]);
  ok((await one(U.headman, `select has_perm('p1','sm_submit') a, has_perm('p1','sm_review') b`)).a === true, 'subcontractor role may submit');
  const sm = await one(U.headman, `insert into submittals(project_id, title, category, spec_ref, attachments, status, decided_by) values ('p1','เหล็กเสริม SD40 ยี่ห้อ ก','material','หมวด 03200', array['${U.headman}/sm/mill-cert.pdf'],'approved',$1) returning id, doc_no, status, decided_by`, [U.pm]);
  ok(sm.status === 'draft' && sm.decided_by === null && sm.doc_no === 'SUB-0001', 'new submittal is a numbered draft (cannot be created approved): ' + sm.doc_no);
  await fails(crew2, `insert into submittals(project_id, title) values ('p1','x')`, [], 'a member without sm_submit cannot submit');
  await fails(U.outsider, `insert into submittals(project_id, title) values ('p1','x')`, [], 'outsider cannot submit');
  ok((await rows(U.headman, `update submittals set title='เหล็กเสริม SD40 ยี่ห้อ ก (แก้)' where id=$1 returning id`, [sm.id])).length === 1, 'submitter edits the draft');
  await fails(U.headman, `update submittals set status='approved' where id=$1`, [sm.id], 'status cannot be written directly');
  ok((await one(U.headman, `select submittal_act($1,'submit') s`, [sm.id])).s === 'submitted', 'submitter submits');
  const n1 = await notes('submittal', sm.id);
  ok(n1.some(r => r.user_id === U.pm) && !n1.some(r => r.user_id === U.headman), 'reviewers (sm_review) are told; not the submitter');
  ok((await rows(U.headman, `update submittals set title='x' where id=$1 returning id`, [sm.id])).length === 0, 'no direct edits once submitted');
  await fails(U.foreman, `select submittal_act($1,'approve')`, [sm.id], 'QC without sm_review cannot approve');
  await fails(U.headman, `select submittal_act($1,'approve')`, [sm.id], 'submitter cannot approve');
  await fails(U.pm, `select submittal_act($1,'revise')`, [sm.id], 'revise needs a comment');
  ok((await one(U.pm, `select submittal_act($1,'revise','ขอ mill cert ล็อตจริง') s`, [sm.id])).s === 'revise_resubmit', 'PM: revise & resubmit');
  ok((await notes('submittal_decision', sm.id)).some(r => r.user_id === U.headman && /แก้ไขแล้วส่งใหม่/.test(r.title)), 'submitter is told the decision');
  const re = await one(U.headman, `select submittal_act($1,'resubmit','แนบใบรับรองล็อตจริง', array['${U.headman}/sm/mill-cert-r1.pdf']) s`, [sm.id]);
  const s1 = await one(null, `select rev, status, attachments from submittals where id=$1`, [sm.id]);
  ok(re.s === 'submitted' && s1.rev === 1 && s1.attachments[0].endsWith('r1.pdf'), 'resubmit → rev.1 with new files');
  ok((await one(U.viewer, `select submittal_act($1,'approve_noted','ใช้ได้ ตรวจ tag ทุกมัด') s`, [sm.id])).s === 'approved_as_noted', 'another reviewer approves with conditions');
  await fails(U.pm, `select submittal_act($1,'reject','x')`, [sm.id], 'a decided submittal cannot be decided again');
  const ev = await rows(U.foreman, `select action, rev, from_status, to_status from doc_events where doc_type='submittal' and doc_id=$1 order by id`, [sm.id]);
  ok(ev.map(e => e.action).join(',') === 'created,submit,revise,resubmit,approve_noted' && ev[3].rev === 1, 'history: ' + ev.map(e => e.action).join(','));
  ok((await rows(U.outsider, `select * from doc_events where doc_id=$1`, [sm.id])).length === 0, 'outsiders see no history');
  ok((await one(U.foreman, `select photo_visible($1) v`, [`${U.headman}/sm/mill-cert.pdf`])).v === true, 'members open the first revision’s file (kept in the history)');
  ok((await one(U.outsider, `select photo_visible($1) v`, [`${U.headman}/sm/mill-cert-r1.pdf`])).v === false, 'outsiders cannot');
  const own = (await one(U.pm, `insert into submittals(project_id, title, status) values ('p1','แบบ shop drawing บันได','submitted') returning id`)).id;
  await fails(U.pm, `select submittal_act($1,'approve')`, [own], 'a reviewer cannot approve their own submittal');
  ok((await one(U.viewer, `select submittal_act($1,'approve') s`, [own])).s === 'approved', 'another reviewer can');
  await fails(U.pm, `select next_doc_no('p1','SUB')`, [], 'numbers cannot be taken by hand');
  // contractor scope
  const cid = (await one(U.pm, `select set_member_contractor('p1',$1,'บริษัท ง') c`, [U.headman])).c;
  const sm2 = await one(U.headman, `insert into submittals(project_id, title, contractor_id) values ('p1','สีกันสนิม',null) returning contractor_id`);
  ok(sm2.contractor_id === cid, 'a scoped member submits as their firm');
  const seen = (await rows(U.headman, `select id from submittals`)).map(r => r.id);
  ok(!seen.includes(own) && seen.length === 2, 'scoped member sees only their firm’s and their own submittals, not the PM’s');
  ok((await rows(U.foreman, `select id from submittals`)).length === 3, 'members without a firm see all');
  await as(U.pm, () => q(`select set_member_contractor('p1',$1,'')`, [U.headman]));

  // RFI
  await fails(U.foreman, `insert into rfis(project_id, subject, question, item_id) values ('p1','x','y','nope')`, [], 'RFI must link a real item');
  const rf = await one(U.foreman, `insert into rfis(project_id, subject, question, sheet, pin, item_id, status, answer) values ('p1','ระยะหุ้มคาน B2','แบบ S-201 ระบุ 25 มม. แต่รายการประกอบแบบ 40 มม.','S-201','S-201@0.42,0.61','a','closed','hack') returning id, doc_no, status, answer`);
  ok(rf.status === 'open' && rf.answer === '' && rf.doc_no === 'RFI-0001', 'new RFI is open, numbered, answer not pre-filled');
  ok((await notes('rfi', rf.id)).some(r => r.user_id === U.pm), 'rfi_answer holders are told');
  await fails(U.headman, `select rfi_act($1,'assign',null,null,$2)`, [rf.id, U.foreman2], 'a subcontractor cannot route RFIs');
  ok((await one(U.pm, `select rfi_act($1,'assign','',null,$2, current_date + 3) s`, [rf.id, U.foreman2])).s === 'assigned', 'PM assigns an answerer with a due date');
  ok((await notes('rfi', rf.id)).some(r => r.user_id === U.foreman2 && /ขอให้ตอบ/.test(r.title)), 'answerer is told');
  await fails(U.foreman, `select rfi_act($1,'answer','ใช้ 40')`, [rf.id], 'the asker cannot answer it');
  await fails(U.foreman2, `select rfi_act($1,'answer','')`, [rf.id], 'an answer is required');
  ok((await one(U.foreman2, `select rfi_act($1,'answer','ใช้ 40 มม. ตามรายการประกอบแบบ', null, null, null, false, true) s`, [rf.id])).s === 'answered', 'assignee answers (time impact)');
  ok((await notes('rfi_answer', rf.id)).some(r => r.user_id === U.foreman && /เวลา/.test(r.body)), 'asker is told, impact shown');
  ok((await one(U.foreman, `select rfi_act($1,'reopen','ต้องเปลี่ยนเหล็กปลอกด้วยไหม') s`, [rf.id])).s === 'assigned', 'asker asks again → back to the answerer');
  await as(U.foreman2, () => q(`select rfi_act($1,'answer','ไม่ต้องเปลี่ยน')`, [rf.id]));
  ok((await one(U.foreman, `select rfi_act($1,'close') s`, [rf.id])).s === 'closed', 'asker closes');
  await fails(U.foreman, `select rfi_act($1,'cancel')`, [rf.id], 'a closed RFI cannot be cancelled');
  ok((await rows(U.outsider, `select id from rfis`)).length === 0, 'outsider sees no RFIs');
  ok((await rows(U.headman, `select id from rfis`)).length === 1, 'members see RFIs');
}
if ((await one(null, `select qc_schema() v`)).v >= 20) { // 020: variation orders and payment claims
  console.log('\n[020 variations + payment claims]');
  await q(`update roles set perms = perms || array['vo_request'] where id='sub' and not ('vo_request' = any(perms))`);   // see 019 note
  const notes = (kind, ref) => rows(null, `select user_id, title, body from notifications where kind=$1 and item_id=$2`, [kind, ref]);
  const tk = (await one(U.pm, `insert into plan_tasks(project_id, name, dur, position, weight) values ('p1','งานรั้วเพิ่ม',5,9000,0) returning id`)).id;
  await fails(U.headman, `insert into variations(project_id, title, task_ids) values ('p1','x', array['g2'])`, [], 'plan tasks of another project refused');
  const vo = await one(U.headman, `insert into variations(project_id, title, reason, task_ids, status, amount) values ('p1','ขยายรั้วด้านทิศเหนือ 12 ม.','owner_request',array[$1],'approved',99) returning id, doc_no, status, amount`, [tk]);
  ok(vo.status === 'requested' && vo.amount === null && vo.doc_no === 'VO-0001', 'new VO is requested, not pre-priced: ' + vo.doc_no);
  ok((await notes('vo', vo.id)).some(r => r.user_id === U.pm), 'vo_price holders are told');
  await fails(U.pm, `select vo_act($1,'approve')`, [vo.id], 'cannot approve before it is priced');
  await fails(U.foreman, `select vo_act($1,'price','',1000,2)`, [vo.id], 'QC (no vo_price, not requester) cannot price');
  ok((await one(U.headman, `select vo_act($1,'price','ราคาตาม BOQ',48500,3) s`, [vo.id])).s === 'priced', 'requester prices it');
  ok((await notes('vo', vo.id)).some(r => r.user_id === U.viewer && /48,500/.test(r.body)), 'approvers are told the price');
  await fails(U.headman, `select vo_act($1,'approve')`, [vo.id], 'requester cannot approve');
  await fails(U.foreman, `select vo_act($1,'approve')`, [vo.id], 'QC cannot approve');
  await fails(U.pm, `select vo_act($1,'reject')`, [vo.id], 'reject needs a reason');
  ok((await one(U.pm, `select vo_act($1,'approve','ตกลง') s`, [vo.id])).s === 'approved', 'PM (vo_approve) approves');
  ok((await notes('vo_decision', vo.id)).some(r => r.user_id === U.headman), 'requester is told');
  const vh = await rows(U.foreman, `select action, data from doc_events where doc_type='vo' and doc_id=$1 order by id`, [vo.id]);
  ok(vh.map(e => e.action).join(',') === 'created,price,approve' && Number(vh[1].data.amount) === 48500, 'VO history with the price');
  ok((await rows(U.outsider, `select id from variations`)).length === 0, 'outsiders see no VOs');
  const own = (await one(U.pm, `insert into variations(project_id, title) values ('p1','ลดงานฝ้า') returning id`)).id;
  await as(U.pm, () => q(`select vo_act($1,'price','',-12000,0)`, [own]));
  await fails(U.pm, `select vo_act($1,'approve')`, [own], 'nobody approves their own VO');
  ok((await one(U.viewer, `select vo_act($1,'approve') s`, [own])).s === 'approved', 'an omission (−) approved by another approver');
  // claims, on project p16 (summary g1 + g2 value 100 at 100% + g3 value 300 at 50%)
  await q(`insert into project_members(project_id, user_id, role) values ('p16',$1,'pm'),('p16',$2,'viewer'),('p16',$3,'foreman') on conflict do nothing`, [U.pm, U.foreman2, U.foreman]);
  await q(`insert into member_roles(project_id, user_id, role_id) values ('p16',$1,'owner_rep') on conflict do nothing`, [U.foreman2]);
  await q(`insert into plan_tasks(id, project_id, name, dur, position, weight, pct) values ('pcal_p16','p16','ปฏิทิน',0,-1,999,100) on conflict do nothing`);
  await fails(U.foreman, `select claim_snapshot('p16', current_date)`, [], 'without pay_claim no claim');
  const c1 = (await one(U.pm, `select claim_snapshot('p16', current_date - 30) c`)).c;
  const l1 = await rows(U.pm, `select task_id, amount from pay_claim_lines where claim_id=$1 order by position`, [c1]);
  const k1 = await one(U.pm, `select claim_no, gross, previous, status from pay_claims where id=$1`, [c1]);
  ok(l1.map(l => l.task_id).join(',') === 'g2,g3' && Number(l1[0].amount) === 100 && Number(l1[1].amount) === 150, 'lines = value × % for work tasks only (no summary, no pcal row)');
  ok(k1.claim_no === 1 && Number(k1.gross) === 250 && Number(k1.previous) === 0 && k1.status === 'draft', 'งวด 1 draft: gross 250');
  ok((await one(U.pm, `select claim_snapshot('p16', current_date - 29) c`)).c === c1, 'snapshot again refreshes the same draft');
  ok((await rows(U.foreman, `select id from pay_claims`)).length === 0, 'members without claim permissions do not see claims');
  await as(U.pm, () => q(`update pay_claim_lines set pct=40 where claim_id=$1 and task_id='g3'`, [c1]));
  ok(Number((await one(U.pm, `select gross from pay_claims where id=$1`, [c1])).gross) === 220, 'adjusting a line % in the draft recalculates the total');
  ok((await one(U.pm, `select claim_act($1,'submit') s`, [c1])).s === 'submitted', 'PM submits');
  ok((await rows(U.pm, `update pay_claim_lines set pct=100 where claim_id=$1 returning task_id`, [c1])).length === 0, 'submitted lines are frozen');
  ok((await notes('claim', c1)).some(r => r.user_id === U.foreman2), 'certifier (owner_rep) is told');
  await fails(U.pm, `select claim_snapshot('p16', current_date)`, [], 'no new claim while one waits for certification');
  await fails(U.pm, `select claim_act($1,'certify')`, [c1], 'PM cannot certify');
  ok((await one(U.foreman2, `select claim_act($1,'certify','หักงานไม่เรียบร้อย',200) s`, [c1])).s === 'certified', 'owner rep certifies a different amount');
  await q(`update plan_tasks set pct=100 where id='g3'`);
  await fails(U.pm, `select claim_snapshot('p16', current_date - 40)`, [], 'a period must end after the last certified one');
  const c2 = (await one(U.pm, `select claim_snapshot('p16', current_date) c`)).c;
  const k2 = await one(U.pm, `select claim_no, gross, previous from pay_claims where id=$1`, [c2]);
  const g3 = await one(U.pm, `select pct, prev_pct from pay_claim_lines where claim_id=$1 and task_id='g3'`, [c2]);
  ok(k2.claim_no === 2 && Number(k2.gross) === 400 && Number(k2.previous) === 200, 'งวด 2: gross 400, previous = certified 200 → this period 200');
  ok(Number(g3.pct) === 100 && Number(g3.prev_pct) === 40, 'line keeps the % of the last certified claim');
  await as(U.pm, () => q(`select claim_act($1,'submit')`, [c2]));
  await fails(U.foreman2, `select claim_act($1,'return')`, [c2], 'returning needs a reason');
  ok((await one(U.foreman2, `select claim_act($1,'return','แนบรูปถ่ายงาน') s`, [c2])).s === 'draft', 'certifier returns it to draft');
  ok((await notes('claim_decision', c2)).some(r => r.user_id === U.pm && /ส่งคืน/.test(r.title)), 'PM is told it came back');
}
if ((await one(null, `select qc_schema() v`)).v >= 21) { // 021: meeting minutes and delay events
  console.log('\n[021 meetings + delays]');
  const crew2 = '00000000-0000-0000-0000-0000000000b8';
  const m1 = (await one(U.pm, `insert into meetings(project_id, held_at, place, attendees, status) values ('p1', now() - interval '7 days', 'สำนักงานสนาม', '[{"name":"PM"},{"name":"ผู้แทนเจ้าของ","org":"เจ้าของงาน"}]', 'issued') returning id, meeting_no, status`));
  ok(m1.meeting_no === 1 && m1.status === 'draft', 'meeting ครั้งที่ 1, starts as draft');
  await fails(U.headman, `insert into meetings(project_id, held_at) values ('p1', now())`, [], 'without mt_manage no minutes');
  await as(U.pm, () => q(`insert into meeting_items(meeting_id, ord, kind, body) values ($1,1,'agenda','ความคืบหน้างานโครงสร้าง'),($1,2,'decision','เทพื้นชั้น 5 วันศุกร์')`, [m1.id]));
  const a1 = (await one(U.pm, `insert into meeting_items(meeting_id, ord, kind, body, owner_id, due_date, status) values ($1,3,'action','ส่ง shop drawing บันได',$2,current_date+3,'done') returning id, status, project_id`, [m1.id, U.foreman]));
  const a2 = (await one(U.pm, `insert into meeting_items(meeting_id, ord, kind, body, owner_id) values ($1,4,'action','เก็บเศษวัสดุชั้น 4',$2) returning id`, [m1.id, U.headman])).id;
  ok(a1.status === 'open' && a1.project_id === 'p1', 'new action is open (cannot be created done)');
  await fails(U.headman, `insert into meeting_items(meeting_id, body) values ($1,'x')`, [m1.id], 'non-managers cannot add items');
  await fails(U.pm, `insert into meeting_items(meeting_id, body, owner_id) values ($1,'x',$2)`, [m1.id, U.outsider], 'an action owner must be a member');
  ok((await one(U.pm, `select meeting_issue($1) s`, [m1.id])).s === 'issued', 'PM issues the minutes');
  const mn = await rows(null, `select user_id, body from notifications where kind='meeting_action' and item_id=$1`, [m1.id]);
  ok(mn.some(r => r.user_id === U.foreman && /shop drawing/.test(r.body)) && mn.some(r => r.user_id === U.headman), 'each action owner is told their actions');
  ok((await rows(U.pm, `update meeting_items set body='แก้' where id=$1 returning id`, [a1.id])).length === 0, 'issued minutes are frozen');
  await fails(crew2, `select action_update($1,'done')`, [a2], 'someone else cannot tick another’s action');
  ok((await one(U.headman, `select action_update($1,'done','เก็บแล้ว') s`, [a2])).s === 'done', 'the owner ticks their action done');
  const m2 = (await one(U.pm, `insert into meetings(project_id, held_at) values ('p1', now()) returning id, meeting_no`));
  const carried = await rows(U.foreman, `select id, body, origin_id, carried_from, status from meeting_items where meeting_id=$1`, [m2.id]);
  ok(m2.meeting_no === 2 && carried.length === 1 && carried[0].origin_id === a1.id && carried[0].status === 'open', 'ครั้งที่ 2 starts with the open action carried forward (done ones stay behind)');
  ok((await one(null, `select status from meeting_items where id=$1`, [a1.id])).status === 'carried', 'the old row is marked carried');
  await fails(U.foreman, `select action_update($1,'done')`, [a1.id], 'a carried row is updated in the newer meeting');
  ok((await one(U.foreman, `select action_update($1,'done') s`, [carried[0].id])).s === 'done', '…where the owner ticks it');
  ok((await one(U.pm, `select meeting_carry_forward($1) n`, [m2.id])).n === 0, 'carrying again adds nothing');
  ok((await one(U.pm, `insert into meetings(project_id, series, held_at) values ('p1','safety', now()) returning meeting_no`)).meeting_no === 1, 'another series numbers from 1');
  ok((await rows(U.outsider, `select id from meetings`)).length === 0 && (await rows(U.outsider, `select id from meeting_items`)).length === 0, 'outsiders see no minutes');
  // delays
  const tk = (await one(U.pm, `select id from plan_tasks where project_id='p1' and name='งานรั้วเพิ่ม'`)).id;
  await fails(U.headman, `insert into delay_events(project_id, cause, title, started_on) values ('p1','rain','ฝนตก', current_date)`, [], 'without dl_record no delay record');
  await fails(U.foreman, `insert into delay_events(project_id, cause, title, started_on) values ('p1','meteor','x', current_date)`, [], 'unknown cause refused');
  const d1 = await one(U.foreman, `insert into delay_events(project_id, cause, title, started_on, ended_on, days, task_ids, status, granted_days) values ('p1','rain','ฝนตกหนักเทคอนกรีตไม่ได้', current_date - 3, current_date - 2, 2, array[$1], 'granted', 9) returning id, doc_no, status, granted_days`, [tk]);
  ok(d1.status === 'recorded' && d1.granted_days === null && d1.doc_no === 'DLY-0001', 'delay recorded (cannot be created granted)');
  ok((await one(U.foreman, `select delay_act($1,'claim','ขอขยายเวลา 2 วัน') s`, [d1.id])).s === 'claimed', 'claimed for extension of time');
  ok((await rows(null, `select user_id from notifications where kind='delay' and item_id=$1`, [d1.id])).some(r => r.user_id === U.pm), 'approvers told');
  ok((await rows(U.foreman, `update delay_events set days=10 where id=$1 returning id`, [d1.id])).length === 0, 'claimed records are frozen');
  await fails(U.foreman, `select delay_act($1,'grant')`, [d1.id], 'the recorder cannot grant');
  ok((await one(U.pm, `select delay_act($1,'grant','อนุมัติ 1.5 วัน',1.5) s`, [d1.id])).s === 'granted', 'PM grants 1.5 days');
  const d2 = (await one(U.pm, `insert into delay_events(project_id, cause, title, started_on, days) values ('p1','material','เหล็กส่งช้า', current_date - 1, 1) returning id`)).id;
  await as(U.pm, () => q(`select delay_act($1,'claim')`, [d2]));
  await fails(U.pm, `select delay_act($1,'grant')`, [d2], 'nobody grants their own record');
  ok((await one(U.viewer, `select delay_act($1,'reject','ผู้รับเหมาสั่งของช้าเอง') s`, [d2])).s === 'rejected', 'another approver rejects with a reason');
  const sum = await rows(U.pm, `select cause, days, granted from delay_summary('p1') order by cause`);
  ok(sum.length === 2 && Number(sum.find(r => r.cause === 'rain').granted) === 1.5, 'summary by cause for the EOT report');
  const cid = (await one(U.pm, `select set_member_contractor('p1',$1,'บริษัท จ') c`, [U.headman])).c;
  ok((await rows(U.headman, `select id from delay_events`)).length === 0, 'firm-scoped members do not see the EOT file');
  await as(U.pm, () => q(`select set_member_contractor('p1',$1,'')`, [U.headman]));
}
if ((await one(null, `select qc_schema() v`)).v >= 22) { // 022: pour permits, cylinder tests, daily logs
  console.log('\n[022 concrete + daily logs]');
  const notes = (kind, ref) => rows(null, `select user_id, title, body from notifications where kind=$1 and item_id=$2`, [kind, ref]);
  const tk = (await one(U.pm, `insert into plan_tasks(project_id, name, dur, position) values ('p1','เทพื้นชั้น 6',1,9100) returning id`)).id;
  const rq = (await one(U.foreman, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at, hold, task_id) values ('p1','ตรวจเหล็กพื้นชั้น 6',$1, now() + interval '1 day', true, $2) returning id`, [U.foreman2, tk])).id;
  await fails(U.headman, `insert into pour_permits(project_id, location, planned_at, fc) values ('p1','x', now(), 240)`, [], 'without cc_pour no pour request');
  const pp = await one(U.foreman, `insert into pour_permits(project_id, location, element, task_id, request_id, planned_at, volume_m3, fc, fc_unit, status) values ('p1','พื้นชั้น 6 โซน A','slab',$1,$2, now() + interval '2 days', 45, 280, 'ksc', 'approved') returning id, doc_no, status`, [tk, rq]);
  ok(pp.status === 'requested' && pp.doc_no === 'POUR-0001', 'pour request numbered, cannot be created approved');
  ok((await notes('pour', pp.id)).some(r => r.user_id === U.pm && /45/.test(r.body)), 'approvers (cc_approve) are told');
  await fails(U.foreman, `select pour_act($1,'approve')`, [pp.id], 'QC/foreman without cc_approve cannot approve');
  await fails(U.pm, `select pour_act($1,'approve')`, [pp.id], 'not before the hold-point inspection passes');
  await signedReport(U.foreman2, 'rep022', 'p1', rq);
  await as(U.foreman2, () => q(`select answer_inspection_request($1,'pass','เหล็กถูกต้อง')`, [rq]));
  ok((await one(U.pm, `select pour_act($1,'approve','เทได้') s`, [pp.id])).s === 'approved', 'after it passes the PM approves');
  ok((await notes('pour_decision', pp.id)).some(r => r.user_id === U.foreman), 'requester is told');
  await fails(U.headman, `select cast_cylinders($1, current_date)`, [pp.id], 'without cc_test no specimen sets');
  const today = (await one(null, `select (now() at time zone 'Asia/Bangkok')::date::text d`)).d;
  ok((await one(U.foreman, `select cast_cylinders($1, ($2::date - 6), 'รถ 1-3') n`, [pp.id, today])).n === 2, 'cast: 7- and 28-day sets made');
  const sets = await rows(U.foreman, `select id, age_days, due_on::text due, target from concrete_samples where permit_id=$1 order by age_days`, [pp.id]);
  ok(Number(sets[0].target) === 182 && Number(sets[1].target) === 280, "targets: 0.65·fc' at 7 days, fc' at 28 days");
  const n1 = (await one(null, `select queue_cylinder_reminders() n`)).n;
  const cd = await rows(null, `select user_id, body from notifications where kind='cylinder_due' and project_id='p1'`);
  ok(n1 >= 1 && cd.some(r => r.user_id === U.foreman && /7 วัน/.test(r.body)) && !cd.some(r => /28 วัน/.test(r.body)), 'the 7-day set due tomorrow is reminded (the 28-day one is not yet)');
  ok((await one(null, `select queue_cylinder_reminders() n`)).n === 0, 'each set is reminded once');
  ok((await rows(U.headman, `update concrete_samples set strengths='{999,999,999}' where id=$1 returning id`, [sets[0].id])).length === 0, 'without cc_test no results');
  const r7 = await one(U.foreman, `update concrete_samples set strengths='{190,185,200}', report_path=$2 where id=$1 returning avg_strength, pass, tested_by, tested_on`, [sets[0].id, `${U.foreman}/lab/7d.pdf`]);
  ok(Number(r7.avg_strength) === 191.7 && r7.pass === true && r7.tested_by === U.foreman && r7.tested_on, '7 days: average 191.7 ≥ 182 → pass');
  const r28 = await one(U.foreman, `update concrete_samples set strengths='{260,270,265}' where id=$1 returning avg_strength, pass`, [sets[1].id]);
  ok(r28.pass === false && Number(r28.avg_strength) === 265, '28 days: 265 < 280 → not passed');
  ok((await notes('concrete_fail', pp.id)).some(r => r.user_id === U.pm && /265/.test(r.body)), 'a failed set alerts the approvers at once');
  ok((await one(U.pm, `select photo_visible($1) v`, [`${U.foreman}/lab/7d.pdf`])).v === true && (await one(U.outsider, `select photo_visible($1) v`, [`${U.foreman}/lab/7d.pdf`])).v === false, 'lab report opens for members only');
  ok((await one(U.foreman, `select pour_act($1,'poured','',47.5) s`, [pp.id])).s === 'poured', 'marked poured with the actual volume');
  ok((await rows(U.outsider, `select id from pour_permits`)).length === 0 && (await rows(U.outsider, `select id from concrete_samples`)).length === 0, 'outsiders see no pours or tests');
  // daily logs
  await fails(U.headman, `insert into daily_logs(project_id, day) values ('p1', current_date)`, [], 'without dr_edit no daily log');
  const dl = await one(U.foreman, `insert into daily_logs(project_id, day, weather, rain_hours, manpower, equipment, status) values ('p1', $1::date, 'แดด / ฝนบ่าย', 1.5, '[{"firm":"บริษัท ก","trade":"ช่างไม้","count":12},{"firm":"บริษัท ข","trade":"ช่างเหล็ก","count":5}]', '[{"name":"ทาวเวอร์เครน","count":1}]', 'approved') returning id, manpower_total, status`, [today]);
  ok(dl.manpower_total === 17 && dl.status === 'draft', 'daily log: manpower totalled (17), starts as draft');
  await fails(U.foreman2, `insert into daily_logs(project_id, day) values ('p1', $1::date)`, [today], 'one log per project per day');
  await fails(U.foreman, `update daily_logs set manpower='[{"count":"สิบ"}]' where id=$1`, [dl.id], 'counts must be whole numbers');
  await fails(U.foreman, `select daily_log_act($1,'approve')`, [dl.id], 'QC cannot approve the day');
  ok((await one(U.pm, `select daily_log_act($1,'approve') s`, [dl.id])).s === 'approved', 'PM approves');
  ok((await rows(U.foreman, `update daily_logs set notes='แก้' where id=$1 returning id`, [dl.id])).length === 0, 'approved day is frozen');
  await as(U.pm, () => q(`select daily_log_act($1,'reopen')`, [dl.id]));
  ok((await rows(U.foreman, `update daily_logs set notes='เพิ่มเติม' where id=$1 returning id`, [dl.id])).length === 1, 'reopened day can be edited');
  ok((await rows(U.outsider, `select id from daily_logs`)).length === 0, 'outsiders see no daily logs');
}
if ((await one(null, `select qc_schema() v`)).v >= 23) { // 023: safety, transmittals, warranty via link
  console.log('\n[023 safety + transmittals + warranty]');
  await q(`update roles set perms = perms || array['sf_report'] where id='sub' and not ('sf_report' = any(perms))`);   // see 019 note
  const crew2 = '00000000-0000-0000-0000-0000000000b8';   // headman role, scoped to firm บริษัท ข (017)
  const notes = (kind, ref) => rows(null, `select user_id, title, body from notifications where kind=$1 and item_id=$2`, [kind, ref]);
  const anon = async (sql, p) => { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`); try { return (await q(sql, p)).rows; } finally { await db.exec('reset role;'); } };
  const anonFails = async (sql, p, msg) => { let e = null; try { await anon(sql, p); } catch (x) { e = x; } ok(!!e, msg + (e ? ' → ' + e.message.split('\n')[0] : ' (did NOT fail)')); };
  // incidents
  const i1 = await one(U.headman, `insert into safety_incidents(project_id, kind, occurred_at, location, description, status) values ('p1','near_miss', now(), 'ชั้น 6','ไม้แบบหล่นจากชั้น 6 ไม่โดนคน','closed') returning id, doc_no, status`);
  ok(i1.status === 'open' && i1.doc_no === 'INC-0001', 'a worker reports a near miss (open, numbered)');
  ok((await notes('incident', i1.id)).some(r => r.user_id === U.pm) && !(await notes('incident', i1.id)).some(r => /ด่วน/.test(r.title)), 'safety managers told; not urgent');
  const i2 = (await one(crew2, `insert into safety_incidents(project_id, kind, severity, occurred_at, description, persons) values ('p1','injury','high', now(), 'ตะปูตำเท้า', '[{"name":"นาย ข","injury":"แผลที่เท้า"}]') returning id`)).id;
  ok((await notes('incident', i2)).some(r => r.user_id === U.pm && /\[ด่วน\]/.test(r.title)), 'an injury reaches the PMs as urgent');
  await fails(U.outsider, `insert into safety_incidents(project_id, occurred_at, description) values ('p1', now(), 'x')`, [], 'outsiders cannot report');
  ok((await rows(crew2, `select id from safety_incidents`)).map(r => r.id).join() === i2, 'a firm-scoped worker sees only their firm’s incidents');
  await fails(U.foreman, `select incident_act($1,'investigate')`, [i1.id], 'without sf_manage no investigation');
  await fails(U.pm, `select incident_act($1,'close')`, [i1.id], 'cannot close without a corrective action');
  await as(U.pm, () => q(`update safety_incidents set root_cause='ไม่มีแผงกันตก', corrective_action='ติดตั้งแผงกันตกขอบอาคารชั้น 6' where id=$1`, [i1.id]));
  ok((await one(U.pm, `select incident_act($1,'close') s`, [i1.id])).s === 'closed', 'closed with a corrective action');
  ok((await rows(U.headman, `update safety_incidents set description='x' where id=$1 returning id`, [i1.id])).length === 0, 'a closed incident is frozen');
  // work permits
  await fails(U.headman, `insert into work_permits(project_id, permit_type, location, valid_from, valid_to) values ('p1','height','x', now(), now() + interval '8 days')`, [], 'a permit lasts 7 days at most');
  const wp = await one(U.headman, `insert into work_permits(project_id, permit_type, location, workers, valid_from, valid_to, status) values ('p1','height','ขอบอาคารชั้น 6','[{"name":"นาย ก"}]', now(), now() + interval '8 hours','approved') returning id, doc_no, status`);
  ok(wp.status === 'requested' && wp.doc_no === 'PTW-0001', 'permit requested (cannot be created approved)');
  ok((await notes('permit', wp.id)).some(r => r.user_id === U.pm && /ที่สูง/.test(r.title)), 'safety managers told');
  await fails(U.headman, `select permit_act($1,'approve')`, [wp.id], 'the requester cannot approve');
  ok((await one(U.pm, `select permit_act($1,'approve','ใช้ full body harness') s`, [wp.id])).s === 'approved', 'PM (sf_manage) approves');
  ok((await notes('permit_decision', wp.id)).some(r => r.user_id === U.headman), 'requester told');
  ok((await rows(U.foreman, `select id from active_work_permits('p1')`)).some(r => r.id === wp.id), 'listed as in force now');
  const old = (await one(U.headman, `insert into work_permits(project_id, permit_type, location, valid_from, valid_to) values ('p1','hot_work','x', now() - interval '2 days', now() - interval '1 day') returning id`)).id;
  await fails(U.pm, `select permit_act($1,'approve')`, [old], 'a permit whose period is over cannot be approved');
  const own = (await one(U.pm, `insert into work_permits(project_id, permit_type, location, valid_from, valid_to) values ('p1','confined_space','บ่อพัก', now(), now() + interval '4 hours') returning id`)).id;
  await fails(U.pm, `select permit_act($1,'approve')`, [own], 'nobody approves their own permit');
  ok((await one(U.headman, `select permit_act($1,'close','เสร็จงาน') s`, [wp.id])).s === 'closed', 'requester closes the permit at the end of work');
  // toolbox talks
  const tb = await one(U.headman, `insert into toolbox_talks(project_id, topic, attendees) values ('p1','การใช้เข็มขัดนิรภัย','[{"name":"ก"},{"name":"ข"},{"name":"ค"}]') returning attendee_count`);
  ok(tb.attendee_count === 3, 'toolbox talk with 3 attendees');
  ok((await rows(U.outsider, `select id from toolbox_talks`)).length === 0, 'outsiders see no talks');
  // equipment
  await fails(U.headman, `insert into equipment(project_id, name) values ('p1','x')`, [], 'without sf_manage no equipment register');
  const eq1 = (await one(U.pm, `insert into equipment(project_id, name, kind, reg_no, cert_expires) values ('p1','ทาวเวอร์เครน TC1','tower crane','TC-01', (now() at time zone 'Asia/Bangkok')::date + 10) returning id`)).id;
  await as(U.pm, () => q(`insert into equipment(project_id, name, cert_expires) values ('p1','ลิฟต์ขนของ', (now() at time zone 'Asia/Bangkok')::date - 1), ('p1','รถขุด', (now() at time zone 'Asia/Bangkok')::date + 60)`));
  ok((await one(null, `select queue_equipment_reminders() n`)).n >= 1, 'daily expiry job queues messages');
  const ee = await rows(null, `select user_id, title, body from notifications where kind='equipment_expiry' and project_id='p1'`);
  const pmMsg = ee.find(r => r.user_id === U.pm);
  ok(pmMsg && /TC-01/.test(pmMsg.body) && /ลิฟต์ขนของ.*หมดแล้ว/.test(pmMsg.body) && !/รถขุด/.test(pmMsg.body) && /หมดอายุ/.test(pmMsg.title), 'PM gets one message: crane soon, hoist expired, excavator not yet');
  ok((await one(null, `select queue_equipment_reminders() n`)).n === 0, 'each stage is told once');
  await as(U.pm, () => q(`update equipment set cert_expires = cert_expires + 365 where id=$1`, [eq1]));
  ok((await one(null, `select reminded_stage s from equipment where id=$1`, [eq1])).s === 0, 'a renewed certificate starts over');
  // transmittals
  await fails(U.headman, `insert into transmittals(project_id, subject) values ('p1','x')`, [], 'without tr_send no outgoing documents');
  const tr = await one(U.foreman, `insert into transmittals(project_id, kind, subject, to_party, to_user, items, doc_no, status) values ('p1','transmittal','ส่งแบบ shop drawing ชุดที่ 3','ผู้รับเหมาช่วง',$1,'[{"title":"SD-301","rev":"B","copies":2}]','TR-9999','issued') returning id, doc_no, status`, [U.headman]);
  ok(tr.doc_no === '' && tr.status === 'draft', 'a draft has no number yet');
  ok((await one(U.foreman, `select transmittal_act($1,'issue') n`, [tr.id])).n === 'TR-0001', 'issued → TR-0001');
  const lt = (await one(U.foreman, `insert into transmittals(project_id, kind, subject) values ('p1','letter_out','ขอขยายเวลา') returning id`)).id;
  ok((await one(U.foreman, `select transmittal_act($1,'issue') n`, [lt])).n === 'LT-0001', 'letters have their own series');
  const tr2 = (await one(U.pm, `insert into transmittals(project_id, subject) values ('p1','ส่งผลทดสอบคอนกรีต') returning id`)).id;
  ok((await one(U.pm, `select transmittal_act($1,'issue') n`, [tr2])).n === 'TR-0002', 'next transmittal → TR-0002');
  await fails(U.pm, `select transmittal_act($1,'issue')`, [tr2], 'cannot issue twice');
  ok((await notes('transmittal', tr.id)).some(r => r.user_id === U.headman), 'the named recipient is told');
  ok((await one(U.headman, `select transmittal_act($1,'acknowledge') n`, [tr.id])).n === 'TR-0001' && (await one(null, `select status from transmittals where id=$1`, [tr.id])).status === 'acknowledged', 'recipient acknowledges receipt');
  await fails(U.pm, `select transmittal_act($1,'void')`, [tr2], 'voiding needs a reason');
  await as(U.pm, () => q(`select transmittal_act($1,'void','ส่งผิดฉบับ')`, [tr2]));
  ok((await one(null, `select doc_no, status from transmittals where id=$1`, [tr2])).doc_no === 'TR-0002', 'a void document keeps its number');
  ok((await one(null, `select last_no from doc_counters where project_id='p1' and series='TR'`)).last_no === 2, 'counter row: TR at 2 (one locked upsert per number)');
  // warranty
  await fails(U.foreman, `insert into warranty_links(project_id, unit_label) values ('p1','บ้านเลขที่ 9')`, [], 'without wt_manage no warranty links');
  const wt = (await one(U.pm, `insert into warranty_links(project_id, unit_label, owner_hint) values ('p1','บ้านเลขที่ 99/1','คุณสมชาย') returning token`)).token;
  ok(/^[0-9a-f]{64}$/.test(wt), 'PM makes a link for one unit');
  const wi = (await anon(`select * from warranty_info($1)`, [wt]))[0];
  ok(wi && wi.valid === true && wi.unit === 'บ้านเลขที่ 99/1' && wi.reports.length === 0, 'owner opens the page without an account');
  await anonFails(`select * from warranty_links`, [], 'the link table is not readable anonymously');
  await anonFails(`select * from warranty_defects`, [], 'nor the reports');
  await anonFails(`insert into warranty_defects(project_id, description) values ('p1','x')`, [], 'nor writable directly');
  await anonFails(`select report_warranty_defect($1,'สมชาย','081','ห้องน้ำ','', '{}')`, [wt], 'a description is required');
  await anonFails(`select report_warranty_defect($1,'สมชาย','081','ห้องน้ำ','รั่ว', array['javascript:alert(1)'])`, [wt], 'only image data accepted as photos');
  await anonFails(`select report_warranty_defect('nope','สมชาย','081','ห้องน้ำ','รั่ว')`, [], 'an unknown token is refused');
  const no1 = (await anon(`select report_warranty_defect($1,'สมชาย','081-234-5678','ห้องน้ำชั้น 2','ฝ้าห้องน้ำมีน้ำซึม', array['data:image/jpeg;base64,/9j/4AAQ']) n`, [wt]))[0].n;
  ok(no1 === 'WTY-0001', 'owner reports → WTY-0001');
  const wd = (await one(null, `select id from warranty_defects where doc_no='WTY-0001' and project_id='p1'`)).id;
  ok((await notes('warranty', wd)).some(r => r.user_id === U.pm && /99\/1/.test(r.title)), 'warranty managers told');
  const wi2 = (await anon(`select reports from warranty_info($1)`, [wt]))[0].reports;
  ok(wi2.length === 1 && wi2[0].status === 'new' && !('reporter_phone' in wi2[0]) && !('assignee_id' in wi2[0]), 'owner sees status of their own report, no internal fields');
  await fails(U.headman, `select warranty_act($1,'close')`, [wd], 'without wt_manage no handling');
  await as(U.pm, () => q(`select warranty_act($1,'assign','รับเรื่องแล้ว จะเข้าตรวจ',$2)`, [wd, U.headman]));
  ok((await notes('warranty', wd)).some(r => r.user_id === U.headman), 'assignee told');
  await as(U.pm, () => q(`select warranty_act($1,'schedule','นัดเข้าซ่อม',null,current_date + 2)`, [wd]));
  ok((await one(U.headman, `select warranty_act($1,'fixed','เปลี่ยนท่อน้ำทิ้ง') s`, [wd])).s === 'fixed', 'the assignee marks it fixed');
  await fails(U.headman, `select warranty_act($1,'close')`, [wd], 'but cannot close it');
  await as(U.pm, () => q(`select warranty_act($1,'close','ซ่อมเรียบร้อย เจ้าของบ้านรับทราบ')`, [wd]));
  const wi3 = (await anon(`select reports from warranty_info($1)`, [wt]))[0].reports[0];
  ok(wi3.status === 'closed' && /เรียบร้อย/.test(wi3.reply), 'owner sees it closed with the reply');
  for (let k = 0; k < 9; k++) await anon(`select report_warranty_defect($1,'สมชาย','','','เรื่อง ' || $2)`, [wt, String(k)]);
  await anonFails(`select report_warranty_defect($1,'สมชาย','','','อีกเรื่อง')`, [wt], 'more than 10 reports a day from one link refused');
  ok((await rows(U.outsider, `select id from warranty_defects`)).length === 0, 'outsiders see no warranty reports');
  await as(U.pm, () => q(`update warranty_links set revoked_at=now() where token=$1`, [wt]));
  ok((await anon(`select valid from warranty_info($1)`, [wt]))[0].valid === false, 'a revoked link shows as not valid');
  await anonFails(`select report_warranty_defect($1,'สมชาย','','','x')`, [wt], 'and takes no reports');
  ok((await one(U.foreman, `select count(*)::int n from doc_events where doc_type in ('incident','permit','transmittal','warranty')`)).n >= 10, 'history kept for safety, documents and warranty');
}
if ((await one(null, `select qc_schema() v`)).v >= 24) { // 024: an item moved to another zone leaves its old zone
  console.log('\n[024 item zone follows the location]');
  const zA = (await one(U.pm, `insert into channels(project_id, name, category, kind) values ('p1','ชั้น 21','โซนงาน','zone') returning id`)).id;
  await as(U.foreman, async () => {
    await q(`insert into inspections(id, project_id, docno) values ('r24','p1','QC-R24')`);
    await q(`insert into inspection_items(id, inspection_id, ord, loc, chk, res) values ('r24.a','r24',0,'ชั้น 21 · ห้องน้ำ 4','ฉาบกันซึม','fix'),('r24.b','r24',1,'ชั้น 21 · โถง','ระยะเสาเอ็น','bad')`);
  });
  ok((await item('r24.a')).zone_id === zA, 'filed under its zone room');
  await as(U.foreman, () => q(`update inspection_items set loc='ชั้น 21 · ห้องน้ำ 4 ผนังทิศเหนือ' where id='r24.a'`));
  ok((await item('r24.a')).zone_id === zA, 'changing only the detail keeps the zone');
  await as(U.foreman, () => q(`update inspection_items set loc='ห้องน้ำ 4' where id='r24.a'`));
  ok((await item('r24.a')).zone_id === zA, 'text that names no zone keeps the zone');
  await as(U.foreman, () => q(`update inspection_items set loc='ชั้น 21 · ห้องน้ำ 4' where id='r24.a'`));
  await as(U.foreman, () => q(`update inspection_items set loc='ชั้น 22 · ห้องน้ำ 4' where id='r24.a'`));
  ok((await item('r24.a')).zone_id === null, 'picking a zone that has no room yet → no zone (not left under the old one)');
  const zB = (await one(U.pm, `insert into channels(project_id, name, category, kind) values ('p1','ชั้น 22','โซนงาน','zone') returning id`)).id;
  ok((await item('r24.a')).zone_id === zB, 'the room made later takes the item');
  ok((await item('r24.b')).zone_id === zA, 'other items stay where they are');
  await as(U.foreman, () => q(`update inspection_items set loc='ชั้น 21 · โถง' where id='r24.a'`));
  ok((await item('r24.a')).zone_id === zA, 'moved back by picking the other zone (the app clears its copy of the zone)');
  await as(U.pm, () => q(`update channels set name='ชั้น 21 (ใหม่)' where id=$1`, [zA]));
  await as(U.foreman, () => q(`update inspection_items set loc='ชั้น 21 · โถง ฝั่งทิศใต้' where id='r24.b'`));
  ok((await item('r24.b')).zone_id === zA, 'a renamed zone still keeps items written with its old name');
}
if ((await one(null, `select qc_schema() v`)).v >= 30) { // 030 (A1): the report decides; a failed request passes after its recheck
  console.log('\n[030 failed request → passed after recheck]');
  const tk = (await one(U.pm, `insert into plan_tasks(project_id, name, dur, lvl, position) values ('p1','เทพื้นชั้น 9',2,0,9000) returning id`)).id;
  const wk = (await one(null, `select date_trunc('week', now())::date w`)).w;
  await as(U.pm, () => q(`insert into plan_commitments(task_id, week, user_id) values ($1, $2, $3)`, [tk, wk, U.foreman]));
  const rq = (await one(U.foreman, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at, hold, next_step, task_id) values ('p1','ตรวจงานเหล็กเสริม',$1,$2,true,'เทพื้นชั้น 9',$3) returning id`, [U.foreman2, tomorrow, tk])).id;
  await as(U.foreman2, () => q(`insert into inspections(id, project_id, meta) values ('rep030','p1',jsonb_build_object('req',$1::text))`, [rq]));
  await as(U.foreman2, () => q(`insert into inspection_items(id, inspection_id, chk, res) values ('rep030.1','rep030','ระยะหุ้ม','fix')`));
  await as(U.foreman2, () => q(`select sign_report('rep030','inspector',report_sha('rep030'),$1)`, [PNG]));
  ok((await one(U.foreman2, `select answer_inspection_request($1,'fail','ไม่ผ่านตามรายงาน · รอแก้ 1 รายการ') r`, [rq])).r === 'ok', 'signed report with a check to fix → failed');
  ok((await one(U.foreman, `select answer_commitment($1, $2, 'promised') r`, [tk, wk])).r === 'held', 'failed: the task is still held');
  await fails(U.pm, `select answer_inspection_request($1,'pass')`, [rq], 'the PM cannot pass it');
  ok((await one(U.foreman2, `select answer_inspection_request($1,'pass') r`, [rq])).r === 'not_ready', 'not while the defect is open');
  await as(U.foreman2, () => q(`select recheck_item('rep030.1','ok','แก้ต่อหน้า')`));
  ok((await one(U.foreman2, `select answer_inspection_request($1,'pass','ผ่านหลังตรวจซ้ำครบตามรายงาน') r`, [rq])).r === 'ok', 'after the recheck the inspector\'s app passes the same request');
  const row = await one(null, `select status, result_note from inspection_requests where id=$1`, [rq]);
  ok(row.status === 'passed' && /รอแก้/.test(row.result_note) && /ผ่านหลังตรวจซ้ำ/.test(row.result_note), 'status passed, both results kept in the note');
  ok((await one(U.foreman, `select answer_commitment($1, $2, 'promised') r`, [tk, wk])).r === 'ok', 'passed: the hold on the task is released by itself');
  ok((await rows(null, `select user_id, title from notifications where kind='request_result' and item_id=$1`, [rq])).some(n => n.title === 'ตรวจผ่าน' && n.user_id === U.foreman), 'requester is told it passed');
  ok((await one(U.foreman2, `select answer_inspection_request($1,'pass') r`, [rq])).r === 'already', 'pass again → already');
  await fails(U.foreman2, `select answer_inspection_request($1,'fail')`, [rq], 'a pass is taken back only with a reason');
  const rc = (await one(U.foreman, `insert into inspection_requests(project_id, title, inspector_id, scheduled_at) values ('p1','ตรวจยกเลิก',$1,$2) returning id`, [U.foreman2, tomorrow])).id;
  await as(U.foreman, () => q(`select answer_inspection_request($1,'cancel')`, [rc]));
  ok((await one(U.foreman2, `select answer_inspection_request($1,'pass') r`, [rc])).r === 'closed', 'a cancelled request cannot pass');
  ok((await one(null, `select qc_schema() v`)).v >= 30, 'qc_schema() says 30 or later');
}
if ((await one(null, `select qc_schema() v`)).v >= 27) { // 027: material document library (A5) + work-form attachment files
  console.log('\n[027 material library]');
  const P = 'p27';
  await as(U.admin, () => q(`insert into projects(id, name) values ($1,'Site 27')`, [P]));
  for (const [u, r] of [[U.pm, 'pm'], [U.foreman, 'qc'], [U.headman, 'headman'], [U.viewer, 'everyone']]) await setRoles(U.admin, P, u, [r]);
  const path = U.foreman + '/ab12cd34ef56', aid = 'u' + U.foreman.replace(/-/g, '') + '_ab12cd34ef56';
  const ins = `insert into material_docs(project_id, kind, material, title, lot, maker, received_on, status, files)
               values ($1,'cert','เหล็กเสริม','ใบรับรอง SD40','L-01','TATA','2026-12-10',$2,$3) returning *`;
  const files = JSON.stringify([{ p: path, n: 'mill.pdf', t: 'application/pdf', s: 1200 }]);
  const r = await one(U.foreman, ins, [P, 'approved', files]);
  ok(r && r.created_by === U.foreman && r.status === 'pending' && !r.decided_by, 'foreman (ins_create) adds a document; status forced to pending (not a reviewer); created_by = me');
  await fails(U.headman, ins, [P, 'pending', '[]'], 'headman (no ins_create / sm_submit) cannot add');
  await fails(U.viewer, ins, [P, 'pending', '[]'], 'viewer cannot add');
  await fails(U.outsider, ins, [P, 'pending', '[]'], 'outsider cannot add');
  await fails(U.foreman, `insert into material_docs(project_id, title) values ($1,'')`, [P], 'a document needs a title, material or lot');
  await fails(U.foreman, `insert into material_docs(project_id, title, kind) values ($1,'x','nope')`, [P], 'unknown kind refused');
  ok((await rows(U.viewer, `select id from material_docs where project_id=$1`, [P])).length === 1 && (await rows(U.headman, `select id from material_docs where project_id=$1`, [P])).length === 1, 'every member reads the library (viewer, headman)');
  ok((await rows(U.outsider, `select id from material_docs where project_id=$1`, [P])).length === 0, 'outsider reads none');
  ok((await rows(U.foreman, `update material_docs set lot='L-01A' where id=$1 returning id`, [r.id])).length === 1, 'uploader edits their row');
  await fails(U.foreman, `update material_docs set status='approved' where id=$1`, [r.id], 'uploader without sm_review cannot approve');
  ok((await rows(U.headman, `update material_docs set lot='x' where id=$1 returning id`, [r.id])).length === 0, 'another member (no review right) cannot edit it');
  await fails(U.foreman, `update material_docs set created_by=$2 where id=$1`, [r.id, U.pm], 'uploader column cannot be changed');
  await fails(U.foreman, `update material_docs set project_id='p1' where id=$1`, [r.id], 'project cannot be changed');
  const ap = await one(U.pm, `update material_docs set status='approved' where id=$1 returning status, decided_by, decided_at`, [r.id]);
  ok(ap && ap.status === 'approved' && ap.decided_by === U.pm && !!ap.decided_at, 'PM approves; decided_by / decided_at recorded by the server');
  const r2 = await one(U.pm, ins, [P, 'rejected', '[]']);
  ok(r2.status === 'rejected' && r2.decided_by === U.pm, 'a reviewer may add an already decided document');
  await fails(U.pm, `delete from material_docs where id=$1`, [r2.id], 'no hard delete, not even a PM (soft delete only)');
  ok((await rows(U.foreman, `update material_docs set deleted_at=now() where id=$1 returning id`, [r.id])).length === 1, 'uploader removes it from the library (deleted_at)');
  ok((await rows(U.viewer, `select id from material_docs where id=$1 and deleted_at is not null`, [r.id])).length === 1, 'removed rows stay readable (reports keep their reference)');
  // files: library file + work-form attachments in a report header
  const see = (u, p) => as(u, () => q(`select count(*)::int n from storage.objects where bucket_id='inspection-photos' and name=$1`, [p])).then(x => x.rows[0].n === 1);
  await as(U.foreman, () => q(`insert into storage.objects(bucket_id, name) values ('inspection-photos',$1)`, [path]));
  ok(await see(U.headman, path) && await see(U.viewer, path), 'a library file opens for every member (even after removal from the library)');
  ok(!(await see(U.outsider, path)), 'outsider cannot open a library file');
  const pdf = U.foreman + '/feed0001', ph = U.foreman + '/feed0002', loose = U.foreman + '/feed0003';
  const id = p => 'u' + U.foreman.replace(/-/g, '') + '_' + p.split('/')[1];
  for (const x of [pdf, ph, loose]) await as(U.foreman, () => q(`insert into storage.objects(bucket_id, name) values ('inspection-photos',$1)`, [x]));
  await as(U.foreman, () => q(`insert into inspections(id, project_id, docno, meta) values ('i27',$1,'QC-27',$2)`, [P, JSON.stringify({ wf: 'เหล็กเสริม', wfdocs: { millCert: { ok: true, ph: [id(ph)], f: [{ a: id(pdf), n: 'cert.pdf', t: 'application/pdf' }], lib: [{ id: r.id, l: 'ใบรับรอง SD40' }] } } })]));
  ok(await see(U.headman, pdf) && await see(U.viewer, ph), 'work-form attachment file and photo open for members who see the report');
  ok(!(await see(U.headman, loose)), 'a file of the same person that no report uses stays private');
  ok(!(await see(U.outsider, pdf)), 'outsider cannot open work-form attachments');
  ok((await one(null, `select asset_id_of($1) a`, [path])).a === aid, 'asset_id_of maps a storage path to the app\'s asset id');
  // re-run
  const f027 = readdirSync(migDir).find(f => f.startsWith('20261214000027'));
  await db.exec(readFileSync(join(migDir, f027), 'utf8'));
  ok((await one(null, `select count(*)::int n from material_docs where project_id=$1`, [P])).n === 2 && (await one(null, `select qc_schema() v`)).v >= 27, '027 re-runs without losing rows; qc_schema() ≥ 27');
}
if ((await one(null, `select qc_schema() v`)).v >= 25) { // 025: work types, checklist templates, project criteria, QC matrix
  console.log('\n[025 work types × checklists × criteria × matrix]');
  const root = join(migDir, '..', '..');
  const f025 = readdirSync(migDir).find(f => f.startsWith('20261214000025'));
  const f026 = readdirSync(migDir).find(f => f.startsWith('20261214000026')), v26 = (await one(null, `select qc_schema() v`)).v >= 26;
  const NJ = '00000000-0000-0000-0000-00000000025a';   // signed up, never joined the company
  await q(`insert into auth.users(id, email) values ($1, 'nj25@example.com') on conflict do nothing`, [NJ]);
  // the client's lists (pwa-util.js QCU.WORK, index.html TPL / TPL_STAGE / ITP_SPEC) — the seed must match them
  const grab = (src, start, open = '{') => { const i = src.indexOf(start), s0 = src.indexOf(open, i), close = open === '{' ? '}' : ']'; let d = 0, j = s0;
    for (; j < src.length; j++) { if (src[j] === open) d++; else if (src[j] === close && --d === 0) break; } return Function('return ' + src.slice(s0, j + 1))(); };
  const html = readFileSync(join(root, 'index.html'), 'utf8'), util = readFileSync(join(root, 'pwa-util.js'), 'utf8');
  const TPL = grab(html, 'var TPL={'), STG = grab(html, 'var TPL_STAGE={'), SPEC = grab(html, 'var ITP_SPEC={'), G = grab(util, 'var G=[', '[');
  const run = async (tag) => {
    console.log(`  — pass ${tag}`);
    // seed = the client's list
    const cats = await rows(U.foreman, `select id, code, name, parent_id from work_types where company_id is null and not is_group and active order by sort`);
    // 026: a category kept for old reports only (QCU.WORK entry with a third element, inactive on the server) is not offered
    const want = G.flatMap(g => g.cats.filter(c => !c[2]).map(c => ({ code: c[0], name: c[1], grp: g.code })));
    ok(cats.length >= 17 && cats.length === want.length, `${cats.length} built-in categories, same count as QCU.WORK`);
    ok(want.every((w, k) => cats[k].code === w.code && cats[k].name === w.name && cats[k].parent_id === 'wt_' + w.grp + '_grp'), 'same codes, names, groups and order as QCU.WORK');
    ok(cats.find(c => c.code === 'S4').name === 'เหล็กเสริม' && cats.find(c => c.code === 'S5').name === 'คอนกรีต', 'S4 = เหล็กเสริม, S5 = คอนกรีต');
    ok((await rows(U.foreman, `select code from work_types where company_id is null and is_group order by sort`)).map(r => r.code).join() === 'S,A,M,X', 'groups S / A / M / X');
    const its = await rows(U.foreman, `select w.name, t.stage, t.stage_no, t.point_type, i.sort, i.text, i.kind, i.unit, i.ref
      from checklist_template_items i join checklist_templates t on t.id = i.template_id join work_types w on w.id = t.work_type_id
      where t.company_id is null and t.active order by w.sort, t.stage_no, i.sort`);
    let same = true;
    for (const [cat, list] of Object.entries(TPL)) {
      const stages = STG[cat] || [['all', list.map((_, k) => k)]];
      const exp = stages.flatMap(([st, idx]) => idx.map(n => st + '|' + list[n])).join('\n');
      if (its.filter(r => r.name === cat).map(r => r.stage + '|' + r.text).join('\n') !== exp) { same = false; console.log('    differs:', cat); }
    }
    ok(same && Object.keys(TPL).length === cats.length, 'every category has TPL\'s checks, split by TPL_STAGE, in the client\'s order');
    const ms = its.filter(r => r.kind === 'measure');
    ok(ms.length === Object.keys(SPEC).length && ms.every(r => SPEC[r.text] && SPEC[r.text].u === r.unit && SPEC[r.text].s === r.ref), 'measured checks = ITP_SPEC with unit and reference');
    const conc = await rows(U.foreman, `select stage, point_type from checklist_templates where work_type_id='wt_S5' and company_id is null order by stage_no`);
    ok(conc.map(r => r.stage).join() === 'ก่อนเท,ระหว่างเท,หลังเท' && conc[0].point_type === 'H', 'คอนกรีต has stages ก่อนเท (hold point) / ระหว่างเท / หลังเท');
    ok((await rows(U.foreman, `select stage from checklist_templates where work_type_id='wt_S4' and company_id is null`)).map(r => r.stage).join() === 'all', 'a category without stages has one "all" template');
    ok((await rows(NJ, `select id from work_types where company_id is null`)).length === (v26 ? 23 : 21), 'built-ins readable by anyone signed in');
    // company rows
    const code = 'S9' + tag;
    await fails(U.pm, `insert into work_types(company_id, parent_id, code, name) values (1,'wt_S_grp',$1,'งานพิเศษ')`, [code], 'a PM (not org admin) cannot add company categories');
    const cw = (await one(U.admin, `insert into work_types(company_id, parent_id, code, name, boq_code) values (1,'wt_S_grp',$1,'งานผนังสำเร็จรูป','03.9') returning id`, [code])).id;
    ok(!!cw, 'org admin adds a company category');
    await fails(U.admin, `insert into work_types(company_id, code, name) values (1,$1,'ซ้ำ')`, [code], 'code unique within the company');
    ok((await rows(U.pm, `select id from work_types where id=$1`, [cw])).length === 1, 'company members read company rows');
    ok((await rows(NJ, `select id from work_types where id=$1`, [cw])).length === 0, 'someone outside the company does not');
    ok((await rows(U.admin, `update work_types set name='x' where id='wt_S4' returning id`)).length === 0, 'built-ins cannot be edited, not even by an admin');
    await fails(U.admin, `insert into work_types(code, name) values ('Z1','x')`, [], 'nobody adds built-in rows');
    // template versions
    await fails(U.pm, `select copy_template_version('tpl_S5_1')`, [], 'only an org admin copies a template');
    const v0 = (await one(null, `select coalesce(max(version), 1) v from checklist_templates where work_type_id='wt_S5' and stage='ก่อนเท'`)).v;
    const c1 = (await one(U.admin, `select copy_template_version('tpl_S5_1') id`)).id;
    const t1 = await one(null, `select company_id, version, active, copied_from from checklist_templates where id=$1`, [c1]);
    ok(t1.company_id === 1 && t1.version === v0 + 1 && t1.active && t1.copied_from === 'tpl_S5_1', `copy = company version ${v0 + 1}`);
    const ci = await rows(null, `select id, text, source_id from checklist_template_items where template_id=$1 order by sort`, [c1]);
    ok(ci.length === 2 && ci[0].source_id === 'tpi_S5_1_01' && ci[1].text === TPL['คอนกรีต'][0], 'items copied in order, each remembers its built-in item');
    await as(U.admin, () => q(`update checklist_template_items set text='แบบหล่อ เหล็กเสริม และงานระบบฝังตรวจผ่านแล้ว' where id=$1`, [ci[0].id]));
    await as(U.admin, () => q(`insert into checklist_template_items(template_id, sort, text, kind, photo_required) values ($1, 3, 'รูปถ่ายก่อนเท', 'doc', true)`, [c1]));
    ok((await rows(null, `select 1 from checklist_template_items where template_id=$1`, [c1])).length === 3, 'admin edits the new version');
    ok((await rows(U.pm, `update checklist_template_items set text='x' where id=$1 returning id`, [ci[1].id])).length === 0, 'a PM cannot edit company checklists');
    ok((await rows(NJ, `select id from checklist_templates where id=$1`, [c1])).length === 0 && (await rows(NJ, `select id from checklist_template_items where template_id=$1`, [c1])).length === 0, 'outside the company: company templates hidden');
    const c2 = (await one(U.admin, `select copy_template_version($1) id`, [c1])).id;
    const both = await rows(null, `select id, version, active from checklist_templates where id in ($1,$2) order by version`, [c1, c2]);
    ok(both.length === 2 && both[0].active === false && both[1].active && both[1].version === v0 + 2, 'next version: the older company copy is kept but switched off');
    ok((await rows(null, `select text from checklist_template_items where template_id=$1 order by sort`, [c2])).length === 3, 'the new version starts from the edited one');
    await fails(U.admin, `update checklist_template_items set text='y' where id=$1`, [ci[0].id], 'an old version is frozen');
    const bi = await one(null, `select active, (select count(*)::int from checklist_template_items where template_id='tpl_S5_1') n from checklist_templates where id='tpl_S5_1'`);
    ok(bi.active && bi.n === 2, 'the built-in stays as it was');
    // project with its own members
    const P = 'p25' + tag;
    await as(U.admin, () => q(`insert into projects(id, name) values ($1,'Site 25')`, [P]));
    for (const [u, r] of [[U.pm, 'pm'], [U.foreman, 'qc'], [U.headman, 'headman'], [U.viewer, 'everyone']]) await setRoles(U.admin, P, u, [r]);
    ok((await one(U.headman, `select has_perm($1,'ins_create') a, has_perm($1,'pl_edit') b`, [P])).a === false, 'headman has neither ins_create nor pl_edit');
    // criteria
    const up = `insert into project_criteria(project_id, template_item_id, min, max, unit, ref) values ($1,'tpi_S4_1_03',$2,$3,'มม.','ตามแบบ')
                on conflict (project_id, template_item_id) do update set min=excluded.min, max=excluded.max returning updated_by`;
    ok((await one(U.foreman, up, [P, 25, 40])).updated_by === U.foreman, 'a member with ins_create sets a criterion');
    ok((await one(U.pm, up, [P, 30, 40])).updated_by === U.pm, 'a PM (pl_edit) updates it (upsert)');
    await fails(U.headman, up, [P, 1, 2], 'a headman without the permission cannot');
    await fails(U.foreman, up, [P, 50, 40], 'min above max refused');
    const cr = await rows(U.viewer, `select min, max, unit from project_criteria where project_id=$1`, [P]);
    ok(cr.length === 1 && Number(cr[0].min) === 30 && Number(cr[0].max) === 40, 'every member reads the project\'s numbers');
    ok((await rows(U.outsider, `select * from project_criteria where project_id=$1`, [P])).length === 0, 'an outsider reads none');
    await fails(U.outsider, `insert into project_criteria(project_id, template_item_id, min) values ($1,'tpi_S4_1_02',1)`, [P], 'nor writes');
    ok((await rows(U.headman, `delete from project_criteria where project_id=$1 returning 1`, [P])).length === 0
       && (await rows(U.pm, `select 1 from project_criteria where project_id=$1`, [P])).length === 1, 'nor delete them');
    // matrix
    const z = (await one(U.pm, `insert into channels(project_id, name, category, kind) values ($1,'ชั้น 3','โซนงาน','zone') returning id`, [P])).id;
    const z2 = (await one(U.pm, `insert into channels(project_id, name, category, kind) values ($1,'ชั้น 4','โซนงาน','zone') returning id`, [P])).id;
    const tk = (await one(U.pm, `insert into plan_tasks(project_id, name, channel_id, work_type_id) values ($1,'เทพื้นชั้น 3',$2,'wt_S5') returning id`, [P, z])).id;
    await as(U.pm, () => q(`insert into plan_tasks(project_id, name, channel_id, work_type_id) values ($1,'ผูกเหล็กชั้น 4',$2,'wt_S4')`, [P, z2]));
    await as(U.pm, () => q(`insert into inspection_requests(project_id, title, inspector_id, scheduled_at, task_id, hold) values ($1,'ขอเทชั้น 3',$2, now(), $3, true)`, [P, U.foreman, tk]));
    const I = 'i25' + tag;
    await as(U.foreman, async () => {
      await q(`insert into inspections(id, project_id, docno, work_type_id, location_id, template_id, template_version) values ($1,$2,'QC-25','wt_S4',$3,'tpl_S4_1',1)`, [I, P, z]);
      await q(`insert into inspection_items(id, inspection_id, ord, loc, chk, res, template_item_id) values
        ($1||'.a',$1,0,'ชั้น 3 · คาน B2','ระยะหุ้มคอนกรีต (ลูกปูน) เพียงพอ','fix','tpi_S4_1_03'),
        ($1||'.b',$1,1,'ชั้น 3 · คาน B3','ผูกเหล็กแน่นหนา','ok',null)`, [I]);
      await q(`insert into inspections(id, project_id, docno) values ($1||'o',$2,'QC-25o')`, [I, P]);
      await q(`insert into inspection_items(id, inspection_id, ord, loc, chk, res, cat) values ($1||'o.a',$1||'o',0,'ชั้น 3 · พื้น','ผิวเป็นรวงผึ้ง','bad','คอนกรีต'),
        ($1||'o.b',$1||'o',1,'ทางเข้า','ผิวเป็นรวงผึ้ง','bad','คอนกรีต')`, [I]);
      await q(`update inspection_items set assignee_id=$2, due_date=current_date - 3 where id=$1||'.a'`, [I, U.headman]);
    });
    const m = await rows(U.viewer, `select * from qc_matrix($1)`, [P]);
    const cell = (zz, w) => m.find(r => r.zone_id === zz && r.work_type_id === w);
    ok(cell(z, 'wt_S4') && cell(z, 'wt_S4').open_items === 1 && cell(z, 'wt_S4').late_items === 1 && cell(z, 'wt_S4').tasks === 0, 'ชั้น 3 × เหล็กเสริม: 1 open, 1 late (category from the report); the passed check is not counted');
    const c5 = cell(z, 'wt_S5');
    ok(c5 && c5.tasks === 1 && c5.open_items === 1 && c5.late_items === 0 && c5.held === true, 'ชั้น 3 × คอนกรีต: 1 task, hold point open, old report\'s item found by its category text');
    ok(cell(z2, 'wt_S4') && cell(z2, 'wt_S4').tasks === 1 && cell(z2, 'wt_S4').open_items === 0 && !cell(z2, 'wt_S4').held, 'ชั้น 4 × เหล็กเสริม: a task, nothing open');
    ok(cell(null, 'wt_S5') && cell(null, 'wt_S5').open_items === 1, 'an item with no zone → row with zone null');
    await as(U.headman, () => q(`select report_fixed($1||'.a')`, [I]));
    ok((await one(U.viewer, `select open_items n from qc_matrix($1) where zone_id=$2 and work_type_id='wt_S4'`, [P, z])).n === 1, 'reported fixed still counts as open until rechecked');
    await as(U.foreman, () => q(`select recheck_item($1||'.a','ok','ตรวจหน้างานแล้ว')`, [I]));
    ok((await rows(U.viewer, `select * from qc_matrix($1) where zone_id=$2 and work_type_id='wt_S4'`, [P, z])).length === 0, 'rechecked ok → the cell leaves the matrix');
    await fails(U.outsider, `select * from qc_matrix($1)`, [P], 'outsider cannot read the matrix');
  };
  if (v26) {   // 026: งานก่ออิฐ / ฉาบ split into งานก่ออิฐ (A1) + งานฉาบ (A2); the combined one stays for old data
    const wt = await rows(U.foreman, `select id, code, name, active from work_types where id in ('wt_A1','wt_A2','wt_A1A2') order by id`);
    ok(wt.map(w => w.id + '=' + w.code + ':' + w.name + ':' + w.active).join('|') === 'wt_A1=A1:งานก่ออิฐ:true|wt_A1A2=A1/A2:งานก่ออิฐ / ฉาบ:false|wt_A2=A2:งานฉาบ:true', '026: A1 งานก่ออิฐ, A2 งานฉาบ, the combined category kept but switched off');
    const old = await rows(U.foreman, `select id, work_type_id, active from checklist_templates where id in ('tpl_A1_1','tpl_A1_2') order by id`);
    ok(old.length === 2 && old.every(t => t.work_type_id === 'wt_A1A2' && !t.active), '026: the combined checklists stay (old reports point at them), switched off');
    ok((await rows(U.foreman, `select i.id from checklist_template_items i join checklist_templates t on t.id = i.template_id where t.work_type_id = 'wt_A1' and t.active`)).length === 7
      && (await rows(U.foreman, `select i.id from checklist_template_items i join checklist_templates t on t.id = i.template_id where t.work_type_id = 'wt_A2' and t.active`)).length === 6, '026: งานก่ออิฐ 7 checks, งานฉาบ 6 checks');
    ok((await rows(U.admin, `update work_types set active = true where id = 'wt_A1A2' returning id`)).length === 0, '026: nobody switches the built-in combined category back on, not even an admin');
  }
  await run('a');
  // apply 025 again, twice: nothing lost, nothing doubled
  const before = await one(null, `select (select count(*)::int from work_types) w, (select count(*)::int from checklist_templates) t,
    (select count(*)::int from checklist_template_items) i, (select count(*)::int from project_criteria) c`);
  for (let k = 0; k < 2; k++) { await db.exec(readFileSync(join(migDir, f025), 'utf8')); if (f026) await db.exec(readFileSync(join(migDir, f026), 'utf8')); }   // 026 after 025, as in production
  const after = await one(null, `select (select count(*)::int from work_types) w, (select count(*)::int from checklist_templates) t,
    (select count(*)::int from checklist_template_items) i, (select count(*)::int from project_criteria) c`);
  ok(JSON.stringify(before) === JSON.stringify(after), `025 applied twice more: same rows (${JSON.stringify(after)})`);
  ok((await one(null, `select text from checklist_template_items where template_id=(select id from checklist_templates where company_id=1 and work_type_id='wt_S5' and stage='ก่อนเท' and version=2)`)).text.startsWith('แบบหล่อ เหล็กเสริม และ'), 'company edits survive a re-run');
  await run('b');
}
if (readdirSync(migDir).some(f => f.startsWith('20261214000029'))) { // 029: channels.level (A7 "ชั้น" as data of its own; 025/026 were re-run above, so qc_schema() is not the guide here)
  console.log('\n[029 channels.level]');
  const lv = async (sql, p) => (await one(null, sql, p)).v;
  ok(await lv(`select qc_level_of('เสา-คาน-พื้น ชั้น 2') v`) === 2 && await lv(`select qc_level_of('ชั้น12') v`) === 12 && await lv(`select qc_level_of('ฐานราก') v`) === 0
    && await lv(`select qc_level_of('มุงหลังคา') v`) === 99 && await lv(`select qc_level_of('ชั้นใต้ดิน 1') v`) === -1 && await lv(`select qc_level_of('ฝ้า / พื้น / สี') v`) === null, '029: names read the same way as QCU.FLOOR.parse');
  const mk = (n) => one(U.pm, `insert into channels(project_id, name, category, kind) values ('p1',$1,'งานสถาปัตย์','zone') returning id, level`, [n]);
  const a = await mk('ก่ออิฐ ชั้น 7'), b = await mk('ฝ้า / พื้น / สี ทั้งหลัง');
  ok(a.level === 7 && b.level === null, '029: a new zone gets its floor from its name (none → whole building)');
  await as(U.pm, () => q(`update channels set name='ก่ออิฐ ชั้น 8' where id=$1`, [a.id]));
  ok((await one(U.pm, `select level from channels where id=$1`, [a.id])).level === 7, '029: a rename does not change the floor');
  await as(U.pm, () => q(`insert into channels(id, project_id, name, category, kind, level) values ($1,'p1','ก่ออิฐ ชั้น 8','งานสถาปัตย์','zone',null)
    on conflict (id) do update set level = excluded.level`, [a.id]));
  ok((await one(U.pm, `select level from channels where id=$1`, [a.id])).level === null, '029: an upsert of an existing zone keeps a chosen "whole building" (null)');
  ok((await rows(U.foreman, `update channels set level=3 where id=$1 returning id`, [a.id])).length === 0
    && (await one(U.pm, `select level from channels where id=$1`, [a.id])).level === null, '029: only ch_manage changes the floor (RLS as before)');
  await fails(U.pm, `update channels set level=150 where id=$1`, [a.id], '029: level out of range refused');
}
const f031 = readdirSync(migDir).find(f => /^\d{8}0*31_/.test(f));
if (f031) { // 031: share links that can be revoked, security log, x-cron-secret
  console.log('\n[031 share-link revoke, security log]');
  await db.exec(readFileSync(join(migDir, f031), 'utf8'));   // again: safe to re-run (and 025–027 above set qc_schema back)
  ok((await one(null, `select qc_schema() v`)).v === 31, 'qc_schema() says 31');
  const share = async (u, file, project = 'p1') => { const path = `${u}/${file}`;
    await as(u, () => q(`insert into storage.objects(bucket_id, name) values ('shares',$1)`, [path]));
    await as(u, () => q(`insert into share_links(project_id, doc_id, path, expires_at) values ($1,'i1',$2, now() + interval '7 days')`, [project, path]));
    return { path, id: (await one(null, `select id from share_links where path=$1`, [path])).id }; };
  const rm = (u, path) => rows(u, `delete from storage.objects where bucket_id='shares' and name=$1 returning id`, [path]);   // what the Storage API runs as the user
  const live = async (path) => (await one(null, `select count(*)::int n from storage.objects where bucket_id='shares' and name=$1`, [path])).n === 1;
  const revoked = async (id) => !!(await one(null, `select revoked_at from share_links where id=$1`, [id])).revoked_at;
  const a = await share(U.foreman, 's31a.pdf'), b = await share(U.foreman, 's31b.pdf');

  await fails(U.foreman, `select revoke_share_link($1)`, [a.id], 'not recorded as revoked while the file (= the signed URL) is alive');
  ok(await live(a.path) && !(await revoked(a.id)), 'and nothing changed');
  for (const [u, who] of [[U.headman, 'member who is not a manager'], [U.outsider, 'outsider']]) {
    ok((await rm(u, a.path)).length === 0 && await live(a.path), `${who} cannot remove the file`);
    await fails(u, `select revoke_share_link($1)`, [a.id], `${who} cannot revoke`);
  }
  let anonErr = null;
  try { await db.exec(`set role anon`); await q(`select revoke_share_link($1)`, [a.id]); } catch (e) { anonErr = e; } finally { await db.exec(`reset role`); }
  ok(!!anonErr && !(await revoked(a.id)), 'not signed in: cannot call it');
  await fails(null, `select revoke_share_link($1)`, [a.id], 'no user id (null) is refused, not let through');

  ok((await rm(U.foreman, a.path)).length === 1 && (await one(U.foreman, `select revoke_share_link($1) r`, [a.id])).r === true && await revoked(a.id), 'owner removes the file, then the link is recorded as revoked');
  ok((await one(U.foreman, `select revoke_share_link($1) r`, [a.id])).r === false, 'a second time is harmless');
  ok((await rm(U.pm, b.path)).length === 1 && (await one(U.pm, `select revoke_share_link($1) r`, [b.id])).r === true, 'the project\'s PM can revoke a member\'s link');

  const victim = `${U.foreman}/victim.pdf`;
  await as(U.foreman, () => q(`insert into storage.objects(bucket_id, name) values ('shares',$1)`, [victim]));
  await fails(U.pm, `insert into share_links(project_id, doc_id, path) values ('p1','i1',$1)`, [victim], 'a link row cannot name a file in someone else\'s folder');
  const own = await share(U.pm, 's31c.pdf');
  await fails(U.pm, `update share_links set path=$1 where id=$2`, [victim, own.id], 'nor be pointed at one later');
  await fails(U.pm, `update share_links set revoked_at=now() where id=$1`, [own.id], 'nor be marked revoked by hand');
  ok((await rm(U.pm, victim)).length === 0 && await live(victim), 'so a PM cannot delete files that were never shared from the project');

  const ev = await rows(U.admin, `select kind, actor, detail from security_events where (detail->>'share_id')::bigint = $1 order by id`, [b.id]);
  ok(ev.length === 2 && ev[0].kind === 'share_created' && ev[0].actor === U.foreman && ev[1].kind === 'share_revoked' && ev[1].actor === U.pm, 'org admin reads who created and who revoked');
  ok((await rows(U.pm, `select id from security_events`)).length === 0 && (await rows(U.foreman, `select id from security_events`)).length === 0, 'nobody else reads the log');
  for (const [sql, m] of [[`insert into security_events(kind) values ('x')`, 'written'], [`update security_events set kind='x'`, 'changed'], [`delete from security_events`, 'deleted']])
    await fails(U.admin, sql, [], `the log cannot be ${m} directly, not even by an admin`);

  // kick_line_notify sends the secret (net.http_post is a stand-in here)
  await db.exec(`create schema if not exists net; create table net.sent(headers jsonb);
    create or replace function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as $$ insert into net.sent values (headers); select 1::bigint $$;`);
  await q(`insert into app_settings(key, value) values ('line_notify_cron_secret','s3cret') on conflict (key) do update set value = excluded.value`);
  await q(`insert into notifications(user_id, kind, title) values ($1,'assign','x')`, [U.pm]);
  await q(`select kick_line_notify()`);
  ok((await one(null, `select headers->>'x-cron-secret' s from net.sent limit 1`))?.s === 's3cret', 'line-notify is called with x-cron-secret');
  await fails(U.pm, `select kick_line_notify()`, [], 'users cannot call it');
  ok((await rows(U.pm, `select value from app_settings where key='line_notify_cron_secret'`).catch(() => [])).length === 0, 'users cannot read the secret');
}
const newer = readdirSync(migDir).some(f => f.startsWith('20261226'));
if (readdirSync(migDir).some(f => f.startsWith('20261225000032'))) { // 032: contractors as contacts, own bookings, history of a check
  console.log('\n[032 contractors, bookings, item_note]');
  if (!newer) {   // 034+ builds on it: run again only while it is the newest
    await db.exec(readFileSync(join(migDir, readdirSync(migDir).find(f => f.startsWith('20261225000032'))), 'utf8'));   // a second run changes nothing
    ok((await one(null, `select qc_schema() v`)).v === 32, '032 re-runs · qc_schema() says 32');
  }
  const P = 'p1', save = (u, id, n, tr) => one(u, `select save_contractor($1,$2,$3,'คุณ ก','081','', $4) v`, [P, id, n, tr]);
  const c = (await save(U.foreman, null, 'หจก. ทดสอบ 32', ['งานระบบ'])).v;
  ok(!!c && (await one(U.foreman, `select phone, trades from contractors where id=$1`, [c])).trades[0] === 'งานระบบ', 'an inspector adds a contractor contact');
  await save(U.foreman, c, 'หจก. ทดสอบ 32', ['งานโครงสร้าง']);
  ok((await one(U.pm, `select trades from contractors where id=$1`, [c])).trades[0] === 'งานระบบ', 'an inspector cannot change the work groups');
  await save(U.pm, c, 'หจก. ทดสอบ 32', ['งานโครงสร้าง']);
  ok((await one(U.pm, `select trades from contractors where id=$1`, [c])).trades[0] === 'งานโครงสร้าง', 'a PM can');
  for (const u of ['headman', 'outsider']) await fails(U[u], `select save_contractor('p1',null,'x${u}')`, [], `${u} cannot add a contractor`);
  await fails(U.foreman, `insert into contractors(project_id,name) values ('p1','ตรง')`, [], 'no direct insert');
  const rq = (u, who, ct) => one(u, `insert into inspection_requests(project_id,title,inspector_id,scheduled_at,contractor_id,status) values ('p1','นัดเอง',$1,now(),$2,'passed') returning id, status`, [who, ct || null]);
  const mine = await rq(U.foreman, U.foreman, c);
  ok(mine.status === 'accepted', 'an inspector books for themselves: accepted at once');
  await as(U.foreman, () => q(`select answer_inspection_request($1,'reschedule','','{}',now() + interval '1 day')`, [mine.id]));
  ok((await one(U.foreman, `select status from inspection_requests where id=$1`, [mine.id])).status === 'accepted', 'moving my own booking keeps it accepted');
  const told = async () => (await one(U.foreman, `select contractor_told_at v from inspection_requests where id=$1`, [mine.id])).v;
  await fails(U.outsider, `select request_told($1)`, [mine.id], 'an outsider cannot say the contractor was told');
  await one(U.foreman, `select request_told($1) v`, [mine.id]);
  ok(!!await told(), 'the one who booked says the contractor was told');
  await as(U.foreman, () => q(`select answer_inspection_request($1,'reschedule','','{}',now() + interval '2 days')`, [mine.id]));
  ok(!await told(), 'a new time must be told again');
  ok((await rq(U.pm, U.foreman2)).status === 'requested', 'a booking for someone else still waits for them');
  await as(U.pm, () => q(`select set_member_roles('p1',$1,array['foreman'])`, [U.foreman2]));
  await fails(U.foreman2, `insert into inspection_requests(project_id,title,inspector_id,scheduled_at) values ('p1','x',$1,now())`, [U.foreman2], 'a foreman (no recheck right) cannot book an inspection for themselves');
  await as(U.foreman, async () => { await q(`insert into inspections(id,project_id,docno) values ('i32','p1','QC-32')`);
    await q(`insert into inspection_items(id,inspection_id,ord,loc,chk,res,due_date,contractor_id) values ('i32.a','i32',0,'ชั้น 3','ระยะหุ้ม','fix',current_date+3,$1)`, [c]); });
  ok((await one(U.pm, `select contractor_id v from inspection_items where id='i32.a'`)).v === c, 'a check carries its contractor with no assignee');
  const note = async (u, k, to, n) => (await one(u, `select item_note('i32.a',$1,$2,$3) v`, [k, to || '', n || ''])).v;
  ok(await note(U.foreman, 'notified', 'แจ้ง-001') === 'ok', 'notified is written');
  const ntf = async () => (await one(null, `select extra->'ntf'->'a' v from inspections where id='i32'`)).v;
  ok(!await ntf(), 'the owner’s app keeps its own mark in the report: the server leaves it alone');
  ok(await note(U.pm, 'notified', '', 'ทวง') === 'ok' && !await ntf(), 'a reminder marks nothing');
  ok(await note(U.pm, 'notified', 'แจ้ง-002') === 'ok' && (await ntf()).n === 'แจ้ง-002' && (await ntf()).ct === c, 'sent by the PM: marked in the report');
  const d = (await one(null, `select (current_date+5)::text v`)).v;
  await fails(U.foreman, `select item_note('i32.a','extend_req','2020-01-01','ช้า')`, [], 'an earlier date is refused');
  await fails(U.foreman, `select item_note('i32.a','extend_req',$1,'')`, [d], 'no reason is refused');
  ok(await note(U.foreman, 'extend_req', d, 'ช่างไม่พอ') === 'ok' && await note(U.foreman, 'extend_req', d, 'ช่างไม่พอ') === 'waiting', 'one open request at a time');
  await fails(U.foreman, `select item_note('i32.a','extend_ok')`, [], 'the inspector cannot approve it');
  for (const u of ['headman', 'outsider']) await fails(U[u], `select item_note('i32.a','notified','x')`, [], `${u} cannot write history`);
  ok(await note(U.pm, 'extend_ok') === 'ok' && (await one(U.pm, `select due_date::text v from inspection_items where id='i32.a'`)).v === d, 'the PM approves: the due date moves');
  ok(await note(U.pm, 'extend_no') === 'none', 'nothing left to answer');
  const d2 = (await one(null, `select (current_date+9)::text v`)).v, d3 = (await one(null, `select (current_date+7)::text v`)).v;
  await note(U.foreman, 'extend_req', d2, 'ฝนตก'); await fails(U.pm, `select item_note('i32.a','extend_ok',$1)`, [d], 'the PM cannot grant the same date as before');
  ok(await note(U.pm, 'extend_ok', d3) === 'ok' && (await one(U.pm, `select due_date::text v from inspection_items where id='i32.a'`)).v === d3, 'the PM may grant fewer days than asked');
  const rx = { item: 'a', res: 'ok', ins: { name: 'x', img: 'data:' } }, sg = async () => (await one(null, `select sign->'rx' v from inspections where id='i32'`)).v || {};
  for (const u of ['headman', 'outsider']) await fails(U[u], `select recheck_sign('i32.a','k1',$1)`, [rx], `${u} cannot sign a recheck`);
  await fails(U.foreman2, `select recheck_sign('i32.a','k1',$1)`, [rx], 'a foreman cannot sign a recheck');
  ok((await one(U.foreman, `select recheck_sign('i32.a','k1',$1) v`, [rx])).v === 'ok' && (await sg()).k1.by === U.foreman && !!(await sg()).k1.srv, 'a signed recheck is kept, with who and the server time');
  await one(U.foreman, `select recheck_sign('i32.a','k1',$1) v`, [{ ...rx, res: 'bad' }]);
  ok((await sg()).k1.res === 'ok', 'and cannot be written over');
  await as(U.foreman, () => q(`select recheck_item('i32.a','ok','เห็นหน้างานแล้ว',array['p/1.jpg'],null)`));
  ok(await note(U.pm, 'notified', 'แจ้ง-009') === 'closed' && await note(U.pm, 'notified', '', 'ผลตรวจซ้ำ') === 'ok', 'a closed check takes only the message that sent its result');
  await fails(U.foreman, `insert into item_events(item_id,inspection_id,project_id,kind) values ('i32.a','i32','p1','notified')`, [], 'no direct insert into the history');
}
if (readdirSync(migDir).some(f => f.startsWith('20261225000033'))) { // 033: photos in messages; what a foreman cannot do, asked straight from the server
  console.log('\n[033 message photos, foreman]');
  if (!newer) {   // 034+ builds on it: run again only while it is the newest
    await db.exec(readFileSync(join(migDir, readdirSync(migDir).find(f => f.startsWith('20261225000033'))), 'utf8'));
    ok((await one(null, `select qc_schema() v`)).v === 33, '033 re-runs · qc_schema() says 33');
  }
  const own = `${U.foreman2}/m33.jpg`, sees = async (u, p) => (await one(u, `select photo_visible($1) v`, [p])).v;
  await q(`insert into channels(id,project_id,name,kind) values ('z33','p1','ชั้น 33','zone')`);
  ok(!await sees(U.pm, own), 'a photo nobody sent is not visible');
  await as(U.foreman2, () => q(`insert into messages(client_id,project_id,channel_id,body,photos) values ('rqp_33','p1','z33','รูปความพร้อม',array[$1])`, [own]));
  ok(await sees(U.pm, own) && await sees(U.foreman, own), 'sent in a message: the people who read the channel see it'); ok(!await sees(U.outsider, own), 'an outsider does not');
  const other = `${U.pm}/secret.jpg`; await as(U.foreman2, () => q(`insert into messages(client_id,project_id,channel_id,body,photos) values ('x33','p1','z33','x',array[$1])`, [other]));
  ok(!await sees(U.foreman2, other), 'naming someone else’s file in a message opens nothing');
  await as(U.foreman2, () => q(`update messages set deleted_at=now() where client_id='rqp_33'`)); ok(!await sees(U.pm, own), 'a deleted message takes its photo with it');
  await q(`insert into channel_access(channel_id,role_id,see) values ('z33','foreman','deny')`);
  ok(!(await rows(U.foreman2, `select id from channels where id='z33'`)).length && !(await rows(U.foreman2, `select id from messages where channel_id='z33'`)).length, 'a floor closed for foremen: neither the sub-item nor its messages');
  /* the check of an inspector, given to the foreman */
  await as(U.foreman, async () => { await q(`insert into inspections(id,project_id,docno) values ('i33','p1','QC-33')`); await q(`insert into inspection_items(id,inspection_id,ord,loc,chk,res,assignee_id) values ('i33.a','i33',0,'ชั้น 3','ระยะหุ้ม','fix',$1)`, [U.foreman2]); });
  ok((await one(U.foreman2, `select report_fixed('i33.a',array[]::text[],'แก้แล้ว') v`)).v === 'ok', 'a foreman says it is fixed');
  await fails(U.foreman2, `select recheck_item('i33.a','ok','','{}',null)`, [], 'but cannot close it');
  await fails(U.foreman2, `select recheck_sign('i33.a','k','{"res":"ok"}'::jsonb)`, [], 'nor sign the recheck');
  await fails(U.foreman2, `select item_note('i33.a','extend_ok')`, [], 'nor move its date');
  ok(!(await rows(U.foreman2, `update inspections set sign='{"done":{"res":"ok"}}' where id='i33' returning id`)).length, 'nor sign the report');
  ok(!(await rows(U.foreman2, `update inspection_items set res='ok' where id='i33.a' returning id`)).length, 'nor change the result');
  const rq = (await as(U.foreman2, () => q(`insert into inspection_requests(project_id,title,inspector_id,scheduled_at) values ('p1','ขอตรวจ 33',$1,now()+interval '1 day') returning id`, [U.foreman]))).rows[0].id;
  for (const a of ['accept', 'pass', 'fail']) await fails(U.foreman2, `select answer_inspection_request($1,$2)`, [rq, a], `nor ${a} the request`);
  await as(U.foreman, () => q(`select answer_inspection_request($1,'reschedule','ผู้ตรวจเสนอเวลาใหม่','{}',now()+interval '2 days')`, [rq]));
  ok((await one(U.foreman2, `select status v from inspection_requests where id=$1`, [rq])).v === 'requested', 'an offered time is not an appointment'); await as(U.foreman, () => q(`select answer_inspection_request($1,'accept')`, [rq]));
  ok((await one(U.foreman2, `select status v from inspection_requests where id=$1`, [rq])).v === 'accepted', 'the inspector accepts');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
