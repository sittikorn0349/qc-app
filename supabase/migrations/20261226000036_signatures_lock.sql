-- 036 · Phase 0 security (P0-06, P0-08): signatures are made by the server and a signed report is locked.
-- NOT run on the live database until the owner approves. qc_schema() → 36. Safe to run again. Needs 035.
--
--   · inspection_signatures: one live row per report and box; who, when (server clock and device clock), licence, and a
--     fingerprint (sha-256) of the content that was signed. The app cannot write it and cannot put a signature image in inspections.sign.
--   · sign_report(): the inspector's box only by an inspector signed in as themselves, licence not expired (decision 8-2, 8-16);
--     'stale' when the report changed since the person read it.
--   · after the inspector signs, the content of the report is closed. Assigning, fixing, rechecking and the other signatures go on.
--     A change of content is a new revision.
--   · contractor not there / refusing is recorded with a reason (and a witness), so it no longer keeps a report open.
--   · a remote signature link is tied to the content it was made for, shows what the server has, and dies when that changes.

-- ---------------------------------------------------------------------
-- 1. licence of the person (number + expiry, confirmed by a PM; not checked with the engineers' council)
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists license_no           text not null default '',
  add column if not exists license_type         text not null default '',
  add column if not exists license_expires      date,
  add column if not exists license_confirmed_by uuid references auth.users(id) on delete set null,
  add column if not exists license_confirmed_at timestamptz;
grant select (license_no, license_type, license_expires, license_confirmed_by, license_confirmed_at) on public.profiles to authenticated;
grant update (license_no, license_type, license_expires) on public.profiles to authenticated;

create or replace function public.guard_license() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (new.license_no, new.license_type, new.license_expires) is distinct from (old.license_no, old.license_type, old.license_expires) then
    if auth.uid() is not null and auth.uid() <> new.id then raise exception 'only the person can change their licence' using errcode = '42501'; end if;
    new.license_confirmed_by := null; new.license_confirmed_at := null;      -- a changed licence has to be confirmed again
  end if;
  return new;
end $$;
drop trigger if exists profiles_license on public.profiles;
create trigger profiles_license before update on public.profiles for each row execute function public.guard_license();

create or replace function public.confirm_license(p text, u uuid, ok boolean default true) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.has_perm(p, 'mem_manage') or not exists (select 1 from project_members where project_id = p and user_id = u) then
    raise exception 'only the PM of the project confirms a licence' using errcode = '42501';
  end if;
  if u = auth.uid() then raise exception 'somebody else has to confirm your licence' using errcode = '42501'; end if;
  if ok and not exists (select 1 from profiles where id = u and license_no <> '' and license_expires is not null) then
    raise exception 'licence number and expiry date are needed first';
  end if;
  update profiles set license_confirmed_by = case when ok then auth.uid() end, license_confirmed_at = case when ok then now() end where id = u;
  insert into role_audit(project_id, action, target, detail) values (p, case when ok then 'license_confirmed' else 'license_rejected' end, u::text, '{}');
  return ok;
end $$;
grant execute on function public.confirm_license(text, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 2. reports: when they were signed, and the server's clock
-- ---------------------------------------------------------------------
alter table public.inspections add column if not exists signed_at timestamptz;
alter table public.inspections add column if not exists device_created_at timestamptz;

create table if not exists public.inspection_signatures (
  id               bigint generated always as identity primary key,
  inspection_id    text not null references public.inspections(id) on delete cascade,
  role             text not null check (role in ('inspector','supervisor','contractor')),
  mode             text not null check (mode in ('self','link','foreman','absent','refused','legacy')),
  signer_id        uuid references auth.users(id) on delete set null,   -- the account that signed for itself; null = signed on someone's device or by link
  recorded_by      uuid references auth.users(id) on delete set null,   -- the account that sent it
  signer_name_snap text not null default '',
  license_no_snap  text not null default '',
  license_ok       boolean,                                             -- the licence was confirmed by a PM and valid on that day
  fields           jsonb not null default '{}'::jsonb,                  -- position, licence type … as shown on the paper
  sig_img          text,
  reason           text not null default '',
  witness_name     text not null default '',
  witness_sig      text,
  device_at        timestamptz,
  server_at        timestamptz default now(),                           -- null only for rows taken over from before 036
  rev              int not null default 0,
  content_sha256   text not null,
  voided_at        timestamptz,
  void_reason      text not null default ''
);
create unique index if not exists inspection_signatures_live on public.inspection_signatures(inspection_id, role) where voided_at is null;
alter table public.inspection_signatures enable row level security;
revoke all on public.inspection_signatures from public, anon, authenticated;
grant select on public.inspection_signatures to authenticated;
drop policy if exists inspection_signatures_select on public.inspection_signatures;
create policy inspection_signatures_select on public.inspection_signatures for select to authenticated
  using (exists (select 1 from public.inspections i where i.id = inspection_id));      -- whoever may open the report

-- what a signature covers. Left out on purpose: what goes on after signing (assignee, due date, fix photos, recheck, severity,
-- the mark that a newer revision exists), folders and the bin.
create or replace function public.report_content(i public.inspections) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('docno', i.docno, 'date', i.insp_date, 'site', i.site, 'work', i.work, 'weather', i.weather,
    'meta', coalesce(i.meta, '{}'::jsonb) - 'revBy' - 'revByNo', 'summary', i.summary, 'remarks', i.remarks,
    'ms', i.extra -> 'ms', 'cf', i.extra -> 'cf', 'plan', i.extra -> 'plan') $$;
create or replace function public.item_content(t public.inspection_items) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_array(t.id, t.ord, t.loc, t.chk, t.res, t.note, t.cat, t.ref, to_jsonb(t.before)) $$;

create or replace function public.inspection_sha(insp text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select encode(sha256(convert_to(public.report_content(i)::text || coalesce((
           select jsonb_agg(public.item_content(t) order by t.ord, t.id) from inspection_items t where t.inspection_id = i.id), '[]'::jsonb)::text, 'UTF8')), 'hex')
    from inspections i where i.id = insp $$;

-- the app asks for the fingerprint, reads the report, shows it, and sends the fingerprint back with the signature
create or replace function public.report_sha(p_insp text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from inspections where id = p_insp and public.can_see_project(project_id)) then
    raise exception 'inspection not found';
  end if;
  return public.inspection_sha(p_insp);
end $$;
grant execute on function public.report_sha(text) to authenticated;

-- ---------------------------------------------------------------------
-- 3. direct writes: no signature images, no content after signing
-- ---------------------------------------------------------------------
create or replace function public.inspection_direct_write() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare k text; was text; img text;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.device_created_at := new.created_at; new.created_at := now(); new.created_by := auth.uid(); new.signed_at := null;
  else
    new.created_at := old.created_at; new.device_created_at := old.device_created_at; new.created_by := old.created_by; new.signed_at := old.signed_at;
    if old.signed_at is not null and public.report_content(new) is distinct from public.report_content(old) then
      raise exception 'the report is signed: issue a revision to change it' using errcode = '42501';
    end if;
  end if;
  foreach k in array array['inspector','supervisor','contractor'] loop
    img := coalesce(new.sign -> k ->> 'img', '');
    was := case when tg_op = 'UPDATE' then coalesce(old.sign -> k ->> 'img', '') else '' end;
    if img <> '' and img <> was then raise exception 'signatures are made with sign_report()' using errcode = '42501'; end if;
    -- an image from before 036 stays where it was
    if was <> '' and img = '' then new.sign := jsonb_set(new.sign, array[k], coalesce(new.sign -> k, '{}'::jsonb) || jsonb_build_object('img', was)); end if;
  end loop;
  img := coalesce(new.sign #>> '{ctr_none,wit,img}', '');
  if img <> '' and (tg_op = 'INSERT' or img is distinct from old.sign #>> '{ctr_none,wit,img}') then
    raise exception 'signatures are made with sign_report()' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists aa_inspection_direct_write on public.inspections;
create trigger aa_inspection_direct_write before insert or update on public.inspections
  for each row execute function public.inspection_direct_write();

-- items of a signed report: named to run after aa_item_direct_write
create or replace function public.item_signed_lock() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return coalesce(new, old); end if;
  if exists (select 1 from inspections where id = coalesce(new.inspection_id, old.inspection_id) and signed_at is not null)
     and (tg_op <> 'UPDATE' or public.item_content(new) is distinct from public.item_content(old) or new.after is distinct from old.after) then
    raise exception 'the report is signed: issue a revision to change it' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists ab_item_signed_lock on public.inspection_items;
create trigger ab_item_signed_lock before insert or update or delete on public.inspection_items
  for each row execute function public.item_signed_lock();

-- a change of content before the inspector signed: what others signed earlier no longer counts, and open links die
create or replace function public.content_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare d text; s text;
begin
  if tg_table_name = 'inspections' then d := new.id; else d := coalesce(new.inspection_id, old.inspection_id); end if;
  if not exists (select 1 from inspection_signatures where inspection_id = d and voided_at is null)
     and not exists (select 1 from sign_requests where doc_id = d and revoked_at is null and signed_at is null) then return null; end if;
  s := public.inspection_sha(d);
  update inspection_signatures set voided_at = now(), void_reason = 'the report was changed after signing'
   where inspection_id = d and voided_at is null and content_sha256 <> s;
  update sign_requests set revoked_at = now() where doc_id = d and revoked_at is null and signed_at is null and content_sha256 is distinct from s;
  return null;
end $$;

-- a new revision, or the bin: links to the old report stop working
create or replace function public.report_links_off() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(new.meta ->> 'revOf', '') <> '' then
      update sign_requests s set revoked_at = now() from inspections o
       where o.id = new.meta ->> 'revOf' and o.project_id = new.project_id and s.doc_id = o.id and s.revoked_at is null and s.signed_at is null;
    end if;
  elsif new.deleted_at is not null and old.deleted_at is null then
    update sign_requests set revoked_at = now() where doc_id = new.id and revoked_at is null and signed_at is null;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- 4. remote signature links
-- ---------------------------------------------------------------------
alter table public.sign_requests add column if not exists rev int;
alter table public.sign_requests add column if not exists content_sha256 text;

-- existing reports: signatures already on them become rows of their own; a report the inspector signed is locked from now on
do $$
begin
  if exists (select 1 from inspection_signatures where mode = 'legacy') or exists (select 1 from pg_trigger where tgname = 'inspections_content_changed') then return; end if;
  insert into inspection_signatures(inspection_id, role, mode, recorded_by, signer_name_snap, license_no_snap, fields, sig_img, server_at, rev, content_sha256)
  select i.id, k, 'legacy', i.owner_id, coalesce(i.sign -> k ->> 'name', ''), coalesce(i.sign -> k ->> 'lic', ''), (i.sign -> k) - 'img', i.sign -> k ->> 'img', null,
         i.rev, public.inspection_sha(i.id)
    from inspections i cross join unnest(array['inspector','supervisor','contractor']) k
   where coalesce(i.sign -> k ->> 'img', '') <> '';
  -- signed through a link and not yet collected by the owner's device
  insert into inspection_signatures(inspection_id, role, mode, signer_name_snap, sig_img, server_at, rev, content_sha256)
  select distinct on (s.doc_id, s.signer_role) s.doc_id, s.signer_role, 'legacy', coalesce(s.signer_name, ''), s.sig_img, s.signed_at, i.rev, public.inspection_sha(i.id)
    from sign_requests s join inspections i on i.id = s.doc_id
   where s.signed_at is not null and s.applied_at is null and s.revoked_at is null and s.sig_img is not null
     and not exists (select 1 from inspection_signatures x where x.inspection_id = s.doc_id and x.role = s.signer_role)
   order by s.doc_id, s.signer_role, s.signed_at;
  alter table inspections disable trigger user;
  update inspections i set signed_at = i.updated_at
   where i.signed_at is null and exists (select 1 from inspection_signatures s where s.inspection_id = i.id and s.role = 'inspector');
  alter table inspections enable trigger user;
  -- open links showed a summary written by the sender: they have to be sent again
  update sign_requests set revoked_at = now() where signed_at is null and revoked_at is null;
end $$;

drop trigger if exists inspections_content_changed on public.inspections;
create trigger inspections_content_changed after update on public.inspections
  for each row when (public.report_content(old) is distinct from public.report_content(new)) execute function public.content_changed();
drop trigger if exists inspection_items_content_changed on public.inspection_items;
create trigger inspection_items_content_changed after insert or update or delete on public.inspection_items
  for each row execute function public.content_changed();
drop trigger if exists inspections_links_off on public.inspections;
create trigger inspections_links_off after insert or update of deleted_at on public.inspections
  for each row execute function public.report_links_off();

create unique index if not exists sign_requests_one_active on public.sign_requests(doc_id, signer_role) where revoked_at is null and signed_at is null;

create or replace function public.sign_summary(insp text, box text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with t as (select * from inspection_items where inspection_id = insp and (btrim(chk) <> '' or btrim(loc) <> '' or btrim(note) <> '' or res <> '')),
  f as (select loc, chk, note, res from t where res in ('fix','bad') order by ord, id limit 15)
  select jsonb_build_object('docno', i.docno, 'date', coalesce(i.insp_date::text, ''), 'project', p.name, 'work', i.work, 'site', i.site,
           'role', case box when 'inspector' then 'ผู้ตรวจ' when 'supervisor' then 'ผู้ควบคุมงาน' else 'ผู้รับเหมา' end,
           'n', (select count(*) from t), 'ok', (select count(*) from t where res = 'ok'),
           'fix', (select count(*) from t where res = 'fix'), 'bad', (select count(*) from t where res = 'bad'),
           'failed', coalesce((select jsonb_agg(jsonb_build_array(left(loc, 140), left(chk, 140), left(note, 140), res)) from f), '[]'::jsonb))
    from inspections i join projects p on p.id = i.project_id where i.id = insp $$;

create or replace function public.guard_sign_request() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare d inspections;
begin
  select * into d from inspections where id = new.doc_id for update;
  if not found or d.deleted_at is not null then raise exception 'inspection not found'; end if;
  if exists (select 1 from inspection_signatures where inspection_id = d.id and role = new.signer_role and voided_at is null and mode not in ('absent','refused')) then
    raise exception 'this box is already signed';
  end if;
  update sign_requests set revoked_at = now() where doc_id = d.id and signer_role = new.signer_role and revoked_at is null and signed_at is null;
  new.project_id := d.project_id; new.rev := d.rev; new.content_sha256 := public.inspection_sha(d.id);
  new.summary := public.sign_summary(d.id, new.signer_role);            -- what the server has, not what the sender says
  new.created_at := now(); new.applied_at := null; new.revoked_at := null;
  new.expires_at := least(coalesce(new.expires_at, now() + interval '7 days'), now() + interval '30 days');
  return new;
end $$;
drop trigger if exists sign_requests_guard on public.sign_requests;
create trigger sign_requests_guard before insert on public.sign_requests for each row execute function public.guard_sign_request();

-- the signature image is not handed to the sender; a revoked link stays revoked
revoke select, update on public.sign_requests from authenticated;
grant select (token, project_id, doc_id, signer_role, signer_hint, summary, created_by, created_at, expires_at, signed_at, signer_name, applied_at, revoked_at, rev, content_sha256)
  on public.sign_requests to authenticated;
create or replace function public.revoke_sign_request(p_token text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update sign_requests s set revoked_at = now()
   where s.token = p_token and s.signed_at is null and s.revoked_at is null and public.is_inspection_owner(s.doc_id);
  return found;
end $$;
grant execute on function public.revoke_sign_request(text) to authenticated;

create or replace function public.submit_signature(t text, name text, img text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare s sign_requests; d inspections; h text; nm text := btrim(coalesce(name, ''));
begin
  if nm = '' or length(nm) > 120 then raise exception 'name required'; end if;
  if img is null or img not like 'data:image/png;base64,%' or length(img) > 300000 then raise exception 'signature image not accepted'; end if;
  select * into s from sign_requests where token = t;
  if not found then raise exception 'link not valid'; end if;
  select * into d from inspections where id = s.doc_id for update;                -- report first, then the link: same order as everywhere
  select * into s from sign_requests where token = t for update;
  if s.signed_at is not null or s.revoked_at is not null or s.expires_at <= now() or d.deleted_at is not null then raise exception 'link not valid'; end if;
  h := public.inspection_sha(d.id);
  if s.content_sha256 is distinct from h then raise exception 'link not valid: the report was changed, ask for a new link'; end if;
  update inspection_signatures set voided_at = now(), void_reason = 'signed later'
   where inspection_id = d.id and role = s.signer_role and voided_at is null and mode in ('absent','refused');
  if exists (select 1 from inspection_signatures where inspection_id = d.id and role = s.signer_role and voided_at is null) then
    raise exception 'link not valid: already signed';
  end if;
  insert into inspection_signatures(inspection_id, role, mode, signer_name_snap, sig_img, rev, content_sha256)
  values (d.id, s.signer_role, 'link', nm, img, d.rev, h);
  update sign_requests set signed_at = now(), signer_name = nm where token = t;
  update inspections set updated_at = now() where id = d.id;                      -- so the owner's app fetches it
  return true;
end $$;

-- ---------------------------------------------------------------------
-- 5. signing
-- ---------------------------------------------------------------------
-- returns 'ok' | 'stale' (the report on the server is not what was read) | 'already' | 'gone'
create or replace function public.sign_report(p_insp text, p_role text, p_sha text, p_img text default null, p_name text default '',
  p_fields jsonb default '{}', p_device_at timestamptz default null, p_mode text default 'self', p_reason text default '',
  p_witness_name text default '', p_witness_sig text default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare d inspections; me uuid := auth.uid(); pr profiles; h text; nm text := btrim(coalesce(p_name, '')); lic text; n int; open_n int; live inspection_signatures;
begin
  if p_role not in ('inspector','supervisor','contractor') then raise exception 'unknown box %', p_role; end if;
  if p_mode not in ('self','foreman','absent','refused') then raise exception 'unknown mode %', p_mode; end if;
  select * into d from inspections where id = p_insp for update;
  if not found or d.deleted_at is not null then return 'gone'; end if;
  if not public.is_inspection_owner(p_insp) then raise exception 'only the owner of the report collects signatures' using errcode = '42501'; end if;
  select * into live from inspection_signatures where inspection_id = p_insp and role = p_role and voided_at is null;
  if live.id is not null and live.mode not in ('absent','refused') then return 'already'; end if;
  h := public.inspection_sha(p_insp);
  if h is distinct from p_sha then return 'stale'; end if;

  if p_mode in ('self','foreman') then
    if p_img is null or p_img not like 'data:image/png;base64,%' or length(p_img) > 300000 then raise exception 'signature image not accepted'; end if;
  else
    if p_role <> 'contractor' then raise exception 'only the contractor can be absent or refuse'; end if;
    if p_mode = 'refused' and (btrim(coalesce(p_reason, '')) = '' or btrim(coalesce(p_witness_name, '')) = '') then
      raise exception 'a refusal needs a reason and a witness' using errcode = '22023';
    end if;
    if p_witness_sig is not null and (p_witness_sig not like 'data:image/png;base64,%' or length(p_witness_sig) > 300000) then raise exception 'signature image not accepted'; end if;
    p_img := null;
  end if;

  lic := btrim(coalesce(p_fields ->> 'lic', ''));
  if p_role = 'inspector' then
    if p_mode <> 'self' or not public.is_inspector(d.project_id) then raise exception 'only an inspector signs as inspector' using errcode = '42501'; end if;
    select * into pr from profiles where id = me;
    if pr.license_expires is not null and pr.license_expires < (now() at time zone 'Asia/Bangkok')::date then
      raise exception 'your licence expired on %', pr.license_expires using errcode = '42501';
    end if;
    nm := coalesce(nullif(btrim(pr.display_name), ''), pr.email, nm);              -- the account's name, not a typed one
    lic := pr.license_no;                                                          -- and its licence; what was typed stays in fields
    select count(*), count(*) filter (where res = '') into n, open_n from inspection_items
     where inspection_id = p_insp and (btrim(chk) <> '' or btrim(loc) <> '' or btrim(note) <> '' or res <> '');
    if n = 0 or open_n > 0 then raise exception 'every check needs a result before signing' using errcode = '22023'; end if;
  elsif p_mode in ('self','foreman') and nm = '' then
    raise exception 'name required' using errcode = '22023';
  end if;

  update inspection_signatures set voided_at = now(), void_reason = 'signed later' where id = live.id;
  insert into inspection_signatures(inspection_id, role, mode, signer_id, recorded_by, signer_name_snap, license_no_snap, license_ok, fields, sig_img,
                                    reason, witness_name, witness_sig, device_at, rev, content_sha256)
  values (p_insp, p_role, p_mode, case when p_role = 'inspector' then me end, me, nm, lic,
          case when p_role = 'inspector' then pr.license_confirmed_at is not null and pr.license_no <> '' and pr.license_expires is not null end,
          coalesce(p_fields, '{}') - 'img', p_img, btrim(coalesce(p_reason, '')), btrim(coalesce(p_witness_name, '')),
          case when p_mode in ('absent','refused') then p_witness_sig end, p_device_at, d.rev, h);
  update sign_requests set revoked_at = now() where doc_id = p_insp and signer_role = p_role and revoked_at is null and signed_at is null;
  update inspections set signed_at = case when p_role = 'inspector' then now() else signed_at end where id = p_insp;     -- also tells other devices
  return 'ok';
end $$;
grant execute on function public.sign_report(text, text, text, text, text, jsonb, timestamptz, text, text, text, text) to authenticated;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 36 $$;
select public.harden_functions();
