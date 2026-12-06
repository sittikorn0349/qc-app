-- 011: a hold-point inspection request can name the plan task it unlocks (two-way hold point ↔ plan)
-- The task (and everything under it, when it is a summary task) stays held while its latest request is open or failed;
-- when the inspector marks it passed the hold is gone, with nobody editing the plan. Only adds a column,
-- a helper, and one more condition in answer_commitment.

alter table public.inspection_requests add column if not exists task_id text references public.plan_tasks(id) on delete set null;
create index if not exists inspection_requests_task_idx on public.inspection_requests(task_id) where task_id is not null;

-- the task and its summary tasks (same outline walk as task_holds)
create or replace function public.task_lineage(t text) returns setof text
language plpgsql stable security definer set search_path = public as $$
declare r record; lv int; pid text; pos numeric;
begin
  select project_id, lvl, position into pid, lv, pos from plan_tasks where id = t;
  if pid is null then return; end if;
  return next t;
  for r in select id, lvl from plan_tasks where project_id = pid and position < pos and id not like 'pcal\_%' order by position desc loop
    exit when lv <= 0;
    if r.lvl < lv then return next r.id; lv := r.lvl; end if;
  end loop;
end $$;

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
  if st = 'promised' and (exists (
      select 1 from public.task_holds(t) h(ch) join channels hc on hc.id = h.ch
        join inspections i on i.project_id = p and i.deleted_at is null
        join inspection_items it on it.inspection_id = i.id
       where it.res in ('fix','bad') and coalesce(it.rres, '') <> 'ok' and coalesce(it.status, '') <> 'carried'
         and (it.zone_id = hc.id or i.channel_id = hc.id or btrim(it.loc) = hc.name or it.loc like hc.name || ' · %'))
    or exists (
      select 1 from (select distinct on (r.task_id) r.status from inspection_requests r
                      where r.hold and r.status <> 'cancelled' and r.task_id in (select public.task_lineage(t))
                      order by r.task_id, r.created_at desc) last_req   -- the latest request per task decides (a re-request after a fail replaces it)
       where last_req.status in ('requested','accepted','failed'))) then
    return 'held';
  end if;
  return 'ok';
end $$;
grant execute on function public.answer_commitment(text, date, text, text, numeric) to authenticated;
