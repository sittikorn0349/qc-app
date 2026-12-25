-- 033: photos sent in a message can be opened by the people who can read that message.
-- Until now photo_visible() knew photos of checks, of requests and of documents, not of messages (006): the sender saw the
-- picture, everyone else an empty frame. The foreman's readiness photos and signed acknowledgement (new front end, PR 1.9) are
-- sent as messages. Additive: nothing that was visible is hidden. qc_schema() → 33.
create index if not exists messages_photos_idx on public.messages using gin (photos);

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
  or public.doc_file_visible(path);
$$;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 33 $$;
grant execute on function public.qc_schema() to anon, authenticated;
