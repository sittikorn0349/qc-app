// New front end PR 1.5: inspect (J2-2a), sum up (J2-2b), assign (J2-3), sign with the three results, licence (J2-4); the inspector signs alone.
const { run } = require('./ui2-fx.js');
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
run('ui2-inspect', async ({ open, ok }) => {
  const hash = p => p.evaluate(() => location.hash), foot = p => p.$$eval('.u2-ft .u2-b', a => a.map(e => e.innerText.trim()));
  const sign = async p => {
    await p.locator('.u2-pg canvas:visible').scrollIntoViewIfNeeded(); const b = await p.locator('.u2-pg canvas:visible').boundingBox();
    await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 160, b.y + 80, { steps: 5 }); await p.mouse.up();
  };
  const next = async p => { await p.click('.u2-ft .pri'); await p.waitForTimeout(700); };
  const rep = (p, id) => p.evaluate(i => window.__qcForm.doc(i), id);
  const licence = p => p.evaluate(() => {
    localStorage.setItem('qc-lic-type', 'สามัญวิศวกร'); localStorage.setItem('qc-lic-fld', 'โยธา');
    localStorage.setItem('qc-lic', 'สย. 12345'); localStorage.setItem('qc-lic-exp', '2028-06-30');
  });
  const start = async p => {
    await p.go('#/tasks/req/q1'); await next(p);
    await p.waitForFunction(() => location.hash.startsWith('#/tasks/check/'), null, { timeout: 10000 }); await p.waitForTimeout(500);
    return (await hash(p)).split('/').pop();
  };
  const pos = i => p.locator('.u2-pos').nth(i);

  /* ---------- start from the appointment, fix → assign → sign, the contractor refuses ---------- */
  let p = await open('qc'), t;
  const id = await start(p); let d = await rep(p, id);
  ok(d.meta.req === 'q1' && d.items.length > 3, 'เริ่มตรวจ opens the checks of that appointment', d.items.length); t = await p.text();
  ok(t.includes('ตรวจ: เหล็กเสา ชั้น 3') && t.includes('ตรวจแล้ว 0/') && await p.$eval('.u2-ft .pri', e => e.disabled && e.innerText.includes('เหลืออีก')), 'title, count, cannot go on yet', t.slice(0, 200)); await p.shot('check');
  const n = d.items.length;
  for (let i = 0; i < n; i++) await pos(i).locator('[data-v=ok]').click();
  await pos(1).locator('[data-v=fix]').click(); await pos(1).locator('input[aria-label="ตำแหน่ง"]').fill('C3-4'); await pos(1).locator('input[aria-label="ค่าที่วัดได้"]').fill('2.0'); await pos(1).locator('textarea').fill('ระยะไม่ถึง');
  await pos(1).locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
  await p.waitForTimeout(1200); d = await rep(p, id); const x = d.items[1];
  ok(x.res === 'fix' && x.loc === 'เสา-คาน-พื้น ชั้น 3 · C3-4' && x.ms.v === '2.0' && x.note === 'ระยะไม่ถึง' && x.before.length === 1, 'result, place, value, note and photo are in the report', x);
  ok(!!d.meta.t0 && !!d.meta.t1, 'and the time from the first to the last check');
  await p.locator('.u2-card .dash').first().click(); await p.waitForTimeout(400);
  ok(await p.$eval('.u2-ft .pri', e => e.innerText.includes('เหลืออีก 1 ข้อ')), 'one more place of the same check, not done yet');
  await pos(1).locator('[data-v=ok]').click(); await p.waitForTimeout(900); d = await rep(p, id);
  ok(d.items.length === n + 1 && d.items[1].chk === d.items[0].chk && d.items[1].res === 'ok', 'it sits after the first place', d.items.slice(0, 3));
  await next(p); t = await p.text();
  ok(t.includes('ผ่าน ' + n) && t.includes('ต้องแก้ 1') && t.includes('ตรวจครบ ' + (n + 1) + '/' + (n + 1)) && t.includes('C3-4') && t.includes('วัดได้ 2.0'), 'the sum', t); await p.shot('done');
  await next(p); ok((await hash(p)).startsWith('#/tasks/assign/') && (await foot(p))[0] === 'ถัดไป: ลงนาม', 'then the checks to fix'); await next(p); await p.waitForTimeout(300);
  t = await p.text(); ok(t.includes('ลงนามผลตรวจ') && t.includes('ใบอนุญาตยังไม่ครบ'), 'sign: says the licence is not complete', t);
  ok(await p.$eval('[data-v=ok]', e => e.disabled) && await p.$eval('[data-v=fix]', e => e.getAttribute('aria-checked')) === 'true', '“ผ่าน” is closed with something to fix; “ต้องแก้” is suggested');
  await licence(p); await p.go('#/today'); await p.go('#/tasks/sign/' + id); t = await p.text();
  ok(['สามัญวิศวกร', 'โยธา', 'สย. 12345', '30 มิ.ย. 2571'].every(s => t.includes(s)) && !t.includes('ยังไม่ครบ'), 'the full licence from my settings', t); await p.shot('sign');
  await next(p); await p.click('.u2-ft .pri'); await p.waitForTimeout(200); ok((await hash(p)).endsWith('/me'), 'an empty box is not a signature');
  await sign(p); await p.click('.u2-ft .pri'); await p.waitForTimeout(200); ok((await hash(p)).endsWith('/me'), 'nor one without the statement');
  await p.check('.u2-ck input'); await p.shot('pad'); await next(p);
  t = await p.text(); ok((await hash(p)) === '#/tasks/sign/' + id && (await foot(p))[0] === 'ยืนยันลงนาม' && t.includes('แอปแจ้งโฟร์แมนวิชัยให้รับทราบในเครื่องของเขา') && !/พยาน|ไม่อยู่หน้างาน|ผู้แทนผู้รับเหมา/.test(t), 'the inspector signs alone; the foreman acknowledges', t);
  await p.ctx.setOffline(true); const back = await hash(p); await p.go('#/today'); await p.go(back); t = await p.text(); await p.shot('no-signal'); ok(t.includes('ไม่มีอินเทอร์เน็ต') && (await foot(p))[0] === 'ยืนยันลงนาม (บันทึกในเครื่อง)', 'no signal: says it is kept on this phone', t);
  await p.ctx.setOffline(false); await p.go('#/today'); await p.go(back);
  await next(p); await p.waitForTimeout(1500); d = await rep(p, id); const s = (await p.fake('s=>s.insp'))[id], g = d.sign;
  ok(g.done && g.done.res === 'fix' && g.done.cert.startsWith('ข้าพเจ้ารับรองว่า') && g.inspector.exp === '2028-06-30' && g.inspector.img.startsWith('data:image/png') && !g.ctr_none && !(g.contractor || {}).img, 'signed: result, statement, licence; nothing about the contractor', Object.keys(g));
  ok(s && s.sign.done && !s.sign.ctr_none, 'and on the server');
  ok(await p.fake('s=>s.reqs.q1.status') === 'failed', 'the appointment: not passed, waits for the fix');
  t = await p.text(); ok(t.includes('ผู้ลงนาม') && t.includes('เวลาลงนาม') && (await foot(p)).join().includes('แจ้งผู้รับเหมา'), 'then tell the contractor', t);
  await p.go('#/tasks/check/' + id); ok(!await p.$('.u2-r3'), 'signed: no longer to be changed here');
  await p.go('#/reports/view/' + id); await p.click('.u2-pg .u2-b:has-text("ออกฉบับแก้ไข")'); await p.waitForTimeout(900);
  ok(await p.evaluate(() => document.body.classList.contains('signed') && !!document.querySelector('#btn-rev')), 'the full form is locked and offers a revision'); await p.ctx.close();

  /* ---------- everything passes ---------- */
  p = await open('qc', { schema: 25 }); await licence(p); const id2 = await start(p);
  for (let i = 0, m = await p.locator('.u2-pos').count(); i < m; i++) await pos(i).locator('[data-v=ok]').click();
  await p.waitForTimeout(1200);
  /* the full form can mark a check ไม่เกี่ยวข้อง: it is answered, not left over */
  await p.evaluate(id => window.__qcForm.patchDoc(id, s => { s.items[2].res = 'na'; }), id2); await p.waitForTimeout(1000);
  await p.go('#/tasks/done/' + id2); await p.waitForTimeout(400); t = await p.text();
  ok(t.includes('ตรวจครบ') && t.includes('ไม่เกี่ยวข้อง 1 ข้อ') && (await foot(p)).join().includes('ลงนาม'), 'a check that does not apply does not stop the signing', t);
  await next(p);
  ok((await hash(p)).startsWith('#/tasks/sign/') && await p.$eval('[data-v=ok]', e => e.getAttribute('aria-checked')) === 'true' && await p.$eval('[data-v=bad]', e => e.disabled), 'nothing to fix: straight to signing, “ผ่าน”');
  await next(p); await sign(p); await p.check('.u2-ck input'); await next(p); await next(p); await p.waitForTimeout(1200); d = await rep(p, id2);
  ok(d.sign.done.res === 'ok' && d.sign.inspector.img.startsWith('data:') && !(d.sign.contractor || {}).img && !d.sign.ctr_none, 'signed by the inspector alone');
  ok(await p.fake('s=>s.reqs.q1.status') === 'passed', 'the appointment passes: the next step is free');
  ok(await p.wide() <= 0, 'fits the phone'); await p.ctx.close();

  /* ---------- the list fitted to the site: add a check, change its words, not applicable with a reason ---------- */
  p = await open('qc'); const id3 = await start(p); d = await rep(p, id3); const was = d.items.map(i => i.chk), m = was.length;
  const card = x => p.locator('.u2-card', { has: p.locator('b', { hasText: x }) }).first(), sheet = p.locator('.qa-sheet');
  await pos(0).locator('[data-v=ok]').click();
  await p.click('text=+ เพิ่มข้อตรวจ'); await sheet.locator('.pri').click(); ok(await sheet.count() === 1, 'an empty check is not added');
  await sheet.locator('input').fill('เหล็กเสริมใต้ถังน้ำ'); await p.waitForTimeout(200); await p.shot('fit-add'); await sheet.locator('.pri').click(); await p.waitForTimeout(900);
  d = await rep(p, id3); const nw = d.items[m] || {};
  ok(d.items.length === m + 1 && nw.chk === 'เหล็กเสริมใต้ถังน้ำ' && nw.loc.startsWith('เสา-คาน-พื้น ชั้น 3') && d.meta.adj[nw.id].add === 1 && d.items[0].res === 'ok', 'a check added at the site, in the zone of the job; answers stay', nw);
  await card(was[1]).locator('text=ปรับข้อนี้').click(); await sheet.locator('textarea').fill('ระยะปลอกช่วงโคนเสา'); await sheet.locator('.pri').click(); await p.waitForTimeout(900);
  d = await rep(p, id3); ok(d.items[1].chk === 'ระยะปลอกช่วงโคนเสา' && d.meta.adj[d.items[1].id].was === was[1] && (await p.text()).includes('ข้อความเดิม: ' + was[1]), 'other words, the old ones are kept and shown', d.meta.adj);
  const na = async (chk, why) => { await card(chk).locator('text=ปรับข้อนี้').click(); await p.waitForTimeout(150); await p.shot('fit-sheet'); if (why) { await sheet.locator('input').fill(why); await sheet.locator('text=ตามเหตุผลนี้').click(); } else await sheet.locator('text=ไม่มีในแบบ').click(); await p.waitForTimeout(900); };
  await na(was[2]); await na(was[3], 'ใช้ตะแกรงสำเร็จรูป'); d = await rep(p, id3); t = await p.text(); await p.shot('fit-na');
  ok(d.items.length === m - 1 && d.meta.na.map(x => x.why).join() === 'ไม่มีในแบบ,ใช้ตะแกรงสำเร็จรูป' && t.includes('ไม่เกี่ยวข้อง (2)'), 'not applicable, with the reason', d.meta.na);
  await card(was[2]).locator('text=เอาข้อนี้กลับมา').click(); await p.waitForTimeout(900); d = await rep(p, id3);
  ok(d.items[2].chk === was[2] && d.meta.na.length === 1, 'and back at its place', d.items.map(i => i.chk));
  await card('เหล็กเสริมใต้ถังน้ำ').locator('[data-v=bad]').click(); await p.waitForTimeout(600); await card('เหล็กเสริมใต้ถังน้ำ').locator('text=ปรับข้อนี้').click();
  ok((await sheet.innerText()).includes('เลือกไม่เกี่ยวข้องไม่ได้') && await sheet.locator('text=ไม่มีในแบบ').count() === 0, 'a check that has to be fixed cannot be put aside'); await p.keyboard.press('Escape');
  await card('เหล็กเสริมใต้ถังน้ำ').locator('[data-v=ok]').click();
  for (let i = 0, l = p.locator('.u2-pos [data-v=ok]'), n = await l.count(); i < n; i++) if (await l.nth(i).getAttribute('aria-checked') !== 'true') await l.nth(i).click();
  await p.waitForTimeout(1500); ok(await p.wide() <= 0, 'fits the phone');
  const rows3 = await p.fake('s=>Object.values(s.items).filter(i=>i.inspection_id.length>6).map(i=>i.chk+"|"+i.res)');
  ok(rows3.length === m && rows3.every(x => x.endsWith('|ok')) && !rows3.some(x => x.startsWith(was[3])), 'the server has the answered checks only: it can sign', rows3);
  ok(await p.fake('s=>Object.values(s.insp).some(i=>(i.meta.na||[]).length===1&&Object.keys(i.meta.adj||{}).length===2)'), 'the header carries what was changed');
  await next(p); t = await p.text(); ok(t.includes('ไม่เกี่ยวข้อง 1') && t.includes('ปรับที่หน้างาน 2 ข้อ') && t.includes('ตรวจครบ ' + m + '/' + m), 'the sum says so', t); await p.shot('fit-done');
  await licence(p); await next(p); await next(p); await sign(p); await p.check('.u2-ck input'); await next(p); await next(p); await p.waitForTimeout(1200);
  d = await rep(p, id3); ok(d.sign.done.res === 'ok' && d.sign.inspector.img.startsWith('data:') && d.meta.na.length === 1 && (await p.text()).includes('เวลาลงนาม'), 'a fitted report is signed, with the reasons in it', d.meta);
  await p.go('#/reports/view/' + id3); t = await p.text(); ok(t.includes('เหตุผล: ใช้ตะแกรงสำเร็จรูป') && t.includes('เพิ่มที่หน้างาน') && t.includes('ข้อความเดิม: ' + was[1]), 'the report page too', t.slice(0, 600));
  await p.evaluate(i => window.__qcApp.openDoc ? window.__qcApp.openDoc(i) : window.__qcForm.openDoc(i), id3); await p.waitForTimeout(600);
  const pdf = await p.evaluate(async () => { const r = document.getElementById('pdfroot'); let h = ''; const o = new MutationObserver(() => { if (r.textContent.length > h.length) h = r.textContent; }); o.observe(r, { childList: true, subtree: true }); await window.__qcActions.pdfBlob('full'); o.disconnect(); return h; });
  ok(pdf.includes('รายการที่ไม่เกี่ยวข้องกับงานนี้') && pdf.includes('ใช้ตะแกรงสำเร็จรูป') && pdf.includes('เพิ่มที่หน้างาน') && pdf.includes('ข้อความเดิม: ' + was[1]), 'and the PDF', pdf.slice(0, 500));
  const cur = () => p.evaluate(() => { const c = window.__qcForm.doc(window.__qcForm.currentId()); return { id: window.__qcForm.currentId(), items: c.items, meta: c.meta }; });
  const marks = c => c.items.filter(i => (c.meta.adj || {})[i.id]).map(i => i.chk).join();
  await p.evaluate(() => { const b = document.getElementById('btn-rev'); b.click(); b.click(); }); await p.waitForTimeout(1200); let c2 = await cur();
  ok(c2.meta.revOf === id3 && marks(c2) === 'ระยะปลอกช่วงโคนเสา,เหล็กเสริมใต้ถังน้ำ' && c2.meta.na.length === 1, 'a revision keeps the marks and the reasons', [c2.id, c2.meta]);
  await p.evaluate(() => window.__qcActions.dupRecord()); await p.waitForTimeout(900); c2 = await cur();
  ok(!c2.meta.revOf && !c2.meta.na && marks(c2) === 'ระยะปลอกช่วงโคนเสา,เหล็กเสริมใต้ถังน้ำ' && (c2.items.find(i => i.chk === was[3]) || {}).res === '', 'a copy asks the check again: the reason was for the other job', [c2.meta, c2.items.map(i => i.chk + '|' + i.res)]); await p.ctx.close();

  /* ---------- signed before the contractor's step was taken out: what was signed is still shown ---------- */
  const G = { inspector: { name: 'วิศวกรสมชาย', img: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }, done: { res: 'fix', at: new Date().toISOString() } };
  for (const [x, re] of [[{ contractor: { name: 'คุณบุญมี', pos: 'หัวหน้าช่าง', img: G.inspector.img } }, /คุณบุญมี · หัวหน้าช่าง · เซ็นรับทราบแล้ว/], [{}, null]]) {
    p = await open('qc', { change: s => { s.insp.rb2.sign = Object.assign({}, G, x); } }); await p.go('#/tasks/done/rb2'); t = await p.text();
    ok(re ? re.test(t) : !/\nผู้รับเหมา\n/.test(t), re ? 'an old report keeps it: ' + Object.keys(x)[0] : 'a new one has no line for the contractor', t); await p.ctx.close(); }

  /* ---------- who may not ---------- */
  p = await open('pm'); await p.go('#/tasks/sign/rc3'); t = await p.text(); ok(!t.includes('เซ็นชื่อผู้ตรวจ'), 'PM cannot sign');
  await p.go('#/tasks/done/rc3'); t = await p.text(); ok(t.includes('ต้องแก้ 1') && t.includes('ไม่ผ่าน 1'), 'PM reads the result', t); await p.ctx.close();
});
