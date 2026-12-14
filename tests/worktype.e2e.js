// Run: python3 -m http.server 8911 (repo root) & node tests/worktype.e2e.js [path]
// Work categories × zones × plan × checklists (design doc 13 Dec 2569, step A): one category list, plan tasks per
// floor with a known category, a report linked to a task starts from that task's checklist (by stage), criteria
// typed once in the project come back in the project's next report, also on a phone that never typed them.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);

  console.log('\n[one category list]');
  const W = await S(() => { const W = QCU.WORK; return { n: W.cats.length, g: W.groups.map(g => g.code).join(''), a: W.norm('งานดิน / เสาเข็ม'), b: W.norm('งานประปา'), c: W.norm('อะไรสักอย่าง'), code: W.code('เหล็กเสริม') }; });
  ok(W.g === 'SAMX' && W.n >= 17, 'groups S A M X, ' + W.n + ' categories');
  ok(W.a === 'งานดิน / ฐานราก' && W.b === 'งานสุขาภิบาล' && W.c === 'อะไรสักอย่าง' && W.code === 'S4', 'other spellings map onto the list; unknown text is kept; codes (เหล็กเสริม = S4)');

  console.log('\n[plan template: every task has a floor and a known category]');
  await hash('#/newproject');
  await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'house');
  await page.fill('input[aria-label="ชื่อโครงการ"]', 'บ้านทดสอบ 2 ชั้น'); await page.fill('input[aria-label="จำนวนชั้น"]', '2');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(2500);
  const ts = await S(() => window.__qcApp.planTasks());
  ok(ts.length > 20, ts.length + ' plan tasks from the template');
  const cats = await S(() => QCU.WORK.cats);
  const bad = ts.filter(t => cats.indexOf(t.cat) < 0).map(t => t.name + '=' + t.cat);
  ok(!bad.length, 'every task category is in the shared list' + (bad.length ? ' — ' + bad.slice(0, 4).join(', ') : ''));
  ok(ts.every(t => !!t.zone), 'every task sits in a floor / zone (no zone-less architecture group)');
  /* design doc 14 Dec r3 (3.1): the house template has work groups and sub-items — masonry, plaster and services per floor,
     finishes and handover once for the house (the building template has them per floor: tests/worktype-menu.e2e.js) */
  ok([['งานก่ออิฐ', 'ก่ออิฐ ชั้น 2'], ['งานฉาบ', 'ฉาบ ชั้น 2'], ['งานไฟฟ้า', 'ไฟฟ้า-สุขาภิบาล ชั้น 2'], ['งานกันซึม', 'ฝ้า / พื้น / สี'], ['ตรวจรับก่อนส่งมอบ', 'ตรวจรับก่อนส่งมอบ']].every(c => ts.some(t => t.cat === c[0] && t.zone === c[1])), 'architecture, services and handover in their sub-items (ก่ออิฐ ชั้น 2, ฉาบ ชั้น 2, ไฟฟ้า-สุขาภิบาล ชั้น 2, ฝ้า / พื้น / สี, ตรวจรับก่อนส่งมอบ)');

  console.log('\n[report linked to a plan task loads that task\'s checklist]');
  await hash('#/new'); await page.waitForTimeout(1200);
  if (await S(() => !!document.querySelector('#qh-sheet button[data-form]'))) { await page.click('#qh-sheet button[data-form="qc-inspection"]'); await page.waitForTimeout(1200); }
  await until(() => window.__qcHome.view() === 'form');
  ok(await S(() => document.getElementById('m-project').value === 'บ้านทดสอบ 2 ชั้น'), 'a plain new report belongs to the open project (it used to land in “ไม่ระบุโครงการ” offline)');
  await S(() => { document.getElementById('m-task-w').hidden = false; document.getElementById('m-task').click(); });
  await until(() => !!document.querySelector('#phsheet-b .tp-row'));
  await page.click('#phsheet-b .tp-row:has-text("เทคอนกรีตคาน-พื้น") >> nth=0'); await page.waitForTimeout(800);
  const it1 = await S(() => [...document.querySelectorAll('#items .item')].map(r => (r.querySelector('.chk textarea, textarea[aria-label^="รายการตรวจ"]') || {}).value || ''));
  ok(it1.length === 2 && it1.some(x => /แบบหล่อและเหล็กเสริมตรวจผ่านแล้ว/.test(x)) && it1.some(x => /ใบส่งของ/.test(x)), '“เทคอนกรีตคาน-พื้น” → concrete checklist, stage ก่อนเท only (' + it1.length + ' items)');
  ok(await S(() => [...document.querySelectorAll('#items .item select[aria-label^="หมวดงาน"]')].every(s => s.value === 'คอนกรีต')), 'items carry the task category');
  ok(await S(() => /^เสา-คาน-พื้น ชั้น [12]$/.test(document.getElementById('m-zone').value)), 'header zone set from the task (its sub-item)');

  const cz = await S(() => document.getElementById('m-zone').value);
  await page.locator('#items .item').first().locator('.irow .seg button[data-k="fix"]').click(); await page.waitForTimeout(400);
  console.log('\n[a category with stages asks which stage]');
  await page.selectOption('#tpl', 'งานไฟฟ้า'); await page.waitForTimeout(400);
  ok(await S(() => !document.getElementById('phsheet').hidden && document.querySelectorAll('#phsheet-b [data-stage]').length === 3), 'stage choice: ก่อนปิดผนัง / ฝ้า · หลังเดินสาย · ทั้งหมด');
  await page.click('#phsheet-b [data-stage="ก่อนปิดผนัง / ฝ้า"]'); await page.waitForTimeout(500);
  ok(await S(() => document.querySelectorAll('#items .item').length === 5), 'adds that stage\'s 3 checks');
  ok(await S(() => { const s = document.querySelector('#items .item select[aria-label^="หมวดงาน"]'); return s.querySelectorAll('optgroup').length === 4; }), 'category picker is grouped (S / A / M / X)');

  console.log('\n[criteria typed once come back in the project\'s next report — also on a phone that never typed them]');
  await page.selectOption('#tpl', 'เหล็กเสริม'); await page.waitForTimeout(500);
  const cover = page.locator('#items .item', { hasText: '' }).filter({ has: page.locator('textarea') });
  const idx = await S(() => [...document.querySelectorAll('#items .item')].findIndex(r => [...r.querySelectorAll('textarea')].some(t => /ระยะหุ้มคอนกรีต/.test(t.value))));
  ok(idx >= 0, 'cover check added with a measurement');
  const row = page.locator('#items .item').nth(idx);
  const lo = row.locator('input[aria-label*="ต่ำสุด"], input[aria-label*="เกณฑ์ต่ำ"]').first(), hi = row.locator('input[aria-label*="สูงสุด"], input[aria-label*="เกณฑ์สูง"]').first();
  if (!(await lo.count())) { await row.locator('button:has-text("รายละเอียด"), button.xpand').first().click().catch(() => {}); await page.waitForTimeout(300); }
  await lo.fill('40'); await lo.dispatchEvent('change'); await hi.fill('50'); await hi.dispatchEvent('change'); await page.waitForTimeout(1200);
  await S(() => Object.keys(localStorage).filter(k => k.startsWith('qc-itp:')).forEach(k => localStorage.removeItem(k)));   /* this phone forgets */
  await hash('#/'); await hash('#/new'); await page.waitForTimeout(1200);
  if (await S(() => !!document.querySelector('#qh-sheet button[data-form]'))) { await page.click('#qh-sheet button[data-form="qc-inspection"]'); await page.waitForTimeout(1200); }
  await page.selectOption('#tpl', 'เหล็กเสริม'); await page.waitForTimeout(600);
  const got = await S(() => { const r = [...document.querySelectorAll('#items .item')].find(r => [...r.querySelectorAll('textarea')].some(t => /ระยะหุ้มคอนกรีต/.test(t.value))); if (!r) return null; return [...r.querySelectorAll('input')].map(i => i.value).join('|'); });
  ok(!!got && /40/.test(got) && /50/.test(got), 'new report of the same project: criterion 40–50 filled in from the project\'s reports (' + got + ')');

  console.log('\n[QC status matrix: zones × work categories]');
  await hash('#/'); await hash('#/matrix'); await page.waitForTimeout(1200);
  const mx = await S(() => ({ rows: [...document.querySelectorAll('.qa-mx tbody th')].map(t => t.textContent), cols: [...document.querySelectorAll('.qa-mx thead th')].map(t => t.textContent) }));
  ok(['ฐานราก', 'เสา-คาน-พื้น ชั้น 1', 'เสา-คาน-พื้น ชั้น 2', 'โครงหลังคา', 'ฉาบ ชั้น 2'].every(z => mx.rows.indexOf(z) >= 0), 'rows = the project sub-items (' + mx.rows.join(', ') + ')');
  ok(mx.cols.some(c => /S5/.test(c) && /คอนกรีต/.test(c)) && mx.cols.some(c => /A3/.test(c)), 'columns = work categories with codes (S5 คอนกรีต, A3 …)');
  const cell = await S(z => { const b = document.querySelector('.qa-mx-c[data-zone="' + z + '"][data-cat="คอนกรีต"]'); return b && [b.dataset.st, b.textContent]; }, cz);
  ok(cell && cell[0] === 'open' && cell[1] === '1', 'cell (' + cz + ', คอนกรีต) = มีจุดค้าง 1 from the failed check (' + (cell || []).join(' ') + ')');
  ok(await S(() => { const b = document.querySelector('.qa-mx-c[data-zone="ฝ้า / พื้น / สี"][data-cat="งานกันซึม"]'); return b && b.dataset.st === 'todo'; }), 'cell (ฝ้า / พื้น / สี, งานกันซึม) = ยังไม่เริ่ม');
  await page.click('.qa-mx-c[data-zone="' + cz + '"][data-cat="คอนกรีต"]'); await page.waitForTimeout(400);
  ok(await S(() => { const s = document.querySelector('.qa-sheet'); return s && /เทคอนกรีต/.test(s.textContent) && /ค้าง 1/.test(s.textContent) && /เริ่มตรวจ/.test(s.textContent); }), 'tapping a cell lists its plan tasks and open items, with เริ่มตรวจ');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
