// New front end PR 1.2 (pwa-ui2-jobs.js): contractors as contacts (J8-3) and the contractor of each check (J2-3).
// Run: python3 -m http.server 8911 (repo root) & node tests/ui2-contractors.e2e.js
require('./ui2-fx.js').run('contractors', async ({ open, ok, FM }) => {
  console.log('[PM]');
  let p = await open('pm');
  await p.go('#/me'); ok(await p.locator('a[href="#/me/contractors"]').count() === 1, '“รายชื่อผู้รับเหมา” is on the ฉัน page');
  await p.go('#/me/contractors'); let t = await p.text();
  ok(/3 ราย/.test(t) && /คุณบุญมี · 081-234-5678 · จุดค้าง 4/.test(t) && /คุณวิทยา · 089-111-2222 · จุดค้าง 3/.test(t) && /จุดค้าง 0/.test(t), 'three contractors with contact, phone and open checks', t);
  await p.shot('list'); await p.click('a[href="#/me/contractors/ct_ksd"]'); await p.waitForTimeout(300); t = await p.text();
  ok(await p.getAttribute('a[href^="tel:"]', 'href') === 'tel:0812345678', 'the phone button calls the contact');
  ok(/C3-1 เหล็กยืนเสา\s*เลยกำหนด/.test(t) && /C3-2 แนวแบบหล่อเสา\s*รอตรวจซ้ำ/.test(t) && /B2-3 ระยะหุ้มคอนกรีตคาน\s*แจ้งแล้ว/.test(t), 'each open check with its state', t);
  await p.click('text=แก้หมวดงาน'); await p.click('.qa-sb label:has-text("งานระบบ")'); await p.click('.qa-sb .pri'); await p.waitForTimeout(600);
  ok(/งานโครงสร้าง · งานระบบ/.test(await p.text()), 'the PM changes the work groups');
  await p.go('#/me/contractors/ct_el'); t = await p.text();
  ok(/ไฟฟ้า-สุขาภิบาล ชั้น 1 · 3 จุด\s*ยังไม่แจ้งผู้รับเหมา/.test(t), 'checks not sent yet: one line per sub-item', t);
  ok(await p.wide() <= 0, 'no sideways scroll on a phone');
  await p.go('#/me/contractors/new'); await p.fill('.u2-pg input >> nth=0', 'หจก. ประปาดี'); await p.fill('.u2-pg input >> nth=2', '080-000-0000');
  await p.evaluate(() => window.__fake.fire()); await p.waitForTimeout(700);
  ok(await p.inputValue('.u2-pg input >> nth=0') === 'หจก. ประปาดี', 'news from the server does not empty a page being filled in');
  await p.click('.u2-ft .pri'); await p.waitForTimeout(500);
  ok(/เพิ่มเข้ารายชื่อแล้ว/.test(await p.text()), 'saved, and it says so'); await p.click('text=กลับรายชื่อผู้รับเหมา'); await p.waitForTimeout(400);
  ok(/4 ราย/.test(await p.text()), 'the new contractor is in the list');
  await p.ctx.close();

  console.log('[inspector: J2-3]');
  p = await open('qc');
  await p.go('#/me/contractors/ct_ksd'); ok(!/แก้หมวดงาน/.test(await p.text()), 'an inspector does not change work groups');
  await p.go('#/tasks/assign/el1'); t = await p.text();
  ok(/จุดที่ต้องแก้ \(3 จุด\)/.test(t), 'every open check of the report', t);
  ok(await p.$eval('[data-item=e1] [data-v=critical]', b => b.disabled), '“วิกฤต” is for the PM');
  await p.go('#/tasks/assign/rb2'); t = await p.text();
  ok(/เทคอนกรีตคาน-พื้น ชั้น 2 ยังห้ามทำต่อ/.test(t), 'it names the step that stays blocked', t);
  ok(await p.locator('[data-v=both]').count() === 1, 'foreman, contractor, or both'); await p.shot('assign');
  await p.selectOption('[data-item=s205] select', 'ct_el'); await p.click('.u2-ft .pri'); await p.waitForTimeout(1800);
  let it = await p.fake(S => [S.items['rb2.b23'], S.items['rb2.s205']].map(x => [x.contractor_id, x.assignee_id]));
  ok(JSON.stringify(it) === JSON.stringify([['ct_ksd', null], ['ct_el', null]]), 'server: two checks with their contractor, no assignee', it);
  ok((await p.fake(S => S.insp.rb2.extra.ntf.b23.n)) === 'แจ้ง-001', 'what was sent stays recorded');
  await p.go('#/tasks/assign/rb2'); await p.click('[data-v=both]'); await p.click('.u2-ft .pri'); await p.waitForTimeout(1800);
  it = await p.fake(S => [S.items['rb2.b23'].contractor_id, S.items['rb2.b23'].assignee_id]);
  ok(it[0] === 'ct_ksd' && it[1] === FM, 'both: the foreman follows it, the contractor stays', it);
  /* the report form keeps the contractor */
  await p.evaluate(() => window.__qcForm.openDoc('rb2', 'b23')); await p.waitForTimeout(600);
  await p.evaluate(() => window.__qcForm.patchDoc('rb2', s => { s.items.find(x => x.id === 'b23').rnote = 'x'; })); await p.waitForTimeout(1500);
  ok((await p.fake(S => S.items['rb2.b23'].contractor_id)) === 'ct_ksd', 'an edit in the report form does not lose the contractor');
  await p.ctx.close();

  console.log('[live database today: schema 25]');
  p = await open('qc', { schema: 25 });
  await p.go('#/me/contractors'); ok(!/\+ เพิ่มผู้รับเหมา/.test(await p.text()), 'adding waits for migration 032');
  await p.go('#/tasks/assign/rb2'); ok(await p.locator('[data-v=both]').count() === 0 && await p.locator('[data-v=ct]').count() === 1, '“both” too');
  await p.click('[data-v=fm]'); await p.click('.u2-ft .pri'); await p.waitForTimeout(1800);
  ok(!(await p.fake(S => S.calls)).some(c => /updateItem.*contractor_id/.test(c)), 'the contractor column is left alone when an assignee is written');
  await p.ctx.close();
  p = await open('pm', { pc: 1 }); await p.go('#/me/contractors/ct_ksd'); ok(await p.wide() <= 0 && await p.locator('.qa-main .u2-back').count() === 1, 'computer: back link in the title'); await p.shot('pc'); await p.ctx.close();
});
