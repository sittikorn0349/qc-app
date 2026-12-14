-- 029 · "ชั้น" as data of its own on a sub-item (add-ons doc docs/design/worktype-addons-A1-A7.md, A7 next phase)
--
-- channels.level int: null = whole building (ทั้งอาคาร) · 0 = foundation (ฐานราก) · 1..98 = floor N · 99 = roof ·
-- negative = basement. Used to sort sub-items by floor, the "by floor" menu, and "data from the previous floor" (A6).
--
-- (1) the column (nullable, no default) + a range check.
-- (2) set once from the names of existing zones, the same single pattern as the client (pwa-util.js QCU.FLOOR.parse):
--     "ชั้น <n>" → n · "ใต้ดิน <n>" / "B<n>" → -n · ฐานราก / เสาเข็ม / ตอม่อ / คานคอดิน → 0 · หลังคา / ดาดฟ้า → 99.
--     After that a rename does not change the floor (it is edited on the sub-item's settings page).
-- (3) a new zone (a row that does not exist yet) inserted without a level (ensure_channels, an older app) gets it read from its name the same way.
-- The client reads level only from 29 on (qc_schema() >= 29) and sends it only then; before, it reads the name.
-- No policy change: the column is covered by the existing channel policies (ch_manage to write, members to read).
-- Additive and re-runnable.

alter table public.channels add column if not exists level int;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'channels_level_range') then
    alter table public.channels add constraint channels_level_range check (level is null or level between -9 and 99);
  end if;
end $$;

create or replace function public.qc_level_of(name text) returns int language sql immutable as $$
  select case
    when name ~ 'ชั้น\s*[0-9]{1,2}([^0-9]|$)' then least(98, (substring(name from 'ชั้น\s*([0-9]{1,2})'))::int)
    when name ~ 'ใต้ดิน\s*[0-9]{1,2}([^0-9]|$)' then -greatest(1, least(9, (substring(name from 'ใต้ดิน\s*([0-9]{1,2})'))::int))
    when name ~ '(^|\s)B[0-9]{1,2}([^0-9]|$)' then -greatest(1, least(9, (substring(name from '(?:^|\s)B([0-9]{1,2})'))::int))
    when name ~ '(ฐานราก|เสาเข็ม|ตอม่อ|คานคอดิน)' then 0
    when name ~ '(หลังคา|ดาดฟ้า)' then 99
    else null end
$$;
grant execute on function public.qc_level_of(text) to authenticated;

-- (2) once: only rows that have no level yet (a second run leaves edited floors alone)
update public.channels set level = public.qc_level_of(name)
 where kind = 'zone' and level is null and public.qc_level_of(name) is not null;

-- (3) new zones without a level
create or replace function public.channels_level_default() returns trigger language plpgsql as $$
begin
  -- an upsert of an existing row also passes here: its null is a choice (whole building), not "not set"
  if new.kind = 'zone' and new.level is null and not exists (select 1 from public.channels c where c.id = new.id) then
    new.level := public.qc_level_of(new.name);
  end if;
  return new;
end $$;
drop trigger if exists channels_level_default on public.channels;
create trigger channels_level_default before insert on public.channels
  for each row execute function public.channels_level_default();

create or replace function public.qc_schema() returns int language sql immutable as $$ select 29 $$;
grant execute on function public.qc_schema() to anon, authenticated;
