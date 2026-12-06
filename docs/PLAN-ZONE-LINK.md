# แผนงาน ↔ โซนงาน ↔ รายงาน (คำขอ 7 ธ.ค. 2569)

User request (Thai):
1. ลบแชทในห้องโซนงาน
2. แผนงานเชื่อมกับโซนงานเพื่อจัดการโดยอัตโนมัติ
3. รายงานตรวจงาน: เพิ่มปุ่มเลือกโซน และเลือกงาน/หมวดจากแผนงาน
4. แผนงานต้องมีข้อมูลละเอียดและเชื่อมต่อให้เป็นอัตโนมัติ

## Plan (status)
- [x] 1. Zone board: remove the old zone-message section (`.zb-old` in pwa-app.js zoneBoard). Zone rooms have no composer already. Server messages are kept (no deletion without explicit OK).
- [x] 3. Report form header (index.html): "โซน" select (sets zone of every item that has none, and of new items) + "งานจากแผน" picker: plan tasks grouped by their summary task (หมวด), filtered by chosen zone (task.channel_id). Picking sets meta.work = task name, meta.task = task id, zone from the task. Stored in meta (jsonb, no schema change).
- [x] 4. Task details (no migration: new fields packed into preds `$x` via pwa-plan.js XF, same as pre-008 fallback):
      cat (หมวดงาน), unit/qty, note, auto ('insp' = เสร็จเมื่อรายงานที่ผูกตรวจผ่านครบ / คำขอตรวจผ่าน).
      Task sheet shows linked reports (meta.task === id), requests (task_id), zone, hold.
- [x] 2/4 Automation:
      a) report linked to a task → task actual start set if empty (work started).
      b) task with auto='insp': all linked reports' items passed (or linked H request passed) → pct 100 + actual finish.
      c) zone board: "งานตามแผนในโซนนี้" panel (tasks with channel_id = zone: dates, %, held) with "ส่งรายงานงานนี้" (opens new report prefilled zone+task) and "ขอตรวจ".
- [x] Tests (app-shell offline/online, forms), SW bump branch qc-v35 / beta qc-beta-v27, mirror beta, push, report to user in Thai.

Automation runs client-side by whoever has pl_edit/pl_progress when the change is seen (online), writing through savePlanTask.
