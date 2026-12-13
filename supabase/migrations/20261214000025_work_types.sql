-- 025 · work categories × zones × plan × checklist forms (design doc "หมวดงาน × พื้นที่ × แผนงาน × แบบฟอร์มเช็กลิสต์",
--       step B) — doc docs/PLAN-WORKTYPES.md.
--
-- (1) work_types: the category list of the app (QCU.WORK in pwa-util.js) on the server: groups S / A / M / X and the
--     categories S1–S6, A1, A3–A8, A, M1, M2, X1 with the same codes and names. company_id null = built-in (read by
--     every signed-in user, written by nobody); company_id = 1 = the company's own (read by company members, written
--     by org admins). is_group tells a group row (S) from a category row: group "A" and category "A" share the code.
-- (2) checklist_templates + checklist_template_items: the checklists of index.html (TPL) split into the stages of
--     TPL_STAGE (one template per stage, or one 'all' template), measured checks (ITP_SPEC) as kind 'measure' with
--     unit and reference. Editing = a new version: copy_template_version(id) copies a template for the company at
--     version + 1 and deactivates the company's older copy; items of an inactive company template are frozen.
-- (3) project_criteria: the numbers of a measured check for one project (min / max / target, unit, reference),
--     shared by every member instead of each phone's localStorage 'qc-itp:<project>'. Read: can_see_project;
--     write: ins_create or pl_edit.
-- (4) new nullable columns: plan_tasks.work_type_id, inspections.work_type_id / location_id / template_id /
--     template_version, inspection_items.work_type_id / template_item_id (the tables keep their table-level grants).
-- (5) qc_matrix(p): zone × category counts for the QC status matrix (tasks, open items, late items, hold point open).
-- Additive only, re-runnable (seed rows are upserted by id). qc_schema() → 25.

-- 0. helper ---------------------------------------------------------------------------------------------------------
-- one company per deployment (006): its members are the people who joined it, plus org readers (ceo / admin)
create or replace function public.is_company_member() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_org_reader() or exists (select 1 from profiles where id = auth.uid() and joined) $$;
revoke execute on function public.is_company_member() from public, anon;
grant execute on function public.is_company_member() to authenticated;

-- 1. work types -----------------------------------------------------------------------------------------------------
create table if not exists public.work_types (
  id         text primary key default ('wt_' || replace(gen_random_uuid()::text, '-', '')),
  company_id int references public.company(id) on delete cascade,       -- null = built-in
  parent_id  text references public.work_types(id) on delete set null,  -- the group (S / A / M / X)
  is_group   boolean not null default false,
  code       text not null check (btrim(code) <> ''),
  name       text not null check (btrim(name) <> ''),
  boq_code   text not null default '',
  sort       int  not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
-- unique (company, code); nulls (built-ins) count as one company here
create unique index if not exists work_types_code_idx on public.work_types (coalesce(company_id, 0), is_group, code);
alter table public.work_types enable row level security;
drop policy if exists work_types_select on public.work_types;
create policy work_types_select on public.work_types for select to authenticated
  using (company_id is null or public.is_company_member());
drop policy if exists work_types_write on public.work_types;
create policy work_types_write on public.work_types for all to authenticated
  using (company_id is not null and public.is_org_admin()) with check (company_id is not null and public.is_org_admin());
grant select, insert, update, delete on public.work_types to authenticated;

insert into public.work_types (id, parent_id, is_group, code, name, boq_code, sort) values
  ('wt_S_grp', null, true, 'S', 'งานโครงสร้าง', 'S', 0),
  ('wt_S1', 'wt_S_grp', false, 'S1', 'งานเสาเข็ม', 'S1', 10),
  ('wt_S2', 'wt_S_grp', false, 'S2', 'งานดิน / ฐานราก', 'S2', 20),
  ('wt_S3', 'wt_S_grp', false, 'S3', 'แบบหล่อ / นั่งร้าน', 'S3', 30),
  ('wt_S4', 'wt_S_grp', false, 'S4', 'เหล็กเสริม', 'S4', 40),
  ('wt_S5', 'wt_S_grp', false, 'S5', 'คอนกรีต', 'S5', 50),
  ('wt_S6', 'wt_S_grp', false, 'S6', 'งานโครงสร้างเหล็ก', 'S6', 60),
  ('wt_A_grp', null, true, 'A', 'งานสถาปัตย์', 'A', 70),
  ('wt_A1', 'wt_A_grp', false, 'A1', 'งานก่ออิฐ / ฉาบ', 'A1', 80),
  ('wt_A3', 'wt_A_grp', false, 'A3', 'งานกันซึม', 'A3', 90),
  ('wt_A4', 'wt_A_grp', false, 'A4', 'งานพื้น / กระเบื้อง', 'A4', 100),
  ('wt_A5', 'wt_A_grp', false, 'A5', 'งานฝ้าเพดาน', 'A5', 110),
  ('wt_A6', 'wt_A_grp', false, 'A6', 'งานประตู-หน้าต่าง', 'A6', 120),
  ('wt_A7', 'wt_A_grp', false, 'A7', 'งานสี', 'A7', 130),
  ('wt_A8', 'wt_A_grp', false, 'A8', 'งานหลังคา', 'A8', 140),
  ('wt_A', 'wt_A_grp', false, 'A', 'งานสถาปัตย์ / อื่นๆ', 'A', 150),
  ('wt_M_grp', null, true, 'M', 'งานระบบ', 'M', 160),
  ('wt_M1', 'wt_M_grp', false, 'M1', 'งานไฟฟ้า', 'M1', 170),
  ('wt_M2', 'wt_M_grp', false, 'M2', 'งานสุขาภิบาล', 'M2', 180),
  ('wt_X_grp', null, true, 'X', 'ส่งมอบ', 'X', 190),
  ('wt_X1', 'wt_X_grp', false, 'X1', 'ตรวจรับก่อนส่งมอบ', 'X1', 200)
on conflict (id) do update set parent_id = excluded.parent_id, is_group = excluded.is_group, code = excluded.code,
  name = excluded.name, boq_code = excluded.boq_code, sort = excluded.sort
  where public.work_types.company_id is null;

-- 2. checklist templates ----------------------------------------------------------------------------------------------
create table if not exists public.checklist_templates (
  id           text primary key default ('tpl_' || replace(gen_random_uuid()::text, '-', '')),
  company_id   int references public.company(id) on delete cascade,      -- null = built-in
  work_type_id text not null references public.work_types(id) on delete cascade,
  stage_no     int  not null default 1,                                  -- order of the stages of one category
  stage        text not null default 'all',                              -- 'all' = the category has no stages
  point_type   text not null default '-' check (point_type in ('H','W','R','-')),
  title        text not null default '',
  version      int  not null default 1 check (version >= 1),
  active       boolean not null default true,
  copied_from  text references public.checklist_templates(id) on delete set null,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now()
);
create unique index if not exists checklist_templates_ver_idx
  on public.checklist_templates (coalesce(company_id, 0), work_type_id, stage, version);
create index if not exists checklist_templates_wt_idx on public.checklist_templates (work_type_id, stage_no);

create table if not exists public.checklist_template_items (
  id             text primary key default ('tpi_' || replace(gen_random_uuid()::text, '-', '')),
  template_id    text not null references public.checklist_templates(id) on delete cascade,
  sort           int  not null default 0,
  text           text not null check (btrim(text) <> ''),
  kind           text not null default 'check' check (kind in ('check','measure','doc')),
  unit           text,
  ref            text,
  photo_required boolean not null default false,
  source_id      text   -- the built-in item this one was copied from (through every version), so criteria can follow
);
create index if not exists checklist_template_items_tpl_idx on public.checklist_template_items (template_id, sort);

create or replace function public.template_company(t text) returns int
language sql stable security definer set search_path = public as $$ select company_id from checklist_templates where id = t $$;
create or replace function public.template_visible(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from checklist_templates where id = t and (company_id is null or public.is_company_member())) $$;
revoke execute on function public.template_company(text), public.template_visible(text) from public, anon;
grant execute on function public.template_company(text), public.template_visible(text) to authenticated;

alter table public.checklist_templates enable row level security;
drop policy if exists templates_select on public.checklist_templates;
create policy templates_select on public.checklist_templates for select to authenticated
  using (company_id is null or public.is_company_member());
drop policy if exists templates_write on public.checklist_templates;
create policy templates_write on public.checklist_templates for all to authenticated
  using (company_id is not null and public.is_org_admin()) with check (company_id is not null and public.is_org_admin());
grant select, insert, update, delete on public.checklist_templates to authenticated;

alter table public.checklist_template_items enable row level security;
drop policy if exists template_items_select on public.checklist_template_items;
create policy template_items_select on public.checklist_template_items for select to authenticated
  using (public.template_visible(template_id));
drop policy if exists template_items_write on public.checklist_template_items;
create policy template_items_write on public.checklist_template_items for all to authenticated
  using (public.template_company(template_id) is not null and public.is_org_admin())
  with check (public.template_company(template_id) is not null and public.is_org_admin());
grant select, insert, update, delete on public.checklist_template_items to authenticated;

-- a version in use stays as it was: items of an inactive company template cannot change (copy a new version instead)
create or replace function public.guard_template_item() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text := coalesce(new.template_id, old.template_id);
begin
  if auth.uid() is not null and (exists (select 1 from checklist_templates where id = t and not active)
     or (tg_op = 'UPDATE' and old.template_id is distinct from new.template_id
         and exists (select 1 from checklist_templates where id = old.template_id and not active))) then
    raise exception 'this template version is closed; copy a new version to edit it';
  end if;
  return coalesce(new, old);
end $$;
revoke execute on function public.guard_template_item() from public;
drop trigger if exists checklist_template_items_guard on public.checklist_template_items;
create trigger checklist_template_items_guard before insert or update or delete on public.checklist_template_items
  for each row execute function public.guard_template_item();

insert into public.checklist_templates (id, work_type_id, stage_no, stage, point_type, title) values
  ('tpl_S1_1', 'wt_S1', 1, 'ก่อนทำ', 'H', 'งานเสาเข็ม · ก่อนทำ'),
  ('tpl_S1_2', 'wt_S1', 2, 'ระหว่างทำ', 'W', 'งานเสาเข็ม · ระหว่างทำ'),
  ('tpl_S1_3', 'wt_S1', 3, 'หลังทำ (ก่อนทำฐานราก)', 'H', 'งานเสาเข็ม · หลังทำ (ก่อนทำฐานราก)'),
  ('tpl_S2_1', 'wt_S2', 1, 'all', '-', 'งานดิน / ฐานราก'),
  ('tpl_S3_1', 'wt_S3', 1, 'all', '-', 'แบบหล่อ / นั่งร้าน'),
  ('tpl_S4_1', 'wt_S4', 1, 'all', '-', 'เหล็กเสริม'),
  ('tpl_S5_1', 'wt_S5', 1, 'ก่อนเท', 'H', 'คอนกรีต · ก่อนเท'),
  ('tpl_S5_2', 'wt_S5', 2, 'ระหว่างเท', 'W', 'คอนกรีต · ระหว่างเท'),
  ('tpl_S5_3', 'wt_S5', 3, 'หลังเท', '-', 'คอนกรีต · หลังเท'),
  ('tpl_S6_1', 'wt_S6', 1, 'all', '-', 'งานโครงสร้างเหล็ก'),
  ('tpl_A1_1', 'wt_A1', 1, 'ก่ออิฐ (ก่อนฉาบ)', 'H', 'งานก่ออิฐ / ฉาบ · ก่ออิฐ (ก่อนฉาบ)'),
  ('tpl_A1_2', 'wt_A1', 2, 'ฉาบ', '-', 'งานก่ออิฐ / ฉาบ · ฉาบ'),
  ('tpl_A3_1', 'wt_A3', 1, 'all', '-', 'งานกันซึม'),
  ('tpl_A4_1', 'wt_A4', 1, 'all', '-', 'งานพื้น / กระเบื้อง'),
  ('tpl_A5_1', 'wt_A5', 1, 'ก่อนปิดแผ่น', 'H', 'งานฝ้าเพดาน · ก่อนปิดแผ่น'),
  ('tpl_A5_2', 'wt_A5', 2, 'หลังปิดแผ่น', '-', 'งานฝ้าเพดาน · หลังปิดแผ่น'),
  ('tpl_A6_1', 'wt_A6', 1, 'all', '-', 'งานประตู-หน้าต่าง'),
  ('tpl_A7_1', 'wt_A7', 1, 'all', '-', 'งานสี'),
  ('tpl_A8_1', 'wt_A8', 1, 'all', '-', 'งานหลังคา'),
  ('tpl_A_1', 'wt_A', 1, 'all', '-', 'งานสถาปัตย์ / อื่นๆ'),
  ('tpl_M1_1', 'wt_M1', 1, 'ก่อนปิดผนัง / ฝ้า', 'H', 'งานไฟฟ้า · ก่อนปิดผนัง / ฝ้า'),
  ('tpl_M1_2', 'wt_M1', 2, 'หลังเดินสาย', '-', 'งานไฟฟ้า · หลังเดินสาย'),
  ('tpl_M2_1', 'wt_M2', 1, 'ก่อนฝัง / ปิด', 'H', 'งานสุขาภิบาล · ก่อนฝัง / ปิด'),
  ('tpl_M2_2', 'wt_M2', 2, 'หลังติดตั้ง', '-', 'งานสุขาภิบาล · หลังติดตั้ง'),
  ('tpl_X1_1', 'wt_X1', 1, 'all', '-', 'ตรวจรับก่อนส่งมอบ')
on conflict (id) do update set work_type_id = excluded.work_type_id, stage_no = excluded.stage_no, stage = excluded.stage,
  point_type = excluded.point_type, title = excluded.title
  where public.checklist_templates.company_id is null;

insert into public.checklist_template_items (id, template_id, sort, text, kind, unit, ref) values
  ('tpi_S1_1_01', 'tpl_S1_1', 1, 'ชนิด ขนาด ความยาว และใบรับรองเข็มตรงตามแบบ', 'check', null, null),
  ('tpi_S1_1_02', 'tpl_S1_1', 2, 'ผังตำแหน่งเข็ม / หมุดอ้างอิงถูกต้อง', 'check', null, null),
  ('tpi_S1_2_01', 'tpl_S1_2', 1, 'แนวดิ่งของเข็ม', 'check', null, null),
  ('tpi_S1_2_02', 'tpl_S1_2', 2, 'บันทึกการตอก (จำนวนครั้ง / ระยะจม) หรือความลึกเจาะ', 'check', null, null),
  ('tpi_S1_3_01', 'tpl_S1_3', 1, 'ระยะหนีศูนย์ของเข็มไม่เกินที่กำหนด', 'measure', 'มม.', 'ตามแบบ / ข้อกำหนดโครงการ'),
  ('tpi_S1_3_02', 'tpl_S1_3', 2, 'ระดับตัดหัวเข็มตามแบบ', 'measure', 'มม.', 'ตามแบบ'),
  ('tpi_S2_1_01', 'tpl_S2_1', 1, 'ผังและขนาดหลุมฐานรากตรงตามแบบ', 'check', null, null),
  ('tpi_S2_1_02', 'tpl_S2_1', 2, 'ระดับก้นหลุมตามแบบ', 'measure', 'มม.', 'ตามแบบ'),
  ('tpi_S2_1_03', 'tpl_S2_1', 3, 'ตำแหน่งหัวเข็มหนีศูนย์ไม่เกินที่กำหนด', 'measure', 'มม.', 'ตามแบบ / ข้อกำหนดโครงการ'),
  ('tpi_S2_1_04', 'tpl_S2_1', 4, 'ตัดหัวเข็มได้ระดับ หัวเข็มสะอาด', 'check', null, null),
  ('tpi_S2_1_05', 'tpl_S2_1', 5, 'ทรายรองพื้นบดอัดแน่น', 'check', null, null),
  ('tpi_S2_1_06', 'tpl_S2_1', 6, 'คอนกรีตหยาบความหนาตามแบบ', 'check', null, null),
  ('tpi_S3_1_01', 'tpl_S3_1', 1, 'ขนาดและระดับแบบหล่อตรงตามแบบ', 'check', null, null),
  ('tpi_S3_1_02', 'tpl_S3_1', 2, 'แบบหล่อแข็งแรง ค้ำยันมั่นคง ไม่รั่วซึม', 'check', null, null),
  ('tpi_S3_1_03', 'tpl_S3_1', 3, 'ระยะดิ่งและแนวฉากถูกต้อง', 'measure', 'มม.', 'ข้อกำหนดโครงการ'),
  ('tpi_S3_1_04', 'tpl_S3_1', 4, 'ทาน้ำมันหรือสารกันติดแบบหล่อแล้ว', 'check', null, null),
  ('tpi_S3_1_05', 'tpl_S3_1', 5, 'นั่งร้านมั่นคง มีราวกันตกและตาข่ายกันของตก', 'check', null, null),
  ('tpi_S3_1_06', 'tpl_S3_1', 6, 'ภายในแบบหล่อสะอาดก่อนเท', 'check', null, null),
  ('tpi_S4_1_01', 'tpl_S4_1', 1, 'ชนิด ขนาด และจำนวนเหล็กเสริมตรงตามแบบ', 'check', null, null),
  ('tpi_S4_1_02', 'tpl_S4_1', 2, 'ระยะห่างเหล็กปลอก/เหล็กลูกตั้งตรงตามแบบ', 'measure', 'มม.', 'ตามแบบ'),
  ('tpi_S4_1_03', 'tpl_S4_1', 3, 'ระยะหุ้มคอนกรีต (ลูกปูน) เพียงพอ', 'measure', 'มม.', 'ตามแบบ · วสท. 1008-38'),
  ('tpi_S4_1_04', 'tpl_S4_1', 4, 'ระยะต่อทาบและระยะฝังตรงตามมาตรฐาน', 'measure', 'มม.', 'ตามแบบ · วสท. 1008-38'),
  ('tpi_S4_1_05', 'tpl_S4_1', 5, 'ผูกเหล็กแน่นหนา ไม่เคลื่อนที่', 'check', null, null),
  ('tpi_S4_1_06', 'tpl_S4_1', 6, 'เหล็กสะอาด ไม่มีสนิมขุยหรือคราบน้ำมัน', 'check', null, null),
  ('tpi_S5_1_01', 'tpl_S5_1', 1, 'แบบหล่อและเหล็กเสริมตรวจผ่านแล้วก่อนเท', 'check', null, null),
  ('tpi_S5_1_02', 'tpl_S5_1', 2, 'ใบส่งของ กำลังอัดและค่ายุบตัวตรงตามกำหนด', 'measure', 'ซม.', 'ค่ายุบตัวตามข้อกำหนดโครงการ'),
  ('tpi_S5_2_01', 'tpl_S5_2', 1, 'เก็บตัวอย่างก้อนคอนกรีต / ทดสอบค่ายุบตัว', 'measure', 'ซม.', 'ค่ายุบตัวตามข้อกำหนดโครงการ'),
  ('tpi_S5_2_02', 'tpl_S5_2', 2, 'เท และจี้เขย่าคอนกรีตถูกวิธี', 'check', null, null),
  ('tpi_S5_2_03', 'tpl_S5_2', 3, 'รอยต่อก่อสร้างและระดับผิวสำเร็จถูกต้อง', 'check', null, null),
  ('tpi_S5_3_01', 'tpl_S5_3', 1, 'ผิวคอนกรีตเรียบ ไม่เป็นรวงผึ้ง', 'check', null, null),
  ('tpi_S5_3_02', 'tpl_S5_3', 2, 'บ่มคอนกรีตตามกำหนด', 'check', null, null),
  ('tpi_S6_1_01', 'tpl_S6_1', 1, 'ชนิด เกรด และใบรับรองเหล็กรูปพรรณตรงตามแบบ', 'check', null, null),
  ('tpi_S6_1_02', 'tpl_S6_1', 2, 'ขนาดหน้าตัดตรงตามแบบ', 'check', null, null),
  ('tpi_S6_1_03', 'tpl_S6_1', 3, 'รอยเชื่อมเต็ม ไม่มีรูพรุนหรือรอยแตก', 'check', null, null),
  ('tpi_S6_1_04', 'tpl_S6_1', 4, 'สลักเกลียว ขนาด จำนวน และการขันแน่นตามแบบ', 'check', null, null),
  ('tpi_S6_1_05', 'tpl_S6_1', 5, 'แนว ระดับ และดิ่งของโครงสร้างเหล็ก', 'check', null, null),
  ('tpi_S6_1_06', 'tpl_S6_1', 6, 'สีกันสนิมครบตามจำนวนชั้นที่กำหนด', 'check', null, null),
  ('tpi_A1_1_01', 'tpl_A1_1', 1, 'แนวและระดับผนังตรงตามแบบ', 'check', null, null),
  ('tpi_A1_1_02', 'tpl_A1_1', 2, 'ตำแหน่งและขนาดช่องเปิดประตู-หน้าต่างตรงตามแบบ', 'measure', 'มม.', 'ตามแบบ'),
  ('tpi_A1_1_03', 'tpl_A1_1', 3, 'ระยะดิ่งและความเรียบของผนัง', 'measure', 'มม.', 'ข้อกำหนดโครงการ'),
  ('tpi_A1_1_04', 'tpl_A1_1', 4, 'เสาเอ็น/ทับหลังตามแบบ ฝังเหล็กเดือยครบ', 'check', null, null),
  ('tpi_A1_1_05', 'tpl_A1_1', 5, 'ความชื้นของอิฐก่อนก่อ-ฉาบ', 'check', null, null),
  ('tpi_A1_2_01', 'tpl_A1_2', 1, 'ความหนาและส่วนผสมปูนฉาบ', 'measure', 'มม.', 'ตามแบบ / ข้อกำหนดโครงการ'),
  ('tpi_A1_2_02', 'tpl_A1_2', 2, 'ผิวฉาบเรียบ ไม่แตกร้าว ไม่กลวง', 'check', null, null),
  ('tpi_A3_1_01', 'tpl_A3_1', 1, 'ผิวรองรับสะอาด แห้ง ไม่มีรอยร้าว', 'check', null, null),
  ('tpi_A3_1_02', 'tpl_A3_1', 2, 'ทากันซึมขึ้นผนังตามความสูงที่กำหนด', 'check', null, null),
  ('tpi_A3_1_03', 'tpl_A3_1', 3, 'เสริมตาข่ายที่มุมและรอบท่อ', 'check', null, null),
  ('tpi_A3_1_04', 'tpl_A3_1', 4, 'จำนวนชั้นกันซึมตามสเปก', 'check', null, null),
  ('tpi_A3_1_05', 'tpl_A3_1', 5, 'ทดสอบขังน้ำตามเวลาที่กำหนด ไม่รั่วซึม', 'check', null, null),
  ('tpi_A4_1_01', 'tpl_A4_1', 1, 'วัสดุ รุ่น สี ล็อต ตรงตามสเปก', 'check', null, null),
  ('tpi_A4_1_02', 'tpl_A4_1', 2, 'ระดับพื้นและความลาดเอียงลงท่อระบายตามแบบ', 'measure', 'มม.', 'ตามแบบ'),
  ('tpi_A4_1_03', 'tpl_A4_1', 3, 'เคาะไม่มีเสียงโปร่ง', 'check', null, null),
  ('tpi_A4_1_04', 'tpl_A4_1', 4, 'แนวร่องและยาแนวตรง เต็ม', 'check', null, null),
  ('tpi_A4_1_05', 'tpl_A4_1', 5, 'ขอบ มุม และรอบท่อเรียบร้อย', 'check', null, null),
  ('tpi_A5_1_01', 'tpl_A5_1', 1, 'งานระบบเหนือฝ้าเสร็จและตรวจผ่านก่อนปิดฝ้า', 'check', null, null),
  ('tpi_A5_1_02', 'tpl_A5_1', 2, 'ระยะโครงคร่าวและการยึดตามสเปก', 'check', null, null),
  ('tpi_A5_1_03', 'tpl_A5_1', 3, 'ระดับฝ้าตามแบบ', 'measure', 'มม.', 'ตามแบบ'),
  ('tpi_A5_1_04', 'tpl_A5_1', 4, 'ช่องเซอร์วิสตามแบบ', 'check', null, null),
  ('tpi_A5_2_01', 'tpl_A5_2', 1, 'รอยต่อเรียบ ไม่แอ่น ไม่แตก', 'check', null, null),
  ('tpi_A5_2_02', 'tpl_A5_2', 2, 'ตำแหน่งดวงโคม / หัวจ่ายตรงแบบ', 'check', null, null),
  ('tpi_A6_1_01', 'tpl_A6_1', 1, 'ขนาดและตำแหน่งตรงตามแบบ', 'check', null, null),
  ('tpi_A6_1_02', 'tpl_A6_1', 2, 'ดิ่งและฉากของวงกบ', 'check', null, null),
  ('tpi_A6_1_03', 'tpl_A6_1', 3, 'ซีลกันน้ำรอบวงกบ', 'check', null, null),
  ('tpi_A6_1_04', 'tpl_A6_1', 4, 'อุปกรณ์ครบ เปิด-ปิดสนิท', 'check', null, null),
  ('tpi_A6_1_05', 'tpl_A6_1', 5, 'ทดสอบน้ำรั่ว (บานภายนอก)', 'check', null, null),
  ('tpi_A7_1_01', 'tpl_A7_1', 1, 'ผิวแห้งตามความชื้นที่กำหนด ซ่อมรอยร้าวแล้ว', 'check', null, null),
  ('tpi_A7_1_02', 'tpl_A7_1', 2, 'สีรองพื้นถูกชนิด', 'check', null, null),
  ('tpi_A7_1_03', 'tpl_A7_1', 3, 'จำนวนเที่ยวตามสเปก', 'check', null, null),
  ('tpi_A7_1_04', 'tpl_A7_1', 4, 'สีตรงรหัสที่กำหนด', 'check', null, null),
  ('tpi_A7_1_05', 'tpl_A7_1', 5, 'ผิวสม่ำเสมอ ไม่ด่าง ไม่ไหลย้อย', 'check', null, null),
  ('tpi_A8_1_01', 'tpl_A8_1', 1, 'ขนาดและระยะโครงหลังคา / จันทัน / แป ตรงตามแบบ', 'check', null, null),
  ('tpi_A8_1_02', 'tpl_A8_1', 2, 'รอยเชื่อม / จุดยึดโครงหลังคาแข็งแรง', 'check', null, null),
  ('tpi_A8_1_03', 'tpl_A8_1', 3, 'สีกันสนิมโครงหลังคาครบ', 'check', null, null),
  ('tpi_A8_1_04', 'tpl_A8_1', 4, 'วัสดุมุงตรงสเปก ยึดตามคำแนะนำผู้ผลิต', 'check', null, null),
  ('tpi_A8_1_05', 'tpl_A8_1', 5, 'ครอบ แฟลชชิ่ง และรางน้ำเรียบร้อย', 'check', null, null),
  ('tpi_A8_1_06', 'tpl_A8_1', 6, 'ทดสอบฉีดน้ำ ไม่รั่วซึม', 'check', null, null),
  ('tpi_A_1_01', 'tpl_A_1', 1, 'ขนาดและตำแหน่งตรงตามแบบสถาปัตย์', 'check', null, null),
  ('tpi_A_1_02', 'tpl_A_1', 2, 'ระดับพื้นและความลาดเอียงถูกต้อง', 'measure', 'มม.', 'ตามแบบ'),
  ('tpi_A_1_03', 'tpl_A_1', 3, 'วัสดุและสีตรงตามที่กำหนด', 'check', null, null),
  ('tpi_A_1_04', 'tpl_A_1', 4, 'ประตู-หน้าต่างใช้งานได้ ปิดสนิท', 'check', null, null),
  ('tpi_A_1_05', 'tpl_A_1', 5, 'ผิวงานและรอยต่อเรียบร้อย', 'check', null, null),
  ('tpi_A_1_06', 'tpl_A_1', 6, 'ความสะอาดและการป้องกันความเสียหาย', 'check', null, null),
  ('tpi_M1_1_01', 'tpl_M1_1', 1, 'ขนาดสายไฟและท่อร้อยสายตรงตามแบบ', 'check', null, null),
  ('tpi_M1_1_02', 'tpl_M1_1', 2, 'ตำแหน่งกล่องสวิตช์ ปลั๊ก ดวงโคม', 'check', null, null),
  ('tpi_M1_1_03', 'tpl_M1_1', 3, 'เดินท่อ ยึดท่อ และข้อต่อเรียบร้อย', 'check', null, null),
  ('tpi_M1_2_01', 'tpl_M1_2', 1, 'ต่อลงดินและวัดค่าความต้านทานฉนวน', 'measure', 'MΩ', 'มาตรฐานการติดตั้งทางไฟฟ้า วสท.'),
  ('tpi_M1_2_02', 'tpl_M1_2', 2, 'ตู้ควบคุม เบรกเกอร์ และป้ายระบุวงจรครบ', 'check', null, null),
  ('tpi_M1_2_03', 'tpl_M1_2', 3, 'ทดสอบการทำงานของวงจรทั้งหมด', 'check', null, null),
  ('tpi_M2_1_01', 'tpl_M2_1', 1, 'ชนิดและขนาดท่อ/ข้อต่อตรงตามแบบ', 'check', null, null),
  ('tpi_M2_1_02', 'tpl_M2_1', 2, 'ความลาดเอียงท่อน้ำทิ้งตามกำหนด', 'measure', '%', 'ตามแบบ'),
  ('tpi_M2_1_03', 'tpl_M2_1', 3, 'การเชื่อมต่อท่อไม่รั่วซึม', 'check', null, null),
  ('tpi_M2_1_04', 'tpl_M2_1', 4, 'ทดสอบแรงดันท่อน้ำดี', 'measure', 'บาร์', 'ข้อกำหนดโครงการ'),
  ('tpi_M2_2_01', 'tpl_M2_2', 1, 'ทดสอบการไหล/อุดตันของท่อน้ำทิ้ง', 'check', null, null),
  ('tpi_M2_2_02', 'tpl_M2_2', 2, 'ตำแหน่งและระดับสุขภัณฑ์ ตะแกรงระบายน้ำถูกต้อง', 'check', null, null),
  ('tpi_X1_1_01', 'tpl_X1_1', 1, 'ผนัง ไม่ร้าว ไม่มีรอยเปื้อน', 'check', null, null),
  ('tpi_X1_1_02', 'tpl_X1_1', 2, 'พื้น เรียบ ไม่โปร่ง ยาแนวเต็ม', 'check', null, null),
  ('tpi_X1_1_03', 'tpl_X1_1', 3, 'ฝ้า เรียบ ไม่แอ่น ไม่มีคราบน้ำ', 'check', null, null),
  ('tpi_X1_1_04', 'tpl_X1_1', 4, 'สี สม่ำเสมอ ไม่ด่าง', 'check', null, null),
  ('tpi_X1_1_05', 'tpl_X1_1', 5, 'ประตู-หน้าต่าง เปิด-ปิดสนิท อุปกรณ์ครบ', 'check', null, null),
  ('tpi_X1_1_06', 'tpl_X1_1', 6, 'สุขภัณฑ์ใช้งานได้ ไม่รั่ว', 'check', null, null),
  ('tpi_X1_1_07', 'tpl_X1_1', 7, 'ไฟ ปลั๊ก สวิตช์ ใช้งานได้ครบ', 'check', null, null),
  ('tpi_X1_1_08', 'tpl_X1_1', 8, 'ความสะอาดก่อนส่งมอบ', 'check', null, null)
on conflict (id) do update set template_id = excluded.template_id, sort = excluded.sort, text = excluded.text,
  kind = excluded.kind, unit = excluded.unit, ref = excluded.ref;

-- copy a template (built-in or the company's) to the company's next version, with its items; the company's older
-- copies of that category + stage are switched off (kept: reports that used them still point at them)
create or replace function public.copy_template_version(template_id text) returns text
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare t checklist_templates; v int; nid text := 'tpl_' || replace(gen_random_uuid()::text, '-', '');
begin
  if not public.is_org_admin() then raise exception 'only an org admin edits checklists' using errcode = '42501'; end if;
  select * into t from checklist_templates c where c.id = copy_template_version.template_id;
  if not found then raise exception 'template not found'; end if;
  perform 1 from checklist_templates c where c.company_id = 1 and c.work_type_id = t.work_type_id and c.stage = t.stage for update;
  select greatest(t.version, coalesce(max(c.version), 0)) + 1 into v
    from checklist_templates c where c.work_type_id = t.work_type_id and c.stage = t.stage;
  update checklist_templates c set active = false
   where c.company_id = 1 and c.work_type_id = t.work_type_id and c.stage = t.stage and c.active;
  insert into checklist_templates (id, company_id, work_type_id, stage_no, stage, point_type, title, version, active, copied_from)
  values (nid, 1, t.work_type_id, t.stage_no, t.stage, t.point_type, t.title, v, true, t.id);
  insert into checklist_template_items (template_id, sort, text, kind, unit, ref, photo_required, source_id)
  select nid, i.sort, i.text, i.kind, i.unit, i.ref, i.photo_required, coalesce(i.source_id, i.id)
    from checklist_template_items i where i.template_id = t.id order by i.sort;
  return nid;
end $$;
revoke execute on function public.copy_template_version(text) from public, anon;
grant execute on function public.copy_template_version(text) to authenticated;

-- 3. project criteria (replaces the per-phone localStorage 'qc-itp:<project>') -------------------------------------
create table if not exists public.project_criteria (
  project_id       text not null references public.projects(id) on delete cascade,
  template_item_id text not null references public.checklist_template_items(id) on delete cascade,
  min              numeric,
  max              numeric,
  target           numeric,
  unit             text,
  ref              text,
  updated_by       uuid default auth.uid(),
  updated_at       timestamptz not null default now(),
  primary key (project_id, template_item_id),
  check (min is null or max is null or min <= max)
);
alter table public.project_criteria enable row level security;
create or replace function public.can_set_criteria(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_perm(p, 'ins_create') or public.has_perm(p, 'pl_edit') $$;
revoke execute on function public.can_set_criteria(text) from public, anon;
grant execute on function public.can_set_criteria(text) to authenticated;
drop policy if exists criteria_select on public.project_criteria;
create policy criteria_select on public.project_criteria for select to authenticated using (public.can_see_project(project_id));
drop policy if exists criteria_insert on public.project_criteria;
create policy criteria_insert on public.project_criteria for insert to authenticated
  with check (public.can_set_criteria(project_id)
              and exists (select 1 from checklist_template_items i where i.id = template_item_id));   -- one the writer can read
drop policy if exists criteria_update on public.project_criteria;
create policy criteria_update on public.project_criteria for update to authenticated
  using (public.can_set_criteria(project_id)) with check (public.can_set_criteria(project_id));
drop policy if exists criteria_delete on public.project_criteria;
create policy criteria_delete on public.project_criteria for delete to authenticated using (public.can_set_criteria(project_id));
grant select, insert, update, delete on public.project_criteria to authenticated;

create or replace function public.stamp_criteria() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then new.updated_by := auth.uid(); end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.stamp_criteria() from public;
drop trigger if exists project_criteria_stamp on public.project_criteria;
create trigger project_criteria_stamp before insert or update on public.project_criteria
  for each row execute function public.stamp_criteria();

-- 4. links from the plan, reports and items (nullable; the tables keep their table-level grants from 001 / 006) -----
alter table public.plan_tasks       add column if not exists work_type_id     text references public.work_types(id) on delete set null;
alter table public.inspections      add column if not exists work_type_id     text references public.work_types(id) on delete set null;
alter table public.inspections      add column if not exists location_id      text references public.channels(id) on delete set null;
alter table public.inspections      add column if not exists template_id      text references public.checklist_templates(id) on delete set null;
alter table public.inspections      add column if not exists template_version int;
alter table public.inspection_items add column if not exists work_type_id     text references public.work_types(id) on delete set null;
alter table public.inspection_items add column if not exists template_item_id text references public.checklist_template_items(id) on delete set null;
create index if not exists plan_tasks_work_type_idx on public.plan_tasks (project_id, work_type_id);
create index if not exists inspections_work_type_idx on public.inspections (project_id, work_type_id);
create index if not exists inspection_items_work_type_idx on public.inspection_items (project_id, work_type_id);

-- 5. QC status matrix: zone × category ------------------------------------------------------------------------------
-- Runs as the caller, so every row it counts is one the caller may read (contractor scope included).
--   tasks      plan tasks of the zone (plan_tasks.channel_id) with that category
--   open_items fix / bad items not yet closed (not approved, not carried, recheck not ok) of live reports; zone =
--              the item's zone, else the report's location; category = the item's, else the report's, else the
--              built-in category whose name is the item's text category (old reports)
--   late_items open items past their due date
--   held       a hold-point inspection request on one of those tasks is not passed yet
-- zone_id null = "ไม่ระบุโซน". Rows without a category are left out.
create or replace function public.qc_matrix(p text)
returns table (zone_id text, work_type_id text, tasks int, open_items int, late_items int, held boolean)
language plpgsql stable set search_path = public as $$
#variable_conflict use_column
begin
  if not public.can_see_project(p) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  with t as (
    select pt.channel_id z, pt.work_type_id w, count(*)::int n,
           bool_or(exists (select 1 from inspection_requests r where r.task_id = pt.id and r.hold
                                                                and r.status in ('requested','accepted','failed'))) h
      from plan_tasks pt
     where pt.project_id = p and pt.work_type_id is not null and pt.id not like 'pcal\_%'
     group by 1, 2),
  i as (
    select coalesce(it.zone_id, ins.location_id) z,
           coalesce(it.work_type_id, ins.work_type_id,
                    (select w.id from work_types w where w.company_id is null and not w.is_group
                       and w.name = nullif(btrim(it.cat), '') limit 1)) w,
           count(*)::int n, (count(*) filter (where it.due_date < current_date))::int l
      from inspection_items it join inspections ins on ins.id = it.inspection_id and ins.deleted_at is null
     where it.project_id = p and it.res in ('fix','bad') and coalesce(it.rres, '') <> 'ok'
       and coalesce(it.status, '') not in ('approved','carried')
     group by 1, 2)
  select coalesce(t.z, i.z), coalesce(t.w, i.w), coalesce(t.n, 0), coalesce(i.n, 0), coalesce(i.l, 0), coalesce(t.h, false)
    from t full join i on coalesce(t.z, '') = coalesce(i.z, '') and t.w = i.w
   where coalesce(t.w, i.w) is not null
   order by 1 nulls last, 2;
end $$;
revoke execute on function public.qc_matrix(text) from public, anon;
grant execute on function public.qc_matrix(text) to authenticated;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 25 $$;
grant execute on function public.qc_schema() to anon, authenticated;
