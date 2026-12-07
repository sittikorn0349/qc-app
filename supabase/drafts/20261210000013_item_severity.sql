-- 013 · severity of a failed check (consolidated fix list, item 12) — DRAFT, not applied. Move to migrations/ once approved.
--
-- (1) inspection_items.severity: '' (not set) | 'minor' | 'major' | 'critical' (stop work).
-- (2) Only people with the new permission 'ins_critical' may set 'critical', so "critical" keeps its meaning (no
--     "critical inflation"). Default: PM only (owner/admin have '*'). Not the QC role: a plain foreman member falls back
--     to the QC role (user_roles), which would hand it to every foreman. Admins can add it to a role in role settings.
--     Anyone who may edit the item can set minor/major or clear it.
-- (3) qc_schema() → 13 (the app turns the severity picker on only when the server says 13 or later).
-- Additive only: no existing column changes, old app versions keep working (they never send severity).

alter table public.inspection_items
  add column if not exists severity text not null default ''
  check (severity in ('', 'minor', 'major', 'critical'));

update public.roles set perms = array_append(perms, 'ins_critical')
 where id = 'pm' and not ('ins_critical' = any(perms));

create or replace function public.item_severity_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.severity = 'critical'
     and (tg_op = 'INSERT' or old.severity is distinct from 'critical')
     and not public.has_perm(new.project_id, 'ins_critical') then
    raise exception 'only people allowed to (ins_critical, PM by default) may mark an item critical' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists item_severity_guard on public.inspection_items;
create trigger item_severity_guard before insert or update of severity on public.inspection_items
  for each row execute function public.item_severity_guard();

create or replace function public.qc_schema() returns int language sql immutable as $$ select 13 $$;
grant execute on function public.qc_schema() to anon, authenticated;
