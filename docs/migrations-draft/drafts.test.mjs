// Checks for the draft migrations 041, 046, 048 on top of 001–040 (and of 040 itself) (PGlite). Run from a folder that has @electric-sql/pglite:
//   MIG_DIR=<folder with 001–038 + the drafts> node drafts.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const migDir = process.env.MIG_DIR;
const STUBS = readFileSync(new URL('../../supabase/tests/rls.test.mjs', import.meta.url), 'utf8').match(/const STUBS = `([\s\S]*?)`;/)[1];
const db = new PGlite(); await db.exec(STUBS);
for (const f of readdirSync(migDir).filter(f => f.endsWith('.sql')).sort()) await db.exec(readFileSync(join(migDir, f), 'utf8'));
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m) };
const as = async (uid, sql, p = []) => { await db.exec('reset role'); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid || '']);
  await db.exec(uid ? 'set role authenticated' : 'set role anon'); try { return { rows: (await db.query(sql, p)).rows } } catch (e) { return { err: e.message } } finally { await db.exec('reset role') } };
const PM = '00000000-0000-0000-0000-0000000000a1', IN = '00000000-0000-0000-0000-0000000000a2', OUT = '00000000-0000-0000-0000-0000000000a3', NEW = '00000000-0000-0000-0000-0000000000a4', VW = '00000000-0000-0000-0000-0000000000a5', FM = '00000000-0000-0000-0000-0000000000a6';
for (const u of [PM, IN, OUT, NEW, VW, FM]) await db.query(`insert into auth.users(id,email) values ($1::uuid, $1::text || '@x.th')`, [u]);
await db.exec(`insert into profiles(id) values ('${PM}') on conflict do nothing; update profiles set org_role='admin' where id='${PM}';`);   // only an org admin creates projects (001)
await db.exec(`insert into projects(id,name,created_by) values ('p1','อาคาร 4 ชั้น','${PM}');
  insert into project_members(project_id,user_id,role) values ('p1','${PM}','pm'),('p1','${IN}','foreman'),('p1','${FM}','foreman'),('p1','${VW}','viewer');
  -- roles are given explicitly: since 034 a bare 'foreman' is a site foreman, who may not add drawings or sign as inspector
  insert into member_roles(project_id,user_id,role_id) values ('p1','${PM}','pm'),('p1','${IN}','qc'),('p1','${FM}','foreman'),('p1','${VW}','everyone') on conflict do nothing;
  insert into projects(id,name,created_by,archived_at) values ('px','โครงการอื่น','${PM}',now());
  insert into project_members(project_id,user_id,role) values ('px','${OUT}','pm');
  insert into channels(id,project_id,kind,name) values ('chx','px','zone','ชั้น 9') on conflict do nothing;
  insert into inspections(id,project_id,owner_id,work,insp_date) values ('i1','p1','${IN}','เหล็กคาน-พื้น ชั้น 2','2026-12-23');`);

console.log('[048 consents]');
ok(!(await as(IN, `insert into policy_consents(doc,version) values ('privacy','1.0')`)).err, 'a user records own consent');
ok((await as(IN, `insert into policy_consents(user_id,doc,version) values ('${PM}','terms','1.0')`)).err, 'cannot record for someone else');
ok((await as(PM, `select * from policy_consents`)).rows.length === 0, 'others do not see it');
await as(IN, `delete from policy_consents`); await as(IN, `update policy_consents set version='9'`);
ok((await as(IN, `select version from policy_consents`)).rows.map(r => r.version).join() === '1.0', 'cannot be changed or deleted');

console.log('[040 drawings]');
ok(!(await as(IN, `insert into drawings(id,project_id,sheet_no,name) values ('d1','p1','A-102','ผังพื้นชั้น 2')`)).err, 'member adds a sheet');
ok((await as(OUT, `insert into drawings(project_id,name) values ('p1','x')`)).err, 'outsider cannot add');
ok(!(await as(IN, `insert into drawing_revisions(id,drawing_id,rev,asset) values ('r1','d1','A','p1/plan.pdf')`)).err, 'member uploads a revision');
ok(!(await as(IN, `insert into drawing_areas(revision_id,kind,label,shape) values ('r1','room','ห้องน้ำ 4','[[0.1,0.1],[0.2,0.1],[0.2,0.2]]')`)).err, 'member draws an area');
ok((await as(IN, `insert into drawing_areas(revision_id,kind,shape) values ('r1','room','[[0,0],[1,1]]')`)).err, 'an area needs 3 points');
ok((await as(OUT, `select * from drawing_areas`)).rows.length === 0 && (await as(OUT, `select * from drawings`)).rows.length === 0, 'outsider sees nothing');
await as(IN, `update drawings set name='y' where id='d1'`); ok((await as(PM, `select name from drawings where id='d1'`)).rows[0].name === 'ผังพื้นชั้น 2', 'only the PM renames a sheet');
ok((await as(PM, `update drawings set name='ผังพื้นชั้น 2 (แก้)' where id='d1' returning id`)).rows.length === 1, 'PM renames');

ok((await as(VW, `insert into drawings(project_id,name) values ('p1','v')`)).err && (await as(VW, `select * from drawings`)).rows.length === 1, 'a viewer reads but cannot add (dw_upload)');
ok((await as(VW, `insert into drawing_areas(revision_id,kind,shape) values ('r1','room','[[0,0],[1,1],[0,1]]')`)).err, 'a viewer cannot draw an area');
ok((await as(FM, `insert into drawings(project_id,name) values ('p1','f')`)).err, 'a site foreman cannot add either');
ok((await as(IN, `insert into drawings(project_id,name,created_by) values ('p1','z','${PM}')`)).err, 'cannot add in someone else\'s name');
ok((await as(IN, `insert into drawings(project_id,name,floor_id) values ('p1','z','chx')`)).err, 'a floor of another project is refused');
await db.exec(`insert into drawings(id,project_id,name,created_by) values ('dx','px','แบบอื่น','${OUT}')`);
ok((await as(IN, `update drawing_revisions set drawing_id='dx' where id='r1'`)).err, 'own revision cannot be moved into another project');

console.log('[041 seals]');
const sha = 'a'.repeat(64);
await db.exec(`insert into inspection_items(id,inspection_id,chk,res) values ('i1.a','i1','ระยะหุ้ม','ok')`);
ok((await as(IN, `select seal_report('i1',$1)`, [sha])).err?.includes('not signed'), 'an unsigned report cannot be sealed');
await db.exec(`update profiles set display_name='วิศวกร ก.' where id='${IN}'`);
const sign = async role => (await as(IN, `select sign_report('i1',$1,report_sha('i1'),'data:image/png;base64,x','ผู้รับเหมา ข.') r`, [role]));
{ const r = await sign('inspector'); ok(r.rows?.[0].r === 'ok', 'the inspector signs (036)' + (r.err ? ' — ' + r.err : '')); }
ok((await as(VW, `select seal_report('i1',$1)`, [sha])).err, 'a viewer cannot seal');
const c1 = (await as(IN, `select seal_report('i1',$1) c`, [sha])).rows[0].c;
ok(/^[0-9A-F]{12}$/.test(c1), 'member seals a signed report → code ' + c1);
ok((await as(OUT, `select seal_report('i1',$1)`, [sha])).err, 'outsider cannot seal');
ok((await as(IN, `insert into evidence_seals(code,project_id,inspection_id,sha256) values ('X','p1','i1',$1)`, [sha])).err, 'no direct insert');
let v = (await as(null, `select * from verify_seal($1)`, [c1.toLowerCase()])).rows[0];
ok(v && v.project === 'อาคาร 4 ชั้น' && v.signer === 'วิศวกร ก.' && v.changed_after === false && v.superseded_by === null, 'anyone verifies by code: matches');
ok((await as(null, `select report_digest('i1')`)).err && (await as(IN, `select report_digest('i1')`)).err, 'the content hash function is not callable from outside');
await db.exec(`update inspections set folder_id='f' where id='i1'`);
ok((await as(null, `select * from verify_seal($1)`, [c1])).rows[0].changed_after === false, 'moving the report to a folder is not a change');
ok((await as(IN, `select seal_report('i1',$1) c`, [sha])).rows[0].c === c1, 'sealing the same version again gives the same code');
await sign('contractor');
ok((await as(null, `select * from verify_seal($1)`, [c1])).rows[0].changed_after === false, 'the contractor signing later is not a change');
await db.exec(`update inspection_items set res='bad' where id='i1.a'`);
ok((await as(null, `select * from verify_seal($1)`, [c1])).rows[0].changed_after === true, 'an item changed right after sealing → shown');
ok((await as(IN, `select seal_report('i1',$1)`, ['b'.repeat(64)])).err?.includes('not signed'), 'the changed report has to be signed again first');
await sign('inspector'); await sign('contractor');
const c2 = (await as(IN, `select seal_report('i1',$1) c`, ['b'.repeat(64)])).rows[0].c;
ok((await as(null, `select * from verify_seal($1)`, [c1])).rows[0].superseded_by === c2, 'corrected version supersedes the old seal');
ok((await as(null, `select * from verify_seal('NOPE')`)).rows.length === 0, 'unknown code → nothing');

console.log('[046 plan]');
ok((await as(PM, `select * from plan_limits()`)).rows[0].plan === 'org', 'existing company keeps working (org, large quota)');
await db.exec(`update company set plan='free', billing_note='test'`);
await db.exec(`update profiles set joined=true where id='${NEW}'`);
ok((await as(PM, `insert into projects(id,name) values ('p2','บ้าน 2 ชั้น')`)).err?.includes('plan_limit_projects'), 'free: a 2nd active project is refused by the server');
ok((await as(PM, `update projects set archived_at=null where id='px'`)).err?.includes('plan_limit_projects'), 'free: reopening an archived project is refused too');
ok((await as(null, `select * from plan_limits()`)).err, 'plan limits are not readable without signing in');
ok((await as(PM, `select set_member_roles('p1','${NEW}',array['everyone'])`)).err?.includes('plan_limit_people'), 'free: a 3rd person is refused');
await db.exec(`update company set plan='team', project_quota=2, trial_ends_at=now()+interval '30 days'`);
{ const r = await as(PM, `insert into projects(id,name) values ('p2','บ้าน 2 ชั้น')`); ok(!r.err, 'trial of team plan: 2nd project allowed' + (r.err ? ' — ' + r.err : '')); }
ok(!(await as(PM, `select set_member_roles('p1','${NEW}',array['everyone'])`)).err, 'team plan: people unlimited');
await db.exec(`update company set trial_ends_at=now()-interval '1 day'`);
ok((await as(PM, `select * from plan_limits()`)).rows[0].plan === 'free', 'trial over → free (existing data untouched)');
ok((await as(PM, `select count(*)::int n from projects`)).rows[0].n === 3, 'nothing removed when over the limit');
ok((await as(null, `select qc_schema() v`)).rows[0].v === 48, 'qc_schema() = 48');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
