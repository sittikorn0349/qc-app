// New front end PR 1.3: Today for the inspector (J6-2) and the PM (J6-3), and the lists behind it (J4-5, J4-1).
const { run } = require('./ui2-fx.js');
run('ui2-today', async ({ open, ok }) => {
  const has = (l, re) => l.findIndex(t => re.test(t));
  /* ---------- inspector ---------- */
  let p = await open('qc'); await p.go('#/today'); await p.waitForTimeout(500);
  let t = await p.text(), r = await p.rows();
  const heads = ['นัดวันนี้', 'คำขอตรวจ', 'ต้องทำต่อ', 'ปลดล็อกงาน (ยังห้ามทำต่อ)', 'ตรวจแล้ววันนี้'].map(h => t.indexOf(h));
  ok(heads.every((x, i) => x >= 0 && (!i || x > heads[i - 1])), 'inspector: the headings of the board, in order', heads);
  ok(has(r, /^เหล็กเสา ชั้น 3 ?หยุดรอตรวจ ?นัดแล้ว 23:00/) === 0, 'today\'s appointment first, with its hold point', r);
  ok(has(r, /^แบบหล่อคาน-พื้น ชั้น 3.*รอรับ.*โฟร์แมนวิชัย · ขอ .*13:00/) === 1, 'the foreman\'s request waits to be accepted', r[1]);
  ok(has(r, /ยังไม่แจ้งผู้รับเหมา 1 ราย · 3 จุด.*ไฟฟ้า-สุขาภิบาล ชั้น 1 · หจก. ไฟฟ้ารุ่งเรือง/) > 0, 'not told yet: 1 contractor, 3 checks', r[2]);
  ok(has(r, /รอตรวจซ้ำ 1 จุด.*C3-2 แนวแบบหล่อเสา · โฟร์แมนวิชัยแจ้งแก้แล้ว/) > 0, 'waiting for a recheck: 1', r[3]);
  ok(has(r, /เลยกำหนด 2 จุด.*C3-1 เหล็กยืนเสา · C3-2/) > 0, 'overdue: 2, the one reported fixed counts too', r[4]);
  ok(has(r, /เลยนัด: ค้ำยันคาน-พื้น ชั้น 3.*เลยนัด.*ยังไม่ได้ตรวจ/) > 0, 'a missed appointment', r[5]);
  ok(has(r, /เทคอนกรีตคาน-พื้น ชั้น 2.*ยังห้ามเท.*B2-3 · S2-05 ผ่านครบ/) > 0, 'the step still locked and what unlocks it', r[6]);
  ok(has(r, /เหล็กคาน-พื้น ชั้น 2.*QC-2F-RB-001 · ผ่าน 1 · ต้องแก้ 2 · แจ้งแล้ว/) > 0, 'inspected today with its result', r[7]);
  ok(/จุดค้างทั้งโครงการ 7 จุด/.test(t), '7 open in the project');
  ok(await p.$eval('[data-nav=today] .qa-badge', e => e.textContent) === '8', 'the tab counts each thing once (3 + 1 + 1 + 3)');
  ok(await p.wide() <= 0, 'nothing wider than the phone'); await p.shot('today-qc');
  await p.click('#qa .u2-row:has-text("เลยกำหนด 2 จุด")'); await p.waitForTimeout(300); r = await p.rows();
  ok(r.length === 2 && /เลย 1 วัน.*ไม่ผ่าน · วิกฤต/.test(r[0]) && /รอตรวจซ้ำ/.test(r[1]), 'overdue list: the critical one first', r);
  ok(!!await p.$('.u2-back[href="#/today"]'), 'back to Today');
  await p.go('#/today'); await p.click('#qa .u2-row:has-text("ยังไม่แจ้งผู้รับเหมา 1 ราย")'); await p.waitForTimeout(300);
  ok(/หจก. ไฟฟ้ารุ่งเรือง/.test(await p.text()), 'not told: opens that contractor');
  await p.go('#/today'); await p.click('#qa .u2-pg a:has-text("+ นัดตรวจ")'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => location.hash) === '#/tasks/book', '+ นัดตรวจ: pick the work'); await p.ctx.close();

  /* ---------- PM ---------- */
  p = await open('pm'); await p.go('#/today'); await p.waitForTimeout(500); t = await p.text(); r = await p.rows();
  const k = await p.$$eval('.u2-kpi b', a => a.map(e => e.textContent));
  ok(/^\d+\.\d%$/.test(k[0]) && /^\d+\.\d%$/.test(k[1]) && k[2] === '7' && k[3] === '2', 'PM: plan, done, open, overdue', k);
  ok(/เลยกำหนด 2 จุด.*\(วิกฤต\)/.test(r[0]) && /ยังไม่แจ้งผู้รับเหมา 1 ราย/.test(r[1]) && /รอตรวจซ้ำ 1 จุด/.test(r[2]) && /ยังห้ามเท.*ตามแผน .*ยังต้องแก้ 2 จุด/.test(r[3]), 'PM: what to decide or follow', r);
  ok(/เหล็กเสา ชั้น 3.*23:00 · วิศวกรสมชาย/.test(r[4]) && /เลยนัด/.test(r[5]), 'PM: today\'s appointments of the team', r.slice(4));
  ok(!/\+ นัดตรวจ/.test(t), 'PM: no booking button on this page (board J6-3)');
  await p.go('#/tasks/late'); ok((await p.rows()).length === 2, 'PM sees the whole project\'s overdue list');
  await p.go('#/today'); await p.click('#qa .u2-row:has-text("รอตรวจซ้ำ 1 จุด")'); await p.waitForTimeout(300);
  ok(/#\/t\/rc3/.test(await p.evaluate(() => location.hash)), 'one waiting: opens it straight away'); await p.shot('today-pm');
  await p.ctx.close();

  /* ---------- the live server (schema 25), a computer, an empty project, a check nobody has ---------- */
  p = await open('qc', { schema: 25, pc: true, change: s => { s.items['el1.e1'].contractor_id = null; } }); await p.go('#/today'); await p.waitForTimeout(400); r = await p.rows();
  ok(has(r, /1 ราย · 3 จุด.*ยังไม่ระบุผู้รับเหมา 1 จุด/) > 0, 'schema 25: works, and says how many have no contractor', r);
  await p.click('#qa .u2-row:has-text("ยังไม่แจ้งผู้รับเหมา")'); await p.waitForTimeout(300); const l3 = await p.rows(); ok(l3[0].includes('2 จุด') && l3[0].includes('หจก. ไฟฟ้ารุ่งเรือง') && l3[1].includes('1 จุด') && l3[1].includes('ยังไม่ระบุผู้รับเหมา'), 'then a line for the contractor and one for the check without one', l3); await p.ctx.close();
  p = await open('qc', { change: s => { s.items = {}; s.insp = {}; s.reqs = {}; s.w.plan = {}; } }); await p.go('#/today'); await p.waitForTimeout(300); t = await p.text();
  ok(/วันนี้ไม่มีนัดตรวจ/.test(t) && !/ต้องทำต่อ|undefined|NaN/.test(t), 'an empty project says so', t); await p.ctx.close();
  p = await open('foreman'); await p.go('#/today'); ok((await p.text()).includes('จุดค้างของฉัน') && !await p.$('.u2-kpi'), 'a foreman has their own page (ui2-foreman)'); await p.ctx.close();
});
