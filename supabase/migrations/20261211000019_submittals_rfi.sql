-- 019 · Part B construction documents (1): submittals (B1.1) and RFIs (B1.2) — spec docs/PLAN-CONSTRUCTION.md.
--
-- (1) Shared pieces used by every Part B migration (019–023):
--     · doc_counters + next_doc_no(project, series): running numbers per project and series (SUB-0001, RFI-0001 …).
--       One INSERT … ON CONFLICT DO UPDATE … RETURNING takes the counter row's lock, so two saves at the same moment
--       get different numbers; a save that rolls back takes its number back with it.
--     · perm_holders(project, perm), notify_users(...), person_name(uid): who to tell, and queueing LINE messages.
--     · firm_row_visible(project, firm, a, b): the 015 contractor scope for the new tables (a scoped member sees rows
--       of their own firm, or rows where they are person a or b).
--     · doc_events: one history table for every module (who, what, status from → to, note, files, revision).
--     · doc_visible(type, id) and doc_file_visible(path): redefined by each later migration as modules are added;
--       photo_visible() now also opens files attached to documents the member can see (and older revisions' files).
-- (2) submittals (ขออนุมัติวัสดุ / shop drawing): draft → submitted → approved | approved_as_noted | revise_resubmit
--     | rejected; revise_resubmit / rejected → resubmit (rev + 1) → submitted; withdrawn. Decisions need sm_review and
--     never on one's own submittal. All status changes go through submittal_act().
-- (3) rfis (ถามเรื่องแบบ): open → assigned → answered → closed (or cancelled; answered → reopen). Linked to a drawing
--     sheet / plan pin (text) and optionally an inspection item. Changes go through rfi_act().
-- (4) permissions sm_submit, sm_review, rfi_ask, rfi_answer; notification kinds; qc_schema() → 19. Additive only.

-- 1. shared helpers -------------------------------------------------------------------------------------------
create table if not exists public.doc_counters (
  project_id text not null references public.projects(id) on delete cascade,
  series     text not null,
  last_no    int  not null default 0,
  primary key (project_id, series)
);
alter table public.doc_counters enable row level security;
drop policy if exists doc_counters_select on public.doc_counters;
create policy doc_counters_select on public.doc_counters for select to authenticated using (public.can_see_project(project_id));
grant select on public.doc_counters to authenticated;

create or replace function public.next_doc_no(p text, s text) returns int
language sql volatile security definer set search_path = public as $$
  insert into doc_counters(project_id, series, last_no) values (p, s, 1)
  on conflict (project_id, series) do update set last_no = doc_counters.last_no + 1
  returning last_no $$;
create or replace function public.fmt_doc_no(s text, n int) returns text
language sql immutable as $$ select s || '-' || lpad(n::text, 4, '0') $$;

create or replace function public.person_name(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(nullif(display_name, ''), split_part(email, '@', 1)) from profiles where id = u), 'สมาชิก') $$;

-- members of a project whose roles carry a permission (or '*')
create or replace function public.perm_holders(p text, perm text) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct m.user_id), '{}') from project_members m
  where m.project_id = p
    and exists (select 1 from public.user_roles(p, m.user_id) r where '*' = any(r.perms) or perm = any(r.perms)) $$;

-- queue one LINE message per person (members of the project only, never the person who acted)
create or replace function public.notify_users(us uuid[], k text, p text, ref text, t text, b text default '') returns int
language plpgsql security definer set search_path = public as $$
declare n int; pj text;
begin
  select name into pj from projects where id = p;
  insert into notifications(user_id, kind, project_id, item_id, title, body)
  select distinct u, k, p, ref, left(t, 200), concat_ws(' · ', pj, nullif(b, ''))
  from unnest(us) u
  where u is not null and u is distinct from auth.uid()
    and exists (select 1 from project_members m where m.project_id = p and m.user_id = u);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.firm_row_visible(p text, ct text, a uuid, b uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_see_project(p) and (
    public.my_contractor(p) is null or ct = public.my_contractor(p) or a = auth.uid() or b = auth.uid()) $$;
grant execute on function public.firm_row_visible(text, text, uuid, uuid) to authenticated;

create table if not exists public.doc_events (
  id          bigint generated always as identity primary key,
  project_id  text not null references public.projects(id) on delete cascade,
  doc_type    text not null,
  doc_id      text not null,
  rev         int  not null default 0,
  action      text not null,
  from_status text,
  to_status   text,
  note        text not null default '',
  files       text[] not null default '{}',
  data        jsonb not null default '{}',
  actor       uuid default auth.uid(),
  at          timestamptz not null default now()
);
create index if not exists doc_events_doc_idx on public.doc_events (doc_type, doc_id, id);
create index if not exists doc_events_files_idx on public.doc_events using gin (files);
alter table public.doc_events enable row level security;

create or replace function public.log_doc_event(p text, t text, i text, rv int, act text, f text, s text,
                                                n text default '', fl text[] default '{}', d jsonb default '{}')
returns void language sql volatile security definer set search_path = public as $$
  insert into doc_events(project_id, doc_type, doc_id, rev, action, from_status, to_status, note, files, data)
  values (p, t, i, coalesce(rv, 0), act, f, s, coalesce(n, ''), coalesce(fl, '{}'), coalesce(d, '{}')) $$;

-- the person must be a member of the project (assignees, reviewers …)
create or replace function public.must_be_member(p text, u uuid, what text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if u is not null and not exists (select 1 from project_members where project_id = p and user_id = u) then
    raise exception '% must be a member of the project', what;
  end if;
end $$;

-- a firm given on a row must belong to the project; a scoped member always writes as their own firm
create or replace function public.row_firm(p text, ct text) returns text
language plpgsql stable security definer set search_path = public as $$
declare mine text := public.my_contractor(p);
begin
  if mine is not null then return mine; end if;
  if ct is not null and not exists (select 1 from contractors where id = ct and project_id = p) then
    raise exception 'unknown firm';
  end if;
  return ct;
end $$;

revoke execute on function public.next_doc_no(text, text), public.perm_holders(text, text),
  public.notify_users(uuid[], text, text, text, text, text), public.person_name(uuid),
  public.log_doc_event(text, text, text, int, text, text, text, text, text[], jsonb),
  public.must_be_member(text, uuid, text), public.row_firm(text, text) from public, anon, authenticated;

-- 2. submittals ------------------------------------------------------------------------------------------------
create table if not exists public.submittals (
  id            text primary key default ('sm_' || replace(gen_random_uuid()::text, '-', '')),
  project_id    text not null references public.projects(id) on delete cascade,
  doc_no        text not null default '',
  rev           int  not null default 0,
  title         text not null check (btrim(title) <> ''),
  category      text not null default 'material' check (category in ('material','shop_drawing','sample','method','other')),
  spec_ref      text not null default '',
  contractor_id text references public.contractors(id) on delete set null,
  submitted_by  uuid not null default auth.uid() references auth.users(id),
  reviewer_id   uuid references auth.users(id),
  due_date      date,
  attachments   text[] not null default '{}',
  note          text not null default '',
  status        text not null default 'draft'
                check (status in ('draft','submitted','approved','approved_as_noted','revise_resubmit','rejected','withdrawn')),
  submitted_at  timestamptz,
  decided_by    uuid references auth.users(id),
  decided_at    timestamptz,
  decision_note text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists submittals_no_idx on public.submittals (project_id, doc_no);
create index if not exists submittals_status_idx on public.submittals (project_id, status);
create index if not exists submittals_files_idx on public.submittals using gin (attachments);
alter table public.submittals enable row level security;

create or replace function public.guard_submittal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      if new.status not in ('draft', 'submitted') then new.status := 'draft'; end if;
      new.rev := 0; new.decided_by := null; new.decided_at := null; new.decision_note := '';
      new.submitted_at := case when new.status = 'submitted' then now() end;
      new.contractor_id := public.row_firm(new.project_id, new.contractor_id);
      new.created_at := now();
    end if;
    new.doc_no := public.fmt_doc_no('SUB', public.next_doc_no(new.project_id, 'SUB'));
  end if;
  if tg_op = 'INSERT' or new.reviewer_id is distinct from old.reviewer_id then
    perform public.must_be_member(new.project_id, new.reviewer_id, 'reviewer');
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists submittals_guard on public.submittals;
create trigger submittals_guard before insert or update on public.submittals for each row execute function public.guard_submittal();

create or replace function public.submittal_notify_reviewers(s public.submittals, what text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_users(case when s.reviewer_id is not null then array[s.reviewer_id] else public.perm_holders(s.project_id, 'sm_review') end,
    'submittal', s.project_id, s.id, what || ': ' || s.doc_no || case when s.rev > 0 then ' rev.' || s.rev else '' end || ' ' || s.title,
    concat_ws(' · ', 'โดย ' || public.person_name(s.submitted_by), 'กำหนด ' || to_char(s.due_date, 'DD/MM/YYYY')));
end $$;

create or replace function public.submittal_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.log_doc_event(new.project_id, 'submittal', new.id, 0, 'created', null, new.status, new.note, new.attachments);
  if new.status = 'submitted' then perform public.submittal_notify_reviewers(new, 'ขออนุมัติ'); end if;
  return null;
end $$;
drop trigger if exists submittals_created on public.submittals;
create trigger submittals_created after insert on public.submittals for each row execute function public.submittal_created();

drop policy if exists submittals_select on public.submittals;
create policy submittals_select on public.submittals for select to authenticated
  using (public.firm_row_visible(project_id, contractor_id, submitted_by, reviewer_id));
drop policy if exists submittals_insert on public.submittals;
create policy submittals_insert on public.submittals for insert to authenticated
  with check (submitted_by = auth.uid() and public.has_perm(project_id, 'sm_submit'));
drop policy if exists submittals_update on public.submittals;
create policy submittals_update on public.submittals for update to authenticated
  using (submitted_by = auth.uid() and status = 'draft') with check (submitted_by = auth.uid() and status = 'draft');
drop policy if exists submittals_delete on public.submittals;
create policy submittals_delete on public.submittals for delete to authenticated
  using (submitted_by = auth.uid() and status = 'draft');
grant select, insert, delete on public.submittals to authenticated;
grant update (title, category, spec_ref, reviewer_id, due_date, attachments, note) on public.submittals to authenticated;

-- actions: submit · assign (p_reviewer) · approve · approve_noted · revise · reject · resubmit (p_files) · withdraw
create or replace function public.submittal_act(p_id text, p_action text, p_note text default '', p_files text[] default null,
                                                p_reviewer uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare s submittals; me uuid := auth.uid(); reviewer boolean; mine boolean; nxt text; was text;
begin
  select * into s from submittals where id = p_id for update;
  if not found or not public.firm_row_visible(s.project_id, s.contractor_id, s.submitted_by, s.reviewer_id) then
    raise exception 'submittal not found';
  end if;
  reviewer := public.has_perm(s.project_id, 'sm_review');
  mine := s.submitted_by = me
          or (public.has_perm(s.project_id, 'sm_submit') and s.contractor_id is not distinct from public.my_contractor(s.project_id));
  p_note := coalesce(p_note, ''); was := s.status;

  if p_action = 'submit' then
    if not mine then raise exception 'not allowed' using errcode = '42501'; end if;
    if s.status <> 'draft' then raise exception 'only a draft can be submitted'; end if;
    update submittals set status = 'submitted', submitted_at = now(), attachments = coalesce(p_files, attachments) where id = p_id returning * into s;
    perform public.submittal_notify_reviewers(s, 'ขออนุมัติ');
  elsif p_action = 'assign' then
    if not reviewer then raise exception 'not allowed' using errcode = '42501'; end if;
    if s.status not in ('draft', 'submitted') then raise exception 'already decided'; end if;
    update submittals set reviewer_id = p_reviewer where id = p_id returning * into s;
    if s.status = 'submitted' and p_reviewer is not null then perform public.submittal_notify_reviewers(s, 'มอบให้พิจารณา'); end if;
  elsif p_action in ('approve', 'approve_noted', 'revise', 'reject') then
    if not reviewer then raise exception 'only a reviewer (sm_review) may decide' using errcode = '42501'; end if;
    if s.submitted_by = me then raise exception 'cannot review your own submittal' using errcode = '42501'; end if;
    if s.status <> 'submitted' then raise exception 'not waiting for a decision'; end if;
    if p_action in ('approve_noted', 'revise', 'reject') and btrim(p_note) = '' then raise exception 'a comment is required'; end if;
    nxt := case p_action when 'approve' then 'approved' when 'approve_noted' then 'approved_as_noted'
                         when 'revise' then 'revise_resubmit' else 'rejected' end;
    update submittals set status = nxt, decided_by = me, decided_at = now(), decision_note = p_note where id = p_id returning * into s;
    perform public.notify_users(array[s.submitted_by], 'submittal_decision', s.project_id, s.id,
      case nxt when 'approved' then 'อนุมัติ' when 'approved_as_noted' then 'อนุมัติตามเงื่อนไข'
               when 'revise_resubmit' then 'แก้ไขแล้วส่งใหม่' else 'ไม่อนุมัติ' end
      || ': ' || s.doc_no || case when s.rev > 0 then ' rev.' || s.rev else '' end || ' ' || s.title, p_note);
  elsif p_action = 'resubmit' then
    if not mine then raise exception 'not allowed' using errcode = '42501'; end if;
    if s.status not in ('revise_resubmit', 'rejected') then raise exception 'nothing to resubmit'; end if;
    update submittals set status = 'submitted', rev = rev + 1, submitted_at = now(), attachments = coalesce(p_files, attachments),
           decided_by = null, decided_at = null, decision_note = '' where id = p_id returning * into s;
    perform public.submittal_notify_reviewers(s, 'ส่งใหม่');
  elsif p_action = 'withdraw' then
    if not (mine or reviewer) then raise exception 'not allowed' using errcode = '42501'; end if;
    if s.status not in ('draft', 'submitted', 'revise_resubmit', 'rejected') then raise exception 'already decided'; end if;
    update submittals set status = 'withdrawn' where id = p_id returning * into s;
  else
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_doc_event(s.project_id, 'submittal', s.id, s.rev, p_action, was, s.status,
    p_note, coalesce(p_files, '{}'), case when p_reviewer is not null then jsonb_build_object('reviewer', p_reviewer) else '{}' end);
  return s.status;
end $$;

-- 3. RFIs ------------------------------------------------------------------------------------------------------
create table if not exists public.rfis (
  id            text primary key default ('rfi_' || replace(gen_random_uuid()::text, '-', '')),
  project_id    text not null references public.projects(id) on delete cascade,
  doc_no        text not null default '',
  subject       text not null check (btrim(subject) <> ''),
  question      text not null check (btrim(question) <> ''),
  sheet         text not null default '',          -- drawing sheet name / number
  pin           text not null default '',          -- plan pin reference (sheet + position as the app stores it)
  item_id       text references public.inspection_items(id) on delete set null,
  attachments   text[] not null default '{}',
  contractor_id text references public.contractors(id) on delete set null,
  asked_by      uuid not null default auth.uid() references auth.users(id),
  assignee_id   uuid references auth.users(id),
  due_date      date,
  status        text not null default 'open' check (status in ('open','assigned','answered','closed','cancelled')),
  answer        text not null default '',
  answer_files  text[] not null default '{}',
  answered_by   uuid references auth.users(id),
  answered_at   timestamptz,
  cost_impact   boolean not null default false,
  time_impact   boolean not null default false,
  closed_by     uuid references auth.users(id),
  closed_at     timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists rfis_no_idx on public.rfis (project_id, doc_no);
create index if not exists rfis_status_idx on public.rfis (project_id, status);
create index if not exists rfis_files_idx on public.rfis using gin (attachments);
create index if not exists rfis_answer_files_idx on public.rfis using gin (answer_files);
alter table public.rfis enable row level security;

create or replace function public.guard_rfi() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.status := case when new.assignee_id is not null then 'assigned' else 'open' end;
      new.answer := ''; new.answer_files := '{}'; new.answered_by := null; new.answered_at := null;
      new.cost_impact := false; new.time_impact := false; new.closed_by := null; new.closed_at := null;
      new.contractor_id := public.row_firm(new.project_id, new.contractor_id);
      new.created_at := now();
    end if;
    new.doc_no := public.fmt_doc_no('RFI', public.next_doc_no(new.project_id, 'RFI'));
  end if;
  if tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id then
    perform public.must_be_member(new.project_id, new.assignee_id, 'assignee');
  end if;
  if new.item_id is not null and (tg_op = 'INSERT' or new.item_id is distinct from old.item_id)
     and not exists (select 1 from inspection_items where id = new.item_id and project_id = new.project_id) then
    raise exception 'inspection item is not in this project';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists rfis_guard on public.rfis;
create trigger rfis_guard before insert or update on public.rfis for each row execute function public.guard_rfi();

create or replace function public.rfi_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.log_doc_event(new.project_id, 'rfi', new.id, 0, 'created', null, new.status, '', new.attachments);
  perform public.notify_users(case when new.assignee_id is not null then array[new.assignee_id] else public.perm_holders(new.project_id, 'rfi_answer') end,
    'rfi', new.project_id, new.id, 'คำถามเรื่องแบบ ' || new.doc_no || ': ' || new.subject,
    concat_ws(' · ', nullif(new.sheet, ''), 'โดย ' || public.person_name(new.asked_by), 'ตอบภายใน ' || to_char(new.due_date, 'DD/MM/YYYY')));
  return null;
end $$;
drop trigger if exists rfis_created on public.rfis;
create trigger rfis_created after insert on public.rfis for each row execute function public.rfi_created();

drop policy if exists rfis_select on public.rfis;
create policy rfis_select on public.rfis for select to authenticated
  using (public.firm_row_visible(project_id, contractor_id, asked_by, assignee_id));
drop policy if exists rfis_insert on public.rfis;
create policy rfis_insert on public.rfis for insert to authenticated
  with check (asked_by = auth.uid() and public.has_perm(project_id, 'rfi_ask'));
drop policy if exists rfis_update on public.rfis;
create policy rfis_update on public.rfis for update to authenticated
  using (asked_by = auth.uid() and status in ('open', 'assigned')) with check (asked_by = auth.uid() and status in ('open', 'assigned'));
grant select, insert on public.rfis to authenticated;
grant update (subject, question, sheet, pin, item_id, attachments, due_date) on public.rfis to authenticated;

-- actions: assign (p_assignee, p_due) · answer (p_text, p_files, p_cost, p_time) · reopen · close · cancel
create or replace function public.rfi_act(p_id text, p_action text, p_text text default '', p_files text[] default null,
                                          p_assignee uuid default null, p_due date default null,
                                          p_cost boolean default null, p_time boolean default null)
returns text language plpgsql security definer set search_path = public as $$
declare r rfis; me uuid := auth.uid(); boss boolean; was text;
begin
  select * into r from rfis where id = p_id for update;
  if not found or not public.firm_row_visible(r.project_id, r.contractor_id, r.asked_by, r.assignee_id) then
    raise exception 'RFI not found';
  end if;
  boss := public.has_perm(r.project_id, 'rfi_answer');
  was := r.status; p_text := coalesce(p_text, '');

  if p_action = 'assign' then
    if not boss then raise exception 'not allowed' using errcode = '42501'; end if;
    if r.status not in ('open', 'assigned') then raise exception 'RFI is %', r.status; end if;
    if p_assignee is null then raise exception 'choose who answers'; end if;
    update rfis set assignee_id = p_assignee, status = 'assigned', due_date = coalesce(p_due, due_date) where id = p_id returning * into r;
    perform public.notify_users(array[r.assignee_id], 'rfi', r.project_id, r.id, 'ขอให้ตอบ ' || r.doc_no || ': ' || r.subject,
      concat_ws(' · ', nullif(r.sheet, ''), 'ตอบภายใน ' || to_char(r.due_date, 'DD/MM/YYYY')));
  elsif p_action = 'answer' then
    if not (boss or r.assignee_id = me) then raise exception 'only the assignee or rfi_answer may answer' using errcode = '42501'; end if;
    if r.status not in ('open', 'assigned') then raise exception 'RFI is %', r.status; end if;
    if btrim(p_text) = '' then raise exception 'answer required'; end if;
    update rfis set status = 'answered', answer = p_text, answer_files = coalesce(p_files, '{}'), answered_by = me, answered_at = now(),
           cost_impact = coalesce(p_cost, false), time_impact = coalesce(p_time, false) where id = p_id returning * into r;
    perform public.notify_users(array[r.asked_by], 'rfi_answer', r.project_id, r.id, 'ตอบแล้ว ' || r.doc_no || ': ' || r.subject,
      left(p_text, 300) || case when r.cost_impact or r.time_impact then ' [มีผลต่อ' || concat_ws('/', case when r.cost_impact then 'ราคา' end, case when r.time_impact then 'เวลา' end) || ']' else '' end);
  elsif p_action = 'reopen' then
    if not (boss or r.asked_by = me) then raise exception 'not allowed' using errcode = '42501'; end if;
    if r.status <> 'answered' then raise exception 'only an answered RFI can be reopened'; end if;
    update rfis set status = case when assignee_id is not null then 'assigned' else 'open' end where id = p_id returning * into r;
    perform public.notify_users(case when r.assignee_id is not null then array[r.assignee_id] else public.perm_holders(r.project_id, 'rfi_answer') end,
      'rfi', r.project_id, r.id, 'ถามเพิ่ม ' || r.doc_no || ': ' || r.subject, left(p_text, 300));
  elsif p_action = 'close' then
    if not (boss or r.asked_by = me) then raise exception 'not allowed' using errcode = '42501'; end if;
    if r.status <> 'answered' then raise exception 'only an answered RFI can be closed'; end if;
    update rfis set status = 'closed', closed_by = me, closed_at = now() where id = p_id returning * into r;
  elsif p_action = 'cancel' then
    if not (boss or r.asked_by = me) then raise exception 'not allowed' using errcode = '42501'; end if;
    if r.status not in ('open', 'assigned') then raise exception 'RFI is %', r.status; end if;
    update rfis set status = 'cancelled', closed_by = me, closed_at = now() where id = p_id returning * into r;
  else
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_doc_event(r.project_id, 'rfi', r.id, 0, p_action, was, r.status, p_text, coalesce(p_files, '{}'),
    case when p_assignee is not null then jsonb_build_object('assignee', p_assignee) else '{}' end);
  return r.status;
end $$;

-- 4. history, files, permissions, notifications -----------------------------------------------------------------
-- redefined by each later Part B migration as modules are added
create or replace function public.doc_visible(t text, i text) returns boolean
language sql stable security definer set search_path = public as $$
  select case t
    when 'submittal' then exists (select 1 from submittals s where s.id = i
                                    and public.firm_row_visible(s.project_id, s.contractor_id, s.submitted_by, s.reviewer_id))
    when 'rfi' then exists (select 1 from rfis r where r.id = i
                              and public.firm_row_visible(r.project_id, r.contractor_id, r.asked_by, r.assignee_id))
    else false end $$;

create or replace function public.doc_file_visible(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from submittals s where s.attachments @> array[path] and public.doc_visible('submittal', s.id))
      or exists (select 1 from rfis r where (r.attachments @> array[path] or r.answer_files @> array[path]) and public.doc_visible('rfi', r.id))
      or exists (select 1 from doc_events e where e.files @> array[path] and public.doc_visible(e.doc_type, e.doc_id)) $$;
grant execute on function public.doc_visible(text, text), public.doc_file_visible(text) to authenticated;

drop policy if exists doc_events_select on public.doc_events;
create policy doc_events_select on public.doc_events for select to authenticated using (public.doc_visible(doc_type, doc_id));
grant select on public.doc_events to authenticated;

-- 018's rule, plus files attached to Part B documents
create or replace function public.photo_visible(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from inspection_items i
    where (i.before @> array[path] or i.after @> array[path])
      and public.item_visible(i.project_id, i.contractor_id, i.assignee_id, i.inspection_id))
  or exists (
    select 1 from inspection_requests r
    where r.result_photos @> array[path] and public.can_see_project(r.project_id))
  or exists (   -- the original behind a marked-up photo: visible to whoever may see that item
    select 1 from inspections d
    cross join lateral jsonb_each(coalesce(d.extra -> 'mk', '{}'::jsonb)) as m(item_id, photos)
    cross join lateral jsonb_each(m.photos) as ph(shown, layer)
    join inspection_items i on i.id = m.item_id and i.inspection_id = d.id
    where ph.layer ->> 'o' = path
      and public.item_visible(i.project_id, i.contractor_id, i.assignee_id, i.inspection_id))
  or public.doc_file_visible(path);
$$;

revoke execute on function public.guard_submittal(), public.submittal_created(), public.submittal_notify_reviewers(public.submittals, text),
  public.guard_rfi(), public.rfi_created() from public, anon, authenticated;
revoke execute on function public.submittal_act(text, text, text, text[], uuid),
  public.rfi_act(text, text, text, text[], uuid, date, boolean, boolean) from public, anon;
grant execute on function public.submittal_act(text, text, text, text[], uuid),
  public.rfi_act(text, text, text, text[], uuid, date, boolean, boolean) to authenticated;

update public.roles set perms = array_append(perms, 'sm_submit') where id in ('pm', 'qc', 'foreman', 'sub') and not ('sm_submit' = any(perms));
update public.roles set perms = array_append(perms, 'sm_review') where id in ('pm', 'owner_rep') and not ('sm_review' = any(perms));
update public.roles set perms = array_append(perms, 'rfi_ask') where id in ('pm', 'qc', 'foreman', 'headman', 'sub') and not ('rfi_ask' = any(perms));
update public.roles set perms = array_append(perms, 'rfi_answer') where id in ('pm', 'owner_rep') and not ('rfi_answer' = any(perms));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('assign','fixed','rejected','approved','overdue',
   'request','request_accepted','request_result','request_cancelled','request_moved','request_today',
   'critical','escalate',
   'submittal','submittal_decision','rfi','rfi_answer'));

create or replace function public.qc_schema() returns int language sql immutable as $$ select 19 $$;
grant execute on function public.qc_schema() to anon, authenticated;
