-- 041 (W16): a seal for every signed report version. When a report is signed the app computes SHA-256 of its content
-- (stable JSON of header + items + signatures + photo hashes) and calls seal_report(). The server also stores its own
-- hash of the report as it holds it (report_digest), so a later change to the header OR to any item shows, whoever made
-- it. Signer names are read from inspection_signatures, never taken from the caller. Seals are insert-only; a
-- corrected version ("ออกฉบับแก้ไข") gets a new seal and the old one is marked superseded. Anyone holding the code
-- (QR on the PDF) can call verify_seal() without signing in and sees only: project name, work, date, signer, when it
-- was sealed, the hash, whether the report changed afterwards, and which code replaced it.
-- Needs 036 (inspection_signatures, inspection_sha): what is sealed is what the inspector signed, so assigning, fixing
-- and rechecking after signing do not make a seal invalid. Sealing the same version again returns the same code.
-- Additive only. qc_schema() → 41.
create table if not exists public.evidence_seals (
  code          text primary key,                 -- 12 chars, shown under the QR
  project_id    text not null references public.projects(id) on delete restrict,
  inspection_id text not null references public.inspections(id) on delete restrict,
  version       int  not null default 1,
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  content_hash  text not null,                    -- report_digest() at sealing time, compared by verify_seal()
  signed_by     uuid references auth.users(id) default auth.uid(),
  signer_name   text not null default '',
  sealed_at     timestamptz not null default now(),
  superseded_by text references public.evidence_seals(code),
  unique (inspection_id, version)
);
alter table public.evidence_seals enable row level security;
drop policy if exists seals_select on public.evidence_seals;
create policy seals_select on public.evidence_seals for select to authenticated using (public.is_member(project_id));
-- no insert / update / delete policies: writes go through the functions below only
grant select on public.evidence_seals to authenticated;

-- the signed content (036) plus the inspector's signature itself; null when the inspector has not signed
create or replace function public.report_digest(p_inspection text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select encode(sha256(convert_to(jsonb_build_array(public.inspection_sha(p_inspection), g.id, g.signer_id, g.signer_name_snap,
           g.license_no_snap, g.sig_img, g.server_at)::text, 'UTF8')), 'hex')
    from inspection_signatures g where g.inspection_id = p_inspection and g.role = 'inspector' and g.voided_at is null $$;
revoke execute on function public.report_digest(text) from public, anon, authenticated;

-- the report's owner or someone who may approve (ins_approve) seals it, once the inspector has signed
create or replace function public.seal_report(p_inspection text, p_sha256 text)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare r inspections; v int; c text; prev text; who text; h text; last evidence_seals;
begin
  select * into r from inspections where id = p_inspection and deleted_at is null for update;   -- one seal at a time
  if r.id is null or not public.is_member(r.project_id) then raise exception 'no such report' using errcode = '42501'; end if;
  if not (r.owner_id = auth.uid() or public.has_perm(r.project_id, 'ins_approve')) then
    raise exception 'not allowed to seal this report' using errcode = '42501'; end if;
  h := public.report_digest(p_inspection);
  if h is null then raise exception 'the report is not signed yet'; end if;
  select * into last from evidence_seals where inspection_id = p_inspection order by version desc limit 1;
  if last.content_hash = h and last.sha256 = lower(p_sha256) then return last.code; end if;
  select string_agg(btrim(g.signer_name_snap), ', ' order by array_position(array['inspector','supervisor','contractor'], g.role)) into who
    from inspection_signatures g
   where g.inspection_id = p_inspection and g.voided_at is null and g.mode not in ('absent','refused') and btrim(g.signer_name_snap) <> '';
  select coalesce(max(version), 0) + 1, (array_agg(code order by version desc))[1] into v, prev
    from evidence_seals where inspection_id = p_inspection;
  loop
    c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    exit when not exists (select 1 from evidence_seals where code = c);
  end loop;
  insert into evidence_seals(code, project_id, inspection_id, version, sha256, content_hash, signer_name)
    values (c, r.project_id, p_inspection, v, lower(p_sha256), h, coalesce(who, ''));
  if prev is not null then update evidence_seals set superseded_by = c where code = prev and superseded_by is null; end if;
  return c;
end $$;
revoke execute on function public.seal_report(text, text) from public, anon;
grant execute on function public.seal_report(text, text) to authenticated;

create or replace function public.verify_seal(p_code text)
returns table(project text, work text, insp_date date, signer text, sealed_at timestamptz, sha256 text,
              changed_after boolean, superseded_by text)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.name, i.work, i.insp_date, s.signer_name, s.sealed_at, s.sha256,
         public.report_digest(i.id) is distinct from s.content_hash, s.superseded_by
    from evidence_seals s join inspections i on i.id = s.inspection_id join projects p on p.id = s.project_id
   where s.code = upper(trim(p_code)) $$;
revoke execute on function public.verify_seal(text) from public;
grant execute on function public.verify_seal(text) to anon, authenticated;

-- never lowers the number, whatever order the later files are run in; harden_functions() comes from 034
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''',
  greatest(public.qc_schema(), 41)); end $$;
select public.harden_functions();
