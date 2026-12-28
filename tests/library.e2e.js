// Run: python3 -m http.server 8911 (repo root) & npm i playwright; node tests/library.e2e.js [path]
// The report library: search inside checks and notes, only reports with open checks; drawing revisions. Folders, dates, picking and files: ui2-rep.e2e.js.
const { chromium } = require('playwright');
const { newProject } = require('./np.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { localStorage.setItem('qa-welcomed', '1'); });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (f, a) => page.evaluate(f, a);
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const T = require('./rep.js')(page);
  await page.evaluate(() => { location.hash = '#/newproject'; }); await newProject(page, { name: 'Tower L', floors: 2 }); await page.waitForTimeout(500);
  for (const [no, date, loc, chk, note, res] of [['L-001', '2026-10-05', 'เสา C-1', 'ระยะหุ้มเหล็ก', 'พบรอยร้าวที่โคนเสา', 'fix'], ['L-002', '2026-11-10', 'คาน B-2', 'ระยะเรียงเหล็ก', '', 'ok'], ['L-003', '2026-11-20', 'พื้น S-3', 'ความหนาพื้น', 'ไม้แบบโก่ง', 'bad']]) {
    const id = await T.start(); await T.meta(id, { docno: no, project: 'Tower L', date }); await T.items(id, [{ loc, chk, note, res }]);
  }
  await S(() => { location.hash = '#/reports'; }); await page.waitForTimeout(700);
  const rows = () => S(() => [...document.querySelectorAll('#qa-main [data-doc]')].map(r => r.textContent));
  console.log('\n[search inside checks and notes]');
  let r = await rows(); ok(r.length === 3 && /L-003/.test(r[0]), 'three reports, the newest first: ' + r.length);
  await page.fill('#qa-main input[type=search]', 'รอยร้าว'); await page.waitForTimeout(300); r = await rows(); ok(r.length === 1 && /L-001/.test(r[0]), 'a word from a note finds its report: ' + r.join(','));
  await page.fill('#qa-main input[type=search]', 'ระยะเรียงเหล็ก'); await page.waitForTimeout(300); r = await rows(); ok(r.length === 1 && /L-002/.test(r[0]), 'a check finds its report');
  await page.fill('#qa-main input[type=search]', ''); await page.click('#qa-main [data-v=open]'); await page.waitForTimeout(300);
  r = await rows(); ok(r.length === 2 && !r.some(t => /L-002/.test(t)), 'only reports with open checks: ' + r.length);

  console.log('\n[drawing revisions (item 16)]');
  const nw = await S(() => { const N = (n, l) => window.__qcRep.plan.newer({ name: n }, l.map(x => ({ name: x }))); return [N('A-101 Rev.A ชั้น 2', ['A-101 Rev.A', 'A-101 Rev.B', 'A-102 Rev.C']), N('A-101 Rev.B', ['A-101 Rev.A', 'A-101 Rev.B']), N('S-03', ['S-03', 'S-03 Rev.1']), N('S-03 Rev.10', ['S-03 Rev.9']), N('review ผนัง', ['review ผนัง B'])]; });
  ok(nw[0] === 'A-101 Rev.B' && nw[1] === '', 'older revision is superseded, the newest is not');
  ok(nw[2] === 'S-03 Rev.1' && nw[3] === '', 'no revision < Rev.1; Rev.10 > Rev.9 (numbers compare as numbers)');
  ok(nw[4] === '', 'ordinary names are not drawing numbers');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
