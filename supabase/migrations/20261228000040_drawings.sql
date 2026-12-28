-- 040 (W12–W15): a drawing register per project. Today a drawing lives only inside each report (header plan.sheets,
-- matched across reports by sheet name), so there are no revisions to compare, no place for areas, nothing to keep
-- offline as a set. Reports keep working as they are; the app links a report's sheet to drawing_revisions.id when known.
--   drawings           one sheet of the project (A-101 ผังพื้นชั้น 2), optional floor = a level channel
--   drawing_revisions  each uploaded file of that sheet; the newest not superseded is current
--   drawing_areas      floor / zone / room outlines on a revision, page coordinates 0–1, optionally a sub-item channel
-- Members read. Adding a sheet, a revision or an area needs the existing permission dw_upload (PM, QC engineer);
-- changing or removing a sheet or revision is for the project's PM (an uploader may correct their own revision while
-- they still hold dw_upload). Floors and sub-items must belong to the same project. Additive only. qc_schema() → 40.
--
-- The imported drawing set (pwa-drawset.js) lives here too, so that a set confirmed on one device opens on the others:
--   drawing_files  each imported PDF, stored once in the photo bucket; every member of the project may open it
--   drawing_sets   one row per project: a version number and the sheet count, so a device knows when to fetch again
--   drawing_rules  number prefix → discipline, one list for the company (one database = one company)
--   save_drawing_set()  writes a confirmed set in one step: whoever holds dw_upload (PM, QC engineer) may confirm, correct
--                  and cancel sheets this way. It never deletes: a sheet no longer used gets cancelled_at, an older
--                  edition superseded_at. A device that did not have the latest version is refused, nothing is overwritten.
--   drawing_set()  the same set back, as the app keeps it
create table if not exists public.drawings (
  id          text primary key default ('dw_' || replace(gen_random_uuid()::text, '-', '')),
  project_id  text not null references public.projects(id) on delete cascade,
  sheet_no    text not null default '',
  name        text not null default '' check (length(name) <= 200),   -- a page read from a picture may have only a number
  floor_id    text references public.channels(id) on delete set null,
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now(),
  discipline  text not null default 'อื่นๆ',
  kind        text not null default 'อื่นๆ',
  floor_key   text not null default '',          -- '1'… · 'B1' · 'F' foundation · 'R' roof · '' unknown (floor_id links the level channel)
  qc_cats     text[] not null default '{}',      -- QCU.WORK codes (S1..S6, A1..A8, M1, M2, X1)
  confirmed   boolean not null default false,
  cancelled_at timestamptz                       -- no longer in use; the sheet and its files stay
);
-- not unique: many sheets share a name ("แบบขยายคาน"), and the app lets a person keep two sheets with one number
create index if not exists drawings_project_idx on public.drawings(project_id, sheet_no);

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
  align         jsonb,                           -- W14: transform from the previous revision {a,b,c,d,e,f}
  source_file   text,                            -- name of the imported PDF; asset = its one stored copy
  source_page   int not null default 1 check (source_page >= 1),
  rev_date      text,                            -- as printed in the title block
  confidence    real check (confidence between 0 and 1),
  read_by       text check (read_by in ('text','ocr','none','person')),
  page_print    jsonb not null default '{}'::jsonb,  -- small picture and fingerprint of the page (to compare with the next edition)
  same_as_next  boolean not null default false   -- replaced by the same page from a newer file: not an older edition to show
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

create table if not exists public.drawing_sets (
  project_id  text primary key references public.projects(id) on delete cascade,
  version     int not null default 0,
  sheets      int not null default 0,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id)
);
create table if not exists public.drawing_files (
  project_id  text not null references public.projects(id) on delete cascade,
  id          text not null check (length(id) between 1 and 60),
  asset       text not null,                     -- storage path; always in the uploader's own folder
  name        text not null default '',
  size        bigint not null default 0,
  pages       int not null default 1,
  skip        int[] not null default '{}',       -- pages a person marked as not a drawing
  uploaded_by uuid references auth.users(id),
  uploaded_at timestamptz not null default now(),
  primary key (project_id, id)
);
create index if not exists drawing_files_asset_idx on public.drawing_files(asset);
create table if not exists public.drawing_rules (
  prefix     text primary key check (prefix ~ '^[A-Z]{1,3}$'),
  discipline text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) default auth.uid()
);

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
alter table public.drawing_sets enable row level security;
alter table public.drawing_files enable row level security;
alter table public.drawing_rules enable row level security;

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

-- files and the version are written by save_drawing_set() only
drop policy if exists dset_select on public.drawing_sets;
create policy dset_select on public.drawing_sets for select to authenticated using (public.is_member(project_id));
drop policy if exists dfile_select on public.drawing_files;
create policy dfile_select on public.drawing_files for select to authenticated using (public.is_member(project_id));
revoke all on public.drawing_sets, public.drawing_files from anon, authenticated;
grant select on public.drawing_sets, public.drawing_files to authenticated;
drop policy if exists drawing_rules_read on public.drawing_rules;
create policy drawing_rules_read on public.drawing_rules for select to authenticated using (true);
drop policy if exists drawing_rules_write on public.drawing_rules;
create policy drawing_rules_write on public.drawing_rules for all to authenticated using (public.is_org_admin()) with check (public.is_org_admin());
grant select, insert, update, delete on public.drawing_rules to authenticated;

create or replace function public.save_drawing_set(p_project text, p_version int, p_files jsonb, p_sheets jsonb) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v int; f jsonb; s jsonb; fl drawing_files; cur drawing_revisions; hit text; ids text[] := '{}'; pg int; n int := 0;
begin
  if not public.can_draw(p_project) then raise exception 'not allowed to change drawings' using errcode = '42501'; end if;
  if jsonb_typeof(p_files) is distinct from 'array' or jsonb_typeof(p_sheets) is distinct from 'array'
     or jsonb_array_length(p_sheets) > 3000 or jsonb_array_length(p_files) > 200 then raise exception 'bad drawing set'; end if;
  insert into drawing_sets(project_id) values (p_project) on conflict do nothing;
  select version into v from drawing_sets where project_id = p_project for update;
  if v <> coalesce(p_version, 0) then raise exception 'drawing set changed' using errcode = 'P0040'; end if;

  for f in select * from jsonb_array_elements(p_files) loop
    if not exists (select 1 from drawing_files where project_id = p_project and id = f->>'id') then
      -- naming someone else's file would open it to the whole project
      if coalesce(f->>'asset', '') !~ ('^' || auth.uid()::text || '/[0-9a-f]+$') then raise exception 'not your file' using errcode = '42501'; end if;
      insert into drawing_files(project_id, id, asset, name, size, pages, uploaded_by)
        values (p_project, f->>'id', f->>'asset', left(coalesce(f->>'name', ''), 200), coalesce((f->>'size')::bigint, 0), coalesce((f->>'pages')::int, 1), auth.uid());
    end if;
    update drawing_files set skip = coalesce((select array_agg(x::int) from jsonb_array_elements_text(f->'skip') x), '{}')
      where project_id = p_project and id = f->>'id';
  end loop;

  for s in select * from jsonb_array_elements(p_sheets) loop
    select * into fl from drawing_files where project_id = p_project and id = s->>'file';
    if not found then raise exception 'unknown drawing file'; end if;
    pg := (s->>'page')::int; ids := ids || (s->>'id');
    insert into drawings as d (id, project_id, sheet_no, name, created_by, discipline, kind, floor_key, qc_cats, confirmed, cancelled_at)
      values (s->>'id', p_project, left(coalesce(s->>'sheetNo', ''), 60), left(coalesce(s->>'name', ''), 200), auth.uid(), coalesce(s->>'discipline', 'อื่นๆ'),
              coalesce(s->>'kind', 'อื่นๆ'), coalesce(s->>'floor', ''), coalesce((select array_agg(x) from jsonb_array_elements_text(s->'qcCats') x), '{}'), true,
              case when (s->>'gone')::boolean then now() end)
      on conflict (id) do update set sheet_no = excluded.sheet_no, name = excluded.name, discipline = excluded.discipline, kind = excluded.kind,
        floor_key = excluded.floor_key, qc_cats = excluded.qc_cats, confirmed = true,
        cancelled_at = case when excluded.cancelled_at is null then null else coalesce(d.cancelled_at, excluded.cancelled_at) end
      where d.project_id = p_project;
    if not found then raise exception 'sheet belongs to another project' using errcode = '42501'; end if;
    if not coalesce((s->>'gone')::boolean, false) then n := n + 1; end if;

    select * into cur from drawing_revisions where drawing_id = s->>'id' and superseded_at is null order by uploaded_at desc limit 1;
    if cur.id is null or cur.asset <> fl.asset or cur.source_page <> pg then
      update drawing_revisions set superseded_at = clock_timestamp(),
          same_as_next = not exists (select 1 from jsonb_array_elements(coalesce(s->'prev', '[]')) p join drawing_files pf on pf.project_id = p_project and pf.id = p->>'file'
                                      where pf.asset = cur.asset and (p->>'page')::int = cur.source_page)
        where drawing_id = s->>'id' and superseded_at is null;
      select id into hit from drawing_revisions where drawing_id = s->>'id' and asset = fl.asset and source_page = pg limit 1;
      if hit is not null then update drawing_revisions set superseded_at = null, same_as_next = false where id = hit;
      else
        insert into drawing_revisions(drawing_id, asset, pages, source_file, source_page, uploaded_by, page_print)
          values (s->>'id', fl.asset, fl.pages, fl.name, pg, auth.uid(), coalesce(s->'print', '{}')) returning id into hit;
      end if;
    else hit := cur.id; end if;
    update drawing_revisions set rev = coalesce(s->>'rev', ''), rev_date = s->>'revDate', confidence = least(1, greatest(0, (s->>'confidence')::real)),
        read_by = case when s->>'source' in ('text','ocr','none','person') then s->>'source' end
      where id = hit;
    hit := null;
  end loop;
  -- a sheet this version no longer lists (now marked "not a drawing")
  update drawings set cancelled_at = now() where project_id = p_project and cancelled_at is null and id <> all(ids)
    and exists (select 1 from drawing_revisions r where r.drawing_id = drawings.id and r.source_file is not null);
  update drawing_sets set version = v + 1, sheets = n, updated_at = now(), updated_by = auth.uid() where project_id = p_project;
  return v + 1;
end $$;

create or replace function public.drawing_set(p_project text) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('version', t.version, 'updated', t.updated_at,
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'asset', f.asset, 'name', f.name, 'size', f.size, 'pages', f.pages, 'skip', f.skip) order by f.uploaded_at desc, f.id), '[]')
                from drawing_files f where f.project_id = t.project_id),
    'sheets', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'file', f.id, 'page', r.source_page, 'sheetNo', d.sheet_no, 'name', d.name,
                        'discipline', d.discipline, 'kind', d.kind, 'floor', d.floor_key, 'qcCats', d.qc_cats, 'gone', d.cancelled_at is not null,
                        'rev', r.rev, 'revDate', coalesce(r.rev_date, ''), 'confidence', r.confidence, 'source', coalesce(r.read_by, 'none'), 'print', r.page_print,
                        'prev', (select coalesce(jsonb_agg(jsonb_build_object('file', pf.id, 'page', o.source_page, 'rev', o.rev, 'revDate', coalesce(o.rev_date, '')) order by o.superseded_at desc), '[]')
                                   from drawing_revisions o join drawing_files pf on pf.project_id = d.project_id and pf.asset = o.asset
                                  where o.drawing_id = d.id and o.superseded_at is not null and not o.same_as_next)) order by f.uploaded_at desc, f.id, r.source_page), '[]')
                 from drawings d join drawing_revisions r on r.drawing_id = d.id and r.superseded_at is null
                 join drawing_files f on f.project_id = d.project_id and f.asset = r.asset
                where d.project_id = t.project_id))
    from drawing_sets t where t.project_id = p_project and t.version > 0 $$;
revoke execute on function public.save_drawing_set(text, int, jsonb, jsonb), public.drawing_set(text) from public, anon;
grant execute on function public.save_drawing_set(text, int, jsonb, jsonb), public.drawing_set(text) to authenticated;

-- 033's rule for opening a stored file, plus the PDFs of the project's drawing set
create or replace function public.drawing_file_visible(path text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from drawing_files f where f.asset = path and public.is_member(f.project_id)) $$;
revoke execute on function public.drawing_file_visible(text) from public, anon;
grant execute on function public.drawing_file_visible(text) to authenticated;

create or replace function public.photo_visible(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from inspection_items i
    where (i.before @> array[path] or i.after @> array[path])
      and public.item_visible(i.project_id, i.contractor_id, i.assignee_id, i.inspection_id))
  or exists (
    select 1 from inspection_requests r
    where r.result_photos @> array[path] and public.can_see_project(r.project_id))
  or exists (   -- the original behind a marked-up photo: visible to whoever may see that item
    select 1 from inspections d
    cross join lateral jsonb_each(coalesce(d.extra -> 'mk', '{}'::jsonb)) as m(item_id, photos)
    cross join lateral jsonb_each(m.photos) as ph(shown, layer)
    join inspection_items i on i.id = m.item_id and i.inspection_id = d.id
    where ph.layer ->> 'o' = path
      and public.item_visible(i.project_id, i.contractor_id, i.assignee_id, i.inspection_id))
  or exists (   -- only the sender's own uploads: naming someone else's file in a message opens nothing
    select 1 from messages m
    where m.photos @> array[path] and m.deleted_at is null and split_part(path, '/', 1) = m.author::text
      and public.can_see_channel(m.channel_id))
  or public.doc_file_visible(path)
  or public.drawing_file_visible(path);
$$;

-- never lowers the number, whatever order the later files are run in; harden_functions() comes from 034
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''',
  greatest(public.qc_schema(), 40)); end $$;
select public.harden_functions();
