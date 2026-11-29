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
