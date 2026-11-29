-- 008: plan scheduling like Microsoft Project (docs/PLAN-SCHEDULE.md)
-- outline level (summary tasks), date constraints, actual start/finish, SF links, project working calendar.
-- Additive only: old clients keep working; new clients fall back to packing these fields into preds
-- (an element {"$x": {...}}) on a server without this migration, and unpack them here.

alter table public.plan_tasks add column if not exists lvl     int  not null default 0 check (lvl between 0 and 9);
alter table public.plan_tasks add column if not exists cons    jsonb;            -- {type: ASAP|SNET|SNLT|FNET|FNLT|MSO|MFO, date}
alter table public.plan_tasks add column if not exists astart  date;             -- actual start
alter table public.plan_tasks add column if not exists afinish date;             -- actual finish
alter table public.projects   add column if not exists calendar jsonb;           -- {work:[1..6], hol:{date:name}, on:[dates], start}

comment on column public.plan_tasks.preds is '[{id, type: FS|SS|FF|SF, lag (working days, may be negative)}]';

-- unpack rows written by new clients before this migration ran
update public.plan_tasks t set
  lvl     = coalesce((x->>'lvl')::int, 0),
  cons    = x->'cons',
  astart  = nullif(x->>'astart','')::date,
  afinish = nullif(x->>'afinish','')::date,
  preds   = (select coalesce(jsonb_agg(e), '[]') from jsonb_array_elements(t.preds) e where not (e ? '$x') and not (e ? '$cal'))
from (select id, (select e->'$x' from jsonb_array_elements(preds) e where e ? '$x' limit 1) x from public.plan_tasks) s
where s.id = t.id and s.x is not null;

-- the calendar kept in a hidden plan row moves to the project
update public.projects p set calendar = (select e->'$cal' from public.plan_tasks t, jsonb_array_elements(t.preds) e
                                         where t.id = 'pcal_' || p.id and e ? '$cal' limit 1)
 where p.calendar is null and exists (select 1 from public.plan_tasks t where t.id = 'pcal_' || p.id);
delete from public.plan_tasks where id like 'pcal\_%';

-- editors of the plan may set the calendar (pl_edit), not only project managers
create or replace function public.set_project_calendar(p text, cal jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_perm(p, 'pl_edit') then raise exception 'no permission to edit the plan'; end if;
  if jsonb_typeof(cal) <> 'object' then raise exception 'calendar must be an object'; end if;
  update projects set calendar = cal where id = p;
end $$;
revoke all on function public.set_project_calendar(text, jsonb) from public;
grant execute on function public.set_project_calendar(text, jsonb) to authenticated;

create or replace function public.project_calendar(p text) returns jsonb
language sql stable security definer set search_path = public as $$
  select calendar from projects where id = p and public.can_see_project(p)
$$;
grant execute on function public.project_calendar(text) to authenticated;

-- the hold points that apply to a task: its own and those of every summary task above it (outline by position + lvl)
create or replace function public.task_holds(t text) returns setof text
language plpgsql stable security definer set search_path = public as $$
declare r record; lv int; pid text; pos numeric;
begin
  select project_id, lvl, position into pid, lv, pos from plan_tasks where id = t;
  if pid is null then return; end if;
  return query select hold_channel_id from plan_tasks where id = t and hold_channel_id is not null;
  for r in select lvl, hold_channel_id from plan_tasks where project_id = pid and position < pos and id not like 'pcal\_%' order by position desc loop
    exit when lv <= 0;
    if r.lvl < lv then
      if r.hold_channel_id is not null then return next r.hold_channel_id; end if;
      lv := r.lvl;
    end if;
  end loop;
end $$;

-- weekly answers record actual dates (MS Project: % > 0 = started, done = finished), and a hold point on a
-- summary task holds every task under it
create or replace function public.answer_commitment(t text, w date, st text, why text default '', progress numeric default null) returns text
language plpgsql security definer set search_path = public as $$
declare p text; d date := (now() at time zone 'Asia/Bangkok')::date; pc numeric;
begin
  select project_id into p from plan_tasks where id = t;
  if not exists (select 1 from plan_commitments where task_id = t and week = w and user_id = auth.uid()) then
    raise exception 'not your task' using errcode = '42501'; end if;
  if st not in ('promised','declined','blocked','done') then raise exception 'bad state'; end if;
  if st in ('declined','blocked') and btrim(coalesce(why, '')) = '' then raise exception 'say why' using errcode = '22023'; end if;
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
  if st = 'promised' and exists (
      select 1 from public.task_holds(t) h(ch) join channels hc on hc.id = h.ch
        join inspections i on i.project_id = p and i.deleted_at is null
        join inspection_items it on it.inspection_id = i.id
       where it.res in ('fix','bad') and coalesce(it.rres, '') <> 'ok' and coalesce(it.status, '') <> 'carried'
         and (it.zone_id = hc.id or i.channel_id = hc.id or btrim(it.loc) = hc.name or it.loc like hc.name || ' · %')) then
    return 'held';
  end if;
  return 'ok';
end $$;
grant execute on function public.answer_commitment(text, date, text, text, numeric) to authenticated;
