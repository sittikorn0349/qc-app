-- Seller's back office (หลังบ้านคนขาย): customers, money, server checks, backup reports, log.
-- NOT part of the app's own migrations: it runs only on the seller's own Supabase project (for now qc-test), never on a
-- customer's database. It lives in schema `seller`, which the API does not expose; the page reaches it only through the
-- public.seller_* functions, and every one of those starts with seller.guard(): signed in, listed in seller.owners, and
-- past the second step (authenticator app, aal2). It holds no customer photos, reports or people's names from the app.
-- Safe to run again.
create schema if not exists seller;
revoke all on schema seller from public, anon, authenticated;

create table if not exists seller.owners (user_id uuid primary key references auth.users(id) on delete cascade, added_at timestamptz not null default now());
create table if not exists seller.settings (
  id            int primary key default 1 check (id = 1),
  setup_hash    text,                                   -- sha256 of the one-time code that makes the first owner
  own_ref       text,                                   -- the project this runs in: its usage is read directly
  blocked_refs  text[] not null default '{}',           -- projects that may not be registered yet (the live one)
  proj_month    int not null default 990   check (proj_month between 0 and 1000000),    -- baht, before VAT; not confirmed by the owner yet
  proj_year     int not null default 9900  check (proj_year between 0 and 1000000),
  org_month     int not null default 3490  check (org_month between 0 and 1000000),
  org_year      int not null default 34900 check (org_year between 0 and 1000000),
  first_cost    int not null default 850   check (first_cost between 0 and 1000000),    -- servers: the first customer (25 USD)
  next_cost     int not null default 340   check (next_cost between 0 and 1000000)      -- and each one after it (10 USD)
);
insert into seller.settings (id) values (1) on conflict do nothing;

create table if not exists seller.customers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) between 1 and 120),
  contact     text not null default '' check (length(contact) <= 120),
  phone       text not null default '' check (length(phone) <= 60),
  plan        text not null default 'trial' check (plan in ('trial', 'project', 'org')),
  quota       int  not null default 1 check (quota between 1 and 200),
  paid_until  date not null,
  ref         text unique check (ref ~ '^[a-z]{20}$'),  -- the customer's own Supabase project; null = not made yet
  api_key     text check (length(api_key) <= 400),      -- its public (publishable) key, only to ask "are you up?"
  report_hash text unique,                              -- sha256 of the key its nightly backup reports with
  created_at  timestamptz not null default now()
);
create table if not exists seller.payments (
  id          bigint generated always as identity primary key,
  customer_id uuid not null references seller.customers(id) on delete restrict,
  at          timestamptz not null default now(),
  amount      int  not null check (amount > 0),
  period      text not null check (period in ('m', 'y')),
  was_until   date not null,
  now_until   date not null,
  voided_at   timestamptz
);
create table if not exists seller.checks (customer_id uuid primary key references seller.customers(id) on delete cascade, at timestamptz not null, ok boolean not null, ms int);
create table if not exists seller.usage (
  customer_id uuid primary key references seller.customers(id) on delete cascade, at timestamptz not null,
  projects int not null, people int not null, inspections int not null, db_bytes bigint not null, file_bytes bigint not null, last_work timestamptz);
create table if not exists seller.backups (
  id bigint generated always as identity primary key, customer_id uuid not null references seller.customers(id) on delete cascade,
  at timestamptz not null default now(), ok boolean not null, bytes bigint, note text not null default '');
create index if not exists backups_customer on seller.backups (customer_id, at desc);
create table if not exists seller.log (id bigint generated always as identity primary key, at timestamptz not null default now(), actor uuid default auth.uid(), what text not null);

alter table seller.owners enable row level security;    alter table seller.settings enable row level security;
alter table seller.customers enable row level security; alter table seller.payments enable row level security;
alter table seller.checks enable row level security;    alter table seller.usage enable row level security;
alter table seller.backups enable row level security;   alter table seller.log enable row level security;
revoke all on all tables in schema seller from public, anon, authenticated;

create or replace function seller.log_locked() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'the log cannot be changed' using errcode = '42501'; end $$;
drop trigger if exists log_locked on seller.log;
create trigger log_locked before update or delete or truncate on seller.log for each statement execute function seller.log_locked();

create or replace function seller.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
create or replace function seller.sha(t text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;
create or replace function seller.note(t text) returns void language sql set search_path = '' as $$ insert into seller.log (what) values (left(t, 400)) $$;

create or replace function seller.guard() returns void language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from seller.owners where user_id = auth.uid()) then
    raise exception 'seller: not allowed' using errcode = '42501'; end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then raise exception 'seller: second step needed' using errcode = '42501'; end if;
end $$;

-- who am I: the page asks this first, to know which screen to show
create or replace function public.seller_me() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('owner', exists (select 1 from seller.owners where user_id = auth.uid()), 'aal2', coalesce(auth.jwt() ->> 'aal', '') = 'aal2') $$;

-- the first owner: the one-time code works once, and only after the second step is set up
create or replace function public.seller_claim(p_code text) returns boolean language plpgsql security definer set search_path = '' as $$
declare h text;
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then raise exception 'seller: second step needed' using errcode = '42501'; end if;
  select setup_hash into h from seller.settings where id = 1 for update;
  if h is null or h <> seller.sha(btrim(coalesce(p_code, ''))) then return false; end if;
  insert into seller.owners (user_id) values (auth.uid()) on conflict do nothing;
  update seller.settings set setup_hash = null where id = 1;
  perform seller.note('ตั้งบัญชีเจ้าของหลังบ้าน');
  return true;
end $$;

create or replace function seller.price(p_plan text, p_quota int, p_period text) returns int language sql stable set search_path = '' as $$
  select case p_plan when 'project' then p_quota * case p_period when 'y' then s.proj_year else s.proj_month end
                     when 'org' then case p_period when 'y' then s.org_year else s.org_month end else 0 end
  from seller.settings s where s.id = 1 $$;

create or replace function public.seller_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform seller.guard();
  return jsonb_build_object(
    'today', seller.today(),
    'prices', (select to_jsonb(s) - 'id' - 'setup_hash' - 'own_ref' - 'blocked_refs' from seller.settings s where id = 1),
    'customers', coalesce((select jsonb_agg((to_jsonb(c) - 'report_hash' - 'api_key') || jsonb_build_object(
        'days', c.paid_until - seller.today(), 'month', seller.price(c.plan, c.quota, 'm'), 'year', seller.price(c.plan, c.quota, 'y'),
        'reports', c.report_hash is not null,
        'check', (select to_jsonb(k) - 'customer_id' from seller.checks k where k.customer_id = c.id),
        'usage', (select to_jsonb(u) - 'customer_id' from seller.usage u where u.customer_id = c.id),
        'backups', coalesce((select jsonb_agg(to_jsonb(b) - 'customer_id' order by b.at desc)
                      from (select * from seller.backups where customer_id = c.id order by at desc limit 7) b), '[]')) order by c.created_at)
      from seller.customers c), '[]'),
    'payments', coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object('name', p.name, 'last', p.last) order by p.id desc) from (
      select y.*, c.name, y.id = max(y.id) filter (where y.voided_at is null) over (partition by y.customer_id) as last
      from seller.payments y join seller.customers c on c.id = y.customer_id order by y.id desc limit 100) p), '[]'),
    'log', coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'what', l.what) order by l.id desc) from (select * from seller.log order by id desc limit 100) l), '[]'));
end $$;

create or replace function public.seller_customer_save(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; v_plan text := coalesce(p ->> 'plan', 'trial'); v_quota int;
        v_name text := btrim(coalesce(p ->> 'name', '')); v_ref text := nullif(btrim(coalesce(p ->> 'ref', '')), ''); old seller.customers;
begin
  perform seller.guard();
  v_quota := case v_plan when 'project' then coalesce((p ->> 'quota')::int, 1) when 'org' then 8 else 1 end;
  if v_ref = any (select unnest(blocked_refs) from seller.settings) then raise exception 'seller: blocked project' using errcode = '42501'; end if;
  if v_id is null then
    insert into seller.customers (name, contact, phone, plan, quota, paid_until, ref, api_key)
    values (v_name, btrim(coalesce(p ->> 'contact', '')), btrim(coalesce(p ->> 'phone', '')), v_plan, v_quota, seller.today() + 30, v_ref, nullif(btrim(coalesce(p ->> 'api_key', '')), ''))
    returning id into v_id;
    perform seller.note('เพิ่มลูกค้า ' || v_name);
  else
    select * into old from seller.customers where id = v_id for update;
    if old.id is null then raise exception 'seller: no such customer' using errcode = 'P0002'; end if;
    -- buying keeps the days that are left; nobody goes back to a free trial after paying
    if v_plan = 'trial' and old.plan <> 'trial' then raise exception 'seller: no way back to trial' using errcode = '22023'; end if;
    if v_quota < coalesce((select projects from seller.usage where customer_id = v_id), 0) then raise exception 'seller: quota below use' using errcode = '22023'; end if;
    update seller.customers set name = v_name, contact = btrim(coalesce(p ->> 'contact', '')), phone = btrim(coalesce(p ->> 'phone', '')), plan = v_plan, quota = v_quota,
      ref = case when p ? 'ref' then v_ref else ref end, api_key = case when p ? 'api_key' then nullif(btrim(p ->> 'api_key'), '') else api_key end where id = v_id;
    if old.ref is not null and p ? 'ref' and v_ref is distinct from old.ref then   -- another server: what was measured no longer applies
      delete from seller.checks where customer_id = v_id; delete from seller.usage where customer_id = v_id; end if;
    perform seller.note('แก้ข้อมูลลูกค้า ' || v_name || case when old.plan <> v_plan or old.quota <> v_quota then ' (เปลี่ยนแพ็กเกจ)' else '' end);
  end if;
  return v_id;
end $$;

create or replace function public.seller_pay(p_customer uuid, p_period text) returns date language plpgsql security definer set search_path = '' as $$
declare c seller.customers; amt int; till date;
begin
  perform seller.guard();
  if p_period is null or p_period not in ('m', 'y') then raise exception 'seller: period' using errcode = '22023'; end if;
  select * into c from seller.customers where id = p_customer for update;
  if c.id is null then raise exception 'seller: no such customer' using errcode = 'P0002'; end if;
  amt := seller.price(c.plan, c.quota, p_period);
  if amt <= 0 then raise exception 'seller: nothing to pay on this plan' using errcode = '22023'; end if;
  till := (greatest(c.paid_until, seller.today()) + case p_period when 'y' then interval '1 year' else interval '1 month' end)::date;
  insert into seller.payments (customer_id, amount, period, was_until, now_until) values (c.id, amt, p_period, c.paid_until, till);
  update seller.customers set paid_until = till where id = c.id;
  perform seller.note('รับเงิน ' || to_char(amt, 'FM999,999,999') || ' บาท จาก ' || c.name);
  return till;
end $$;

-- a payment noted by mistake: only the newest one, and it stays in the list, marked
create or replace function public.seller_pay_void(p_payment bigint) returns void language plpgsql security definer set search_path = '' as $$
declare y seller.payments; c seller.customers;
begin
  perform seller.guard();
  select * into y from seller.payments where id = p_payment;
  select * into c from seller.customers where id = y.customer_id for update;
  if c.id is null or not exists (select 1 from seller.payments where id = p_payment and voided_at is null)
     or exists (select 1 from seller.payments where customer_id = c.id and voided_at is null and id > p_payment) then
    raise exception 'seller: only the newest payment' using errcode = '22023'; end if;
  update seller.payments set voided_at = now() where id = p_payment;
  update seller.customers set paid_until = y.was_until where id = c.id;
  perform seller.note('ยกเลิกรายการรับเงิน ' || to_char(y.amount, 'FM999,999,999') || ' บาท ของ ' || c.name);
end $$;

create or replace function public.seller_prices_save(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform seller.guard();
  update seller.settings set proj_month = coalesce((p ->> 'proj_month')::int, proj_month), proj_year = coalesce((p ->> 'proj_year')::int, proj_year),
    org_month = coalesce((p ->> 'org_month')::int, org_month), org_year = coalesce((p ->> 'org_year')::int, org_year),
    first_cost = coalesce((p ->> 'first_cost')::int, first_cost), next_cost = coalesce((p ->> 'next_cost')::int, next_cost) where id = 1;
  perform seller.note('แก้ราคาขายและค่าเซิร์ฟเวอร์');
end $$;

-- counts only: no names, photos or reports leave a customer's database
create or replace function seller.usage_here() returns jsonb language plpgsql stable set search_path = '' as $$
declare r jsonb;
begin
  if to_regclass('public.inspections') is null then return null; end if;
  execute $q$ select jsonb_build_object('projects', (select count(*) from public.projects where archived_at is null), 'people', (select count(*) from public.profiles where joined),
    'inspections', (select count(*) from public.inspections), 'db_bytes', pg_database_size(current_database()),
    'file_bytes', (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects), 'last_work', (select max(updated_at) from public.inspections)) $q$ into r;
  return r;
end $$;

-- Edge Function seller-ops works with the owner's own sign-in: it asks here what to do, and hands the result back here
create or replace function public.seller_ops_target(p_customer uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform seller.guard();
  return (select jsonb_build_object('ref', c.ref, 'api_key', c.api_key, 'here', c.ref = s.own_ref)
    from seller.customers c, seller.settings s where c.id = p_customer and c.ref is not null and not c.ref = any (s.blocked_refs));
end $$;

create or replace function public.seller_ops_result(p_customer uuid, p_ok boolean, p_ms int, p_usage jsonb default null) returns void language plpgsql security definer set search_path = '' as $$
declare u jsonb := p_usage;
begin
  perform seller.guard();
  insert into seller.checks (customer_id, at, ok, ms) values (p_customer, now(), p_ok, p_ms) on conflict (customer_id) do update set at = now(), ok = excluded.ok, ms = excluded.ms;
  if u is null and exists (select 1 from seller.customers c, seller.settings s where c.id = p_customer and c.ref = s.own_ref) then u := seller.usage_here(); end if;
  if u is null then return; end if;
  insert into seller.usage (customer_id, at, projects, people, inspections, db_bytes, file_bytes, last_work)
  values (p_customer, now(), (u ->> 'projects')::int, (u ->> 'people')::int, (u ->> 'inspections')::int, (u ->> 'db_bytes')::bigint, (u ->> 'file_bytes')::bigint, (u ->> 'last_work')::timestamptz)
  on conflict (customer_id) do update set at = now(), projects = excluded.projects, people = excluded.people, inspections = excluded.inspections,
    db_bytes = excluded.db_bytes, file_bytes = excluded.file_bytes, last_work = excluded.last_work;
end $$;

create or replace function public.seller_ops_log(p_customer uuid, p_what text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform seller.guard();
  if p_what <> 'restart' then raise exception 'seller: unknown' using errcode = '22023'; end if;
  perform seller.note('เริ่มเซิร์ฟเวอร์ใหม่ของ ' || (select name from seller.customers where id = p_customer));
end $$;

-- nightly backups report here with a key of their own (shown once, stored hashed). The key can only add a report line.
create or replace function public.seller_report_key(p_customer uuid) returns text language plpgsql security definer set search_path = '' as $$
declare k text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform seller.guard();
  update seller.customers set report_hash = seller.sha(k) where id = p_customer;
  if not found then raise exception 'seller: no such customer' using errcode = 'P0002'; end if;
  perform seller.note('ออกกุญแจรายงานผลสำรองข้อมูลของ ' || (select name from seller.customers where id = p_customer));
  return k;
end $$;
create or replace function public.seller_backup_report(p_key text, p_ok boolean, p_bytes bigint default null, p_note text default '') returns boolean language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  select id into c from seller.customers where report_hash = seller.sha(coalesce(p_key, ''));
  if c is null or p_ok is null then return false; end if;
  if (select count(*) from seller.backups where customer_id = c and at > now() - interval '1 day') >= 20 then return false; end if;
  insert into seller.backups (customer_id, ok, bytes, note) values (c, p_ok, p_bytes, left(coalesce(p_note, ''), 200));
  delete from seller.backups where customer_id = c and at < now() - interval '400 days';
  return true;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname = 'public' and p.proname like 'seller\_%') or n.nspname = 'seller' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname like 'seller\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.proname = 'seller_backup_report' then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop; end $$;
