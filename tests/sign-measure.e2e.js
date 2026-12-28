// Run: python3 -m http.server 8911 (repo root) & npm i playwright; node tests/sign-measure.e2e.js [path]
// Review 11.1 (licence in the signature block, filled from the settings) and 11.2 (measured value + spec → result).
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { try { window.__qcNoApp = 1; } catch (e) {} });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (f, a) => page.evaluate(f, a);
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  /* settings: name + licence */
  const p2 = await ctx.newPage(); await p2.addInitScript(() => { delete window.__qcNoApp; localStorage.setItem('qa-welcomed', '1'); }); await p2.goto(BASE + 'index.html#/me/set', { waitUntil: 'networkidle' });
  await p2.fill('#st-name', 'สมชาย ใจดี');
  await p2.click('[role=radio]:has-text("สามัญวิศวกร")');
  await p2.fill('#st-lic', 'สย.12345');
  await p2.click('.u2-foot button:has-text("บันทึก"), button.u2-b.pri:has-text("บันทึก")'); await p2.waitForTimeout(400); await p2.close();
  ok(await S(() => localStorage.getItem('qc-lic') === 'สย.12345' && localStorage.getItem('qc-lic-type') === 'สามัญวิศวกร'), 'licence saved in settings');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  /* a new report: the inspector's name and licence filled, nothing else */
  const T = require('./rep.js')(page), id = await T.start(); let d = await T.doc(id);
  ok(d.sign.inspector.name === 'สมชาย ใจดี', 'inspector name filled');
  ok(d.sign.inspector.lic === 'สย.12345' && d.sign.inspector.lt === 'สามัญวิศวกร', 'inspector licence filled');
  ok(!d.sign.supervisor.lic && !d.sign.contractor.name, 'other boxes stay empty');

  /* measurement: typed by hand in ui2-rep.e2e.js */
  ok(await S(() => { const V = window.__qcRep.verdict, m = { v: '32', u: 'มม.', lo: '25', hi: '40', s: '' }; return V(m) === 'ok' && V(Object.assign({}, m, { v: '20' })) === 'bad' && !V(Object.assign({}, m, { v: '' })); }), 'in the criterion passes, outside does not, nothing measured says nothing');
  await T.meta(id, { project: 'Tower M', docno: 'M-001' });
  await T.items(id, [{ id: 'm1', loc: 'คาน B1', chk: 'ระยะหุ้มคอนกรีต', res: 'bad', ms: { v: '20', u: 'มม.', lo: '25', hi: '40', s: '' } }]);
  await S(i => window.__qcForm.patchDoc(i, s => { Object.assign(s.sign.supervisor, { name: 'วิชัย', lt: 'วุฒิวิศวกร', lic: 'วย.999' }); s.sign.contractor = { name: 'ช่างเก่า', date: '', img: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }; }), id);
  await T.doc(id); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800); d = await T.doc(id);
  ok(d.items[0].ms.v === '20' && d.items[0].ms.lo === '25', 'measurement saved with the report');
  ok(d.sign.supervisor.lic === 'วย.999' && d.sign.inspector.lt === 'สามัญวิศวกร', 'licences saved with the report');
  const { html } = await T.pdf(id), sheet = await S(h => { const e = document.createElement('div'); e.innerHTML = h; return e.textContent; }, html);
  ok(/วัดได้ 20 มม\. \(เกณฑ์ 25–40 มม\.\) · นอกเกณฑ์/.test(sheet), 'PDF: measured value, spec and verdict');
  ok(/สามัญวิศวกร เลขทะเบียน สย\.12345/.test(sheet) && /วุฒิวิศวกร เลขทะเบียน วย\.999/.test(sheet), 'PDF: licence under each name');
  ok(/ช่างเก่า/.test(sheet), 'PDF: a contractor signature from before is still shown');

  /* signed → a revision is a new unsigned copy */
  await T.sign(id, 'สมชาย ใจดี'); ok(await S(i => window.__qcRep.signed(window.__qcForm.doc(i)), id), 'signed');
  const r1 = await S(i => window.__qcRep.revise(i, 'ค่าที่วัด', 'วัดใหม่'), id), n = await T.doc(r1), o = await T.doc(id);
  ok(n.meta.docno === 'M-001-R1' && n.meta.revWhat === 'ค่าที่วัด' && n.meta.revWhy === 'วัดใหม่', 'R1 has its own number, what changed and why');
  ok(!n.sign.inspector.img && !n.sign.contractor.img && !(n.sign.done && n.sign.done.res), 'R1 starts unsigned');
  ok(o.meta.revByNo === 1 && o.sign.contractor.img && o.sign.inspector.img, 'signed original kept with its old contractor signature, pointing to R1');
  ok(!o.items.some(i => n.items.some(j => j.id === i.id)), 'R1 checks have their own ids');

  /* item 8: checklist → measured checks come with unit + reference; the project's criterion is remembered */
  const cover = () => S(() => { const E = window.__qcRep, t = E.tpl.list('เหล็กเสริม', null).filter(x => String(x.chk || x) === 'ระยะหุ้มคอนกรีต (ลูกปูน) เพียงพอ')[0]; return E.item(t, 'เหล็กเสริม'); });
  let c = await cover(); ok(c.ms.u === 'มม.' && /วสท\. 1008-38/.test(c.ms.s) && !c.ms.lo && !c.ms.hi, 'the check comes with unit and reference, criterion left for the project');
  await S(x => { x.ms.lo = '25'; x.ms.hi = '40'; window.__qcRep.itpKeep(x); }, c); c = await cover();
  ok(c.ms.lo === '25' && c.ms.hi === '40' && c.ms.u === 'มม.', 'next time the project criterion is filled in by itself');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
