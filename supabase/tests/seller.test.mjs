// Seller's back office (seller/db/001_seller.sql): who gets in, money, checks, backup reports, the log.
//   cd tests && npm i && cp ../supabase/tests/seller.test.mjs . && node seller.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const SQL = process.env.SELLER_SQL || [join(here, '../seller/db/001_seller.sql'), join(here, '../../seller/db/001_seller.sql')].find(existsSync);
const STUBS = `create role anon nologin; create role authenticated nologin; grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant all on functions to anon, authenticated;
create schema auth; grant usage on schema auth to anon, authenticated; create table auth.users (id uuid primary key);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
create schema storage; create table storage.objects (metadata jsonb);
create table public.projects (id text, archived_at timestamptz); create table public.profiles (joined boolean); create table public.inspections (updated_at timestamptz);`;
const OWN = '00000000-0000-0000-0000-00000000000a', OTH = '00000000-0000-0000-0000-00000000000b';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log(c ? '  ✓' : '  ✗', m); };
const db = new PGlite();
await db.exec(STUBS); await db.exec(`insert into auth.users values ('${OWN}'), ('${OTH}')`);
const sql = readFileSync(SQL, 'utf8'); await db.exec(sql); await db.exec(sql); ok(true, 'the file runs, twice');
await db.exec(`update seller.settings set setup_hash = seller.sha('CODE-1'), own_ref = 'aaaaaaaaaaaaaaaaaaaa', blocked_refs = '{bbbbbbbbbbbbbbbbbbbb}'`);
async function as(u, aal, q, p, role = u ? 'authenticated' : 'anon') {
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [u ? JSON.stringify({ sub: u, aal }) : '']); await db.exec(`set role ${role}`);
  try { const r = (await db.query(q, p)).rows[0]; return r && Object.values(r)[0]; } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false)`); }
}
const own = (q, p) => as(OWN, 'aal2', q, p);
const no = async (f, m, re) => { try { await f(); ok(false, m); } catch (e) { ok(!re || re.test(e.message), m + ' (' + e.message + ')'); } };

console.log('getting in');
await no(() => as(OWN, 'aal1', `select public.seller_claim('CODE-1')`), 'claim without the second step', /second step/);
ok(await as(OTH, 'aal2', `select public.seller_claim('wrong')`) === false, 'a wrong code makes nobody owner');
ok(await own(`select public.seller_claim('CODE-1')`) === true, 'the right code makes the owner');
ok(await as(OTH, 'aal2', `select public.seller_claim('CODE-1')`) === false, 'the code works once');
ok(await as(OTH, 'aal2', `select public.seller_claim(null)`) === false, 'no code, after it was used: nobody');
const fns = (await db.query(`select p.oid::regprocedure::text sig, p.proname from pg_proc p where pronamespace = 'public'::regnamespace and proname like 'seller\\_%'`)).rows;
for (const f of fns.filter(f => !/seller_(me|claim|backup_report)$/.test(f.proname))) {
  const n = (f.sig.match(/\((.*)\)/)[1].split(',').filter(Boolean)).map(t => 'null::' + t).join(',');
  await no(() => as(OTH, 'aal2', `select public.${f.proname}(${n})`), f.proname + ' refuses another account', /not allowed/);
  await no(() => as(OWN, 'aal1', `select public.${f.proname}(${n})`), f.proname + ' refuses the owner without the second step', /second step/);
  await no(() => as(null, null, `select public.${f.proname}(${n})`), f.proname + ' is closed to visitors', /permission denied/);
}
for (const t of ['owners', 'settings', 'customers', 'payments', 'checks', 'usage', 'backups', 'log']) await no(() => own(`select count(*) from seller.${t}`), 'even the owner cannot read seller.' + t + ' directly', /permission denied/);
await no(() => own(`select seller.usage_here()`), 'inner functions are closed', /permission denied/);

console.log('customers and money');
const save = p => own(`select public.seller_customer_save($1)`, [p]);
const state = () => own('select public.seller_state()');
const a = await save({ name: ' บจก. หนึ่ง ', contact: 'ก', plan: 'trial', ref: 'aaaaaaaaaaaaaaaaaaaa', api_key: 'pk' });
let s = await state(), c = s.customers[0];
ok(c.name === 'บจก. หนึ่ง' && c.days === 30 && c.quota === 1 && c.month === 0, 'a new customer gets a 30-day trial of one project');
ok(!('api_key' in c) && !('report_hash' in c) && !('setup_hash' in s.prices), 'keys and hashes stay out of the answer');
await no(() => save({ name: '  ' }), 'a customer needs a name');
await no(() => save({ name: 'x', ref: 'BAD' }), 'a malformed server code', /customers_ref_check/);
await no(() => save({ name: 'x', ref: 'bbbbbbbbbbbbbbbbbbbb' }), 'the live project is refused', /blocked/);
await no(() => save({ name: 'x', ref: 'aaaaaaaaaaaaaaaaaaaa' }), 'one server, one customer', /customers_ref_key/);
await no(() => own(`select public.seller_pay($1,'m')`, [a]), 'no payment during a trial', /nothing to pay/);
await save({ id: a, name: 'บจก. หนึ่ง', plan: 'project', quota: 3 }); s = await state(); c = s.customers[0];
ok(c.month === 2970 && c.year === 29700 && c.days === 30 && c.ref === 'aaaaaaaaaaaaaaaaaaaa', 'buying keeps the days left and the server: 3 projects = 2,970');
await no(() => save({ id: a, name: 'บจก. หนึ่ง', plan: 'trial' }), 'no way back to a trial', /back to trial/);
const until0 = c.paid_until;
await own(`select public.seller_pay($1,'m')`, [a]); await own(`select public.seller_pay($1,'y')`, [a]); s = await state();
const exp = (await db.query(`select ((($1::date + interval '1 month')::date + interval '1 year')::date)::text d`, [until0])).rows[0].d;
ok(s.customers[0].paid_until === exp && s.payments[0].amount === 29700 && s.payments[1].amount === 2970, 'paying adds a month, then a year, after the days left');
ok(s.payments[0].last === true && s.payments[1].last === false, 'only the newest payment can be undone');
await no(() => own('select public.seller_pay_void($1)', [s.payments[1].id]), 'an older payment', /newest/);
await own('select public.seller_pay_void($1)', [s.payments[0].id]); await own('select public.seller_pay_void($1)', [s.payments[1].id]); s = await state();
ok(s.customers[0].paid_until === until0 && s.payments.every(p => p.voided_at), 'undoing both gives the old date back and keeps the lines');
await no(() => own('select public.seller_pay_void($1)', [s.payments[1].id]), 'undone twice', /newest/);
await no(() => own('select public.seller_pay_void(999)'), 'a payment that does not exist', /newest/);
await db.exec(`update seller.customers set paid_until = seller.today() - 40`); await own(`select public.seller_pay($1,'m')`, [a]); s = await state();
ok(s.customers[0].days >= 28 && s.customers[0].days <= 31, 'paying late counts from today');
await own(`select public.seller_prices_save('{"proj_month":1000}')`); s = await state();
ok(s.prices.proj_month === 1000 && s.prices.org_month === 3490 && s.customers[0].month === 3000 && s.payments[0].amount === 2970, 'a new price leaves old payments alone');
await no(() => own(`select public.seller_prices_save('{"proj_month":-1}')`), 'a negative price');

console.log('servers and backups');
await db.exec(`insert into public.projects values ('1', null), ('2', null), ('3', now()); insert into public.profiles values (true), (false); insert into public.inspections values (now()); insert into storage.objects values ('{"size":"1500"}')`);
ok((await own('select public.seller_ops_target($1)', [a])).here === true, 'the check knows its own project');
await own('select public.seller_ops_result($1,true,120,null)', [a]); s = await state(); c = s.customers[0];
ok(c.check.ok && c.check.ms === 120 && c.usage.projects === 2 && c.usage.people === 1 && c.usage.file_bytes === 1500, 'a check stores the answer and the counts');
await no(() => save({ id: a, name: 'บจก. หนึ่ง', plan: 'project', quota: 1 }), 'fewer projects than in use', /quota below use/);
await no(() => own(`select public.seller_ops_log($1,'drop')`, [a]), 'only known actions are logged', /unknown/);
ok(await as(null, null, `select public.seller_backup_report('nope', true)`) === false, 'a report with a wrong key is ignored');
ok(await as(null, null, `select public.seller_backup_report(null, true)`) === false, 'a report without a key is ignored');
const k1 = await own('select public.seller_report_key($1)', [a]);
ok(k1.length === 64 && await as(null, null, `select public.seller_backup_report($1, false, null, 'disk')`, [k1]) === true, 'the nightly backup can report');
s = await state(); ok(s.customers[0].reports && s.customers[0].backups[0].ok === false && s.customers[0].backups[0].note === 'disk', 'and the owner sees it');
const k2 = await own('select public.seller_report_key($1)', [a]);
ok(await as(null, null, `select public.seller_backup_report($1, true)`, [k1]) === false && await as(null, null, `select public.seller_backup_report($1, true)`, [k2]) === true, 'a new key ends the old one');
for (let i = 0; i < 25; i++) await as(null, null, `select public.seller_backup_report($1, true)`, [k2]);
ok((await db.query('select count(*)::int n from seller.backups')).rows[0].n === 20, 'at most 20 reports a day');
await save({ id: a, name: 'บจก. หนึ่ง', plan: 'project', quota: 3, ref: 'cccccccccccccccccccc' }); s = await state();
ok(s.customers[0].usage === null && s.customers[0].check === null, 'another server: the old measurements go');
await no(() => db.exec('delete from seller.log'), 'the log cannot be deleted', /cannot be changed/);
await no(() => db.exec(`update seller.log set what = ''`), 'or changed', /cannot be changed/);
ok(s.log.length > 8 && s.log.some(l => /รับเงิน 2,970 บาท/.test(l.what)), 'everything that changed something is in the log');
console.log(`seller: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
