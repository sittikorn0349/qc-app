-- 024 · an item moved to another zone leaves its old zone (finding 34, live test 13 Dec 2569) — approved 7 Dec 2569
--
-- item_workflow (007) keeps an item's zone when its location text names no zone, so a renamed zone keeps its
-- items. But it also kept the OLD zone when someone picked a different zone that is not a zone room yet:
-- "ชั้น 1 · ห้องน้ำ" changed to "ชั้น 2 · ห้องน้ำ" (no room "ชั้น 2") stayed under "ชั้น 1".
-- Rule added here, after item_workflow (triggers of one timing run in name order):
--   the zone part of the location changed  → the zone follows the new text: its room, or none ("ไม่ระบุโซน").
--   only the detail after " · " changed (or a renamed zone's old name is still in the text) → zone kept as before.
-- A zone room added later takes the items whose text names it. Additive: functions + triggers. Re-runnable. qc_schema() → 24.

create or replace function public.loc_zone_part(loc text) returns text
language sql immutable as $$
  select case when position(' · ' in coalesce(loc, '')) > 0 then btrim(split_part(loc, ' · ', 1)) else btrim(coalesce(loc, '')) end
$$;

create or replace function public.item_zone_follow() returns trigger
language plpgsql security definer set search_path = public as $$
declare np text; op text;
begin
  if tg_op = 'UPDATE' and new.loc is distinct from old.loc and new.zone_id is not distinct from old.zone_id then
    -- the zone the text names: the part before " · ", or the whole text when it is exactly a zone name; else none
    np := case when position(' · ' in coalesce(new.loc, '')) > 0 then public.loc_zone_part(new.loc)
               else (select c.name from channels c where c.project_id = new.project_id and c.kind = 'zone'
                       and c.archived_at is null and c.name = btrim(coalesce(new.loc, '')) limit 1) end;
    if np is null then return new; end if;   -- text names no zone: keep it (renamed zones, free text)
    op := case when position(' · ' in coalesce(old.loc, '')) > 0 then public.loc_zone_part(old.loc) else btrim(coalesce(old.loc, '')) end;
    if np is distinct from op then new.zone_id := public.zone_for(new.project_id, coalesce(new.loc, '')); end if;
  end if;
  return new;
end $$;
revoke execute on function public.item_zone_follow() from public;

drop trigger if exists inspection_items_zone_follow on public.inspection_items;
create trigger inspection_items_zone_follow before update of loc on public.inspection_items
  for each row execute function public.item_zone_follow();

-- a zone room made later takes the items whose text names it exactly (they were under another zone or none)
create or replace function public.zone_take_items() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'zone' and new.archived_at is null then
    update inspection_items it set zone_id = new.id
     where it.project_id = new.project_id and public.loc_zone_part(it.loc) = new.name
       and it.zone_id is distinct from new.id and it.status is distinct from 'carried';
  end if;
  return new;
end $$;
revoke execute on function public.zone_take_items() from public;
drop trigger if exists channels_zone_take_items on public.channels;
create trigger channels_zone_take_items after insert on public.channels
  for each row execute function public.zone_take_items();

-- items already filed under another zone than the room their text names (the case above)
update public.inspection_items i set zone_id = c.id
  from public.channels c
 where c.project_id = i.project_id and c.kind = 'zone' and c.archived_at is null
   and c.name = public.loc_zone_part(i.loc) and position(' · ' in coalesce(i.loc, '')) > 0
   and i.zone_id is distinct from c.id and i.status is distinct from 'carried';

create or replace function public.qc_schema() returns int language sql immutable as $$ select 24 $$;
grant execute on function public.qc_schema() to anon, authenticated;
