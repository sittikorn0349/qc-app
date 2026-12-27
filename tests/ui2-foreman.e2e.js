// New front end PR 1.9: the foreman's own pages (J6-5, J1-5, J1-7, J4-6, J2-4f, J10-5r, J7-1-F, JD-1f) and the inspector's side of a request (J1-6).
const { run } = require('./ui2-fx.js');
const PNG = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') };
run('ui2-foreman', async ({ open, ok, day, ME, OTHER, FM }) => {
  const foot = p => p.$$eval('.u2-ft .u2-b', a => a.map(e => e.innerText.trim())), hash = p => p.evaluate(() => location.hash);
  const next = async (p, ms) => { await p.click('.u2-ft .pri'); await p.waitForTimeout(ms || 700); }, photo = async p => { await p.setInputFiles('.u2-pg input[type=file]', PNG); await p.waitForTimeout(700); };
  const has = (l, re) => l.findIndex(x => re.test(x));
  const at = (d, hm) => new Date(day(d) + 'T' + hm + ':00+07:00').toISOString();
  /* floor 1 is closed for foremen: the server leaves the channel out */
  const hide = s => { delete s.w.chs.m1; s.w.plan.m1x = { id: 'm1x', project_id: 'p1', name: 'ไฟฟ้า ชั้น 1', lvl: 1, position: 99, start: day(0), dur: 3, pct: 0, preds: [], channel_id: 'm1', hold_channel_id: null }; };
  const ready = s => { hide(s); s.w.plan.st3 = { id: 'st3', project_id: 'p1', name: 'บันได ชั้น 3', lvl: 2, position: 50, start: day(-1), dur: 3, pct: 60, preds: [], channel_id: 's3', hold_channel_id: null, weight: 0 }; };
  let p, t, r;

  /* ---------- Today, my floors only ---------- */
  p = await open('foreman', { change: ready, items: 5 }); await p.go('#/today'); await p.waitForTimeout(400); t = await p.text(); r = await p.rows(); await p.shot('fm-today');
  ok(t.includes('จุดค้างของฉัน 2 · ต้องแก้ 1 · รอตรวจซ้ำ 1') && has(r, /C3-1 เหล็กยืนเสา · ชั้น 3 ?เลยกำหนด 1 วัน.*วิกฤต/) === 0 && has(r, /C3-2.*แจ้งแก้แล้ว · รอตรวจซ้ำ/) === 1, 'my open checks, the late one first', r);
  ok(has(r, /แบบหล่อคาน-พื้น ชั้น 3 ?รอผู้ตรวจรับ/) > 0 && has(r, /เหล็กเสา ชั้น 3 ?นัดแล้ว/) > 0, 'appointments and requests');
  ok(has(r, /บันได ชั้น 3 ?พร้อมขอตรวจ.*ทำแล้ว 60%/) > 0 && has(r, /เหล็กคาน-พื้น ชั้น 2 ?พร้อม/) < 0, 'work that can be asked for; not the one inspected already', r);
  ok(t.includes('คุณเห็นเฉพาะงานชั้น 2–3') && !/ชั้น 1/.test(t) && !await p.$('.u2-kpi'), 'floors 2–3 only');
  ok(await p.evaluate(() => document.body.innerText.includes('(โฟร์แมน · ชั้น 2–3)')), 'the title says which floors');
  ok(await p.evaluate(() => !window.__qcApp.model().docs.some(d => d.id === 'el1')), 'the report of floor 1 is nowhere in the app');
  await p.go('#/'); await p.waitForTimeout(400); t = await p.$eval('.u2-side', e => e.innerText); await p.shot('fm-project');
  ok(/ชั้น 2[\s\S]*B2-3[\s\S]*ชั้น 3[\s\S]*C3-1[\s\S]*ชั้นอื่น[\s\S]*ดูไม่ได้/.test(t) && !t.includes('ไม่ระบุโซน'), 'project page floor by floor, other floors closed', t);
  ok(JSON.stringify(await p.$$eval('.qa-nav > *', a => a.map(e => e.textContent.replace(/\d+/g, '')))) === JSON.stringify(['วันนี้', 'โครงการ', '+ ขอตรวจ', 'ฉัน']), 'the tabs are a foreman’s');
  await p.go('#/tasks/req'); t = await p.text(); ok(t.includes('นัดตรวจของฉัน') && t.includes('คำขอที่ส่งไว้') && /วันนี้[\s\S]*23:00 เหล็กเสา ชั้น 3/.test(t), 'my appointments', t); await p.shot('fm-visits');

  /* ---------- ask for an inspection ---------- */
  await p.click('.u2-plus'); await p.waitForTimeout(500); ok(await hash(p) === '#/tasks/ask', '+ ขอตรวจ opens the page');
  const ch = await p.$$eval('.u2-ch >> nth=0', a => [...a[0].querySelectorAll('button')].map(b => [b.innerText, b.disabled]));
  ok(ch.some(c => c[0] === 'บันได ชั้น 3' && !c[1]) && ch.some(c => /แบบหล่อคาน-พื้น ชั้น 3 · ขอแล้ว/.test(c[0]) && c[1]) && ch.some(c => /เทคอนกรีตคาน-พื้น ชั้น 2 · ยังขอไม่ได้/.test(c[0]) && c[1]) && !ch.some(c => /ชั้น 1/.test(c[0])), 'my floors; asked and held ones cannot be picked', ch);
  await p.click('summary'); ok((await p.text()).includes('ขอได้เมื่อ B2-3, S2-05 ผ่าน'), 'and it says why');
  await p.click('.u2-ch button:has-text("บันได ชั้น 3")'); await next(p, 200); ok(await hash(p) === '#/tasks/ask', 'no photo: not sent'); await photo(p); await p.fill('.u2-pg textarea', 'พร้อมตรวจ'); await p.shot('fm-ask');
  await next(p, 1500); t = await p.text(); const id = (await hash(p)).split('/').pop(); await p.shot('fm-asked');
  ok(t.includes('ส่งคำขอตรวจแล้ว') && t.includes('บันได ชั้น 3') && t.includes('09:00') && t.includes('พร้อมรูป 1 รูป'), 'sent', t);
  r = await p.fake('S=>[S.reqs,S.w.msgs]'); const q = r[0][id], m = r[1].filter(x => x.client_id === 'rqp_' + id)[0];
  ok(q && q.status === 'requested' && q.task_id === 'st3' && q.inspector_id === OTHER && q.contractor_id === 'ct_ksd' && q.note === 'พร้อมตรวจ' && m && m.photos.length === 1 && m.channel_id === 's3', 'on the server: the request, and its photo in the history of the sub-item', [q, m]);

  { const f = await open('foreman', { items: 5, change: s => { ready(s); s.reqs.q9 = Object.assign({}, s.reqs.q3, { id: 'q9', title: 'บันได ชั้น 3', task_id: 'st3', status: 'failed', hold: true }); } });
    await f.go('#/tasks/ask/st3'); const b = await f.$$eval('.u2-ch >> nth=0', a => [...a[0].querySelectorAll('button')].map(x => [x.innerText, x.disabled])); ok(b.some(c => c[0] === 'บันได ชั้น 3' && !c[1]), 'a failed hold request can be asked for again', b); }

  /* ---------- fixed, with a photo ---------- */
  await p.go('#/t/rc3/c31'); t = await p.text(); await p.shot('fm-item'); ok(['ไม่ผ่าน (รื้อทำใหม่) · วิกฤต', 'บจก. ก่อสร้างดี · ได้ใบแจ้งแก้ แจ้ง-001', 'เลย 1 วัน', 'งานยังไม่ปิด'].every(x => t.includes(x)), 'the check', t);
  ok((await foot(p)).join() === 'ส่งใบแจ้งแก้ทาง LINE อีกครั้ง,ขอเลื่อนวัน,ถ่ายรูปหลังแก้ก่อน' && await p.$eval('.u2-ft .pri', e => e.disabled), 'no photo: cannot say it is fixed', await foot(p));
  await p.go('#/tasks/recheck/rc3/c31'); ok(!await p.$('.u2-r3') && !await p.$('.u2-ft .pri'), 'no way to record a result'); await p.go('#/tasks/sign/rc3'); ok(!await p.$('canvas') && !await p.$('.u2-ft .pri'), 'nor to sign one');
  await p.go('#/tasks/forward/rc3/c31'); ok((await p.text()).includes('ใบแจ้งแก้ เลขที่ แจ้ง-001')); await next(p, 900); t = await p.text(); ok(t.includes('ส่งต่อใบแจ้งแก้แล้ว: C3-1') && (await p.fake('S=>S.events')).some(e => e.item === 'rc3.c31' && e.kind === 'notified' && /ส่งต่อ/.test(e.note)), 'sent on to the contractor: in the history', t);
  await p.go('#/tasks/extend/rc3/c31'); ok(!(await p.text()).includes('ผู้รับเหมาขอเลื่อน') && (await p.text()).includes('PM เป็นผู้อนุมัติ'), 'more days: a foreman’s reasons'); await next(p, 900); ok((await p.text()).includes('รอ PM อนุมัติ'), 'sent to the PM');
  await p.go('#/t/rc3/c31'); await p.waitForTimeout(300); ok((await foot(p)).includes('ดูคำขอเลื่อน (รอ PM)'), 'and shown on the check'); await photo(p); await p.fill('.u2-pg textarea', 'ผูกใหม่แล้ว'); await next(p, 1500); t = await p.text(); await p.shot('fm-fixed');
  r = await p.fake("S=>S.items['rc3.c31']"); ok(t.includes('แจ้งแก้แล้ว · รอตรวจซ้ำ') && t.includes('ปิดงานได้เฉพาะผู้ตรวจ') && r.status === 'fixed' && r.after.length === 1 && r.fixed_note === 'ผูกใหม่แล้ว', 'fixed, with the photo; still open', r);
  await p.go('#/t/rb2/b23'); ok((await p.text()).includes('ยังไม่ได้มอบจุดนี้ให้คุณ') && !await p.$('.u2-pg input[type=file]'), 'a check of my floors that is not mine: read only');
  await p.go('#/c/s2'); ok(await p.$('.u2-tl') && !await p.$('.u2-ft .pri'), 'the history of a sub-item'); await p.ctx.close();

  /* ---------- another time: the inspector offers, the foreman answers ---------- */
  const NOTE = 'ผู้ตรวจเสนอเวลาใหม่ (เดิม ส. 1 ม.ค. 13:00)\nเหตุผล: ติดงาน\nหมายเหตุ: พร้อมแล้ว';
  p = await open('qc'); await p.go('#/tasks/req/q3'); t = await p.text(); await p.shot('qc-inbox'); ok(t.includes('คำขอตรวจจากโฟร์แมนวิชัย') && (await foot(p)).length === 2 && (await foot(p))[1].startsWith('รับนัด'), 'the request of a foreman', t);
  await p.click('.u2-ft a'); await p.waitForTimeout(400); await p.fill('.u2-pg input[type=text]', 'ติดงาน'); await p.shot('qc-propose'); await next(p, 900); t = await p.text(); await p.shot('qc-proposed');
  r = await p.fake('S=>S.reqs.q3'); ok(t.includes('รอโฟร์แมนวิชัยตอบ') && r.status === 'requested' && r.scheduled_at === at(1, '15:00') && /^ผู้ตรวจเสนอเวลาใหม่ \(เดิม .* 13:00\)\nเหตุผล: ติดงาน$/.test(r.note), 'offered: not an appointment yet', r);
  await p.go('#/today'); ok(has(await p.rows(), /แบบหล่อคาน-พื้น ชั้น 3 ?รอโฟร์แมนวิชัยตอบ/) >= 0, 'Today says who must answer');
  await p.fake("S=>{S.reqs.q3.note=S.reqs.q3.note.replace('ผู้ตรวจเสนอเวลาใหม่','รับเวลานี้แล้ว')}"); await p.evaluate(() => window.__qcOnline.sync()); await p.waitForTimeout(2500);
  ok(await p.fake('S=>S.reqs.q3.status') === 'accepted', 'the foreman took it: this phone makes it an appointment'); await p.ctx.close();
  p = await open('qc', { change: s => { s.reqs.q3.note = NOTE.replace('ผู้ตรวจเสนอเวลาใหม่', 'รับเวลานี้แล้ว'); } }); await p.go('#/tasks/req/q3'); await p.waitForTimeout(500);
  ok(await p.fake('S=>S.reqs.q3.status') === 'requested' && (await p.text()).includes('กดรับนัดเพื่อยืนยัน'), 'a time this phone did not offer is never accepted by itself'); await p.ctx.close();
  p = await open('foreman', { change: s => { s.reqs.q3.note = NOTE; } }); await p.go('#/today'); ok(has(await p.rows(), /ผู้ตรวจเสนอเวลาใหม่/) >= 0, 'the foreman sees the offer'); await p.go('#/tasks/req/q3'); t = await p.text(); await p.shot('fm-counter');
  ok(/คุณขอ\s*ส\. 1 ม\.ค\. 13:00/.test(t) && t.includes('ติดงาน') && t.includes('“พร้อมแล้ว”'), 'what was asked, what is offered, why', t); await p.click('.u2-ft a'); await p.waitForTimeout(400); await next(p, 900);
  r = await p.fake('S=>S.reqs.q3'); ok(/^ขอเวลาอื่น \(เดิม ส\. 1 ม\.ค\. 13:00, .+\)\nหมายเหตุ: พร้อมแล้ว$/.test(r.note) && (await p.text()).includes('รอผู้ตรวจตอบ'), 'another time, same request, the times before it kept', r.note); await p.ctx.close();
  p = await open('foreman', { change: s => { s.reqs.q3.note = NOTE; } }); await p.go('#/tasks/req/q3'); const w0 = await p.fake('S=>S.reqs.q3.scheduled_at'); await next(p, 900); r = await p.fake('S=>S.reqs.q3');
  ok(r.scheduled_at === w0 && r.note.startsWith('รับเวลานี้แล้ว') && r.status === 'requested' && (await p.text()).includes('รับเวลาแล้ว'), 'the offered time is taken; only the inspector’s side can make it an appointment', r); await p.ctx.close();

  /* ---------- seen, signed on the foreman's own phone ---------- */
  const done = s => { s.insp.rb2.sign.done = { res: 'fix', at: new Date().toISOString() }; };
  p = await open('foreman', { change: done }); await p.go('#/today'); await p.waitForTimeout(400); r = await p.rows(); ok(has(r, /เหล็กคาน-พื้น ชั้น 2 · QC-2F-RB-001 ?รอรับทราบ.*ต้องแก้ 2 จุด/) >= 0, 'a signed result waits for me', r);
  await p.go('#/tasks/ack/rb2'); ok((await foot(p)).pop() === 'เซ็นชื่อก่อน' && await p.$eval('.u2-ft .pri', e => e.disabled), 'an empty box is not a signature');
  const b = await p.locator('.u2-pg canvas').boundingBox(); await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 160, b.y + 80, { steps: 5 }); await p.mouse.up(); await p.shot('fm-ack'); await next(p, 2000); t = await p.text(); await p.shot('fm-acked');
  const ack = (await p.fake('S=>S.w.msgs')).filter(x => /^ack_rb2_/.test(x.client_id))[0]; ok(ack && ack.photos.length === 1 && ack.channel_id === 's2', 'kept as my message, with the signature', ack);
  await p.go('#/tasks/ack/rb2'); await p.waitForTimeout(400); ok((await p.text()).includes('รับทราบผลตรวจแล้ว') && (await p.text()).includes('เวลาระบบ'), 'who and when, by the server’s clock');
  await p.go('#/today'); await p.waitForTimeout(400); ok(has(await p.rows(), /รอรับทราบ/) < 0, 'and no longer waiting'); await p.ctx.close();
  p = await open('qc', { change: s => { done(s); const a = s.insp.rb2.sign.done.at; s.w.msgs.push({ id: 1, client_id: 'ack_rb2_' + Date.parse(a).toString(36) + '_' + FM.slice(0, 8), project_id: 'p1', channel_id: 's2', item_id: null, author: FM, body: 'x', photos: [], created_at: a },
    { id: 2, client_id: 'ack_rb2_' + Date.parse(a).toString(36) + '_aaaaaaaa', project_id: 'p1', channel_id: 's2', item_id: null, author: FM, body: 'x', photos: [], created_at: '2020-01-01T00:00:00Z' }); } });
  await p.go('#/tasks/done/rb2'); await p.waitForTimeout(2500); r = await p.fake('S=>S.insp.rb2.sign.ack'); ok(r && r.by === FM && r.name === 'โฟร์แมนวิชัย' && (await p.text()).includes('โฟร์แมนรับทราบ'), 'the inspector’s app writes it into the report', r); await p.ctx.close();

  /* ---------- a signed recheck is seen too (J6-5u: on the card itself); each one by itself ---------- */
  const T1 = new Date(Date.now() - 36e5).toISOString(), T2 = new Date(Date.now() - 6e4).toISOString(), ins = { name: 'วิศวกรสมชาย', img: 'data:,' };
  const again = s => { done(s); s.insp.rb2.sign.rx = { ['b23@' + T1]: { item: 'b23', res: 'ok', ms: '2.5 ซม.', at: T1, t0: T1, ins }, ['s205@' + T2]: { item: 's205', res: 'ok', ms: '0.48 ม.', at: T2, t0: T2, ins } };
    for (const i of ['b23', 's205']) Object.assign(s.items['rb2.' + i], { status: 'approved', rres: 'ok', rdate: day(0) }); };
  p = await open('foreman', { change: again }); await p.go('#/today'); await p.waitForTimeout(500); t = await p.text(); r = await p.rows(); await p.shot('fm-released');
  ok(t.includes('เริ่มได้แล้ว: เทคอนกรีตคาน-พื้น ชั้น 2') && /ผู้ตรวจ\s*วิศวกรสมชาย/.test(t) && t.indexOf('เริ่มได้แล้ว') < t.indexOf('ผลตรวจซ้ำ S2-05 ชั้น 2') && t.indexOf('ผลตรวจซ้ำ S2-05') < t.indexOf('จุดค้างของฉัน'), 'released, then what waits for me, then my checks', t);
  ok(t.includes('ผล ผ่าน (วัด 0.48 ม.') && t.includes('ผลตรวจรอคุณรับทราบ (2)') && has(r, /ผลตรวจซ้ำ B2-3 ชั้น 2 ?รอรับทราบ/) >= 0 && has(r, /QC-2F-RB-001 ?รอรับทราบ/) >= 0, 'the newest recheck on its card, the others as lines', r);
  ok(await p.$eval('[data-ack] .pri', e => e.disabled && e.innerText === 'เซ็นชื่อก่อน'), 'not without a signature');
  const pen = async () => { const c = p.locator('.u2-pg canvas'); await c.scrollIntoViewIfNeeded(); const q = await c.boundingBox(); await p.mouse.move(q.x + 40, q.y + 40); await p.mouse.down(); await p.mouse.move(q.x + 160, q.y + 80, { steps: 5 }); await p.mouse.up(); };
  await p.$eval('[data-ack] canvas', e => { e.dataset.kept = 1; }); await pen(); await p.evaluate(() => window.__qcOnline.sync()); await p.waitForTimeout(1200); ok(await p.$('canvas[data-kept]'), 'a card being signed is not drawn again'); await p.click('[data-ack] .pri'); await p.waitForTimeout(2000); t = await p.text(); await p.shot('fm-released-seen');
  ok(t.includes('รับทราบแล้ว') && /โฟร์แมนรับทราบ\s*Foreman Test · [\s\S]*เวลาระบบ/.test(t) && t.indexOf('รับทราบแล้ว') < t.indexOf('ผลตรวจซ้ำ B2-3') && await p.locator('[data-ack] canvas').count() === 1, 'seen, said on its card; the next one is offered', t);
  r = (await p.fake('S=>S.w.msgs')).map(m => m.client_id); ok(r.length === 1 && r[0].startsWith('ack_rb2_s205_' + Date.parse(T2).toString(36) + '_'), 'a receipt of that recheck only', r);
  await p.go('#/tasks/ack/rb2/' + encodeURIComponent('b23@' + T1)); t = await p.text(); ok(t.includes('ผลตรวจซ้ำ B2-3 ชั้น 2') && t.includes('วัด 2.5 ซม.')); await pen(); await next(p, 2000); ok((await p.text()).includes('รับทราบผลตรวจแล้ว'), 'the other one on its own page');
  await p.go('#/c/s2'); await p.waitForTimeout(700); t = await p.text(); await p.shot('fm-history'); ok((t.match(/โฟร์แมนรับทราบ: Foreman Test/g) || []).length === 2 && (t.match(/โฟร์แมนรับทราบ: รอForeman Testรับทราบ/g) || []).length === 1 && !t.includes('รับทราบผลตรวจซ้ำ'), 'the history: a line of each result, not a message', t);
  const kept = (await p.fake('S=>S.w.msgs')).map(m => Object.assign({}, m, { author: FM, client_id: m.client_id.replace(/_[^_]*$/, '_' + FM.slice(0, 8)) })); await p.ctx.close();
  p = await open('qc', { change: s => { again(s); s.w.msgs = kept; } }); await p.go('#/tasks/result/rb2/s205'); await p.waitForTimeout(2500); r = await p.fake('S=>S.insp.rb2.sign'); t = await p.text(); await p.shot('qc-result');
  ok(Object.values(r.rx).every(v => v.ack && v.ack.by === FM && v.ins.img) && !r.ack && /โฟร์แมนรับทราบ\s*โฟร์แมนวิชัย/.test(t), 'both are written into the report, not the one of the first result', [r, t]);
  await p.go('#/tasks/done/rb2'); await p.waitForTimeout(500); ok(/โฟร์แมนรับทราบ\s*รอโฟร์แมนวิชัยรับทราบ/.test(await p.text()), 'the first result still waits', await p.text()); await p.ctx.close();
  p = await open('foreman', { pc: 1, change: again }); await p.go('#/today'); await p.waitForTimeout(500); ok(!await p.$('.u2-pg canvas') && has(await p.rows(), /ผลตรวจซ้ำ S2-05 ชั้น 2 ?รอรับทราบ/) >= 0, 'computer: lines only'); await p.ctx.close();

  /* ---------- computer, and today's server ---------- */
  p = await open('foreman', { pc: 1, change: ready, items: 5 }); await p.go('#/today'); await p.waitForTimeout(400); t = await p.text(); await p.shot('fm-pc'); ok(t.indexOf('งานพร้อมขอตรวจ') < t.indexOf('จุดค้างของฉัน') && t.includes('งานพร้อมขอตรวจ') && await p.wide() <= 0, 'computer: what can be asked for comes first'); await p.ctx.close();
  p = await open('foreman', { schema: 25 }); await p.go('#/t/rc3/c31'); ok((await foot(p)).join() === 'ส่งใบแจ้งแก้ทาง LINE อีกครั้ง,ถ่ายรูปหลังแก้ก่อน', 'schema 25: no asking for more days'); await p.go('#/tasks/forward/rc3/c31'); ok((await foot(p)).join() === 'กลับไปที่จุด', 'nor a record of sending on'); await p.ctx.close();
});
