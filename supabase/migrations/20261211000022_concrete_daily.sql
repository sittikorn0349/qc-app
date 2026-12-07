-- 022 · Part B construction documents (4): concrete pours and cylinder tests (B1.7), daily report data (B1.6) — spec
--       docs/PLAN-CONSTRUCTION.md.
--
-- (1) pour_permits (ใบขออนุญาตเทคอนกรีต): location, element, plan task, the hold-point inspection request that must pass
--     first, planned time, volume, design strength fc' (ksc or MPa), mix / supplier. requested → approved | rejected →
--     poured; cancelled. Approval needs cc_approve, never on one's own request, and — when a hold-point request is
--     linked — that request must be 'passed'. Changes go through pour_act().
-- (2) concrete_samples: one row per specimen set and test age (e.g. 7 and 28 days) with cast date and due date
--     (cast + age). cast_cylinders() makes the sets for a pour. Results: each specimen's strength; the average, the
--     lowest and pass (average ≥ target) are computed. target defaults to fc' at 28 days or more and 0.65·fc' from 7 to
--     27 days (editable per set; the engineer confirms the ratio). A failed set tells cc_approve holders at once.
--     A daily job (06:30 Bangkok) reminds the pour requester and cc_test holders of sets due by tomorrow, once per set.
-- (3) daily_logs (ข้อมูลรายงานประจำวัน): one per project per day: weather, rain hours, manpower per firm (jsonb),
--     equipment (jsonb), work done, notes, photos. dr_edit writes while draft; dr_approve approves (frozen) or reopens.
-- (4) permissions cc_pour, cc_approve, cc_test, dr_edit, dr_approve; notification kinds; qc_schema() → 22. Additive only.

-- 1. pour permits -----------------------------------------------------------------------------------------------
create table if not exists public.pour_permits (
  id               text primary key default ('pp_' || replace(gen_random_uuid()::text, '-', '')),
  project_id       text not null references public.projects(id) on delete cascade,
  doc_no           text not null default '',
  location         text not null check (btrim(location) <> ''),
  element          text not null default 'slab' check (element in ('footing','column','beam','slab','wall','stair','other')),
  task_id          text references public.plan_tasks(id) on delete set null,
  request_id       text references public.inspection_requests(id) on delete set null,
  planned_at       timestamptz not null,
  volume_m3        numeric(8,2) check (volume_m3 is null or volume_m3 > 0),
  fc               numeric(6,1) not null check (fc > 0),
  fc_unit          text not null default 'ksc' check (fc_unit in ('ksc', 'MPa')),
  specimen         text not null default 'cylinder' check (specimen in ('cylinder', 'cube')),
  supplier         text not null default '',
  mix_code         text not null default '',
  slump_mm         numeric(5,1),
  note             text not null default '',
  attachments      text[] not null default '{}',
  contractor_id    text references public.contractors(id) on delete set null,
  requested_by     uuid not null default auth.uid() references auth.users(id),
  status           text not null default 'requested' check (status in ('requested','approved','rejected','poured','cancelled')),
  approved_by      uuid references auth.users(id),
  approved_at      timestamptz,
  decision_note    text not null default '',
  poured_at        timestamptz,
  actual_volume_m3 numeric(8,2),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index if not exists pour_permits_no_idx on public.pour_permits (project_id, doc_no);
create index if not exists pour_permits_planned_idx on public.pour_permits (project_id, planned_at);
create index if not exists pour_permits_files_idx on public.pour_permits using gin (attachments);
alter table public.pour_permits enable row level security;

create or replace function public.guard_pour() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.status := 'requested'; new.approved_by := null; new.approved_at := null; new.decision_note := '';
      new.poured_at := null; new.actual_volume_m3 := null;
      new.contractor_id := public.row_firm(new.project_id, new.contractor_id);
      new.created_at := now();
    end if;
    new.doc_no := public.fmt_doc_no('POUR', public.next_doc_no(new.project_id, 'POUR'));
  end if;
  if new.task_id is not null and (tg_op = 'INSERT' or new.task_id is distinct from old.task_id)
     and not public.tasks_in_project(array[new.task_id], new.project_id) then
    raise exception 'plan task is not in this project';
  end if;
  if new.request_id is not null and (tg_op = 'INSERT' or new.request_id is distinct from old.request_id)
     and not exists (select 1 from inspection_requests where id = new.request_id and project_id = new.project_id) then
    raise exception 'inspection request is not in this project';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists pour_permits_guard on public.pour_permits;
create trigger pour_permits_guard before insert or update on public.pour_permits for each row execute function public.guard_pour();

create or replace function public.pour_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.log_doc_event(new.project_id, 'pour', new.id, 0, 'created', null, new.status, new.note, new.attachments);
  perform public.notify_users(public.perm_holders(new.project_id, 'cc_approve'), 'pour', new.project_id, new.id,
    'ขอเทคอนกรีต ' || new.doc_no || ': ' || new.location,
    concat_ws(' · ', to_char(new.planned_at at time zone 'Asia/Bangkok', 'DD/MM HH24:MI'), new.volume_m3 || ' ลบ.ม.',
              'fc'' ' || new.fc || ' ' || new.fc_unit, 'โดย ' || public.person_name(new.requested_by)));
  return null;
end $$;
drop trigger if exists pour_permits_created on public.pour_permits;
create trigger pour_permits_created after insert on public.pour_permits for each row execute function public.pour_created();

drop policy if exists pour_select on public.pour_permits;
create policy pour_select on public.pour_permits for select to authenticated
  using (public.firm_row_visible(project_id, contractor_id, requested_by, null));
drop policy if exists pour_insert on public.pour_permits;
create policy pour_insert on public.pour_permits for insert to authenticated
  with check (requested_by = auth.uid() and public.has_perm(project_id, 'cc_pour'));
drop policy if exists pour_update on public.pour_permits;
create policy pour_update on public.pour_permits for update to authenticated
  using (requested_by = auth.uid() and status = 'requested') with check (requested_by = auth.uid() and status = 'requested');
grant select, insert on public.pour_permits to authenticated;
grant update (location, element, task_id, request_id, planned_at, volume_m3, fc, fc_unit, specimen, supplier, mix_code, slump_mm, note, attachments)
  on public.pour_permits to authenticated;

-- actions: approve · reject · poured (p_volume) · cancel
create or replace function public.pour_act(p_id text, p_action text, p_note text default '', p_volume numeric default null)
returns text language plpgsql security definer set search_path = public as $$
declare r pour_permits; me uuid := auth.uid(); boss boolean; was text; hp text;
begin
  select * into r from pour_permits where id = p_id for update;
  if not found or not public.firm_row_visible(r.project_id, r.contractor_id, r.requested_by, null) then raise exception 'pour permit not found'; end if;
  boss := public.has_perm(r.project_id, 'cc_approve');
  was := r.status; p_note := coalesce(p_note, '');
  if p_action in ('approve', 'reject') then
    if not boss then raise exception 'only cc_approve may decide' using errcode = '42501'; end if;
    if r.requested_by = me then raise exception 'cannot approve your own pour' using errcode = '42501'; end if;
    if r.status <> 'requested' then raise exception 'pour is %', r.status; end if;
    if p_action = 'approve' and r.request_id is not null then
      select status into hp from inspection_requests where id = r.request_id;
      if hp is distinct from 'passed' then raise exception 'the hold-point inspection has not passed (%)', coalesce(hp, 'missing'); end if;
    end if;
    if p_action = 'reject' and btrim(p_note) = '' then raise exception 'a reason is required'; end if;
    update pour_permits set status = case p_action when 'approve' then 'approved' else 'rejected' end,
           approved_by = me, approved_at = now(), decision_note = p_note where id = p_id returning * into r;
    perform public.notify_users(array[r.requested_by], 'pour_decision', r.project_id, r.id,
      case p_action when 'approve' then 'อนุญาตให้เท ' else 'ไม่อนุญาตให้เท ' end || r.doc_no || ': ' || r.location, p_note);
  elsif p_action = 'poured' then
    if not (boss or r.requested_by = me or public.has_perm(r.project_id, 'cc_pour')) then raise exception 'not allowed' using errcode = '42501'; end if;
    if r.status <> 'approved' then raise exception 'pour is % (approve it first)', r.status; end if;
    update pour_permits set status = 'poured', poured_at = now(), actual_volume_m3 = coalesce(p_volume, volume_m3) where id = p_id returning * into r;
  elsif p_action = 'cancel' then
    if not (boss or r.requested_by = me) then raise exception 'not allowed' using errcode = '42501'; end if;
    if r.status not in ('requested', 'approved') then raise exception 'pour is %', r.status; end if;
    update pour_permits set status = 'cancelled', decision_note = p_note where id = p_id returning * into r;
  else
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_doc_event(r.project_id, 'pour', r.id, 0, p_action, was, r.status, p_note, '{}',
    case when p_action = 'poured' then jsonb_build_object('volume', r.actual_volume_m3) else '{}' end);
  return r.status;
end $$;

-- 2. cylinder / cube samples ------------------------------------------------------------------------------------
create table if not exists public.concrete_samples (
  id           text primary key default ('cs_' || replace(gen_random_uuid()::text, '-', '')),
  permit_id    text not null references public.pour_permits(id) on delete cascade,
  project_id   text not null references public.projects(id) on delete cascade,
  set_label    text not null default '',
  cast_on      date not null,
  age_days     int  not null check (age_days between 1 and 365),
  due_on       date generated always as (cast_on + age_days) stored,
  specimens    int  not null default 3 check (specimens between 1 and 12),
  target       numeric(6,1),                         -- required strength at this age, in the permit's unit
  tested_on    date,
  strengths    numeric[],                            -- each specimen, in the permit's unit
  avg_strength numeric(6,1),
  min_strength numeric(6,1),
  pass         boolean,
  lab          text not null default '',
  report_path  text,
  tested_by    uuid references auth.users(id),
  reminded_at  timestamptz,
  created_by   uuid default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now()
);
create index if not exists concrete_samples_due_idx on public.concrete_samples (due_on) where tested_on is null;
create index if not exists concrete_samples_permit_idx on public.concrete_samples (permit_id, age_days);
alter table public.concrete_samples enable row level security;

create or replace function public.guard_sample() returns trigger
language plpgsql security definer set search_path = public as $$
declare pf numeric; bad boolean;
begin
  select project_id, fc into new.project_id, pf from pour_permits where id = new.permit_id;
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.reminded_at := null; new.created_at := now(); end if;
  end if;
  if new.target is null then
    new.target := case when new.age_days >= 28 then pf when new.age_days >= 7 then round(pf * 0.65, 1) end;
  end if;
  if new.strengths is not null and cardinality(new.strengths) > 0 then
    if exists (select 1 from unnest(new.strengths) x where x is null or x < 0) then raise exception 'strengths must be numbers ≥ 0'; end if;
    new.avg_strength := round((select avg(x) from unnest(new.strengths) x), 1);
    new.min_strength := (select min(x) from unnest(new.strengths) x);
    new.pass := case when new.target is null then null else new.avg_strength >= new.target end;
    new.tested_on := coalesce(new.tested_on, (now() at time zone 'Asia/Bangkok')::date);
    if tg_op = 'INSERT' or new.strengths is distinct from old.strengths then new.tested_by := auth.uid(); end if;
  else
    new.strengths := null; new.avg_strength := null; new.min_strength := null; new.pass := null;
  end if;
  return new;
end $$;
drop trigger if exists concrete_samples_guard on public.concrete_samples;
create trigger concrete_samples_guard before insert or update on public.concrete_samples for each row execute function public.guard_sample();

create or replace function public.sample_tested() returns trigger
language plpgsql security definer set search_path = public as $$
declare pp pour_permits;
begin
  if new.pass is false and (tg_op = 'INSERT' or old.pass is distinct from false) then
    select * into pp from pour_permits where id = new.permit_id;
    perform public.notify_users(public.perm_holders(new.project_id, 'cc_approve') || pp.requested_by, 'concrete_fail', new.project_id, pp.id,
      'กำลังอัดไม่ผ่าน ' || pp.doc_no || ' อายุ ' || new.age_days || ' วัน: ' || pp.location,
      'เฉลี่ย ' || new.avg_strength || ' / ต้องการ ' || new.target || ' ' || pp.fc_unit || coalesce(' · ' || nullif(new.set_label, ''), ''));
  end if;
  if new.strengths is not null and (tg_op = 'INSERT' or old.strengths is distinct from new.strengths) then
    perform public.log_doc_event(new.project_id, 'pour', new.permit_id, 0, 'test', null, null, '',
      case when new.report_path is not null then array[new.report_path] else '{}' end,
      jsonb_build_object('sample', new.id, 'age', new.age_days, 'avg', new.avg_strength, 'pass', new.pass));
  end if;
  return null;
end $$;
drop trigger if exists concrete_samples_tested on public.concrete_samples;
create trigger concrete_samples_tested after insert or update of strengths on public.concrete_samples for each row execute function public.sample_tested();

create or replace function public.sample_visible(pid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pour_permits p where p.id = pid and public.firm_row_visible(p.project_id, p.contractor_id, p.requested_by, null)) $$;
grant execute on function public.sample_visible(text) to authenticated;

drop policy if exists samples_select on public.concrete_samples;
create policy samples_select on public.concrete_samples for select to authenticated using (public.sample_visible(permit_id));
drop policy if exists samples_insert on public.concrete_samples;
create policy samples_insert on public.concrete_samples for insert to authenticated
  with check (public.sample_visible(permit_id) and exists (select 1 from pour_permits p where p.id = permit_id
              and p.status in ('approved', 'poured') and public.has_perm(p.project_id, 'cc_test')));
drop policy if exists samples_update on public.concrete_samples;
create policy samples_update on public.concrete_samples for update to authenticated
  using (public.has_perm(project_id, 'cc_test') and public.sample_visible(permit_id))
  with check (public.has_perm(project_id, 'cc_test'));
grant select, insert on public.concrete_samples to authenticated;
grant update (set_label, cast_on, age_days, specimens, target, tested_on, strengths, lab, report_path) on public.concrete_samples to authenticated;

-- make the specimen sets for a pour: one row per test age (default 7 and 28 days)
create or replace function public.cast_cylinders(p_permit text, p_cast date, p_label text default '', p_specimens int default 3,
                                                 p_ages int[] default '{7,28}')
returns int language plpgsql security definer set search_path = public as $$
declare pp pour_permits; n int;
begin
  select * into pp from pour_permits where id = p_permit;
  if not found or not public.sample_visible(p_permit) then raise exception 'pour permit not found'; end if;
  if not public.has_perm(pp.project_id, 'cc_test') then raise exception 'not allowed' using errcode = '42501'; end if;
  if pp.status not in ('approved', 'poured') then raise exception 'pour is %', pp.status; end if;
  insert into concrete_samples(permit_id, project_id, set_label, cast_on, age_days, specimens)
  select p_permit, pp.project_id, coalesce(p_label, ''), coalesce(p_cast, (now() at time zone 'Asia/Bangkok')::date), a, coalesce(p_specimens, 3)
  from unnest(coalesce(p_ages, '{7,28}')) a;
  get diagnostics n = row_count;
  return n;
end $$;

-- daily job: sets due by tomorrow and not yet tested → one message per person per project; each set reminded once
create or replace function public.queue_cylinder_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; today date := (now() at time zone 'Asia/Bangkok')::date; ids text[];
begin
  select coalesce(array_agg(s.id), '{}') into ids
  from concrete_samples s join pour_permits p on p.id = s.permit_id
  where s.tested_on is null and s.reminded_at is null and s.due_on <= today + 1 and p.status <> 'cancelled';
  for r in
    select d.project_id, u, count(distinct d.id) k, string_agg(distinct d.line, E'\n') list
    from (select s.id, s.project_id, p.requested_by,
                 p.doc_no || ' ' || p.location || ' · อายุ ' || s.age_days || ' วัน · ครบ ' || to_char(s.due_on, 'DD/MM')
                   || coalesce(' · ' || nullif(s.set_label, ''), '') as line
          from concrete_samples s join pour_permits p on p.id = s.permit_id where s.id = any(ids)) d
    cross join lateral unnest(array[d.requested_by] || public.perm_holders(d.project_id, 'cc_test')) u
    group by d.project_id, u
  loop
    n := n + public.notify_users(array[r.u], 'cylinder_due', r.project_id, null, 'ถึงกำหนดทดสอบกำลังอัดคอนกรีต ' || r.k || ' ชุด', r.list);
  end loop;
  update concrete_samples set reminded_at = now() where id = any(ids);
  return n;
end $$;

do $$ begin
  perform cron.schedule('qc-cylinder-due', '30 23 * * *', 'select public.queue_cylinder_reminders()');  -- 06:30 Asia/Bangkok
exception when others then raise notice 'pg_cron not available: %', sqlerrm;
end $$;

-- 3. daily logs -------------------------------------------------------------------------------------------------
create table if not exists public.daily_logs (
  id             text primary key default ('dl_' || replace(gen_random_uuid()::text, '-', '')),
  project_id     text not null references public.projects(id) on delete cascade,
  day            date not null,
  weather        text not null default '',          -- free text, e.g. 'แดด / ฝนบ่าย'
  rain_hours     numeric(4,1) not null default 0 check (rain_hours between 0 and 24),
  manpower       jsonb not null default '[]' check (jsonb_typeof(manpower) = 'array'),   -- [{contractor_id?, firm, trade, count}]
  manpower_total int  not null default 0,
  equipment      jsonb not null default '[]' check (jsonb_typeof(equipment) = 'array'),  -- [{name, count, hours?}]
  work_done      text not null default '',
  notes          text not null default '',
  photos         text[] not null default '{}',
  status         text not null default 'draft' check (status in ('draft', 'approved')),
  approved_by    uuid references auth.users(id),
  approved_at    timestamptz,
  created_by     uuid not null default auth.uid() references auth.users(id),
  updated_by     uuid default auth.uid() references auth.users(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (project_id, day)
);
create index if not exists daily_logs_files_idx on public.daily_logs using gin (photos);
alter table public.daily_logs enable row level security;

create or replace function public.guard_daily_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.status := 'draft'; new.approved_by := null; new.approved_at := null; new.created_at := now();
  end if;
  if exists (select 1 from jsonb_array_elements(new.manpower) x
             where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'count', '0') !~ '^\d{1,5}$') then
    raise exception 'manpower rows need a whole-number count';
  end if;
  new.manpower_total := coalesce((select sum((x ->> 'count')::int) from jsonb_array_elements(new.manpower) x), 0);
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists daily_logs_guard on public.daily_logs;
create trigger daily_logs_guard before insert or update on public.daily_logs for each row execute function public.guard_daily_log();

drop policy if exists daily_select on public.daily_logs;
create policy daily_select on public.daily_logs for select to authenticated using (public.can_see_project(project_id));
drop policy if exists daily_insert on public.daily_logs;
create policy daily_insert on public.daily_logs for insert to authenticated
  with check (created_by = auth.uid() and public.has_perm(project_id, 'dr_edit'));
drop policy if exists daily_update on public.daily_logs;
create policy daily_update on public.daily_logs for update to authenticated
  using (status = 'draft' and public.has_perm(project_id, 'dr_edit')) with check (status = 'draft' and public.has_perm(project_id, 'dr_edit'));
grant select, insert on public.daily_logs to authenticated;
grant update (weather, rain_hours, manpower, equipment, work_done, notes, photos) on public.daily_logs to authenticated;

-- approve (frozen) or reopen a day
create or replace function public.daily_log_act(p_id text, p_action text) returns text
language plpgsql security definer set search_path = public as $$
declare d daily_logs;
begin
  select * into d from daily_logs where id = p_id for update;
  if not found or not public.can_see_project(d.project_id) then raise exception 'daily log not found'; end if;
  if not public.has_perm(d.project_id, 'dr_approve') then raise exception 'only dr_approve' using errcode = '42501'; end if;
  if p_action = 'approve' then
    update daily_logs set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_id;
  elsif p_action = 'reopen' then
    update daily_logs set status = 'draft', approved_by = null, approved_at = null where id = p_id;
  else
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_doc_event(d.project_id, 'daily', p_id, 0, p_action, d.status, case p_action when 'approve' then 'approved' else 'draft' end);
  return case p_action when 'approve' then 'approved' else 'draft' end;
end $$;

-- 4. history, files, permissions, notifications ----------------------------------------------------------------
create or replace function public.doc_visible(t text, i text) returns boolean
language sql stable security definer set search_path = public as $$
  select case t
    when 'submittal' then exists (select 1 from submittals s where s.id = i
                                    and public.firm_row_visible(s.project_id, s.contractor_id, s.submitted_by, s.reviewer_id))
    when 'rfi' then exists (select 1 from rfis r where r.id = i
                              and public.firm_row_visible(r.project_id, r.contractor_id, r.asked_by, r.assignee_id))
    when 'vo' then exists (select 1 from variations v where v.id = i
                             and public.firm_row_visible(v.project_id, v.contractor_id, v.requested_by, null))
    when 'claim' then exists (select 1 from pay_claims c where c.id = i and public.can_see_claims(c.project_id))
    when 'meeting' then exists (select 1 from meetings m where m.id = i and public.can_see_project(m.project_id))
    when 'delay' then exists (select 1 from delay_events d where d.id = i and public.delay_visible(d.project_id, d.recorded_by))
    when 'pour' then public.sample_visible(i)
    when 'daily' then exists (select 1 from daily_logs d where d.id = i and public.can_see_project(d.project_id))
    else false end $$;

create or replace function public.doc_file_visible(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from submittals s where s.attachments @> array[path] and public.doc_visible('submittal', s.id))
      or exists (select 1 from rfis r where (r.attachments @> array[path] or r.answer_files @> array[path]) and public.doc_visible('rfi', r.id))
      or exists (select 1 from variations v where v.attachments @> array[path] and public.doc_visible('vo', v.id))
      or exists (select 1 from delay_events d where d.attachments @> array[path] and public.doc_visible('delay', d.id))
      or exists (select 1 from pour_permits p where p.attachments @> array[path] and public.doc_visible('pour', p.id))
      or exists (select 1 from concrete_samples s where s.report_path = path and public.doc_visible('pour', s.permit_id))
      or exists (select 1 from daily_logs d where d.photos @> array[path] and public.can_see_project(d.project_id))
      or exists (select 1 from doc_events e where e.files @> array[path] and public.doc_visible(e.doc_type, e.doc_id)) $$;

revoke execute on function public.guard_pour(), public.pour_created(), public.guard_sample(), public.sample_tested(),
  public.queue_cylinder_reminders(), public.guard_daily_log() from public, anon, authenticated;
revoke execute on function public.pour_act(text, text, text, numeric), public.cast_cylinders(text, date, text, int, int[]),
  public.daily_log_act(text, text) from public, anon;
grant execute on function public.pour_act(text, text, text, numeric), public.cast_cylinders(text, date, text, int, int[]),
  public.daily_log_act(text, text) to authenticated;

update public.roles set perms = array_append(perms, 'cc_pour') where id in ('pm', 'qc', 'foreman') and not ('cc_pour' = any(perms));
update public.roles set perms = array_append(perms, 'cc_approve') where id in ('pm', 'owner_rep') and not ('cc_approve' = any(perms));
update public.roles set perms = array_append(perms, 'cc_test') where id in ('pm', 'qc', 'foreman') and not ('cc_test' = any(perms));
update public.roles set perms = array_append(perms, 'dr_edit') where id in ('pm', 'qc', 'foreman') and not ('dr_edit' = any(perms));
update public.roles set perms = array_append(perms, 'dr_approve') where id in ('pm') and not ('dr_approve' = any(perms));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('assign','fixed','rejected','approved','overdue',
   'request','request_accepted','request_result','request_cancelled','request_moved','request_today',
   'critical','escalate',
   'submittal','submittal_decision','rfi','rfi_answer',
   'vo','vo_decision','claim','claim_decision',
   'meeting_action','delay',
   'pour','pour_decision','cylinder_due','concrete_fail'));

create or replace function public.qc_schema() returns int language sql immutable as $$ select 22 $$;
grant execute on function public.qc_schema() to anon, authenticated;
