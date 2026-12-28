// Run: python3 -m http.server 8911 (repo root) & node tests/ui2-rep.e2e.js [path]
// One report, all of it: checks (J21-1, JD-40), head (J21-2, JD-40b), one check (J21-3), drawing (J21-4), adding checks (J21-5),
// pins (J16-9), revision (J17-5), and the library with folders (J17-1, JD-9). Offline mode, phone and computer.
const { chromium } = require('playwright');
const fs = require('fs');
const { newProject } = require('./np.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAAQklEQVR42u3PMQ0AAAgDoC251a3hHFJBByqZSFYwMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL6dAAJ9AJ1xXwBbgAAAABJRU5ErkJggg==', 'base64');
const IMG = n => ({ name: n + '.png', mimeType: 'image/png', buffer: PNG });

(async () => {
  const browser = await chromium.launch(); let pass = 0, fail = 0; const errs = [];
  const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m, x === undefined ? '' : JSON.stringify(x)); } };
  async function open(size) {
    const ctx = await browser.newContext({ timezoneId: 'Asia/Bangkok', viewport: size, acceptDownloads: true });
    await ctx.addInitScript(() => { localStorage.setItem('qa-welcomed', '1'); localStorage.setItem('qc-sender-name', 'วิศวกรสมชาย'); });
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    await p.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await p.waitForFunction(() => window.__qcApp);
    const o = Object.assign(p, { go: h => p.evaluate(x => { location.hash = x; }, h).then(() => p.waitForTimeout(400)), S: (f, a) => p.evaluate(f, a),
      text: () => p.$eval('#qa-main', e => e.innerText.replace(/\s+/g, ' ')), btn: t => p.locator('#qa-main').locator('button, a, label.u2-b').filter({ hasText: t }).first(),
      field: t => p.locator('#qa-main .u2-f, #qa-main label').filter({ hasText: t }).locator('input,select,textarea').first(),
      doc: id => p.evaluate(i => window.__qcForm.drain().then(() => JSON.parse(JSON.stringify(window.__qcForm.doc(i)))), id),
      hash: () => p.evaluate(() => decodeURIComponent(location.hash)), wide: () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      cut: () => p.evaluate(() => [...document.querySelectorAll('#qa-main *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.u2-plv')).map(e => e.className || e.tagName).slice(0, 5)),
      shot: async n => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); } });
    return o;
  }
  const phone = (async () => {
  const step = async (name, f) => { console.log('\n[' + name + ']'); try { await f(); } catch (e) { ok(false, name + ' stopped: ' + e.message.split('\n').slice(0, 3).join(' ')); } };
  const a = await open({ width: 390, height: 844 }); let id, i1, i2, t, d;
  await a.go('#/newproject'); await newProject(a, { name: 'อาคารทดสอบ', floors: 2 }); await a.waitForTimeout(500);

  await step('J21-2 a new report starts at its head', async () => {
    await a.go('#/tasks/forms'); await a.locator('.u2-grp', { hasText: 'ทุกงาน' }).locator('summary').click(); await a.click('[data-form="qc-inspection"]');
    await a.waitForFunction(() => /reports\/info/.test(location.hash)); id = (await a.hash()).split('/')[3]; await a.waitForSelector('#rep-zone');
    ok(await a.field('โครงการ').inputValue() === 'อาคารทดสอบ' && /^\d{4}/.test(await a.field('วันที่ตรวจ').inputValue()), 'project and date are filled in');
    await a.shot('info'); ok(await a.wide() <= 0 && !(await a.cut()).length, 'fits a phone', await a.cut());
    await a.field('เลขที่เอกสาร').fill('QC-01'); await a.field('งานที่ตรวจ').fill('เหล็กคาน ชั้น 1'); await a.field('ผู้รับเหมา').fill('บจก. ทดสอบ'); await a.field('ข้อสังเกตเพิ่มเติม').fill('ระวังแดดจัด');
    const z = await a.$$eval('#rep-zone option', l => l.map(o => o.value).filter(Boolean)); await a.selectOption('#rep-zone', z[0]); await a.waitForTimeout(500);
    d = await a.doc(id); ok(d.meta.work === 'เหล็กคาน ชั้น 1' && d.meta.contractor === 'บจก. ทดสอบ' && d.remarks === 'ระวังแดดจัด' && d.meta.zone === z[0], 'kept as it is typed', [d.meta, z]);
    ok(await a.field('งานที่ตรวจ').inputValue() === 'เหล็กคาน ชั้น 1', 'still on screen after the zone is chosen');
  });
  await step('J21-5 add checks', async () => {
    await a.go('#/reports/all/' + id); t = await a.text(); ok(/ยังไม่มีข้อตรวจ เพิ่มจากแม่แบบ/.test(t), 'an empty report says what to do', t); await a.shot('all-empty');
    await a.btn('+ เพิ่มข้อตรวจ').click(); await a.waitForSelector('#qa-main .u2-ck');
    const cats = await a.$$eval('#qa-main select option', l => l.map(o => o.value)); ok(cats.length > 5, 'the checklists by kind of work', cats.length);
    const boxes = a.locator('#qa-main .u2-ck input'); const n = await boxes.count(); for (let k = 2; k < n; k++) await boxes.nth(k).uncheck();
    await a.shot('add'); ok(/เพิ่ม 2 ข้อที่เลือก/.test(await a.btn('ข้อที่เลือก').innerText()), 'the button says how many'); await a.btn('ข้อที่เลือก').click(); await a.waitForTimeout(500);
    d = await a.doc(id); ok(d.items.filter(i => i.chk).length === 2 && d.items.every(i => i.loc), 'two checks, at the zone of the report', d.items.map(i => [i.loc, i.chk]));
    await a.btn('+ เพิ่มข้อตรวจ').click(); await a.waitForSelector('#qa-main .u2-ck'); ok(/มีในรายงานนี้แล้ว/.test(await a.text()), 'what is there already is not offered twice', [await a.$eval('#qa-main select', s => s.value), (await a.text()).slice(0, 300)]);
    await a.btn('เขียนเอง').click(); await a.field('รายการตรวจ').fill('ระยะต่อทาบ'); await a.field('ตำแหน่ง').fill('คาน B2-4'); await a.field('เกณฑ์ตามแบบ').fill('0.48 ม.'); await a.btn('เพิ่มข้อนี้').click(); await a.waitForTimeout(500);
    d = await a.doc(id); const it = d.items.find(i => i.chk === 'ระยะต่อทาบ'); ok(it && /คาน B2-4$/.test(it.loc) && it.ms.lo === '0.48' && it.ms.u === 'ม.' && d.meta.adj[it.id].add, 'an own check with its criterion', it); i2 = it.id; i1 = d.items[0].id;
  });
  await step('J21-3 one check', async () => {
    t = await a.text(); ok(/ทั้งหมด 3/.test(t) && /ยังไม่ตรวจ 3/.test(t), 'the list counts', t.slice(0, 200)); await a.shot('all');
    await a.locator('[data-item="' + i2 + '"]').click(); await a.waitForSelector('[data-photos]');
    await a.field('ค่าที่วัดได้').fill('0.40'); await a.waitForTimeout(700); d = await a.doc(id);
    ok(d.items.find(i => i.id === i2).res === 'fix' && /นอกเกณฑ์/.test(await a.text()), 'a value outside the criterion: not passed by itself');
    await a.locator('.u2-r3 [data-v="ok"]').click(); await a.waitForTimeout(300); ok(await a.locator('text=ผลไม่ตรงกับค่าที่วัด').isVisible(), 'passed against the number: a reason is asked for');
    await a.field('ค่าที่วัดได้').fill('0.39'); await a.waitForTimeout(700); d = await a.doc(id); ok(d.items.find(i => i.id === i2).res === 'ok', 'what the inspector picked is not overwritten');
    await a.locator('.u2-r3 [data-v="fix"]').click(); await a.waitForTimeout(300); ok(!await a.locator('text=ผลไม่ตรงกับค่าที่วัด').isVisible(), 'and the reason is not asked for any more');
    await a.btn('สำคัญ').click(); await a.waitForTimeout(300); d = await a.doc(id); let it = d.items.find(i => i.id === i2);
    ok(it.sev === 'major', 'how serious', it.sev);
    await a.locator('[data-photos] input[type=file]').nth(1).setInputFiles([IMG('a'), IMG('b')]); await a.waitForFunction(() => document.querySelectorAll('[data-photos] .u2-phb').length === 2); await a.waitForTimeout(300);
    d = await a.doc(id); const p0 = d.items.find(i => i.id === i2).before.map(q => q.a); ok(p0.length === 2 && p0[0], 'two photos from the device', p0);
    await a.locator('.u2-phb').first().click(); await a.field('คำบรรยาย').fill('ต่อทาบสั้น'); await a.waitForTimeout(600); d = await a.doc(id); ok(d.meta.cap[p0[0]] === 'ต่อทาบสั้น', 'a caption for the photo');
    await a.btn('ย้ายไปลำดับหลัง').click(); await a.waitForTimeout(400); d = await a.doc(id); ok(d.items.find(i => i.id === i2).before[1].a === p0[0], 'moved to second place');
    await a.shot('item'); ok(await a.wide() <= 0 && !(await a.cut()).length, 'fits a phone', await a.cut());
    await a.btn('หมุน 90°').click(); await a.waitForTimeout(900); d = await a.doc(id); const r = d.items.find(i => i.id === i2).before[1].a; ok(r !== p0[0] && d.meta.cap[r] === 'ต่อทาบสั้น', 'turned, with its caption');
    await a.locator('.u2-phb').first().click(); await a.btn('ลบรูปนี้').click(); await a.waitForTimeout(400); d = await a.doc(id); ok(d.items.find(i => i.id === i2).before.length === 1 && d.bin.length === 1, 'a deleted photo goes to the bin');
    await a.btn('เอากลับมา').click(); await a.waitForTimeout(400); d = await a.doc(id); ok(d.items.find(i => i.id === i2).before.length === 2 && !d.bin.length, 'and comes back');
    await a.field('หมายเหตุ').fill('ต่อเหล็กเพิ่ม'); await a.field('อ้างอิงแบบ').fill('ส-07'); await a.waitForTimeout(600); d = await a.doc(id); it = d.items.find(i => i.id === i2); ok(it.note === 'ต่อเหล็กเพิ่ม' && it.ref === 'ส-07', 'note and drawing', it);
    await a.locator('#qa-main .u2-card', { hasText: 'ตำแหน่งถัดไป' }).locator('button').click(); await a.waitForTimeout(500); d = await a.doc(id); ok(d.items.length === 4 && d.items.filter(i => i.chk === 'ระยะต่อทาบ').length === 2, 'the same check at the next place');
    await a.btn('ลบข้อนี้').click(); await a.btn('ยืนยัน ลบข้อนี้').click(); await a.waitForTimeout(500); d = await a.doc(id); ok(d.items.length === 3 && d.bin.length === 1, 'deleted after a second tap');
    await a.go('#/reports/all/' + id + '/more'); await a.shot('more'); await a.btn('กู้คืน').click(); await a.waitForTimeout(500); d = await a.doc(id); ok(d.items.length === 4 && /กู้คืนแล้ว/.test(await a.text()), 'and restored'); ok(!(await a.cut()).length, 'options fit a phone', await a.cut());
  });
  await step('J21-4 draw on a photo', async () => {
    await a.go('#/reports/item/' + id + '/' + i2); await a.waitForSelector('.u2-phb'); await a.locator('.u2-phb').first().click(); d = await a.doc(id); const was = d.items.find(i => i.id === i2).before[0].a;
    await a.btn('วาดบนรูป').click(); await a.waitForSelector('.u2-dr'); await a.btn('ใช้รูปนี้').waitFor();
    const b = await a.locator('.u2-dr').boundingBox(); await a.mouse.move(b.x + 40, b.y + 40); await a.mouse.down(); await a.mouse.move(b.x + 160, b.y + 120, { steps: 5 }); await a.mouse.up();
    await a.locator('[data-v=text]').click(); await a.mouse.click(b.x + 60, b.y + 150); await a.field('ข้อความบนรูป').fill('สั้นไป'); await a.btn('ใส่ข้อความ').click(); await a.shot('draw');
    ok(!(await a.btn('ย้อนกลับ 1 ขั้น').isDisabled()), 'a step can be taken back'); await a.btn('ใช้รูปนี้').click(); await a.waitForFunction(() => /reports\/item/.test(location.hash)); await a.waitForTimeout(400);
    d = await a.doc(id); let it = d.items.find(i => i.id === i2), n = it.before[0].a; ok(n !== was && it.mk[n].o === was && it.mk[n].s.map(s => s.t).join() === 'arrow,text' && it.mk[n].s[0].a.x < 1, 'a second picture; the photo is kept, the marks as a list', it.mk);
    await a.go('#/reports/draw/' + id + '/' + i2 + '/' + n); await a.btn('ใช้รูปนี้').waitFor(); await a.btn('ย้อนกลับ').click(); await a.btn('ย้อนกลับ').click(); await a.btn('ใช้รูปนี้').click(); await a.waitForFunction(() => /reports\/item/.test(location.hash)); await a.waitForTimeout(400);
    d = await a.doc(id); it = d.items.find(i => i.id === i2); ok(it.before[0].a === was && !Object.keys(it.mk || {}).length, 'all marks taken away: the photo itself again', it.mk);
  });
  await step('J16-9 pins on a drawing', async () => {
    await a.go('#/reports/pin/' + id + '/' + i2); await a.shot('pin-empty'); await a.locator('#qa-main input[type=file]').first().setInputFiles(IMG('ส-07')); await a.waitForSelector('.u2-pls-st img');
    await a.waitForFunction(() => /แตะบนแบบ/.test(document.querySelector('#qa-main').innerText)); const b = await a.locator('.u2-pls-st').boundingBox(); await a.mouse.click(b.x + b.width * 0.25, b.y + b.height * 0.5);
    await a.btn('ใช้ตำแหน่งนี้').click(); await a.waitForTimeout(500); d = await a.doc(id); const q = d.plan.pins[i2][0]; ok(d.plan.sheets[0].name === 'ส-07' && q.s === 0 && Math.abs(q.x - 0.25) < 0.02 && Math.abs(q.y - 0.5) < 0.02, 'the pin is where it was tapped', q); await a.shot('pin');
    await a.btn('ขยาย').click(); const pin = await a.locator('.u2-pin').boundingBox(), st = await a.locator('.u2-pls-st').boundingBox(); ok(Math.abs(pin.width - 32) < 2 && Math.abs((pin.x + 16 - st.x) / st.width - 0.25) < 0.02, 'zoomed: the pin keeps its size and place', [pin, st]);
    await a.btn('ลบหมุดข้อนี้').click(); await a.waitForTimeout(400); d = await a.doc(id); ok(!d.plan.pins[i2], 'pin taken away'); await a.btn('เอากลับมา').click(); await a.waitForTimeout(400); d = await a.doc(id); ok(!!d.plan.pins[i2], 'and back');
    ok(await a.wide() <= 0 && !(await a.cut()).length, 'fits a phone', await a.cut());
  });
  await step('files from the report', async () => {
    await a.go('#/reports/all/' + id + '/more'); ok(!/CSV/i.test(await a.text()), 'no CSV');
    for (const [k, re] of [['PDF รายงานเต็ม', /รายงาน_.*\.pdf$/], ['PDF เฉพาะข้อที่ยังค้าง', /ค้าง.*\.pdf$/], ['Excel', /\.xlsx$/]]) {
      await a.locator('[role=radio]', { hasText: k }).first().click(); const [dl] = await Promise.all([a.waitForEvent('download', { timeout: 30000 }), a.click('#rep-file')]); const s = fs.statSync(await dl.path()).size; ok((re.test(dl.suggestedFilename()) || dl.suggestedFilename() === 'download') && s > 1000 && fs.readFileSync(await dl.path()).subarray(0, 2).toString() === (k === 'Excel' ? 'PK' : '%P'), k, [dl.suggestedFilename(), s]); await a.waitForTimeout(300); }
  });
  await step('copy, sign, revision (J17-5)', async () => {
    await a.btn('ทำสำเนา').click(); await a.waitForFunction(i => /reports\/info/.test(location.hash) && location.hash.indexOf(i) < 0, id); await a.waitForSelector('#rep-zone'); const c = (await a.hash()).split('/')[3]; d = await a.doc(c);
    ok(/ทำสำเนาแล้ว/.test(await a.text()) && d.items.length === 4 && d.items.every(i => !i.res && !i.before.length), 'a copy has the checks, no results or photos', d.items.map(i => [i.res, i.before.length]));
    await a.S(async ([i, it]) => { const c = document.createElement('canvas'); c.width = 400; c.height = 200; c.getContext('2d').fillRect(0, 0, 200, 200); const b = await new Promise(r => c.toBlob(r)); const u = await (await window.claude.use('assets')).upload(b); await window.__qcForm.patchDoc(i, s => { s.items.find(x => x.id === it).before.push({ a: u.id }); }); }, [id, i2]);
    await a.S(i => window.__qcForm.patchDoc(i, s => { s.items.forEach(x => { x.res = x.res || 'ok'; }); s.sign.inspector = { name: 'วิศวกรสมชาย', date: s.meta.date, img: 'data:image/png;base64,iVBORw0KGgo=', at: new Date().toISOString(), lt: 'กว.', lic: 'ภย.1' }; s.sign.done = { at: new Date().toISOString(), res: 'fix' }; }), id); await a.waitForTimeout(500);
    await a.go('#/reports/all/' + id); t = await a.text(); ok(/ลงนามแล้ว/.test(t) && /แก้ไม่ได้/.test(t) && !/\+ เพิ่มข้อตรวจ/.test(t) && /ออกฉบับแก้ไข/.test(t), 'a signed report is only read', t.slice(0, 300)); await a.shot('all-signed');
    await a.go('#/reports/item/' + id + '/' + i2); t = await a.text(); ok(/ต้องแก้/.test(t) && !/ลบข้อนี้/.test(t) && await a.locator('#qa-main input, #qa-main textarea').count() === 0, 'its checks too'); await a.shot('item-signed');
    const pics = a.locator('#qa-main .u2-big'), np = await pics.count(); await pics.first().click(); await a.waitForFunction(() => { const v = document.querySelector('.qa-sheet .u2-view'); return v && v.naturalWidth > 0; }); ok(np > 1 && /รูปถัดไป \(1 จาก/.test(await a.locator('.qa-sheet').innerText()), 'a photo opens large', np); await a.shot('photo');
    await a.keyboard.press('Escape'); await pics.nth(np - 1).click(); await a.waitForSelector('.qa-sheet .u2-360'); const bx = await a.locator('.u2-360').boundingBox(); await a.mouse.move(bx.x + 200, bx.y + 50); await a.mouse.down(); await a.mouse.move(bx.x + 120, bx.y + 50); await a.mouse.up();
    ok(await a.$eval('.u2-360', e => e.style.backgroundPosition) === '-80px 50%', 'a 360 photo turns when dragged'); await a.locator('.qa-sheet button', { hasText: 'ปิด' }).click(); ok(!await a.locator('.qa-sheet').count(), 'and closes');
    await a.go('#/reports/info/' + id); ok(await a.locator('#qa-main input, #qa-main select').count() === 0, 'its head too');
    await a.go('#/reports/revise/' + id); await a.btn('ถัดไป').click(); ok(/reports\/revise/.test(await a.hash()), 'what and why are asked for'); await a.field('แก้เรื่องอะไร').fill('ตำแหน่งที่วัด'); await a.field('เหตุผล').fill('พิมพ์ผิด'); await a.shot('revise'); await a.btn('ถัดไป').click();
    await a.waitForFunction(() => /tasks\/check/.test(location.hash)); const r = (await a.hash()).split('/')[3]; d = await a.doc(r); const o = await a.doc(id);
    ok(d.meta.docno === 'QC-01-R1' && d.meta.revWhat === 'ตำแหน่งที่วัด' && d.meta.revWhy === 'พิมพ์ผิด' && !d.sign.inspector.img && o.sign.inspector.img && o.meta.revBy === r, 'R1 to change and sign; the signed one stays', [d.meta.docno, o.meta.revBy]);
    await a.go('#/reports/all/' + id); ok(/มีฉบับแก้ไข R1 แทนฉบับนี้แล้ว/.test(await a.text()), 'the old one points to it');
  });
  await step('J17-1 the library with folders', async () => {
    await a.go('#/reports'); await a.waitForSelector('[data-doc]'); ok(await a.locator('[data-doc]').count() === 3, 'three reports'); await a.shot('lib');
    await a.btn('โฟลเดอร์: ทุกฉบับ').click(); await a.btn('+ โฟลเดอร์ใหม่').click(); await a.field('ชื่อโฟลเดอร์ใหม่').fill('ส่งเจ้าของงาน'); await a.btn('สร้างโฟลเดอร์').click(); await a.waitForTimeout(400);
    t = await a.text(); ok(/โฟลเดอร์: ส่งเจ้าของงาน/.test(t) && /ยังไม่มีรายงานในโฟลเดอร์นี้/.test(t), 'a new folder is empty', t.slice(0, 400)); await a.shot('lib-folder');
    await a.btn('โฟลเดอร์:').click(); await a.btn('ทุกฉบับ').click(); await a.btn('เลือกหลายฉบับ').click(); ok(/ยังไม่ได้เลือกรายงาน/.test(await a.text()), 'nothing ticked yet'); await a.locator('[data-doc] input').nth(0).check(); await a.locator('[data-doc] input').nth(1).check(); await a.shot('lib-pick');
    const [dl] = await Promise.all([a.waitForEvent('download', { timeout: 40000 }), a.btn('รวม PDF 2 ฉบับ').click()]); ok((fs.readFileSync(await dl.path(), 'latin1').match(/\/Type\s*\/Page\b/g) || []).length >= 2, 'one PDF of two reports'); await a.waitForTimeout(300);
    const [xl] = await Promise.all([a.waitForEvent('download'), a.btn('Excel เฉพาะข้อที่ยังค้าง').click()]); ok(fs.statSync(await xl.path()).size > 1000, 'Excel of what is open');
    await a.btn('ย้ายไปโฟลเดอร์').click(); await a.btn('ส่งเจ้าของงาน').click(); await a.waitForTimeout(500); ok(/ย้าย 2 ฉบับไปที่/.test(await a.text()), 'moved'); await a.btn('โฟลเดอร์:').click(); await a.locator('[role=radio]', { hasText: 'ส่งเจ้าของงาน · 2 ฉบับ' }).click(); ok(await a.locator('[data-doc]').count() === 2, 'the folder shows them');
    await a.btn('เปลี่ยนชื่อโฟลเดอร์').click(); await a.field('ชื่อโฟลเดอร์').fill('งวด 1'); await a.btn('บันทึกชื่อ').click(); await a.waitForTimeout(400); ok(/โฟลเดอร์: งวด 1/.test(await a.text()), 'renamed');
    await a.btn('ลบโฟลเดอร์').click(); await a.btn('ยืนยัน ลบโฟลเดอร์').click(); await a.waitForTimeout(500); ok(await a.locator('[data-doc]').count() === 3 && /รายงานข้างในยังอยู่ครบ/.test(await a.text()), 'deleted: every report is still there'); await a.btn('เอากลับมา').click(); await a.waitForTimeout(500); ok(await a.locator('[data-doc]').count() === 2, 'and back with its reports');
    await a.btn('โฟลเดอร์:').click(); await a.btn('ทุกฉบับ').click(); await a.field('ช่วงวันที่').selectOption('x'); await a.field('ถึงวันที่').fill('2020-01-01'); ok(await a.locator('[data-doc]').count() === 0, 'dates chosen by hand'); await a.field('ช่วงวันที่').selectOption('m'); ok(await a.locator('[data-doc]').count() === 3, 'this month');
    await a.field('เรียงตาม').selectOption('no'); const nos = await a.$$eval('[data-doc] b', l => l.map(b => b.textContent)); ok(nos.join() === nos.slice().sort((x, y) => x.localeCompare(y, 'th', { numeric: true })).join(), 'by number', nos);
    ok(await a.wide() <= 0 && !(await a.cut()).length, 'fits a phone', await a.cut());
    await a.btn('เลือกหลายฉบับ').click(); for (const c of await a.locator('[data-doc] input').all()) await c.check(); ok(/เฉพาะร่าง/.test(await a.text()), 'only drafts can go to the trash'); await a.click('#lib-trash'); await a.waitForTimeout(700); ok(await a.locator('[data-doc]').count() === 1, 'two drafts in the trash, the signed one stays'); await a.btn('เอากลับมา').click(); await a.waitForTimeout(700); ok(await a.locator('[data-doc]').count() === 3, 'and back');
  });
  await step('a work form: stage, boxes, papers', async () => {
    await a.S(() => window.__qcApp.go('#/tasks/forms')); await a.waitForTimeout(400); await a.locator('.u2-grp summary').first().click(); const f = a.locator('.u2-grp [data-form^="wf:"]').first(); const wf = await f.getAttribute('data-form'); await f.click(); await a.waitForTimeout(600);
    await a.waitForSelector('#rep-stage'); const sv = await a.$$eval('#rep-stage option', l => l.map(o => o.value).filter(Boolean)); await a.selectOption('#rep-stage', sv[0]); await a.waitForTimeout(700); await a.shot('info-wf'); const n = (await a.hash()).split('/')[3]; d = await a.doc(n); ok('wf:' + d.meta.wf === wf && d.meta.stage && d.items.filter(i => i.chk).length > 1, 'form, stage and its checks', [d.meta.wf, d.meta.stage, d.items.length]);
    const x = a.locator('#qa-main input[data-wf]:not([type=date]):not([type=time]):not([type=datetime-local])').first(), k = await x.getAttribute('data-wf'); await x.fill('12'); await a.waitForTimeout(600); d = await a.doc(n); ok(String(d.meta.wfx[k]) === '12', 'a box of the work form', d.meta.wfx);
    if (await a.locator('[data-doc] input[type=checkbox]').count()) { await a.locator('[data-doc] input[type=checkbox]').first().check(); await a.waitForTimeout(500); d = await a.doc(n); ok(Object.values(d.meta.wfdocs).some(v => v.ok), 'a paper ticked'); await a.locator('[data-doc] input[type=file]').first().setInputFiles(IMG('p')); await a.waitForSelector('[data-doc] .u2-ph img'); d = await a.doc(n); ok(Object.values(d.meta.wfdocs).some(v => v.ph.length === 1), 'a photo of the paper'); }
    ok(!(await a.cut()).length, 'fits a phone', await a.cut()); await a.btn('ไปหน้าตรวจ').click(); await a.waitForTimeout(400); ok(/tasks\/check/.test(await a.hash()) && !/ไม่พบ/.test(await a.text()), 'and on to the checks');
  });

  })();
  const desk = (async () => {
  const c = await open({ width: 1366, height: 860 }); let t, d;
  try {
    console.log('\n[JD-40 on a computer]');
    await c.go('#/newproject'); await newProject(c, { name: 'อาคารจอกว้าง', floors: 1 }); await c.waitForTimeout(400);
    const n = await c.S(() => window.__qcRep.start('qc-inspection', { project: 'อาคารจอกว้าง' })); await c.S(i => window.__qcForm.patchDoc(i, s => { s.items = [['คาน B1', 'ระยะเหล็ก'], ['คาน B2', 'ระยะหุ้ม']].map((x, k) => ({ id: 'w' + k, loc: x[0], chk: x[1], res: '', note: '', cat: '', ref: '', before: [], after: [], ms: null })); }), n);
    await c.go('#/reports/all/' + n); t = await c.text(); ok(/ข้อมูลรายงาน/.test(t) && /เอกสารและตัวเลือก/.test(t), 'three tabs'); await c.locator('[data-item=w0] [role=radio]', { hasText: 'ผ่าน' }).first().click(); await c.waitForTimeout(400); d = await c.doc(n); ok(d.items[0].res === 'ok', 'a result in the list');
    await c.locator('[data-item=w1] [role=radio]', { hasText: 'ต้องแก้' }).click(); await c.waitForSelector('.u2-panel [data-photos]'); ok(/ยังห้าม|ความรุนแรง/.test(await c.locator('.u2-panel').innerText()), 'what is wrong opens on the right'); await c.shot('wide'); ok(await c.wide() <= 0 && !(await c.cut()).length, 'fits the screen', await c.cut());
    await c.btn('+ เพิ่มข้อตรวจ').click(); await c.waitForSelector('.u2-panel .u2-ck'); await c.shot('wide-add'); await c.locator('.u2-panel').locator('button', { hasText: 'ข้อที่เลือก' }).click(); await c.waitForTimeout(500); d = await c.doc(n); ok(d.items.length > 2 && await c.locator('[data-item]').count() === d.items.length, 'added from the right');
    await c.go('#/reports'); await c.shot('wide-lib'); ok(await c.btn('+ โฟลเดอร์ใหม่').isVisible(), 'folders are open on a computer');
    ok(await c.S(() => [...document.querySelectorAll('.wrap, .dlg-back')].every(e => !e.offsetParent)), 'no old window anywhere');
  } catch (e) { ok(false, 'JD-40 stopped: ' + e.message.split('\n').slice(0, 3).join(' ')); }
  })();
  await Promise.all([phone, desk]);
  ok(!errs.length, 'no page errors', errs);
  console.log(`\n${pass} passed, ${fail} failed`); await browser.close(); process.exit(fail ? 1 : 0);
})();
