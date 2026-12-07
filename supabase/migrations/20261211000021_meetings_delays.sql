-- 021 · Part B construction documents (3): meeting minutes (B1.5) and delay events (B1.8) — spec
--       docs/PLAN-CONSTRUCTION.md.
--
-- (1) meetings + meeting_items (รายงานการประชุม): a meeting (ครั้งที่ N per project and series) holds agenda items, info,
--     decisions and action items (owner, due, status open / done / dropped / carried). When a new meeting of the same
--     series is created, every still-open action of the previous meeting is copied into it (origin_id keeps the first
--     occurrence, the old row becomes 'carried'), so actions follow from meeting to meeting until done.
--     mt_manage writes the minutes while draft and issues them; issuing tells each action owner their open actions.
--     The owner of an action (or mt_manage) updates its status at any time with action_update(). All members read.
-- (2) delay_events (บันทึกเหตุล่าช้า): cause (rain, material, design_change, owner_instruction, other), dates, days lost,
--     linked plan task ids / RFI / VO, files — the evidence for an extension-of-time claim.
--     recorded → claimed (dl_record) → granted (granted_days) | rejected (dl_approve, never one's own record).
--     delay_summary(project) totals days by cause. Firm-scoped members see only what they recorded.
-- (3) permissions mt_manage, dl_record, dl_approve; notification kinds; qc_schema() → 21. Additive only.

-- 1. meetings ---------------------------------------------------------------------------------------------------
create table if not exists public.meetings (
  id          text primary key default ('mt_' || replace(gen_random_uuid()::text, '-', '')),
  project_id  text not null references public.projects(id) on delete cascade,
  series      text not null default 'site' check (series ~ '^[a-z0-9_]{1,20}$'),   -- site / safety / design / …
  meeting_no  int  not null default 0,
  title       text not null default 'ประชุมประจำสัปดาห์',
  held_at     timestamptz not null,
  place       text not null default '',
  attendees   jsonb not null default '[]',        -- [{name, org, user_id?, present}]
  notes       text not null default '',
  status      text not null default 'draft' check (status in ('draft', 'issued')),
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  issued_by   uuid references auth.users(id),
  issued_at   timestamptz
);
create unique index if not exists meetings_no_idx on public.meetings (project_id, series, meeting_no);
alter table public.meetings enable row level security;

create table if not exists public.meeting_items (
  id           text primary key default ('mi_' || replace(gen_random_uuid()::text, '-', '')),
  meeting_id   text not null references public.meetings(id) on delete cascade,
  project_id   text not null references public.projects(id) on delete cascade,
  ord          int  not null default 0,
  kind         text not null default 'action' check (kind in ('agenda', 'info', 'decision', 'action')),
  topic        text not null default '',
  body         text not null check (btrim(body) <> ''),
  owner_id     uuid references auth.users(id),
  owner_name   text not null default '',          -- for owners outside the app (consultant, owner)
  due_date     date,
  status       text check (status in ('open', 'done', 'dropped', 'carried')),
  origin_id    text,                              -- first meeting item of a carried action
  carried_from text,
  done_at      timestamptz,
  done_note    text not null default '',
  updated_at   timestamptz not null default now()
);
create index if not exists meeting_items_meeting_idx on public.meeting_items (meeting_id, ord);
create index if not exists meeting_items_owner_idx on public.meeting_items (owner_id, status) where kind = 'action';
alter table public.meeting_items enable row level security;

create or replace function public.guard_meeting() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.status := 'draft'; new.issued_by := null; new.issued_at := null; new.created_at := now();
    end if;
    new.meeting_no := public.next_doc_no(new.project_id, 'MTG:' || new.series);
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists meetings_guard on public.meetings;
create trigger meetings_guard before insert or update on public.meetings for each row execute function public.guard_meeting();

create or replace function public.guard_meeting_item() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.project_id := (select project_id from meetings where id = new.meeting_id);
    if auth.uid() is not null and current_setting('qc.carrying', true) is distinct from 'on' then
      new.origin_id := null; new.carried_from := null; new.done_at := null;
    end if;
  end if;
  if new.kind = 'action' then
    if auth.uid() is not null and tg_op = 'INSERT' then new.status := 'open'; end if;
    new.status := coalesce(new.status, 'open');
  else
    new.status := null;
  end if;
  if tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id then
    perform public.must_be_member(new.project_id, new.owner_id, 'action owner');
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists meeting_items_guard on public.meeting_items;
create trigger meeting_items_guard before insert or update on public.meeting_items for each row execute function public.guard_meeting_item();

-- copy the open actions of the previous meeting of the same series into meeting m; returns how many
create or replace function public.meeting_carry_forward(m text) returns int
language plpgsql security definer set search_path = public as $$
declare cur meetings; prev text; n int;
begin
  select * into cur from meetings where id = m;
  if not found then raise exception 'meeting not found'; end if;
  if auth.uid() is not null and not public.has_perm(cur.project_id, 'mt_manage') then raise exception 'not allowed' using errcode = '42501'; end if;
  if cur.status <> 'draft' then raise exception 'meeting already issued'; end if;
  select id into prev from meetings where project_id = cur.project_id and series = cur.series and meeting_no < cur.meeting_no
   order by meeting_no desc limit 1;
  if prev is null then return 0; end if;
  perform set_config('qc.carrying', 'on', true);
  with src as (
    update meeting_items set status = 'carried' where meeting_id = prev and kind = 'action' and status = 'open'
    returning *)
  insert into meeting_items(meeting_id, project_id, ord, kind, topic, body, owner_id, owner_name, due_date, status, origin_id, carried_from)
  select m, cur.project_id, -1000 + row_number() over (order by s.ord), 'action', s.topic, s.body, s.owner_id, s.owner_name, s.due_date, 'open',
         coalesce(s.origin_id, s.id), s.id
  from src s;
  get diagnostics n = row_count;
  perform set_config('qc.carrying', '', true);
  return n;
end $$;

create or replace function public.meeting_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.meeting_carry_forward(new.id);
  return null;
end $$;
drop trigger if exists meetings_created on public.meetings;
create trigger meetings_created after insert on public.meetings for each row execute function public.meeting_created();

drop policy if exists meetings_select on public.meetings;
create policy meetings_select on public.meetings for select to authenticated using (public.can_see_project(project_id));
drop policy if exists meetings_insert on public.meetings;
create policy meetings_insert on public.meetings for insert to authenticated
  with check (created_by = auth.uid() and public.has_perm(project_id, 'mt_manage'));
drop policy if exists meetings_update on public.meetings;
create policy meetings_update on public.meetings for update to authenticated
  using (status = 'draft' and public.has_perm(project_id, 'mt_manage')) with check (status = 'draft' and public.has_perm(project_id, 'mt_manage'));
drop policy if exists meetings_delete on public.meetings;
create policy meetings_delete on public.meetings for delete to authenticated
  using (status = 'draft' and public.has_perm(project_id, 'mt_manage')
         and not exists (select 1 from meeting_items i where i.meeting_id = meetings.id and i.carried_from is not null));
grant select, insert, delete on public.meetings to authenticated;
grant update (title, held_at, place, attendees, notes) on public.meetings to authenticated;

create or replace function public.meeting_editable(m text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from meetings where id = m and status = 'draft' and public.has_perm(project_id, 'mt_manage')) $$;
grant execute on function public.meeting_editable(text) to authenticated;

drop policy if exists meeting_items_select on public.meeting_items;
create policy meeting_items_select on public.meeting_items for select to authenticated using (public.can_see_project(project_id));
drop policy if exists meeting_items_insert on public.meeting_items;
create policy meeting_items_insert on public.meeting_items for insert to authenticated with check (public.meeting_editable(meeting_id));
drop policy if exists meeting_items_update on public.meeting_items;
create policy meeting_items_update on public.meeting_items for update to authenticated
  using (public.meeting_editable(meeting_id) and status is distinct from 'carried')
  with check (public.meeting_editable(meeting_id) and status is distinct from 'carried');
drop policy if exists meeting_items_delete on public.meeting_items;
create policy meeting_items_delete on public.meeting_items for delete to authenticated
  using (public.meeting_editable(meeting_id) and carried_from is null);
grant select, insert, delete on public.meeting_items to authenticated;
grant update (ord, kind, topic, body, owner_id, owner_name, due_date) on public.meeting_items to authenticated;

-- issue the minutes: frozen from now on (except action status); each action owner is told their open actions
create or replace function public.meeting_issue(m text) returns text
language plpgsql security definer set search_path = public as $$
declare cur meetings; o record;
begin
  select * into cur from meetings where id = m for update;
  if not found or not public.can_see_project(cur.project_id) then raise exception 'meeting not found'; end if;
  if not public.has_perm(cur.project_id, 'mt_manage') then raise exception 'not allowed' using errcode = '42501'; end if;
  if cur.status = 'issued' then return 'already'; end if;
  update meetings set status = 'issued', issued_by = auth.uid(), issued_at = now() where id = m;
  for o in select owner_id, count(*) n, string_agg('• ' || left(body, 120) || coalesce(' (ภายใน ' || to_char(due_date, 'DD/MM') || ')', ''), E'\n' order by ord) list
             from meeting_items where meeting_id = m and kind = 'action' and status = 'open' and owner_id is not null group by owner_id loop
    perform public.notify_users(array[o.owner_id], 'meeting_action', cur.project_id, m,
      'งานจากที่ประชุมครั้งที่ ' || cur.meeting_no || ' (' || o.n || ' รายการ)', o.list);
  end loop;
  perform public.log_doc_event(cur.project_id, 'meeting', m, 0, 'issue', 'draft', 'issued');
  return 'issued';
end $$;

-- the owner of an action (or mt_manage) sets its status: open / done / dropped
create or replace function public.action_update(p_item text, p_status text, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare it meeting_items;
begin
  select * into it from meeting_items where id = p_item for update;
  if not found or not public.can_see_project(it.project_id) then raise exception 'action not found'; end if;
  if it.kind <> 'action' then raise exception 'not an action item'; end if;
  if it.owner_id is distinct from auth.uid() and not public.has_perm(it.project_id, 'mt_manage') then
    raise exception 'only the owner or mt_manage' using errcode = '42501';
  end if;
  if it.status = 'carried' then raise exception 'carried to a later meeting: update it there'; end if;
  if p_status not in ('open', 'done', 'dropped') then raise exception 'unknown status %', p_status; end if;
  update meeting_items set status = p_status, done_note = coalesce(p_note, ''),
         done_at = case when p_status = 'open' then null else now() end where id = p_item;
  return p_status;
end $$;

-- 2. delay events -----------------------------------------------------------------------------------------------
create table if not exists public.delay_events (
  id            text primary key default ('de_' || replace(gen_random_uuid()::text, '-', '')),
  project_id    text not null references public.projects(id) on delete cascade,
  doc_no        text not null default '',
  cause         text not null check (cause in ('rain', 'material', 'design_change', 'owner_instruction', 'other')),
  title         text not null check (btrim(title) <> ''),
  description   text not null default '',
  started_on    date not null,
  ended_on      date,                                  -- null while it is still going on
  days          numeric(6,1) not null default 0 check (days >= 0),   -- working days lost, as recorded
  task_ids      text[] not null default '{}',
  rfi_id        text references public.rfis(id) on delete set null,
  vo_id         text references public.variations(id) on delete set null,
  attachments   text[] not null default '{}',
  recorded_by   uuid not null default auth.uid() references auth.users(id),
  status        text not null default 'recorded' check (status in ('recorded', 'claimed', 'granted', 'rejected')),
  granted_days  numeric(6,1),
  decided_by    uuid references auth.users(id),
  decided_at    timestamptz,
  decision_note text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (ended_on is null or ended_on >= started_on)
);
create unique index if not exists delay_events_no_idx on public.delay_events (project_id, doc_no);
create index if not exists delay_events_project_idx on public.delay_events (project_id, started_on);
create index if not exists delay_events_files_idx on public.delay_events using gin (attachments);
alter table public.delay_events enable row level security;

create or replace function public.guard_delay() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.status := 'recorded'; new.granted_days := null; new.decided_by := null; new.decided_at := null; new.decision_note := '';
      new.created_at := now();
    end if;
    new.doc_no := public.fmt_doc_no('DLY', public.next_doc_no(new.project_id, 'DLY'));
  end if;
  if (tg_op = 'INSERT' or new.task_ids is distinct from old.task_ids) and not public.tasks_in_project(new.task_ids, new.project_id) then
    raise exception 'plan task is not in this project';
  end if;
  if new.rfi_id is not null and not exists (select 1 from rfis where id = new.rfi_id and project_id = new.project_id) then
    raise exception 'RFI is not in this project';
  end if;
  if new.vo_id is not null and not exists (select 1 from variations where id = new.vo_id and project_id = new.project_id) then
    raise exception 'variation is not in this project';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists delay_events_guard on public.delay_events;
create trigger delay_events_guard before insert or update on public.delay_events for each row execute function public.guard_delay();

create or replace function public.delay_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.log_doc_event(new.project_id, 'delay', new.id, 0, 'created', null, new.status, new.description, new.attachments);
  return null;
end $$;
drop trigger if exists delay_events_created on public.delay_events;
create trigger delay_events_created after insert on public.delay_events for each row execute function public.delay_created();

create or replace function public.delay_visible(p text, who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_see_project(p) and (public.my_contractor(p) is null or who = auth.uid()) $$;
grant execute on function public.delay_visible(text, uuid) to authenticated;

drop policy if exists delay_select on public.delay_events;
create policy delay_select on public.delay_events for select to authenticated using (public.delay_visible(project_id, recorded_by));
drop policy if exists delay_insert on public.delay_events;
create policy delay_insert on public.delay_events for insert to authenticated
  with check (recorded_by = auth.uid() and public.has_perm(project_id, 'dl_record'));
drop policy if exists delay_update on public.delay_events;
create policy delay_update on public.delay_events for update to authenticated
  using (status = 'recorded' and public.has_perm(project_id, 'dl_record') and public.delay_visible(project_id, recorded_by))
  with check (status = 'recorded' and public.has_perm(project_id, 'dl_record'));
grant select, insert on public.delay_events to authenticated;
grant update (cause, title, description, started_on, ended_on, days, task_ids, rfi_id, vo_id, attachments) on public.delay_events to authenticated;

-- actions: claim · unclaim · grant (p_days, default the recorded days) · reject
create or replace function public.delay_act(p_id text, p_action text, p_note text default '', p_days numeric default null)
returns text language plpgsql security definer set search_path = public as $$
declare d delay_events; me uuid := auth.uid(); was text;
begin
  select * into d from delay_events where id = p_id for update;
  if not found or not public.delay_visible(d.project_id, d.recorded_by) then raise exception 'delay not found'; end if;
  was := d.status; p_note := coalesce(p_note, '');
  if p_action in ('claim', 'unclaim') then
    if not public.has_perm(d.project_id, 'dl_record') then raise exception 'not allowed' using errcode = '42501'; end if;
    if p_action = 'claim' and d.status <> 'recorded' or p_action = 'unclaim' and d.status <> 'claimed' then raise exception 'delay is %', d.status; end if;
    update delay_events set status = case p_action when 'claim' then 'claimed' else 'recorded' end where id = p_id returning * into d;
    if p_action = 'claim' then
      perform public.notify_users(public.perm_holders(d.project_id, 'dl_approve'), 'delay', d.project_id, d.id,
        'ขอขยายเวลา ' || d.doc_no || ': ' || d.title || ' (' || d.days || ' วัน)', p_note);
    end if;
  elsif p_action in ('grant', 'reject') then
    if not public.has_perm(d.project_id, 'dl_approve') then raise exception 'only dl_approve may decide' using errcode = '42501'; end if;
    if d.recorded_by = me then raise exception 'cannot decide your own record' using errcode = '42501'; end if;
    if d.status <> 'claimed' then raise exception 'delay is %', d.status; end if;
    if p_action = 'reject' and btrim(p_note) = '' then raise exception 'a reason is required'; end if;
    if p_days is not null and p_days < 0 then raise exception 'days cannot be negative'; end if;
    update delay_events set status = case p_action when 'grant' then 'granted' else 'rejected' end,
           granted_days = case p_action when 'grant' then coalesce(p_days, days) else 0 end,
           decided_by = me, decided_at = now(), decision_note = p_note where id = p_id returning * into d;
    perform public.notify_users(array[d.recorded_by], 'delay', d.project_id, d.id,
      case p_action when 'grant' then 'อนุมัติขยายเวลา ' || d.granted_days || ' วัน' else 'ไม่อนุมัติขยายเวลา' end || ': ' || d.doc_no, p_note);
  else
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_doc_event(d.project_id, 'delay', d.id, 0, p_action, was, d.status, p_note, '{}',
    case when p_action = 'grant' then jsonb_build_object('days', d.granted_days) else '{}' end);
  return d.status;
end $$;

create or replace function public.delay_summary(p text)
returns table (cause text, events int, days numeric, claimed numeric, granted numeric)
language sql stable security definer set search_path = public as $$
  select d.cause, count(*)::int, sum(d.days), coalesce(sum(d.days) filter (where d.status in ('claimed', 'granted', 'rejected')), 0),
         coalesce(sum(d.granted_days) filter (where d.status = 'granted'), 0)
  from delay_events d where d.project_id = p and public.delay_visible(d.project_id, d.recorded_by)
  group by d.cause order by d.cause $$;

-- 3. history, files, permissions, notifications ----------------------------------------------------------------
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
    else false end $$;

create or replace function public.doc_file_visible(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from submittals s where s.attachments @> array[path] and public.doc_visible('submittal', s.id))
      or exists (select 1 from rfis r where (r.attachments @> array[path] or r.answer_files @> array[path]) and public.doc_visible('rfi', r.id))
      or exists (select 1 from variations v where v.attachments @> array[path] and public.doc_visible('vo', v.id))
      or exists (select 1 from delay_events d where d.attachments @> array[path] and public.doc_visible('delay', d.id))
      or exists (select 1 from doc_events e where e.files @> array[path] and public.doc_visible(e.doc_type, e.doc_id)) $$;

revoke execute on function public.guard_meeting(), public.guard_meeting_item(), public.meeting_created(), public.guard_delay(),
  public.delay_created() from public, anon, authenticated;
revoke execute on function public.meeting_carry_forward(text), public.meeting_issue(text), public.action_update(text, text, text),
  public.delay_act(text, text, text, numeric), public.delay_summary(text) from public, anon;
grant execute on function public.meeting_carry_forward(text), public.meeting_issue(text), public.action_update(text, text, text),
  public.delay_act(text, text, text, numeric), public.delay_summary(text) to authenticated;

update public.roles set perms = array_append(perms, 'mt_manage') where id in ('pm', 'qc') and not ('mt_manage' = any(perms));
update public.roles set perms = array_append(perms, 'dl_record') where id in ('pm', 'qc', 'foreman') and not ('dl_record' = any(perms));
update public.roles set perms = array_append(perms, 'dl_approve') where id in ('pm', 'owner_rep') and not ('dl_approve' = any(perms));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('assign','fixed','rejected','approved','overdue',
   'request','request_accepted','request_result','request_cancelled','request_moved','request_today',
   'critical','escalate',
   'submittal','submittal_decision','rfi','rfi_answer',
   'vo','vo_decision','claim','claim_decision',
   'meeting_action','delay'));

create or replace function public.qc_schema() returns int language sql immutable as $$ select 21 $$;
grant execute on function public.qc_schema() to anon, authenticated;
