-- 045 · chat counters and which project a photo belongs to (work order 2026-12-25: P1-04, P1-25, P1-19)
-- Needs 044. Additive: unread_counts() gets one more column, older apps ignore it.

-- 1. what is unread, by the server's clock ------------------------------------------------
alter table public.channel_reads add column if not exists threads_read timestamptz;   -- the talk about single points, apart from the room
create or replace function public.mark_read(ch text, what text default 'room') returns timestamptz
language plpgsql security definer set search_path = public, pg_temp as $$
declare n timestamptz := now();
begin
  if auth.uid() is null or not public.can_see_channel(ch) then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into channel_reads(user_id, channel_id, last_read, threads_read)
    values (auth.uid(), ch, case when what = 'threads' then '-infinity' else n end, case when what = 'threads' then n end)
    on conflict (user_id, channel_id) do update set last_read = case when what = 'threads' then channel_reads.last_read else n end,
      threads_read = case when what = 'threads' then n else channel_reads.threads_read end;
  return n;
end $$;

drop function if exists public.unread_counts(text);
create function public.unread_counts(p text) returns table (channel_id text, n int, threads int)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.id,
         (select count(*)::int from messages m where m.channel_id = c.id and m.deleted_at is null and m.author <> auth.uid() and m.item_id is null
             and m.created_at > coalesce(r.last_read, '-infinity'))
       + (select count(*)::int from inspections i where i.channel_id = c.id and i.deleted_at is null and i.owner_id <> auth.uid()   -- a new or a newly signed report; not every save
             and greatest(i.created_at, i.signed_at) > coalesce(r.last_read, '-infinity')),
         (select count(*)::int from messages m where m.channel_id = c.id and m.deleted_at is null and m.author <> auth.uid() and m.item_id is not null
             and m.created_at > coalesce(r.threads_read, r.last_read, '-infinity'))
    from channels c left join channel_reads r on r.channel_id = c.id and r.user_id = auth.uid()
   where c.project_id = p and public.can_see_channel(c.id) $$;

-- 2. a file belongs to the project that used it first --------------------------------------
create table if not exists public.assets (
  path text primary key, project_id text not null references public.projects(id) on delete cascade,
  uploaded_by uuid, created_at timestamptz not null default now());
create index if not exists assets_project on public.assets (project_id);
alter table public.assets enable row level security;
drop policy if exists assets_select on public.assets;
create policy assets_select on public.assets for select to authenticated using (public.can_see_project(project_id));
revoke insert, update, delete, truncate on public.assets from anon, authenticated;

/* the first row that names a file claims it for its project, if the uploader (first folder of the path) works or worked there */
create or replace function public.claim_assets(p text, paths text[]) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into assets(path, project_id, uploaded_by)
  select distinct on (x) x, p, split_part(x, '/', 1)::uuid from unnest(paths) x
   where x ~ '^[0-9a-f]{8}-[0-9a-f-]{27}/' and exists (select 1 from projects where id = p)
     and (split_part(x, '/', 1)::uuid = auth.uid() or auth.uid() is null
       or exists (select 1 from project_members m where m.project_id = p and m.user_id = split_part(x, '/', 1)::uuid)
       or exists (select 1 from project_removals m where m.project_id = p and m.user_id = split_part(x, '/', 1)::uuid))
  on conflict (path) do nothing $$;

create or replace function public.row_assets() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare j jsonb := to_jsonb(new); c text; a text[] := '{}'; pid text := j ->> 'project_id';
begin
  if pid is null and tg_table_name = 'concrete_samples' then select project_id into pid from pour_permits where id = j ->> 'permit_id'; end if;
  if pid is null then return null; end if;
  foreach c in array tg_argv loop
    if jsonb_typeof(j -> c) = 'array' then
      a := a || array(select case when jsonb_typeof(x) = 'object' then x ->> 'p' else x #>> '{}' end from jsonb_array_elements(j -> c) x);
    elsif j ->> c is not null then a := a || (j ->> c); end if;
  end loop;
  if array_length(a, 1) > 0 then perform public.claim_assets(pid, array_remove(a, null)); end if;
  return null;
end $$;
do $$
declare r record; cols text;
begin
  for r in select c.table_name t, string_agg(quote_literal(c.column_name), ', ') args, string_agg(c.column_name, ', ') cols
             from information_schema.columns c join information_schema.tables b on b.table_schema = 'public' and b.table_name = c.table_name and b.table_type = 'BASE TABLE'
            where c.table_schema = 'public' and c.column_name in ('before','after','photos','result_photos','attachments','answer_files','files','report_path')
              and c.table_name <> 'evidence_seals' group by 1 loop
    execute format('drop trigger if exists zz_assets on public.%I', r.t);
    execute format('create trigger zz_assets after insert or update of %s on public.%I for each row execute function public.row_assets(%s)', r.cols, r.t, r.args);
  end loop;
end $$;
-- what is there already: reports first, then the rest, oldest first
do $$
declare r record;
begin
  for r in select it.project_id p, it.before || it.after a from inspection_items it join inspections i on i.id = it.inspection_id
            where cardinality(it.before) + cardinality(it.after) > 0 order by i.created_at loop perform public.claim_assets(r.p, r.a); end loop;
  for r in select project_id p, photos a from messages where cardinality(photos) > 0 order by created_at loop perform public.claim_assets(r.p, r.a); end loop;
  for r in select project_id p, result_photos a from inspection_requests where cardinality(result_photos) > 0 loop perform public.claim_assets(r.p, r.a); end loop;
end $$;

/* naming a file of another project in a row of one's own opens nothing */
do $$
declare d text;
begin
  if to_regprocedure('public.photo_named(text)') is null then
    select pg_get_functiondef('public.photo_visible(text)'::regprocedure) into d;
    execute replace(d, 'FUNCTION public.photo_visible(', 'FUNCTION public.photo_named(');
  end if;
end $$;
create or replace function public.photo_visible(path text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (select 1 from assets a where a.path = $1 and not public.can_see_project(a.project_id)) and public.photo_named($1) $$;

-- 3. the floors a foreman looks after (what the app shows first; not a lock) -----------------
alter table public.project_members add column if not exists floors int[];
create or replace function public.set_member_floors(p text, u uuid, f int[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.has_perm(p, 'mem_manage') then raise exception 'not allowed' using errcode = '42501'; end if;
  update project_members set floors = case when cardinality(f) > 0 then f end where project_id = p and user_id = u;
  if not found then raise exception 'not a member' using errcode = '22023'; end if;
end $$;

select public.harden_functions();
revoke all on function public.claim_assets(text, text[]), public.photo_named(text) from public, anon, authenticated;
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''', greatest(public.qc_schema(), 45)); end $$;
