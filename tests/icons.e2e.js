// Run: python3 -m http.server 8911 (repo root) & node tests/icons.e2e.js [path]
// Icons and symbols (IT doc 13 Dec 2569, I1–I13): nothing covers the form's buttons, initials never start with a
// vowel or tone mark, and UI text uses the app's SVG icons instead of special characters and emoji.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(500));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const free = sel => S(s => [...document.querySelectorAll(s)].filter(b => b.offsetParent && b.getBoundingClientRect().width > 0).every(b => {
    const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === b || b.contains(e)); }), sel);

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(400);

  console.log('\n[I3 initials]');
  const ini = await S(() => ['ฉัน', 'เคฟ', 'ใจดี', 'นายสมชาย ใจดี', 'John Smith', '', 'โครงการ', 'ไก่', 'Anna'].map(n => window.__qcApp.ini(n)));
  ok(ini[0] === 'ฉ' && ini[1] === 'ค' && ini[2] === 'จ' && ini[3] === 'ส', 'Thai: first consonant (ฉัน→ฉ, เคฟ→ค, ใจดี→จ, นายสมชาย ใจดี→ส) · ' + ini.slice(0, 4).join(' '));
  ok(ini[4] === 'JS' && ini[5] === '?' && ini[8] === 'AN', 'English as before (John Smith→JS, Anna→AN), empty → ?');
  ok(ini.every(x => !/^[ะ-๎]/.test(x)), 'no initials start with a vowel or tone mark');
  ok(await S(() => [...document.querySelectorAll('.qa-av')].every(a => !/^[ะ-๎]/.test(a.textContent))), 'avatars on screen too');

  console.log('\n[I2 first-steps card vs the settings gear (phone, project menu)]');
  await hash('#/');
  ok(await free('#qa a[href="#/me"]'), 'the user row with the gear can be tapped without closing the card first');

  console.log('\n[I1 “next item” button vs ส่งเอกสาร and ⋯ while typing]');
  await hash('#/new'); await page.waitForTimeout(1500);
  if (await S(() => !!document.querySelector('#qh-sheet button[data-form]'))) { await page.click('#qh-sheet button[data-form] >> nth=0'); await page.waitForTimeout(1200); }
  ok(await until(() => { const e = document.getElementById('qc-formbar'); return e && window.__qcHome.view() === 'form'; }), 'report form open');
  ok(await S(() => document.activeElement && document.activeElement.id !== 'm-docno'), 'phones: the form opens without focusing a field (no keyboard)');
  await S(() => { const t = [...document.querySelectorAll('#items textarea, #m-project')].find(e => e.offsetParent); t.scrollIntoView({ block: 'center' }); t.focus(); }); await page.waitForTimeout(400);
  ok(await S(() => document.body.classList.contains('typing')), 'typing state on');
  ok(await S(() => { const n = document.querySelector('.qc-next'); return !n || getComputedStyle(n).display === 'none'; }), 'the floating button hides while typing');
  ok(await free('#qf-send, #qf-more'), 'every visible header button (ส่งเอกสาร, ⋯) is on top where it is drawn');

  console.log('\n[I8 I12 zone rows · I10 no special characters as icons]');
  await page.setViewportSize({ width: 1440, height: 900 }); await hash('#/');
  ok(await S(() => [...document.querySelectorAll('.qa-ch .h')].every(h => !!h.querySelector('svg') && !/[#!]/.test(h.textContent))), 'zone / announcement rows use icons, not # or !');
  ok(await S(() => !document.querySelector('.qa-ch .zdot')), 'one sign per zone row (no extra colour dot)');
  for (const h of ['#/', '#/overview', '#/plan']) { await hash(h); ok(!(await S(() => /#[\u0E01-\u0E2EA-Za-z]/.test(document.getElementById('qa').innerText))), h + ': no “#” in front of zone names'); }
  const RX = /[←-➿⬀-⯿]|[\u{1F000}-\u{1FAFF}]/u;
  const scan = () => S(rx => { const re = new RegExp(rx, 'u'); const bad = [];
    document.querySelectorAll('button, summary, [role=tab], [role=radio], label, .qa-pill, .qa-chip, a, .qa-happy, .st, .qc-saved, .sl-ic').forEach(e => {
      if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return;
      const t = (e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '');
      if (re.test(t)) bad.push(t.trim().slice(0, 40)); });
    return bad; }, RX.source);
  const bad = [];
  for (const h of ['#/', '#/me', '#/tasks', '#/plan', '#/overview', '#/plan/3w', '#/cal', '#/data', '#/help']) { await hash(h); (await scan()).forEach(b => bad.push(h + ': ' + b)); }
  await page.setViewportSize({ width: 390, height: 844 }); await hash('#/new'); await page.waitForTimeout(1200);
  (await scan()).forEach(b => bad.push('form: ' + b));
  ok(!bad.length, 'no arrows, shapes or emoji used as icons in buttons, tabs, labels and pills' + (bad.length ? ' — ' + [...new Set(bad)].slice(0, 6).join(' | ') : ''));

  console.log('\n[I4 app icon files]');
  const man = await S(() => fetch('manifest.webmanifest').then(r => r.json()));
  ok(man.theme_color === '#0B1F3A' && man.icons.some(i => i.purpose === 'maskable'), 'manifest: navy theme colour and a maskable icon');
  ok(await S(() => Promise.all(['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'].map(u => fetch(u).then(r => r.ok)))).then(a => a.every(Boolean)), 'every icon size is there');
  ok(await S(() => new Promise(res => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 32, 32); const d = x.getImageData(0, 0, 1, 1).data; res(d[3] === 255 && d[0] < 40 && d[2] > 40); }; i.src = 'icons/apple-touch-icon.png'; })), 'apple-touch icon: solid navy corner (not transparent, no grey)');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
