-- 040 (W12–W15): a drawing register per project. Today a drawing lives only inside each report (header plan.sheets,
-- matched across reports by sheet name), so there are no revisions to compare, no place for areas, nothing to keep
-- offline as a set. Reports keep working as they are; the app links a report's sheet to drawing_revisions.id when known.
--   drawings           one sheet of the project (A-101 ผังพื้นชั้น 2), optional floor = a level channel
--   drawing_revisions  each uploaded file of that sheet; the newest not superseded is current
--   drawing_areas      floor / zone / room outlines on a revision, page coordinates 0–1, optionally a sub-item channel
-- Members read. Adding a sheet, a revision or an area needs the existing permission dw_upload (PM, QC engineer);
-- changing or removing a sheet or revision is for the project's PM (an uploader may correct their own revision while
-- they still hold dw_upload). Floors and sub-items must belong to the same project. Additive only. qc_schema() → 40.
create table if not exists public.drawings (
  id          text primary key default ('dw_' || replace(gen_random_uuid()::text, '-', '')),
  project_id  text not null references public.projects(id) on delete cascade,
  sheet_no    text not null default '',
  name        text not null check (length(name) between 1 and 200),
  floor_id    text references public.channels(id) on delete set null,
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (project_id, name)
);
create index if not exists drawings_project_idx on public.drawings(project_id);

create table if not exists public.drawing_revisions (
  id            text primary key default ('dr_' || replace(gen_random_uuid()::text, '-', '')),
  drawing_id    text not null references public.drawings(id) on delete cascade,
  rev           text not null default '0',
  asset         text not null,                   -- storage path of the PDF / image (same bucket as report photos)
  preview       text,                            -- storage path of the medium-size image (W15)
  pages         int  not null default 1,
  source        jsonb not null default '{}'::jsonb,  -- W18: {kind:'gdrive'|'onedrive', id, modified}
  uploaded_by   uuid references auth.users(id) default auth.uid(),
  uploaded_at   timestamptz not null default now(),
  superseded_at timestamptz,
  align         jsonb                            -- W14: transform from the previous revision {a,b,c,d,e,f}
);
create index if not exists drawing_revisions_drawing_idx on public.drawing_revisions(drawing_id);

create table if not exists public.drawing_areas (
  id          text primary key default ('da_' || replace(gen_random_uuid()::text, '-', '')),
  revision_id text not null references public.drawing_revisions(id) on delete cascade,
  page        int  not null default 1,
  kind        text not null check (kind in ('floor','zone','room')),
  label       text not null default '',
  channel_id  text references public.channels(id) on delete set null,
  shape       jsonb not null check (jsonb_typeof(shape) = 'array' and jsonb_array_length(shape) >= 3),
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists drawing_areas_rev_idx on public.drawing_areas(revision_id);

create or replace function public.drawing_project(d text) returns text
language sql stable security definer set search_path = public, pg_temp as $$ select project_id from drawings where id = d $$;
create or replace function public.revision_project(r text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select d.project_id from drawing_revisions v join drawings d on d.id = v.drawing_id where v.id = r $$;
revoke execute on function public.drawing_project(text) from public, anon;
revoke execute on function public.revision_project(text) from public, anon;
grant execute on function public.drawing_project(text) to authenticated;
grant execute on function public.revision_project(text) to authenticated;
create or replace function public.can_draw(p text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.is_member(p) and public.has_perm(p, 'dw_upload'), false) $$;
create or replace function public.channel_in_project(ch text, p text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select ch is null or exists (select 1 from channels where id = ch and project_id = p) $$;
revoke execute on function public.can_draw(text), public.channel_in_project(text, text) from public, anon;
grant execute on function public.can_draw(text), public.channel_in_project(text, text) to authenticated;

alter table public.drawings enable row level security;
alter table public.drawing_revisions enable row level security;
alter table public.drawing_areas enable row level security;

drop policy if exists drawings_select on public.drawings;
create policy drawings_select on public.drawings for select to authenticated using (public.is_member(project_id));
drop policy if exists drawings_insert on public.drawings;
create policy drawings_insert on public.drawings for insert to authenticated
  with check (public.can_draw(project_id) and created_by = auth.uid() and public.channel_in_project(floor_id, project_id));
drop policy if exists drawings_update on public.drawings;
create policy drawings_update on public.drawings for update to authenticated
  using (public.project_role(project_id) = 'pm') with check (public.project_role(project_id) = 'pm' and public.channel_in_project(floor_id, project_id));
drop policy if exists drawings_delete on public.drawings;
create policy drawings_delete on public.drawings for delete to authenticated using (public.project_role(project_id) = 'pm');

drop policy if exists drev_select on public.drawing_revisions;
create policy drev_select on public.drawing_revisions for select to authenticated using (public.is_member(public.drawing_project(drawing_id)));
drop policy if exists drev_insert on public.drawing_revisions;
create policy drev_insert on public.drawing_revisions for insert to authenticated
  with check (public.can_draw(public.drawing_project(drawing_id)) and uploaded_by = auth.uid());
drop policy if exists drev_update on public.drawing_revisions;
create policy drev_update on public.drawing_revisions for update to authenticated
  using (public.project_role(public.drawing_project(drawing_id)) = 'pm'
         or (uploaded_by = auth.uid() and public.can_draw(public.drawing_project(drawing_id))))
  with check (public.project_role(public.drawing_project(drawing_id)) = 'pm'
         or (uploaded_by = auth.uid() and public.can_draw(public.drawing_project(drawing_id))));
drop policy if exists drev_delete on public.drawing_revisions;
create policy drev_delete on public.drawing_revisions for delete to authenticated using (public.project_role(public.drawing_project(drawing_id)) = 'pm');

drop policy if exists darea_select on public.drawing_areas;
create policy darea_select on public.drawing_areas for select to authenticated using (public.is_member(public.revision_project(revision_id)));
drop policy if exists darea_write on public.drawing_areas;
create policy darea_write on public.drawing_areas for all to authenticated
  using (public.can_draw(public.revision_project(revision_id)))
  with check (public.can_draw(public.revision_project(revision_id))
              and public.channel_in_project(channel_id, public.revision_project(revision_id)));

grant select, insert, update, delete on public.drawings, public.drawing_revisions, public.drawing_areas to authenticated;

-- never lowers the number, whatever order the later files are run in; harden_functions() comes from 034
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''',
  greatest(public.qc_schema(), 40)); end $$;
select public.harden_functions();
