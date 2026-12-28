-- 035 · Phase 0 security (P0-04): the life of a defect. NOT run on the live database until the owner approves. qc_schema() → 35.
-- Safe to run again. Needs 034.
--
--   open → assigned → fixed → approved | rejected,  rejected → fixed,  anything still open → carried (follow-up report)
--
--   · the app writes only the content of a check; status, recheck, who/when, identity and carry columns belong to the server
--   · only an inspector records a result, rechecks or closes; never the person who fixed it
--   · an inspector may close a point nobody reported fixed, or reopen a closed one, but must say why (owner's decision 8-10)
--   · a defect that has been handed to somebody cannot be turned into "ผ่าน"
--   · a follow-up report takes over a point only when its author may recheck

alter table public.item_events drop constraint if exists item_events_kind_check;
alter table public.item_events add constraint item_events_kind_check check (kind in
  ('created','status','assign','due','recheck','recheck_conflict','deleted','edited','notified','extend_req','extend_ok','extend_no',
   'inspector_verified_without_fix','reopened'));

-- ---------------------------------------------------------------------
-- 1. what the app may write directly
-- ---------------------------------------------------------------------
revoke update on public.inspection_items from authenticated;
grant update (ord, loc, chk, res, note, cat, ref, before, after, severity, assignee_id, due_date, work_type_id, template_item_id, contractor_id)
  on public.inspection_items to authenticated;

-- runs as the caller (not security definer), so it sees whether the write comes from the app or from one of our functions
create or replace function public.item_direct_write() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare p text;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  select project_id into p from inspections where id = new.inspection_id;
  if tg_op = 'INSERT' then
    -- a new row starts at the beginning of its life, whatever the sender says
    new.status := null; new.rres := ''; new.rnote := ''; new.rdate := ''; new.rchk_at := null; new.rchk_by := null;
    new.fixed_at := null; new.fixed_by := null; new.fixed_note := ''; new.defect_id := null; new.round := 1; new.carried_to := null;
    if new.res <> '' and not public.is_inspector(p) then
      raise exception 'only an inspector records results' using errcode = '42501';
    end if;
    if (new.assignee_id is not null or new.due_date is not null) and not (public.has_perm(p, 'ins_assign') or public.is_inspector(p)) then
      new.assignee_id := null; new.due_date := null;
    end if;
  else
    if new.res is distinct from old.res then
      if not public.is_inspector(p) then raise exception 'only an inspector records results' using errcode = '42501'; end if;
      if old.res in ('fix','bad') and new.res not in ('fix','bad') and old.status is distinct from 'open' then
        raise exception 'the defect has been handed over: recheck it instead of changing its result' using errcode = '42501';
      end if;
    end if;
    if (new.assignee_id is distinct from old.assignee_id or new.due_date is distinct from old.due_date)
       and not (public.has_perm(p, 'ins_assign') or public.is_inspector(p)) then
      raise exception 'you do not have permission to assign' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists aa_item_direct_write on public.inspection_items;      -- "aa": before the other BEFORE triggers
create trigger aa_item_direct_write before insert or update on public.inspection_items
  for each row execute function public.item_direct_write();

-- ---------------------------------------------------------------------
-- 2. the workflow
-- ---------------------------------------------------------------------
create or replace function public.item_workflow() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid  uuid := auth.uid();                                   -- null = SQL editor / service role
  old_status text := case when tg_op = 'UPDATE' then old.status end;
  old_rres   text := case when tg_op = 'UPDATE' then old.rres end;
  src  inspection_items;
  z    text;
begin
  select project_id into new.project_id from inspections where id = new.inspection_id;
  if new.project_id is null then
    raise exception 'inspection % not found', new.inspection_id;
  end if;
  if tg_op = 'UPDATE' and new.inspection_id is distinct from old.inspection_id then
    raise exception 'an item cannot move to another report';
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(uid, new.updated_by);
  -- identity of the defect
  if tg_op = 'INSERT' then
    new.defect_id := coalesce(new.defect_id, new.id);
    new.carried_to := null;
    if new.carried_from is not null then
      select * into src from inspection_items where id = new.carried_from for update;
      if not found or src.project_id is distinct from new.project_id then
        new.carried_from := null;                       -- unknown source: a plain new item
      elsif src.res not in ('fix','bad') or src.status in ('carried','approved') then
        new.carried_from := null;   -- already carried or closed: kept as a plain new item (never block a sync)
      elsif uid is not null and not (public.is_inspector(new.project_id) and
              (public.has_perm(new.project_id, 'ins_recheck') or public.is_inspection_owner(src.inspection_id))) then
        new.carried_from := null;   -- may not take over somebody else's defect
      else
        new.defect_id := src.defect_id;
        new.round     := src.round + 1;
        new.res       := src.res;                       -- the same open defect, not a new result
        new.rres := ''; new.rnote := ''; new.rdate := ''; new.rchk_at := null; new.rchk_by := null; new.status := null;
        new.assignee_id := coalesce(new.assignee_id, src.assignee_id);
        new.due_date    := coalesce(new.due_date, src.due_date);
        update inspection_items set status = 'carried', carried_to = new.id where id = src.id;
      end if;
    end if;
  else
    -- server-owned; rows from before 007 get their id on first touch
    new.defect_id := coalesce(old.defect_id, new.defect_id, new.id);  new.round := coalesce(old.round, new.round, 1);
    new.carried_from := old.carried_from;
    if pg_trigger_depth() < 2 then new.carried_to := old.carried_to; end if;
  end if;
  -- zone: follow the location text when it changes; keep the zone when the text names none
  if tg_op = 'INSERT' or new.loc is distinct from old.loc or new.zone_id is null then
    z := public.zone_for(new.project_id, coalesce(new.loc, ''));
    if z is not null then new.zone_id := z; elsif tg_op = 'UPDATE' then new.zone_id := old.zone_id; end if;
  end if;
  -- a carried item is closed here; its story continues in the newer report
  if tg_op = 'UPDATE' and old.status = 'carried' and pg_trigger_depth() < 2 then
    new.status := 'carried'; new.rres := old.rres; new.assignee_id := old.assignee_id;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.status = 'carried' and old_status is distinct from 'carried' and pg_trigger_depth() < 2 then
    raise exception 'an item is carried only by a follow-up report';
  end if;
  if new.status = 'carried' then return new; end if;
  if new.assignee_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
     and not exists (select 1 from project_members
                     where project_id = new.project_id and user_id = new.assignee_id) then
    raise exception 'assignee must be a member of the project';
  end if;
  if tg_op = 'UPDATE' and new.status is not distinct from old.status
     and new.rres is distinct from old.rres then
    new.status := case new.rres when 'ok' then 'approved'
                                when 'bad' then 'rejected'
                                else case when new.assignee_id is null then 'open' else 'assigned' end end;
  end if;
  if new.res not in ('fix','bad') then
    new.status := null; new.rres := '';
  elsif new.status is null then
    new.status := case when new.rres = 'ok' then 'approved'
                       when new.rres = 'bad' then 'rejected'
                       when new.assignee_id is not null then 'assigned'
                       else 'open' end;
  elsif new.status = 'open' and new.assignee_id is not null then
    new.status := 'assigned';
  elsif new.status = 'assigned' and new.assignee_id is null then
    new.status := 'open';
  end if;
  if new.status = 'approved' then
    new.rres := 'ok';
    if new.rdate = '' then new.rdate := to_char(now() at time zone 'Asia/Bangkok', 'YYYY-MM-DD'); end if;
  elsif new.status = 'rejected' then
    new.rres := 'bad';
  elsif new.status in ('open','assigned','fixed') then
    new.rres := '';
  end if;
  -- who may make the transition. OLD values decide: clearing assignee_id / fixed_by in the same write changes nothing.
  if uid is not null and new.status is distinct from old_status then
    if new.status in ('approved','rejected') then
      if tg_op = 'UPDATE' and (uid = old.assignee_id or uid = old.fixed_by) then
        raise exception 'the person who fixed an item cannot close it' using errcode = '42501';
      end if;
      if not (public.is_inspector(new.project_id) and public.has_perm(new.project_id, 'ins_recheck')) then
        raise exception 'you do not have permission to recheck' using errcode = '42501';
      end if;
    elsif new.status = 'fixed' then
      if old_status not in ('assigned','rejected') then raise exception 'item is %, cannot report fixed', old_status; end if;
      if old.assignee_id is distinct from uid and not public.is_inspection_owner(new.inspection_id) then
        raise exception 'only the assignee or the document owner may report fixed' using errcode = '42501';
      end if;
    elsif old_status in ('fixed','approved','rejected') then
      raise exception 'an item that is % cannot go back to %', old_status, coalesce(new.status, 'no defect') using errcode = '42501';
    end if;
  end if;
  if new.rres in ('ok','bad') and new.rres is distinct from old_rres then
    new.rchk_at := now();
    new.rchk_by := uid;
  end if;
  if new.status = 'fixed' and old_status is distinct from 'fixed' then
    new.fixed_at := now();
    new.fixed_by := coalesce(uid, new.fixed_by);
  end if;
  return new;
end $$;

create or replace function public.recheck_item(p_item text, p_result text, p_note text default '', p_after text[] default '{}', p_seen_at timestamptz default null)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare it inspection_items; skipped boolean;
begin
  if p_result not in ('ok','bad') then raise exception 'result must be ok or bad'; end if;
  select * into it from inspection_items where id = p_item for update;
  if not found then return 'gone'; end if;
  if it.status = 'carried' then return 'carried'; end if;
  if not public.is_member(it.project_id) then raise exception 'only project members may recheck' using errcode = '42501'; end if;
  if not (public.is_inspector(it.project_id) and public.has_perm(it.project_id, 'ins_recheck')) then
    raise exception 'you do not have permission to recheck' using errcode = '42501';
  end if;
  if auth.uid() = it.assignee_id or auth.uid() = it.fixed_by then
    raise exception 'the person who fixed an item cannot close it' using errcode = '42501';
  end if;
  if it.res not in ('fix','bad') then raise exception 'item does not need a recheck'; end if;
  if it.rchk_at is distinct from p_seen_at then
    insert into item_events(item_id, inspection_id, project_id, kind, to_value, note, photos)
    values (it.id, it.inspection_id, it.project_id, 'recheck_conflict', p_result, coalesce(p_note, ''), coalesce(p_after, '{}'));
    return 'conflict';
  end if;
  skipped := it.status <> 'fixed';
  if skipped and btrim(coalesce(p_note, '')) = '' then
    raise exception 'reason required: nobody has reported this point fixed' using errcode = '22023';
  end if;
  update inspection_items
     set status = case p_result when 'ok' then 'approved' else 'rejected' end,
         rnote = coalesce(p_note, ''), rdate = to_char(now() at time zone 'Asia/Bangkok', 'YYYY-MM-DD'),
         after = it.after || coalesce(p_after, '{}'), rchk_at = now(), rchk_by = auth.uid()
   where id = p_item;
  insert into item_events(item_id, inspection_id, project_id, kind, to_value, note, photos)
  values (it.id, it.inspection_id, it.project_id, 'recheck', p_result, coalesce(p_note, ''), coalesce(p_after, '{}'));
  if skipped then
    insert into item_events(item_id, inspection_id, project_id, kind, from_value, to_value, note)
    values (it.id, it.inspection_id, it.project_id,
            case when it.status = 'approved' and p_result = 'bad' then 'reopened' else 'inspector_verified_without_fix' end, it.status, p_result, p_note);
  end if;
  return 'ok';
end $$;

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
  update inspection_items set assignee_id = p_user, due_date = coalesce(p_due, due_date) where id = p_item;
  return 'ok';                                   -- the item_events trigger logs assign / due
end $$;

-- a critical defect stays critical in the follow-up report (it was marked by somebody who may)
create or replace function public.item_severity_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.severity = 'critical'
     and (tg_op = 'INSERT' or old.severity is distinct from 'critical')
     and not (tg_op = 'INSERT' and new.carried_from is not null
              and exists (select 1 from inspection_items where id = new.carried_from and severity = 'critical'))
     and not public.has_perm(new.project_id, 'ins_critical') then
    raise exception 'only people allowed to (ins_critical, PM by default) may mark an item critical' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 35 $$;
select public.harden_functions();
