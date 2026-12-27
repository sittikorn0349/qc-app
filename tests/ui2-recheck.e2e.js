// New front end PR 1.7: one check (J4-0), “fixed” by phone (J4-0r), recheck with a photo and a signature (J4-1…J4-3), more days (J10-5), messages in LINE.
const { run } = require('./ui2-fx.js');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
run('ui2-recheck', async ({ open, ok, day, ME }) => {
  const hash = p => p.evaluate(() => location.hash), foot = p => p.$$eval('.u2-ft .u2-b', a => a.map(e => e.innerText.trim())), rep = (p, id) => p.evaluate(i => window.__qcForm.doc(i), id);
  const next = async (p, ms) => { await p.click('.u2-ft .pri'); await p.waitForTimeout(ms || 500); };
  const sign = async p => { const c = p.locator('.u2-pg canvas:visible'); await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox(); await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 160, b.y + 80, { steps: 5 }); await p.mouse.up(); };
  const photo = async p => { await p.setInputFiles('.u2-pg input[type=file]', { name: 'a.png', mimeType: 'image/png', buffer: PNG }); await p.waitForSelector('.u2-pg [data-v=ok]'); };
  const me = async p => { await next(p); await sign(p); await p.check('.u2-ck input'); await next(p); };
  /* not on site: only with a reason */
  const absent = async p => { const b = p.locator('.u2-ft >> text=ไม่อยู่หน้างาน'), f = p.locator('.u2-pg label:has-text("เหตุผลที่ไม่อยู่")'); const was = await f.isVisible(); await b.click(); await b.click(); ok(!was && await f.isVisible() && (await hash(p)).endsWith('/ctr'), 'a contractor who is not here: no reason, no signature'); await f.locator('input').fill('ออกไปซื้อของ'); await b.click(); await p.waitForTimeout(300); ok((await p.text()).includes('ออกไปซื้อของ'), 'the reason is shown'); };
  let p = await open('qc'), t, r, d;

  /* ---------- the check, then the contractor calls ---------- */
  await p.go('#/today'); await p.go('#/t/rb2/b23'); t = await p.text(); r = await foot(p); await p.shot('item');
  ok(t.includes('B2-3 ระยะหุ้มคอนกรีตคาน') && t.includes('แจ้ง-001') && t.includes('อีก 3 วัน') && t.includes('ผู้รับเหมายังไม่แจ้งว่าแก้แล้ว') && t.includes('เทคอนกรีตคาน-พื้น ชั้น 2 ยังห้ามทำต่อ'), 'one check: notice, due date, state, what waits', t);
  ok(r.join() === 'ประวัติงาน,ขอเลื่อนวัน,ตรวจซ้ำจุดนี้' && await p.wide() <= 0, 'history, more days, recheck', r);
  await p.click('text=ผู้รับเหมาแจ้งว่าแก้แล้ว'); await p.waitForTimeout(400); await p.click('[data-v=LINE]'); await p.locator('.u2-ck input').nth(1).check(); await p.shot('fixed'); await p.click('.u2-ft .u2-b:not(.pri)'); await p.waitForTimeout(700);
  r = await p.rows(); ok(await hash(p) === '#/tasks/re' && r.filter(x => /B2-3|S2-05/.test(x) && x.includes('คุณบุญมีแจ้งแก้แล้ว') && x.includes('LINE')).length === 2, 'both wait for a recheck, with who and how', r); await p.shot('list');

  /* ---------- no result without a photo; pass, signed, contractor absent ---------- */
  await p.click('.u2-row:has-text("B2-3")'); await p.waitForTimeout(400); t = await p.text();
  ok(await hash(p) === '#/tasks/recheck/rb2/b23' && t.includes('ต้องมีรูปหลังแก้ก่อน') && await p.locator('.u2-pg [data-v=ok]').count() === 0 && await p.$eval('.u2-ft .pri', e => e.disabled), 'no photo after the fix: no result can be chosen', t); await p.shot('nophoto');
  await photo(p); await p.fill('.u2-pg input[placeholder="ค่าที่วัดได้"]', '2.5 ซม.'); await p.waitForTimeout(500); await p.click('[data-v=ok]'); await p.shot('photo'); await next(p);
  t = await p.text(); ok(t.includes('ผ่านหลังแก้') && t.includes('2.5') && t.includes('ลงนามแล้วแก้ไม่ได้') && (await foot(p)).join() === 'ถัดไป: เซ็นชื่อผู้ตรวจ', 'then the signature', t);
  await me(p); await absent(p); await p.shot('sign');
  ok(!(await rep(p, 'rb2')).items.find(i => i.id === 'b23').rres, 'nothing is closed before the signature is confirmed'); await next(p, 1200);
  d = await rep(p, 'rb2'); let it = d.items.find(i => i.id === 'b23'), rx = Object.values(d.sign.rx || {});
  ok(it.rres === 'ok' && it.after.length === 1 && rx.length === 1 && rx[0].item === 'b23' && rx[0].res === 'ok' && rx[0].ms === '2.5 ซม.' && rx[0].ins.img && rx[0].none.why === 'absent', 'closed, with the photo and the signed recheck in the report', [it, rx.map(x => x.res)]);
  t = await p.text(); await p.shot('result'); ok(t.includes('ผ่าน 1/2 จุด') && t.includes('ยังห้ามเท') && t.includes('เทคอนกรีตคาน-พื้น ชั้น 2') && (await foot(p)).pop().includes('S2-05'), 'one of two: the pour still waits, next check offered', t);

  /* ---------- fails: reason, signed, told again ---------- */
  await next(p); await photo(p); await p.click('[data-v=fix]'); await p.fill('.u2-pg textarea', 'ยังขาด 4 ซม.'); await p.waitForTimeout(500); t = await p.text();
  ok(t.includes('แก้ยังไม่ครบตามแบบ') && t.includes('ครบกำหนดคงเดิม'), 'a failed recheck asks why and keeps the date', t); await next(p); await me(p); await p.click('text=อยู่แต่ไม่ยอมลงนาม'); await p.waitForTimeout(300); await next(p); await next(p, 1200);
  t = await p.text(); await p.shot('fail'); d = await rep(p, 'rb2'); it = d.items.find(i => i.id === 's205');
  ok(it.rres === 'bad' && it.rnote.includes('ยังขาด 4 ซม.') && t.includes('ผู้รับเหมาไม่ยอมลงนามผลตรวจซ้ำ') && t.includes('ไม่เห็นด้วยกับผล'), 'kept, with the refusal', [it, t]);
  await next(p); t = await p.text(); ok((await hash(p)).startsWith('#/tasks/notice/rb2/ct_ksd') && t.includes('แจ้งซ้ำหลังตรวจซ้ำ') && t.includes('S2-05') && !t.includes('B2-3 ระยะ'), 'then a new notice for that one check', t);

  /* ---------- the last one passes: the work may go on ---------- */
  await p.go('#/tasks/recheck/rb2/s205'); t = await p.text(); ok(t.includes('ยังไม่มีใครแจ้งว่าแก้แล้ว'), 'not reported fixed: said on the page');
  await photo(p); await p.click('[data-v=ok]'); await next(p); ok(await hash(p) === '#/tasks/recheck/rb2/s205', 'closing it needs a written reason');
  await p.fill('.u2-pg textarea', 'วัดที่หน้างานแล้ว ครบ'); await p.waitForTimeout(500); await next(p); await me(p); await sign(p); await next(p); await next(p, 1200); t = await p.text(); await p.shot('released');
  ok(t.includes('ผ่านครบ 2/2 จุด') && t.includes('อนุญาตให้เทได้') && t.includes('วัดที่หน้างานแล้ว ครบ'), 'all passed: the pour is allowed, with the reason', t);
  await p.click('text=ส่งผลให้ผู้รับเหมาทาง LINE'); await p.waitForTimeout(300); t = await p.text(); await p.shot('line');
  ok(t.includes('ผลตรวจซ้ำ S2-05') && t.includes('ผ่าน'), 'the result as a LINE message', t); await next(p, 700); ok((await p.fake(S => S.events)).some(e => e.item === 'rb2.s205' && e.kind === 'notified' && !e.to && e.note.includes('ผลตรวจซ้ำ')), 'sent: in the history');
  await p.waitForTimeout(1500); r = await p.fake(S => [S.items['rb2.b23'].rres, Object.keys(S.insp.rb2.sign.rx || {}).length]); ok(r[0] === 'ok' && r[1] === 3, 'the server has the results and all three signatures', r);

  /* ---------- more days ---------- */
  await p.go('#/t/rc3/c31'); await p.waitForTimeout(400); t = await p.text(); ok(t.includes('เลย 1 วัน') && t.includes('ทวงทาง LINE'), 'overdue: a reminder is offered', t); await p.shot('late');
  await p.click('text=ทวงทาง LINE'); await p.waitForTimeout(300); ok((await p.text()).includes('รบกวนแจ้งวันแก้เสร็จ'), 'its words'); await next(p, 700); ok(await hash(p) === '#/t/rc3/c31', 'and back to the check');
  await p.click('text=ขอเลื่อนวัน'); await p.waitForTimeout(500); await p.shot('extend'); await next(p, 700); t = await p.text();
  r = (await p.fake(S => S.events)).filter(e => e.kind === 'extend_req'); ok(t.includes('รอ PM อนุมัติ') && r.length === 1 && r[0].to === day(1) && r[0].note.includes('ผู้รับเหมาขอเลื่อน') && await p.fake(S => S.items['rc3.c31'].due_date) === day(-1), 'asked: +2 days from the old date, which stays until the PM answers', [t, r]); await p.ctx.close();

  /* ---------- the PM answers ---------- */
  const asked = S => { S.events.push({ item: 'rb2.s205', kind: 'extend_req', to: day(4), note: 'รอวัสดุ', by: S.w.people[1].id }); };
  p = await open('pm', { change: asked }); await p.go('#/today'); await p.waitForTimeout(500); r = await p.rows(); ok(r.some(x => x.includes('ขอเลื่อนวัน: S2-05') && x.includes('รอวัสดุ')), 'on the PM’s Today', r); await p.shot('pm');
  await p.click('.u2-row:has-text("ขอเลื่อนวัน")'); await p.waitForTimeout(500); t = await p.text(); await p.shot('approve');
  ok(t.includes('คำขอจากวิศวกรสมชาย') && t.includes('ชนกับแผน') && t.includes('เทคอนกรีตคาน-พื้น ชั้น 2'), 'who asks, and which planned work it meets', t);
  await p.click('.u2-ch button >> nth=1'); await next(p, 900); t = await p.text(); ok(t.includes('เลื่อนวันแล้ว') && await p.fake(S => S.items['rb2.s205'].due_date) === day(5), 'approved with another date', t);
  await next(p); ok((await p.text()).includes('PM อนุมัติแล้ว') && (await hash(p)).endsWith('/due'), 'then told in LINE');
  await p.go('#/tasks/recheck/rb2/b23'); ok((await p.text()).includes('ผู้ตรวจเป็นผู้ตรวจซ้ำ') && await p.locator('.u2-ft .pri').count() === 0, 'a PM does not recheck or sign'); await p.ctx.close();
  p = await open('pm', { change: asked }); await p.go('#/tasks/extend/rb2/s205'); await p.waitForTimeout(300); await p.click('text=ไม่อนุมัติ (ใส่เหตุผล)'); await p.waitForTimeout(500); await next(p, 700); t = await p.text(); await p.shot('refused-ext'); ok(t.includes('ไม่อนุมัติแล้ว') || await p.$eval('#qa h2', e => e.innerText) === 'ไม่อนุมัติแล้ว', 'says so'); ok(t.includes('ครบกำหนดคงเดิม') && t.includes('แจ้งวิศวกรสมชายแล้ว') && (await foot(p)).join().includes('ไปประวัติงาน'), 'the date that stays, the reason, the history', t); ok(await p.locator('.u2-back').count() === 1, 'one way back');
  r = (await p.fake(S => S.events)).pop(); ok(r.kind === 'extend_no' && r.note.includes('ต้องแก้ตามเดิม') && await p.fake(S => S.items['rb2.s205'].due_date) === day(3), 'refused with a reason: the date stays', r); await p.ctx.close();

  /* ---------- another inspector's report; today's server ---------- */
  const other = S => { S.w.people[1].id; Object.values(S.insp).forEach(i => { i.owner_id = S.w.people[0].id; }); S.items['rc3.c32'].status = 'fixed'; };
  for (const schema of [32, 25]) {
    p = await open('qc', { schema, change: other }); await p.go('#/tasks/recheck/rc3/c32'); await photo(p); await p.click('[data-v=ok]'); await next(p); t = await p.text();
    ok(t.includes('ยังเก็บลายเซ็นไม่ได้') === (schema < 32), schema + ': says when the signature cannot be kept yet'); await me(p); await absent(p); await next(p, 2500);
    r = await p.fake(S => [S.items['rc3.c32'].rres || S.items['rc3.c32'].status, Object.keys(S.insp.rc3.sign.rx || {}).length]); ok(/ok|approved/.test(r[0]) && r[1] === (schema < 32 ? 0 : 1), schema + ': someone else’s report is rechecked on the server', r);
    if (schema < 32) { await p.go('#/t/rb2/b23'); ok(!(await foot(p)).includes('ขอเลื่อนวัน'), 'today’s server: no asking for more days yet'); }
    await p.ctx.close();
  }
  p = await open('foreman'); await p.go('#/t/rc3/c31'); ok((await p.text()).includes('งานยังไม่ปิด') && !await p.$('a[href*="/recheck/"]'), 'a foreman cannot recheck (ui2-foreman)'); await p.ctx.close();
  p = await open('qc', { pc: 1 }); await p.go('#/t/rb2/b23'); ok(await p.wide() <= 0, 'computer'); await p.shot('pc'); await p.go('#/t/rb2/b23/chat'); ok((await p.text()).includes('คุยเรื่องงานนี้: B2-3'), 'its chat and history are still there'); await p.ctx.close();
});
