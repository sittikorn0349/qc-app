# ระยะเก็บข้อมูลและการลบโครงการ (migration 047)

- เก็บ 10 ปีหลังวันส่งมอบงาน (ผู้ดูแลบริษัทปรับจำนวนปีได้) โครงการที่ยังไม่มีวันส่งมอบงานเก็บไปเรื่อย ๆ
- ไม่มีการลบเองเมื่อครบกำหนด: ก่อนครบ 90 วันแอปแจ้งผู้ดูแล ผู้ดูแลพิมพ์ชื่อโครงการเพื่อยืนยัน แล้วรออีก 30 วัน (เปลี่ยนใจได้)
- โครงการที่ตั้ง "ห้ามลบ (มีคดี)" ลบไม่ได้
- รายงานที่ลงนามแล้วไม่ถูกล้างออกจากถังขยะ รายงานที่ยังไม่ลงนามถูกล้างหลัง 30 วันตามเวลาของเซิร์ฟเวอร์

## For IT: deleting an agreed project

1. Check the last backup, and keep one copy of the full export of the project for the customer if they ask.
2. With the service key: `select * from purge_project('<project id>');` It refuses unless the admin agreed, the 30 days are over, the
   time is up and there is no legal hold. It deletes the rows and returns the paths of the files.
3. Delete those paths from the bucket `inspection-photos` with the Storage API (not with SQL: the files would stay).
4. `purge_log` keeps what was deleted, when and who agreed.
