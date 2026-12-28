-- 042 · due dates, assigning, document numbers, Thai time (work order P1-05, P1-06, P1-10, P1-11). NOT run on the live database until the
-- owner approves. Safe to run again. Needs 041.
--
--   · after the fix list was sent to the contractor, the due date moves only through a request the PM answers (item_note), or by the PM.
--     The first date is kept (original_due), also when the point goes on in a new report.
--   · more time can be asked for only while the point is being fixed, and only for a day that is still to come.
--   · a point goes to somebody who may report it fixed, and is not handed over while its fix waits for a recheck.
--   · an inspection cannot be booked in the past. Two devices that made the same document number offline: the second gets "-2".
--   · "today" on the server is today in Thailand.

alter table public.inspection_items add column if not exists original_due date;

create or replace function public.item_told(p_item text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from item_events where item_id = p_item and kind = 'notified' and btrim(coalesce(to_value, '')) <> '') $$;

-- after inspection_items_workflow (alphabetical order). Runs as the caller: a write of the app, not of our own functions.
create or replace function public.item_due() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if new.carried_from is null then new.original_due := null; end if;
    return new;
  end if;
  if current_user in ('authenticated', 'anon') then
    new.original_due := old.original_due;
    -- kept, not refused: a refusal would hold up the rest of the report
    if new.due_date is distinct from old.due_date and old.due_date is not null and not public.has_perm(new.project_id, 'mem_manage')
       and (old.status in ('fixed','approved') or public.item_told(old.id)) then new.due_date := old.due_date; end if;
  end if;
  if new.due_date is distinct from old.due_date and old.due_date is not null and new.original_due is null and old.status is distinct from 'carried' then
    new.original_due := old.due_date;
  end if;
  return new;
end $$;
drop trigger if exists inspection_items_zz_due on public.inspection_items;
create trigger inspection_items_zz_due before insert or update on public.inspection_items for each row execute function public.item_due();

create or replace function public.item_due_carried() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  select coalesce(original_due, due_date) into new.original_due from inspection_items where id = new.carried_from;
  return new;
end $$;
drop trigger if exists inspection_items_zy_due on public.inspection_items;
create trigger inspection_items_zy_due before insert on public.inspection_items for each row when (new.carried_from is not null) execute function public.item_due_carried();

create or replace function public.assign_item(p_item text, p_user uuid, p_due date default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare it inspection_items;
begin
  select * into it from inspection_items where id = p_item for update;
  if not found then return 'gone'; end if;
  if it.status = 'carried' then return 'carried'; end if;
  if not public.is_member(it.project_id) or not (public.has_perm(it.project_id, 'ins_assign') or public.is_inspector(it.project_id)) then
    raise exception 'you do not have permission to assign' using errcode = '42501';
  end if;
  if it.res not in ('fix','bad') or it.status in ('approved') then raise exception 'item does not need a fix'; end if;
  if p_user is distinct from it.assignee_id then
    if it.status = 'fixed' then raise exception 'the fix waits for a recheck: check it before giving it to somebody else' using errcode = '22023'; end if;
    if p_user is not null and not (p_user = any(public.perm_holders(it.project_id, 'ins_fix'))) then
      raise exception 'this person cannot report fixes: choose a foreman' using errcode = '22023';
    end if;
  end if;
  if p_due is not null and p_due is distinct from it.due_date then
    if p_due < (now() at time zone 'Asia/Bangkok')::date then raise exception 'the due date has already passed' using errcode = '22023'; end if;
    if it.due_date is not null and public.item_told(it.id) and not public.has_perm(it.project_id, 'mem_manage') then
      raise exception 'the contractor was told this date: ask the PM for more time' using errcode = '42501';
    end if;
  end if;
  update inspection_items set assignee_id = p_user, due_date = coalesce(p_due, due_date) where id = p_item;
  return 'ok';                                   -- the item_events trigger logs assign / due
end $$;

-- item_note() of 032 with two more rules on dates; everything else as it was
do $$
declare d text; a text := $q$if it.due_date is null or p_to::date <= it.due_date then$q$; b text := $q$if p_kind = 'extend_ok' and it.due_date is not null and p_to::date <= it.due_date then$q$;
begin
  select pg_get_functiondef('public.item_note(text,text,text,text)'::regprocedure) into d;
  if position('has already passed' in d) > 0 then return; end if;
  if position(a in d) = 0 or position(b in d) = 0 then raise exception '042: item_note() is not the version of 032, change this migration'; end if;
  d := replace(d, a, $q$if it.status not in ('open','assigned','rejected') then return 'closed'; end if;
    if p_to::date < (now() at time zone 'Asia/Bangkok')::date then raise exception 'the due date has already passed' using errcode = '22023'; end if;
    $q$ || a);
  d := replace(d, b, $q$if p_kind = 'extend_ok' and (p_to::date < (now() at time zone 'Asia/Bangkok')::date) then raise exception 'the due date has already passed' using errcode = '22023'; end if;
    $q$ || b);
  execute d;
end $$;

-- ---------------------------------------------------------------------
-- bookings and document numbers
-- ---------------------------------------------------------------------
create or replace function public.request_not_past() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null and (tg_op = 'INSERT' or new.scheduled_at is distinct from old.scheduled_at) and new.scheduled_at < now() - interval '1 day' then
    raise exception 'the time of the inspection has already passed' using errcode = '22023';     -- one day: sent late from a phone without signal
  end if;
  return new;
end $$;
drop trigger if exists inspection_requests_not_past on public.inspection_requests;
create trigger inspection_requests_not_past before insert or update on public.inspection_requests for each row execute function public.request_not_past();

create or replace function public.inspection_docno() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare n text; k int := 1;
begin
  n := btrim(coalesce(new.docno, ''));
  if n = '' or new.signed_at is not null or new.deleted_at is not null or (tg_op = 'UPDATE' and new.docno is not distinct from old.docno and old.deleted_at is null) then return new; end if;
  perform pg_advisory_xact_lock(hashtext('docno:' || new.project_id));
  while exists (select 1 from inspections where project_id = new.project_id and docno = n and id <> new.id and deleted_at is null) loop
    k := k + 1; n := btrim(new.docno) || '-' || k;
  end loop;
  new.docno := n;
  return new;
end $$;
drop trigger if exists ad_inspection_docno on public.inspections;
create trigger ad_inspection_docno before insert or update on public.inspections for each row execute function public.inspection_docno();
create index if not exists inspections_docno on public.inspections(project_id, docno) where docno <> '';

-- ---------------------------------------------------------------------
-- today in Thailand
-- ---------------------------------------------------------------------
alter table public.plan_tasks alter column start set default ((now() at time zone 'Asia/Bangkok')::date);
do $$
declare d text;
begin
  select pg_get_functiondef('public.qc_matrix(text)'::regprocedure) into d;
  if position('current_date' in lower(d)) > 0 then execute regexp_replace(d, 'current_date', '(now() at time zone ''Asia/Bangkok'')::date', 'gi'); end if;
end $$;

select public.harden_functions();
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''', greatest(public.qc_schema(), 42)); end $$;
