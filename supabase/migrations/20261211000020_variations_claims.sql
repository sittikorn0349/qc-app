-- 020 · Part B construction documents (2): variation orders (B1.3) and progress payment claims (B1.4) — spec
--       docs/PLAN-CONSTRUCTION.md.
--
-- (1) variations (งานเพิ่ม-ลด): requested → priced (amount ± baht, days) → approved | rejected; withdrawn. The requester
--     (or vo_price) prices it, vo_approve decides — never on one's own request. Optional link to an RFI and to plan task
--     ids (all in the same project). History in doc_events (type 'vo'). Changes go through vo_act().
-- (2) pay_claims + pay_claim_lines (เบิกงวด): claim_snapshot(project, period_end) makes (or refreshes) the one draft claim
--     with a line per work task of the plan: BOQ value (plan_tasks.weight) × % progress at that moment, skipping
--     summary rows and the 'pcal_%' calendar row exactly like 016's project_actual_pct. Each line also carries the %
--     of the last certified claim. previous = total certified so far, so this period = gross − previous.
--     draft → submitted (pay_claim) → certified (pay_certify, not by the one who submitted; may certify a different
--     amount) or returned to draft. Lines' % can be adjusted while draft. Firm-scoped members never see claims;
--     only pay_claim / pay_certify holders (and org readers) do.
-- (3) permissions vo_request, vo_price, vo_approve, pay_claim, pay_certify; notification kinds; qc_schema() → 20.
--     Additive only.

-- 1. variation orders -------------------------------------------------------------------------------------------
create table if not exists public.variations (
  id            text primary key default ('vo_' || replace(gen_random_uuid()::text, '-', '')),
  project_id    text not null references public.projects(id) on delete cascade,
  doc_no        text not null default '',
  title         text not null check (btrim(title) <> ''),
  description   text not null default '',
  reason        text not null default 'owner_request'
                check (reason in ('owner_request','design_change','site_condition','rfi','other')),
  rfi_id        text references public.rfis(id) on delete set null,
  task_ids      text[] not null default '{}',
  attachments   text[] not null default '{}',
  contractor_id text references public.contractors(id) on delete set null,
  requested_by  uuid not null default auth.uid() references auth.users(id),
  status        text not null default 'requested' check (status in ('requested','priced','approved','rejected','withdrawn')),
  amount        numeric(16,2),                  -- + addition / − omission, baht
  days          int,                            -- time asked for (+) or given back (−)
  priced_by     uuid references auth.users(id),
  priced_at     timestamptz,
  decided_by    uuid references auth.users(id),
  decided_at    timestamptz,
  decision_note text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists variations_no_idx on public.variations (project_id, doc_no);
create index if not exists variations_status_idx on public.variations (project_id, status);
create index if not exists variations_files_idx on public.variations using gin (attachments);
alter table public.variations enable row level security;

-- every plan task id given must be a task of the same project
create or replace function public.tasks_in_project(ids text[], p text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from unnest(coalesce(ids, '{}')) t
                     where not exists (select 1 from plan_tasks where id = t and project_id = p)) $$;

create or replace function public.guard_variation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.status := 'requested'; new.amount := null; new.days := null; new.priced_by := null; new.priced_at := null;
      new.decided_by := null; new.decided_at := null; new.decision_note := '';
      new.contractor_id := public.row_firm(new.project_id, new.contractor_id);
      new.created_at := now();
    end if;
    new.doc_no := public.fmt_doc_no('VO', public.next_doc_no(new.project_id, 'VO'));
  end if;
  if (tg_op = 'INSERT' or new.task_ids is distinct from old.task_ids) and not public.tasks_in_project(new.task_ids, new.project_id) then
    raise exception 'plan task is not in this project';
  end if;
  if new.rfi_id is not null and (tg_op = 'INSERT' or new.rfi_id is distinct from old.rfi_id)
     and not exists (select 1 from rfis where id = new.rfi_id and project_id = new.project_id) then
    raise exception 'RFI is not in this project';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists variations_guard on public.variations;
create trigger variations_guard before insert or update on public.variations for each row execute function public.guard_variation();

create or replace function public.variation_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.log_doc_event(new.project_id, 'vo', new.id, 0, 'created', null, new.status, new.description, new.attachments);
  perform public.notify_users(public.perm_holders(new.project_id, 'vo_price'), 'vo', new.project_id, new.id,
    'ขอเพิ่ม-ลดงาน ' || new.doc_no || ': ' || new.title, 'โดย ' || public.person_name(new.requested_by));
  return null;
end $$;
drop trigger if exists variations_created on public.variations;
create trigger variations_created after insert on public.variations for each row execute function public.variation_created();

drop policy if exists variations_select on public.variations;
create policy variations_select on public.variations for select to authenticated
  using (public.firm_row_visible(project_id, contractor_id, requested_by, null));
drop policy if exists variations_insert on public.variations;
create policy variations_insert on public.variations for insert to authenticated
  with check (requested_by = auth.uid() and public.has_perm(project_id, 'vo_request'));
drop policy if exists variations_update on public.variations;
create policy variations_update on public.variations for update to authenticated
  using (requested_by = auth.uid() and status = 'requested') with check (requested_by = auth.uid() and status = 'requested');
grant select, insert on public.variations to authenticated;
grant update (title, description, reason, rfi_id, task_ids, attachments) on public.variations to authenticated;

-- actions: price (p_amount, p_days) · approve · reject · withdraw
create or replace function public.vo_act(p_id text, p_action text, p_note text default '', p_amount numeric default null,
                                         p_days int default null, p_files text[] default null)
returns text language plpgsql security definer set search_path = public as $$
declare v variations; me uuid := auth.uid(); mine boolean; pricer boolean; was text;
begin
  select * into v from variations where id = p_id for update;
  if not found or not public.firm_row_visible(v.project_id, v.contractor_id, v.requested_by, null) then raise exception 'variation not found'; end if;
  mine := v.requested_by = me;
  pricer := public.has_perm(v.project_id, 'vo_price');
  was := v.status; p_note := coalesce(p_note, '');

  if p_action = 'price' then
    if not (mine or pricer) then raise exception 'not allowed' using errcode = '42501'; end if;
    if v.status not in ('requested', 'priced') then raise exception 'variation is %', v.status; end if;
    if p_amount is null then raise exception 'amount required'; end if;
    update variations set status = 'priced', amount = p_amount, days = coalesce(p_days, 0), priced_by = me, priced_at = now(),
           attachments = attachments || coalesce(p_files, '{}') where id = p_id returning * into v;
    perform public.notify_users(public.perm_holders(v.project_id, 'vo_approve'), 'vo', v.project_id, v.id,
      'รออนุมัติเพิ่ม-ลดงาน ' || v.doc_no || ': ' || v.title,
      to_char(v.amount, 'FMS999,999,999,990.00') || ' บาท · ' || v.days || ' วัน');
  elsif p_action in ('approve', 'reject') then
    if not public.has_perm(v.project_id, 'vo_approve') then raise exception 'only vo_approve may decide' using errcode = '42501'; end if;
    if mine then raise exception 'cannot decide your own request' using errcode = '42501'; end if;
    if p_action = 'approve' and v.status <> 'priced' then raise exception 'price it first'; end if;
    if v.status not in ('requested', 'priced') then raise exception 'variation is %', v.status; end if;
    if p_action = 'reject' and btrim(p_note) = '' then raise exception 'a reason is required'; end if;
    update variations set status = case p_action when 'approve' then 'approved' else 'rejected' end,
           decided_by = me, decided_at = now(), decision_note = p_note where id = p_id returning * into v;
    perform public.notify_users(array[v.requested_by, v.priced_by], 'vo_decision', v.project_id, v.id,
      case p_action when 'approve' then 'อนุมัติ' else 'ไม่อนุมัติ' end || 'เพิ่ม-ลดงาน ' || v.doc_no || ': ' || v.title, p_note);
  elsif p_action = 'withdraw' then
    if not (mine or pricer) then raise exception 'not allowed' using errcode = '42501'; end if;
    if v.status not in ('requested', 'priced') then raise exception 'variation is %', v.status; end if;
    update variations set status = 'withdrawn' where id = p_id returning * into v;
  else
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_doc_event(v.project_id, 'vo', v.id, 0, p_action, was, v.status, p_note, coalesce(p_files, '{}'),
    case when p_action = 'price' then jsonb_build_object('amount', v.amount, 'days', v.days) else '{}' end);
  return v.status;
end $$;

-- 2. progress payment claims ------------------------------------------------------------------------------------
create table if not exists public.pay_claims (
  id               text primary key default ('pc_' || replace(gen_random_uuid()::text, '-', '')),
  project_id       text not null references public.projects(id) on delete cascade,
  claim_no         int  not null,                    -- งวดที่
  period_end       date not null,
  status           text not null default 'draft' check (status in ('draft','submitted','certified')),
  retention_pct    numeric(5,2) not null default 0 check (retention_pct between 0 and 100),
  note             text not null default '',
  gross            numeric(16,2) not null default 0,  -- value of work done to date (sum of lines)
  previous         numeric(16,2) not null default 0,  -- total certified in earlier claims
  certified_amount numeric(16,2),                     -- this period, as certified
  created_by       uuid default auth.uid() references auth.users(id),
  created_at       timestamptz not null default now(),
  submitted_by     uuid references auth.users(id),
  submitted_at     timestamptz,
  certified_by     uuid references auth.users(id),
  certified_at     timestamptz,
  cert_note        text not null default '',
  unique (project_id, claim_no)
);
create unique index if not exists pay_claims_one_draft on public.pay_claims (project_id) where status = 'draft';
create table if not exists public.pay_claim_lines (
  claim_id    text not null references public.pay_claims(id) on delete cascade,
  task_id     text not null,                          -- no FK: the snapshot outlives the plan row
  position    int  not null default 0,
  wbs         text not null default '',
  name        text not null default '',
  value       numeric(16,2) not null default 0,
  pct         numeric(5,2) not null default 0 check (pct between 0 and 100),
  prev_pct    numeric(5,2) not null default 0,
  amount      numeric(16,2) generated always as (round(value * pct / 100, 2)) stored,
  prev_amount numeric(16,2) generated always as (round(value * prev_pct / 100, 2)) stored,
  primary key (claim_id, task_id)
);
alter table public.pay_claims enable row level security;
alter table public.pay_claim_lines enable row level security;

create or replace function public.can_see_claims(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_org_reader() or (public.can_see_project(p) and public.my_contractor(p) is null
         and (public.has_perm(p, 'pay_claim') or public.has_perm(p, 'pay_certify'))) $$;
grant execute on function public.can_see_claims(text) to authenticated;

drop policy if exists pay_claims_select on public.pay_claims;
create policy pay_claims_select on public.pay_claims for select to authenticated using (public.can_see_claims(project_id));
drop policy if exists pay_claims_update on public.pay_claims;
create policy pay_claims_update on public.pay_claims for update to authenticated
  using (status = 'draft' and public.has_perm(project_id, 'pay_claim')) with check (status = 'draft' and public.has_perm(project_id, 'pay_claim'));
grant select on public.pay_claims to authenticated;
grant update (retention_pct, note) on public.pay_claims to authenticated;

drop policy if exists pay_lines_select on public.pay_claim_lines;
create policy pay_lines_select on public.pay_claim_lines for select to authenticated
  using (exists (select 1 from pay_claims c where c.id = claim_id and public.can_see_claims(c.project_id)));
drop policy if exists pay_lines_update on public.pay_claim_lines;
create policy pay_lines_update on public.pay_claim_lines for update to authenticated
  using (exists (select 1 from pay_claims c where c.id = claim_id and c.status = 'draft' and public.has_perm(c.project_id, 'pay_claim')))
  with check (exists (select 1 from pay_claims c where c.id = claim_id and c.status = 'draft' and public.has_perm(c.project_id, 'pay_claim')));
grant select on public.pay_claim_lines to authenticated;
grant update (pct) on public.pay_claim_lines to authenticated;

create or replace function public.claim_recalc(c text) returns void
language sql volatile security definer set search_path = public as $$
  update pay_claims k set gross = coalesce((select sum(amount) from pay_claim_lines where claim_id = c), 0),
         previous = coalesce((select sum(certified_amount) from pay_claims x
                               where x.project_id = k.project_id and x.status = 'certified' and x.claim_no < k.claim_no), 0)
  where k.id = c $$;

create or replace function public.claim_line_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.claim_recalc(new.claim_id);
  return null;
end $$;
drop trigger if exists pay_claim_lines_changed on public.pay_claim_lines;
create trigger pay_claim_lines_changed after update of pct on public.pay_claim_lines
  for each row execute function public.claim_line_changed();

-- make (or refresh) the draft claim of a project from the plan as it is now; returns the claim id
create or replace function public.claim_snapshot(p text, period_end date) returns text
language plpgsql security definer set search_path = public as $$
declare c pay_claims; last_c text;
begin
  if not public.has_perm(p, 'pay_claim') or public.my_contractor(p) is not null then raise exception 'not allowed' using errcode = '42501'; end if;
  if period_end is null then raise exception 'period end required'; end if;
  if exists (select 1 from pay_claims where project_id = p and status = 'submitted') then
    raise exception 'the previous claim is still waiting for certification';
  end if;
  if exists (select 1 from pay_claims x where x.project_id = p and x.status = 'certified' and x.period_end >= claim_snapshot.period_end) then
    raise exception 'period must end after the last certified claim';
  end if;
  select * into c from pay_claims where project_id = p and status = 'draft' for update;
  if found then
    update pay_claims set period_end = claim_snapshot.period_end where id = c.id;
    delete from pay_claim_lines where claim_id = c.id;
  else
    insert into pay_claims(project_id, claim_no, period_end) values (p, public.next_doc_no(p, 'PAY'), claim_snapshot.period_end) returning * into c;
  end if;
  select id into last_c from pay_claims where project_id = p and status = 'certified' order by claim_no desc limit 1;
  insert into pay_claim_lines(claim_id, task_id, position, wbs, name, value, pct, prev_pct)
  with t as (
    select id, wbs, name, weight, pct, lvl, position, lead(lvl) over (order by position) as next_lvl
    from plan_tasks where project_id = p and id not like 'pcal\_%'),
  w as (select * from t where next_lvl is null or next_lvl <= lvl)
  select c.id, w.id, w.position, w.wbs, w.name, w.weight, least(100, greatest(0, w.pct)), coalesce(l.pct, 0)
  from w left join pay_claim_lines l on l.claim_id = last_c and l.task_id = w.id
  where w.weight <> 0;
  perform public.claim_recalc(c.id);
  perform public.log_doc_event(p, 'claim', c.id, 0, 'snapshot', 'draft', 'draft', '', '{}', jsonb_build_object('period_end', claim_snapshot.period_end));
  return c.id;
end $$;

-- actions: submit · certify (p_amount, default gross − previous) · return
create or replace function public.claim_act(p_id text, p_action text, p_note text default '', p_amount numeric default null)
returns text language plpgsql security definer set search_path = public as $$
declare c pay_claims; me uuid := auth.uid(); was text;
begin
  select * into c from pay_claims where id = p_id for update;
  if not found or not public.can_see_claims(c.project_id) then raise exception 'claim not found'; end if;
  was := c.status; p_note := coalesce(p_note, '');
  if p_action = 'submit' then
    if not public.has_perm(c.project_id, 'pay_claim') then raise exception 'not allowed' using errcode = '42501'; end if;
    if c.status <> 'draft' then raise exception 'claim is %', c.status; end if;
    perform public.claim_recalc(c.id);
    update pay_claims set status = 'submitted', submitted_by = me, submitted_at = now(), note = case when p_note <> '' then p_note else note end
     where id = p_id returning * into c;
    perform public.notify_users(public.perm_holders(c.project_id, 'pay_certify'), 'claim', c.project_id, c.id,
      'ขอเบิกงวดที่ ' || c.claim_no || ' (ถึง ' || to_char(c.period_end, 'DD/MM/YYYY') || ')',
      'งวดนี้ ' || to_char(c.gross - c.previous, 'FM999,999,999,990.00') || ' บาท');
  elsif p_action in ('certify', 'return') then
    if not public.has_perm(c.project_id, 'pay_certify') then raise exception 'only pay_certify may certify' using errcode = '42501'; end if;
    if c.submitted_by = me then raise exception 'cannot certify your own claim' using errcode = '42501'; end if;
    if c.status <> 'submitted' then raise exception 'claim is %', c.status; end if;
    if p_action = 'certify' then
      update pay_claims set status = 'certified', certified_by = me, certified_at = now(), cert_note = p_note,
             certified_amount = coalesce(p_amount, gross - previous) where id = p_id returning * into c;
    else
      if btrim(p_note) = '' then raise exception 'a reason is required'; end if;
      update pay_claims set status = 'draft', cert_note = p_note where id = p_id returning * into c;
    end if;
    perform public.notify_users(array[c.submitted_by], 'claim_decision', c.project_id, c.id,
      case p_action when 'certify' then 'รับรองงวดที่ ' || c.claim_no || ': ' || to_char(c.certified_amount, 'FM999,999,999,990.00') || ' บาท'
                    else 'ส่งคืนงวดที่ ' || c.claim_no end, p_note);
  else
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_doc_event(c.project_id, 'claim', c.id, 0, p_action, was, c.status, p_note, '{}',
    case when p_action = 'certify' then jsonb_build_object('amount', c.certified_amount) else '{}' end);
  return c.status;
end $$;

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
    else false end $$;

create or replace function public.doc_file_visible(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from submittals s where s.attachments @> array[path] and public.doc_visible('submittal', s.id))
      or exists (select 1 from rfis r where (r.attachments @> array[path] or r.answer_files @> array[path]) and public.doc_visible('rfi', r.id))
      or exists (select 1 from variations v where v.attachments @> array[path] and public.doc_visible('vo', v.id))
      or exists (select 1 from doc_events e where e.files @> array[path] and public.doc_visible(e.doc_type, e.doc_id)) $$;

revoke execute on function public.tasks_in_project(text[], text), public.guard_variation(), public.variation_created(),
  public.claim_recalc(text), public.claim_line_changed() from public, anon, authenticated;
revoke execute on function public.vo_act(text, text, text, numeric, int, text[]), public.claim_snapshot(text, date),
  public.claim_act(text, text, text, numeric) from public, anon;
grant execute on function public.vo_act(text, text, text, numeric, int, text[]), public.claim_snapshot(text, date),
  public.claim_act(text, text, text, numeric) to authenticated;

update public.roles set perms = array_append(perms, 'vo_request') where id in ('pm', 'qc', 'foreman', 'sub') and not ('vo_request' = any(perms));
update public.roles set perms = array_append(perms, 'vo_price') where id in ('pm') and not ('vo_price' = any(perms));
update public.roles set perms = array_append(perms, 'vo_approve') where id in ('pm', 'owner_rep') and not ('vo_approve' = any(perms));
update public.roles set perms = array_append(perms, 'pay_claim') where id in ('pm') and not ('pay_claim' = any(perms));
update public.roles set perms = array_append(perms, 'pay_certify') where id in ('owner_rep') and not ('pay_certify' = any(perms));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('assign','fixed','rejected','approved','overdue',
   'request','request_accepted','request_result','request_cancelled','request_moved','request_today',
   'critical','escalate',
   'submittal','submittal_decision','rfi','rfi_answer',
   'vo','vo_decision','claim','claim_decision'));

create or replace function public.qc_schema() returns int language sql immutable as $$ select 20 $$;
grant execute on function public.qc_schema() to anon, authenticated;
