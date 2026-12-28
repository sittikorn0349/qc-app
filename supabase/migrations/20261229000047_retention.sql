-- 047 · how long things are kept, and people who leave (work order 2026-12-25: P2-03, P2-04)
--   10 years after the hand-over of the project, or what the company sets. Nothing is deleted by itself: 90 days before, the admin
--   is told and decides. A project under legal hold is never deleted. The bin is emptied after 30 days by the server's clock.
--   Somebody who leaves is made anonymous; signed reports keep the name and licence they were signed with.
-- Needs 046.

-- 1. projects ---------------------------------------------------------------------------
alter table public.projects add column if not exists legal_hold text;                 -- the reason; null = none
alter table public.projects add column if not exists retention_told_at timestamptz;
alter table public.projects add column if not exists purge_after date;                -- the admin agreed: not before this day
alter table public.projects add column if not exists purge_by uuid;
alter table public.projects drop constraint if exists projects_purge_by_fkey;

create or replace function public.guard_retention() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('authenticated','anon') then       -- only through the functions below
    new.legal_hold := old.legal_hold; new.retention_told_at := old.retention_told_at; new.purge_after := old.purge_after; new.purge_by := old.purge_by;
  end if;
  return new;
end $$;
drop trigger if exists aa_project_retention on public.projects;
create trigger aa_project_retention before update on public.projects for each row execute function public.guard_retention();

create or replace function public.retention_until(p text) returns date
language sql stable security definer set search_path = public, pg_temp as $$
  select (pr.handover_date + make_interval(years => (select greatest(retention_years, 1) from company where id = 1)))::date from projects pr where pr.id = p $$;
create or replace function public.retention_state() returns table (id text, name text, handover date, until date, due boolean, hold text, purge_after date)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.name, p.handover_date, public.retention_until(p.id), coalesce(public.retention_until(p.id) <= (now() at time zone 'Asia/Bangkok')::date + 90, false), p.legal_hold, p.purge_after
    from projects p where public.is_org_admin() order by public.retention_until(p.id) nulls last, p.name $$;

create or replace function public.set_legal_hold(p text, why text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_org_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  update projects set legal_hold = nullif(btrim(coalesce(why, '')), ''), purge_after = case when btrim(coalesce(why, '')) = '' then purge_after end where id = p;
  if not found then raise exception 'no such project' using errcode = '22023'; end if;
  insert into role_audit(project_id, action, target, detail) values (p, 'legal_hold', p, jsonb_build_object('why', why));
end $$;

/* the admin agrees to the deletion of a project whose time is over: typed name, 30 more days, can be taken back */
create or replace function public.agree_purge(p text, p_name text, p_yes boolean default true) returns date
language plpgsql security definer set search_path = public, pg_temp as $$
declare r projects; d date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if not public.is_org_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into r from projects where id = p for update;
  if not found then raise exception 'no such project' using errcode = '22023'; end if;
  if p_yes then
    if r.legal_hold is not null then raise exception 'legal_hold: %', r.legal_hold using errcode = '22023'; end if;
    if coalesce(public.retention_until(p) > d, true) then raise exception 'the project has to be kept until %', public.retention_until(p) using errcode = '22023'; end if;
    if btrim(coalesce(p_name, '')) <> btrim(r.name) then raise exception 'type the name of the project' using errcode = '22023'; end if;
  end if;
  update projects set purge_after = case when p_yes then d + 30 end, purge_by = case when p_yes then auth.uid() end, archived_at = coalesce(archived_at, now()) where id = p;
  insert into role_audit(project_id, action, target, detail) values (p, case when p_yes then 'agree_purge' else 'keep_project' end, p, jsonb_build_object('until', public.retention_until(p)));
  return case when p_yes then d + 30 end;
end $$;

/* the deletion itself: by hand with the service key, after a backup (docs/RETENTION.md). Gives back the files to delete from the storage. */
create table if not exists public.purge_log (id bigint generated always as identity primary key, project_id text not null, name text not null, at timestamptz not null default now(), agreed_by uuid, reports int, files int);
alter table public.purge_log enable row level security; revoke all on public.purge_log from anon, authenticated;
create or replace function public.purge_project(p text) returns setof text
language plpgsql security definer set search_path = public, pg_temp as $$
declare r projects; f text[]; n int;
begin
  select * into r from projects where id = p for update;
  if not found or r.purge_after is null or r.purge_after > (now() at time zone 'Asia/Bangkok')::date or r.legal_hold is not null
     or coalesce(public.retention_until(p) > (now() at time zone 'Asia/Bangkok')::date, true) then raise exception 'not agreed, not due or under legal hold' using errcode = '42501'; end if;
  select coalesce(array_agg(path), '{}') into f from assets where project_id = p;
  select count(*) into n from inspections where project_id = p;
  insert into purge_log(project_id, name, agreed_by, reports, files) values (p, r.name, r.purge_by, n, cardinality(f));
  delete from inspections where project_id = p; delete from evidence_seals where project_id = p; delete from projects where id = p;
  return query select unnest(f);
end $$;

-- 2. every day ---------------------------------------------------------------------------
create or replace function public.retention_daily() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int; r record;
begin
  /* reports 30 days in the bin; a signed one is never emptied */
  update inspections i set purged_at = now() where i.deleted_at < now() - interval '30 days' and i.purged_at is null and i.signed_at is null
    and not exists (select 1 from inspection_signatures s where s.inspection_id = i.id and s.voided_at is null)
    and not exists (select 1 from projects p where p.id = i.project_id and p.legal_hold is not null);
  get diagnostics n = row_count;
  for r in select p.id, p.name, public.retention_until(p.id) till from projects p
            where p.legal_hold is null and p.purge_after is null and p.retention_told_at is null and public.retention_until(p.id) <= (now() at time zone 'Asia/Bangkok')::date + 90 loop
    insert into notifications(user_id, kind, project_id, title, body)
      select id, 'retention', r.id, left('ใกล้ครบระยะเก็บข้อมูล: ' || r.name, 200), 'ครบวันที่ ' || to_char(r.till, 'DD/MM/') || (extract(year from r.till)::int + 543) || ' · ยังไม่มีอะไรถูกลบ รอผู้ดูแลตัดสินใจ'
        from profiles where org_role = 'admin';
    update projects set retention_told_at = now() where id = r.id;
  end loop;
  return n;
end $$;
do $$ begin perform cron.schedule('qc-retention', '20 20 * * *', 'select public.retention_daily()');   -- 03:20 Asia/Bangkok
exception when others then raise notice 'pg_cron not available: %', sqlerrm; end $$;

-- 3. a person asks to be deleted ------------------------------------------------------------
create table if not exists public.deletion_requests (
  id bigint generated always as identity primary key, user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  reason text not null default '' check (length(reason) <= 1000), created_at timestamptz not null default now(),
  state text not null default 'open' check (state in ('open','done','withdrawn')), done_at timestamptz, done_by uuid);
create unique index if not exists deletion_requests_open on public.deletion_requests (user_id) where state = 'open';
alter table public.deletion_requests enable row level security;
drop policy if exists deletion_select on public.deletion_requests;
create policy deletion_select on public.deletion_requests for select to authenticated using (user_id = auth.uid() or public.is_org_admin());
revoke insert, update, delete, truncate on public.deletion_requests from anon, authenticated;
create or replace function public.request_deletion(why text default '', back boolean default false) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if back then update deletion_requests set state = 'withdrawn', done_at = now() where user_id = auth.uid() and state = 'open'; return; end if;
  insert into deletion_requests(user_id, reason) values (auth.uid(), left(btrim(coalesce(why, '')), 1000)) on conflict do nothing;
  if found then
    insert into notifications(user_id, kind, title, body)
      select id, 'delete_request', 'มีคำขอลบบัญชี: ' || public.person_name(auth.uid()), 'ติดต่อกลับภายใน 3 วันทำการ และทำให้เสร็จภายใน 30 วัน' from profiles where org_role = 'admin' and id <> auth.uid();
  end if;
end $$;

alter table public.profiles add column if not exists anonymized_at timestamptz;
create or replace function public.guard_license() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (new.license_no, new.license_type, new.license_expires) is distinct from (old.license_no, old.license_type, old.license_expires) then
    if auth.uid() is not null and auth.uid() <> new.id and new.anonymized_at is null then raise exception 'only the person can change their licence' using errcode = '42501'; end if;
    new.license_confirmed_by := null; new.license_confirmed_at := null;      -- a changed licence has to be confirmed again
  end if;
  return new;
end $$;
create or replace function public.guard_anonymized() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin if current_user in ('authenticated','anon') then new.anonymized_at := old.anonymized_at;
    if old.anonymized_at is not null then raise exception 'the account was deleted' using errcode = '42501'; end if; end if; return new; end $$;
drop trigger if exists aa_profile_anonymized on public.profiles;
create trigger aa_profile_anonymized before update on public.profiles for each row execute function public.guard_anonymized();

/* the rows stay (they belong to the projects), the person goes: name, e-mail, LINE, licence, memberships, sign-in */
create or replace function public.anonymize_user(u uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare t text;
begin
  if not public.is_org_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if u = auth.uid() then return 'self'; end if;
  if not exists (select 1 from profiles where id = u) then return 'gone'; end if;
  if exists (select 1 from profiles where id = u and org_role = 'admin') then return 'admin'; end if;                 -- take the admin role away first
  select string_agg(p.name, ', ') into t from projects p join project_members m on m.project_id = p.id and m.user_id = u and m.role = 'pm'
   where p.archived_at is null and not exists (select 1 from project_members o where o.project_id = p.id and o.user_id <> u and o.role = 'pm');
  if t is not null then return 'last_pm'; end if;
  delete from member_roles where user_id = u; delete from project_members where user_id = u;
  delete from notifications where user_id = u; delete from line_link_codes where user_id = u; delete from channel_reads where user_id = u;
  update profiles set display_name = 'ผู้ใช้ที่ลบบัญชีแล้ว', email = null, line_user_id = null, joined = false, license_no = '', license_type = '', license_expires = null, anonymized_at = now() where id = u;
  begin update auth.users set email = 'deleted-' || u || '@invalid', raw_user_meta_data = '{}' where id = u;
  exception when others then raise warning 'anonymize_user: auth.users %', sqlerrm; end;
  begin execute 'update auth.users set banned_until = ''2999-01-01'', phone = null, encrypted_password = '''' where id = $1' using u;
        execute 'delete from auth.identities where user_id = $1' using u; execute 'delete from auth.sessions where user_id = $1' using u;
  exception when others then raise warning 'anonymize_user: sign-in %', sqlerrm; end;
  update deletion_requests set state = 'done', done_at = now(), done_by = auth.uid() where user_id = u and state = 'open';
  insert into role_audit(project_id, action, target, detail) values (null, 'anonymize_user', u::text, '{}');
  return 'ok';
end $$;

select public.harden_functions();
revoke all on function public.purge_project(text), public.retention_daily() from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function public.purge_project(text) to service_role; end if; end $$;
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''', greatest(public.qc_schema(), 47)); end $$;
