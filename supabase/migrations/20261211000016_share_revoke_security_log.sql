-- Security review (2026-12-07): fixes for 2 findings.
--
-- 1. HIGH — share_links.revoked_at existed but nothing in the app ever checked or set it: a
--    signed URL, once handed out, stayed usable until its own TTL even after the sharer
--    considered it "revoked". This migration adds a real revoke path: revoke_share_link()
--    marks the row revoked AND deletes the underlying storage.objects row for that path, which
--    makes Supabase Storage return 404 for that signed URL immediately (the storage API checks
--    object metadata on every request; deleting it invalidates every signed URL for that path
--    right away, regardless of the URL's own expiry). security definer so it can touch
--    storage.objects, which the client's authenticated role is not granted directly.
--
-- 2. Forensics — nothing recorded who created or revoked a share link. Added an append-only
--    security_events log (readable by org admins only) fed by a trigger on share_links insert
--    and by revoke_share_link() itself, so a breach investigation has something to look at.

create table if not exists public.security_events (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  kind   text not null,
  actor  uuid references auth.users(id),
  detail jsonb not null default '{}'::jsonb
);
alter table public.security_events enable row level security;
drop policy if exists security_events_select on public.security_events;
create policy security_events_select on public.security_events for select to authenticated
  using (public.is_org_admin());
-- no insert/update/delete policy for `authenticated`: rows are written only by security
-- definer functions below (table owner bypasses RLS), so a regular user can never edit the log.
grant select on public.security_events to authenticated;

create or replace function public.log_share_link_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.security_events(kind, actor, detail)
  values ('share_created', auth.uid(), jsonb_build_object(
    'share_id', new.id, 'project_id', new.project_id, 'doc_id', new.doc_id, 'expires_at', new.expires_at));
  return new;
end $$;
drop trigger if exists share_links_log_insert on public.share_links;
create trigger share_links_log_insert after insert on public.share_links
  for each row execute function public.log_share_link_created();

create or replace function public.revoke_share_link(p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_path text; v_project text; v_owner uuid;
begin
  select path, project_id, owner_id into v_path, v_project, v_owner
    from public.share_links where id = p_id and revoked_at is null;
  if v_path is null then return false; end if;   -- already revoked, or not found: nothing to do
  if not (v_owner = auth.uid() or (v_project is not null and public.can_manage_project(v_project))) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.share_links set revoked_at = now() where id = p_id;
  delete from storage.objects where bucket_id = 'shares' and name = v_path;
  insert into public.security_events(kind, actor, detail)
  values ('share_revoked', auth.uid(), jsonb_build_object('share_id', p_id, 'path', v_path));
  return true;
end $$;
grant execute on function public.revoke_share_link(bigint) to authenticated;

-- 3. MEDIUM — the line-notify Edge Function's "flush" path had no auth at all (it runs with
--    "Verify JWT" off, so LINE's own webhook calls can reach it). The function now requires an
--    `x-cron-secret` header matching its CRON_SECRET env var; this updates the one caller inside
--    the database (pg_cron → kick_line_notify → pg_net) to send that header, read from
--    app_settings so it can be set without another migration.
--    To finish wiring this up (two values that must match):
--      1. Supabase → Edge Functions → line-notify → Secrets: set CRON_SECRET to a long random string.
--      2. Run: update public.app_settings set value = '<the same string>' where key = 'line_notify_cron_secret';
--         (insert the row first if `app_settings` doesn't have one yet for this key.)
--    Until both are set, flush() will correctly refuse every call (including the legitimate cron
--    one) rather than silently stay open — check the Edge Function logs if notifications stop.
create or replace function public.kick_line_notify() returns void
language plpgsql security definer set search_path = public as $$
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
