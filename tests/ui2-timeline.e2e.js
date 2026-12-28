// New front end PR 1.8: everything that happened in a sub-item, each thing once (J15-1), the project page (J7-1) and the chats (J12).
const { run } = require('./ui2-fx.js');
run('ui2-timeline', async ({ open, ok, day, ME, OTHER, FM }) => {
  const evs = p => p.$$eval('.u2-tl .u2-ev', a => a.map(e => [e.dataset.k, e.innerText.replace(/\s+/g, ' ').trim()])), kinds = l => l.map(x => x[0]).join(), zones = p => p.$$eval('.u2-zone', a => a.map(e => e.innerText.replace(/\s+/g, ' ')));
  const t = (k, hm) => new Date(day(k) + 'T' + hm + ':00+07:00').toISOString();
  /* one week of work in floor 2: every step is in the report and in the server's history, as in real use */
  const story = S => {
    const q = S.insp.rb2.owner_id, pm = S.w.people[0].id, d = S.insp.rb2, e = (at, kind, item, to, o) => S.events.push(Object.assign({ at, kind, item: 'rb2.' + item, to, by: q }, o));
    d.created_at = t(-5, '09:40'); d.sign = { inspector: { name: 'วิศวกรสมชาย', img: 'data:,' }, done: { res: 'fix', at: t(-5, '09:45') } };
    for (const i of ['b23', 's205']) { e(t(-5, '09:40'), 'created', i, 'open'); e(t(-5, '10:00'), 'assign', i, FM); e(t(-5, '11:05'), 'notified', i, 'แจ้ง-001', { note: 'LINE' }); }
    d.extra.ntf = { b23: { at: t(-5, '11:05'), by: q, ct: 'ct_ksd', n: 'แจ้ง-001' }, s205: { at: t(-5, '11:05'), by: q, ct: 'ct_ksd', n: 'แจ้ง-001', fx: { at: t(-1, '15:40'), who: 'คุณบุญมี', how: 'โทร', by: q } } };
    e(t(-4, '09:00'), 'extend_req', 's205', day(3), { note: 'รอวัสดุ' }); e(t(-4, '10:00'), 'extend_ok', 's205', day(3), { by: pm }); e(t(-4, '10:00'), 'due', 's205', day(3), { by: pm, from: day(1) });
    e(t(-3, '14:00'), 'notified', 'b23', '', { note: 'ทวง → คุณบุญมี ทาง LINE' });
    const it = S.items['rb2.b23']; Object.assign(it, { status: 'approved', rres: 'ok', rdate: day(-2) });
    d.sign.rx = { x: { item: 'b23', res: 'ok', ms: '2.5 ซม.', at: t(-2, '16:06'), ins: { name: 'วิศวกรสมชาย' }, fx: { at: t(-2, '15:40'), who: 'คุณบุญมี', how: 'LINE', by: q } } };
    e(t(-2, '16:09'), 'status', 'b23', 'approved', { from: 'fixed' }); e(t(-2, '16:09'), 'recheck', 'b23', 'ok');
    const c3 = 'rc3.c32'; S.events.push({ at: t(-1, '16:10'), kind: 'status', item: c3, from: 'assigned', to: 'fixed', note: 'ปรับแนวแล้ว', by: S.items[c3].assignee_id }); S.insp.rc3.created_at = t(-3, '10:55');
    const m = (id, ch, au, at, body, item) => ({ id, project_id: 'p1', channel_id: ch, item_id: item || null, author: au, body, photos: [], created_at: at });
    S.w.msgs = [m(1, 'ch_room', pm, t(-1, '08:10'), 'พรุ่งนี้ตรวจเหล็กเสา ชั้น 3'), m(2, 's2', pm, t(-1, '11:20'), 'จะแก้เสร็จวันที่ 25', 'rb2.s205'), m(3, 's2', q, t(-1, '11:30'), 'รับทราบครับ'), m(4, 'ch_ann', pm, t(-1, '07:00'), 'พรุ่งนี้หยุดเทปูน')];
  };
  let p = await open('qc', { change: story }), l, x;

  /* ---------- J15-1 ---------- */
  await p.go('#/c/s2'); await p.waitForTimeout(500); l = await evs(p); x = await p.text(); await p.shot('timeline');
  ok(kinds(l) === 'rep,assign,told,extend_req,extend_ok,said,call,re,msg,call', 'everything once, oldest first', l);
  ok(l[0][1].includes('ลงนาม 09:45') && l[0][1].includes('ต้องแก้ 2 (B2-3, S2-05)') && l[0][1].includes('เปิดจุด S2-05') && !l[0][1].includes('เปิดจุด B2-3'), 'the report: signed when, what is wrong, a way to the check that is still open', l[0]);
  ok(l[0][1].includes('รอโฟร์แมนวิชัยรับทราบ') && l[7][1].includes('รอโฟร์แมนวิชัยรับทราบ'), 'both signed results wait for the foreman', l); ok(l[1][1].includes('B2-3, S2-05 ให้ โฟร์แมนวิชัย') && l[2][1].includes('แจ้ง-001 ถึง บจก. ก่อสร้างดี · 2 จุด'), 'one tap for two checks is one row', l.slice(1, 3));
  ok(l[7][1].includes('ผลตรวจซ้ำ ผ่าน') && l[7][1].includes('2.5 ซม.') && l[7][1].includes('ลงนามแล้ว') && l[6][1].includes('คุณบุญมี') && l[9][1].includes('ตรวจซ้ำ ›'), 'the signed recheck and both calls of the contractor', l.slice(6));
  ok(x.includes('ยังห้ามเท') && x.includes('รอตรวจซ้ำ 1') && x.includes('ถัดไป: เทคอนกรีตคาน-พื้น ชั้น 2 (หยุดรอตรวจ)') && x.includes('รับทราบครับ') && (await p.$$('.u2-day')).length === 5, 'state, what comes next, the messages, a line per day', x);
  ok(await p.$eval('.u2-ft .pri', e => e.innerText) === 'ตรวจซ้ำ (1 จุด)' && await p.wide() <= 0 && !(await p.$('.u2-talk + *')), 'the next thing to do at the bottom');
  await p.fill('.u2-talk textarea', 'พรุ่งนี้ตรวจซ้ำ 9 โมง'); await p.click('.u2-talk .qa-send'); await p.waitForTimeout(1500); ok((await p.text()).includes('พรุ่งนี้ตรวจซ้ำ 9 โมง') && (await p.fake(S => S.w.msgs)).some(m => m.channel_id === 's2' && !m.item_id && m.body.includes('9 โมง')), 'a message goes to the room of this sub-item');
  await p.go('#/c/s3'); await p.waitForTimeout(500); l = await evs(p); await p.shot('floor3');
  ok(kinds(l) === 'rep,late,req,told,req,req' || kinds(l).split(',').sort().join() === 'fixed,late,rep,req,req,req,told', 'floor 3: overdue once, the fix, three appointments', l);
  ok(l.some(e => e[1].includes('C3-1, C3-2 เลยกำหนด')) && l.some(e => e[1].includes('เลยนัด') && e[1].includes('นัดใหม่')) && l.filter(e => e[1].includes('(ถัดไป)')).length >= 1 && l.some(e => e[0] === 'fixed' && e[1].includes('โฟร์แมนวิชัย') && e[1].includes('ปรับแนวแล้ว')), 'missed and coming appointments, who fixed it', l);
  await p.go('#/c/m1'); await p.waitForTimeout(500); l = await evs(p); ok(kinds(l).includes('tell') && (await p.text()).includes('ถัดไป: แจ้ง หจก. ไฟฟ้ารุ่งเรือง · คุณวิทยา') && await p.$eval('.u2-ft .pri', e => e.innerText) === 'แจ้งผู้รับเหมา (3 จุด)', 'nobody was told: said, with the button', l);
  await p.click('.u2-row:has-text("ขั้นตอนตรวจและรายงาน")'); await p.waitForTimeout(500); ok(await p.evaluate(() => location.hash) === '#/c/m1/all' && /ขั้นตอนตรวจ[\s\S]*รายงาน \(\d/.test(await p.text()), 'steps and reports are still there');

  /* ---------- J7-1 ---------- */
  await p.go('#/'); await p.waitForTimeout(400); l = await zones(p); await p.shot('project');
  ok(l.length === 3 && /ชั้น 2 ยังห้ามเท .*รอตรวจซ้ำ 1 · เทคอนกรีต/.test(l[0]) && /ชั้น 3 เลยกำหนด ไม่ผ่าน 1 · รอตรวจซ้ำ 1 · นัดวันนี้ 23:00/.test(l[1]) && /ยังไม่แจ้งผู้รับเหมา ต้องแก้ 3 · หจก/.test(l[2]) && !(await p.$('[data-all]')), 'each sub-item: its state, what is left, what comes next', l);
  ok((await p.$$eval('.u2-cut', a => a.map(e => e.innerText)))[0] === 'นัดตรวจ', 'an inspector books from here');

  /* ---------- J12 ---------- */
  await p.go('#/c/ch_room'); await p.waitForTimeout(500); x = await p.text(); await p.shot('room');
  ok(x.includes('แชททั้งโครงการ') && x.includes('3 คน') && x.includes('คุยในงาน · S2-05') && x.includes('ส่งใบแจ้งแก้ เลขที่ แจ้ง-001 ถึง บจก. ก่อสร้างดี') && !x.includes('รับทราบครับ'), 'the room, with what was said and sent in the work', x);
  await p.click('.u2-ch button:has-text("ประกาศ")'); await p.waitForTimeout(400); ok(await p.evaluate(() => location.hash) === '#/c/ch_ann', 'the announcements can be reached'); await p.go('#/c/ch_room');
  await p.click('text=เปิดงานนี้'); await p.waitForTimeout(500); x = await p.text(); await p.shot('itemchat'); ok(x.includes('คุยเรื่องงานนี้: S2-05') && x.includes('จะแก้เสร็จวันที่ 25') && !x.includes('รับทราบครับ'), 'the messages of one check', x);
  await p.fill('.u2-talk textarea', 'ขอรูปด้วย'); await p.click('.u2-talk .qa-send'); await p.waitForTimeout(1500); ok((await p.fake(S => S.w.msgs)).some(m => m.item_id === 'rb2.s205' && m.body === 'ขอรูปด้วย'), 'and one more'); await p.ctx.close();

  /* ---------- a sub-item without anything open; today's server ---------- */
  const more = S => { story(S); const z = (id, name, position) => { S.w.chs[id] = { id, project_id: 'p1', name, category: 'งานโครงสร้าง', kind: 'zone', hold: 'H', standard_ref: '', position }; }; z('s1', 'เสา-คาน-พื้น ชั้น 1', 0); z('s4', 'เสา-คาน-พื้น ชั้น 4', 9); z('s5', 'เสา-คาน-พื้น ชั้น 5', 10);
    const pl = (id, c, o) => { S.w.plan[id] = Object.assign({ id, project_id: 'p1', name: 'งาน ' + c, lvl: 0, position: 50, start: day(9), dur: 5, pct: 0, preds: [], channel_id: c, hold_channel_id: null, weight: 0 }, o); }; pl('x4', 's4'); pl('x5', 's5', { start: day(-3), pct: 40 });
    S.insp.f1 = Object.assign({}, S.insp.rb2, { id: 'f1', docno: 'QC-1F-RB-001', extra: { v: 2 }, sign: { inspector: { name: 'x', img: 'data:,' } } }); S.items['f1.a'] = Object.assign({}, S.items['rb2.ok1'], { id: 'f1.a', inspection_id: 'f1', loc: 'เสา-คาน-พื้น ชั้น 1 · B1' }); };
  p = await open('pm', { change: more, schema: 25 }); await p.go('#/'); await p.waitForTimeout(600); l = await zones(p); ok(l.length === 3 && (await p.$eval('[data-all]', e => e.innerText)).includes('แสดงทั้งหมด (6 งานย่อย · 2 หมวด)'), 'only what has something open, and a button', l);
  await p.click('[data-all]'); l = await zones(p); await p.shot('all'); ok(l.length === 6 && l.some(z => /ชั้น 1 อนุญาตให้ทำต่อ ผ่านครบ/.test(z)) && l.some(z => /ชั้น 4 ยังไม่เริ่ม เริ่ม/.test(z)) && l.some(z => /ชั้น 5 กำลังทำ 40%/.test(z)), 'all of them, with how far they are', l);
  await p.go('#/c/s1'); await p.waitForTimeout(400); l = await evs(p); ok(l.length === 1 && l[0][1].includes('ผลตรวจ ผ่าน') && l[0][1].includes('อนุญาตให้ทำต่อ') && !(await p.$('.u2-ft .pri')), 'passed: the work may go on', l);
  await p.go('#/c/s2'); await p.waitForTimeout(400); ok((await evs(p)).length === 10, 'today’s server: the same page'); await p.ctx.close();
  /* without the server's history the report still tells it */
  p = await open('pm', { change: S => { story(S); S.events = []; } }); await p.go('#/c/s2'); await p.waitForTimeout(500); l = await evs(p); ok(kinds(l) === 'rep,told,call,re,msg,call', 'no history on the server: from the report', l); await p.ctx.close();
  p = await open('pm', { change: S => { for (let i = 0; i < 45; i++) S.w.msgs.push({ id: i, project_id: 'p1', channel_id: 's2', item_id: null, author: OTHER, body: 'ข้อความ ' + i, photos: [], created_at: t(-9, '10:' + (10 + i)) }); }, pc: 1 });
  await p.go('#/c/s2'); await p.waitForTimeout(500); ok((await p.$$('.u2-tl .qa-msg')).length < 30 && (await p.text()).includes('ดูก่อนหน้านี้'), 'a long history starts with its newest 30'); await p.click('text=ดูก่อนหน้านี้'); ok((await p.$$('.u2-tl .qa-msg')).length === 45 && await p.$('.qa-aside:not([hidden])'), 'and shows all on request', [(await p.$$('.u2-tl .qa-msg')).length, !!(await p.$('.qa-aside:not([hidden])'))]); await p.shot('pc'); await p.ctx.close();
  p = await open('foreman'); await p.go('#/c/s2'); ok((await evs(p)).length > 0 && !(await p.$('.u2-ft .pri')), 'a foreman reads the same history, with nothing to record'); await p.ctx.close();
});
