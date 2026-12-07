-- 016 · daily progress snapshots (item 19) and read / acknowledge on announcements (item 21) — approved 7 Dec 2569.
--
-- (1) plan_progress_daily: one row per project per day with the actual % complete (weighted by BOQ value when the
--     plan has values, else the plain average of work tasks). Written by a trigger whenever progress changes (so today's
--     row is always current) and by a nightly job at 23:55 Bangkok (so days with no change still get a row).
--     The S-curve's actual line reads these instead of estimating, and they are evidence of when progress happened.
-- (2) message_acks: "รับทราบ" on an announcement, separate from merely opening it. announce_status(message) tells the
--     people who may see it who has read it (channel_reads) and who has acknowledged it.
-- (3) qc_schema() → 16. Additive only.

create table if not exists public.plan_progress_daily (
  project_id text not null references public.projects(id) on delete cascade,
  day        date not null,
  pct        numeric not null check (pct between 0 and 100),
  tasks      int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (project_id, day)
);
alter table public.plan_progress_daily enable row level security;
drop policy if exists progress_select on public.plan_progress_daily;
create policy progress_select on public.plan_progress_daily for select to authenticated using (public.can_see_project(project_id));
grant select on public.plan_progress_daily to authenticated;

-- work tasks = not the calendar row and not a summary (a summary is followed, in plan order, by a deeper task)
create or replace function public.project_actual_pct(p text) returns table (pct numeric, tasks int)
language sql stable security definer set search_path = public as $$
  with t as (
    select weight, pct, lvl, lead(lvl) over (order by position) as next_lvl
    from plan_tasks where project_id = p and id not like 'pcal\_%'),
  w as (select * from t where next_lvl is null or next_lvl <= lvl)
  select round(case when coalesce(sum(weight), 0) > 0 then sum(weight * pct) / sum(weight) else coalesce(avg(pct), 0) end, 2),
         count(*)::int
  from w $$;

create or replace function public.snapshot_progress(p text) returns void
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  select * into a from public.project_actual_pct(p);
  if a.tasks is null or a.tasks = 0 then return; end if;
  insert into plan_progress_daily(project_id, day, pct, tasks, updated_at)
  values (p, (now() at time zone 'Asia/Bangkok')::date, least(100, greatest(0, a.pct)), a.tasks, now())
  on conflict (project_id, day) do update set pct = excluded.pct, tasks = excluded.tasks, updated_at = now();
end $$;

create or replace function public.progress_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.snapshot_progress(coalesce(new.project_id, old.project_id));
  return null;
end $$;
drop trigger if exists plan_tasks_progress on public.plan_tasks;
create trigger plan_tasks_progress after insert or delete or update of pct, weight, lvl, position on public.plan_tasks
  for each row execute function public.progress_changed();

create or replace function public.snapshot_all_progress() returns integer
language plpgsql security definer set search_path = public as $$
declare p record; n int := 0;
begin
  for p in select distinct project_id from plan_tasks loop perform public.snapshot_progress(p.project_id); n := n + 1; end loop;
  return n;
end $$;
revoke execute on function public.project_actual_pct(text), public.snapshot_progress(text), public.progress_changed(), public.snapshot_all_progress()
  from public, anon, authenticated;

do $$ begin
  perform cron.schedule('qc-progress-daily', '55 16 * * *', 'select public.snapshot_all_progress()');  -- 23:55 Asia/Bangkok
exception when others then raise notice 'pg_cron not available: %', sqlerrm;
end $$;

create table if not exists public.message_acks (
  message_id bigint not null references public.messages(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ack_at     timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.message_acks enable row level security;
drop policy if exists acks_insert on public.message_acks;
create policy acks_insert on public.message_acks for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from messages m where m.id = message_id and public.can_see_project(m.project_id)));
drop policy if exists acks_select on public.message_acks;
create policy acks_select on public.message_acks for select to authenticated
  using (exists (select 1 from messages m where m.id = message_id and public.can_see_project(m.project_id)));
grant select, insert on public.message_acks to authenticated;

create or replace function public.announce_status(mid bigint)
returns table (user_id uuid, name text, read_at timestamptz, ack_at timestamptz)
language sql stable security definer set search_path = public as $$
  select pm.user_id, coalesce(nullif(pr.display_name, ''), split_part(pr.email, '@', 1)),
         case when r.last_read >= m.created_at then r.last_read end, a.ack_at
  from messages m
  join project_members pm on pm.project_id = m.project_id
  left join profiles pr on pr.id = pm.user_id
  left join channel_reads r on r.channel_id = m.channel_id and r.user_id = pm.user_id
  left join message_acks a on a.message_id = m.id and a.user_id = pm.user_id
  where m.id = mid and public.can_see_project(m.project_id)
  order by a.ack_at nulls last, r.last_read nulls last $$;
revoke execute on function public.announce_status(bigint) from public, anon;
grant execute on function public.announce_status(bigint) to authenticated;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 16 $$;
grant execute on function public.qc_schema() to anon, authenticated;
