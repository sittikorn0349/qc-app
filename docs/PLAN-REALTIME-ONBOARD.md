# แผนปรับปรุงหลังผลทดสอบ 6–7 ธ.ค. 2569 (ไฟล์แนบ 3d009fcf)

- [x] เฟส 0: migration 009/010/011 รันแล้ว (7 ธ.ค.)
- [x] เฟส 2: S-curve/เร็ว-ช้า เทียบแผนฐาน · ป้ายวงแหวนโซน + ความคืบหน้าตามแผนแยก · qc-build วันที่·commit (beta v28)
- [x] 1.1 Realtime: re-subscribe on visibilitychange / online
- [x] 1.2 Heartbeat ~20 s: channel state not joined / no reply → reconnect
- [x] 1.3 "ลองส่งอีกครั้ง" on a message still "รอส่ง" after 5 s
- [x] 1.4 App-level connection indicator (ออนไลน์ / กำลังซิงก์ / ขาดการเชื่อมต่อ / สดไม่ทำงาน)
- [x] 3.1 Menu by permission: hide แผนงาน and custom-form builder for accounts without pl_edit / form rights
- [x] 3.2 First-use checklist (ส่งรายงานแรก / คุยในจุดตรวจ / เชิญทีม), dismissable
- [x] 3.3 Project templates on new project (zones + starter plan)
- [x] 3.4 Help by role (PM / วิศวกร QC / ผู้รับเหมา) — short pages in-app
- [x] Tests, SW bump, beta mirror (qc-build), report
- 1.5 and เฟส 4 = real-device / pilot tests by the user (not code)

## รอบต่อไป (คำขอ 7 ธ.ค. 09:54)
- [x] Publish beta v29 (beta suite, push)
- [x] A. Beta installable as an app on phones / PCs / Mac: own manifest (name "QC (ทดสอบ)", scope /qc-app/beta/), install button + per-platform steps (Android, iPhone/iPad, Mac Safari, Chrome/Edge desktop)
- [x] B1. Lint gate: ESLint (no-redeclare, no-func-assign, no-dupe-keys, no-undef with globals, no-shadow of functions) on all app files; fix findings; run in runall
- [x] B2. ทุกไฟล์ผ่าน tsc JSDoc + `tsc --checkJs --noEmit` file by file: start pwa-util.js, pwa-plan.js
- [x] C. (pwa-app.js 2,137 → 1,274 บรรทัด + pwa-app-plan.js + pwa-app-admin.js) Split pwa-app.js into modules (shared context object), one module at a time, full suite after each
