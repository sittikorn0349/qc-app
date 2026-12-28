// Run: python3 -m http.server 8911 (repo root) & node tests/guard.e2e.js [path]
// W7 anti-bloat guard, the part that needs a browser: how many forms the “+ สร้าง” button offers, per role
// (PM, inspector, foreman), against plus_max in tests/guard-baseline.json. env APPROVED=true (the pull request is
// labelled approved-feature) reports without failing. The pages and code size are checked by tests/guard.mjs.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const { FAKE } = require('./online-mode.e2e.js');
const MAX = require('./guard-baseline.json').plus_max, APPROVED = process.env.APPROVED === 'true';

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  for (const role of ['pm', 'qc', 'foreman']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(r => {
      if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['ชั้น 1'],
        w: { chs: {}, msgs: [], reads: {}, plan: {}, bl: [], cm: {}, audit: [], joined: true, co: { name: 'บริษัท ทดสอบ', plan: 'team', standards: [] }, my: { p1: [r] }, access: {},
          roles: [{ id: 'pm', name: 'PM', color: '#1F5FA8', position: 80, base: 'pm', perms: ['*'], builtin: true },
            { id: 'qc', name: 'วิศวกร QC', color: '#0E7C66', position: 70, base: 'foreman', perms: ['ins_view', 'ins_create', 'ins_edit_own', 'ins_recheck', 'ins_assign', 'ch_post', 'dw_upload', 'req_answer'], builtin: true },
            { id: 'foreman', name: 'โฟร์แมน', color: '#B26B00', position: 60, base: 'foreman', perms: ['ins_view', 'ins_create', 'ins_edit_own', 'ch_post', 'req_create', 'pl_progress'], builtin: true }] } }));
      try { localStorage.setItem('qa-welcomed', '1'); } catch (e) {}
    }, role);
    await ctx.addInitScript(FAKE);
    const page = await ctx.newPage();
    await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' });
    await page.waitForSelector('#qa-main', { timeout: 15000 }); await page.waitForFunction(() => window.__qcHome && window.__qcApp);
    await page.evaluate(() => { location.hash = '#/tasks/forms'; }); await page.waitForSelector('#qa-main [data-form]', { state: 'attached', timeout: 5000 });
    const forms = await page.evaluate(() => [...document.querySelectorAll('#qa-main [data-form]')].map(b => b.getAttribute('data-form')));
    ok(forms.length <= MAX || APPROVED, role + ': “+ สร้าง” offers ' + forms.length + ' forms, limit ' + MAX + (forms.length > MAX ? (APPROVED ? ' (approved-feature)' : ' — ' + forms.join(', ')) : ''));
    await ctx.close();
  }
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
