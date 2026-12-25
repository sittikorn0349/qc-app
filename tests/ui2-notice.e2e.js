// New front end PR 1.6: the fix notice: who is not told yet (J3-1), the notice (J3-2), sent in LINE or as a PDF (J3-3).
const { run } = require('./ui2-fx.js');
run('ui2-notice', async ({ open, ok }) => {
  const foot = p => p.$$eval('.u2-ft .u2-b', a => a.map(e => e.innerText.trim())), ntf = (p, id) => p.evaluate(i => (window.__qcForm.doc(i) || {}).ntf, id);
  const share = p => p.evaluate(() => { window.__sh = []; navigator.canShare = () => true; navigator.share = d => { window.__sh.push([d.files[0].name, d.files[0].type, d.files[0].size]); return Promise.resolve(); }; });
  const make = async p => { await p.click('.u2-ft .pri'); await p.waitForFunction(() => location.hash.startsWith('#/tasks/sent/'), null, { timeout: 40000 }); await p.waitForTimeout(400); };

  /* ---------- the inspector: list → notice → LINE → sent ---------- */
  let p = await open('qc'), t, r;
  await p.click('a[href="#/tasks/tell"]'); await p.waitForTimeout(400); r = await p.rows(); t = await p.text();
  ok(/^หจก. ไฟฟ้ารุ่งเรือง · 3 จุด ?ยังไม่แจ้งผู้รับเหมา/.test(r[0]) && r[0].includes('QC-1F-EL-003'), 'one line per contractor and report', r); await p.shot('tell');
  ok(t.includes('แจ้งแล้ววันนี้') && r.some(x => x.includes('บจก. ก่อสร้างดี') && x.includes('แจ้ง-001')), 'told today, with its number', r);
  await p.click('.u2-row >> nth=0'); await p.waitForTimeout(500); t = await p.text();
  ok(t.includes('แจ้ง-1F-002') && t.includes('คุณวิทยา') && t.includes('089-111-2222') && t.includes('ไม่มีงานที่ต้องหยุดรอ') && t.includes(' · ผู้ตรวจ'), 'number after the last one, who, which work waits, by whom', t);
  ok(await p.locator('.u2-pg [data-item]').count() === 3 && await p.wide() <= 0, 'its three checks'); await p.shot('notice');
  r = await foot(p); ok(r[0] === 'โทรหาคุณวิทยา' && r[1] === 'ส่งทาง LINE' && await p.$eval('.u2-ft a', e => e.getAttribute('href')) === 'tel:0891112222', 'call and send', r);
  await make(p); t = await p.text(); await p.shot('sent');
  ok(t.includes('ส่งใบแจ้งแก้แล้วใช่ไหม') && t.includes('เริ่มนับวันครบกำหนด') && await p.$eval('.u2-card a[target]', e => decodeURIComponent(e.href).includes('https://example.test/s/') && e.href.startsWith('https://line.me/R/share?text=')), 'LINE opens with the link to the PDF', t);
  await share(p); await p.click('text=ส่งเป็นไฟล์ PDF'); await p.waitForTimeout(300); r = await p.evaluate(() => window.__sh);
  ok(r.length === 1 && r[0][0] === 'ใบแจ้งแก้_แจ้ง-1F-002.pdf' && r[0][1] === 'application/pdf' && r[0][2] > 5000, 'or the PDF itself through the share menu', r);
  ok(!(await ntf(p, 'el1')), 'nothing is marked before “ส่งแล้ว”');
  await p.click('.u2-ft a'); await p.waitForTimeout(400); ok((await p.text()).includes('แจ้ง-1F-002'), '“ยังไม่ได้ส่ง” goes back, the same number'); await make(p);
  await p.click('.u2-ft .pri'); await p.waitForTimeout(1500); t = await p.text(); r = await ntf(p, 'el1');
  ok(t.includes('บันทึกแล้ว · ส่งใบแจ้งแก้แล้ว') && Object.keys(r || {}).length === 3 && r.e1.n === 'แจ้ง-1F-002' && r.e1.ct === 'ct_el', 'the three checks are told, with number and contractor', [t, r]); await p.shot('told');
  await p.waitForTimeout(2500); r = await p.fake(S => [S.insp.el1.extra.ntf, (S.events || []).filter(e => e.kind === 'notified').length]);
  ok(r[0] && r[0].e2 && r[1] === 3, 'on the server too, and in the history of each check', r);
  await p.click('.u2-ft a'); await p.waitForTimeout(500); ok(!(await p.text()).includes('ยังไม่แจ้งผู้รับเหมา 1 ราย'), 'gone from Today');
  await p.go('#/tasks/tell'); t = await p.text(); ok(t.includes('แจ้งผู้รับเหมาครบแล้ว') && t.includes('แจ้ง-1F-002'), 'and in the list of today'); await p.ctx.close();

  /* ---------- failed again after a recheck: told once more ---------- */
  p = await open('qc', { change: S => { Object.assign(S.items['rb2.s205'], { rres: 'bad', rnote: 'วัดได้ 0.44 ม.', rchk_at: new Date(Date.now() + 1000).toISOString() }); } });
  await p.go('#/tasks/tell'); r = await p.rows(); ok(r.some(x => x.includes('บจก. ก่อสร้างดี · 1 จุด') && x.includes('S2-05')), 'a check that failed its recheck waits to be told again', r);
  await p.go('#/tasks/notice/rb2/ct_ksd'); t = await p.text();
  ok(t.includes('แจ้งซ้ำหลังตรวจซ้ำ') && t.includes('ตรวจซ้ำยังไม่ผ่าน วัดได้ 0.44 ม.') && t.includes('เทคอนกรีตคาน-พื้น ชั้น 2 ยังห้ามเท'), 'said on the notice, with what still waits', t); await p.ctx.close();

  /* ---------- a wide computer: the file is downloaded; no contractor named ---------- */
  p = await open('qc', { pc: 1, schema: 25, change: S => { S.items['el1.e3'].contractor_id = null; } });
  await p.go('#/tasks/tell'); r = await p.rows(); ok(r.some(x => x.includes('ยังไม่ระบุผู้รับเหมา')) && await p.locator('a[href="#/tasks/assign/el1"]').count() === 1, 'a check without a contractor goes to the page that names one', r);
  await p.go('#/tasks/notice/el1/ct_el'); await make(p);
  await p.evaluate(() => { navigator.canShare = undefined; navigator.share = undefined; });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('text=ส่งเป็นไฟล์ PDF')]); ok(/\.pdf$|^download$/.test(dl.suggestedFilename()) /* without a UTF-8 locale the browser drops the Thai name */ && require('fs').statSync(await dl.path()).size > 5000, 'downloads the PDF', dl.suggestedFilename()); await p.shot('pc');
  await p.click('.u2-ft .pri'); await p.waitForTimeout(1200); ok(Object.keys(await ntf(p, 'el1') || {}).length === 2 && !(await p.fake(S => S.calls)).some(c => String(c).includes('itemNote')), 'today’s server: told is kept in the report'); await p.ctx.close();

  /* ---------- the PM sends it too ---------- */
  p = await open('pm'); await p.go('#/tasks/notice/el1/ct_el'); await make(p); await p.click('.u2-ft .pri'); await p.waitForTimeout(1500); t = await p.text();
  r = await p.fake(S => S.insp.el1.extra.ntf); ok(t.includes('บันทึกแล้ว') && r && r.e1 && r.e3, 'the PM sends the notice: the server marks the inspector’s report', [t, r]); await p.ctx.close();
  p = await open('pm', { schema: 25 }); await p.go('#/tasks/notice/el1/ct_el'); await make(p); r = await foot(p);
  ok(r.length === 1 && (await p.text()).includes('ผู้ตรวจที่ทำรายงานนี้เป็นคนกดบันทึก'), 'before 032 a PM can send but not mark it', r); await p.ctx.close();

  /* ---------- no link (no signal): the file is offered ---------- */
  p = await open('qc'); await p.evaluate(() => { window.__qcWS.share = () => Promise.reject(new Error('x')); }); await p.go('#/tasks/notice/el1/ct_el'); await make(p);
  ok((await p.text()).includes('ส่งเป็นไฟล์ PDF แทน'), 'without a link the PDF file is still there'); await p.ctx.close();
});
