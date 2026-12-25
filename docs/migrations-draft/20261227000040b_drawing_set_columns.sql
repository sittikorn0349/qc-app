-- DRAFT ONLY — not in supabase/migrations, not run anywhere. Do not apply to the live database.
-- Drawing-set import (pwa-drawset.js): what the auto-classifier fills, on top of the drawing register draft 040
-- (20261227000040_drawings.sql, PR #21; numbered 033 before that: drawings + drawing_revisions). Run it after 040;
-- the IT work order folds it into 040 when that file is moved into supabase/migrations. Who may add or change a sheet is
-- decided by 040 (adding needs dw_upload, which a site foreman does not have). Until then the app keeps the set on the
-- device (IndexedDB "qc-drawset").
--   drawings           one sheet: discipline, kind, floor as read, QC work codes, confirmed, cancelled
--   drawing_revisions  one edition of it: which page of which imported file, how it was read
--   drawing_rules      number prefix → discipline, one list for the company (one database = one company)
alter table public.drawings
  add column if not exists discipline text not null default 'อื่นๆ',
  add column if not exists kind text not null default 'อื่นๆ',
  add column if not exists floor_key text not null default '',      -- '1'… · 'B1' · 'F' foundation · 'R' roof · '' unknown (floor_id links the level channel)
  add column if not exists qc_cats text[] not null default '{}',    -- QCU.WORK codes (S1..S6, A1..A8, M1, M2, X1)
  add column if not exists confirmed boolean not null default false,
  add column if not exists cancelled_at timestamptz;                -- not in a newer full set and cancelled by a person

-- in a full set many sheets share a name ("แบบขยายคาน"); the number is what is unique
alter table public.drawings drop constraint if exists drawings_project_id_name_key;
create unique index if not exists drawings_project_no_key on public.drawings (project_id, sheet_no) where sheet_no <> '' and cancelled_at is null;
create unique index if not exists drawings_project_name_key on public.drawings (project_id, name) where sheet_no = '';
create index if not exists drawings_class_idx on public.drawings (project_id, discipline, floor_key);

alter table public.drawing_revisions
  add column if not exists source_file text,                        -- name of the imported PDF; asset = its one stored copy
  add column if not exists source_page int not null default 1 check (source_page >= 1),
  add column if not exists rev_date text,                           -- as printed in the title block
  add column if not exists confidence real check (confidence between 0 and 1),
  add column if not exists read_by text check (read_by in ('text','ocr','none','person'));

create table if not exists public.drawing_rules (
  prefix     text primary key check (prefix ~ '^[A-Z]{1,3}$'),
  discipline text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) default auth.uid()
);
alter table public.drawing_rules enable row level security;
drop policy if exists drawing_rules_read on public.drawing_rules;
create policy drawing_rules_read on public.drawing_rules for select to authenticated using (true);
drop policy if exists drawing_rules_write on public.drawing_rules;
create policy drawing_rules_write on public.drawing_rules for all to authenticated using (public.is_org_admin()) with check (public.is_org_admin());
grant select, insert, update, delete on public.drawing_rules to authenticated;
