# แนวทางแก้ไขโครงสร้างโค้ด (ไฟล์แนบ 42a7be29, 7 ธ.ค. 2569) — สถานะ

1. Migration ไปพร้อมโค้ดเสมอ
   - [x] 009/010/011 รันบน production แล้ว (7 ธ.ค.)
   - [x] migration 012 รันบน production แล้ว (7 ธ.ค. 13:20) · qc_schema()=12 · ทดสอบบันทึก/อ่านรายละเอียดงานผ่านแอปจริงแล้ว
   - [x] scripts/deploy.sh: (1) เช็กว่า DB ตาม migration ล่าสุดหรือยัง (ผ่าน qc_schema ด้วย publishable key) (2) lint+tsc (3) ทดสอบ DB (PGlite) + e2e (4) mirror beta / push — หยุดทันทีถ้าข้อใดไม่ผ่าน · ไม่มีรหัสผ่าน DB ในสคริปต์
   - [x] frontend: อ่าน qc_schema() ครั้งเดียว ซ่อนฟีเจอร์ที่ backend ยังไม่รองรับ (011 ใช้ probe อยู่แล้ว)
2. ฟิลด์ใน `preds`
   - [x] migration 012: คอลัมน์ cat, unit, qty, note, auto_mode, resp ใน plan_tasks + ย้ายข้อมูลจาก `{$d:{...}}` ใน preds (รูปแบบจริงคือ element ใน array ไม่ใช่ key ระดับบน) — ไม่รันจนได้รับอนุญาต
   - [x] client: เขียนคอลัมน์จริงเมื่อ server รองรับ (qc_schema ≥ 12) · อ่านคอลัมน์ก่อน fallback `$d` (shim)
3. แยก pwa-app.js ตามโดเมน
   - [x] pwa-app-plan.js, pwa-app-admin.js (ทำแล้ว)
   - [x] pwa-app-chat.js (ห้องแชท, คอมโพสเซอร์, ข้อความ, thread ของจุดตรวจ)
   - [x] pwa-app-zones.js (บอร์ดโซน, วงแหวน, การ์ดรายงาน, zone panel)
   - [x] pwa-app-notify.js (แจ้งเตือน, งานของฉัน, ปฏิทิน, ค้นหา)
4. [x] คอมเมนต์ contract ของฟังก์ชันตัดสินใจ: msVerdict, statusOf, heldBy/reqHolds, planAuto, QCPlan.schedule, hand-off, refPct
5. [x] ทดสอบครบ, SW bump, beta mirror, push, รายงาน
