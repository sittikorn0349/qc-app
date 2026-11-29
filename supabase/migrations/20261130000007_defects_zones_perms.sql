-- 007 · phase 1 of the logic fixes (doc "QC App · ระบบที่ผมเข้าใจ และจุดที่ตรรกะยังผิด")
--   1. a defect keeps one identity across follow-up reports: defect_id + round + carried_from / carried_to,
--      the earlier item becomes status 'carried' and stops counting as open        (finding #2, decision A1)
--   2. items point at their zone by id (zone_id), derived from the location text, so renaming a zone
--      no longer drops its items                                                    (finding #4)
--   3. the server checks the role permissions, not only the four base roles; the person who fixed an item
--      cannot close it; PM / QC can assign items in other people's reports         (findings #1, #15, decision C)
-- Needs 006. Additive: nothing is dropped, old clients keep working. Safe to run more than once.

-- 0. columns ----------------------------------------------------------------------------------------
alter table public.inspection_items add column if not exists defect_id    text;
alter table public.inspection_items add column if not exists round        int not null default 1;
alter table public.inspection_items add column if not exists carried_from text;
alter table public.inspection_items add column if not exists carried_to   text;
alter table public.inspection_items add column if not exists zone_id      text;
alter table public.inspection_items add column if not exists fixed_by     uuid;
create index if not exists inspection_items_defect_idx on public.inspection_items (defect_id);
create index if not exists inspection_items_zone_idx   on public.inspection_items (zone_id);

alter table public.inspection_items drop constraint if exists inspection_items_status_check;
alter table public.inspection_items add constraint inspection_items_status_check
  check (status in ('open','assigned','fixed','approved','rejected','carried'));

-- QC (contractor-side inspector) also raises inspection requests
update public.roles set perms = array_append(perms, 'req_create')
 where id = 'qc' and not ('req_create' = any(perms));
-- an inspector / foreman can be assigned a fix and report it fixed (someone else still closes it)
update public.roles set perms = array_append(perms, 'ins_fix')
 where id in ('qc', 'foreman') and builtin and not ('ins_fix' = any(perms));

-- 1. zone from the location text: the longest zone name the location starts with
create or replace function public.zone_for(p text, loc text) returns text
language sql stable security definer set search_path = public as $$
  select c.id from channels c
   where c.project_id = p and c.kind = 'zone' and c.archived_at is null
     and (btrim(loc) = c.name or loc like c.name || ' · %' or loc like c.name || ' %')
   order by length(c.name) desc limit 1
$$;

-- 2. the item workflow, with carry, zone and permission rules -----------------------------------------
create or replace function public.item_workflow() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  uid  uuid := auth.uid();
  old_status text := case when tg_op = 'UPDATE' then old.status end;
  old_rres   text := case when tg_op = 'UPDATE' then old.rres end;
  src  inspection_items;
  z    text;
begin
  select project_id into new.project_id from inspections where id = new.inspection_id;
  if new.project_id is null then
    raise exception 'inspection % not found', new.inspection_id;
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
      elsif src.status = 'carried' or src.status = 'approved' then
        new.carried_from := null;   -- already carried or closed: kept as a plain new item (never block a sync)
      else
        new.defect_id := src.defect_id;
        new.round     := src.round + 1;
        new.assignee_id := coalesce(new.assignee_id, src.assignee_id);
        new.due_date    := coalesce(new.due_date, src.due_date);
        update inspection_items set status = 'carried', carried_to = new.id where id = src.id;
      end if;
    end if;
  else
    -- server-owned; rows from before 007 get their id on first touch (the backfill below relies on this)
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
    new.status := null;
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
  -- the person who fixed an item cannot close it. A direct write (the owner's sync) is not refused,
  -- because one refused row would stop the whole report from syncing: the result is kept out and logged.
  if uid is not null and tg_op = 'UPDATE' and new.status in ('approved','rejected')
     and new.status is distinct from old_status and (uid = new.assignee_id or uid = new.fixed_by) then
    insert into item_events(item_id, inspection_id, project_id, kind, to_value, note)
    values (new.id, new.inspection_id, new.project_id, 'recheck_conflict', new.rres, 'ไม่บันทึก: คนที่แก้งานปิดงานเองไม่ได้');
    new.status := old_status; new.rres := old.rres; new.rnote := old.rnote; new.rdate := old.rdate;
  end if;
  if new.rres in ('ok','bad') and new.rres is distinct from old_rres then
    new.rchk_at := now();
    new.rchk_by := uid;
  end if;
  if new.status = 'fixed' and old_status is distinct from 'fixed' then
    new.fixed_at := now();
    new.fixed_by := coalesce(uid, new.fixed_by);
  end if;

  -- who may make the transition (uid null = SQL editor / service role)
  if uid is not null and new.status is distinct from old_status then
    if new.status in ('approved','rejected') then
      if not (public.has_perm(new.project_id, 'ins_recheck') or public.is_inspection_owner(new.inspection_id)) then
        raise exception 'you do not have permission to recheck';
      end if;
    end if;
    if new.status = 'fixed' and new.assignee_id is distinct from uid
       and not public.is_inspection_owner(new.inspection_id) then
      raise exception 'only the assignee or the document owner may report fixed';
    end if;
  end if;
  return new;
end $$;

-- 3. creating reports needs ins_create ---------------------------------------------------------------
drop policy if exists inspections_insert on public.inspections;
create policy inspections_insert on public.inspections for insert to authenticated
  with check (public.can_create_inspection(project_id) and owner_id = auth.uid()
              and public.has_perm(project_id, 'ins_create'));

-- 4. report fixed: the assignee, with ins_fix (or the document owner) ---------------------------------
create or replace function public.report_fixed(p_item text, p_after text[] default '{}', p_note text default '')
returns text language plpgsql security definer set search_path = public as $$
declare it inspection_items;
begin
  select * into it from inspection_items where id = p_item for update;
  if not found then return 'gone'; end if;
  if it.status = 'carried' then return 'carried'; end if;
  if not public.is_member(it.project_id) then raise exception 'item not assigned to you'; end if;
  if not public.is_inspection_owner(it.inspection_id) then
    if it.assignee_id is distinct from auth.uid() then raise exception 'item not assigned to you'; end if;
    if not public.has_perm(it.project_id, 'ins_fix') then raise exception 'you do not have permission to report fixes'; end if;
  end if;
  if it.status = 'fixed' then return 'already_fixed'; end if;
  if it.status not in ('assigned','rejected') then
    raise exception 'item is %, cannot report fixed', it.status;
  end if;
  update inspection_items
     set status = 'fixed', after = it.after || coalesce(p_after, '{}'), fixed_note = coalesce(p_note, '')
   where id = p_item;
  return 'ok';
end $$;

-- 5. recheck: ins_recheck (or the document owner), never the person who fixed it ----------------------
create or replace function public.recheck_item(
  p_item text, p_result text, p_note text default '',
  p_after text[] default '{}', p_seen_at timestamptz default null)
returns text language plpgsql security definer set search_path = public as $$
declare it inspection_items;
begin
  if p_result not in ('ok','bad') then raise exception 'result must be ok or bad'; end if;
  select * into it from inspection_items where id = p_item for update;
  if not found then return 'gone'; end if;
  if it.status = 'carried' then return 'carried'; end if;
  if not public.is_member(it.project_id) then raise exception 'only project members may recheck'; end if;
  if not (public.has_perm(it.project_id, 'ins_recheck') or public.is_inspection_owner(it.inspection_id)) then
    raise exception 'you do not have permission to recheck';
  end if;
  if auth.uid() = it.assignee_id or auth.uid() = it.fixed_by then
    raise exception 'the person who fixed an item cannot close it';
  end if;
  if it.res not in ('fix','bad') then raise exception 'item does not need a recheck'; end if;
  if it.rchk_at is distinct from p_seen_at then
    insert into item_events(item_id, inspection_id, project_id, kind, to_value, note, photos)
    values (it.id, it.inspection_id, it.project_id, 'recheck_conflict', p_result, coalesce(p_note, ''), coalesce(p_after, '{}'));
    return 'conflict';
  end if;
  update inspection_items
     set status = case p_result when 'ok' then 'approved' else 'rejected' end,
         rnote = coalesce(p_note, ''), rdate = to_char(now() at time zone 'Asia/Bangkok', 'YYYY-MM-DD'),
         after = it.after || coalesce(p_after, '{}'), rchk_at = now(), rchk_by = auth.uid()
   where id = p_item;
  insert into item_events(item_id, inspection_id, project_id, kind, to_value, note, photos)
  values (it.id, it.inspection_id, it.project_id, 'recheck', p_result, coalesce(p_note, ''), coalesce(p_after, '{}'));
  return 'ok';
end $$;

-- 6. assign an item in anyone's report: ins_assign ---------------------------------------------------
create or replace function public.assign_item(p_item text, p_user uuid, p_due date default null)
returns text language plpgsql security definer set search_path = public as $$
declare it inspection_items;
begin
  select * into it from inspection_items where id = p_item for update;
  if not found then return 'gone'; end if;
  if it.status = 'carried' then return 'carried'; end if;
  if not (public.has_perm(it.project_id, 'ins_assign') or public.is_inspection_owner(it.inspection_id)) then
    raise exception 'you do not have permission to assign';
  end if;
  if it.res not in ('fix','bad') or it.status in ('approved') then raise exception 'item does not need a fix'; end if;
  update inspection_items set assignee_id = p_user, due_date = coalesce(p_due, due_date) where id = p_item;
  return 'ok';                                   -- the item_events trigger logs assign / due
end $$;
grant execute on function public.assign_item(text, uuid, date) to authenticated;
grant execute on function public.zone_for(text, text) to authenticated;

-- 7. backfill ----------------------------------------------------------------------------------------
update public.inspection_items set defect_id = id where defect_id is null;
-- channels are made the first time someone opens a project; fill the zone of its items then too
create or replace function public.ensure_channels(p text) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; z text; i int := 0;
begin
  if not public.can_see_project(p) then raise exception 'not allowed' using errcode = '42501'; end if;
  if exists (select 1 from channels where project_id = p) then return 0; end if;
  insert into channels(project_id, name, category, kind, position, created_by) values (p, 'ประกาศ', 'ทั่วไป', 'announce', -1, null);
  for z in select unnest(case when coalesce(array_length(zones, 1), 0) > 0 then zones else array['ทั่วไป'] end) from projects where id = p loop
    insert into channels(project_id, name, category, kind, position, created_by) values (p, z, 'โซนงาน', 'zone', i, null);
    i := i + 1; n := n + 1;
  end loop;
  update inspection_items it set zone_id = public.zone_for(p, coalesce(it.loc, ''))
   where it.project_id = p and it.zone_id is null and public.zone_for(p, coalesce(it.loc, '')) is not null;
  return n + 1;
end $$;
update public.inspection_items i set zone_id = public.zone_for(i.project_id, coalesce(i.loc, ''))
 where i.zone_id is null and public.zone_for(i.project_id, coalesce(i.loc, '')) is not null;

-- a zone added later picks up the items that already name it
create or replace function public.channel_zone_fill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'zone' then
    update inspection_items it set zone_id = public.zone_for(new.project_id, coalesce(it.loc, ''))
     where it.project_id = new.project_id and it.zone_id is null
       and public.zone_for(new.project_id, coalesce(it.loc, '')) = new.id;
  end if;
  return null;
end $$;
drop trigger if exists channels_zone_fill on public.channels;
create trigger channels_zone_fill after insert on public.channels for each row execute function public.channel_zone_fill();
