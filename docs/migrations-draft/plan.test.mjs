// Checks for the draft migration 044 on top of supabase/migrations (PGlite, nothing touches a real database). Run:
//   cp docs/migrations-draft/plan.test.mjs tests/ && node tests/plan.test.mjs   (tests/ has @electric-sql/pglite), or set QC_REPO
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const repo = process.env.QC_REPO || join(dirname(fileURLToPath(import.meta.url)), '..'), mig = join(repo, 'supabase/migrations');
const STUBS = readFileSync(join(repo, 'supabase/tests/rls.test.mjs'), 'utf8').match(/const STUBS = `([\s\S]*?)`;/)[1];
const db = new PGlite(); await db.exec(STUBS);
for (const f of readdirSync(mig).filter(f => f.endsWith('.sql')).sort()) await db.exec(readFileSync(join(mig, f), 'utf8'));
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const as = async (uid, sql, p = []) => { await db.exec('reset role'); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid || '']);
  await db.exec(uid ? 'set role authenticated' : 'set role anon'); try { return { rows: (await db.query(sql, p)).rows }; } catch (e) { return { err: e.message }; } finally { await db.exec('reset role'); } };
const PM = '00000000-0000-0000-0000-0000000000a1', IN = '00000000-0000-0000-0000-0000000000a2', OUT = '00000000-0000-0000-0000-0000000000a3';
for (const u of [PM, IN, OUT]) await db.query(`insert into auth.users(id,email) values ($1::uuid, $1::text || '@x.th')`, [u]);
await db.exec(`insert into profiles(id) values ('${PM}') on conflict do nothing; update profiles set org_role='admin' where id='${PM}';
  insert into projects(id,name,created_by) values ('p1','อาคาร','${PM}');
  insert into project_members(project_id,user_id,role) values ('p1','${PM}','pm'),('p1','${IN}','foreman') on conflict do nothing;
  insert into channels(id,project_id,kind,name) values ('z1','p1','zone','โซนทดสอบ 1');
  insert into plan_tasks(id,project_id,name,dur,position,lvl,hold_channel_id) values ('s1','p1','ชั้น 1',5,1,0,null),('t1','p1','เทคาน',5,2,1,'z1'),('t2','p1','ก่ออิฐ',5,3,1,null);`);
const week = '2026-12-21', one = async sql => (await db.query(sql)).rows[0];
const old = await as(PM, `select approve_baseline('p1') i`); ok(!old.err, 'before 044: a baseline without number or reason');

const draft = readFileSync(join(repo, 'docs/migrations-draft/20261225000044_plan_professional.sql'), 'utf8');
await db.exec(draft); await db.exec(draft); ok(true, 'the draft applies on top of the current migrations, and twice');

console.log('[baselines]');
ok((await one(`select no from plan_baselines`)).no === 0, 'the old baseline becomes no. 0');
ok(!(await as(PM, `select approve_baseline('p1','ขยายเวลา',$1::jsonb)`, [JSON.stringify({ r: { t1: ['2026-12-21', '2026-12-25'] } })])).err, 'PM locks no. 1 with a reason');
const b1 = await one(`select * from plan_baselines where no = 1`); ok(b1.reason === 'ขยายเวลา' && b1.dates.r.t1[0] === '2026-12-21' && b1.snapshot.length === 3 && b1.approved_by === PM, 'reason, dates, tasks and approver are kept');
ok(/say why/.test((await as(PM, `select approve_baseline('p1','  ','{}'::jsonb)`)).err), 'no reason → refused');
ok(!(await as(PM, `select approve_baseline('p1')`)).err && (await one(`select max(no) n from plan_baselines`)).n === 2, 'older app versions still work and are numbered');
ok((await as(IN, `select approve_baseline('p1','x','{}'::jsonb)`)).err && (await as(OUT, `select approve_baseline('p1','x','{}'::jsonb)`)).err && (await as(null, `select approve_baseline('p1','x','{}'::jsonb)`)).err, 'only someone with the baseline permission');
ok((await as(IN, `select add_baseline('p1','x','{}'::jsonb)`)).err, 'the inner function is not callable');
ok((await one(`select detail from role_audit where action='approve_baseline' and detail->>'no'='1'`)).detail.reason === 'ขยายเวลา', 'recorded in the audit log');

console.log('[hold points]');
ok(!(await as(PM, `update plan_tasks set pct=40 where id='t1'`)).err, 'nothing open in the hold zone → % goes up');
await db.exec(`insert into inspections(id,project_id,channel_id,owner_id,work,insp_date) values ('i1','p1','z1','${IN}','เหล็ก','2026-12-22'); insert into inspection_items(id,inspection_id,chk,res) values ('i1.a','i1','ระยะหุ้ม','bad');`);
const no = await as(PM, `update plan_tasks set pct=100 where id='t1'`); ok(/จุดหยุดตรวจ/.test(no.err || '') && +(await one(`select pct from plan_tasks where id='t1'`)).pct === 40, 'open item in the hold zone → 100% refused, even for the PM: ' + no.err);
ok(!(await as(PM, `update plan_tasks set pct=30 where id='t1'`)).err && !(await as(PM, `update plan_tasks set name='เทคาน ชั้น 1' where id='t1'`)).err, 'lowering % and other edits stay possible');
ok(!(await as(PM, `update plan_tasks set pct=100 where id='t2'`)).err, 'a task without a hold point is not affected');
await db.exec(`update plan_tasks set pct=0 where id='t2'; insert into plan_commitments(task_id,week,user_id) values ('t1','${week}','${IN}'),('t2','${week}','${IN}')`);
ok((await as(IN, `select answer_commitment('t1','${week}','done') a`)).rows?.[0].a === 'held' && (await one(`select state from plan_commitments where task_id='t1'`)).state === 'assigned', '“done” on a held task → held, and nothing is written');
ok((await as(IN, `select answer_commitment('t1','${week}','blocked','รอเหล็ก') a`)).rows?.[0].a === 'ok', 'reporting an obstacle still works');
await db.exec(`update inspection_items set rres='ok' where id='i1.a'`);
ok((await as(IN, `select answer_commitment('t1','${week}','done') a`)).rows?.[0].a === 'ok' && +(await one(`select pct from plan_tasks where id='t1'`)).pct === 100, 'recheck passed → done, 100%');
await db.exec(`insert into inspection_requests(id,project_id,title,hold,requested_by,inspector_id,scheduled_at,task_id,status) values ('r1','p1','ตรวจก่อนก่อ',true,'${PM}','${IN}',now(),'s1','requested')`);
ok((await as(PM, `update plan_tasks set pct=10 where id='t2'`)).err, 'a pending H request on the summary task holds its sub-tasks');
await db.exec(`update inspection_requests set status='passed' where id='r1'`);
ok(!(await as(PM, `update plan_tasks set pct=10 where id='t2'`)).err, 'the request passed → free');
ok((await as(PM, `insert into plan_tasks(id,project_id,name,dur,position,lvl,pct) values ('t3','p1','งานใหม่',1,4,1,100)`)).err === undefined, 'a new finished task without a hold point is accepted');
ok((await as(IN, `select task_is_held('t1')`)).err, 'the check is not callable from outside');
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
