// New front end PR 1.4: + ตรวจงาน (J8-1), pick the work (J1-1), book it (J1-2), tell the contractor (J1-3), open the appointment (J2-1b).
const { run } = require('./ui2-fx.js');
run('ui2-booking', async ({ open, ok, day, ME, OTHER, FM }) => {
  const stub = p => p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(decodeURIComponent(u)); return null; }; });
  const hash = p => p.evaluate(() => location.hash), foot = p => p.$$eval('.u2-ft .u2-b', a => a.map(e => e.innerText.trim()));
  let p = await open('qc'), t, r; await stub(p); await p.go('#/today');
  await p.click('[data-plus=inspect]'); await p.waitForTimeout(400); t = await p.text(); r = await p.rows();
  ok(await hash(p) === '#/tasks/inspect' && /นัดวันนี้[^]*เลยนัด[^]*ตรวจแล้ววันนี้/.test(t), '+ ตรวจงาน lists today, missed, inspected today', t);
  ok(r.length === 4 && (await foot(p))[0] === 'นัดตรวจงานอื่น', 'and books another', r);
  const t0 = Date.now();
  await p.click('.u2-ft .pri'); await p.waitForTimeout(500); t = await p.text(); r = await p.rows();
  ok(/ชั้น 2[^]*ชั้น 3/.test(t) && r.some(x => /^เหล็กคาน-พื้น ชั้น 2/.test(x)), 'work of the plan, floor by floor', r);
  ok(/นัดได้เมื่อ เสา-คาน-พื้น ชั้น 2 ผ่าน/.test(await p.$eval('[data-held=co2]', e => e.innerText)), 'a locked step says what must pass first');
  ok(!r.some(x => /^เหล็กเสา ชั้น 3.*ตามแผน/.test(x)) && r.some(x => /^เหล็กเสา ชั้น 3.*นัดแล้ว/.test(x)), 'work with an appointment is under นัดแล้ว');
  await p.click('#qa .u2-row:has-text("เหล็กคาน-พื้น ชั้น 2")'); await p.waitForTimeout(500);
  ok(await p.$eval('.u2-pg select', e => e.options[e.selectedIndex].text) === 'วิศวกรสมชาย', 'the inspector is me');
  ok(await p.$$eval('.u2-pg select', a => a[1].value) === 'ct_ksd' && /เลือกให้จากงานนี้แล้ว/.test(await p.text()), 'the contractor of this work is picked');
  ok(await p.$eval('.u2-pg input[type=date]', e => e.value) === day(1), 'tomorrow first');
  await p.shot('book-form'); await p.fill('.u2-pg input[type=time]', '13:00'); await p.click('.u2-ft .pri'); await p.waitForTimeout(700);
  t = await p.text(); let op = await p.evaluate(() => window.__opened);
  ok(/บันทึกนัดแล้ว[^]*นัดแล้ว: [^]*13:00[^]*ผู้ตรวจ Foreman Test · ผู้รับเหมา บจก. ก่อสร้างดี[^]*ยังไม่ได้แจ้งผู้รับเหมา/.test(t), 'booked at once, nobody has to accept it', t);
  ok(op.length === 1 && /^https:\/\/line\.me\/R\/share\?text=นัดตรวจ เหล็กคาน-พื้น ชั้น 2 .*13:00 · ผู้ตรวจ Foreman Test · กรุณาเตรียมงาน/.test(op[0]), 'LINE opens with the message', op);
  ok(Date.now() - t0 < 60000, 'well under a minute, in 3 taps'); await p.shot('booked');
  let q = await p.fake('s=>Object.values(s.reqs).filter(q=>q.title==="เหล็กคาน-พื้น ชั้น 2")');
  ok(q.length === 1 && q[0].status === 'accepted' && q[0].contractor_id === 'ct_ksd' && q[0].task_id === 'rb2' && q[0].inspector_id === ME && q[0].hold === true && !q[0].contractor_told_at, 'the server has it with its contractor and plan step', q);
  await p.click('.u2-ft .pri'); await p.waitForTimeout(700); q = await p.fake('s=>Object.values(s.reqs).filter(q=>q.title==="เหล็กคาน-พื้น ชั้น 2")');
  ok(!!q[0].contractor_told_at && await hash(p) === '#/today', 'sent: kept, back to Today', q);

  /* an appointment: move it, cancel, start */
  await p.go('#/tasks/req/q1'); t = await p.text();
  ok(/เหล็กเสา ชั้น 3[^]*บจก. ก่อสร้างดี · คุณบุญมี 081-234-5678[^]*ต้องตรวจผ่านก่อน/.test(t) && (await foot(p)).join() === 'ตัวเลือกอื่น,เริ่มตรวจ', 'an appointment of mine', [t, await foot(p)]); await p.shot('req');
  await p.click('.u2-ft .u2-b:not(.pri)'); await p.waitForTimeout(300);
  ok(await p.$$eval('.u2-b.red', a => a.length) === 0, 'only who asked (or the PM) may cancel');
  await p.click('.u2-row:has-text("เลื่อนนัด")'); await p.waitForTimeout(400); { const h = await p.evaluate(() => location.hash); await p.click('.u2-ft .pri'); await p.waitForTimeout(300); ok(!await p.$('.u2-ch:has([data-v="ฝนตก"]) [aria-checked=true]') && await p.evaluate(() => location.hash) === h, 'no reason is chosen beforehand, and one is needed'); } await p.click('.u2-ch button[data-v="ฝนตก"]'); await p.fill('.u2-pg input[type=time]', '10:00'); await p.click('.u2-ft .pri'); await p.waitForTimeout(700);
  q = await p.fake('s=>s.reqs.q1'); ok(new Date(q.scheduled_at).getTime() === Date.parse(day(1) + 'T10:00:00+07:00'), 'moved', q);
  await p.go('#/tasks/req/q3'); ok(/^รับนัด /.test((await foot(p)).pop()), 'the foreman\'s request: accept');
  await p.click('.u2-ft .pri'); await p.waitForTimeout(600); ok((await p.fake('s=>s.reqs.q3.status')) === 'accepted' && await p.evaluate(() => location.hash) === '#/tasks/booked/q3', 'accepted: on to telling the contractor');
  await p.go('#/tasks/req/q3'); ok((await foot(p)).pop() === 'เริ่มตรวจ', 'and it can start');
  /* unplanned work */
  await p.go('#/tasks/book/other'); await p.click('.u2-ft .pri'); await p.waitForTimeout(200); ok(await hash(p) === '#/tasks/book/other', 'a name is needed');
  await p.fill('.u2-pg input[type=text]', 'ตรวจบันได'); await p.selectOption('.u2-pg select >> nth=0', 'm1'); await p.waitForTimeout(100);
  ok(await p.$$eval('.u2-pg select', a => a[2].value) === 'ct_el', 'the contractor follows the sub-item'); await p.uncheck('.u2-ck input'); await p.click('.u2-ft .pri'); await p.waitForTimeout(600);
  op = await p.evaluate(() => window.__opened); q = await p.fake('s=>Object.values(s.reqs).filter(q=>q.title==="ตรวจบันได")[0]');
  ok(op.length === 1 && q.loc === 'ไฟฟ้า-สุขาภิบาล ชั้น 1' && !q.task_id, 'work outside the plan; LINE not opened when unticked');
  await p.go('#/today'); await p.click('#qa .u2-row:has-text("เหล็กคาน-พื้น ชั้น 2")').catch(() => {}); ok(await p.wide() <= 0, 'fits the phone');
  await p.go('#/tasks/req/q2'); await p.click('.u2-ft .pri'); await p.waitForTimeout(1500);
  ok(await p.evaluate(() => { const c = window.__qcForm.cur(), d = window.__qcDocs().filter(x => x.id === c)[0]; return !!(d && d.data.meta.req === 'q2') || !!document.querySelector('.qh-pick,#qh-pick,[role=dialog]'); }), 'เริ่มตรวจ opens the report of that appointment'); await p.ctx.close();

  /* offline booking waits and is shown at once; the PM; the live server */
  p = await open('pm'); await stub(p); await p.go('#/tasks/inspect'); t = await p.text();
  ok(/PM นัดตรวจและดูผลได้/.test(t) && !/รายงานแบบอื่น/.test(t), 'PM: looks and books, no inspecting');
  await p.go('#/tasks/req/q1'); ok((await foot(p)).join() === 'ตัวเลือกอื่น', 'PM cannot start it');
  await p.click('.u2-ft .u2-b'); await p.waitForTimeout(300); await p.click('.u2-b.red'); await p.waitForTimeout(300); await p.click('.qc-ask button:has-text("ยืนยันยกเลิกนัด")'); await p.waitForTimeout(600);
  ok(await p.fake('s=>s.reqs.q1.status') === 'cancelled', 'PM cancels after a question');
  await p.go('#/tasks/book/rb2'); ok((await p.$$eval('.u2-pg select', a => [...a[0].options].map(o => o.text))).join() === 'วิศวกรสมชาย', 'PM books the inspector'); await p.ctx.close();
  p = await open('qc', { schema: 25, change: s => { s.w.people.push({ id: 'cccccccc-0000-4000-8000-000000000003', name: 'วิศวกรเอก', email: 'd@x', base: 'foreman', roles: ['qc'] }); } }); await stub(p); await p.go('#/tasks/book/rb2');
  ok((await p.$$eval('.u2-pg select', a => [...a[0].options].map(o => o.text))).join() === 'วิศวกรเอก' && /ยังนัดให้ตัวเองไม่ได้/.test(await p.text()), 'schema 25: someone else inspects, and it says why');
  await p.click('.u2-ft .pri'); await p.waitForTimeout(700); q = await p.fake('s=>Object.values(s.reqs).filter(q=>q.task_id==="rb2")[0]');
  ok(q && !('contractor_id' in q) && q.status === 'requested' && /ส่งคำขอแล้ว/.test(await p.text()), 'schema 25: saved without the new column', q);
  /* booked before the server said it can link a booking to a plan step: the link must not be lost (the hold point of that step depends on it) */
  await p.evaluate(() => sessionStorage.setItem('fk-late011', '4000')); await p.reload({ waitUntil: 'networkidle' }); await p.waitForFunction(() => window.__qcApp && window.__qcApp.model().items.length && window.__qcApp.model().perms.length); await stub(p);
  await p.go('#/tasks/book/fw3'); await p.waitForSelector('.u2-pg select option[value]', { state: 'attached' }); await p.evaluate(() => { window.__n = Object.keys(window.__fake.S.reqs).length; }); await p.click('.u2-ft .pri');
  await p.waitForFunction(() => Object.keys(window.__fake.S.reqs).length > window.__n, null, { timeout: 9000 }); q = await p.fake('s=>Object.values(s.reqs).pop()');
  ok(q.task_id === 'fw3', 'booked right after opening the app: still linked to the plan step', q);
  await p.click('.u2-ft .pri'); await p.waitForTimeout(400); ok(await hash(p) === '#/today' && !(await p.evaluate(() => window.__fake.S.calls.map(c => c.f || c))).some(c => /requestTold/.test(c)), 'schema 25: no call the server does not know');
  await p.go('#/tasks/inspect'); ok(/ตรวจเลยโดยไม่นัด/.test(await p.text()), 'schema 25: can still inspect without an appointment'); await p.ctx.close();
});
