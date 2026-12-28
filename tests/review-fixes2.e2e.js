// Run: python3 -m http.server 8911 (repo root) & node tests/review-fixes2.e2e.js [path] [online]
// Review round 2: 2.1 receipt checked in the sender's app,
// 2.5 shared helpers, the engine actions the pages call.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const ONLINE = process.argv[3] === 'online';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.addInitScript(() => { try { window.__qcNoApp = 1; } catch (e) {} });   // these suites drive the classic home
  if (ONLINE) { const { FAKE } = require('./online-mode.e2e.js'); await ctx.addInitScript(FAKE); }
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (f, a) => page.evaluate(f, a);
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const view = () => S(() => window.__qcHome.view());
  const home = async () => { await S(() => window.__qcHome.go('home')); await page.waitForTimeout(300); };
  await page.goto(BASE + 'index.html' + (ONLINE ? '?mode=online' : ''), { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  console.log('\n[2.5 shared helpers]');
  ok(await S(() => !!window.QCU && typeof QCU.el === 'function' && typeof QCU.sha256Text === 'function'), 'window.QCU loaded before the modules');
  ok(await S(async () => (await QCU.sha256Text('abc')) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'), 'shared sha256 is correct');
  ok(await S(() => { const e = QCU.el('div', { class: 'a', text: 't', onclick: () => {} }, ['x', null, QCU.el('b', null, 'y')]); return e.className === 'a' && e.textContent === 'txy'; }), 'shared el() handles class / text / arrays / null');

  console.log('\n[actions the pages call]');
  ok(await S(() => ['fromChecks', 'trash', 'toTrash', 'restore', 'purge', 'backup', 'noticePdf'].every(k => typeof window.__qcActions[k] === 'function')), '__qcActions exposed');
  const T = require('./rep.js')(page), id0 = await T.start(); await T.meta(id0, { docno: 'RV-001', project: 'Tower R' }); await T.items(id0, [{ loc: 'เสา C-3', chk: 'ระยะหุ้ม', res: 'fix' }, { loc: 'เสา C-4', chk: 'ระยะหุ้ม', res: 'ok' }]);
  const r2 = await S(i => window.__qcRep.round(i), id0), d2 = await T.doc(r2); ok(r2 !== id0 && d2.items.filter(i => i.chk).length === 1 && d2.items[0].loc === 'เสา C-3', 'a new round holds only what is still open');
  ok((await T.doc(id0)).items.length === 2, 'the first report is unchanged');

  console.log('\n[2.1 receipt: checked in the sender app, not read aloud]');
  const r = await S(async () => {
    localStorage.setItem('qc-sender-name', 'ผู้ส่ง');
    const id = window.__qcDocs()[0].id;
    const pkg = await window.__qcSend.build([id]);
    window.__qcSend.markSent(pkg);
    const files = pkg.manifest.files.map(f => [f.name, f.sha256]);
    const rc = await window.__qcSend.receiptOf(pkg.manifest.code, files, 'วิชัย');
    const good = await window.__qcSend.verifyReceipt(window.__qcSend.receiptText(pkg.manifest.code, rc, 'วิชัย', 1));
    const forged = await window.__qcSend.verifyReceipt(window.__qcSend.receiptText(pkg.manifest.code, pkg.manifest.code, 'วิชัย', 1));
    const otherName = await window.__qcSend.verifyReceipt(window.__qcSend.receiptText(pkg.manifest.code, rc, 'คนอื่น', 1));
    const sent = JSON.parse(localStorage.getItem('qc-sent'))[id];
    return { good, forged, otherName, ack: sent && sent.ack };
  });
  ok(r.good.ok, 'a genuine receipt is accepted: ' + r.good.msg);
  ok(!r.forged.ok, 'a receipt made from the 8-digit code alone is rejected');
  ok(!r.otherName.ok, 'a receipt with another receiver name is rejected');
  ok(r.ack && r.ack.by === 'วิชัย', 'the sent record is marked as confirmed by the receiver');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
