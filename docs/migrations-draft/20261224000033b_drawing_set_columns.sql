-- DRAFT ONLY — not in supabase/migrations, not run anywhere. Do not apply to the live database.
-- Drawing-set import (pwa-drawset.js): the columns the auto-classifier fills, as an addendum to the
-- drawing register draft 033 (branch claude/bluebeam-gap-w9-w11, PR #2). Reconcile names with 033 before
-- moving either file into supabase/migrations. Until this ships the app keeps the set on the device
-- (IndexedDB "qc-drawset", one record per project) and nothing here is required.
--
-- Assumes 033 created public.drawing_sheets (id, project_id text, sheet_no, name, rev, asset_path, ...).

alter table public.drawing_sheets
  add column if not exists source_file text,                 -- file name of the imported PDF
  add column if not exists source_page int,                  -- page number inside that file
  add column if not exists discipline text,                  -- สถาปัตย์ / โครงสร้าง / ไฟฟ้า / สุขาภิบาล / ปรับอากาศ / ...
  add column if not exists floor text,                       -- '1'..'99', 'F' ฐานราก, 'R' หลังคา, '' unknown
  add column if not exists kind text,                        -- แปลน / รูปตัด / รูปด้าน / แบบขยาย / รายการประกอบแบบ / ...
  add column if not exists qc_cats text[] not null default '{}',  -- QCU.WORK codes (S1..S6, A1..A8, M1, M2, X1)
  add column if not exists confidence real,                  -- classifier confidence 0..1 at import
  add column if not exists read_by text check (read_by in ('text','ocr','none','person')),
  add column if not exists confirmed boolean not null default false;

create index if not exists drawing_sheets_class_idx on public.drawing_sheets (project_id, discipline, floor);

-- Company-editable prefix rules (e.g. 'EE' → ไฟฟ้า). One row per project; the app falls back to its defaults.
create table if not exists public.drawing_rules (
  project_id text primary key,
  rules jsonb not null default '{}'::jsonb,                 -- { "PREFIX": "หมวด", ... }
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.drawing_rules enable row level security;
create policy drawing_rules_read on public.drawing_rules for select using (public.can_see_project(project_id));
create policy drawing_rules_write on public.drawing_rules for all
  using (public.can_manage_project(project_id)) with check (public.can_manage_project(project_id));
