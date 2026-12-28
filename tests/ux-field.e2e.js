// Run: python3 -m http.server 8911 (repo root) & node tests/ux-field.e2e.js [path] [online]
// Section 7 (field UX): 7.1 quick entry, 7.2 touch targets, 7.3 dictation, 7.4 standard zones.
const fs = require('fs');
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const ONLINE = process.argv[3] === 'online';
/* fake speech recognition: returns one Thai phrase */
const SRFAKE = `window.webkitSpeechRecognition=function(){var r=this;r.start=function(){setTimeout(function(){r.onresult&&r.onresult({resultIndex:0,results:[Object.assign([{transcript:'เหล็กปลอกห่างเกิน'}],{isFinal:true})]});r.onend&&r.onend()},50)};r.stop=function(){r.onend&&r.onend()}};window.SpeechRecognition=window.webkitSpeechRecognition;`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] }); await ctx.addInitScript(() => { try { localStorage.setItem('qa-welcomed', '1'); } catch (e) {} });
  if (ONLINE) { const { FAKE } = require('./online-mode.e2e.js'); await ctx.addInitScript(FAKE); }
  await ctx.addInitScript(SRFAKE);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (f, a) => page.evaluate(f, a);
  await page.goto(BASE + 'index.html' + (ONLINE ? '?mode=online' : ''), { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const T = require('./rep.js')(page), id = await T.start(); await T.meta(id, { project: 'อาคาร A', docno: 'UX-1' });
  await T.items(id, [{ id: 'u1', loc: 'เสา C-3', chk: 'ระยะเหล็กปลอก', res: 'fix' }, { id: 'u2', loc: '', chk: 'ระยะหุ้ม' }]);
  const btn = t => page.locator('#qa-main').locator('button, a').filter({ hasText: t }).first(), note = page.locator('#qa-main .u2-f', { hasText: 'หมายเหตุ' }).locator('textarea');
  await S(i => { location.hash = '#/reports/item/' + i + '/u1'; }, id); await page.waitForSelector('[data-photos]');

  console.log('\n[touch targets]');
  const small = await S(() => [...document.querySelectorAll('#qa-main button, #qa-main a, #qa-main input:not([type=file]), #qa-main select, #qa-main textarea')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.outerHTML.slice(0, 80)));
  ok(!small.length, 'everything to press on one check ≥ 44 px ' + JSON.stringify(small.slice(0, 3)));

  console.log('\n[7.3 dictation]');
  const mic = btn('พูดแทนพิมพ์'); ok(await mic.count() === 1, 'mic button on the note field (speech recognition available)');
  await mic.tap(); await page.waitForTimeout(200); ok(/ผ่านอินเทอร์เน็ต/.test(await page.textContent('#qa-main')) && !(await note.inputValue()), 'first tap explains, next to the mic, that speech goes over the internet');
  await mic.tap(); await page.waitForTimeout(500); ok(/เหล็กปลอกห่างเกิน/.test(await note.inputValue()) && /เหล็กปลอกห่างเกิน/.test((await T.doc(id)).items[0].note), 'second tap: dictated text added to the note');
  await ctx.setOffline(true); await mic.tap(); await page.waitForTimeout(200); ok(/ไม่มีสัญญาณ/.test(await page.textContent('body')), 'offline: says it needs internet instead of failing silently'); await ctx.setOffline(false);

  console.log('\n[notes typed often]');
  await S(() => localStorage.setItem('qc-note-hist', JSON.stringify({ 'ตรวจตามแบบ S-03 เรียบร้อย': 2 }))); await S(i => { location.hash = '#/reports/item/' + i + '/u2'; }, id); await page.waitForTimeout(400);
  await btn('ตรวจตามแบบ S-03').tap(); await page.waitForTimeout(400); ok((await T.doc(id)).items[1].note === 'ตรวจตามแบบ S-03 เรียบร้อย', 'come back as one-tap chips');

  console.log('\n[the next check]');
  await S(i => { location.hash = '#/reports/item/' + i + '/u1'; }, id); await page.waitForTimeout(400); await btn('ไปข้อ 2 ที่ยังไม่ตรวจ').tap(); await page.waitForTimeout(400);
  ok(/\/u2$/.test(await S(() => location.hash)), 'one button goes to the next check without a result');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
