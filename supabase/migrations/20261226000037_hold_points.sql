-- 037 · Phase 0 security (P0-05): hold points (H) are held by the server (owner's decisions 8-2, 8-3).
-- NOT run on the live database until the owner approves. qc_schema() → 37. Safe to run again. Needs 035 and 036.
--
--   · one row per plan task and topic says whether it is held. Every topic of a task must be released, not just the newest request.
--   · task_is_held() is the one place that answers "may this work go on?": the plan's %, "done"/"promised", pour permits and the
--     request for the next step all ask it.
--   · a hold point is released only by an inspector, from a signed report with no defect left open along its follow-up reports.
--     A PM no longer records pass / fail. Cancelling a request releases nothing.
--   · a point that is opened again after it passed puts the hold back.

create table if not exists public.task_hold_points (
  task_id     text not null references public.plan_tasks(id) on delete cascade,
  topic       text not null,
  project_id  text not null references public.projects(id) on delete cascade,
  request_id  text references public.inspection_requests(id) on delete set null,     -- the request that decides now
  status      text not null default 'held' check (status in ('held','released')),
  created_at  timestamptz not null default now(),
  released_at timestamptz,
  released_by uuid references auth.users(id) on delete set null,
  primary key (task_id, topic)
);
create index if not exists task_hold_points_request on public.task_hold_points(request_id);
create table if not exists public.hold_events (
  id          bigint generated always as identity primary key,
  project_id  text not null references public.projects(id) on delete cascade,
  task_id     text not null,
  topic       text not null,
  request_id  text,
  actor       uuid default auth.uid() references auth.users(id) on delete set null,
  event       text not null check (event in ('held','released','reopened','waived')),
  note        text not null default '',
  created_at  timestamptz not null default now()
);
alter table public.task_hold_points enable row level security;
alter table public.hold_events enable row level security;
revoke all on public.task_hold_points, public.hold_events from public, anon, authenticated;
grant select on public.task_hold_points, public.hold_events to authenticated;
drop policy if exists task_hold_points_select on public.task_hold_points;
create policy task_hold_points_select on public.task_hold_points for select to authenticated using (public.can_see_project(project_id));
drop policy if exists hold_events_select on public.hold_events;
create policy hold_events_select on public.hold_events for select to authenticated using (public.can_see_project(project_id));

alter table public.inspection_requests add column if not exists replaces_request_id text references public.inspection_requests(id) on delete set null;

create index if not exists inspections_meta_req on public.inspections((meta ->> 'req')) where meta ->> 'req' is not null;
create index if not exists inspections_meta_revof on public.inspections((meta ->> 'revOf')) where meta ->> 'revOf' is not null;

create or replace function public.hold_topic(cat text, title text, loc text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select lower(coalesce(nullif(btrim(cat), ''), btrim(title)) || ' · ' || btrim(coalesce(loc, ''))) $$;

-- ---------------------------------------------------------------------
-- 1. is this work held?
-- ---------------------------------------------------------------------
-- a hold point of the task or of the group it is in, or an open defect in the zone the plan names as its hold zone
create or replace function public.task_is_held(t text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from task_hold_points h where h.status = 'held' and h.task_id in (select public.task_lineage(t)))
      or exists (select 1 from public.task_holds(t) h(ch) join channels hc on hc.id = h.ch
                   join inspections i on i.project_id = hc.project_id and i.deleted_at is null
                   join inspection_items it on it.inspection_id = i.id
                  where it.res in ('fix','bad') and coalesce(it.status, '') not in ('approved','carried')
                    and (it.zone_id = hc.id or i.channel_id = hc.id or btrim(it.loc) = hc.name or it.loc like hc.name || ' · %')) $$;

-- the reports of a request: linked by it or started from it, and every revision after them; only the newest of each line counts
create or replace function public.request_reports(r text) returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive q as (select id, project_id, inspection_id from inspection_requests where id = r),
  linked as (
    select i.id, i.project_id from inspections i join q on i.project_id = q.project_id
     where i.deleted_at is null and (i.id = q.inspection_id or i.meta ->> 'req' = q.id)
    union
    select n.id, n.project_id from inspections n join linked l on n.meta ->> 'revOf' = l.id and n.project_id = l.project_id where n.deleted_at is null)
  select l.id from linked l where not exists (select 1 from linked l2 join inspections n on n.id = l2.id where n.meta ->> 'revOf' = l.id) $$;

-- why a request may not pass yet: null = it may. 'no_report' | 'not_signed' | 'open_defects'
create or replace function public.task_hold_blockers(r text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ids text[];
begin
  ids := array(select public.request_reports(r));
  if cardinality(ids) = 0 then return 'no_report'; end if;
  if exists (select 1 from inspections i where i.id = any(ids) and (i.signed_at is null or not exists (
       select 1 from inspection_signatures s where s.inspection_id = i.id and s.role = 'inspector' and s.voided_at is null))) then return 'not_signed'; end if;
  -- a defect carried into a follow-up report is judged where it is now
  if exists (select 1 from inspection_items it
              cross join lateral (select e.status from inspection_items e where e.defect_id = it.defect_id and e.project_id = it.project_id
                                   order by e.round desc, e.updated_at desc limit 1) last
              where it.inspection_id = any(ids) and it.res in ('fix','bad') and last.status is distinct from 'approved') then return 'open_defects'; end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- 2. requests
-- ---------------------------------------------------------------------
-- separate from guard_inspection_request() (032 has its own version of that one). "b": after it.
create or replace function public.request_rules() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_inspector(new.project_id, new.inspector_id) then
      raise exception 'the chosen person is not an inspector of this project' using errcode = '42501';
    end if;
    if new.replaces_request_id is not null and not exists (
         select 1 from inspection_requests r where r.id = new.replaces_request_id and r.project_id = new.project_id and r.task_id is not distinct from new.task_id) then
      new.replaces_request_id := null;
    end if;
    -- the step before is not released: its inspection comes first
    if auth.uid() is not null and new.task_id is not null and exists (
         select 1 from plan_tasks t cross join lateral jsonb_array_elements(case when jsonb_typeof(t.preds) = 'array' then t.preds else '[]'::jsonb end) e
          where t.id = new.task_id and jsonb_typeof(e) = 'object' and e ->> 'id' is not null and coalesce(nullif(e ->> 'type', ''), 'FS') = 'FS'
            and public.task_is_held(e ->> 'id')) then
      raise exception 'the step before is still held: its inspection has to pass first' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists inspection_requests_rules on public.inspection_requests;
create trigger inspection_requests_rules before insert on public.inspection_requests for each row execute function public.request_rules();

-- the hold point follows the request
create or replace function public.request_hold_sync() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare tp text; h record;
begin
  if not new.hold or new.task_id is null then return null; end if;
  if tg_op = 'INSERT' then
    tp := public.hold_topic(new.cat, new.title, new.loc);
    if new.replaces_request_id is not null then
      select topic into tp from task_hold_points where task_id = new.task_id and request_id = new.replaces_request_id;
      tp := coalesce(tp, public.hold_topic(new.cat, new.title, new.loc));
    end if;
    insert into task_hold_points(task_id, topic, project_id, request_id) values (new.task_id, tp, new.project_id, new.id)
      on conflict (task_id, topic) do update set request_id = excluded.request_id, status = 'held', released_at = null, released_by = null;
    insert into hold_events(project_id, task_id, topic, request_id, event) values (new.project_id, new.task_id, tp, new.id, 'held');
    return null;
  end if;
  if new.status is not distinct from old.status or new.status not in ('passed','failed') then return null; end if;   -- cancelling changes nothing
  for h in select * from task_hold_points where request_id = new.id for update loop
    if new.status = 'passed' and h.status = 'held' then
      update task_hold_points set status = 'released', released_at = now(), released_by = auth.uid() where task_id = h.task_id and topic = h.topic;
      insert into hold_events(project_id, task_id, topic, request_id, event, note) values (h.project_id, h.task_id, h.topic, new.id, 'released', new.result_note);
    elsif new.status = 'failed' and h.status = 'released' then
      update task_hold_points set status = 'held', released_at = null, released_by = null where task_id = h.task_id and topic = h.topic;
      insert into hold_events(project_id, task_id, topic, request_id, event, note) values (h.project_id, h.task_id, h.topic, new.id, 'reopened', new.result_note);
    end if;
  end loop;
  return null;
end $$;

-- existing requests: each topic of a task is decided by its newest request that was not cancelled
insert into public.task_hold_points(task_id, topic, project_id, request_id, status, released_at, released_by)
select distinct on (r.task_id, public.hold_topic(r.cat, r.title, r.loc)) r.task_id, public.hold_topic(r.cat, r.title, r.loc), r.project_id, r.id,
       case r.status when 'passed' then 'released' else 'held' end, case r.status when 'passed' then r.result_at end, case r.status when 'passed' then r.result_by end
  from public.inspection_requests r
 where r.hold and r.task_id is not null and r.status <> 'cancelled'
 order by r.task_id, public.hold_topic(r.cat, r.title, r.loc), r.created_at desc
on conflict do nothing;

drop trigger if exists inspection_requests_hold on public.inspection_requests;
create trigger inspection_requests_hold after insert or update of status on public.inspection_requests
  for each row execute function public.request_hold_sync();

-- 'ok' | 'already' | 'closed' | 'gone' | 'not_ready' (no signed report yet, or a defect is still open)
create or replace function public.answer_inspection_request(p_id text, p_action text, p_note text default '', p_photos text[] default '{}', p_scheduled timestamptz default null)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare r inspection_requests; me uuid := auth.uid(); is_pm boolean; why text;
begin
  select * into r from inspection_requests where id = p_id for update;
  if not found then return 'gone'; end if;
  if not public.is_member(r.project_id) then raise exception 'not a member of this project' using errcode = '42501'; end if;
  is_pm := coalesce(public.project_role(r.project_id) = 'pm', false);
  if p_action in ('pass','fail') then
    -- the named inspector, or a colleague who is an inspector too (the named one may have left)
    if not (public.is_inspector(r.project_id) and public.has_perm(r.project_id, 'req_answer')) then
      raise exception 'only the inspector records the result' using errcode = '42501';
    end if;
    if r.status = (case p_action when 'pass' then 'passed' else 'failed' end) then return 'already'; end if;
    if r.status = 'cancelled' then return 'closed'; end if;
    if p_action = 'pass' then
      why := public.task_hold_blockers(p_id);
      if why is not null and (r.hold or why <> 'no_report') then return 'not_ready'; end if;
    elsif r.status = 'passed' and btrim(coalesce(p_note, '')) = '' then
      raise exception 'say why the result is taken back' using errcode = '22023';
    end if;
    update inspection_requests
       set status = case p_action when 'pass' then 'passed' else 'failed' end,
           result_note = case when r.status in ('failed','passed') and coalesce(r.result_note, '') <> ''
                              then r.result_note || E'\n' || coalesce(p_note, '') else coalesce(p_note, '') end,
           result_photos = coalesce(r.result_photos, '{}') || coalesce(p_photos, '{}'),
           result_by = me, result_at = now()
     where id = p_id;
    return 'ok';
  end if;
  if p_action = 'accept' and r.status = 'accepted' then return 'already'; end if;
  if p_action = 'cancel' and r.status = 'cancelled' then return 'already'; end if;
  if r.status not in ('requested','accepted') and not (p_action = 'cancel' and r.status = 'failed') then return 'closed'; end if;
  if p_action = 'accept' then
    if me is distinct from r.inspector_id and not is_pm then raise exception 'only the inspector can accept'; end if;
    update inspection_requests set status = 'accepted' where id = p_id;
  elsif p_action = 'reschedule' then
    if p_scheduled is null then raise exception 'new time required'; end if;
    if me is distinct from r.requested_by and me is distinct from r.inspector_id and not is_pm then
      raise exception 'not allowed to reschedule';
    end if;
    update inspection_requests set scheduled_at = p_scheduled, status = 'requested',
           note = case when coalesce(p_note, '') <> '' then p_note else note end
     where id = p_id;
  elsif p_action = 'cancel' then
    if me is distinct from r.requested_by and not is_pm then raise exception 'only the requester can cancel'; end if;
    update inspection_requests set status = 'cancelled',          -- a failed one keeps its result; the hold point stays held
           result_note = case when coalesce(r.result_note, '') <> '' then r.result_note || E'\n' || coalesce(p_note, '') else coalesce(p_note, '') end where id = p_id;
  else
    raise exception 'unknown action %', p_action;
  end if;
  return 'ok';
end $$;

-- a hold point whose request was cancelled or deleted (asked for by mistake) is let go by an inspector, with a reason
create or replace function public.release_hold(p_task text, p_topic text, p_reason text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare h task_hold_points; st text;
begin
  select * into h from task_hold_points where task_id = p_task and topic = p_topic for update;
  if not found then return 'gone'; end if;
  if not (public.is_inspector(h.project_id) and public.has_perm(h.project_id, 'req_answer')) then
    raise exception 'only an inspector releases a hold point' using errcode = '42501';
  end if;
  if h.status = 'released' then return 'already'; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason required' using errcode = '22023'; end if;
  select status into st from inspection_requests where id = h.request_id;
  -- a real request is released by its result
  if st is not null and st <> 'cancelled' and public.task_hold_blockers(h.request_id) is not null then return 'not_ready'; end if;
  -- a cancelled one that had already found defects is not let go while they are open
  if st = 'cancelled' and public.task_hold_blockers(h.request_id) = 'open_defects' then return 'not_ready'; end if;
  update task_hold_points set status = 'released', released_at = now(), released_by = auth.uid() where task_id = p_task and topic = p_topic;
  insert into hold_events(project_id, task_id, topic, request_id, event, note) values (h.project_id, h.task_id, h.topic, h.request_id, 'waived', p_reason);
  return 'ok';
end $$;
grant execute on function public.release_hold(text, text, text) to authenticated;

-- a defect of a passed request is opened again (recheck taken back): the request fails again and the hold is back
create or replace function public.defect_reopened() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update inspection_requests r set status = 'failed', result_at = now(), result_by = auth.uid(),
         result_note = btrim(coalesce(r.result_note, '') || E'\n' || 'จุดที่เคยตรวจผ่านถูกเปิดใหม่: ' || new.loc || case when new.rnote <> '' then ' · ' || new.rnote else '' end, E'\n ')
   where r.project_id = new.project_id and r.status = 'passed'
     and exists (select 1 from public.request_reports(r.id) d(id) join inspection_items it on it.inspection_id = d.id where it.defect_id = new.defect_id);
  return null;
end $$;
drop trigger if exists inspection_items_reopened on public.inspection_items;
create trigger inspection_items_reopened after update of status on public.inspection_items
  for each row when (old.status = 'approved' and new.status is distinct from 'approved' and new.status is distinct from 'carried') execute function public.defect_reopened();

-- ---------------------------------------------------------------------
-- 3. the plan
-- ---------------------------------------------------------------------
create or replace function public.plan_hold_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if (new.pct > old.pct or (new.afinish is not null and old.afinish is null) or (new.astart is not null and old.astart is null)) and public.task_is_held(new.id) then
    raise exception 'this task is held: the hold-point inspection has not passed' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists plan_tasks_hold on public.plan_tasks;
create trigger plan_tasks_hold before update on public.plan_tasks for each row execute function public.plan_hold_guard();

-- 'ok' | 'held' (nothing was written)
create or replace function public.answer_commitment(t text, w date, st text, why text default '', progress numeric default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare p text; was numeric; d date := (now() at time zone 'Asia/Bangkok')::date; pc numeric;
begin
  select project_id, pct into p, was from plan_tasks where id = t for update;
  if p is null or not public.is_member(p)
     or not exists (select 1 from plan_commitments where task_id = t and week = w and user_id = auth.uid()) then
    raise exception 'not your task' using errcode = '42501'; end if;
  if st not in ('promised','declined','blocked','done') then raise exception 'bad state'; end if;
  if st in ('declined','blocked') and btrim(coalesce(why, '')) = '' then raise exception 'say why' using errcode = '22023'; end if;
  pc := case when st = 'done' then 100 when progress is not null then greatest(0, least(100, progress)) end;
  if (st in ('promised','done') or pc > was) and public.task_is_held(t) then return 'held'; end if;
  update plan_commitments set state = st, blocker = case when st in ('declined','blocked') then why else blocker end, updated_at = now()
   where task_id = t and week = w;
  if pc is not null then
    update plan_tasks set pct = pc,
           astart  = case when pc > 0 and astart is null then d else astart end,
           afinish = case when pc >= 100 then coalesce(afinish, d) else null end,
           updated_at = now()
     where id = t;
  end if;
  return 'ok';
end $$;

-- pour permits: approving and pouring both ask the hold points of the task, whether or not a request was named on the permit
create or replace function public.pour_hold_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status in ('approved','poured') and new.status is distinct from old.status then
    if new.task_id is not null and public.task_is_held(new.task_id) then
      raise exception 'the task is held: its hold-point inspection has not passed' using errcode = 'P0001';
    end if;
    if new.request_id is not null and not exists (select 1 from inspection_requests where id = new.request_id and status = 'passed') then
      raise exception 'the hold-point inspection has not passed (%)', coalesce((select status from inspection_requests where id = new.request_id), 'missing') using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists pour_permits_hold on public.pour_permits;
create trigger pour_permits_hold before update of status on public.pour_permits for each row execute function public.pour_hold_guard();

-- the zone × work type matrix reads the same rows
do $$
declare d text; a text := $q$bool_or(exists (select 1 from inspection_requests r where r.task_id = pt.id and r.hold
                                                                and r.status in ('requested','accepted','failed'))) h$q$;
begin
  select pg_get_functiondef('public.qc_matrix(text)'::regprocedure) into d;
  if position('task_hold_points' in d) = 0 then
    if position(a in d) = 0 then raise exception '037: qc_matrix() is not the version of 025, change this migration'; end if;
    execute replace(d, a, $q$bool_or(exists (select 1 from task_hold_points r where r.task_id = pt.id and r.status = 'held')) h$q$);
  end if;
end $$;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 37 $$;
select public.harden_functions();
