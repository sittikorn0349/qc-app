-- 043 · notifications that arrive, once (work order P1-08). NOT run on the live database until the owner approves. Safe to run again. Needs 042.
--
--   · the list in the app is this table: every message is there whether or not the person uses LINE, and is marked read.
--   · a message that cannot go out by LINE is not counted as sent: failed_at + error. The PM sees how many and why (notify_health).
--   · tried again with longer waits (5 min … 7 h), then given up; an address LINE refuses is given up at once. "Critical" goes first.
--   · what is no longer true is not sent (the point was closed or given to somebody else), nor anything older than 3 days.
--   · no second "assigned to you" / "critical" when a point goes on in a new report.
--   · the PM's morning list counts a point once, and also has points nobody was given and points whose person has left.
--   · when a hold point is released (or put back), the people who do the work are told.
-- Deploy the Edge Function line-notify of the same commit together with this file (claim_notifications has one more column).

alter table public.notifications
  add column if not exists read_at     timestamptz,
  add column if not exists failed_at   timestamptz,
  add column if not exists next_try_at timestamptz,
  add column if not exists retry_key   uuid not null default gen_random_uuid();
alter table public.notifications drop constraint if exists notifications_kind_check;     -- the kinds are written by our own functions only
alter table public.notifications add constraint notifications_kind_check check (kind ~ '^[a-z_]{2,40}$');
revoke insert, update, delete, truncate on public.notifications from anon, authenticated;
drop index if exists public.notifications_unsent_idx;
create index if not exists notifications_queue_idx on public.notifications(id) where sent_at is null and failed_at is null;
create index if not exists notifications_unread_idx on public.notifications(user_id) where read_at is null;

update public.notifications set failed_at = sent_at, sent_at = null where error = 'no_line' and sent_at is not null and failed_at is null;
update public.notifications set failed_at = now(), error = coalesce(error, 'old') where sent_at is null and failed_at is null and (tries >= 5 or created_at < now() - interval '3 days');

create or replace function public.read_notifications(p_ids bigint[] default null) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids));
  get diagnostics n = row_count; return n;
end $$;

-- still true?
create or replace function public.notification_stale(n public.notifications) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select n.created_at < now() - interval '3 days'
      or (n.kind in ('assign','rejected') and exists (select 1 from inspection_items i where i.id = n.item_id
            and (i.status in ('approved','carried') or i.assignee_id is distinct from n.user_id) and n.title in ('มีงานแก้มอบหมายให้คุณ','ตรวจซ้ำยังไม่ผ่าน ต้องแก้อีกครั้ง')))
      or (n.kind = 'fixed' and exists (select 1 from inspection_items i where i.id = n.item_id and i.status is distinct from 'fixed'))
      or (n.kind = 'critical' and exists (select 1 from inspection_items i where i.id = n.item_id and i.status = 'approved'))
      or (n.kind = 'request' and exists (select 1 from inspection_requests r where r.id = n.item_id and r.status <> 'requested')) $$;

drop function if exists public.claim_notifications(integer);
create function public.claim_notifications(p_limit integer default 200)
returns table (id bigint, user_id uuid, line_user_id text, title text, body text, created_at timestamptz, retry_key uuid)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update notifications n set failed_at = now(), error = 'stale' where n.sent_at is null and n.failed_at is null and public.notification_stale(n);
  return query
  with c as (
    select n.id from notifications n
    where n.sent_at is null and n.failed_at is null and (n.next_try_at is null or n.next_try_at <= now())
      and (n.claimed_at is null or n.claimed_at < now() - interval '5 minutes')
    order by (n.kind = 'critical') desc, n.id limit p_limit
    for update skip locked)
  update notifications n set claimed_at = now(), tries = n.tries + 1
  from c where n.id = c.id
  returning n.id, n.user_id, (select p.line_user_id from profiles p where p.id = n.user_id), n.title, n.body, n.created_at, n.retry_key;
end $$;

-- p_error: null = sent · 'no_line' = this person has no LINE · 'line_4xx…' = LINE refuses it (429 = too many: try again) · anything else = try again
create or replace function public.finish_notifications(p_ids bigint[], p_error text default null) returns void
language sql security definer set search_path = public, pg_temp as $$
  update notifications
     set sent_at = case when p_error is null then now() end, error = p_error, claimed_at = null,
         failed_at = case when p_error is not null and (p_error = 'no_line' or p_error ~ '^line_4(0|1|2[0-8])' or tries >= 5) then now() end,
         next_try_at = case when p_error is not null then now() + interval '5 minutes' * power(3, greatest(tries, 1) - 1) end
   where id = any(p_ids) and sent_at is null $$;

do $$
declare d text; a text := 'sent_at is null and tries < 5';
begin
  select pg_get_functiondef('public.kick_line_notify()'::regprocedure) into d;
  if position('failed_at' in d) = 0 then
    if position(a in d) = 0 then raise exception '043: kick_line_notify() is not the version of 031, change this migration'; end if;
    execute replace(d, a, 'sent_at is null and failed_at is null and (next_try_at is null or next_try_at <= now())');
  end if;
end $$;

-- for the PM: who gets nothing by LINE, and how many went out this month
create or replace function public.notify_health(p text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.has_perm(p, 'mem_manage') then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'month', (select count(*) from notifications where project_id = p and sent_at >= date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok'),
    'waiting', (select count(*) from notifications where project_id = p and sent_at is null and failed_at is null),
    'failed', (select count(*) from notifications where project_id = p and failed_at > now() - interval '7 days' and error not in ('no_line','stale','old')),
    'no_line', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(nullif(btrim(f.display_name), ''), f.email)) order by f.display_name)
                from project_members m join profiles f on f.id = m.user_id where m.project_id = p and f.line_user_id is null), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------
-- what is written into the list
-- ---------------------------------------------------------------------
create or replace function public.queue_item_notifications() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare actor uuid := auth.uid(); d record; what text; who text; due text; moved boolean;
begin
  begin
    if new.res not in ('fix','bad') or new.status = 'carried' then return null; end if;
    -- the same point for the same person, only in a newer report (or handed back by one)
    moved := (tg_op = 'UPDATE' and old.status = 'carried')
          or (tg_op = 'INSERT' and new.carried_from is not null and exists (select 1 from inspection_items where id = new.carried_from and assignee_id is not distinct from new.assignee_id));
    if moved then return null; end if;
    select n.owner_id, coalesce(nullif(n.docno, ''), nullif(n.work, ''), 'เอกสารตรวจงาน') as doc, p.name as project
      into d from inspections n join projects p on p.id = n.project_id where n.id = new.inspection_id;
    if not found then return null; end if;
    what := coalesce(nullif(concat_ws(' · ', nullif(new.loc, ''), nullif(new.chk, '')), ''), nullif(new.note, ''), 'รายการตรวจ');
    what := d.project || ' · ' || d.doc || E'\n' || what;
    select coalesce(nullif(display_name, ''), email, 'สมาชิก') into who from profiles where id = actor;
    due := case when new.due_date is null then '' else E'\nกำหนดแก้เสร็จ ' || to_char(new.due_date, 'DD/MM/YYYY') end;

    if new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
       and new.status in ('assigned','rejected') and new.assignee_id is distinct from actor then
      insert into notifications(user_id, kind, project_id, item_id, title, body)
      values (new.assignee_id, 'assign', new.project_id, new.id, 'มีงานแก้มอบหมายให้คุณ', what || due || coalesce(E'\nโดย ' || who, ''));
    end if;
    if tg_op = 'UPDATE' and new.status is distinct from old.status then
      if new.status = 'fixed' and d.owner_id is distinct from actor then
        insert into notifications(user_id, kind, project_id, item_id, title, body)
        values (d.owner_id, 'fixed', new.project_id, new.id, 'แจ้งแก้แล้ว รอตรวจซ้ำ',
                what || coalesce(E'\nโดย ' || who, '') || case when new.fixed_note <> '' then E'\n“' || new.fixed_note || '”' else '' end);
      elsif new.status in ('approved','rejected') and new.assignee_id is not null and new.assignee_id is distinct from actor then
        insert into notifications(user_id, kind, project_id, item_id, title, body)
        values (new.assignee_id, new.status, new.project_id, new.id,
                case new.status when 'approved' then 'ตรวจซ้ำผ่านแล้ว' else 'ตรวจซ้ำยังไม่ผ่าน ต้องแก้อีกครั้ง' end,
                what || coalesce(E'\nโดย ' || who, '') || case when new.rnote <> '' then E'\n“' || new.rnote || '”' else '' end);
      end if;
    end if;
  exception when others then
    raise warning 'queue_item_notifications skipped: %', sqlerrm;
  end;
  return null;
end $$;

create or replace function public.queue_critical_alert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare pj text; doc text;
begin
  if new.severity = 'critical' and new.res in ('fix', 'bad') and new.status is distinct from 'approved'
     and (tg_op = 'INSERT' or old.severity is distinct from 'critical' or old.res is distinct from new.res and old.res not in ('fix','bad'))
     and not (tg_op = 'INSERT' and new.carried_from is not null and exists (select 1 from inspection_items where id = new.carried_from and severity = 'critical')) then
    select p.name, i.docno into pj, doc from inspections i join projects p on p.id = i.project_id where i.id = new.inspection_id;
    insert into notifications(user_id, kind, project_id, item_id, title, body)
    select u, 'critical', new.project_id, new.id, 'วิกฤต · หยุดงาน: ' || coalesce(nullif(new.chk, ''), 'รายการตรวจ'),
           concat_ws(' · ', pj, nullif(new.loc, ''), nullif(doc, ''), nullif(new.note, ''))
    from public.project_pm_ids(new.project_id) u where u is distinct from auth.uid();
  end if;
  return null;
end $$;

-- long lists: the first 30 lines, and how many more
create or replace function public.queue_overdue_digest() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  insert into notifications(user_id, kind, title, body)
  select u, 'overdue', 'งานแก้เลยกำหนด ' || max(k) || ' รายการ', string_agg(tx, E'\n' order by rn) filter (where rn <= 30) || case when max(k) > 30 then E'\nและอีก ' || (max(k) - 30) || ' รายการ' else '' end
    from (select i.assignee_id u, count(*) over (partition by i.assignee_id) k, row_number() over (partition by i.assignee_id order by i.due_date, i.id) rn,
                 p.name || ' · ' || coalesce(nullif(concat_ws(' · ', nullif(i.loc, ''), nullif(i.chk, '')), ''), 'รายการตรวจ') || ' (กำหนด ' || to_char(i.due_date, 'DD/MM') || ')' tx
            from inspection_items i join inspections d on d.id = i.inspection_id and d.deleted_at is null join projects p on p.id = i.project_id and p.archived_at is null
           where i.assignee_id is not null and i.status in ('assigned','rejected') and i.due_date < (now() at time zone 'Asia/Bangkok')::date
             and exists (select 1 from project_members m where m.project_id = i.project_id and m.user_id = i.assignee_id)) x
   group by u;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.queue_escalations() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  insert into notifications(user_id, kind, title, body)
  select pm, 'escalate', 'ต้องติดตาม ' || max(k) || ' รายการ', string_agg(tx, E'\n' order by rn) filter (where rn <= 30) || case when max(k) > 30 then E'\nและอีก ' || (max(k) - 30) || ' รายการ' else '' end
    from (select pm, count(*) over (partition by pm) k, row_number() over (partition by pm order by (why = 'วิกฤต') desc, due_date nulls last, id) rn,
                 pj || ' · [' || why || '] ' || coalesce(nullif(concat_ws(' · ', nullif(loc, ''), nullif(chk, '')), ''), 'รายการตรวจ') || coalesce(' (กำหนด ' || to_char(due_date, 'DD/MM') || ')', '') tx
            from (select pm, i.id, i.due_date, i.loc, i.chk, p.name pj,
                         case when i.severity = 'critical' then 'วิกฤต'
                              when i.due_date < (now() at time zone 'Asia/Bangkok')::date - 3 then 'เลยกำหนดเกิน 3 วัน'
                              when i.assignee_id is not null and i.status <> 'fixed' and not exists (select 1 from project_members m where m.project_id = i.project_id and m.user_id = i.assignee_id) then 'ผู้แก้ไม่อยู่ในโครงการแล้ว'
                              when i.assignee_id is null and i.contractor_id is null and i.status <> 'fixed' and d.signed_at < now() - interval '3 days' then 'ยังไม่มอบหมาย' end why
                    from inspection_items i join inspections d on d.id = i.inspection_id and d.deleted_at is null join projects p on p.id = i.project_id and p.archived_at is null
                    cross join lateral public.project_pm_ids(i.project_id) pm
                   where i.res in ('fix','bad') and coalesce(i.status, 'open') not in ('approved','carried')) a
           where why is not null) x
   group by pm;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.hold_told() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare t text;
begin
  if new.event = 'held' then return null; end if;
  begin
    select name into t from plan_tasks where id = new.task_id;
    if new.event in ('released','waived') and public.task_is_held(new.task_id) then return null; end if;      -- another topic still holds it
    perform public.notify_users(public.perm_holders(new.project_id, 'pl_progress') || (select array[requested_by] from inspection_requests where id = new.request_id),
      case new.event when 'reopened' then 'hold_back' else 'hold_released' end, new.project_id, coalesce(new.request_id, new.task_id),
      case new.event when 'reopened' then 'ห้ามทำต่อ: ' else 'อนุญาตให้ทำต่อ: ' end || coalesce(t, 'งานในแผน'), new.note);
  exception when others then raise warning 'hold_told skipped: %', sqlerrm; end;
  return null;
end $$;
drop trigger if exists hold_events_told on public.hold_events;
create trigger hold_events_told after insert on public.hold_events for each row execute function public.hold_told();

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.notifications; exception when duplicate_object then null; end;
  end if;
end $$;

select public.harden_functions();
revoke execute on function public.notification_stale(public.notifications), public.item_told(text) from public, anon, authenticated;
grant execute on function public.item_told(text) to authenticated;            -- asked by item_due(), which runs as the caller
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''', greatest(public.qc_schema(), 43)); end $$;
