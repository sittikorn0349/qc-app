-- 023 · Part B construction documents (5): safety (B2), transmittals / letters (B3), warranty defects from owners (B4)
--       — spec docs/PLAN-CONSTRUCTION.md.
--
-- (1) safety_incidents (อุบัติเหตุ / เกือบเกิดอุบัติเหตุ): anyone with sf_report reports; sf_manage investigates and closes
--     (a corrective action is required to close). Serious ones (injury, high / critical) also go to the PMs at once.
-- (2) work_permits (ใบอนุญาตทำงาน: ที่สูง, งานร้อน, ที่อับอากาศ …): requested → approved (sf_manage, never one's own,
--     only while still valid) | rejected → closed; cancelled. Valid from / to (at most 7 days); "expired" is an approved
--     permit past valid_to. active_work_permits(project) lists those in force now.
-- (3) toolbox_talks: topic, who led it, attendee list (jsonb) with the count kept, photos.
-- (4) equipment: register with certificate number and expiry. A daily job (06:35 Bangkok) tells sf_manage holders and
--     PMs once 14 days before expiry and once on expiry (stage resets when the date changes).
-- (5) transmittals (ใบนำส่งเอกสาร / หนังสือออก / หนังสือเข้า / บันทึก): numbered only when issued, per project and
--     series (TR, LT, IN, MEMO) by 019's next_doc_no() — one row-locking upsert, so numbers never repeat or collide
--     under concurrent issues. issued → acknowledged; void keeps the number.
-- (6) warranty (แจ้งซ่อมหลังส่งมอบ): wt_manage makes a link per unit (token, like 017's invites). The owner, without an
--     account, opens warranty_info(token) — unit, project and the status of that unit's own reports only — and
--     reports through report_warranty_defect(token, …), a security-definer function that checks the token, the input
--     and a daily limit. Nothing else is reachable anonymously. Staff handle reports with warranty_act().
-- (7) permissions sf_report, sf_manage, tr_send, wt_manage; notification kinds; qc_schema() → 23. Additive only.

-- 1. incidents --------------------------------------------------------------------------------------------------
create table if not exists public.safety_incidents (
  id                text primary key default ('si_' || replace(gen_random_uuid()::text, '-', '')),
  project_id        text not null references public.projects(id) on delete cascade,
  doc_no            text not null default '',
  kind              text not null default 'near_miss'
                    check (kind in ('injury','property','near_miss','unsafe_act','unsafe_condition','environment')),
  severity          text not null default 'low' check (severity in ('low','medium','high','critical')),
  occurred_at       timestamptz not null,
  location          text not null default '',
  description       text not null check (btrim(description) <> ''),
  persons           jsonb not null default '[]' check (jsonb_typeof(persons) = 'array'),   -- [{name, firm, injury}]
  contractor_id     text references public.contractors(id) on delete set null,
  photos            text[] not null default '{}',
  immediate_action  text not null default '',
  root_cause        text not null default '',
  corrective_action text not null default '',
  lost_days         int  not null default 0 check (lost_days >= 0),
  status            text not null default 'open' check (status in ('open','investigating','closed')),
  reported_by       uuid not null default auth.uid() references auth.users(id),
  closed_by         uuid references auth.users(id),
  closed_at         timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create unique index if not exists safety_incidents_no_idx on public.safety_incidents (project_id, doc_no);
create index if not exists safety_incidents_files_idx on public.safety_incidents using gin (photos);
alter table public.safety_incidents enable row level security;

create or replace function public.guard_incident() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.status := 'open'; new.closed_by := null; new.closed_at := null; new.created_at := now();
      new.contractor_id := public.row_firm(new.project_id, new.contractor_id);
    end if;
    new.doc_no := public.fmt_doc_no('INC', public.next_doc_no(new.project_id, 'INC'));
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists safety_incidents_guard on public.safety_incidents;
create trigger safety_incidents_guard before insert or update on public.safety_incidents for each row execute function public.guard_incident();

create or replace function public.incident_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare serious boolean := new.kind = 'injury' or new.severity in ('high', 'critical');
begin
  perform public.log_doc_event(new.project_id, 'incident', new.id, 0, 'created', null, new.status, new.description, new.photos);
  perform public.notify_users(public.perm_holders(new.project_id, 'sf_manage')
                              || case when serious then array(select public.project_pm_ids(new.project_id)) else '{}'::uuid[] end,
    'incident', new.project_id, new.id,
    case when serious then '[ด่วน] ' else '' end
      || case new.kind when 'injury' then 'อุบัติเหตุมีผู้บาดเจ็บ' when 'property' then 'อุบัติเหตุทรัพย์สินเสียหาย'
                       when 'near_miss' then 'เกือบเกิดอุบัติเหตุ' when 'environment' then 'เหตุด้านสิ่งแวดล้อม'
                       else 'พบการกระทำ/สภาพไม่ปลอดภัย' end || ' ' || new.doc_no,
    concat_ws(' · ', nullif(new.location, ''), left(new.description, 200), 'แจ้งโดย ' || public.person_name(new.reported_by)));
  return null;
end $$;
drop trigger if exists safety_incidents_created on public.safety_incidents;
create trigger safety_incidents_created after insert on public.safety_incidents for each row execute function public.incident_created();

drop policy if exists incidents_select on public.safety_incidents;
create policy incidents_select on public.safety_incidents for select to authenticated
  using (public.firm_row_visible(project_id, contractor_id, reported_by, null));
drop policy if exists incidents_insert on public.safety_incidents;
create policy incidents_insert on public.safety_incidents for insert to authenticated
  with check (reported_by = auth.uid() and public.has_perm(project_id, 'sf_report'));
drop policy if exists incidents_update on public.safety_incidents;
create policy incidents_update on public.safety_incidents for update to authenticated
  using ((reported_by = auth.uid() and status = 'open') or (status <> 'closed' and public.has_perm(project_id, 'sf_manage')))
  with check ((reported_by = auth.uid() and status = 'open') or (status <> 'closed' and public.has_perm(project_id, 'sf_manage')));
grant select, insert on public.safety_incidents to authenticated;
grant update (kind, severity, occurred_at, location, description, persons, photos, immediate_action, root_cause, corrective_action, lost_days)
  on public.safety_incidents to authenticated;

-- actions: investigate · close (needs a corrective action) · reopen
create or replace function public.incident_act(p_id text, p_action text, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare r safety_incidents; was text;
begin
  select * into r from safety_incidents where id = p_id for update;
  if not found or not public.firm_row_visible(r.project_id, r.contractor_id, r.reported_by, null) then raise exception 'incident not found'; end if;
  if not public.has_perm(r.project_id, 'sf_manage') then raise exception 'only sf_manage' using errcode = '42501'; end if;
  was := r.status;
  if p_action = 'investigate' and r.status = 'open' then
    update safety_incidents set status = 'investigating' where id = p_id returning * into r;
  elsif p_action = 'close' and r.status in ('open', 'investigating') then
    if btrim(r.corrective_action) = '' then raise exception 'record the corrective action first'; end if;
    update safety_incidents set status = 'closed', closed_by = auth.uid(), closed_at = now() where id = p_id returning * into r;
  elsif p_action = 'reopen' and r.status = 'closed' then
    update safety_incidents set status = 'investigating', closed_by = null, closed_at = null where id = p_id returning * into r;
  else
    raise exception 'cannot % an incident that is %', p_action, r.status;
  end if;
  perform public.log_doc_event(r.project_id, 'incident', r.id, 0, p_action, was, r.status, coalesce(p_note, ''));
  return r.status;
end $$;

-- 2. work permits -----------------------------------------------------------------------------------------------
create table if not exists public.work_permits (
  id            text primary key default ('wp_' || replace(gen_random_uuid()::text, '-', '')),
  project_id    text not null references public.projects(id) on delete cascade,
  doc_no        text not null default '',
  permit_type   text not null check (permit_type in ('height','hot_work','confined_space','excavation','electrical','lifting','other')),
  location      text not null check (btrim(location) <> ''),
  description   text not null default '',
  contractor_id text references public.contractors(id) on delete set null,
  requested_by  uuid not null default auth.uid() references auth.users(id),
  workers       jsonb not null default '[]' check (jsonb_typeof(workers) = 'array'),     -- [{name, firm, cert?}]
  checklist     jsonb not null default '{}' check (jsonb_typeof(checklist) = 'object'),  -- precautions ticked, per type
  attachments   text[] not null default '{}',
  valid_from    timestamptz not null,
  valid_to      timestamptz not null,
  status        text not null default 'requested' check (status in ('requested','approved','rejected','closed','cancelled')),
  approved_by   uuid references auth.users(id),
  approved_at   timestamptz,
  decision_note text not null default '',
  closed_by     uuid references auth.users(id),
  closed_at     timestamptz,
  close_note    text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (valid_to > valid_from and valid_to <= valid_from + interval '7 days')
);
create unique index if not exists work_permits_no_idx on public.work_permits (project_id, doc_no);
create index if not exists work_permits_valid_idx on public.work_permits (project_id, valid_to) where status = 'approved';
create index if not exists work_permits_files_idx on public.work_permits using gin (attachments);
alter table public.work_permits enable row level security;

create or replace function public.guard_work_permit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.status := 'requested'; new.approved_by := null; new.approved_at := null; new.decision_note := '';
      new.closed_by := null; new.closed_at := null; new.close_note := ''; new.created_at := now();
      new.contractor_id := public.row_firm(new.project_id, new.contractor_id);
    end if;
    new.doc_no := public.fmt_doc_no('PTW', public.next_doc_no(new.project_id, 'PTW'));
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists work_permits_guard on public.work_permits;
create trigger work_permits_guard before insert or update on public.work_permits for each row execute function public.guard_work_permit();

create or replace function public.permit_type_th(t text) returns text language sql immutable as $$
  select case t when 'height' then 'ทำงานบนที่สูง' when 'hot_work' then 'งานที่ก่อให้เกิดความร้อน/ประกายไฟ'
                when 'confined_space' then 'ทำงานในที่อับอากาศ' when 'excavation' then 'งานขุด' when 'electrical' then 'งานไฟฟ้า'
                when 'lifting' then 'งานยก' else 'งานอื่น ๆ' end $$;

create or replace function public.work_permit_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.log_doc_event(new.project_id, 'permit', new.id, 0, 'created', null, new.status, new.description, new.attachments);
  perform public.notify_users(public.perm_holders(new.project_id, 'sf_manage'), 'permit', new.project_id, new.id,
    'ขออนุญาต' || public.permit_type_th(new.permit_type) || ' ' || new.doc_no,
    concat_ws(' · ', new.location, to_char(new.valid_from at time zone 'Asia/Bangkok', 'DD/MM HH24:MI') || '–'
              || to_char(new.valid_to at time zone 'Asia/Bangkok', 'DD/MM HH24:MI'), 'โดย ' || public.person_name(new.requested_by)));
  return null;
end $$;
drop trigger if exists work_permits_created on public.work_permits;
create trigger work_permits_created after insert on public.work_permits for each row execute function public.work_permit_created();

drop policy if exists permits_select on public.work_permits;
create policy permits_select on public.work_permits for select to authenticated
  using (public.firm_row_visible(project_id, contractor_id, requested_by, null));
drop policy if exists permits_insert on public.work_permits;
create policy permits_insert on public.work_permits for insert to authenticated
  with check (requested_by = auth.uid() and public.has_perm(project_id, 'sf_report'));
drop policy if exists permits_update on public.work_permits;
create policy permits_update on public.work_permits for update to authenticated
  using (requested_by = auth.uid() and status = 'requested') with check (requested_by = auth.uid() and status = 'requested');
grant select, insert on public.work_permits to authenticated;
grant update (permit_type, location, description, workers, checklist, attachments, valid_from, valid_to) on public.work_permits to authenticated;

-- actions: approve · reject · close · cancel
create or replace function public.permit_act(p_id text, p_action text, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare r work_permits; me uuid := auth.uid(); boss boolean; was text;
begin
  select * into r from work_permits where id = p_id for update;
  if not found or not public.firm_row_visible(r.project_id, r.contractor_id, r.requested_by, null) then raise exception 'permit not found'; end if;
  boss := public.has_perm(r.project_id, 'sf_manage');
  was := r.status; p_note := coalesce(p_note, '');
  if p_action in ('approve', 'reject') then
    if not boss then raise exception 'only sf_manage may approve' using errcode = '42501'; end if;
    if r.requested_by = me then raise exception 'cannot approve your own permit' using errcode = '42501'; end if;
    if r.status <> 'requested' then raise exception 'permit is %', r.status; end if;
    if p_action = 'approve' and r.valid_to <= now() then raise exception 'the permit period is already over'; end if;
    if p_action = 'reject' and btrim(p_note) = '' then raise exception 'a reason is required'; end if;
    update work_permits set status = case p_action when 'approve' then 'approved' else 'rejected' end,
           approved_by = me, approved_at = now(), decision_note = p_note where id = p_id returning * into r;
    perform public.notify_users(array[r.requested_by], 'permit_decision', r.project_id, r.id,
      case p_action when 'approve' then 'อนุญาต' else 'ไม่อนุญาต' end || public.permit_type_th(r.permit_type) || ' ' || r.doc_no, p_note);
  elsif p_action = 'close' then
    if not (boss or r.requested_by = me) then raise exception 'not allowed' using errcode = '42501'; end if;
    if r.status <> 'approved' then raise exception 'permit is %', r.status; end if;
    update work_permits set status = 'closed', closed_by = me, closed_at = now(), close_note = p_note where id = p_id returning * into r;
  elsif p_action = 'cancel' then
    if not (boss or r.requested_by = me) then raise exception 'not allowed' using errcode = '42501'; end if;
    if r.status <> 'requested' then raise exception 'permit is %', r.status; end if;
    update work_permits set status = 'cancelled', close_note = p_note where id = p_id returning * into r;
  else
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_doc_event(r.project_id, 'permit', r.id, 0, p_action, was, r.status, p_note);
  return r.status;
end $$;

create or replace function public.active_work_permits(p text)
returns table (id text, doc_no text, permit_type text, location text, valid_to timestamptz, firm text)
language sql stable security definer set search_path = public as $$
  select w.id, w.doc_no, w.permit_type, w.location, w.valid_to, c.name
  from work_permits w left join contractors c on c.id = w.contractor_id
  where w.project_id = p and w.status = 'approved' and now() between w.valid_from and w.valid_to
    and public.firm_row_visible(w.project_id, w.contractor_id, w.requested_by, null)
  order by w.valid_to $$;

-- 3. toolbox talks ----------------------------------------------------------------------------------------------
create table if not exists public.toolbox_talks (
  id             text primary key default ('tb_' || replace(gen_random_uuid()::text, '-', '')),
  project_id     text not null references public.projects(id) on delete cascade,
  held_at        timestamptz not null default now(),
  topic          text not null check (btrim(topic) <> ''),
  conductor_id   uuid default auth.uid() references auth.users(id),
  conductor_name text not null default '',
  contractor_id  text references public.contractors(id) on delete set null,
  attendees      jsonb not null default '[]' check (jsonb_typeof(attendees) = 'array'),   -- [{name, firm?, user_id?}]
  attendee_count int  not null default 0,
  duration_min   int  check (duration_min is null or duration_min between 1 and 480),
  photos         text[] not null default '{}',
  notes          text not null default '',
  created_by     uuid not null default auth.uid() references auth.users(id),
  created_at     timestamptz not null default now()
);
create index if not exists toolbox_talks_project_idx on public.toolbox_talks (project_id, held_at desc);
create index if not exists toolbox_talks_files_idx on public.toolbox_talks using gin (photos);
alter table public.toolbox_talks enable row level security;

create or replace function public.guard_toolbox() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and auth.uid() is not null then new.contractor_id := public.row_firm(new.project_id, new.contractor_id); end if;
  new.attendee_count := jsonb_array_length(new.attendees);
  return new;
end $$;
drop trigger if exists toolbox_talks_guard on public.toolbox_talks;
create trigger toolbox_talks_guard before insert or update on public.toolbox_talks for each row execute function public.guard_toolbox();

drop policy if exists toolbox_select on public.toolbox_talks;
create policy toolbox_select on public.toolbox_talks for select to authenticated
  using (public.firm_row_visible(project_id, contractor_id, created_by, conductor_id));
drop policy if exists toolbox_insert on public.toolbox_talks;
create policy toolbox_insert on public.toolbox_talks for insert to authenticated
  with check (created_by = auth.uid() and public.has_perm(project_id, 'sf_report'));
drop policy if exists toolbox_update on public.toolbox_talks;
create policy toolbox_update on public.toolbox_talks for update to authenticated
  using (created_by = auth.uid() or public.has_perm(project_id, 'sf_manage'))
  with check (created_by = auth.uid() or public.has_perm(project_id, 'sf_manage'));
drop policy if exists toolbox_delete on public.toolbox_talks;
create policy toolbox_delete on public.toolbox_talks for delete to authenticated
  using (created_by = auth.uid() or public.has_perm(project_id, 'sf_manage'));
grant select, insert, delete on public.toolbox_talks to authenticated;
grant update (held_at, topic, conductor_name, attendees, duration_min, photos, notes) on public.toolbox_talks to authenticated;

-- 4. equipment register -----------------------------------------------------------------------------------------
create table if not exists public.equipment (
  id             text primary key default ('eq_' || replace(gen_random_uuid()::text, '-', '')),
  project_id     text not null references public.projects(id) on delete cascade,
  name           text not null check (btrim(name) <> ''),
  kind           text not null default '',              -- tower crane, mobile crane, hoist, scaffold, excavator …
  reg_no         text not null default '',
  contractor_id  text references public.contractors(id) on delete set null,
  cert_no        text not null default '',
  cert_expires   date,
  inspected_on   date,
  inspector      text not null default '',
  status         text not null default 'in_use' check (status in ('in_use','out_of_service','removed')),
  attachments    text[] not null default '{}',
  notes          text not null default '',
  reminded_stage smallint not null default 0,            -- 1 = told 14 days before, 2 = told on expiry
  created_by     uuid default auth.uid() references auth.users(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists equipment_expiry_idx on public.equipment (cert_expires) where status = 'in_use';
create index if not exists equipment_files_idx on public.equipment using gin (attachments);
alter table public.equipment enable row level security;

create or replace function public.guard_equipment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.reminded_stage := 0; end if;
    if new.contractor_id is not null and not exists (select 1 from contractors where id = new.contractor_id and project_id = new.project_id) then
      raise exception 'unknown firm';
    end if;
  elsif new.cert_expires is distinct from old.cert_expires then
    new.reminded_stage := 0;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists equipment_guard on public.equipment;
create trigger equipment_guard before insert or update on public.equipment for each row execute function public.guard_equipment();

drop policy if exists equipment_select on public.equipment;
create policy equipment_select on public.equipment for select to authenticated using (public.can_see_project(project_id));
drop policy if exists equipment_write on public.equipment;
create policy equipment_write on public.equipment for all to authenticated
  using (public.has_perm(project_id, 'sf_manage')) with check (public.has_perm(project_id, 'sf_manage'));
grant select, insert, delete on public.equipment to authenticated;
grant update (name, kind, reg_no, contractor_id, cert_no, cert_expires, inspected_on, inspector, status, attachments, notes) on public.equipment to authenticated;

create or replace function public.queue_equipment_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; today date := (now() at time zone 'Asia/Bangkok')::date; soon text[]; gone text[];
begin
  select coalesce(array_agg(id) filter (where cert_expires > today and reminded_stage < 1), '{}'),
         coalesce(array_agg(id) filter (where cert_expires <= today and reminded_stage < 2), '{}')
    into soon, gone
  from equipment where status = 'in_use' and cert_expires is not null and cert_expires <= today + 14;
  for r in
    select e.project_id, u, count(*) k, bool_or(e.id = any(gone)) expired,
           string_agg(e.name || coalesce(' ' || nullif(e.reg_no, ''), '') || ' · หมดอายุ ' || to_char(e.cert_expires, 'DD/MM/YYYY')
                      || case when e.id = any(gone) then ' (หมดแล้ว)' else '' end, E'\n' order by e.cert_expires) list
    from equipment e
    cross join lateral unnest(public.perm_holders(e.project_id, 'sf_manage') || array(select public.project_pm_ids(e.project_id))) u
    where e.id = any(soon || gone)
    group by e.project_id, u
  loop
    n := n + public.notify_users(array[r.u], 'equipment_expiry', r.project_id, null,
      case when r.expired then 'ใบรับรองเครื่องจักรหมดอายุ' else 'ใบรับรองเครื่องจักรใกล้หมดอายุ' end || ' ' || r.k || ' รายการ', r.list);
  end loop;
  update equipment set reminded_stage = 1 where id = any(soon);
  update equipment set reminded_stage = 2 where id = any(gone);
  return n;
end $$;

do $$ begin
  perform cron.schedule('qc-equipment-expiry', '35 23 * * *', 'select public.queue_equipment_reminders()');  -- 06:35 Asia/Bangkok
exception when others then raise notice 'pg_cron not available: %', sqlerrm;
end $$;

-- 5. transmittals and letters -----------------------------------------------------------------------------------
create table if not exists public.transmittals (
  id            text primary key default ('tr_' || replace(gen_random_uuid()::text, '-', '')),
  project_id    text not null references public.projects(id) on delete cascade,
  kind          text not null default 'transmittal' check (kind in ('transmittal','letter_out','letter_in','memo')),
  doc_no        text not null default '',          -- given when issued / registered
  subject       text not null check (btrim(subject) <> ''),
  to_party      text not null default '',
  from_party    text not null default '',
  cc            text not null default '',
  ref_no        text not null default '',          -- the other side's number (incoming) or the number replied to
  reply_to      text references public.transmittals(id) on delete set null,
  to_user       uuid references auth.users(id),    -- a member to tell when issued (optional)
  body          text not null default '',
  items         jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),   -- [{title, rev, copies, purpose}]
  attachments   text[] not null default '{}',
  contractor_id text references public.contractors(id) on delete set null,
  status        text not null default 'draft' check (status in ('draft','issued','acknowledged','void')),
  issued_by     uuid references auth.users(id),
  issued_at     timestamptz,
  ack_name      text not null default '',
  ack_at        timestamptz,
  void_note     text not null default '',
  created_by    uuid not null default auth.uid() references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists transmittals_no_idx on public.transmittals (project_id, doc_no) where doc_no <> '';
create index if not exists transmittals_project_idx on public.transmittals (project_id, kind, issued_at desc);
create index if not exists transmittals_files_idx on public.transmittals using gin (attachments);
alter table public.transmittals enable row level security;

create or replace function public.guard_transmittal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.status := 'draft'; new.doc_no := ''; new.issued_by := null; new.issued_at := null; new.ack_name := ''; new.ack_at := null;
    new.void_note := ''; new.created_at := now();
    new.contractor_id := public.row_firm(new.project_id, new.contractor_id);
  end if;
  if tg_op = 'INSERT' or new.to_user is distinct from old.to_user then
    perform public.must_be_member(new.project_id, new.to_user, 'recipient');
  end if;
  if new.reply_to is not null and (tg_op = 'INSERT' or new.reply_to is distinct from old.reply_to)
     and not exists (select 1 from transmittals where id = new.reply_to and project_id = new.project_id) then
    raise exception 'replied-to document is not in this project';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists transmittals_guard on public.transmittals;
create trigger transmittals_guard before insert or update on public.transmittals for each row execute function public.guard_transmittal();

drop policy if exists transmittals_select on public.transmittals;
create policy transmittals_select on public.transmittals for select to authenticated
  using (public.firm_row_visible(project_id, contractor_id, created_by, to_user));
drop policy if exists transmittals_insert on public.transmittals;
create policy transmittals_insert on public.transmittals for insert to authenticated
  with check (created_by = auth.uid() and public.has_perm(project_id, 'tr_send'));
drop policy if exists transmittals_update on public.transmittals;
create policy transmittals_update on public.transmittals for update to authenticated
  using (status = 'draft' and public.has_perm(project_id, 'tr_send') and public.firm_row_visible(project_id, contractor_id, created_by, to_user))
  with check (status = 'draft' and public.has_perm(project_id, 'tr_send'));
drop policy if exists transmittals_delete on public.transmittals;
create policy transmittals_delete on public.transmittals for delete to authenticated
  using (status = 'draft' and created_by = auth.uid());
grant select, insert, delete on public.transmittals to authenticated;
grant update (kind, subject, to_party, from_party, cc, ref_no, reply_to, to_user, body, items, attachments) on public.transmittals to authenticated;

-- actions: issue (number given now) · acknowledge (p_name = who received it) · void (reason; the number stays used)
create or replace function public.transmittal_act(p_id text, p_action text, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare t transmittals; was text; series text;
begin
  select * into t from transmittals where id = p_id for update;
  if not found or not public.firm_row_visible(t.project_id, t.contractor_id, t.created_by, t.to_user) then raise exception 'document not found'; end if;
  if not public.has_perm(t.project_id, 'tr_send') and not (p_action = 'acknowledge' and t.to_user = auth.uid()) then
    raise exception 'only tr_send' using errcode = '42501';
  end if;
  was := t.status; p_note := coalesce(p_note, '');
  if p_action = 'issue' then
    if t.status <> 'draft' then raise exception 'document is %', t.status; end if;
    series := case t.kind when 'transmittal' then 'TR' when 'letter_out' then 'LT' when 'letter_in' then 'IN' else 'MEMO' end;
    update transmittals set status = 'issued', issued_by = auth.uid(), issued_at = now(),
           doc_no = public.fmt_doc_no(series, public.next_doc_no(t.project_id, series)) where id = p_id returning * into t;
    if t.to_user is not null then
      perform public.notify_users(array[t.to_user], 'transmittal', t.project_id, t.id, 'เอกสาร ' || t.doc_no || ': ' || t.subject,
        concat_ws(' · ', nullif(t.from_party, ''), jsonb_array_length(t.items) || ' รายการ'));
    end if;
  elsif p_action = 'acknowledge' then
    if t.status <> 'issued' then raise exception 'document is %', t.status; end if;
    update transmittals set status = 'acknowledged', ack_at = now(),
           ack_name = coalesce(nullif(btrim(p_note), ''), public.person_name(auth.uid())) where id = p_id returning * into t;
  elsif p_action = 'void' then
    if t.status not in ('issued', 'acknowledged') then raise exception 'document is %', t.status; end if;
    if btrim(p_note) = '' then raise exception 'a reason is required'; end if;
    update transmittals set status = 'void', void_note = p_note where id = p_id returning * into t;
  else
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_doc_event(t.project_id, 'transmittal', t.id, 0, p_action, was, t.status, p_note, '{}', jsonb_build_object('doc_no', t.doc_no));
  return t.doc_no;
end $$;

-- 6. warranty defects reported by owners through a link -------------------------------------------------------
create table if not exists public.warranty_links (
  token      text primary key default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  project_id text not null references public.projects(id) on delete cascade,
  unit_label text not null check (btrim(unit_label) <> ''),      -- house / unit / room
  owner_hint text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 year',   -- end of the warranty period
  revoked_at timestamptz
);
alter table public.warranty_links enable row level security;
drop policy if exists wlinks_select on public.warranty_links;
create policy wlinks_select on public.warranty_links for select to authenticated using (public.has_perm(project_id, 'wt_manage'));
drop policy if exists wlinks_insert on public.warranty_links;
create policy wlinks_insert on public.warranty_links for insert to authenticated
  with check (created_by = auth.uid() and public.has_perm(project_id, 'wt_manage') and revoked_at is null);
drop policy if exists wlinks_update on public.warranty_links;
create policy wlinks_update on public.warranty_links for update to authenticated
  using (public.has_perm(project_id, 'wt_manage')) with check (public.has_perm(project_id, 'wt_manage'));
grant select, insert on public.warranty_links to authenticated;
grant update (unit_label, owner_hint, expires_at, revoked_at) on public.warranty_links to authenticated;

create table if not exists public.warranty_defects (
  id             text primary key default ('wd_' || replace(gen_random_uuid()::text, '-', '')),
  project_id     text not null references public.projects(id) on delete cascade,
  token          text references public.warranty_links(token) on delete set null,
  doc_no         text not null default '',
  unit_label     text not null default '',
  reporter_name  text not null default '',
  reporter_phone text not null default '',
  location       text not null default '',
  description    text not null check (btrim(description) <> ''),
  photo_data     text[] not null default '{}',     -- small images sent by the owner (data URLs; no storage access anonymously)
  photos         text[] not null default '{}',     -- storage paths added by staff
  status         text not null default 'new' check (status in ('new','acknowledged','scheduled','fixed','closed','rejected')),
  assignee_id    uuid references auth.users(id),
  contractor_id  text references public.contractors(id) on delete set null,
  scheduled_on   date,
  response_note  text not null default '',         -- shown to the owner
  fixed_at       timestamptz,
  closed_at      timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index if not exists warranty_defects_no_idx on public.warranty_defects (project_id, doc_no);
create index if not exists warranty_defects_token_idx on public.warranty_defects (token, created_at);
create index if not exists warranty_defects_files_idx on public.warranty_defects using gin (photos);
alter table public.warranty_defects enable row level security;

create or replace function public.guard_warranty_defect() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.doc_no := public.fmt_doc_no('WTY', public.next_doc_no(new.project_id, 'WTY')); end if;
  if tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id then
    perform public.must_be_member(new.project_id, new.assignee_id, 'assignee');
    if new.assignee_id is not null then
      new.contractor_id := (select contractor_id from project_members where project_id = new.project_id and user_id = new.assignee_id);
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists warranty_defects_guard on public.warranty_defects;
create trigger warranty_defects_guard before insert or update on public.warranty_defects for each row execute function public.guard_warranty_defect();

drop policy if exists wdefects_select on public.warranty_defects;
create policy wdefects_select on public.warranty_defects for select to authenticated
  using (public.firm_row_visible(project_id, contractor_id, assignee_id, null));
drop policy if exists wdefects_insert on public.warranty_defects;
create policy wdefects_insert on public.warranty_defects for insert to authenticated
  with check (public.has_perm(project_id, 'wt_manage') and status = 'new' and token is null);   -- staff log a phone call
grant select, insert on public.warranty_defects to authenticated;

-- what the owner's page shows: the unit and its own reports (no names, no internal fields)
create or replace function public.warranty_info(t text)
returns table (project text, company text, unit text, valid boolean, expires_at timestamptz, reports jsonb)
language sql stable security definer set search_path = public as $$
  select pr.name, (select name from company where id = 1), l.unit_label,
         l.revoked_at is null and l.expires_at > now(), l.expires_at,
         coalesce((select jsonb_agg(jsonb_build_object('no', d.doc_no, 'location', d.location, 'description', left(d.description, 300),
                                                       'status', d.status, 'scheduled_on', d.scheduled_on, 'reply', d.response_note,
                                                       'reported_at', d.created_at) order by d.created_at desc)
                   from warranty_defects d where d.token = l.token), '[]'::jsonb)
  from warranty_links l join projects pr on pr.id = l.project_id
  where l.token = t $$;

create or replace function public.report_warranty_defect(t text, name text, phone text, loc text, description text,
                                                         photos text[] default '{}')
returns text language plpgsql security definer set search_path = public as $$
declare l warranty_links; d warranty_defects;
begin
  select * into l from warranty_links where token = t;
  if not found or l.revoked_at is not null or l.expires_at <= now() then raise exception 'link not valid'; end if;
  name := btrim(coalesce(name, '')); phone := btrim(coalesce(phone, '')); loc := btrim(coalesce(loc, ''));
  description := btrim(coalesce(description, '')); photos := coalesce(photos, '{}');
  if name = '' or length(name) > 120 then raise exception 'name required'; end if;
  if phone !~ '^[0-9+\- ]{0,20}$' then raise exception 'phone not accepted'; end if;
  if description = '' or length(description) > 2000 or length(loc) > 200 then raise exception 'description required (2000 characters at most)'; end if;
  if cardinality(photos) > 3 or exists (select 1 from unnest(photos) p
       where p is null or p !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or length(p) > 400000) then
    raise exception 'photos not accepted (3 JPEG/PNG/WebP at most, 300 KB each)';
  end if;
  if (select count(*) from warranty_defects where token = t and created_at > now() - interval '1 day') >= 10
     or (select count(*) from warranty_defects where token = t and status not in ('closed', 'rejected')) >= 30 then
    raise exception 'too many reports from this link; please call the project office';
  end if;
  insert into warranty_defects(project_id, token, unit_label, reporter_name, reporter_phone, location, description, photo_data)
  values (l.project_id, t, l.unit_label, name, phone, loc, description, photos) returning * into d;
  perform public.log_doc_event(d.project_id, 'warranty', d.id, 0, 'reported', null, 'new', '', '{}', jsonb_build_object('by', name));
  perform public.notify_users(public.perm_holders(d.project_id, 'wt_manage'), 'warranty', d.project_id, d.id,
    'แจ้งซ่อม ' || d.doc_no || ' · ' || d.unit_label, concat_ws(' · ', nullif(loc, ''), left(description, 200), name, nullif(phone, '')));
  return d.doc_no;
end $$;

-- actions (staff): acknowledge · assign (p_assignee) · schedule (p_date) · fixed · close · reject · reopen.
-- p_note becomes the reply the owner sees. The assignee may mark 'fixed'; everything else needs wt_manage.
create or replace function public.warranty_act(p_id text, p_action text, p_note text default '', p_assignee uuid default null,
                                               p_date date default null)
returns text language plpgsql security definer set search_path = public as $$
declare d warranty_defects; boss boolean; was text;
begin
  select * into d from warranty_defects where id = p_id for update;
  if not found or not public.firm_row_visible(d.project_id, d.contractor_id, d.assignee_id, null) then raise exception 'report not found'; end if;
  boss := public.has_perm(d.project_id, 'wt_manage');
  if not boss and not (p_action = 'fixed' and d.assignee_id = auth.uid()) then raise exception 'only wt_manage' using errcode = '42501'; end if;
  was := d.status;
  if p_action = 'reopen' then
    if d.status not in ('fixed', 'closed', 'rejected') then raise exception 'report is %', d.status; end if;
  elsif d.status in ('closed', 'rejected') then
    raise exception 'report is %', d.status;
  end if;
  if p_action = 'reject' and btrim(coalesce(p_note, '')) = '' then raise exception 'a reason is required'; end if;
  if p_action = 'schedule' and p_date is null then raise exception 'date required'; end if;
  if p_action = 'assign' and p_assignee is null then raise exception 'choose who fixes it'; end if;
  if p_action not in ('acknowledge', 'assign', 'schedule', 'fixed', 'close', 'reject', 'reopen') then raise exception 'unknown action %', p_action; end if;
  update warranty_defects set
    status = case p_action when 'acknowledge' then 'acknowledged' when 'assign' then case when status = 'new' then 'acknowledged' else status end
                           when 'schedule' then 'scheduled' when 'fixed' then 'fixed' when 'close' then 'closed'
                           when 'reject' then 'rejected' else 'acknowledged' end,
    assignee_id = case when p_action = 'assign' then p_assignee else assignee_id end,
    scheduled_on = case when p_action = 'schedule' then p_date else scheduled_on end,
    fixed_at = case when p_action = 'fixed' then now() when p_action = 'reopen' then null else fixed_at end,
    closed_at = case when p_action in ('close', 'reject') then now() when p_action = 'reopen' then null else closed_at end,
    response_note = case when btrim(coalesce(p_note, '')) <> '' then p_note else response_note end
  where id = p_id returning * into d;
  if p_action = 'assign' then
    perform public.notify_users(array[d.assignee_id], 'warranty', d.project_id, d.id, 'งานแจ้งซ่อม ' || d.doc_no || ' · ' || d.unit_label,
      concat_ws(' · ', nullif(d.location, ''), left(d.description, 200), nullif(d.reporter_phone, '')));
  end if;
  perform public.log_doc_event(d.project_id, 'warranty', d.id, 0, p_action, was, d.status, coalesce(p_note, ''));
  return d.status;
end $$;

-- 7. history, files, permissions, notifications ----------------------------------------------------------------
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
    when 'incident' then exists (select 1 from safety_incidents x where x.id = i
                                   and public.firm_row_visible(x.project_id, x.contractor_id, x.reported_by, null))
    when 'permit' then exists (select 1 from work_permits w where w.id = i
                                 and public.firm_row_visible(w.project_id, w.contractor_id, w.requested_by, null))
    when 'transmittal' then exists (select 1 from transmittals x where x.id = i
                                      and public.firm_row_visible(x.project_id, x.contractor_id, x.created_by, x.to_user))
    when 'warranty' then exists (select 1 from warranty_defects w where w.id = i
                                   and public.firm_row_visible(w.project_id, w.contractor_id, w.assignee_id, null))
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
      or exists (select 1 from safety_incidents x where x.photos @> array[path] and public.doc_visible('incident', x.id))
      or exists (select 1 from work_permits w where w.attachments @> array[path] and public.doc_visible('permit', w.id))
      or exists (select 1 from toolbox_talks b where b.photos @> array[path]
                   and public.firm_row_visible(b.project_id, b.contractor_id, b.created_by, b.conductor_id))
      or exists (select 1 from equipment e where e.attachments @> array[path] and public.can_see_project(e.project_id))
      or exists (select 1 from transmittals x where x.attachments @> array[path] and public.doc_visible('transmittal', x.id))
      or exists (select 1 from warranty_defects w where w.photos @> array[path] and public.doc_visible('warranty', w.id))
      or exists (select 1 from doc_events e where e.files @> array[path] and public.doc_visible(e.doc_type, e.doc_id)) $$;

revoke execute on function public.guard_incident(), public.incident_created(), public.guard_work_permit(), public.work_permit_created(),
  public.guard_toolbox(), public.guard_equipment(), public.queue_equipment_reminders(), public.guard_transmittal(),
  public.guard_warranty_defect() from public, anon, authenticated;
revoke execute on function public.incident_act(text, text, text), public.permit_act(text, text, text), public.active_work_permits(text),
  public.transmittal_act(text, text, text), public.warranty_act(text, text, text, uuid, date) from public, anon;
grant execute on function public.incident_act(text, text, text), public.permit_act(text, text, text), public.active_work_permits(text),
  public.transmittal_act(text, text, text), public.warranty_act(text, text, text, uuid, date) to authenticated;
revoke execute on function public.warranty_info(text), public.report_warranty_defect(text, text, text, text, text, text[]) from public;
grant execute on function public.warranty_info(text), public.report_warranty_defect(text, text, text, text, text, text[]) to anon, authenticated;

update public.roles set perms = array_append(perms, 'sf_report') where id in ('pm', 'qc', 'foreman', 'headman', 'sub') and not ('sf_report' = any(perms));
update public.roles set perms = array_append(perms, 'sf_manage') where id in ('pm') and not ('sf_manage' = any(perms));
update public.roles set perms = array_append(perms, 'tr_send') where id in ('pm', 'qc') and not ('tr_send' = any(perms));
update public.roles set perms = array_append(perms, 'wt_manage') where id in ('pm') and not ('wt_manage' = any(perms));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('assign','fixed','rejected','approved','overdue',
   'request','request_accepted','request_result','request_cancelled','request_moved','request_today',
   'critical','escalate',
   'submittal','submittal_decision','rfi','rfi_answer',
   'vo','vo_decision','claim','claim_decision',
   'meeting_action','delay',
   'pour','pour_decision','cylinder_due','concrete_fail',
   'incident','permit','permit_decision','equipment_expiry','transmittal','warranty'));

create or replace function public.qc_schema() returns int language sql immutable as $$ select 23 $$;
grant execute on function public.qc_schema() to anon, authenticated;
