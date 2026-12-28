# ตั้งค่าสำรองข้อมูลรายวัน

ทุกคืนราวตี 2 ระบบคัดลอกฐานข้อมูล รูป และแบบ ไปเก็บที่ Cloudflare R2 ในรูปที่เข้ารหัสแล้ว
**ห้ามส่งกุญแจลับหรือรหัสผ่านทางแชท อีเมล หรือใส่ลง repo** ใส่ได้เฉพาะช่อง Secrets ของ GitHub และโปรแกรมเก็บรหัสผ่านของตัวเอง

## 1. กุญแจ 2 ชุด (เจ้าของทำ 1 ชุด · IT ทำ 1 ชุด บนเครื่องของตัวเอง)

ติดตั้ง [age](https://github.com/FiloSottile/age/releases) แล้วสั่ง

    age-keygen -o qc-backup.key

- บรรทัด `Public key: age1…` เปิดเผยได้ ใช้ในข้อ 4
- ไฟล์ `qc-backup.key` คือกุญแจลับ เก็บในโปรแกรมเก็บรหัสผ่าน และสำเนาอีกที่หนึ่งนอกเครื่อง ไม่ต้องส่งให้ใคร
- กุญแจชุดใดชุดหนึ่งเปิดไฟล์สำรองได้ ถ้าหายทั้งสองชุด ไม่มีใครเปิดไฟล์สำรองได้อีก

## 2. ที่เก็บไฟล์ (Cloudflare → R2)

1. สร้าง bucket ชื่อ `qc-backup` แบบ Standard และไม่เปิดสาธารณะ
2. Settings → Bucket lock rules เพิ่ม 2 กฎ เพื่อกันไฟล์สำรองถูกลบแม้กุญแจ R2 รั่ว
   - prefix `db/weekly/` เก็บ 50 วัน
   - prefix `db/monthly/` เก็บ 360 วัน
   - ห้ามล็อกทั้ง bucket เพราะงานรายคืนต้องแก้ไฟล์อื่นได้
3. สร้าง R2 API token แบบ Object Read & Write เฉพาะ bucket นี้ จะได้ Access Key ID, Secret Access Key และ endpoint

## 3. ฝั่ง Supabase (โปรเจกต์ที่ใช้งานจริง)

1. Connect → Session pooler คัดลอก connection string (port 5432) แล้วใส่รหัสผ่านฐานข้อมูลแทน `[YOUR-PASSWORD]`
   ถ้ารหัสมีอักขระพิเศษ เช่น `@ : / #` ต้องแปลงเป็นรหัส URL ก่อน
2. หน้าตั้งค่า Storage → S3 สร้าง access key และจด endpoint กับ region

## 4. ใส่ใน GitHub (Settings → Secrets and variables → Actions → New repository secret)

| ชื่อ | ใส่อะไร |
|---|---|
| `SUPABASE_DB_URL` | connection string จากข้อ 3.1 |
| `BACKUP_AGE_RECIPIENT` | public key สองบรรทัด: ของเจ้าของ และของ IT |
| `BACKUP_FILES_PASSWORD` | รหัสสุ่มยาวอย่างน้อย 32 ตัว บรรทัดเดียว **ใส่แล้วห้ามเปลี่ยน** |
| `RCLONE_CONFIG` | ข้อความด้านล่าง เติมค่าใน `<…>` |
| `LINE_TOKEN`, `LINE_TO` | ไม่บังคับ: แจ้งทาง LINE เมื่อสำรองไม่สำเร็จ |

    [sbs3]
    type = s3
    provider = Other
    access_key_id = <Supabase key id>
    secret_access_key = <Supabase secret>
    endpoint = https://<project-ref>.storage.supabase.co/storage/v1/s3
    region = <region ของโปรเจกต์>
    force_path_style = true

    [dest]
    type = s3
    provider = Cloudflare
    access_key_id = <R2 key id>
    secret_access_key = <R2 secret>
    endpoint = https://<account-id>.r2.cloudflarestorage.com
    region = auto
    no_check_bucket = true

## 5. ลองครั้งแรก

1. Actions → backup → Run workflow ต้องขึ้นสีเขียว และบรรทัดสุดท้ายเป็น `backup <วันที่> done`
   ถ้าขึ้นคำเตือน `NOTHING was backed up` แปลว่ายังไม่ได้ใส่ secret
2. กู้คืนลงโปรเจกต์ทดสอบด้วย `scripts/restore.sh` หนึ่งครั้งต่อกุญแจหนึ่งชุด แล้วบันทึกใน [restore-log.md](restore-log.md)
   สำรองที่ยังไม่เคยกู้คืนได้จริง ยังนับว่าใช้ไม่ได้
