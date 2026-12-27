-- 046 (W20): plan limits on the existing single company row (one Supabase project = one customer company, migration 006).
--   free     1 active project, 2 people with access
--   team     "รายโครงการ": project_quota active projects, people unlimited
--   org      "บริษัท": project_quota active projects (default 8), people unlimited
-- Over the limit, new projects / new members are refused by the server (not only hidden in the app). Nothing existing
-- is removed or locked here; the app shows over-quota projects read-only. A trial is a 'team' plan with trial_ends_at;
-- after it the effective plan is 'free'. Additive only. qc_schema() → 46.
alter table public.company
  add column if not exists project_quota int not null default 1 check (project_quota >= 0),
  add column if not exists trial_ends_at timestamptz,
  add column if not exists paid_until    timestamptz,
  add column if not exists billing_note  text not null default '';

create or replace function public.effective_plan() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when c.plan = 'free' then 'free'
    when c.trial_ends_at is not null and c.trial_ends_at > now() then c.plan
    when c.paid_until is not null and c.paid_until > now() - interval '7 days' then c.plan   -- 7 days' grace
    when c.paid_until is null and c.trial_ends_at is null then c.plan                       -- set by hand, no end date
    else 'free' end
  from company c where c.id = 1 $$;
revoke execute on function public.effective_plan() from public, anon;
grant execute on function public.effective_plan() to authenticated;

create or replace function public.plan_limits() returns table(plan text, projects int, people int, active_projects int, people_now int)
language sql stable security definer set search_path = public, pg_temp as $$
  select public.effective_plan(),
         case public.effective_plan() when 'free' then 1 else (select project_quota from company where id = 1) end,
         case public.effective_plan() when 'free' then 2 else null end,
         (select count(*)::int from projects where archived_at is null),
         (select count(distinct user_id)::int from project_members) $$;
revoke execute on function public.plan_limits() from public, anon;
grant execute on function public.plan_limits() to authenticated;

create or replace function public.guard_plan_project() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare l record;
begin
  if new.archived_at is not null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('plan_quota'));   -- two at once must not both pass the count
  select * into l from public.plan_limits();
  if l.active_projects >= l.projects then
    raise exception 'plan_limit_projects: แผน % เปิดใช้งานได้ % โครงการ', l.plan, l.projects using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists plan_project_guard on public.projects;
create trigger plan_project_guard before insert on public.projects for each row execute function public.guard_plan_project();
-- reopening an archived project counts like a new one
drop trigger if exists plan_project_reopen_guard on public.projects;
create trigger plan_project_reopen_guard before update of archived_at on public.projects for each row
  when (old.archived_at is not null and new.archived_at is null) execute function public.guard_plan_project();

create or replace function public.guard_plan_member() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare l record;
begin
  perform pg_advisory_xact_lock(hashtext('plan_quota'));
  select * into l from public.plan_limits();
  if l.people is not null and not exists (select 1 from project_members where user_id = new.user_id)
     and l.people_now >= l.people then
    raise exception 'plan_limit_people: แผน % มีผู้ใช้ได้ % คน', l.plan, l.people using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists plan_member_guard on public.project_members;
create trigger plan_member_guard before insert on public.project_members for each row execute function public.guard_plan_member();

-- existing companies: keep working exactly as now (no limit) until the owner sets a plan — 'org' with a large quota
update public.company set plan = 'org', project_quota = greatest(project_quota, 1000),
       billing_note = 'ตั้งค่าเริ่มต้นโดย 046: ไม่จำกัด จนกว่าเจ้าของจะตั้งแผน'
 where id = 1 and billing_note = '';

-- never lowers the number, whatever order the later files are run in; harden_functions() comes from 034
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''',
  greatest(public.qc_schema(), 46)); end $$;
select public.harden_functions();
