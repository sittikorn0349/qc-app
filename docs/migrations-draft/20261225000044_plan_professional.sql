-- DRAFT 044: numbered baselines with a reason and frozen dates; hold points enforced on the server for plan %.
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
-- Same rule as the app: the task, or a summary task above it, waits for an H request that has not passed,
-- or for a hold zone that still has open items.
create or replace function public.task_is_held(t text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
      select 1 from public.task_holds(t) h(ch) join channels hc on hc.id = h.ch
        join inspections i on i.project_id = hc.project_id and i.deleted_at is null
        join inspection_items it on it.inspection_id = i.id
       where it.res in ('fix','bad') and coalesce(it.rres, '') <> 'ok' and coalesce(it.status, '') <> 'carried'
         and (it.zone_id = hc.id or i.channel_id = hc.id or btrim(it.loc) = hc.name or it.loc like hc.name || ' · %'))
    or exists (
      select 1 from (select distinct on (r.task_id) r.status from inspection_requests r
                      where r.hold and r.status <> 'cancelled' and r.task_id in (select public.task_lineage(t))
                      order by r.task_id, r.created_at desc) q   -- the latest request per task decides
       where q.status in ('requested','accepted','failed'));
$$;
revoke all on function public.task_is_held(text) from public, anon, authenticated;

-- % may not go up while a hold point is open, whoever writes it and from whichever screen. AFTER, so that a new row is
-- already there for task_holds / task_lineage. Corrections downwards stay possible.
create or replace function public.plan_pct_hold() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.pct > (case when tg_op = 'INSERT' then 0 else old.pct end) and public.task_is_held(new.id) then
    raise exception 'จุดหยุดตรวจของงาน “%” ยังไม่ผ่าน จึงเพิ่ม %% ไม่ได้', new.name using errcode = 'P0001', hint = 'plan_hold';
  end if;
  return null;
end $$;
revoke all on function public.plan_pct_hold() from public, anon, authenticated;
drop trigger if exists plan_tasks_hold on public.plan_tasks;
create trigger plan_tasks_hold after insert or update of pct on public.plan_tasks
  for each row execute function public.plan_pct_hold();

-- answering a weekly promise: 'held' comes back before anything is written (it used to be written first)
create or replace function public.answer_commitment(t text, w date, st text, why text default '', progress numeric default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare d date := (now() at time zone 'Asia/Bangkok')::date; pc numeric;
begin
  if not exists (select 1 from plan_commitments where task_id = t and week = w and user_id = auth.uid()) then
    raise exception 'not your task' using errcode = '42501'; end if;
  if st not in ('promised','declined','blocked','done') then raise exception 'bad state'; end if;
  if st in ('declined','blocked') and btrim(coalesce(why, '')) = '' then raise exception 'say why' using errcode = '22023'; end if;
  if st in ('promised','done') and public.task_is_held(t) then return 'held'; end if;
  update plan_commitments set state = st, blocker = case when st in ('declined','blocked') then why else blocker end, updated_at = now()
   where task_id = t and week = w;
  pc := case when st = 'done' then 100 when progress is not null then greatest(0, least(100, progress)) end;
  if pc is not null then
    update plan_tasks set pct = pc,
           astart  = case when pc > 0 and astart is null then d else astart end,
           afinish = case when pc >= 100 then coalesce(afinish, d) else null end,
           updated_at = now()
     where id = t;
  end if;
  return 'ok';
end $$;

-- qc_schema() is left alone: 032-043 may not be installed yet, and the app compares it with their numbers.
-- The app finds out by itself whether approve_baseline(p, why, dates) exists.
