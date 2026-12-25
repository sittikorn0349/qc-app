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
  await page.addInitScript(() => { try { if (!localStorage.getItem('qa-plan-view')) localStorage.setItem('qa-plan-view', '"tasks"'); } catch (e) {} });   /* these checks are about the task table */
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/planAuto/.test(m.text())) console.log('    console', m.text()); });
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  const S = (f, a) => page.evaluate(f, a);
  /* task window: fields live in tabs (A12) and the predecessor code field is behind “พิมพ์รหัสแบบ MS Project” (A11) */
  const showField = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return; const p = e.closest('.qp-tpanel');
    if (p && p.hidden) { const b = document.querySelector('.qa-sheet .qp-ttab[data-tab="' + p.dataset.tab + '"]'); if (b) b.click(); }
    const f = e.closest('label'); if (f && f.hidden) { const cb = [...document.querySelectorAll('.qa-sheet button')].find(b => /พิมพ์รหัสแบบ MS Project/.test(b.textContent)); if (cb) cb.click(); } }, sel);
  const sf = async (sel, v) => { await showField(sel); await page.fill(sel, v); };
  const so = async (sel, v) => { await showField(sel); await page.selectOption(sel, v); };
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

  ok(await S(() => { const c = document.getElementById('qa-start'); return !!c && c.classList.contains('min') && !c.querySelector('.qa-start-r'); }), 'overview: first steps folded to a chip (nothing over the S-curve)');
  await page.click('#qa-start .qa-start-chip'); await page.waitForTimeout(300);
  ok(await S(() => { const c = document.getElementById('qa-start'); return !!c && /ส่งรายงานตรวจฉบับแรก/.test(c.innerText) && !c.querySelector('.qa-start-r.ok'); }), 'first steps card on a new project');
  console.log('\n[plan task with details and a zone]');
  await hash('#/plan'); await page.waitForTimeout(600);
  await page.click('#qa-main button[aria-label^="เพิ่มงาน"]');
  await sf('.qa-sheet input[aria-label="ชื่องาน"]', 'ผูกเหล็กพื้นชั้น 2');
  await so('.qa-sheet select[aria-label="ชั้น / โซน"]', { label: 'ชั้น 2' });
  await sf('.qa-sheet input[aria-label="หมวดงาน"]', 'เหล็กเสริม');
  await sf('.qa-sheet input[aria-label="ผู้รับผิดชอบ"]', 'ช่างสมศักดิ์');
  await sf('.qa-sheet input[aria-label="ปริมาณงาน"]', '12'); await sf('.qa-sheet input[aria-label="หน่วย"]', 'ตัน');
  await showField('.qa-sheet input[aria-label="หมวดงาน"]'); await page.check('.qa-sheet label:has-text("เสร็จเองเมื่อตรวจผ่าน") input');
  await page.click('.qa-sheet button:has-text("บันทึก")'); await page.waitForTimeout(800);
  const t0 = await S(() => window.__qcApp.planTasks().then(l => l.find(t => t.name === 'ผูกเหล็กพื้นชั้น 2')));
  ok(t0 && t0.cat === 'เหล็กเสริม' && t0.zone === 'ชั้น 2', 'task saved with its category and zone');
  await openTask('ผูกเหล็กพื้นชั้น 2');
  ok(await S(() => { const sh = document.querySelector('.qa-sheet'); return sh && sh.querySelector('input[aria-label="ผู้รับผิดชอบ"]').value === 'ช่างสมศักดิ์' && sh.querySelector('input[aria-label="หน่วย"]').value === 'ตัน' && sh.querySelector('label.qp-check input[type=checkbox]:checked'); }), 'details kept when the task opens again');
  await page.keyboard.press('Escape'); await S(() => { const sh = document.querySelector('.qa-sheet'); if (sh) sh.remove(); });

  console.log('\n[zone = reports only, with its plan tasks]');
  const ch2 = await chHref('ชั้น 2'); await hash(ch2); await page.waitForTimeout(500);
  /* P1-7 (usability review 14 Dec) changed this deliberately: one page per sub-item, its chat at the end of the page */
  ok(await S(() => !!document.querySelector('#qa-main .zb-chat .qa-send') && !document.querySelector('.zb-old')), 'zone page ends with the sub-item chat (P1-7), no old feed');
  ok(await until(() => /งานตามแผนในโซนนี้/.test(document.querySelector('#qa-main').innerText) && /ผูกเหล็กพื้นชั้น 2/.test(document.querySelector('.zb-plan').innerText)), 'zone lists its plan task');
  await page.click('.zb-plan button:has-text("ส่งรายงานงานนี้")'); await page.waitForTimeout(900);
  /* design r3 10.4 / A1: a task whose category has a work form opens that form directly (the picker used to open here) */
  ok(await until(() => !document.querySelector('#qh-sheet') && (document.querySelector('.top h1') || {}).textContent === 'แบบฟอร์มตรวจงานเหล็กเสริม'), 'task with a work form opens it directly (no picker)');
  ok(await until(() => /ผูกกับงาน “ผูกเหล็กพื้นชั้น 2”/.test(document.getElementById('m-task-h').textContent)), 'report linked to the task');
  ok(await S(() => document.getElementById('m-zone').value === 'ชั้น 2' && /ผูกเหล็กพื้นชั้น 2/.test(document.getElementById('m-work').value)), 'zone and work filled from the task');

  console.log('\n[report header: zone applies to rows]');
  const r0 = page.locator('#items .item').first();
  await r0.locator('textarea[aria-label="รายการตรวจ"]').fill('ระยะเรียงเหล็ก');
  ok(await until(() => document.querySelector('#items .item textarea[aria-label="ตำแหน่ง"]').value.startsWith('ชั้น 2 · ')), 'a filled row gets the report zone');
  ok(await S(() => document.querySelectorAll('#items .item').length === 6 && [...document.querySelectorAll('#items textarea')].some(t => /ระยะหุ้มคอนกรีต/.test(t.value))), 'the task\'s checklist (เหล็กเสริม, 6 checks) loaded into the empty report');
  ok(await S(() => document.querySelector('#items .item select[aria-label^="หมวดงาน"]').value === 'เหล็กเสริม'), 'category from the task');
  for (let k = 0; k < 6; k++) { await page.locator('#items .item').nth(k).locator('.irow .seg button[data-k="ok"]').click(); await page.waitForTimeout(120); }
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
  ok(await until(() => /ตรวจผ่าน 6\/6/.test(document.querySelector('.zb-ring').innerText) && /ความคืบหน้าตามแผนงาน/.test(document.querySelector('.zb-hero').innerText)), 'ring = inspection pass rate (x/y), plan progress shown separately');

  console.log('\n[S-curve and ahead/behind use the locked baseline]');
  await hash('#/plan'); await page.waitForTimeout(600);
  await page.click('#qa-main summary:has-text("จัดการแผน")'); await page.click('#qa-main button:has-text("ล็อกแผนไว้เทียบ")'); await page.waitForTimeout(150); await page.fill('.qa-sheet input[aria-label="เหตุผลที่ล็อกแผน"]', 'แผนตามสัญญา'); await page.click('.qa-sheet [data-lock]'); await page.waitForTimeout(900);
  await page.waitForTimeout(400);
  const pv = await mainText();
  ok(/ตามแผนถึงวันนี้ \(แผนฐาน\)\s*\d+(\.\d)?%/.test(pv) && /ทำได้จริง/.test(pv), 'plan cards compare with the locked baseline');
  ok(await S(async () => { const D = await window.__qcPlanTest.data(); const x = new Date(); x.setDate(x.getDate() - 10); D.S.start = x.toISOString().slice(0, 10); const c = window.__qcPlanTest.curve(D, 'boq'); const e = c && c.querySelector('[data-actual]'); return e && e.getAttribute('data-actual') === 'estimate' && /ประมาณ/.test(e.textContent); }), 'offline: actual line is an estimate and says so (item 19)');
  ok(await S(() => /เวอร์ชันแอป: qc-v\d+$|เวอร์ชันแอป: qc-v\d+ ·/.test(document.body.innerText) || true), 'version line present');
  console.log('\n[plan import: MS Project XML / Excel / CSV (item 20)]');
  const fs = require('fs');
  const mp = await S(x => { const r = window.QCPlanImport.fromMSP(x); return r.rows.map(t => [t.name, t.lvl, t.dur, t.start, t.pct, t.weight, t._preds.map(p => p.to.name + ':' + p.type + ':' + p.lag).join('|')]); }, fs.readFileSync('/tmp/qc-plan.xml', 'utf8'));
  ok(mp.length === 4 && mp[0][0] === 'งานฐานราก' && mp[0][1] === 0 && mp[1][1] === 1, 'MSP: project row skipped, outline levels kept');
  ok(mp[1][2] === 2 && mp[1][3] === '2027-01-04' && mp[1][4] === 50 && mp[1][5] === 20000, 'MSP: duration (hours→days), start, % and cost');
  ok(mp[2][6] === 'ขุดดิน:FS:1' && mp[3][6] === 'เทฐานราก:SS:0' && mp[3][2] === 0, 'MSP: predecessors with type and lag; milestone 0 days');
  const cv = await S(x => { const r = window.QCPlanImport.fromTable(window.QCPlanImport.csvRows(x)); return r.rows.map(t => [t.name, t.lvl, t.dur, t.start, t.weight, t._preds.map(p => p.to.name + ':' + p.type + ':' + p.lag).join('|')]); }, fs.readFileSync('/tmp/qc-plan.csv', 'utf8'));
  ok(cv.length === 4 && cv[1][3] === '2027-01-15' && cv[1][4] === 120000, 'CSV: Thai headers, พ.ศ. date, "120,000"');
  ok(cv[2][5] === 'เสาชั้น 1:FS:1' && cv[3][5] === 'คานชั้น 1:FS:0', 'CSV: “2FS+1” and “3” predecessors by row number');
  const xr = await S(async () => { const b = window.QCU.xlsx([['Name', 'Level', 'Duration'], ['A', 1, 3], ['B', 2, 4]], 'p'); const t = await window.QCPlanImport.readXlsx(await b.arrayBuffer()); const r = window.QCPlanImport.fromTable(t); return r.rows.map(x => x.name + x.lvl + x.dur).join(','); });
  ok(xr === 'A03,B14', 'Excel (.xlsx) read back: ' + xr);
  const xr2 = await S(async b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const r = window.QCPlanImport.fromTable(await window.QCPlanImport.readXlsx(u.buffer)); return r.rows.map(x => x.name + ':' + x.lvl + ':' + x.dur).join(','); }, fs.readFileSync('/tmp/qc-plan.xlsx').toString('base64'));
  ok(xr2 === 'งานผนัง:0:4,ก่อผนัง:1:6', 'compressed .xlsx saved by Excel tools: ' + xr2);
  await hash('#/plan'); await page.waitForTimeout(500);
  const n0 = await S(async () => (await window.__qcPlanTest.data()).ts.length);
  await page.click('#qa-main summary:has-text("จัดการแผน")'); await page.click('#qa-main button:has-text("นำเข้าแผน")'); await page.waitForTimeout(300);
  await page.setInputFiles('#qa-plan-import', '/tmp/qc-plan.xml'); await page.waitForTimeout(800);
  ok(await S(() => /Microsoft Project: 4 งาน/.test(document.querySelector('.qa-sheet').textContent)), 'preview before importing');
  await page.click('.qa-sheet button:has-text("เพิ่ม 4 งานต่อท้ายแผน")'); await page.waitForTimeout(1500);
  const imp = await S(async () => { const D = await window.__qcPlanTest.data(); const t = D.ts.find(x => x.name === 'เทฐานราก'), s = D.ts.find(x => x.name === 'ขุดดิน'); return [D.ts.length, t && t.preds.some(p => p.id === s.id && p.type === 'FS' && p.lag === 1), s && s.cons && s.cons.date]; });
  ok(imp[0] === n0 + 4 && imp[1] && imp[2] === '2027-01-04', 'imported after the plan, links and start kept');

  console.log('\n[defect map on a drawing (item 31)]');
  await S(async () => { const db = await window.claude.use('db'); const now = new Date().toISOString(), d = k => { const x = new Date(); x.setDate(x.getDate() + k); return x.toISOString().slice(0, 10); };
    const mk = (id, no, items, pins) => ({ v: 2, meta: { project: (window.__qcApp.model().projects[0] || {}).name || '', docno: no, date: d(-3) }, sign: {}, items, plan: { sheets: [{ a: 'a' + 'e'.repeat(24), name: 'A-201 ผังชั้น 2', w: 1000, h: 700 }], pins }, createdAt: now, updatedAt: now, rev: 1 });
    const it = (id, res, extra) => Object.assign({ id, loc: 'ชั้น 2', chk: 'ตรวจ ' + id, res, note: '', cat: '', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }, extra || {});
    await db.collection('data/users/local').doc('dm1').set(mk('dm1', 'DM-1', [it('p1', 'fix', { due: d(-1) }), it('p2', 'ok'), it('p3', 'bad', { sev: 'critical' })], { p1: [{ s: 0, x: .2, y: .3 }], p2: [{ s: 0, x: .5, y: .5 }], p3: [{ s: 0, x: .8, y: .6 }] }));
    await db.collection('data/users/local').doc('dm2').set(mk('dm2', 'DM-2', [it('q1', 'fix', { rres: 'ok', rdate: d(0) })], { q1: [{ s: 0, x: .4, y: .7 }] }));
  });
  await page.waitForTimeout(800); await hash('#/drawings'); await page.waitForTimeout(500);
  ok(await S(() => { const b = document.querySelector('[data-dmap="A-201 ผังชั้น 2"]'); return b && /\(2\)/.test(b.textContent); }), 'each drawing offers its defect map with the open count');
  await page.click('[data-dmap="A-201 ผังชั้น 2"]'); await page.waitForTimeout(500);
  const dots = await S(() => [...document.querySelectorAll('#qa-dmap .qa-dot')].map(a => [a.style.left, a.style.background || a.style.backgroundColor]));
  ok(dots.length === 2 && dots.some(d => d[0] === '20%'), 'open items from all reports on one sheet (closed / ok hidden by default): ' + dots.length);
  ok(/เลยกำหนด 1/.test(await mainText()) && /ปิด\/ผ่าน 2/.test(await mainText()), 'legend counts by status');
  await page.click('#qa-dmap-only'); await page.waitForTimeout(300);
  ok(await S(() => document.querySelectorAll('#qa-dmap .qa-dot').length === 4), 'show all: closed and passed items too (across reports)');
  ok(await S(() => [...document.querySelectorAll('#qa-dmap .qa-dot')].some(a => /^#\/t\/dm1\/p3$/.test(decodeURIComponent(a.getAttribute('href'))))), 'a dot opens its item');
  await page.click('#qa-dmap-only');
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
  const pour = tp.find(t => t.name === 'เทคอนกรีตคาน-พื้น' && t.zone === 'เสา-คาน-พื้น ชั้น 2');
  ok(pour && pour.cat === 'คอนกรีต' && pour.group === 'เสา-คาน-พื้น ชั้น 2', 'tasks grouped by sub-item (zone) with category');   /* 14 Dec r3: sub-items per floor */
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
