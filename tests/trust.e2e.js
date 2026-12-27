// Run: python3 -m http.server 8911 (repo root) & node tests/trust.e2e.js [path]
// Trust (review 14 Dec 2569, P0-4/P0-5): no raw server or browser error text reaches the screen; the "ฉัน" page shows
// which version the phone runs and can look for a new one.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  if (await page.$('#qa-main button.qa-btn.pri.big')) { await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(400); }

  console.log('\n[P0-4 error text]');
  const H = await S(() => ({
    rls: QCU.humanize('new row violates row-level security policy for table "items"'),
    dup: QCU.humanize('สร้างไม่สำเร็จ: duplicate key value violates unique constraint "x"'),
    jwt: QCU.humanize('สร้างลิงก์ไม่ได้: JWT expired'),
    net: QCU.humanize('Failed to fetch'),
    other: QCU.humanize('Something odd happened somewhere'),
    th: QCU.humanize('บันทึกแล้ว'), code: QCU.humanize('ส่ง LINE แล้ว · ไฟล์ Excel พร้อม'),
    log: (JSON.parse(localStorage.getItem('qa-errlog') || '[]')).some(e => /row-level security/.test(e.m)) }));
  ok(/ไม่มีสิทธิ์/.test(H.rls) && !/[A-Za-z]{4}/.test(H.rls.replace('PM', '')), 'permission error → Thai + who to ask');
  ok(H.dup.startsWith('สร้างไม่สำเร็จ · ') && /อยู่แล้ว/.test(H.dup) && !/duplicate/.test(H.dup), 'Thai lead kept, technical tail replaced');
  ok(/เข้าสู่ระบบหมดอายุ/.test(H.jwt) && /สัญญาณ/.test(H.net), 'expired sign-in and no signal');
  ok(/ข้อมูลในเครื่องยังอยู่/.test(H.other), 'unknown error → safe general Thai');
  ok(H.th === 'บันทึกแล้ว' && H.code === 'ส่ง LINE แล้ว · ไฟล์ Excel พร้อม', 'normal Thai messages with product names unchanged');
  ok(H.log, 'original text kept in the error log for support');
  await S(() => { location.hash = '#/me' }); await page.waitForTimeout(500);

  console.log('\n[P0-5 version under ฉัน › ตั้งค่า]');
  await S(() => { location.hash = '#/me/set' }); await page.waitForTimeout(500);
  const me = await S(() => document.querySelector('#qa-main').innerText);
  ok(/qc-v\d+/.test(me), 'version line in the settings');
  ok(/ตรวจหาแอปรุ่นใหม่/.test(me) || !('serviceWorker' in navigator), 'check-for-update button');
  console.log('\n[P2-10 text size]');
  for (const h of ['#/me', '#/overview', '#/tasks']) {
    await S(x => { location.hash = x }, h); await page.waitForTimeout(600);
    const small = await S(() => [...document.querySelectorAll('#qa-main *')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) &&
      !e.closest('.qa-badge,.qa-av,.qa-nav,.qp,svg') && parseFloat(getComputedStyle(e).fontSize) < 13).map(e => e.className + ':' + getComputedStyle(e).fontSize).slice(0, 3));
    ok(!small.length, h + ': no text under 13px ' + (small.length ? JSON.stringify(small) : ''));
  }
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs[0] : ''));
  console.log(`\ntrust: ${pass} passed, ${fail} failed`); await browser.close(); process.exit(fail ? 1 : 0);
})();
