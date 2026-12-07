-- 014 · severity alerts and escalation (consolidated fix list, item 12) — approved 7 Dec 2569.
--
-- (1) An item marked 'critical' (stop work) while failed (fix/bad) queues a LINE message to the project's PMs at once
--     (not to the person who marked it).
-- (2) Escalation, every morning 08:00 Bangkok with the existing overdue digest: each PM gets one message listing
--     items more than 3 days past due and critical items still open in their projects. (The assignee's own reminder
--     from day 1 is the existing queue_overdue_digest.)
-- (3) qc_schema() → 14. Additive only.

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('assign','fixed','rejected','approved','overdue',
   'request','request_accepted','request_result','request_cancelled','request_moved','request_today',
   'critical','escalate'));

create or replace function public.project_pm_ids(p text) returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.user_id from project_members m where m.project_id = p and m.role = 'pm'
  union
  select r.user_id from member_roles r where r.project_id = p and r.role_id in ('pm', 'owner', 'admin') $$;
revoke execute on function public.project_pm_ids(text) from public, anon, authenticated;

create or replace function public.queue_critical_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare pj text; doc text;
begin
  if new.severity = 'critical' and new.res in ('fix', 'bad')
     and (tg_op = 'INSERT' or old.severity is distinct from 'critical' or old.res is distinct from new.res and old.res not in ('fix','bad')) then
    select p.name, i.docno into pj, doc from inspections i join projects p on p.id = i.project_id where i.id = new.inspection_id;
    insert into notifications(user_id, kind, project_id, item_id, title, body)
    select u, 'critical', new.project_id, new.id,
           'วิกฤต · หยุดงาน: ' || coalesce(nullif(new.chk, ''), 'รายการตรวจ'),
           concat_ws(' · ', pj, nullif(new.loc, ''), nullif(doc, ''), nullif(new.note, ''))
    from public.project_pm_ids(new.project_id) u
    where u is distinct from auth.uid();
  end if;
  return null;
end $$;
drop trigger if exists inspection_items_critical on public.inspection_items;
create trigger inspection_items_critical after insert or update of severity, res on public.inspection_items
  for each row execute function public.queue_critical_alert();

create or replace function public.queue_escalations() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into notifications(user_id, kind, title, body)
  select pm, 'escalate', 'ต้องติดตาม ' || count(*) || ' รายการ (เลยกำหนดเกิน 3 วัน / วิกฤต)',
         string_agg(p.name || ' · '
                    || case when i.severity = 'critical' then '[วิกฤต] ' else '' end
                    || coalesce(nullif(concat_ws(' · ', nullif(i.loc, ''), nullif(i.chk, '')), ''), 'รายการตรวจ')
                    || coalesce(' (กำหนด ' || to_char(i.due_date, 'DD/MM') || ')', ''), E'\n'
                    order by (i.severity = 'critical') desc, i.due_date nulls last)
  from inspection_items i
  join inspections d on d.id = i.inspection_id and d.deleted_at is null
  join projects p on p.id = i.project_id
  cross join lateral public.project_pm_ids(i.project_id) pm
  where i.res in ('fix', 'bad') and coalesce(i.rres, '') <> 'ok'
    and coalesce(i.status, 'open') not in ('approved')
    and (i.severity = 'critical'
         or (i.due_date is not null and i.due_date < (now() at time zone 'Asia/Bangkok')::date - 3))
  group by pm;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.queue_critical_alert(), public.queue_escalations() from public, anon, authenticated;

do $$ begin
  perform cron.schedule('qc-escalate', '0 1 * * *', 'select public.queue_escalations()');  -- 08:00 Asia/Bangkok
exception when others then raise notice 'pg_cron not available: %', sqlerrm;
end $$;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 14 $$;
grant execute on function public.qc_schema() to anon, authenticated;
