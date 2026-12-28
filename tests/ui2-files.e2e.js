// Run: python3 -m http.server 8911 (repo root) & node tests/ui2-files.e2e.js [path]
// The pages of files and record forms: choose a form (J21-6), other reports (J21-7), fill (J21-8), build (J21-9),
// trash (J21-10), take in a ZIP (J21-11), send a ZIP outside (J21-12). Offline mode, phone and computer.
const { chromium } = require('playwright');
const fs = require('fs');
const { newProject } = require('./np.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAAQklEQVR42u3PMQ0AAAgDoC251a3hHFJBByqZSFYwMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL6dAAJ9AJ1xXwBbgAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const browser = await chromium.launch(); let pass = 0, fail = 0; const errs = [];
  const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m, x === undefined ? '' : JSON.stringify(x)); } };
  async function open(size) {
    const ctx = await browser.newContext({ timezoneId: 'Asia/Bangkok', viewport: size, acceptDownloads: true });
    await ctx.addInitScript(() => { localStorage.setItem('qa-welcomed', '1'); localStorage.setItem('qc-sender-name', 'วิศวกรสมชาย'); });
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    await p.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await p.waitForFunction(() => window.__qcApp);
    return Object.assign(p, { go: h => p.evaluate(x => { location.hash = x; }, h).then(() => p.waitForTimeout(400)), S: (f, a) => p.evaluate(f, a),
      text: () => p.$eval('#qa-main', e => e.innerText.replace(/\s+/g, ' ')), btn: t => p.locator('#qa-main').locator('button, a').filter({ hasText: t }).first(),
      wide: () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth), old: () => p.evaluate(() => !!document.querySelector('#qcf, #qc-modal, #qh-sheet, #docdlg, .wrap, #qc-formbar')),
      shot: async n => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); } });
  }
  try {
    const a = await open({ width: 390, height: 844 });
    await a.go('#/newproject'); await newProject(a, { name: 'อาคารทดสอบ', floors: 2 }); await a.waitForTimeout(500);

    console.log('\n[J21-6 choose a form]');
    await a.go('#/tasks/forms'); await a.shot('forms');
    let t = await a.text();
    ok(/ตรวจงาน · ข้อที่ไม่ผ่านจะส่งไปแก้/.test(t) && /บันทึกเป็นหลักฐาน/.test(t) && /งานโครงสร้าง 6 แบบ/.test(t) && /แบบสำเร็จรูป 8 แบบ/.test(t), 'inspection forms and record forms, by group', t.slice(0, 300));
    ok(/บริษัทยังไม่มีแบบฟอร์มของตัวเอง/.test(t) && await a.btn('+ สร้างแบบฟอร์มเอง').isVisible(), 'no company form yet; the one who runs the project can build one');
    ok(await a.wide() <= 0, 'fits a phone');

    console.log('\n[J21-8 fill a record form]');
    await a.locator('.u2-grp', { hasText: 'แบบสำเร็จรูป' }).locator('summary').click(); await a.click('[data-form="pour"]');
    await a.waitForSelector('#qa-main [data-type=fields]');
    const head = await a.$$eval('#qa-main [data-type=fields] input', l => l.map(i => i.value));
    ok(head[0] === 'อาคารทดสอบ' && /PP-001$/.test(head[1]) && /^\d{4}-\d\d-\d\d$/.test(head[2]), 'project, number and date are filled in', head);
    const ck = a.locator('#qa-main [data-type=checklist] .u2-pos'); ok(await ck.count() === 9, '9 readiness checks');
    await ck.nth(0).getByRole('radio', { name: 'พร้อม', exact: true }).click(); await ck.nth(1).getByRole('radio', { name: 'ไม่พร้อม', exact: true }).click(); await ck.nth(1).locator('input').fill('ลูกปูนขาด 3 จุด');
    ok(/ตรวจแล้ว 2\/9 · ไม่พร้อม 1/.test(await a.text()), 'counts what is done and what failed');
    await ck.nth(2).getByRole('radio', { name: 'พร้อม', exact: true }).click(); await ck.nth(2).getByRole('radio', { name: 'พร้อม', exact: true }).click();
    ok(/ตรวจแล้ว 2\/9/.test(await a.text()), 'pressing the chosen answer again clears it');
    await a.setInputFiles('#qa-main [data-type=photos] input[type=file]', { name: 'a.png', mimeType: 'image/png', buffer: PNG }); await a.waitForSelector('.u2-ph1 img');
    await a.btn('วาดบนรูป').click(); await a.waitForFunction(() => { const c = document.querySelector('.qa-sheet canvas'); return c && c.width > 0 && !document.querySelector('.qa-sheet .u2-b.pri').disabled; }); { const bx = await a.locator('.qa-sheet canvas').boundingBox(); await a.mouse.move(bx.x + 10, bx.y + 10); await a.mouse.down(); await a.mouse.move(bx.x + bx.width * 0.7, bx.y + bx.height * 0.7, { steps: 4 }); await a.mouse.up(); }
    await a.locator('.qa-sheet button', { hasText: 'ใช้รูปนี้' }).click(); await a.waitForSelector('.qa-sheet', { state: 'detached' }); ok(await a.btn('แก้ที่วาด').count() === 1, 'drawn on a photo of a record form');

    await a.locator('#qa-main [data-type=signatures] input[type=text]').first().fill('สมชาย ผู้รับเหมา'); await a.waitForTimeout(700);
    ok(/บันทึกแล้ว/.test(await a.text()), 'kept by itself while filling in'); await a.shot('fill');
    ok(await a.wide() <= 0, 'fits a phone'); const url = await a.S(() => location.hash);
    await a.locator('#qa-main [data-type=text] textarea').first().fill('พิมพ์แล้วออกทันที'); await a.go('#/me/other');
    await a.waitForSelector('.u2-del'); await a.shot('other'); ok(/ใบขออนุญาตเทคอนกรีต PP-001/.test(await a.text()) && /มี 1 ข้อไม่ผ่าน/.test(await a.text()), 'the list shows it, with what failed');
    await a.reload({ waitUntil: 'networkidle' }); await a.go(url); await a.waitForSelector('#qa-main [data-type=checklist]');
    ok(await ck.nth(1).locator('input').inputValue() === 'ลูกปูนขาด 3 จุด' && await ck.nth(1).locator('[aria-checked=true]').textContent() === 'ไม่พร้อม' && await a.locator('.u2-ph1 img').count() === 1, 'all there after a restart');
    ok(await a.locator('#qa-main [data-type=text] textarea').first().inputValue() === 'พิมพ์แล้วออกทันที', 'also what was typed just before leaving the page');
    const [d1] = await Promise.all([a.waitForEvent('download', { timeout: 40000 }), a.btn('พิมพ์ / บันทึกเป็น PDF').click()]);
    ok(fs.statSync(await d1.path()).size > 20000, 'PDF saved, without the old preview window');
    await a.btn('ส่ง 1 ข้อที่ไม่พร้อม ไปตามแก้').click(); await a.waitForSelector('a:has-text("เปิดรายงานตรวจงาน")');
    const rid = await a.S(() => document.querySelector('#qa-main a[href^="#/tasks/check/"]').getAttribute('href').split('/').pop());
    const rep = await a.S(i => window.__qcGetDoc(i), rid); ok(rep.items.length === 1 && rep.items[0].res === 'fix' && rep.items[0].note === 'ลูกปูนขาด 3 จุด' && rep.meta.project === 'อาคารทดสอบ', 'the failed check became an inspection report', rep && rep.items);
    ok(!(await a.btn('ไปตามแก้').count()) || /ส่งไปตามแก้แล้วทุกข้อ/.test(await a.text()), 'and is not sent twice');

    console.log('\n[J21-7 delete, and take back]');
    await a.go('#/me/other'); await a.waitForSelector('.u2-del'); await a.click('.u2-del .u2-b.red'); ok(/ใช่ไหม/.test(await a.text()), 'asks first');
    await a.btn('ยืนยัน ลบ').click(); await a.waitForSelector('text=เอากลับมา'); ok(await a.S(() => window.__qcForms.count()) === 0, 'deleted');
    await a.btn('เอากลับมา').click(); await a.waitForSelector('.u2-del a.u2-row'); ok(await a.S(() => window.__qcForms.count()) === 1, 'taken back');

    console.log('\n[J21-9 build a form]');
    await a.go('#/me/form'); await a.fill('#qb-name', 'ตรวจความสะอาดหน้างาน');
    for (const k of ['fields', 'checklist', 'photos', 'signatures']) { await a.btn('+ เพิ่มส่วนประกอบ').click(); await a.click(`[data-add="${k}"]`); }
    const cards = a.locator('#qa-main [data-w]'); ok(await cards.count() === 4, '4 parts added');
    await cards.nth(1).locator('button', { hasText: 'แก้' }).click(); await cards.nth(1).locator('textarea').first().fill('ทางเดินไม่มีเศษวัสดุ\nถังขยะไม่ล้น\nป้ายเตือนครบ'); ok(/3 ข้อ/.test(await cards.nth(1).innerText()), 'checks are typed one on a line'); await a.shot('build');
    await cards.nth(0).locator('button', { hasText: 'แก้' }).click(); const fl = cards.nth(0).locator('textarea').first(), was = await fl.inputValue();
    await cards.nth(1).locator('button', { hasText: 'ขึ้น' }).click(); ok(/เช็กลิสต์/.test(await cards.nth(0).innerText()), 'moved up'); await cards.nth(0).locator('button', { hasText: 'ลง' }).click();
    await cards.nth(2).locator('button', { hasText: 'ลบ' }).click(); ok(await cards.count() === 3, 'a part removed'); await a.btn('เอากลับมา').click(); ok(await cards.count() === 4 && /รูปถ่าย/.test(await cards.nth(2).innerText()), 'and taken back to its place', was);
    await a.btn('บันทึกแบบฟอร์ม').click(); await a.waitForSelector('text=ใช้แบบฟอร์มนี้'); ok(await a.wide() <= 0, 'saved; fits a phone');
    await a.btn('ดูตัวอย่าง').click(); await a.waitForSelector('#qa-main [data-type=checklist]'); ok(/ทางเดินไม่มีเศษวัสดุ/.test(await a.text()), 'the preview shows the checks'); await a.shot('preview');
    await a.btn('กลับไปแก้แบบฟอร์ม').click(); await a.btn('ใช้แบบฟอร์มนี้').click(); await a.waitForSelector('#qa-main fieldset [data-type=checklist]'); ok(await ck.count() === 3, 'a new record from it');
    await a.go('#/tasks/forms'); await a.waitForSelector('text=แบบของบริษัท'); ok(/แก้แบบฟอร์มนี้/.test(await a.text()), 'the company form is in the list, with edit');
    await a.go('#/me/other'); await a.waitForSelector('text=ส่งออกเป็นไฟล์'); const [d2] = await Promise.all([a.waitForEvent('download'), a.btn('ส่งออกเป็นไฟล์').click()]); const tpl = fs.readFileSync(await d2.path(), 'utf8');
    await a.setInputFiles('#qa-main input[type=file]', { name: 'f.json', mimeType: 'application/json', buffer: Buffer.from(tpl) }); await a.waitForSelector('text=นำเข้าแบบฟอร์ม “ตรวจความสะอาดหน้างาน” แล้ว'); ok(await a.S(() => window.__qcForms.customs().length) === 2, 'a form file goes out and comes in');

    console.log('\n[J21-12 send a ZIP outside]');
    await a.go('#/reports/send/' + rid); await a.waitForSelector('.u2-ckr'); await a.shot('send');
    ok(await a.locator('.u2-ckr input:checked').count() === 1 && /ตรวจความครบ 1 ฉบับ/.test(await a.text()), 'the report is chosen; it still has open checks');
    await a.locator('.u2-ckr', { hasText: 'PP-001' }).locator('input').check(); await a.btn('ตรวจความครบ 2 ฉบับ').click(); ok(/มีรายงานที่ยังไม่ครบ/.test(await a.text()), 'says what is not finished');
    await a.btn('ส่งทั้งที่ยังไม่ครบ').click(); await a.waitForSelector('text=ตรวจไฟล์แล้ว ครบ'); await a.shot('ready'); const code = (await a.text()).match(/รหัสยืนยัน ([0-9A-F]{4}-[0-9A-F]{4})/)[1];
    const [d3] = await Promise.all([a.waitForEvent('download'), a.btn('ส่งไฟล์').click()]); const zip = fs.readFileSync(await d3.path()); ok(zip.length > 500 && !!code, 'the checked file is saved (code ' + code + ')');

    console.log('\n[J21-11 take it in on another device]');
    const b = await open({ width: 1440, height: 900 }); await b.go('#/newproject'); await newProject(b, { name: 'เครื่องสอง', floors: 1 });
    const put = (buf, n) => b.setInputFiles('#zip-file', { name: n || 'งาน.zip', mimeType: 'application/zip', buffer: buf });
    await b.go('#/data/zip'); await put(zip.subarray(0, zip.length - 200)); await b.waitForSelector('text=นำเข้าไม่ได้'); ok(await b.S(() => window.__qcDocs().length) === 0, 'a cut-off file: nothing taken in');
    await put(zip); await b.waitForSelector('text=ในไฟล์มี 2 ฉบับ'); await b.shot('found'); t = await b.text(); ok(t.includes(code) && /วิศวกรสมชาย/.test(t) && /ใหม่ 2 ฉบับ/.test(t), 'who sent it, the code, what is in it'); ok(await b.S(() => window.__qcDocs().length) === 0, 'nothing written before the person says yes');
    await b.btn('ยืนยัน นำเข้า 2 ฉบับ').click(); await b.waitForSelector('text=นำเข้าแล้ว'); await b.fill('#qa-main input[type=text]', 'คุณพจน์'); await b.waitForFunction(() => /คุณพจน์/.test(document.getElementById('rc-text').textContent)); await b.shot('done');
    ok(await b.S(i => !!window.__qcGetDoc(i), rid) && await b.S(() => window.__qcForms.count()) === 1, 'both reports are on the device'); const rc = await b.$eval('#rc-text', e => e.textContent);
    await b.go('#/data/zip'); await put(zip); await b.waitForSelector('text=ทุกฉบับมีในเครื่องแล้ว'); ok(true, 'the same file again: nothing to do');
    await a.locator('#sd-receipt').fill(rc.replace(/.$/, c => c === '0' ? '1' : '0')); await a.btn('ตรวจใบตอบรับ').click(); await a.waitForSelector('text=ไม่ตรง'); ok(true, 'a wrong receipt is refused');
    await a.locator('#sd-receipt').fill(rc); await a.btn('ตรวจใบตอบรับ').click(); await a.waitForSelector('text=ยืนยันแล้ว'); ok(/คุณพจน์/.test(await a.text()), 'the receipt proves who got all of it');

    console.log('\n[J21-10 trash; backup and restore]');
    await b.go('#/data'); const [d4] = await Promise.all([b.waitForEvent('download'), b.btn('สำรองข้อมูลเป็นไฟล์').click()]); const bk = fs.readFileSync(await d4.path()); ok(!(await b.old()), 'the backup is saved without the old window');
    ok(await b.S(i => window.__qcActions.toTrash(i), rid) === true, 'a report goes to the trash'); await b.go('#/data/trash'); t = await b.text(); ok(/เหลือ 30 วัน/.test(t), 'it is there, with the days left', t); await b.shot('trash');
    await b.btn('กู้คืน').click(); await b.waitForSelector('text=ย้ายกลับไปถังขยะ'); ok(await b.S(i => window.__qcDocs().some(d => d.id === i), rid), 'restored'); await b.btn('ย้ายกลับไปถังขยะ').click(); await b.waitForSelector('text=ลบถาวร');
    await b.btn('ลบถาวร').click(); ok(/ลบแล้วกู้คืนไม่ได้/.test(await b.text()), 'deleting for good asks first'); await b.btn('ยืนยัน ลบถาวร').click(); await b.waitForSelector('text=ถาวรแล้ว'); ok(await b.S(i => !window.__qcGetDoc(i), rid), 'gone for good');
    await b.go('#/data'); await b.go('#/data/trash'); ok(/ถังขยะว่าง/.test(await b.text()), 'the trash is empty');
    await b.go('#/data/zip'); await put(bk, 'backup.zip'); await b.waitForSelector('text=ไฟล์สำรอง'); await b.btn('ยืนยัน นำเข้า').click(); await b.waitForSelector('text=นำเข้าแล้ว'); ok(await b.S(i => !!window.__qcGetDoc(i), rid), 'the backup brings it back');
    for (const h of ['#/tasks/forms', '#/me/other', '#/me/form', '#/data/zip', '#/reports/send']) { await b.go(h); ok(!(await b.old()) && await b.wide() <= 0, h + ' on a computer'); await b.shot('pc-' + h.slice(2).replace(/\//g, '-')); }
    ok(!(await a.old()), 'none of the old windows opened');
  } catch (e) { ok(false, 'stopped: ' + e.message.split('\n').slice(0, 4).join(' ')); }
  ok(!errs.length, 'no page errors', errs.slice(0, 5));
  await browser.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
