-- 017 · invite links / QR and signing without an account (consolidated fix list, item 22) — approved 7 Dec 2569.
--
-- (1) project_invites: a link (shown as a QR) that joins whoever opens it, after sign-in, to one project with a fixed
--     base role (never pm). PM / mem_manage creates any; a member of a contractor firm may invite their own crew only
--     (role headman, same firm) — no need to go through the PM. Expires (default 14 days), limited uses, revocable.
--     invite_info(token) is readable without signing in and shows only what the invite page needs.
-- (2) sign_requests: a one-time link that lets one person sign one report (as supervisor or contractor) without an
--     account. The signer sees only a summary of that report and can only add a signature; the report's owner applies
--     it to the report (their app picks up signed requests). Expires (default 7 days); one signature per link.
-- (3) qc_schema() → 17. Additive only.

create table if not exists public.project_invites (
  token        text primary key default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  project_id   text not null references public.projects(id) on delete cascade,
  base_role    text not null check (base_role in ('foreman', 'headman', 'viewer')),
  contractor_id text references public.contractors(id) on delete cascade,
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '14 days',
  max_uses     int not null default 50 check (max_uses between 1 and 500),
  uses         int not null default 0,
  revoked_at   timestamptz
);
alter table public.project_invites enable row level security;
drop policy if exists invites_select on public.project_invites;
create policy invites_select on public.project_invites for select to authenticated
  using (created_by = auth.uid() or public.has_perm(project_id, 'mem_manage'));
drop policy if exists invites_revoke on public.project_invites;
create policy invites_revoke on public.project_invites for update to authenticated
  using (created_by = auth.uid() or public.has_perm(project_id, 'mem_manage'))
  with check (created_by = auth.uid() or public.has_perm(project_id, 'mem_manage'));
grant select, update (revoked_at) on public.project_invites to authenticated;

create or replace function public.create_invite(p text, role text, days int default 14, firm text default null, uses int default 50)
returns text language plpgsql security definer set search_path = public as $$
declare t text; mine text := public.my_contractor(p);
begin
  if public.has_perm(p, 'mem_manage') then
    if role not in ('foreman', 'headman', 'viewer') then raise exception 'role not allowed'; end if;
    if firm is not null and not exists (select 1 from contractors where id = firm and project_id = p) then raise exception 'unknown firm'; end if;
  elsif mine is not null and public.can_see_project(p) then
    role := 'headman'; firm := mine;                      -- a contractor invites their own crew, into their own firm only
  else
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into project_invites(project_id, base_role, contractor_id, expires_at, max_uses)
  values (p, role, firm, now() + make_interval(days => least(greatest(coalesce(days, 14), 1), 60)), least(greatest(coalesce(uses, 50), 1), 500))
  returning token into t;
  return t;
end $$;

create or replace function public.invite_info(t text)
returns table (project text, company text, role text, firm text, invited_by text, valid boolean)
language sql stable security definer set search_path = public as $$
  select pr.name, (select name from company where id = 1), i.base_role, ct.name,
         coalesce(nullif(pf.display_name, ''), 'ผู้ดูแลโครงการ'),
         i.revoked_at is null and i.expires_at > now() and i.uses < i.max_uses
  from project_invites i join projects pr on pr.id = i.project_id
  left join contractors ct on ct.id = i.contractor_id left join profiles pf on pf.id = i.created_by
  where i.token = t $$;

create or replace function public.accept_invite(t text) returns text
language plpgsql security definer set search_path = public as $$
declare i record;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into i from project_invites where token = t for update;
  if not found or i.revoked_at is not null or i.expires_at <= now() or i.uses >= i.max_uses then raise exception 'invite not valid'; end if;
  update profiles set joined = true where id = auth.uid();
  if exists (select 1 from project_members where project_id = i.project_id and user_id = auth.uid()) then return i.project_id; end if;
  insert into project_members(project_id, user_id, role, added_by, contractor_id) values (i.project_id, auth.uid(), i.base_role, i.created_by, i.contractor_id);
  update project_invites set uses = uses + 1 where token = t;
  return i.project_id;
end $$;

create table if not exists public.sign_requests (
  token       text primary key default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  project_id  text not null references public.projects(id) on delete cascade,
  doc_id      text not null references public.inspections(id) on delete cascade,
  signer_role text not null check (signer_role in ('supervisor', 'contractor')),
  signer_hint text not null default '',
  summary     jsonb not null default '{}',
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  signed_at   timestamptz,
  signer_name text,
  sig_img     text,
  applied_at  timestamptz,
  revoked_at  timestamptz
);
alter table public.sign_requests enable row level security;
drop policy if exists signreq_owner on public.sign_requests;
create policy signreq_owner on public.sign_requests for select to authenticated
  using (created_by = auth.uid() or public.is_inspection_owner(doc_id));
drop policy if exists signreq_insert on public.sign_requests;
create policy signreq_insert on public.sign_requests for insert to authenticated
  with check (created_by = auth.uid() and public.is_inspection_owner(doc_id) and signed_at is null and sig_img is null);
drop policy if exists signreq_update on public.sign_requests;
create policy signreq_update on public.sign_requests for update to authenticated
  using (public.is_inspection_owner(doc_id)) with check (public.is_inspection_owner(doc_id));
grant select, insert on public.sign_requests to authenticated;
grant update (applied_at, revoked_at) on public.sign_requests to authenticated;

create or replace function public.sign_request_info(t text)
returns table (summary jsonb, signer_role text, signer_hint text, project text, valid boolean, signed boolean)
language sql stable security definer set search_path = public as $$
  select s.summary, s.signer_role, s.signer_hint, pr.name,
         s.revoked_at is null and s.expires_at > now() and s.signed_at is null, s.signed_at is not null
  from sign_requests s join projects pr on pr.id = s.project_id where s.token = t $$;

create or replace function public.submit_signature(t text, name text, img text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  name := btrim(coalesce(name, ''));
  if name = '' or length(name) > 120 then raise exception 'name required'; end if;
  if img is null or img not like 'data:image/png;base64,%' or length(img) > 300000 then raise exception 'signature image not accepted'; end if;
  update sign_requests set signed_at = now(), signer_name = name, sig_img = img
   where token = t and signed_at is null and revoked_at is null and expires_at > now();
  if not found then raise exception 'link not valid'; end if;
  return true;
end $$;

revoke execute on function public.create_invite(text, text, int, text, int), public.accept_invite(text) from public, anon;
grant execute on function public.create_invite(text, text, int, text, int), public.accept_invite(text) to authenticated;
grant execute on function public.invite_info(text), public.sign_request_info(text), public.submit_signature(text, text, text) to anon, authenticated;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 17 $$;
grant execute on function public.qc_schema() to anon, authenticated;
