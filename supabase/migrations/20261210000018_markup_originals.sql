-- 018 · photo markup layers (photo markup spec, 7 Dec 2569) — approved 7 Dec 2569.
--
-- A marked-up photo is stored as the marked image (shown, exported) plus the untouched original; the report keeps the
-- link and the marks in inspections.extra -> 'mk' -> <item id> -> <shown photo path> -> {o: original path, s: shapes}.
-- The original is not in the item's photo lists, so photo_visible() must also allow it — with exactly the same rule
-- as the item it belongs to (015 contractor scope included). qc_schema() → 18.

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
      and public.item_visible(i.project_id, i.contractor_id, i.assignee_id, i.inspection_id));
$$;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 18 $$;
grant execute on function public.qc_schema() to anon, authenticated;
