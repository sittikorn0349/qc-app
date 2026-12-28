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

//NEXT
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
