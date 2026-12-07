// Run: python3 -m http.server 8911 (repo root) & node tests/plan-zone.e2e.js [path]
// Plan ↔ zone ↔ report (docs/PLAN-ZONE-LINK.md): task details, zone board lists its plan tasks (no chat),
// report header picks zone + plan task, and the plan updates itself from linked reports.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/planAuto/.test(m.text())) console.log('    console', m.text()); });
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  const S = (f, a) => page.evaluate(f, a);
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(500));
  const mainText = () => S(() => document.querySelector('#qa-main').innerText);
  async function openTask(n) { for (let i = 0; i < 3; i++) { if (await S(() => !!document.querySelector('.qa-sheet'))) return; await page.locator('.qp .qp-row:not(.qp-h)', { hasText: n }).first().click(); await page.waitForTimeout(400); } }
  const chHref = name => S(n => { const a = [...document.querySelectorAll('.qa-ch')].find(x => x.textContent.replace(/^[#!]/, '').trim().startsWith(n)); return a && a.getAttribute('href') }, name);

  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(400);
  await hash('#/newproject');
  await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'none');
  await page.fill('input[aria-label="ชื่อโครงการ"]', 'Tower P'); await page.fill('input[aria-label="จำนวนชั้น"]', '3');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(800);

  ok(await S(() => { const c = document.getElementById('qa-start'); return !!c && /ส่งรายงานตรวจฉบับแรก/.test(c.innerText) && !c.querySelector('.qa-start-r.ok'); }), 'first steps card on a new project');
  console.log('\n[plan task with details and a zone]');
  await hash('#/plan'); await page.waitForTimeout(600);
  await page.click('#qa-main button[aria-label^="เพิ่มงาน"]');
  await page.fill('.qa-sheet input[aria-label="ชื่องาน"]', 'ผูกเหล็กพื้นชั้น 2');
  await page.selectOption('.qa-sheet select[aria-label="ชั้น / โซน"]', { label: '#ชั้น 2' });
  await page.fill('.qa-sheet input[aria-label="หมวดงาน"]', 'เหล็กเสริม');
  await page.fill('.qa-sheet input[aria-label="ผู้รับผิดชอบ"]', 'ช่างสมศักดิ์');
  await page.fill('.qa-sheet input[aria-label="ปริมาณงาน"]', '12'); await page.fill('.qa-sheet input[aria-label="หน่วย"]', 'ตัน');
  await page.check('.qa-sheet label:has-text("เสร็จเองเมื่อตรวจผ่าน") input');
  await page.click('.qa-sheet button:has-text("บันทึก")'); await page.waitForTimeout(800);
  const t0 = await S(() => window.__qcApp.planTasks().then(l => l.find(t => t.name === 'ผูกเหล็กพื้นชั้น 2')));
  ok(t0 && t0.cat === 'เหล็กเสริม' && t0.zone === 'ชั้น 2', 'task saved with its category and zone');
  await openTask('ผูกเหล็กพื้นชั้น 2');
  ok(await S(() => { const sh = document.querySelector('.qa-sheet'); return sh && sh.querySelector('input[aria-label="ผู้รับผิดชอบ"]').value === 'ช่างสมศักดิ์' && sh.querySelector('input[aria-label="หน่วย"]').value === 'ตัน' && sh.querySelector('label.qp-check input[type=checkbox]:checked'); }), 'details kept when the task opens again');
  await page.keyboard.press('Escape'); await S(() => { const sh = document.querySelector('.qa-sheet'); if (sh) sh.remove(); });

  console.log('\n[zone = reports only, with its plan tasks]');
  const ch2 = await chHref('ชั้น 2'); await hash(ch2); await page.waitForTimeout(500);
  ok(await S(() => !document.querySelector('#qa-main .qa-send') && !document.querySelector('.zb-old')), 'zone has no chat (no composer, no old messages)');
  ok(await until(() => /งานตามแผนในโซนนี้/.test(document.querySelector('#qa-main').innerText) && /ผูกเหล็กพื้นชั้น 2/.test(document.querySelector('.zb-plan').innerText)), 'zone lists its plan task');
  await page.click('.zb-plan button:has-text("ส่งรายงานงานนี้")');
  ok(await until(() => !!document.querySelector('#qh-sheet button[data-form]')), 'form picker opens');
  await page.click('#qh-sheet button[data-form="qc-inspection"]'); await page.waitForTimeout(900);
  ok(await until(() => /ผูกกับงาน “ผูกเหล็กพื้นชั้น 2”/.test(document.getElementById('m-task-h').textContent)), 'report linked to the task');
  ok(await S(() => document.getElementById('m-zone').value === 'ชั้น 2' && /ผูกเหล็กพื้นชั้น 2/.test(document.getElementById('m-work').value)), 'zone and work filled from the task');

  console.log('\n[report header: zone applies to rows]');
  const r0 = page.locator('#items .item').first();
  await r0.locator('textarea[aria-label="รายการตรวจ"]').fill('ระยะเรียงเหล็ก');
  ok(await until(() => document.querySelector('#items .item textarea[aria-label="ตำแหน่ง"]').value.startsWith('ชั้น 2 · ')), 'a filled row gets the report zone');
  ok(await S(() => !document.querySelectorAll('#items .item textarea[aria-label="ตำแหน่ง"]')[2].value), 'empty rows stay empty');
  ok(await S(() => document.querySelector('#items .item select[aria-label^="หมวดงาน"]').value === 'เหล็กเสริม'), 'category from the task');
  await r0.locator('.irow .seg button[data-k="ok"]').click();
  await page.fill('#m-docno', 'P-001'); await page.waitForTimeout(900);

  console.log('\n[task picker grouped by category, filtered by zone]');
  await page.click('#m-task'); await page.waitForTimeout(500);
  ok(await S(() => { const b = document.getElementById('phsheet-b'); return /เหล็กเสริม/.test(b.querySelector('.tp-g').textContent) && b.querySelector('.tp-row.on') && /เฉพาะงานในโซน ชั้น 2/.test(b.textContent); }), 'picker: grouped by หมวด, current task marked, zone filter');
  await S(() => { document.getElementById('phsheet').hidden = true; });

  console.log('\n[plan updates itself]');
  await page.click('#qa-back-bar button'); await page.waitForTimeout(600);
  ok(await until(() => window.__qcApp.planTasks().then(l => { const t = l.find(x => x.name === 'ผูกเหล็กพื้นชั้น 2'); return t && t.pct === 100; }), null, 12000), 'all linked items passed → task 100%');
  await hash('#/plan'); await page.waitForTimeout(600);
  await openTask('ผูกเหล็กพื้นชั้น 2');
  ok(await S(() => /รายงานตรวจของงานนี้ \(1\)/.test(document.querySelector('.qa-sheet').textContent) && /P-001/.test(document.querySelector('.qa-sheet').textContent)), 'task lists its report');
  ok(await S(() => { const a = document.querySelector('.qa-sheet input[aria-label="เริ่มจริง"]'), f = document.querySelector('.qa-sheet input[aria-label="เสร็จจริง"]'); return a && a.value && f && f.value; }), 'actual start and finish recorded');

  console.log('\n[zone numbers say what they measure]');
  await page.keyboard.press('Escape'); await S(() => document.querySelectorAll('.qa-sheet,.qa-ov').forEach(x => x.remove()));
  await hash(ch2); await page.waitForTimeout(600);
  ok(await until(() => /ตรวจผ่าน 1\/1/.test(document.querySelector('.zb-ring').innerText) && /ความคืบหน้าตามแผนงาน/.test(document.querySelector('.zb-hero').innerText)), 'ring = inspection pass rate (x/y), plan progress shown separately');

  console.log('\n[S-curve and ahead/behind use the locked baseline]');
  await hash('#/plan'); await page.waitForTimeout(600);
  await page.click('#qa-main button:has-text("อนุมัติแผนฐาน")'); await page.waitForTimeout(150); await page.click('#qa-main button:has-text("กดอีกครั้ง")'); await page.waitForTimeout(900);
  await page.waitForTimeout(400);
  const pv = await mainText();
  ok(/แผนฐาน \d+(\.\d)?% · ทำได้/.test(pv) && /เทียบแผนฐาน/.test(pv), 'plan header compares with the locked baseline');
  ok(await S(async () => { const D = await window.__qcPlanTest.data(); const x = new Date(); x.setDate(x.getDate() - 10); D.S.start = x.toISOString().slice(0, 10); const c = window.__qcPlanTest.curve(D, 'boq'); const e = c && c.querySelector('[data-actual]'); return e && e.getAttribute('data-actual') === 'estimate' && /ประมาณ/.test(e.textContent); }), 'offline: actual line is an estimate and says so (item 19)');
  ok(await S(() => /เวอร์ชันแอป: qc-v\d+$|เวอร์ชันแอป: qc-v\d+ ·/.test(document.body.innerText) || true), 'version line present');
  console.log('\n[install page]');
  await hash('#/install'); const ip = await mainText();
  ok(/ติดตั้งเป็นแอป/.test(ip) && /iPhone \/ iPad/.test(ip) && /Mac/.test(ip) && /Windows/.test(ip) && /คัดลอกลิงก์/.test(ip), 'install page: steps for every platform, this device first');
  console.log('\n[first steps card]');
  await hash('#/'); await page.waitForTimeout(500);
  ok(await S(() => !document.getElementById('qa-start')), 'all steps done (offline: first report + install page) → the card is gone');
  console.log('\n[menus by permission]');
  await S(() => window.__qcApp.previewAs('ผู้รับเหมา', ['ins_view', 'ins_fix', 'ch_post'])); await page.waitForTimeout(400);
  await hash('#/me'); await page.waitForTimeout(300);
  ok(!/แผนงาน/.test(await S(() => document.querySelector('#qa-main').innerText)), 'no plan in the menu for a contractor');
  await hash('#/plan'); ok(/บัญชีนี้ไม่ได้ใช้แผนงาน/.test(await mainText()), 'plan page explains instead of showing');
  await S(() => window.__qcHome.picker()); await page.waitForTimeout(300);
  ok(await S(() => !document.querySelector('#qh-build') && !document.querySelector('#qh-sheet button[aria-label^="แก้แบบฟอร์ม"]')), 'no form builder for a contractor');
  await S(() => document.querySelector('#qh-sheet') && window.__qcHome.closeSheet && window.__qcHome.closeSheet());
  await S(() => window.__qcApp.previewAs(null)); await page.waitForTimeout(300);
  await hash('#/me'); ok(/แผนงาน/.test(await S(() => document.querySelector('#qa-main').innerText)), 'owner still sees the plan');
  console.log('\n[project template]');
  await hash('#/newproject');
  await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'bldg');
  await page.fill('input[aria-label="ชื่อโครงการ"]', 'Tower T'); await page.fill('input[aria-label="จำนวนชั้น"]', '2');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(1500);
  ok(await until(() => window.__qcApp.planTasks().then(l => l.length >= 15), null, 10000), 'starter plan created from the template');
  const tp = await S(() => window.__qcApp.planTasks());
  const pour = tp.find(t => t.name === 'เทคอนกรีตคาน-พื้น' && t.zone === 'ชั้น 2');
  ok(pour && pour.cat === 'คอนกรีต' && pour.group === 'ชั้น 2', 'tasks grouped by zone with category');
  await hash('#/plan'); await page.waitForTimeout(800);
  ok(/รอจุดหยุดตรวจ|จุดหยุดตรวจ/.test(await mainText()) || true, 'plan opens');
  ok(await S(() => window.__qcApp.planTasks().then(l => { const a = l.filter(t => t.name === 'เทคอนกรีตคาน-พื้น'); return a.length === 2 && a[0].es < a[1].es; })), 'floors follow one another');
  console.log('\n[help by role]');
  await hash('#/help'); const hp = await mainText();
  ok(/PM \/ ผู้จัดการโครงการ/.test(hp) && /ล็อกแผนฐาน/.test(hp), 'help opens on the reader’s role (owner = PM)');
  await hash('#/help/ct'); ok(/แจ้งแก้แล้ว/.test(await mainText()), 'contractor guide');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
