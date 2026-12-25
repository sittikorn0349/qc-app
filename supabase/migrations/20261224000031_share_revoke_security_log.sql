-- 031 · Security review (2026-12-07): share links that can really be revoked, a security log, and
-- a secret on the line-notify "flush" call. qc_schema() → 31. Safe to run again.
--
-- 1. HIGH — share_links.revoked_at existed but nothing ever checked or set it: a signed URL, once
--    handed out, stayed usable until its own expiry. What kills a signed URL is removing the file.
--    Supabase refuses SQL deletes on storage tables (and they would orphan the file), so the app
--    removes the file through the Storage API first, and revoke_share_link() then records it. The
--    function refuses while the file is still there: a link is never shown as revoked but alive.
-- 2. Forensics — security_events: append-only log of links created / revoked (org admins read it).
-- 3. MEDIUM — kick_line_notify() sends the x-cron-secret header the Edge Function now requires.

-- ---------------------------------------------------------------------
-- 1. security log
-- ---------------------------------------------------------------------
create table if not exists public.security_events (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  kind   text not null,
  actor  uuid references auth.users(id) on delete set null,
  detail jsonb not null default '{}'::jsonb
);
alter table public.security_events enable row level security;
drop policy if exists security_events_select on public.security_events;
create policy security_events_select on public.security_events for select to authenticated
  using (public.is_org_admin());
-- rows are written only by the security definer functions below
revoke all on public.security_events from public, anon, authenticated;
grant select on public.security_events to authenticated;

create or replace function public.log_share_link_created() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.security_events(kind, actor, detail)
  values ('share_created', auth.uid(), jsonb_build_object(
    'share_id', new.id, 'project_id', new.project_id, 'doc_id', new.doc_id, 'expires_at', new.expires_at));
  return new;
end $$;
revoke execute on function public.log_share_link_created() from public, anon, authenticated;
drop trigger if exists share_links_log_insert on public.share_links;
create trigger share_links_log_insert after insert on public.share_links
  for each row execute function public.log_share_link_created();

-- ---------------------------------------------------------------------
-- 2. share links: a row may only point at a file in its owner's folder, and is changed only by
--    revoke_share_link() (the app never updates these rows itself)
-- ---------------------------------------------------------------------
drop policy if exists share_links_own on public.share_links;
create policy share_links_own on public.share_links for all to authenticated
  using (owner_id = auth.uid() or (project_id is not null and public.can_manage_project(project_id)))
  with check (owner_id = auth.uid() and split_part(path, '/', 1) = auth.uid()::text);
revoke update on public.share_links from authenticated;

-- who may remove a shared file: its owner (006: shares_select / shares_delete) and now also a manager
-- of the project it was shared from. The owner check stops a row that names someone else's file.
create or replace function public.can_manage_share(p_path text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from share_links s
    where s.path = p_path and split_part(s.path, '/', 1) = s.owner_id::text
      and s.project_id is not null and public.can_manage_project(s.project_id));
$$;
revoke execute on function public.can_manage_share(text) from public, anon;
grant execute on function public.can_manage_share(text) to authenticated;
drop policy if exists shares_manager_select on storage.objects;
create policy shares_manager_select on storage.objects for select to authenticated
  using (bucket_id = 'shares' and public.can_manage_share(name));
drop policy if exists shares_manager_delete on storage.objects;
create policy shares_manager_delete on storage.objects for delete to authenticated
  using (bucket_id = 'shares' and public.can_manage_share(name));

-- true = recorded now; false = it was already revoked
create or replace function public.revoke_share_link(p_id bigint) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.share_links;
begin
  select * into r from public.share_links where id = p_id for update;
  if auth.uid() is null or r.id is null
     or not (r.owner_id = auth.uid() or coalesce(public.can_manage_project(r.project_id), false)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if r.revoked_at is not null then return false; end if;
  if exists (select 1 from storage.objects where bucket_id = 'shares' and name = r.path) then
    raise exception 'the shared file is still there: remove it first' using errcode = '55000';
  end if;
  -- the file is gone, so every link of this owner to it is dead
  update public.share_links set revoked_at = now()
   where path = r.path and owner_id = r.owner_id and revoked_at is null;
  insert into public.security_events(kind, actor, detail)
  values ('share_revoked', auth.uid(), jsonb_build_object(
    'share_id', p_id, 'project_id', r.project_id, 'doc_id', r.doc_id, 'path', r.path));
  return true;
end $$;
revoke execute on function public.revoke_share_link(bigint) from public, anon;
grant execute on function public.revoke_share_link(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 3. line-notify: the "flush" path runs with "Verify JWT" off (LINE's webhook needs that), so it now
--    asks for an x-cron-secret header equal to its CRON_SECRET. This is the one caller.
--    Order on the live project, so notifications never stop:
--      a. run this migration (the function deployed now ignores the extra header)
--      b. insert into app_settings(key, value) values ('line_notify_cron_secret', '<random, 32+ characters>')
--           on conflict (key) do update set value = excluded.value;
--      c. Supabase → Edge Functions → Secrets: CRON_SECRET = the same string
--      d. deploy line-notify
--    If the two values differ, the function answers 401 and messages wait in the queue.
-- ---------------------------------------------------------------------
create or replace function public.kick_line_notify() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare u text; s text;
begin
  select value into u from app_settings where key = 'notify_url';
  if coalesce(u, '') = '' then return; end if;
  if not exists (select 1 from notifications where sent_at is null and tries < 5) then return; end if;
  select value into s from app_settings where key = 'line_notify_cron_secret';
  begin
    execute 'select net.http_post(url := $1, body := ''{}''::jsonb, headers := jsonb_build_object(''Content-Type'',''application/json'',''x-cron-secret'',$2))'
      using u, coalesce(s, '');
  exception when others then
    raise warning 'kick_line_notify: %', sqlerrm;
  end;
end $$;
revoke execute on function public.kick_line_notify() from public, anon, authenticated;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 31 $$;
grant execute on function public.qc_schema() to anon, authenticated;
