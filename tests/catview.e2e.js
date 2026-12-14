// Run: python3 -m http.server 8911 (repo root) & node tests/catview.e2e.js [path]
// Work categories × floors (design doc 13 Dec 2569, screens 2–3): side-menu toggle ตามพื้นที่ / ตามหมวดงาน
// (remembered per device), the #/cat/<name> view (items per floor linking to their thread + plan tasks per floor),
// the plan grouped by category (wide: มุมมอง menu; phone: list toggle), no horizontal scroll on a phone, dark theme.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const noHScroll = () => S(() => { const m = document.getElementById('qa-main'), d = document.documentElement; return d.scrollWidth <= d.clientWidth + 1 && (!m || m.scrollWidth <= m.clientWidth + 1) && [...document.querySelectorAll('#qa .qa-scroll')].every(s => s.scrollWidth <= s.clientWidth + 1); });

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);
  await hash('#/newproject');
  await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'house');
  await page.fill('input[aria-label="ชื่อโครงการ"]', 'บ้านหมวดงาน'); await page.fill('input[aria-label="จำนวนชั้น"]', '2');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(2500);

  /* one report: concrete on two floors (one late), electrical on floor 1, a passed check */
  await S(async () => {
    const db = await window.claude.use('db'); const now = new Date().toISOString(), d = k => { const x = new Date(); x.setDate(x.getDate() + k); return x.toISOString().slice(0, 10); };
    const it = (id, loc, cat, res, extra) => Object.assign({ id, loc, chk: 'ตรวจ ' + id, res, note: '', cat, ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }, extra || {});
    await db.collection('data/users/local').doc('cv1').set({ v: 2, meta: { project: 'บ้านหมวดงาน', docno: 'CV-1', date: d(-2) }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [it('c1', 'เสา-คาน-พื้น ชั้น 1 · คานแกน B', 'คอนกรีต', 'fix', { due: d(-1) }), it('c2', 'เสา-คาน-พื้น ชั้น 2 · พื้น', 'คอนกรีต', 'fix', { due: d(5) }), it('e1', 'ไฟฟ้า-สุขาภิบาล ชั้น 1 · ห้องนอน', 'งานไฟฟ้า', 'fix', { due: d(5) }), it('e2', 'ไฟฟ้า-สุขาภิบาล ชั้น 2', 'งานไฟฟ้า', 'ok')] });
  });
  await page.waitForTimeout(800); await hash('#/');

  console.log('\n[side menu: ตามพื้นที่ / ตามหมวดงาน]');
  const seg = await S(() => [...document.querySelectorAll('.qa-navby button')].map(b => b.textContent + '=' + b.getAttribute('aria-pressed')));
  /* design doc 14 Dec r3: the menu itself is grouped by work group now; the checklist-category view is the second choice */
  ok(seg.join('|') === 'ตามหมวดงาน (ปกติ)=true|ตามหมวดรายการตรวจ=false|ตามชั้น=false',   /* A7 added the by-floor choice */ 'toggle above the zone groups, by work group is the default (' + seg.join(', ') + ')');
  ok(await S(() => [...document.querySelectorAll('#qa a.qa-ch[href^="#/c/"]')].some(a => /ชั้น 1/.test(a.textContent))), 'by area: today\'s zone list');
  const minH = await S(() => Math.min(...[...document.querySelectorAll('.qa-navby button')].map(b => b.getBoundingClientRect().height)));
  ok(minH >= 44, 'toggle buttons ≥ 44 px (' + minH + ')');
  await page.click('.qa-navby button[data-by="cat"]'); await page.waitForTimeout(800);
  ok(await S(() => localStorage.getItem('qa-nav-by') === '"cat"'), 'choice remembered on this device (qa-nav-by)');
  const nav = await S(() => ({ g: [...document.querySelectorAll('.qa-catg')].map(x => x.textContent), rows: [...document.querySelectorAll('#qa a.qa-ch[data-cat]')].map(a => { const p = a.querySelector('.qa-pill'); return [a.dataset.cat, p ? p.textContent : '', p ? p.className : '', a.querySelector('svg') ? 1 : 0]; }), zoneRows: document.querySelectorAll('#qa .qa-side a.qa-ch[href^="#/c/"], #qa-side a.qa-ch[href^="#/c/"]').length }));
  const row = c => nav.rows.find(r => r[0] === c) || [];
  ok(nav.g[0] === 'S · งานโครงสร้าง' && nav.g.some(g => g === 'M · งานระบบ'), 'grouped S / A / M / X (' + nav.g.join(', ') + ')');
  ok(row('คอนกรีต')[1] === '2' && /qa-p-bad/.test(row('คอนกรีต')[2]), 'คอนกรีต: 2 open, red (one is late)');
  ok(row('งานไฟฟ้า')[1] === '1' && /qa-p-mu/.test(row('งานไฟฟ้า')[2]), 'งานไฟฟ้า: 1 open, not red');
  ok(row('งานกันซึม').length && row('งานกันซึม')[1] === '', 'categories with plan tasks only are listed too (งานกันซึม, no count)');
  ok(nav.rows.every(r => r[3] === 1), 'every category row has an icon (no #, ! or emoji)');
  ok(await S(() => !document.querySelector('#qa a.qa-ch[href^="#/c/"][href*="L%3A"]') || [...document.querySelectorAll('#qa a.qa-ch[href^="#/c/"]')].every(a => !/ชั้น 1|ชั้น 2|ฐานราก/.test(a.textContent))), 'zone rows replaced by the category list');
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  ok(await S(() => !!document.querySelector('.qa-navby button[data-by="cat"][aria-pressed="true"]') && !!document.querySelector('#qa a.qa-ch[data-cat="คอนกรีต"]')), 'after reopening the app: still by category');

  console.log('\n[#/cat/<name>: one category across all floors]');
  await page.click('#qa a.qa-ch[data-cat="คอนกรีต"]'); await page.waitForTimeout(900);
  ok(await S(() => decodeURIComponent(location.hash) === '#/cat/คอนกรีต'), 'tapping a category opens #/cat/คอนกรีต');
  const cv = await S(() => [...document.querySelectorAll('.qa-catfl')].map(s => ({ z: s.dataset.zone, items: [...s.querySelectorAll('a.qa-task')].map(a => a.getAttribute('href')), tasks: s.querySelectorAll('.qa-cattask').length, pill: (s.querySelector('.qa-sec .qa-pill') || {}).textContent || '' })));
  const fl = z => cv.find(x => x.z === 'เสา-คาน-พื้น ' + z) || { items: [], tasks: 0 };
  ok(fl('ชั้น 1').items.length === 1 && fl('ชั้น 2').items.length === 1, 'items grouped by floor (ชั้น 1: 1, ชั้น 2: 1) — ' + cv.map(x => x.z + ':' + x.items.length + '/' + x.tasks).join(', '));
  ok(fl('ชั้น 1').items[0] === '#/t/cv1/c1' && fl('ชั้น 2').items[0] === '#/t/cv1/c2', 'each row links to the item thread #/t/<doc>/<item>');
  ok(fl('ชั้น 1').tasks > 0 && fl('ชั้น 2').tasks > 0, 'plan tasks of the category on each floor');
  ok(/ค้าง 1/.test(fl('ชั้น 1').pill), 'floor header shows its open count');
  ok(await S(() => { const s = [...document.querySelectorAll('.qa-cat-stats .zb-stat')].map(x => x.textContent); return s.some(t => /^2ค้างแก้/.test(t)) && s.some(t => /^1เลยกำหนด/.test(t)); }), 'summary: ค้างแก้ 2 · เลยกำหนด 1');
  ok(!(await S(() => document.querySelector('.qa-catfl').textContent.includes('งานไฟฟ้า'))), 'other categories are not listed');
  await page.click('.qa-catfl[data-zone="เสา-คาน-พื้น ชั้น 1"] .qa-cattask >> nth=0'); await page.waitForTimeout(500);
  ok(await S(() => !!document.querySelector('.qa-sheet')), 'a plan task opens the task window');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await S(() => { const s = document.querySelector('.qa-sheet-back, .qa-sheet'); if (s && s.closest('.qa-sheet-back')) s.closest('.qa-sheet-back').remove(); });
  await page.click('.qa-catfl[data-zone="เสา-คาน-พื้น ชั้น 1"] a.qa-task'); await page.waitForTimeout(900);
  ok(await S(() => location.hash === '#/t/cv1/c1' && /ตรวจ c1/.test(document.getElementById('qa-main').textContent)), 'the item row opens its thread');
  ok(await S(() => !!document.querySelector('#qa a.qa-ch[data-cat="คอนกรีต"]')), 'side menu stays by category');

  console.log('\n[plan: จัดกลุ่ม ตามพื้นที่ / ตามหมวดงาน]');
  await hash('#/plan'); await page.waitForTimeout(1200);
  ok(await S(() => !!document.querySelector('.qp-row')), 'by area (default): the editable table');
  await page.click('details[data-menu="view"] > summary'); await page.waitForTimeout(200);
  ok(await S(() => { const s = document.querySelector('details[data-menu="view"] select[aria-label="จัดกลุ่ม"]'); return s && [...s.options].map(o => o.textContent).join('|') === 'ตามพื้นที่ (ปกติ)|ตามหมวดงาน'; }), 'มุมมอง menu offers จัดกลุ่ม: ตามพื้นที่ (ปกติ) / ตามหมวดงาน');
  await page.selectOption('details[data-menu="view"] select[aria-label="จัดกลุ่ม"]', 'cat'); await page.waitForTimeout(800);
  const pg = await S(() => ({ table: document.querySelectorAll('.qp-row').length, heads: [...document.querySelectorAll('.qp-bycat .qp-cat-h')].map(h => h.dataset.cat), conc: (() => { const h = document.querySelector('.qp-cat-h[data-cat="คอนกรีต"]'); const z = []; let n = h && h.nextElementSibling; while (n && !n.classList.contains('qp-cat-h')) { if (n.classList.contains('qp-cat-z')) z.push(n.dataset.zone); n = n.nextElementSibling; } return z; })() }));
  ok(pg.table === 0 && pg.heads.length > 5, 'by category: a read-only list instead of the table (' + pg.heads.length + ' categories)');
  ok(pg.heads.indexOf('คอนกรีต') >= 0 && pg.heads.indexOf('คอนกรีต') < pg.heads.indexOf('งานกันซึม'), 'categories in the shared list order (S before A)');
  ok(pg.conc.indexOf('เสา-คาน-พื้น ชั้น 1') >= 0 && pg.conc.indexOf('เสา-คาน-พื้น ชั้น 2') >= 0 && pg.conc.indexOf('เสา-คาน-พื้น ชั้น 1') < pg.conc.indexOf('เสา-คาน-พื้น ชั้น 2'), 'category › floor (คอนกรีต: ' + pg.conc.join(', ') + ')');
  ok(await S(() => Math.min(...[...document.querySelectorAll('.qp-bycat .qp-li')].map(b => b.getBoundingClientRect().height)) >= 44), 'rows ≥ 44 px');
  await page.click('.qp-bycat .qp-li >> nth=0'); await page.waitForTimeout(500);
  ok(await S(() => !!document.querySelector('.qa-sheet')), 'a row opens the task window');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await noHScroll(), 'no horizontal scroll at 1440×900');

  console.log('\n[phone 390×844]');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500);
  await hash('#/'); await page.waitForTimeout(600);
  ok(await S(() => !!document.querySelector('#qa a.qa-ch[data-cat="คอนกรีต"]') && !!document.querySelector('.qa-navby')), 'project menu: category list and toggle');
  ok(await noHScroll(), 'no horizontal scroll (project menu)');
  await hash('#/cat/' + encodeURIComponent('คอนกรีต')); await page.waitForTimeout(800);
  ok(await S(() => document.querySelectorAll('.qa-catfl a.qa-task').length === 2), '#/cat view on a phone');
  ok(await noHScroll(), 'no horizontal scroll (#/cat)');
  await hash('#/plan'); await page.waitForTimeout(1000);
  const all = page.locator('#qa-main button:has-text("ดูทุกงาน")'); if (await all.count()) { await all.click(); await page.waitForTimeout(600); }
  ok(await S(() => { const b = document.querySelector('.qp-grp'); return b && b.getAttribute('aria-pressed') === 'true' && !!document.querySelector('.qp-bycat .qp-cat-h'); }), 'phone task list: same grouping, with its own toggle');
  ok(await noHScroll(), 'no horizontal scroll (plan by category)');
  await page.click('.qp-grp'); await page.waitForTimeout(500);
  ok(await S(() => !document.querySelector('.qp-bycat') && !!document.querySelector('.qp-list .qp-li')), 'toggle back: the usual task list');

  console.log('\n[dark and light]');
  const bg = () => S(() => getComputedStyle(document.querySelector('.qa-navby button[aria-pressed="true"]')).backgroundColor);
  await S(() => localStorage.setItem('qa-theme', '"dark"')); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await hash('#/');
  const dk = await bg();
  await S(() => localStorage.setItem('qa-theme', '"light"')); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await hash('#/');
  const lt = await bg();
  const lum = c => (c.match(/\d+/g) || [0, 0, 0]).slice(0, 3).reduce((a, b) => a + +b, 0);
  ok(lum(dk) < 300 && lum(lt) > 600, 'toggle follows the theme (dark ' + dk + ', light ' + lt + ')');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
