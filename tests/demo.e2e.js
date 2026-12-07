// Run: python3 -m http.server 8911 (repo root) & node tests/demo.e2e.js [path]
// Item 29: demo mode — own database with sample data, a band + watermark the whole time, never mixes with real work.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('qa-shell', 'off'); } catch (e) {} });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (f, a) => page.evaluate(f, a);
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  ok(await S(() => !document.getElementById('qc-demo-band')), 'normal mode has no demo band');
  const real0 = await S(() => (window.__qcDocs ? window.__qcDocs() : []).length);
  await page.goto(BASE + 'index.html?mode=demo', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  ok(await S(() => { const b = document.getElementById('qc-demo-band'); return b && getComputedStyle(b).position === 'fixed' && /โหมดตัวอย่าง/.test(b.textContent); }), 'demo shows a fixed “โหมดตัวอย่าง” band');
  ok(await S(() => /svg/.test(getComputedStyle(document.body).backgroundImage)), 'and a watermark behind the page');
  ok(await S(() => window.__qcDocs().some(d => d.data.meta.docno === 'DEMO-001') && window.__qcDocs().some(d => d.data.meta.docno === 'DEMO-002')), 'sample reports are there');
  ok(await S(() => window.__qcDocs().some(d => d.data.items.some(i => i.sev === 'critical'))), 'samples show severities');
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  ok(await S(() => !window.__qcDocs().some(d => /^DEMO-/.test(d.data.meta.docno))), 'real mode never shows demo reports');
  ok(await S(n => window.__qcDocs().length === n, real0), 'real data unchanged');
  ok(await S(() => localStorage.getItem('qc-mode') !== 'demo'), 'demo is not remembered as the mode');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`); await browser.close(); process.exit(fail ? 1 : 0);
})();
