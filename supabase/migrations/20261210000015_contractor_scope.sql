-- 015 · contractors see only their own firm's work (consolidated fix list, item 13) — approved 7 Dec 2569.
--
-- (1) contractors: the firms working on a project (name per project).
-- (2) project_members.contractor_id: a member who belongs to a firm. Such a member is "scoped": in that project
--     they read only items of their firm, items assigned to them, and reports they own (plus those reports' items).
--     Members without a firm (PM, QC, the site team) and org readers see everything, as before.
-- (3) inspection_items.contractor_id: stamped from the assignee's firm whenever the assignee changes, so the PM
--     assigns as usual and the scope follows.
-- (4) set_member_contractor(project, user, firm name): PM / mem_manage; '' clears it. Creates the firm by name.
-- (5) photo_visible follows the same scope. qc_schema() → 15.

create table if not exists public.contractors (
  id         text primary key default 'ct_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
  project_id text not null references public.projects(id) on delete cascade,
  name       text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  unique (project_id, name)
);
alter table public.contractors enable row level security;
drop policy if exists contractors_select on public.contractors;
create policy contractors_select on public.contractors for select to authenticated using (public.can_see_project(project_id));
grant select on public.contractors to authenticated;

alter table public.project_members add column if not exists contractor_id text references public.contractors(id) on delete set null;
alter table public.inspection_items add column if not exists contractor_id text references public.contractors(id) on delete set null;
create index if not exists inspection_items_contractor_idx on public.inspection_items(project_id, contractor_id);

create or replace function public.my_contractor(p text) returns text
language sql stable security definer set search_path = public as $$
  select contractor_id from project_members where project_id = p and user_id = auth.uid() $$;

create or replace function public.item_visible(p text, ct text, asg uuid, insp text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_see_project(p) and (
    public.my_contractor(p) is null or ct = public.my_contractor(p) or asg = auth.uid() or public.is_inspection_owner(insp)) $$;
grant execute on function public.my_contractor(text), public.item_visible(text, text, uuid, text) to authenticated;

create or replace function public.stamp_item_contractor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id then
    if new.assignee_id is not null then
      new.contractor_id := (select contractor_id from project_members where project_id = new.project_id and user_id = new.assignee_id);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists item_stamp_contractor on public.inspection_items;
create trigger item_stamp_contractor before insert or update of assignee_id on public.inspection_items
  for each row execute function public.stamp_item_contractor();
-- existing assignments get their firm when one is set (below, in set_member_contractor)

drop policy if exists items_select on public.inspection_items;
create policy items_select on public.inspection_items for select to authenticated
  using (public.item_visible(project_id, contractor_id, assignee_id, inspection_id));

drop policy if exists inspections_select on public.inspections;
create policy inspections_select on public.inspections for select to authenticated
  using (public.can_see_project(project_id) and (
    public.my_contractor(project_id) is null or owner_id = auth.uid()
    or exists (select 1 from public.inspection_items i where i.inspection_id = inspections.id
               and (i.contractor_id = public.my_contractor(inspections.project_id) or i.assignee_id = auth.uid()))));

drop policy if exists item_events_select on public.item_events;
create policy item_events_select on public.item_events for select to authenticated
  using (public.can_see_project(project_id) and (public.my_contractor(project_id) is null
    or exists (select 1 from public.inspection_items i where i.id = item_events.item_id
               and public.item_visible(i.project_id, i.contractor_id, i.assignee_id, i.inspection_id))));

create or replace function public.photo_visible(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from inspection_items i
    where (i.before @> array[path] or i.after @> array[path])
      and public.item_visible(i.project_id, i.contractor_id, i.assignee_id, i.inspection_id))
  or exists (
    select 1 from inspection_requests r
    where r.result_photos @> array[path] and public.can_see_project(r.project_id));
$$;

create or replace function public.set_member_contractor(p text, u uuid, firm text) returns text
language plpgsql security definer set search_path = public as $$
declare cid text;
begin
  if not public.has_perm(p, 'mem_manage') then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from project_members where project_id = p and user_id = u) then raise exception 'not a member'; end if;
  firm := btrim(coalesce(firm, ''));
  if firm = '' then
    update project_members set contractor_id = null where project_id = p and user_id = u;
    return null;
  end if;
  insert into contractors(project_id, name) values (p, firm) on conflict (project_id, name) do nothing;
  select id into cid from contractors where project_id = p and name = firm;
  update project_members set contractor_id = cid where project_id = p and user_id = u;
  update inspection_items set contractor_id = cid where project_id = p and assignee_id = u and contractor_id is distinct from cid;
  return cid;
end $$;
revoke execute on function public.set_member_contractor(text, uuid, text) from public, anon;
grant execute on function public.set_member_contractor(text, uuid, text) to authenticated;
revoke execute on function public.stamp_item_contractor() from public, anon, authenticated;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 15 $$;
grant execute on function public.qc_schema() to anon, authenticated;
