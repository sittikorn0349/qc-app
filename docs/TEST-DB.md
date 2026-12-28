# ฐานข้อมูลทดสอบ

ใช้พัฒนาและทดสอบโดยไม่แตะฐานจริง แอปหลักและ `/beta/` ใช้ฐานจริงตัวเดียวกัน จึงห้ามทดสอบเขียนข้อมูลที่ `/beta/`

## ทางที่ 1: ในเครื่อง (แนะนำ)
ต้องมี Docker, Node 20 ขึ้นไป และ `psql`

```bash
scripts/test-db.sh                                  # ครั้งแรกโหลดราว 2 GB หลังจากนั้นราว 1 นาที
python3 -m http.server 8911 --bind 127.0.0.1        # อีกหน้าต่างหนึ่ง ที่โฟลเดอร์ของแอป
```
สคริปต์พิมพ์รหัสผ่าน (สุ่มใหม่ทุกครั้ง) และลิงก์เข้าหน้า `scripts/test-login.html` เปิดลิงก์แล้วกดบทบาทที่ต้องการ แอปเปิดด้วยหน้าใหม่บนฐานทดสอบ
`scripts/test-db.sh reset` ล้างแล้วเริ่มใหม่ · `scripts/test-db.sh stop` หยุด

## ทางที่ 2: โปรเจกต์ Supabase ชื่อ `qc-test` (ทดสอบหลายเครื่อง)
สร้างโปรเจกต์ใหม่ คนละตัวกับของจริง เปิด email sign-in แล้ว
```bash
export TEST_DB='postgresql://postgres:<รหัส>@db.<ref ของ qc-test>.supabase.co:5432/postgres'
for f in supabase/migrations/*.sql; do echo "== $f"; psql "$TEST_DB" -v ON_ERROR_STOP=1 -f "$f" || break; done
psql "$TEST_DB" -v pw='<ตั้งรหัสให้บัญชีทดสอบ>' -f scripts/seed-test.sql
```
เปิด `http://localhost:8911/scripts/test-login.html` แล้วใส่ URL และ publishable key ของ `qc-test` (ไม่มีไฟล์เลข 028 ไม่ใช่ข้อผิดพลาด) · bucket ทั้งสองสร้างโดย migration แล้ว

## บัญชีและข้อมูล
| บัญชี | บทบาท |
|---|---|
| pm@qc.test | คุณสมศักดิ์ · PM |
| inspector@qc.test | วิศวกรสมชาย · ผู้ตรวจ |
| inspector2@qc.test | วิศวกรอำนาจ · ผู้ตรวจ |
| foreman@qc.test | โฟร์แมนวิชัย · โฟร์แมน เห็นเฉพาะชั้น 2–3 |

`scripts/seed-test.sql` ใส่โครงการ "อาคารพักอาศัย 8 ชั้น" ตามบอร์ด J0-Data (วันนี้ = วันที่รัน) รันซ้ำได้ เริ่มโครงการตัวอย่างใหม่ และหยุดเองถ้าพบผู้ใช้จริงในฐาน

## ทำงานอย่างไร
- `pwa-shell-online.js` ใช้ `localStorage['qc-dev-cfg']` (`{"url","key"}`) แทนฐานจริง เฉพาะเมื่อ hostname เป็น `localhost` หรือ `127.0.0.1` บน github.io ไม่มีผล (`tests/devcfg.e2e.js`)
- กลับไปฐานจริง: ปุ่มในหน้า `test-login.html`
- `scripts/deploy.sh` ไม่คัดลอก `scripts/` ขึ้นเว็บ

## ข้อห้าม
- ไม่ commit รหัสผ่านหรือคีย์ · ไม่ใช้ข้อมูลลูกค้าจริง · ไม่ชี้แอปหลักหรือ beta มาที่ฐานทดสอบ
- เมื่อรวม PR #6 (CSP) แล้ว เบราว์เซอร์จะกันการต่อฐานทดสอบ: เวลาทดสอบให้เติม `http://127.0.0.1:54321 ws://127.0.0.1:54321` ใน `connect-src` และ `http://127.0.0.1:54321` ใน `img-src` ของ `index.html` ในเครื่องเท่านั้น ไม่ต้อง commit
