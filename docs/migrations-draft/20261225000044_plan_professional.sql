-- DRAFT 044: numbered baselines with a reason and frozen dates. Hold points for plan % are in 037.
-- Not in supabase/migrations/ on purpose: nothing runs it until the owner approves (it changes the production database).
-- Additive: old app versions keep working (approve_baseline(p) stays). Number 044 is the one reserved in the IT work order.

-- 1. baselines ---------------------------------------------------------------------
alter table public.plan_baselines add column if not exists no int;
alter table public.plan_baselines add column if not exists reason text not null default '';
alter table public.plan_baselines add column if not exists dates jsonb;
comment on column public.plan_baselines.dates is 'start/finish of every task and the calendar as approved, worked out by the app; null = locked before 044';
update public.plan_baselines b set no = n.rn - 1
  from (select id, row_number() over (partition by project_id order by approved_at, id) rn from public.plan_baselines) n
 where n.id = b.id and b.no is null;
create unique index if not exists plan_baselines_no on public.plan_baselines (project_id, no);

create or replace function public.add_baseline(p text, why text, dates jsonb) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare i bigint; k int;
begin
  if not public.has_perm(p, 'pl_baseline') then raise exception 'needs the permission อนุมัติแผนฐาน' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('plan_baseline:' || p));   -- two approvals at once must not get the same number
  select coalesce(max(b.no) + 1, 0) into k from plan_baselines b where b.project_id = p;
  insert into plan_baselines(project_id, approved_by, no, reason, dates, snapshot)
    select p, auth.uid(), k, btrim(coalesce(why, '')), add_baseline.dates, coalesce(jsonb_agg(to_jsonb(t) order by t.position), '[]')
      from plan_tasks t where t.project_id = p
  returning id into i;
  insert into role_audit(project_id, action, target, detail)
    values (p, 'approve_baseline', i::text, jsonb_build_object('no', k, 'reason', btrim(coalesce(why, ''))));
  return i;
end $$;
revoke all on function public.add_baseline(text, text, jsonb) from public, anon, authenticated;

create or replace function public.approve_baseline(p text) returns bigint   -- app versions before 044
language sql security definer set search_path = public, pg_temp as $$ select public.add_baseline(p, '', null) $$;

create or replace function public.approve_baseline(p text, why text, dates jsonb) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if btrim(coalesce(why, '')) = '' then raise exception 'say why' using errcode = '22023'; end if;
  if jsonb_typeof(dates) is distinct from 'object' then raise exception 'bad dates' using errcode = '22023'; end if;
  return public.add_baseline(p, why, dates);
end $$;
revoke all on function public.approve_baseline(text, text, jsonb) from public, anon;
grant execute on function public.approve_baseline(text, text, jsonb) to authenticated;

-- 2. hold points -------------------------------------------------------------------
-- Not here any more: migration 037 (Phase 0) already refuses plan % and weekly answers while a task is held, with stricter
-- rules (every topic released from a signed report). This file must not redefine task_is_held(), answer_commitment() or the
-- trigger plan_tasks_hold: that would undo 037. Run it after 038.

-- qc_schema() is left alone: 039-043 may not be installed yet, and the app compares it with their numbers.
-- The app finds out by itself whether approve_baseline(p, why, dates) exists.
