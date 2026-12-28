// Run: python3 -m http.server 8911 (repo root) & npm i playwright; node tests/online-workflow.e2e.js [path]
// Online fix loop: owner assigns + due date, smart lists (งาน), headman "แจ้งแก้แล้ว" on someone
// else's document, member recheck on someone else's document (offline queue + conflict).
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '') ;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.addInitScript(() => { try { window.__qcNoApp = 1; } catch (e) {} });   // these suites drive the classic home
  await ctx.addInitScript(FAKE);
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  page.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (expr, arg) => page.evaluate(expr, arg);
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const T = require('./rep.js')(page);
  const yest = new Date(Date.now() - 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });

  await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);

  console.log('\n[owner assigns an item with a due date]');
  const w1 = await T.start('qc-inspection', { project: 'Tower A' }); await T.meta(w1, { docno: 'QC-WF-001' });
  await T.items(w1, [{ loc: 'เสา C-3', chk: 'ระยะหุ้มเหล็ก', res: 'fix' }]);
  const ppl = await S(() => window.__qcOnline.members().map(m => m.name + ' (' + m.role + ')'));
  ok(ppl.some(o => /เฮดแมน สมศักดิ์/.test(o)), 'members to assign to: ' + ppl.join(' | '));
  await S(([i, d]) => window.__qcForm.patchDoc(i, x => { Object.assign(x.items[0], { asg: window.__fake.HM, due: d, st: 'assigned' }); }), [w1, yest]);
  ok(await until((d) => { const S = window.__fake.S; const it = Object.values(S.items).find(i => i.res === 'fix' && i.loc === 'เสา C-3'); return it && it.assignee_id === window.__fake.HM && it.due_date === d && it.status === 'assigned'; }, yest, 12000), 'assignee + due date reached the server, status → assigned');
  ok(await until(i => window.__qcGetDoc(i).items[0].st === 'assigned' && window.__qcGetDoc(i).items[0].asg === window.__fake.HM, w1), 'the item on this device: assigned, with its assignee');

  console.log('\n[headman reports fixed on someone else\'s document]');
  await S(() => { window.__fake.addShared('ipm2', 'PM-020', window.__fake.ME); window.__fake.fire(); });
  ok(await until(() => { const d = window.__qcGetDoc('ipm2'); return d && d.items[0].asg === window.__fake.ME; }), 'the report with my item is pulled');
  const ph = await S(async () => { const b = await (await fetch('icons/icon-192.png')).blob(); return (await (await window.claude.use('assets')).upload(b)).id; });
  await S(a => window.__qcOnline.reportFixed('ipm2', 'x1', 'แก้ระดับคานแล้ว', [a]), ph);
  ok(await until(() => { const it = window.__fake.S.items['ipm2.x1']; return it.status === 'fixed' && it.fixed_note === 'แก้ระดับคานแล้ว' && it.after.length === 1; }, undefined, 12000), 'server: status fixed, note and photo recorded');
  const ap = await S(() => window.__fake.S.items['ipm2.x1'].after[0]);
  ok(ap.indexOf(await S(() => window.__fake.ME) + '/') === 0 && await S((p) => !!window.__fake.S.blobs[p], ap), 'photo uploaded to the headman\'s own folder');
  ok(await until(() => window.__qcGetDoc('ipm2').items[0].st === 'fixed'), 'here too: reported fixed, waiting for the recheck');

  console.log('\n[member rechecks someone else\'s document while offline]');
  await S(() => { window.__fake.addShared('ipm1', 'PM-007'); window.__fake.fixedBy('ipm1.x1', 'ทำแล้ว'); window.__fake.fire(); });
  ok(await until(() => { const d = window.__qcGetDoc('ipm1'); return d && d.items[0].st === 'fixed'; }), 'fixed item pulled');
  ok(await S(() => window.__qcGetDoc('ipm1').items[0].fixnote === 'ทำแล้ว' || JSON.stringify(window.__qcGetDoc('ipm1').items[0]).includes('ทำแล้ว')), 'the fix note from the headman came with it');
  await ctx.setOffline(true); await page.waitForTimeout(200);
  S(() => { window.__qcOnline.recheck('ipm1', 'x1', 'ok', 'ตรวจแล้ว ผ่าน', []); });
  ok(await until(() => window.__qcGetDoc('ipm1').items[0].rres === 'ok' && window.__qcSync().pending > 0), 'passed here and waiting to be sent while offline');
  ok(await S(() => window.__fake.S.items['ipm1.x1'].rres === ''), 'server untouched while offline');
  await ctx.setOffline(false);
  ok(await until(() => { const it = window.__fake.S.items['ipm1.x1']; return it.rres === 'ok' && it.rnote === 'ตรวจแล้ว ผ่าน' && it.status === 'approved'; }, undefined, 12000), 'recheck sent when back online');
  ok(await until(() => window.__qcSync().pending === 0), 'nothing left to send after sync');

  console.log('\n[conflict: someone rechecks first]');
  await S(() => { window.__fake.addShared('ipm3', 'PM-030'); window.__fake.fixedBy('ipm3.x1', ''); window.__fake.fire(); });
  ok(await until(() => !!window.__qcGetDoc('ipm3')), 'third document pulled');
  await S(() => window.__fake.otherRecheck('ipm3.x1', 'bad', 'PM: ยังไม่ผ่าน'));   // no realtime yet
  S(() => { window.__qcOnline.recheck('ipm3', 'x1', 'ok', '', []).catch(() => {}); });
  ok(await until(() => window.__fake.S.events.some(e => e.kind === 'recheck_conflict' && e.item === 'ipm3.x1')), 'late recheck kept as conflict in history');
  ok(await S(() => window.__fake.S.items['ipm3.x1'].rres === 'bad'), 'first result stays on the server');
  ok(await until(() => /มีคนบันทึกผลตรวจซ้ำรายการนี้ก่อนคุณ/.test(document.body.textContent)), 'user told about the conflict');
  ok(await until(() => window.__qcGetDoc('ipm3').items[0].rres === 'bad'), 'this device corrected to the server result');

  console.log('\n[LINE linking]');
  await S(() => window.__qcOnline.line());
  await page.click('.qo-card button:has-text("ขอรหัสเชื่อมบัญชี")');
  ok(/123456/.test(await page.textContent('.qo-card')), 'shows the 6-digit code');
  ok(await page.getAttribute('.qo-card a:has-text("เปิด LINE แล้วส่งรหัส")', 'href') === 'https://line.me/R/oaMessage/%40qcapp/?123456', 'deep link pre-fills the code in the OA chat');
  await S(() => { window.__fake.S.linked = true; });
  ok(await until(() => /เชื่อม LINE แล้ว/.test(document.querySelector('.qo-card').textContent), undefined, 9000), 'turns into "linked" once LINE receives the code');
  await page.click('.qo-card button:has-text("ปิด")');

  console.log('\n[reload keeps everything, nothing re-sent]');
  const n0 = await S(() => window.__fake.S.calls.length);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500);
  const writes = await S((n) => window.__fake.S.calls.slice(n).filter(c => /insert|update|recheck|upload|reportFixed/.test(c)), n0);
  ok(writes.length === 0, 'no redundant writes after reload ' + JSON.stringify(writes));

  console.log('\n--- page errors ---'); console.log(errs.length ? errs.join('\n') : '(none)');
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
