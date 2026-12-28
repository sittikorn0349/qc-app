-- 032 — what the new front end (phase 1) needs from the server. NOT run on the live database until the owner approves.
--   1. contractors as contacts: contact person, phone, LINE, work groups; add / edit from the app (save_contractor)
--   2. an inspector may book an inspection for themselves (project with one inspector); a booking names its contractor
--   3. history of a check: told to the contractor, more time asked for / approved / refused (item_note), kept in item_events
-- Additive only: old app versions keep working. qc_schema() → 32 (031 = share links, PR #6; run them in number order).

-- 1. contractors --------------------------------------------------------------------------------------------------
alter table public.contractors
  add column if not exists contact text not null default '',
  add column if not exists phone   text not null default '',
  add column if not exists line_id text not null default '',
  add column if not exists trades  text[] not null default '{}';     -- work groups (channels.category)

-- add (p_id null) or edit one. An inspector (ins_assign) adds; who takes which work group is the PM's to change later.
create or replace function public.save_contractor(p text, p_id text, p_name text, p_contact text default '', p_phone text default '',
  p_line text default '', p_trades text[] default null)
returns text language plpgsql security definer set search_path = public as $$
declare cid text; pm boolean := public.has_perm(p, 'mem_manage');
begin
  if not (pm or public.has_perm(p, 'ins_assign')) then raise exception 'not allowed' using errcode = '42501'; end if;
  if btrim(coalesce(p_name, '')) = '' then raise exception 'name required'; end if;
  if p_id is null then
    insert into contractors(project_id, name, contact, phone, line_id, trades)
    values (p, btrim(p_name), btrim(coalesce(p_contact,'')), btrim(coalesce(p_phone,'')), btrim(coalesce(p_line,'')), coalesce(p_trades,'{}'))
    returning id into cid;
  else
    update contractors set name = btrim(p_name), contact = btrim(coalesce(p_contact,'')), phone = btrim(coalesce(p_phone,'')),
           line_id = btrim(coalesce(p_line,'')), trades = case when pm and p_trades is not null then p_trades else trades end
     where id = p_id and project_id = p returning id into cid;
    if cid is null then raise exception 'contractor not found'; end if;
  end if;
  return cid;
end $$;
revoke execute on function public.save_contractor(text, text, text, text, text, text, text[]) from public, anon;
grant execute on function public.save_contractor(text, text, text, text, text, text, text[]) to authenticated;

-- 015's trigger gave a check the contractor of its assignee, and none when the assignee is our own foreman. Now the contractor
-- picked by the inspector stays: the foreman follows the work, the contractor does it.
create or replace function public.stamp_item_contractor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    new.contractor_id := coalesce((select contractor_id from project_members where project_id = new.project_id and user_id = new.assignee_id), new.contractor_id);
  end if;
  return new;
end $$;

-- 2. bookings -----------------------------------------------------------------------------------------------------
alter table public.inspection_requests add column if not exists contractor_id text references public.contractors(id) on delete set null;
alter table public.inspection_requests add column if not exists contractor_told_at timestamptz;   -- the person who booked says the message was sent

create or replace function public.guard_inspection_request() returns trigger
language plpgsql security definer set search_path = public as $$
declare own boolean := new.inspector_id = new.requested_by;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from project_members where project_id = new.project_id and user_id = new.inspector_id) then
      raise exception 'inspector must be a member of the project';
    end if;
    if own and not public.has_perm(new.project_id, 'ins_recheck') then
      raise exception 'choose someone else to inspect';
    end if;
    if new.inspection_id is not null and not public.inspection_in_project(new.inspection_id, new.project_id) then
      raise exception 'document is not in this project';
    end if;
    if auth.uid() is not null then
      new.status := case when own then 'accepted' else 'requested' end;    -- my own booking needs nobody to accept it
      new.result_note := ''; new.result_photos := '{}';
      new.result_by := null; new.result_at := null; new.created_at := now();
    end if;
  else
    if own and new.status = 'requested' then new.status := 'accepted'; end if;   -- the same after I move it
    if new.scheduled_at is distinct from old.scheduled_at then new.contractor_told_at := null; end if;   -- a new time must be told again
  end if;
  if new.contractor_id is not null and not exists (select 1 from contractors where id = new.contractor_id and project_id = new.project_id) then
    raise exception 'contractor is not in this project';
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.request_told(p_id text) returns text
language plpgsql security definer set search_path = public as $$
declare r inspection_requests;
begin
  select * into r from inspection_requests where id = p_id for update;
  if not found then return 'gone'; end if;
  if not public.is_member(r.project_id) or not (auth.uid() in (r.requested_by, r.inspector_id) or coalesce(public.project_role(r.project_id) = 'pm', false)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update inspection_requests set contractor_told_at = now() where id = p_id;
  return 'ok';
end $$;
revoke execute on function public.request_told(text) from public, anon;
grant execute on function public.request_told(text) to authenticated;

-- 3. history of a check -------------------------------------------------------------------------------------------
alter table public.item_events drop constraint if exists item_events_kind_check;
alter table public.item_events add constraint item_events_kind_check check (kind in
  ('created','status','assign','due','recheck','recheck_conflict','deleted','edited','notified','extend_req','extend_ok','extend_no'));

-- notified: the fix list was sent (p_to = its number; empty = only a reminder, p_note = its text). extend_req: more days asked for (p_to = the new date, p_note = why).
-- extend_ok / extend_no: the PM's answer to the newest request; ok also moves the due date.
create or replace function public.item_note(p_item text, p_kind text, p_to text default '', p_note text default '')
returns text language plpgsql security definer set search_path = public as $$
declare it inspection_items; rq item_events; mine boolean;
begin
  select * into it from inspection_items where id = p_item for update;
  if not found then return 'gone'; end if;
  -- a closed check only takes a message sent to the contractor (its result)
  if it.status is null or it.status = 'carried' or (it.status = 'approved' and not (p_kind = 'notified' and btrim(coalesce(p_to,'')) = '')) then return 'closed'; end if;
  mine := public.is_member(it.project_id) and (public.is_inspection_owner(it.inspection_id) or public.has_perm(it.project_id, 'ins_assign')
          or it.assignee_id is not distinct from auth.uid());
  select * into rq from item_events where item_id = p_item and kind in ('extend_req','extend_ok','extend_no') order by id desc limit 1;
  if p_kind = 'notified' then
    if not mine then raise exception 'not allowed' using errcode = '42501'; end if;
    -- sent by someone else than the report's owner (the PM): mark it in the report too, where the app reads it (the owner's app writes it itself)
    if btrim(coalesce(p_to,'')) <> '' and not public.is_inspection_owner(it.inspection_id) then
      update inspections set extra = jsonb_set(coalesce(extra,'{}'::jsonb), '{ntf}', coalesce(nullif(extra->'ntf','null'::jsonb),'{}'::jsonb)
        || jsonb_build_object(substr(it.id, length(it.inspection_id) + 2), jsonb_build_object('at', now(), 'by', auth.uid(), 'ct', coalesce(it.contractor_id,''), 'n', p_to))) where id = it.inspection_id;
    end if;
  elsif p_kind = 'extend_req' then
    if not mine then raise exception 'not allowed' using errcode = '42501'; end if;
    if rq.kind = 'extend_req' then return 'waiting'; end if;
    if it.due_date is null or p_to::date <= it.due_date then raise exception 'the new date must be after the due date'; end if;
    if btrim(coalesce(p_note,'')) = '' then raise exception 'reason required'; end if;
  elsif p_kind in ('extend_ok','extend_no') then
    if not public.has_perm(it.project_id, 'mem_manage') then raise exception 'only the PM answers' using errcode = '42501'; end if;
    if rq.kind is distinct from 'extend_req' then return 'none'; end if;
    if p_kind = 'extend_no' or btrim(coalesce(p_to,'')) = '' then p_to := rq.to_value; end if;      -- the PM may grant another date
    if p_kind = 'extend_ok' and it.due_date is not null and p_to::date <= it.due_date then raise exception 'the new date must be after the due date'; end if;
    if p_kind = 'extend_ok' then update inspection_items set due_date = p_to::date where id = p_item; end if;
  else raise exception 'unknown kind %', p_kind;
  end if;
  insert into item_events(item_id, inspection_id, project_id, kind, from_value, to_value, note)
  values (it.id, it.inspection_id, it.project_id, p_kind, it.due_date::text, p_to, coalesce(p_note,''));
  begin
    if p_kind = 'extend_req' then
      perform public.notify_users(array(select public.project_pm_ids(it.project_id)), 'assign', it.project_id, it.id, 'ขอเลื่อนวันแก้', it.loc || E'\nเป็น ' || p_to || E'\n“' || p_note || '”');
    elsif p_kind in ('extend_ok','extend_no') and rq.actor is not null then
      perform public.notify_users(array[rq.actor], 'assign', it.project_id, it.id, case p_kind when 'extend_ok' then 'PM อนุมัติเลื่อนวันแล้ว' else 'PM ไม่อนุมัติเลื่อนวัน' end, it.loc || case when coalesce(p_note,'') <> '' then E'\n“' || p_note || '”' else '' end);
    end if;
  exception when others then raise warning 'item_note notification skipped: %', sqlerrm; end;
  return 'ok';
end $$;
revoke execute on function public.item_note(text, text, text, text) from public, anon;
grant execute on function public.item_note(text, text, text, text) to authenticated;

-- a signed recheck of a check in someone else's report: the report's owner writes theirs in the report itself
create or replace function public.recheck_sign(p_item text, p_key text, p_sign jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare it inspection_items;
begin
  select * into it from inspection_items where id = p_item;
  if not found then return 'gone'; end if;
  if not public.is_member(it.project_id) or not public.has_perm(it.project_id, 'ins_recheck') then raise exception 'you do not have permission to recheck' using errcode = '42501'; end if;
  if auth.uid() = it.assignee_id or auth.uid() = it.fixed_by then raise exception 'the person who fixed an item cannot close it' using errcode = '42501'; end if;
  if coalesce(p_key,'') = '' or jsonb_typeof(p_sign) is distinct from 'object' or length(p_sign::text) > 400000 then raise exception 'bad signature'; end if;
  update inspections set sign = jsonb_set(coalesce(sign,'{}'::jsonb), '{rx}', jsonb_build_object(p_key, p_sign || jsonb_build_object('by', auth.uid(), 'srv', now())) || coalesce(sign->'rx','{}'::jsonb))   -- a key once written stays
   where id = it.inspection_id;
  return 'ok';
end $$;
revoke execute on function public.recheck_sign(text, text, jsonb) from public, anon;
grant execute on function public.recheck_sign(text, text, jsonb) to authenticated;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 32 $$;
grant execute on function public.qc_schema() to anon, authenticated;
