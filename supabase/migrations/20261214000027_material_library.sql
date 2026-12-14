-- 027 · A5 คลังเอกสารวัสดุ (ใช้ซ้ำ) — docs/design/worktype-addons-A1-A7.md section A5.
--
-- (1) material_docs: one row per reusable material document of a project (mill certificate, material approval,
--     test report, product data, delivery note, shop drawing …). Work-specific reports point at a row by its id in
--     the report header (inspections.meta.wfdocs.<doc>.lib = [{id, l}]): the file is stored once, never copied.
--     files = [{p: storage path in inspection-photos, n: file name, t: content type, s: bytes}].
--     status: pending | approved | rejected. Rows are soft-deleted (deleted_at): reports that point at a removed
--     document keep its label and can still open its file.
-- (2) Who: every member who can see the project reads the library. Members with ins_create or sm_submit add rows
--     (as themselves; status starts pending unless they may decide). The uploader, sm_review holders and project
--     managers change a row; only sm_review holders and project managers set approved / rejected.
-- (3) Files: doc_file_visible() also opens files of the library (any row of a project I can see, removed ones too)
--     and the files / photos attached to a work-specific report's required attachments (meta.wfdocs ph / f), for
--     whoever may see that report. Before this the attachment photos of a work form were readable by the uploader only.
-- (4) qc_schema() → 27. Additive only, re-runnable.

-- 1. table ----------------------------------------------------------------------------------------------------
create table if not exists public.material_docs (
  id          text primary key default ('md_' || replace(gen_random_uuid()::text, '-', '')),
  project_id  text not null references public.projects(id) on delete cascade,
  kind        text not null default 'cert' check (kind in ('cert','test','approval','tds','ticket','shop','other')),
  material    text not null default '',
  title       text not null default '',
  lot         text not null default '',
  maker       text not null default '',
  received_on date,
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  note        text not null default '',
  files       jsonb not null default '[]' check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) <= 20),
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  decided_by  uuid references auth.users(id),
  decided_at  timestamptz,
  deleted_at  timestamptz,
  constraint material_docs_text check (length(title) <= 300 and length(lot) <= 120 and length(maker) <= 200
                                       and length(material) <= 120 and length(note) <= 4000),
  constraint material_docs_named check (btrim(title) <> '' or btrim(material) <> '' or btrim(lot) <> '')
);
create index if not exists material_docs_project_idx on public.material_docs (project_id, created_at desc);
create index if not exists material_docs_files_idx on public.material_docs using gin (files jsonb_path_ops);
alter table public.material_docs enable row level security;

-- who may decide (approve / reject) library documents of a project
create or replace function public.matdoc_reviewer(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_perm(p, 'sm_review') or public.can_manage_project(p) $$;
revoke execute on function public.matdoc_reviewer(text) from public, anon;
grant execute on function public.matdoc_reviewer(text) to authenticated;

-- insert: always as myself; status starts pending unless I may decide. update: the project and the uploader never
-- change; a status change needs a reviewer and records who decided; updated_at is the server's clock.
create or replace function public.guard_material_doc() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.created_at := now(); new.updated_at := now(); new.deleted_at := null;
    if new.status <> 'pending' and not public.matdoc_reviewer(new.project_id) then new.status := 'pending'; end if;
    if new.status <> 'pending' then new.decided_by := auth.uid(); new.decided_at := now();
    else new.decided_by := null; new.decided_at := null; end if;
    return new;
  end if;
  if new.project_id is distinct from old.project_id or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'project and uploader cannot change' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if not public.matdoc_reviewer(old.project_id) then
      raise exception 'only sm_review may approve or reject library documents' using errcode = '42501';
    end if;
    new.decided_by := case when new.status = 'pending' then null else auth.uid() end;
    new.decided_at := case when new.status = 'pending' then null else now() end;
  else
    new.decided_by := old.decided_by; new.decided_at := old.decided_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.guard_material_doc() from public, anon, authenticated;
drop trigger if exists material_docs_guard on public.material_docs;
create trigger material_docs_guard before insert or update on public.material_docs
  for each row execute function public.guard_material_doc();

drop policy if exists material_docs_select on public.material_docs;
create policy material_docs_select on public.material_docs for select to authenticated
  using (public.can_see_project(project_id));
drop policy if exists material_docs_insert on public.material_docs;
create policy material_docs_insert on public.material_docs for insert to authenticated
  with check (public.is_member(project_id)
              and (public.has_perm(project_id, 'ins_create') or public.has_perm(project_id, 'sm_submit')));
drop policy if exists material_docs_update on public.material_docs;
create policy material_docs_update on public.material_docs for update to authenticated
  using (public.is_member(project_id) and (created_by = auth.uid() or public.matdoc_reviewer(project_id)))
  with check (public.is_member(project_id));
-- no delete policy: removed from the library = deleted_at (reports keep pointing at the row)

grant select, insert on public.material_docs to authenticated;
grant update (kind, material, title, lot, maker, received_on, status, note, files, deleted_at) on public.material_docs to authenticated;

-- 2. files --------------------------------------------------------------------------------------------------------
-- a storage path "<uuid>/<hex>" is the asset id "u<uuid without dashes>_<hex>" the app keeps in report headers
create or replace function public.asset_id_of(path text) returns text
language sql immutable as $$
  select case when path ~ '^[0-9a-f-]{36}/[0-9a-f]+$'
    then 'u' || replace(split_part(path, '/', 1), '-', '') || '_' || split_part(path, '/', 2) end $$;

-- files and photos attached to the required attachments of a work-specific report (meta.wfdocs.<doc>.ph / .f):
-- readable by whoever may read the report (same rule as inspections_select)
create or replace function public.wf_file_visible(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from inspections d
    cross join lateral jsonb_each(case when jsonb_typeof(d.meta -> 'wfdocs') = 'object' then d.meta -> 'wfdocs' else '{}'::jsonb end) w(k, v)
    where d.meta ? 'wfdocs'
      and ((jsonb_typeof(w.v -> 'ph') = 'array' and (w.v -> 'ph') ? public.asset_id_of(path))
           or (jsonb_typeof(w.v -> 'f') = 'array' and (w.v -> 'f') @> jsonb_build_array(jsonb_build_object('a', public.asset_id_of(path)))))
      and public.can_see_project(d.project_id)
      and (public.my_contractor(d.project_id) is null or d.owner_id = auth.uid()
           or exists (select 1 from inspection_items i where i.inspection_id = d.id
                      and (i.contractor_id = public.my_contractor(d.project_id) or i.assignee_id = auth.uid())))) $$;
revoke execute on function public.wf_file_visible(text) from public, anon;
grant execute on function public.wf_file_visible(text) to authenticated;

-- 023's list plus the library and work-form attachments
create or replace function public.doc_file_visible(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from submittals s where s.attachments @> array[path] and public.doc_visible('submittal', s.id))
      or exists (select 1 from rfis r where (r.attachments @> array[path] or r.answer_files @> array[path]) and public.doc_visible('rfi', r.id))
      or exists (select 1 from variations v where v.attachments @> array[path] and public.doc_visible('vo', v.id))
      or exists (select 1 from delay_events d where d.attachments @> array[path] and public.doc_visible('delay', d.id))
      or exists (select 1 from pour_permits p where p.attachments @> array[path] and public.doc_visible('pour', p.id))
      or exists (select 1 from concrete_samples s where s.report_path = path and public.doc_visible('pour', s.permit_id))
      or exists (select 1 from daily_logs d where d.photos @> array[path] and public.can_see_project(d.project_id))
      or exists (select 1 from safety_incidents x where x.photos @> array[path] and public.doc_visible('incident', x.id))
      or exists (select 1 from work_permits w where w.attachments @> array[path] and public.doc_visible('permit', w.id))
      or exists (select 1 from toolbox_talks b where b.photos @> array[path]
                   and public.firm_row_visible(b.project_id, b.contractor_id, b.created_by, b.conductor_id))
      or exists (select 1 from equipment e where e.attachments @> array[path] and public.can_see_project(e.project_id))
      or exists (select 1 from transmittals x where x.attachments @> array[path] and public.doc_visible('transmittal', x.id))
      or exists (select 1 from warranty_defects w where w.photos @> array[path] and public.doc_visible('warranty', w.id))
      or exists (select 1 from doc_events e where e.files @> array[path] and public.doc_visible(e.doc_type, e.doc_id))
      or exists (select 1 from material_docs m where m.files @> jsonb_build_array(jsonb_build_object('p', path))
                   and public.can_see_project(m.project_id))
      or public.wf_file_visible(path) $$;

-- 3. live updates -------------------------------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.material_docs; exception when duplicate_object then null; end;
  end if;
end $$;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 27 $$;
grant execute on function public.qc_schema() to anon, authenticated;
