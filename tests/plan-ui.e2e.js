// Run: python3 -m http.server 8911 (repo root) & node tests/plan-ui.e2e.js [path]
// Plan page per docs: claude/qc-app-plan-ui-spec.md (A0–A14) — one check per "ตรวจรับ" line.
const { chromium } = require('playwright');
const { newProject } = require('./np.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); const errs = [];
  await page.addInitScript(() => { try { if (!localStorage.getItem('qa-plan-view')) localStorage.setItem('qa-plan-view', '"tasks"'); } catch (e) {} });   /* these checks are about the task table */
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(700));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const openMenu = name => S(n => { const d = document.querySelector('.qp-bar details[data-menu="' + n + '"]'); if (d) d.open = true; }, name);
  const planKey = () => S(() => Object.keys(localStorage).find(k => /^qc-loc-plan:/.test(k)));
  const editPlan = fn => S(fn).then(() => page.reload({ waitUntil: 'networkidle' })).then(() => page.waitForTimeout(1000));

  /* a project from the building template, started 5 weeks ago, no BOQ values */
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);
  await hash('#/newproject');
  await newProject(page, { tpl: 'bldg', name: 'อาคารพักอาศัย 5 ชั้น', floors: 5 }); await page.waitForTimeout(2000);
  await editPlan(() => { const d = new Date(); d.setDate(d.getDate() - 35); const start = d.toISOString().slice(0, 10);
    const pk = Object.keys(localStorage).find(k => /^qc-loc-plan:/.test(k)); localStorage.setItem('qc-loc-cal:' + pk.slice(12), JSON.stringify({ start })); });

  console.log('\n[A0 % with no BOQ values]');
  await editPlan(() => { const k = Object.keys(localStorage).find(k => /^qc-loc-plan:/.test(k)); const a = JSON.parse(localStorage.getItem(k)); const L = a.filter(x => String(x.id).indexOf('pcal_') < 0), mx = Math.max(...L.map(x => +x.lvl || 0)), leaf = L.filter(x => (+x.lvl || 0) === mx); /* the first two tasks (the template has 3 levels since 14 Dec r3) */ const t = leaf[0]; t.pct = 60; const u = leaf[1]; const d3 = new Date(); d3.setDate(d3.getDate() - 3); u.astart = d3.toISOString().slice(0, 10); u.pct = 0; localStorage.setItem(k, JSON.stringify(a)); });
  await hash('#/plan'); await page.waitForTimeout(800);
  const ac = await S(() => parseFloat(document.querySelector('[data-k="actual"] b').textContent));
  ok(ac > 0, 'one task at 60% → ทำได้จริง > 0% (' + ac + '%)');
  ok(await S(() => /คิด % จากจำนวนวัน/.test(document.querySelector('[data-k="by-days"]').textContent)), 'says it counts by working days (no value entered)');
  await page.click('[data-k="by-days"]'); ok(await S(() => !document.querySelector('.qp-k-help').hidden), 'tap explains how to enter values');
  const curve = async () => { await hash('#/plan'); await page.click('#qa-main .u2-tabs :text("S-Curve"), #qa-main [role=tab]:has-text("S-Curve")'); await page.waitForTimeout(800); };
  await curve();
  const sc = await S(() => { const p = [...document.querySelectorAll('.qp-sc-svg path')].map(x => x.getAttribute('d')).filter(Boolean)[0] || ''; const ys = (p.match(/[ML][\d.]+ ([\d.]+)/g) || []).map(m => +m.split(' ')[1]); return ys.length ? [ys[0], ys[ys.length - 1]] : null; });
  ok(sc && sc[0] > sc[1] + 100, 'plan line rises from 0 to 100% (y ' + (sc && sc.join('→')) + ')');

  console.log('\n[A1 task window: reports in normal flow]');
  await hash('#/plan'); await page.waitForTimeout(600);
  await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(2).click(); await page.waitForTimeout(250);
  await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(2).click(); await page.waitForTimeout(500);
  ok(await S(() => { const r = document.querySelector('.qa-sheet .qp-task-reports'); return !!r && getComputedStyle(r).position === 'static'; }), '.qp-task-reports is position:static');
  await S(() => document.querySelectorAll('.qa-sheet').forEach(n => n.remove()));

  console.log('\n[A2 no orange in the plan; critical only]');
  const css = await S(() => fetch('pwa-app.css').then(r => r.text()));
  const planCss = css.split('\n').filter(l => /\.qp|qa-gantt/.test(l)).join('\n');
  ok(!/E8590C/i.test(planCss), 'no #E8590C in the plan CSS');
  ok(await S(() => { const b = document.querySelector('.qp-b.crit'); return b && !/232, 89, 12/.test(getComputedStyle(b).backgroundColor) && /194, 55, 46/.test(getComputedStyle(b).boxShadow); }), 'critical bar = blue with a red stripe');
  const all = await S(() => document.querySelectorAll('.qp .qp-row:not(.qp-h)').length);
  await openMenu('view'); await page.check('input[aria-label="แสดงเฉพาะงานวิกฤต"]'); await page.waitForTimeout(600);
  ok(await S(() => [...document.querySelectorAll('.qp .qp-row:not(.qp-h)')].every(r => r.classList.contains('crit') || r.classList.contains('sum'))), 'critical only: rows are critical tasks (and their summaries)');
  ok(await S(n => document.querySelectorAll('.qp .qp-row:not(.qp-h)').length < n, all), 'fewer rows than the whole plan');
  await openMenu('view'); await page.uncheck('input[aria-label="แสดงเฉพาะงานวิกฤต"]'); await page.waitForTimeout(500);

  console.log('\n[A3 progress on the bar]');
  const b60 = await S(() => { const b = document.querySelector('.qp-b[data-pct="60"]'); if (!b) return null; const i = b.querySelector('i'); return [b.getBoundingClientRect().width, i.getBoundingClientRect().width, (b.querySelector('em') || {}).textContent || (b.parentNode.querySelector('.qp-lb') || {}).textContent]; });
  ok(b60 && Math.abs(b60[1] - b60[0] * 0.6) <= 2, 'done part = 60% of the bar ±2px (' + (b60 && b60.map(v => typeof v === 'number' ? Math.round(v) : v).join(', ')) + ')');
  ok(b60 && /60%/.test(b60[2]), 'the % can be read on or after the bar');
  ok(await S(() => { const i = document.querySelector('.qp-b[data-pct="60"] i'); return getComputedStyle(i).backgroundColor === 'rgb(47, 111, 192)' && getComputedStyle(i.parentNode).backgroundColor === 'rgb(169, 196, 232)'; }), 'two tones: dark done / light left');
  ok(await S(() => [...document.querySelectorAll('.qp-b em.zero, .qp-lb.zero')].some(e => /0%/.test(e.textContent))), 'a started task with nothing done shows a red 0%');

  console.log('\n[A4 fit / today / hide table]');
  ok(await S(() => { const g = document.querySelector('.qp'); return g.scrollWidth <= g.clientWidth + 2; }), '“พอดีทั้งโครงการ” by default: no horizontal scroll at 1440px');
  await openMenu('view'); await page.selectOption('select[aria-label="ช่วงที่เห็น"]', 'day'); await page.waitForTimeout(600);
  await S(() => { document.querySelector('.qp').scrollLeft = 0; });
  await page.click('#qa-main .qp-bar button:has-text("วันนี้")'); await page.waitForTimeout(300);
  ok(await S(() => { const g = document.querySelector('.qp'), n = document.querySelector('.qp-bg .now'); const gr = g.getBoundingClientRect(), nr = n.getBoundingClientRect(); return nr.left > gr.left && nr.left < gr.right; }), '“วันนี้” brings today’s line into view');
  await openMenu('view'); await page.selectOption('select[aria-label="คอลัมน์"]', 'off'); await page.waitForTimeout(600);
  ok(await S(() => { const h = [...document.querySelectorAll('.qp-h .qp-c')]; return h.length === 2 && Math.round(h[1].getBoundingClientRect().width) === 180; }), 'hide table: # + name 180px');
  await openMenu('view'); await page.selectOption('select[aria-label="คอลัมน์"]', 'short'); await page.waitForTimeout(400); await openMenu('view'); await page.selectOption('select[aria-label="ช่วงที่เห็น"]', 'fit'); await page.waitForTimeout(600);

  console.log('\n[A5 selected task’s links]');
  await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(2).click(); await page.waitForTimeout(500);
  ok(await S(() => { const on = document.querySelectorAll('.qp-links path.on').length, all = document.querySelectorAll('.qp-links path').length; return on >= 1 && on < all; }), 'its links are strong, the others faint');
  ok(await S(() => document.querySelectorAll('.qp-row.linked').length >= 1), 'the tasks at their ends are framed');
  ok(await S(() => { const s = document.querySelector('.qp .qp-sb'); return s && Math.round(s.getBoundingClientRect().height) === 4; }), 'summary bar 4px');

  await page.keyboard.press('Escape'); await S(() => document.querySelectorAll('.qa-sheet').forEach(n => n.remove()));
  console.log('\n[A7 toolbar in one row; structure tools on the selected row]');
  await page.setViewportSize({ width: 1280, height: 900 }); await hash('#/'); await hash('#/plan'); await page.waitForTimeout(600);
  ok(await S(() => { const b = document.querySelector('.qp-bar'); const y = [...b.children].filter(x => x.offsetHeight > 20).map(x => x.offsetTop); return Math.max(...y) - Math.min(...y) < 8 && ![...b.querySelectorAll(':scope > button, :scope > details > summary')].some(x => x.disabled); }), 'one row at 1280px, no disabled buttons on it');
  ok(await S(() => !document.querySelector('.qp-rowtools') || !!document.querySelector('.qp-row.sel')), 'structure tools only with a selection');
  await page.waitForTimeout(800); await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(3).click({ timeout: 8000 }); await page.waitForTimeout(400);
  ok(await S(() => { const t = document.querySelector('.qp-rowtools'); return t && /ทำเป็นงานย่อย/.test(t.textContent) && /ยกขึ้น/.test(t.textContent) && /ลบ/.test(t.textContent); }), 'selected row: ทำเป็นงานย่อย / ยกขึ้น / ↑ / ↓ / ลบ');

  console.log('\n[A8 wording]');
  ok(await S(() => { const t = document.querySelector('.qp-bar').innerText + [...document.querySelectorAll('.qp-bar option')].map(o => o.textContent).join(' ');
    return /มุมมอง/.test(t) && /จัดการแผน/.test(t) && /ทั้งโครงการ/.test(t) && /มูลค่างาน/.test(t) && !/มาตราส่วน|ตารางย่อ|ถ่วงด้วย|อนุมัติแผนฐาน|ย่อหน้า/.test(t); }), 'field words: ช่วงที่เห็น / คอลัมน์ / คิด % จาก / ล็อกแผนไว้เทียบ');

  console.log('\n[A9 cards and filter chips]');
  ok(await S(() => ['plan', 'actual', 'gap', 'finish'].every(k => !!document.querySelector('[data-k="' + k + '"] b'))), 'four cards: ตามแผนถึงวันนี้ · ทำได้จริง · ต่าง · คาดว่าเสร็จ');
  ok(await S(() => /\d{4}$/.test(document.querySelector('[data-k="finish"] b').textContent.trim())), 'finish date in พ.ศ. with the full year');
  const chipN = await S(() => +((document.querySelector('[data-flt="crit"]').textContent.match(/\d+/) || [])[0]));
  await page.click('[data-flt="crit"]'); await page.waitForTimeout(500);
  ok(await S(n => document.querySelectorAll('.qp .qp-row:not(.qp-h):not(.sum)').length === n, chipN), 'chip “งานวิกฤต ' + chipN + '” leaves exactly that many tasks');
  await page.click('[data-flt="crit"]'); await page.waitForTimeout(400);

  console.log('\n[A10 nothing fixed over the chart]');
  ok(await S(() => { const g = document.querySelector('.qp').getBoundingClientRect(); return [[g.left + 20, g.bottom - 10], [g.right - 20, g.bottom - 10], [g.right - 20, g.top + 40], [(g.left + g.right) / 2, (g.top + g.bottom) / 2]].every(p => { const e = document.elementFromPoint(p[0], Math.min(p[1], innerHeight - 2)); return !e || !!e.closest('.qp'); }); }), 'no fixed card or legend over .qp');
  ok(await S(() => !!document.querySelector('.qp-legm summary') && !document.querySelector('.qp-leg:not(.qp-legpop .qp-leg)')), 'legend lives in “สัญลักษณ์ ?”');

  console.log('\n[A11 predecessors in words]');
  const r3 = await S(() => [...document.querySelectorAll('.qp .qp-row:not(.qp-h):not(.sum)')][3].querySelector('.qp-c-out').textContent);
  await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(3).click(); await page.waitForTimeout(500);
  if (!(await S(() => !!document.querySelector('.qa-sheet')))) { await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(3).click(); await page.waitForTimeout(500); }
  await page.click('.qa-sheet .qp-ttab[data-tab="sched"]');
  ok(await S(() => !!document.querySelector('.qa-sheet input[aria-label="เริ่มหลังงาน"]') && document.querySelector('.qa-sheet input[aria-label="งานก่อนหน้า"]').closest('label').hidden), 'pick-from-list rows; the code field is “advanced”');
  const es0 = await S(() => document.querySelector('.qa-sheet .qp-facts').textContent);
  await page.fill('.qa-sheet input[aria-label="รอ (วันทำงาน)"]', '2'); await page.dispatchEvent('.qa-sheet input[aria-label="รอ (วันทำงาน)"]', 'change'); await page.waitForTimeout(200);
  const code = await S(() => document.querySelector('.qa-sheet input[aria-label="งานก่อนหน้า"]').value);
  ok(/FS\+2$/.test(code) || /\+2$/.test(code), 'wait 2 days → code “' + code + '”');
  await page.click('.qa-sheet button:has-text("บันทึก")'); await page.waitForTimeout(800);
  await page.locator('.qp .qp-row:not(.qp-h):not(.sum)', { hasText: '' }).nth(3).click(); await page.waitForTimeout(500);
  if (!(await S(() => !!document.querySelector('.qa-sheet')))) { await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(3).click(); await page.waitForTimeout(500); }
  const re = await S(() => [document.querySelector('.qa-sheet input[aria-label="งานก่อนหน้า"]').value, document.querySelector('.qa-sheet .qp-facts').textContent]);
  ok(re[0] === code && re[1] !== es0, 'saved: reopened shows “' + re[0] + '” and the dates moved (row ' + r3 + ')');
  ok(await S(() => [...document.querySelectorAll('.qa-sheet select[aria-label="แบบ"] option')].map(o => o.textContent).join('|') === 'เสร็จแล้วจึงเริ่ม|เริ่มพร้อมกัน|เสร็จพร้อมกัน'), 'types in words (SF only in code mode)');
  await page.click('.qa-sheet .qp-ttab[data-tab="sched"]');
  await page.click('.qa-sheet button:has-text("+ เพิ่มงานก่อนหน้า")'); await page.waitForTimeout(200);
  ok(await S(() => !![...document.querySelectorAll('.qa-sheet datalist#qp-ptasks option')].length && ![...document.querySelectorAll('.qa-sheet datalist#qp-ptasks option')].some(o => o.value.startsWith(document.querySelector('.qa-sheet h2').textContent.split(' · ')[0] + ' '))), 'the task itself is not offered');
  await S(() => document.querySelectorAll('.qa-sheet').forEach(n => n.remove()));

  console.log('\n[A12 tabs]');
  await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(4).click(); await page.waitForTimeout(300);
  if (!(await S(() => !!document.querySelector('.qa-sheet')))) { await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(4).click(); await page.waitForTimeout(500); }
  ok(await S(() => document.querySelector('.qa-sheet .qp-ttab[aria-selected="true"]').dataset.tab === 'prog'), 'an existing task opens on ความคืบหน้า');
  await page.click('.qa-sheet .qp-quick button[data-pct="50"]');
  ok(await S(() => { const b = [...document.querySelectorAll('.qa-sheet .qp-tacts button')].find(x => /บันทึก/.test(x.textContent)); const r = b.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }), 'save button visible without scrolling');
  await page.click('.qa-sheet .qp-tacts button:has-text("บันทึก")'); await page.waitForTimeout(800);
  ok(await S(() => !!document.querySelector('.qp-b[data-pct="50"]')), '50% saved from the quick button');
  await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(4).click(); await page.waitForTimeout(500);
  if (!(await S(() => !!document.querySelector('.qa-sheet')))) { await page.locator('.qp .qp-row:not(.qp-h):not(.sum)').nth(4).click(); await page.waitForTimeout(500); }
  ok(await S(() => [...document.querySelectorAll('.qa-sheet .qp-ttab')].map(b => b.textContent).join('|') === 'ความคืบหน้า|กำหนดการ|รายละเอียด'), 'three tabs in order');
  await page.fill('.qa-sheet input[aria-label="เริ่มจริง"]', await S(() => { const d = new Date(); d.setDate(d.getDate() - 3); return d.toISOString().slice(0, 10); }));
  await page.dispatchEvent('.qa-sheet input[aria-label="เริ่มจริง"]', 'change');
  ok(await S(() => /25\d\d$/.test(document.querySelector('.qa-sheet .qp-thd').textContent.trim())), 'date fields show the พ.ศ. date under them');
  await page.click('.qa-sheet .qp-ttab[data-tab="det"]');
  ok(await S(() => !!document.querySelector('.qa-sheet input[aria-label="หมวดงาน"]') && !document.querySelector('.qa-sheet .qp-tpanel[data-tab="det"]').hidden), 'รายละเอียด: category, owner, quantity, BOQ');
  await S(() => document.querySelectorAll('.qa-sheet').forEach(n => n.remove()));

  console.log('\n[A6 look-ahead: two weeks by default, 1–4 to choose]');
  await hash('#/plan/3w'); await page.waitForTimeout(700);
  const wk = await S(() => { const c = [...document.querySelectorAll('.qp-t2 span')]; return [c.length, c[0] && c[0].textContent]; });
  ok(wk[0] === 14 && /จ$/.test(wk[1]), '14 day cells starting this Monday (' + wk.join(', ') + ')');
  await page.selectOption('select[aria-label="ดูล่วงหน้า"]', '3'); await page.waitForTimeout(500);
  ok(await S(() => document.querySelectorAll('.qp-t2 span').length) === 21, 'three weeks: 21 day cells');

  console.log('\n[A13 S-curve]');
  await curve();
  ok(await S(() => { const s = document.querySelector('.qp-sc-svg'), c = s.closest('.qa-card'); return s.getBoundingClientRect().width >= c.getBoundingClientRect().width - 40; }), 'full width of its card');
  ok(await S(() => { const h = document.querySelector('.qp-sc-hd'), s = document.querySelector('.qp-sc-svg'); return h.getBoundingClientRect().bottom <= s.getBoundingClientRect().top + 1 && /ความคืบหน้าสะสม/.test(h.textContent); }), 'title above the chart, not over it');
  ok(await S(() => [...document.querySelectorAll('.qp-sc-svg text')].filter(t => /^(ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.) \d\d$/.test(t.textContent)).length >= 2), 'month labels on the time axis');
  ok(await S(() => ['0%', '25%', '50%', '75%', '100%'].every(v => [...document.querySelectorAll('.qp-sc-svg text')].some(t => t.textContent === v))), '% every 25');
  ok(await S(() => [...document.querySelectorAll('.qp-sc-svg path')].some(p => p.getAttribute('stroke') === '#1E7A46')), 'actual line green');
  const hb = await page.locator('[data-sc-hit]').boundingBox();
  await page.mouse.move(hb.x + hb.width * 0.3, hb.y + hb.height / 2); await page.waitForTimeout(200);
  ok(await S(() => { const t = document.querySelector('.qp-sc-tip'); return t && !t.hidden && /แผน \d/.test(t.textContent); }), 'pointing shows that day’s values');
  ok(await S(() => !!document.querySelector('.qp-sc-svg').getAttribute('aria-label') && !!document.querySelector('[data-actual]')), 'aria-label and data-actual kept');

  console.log('\n[A14 phone list]');
  await page.setViewportSize({ width: 390, height: 844 }); await hash('#/'); await hash('#/plan'); await page.waitForTimeout(700);
  await page.click('#qa-main button:has-text("ดูทุกงาน")'); await page.waitForTimeout(700);
  ok(await S(() => [...document.querySelectorAll('.qp-li')].filter(r => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }).length >= 6), 'at least 6 tasks on one phone screen (under the title of the new pages)');
  ok(await S(() => document.scrollingElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.qa-scroll')].every(e => e.scrollWidth <= e.clientWidth + 1)), 'no horizontal scroll');
  ok(await S(() => !!document.querySelector('.qp-li .qp-li-bar .qp-li-now')), 'small time bar with today’s line');
  await page.click('[data-lf="crit"]'); await page.waitForTimeout(400);
  ok(await S(() => [...document.querySelectorAll('.qp-li:not(.sum)')].every(r => r.classList.contains('crit'))), 'filter วิกฤต');
  await page.locator('.qp-li:not(.sum)').first().click(); await page.waitForTimeout(500);
  ok(await S(() => { const s = document.querySelector('.qa-sheet .qp-ttab[aria-selected="true"]'); return s && s.dataset.tab === 'prog'; }), 'tap a task → its progress tab');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
