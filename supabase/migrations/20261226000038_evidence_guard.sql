-- 038 · Phase 0 security (P0-09): evidence cannot be destroyed. NOT run on the live database until the owner approves.
-- qc_schema() → 38. Safe to run again. Needs 036.
--
--   · the app cannot delete reports or checks. A report goes to the bin, and "delete for good" only hides it (org admins still see it).
--     A signed report cannot go to the bin at all: issue a revision (owner's decision 8-13).
--   · a check that is removed is kept in inspection_items_deleted; one that somebody works on cannot be removed.
--   · photos are written once: no overwrite, no delete. · an edited chat message keeps its earlier texts, with the server's time.
--   · changes of photos and severity are in the history of the check.
--   · handover date and years to keep records, for the later clean-up job (P2-03). Nothing is deleted by this migration.

revoke delete on public.inspections, public.inspection_items from authenticated;
drop policy if exists inspections_delete on public.inspections;
drop policy if exists items_delete on public.inspection_items;
alter table public.inspections add column if not exists purged_at timestamptz;
alter table public.inspections add column if not exists purged_by uuid references auth.users(id) on delete set null;

-- ---------------------------------------------------------------------
-- 1. reports
-- ---------------------------------------------------------------------
-- on top of the select policy of 015: a report deleted for good is there for the org admins only
drop policy if exists inspections_not_purged on public.inspections;
create policy inspections_not_purged on public.inspections as restrictive for select to authenticated
  using (purged_at is null or public.is_org_admin());

create or replace function public.inspection_bin() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.purged_at := null; new.purged_by := null;
    if new.deleted_at is not null then new.deleted_at := now(); end if;
    return new;
  end if;
  new.purged_at := old.purged_at; new.purged_by := old.purged_by;
  if new.deleted_at is not null and old.deleted_at is null then
    if old.signed_at is not null then raise exception 'a signed report cannot go to the bin: issue a revision' using errcode = '42501'; end if;
    new.deleted_at := now();                             -- the 30 days in the bin count from the server's clock
  elsif new.deleted_at is not null then
    new.deleted_at := old.deleted_at;
  end if;
  return new;
end $$;
drop trigger if exists ab_inspection_bin on public.inspections;
create trigger ab_inspection_bin before insert or update on public.inspections for each row execute function public.inspection_bin();

-- 'ok' | 'signed' | 'gone'
create or replace function public.purge_inspection(p_id text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare d inspections;
begin
  select * into d from inspections where id = p_id for update;
  if not found or d.purged_at is not null then return 'gone'; end if;
  if not public.is_inspection_owner(p_id) then raise exception 'not your report' using errcode = '42501'; end if;
  if d.signed_at is not null or exists (select 1 from inspection_signatures where inspection_id = p_id and voided_at is null) then return 'signed'; end if;
  update inspections set deleted_at = coalesce(deleted_at, now()), purged_at = now(), purged_by = auth.uid() where id = p_id;
  return 'ok';
end $$;
grant execute on function public.purge_inspection(text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. checks
-- ---------------------------------------------------------------------
create table if not exists public.inspection_items_deleted (
  id            bigint generated always as identity primary key,
  item_id       text not null,
  inspection_id text not null references public.inspections(id) on delete cascade,
  project_id    text not null references public.projects(id) on delete cascade,
  item          jsonb not null,
  deleted_by    uuid references auth.users(id) on delete set null,
  deleted_at    timestamptz not null default now()
);
create index if not exists inspection_items_deleted_insp on public.inspection_items_deleted(inspection_id);
alter table public.inspection_items_deleted enable row level security;
revoke all on public.inspection_items_deleted from public, anon, authenticated;
grant select on public.inspection_items_deleted to authenticated;
drop policy if exists items_deleted_select on public.inspection_items_deleted;
create policy items_deleted_select on public.inspection_items_deleted for select to authenticated
  using (public.can_manage_project(project_id) or public.is_inspection_owner(inspection_id));

-- → the ids that were NOT removed (signed report, or a defect that was handed over, fixed, rechecked or carried)
create or replace function public.remove_items(p_ids text[]) returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare it inspection_items; kept text[] := '{}';
begin
  -- one report at a time in the same order as signing: a report being signed cannot lose a check in the meantime
  perform 1 from inspections where id in (select inspection_id from inspection_items where id = any(p_ids)) order by id for update;
  for it in select * from inspection_items where id = any(p_ids) for update loop
    if not public.is_inspection_owner(it.inspection_id) then raise exception 'not your report' using errcode = '42501'; end if;
    if exists (select 1 from inspections where id = it.inspection_id and signed_at is not null)
       or coalesce(it.status, 'open') <> 'open' or it.carried_from is not null then
      kept := kept || it.id;
    else
      insert into inspection_items_deleted(item_id, inspection_id, project_id, item, deleted_by)
      values (it.id, it.inspection_id, it.project_id, to_jsonb(it), auth.uid());
      delete from inspection_items where id = it.id;
    end if;
  end loop;
  return kept;
end $$;
grant execute on function public.remove_items(text[]) to authenticated;

-- 010 + photos and severity: a photo taken out of a check leaves a trace
create or replace function public.log_item_edits() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare f text; ov text; nv text; last_ev record;
begin
  foreach f in array array['chk','loc','res','note','cat','ref','severity','before','after'] loop
    execute format('select ($1).%I::text, ($2).%I::text', f, f) into ov, nv using old, new;
    if ov is distinct from nv then
      -- photos added by a fix or a recheck are in that event already
      if f = 'after' and new.after @> old.after and new.status is distinct from old.status then continue; end if;
      select id, from_value into last_ev from item_events
        where item_id = new.id and kind = 'edited' and note = f
          and actor is not distinct from auth.uid()
          and created_at > now() - interval '15 minutes'
        order by created_at desc limit 1;
      if found and f not in ('before','after') then
        if last_ev.from_value is not distinct from nv then
          delete from item_events where id = last_ev.id;
        else
          update item_events set to_value = nv where id = last_ev.id;
        end if;
      else
        insert into item_events(item_id, inspection_id, project_id, kind, from_value, to_value, note)
        values (new.id, new.inspection_id, new.project_id, 'edited', ov, nv, f);
      end if;
    end if;
  end loop;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 3. photos: write once
-- ---------------------------------------------------------------------
drop policy if exists photos_update on storage.objects;
drop policy if exists photos_delete on storage.objects;

-- ---------------------------------------------------------------------
-- 4. chat
-- ---------------------------------------------------------------------
create table if not exists public.message_edits (
  id         bigint generated always as identity primary key,
  message_id bigint not null references public.messages(id) on delete cascade,
  body       text not null,                             -- the text before this change
  what       text not null check (what in ('edited','deleted')),
  actor      uuid references auth.users(id) on delete set null,
  at         timestamptz not null default now()
);
create index if not exists message_edits_message on public.message_edits(message_id);
alter table public.message_edits enable row level security;
revoke all on public.message_edits from public, anon, authenticated;
grant select on public.message_edits to authenticated;
drop policy if exists message_edits_select on public.message_edits;
create policy message_edits_select on public.message_edits for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and (m.author = auth.uid() or public.can_manage_project(m.project_id))));

create or replace function public.message_write() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.created_at := now(); new.edited_at := null; new.deleted_at := null; end if;
    return new;
  end if;
  new.edited_at := old.edited_at;
  if old.deleted_at is not null then
    new.deleted_at := old.deleted_at; new.body := old.body;                 -- a deleted message stays as it was
  elsif new.deleted_at is not null then
    new.deleted_at := now();
    insert into message_edits(message_id, body, what, actor) values (old.id, old.body, 'deleted', auth.uid());
  elsif new.body is distinct from old.body then
    new.edited_at := now();
    insert into message_edits(message_id, body, what, actor) values (old.id, old.body, 'edited', auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists messages_write on public.messages;
create trigger messages_write before insert or update on public.messages for each row execute function public.message_write();

-- ---------------------------------------------------------------------
-- 5. how long records are kept (default 10 years after handover; the company may change it)
-- ---------------------------------------------------------------------
alter table public.projects add column if not exists handover_date date;
alter table public.company  add column if not exists retention_years int not null default 10 check (retention_years between 1 and 100);
grant select (retention_years), update (retention_years) on public.company to authenticated;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 38 $$;
select public.harden_functions();
