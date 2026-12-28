// Run: python3 -m http.server 8911 (repo root) & node tests/worktype.e2e.js [path]
// Work categories × zones × plan × checklists (design doc 13 Dec 2569, step A): one category list, plan tasks per
// floor with a known category, a report linked to a task starts from that task's checklist (by stage), criteria
// typed once in the project come back in the project's next report, also on a phone that never typed them.
const { chromium } = require('playwright');
const { newProject } = require('./np.js');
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
  await newProject(page, { tpl: 'house', name: 'บ้านทดสอบ 2 ชั้น', floors: 2 }); await page.waitForTimeout(2500);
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
  const T = require('./rep.js')(page), info = async i => { await hash('#/reports/info/' + i); await page.waitForSelector('#rep-task'); await page.waitForTimeout(500); };
  await hash('#/tasks/forms'); await S(() => { const b = document.querySelector('#qa-main [data-form="qc-inspection"]'); b.closest('details').open = true; b.click(); });
  await until(() => /^#\/reports\/info\//.test(location.hash) && !!document.querySelector('#rep-task')); const id = (await S(() => location.hash)).split('/')[3];
  ok((await T.doc(id)).meta.project === 'บ้านทดสอบ 2 ชั้น', 'a plain new report belongs to the open project');
  const pour = ts.filter(t => /^เทคอนกรีตคาน-พื้น/.test(t.name))[0]; await page.waitForFunction(i => [...document.querySelectorAll('#rep-task option')].some(o => o.value === i), pour.id);
  await page.selectOption('#rep-task', pour.id); await page.waitForTimeout(900); let d = await T.doc(id), its = d.items.filter(i => i.chk);
  ok(its.length === 2 && its.some(x => /แบบหล่อและเหล็กเสริมตรวจผ่านแล้ว/.test(x.chk)) && its.some(x => /ใบส่งของ/.test(x.chk)), '“เทคอนกรีตคาน-พื้น” → concrete checklist, stage ก่อนเท only (' + its.length + ' items)');
  ok(its.every(i => i.cat === 'คอนกรีต'), 'items carry the task category');
  ok(/^เสา-คาน-พื้น ชั้น [12]$/.test(d.meta.zone), 'header zone set from the task (its sub-item)');
  const cz = d.meta.zone; await T.item(id, its[0].id, { res: 'fix' });

  console.log('\n[a category with stages asks which stage]');
  await hash('#/reports/add/' + id); await page.locator('#qa-main select').first().selectOption('งานไฟฟ้า'); await page.waitForTimeout(300);
  const stages = await S(() => [...document.querySelectorAll('#qa-main select')][1].options.length); ok(stages === 3, 'every stage, or one: ' + stages);
  await page.locator('#qa-main select').nth(1).selectOption({ label: 'ก่อนปิดผนัง / ฝ้า' }); await page.waitForTimeout(200); await page.locator('button', { hasText: 'ข้อที่เลือก' }).click(); await page.waitForTimeout(500);
  ok((await T.doc(id)).items.filter(i => i.chk).length === 5, 'adds that stage\'s 3 checks');
  await hash('#/reports/item/' + id + '/' + its[0].id); ok(await S(() => document.querySelectorAll('#qa-main optgroup').length) === 4, 'category picker is grouped (S / A / M / X)');

  console.log('\n[criteria typed once come back in the project\'s next report — also on a phone that never typed them]');
  const cover = () => S(() => { const E = window.__qcRep, c = E.tpl.list('เหล็กเสริม', null).filter(x => /ระยะหุ้มคอนกรีต/.test(x))[0]; return E.item(c, 'เหล็กเสริม'); });
  const cv = await cover(); cv.id = 'cov1'; cv.loc = cz; cv.ms.lo = '40'; cv.ms.hi = '50'; await S(([i, x]) => window.__qcForm.patchDoc(i, s => { s.items.push(x); }), [id, cv]);
  await S(() => Object.keys(localStorage).filter(k => k.startsWith('qc-itp:')).forEach(k => localStorage.removeItem(k)));   /* this phone forgets */
  await T.start('qc-inspection', { project: 'บ้านทดสอบ 2 ชั้น' }); const got = await cover();
  ok(got.ms.lo === '40' && got.ms.hi === '50', 'new report of the same project: criterion 40–50 filled in from the project\'s reports');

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
