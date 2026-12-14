-- 026 · split the work category "งานก่ออิฐ / ฉาบ" into "งานก่ออิฐ" (A1) and "งานฉาบ" (A2)
--       (design doc docs/design/worktype-menu-system-design-r3.md 3.1.1; client lists: pwa-util.js QCU.WORK,
--       index.html TPL / ITP_SPEC).
--
-- (1) wt_A1 keeps its id and code A1 and becomes "งานก่ออิฐ"; new wt_A2 "งานฉาบ".
-- (2) the combined category stays for old data as wt_A1A2 (code 'A1/A2', active = false): not offered for new work,
--     still found by qc_matrix for old items whose text category is "งานก่ออิฐ / ฉาบ".
-- (3) the built-in templates of the combined category (tpl_A1_1, tpl_A1_2) move to wt_A1A2 and are switched off
--     (kept: reports that used them still point at them); new built-in templates tpl_A1m_1 (งานก่ออิฐ, 7 checks,
--     hold point before plastering) and tpl_A2_1 (งานฉาบ, 6 checks).
-- No new table, no policy change (the rows are built-ins: company_id null, read by members, written by nobody).
-- Additive and re-runnable (upserts by id), also after 025 is run again. qc_schema() → 26.

-- 1. categories -------------------------------------------------------------------------------------------------------
-- the legacy row first, with a code of its own, so A1 can stay with wt_A1
insert into public.work_types (id, parent_id, is_group, code, name, boq_code, sort, active) values
  ('wt_A1A2', 'wt_A_grp', false, 'A1/A2', 'งานก่ออิฐ / ฉาบ', 'A1', 86, false)
on conflict (id) do update set parent_id = excluded.parent_id, is_group = excluded.is_group, code = excluded.code,
  name = excluded.name, boq_code = excluded.boq_code, sort = excluded.sort, active = excluded.active
  where public.work_types.company_id is null;

insert into public.work_types (id, parent_id, is_group, code, name, boq_code, sort, active) values
  ('wt_A1', 'wt_A_grp', false, 'A1', 'งานก่ออิฐ', 'A1', 80, true),
  ('wt_A2', 'wt_A_grp', false, 'A2', 'งานฉาบ', 'A2', 85, true)
on conflict (id) do update set parent_id = excluded.parent_id, is_group = excluded.is_group, code = excluded.code,
  name = excluded.name, boq_code = excluded.boq_code, sort = excluded.sort, active = excluded.active
  where public.work_types.company_id is null;

-- 2. the combined category's built-in templates: kept for old reports, not used for new ones ---------------------------
update public.checklist_templates set work_type_id = 'wt_A1A2', active = false
 where id in ('tpl_A1_1', 'tpl_A1_2') and company_id is null;

-- 3. new built-in templates ---------------------------------------------------------------------------------------------
insert into public.checklist_templates (id, work_type_id, stage_no, stage, point_type, title, active) values
  ('tpl_A1m_1', 'wt_A1', 1, 'all', 'H', 'งานก่ออิฐ', true),
  ('tpl_A2_1', 'wt_A2', 1, 'all', 'H', 'งานฉาบ', true)
on conflict (id) do update set work_type_id = excluded.work_type_id, stage_no = excluded.stage_no, stage = excluded.stage,
  point_type = excluded.point_type, title = excluded.title, active = excluded.active
  where public.checklist_templates.company_id is null;

insert into public.checklist_template_items (id, template_id, sort, text, kind, unit, ref) values
  ('tpi_A1m_1_01', 'tpl_A1m_1', 1, 'ชนิดอิฐและปูนก่อตามสเปก', 'check', null, null),
  ('tpi_A1m_1_02', 'tpl_A1m_1', 2, 'ความชื้นของอิฐก่อนก่อ', 'check', null, null),
  ('tpi_A1m_1_03', 'tpl_A1m_1', 3, 'แนวและระดับผนังตรงตามแบบ', 'check', null, null),
  ('tpi_A1m_1_04', 'tpl_A1m_1', 4, 'ตำแหน่งและขนาดช่องเปิดประตู-หน้าต่างตรงตามแบบ', 'measure', 'มม.', 'ตามแบบ'),
  ('tpi_A1m_1_05', 'tpl_A1m_1', 5, 'ดิ่งของผนังก่อ', 'check', null, null),
  ('tpi_A1m_1_06', 'tpl_A1m_1', 6, 'เสาเอ็น/ทับหลังตามแบบ ฝังเหล็กเดือยครบ', 'check', null, null),
  ('tpi_A1m_1_07', 'tpl_A1m_1', 7, 'อุดรอยต่อใต้ท้องคานและข้างเสา', 'check', null, null),
  ('tpi_A2_1_01', 'tpl_A2_1', 1, 'งานท่อในผนังตรวจผ่านก่อนฉาบ', 'check', null, null),
  ('tpi_A2_1_02', 'tpl_A2_1', 2, 'บ่มน้ำผนังก่อนฉาบ', 'check', null, null),
  ('tpi_A2_1_03', 'tpl_A2_1', 3, 'ตาข่ายกันร้าวที่รอยต่อผนัง-โครงสร้างและมุมช่องเปิด', 'check', null, null),
  ('tpi_A2_1_04', 'tpl_A2_1', 4, 'ความหนาและส่วนผสมปูนฉาบ', 'measure', 'มม.', 'ตามแบบ / ข้อกำหนดโครงการ'),
  ('tpi_A2_1_05', 'tpl_A2_1', 5, 'ระยะดิ่งและความเรียบของผนัง', 'measure', 'มม.', 'ข้อกำหนดโครงการ'),
  ('tpi_A2_1_06', 'tpl_A2_1', 6, 'ผิวฉาบเรียบ ไม่แตกร้าว ไม่กลวง', 'check', null, null)
on conflict (id) do update set template_id = excluded.template_id, sort = excluded.sort, text = excluded.text,
  kind = excluded.kind, unit = excluded.unit, ref = excluded.ref;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 26 $$;
grant execute on function public.qc_schema() to anon, authenticated;
