-- 030 (A1, design doc "worktype add-ons A1–A7" 14 Dec 2569): the inspection result is entered once, in the report.
-- A report signed with checks to fix closes its request as 'failed' (shown as "ไม่ผ่าน · รอแก้"); when every one of those
-- checks has been rechecked ok, the app passes the same request — no second request is needed. This migration lets
-- answer_inspection_request(…, 'pass') move a 'failed' request to 'passed' (inspector or project PM only, as before).
-- Everything else is unchanged: a passed or cancelled request stays closed, 'fail' on a failed one answers 'already'.
-- The hold point it names is released by the existing rule (the latest request per task decides: passed = free).
-- qc_schema() → 30. Additive only (one function body replaced, same signature and grants).

create or replace function public.answer_inspection_request(
  p_id text, p_action text, p_note text default '', p_photos text[] default '{}',
  p_scheduled timestamptz default null)
returns text language plpgsql security definer set search_path = public as $$
declare r inspection_requests; me uuid := auth.uid(); is_pm boolean;
begin
  select * into r from inspection_requests where id = p_id for update;
  if not found then return 'gone'; end if;
  if not public.is_member(r.project_id) then raise exception 'not a member of this project'; end if;
  is_pm := coalesce(public.project_role(r.project_id) = 'pm', false);
  if p_action in ('pass','fail') and r.status = (case p_action when 'pass' then 'passed' else 'failed' end) then return 'already'; end if;
  if p_action = 'accept' and r.status = 'accepted' then return 'already'; end if;
  if p_action = 'cancel' and r.status = 'cancelled' then return 'already'; end if;
  -- 030: a failed request may still pass (its checks were fixed and rechecked); nothing else reopens a closed request
  if r.status not in ('requested','accepted') and not (p_action = 'pass' and r.status = 'failed') then return 'closed'; end if;

  if p_action = 'accept' then
    if me is distinct from r.inspector_id and not is_pm then raise exception 'only the inspector can accept'; end if;
    update inspection_requests set status = 'accepted' where id = p_id;
  elsif p_action in ('pass','fail') then
    if me is distinct from r.inspector_id and not is_pm then raise exception 'only the inspector records the result'; end if;
    update inspection_requests
       set status = case p_action when 'pass' then 'passed' else 'failed' end,
           result_note = case when r.status = 'failed' and coalesce(r.result_note, '') <> ''
                              then r.result_note || E'\n' || coalesce(p_note, '') else coalesce(p_note, '') end,
           result_photos = coalesce(r.result_photos, '{}') || coalesce(p_photos, '{}'),
           result_by = me, result_at = now()
     where id = p_id;
  elsif p_action = 'reschedule' then
    if p_scheduled is null then raise exception 'new time required'; end if;
    if me is distinct from r.requested_by and me is distinct from r.inspector_id and not is_pm then
      raise exception 'not allowed to reschedule';
    end if;
    update inspection_requests set scheduled_at = p_scheduled, status = 'requested',
           note = case when coalesce(p_note, '') <> '' then p_note else note end
     where id = p_id;
  elsif p_action = 'cancel' then
    if me is distinct from r.requested_by and not is_pm then raise exception 'only the requester can cancel'; end if;
    update inspection_requests set status = 'cancelled', result_note = coalesce(p_note, '') where id = p_id;
  else
    raise exception 'unknown action %', p_action;
  end if;
  return 'ok';
end $$;
revoke execute on function public.answer_inspection_request(text, text, text, text[], timestamptz) from public, anon;
grant execute on function public.answer_inspection_request(text, text, text, text[], timestamptz) to authenticated;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 30 $$;
grant execute on function public.qc_schema() to anon, authenticated;
