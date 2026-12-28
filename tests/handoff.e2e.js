// Run: python3 -m http.server 8911 (repo root) & node tests/handoff.e2e.js [path]
// Developer handoff (P0–P3): one confirm pattern, direct actions, ⋯ menu, lightbox swipe,
// library multi-select + location search, import retry, debug link hidden, shared helpers.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.addInitScript(() => { try { window.__qcNoApp = 1; } catch (e) {} });   // these suites drive the classic home
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  let nativeDialogs = 0; page.on('dialog', d => { nativeDialogs++; d.dismiss(); });
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  const S = (f, a) => page.evaluate(f, a);

  console.log('\n[shared helpers]');
  ok(await S(() => typeof QCU.arm === 'function' && typeof QCU.ask === 'function' && typeof QC.armConfirm === 'function' && typeof QC.confirmSheet === 'function'), 'QCU.arm / QCU.ask and QC.armConfirm / QC.confirmSheet exist');
  ok(await S(() => typeof QC.buildBackup === 'function'), 'page QC helpers kept alongside (merge, not overwrite)');
  ok(await S(() => typeof QCU.today === 'function' && /^\d{4}-\d\d-\d\d$/.test(QCU.today()) && QCU.thDate('2026-11-23') === '23/11/2569'), 'shared date helpers');

  console.log('\n[confirm sheet replaces native dialogs]');
  const pr = S(() => { window.__askRes = null; QC.confirmSheet('ทดสอบ', { okLabel: 'ตกลง' }).then(v => { window.__askRes = v; }); });
  await pr; await page.waitForTimeout(200);
  ok(await page.isVisible('.qc-sheet-confirm [role="alertdialog"]'), 'sheet shown (.qc-sheet-confirm, alertdialog)');
  ok(await S(() => document.activeElement && document.activeElement.id === 'qc-ask-no'), 'focus starts on the safe choice');
  ok(await S(() => getComputedStyle(document.getElementById('qc-ask-ok')).backgroundColor !== 'rgba(0, 0, 0, 0)'), 'OK button is the red danger button');
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok(await S(() => window.__askRes === false && !document.querySelector('.qc-ask')), 'Escape = cancel, sheet removed');
  await S(() => { QC.confirmSheet('x').then(v => { window.__askRes = v; }); }); await page.waitForTimeout(150);
  await page.click('#qc-ask-ok'); await page.waitForTimeout(100);
  ok(await S(() => window.__askRes === true), 'OK resolves true');

  console.log('\n[arm-then-confirm]');
  const arm = await S(async () => {
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'ลบ'; document.body.appendChild(b);
    let n = 0; QC.armConfirm(b, () => n++, { armedLabel: 'ยืนยันลบ', timeoutMs: 300 });
    b.click(); const a1 = { armed: b.classList.contains('armed'), t: b.textContent, n };
    await new Promise(r => setTimeout(r, 400)); const a2 = { armed: b.classList.contains('armed'), t: b.textContent };
    b.click(); b.click(); const a3 = { n, armed: b.classList.contains('armed'), t: b.textContent }; b.remove();
    return { a1, a2, a3 };
  });
  ok(arm.a1.armed && arm.a1.t === 'ยืนยันลบ' && arm.a1.n === 0, 'first press arms (red, label changes), nothing runs');
  ok(!arm.a2.armed && arm.a2.t === 'ลบ', 'disarms after the timeout');
  ok(arm.a3.n === 1 && !arm.a3.armed && arm.a3.t === 'ลบ', 'press twice runs once and resets');

  ok(nativeDialogs === 0, 'no native confirm/alert dialogs were opened (' + nativeDialogs + ')');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
