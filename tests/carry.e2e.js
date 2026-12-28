// Run: python3 -m http.server 8911 (repo root) & npm i playwright; node tests/carry.e2e.js [path] [offline]
// Phase 1 (migration 007): the same defect continues into the follow-up report (round, who fixes, due date),
// the earlier item stops counting as open, the person who fixed an item cannot close it, dates are Thai dates.
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const OFFLINE = process.argv[3] === 'offline';

(async () => {
  const browser = await chromium.launch();
  /* a phone whose clock is set to another zone: dates must still be Thai dates */
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, timezoneId: 'America/Los_Angeles' });
  await ctx.addInitScript(() => { try { localStorage.setItem('qa-welcomed', '1'); } catch (e) {} });
  if (!OFFLINE) await ctx.addInitScript(FAKE);
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  page.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  let pass = 0, fail = 0;
  const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m, x === undefined ? '' : JSON.stringify(x)); } };
  const S = (expr, arg) => page.evaluate(expr, arg);
  async function until(fn, arg, ms = 10000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const bkk = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
  const yest = new Date(Date.now() - 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });

  await page.goto(BASE + 'index.html' + (OFFLINE ? '' : '?mode=online'), { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  console.log('\n[Thai date on a phone set to another time zone]');
  ok(await S(() => window.QCU && window.QCU.today()) === bkk, 'QCU.today() is the Bangkok date ' + bkk);

  console.log('\n[a report with one defect]');
  const T = require('./rep.js')(page), rid = await T.start(); await T.meta(rid, { project: 'Tower A', docno: 'QC-CR-001' });
  await T.items(rid, [{ id: 'cr1', loc: 'เสา C-3', chk: 'ระยะหุ้มเหล็ก', res: 'fix' }]); await T.doc(rid);
  if (!OFFLINE) {
    ok(await until(() => Object.values(window.__fake.S.items).some(i => i.loc === 'เสา C-3')), 'item reaches the server');
    await T.item(rid, 'cr1', { asg: await S(() => window.__fake.HM), due: yest, st: 'assigned' });
    ok(await until(() => Object.values(window.__fake.S.items).some(i => i.loc === 'เสา C-3' && i.status === 'assigned')), 'and is assigned there');
    ok(await until(i => { const d = window.__qcForm.doc(i); return d.items[0].asg === window.__fake.HM; }, rid), 'the report knows who fixes it');
  }
  await page.waitForTimeout(800);
  const oldId = await S(() => window.__qcDocs().find(d => d.data.meta && d.data.meta.docno === 'QC-CR-001').id);
  ok(!!oldId, 'report saved: ' + oldId);

  console.log('\n[follow-up carries the same defect]');
  ok(await S(i => window.__qcRep.round(i), rid), 'follow-up report created');
  await page.waitForTimeout(1200);
  const docs = await S(() => window.__qcDocs().map(d => ({ id: d.id, items: d.data.items, remarks: d.data.remarks })));
  const old = docs.find(d => d.id === oldId), nw = docs.find(d => d.id !== oldId && /QC-CR-001/.test(d.remarks || ''));
  ok(!!nw, 'new report exists');
  const oi = old && old.items.find(i => i.loc === 'เสา C-3'), ni = nw && nw.items.find(i => i.loc === 'เสา C-3');
  ok(ni && +ni.rnd === 2, 'new item is round 2');
  ok(ni && ni.cfrom === oldId + '.' + oi.id, 'new item points back to the earlier item');
  ok(oi && oi.cto === nw.id + '.' + ni.id, 'earlier item points to the new one: ' + (oi && oi.cto));
  ok(ni && ni.res === 'fix', 'result carried (still needs fixing)');
  if (!OFFLINE) {
    ok(ni && ni.asg === await S(() => window.__fake.HM) && ni.due === yest, 'who fixes and the due date carried');
    ok(await until((a) => { const S = window.__fake.S, o = S.items[a.o], n = S.items[a.n]; return o && n && o.status === 'carried' && o.carried_to === a.n && n.round === 2 && n.defect_id === a.o && n.carried_from === a.o; },
      { o: oldId + '.' + oi.id, n: nw.id + '.' + ni.id }), 'server: earlier item carried, new item round 2 with the same defect id');
  }

  console.log('\n[the earlier report]');
  await S(i => { location.hash = '#/t/' + i + '/cr1'; }, oldId); await page.waitForTimeout(600);
  const tx = await page.textContent('#qa-main');
  ok(/ตามต่อในราย/.test(tx), 'earlier item says it continues in the new report', tx.slice(0, 200));
  ok(!/ไปตรวจซ้ำ|ตรวจซ้ำจุดนี้/.test(tx), 'no recheck on the carried item');
  if (!OFFLINE) {
    const n = await S(() => { let k = 0; const own = window.__qcDocs().map(d => d.data); own.forEach(d => (d.items || []).forEach(i => { if (i.chk === 'ระยะหุ้มเหล็ก' && !i.cto && i.st !== 'carried') k++; })); return k; });
    ok(n === 1, 'the defect is counted once, not twice (' + n + ')');
  }
  await page.locator('#qa-main a, #qa-main button', { hasText: /รายงานใหม่|ฉบับใหม่|ติดตาม/ }).first().click(); await page.waitForTimeout(600);
  ok((await S(() => location.hash)).indexOf(nw.id) > 0, 'a button opens it in the new report');

  if (!OFFLINE) {
    console.log('\n[the person who fixed an item cannot close it]');
    await S(() => { window.__fake.addShared('ipm3', 'PM-030', window.__fake.ME); window.__fake.fixedBy('ipm3.x1', 'แก้แล้ว'); window.__fake.fire(); });
    ok(await until(() => { window.__qcApp.sig(); return window.__qcApp.model().docs.some(d => d.id === 'ipm3'); }, null, 15000), 'shared report is here');
    await S(() => { location.hash = '#/t/ipm3/x1'; }); await page.waitForTimeout(700);
    ok(!/ไปตรวจซ้ำ/.test(await page.textContent('#qa-main')) , 'the fixer is not offered the recheck');
    const q = await S(() => window.__qcOnline.recheck('ipm3', 'x1', 'ok', '', []).then(() => 'queued', e => e.message));
    ok(/ปิดงานเองไม่ได้/.test(q), 'queue refuses the fixer\'s own recheck: ' + q);
    await S(() => { window.__fake.S.noAssign = true; });
    const a = await S(() => Promise.resolve(window.__qcOnline.assign('ipm3', 'x1', window.__fake.OTHER, '')).then(() => 'queued', e => e.message));
    ok(a === 'queued', 'assign is queued');
    ok(await until(() => /มอบหมายงานไม่สำเร็จ: ยศของคุณไม่มีสิทธิ์มอบหมายงาน/.test(document.body.textContent)), 'server refusal shown in plain Thai');
  }

  if (!OFFLINE) {
    console.log('\n[a project made in the new screens is visible to the person who made it]');
    const np = await S(() => window.__qcWS.createProject('โครงการใหม่ทดสอบ', '').then(r => ({ id: r.id, listed: window.__qcWS.projects().some(p => p.id === r.id) })));
    ok(np.listed, 'creator is the PM and the project is listed');
  }
  ok(!errs.length, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
