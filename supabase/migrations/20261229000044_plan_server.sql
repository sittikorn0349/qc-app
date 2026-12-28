-- 044 · the plan on the server (work order 2026-12-25: P1-11, P1-15..19, P3-06)
--   numbered baselines with a reason and frozen dates · many rows saved as one step · a signed report or a passed recheck
--   moves the plan by itself · the foreman taps progress without waiting to be given the task · holidays that can be added.
-- Needs 043. Additive: older app versions keep working (approve_baseline(p) and saving row by row stay).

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

create or replace function public.approve_baseline(p text) returns bigint   -- app versions before 044
language sql security definer set search_path = public, pg_temp as $$ select public.add_baseline(p, '', null) $$;

create or replace function public.approve_baseline(p text, why text, dates jsonb) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if btrim(coalesce(why, '')) = '' then raise exception 'say why' using errcode = '22023'; end if;
  if jsonb_typeof(dates) is distinct from 'object' then raise exception 'bad dates' using errcode = '22023'; end if;
  return public.add_baseline(p, why, dates);
end $$;

-- 2. many rows, one step -------------------------------------------------------------
alter table public.plan_tasks alter column start drop not null;                 -- “as soon as possible” has no date of its own
alter table public.plan_tasks add column if not exists progress_at timestamptz; -- when somebody on site last said how far it is
alter table public.plan_tasks add column if not exists progress_by uuid references public.profiles(id) on delete set null;

/* insert, move, change and delete rows of a plan: all of it or nothing. A row gives only the columns that change.
   Runs as the caller: row security, the hold-point guard and the other triggers work as for a single save. */
create or replace function public.plan_apply(p text, rows jsonb, del text[] default '{}') returns int
language plpgsql security invoker set search_path = public, pg_temp as $$
#variable_conflict use_column
declare e jsonb; t plan_tasks; n int := 0; lastid text;
begin
  if not public.has_perm(p, 'pl_edit') then raise exception 'no permission to edit the plan' using errcode = '42501'; end if;
  if jsonb_typeof(rows) is distinct from 'array' or jsonb_array_length(rows) > 5000 then raise exception 'bad rows' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('plan:' || p));
  perform set_config('qc.plan_bulk', '1', true);                                -- the daily % is worked out once, at the end
  delete from plan_tasks where project_id = p and id = any(coalesce(del, '{}')) and id not like 'pcal\_%';
  get diagnostics n = row_count;
  for e in select x from jsonb_array_elements(rows) x loop
    if coalesce(e ->> 'id', '') = '' then raise exception 'a row has no id' using errcode = '22023'; end if;
    select * into t from plan_tasks where id = e ->> 'id';
    if found then
      if t.project_id <> p then raise exception 'the task is in another project' using errcode = '42501'; end if;
      t := jsonb_populate_record(t, e - 'project_id' - 'updated_at' - 'updated_by' - 'progress_at' - 'progress_by');
      update plan_tasks set wbs = t.wbs, name = t.name, start = t.start, dur = t.dur, preds = t.preds, channel_id = t.channel_id,
             hold_channel_id = t.hold_channel_id, weight = t.weight, pct = t.pct, assignee = t.assignee, position = t.position, lvl = t.lvl,
             cons = nullif(t.cons, 'null'), astart = t.astart, afinish = t.afinish, cat = t.cat, resp = t.resp, unit = t.unit, qty = t.qty, note = t.note,
             auto_mode = t.auto_mode, work_type_id = t.work_type_id, updated_at = now(), updated_by = auth.uid()
       where id = t.id;
    else
      t := null; t := jsonb_populate_record(null::plan_tasks, e);
      if btrim(coalesce(t.name, '')) = '' then raise exception 'a task has no name' using errcode = '22023'; end if;
      insert into plan_tasks(id, project_id, wbs, name, start, dur, preds, channel_id, hold_channel_id, weight, pct, assignee, position, lvl, cons, astart, afinish,
                             cat, resp, unit, qty, note, auto_mode, work_type_id)
      values (t.id, p, coalesce(t.wbs, ''), t.name, t.start, coalesce(t.dur, 1), coalesce(t.preds, '[]'), t.channel_id, t.hold_channel_id, coalesce(t.weight, 0),
              coalesce(t.pct, 0), t.assignee, coalesce(t.position, 0), coalesce(t.lvl, 0), nullif(t.cons, 'null'), t.astart, t.afinish,
              t.cat, t.resp, t.unit, t.qty, t.note, t.auto_mode, t.work_type_id);
    end if;
    n := n + 1; lastid := t.id;
  end loop;
  perform set_config('qc.plan_bulk', '', true);
  if lastid is null then select id into lastid from plan_tasks where project_id = p limit 1; end if;
  update plan_tasks set position = position where id = lastid;                  -- this one records the daily %
  return n;
end $$;

create or replace function public.progress_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if coalesce(current_setting('qc.plan_bulk', true), '') = '1' then return null; end if;
  perform public.snapshot_progress(coalesce(new.project_id, old.project_id));
  return null;
end $$;

-- 3. the same % as on the screen (QCPlanCalc.weights) ----------------------------------
/* by value: a task's own value; a value entered on a category whose tasks have none is spread over them by working days;
   no value anywhere, or a project weighted by days: by working days (a milestone weighs nothing) */
create or replace function public.project_actual_pct(p text) returns table (pct numeric, tasks int)
language plpgsql stable security definer set search_path = public, pg_temp as $$
#variable_conflict use_variable
declare
  r record; k int; m int; n int := 0; i int; j int; tot numeric; got numeric := 0; allw numeric := 0; boq boolean;
  lv int[] := '{}'; w numeric[] := '{}'; pc numeric[] := '{}'; du numeric[] := '{}'; leaf boolean[] := '{}'; ww numeric[] := '{}';
begin
  select weighting is distinct from 'days' and weighting is distinct from 'dur' into boq from projects where id = p;
  for r in select t.lvl, t.weight, t.pct, t.dur, lead(t.lvl) over (order by t.position, t.id) nx from plan_tasks t
            where t.project_id = p and t.id not like 'pcal\_%' order by t.position, t.id loop
    n := n + 1; lv := lv || r.lvl; w := w || r.weight; pc := pc || r.pct; du := du || (case when r.dur > 0 then r.dur else 0 end)::numeric;
    leaf := leaf || (r.nx is null or r.nx <= r.lvl); ww := ww || case when r.nx is null or r.nx <= r.lvl then r.weight else 0 end;
  end loop;
  tasks := (select count(*) from unnest(leaf) x where x);
  if tasks = 0 then pct := 0; return next; return; end if;
  if boq then
    for m in select distinct x from unnest(lv) x order by 1 desc loop              -- the innermost category first
      for i in 1..n loop
        if leaf[i] or lv[i] <> m or w[i] <= 0 then continue; end if;
        j := i + 1; tot := 0; got := 0; k := 0;
        while j <= n and lv[j] > lv[i] loop
          if leaf[j] then tot := tot + ww[j]; got := got + du[j]; k := k + 1; end if; j := j + 1;
        end loop;
        if tot > 0 then continue; end if;
        for j in i + 1 .. j - 1 loop
          if leaf[j] then ww[j] := case when got > 0 then w[i] * du[j] / got else w[i] / k end; end if;
        end loop;
      end loop;
    end loop;
    select coalesce(sum(x), 0) into allw from unnest(ww) x;
  end if;
  if allw <= 0 then
    for i in 1..n loop ww[i] := case when leaf[i] then du[i] else 0 end; end loop;
    select coalesce(sum(x), 0) into allw from unnest(ww) x;
    if allw <= 0 then for i in 1..n loop ww[i] := case when leaf[i] then 1 else 0 end; end loop; allw := tasks; end if;
  end if;
  got := 0; for i in 1..n loop got := got + ww[i] * pc[i]; end loop;
  pct := round(got / allw, 2); return next;
end $$;

-- 4. a signed report or a passed recheck moves the plan --------------------------------
/* auto_mode: 'insp' = on, 'off' = off, empty = on for a task that is tied to a kind of work (work_type_id) */
create or replace function public.plan_from_checks(p_task text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t plan_tasks; d0 date; d1 date; bad int; n int; h record; today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  select * into t from plan_tasks where id = p_task for update;
  if not found or exists (select 1 from plan_tasks c where c.project_id = t.project_id and c.id not like 'pcal\_%'
        and c.position = (select min(position) from plan_tasks x where x.project_id = t.project_id and x.position > t.position and x.id not like 'pcal\_%')
        and c.lvl > t.lvl) then return; end if;                                  -- a category adds up its own tasks
  select min(insp_date) into d0 from inspections where project_id = t.project_id and meta ->> 'task' = t.id and deleted_at is null and signed_at is not null;
  if d0 is not null and t.astart is null then
    update plan_tasks set astart = least(d0, today), updated_at = now() where id = t.id; t.astart := least(d0, today);
  end if;
  if t.pct >= 100 or not (select plan_auto from projects where id = t.project_id) or coalesce(t.auto_mode, case when t.work_type_id is not null then 'insp' end, 'off') <> 'insp' or public.task_is_held(t.id) then return; end if;

  /* every check of its reports, followed to the report it was carried to */
  with recursive c as (
    select it.id, it.res, it.rres, it.status, it.rdate, i.insp_date, i.signed_at, 0 hop
      from inspections i join inspection_items it on it.inspection_id = i.id
     where i.project_id = t.project_id and i.meta ->> 'task' = t.id and i.deleted_at is null and i.superseded_by is null
       and (btrim(it.chk) <> '' or btrim(it.loc) <> '' or btrim(it.note) <> '' or it.res <> '')
    union all
    select it.id, it.res, it.rres, it.status, it.rdate, i.insp_date, i.signed_at, c.hop + 1
      from c join inspection_items it on it.carried_from = c.id join inspections i on i.id = it.inspection_id and i.deleted_at is null
     where c.status = 'carried' and c.hop < 20),
  e as (select * from c where status is distinct from 'carried'
        union all select * from c where status = 'carried' and not exists (select 1 from inspection_items x join inspections i on i.id = x.inspection_id
                                                                            where x.carried_from = c.id and i.deleted_at is null))
  select count(*), count(*) filter (where signed_at is null or not (res = 'ok' or (res in ('fix','bad') and rres = 'ok'))),
         max(case when res = 'ok' then insp_date else coalesce(case when rdate ~ '^\d{4}-\d\d-\d\d' then left(rdate, 10)::date end, insp_date) end)
    into n, bad, d1 from e;
  if n = 0 or bad > 0 or d1 is null then
    if n > 0 and bad > 0 then return; end if;
    select status, result_at into h from inspection_requests where task_id = t.id and status <> 'cancelled' order by created_at desc limit 1;
    if h.status is distinct from 'passed' then return; end if;
    d1 := (coalesce(h.result_at, now()) at time zone 'Asia/Bangkok')::date;
  end if;
  d1 := least(d1, today);
  update plan_tasks set pct = 100, afinish = d1, astart = least(coalesce(astart, d1), d1), updated_at = now() where id = t.id;
end $$;

/* at the end of the transaction, when the hold points of 037 are up to date too */
create or replace function public.plan_follows() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare k text;
begin
  if tg_table_name = 'inspection_requests' then k := new.task_id;
  elsif tg_table_name = 'inspection_signatures' then select meta ->> 'task' into k from inspections where id = new.inspection_id;
  else
    with recursive up as (select id, inspection_id, carried_from, 0 hop from inspection_items where id = new.id
      union all select i.id, i.inspection_id, i.carried_from, up.hop + 1 from up join inspection_items i on i.id = up.carried_from where up.hop < 20)
    select d.meta ->> 'task' into k from up join inspections d on d.id = up.inspection_id where d.meta ->> 'task' <> '' order by up.hop desc limit 1;
  end if;
  if coalesce(k, '') <> '' then
    begin perform public.plan_from_checks(k); exception when others then raise warning 'plan_follows skipped: %', sqlerrm; end;
  end if;
  return null;
end $$;
drop trigger if exists signature_moves_plan on public.inspection_signatures;
create constraint trigger signature_moves_plan after insert on public.inspection_signatures deferrable initially deferred
  for each row when (new.role = 'inspector') execute function public.plan_follows();
drop trigger if exists recheck_moves_plan on public.inspection_items;
create constraint trigger recheck_moves_plan after update of rres, status on public.inspection_items deferrable initially deferred
  for each row when (new.rres = 'ok' and (old.rres is distinct from new.rres or old.status is distinct from new.status)) execute function public.plan_follows();
drop trigger if exists request_moves_plan on public.inspection_requests;
create constraint trigger request_moves_plan after update of status on public.inspection_requests deferrable initially deferred
  for each row when (new.status = 'passed' and old.status is distinct from 'passed' and new.task_id is not null) execute function public.plan_follows();

create or replace function public.plan_task_details_in() returns trigger language plpgsql as $$
declare d jsonb;
begin
  if jsonb_typeof(new.preds) = 'array' then
    select e->'$d' into d from jsonb_array_elements(new.preds) e where jsonb_typeof(e) = 'object' and e ? '$d' limit 1;
    if d is not null then
      new.cat := nullif(d->>'cat', ''); new.resp := nullif(d->>'resp', ''); new.unit := nullif(d->>'unit', '');
      new.qty := case when btrim(coalesce(d->>'qty', '')) ~ '^-?[0-9]+(\.[0-9]+)?$' then btrim(d->>'qty')::numeric end;
      new.note := nullif(concat_ws(' · ', nullif(d->>'note', ''),
        case when btrim(coalesce(d->>'qty', '')) <> '' and btrim(d->>'qty') !~ '^-?[0-9]+(\.[0-9]+)?$' then 'ปริมาณ: ' || btrim(d->>'qty') end), '');
      new.auto_mode := case when d->>'auto' in ('insp','off') then d->>'auto' end;
      new.preds := coalesce((select jsonb_agg(e) from jsonb_array_elements(new.preds) e where not (jsonb_typeof(e) = 'object' and e ? '$d')), '[]'::jsonb);
    end if;
  end if;
  return new;
end $$;
do $$ declare c text; begin
  select conname into c from pg_constraint where conrelid = 'public.plan_tasks'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%auto_mode%' limit 1;
  if c is not null then execute format('alter table public.plan_tasks drop constraint %I', c); end if;
  alter table public.plan_tasks add constraint plan_tasks_auto_mode_check check (auto_mode is null or auto_mode in ('insp','off'));
end $$;

-- 5. the week starts on Monday ----------------------------------------------------------
delete from public.plan_commitments a using public.plan_commitments b
 where a.task_id = b.task_id and extract(isodow from a.week) <> 1 and a.week <> b.week
   and date_trunc('week', a.week) = date_trunc('week', b.week) and (extract(isodow from b.week) = 1 or (b.updated_at, b.week) > (a.updated_at, a.week));
update public.plan_commitments set week = date_trunc('week', week)::date where extract(isodow from week) <> 1;
do $$ begin
  alter table public.plan_commitments add constraint plan_commitments_monday check (extract(isodow from week) = 1);
exception when duplicate_object then null; end $$;
alter table public.plan_commitments add column if not exists self boolean not null default false;
comment on column public.plan_commitments.self is 'said by the person on site without being given the task: not counted in the weekly reliability';
create or replace function public.guard_commitment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from plan_tasks t join project_members m on m.project_id = t.project_id where t.id = new.task_id and m.user_id = new.user_id) then
    raise exception 'the person must be a member of the project';
  end if;
  if tg_op = 'INSERT' and not new.self then delete from plan_commitments where task_id = new.task_id and week = new.week and self; end if;   -- given by the PM after all
  return new;
end $$;

-- 6. the foreman taps how far it is -------------------------------------------------------
alter table public.company add column if not exists progress_every text not null default 'week' check (progress_every in ('day','3day','week','off'));
alter table public.company add column if not exists look_weeks int not null default 2 check (look_weeks between 1 and 4);
alter table public.projects add column if not exists plan_auto boolean not null default true;     -- checks move the plan (off for the whole project)
alter table public.projects add column if not exists photo_after boolean not null default false;  -- a photo after the repair is needed before the recheck
alter table public.projects add column if not exists due_days int not null default 3 check (due_days between 0 and 60);
alter table public.projects add column if not exists progress_every text check (progress_every in ('day','3day','week','off'));

/* st: '' = how far (100 = all of it, inspection not asked for yet) · 'done' = finished, waits for the inspection · 'blocked' = a problem (why) */
create or replace function public.site_progress(t text, progress numeric, st text default '', why text default '') returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare k plan_tasks; d date := (now() at time zone 'Asia/Bangkok')::date; pc numeric; wk date; s text; w text := left(btrim(coalesce(why, '')), 500);
begin
  select * into k from plan_tasks where id = t for update;
  if not found or not public.has_perm(k.project_id, 'pl_progress') then raise exception 'not allowed' using errcode = '42501'; end if;
  if coalesce(st, '') not in ('','done','blocked') then raise exception 'bad state' using errcode = '22023'; end if;
  if st = 'blocked' and w = '' then raise exception 'say why' using errcode = '22023'; end if;
  if exists (select 1 from plan_tasks c where c.project_id = k.project_id and c.lvl > k.lvl and c.id not like 'pcal\_%'
       and c.position = (select min(position) from plan_tasks x where x.project_id = k.project_id and x.position > k.position and x.id not like 'pcal\_%')) then
    raise exception 'a category adds up its own tasks' using errcode = '22023'; end if;
  pc := case when st = 'done' then 100 else greatest(0, least(100, coalesce(progress, k.pct))) end;
  if (pc > k.pct or st = 'done') and public.task_is_held(t) then return 'held'; end if;
  wk := date_trunc('week', d)::date; s := case coalesce(st, '') when '' then 'promised' else st end;
  insert into plan_commitments(task_id, week, user_id, state, blocker, self) values (t, wk, auth.uid(), s, case when s = 'blocked' then w else '' end, true)
    on conflict (task_id, week) do update set state = excluded.state, blocker = excluded.blocker, updated_at = now();
  update plan_tasks set pct = pc, astart = case when pc > 0 then coalesce(astart, d) else astart end,
         afinish = case when pc >= 100 then coalesce(afinish, d) end, progress_at = now(), progress_by = auth.uid(), updated_at = now() where id = t;
  if s = 'blocked' then
    perform public.notify_users(array_remove(public.perm_holders(k.project_id, 'pl_edit') || public.perm_holders(k.project_id, 'ins_create'), auth.uid()),
      'plan_blocked', k.project_id, t, 'ติดปัญหา: ' || k.name, w);
  end if;
  return 'ok';
end $$;

/* 16:00 on the day it is due: every working day, or Friday */
create or replace function public.queue_progress_due() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare p record; n int := 0; k int; d date := (now() at time zone 'Asia/Bangkok')::date; since timestamptz;
begin
  for p in select pr.id, pr.name, coalesce(pr.progress_every, c.progress_every, 'week') ev from projects pr left join company c on true where pr.archived_at is null loop
    if p.ev = 'off' or (p.ev = 'week' and extract(isodow from d) <> 5) or extract(isodow from d) = 7 then continue; end if;
    since := (case p.ev when 'day' then d when '3day' then d - 2 else date_trunc('week', d)::date end)::timestamp at time zone 'Asia/Bangkok';
    select count(*) into k from plan_tasks t where t.project_id = p.id and t.pct < 100 and t.id not like 'pcal\_%' and coalesce(t.progress_at, '-infinity') < since
       and (t.astart is not null or exists (select 1 from plan_commitments c where c.task_id = t.id and c.week = date_trunc('week', d)::date));
    if k = 0 then continue; end if;
    perform public.notify_users(array(select m.user_id from project_members m where m.project_id = p.id and public.member_base(p.id, m.user_id) in ('foreman','headman')),
      'progress_due', p.id, null, 'ถึงรอบอัปเดตงาน: ' || k || ' งาน', p.name); n := n + 1;
  end loop;
  return n;
end $$;
do $$ begin
  perform cron.schedule('qc-progress-due', '0 9 * * *', 'select public.queue_progress_due()');   -- 16:00 Asia/Bangkok
exception when others then raise notice 'pg_cron not available: %', sqlerrm; end $$;

-- 7. holidays the app does not know yet ----------------------------------------------------
create table if not exists public.public_holidays (
  day date primary key, name text not null check (btrim(name) <> ''), off boolean not null default true,
  updated_by uuid default auth.uid(), updated_at timestamptz not null default now());
comment on table public.public_holidays is 'added by the company for years the app does not know; off = false: a day the app lists that is a working day after all';
alter table public.public_holidays enable row level security;
drop policy if exists holidays_select on public.public_holidays;
create policy holidays_select on public.public_holidays for select to authenticated using (true);
drop policy if exists holidays_write on public.public_holidays;
create policy holidays_write on public.public_holidays for all to authenticated using (public.is_org_admin()) with check (public.is_org_admin());
revoke all on public.public_holidays from anon;

select public.harden_functions();
revoke all on function public.add_baseline(text, text, jsonb), public.plan_from_checks(text), public.queue_progress_due() from public, anon, authenticated;
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''', greatest(public.qc_schema(), 44)); end $$;
