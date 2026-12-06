-- 010: audit trail for content edits (review 11.3)
-- After an item reaches the server, any change to what was found (check text, location, result, note,
-- work category, drawing ref) is written to item_events as kind 'edited': from_value / to_value, with the
-- field name in note. Typing produces several saves, so edits by the same person to the same field
-- within 15 minutes are folded into one event (from = first value, to = latest). If the field ends up
-- back where it started, the event is removed. Only adds: a new kind and a second trigger; the existing
-- log_item_events trigger is not touched.

alter table public.item_events drop constraint if exists item_events_kind_check;
alter table public.item_events add constraint item_events_kind_check
  check (kind in ('created','status','assign','due','recheck','recheck_conflict','deleted','edited'));

create or replace function public.log_item_edits() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  f text;
  ov text;
  nv text;
  last_ev record;
begin
  foreach f in array array['chk','loc','res','note','cat','ref'] loop
    execute format('select ($1).%I::text, ($2).%I::text', f, f) into ov, nv using old, new;
    if ov is distinct from nv then
      select id, from_value into last_ev from item_events
        where item_id = new.id and kind = 'edited' and note = f
          and actor is not distinct from auth.uid()
          and created_at > now() - interval '15 minutes'
        order by created_at desc limit 1;
      if found then
        if last_ev.from_value is not distinct from nv then
          delete from item_events where id = last_ev.id;
        else
          update item_events set to_value = nv where id = last_ev.id;
        end if;
      else
        insert into item_events(item_id, inspection_id, project_id, kind, from_value, to_value, note)
        values (new.id, new.inspection_id, new.project_id, 'edited', ov, nv, f);
      end if;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists inspection_items_edits on public.inspection_items;
create trigger inspection_items_edits after update on public.inspection_items
  for each row execute function public.log_item_edits();
