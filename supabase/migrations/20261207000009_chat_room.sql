-- 009: chat moves out of the zones. Every project has one chat room ("ห้องรวม", kind 'topic');
-- the team may add more. Zones are where reports are sent. Additive; safe to run more than once.

create or replace function public.ensure_channels(p text) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; z text; i int := 0;
begin
  if not public.can_see_project(p) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from channels where project_id = p) then
    insert into channels(project_id, name, category, kind, position, created_by) values (p, 'ประกาศ', 'ทั่วไป', 'announce', -1, null);
    for z in select unnest(case when coalesce(array_length(zones, 1), 0) > 0 then zones else array['ทั่วไป'] end) from projects where id = p loop
      insert into channels(project_id, name, category, kind, position, created_by) values (p, z, 'โซนงาน', 'zone', i, null);
      i := i + 1; n := n + 1;
    end loop;
    update inspection_items it set zone_id = public.zone_for(p, coalesce(it.loc, ''))
     where it.project_id = p and it.zone_id is null and public.zone_for(p, coalesce(it.loc, '')) is not null;
    n := n + 1;
  end if;
  if not exists (select 1 from channels where project_id = p and kind = 'topic') then
    insert into channels(project_id, name, category, kind, position, created_by) values (p, 'ห้องรวม', 'แชท', 'topic', 100, null);
    n := n + 1;
  end if;
  return n;
end $$;

-- existing projects get their room now
insert into public.channels(project_id, name, category, kind, position, created_by)
select p.id, 'ห้องรวม', 'แชท', 'topic', 100, null
  from public.projects p
 where exists (select 1 from public.channels c where c.project_id = p.id)
   and not exists (select 1 from public.channels c where c.project_id = p.id and c.kind = 'topic');
