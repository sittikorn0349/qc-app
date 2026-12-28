-- 046 · what the company has paid for (work order 2026-12-25: P2-01, P2-06, P0-13 of the old list)
--   trial 30 days · team = so many projects at a time · org = more of them. There is no free plan.
--   After the trial, or 7 days after the paid period, the whole company is read-only: seeing and exporting stays possible, nothing is lost.
--   An archived project is read-only too. The seller sets the plan (service_role), never the company itself.
-- Needs 045. Companies that work with the app today go on as they are: org, no limit, no end date.
alter table public.company add column if not exists project_quota int check (project_quota >= 0);    -- null = no limit
alter table public.company add column if not exists trial_until date;
alter table public.company add column if not exists paid_until date;
alter table public.company add column if not exists price_month int check (price_month >= 0);          -- what this company pays, shown to its admin; null = not shown
alter table public.company add column if not exists invoice_url text;
alter table public.company add column if not exists sales_url text;                                     -- where “ต่ออายุ” leads (LINE of the seller)
alter table public.company add column if not exists join_open boolean not null default false;           -- joining with the company code; off = invitation links only

do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.company'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%plan%' and pg_get_constraintdef(oid) not like '%progress_every%' loop
    execute format('alter table public.company drop constraint %I', c); end loop;
  if exists (select 1 from public.company where plan not in ('trial','team','org')) then
    if exists (select 1 from public.projects) then update public.company set plan = 'org', project_quota = null, paid_until = null, trial_until = null;
    else update public.company set plan = 'trial', project_quota = 1, trial_until = (now() at time zone 'Asia/Bangkok')::date + 30; end if;
  end if;
  alter table public.company add constraint company_plan_check check (plan in ('trial','team','org'));
  alter table public.company alter column plan set default 'trial';
end $$;

/* the company's own settings are the app's to write; the plan, the code and the quota are not */
revoke insert, update, delete, truncate on public.company from anon, authenticated;
revoke select on public.company from anon, authenticated;
grant select (id, name, plan, seats, share_max_days, standards, retention_years, progress_every, look_weeks, join_open) on public.company to authenticated;
grant update (name, share_max_days, standards, retention_years, progress_every, look_weeks, join_open) on public.company to authenticated;

create or replace function public.effective_plan() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select case
      when c.plan = 'trial' and c.trial_until is not null and c.trial_until < (now() at time zone 'Asia/Bangkok')::date then 'readonly'
      when c.plan <> 'trial' and c.paid_until is not null and c.paid_until + 7 < (now() at time zone 'Asia/Bangkok')::date then 'readonly'
      else c.plan end from company c where c.id = 1), 'readonly') $$;

/* may anything be written in this project? null project = something of the whole company */
create or replace function public.can_write(p text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.effective_plan() <> 'readonly' and not exists (select 1 from projects where id = p and archived_at is not null) $$;

/* one guard for every table, for writes of the app and of functions alike. Jobs of the server (no user) pass. */
create or replace function public.write_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare j jsonb; p text;
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  j := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  if public.effective_plan() = 'readonly' then
    raise exception 'readonly: the plan of the company has ended' using errcode = 'P0001'; end if;
  p := j ->> 'project_id';
  if p is null and j ? 'inspection_id' then select project_id into p from inspections where id = j ->> 'inspection_id'; end if;
  if p is null and j ? 'task_id' then select project_id into p from plan_tasks where id = j ->> 'task_id'; end if;
  if p is not null and exists (select 1 from projects where id = p and archived_at is not null) then
    raise exception 'readonly: the project is closed' using errcode = 'P0001'; end if;
  return coalesce(new, old);
end $$;
do $$
declare t text;
begin
  for t in select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'
     and table_name not in ('company','app_settings','profiles','projects','notifications','line_link_codes','channel_reads','message_acks','role_audit','security_events','role_review',
       'project_members','member_roles','project_removals','project_invites','share_links','evidence_seals','doc_counters','plan_progress_daily','assets','public_holidays','inspection_items_deleted','message_edits',
       'item_events','inspection_events','hold_events','doc_events') loop
    execute format('drop trigger if exists a0_write_guard on public.%I', t);
    execute format('create trigger a0_write_guard before insert or update or delete on public.%I for each row execute function public.write_guard()', t);
  end loop;
end $$;
drop policy if exists storage_not_readonly on storage.objects;
create policy storage_not_readonly on storage.objects as restrictive for insert to authenticated with check (bucket_id = 'shares' or public.effective_plan() <> 'readonly');

-- projects and people ---------------------------------------------------------------------
create or replace function public.guard_plan_project() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare q int; n int;
begin
  if tg_op = 'UPDATE' then
    if auth.uid() is not null and public.effective_plan() = 'readonly' then raise exception 'readonly: the plan of the company has ended' using errcode = 'P0001'; end if;
    if old.archived_at is not null and new.archived_at is not null and auth.uid() is not null then raise exception 'readonly: the project is closed' using errcode = 'P0001'; end if;
    if not (old.archived_at is not null and new.archived_at is null) then return new; end if;                -- opened again: counts like a new one
  elsif new.archived_at is not null then return new; end if;
  if public.effective_plan() = 'readonly' then raise exception 'readonly: the plan of the company has ended' using errcode = 'P0001'; end if;
  perform 1 from company where id = 1 for update;                                                            -- two at once must not both pass the count
  select project_quota into q from company where id = 1;
  select count(*) into n from projects where archived_at is null and id <> new.id;
  if n >= q then raise exception 'plan_limit_projects: % of % projects in use', n, q using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists a0_plan_project on public.projects;
create trigger a0_plan_project before insert or update on public.projects for each row execute function public.guard_plan_project();
create or replace function public.guard_plan_member() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null and not public.can_write(new.project_id) then raise exception 'readonly: nobody can be added now' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists a0_plan_member on public.project_members;
create trigger a0_plan_member before insert on public.project_members for each row execute function public.guard_plan_member();
drop trigger if exists a0_plan_invite on public.project_invites;
create trigger a0_plan_invite before insert on public.project_invites for each row execute function public.guard_plan_member();

-- what the screens show --------------------------------------------------------------------
/* everybody: whether it is read-only, and why · the admin and PMs: quota and dates · the admin: the money */
create or replace function public.plan_state() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c company; adm boolean := public.is_org_admin(); e text := public.effective_plan(); o jsonb; d date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if auth.uid() is null then return null; end if;
  select * into c from company where id = 1;
  o := jsonb_build_object('plan', c.plan, 'readonly', e = 'readonly', 'until', case when c.plan = 'trial' then c.trial_until else c.paid_until end,
    'grace', c.plan <> 'trial' and c.paid_until < d and e <> 'readonly', 'sales', c.sales_url, 'name', c.name);
  if adm or exists (select 1 from project_members where user_id = auth.uid() and role = 'pm') then
    o := o || jsonb_build_object('quota', c.project_quota, 'used', (select count(*) from projects where archived_at is null));
  end if;
  if adm then
    o := o || jsonb_build_object('admin', true, 'price', c.price_month, 'invoice', c.invoice_url, 'projects',
      coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'closed', p.archived_at is not null,
         'people', (select count(*) from project_members m where m.project_id = p.id)) order by p.archived_at is not null, p.name) from projects p), '[]'),
      'asked', (select jsonb_build_object('want', want, 'at', created_at) from plan_requests where done_at is null order by created_at desc limit 1));
  end if;
  return o;
end $$;
create table if not exists public.plan_requests (
  id bigint generated always as identity primary key, want text not null check (want in ('renew','more','org','quote')), note text not null default '' check (length(note) <= 500),
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), done_at timestamptz);
alter table public.plan_requests enable row level security;                       -- read by the seller only (service_role)
revoke all on public.plan_requests from anon, authenticated;
create or replace function public.request_plan(p_want text, p_note text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (public.is_org_admin() or exists (select 1 from project_members where user_id = auth.uid() and role = 'pm')) then raise exception 'not allowed' using errcode = '42501'; end if;
  if exists (select 1 from plan_requests where want = p_want and done_at is null and created_at > now() - interval '1 day') then return; end if;
  insert into plan_requests(want, note) values (p_want, left(coalesce(p_note, ''), 500));
end $$;
/* the seller's side: only with the service key */
create or replace function public.set_company_plan(p_plan text, p_quota int, p_trial date, p_paid date, p_price int default null, p_invoice text default null, p_sales text default null) returns void
language sql security definer set search_path = public, pg_temp as $$
  update company set plan = p_plan, project_quota = p_quota, trial_until = p_trial, paid_until = p_paid, price_month = p_price,
         invoice_url = coalesce(p_invoice, invoice_url), sales_url = coalesce(p_sales, sales_url) where id = 1;
  update plan_requests set done_at = now() where done_at is null $$;

-- joining with the company code ---------------------------------------------------------------
create or replace function public.new_join_code() returns text language sql volatile set search_path = public, pg_temp as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 31), 1) || case when i in (3, 7) then '-' else '' end, '' order by i)
    from (select decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex') b) x, generate_series(0, 11) i $$;
alter table public.company alter column join_code set default public.new_join_code();
update public.company set join_code = public.new_join_code() where length(join_code) < 12;
create or replace function public.rotate_join_code() returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text := public.new_join_code();
begin
  if not public.is_org_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  update company set join_code = c where id = 1; return c;
end $$;
create table if not exists public.join_tries (user_id uuid not null, at timestamptz not null default now());
create index if not exists join_tries_user on public.join_tries (user_id, at);
alter table public.join_tries enable row level security; revoke all on public.join_tries from anon, authenticated;
create or replace function public.join_company(code text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not coalesce((select join_open from company where id = 1), false) then raise exception 'join_closed: ask the PM for an invitation link' using errcode = '42501'; end if;
  if (select count(*) from join_tries where user_id = auth.uid() and at > now() - interval '1 hour') >= 5 then raise exception 'too many tries, wait an hour' using errcode = '42501'; end if;
  insert into join_tries(user_id) values (auth.uid()); delete from join_tries where at < now() - interval '2 days';
  if not exists (select 1 from company where upper(btrim(join_code)) = upper(btrim(code))) then return false; end if;
  update profiles set joined = true where id = auth.uid();
  return true;
end $$;

select public.harden_functions();
revoke all on function public.set_company_plan(text, int, date, date, int, text, text), public.new_join_code() from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function public.set_company_plan(text, int, date, date, int, text, text) to service_role; grant all on public.plan_requests to service_role; end if; end $$;
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''', greatest(public.qc_schema(), 46)); end $$;
