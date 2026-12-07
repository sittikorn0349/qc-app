-- 012: (1) plan task details get real columns, (2) the database says which migration it is at
--
-- (1) Until now the task details (category, responsible, unit, quantity, note, "finish when inspected") were kept
--     as one {"$d":{...}} element inside preds, the predecessor list (to avoid a schema change). They move to their
--     own columns here, and preds keeps only real predecessors. The app reads the columns when the server is at 12+
--     and still understands $d from devices that have not updated yet (the server copies it across on save).
-- (2) qc_schema() returns the number of the latest migration applied, so a deploy can refuse to ship code that needs
--     a newer database, and the app can hide what the server cannot store yet. Every later migration redefines it.

alter table public.plan_tasks
  add column if not exists cat text,
  add column if not exists resp text,
  add column if not exists unit text,
  add column if not exists qty numeric,
  add column if not exists note text,
  add column if not exists auto_mode text check (auto_mode is null or auto_mode in ('insp'));

-- move existing details out of preds ($d is an element of the preds array: [{"id":..},{"$d":{"cat":..}}])
with x as (
  select t.id, (select e->'$d' from jsonb_array_elements(t.preds) e where jsonb_typeof(e) = 'object' and e ? '$d' limit 1) d
    from public.plan_tasks t where jsonb_typeof(t.preds) = 'array'
)
update public.plan_tasks t set
  cat  = coalesce(t.cat,  nullif(x.d->>'cat', '')),
  resp = coalesce(t.resp, nullif(x.d->>'resp', '')),
  unit = coalesce(t.unit, nullif(x.d->>'unit', '')),
  qty  = coalesce(t.qty, case when btrim(coalesce(x.d->>'qty', '')) ~ '^-?[0-9]+(\.[0-9]+)?$' then btrim(x.d->>'qty')::numeric end),
  note = coalesce(t.note, nullif(concat_ws(' · ', nullif(x.d->>'note', ''),
           case when btrim(coalesce(x.d->>'qty', '')) <> '' and btrim(x.d->>'qty') !~ '^-?[0-9]+(\.[0-9]+)?$' then 'ปริมาณ: ' || btrim(x.d->>'qty') end), '')),
  auto_mode = coalesce(t.auto_mode, case when x.d->>'auto' = 'insp' then 'insp' end),
  preds = coalesce((select jsonb_agg(e) from jsonb_array_elements(t.preds) e where not (jsonb_typeof(e) = 'object' and e ? '$d')), '[]'::jsonb)
from x where x.id = t.id and x.d is not null;

-- a device that has not updated yet still sends {"$d":..} in preds: copy it into the columns and keep preds clean
create or replace function public.plan_task_details_in() returns trigger
language plpgsql as $$
declare d jsonb;
begin
  if jsonb_typeof(new.preds) = 'array' then
    select e->'$d' into d from jsonb_array_elements(new.preds) e where jsonb_typeof(e) = 'object' and e ? '$d' limit 1;
    if d is not null then
      new.cat := nullif(d->>'cat', ''); new.resp := nullif(d->>'resp', ''); new.unit := nullif(d->>'unit', '');
      new.qty := case when btrim(coalesce(d->>'qty', '')) ~ '^-?[0-9]+(\.[0-9]+)?$' then btrim(d->>'qty')::numeric end;
      new.note := nullif(concat_ws(' · ', nullif(d->>'note', ''),
        case when btrim(coalesce(d->>'qty', '')) <> '' and btrim(d->>'qty') !~ '^-?[0-9]+(\.[0-9]+)?$' then 'ปริมาณ: ' || btrim(d->>'qty') end), '');
      new.auto_mode := case when d->>'auto' = 'insp' then 'insp' end;
      new.preds := coalesce((select jsonb_agg(e) from jsonb_array_elements(new.preds) e where not (jsonb_typeof(e) = 'object' and e ? '$d')), '[]'::jsonb);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists plan_tasks_details_in on public.plan_tasks;
create trigger plan_tasks_details_in before insert or update on public.plan_tasks
  for each row execute function public.plan_task_details_in();

create or replace function public.qc_schema() returns int language sql immutable as $$ select 12 $$;
grant execute on function public.qc_schema() to anon, authenticated;
