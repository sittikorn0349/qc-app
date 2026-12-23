-- 034 (W16): a seal for every signed report version. The app computes SHA-256 of the report's content (stable JSON of
-- header + items + signatures + photo hashes) when it is signed, and calls seal_report(). Seals are insert-only; a
-- corrected version ("ออกฉบับแก้ไข") gets a new seal and the old one is marked superseded. Anyone holding the code
-- (QR on the PDF) can call verify_seal() without signing in and sees only: project name, work, date, signer, when it
-- was sealed, the hash, whether the report changed afterwards, and which code replaced it. Additive only. qc_schema() → 34.
create table if not exists public.evidence_seals (
  code          text primary key,                 -- 12 chars, shown under the QR
  project_id    text not null references public.projects(id) on delete restrict,
  inspection_id text not null references public.inspections(id) on delete restrict,
  version       int  not null default 1,
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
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

create or replace function public.seal_report(p_inspection text, p_sha256 text, p_signer_name text default '')
returns text language plpgsql security definer set search_path = public as $$
declare pj text; v int; c text; prev text;
begin
  select project_id into pj from inspections where id = p_inspection;
  if pj is null then raise exception 'no such report'; end if;
  if not public.is_member(pj) then raise exception 'not a member of this project'; end if;
  select coalesce(max(version), 0) + 1, (array_agg(code order by version desc))[1] into v, prev
    from evidence_seals where inspection_id = p_inspection;
  loop
    c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    exit when not exists (select 1 from evidence_seals where code = c);
  end loop;
  insert into evidence_seals(code, project_id, inspection_id, version, sha256, signer_name)
    values (c, pj, p_inspection, v, lower(p_sha256), coalesce(p_signer_name, ''));
  if prev is not null then update evidence_seals set superseded_by = c where code = prev and superseded_by is null; end if;
  return c;
end $$;
revoke execute on function public.seal_report(text, text, text) from public, anon;
grant execute on function public.seal_report(text, text, text) to authenticated;

create or replace function public.verify_seal(p_code text)
returns table(project text, work text, insp_date date, signer text, sealed_at timestamptz, sha256 text,
              changed_after boolean, superseded_by text)
language sql stable security definer set search_path = public as $$
  select p.name, i.work, i.insp_date, s.signer_name, s.sealed_at, s.sha256,
         coalesce(i.updated_at > s.sealed_at + interval '2 minutes', false), s.superseded_by
    from evidence_seals s join inspections i on i.id = s.inspection_id join projects p on p.id = s.project_id
   where s.code = upper(trim(p_code)) $$;
revoke execute on function public.verify_seal(text) from public;
grant execute on function public.verify_seal(text) to anon, authenticated;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 34 $$;
grant execute on function public.qc_schema() to anon, authenticated;
