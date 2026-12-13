# หมวดงาน × พื้นที่ × แผนงาน × แบบฟอร์มเช็กลิสต์ — ขั้น B (ฐานข้อมูล)

Migration: `supabase/migrations/20261214000025_work_types.sql` (qc_schema() = 25) · เทสต์: บล็อก `[025 …]` ใน `supabase/tests/rls.test.mjs`

ขั้น A (ฝั่งแอป: `QCU.WORK`, `TPL`, `TPL_STAGE`, `ITP_SPEC`, ตารางสถานะ #/matrix) ทำไปแล้ว ขั้น B นี้ย้ายรายการเดียวกันขึ้นเซิร์ฟเวอร์ **ยังไม่ได้ต่อเข้ากับแอป**

## ตาราง

| ตาราง / ฟังก์ชัน | เก็บอะไร |
|---|---|
| `work_types` | หมวดงาน: กลุ่ม S / A / M / X (`is_group`) และหมวด S1–S6, A1, A3–A8, A, M1, M2, X1 รหัสและชื่อตรงกับ `QCU.WORK` (id = `wt_<code>`, กลุ่ม = `wt_<code>_grp`) · `company_id` ว่าง = ของระบบ, `1` = ของบริษัท · `boq_code`, `sort`, `active` |
| `checklist_templates` | แบบฟอร์มเช็กลิสต์ต่อหมวด × ขั้นตอน (`stage`, `stage_no`) · หมวดที่ไม่มีขั้นตอนมีแบบเดียว `stage = 'all'` · `point_type` H/W/R/- (ขั้น "ก่อน…" = H, "ระหว่าง…" = W) · `version`, `active`, `copied_from` · id ของระบบ = `tpl_<code>_<stage_no>` |
| `checklist_template_items` | ข้อตรวจ: `text`, `kind` (check / measure / doc), `unit`, `ref`, `photo_required`, `source_id` (ข้อของระบบที่ข้อนี้คัดลอกมา) · ข้อที่อยู่ใน `ITP_SPEC` = measure พร้อมหน่วยและที่มาของเกณฑ์ · id ของระบบ = `tpi_<code>_<stage_no>_<ลำดับ>` |
| `project_criteria` | เกณฑ์ตัวเลขของโครงการต่อข้อตรวจ: `min`, `max`, `target`, `unit`, `ref`, ใครแก้ล่าสุด — แทน localStorage `qc-itp:<project>` ของแต่ละเครื่อง |
| คอลัมน์ใหม่ (ว่างได้) | `plan_tasks.work_type_id` · `inspections.work_type_id / location_id (ห้องโซน) / template_id / template_version` · `inspection_items.work_type_id / template_item_id` |
| `qc_matrix(p)` | ตารางสถานะ QC: โซน × หมวด → `tasks`, `open_items`, `late_items`, `held` |
| `copy_template_version(id)` | คัดลอกแบบฟอร์มเป็นเวอร์ชันถัดไปของบริษัท |

## กติกา

- **ของระบบ** (company_id ว่าง): ทุกคนที่ล็อกอินอ่านได้ ไม่มีใครแก้ได้ (แก้ได้ทาง migration เท่านั้น — รัน 025 ซ้ำจะ upsert ตาม id)
- **ของบริษัท**: อ่านได้เฉพาะสมาชิกบริษัท (`profiles.joined` หรือ ceo/admin) · เขียนได้เฉพาะ org admin (`is_org_admin()`) · รหัสหมวดห้ามซ้ำในบริษัทเดียวกัน
- **แก้แบบฟอร์ม = เวอร์ชันใหม่**: `copy_template_version` (org admin) สร้างสำเนาของบริษัทที่ version+1 พร้อมข้อตรวจ และปิด (`active = false`) สำเนาเก่าของบริษัทในหมวด+ขั้นตอนเดียวกัน · แบบเก่าไม่ถูกลบ (รายงานที่ใช้ไปแล้วยังอ้างถึงได้) และข้อตรวจของแบบที่ปิดแล้วแก้ไม่ได้ · แบบของระบบไม่เปลี่ยน
- **เกณฑ์โครงการ**: อ่าน = `can_see_project` · เขียน/ลบ = ผู้มีสิทธิ์ `ins_create` หรือ `pl_edit` (เฮดแมน/ผู้ดูอ่านอย่างเดียว) · min ต้องไม่เกิน max
- **qc_matrix** ทำงานด้วยสิทธิ์ของผู้เรียก (RLS เดิมรวมขอบเขตผู้รับเหมาช่วงมีผล) และปฏิเสธคนนอกโครงการ
  - งานในแผน: `plan_tasks.channel_id` × `work_type_id`
  - จุดค้าง: ข้อ fix/bad ที่ยังไม่ approved / carried / ตรวจซ้ำผ่าน ของรายงานที่ไม่ถูกลบ · โซน = โซนของข้อ หรือ `location_id` ของรายงาน · หมวด = ของข้อ → ของรายงาน → ชื่อหมวดของระบบที่ตรงกับข้อความ `cat` (รายงานเก่า)
  - เลยกำหนด = จุดค้างที่ `due_date` ผ่านไปแล้ว · `held` = มีคำขอตรวจแบบจุดหยุด (hold) ของงานในช่องนั้นที่ยังไม่ผ่าน
  - `zone_id` ว่าง = "ไม่ระบุโซน" · แถวที่ไม่รู้หมวดไม่แสดง

## แอปควรใช้อย่างไร (ขั้นถัดไป — ยังไม่ได้ทำ)

1. เมื่อ `qc_schema() >= 25` อ่าน `work_types` + `checklist_templates` (active) + items มาเก็บไว้ใช้ออฟไลน์ แทน `QCU.WORK` / `TPL` / `TPL_STAGE` / `ITP_SPEC` ที่ฝังในโค้ด (ยังใช้ของในโค้ดเป็นค่าสำรองเมื่อออฟไลน์หรือเซิร์ฟเวอร์เก่า) · ถ้าบริษัทมีสำเนาที่ active ของหมวด+ขั้นตอนเดียวกัน ให้ใช้สำเนานั้นแทนของระบบ
2. รายงานใหม่: บันทึก `work_type_id`, `location_id` (ห้องโซน), `template_id`, `template_version` · แต่ละข้อบันทึก `template_item_id` (และ `work_type_id` ถ้าต่างจากหัวรายงาน) — คอลัมน์ `cat` แบบข้อความยังเขียนต่อไปเพื่อรายงานเก่า/PDF
3. งานในแผน: ตั้ง `plan_tasks.work_type_id` จากหมวดที่เลือก (ตอนนี้เดาจากชื่องาน)
4. เกณฑ์ตัวเลข: อ่าน/upsert `project_criteria` (key = โครงการ + `template_item_id`) แทน `qc-itp:<project>` · ย้ายค่าที่อยู่ใน localStorage ขึ้นครั้งแรก (เฉพาะคนที่มีสิทธิ์เขียน) · ถ้าใช้แบบของบริษัท ให้หาเกณฑ์ด้วย `source_id` ด้วย
5. หน้า #/matrix: เรียก `qc_matrix(project)` เมื่อออนไลน์ แทนการนับจากข้อมูลในเครื่อง

## ที่ยังเหลือ

- ต่อแอปตามข้อด้านบน (ขั้น C) และหน้าจอให้ org admin เพิ่มหมวด/แก้แบบฟอร์ม (ใช้ `copy_template_version`)
- ชื่อเรียกอื่นของหมวด (ALIAS ใน `QCU.WORK.norm`) ยังไม่อยู่บนเซิร์ฟเวอร์ — `qc_matrix` จับคู่รายงานเก่าด้วยชื่อหมวดตรงตัวเท่านั้น · ยังไม่ได้ย้อนเติม `work_type_id` ให้ข้อมูลเก่า
- ยังไม่ตรวจว่า `inspections.location_id` เป็นห้องโซนของโครงการเดียวกัน (มีแค่ FK ไปที่ `channels`)
- เกณฑ์ที่ตั้งไว้กับข้อของแบบเวอร์ชันเก่าไม่ย้ายตามอัตโนมัติ (มี `source_id` ไว้ให้แอปหรือ migration ถัดไปใช้)
- kind `doc` และ `photo_required` ยังไม่มีในแบบของระบบ (ทุกข้อเป็น check/measure) — บริษัทเพิ่มเองได้ในสำเนาของตน
