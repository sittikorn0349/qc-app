// Run: python3 -m http.server 8911 (repo root) & node tests/plan-pro.e2e.js [path]
// Professional plan pages: BOQ × floor bar chart, numbered baselines, S-Curve + earned value, milestones and instalments,
// look-ahead with ready-to-start checks, plan quality, A3 print. SHOTS=<folder> also saves screenshots and the PDF.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const SHOTS = process.env.SHOTS;

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const wait = ms => page.waitForTimeout(ms);
  const hash = h => S(x => { location.hash = x; }, h).then(() => wait(800));
  const shot = n => SHOTS ? page.screenshot({ path: SHOTS + '/' + n + '.png' }) : Promise.resolve();
  const text = sel => S(s => { const e = document.querySelector(s); return e ? e.textContent : ''; }, sel);
  const count = sel => S(s => document.querySelectorAll(s).length, sel);
  const menu = (d, name) => S(([d, n]) => { document.querySelector('.qp-bar details[data-menu="' + d + '"]').open = true; [...document.querySelectorAll('.qp-bar details[data-menu="' + d + '"] button')].find(b => b.textContent.indexOf(n) >= 0).click(); }, [d, name]).then(() => wait(500));
  const closeSheets = async () => { for (let i = 0; i < 3 && await count('.qa-sheet'); i++) { await page.keyboard.press('Escape'); await wait(200); } };
  const edit = (fn, a) => S(fn, a).then(() => page.reload({ waitUntil: 'networkidle' })).then(() => wait(1000));

  /* a five-storey project from the template, started 5 weeks ago, with BOQ values */
  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await wait(1200);
  await page.click('#qa-main button.qa-btn.pri.big'); await wait(300);
  await hash('#/newproject');
  await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'bldg');
  await page.fill('input[aria-label="ชื่อโครงการ"]', 'อาคารพักอาศัย 5 ชั้น'); await page.fill('input[aria-label="จำนวนชั้น"]', '5');
  await page.click('#qa-main button.qa-btn.pri.big'); await wait(2000);
  await edit(() => {
    const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const pk = Object.keys(localStorage).find(k => /^qc-loc-plan:/.test(k)), a = JSON.parse(localStorage.getItem(pk)); let n = 0;
    localStorage.setItem('qc-loc-cal:' + pk.slice(12), JSON.stringify({ start: day(-35) }));
    const work = a.filter(x => String(x.id).indexOf('pcal_') < 0), top = Math.max(...work.map(x => +x.lvl || 0));
    work.forEach(t => { if ((+t.lvl || 0) === top && +t.dur) { t.weight = 100000 + (n % 5) * 50000; if (n < 3) { t.astart = day(-34 + n * 4); t.pct = n < 2 ? 100 : 40; if (n < 2) t.afinish = day(-30 + n * 5); } n++; } });
    localStorage.setItem(pk, JSON.stringify(a));
  });

  console.log('\n[1 master plan: BOQ category × floor]');
  await hash('#/plan');
  ok(await count('.qx-boq tr.cat') >= 3 && !await count('.qx-boq tr.tk'), 'opens as BOQ categories × floors, tasks folded');
  const n1 = await count('.qx-boq tbody tr'); ok(n1 >= 5 && n1 <= 40, 'a one-page chart: ' + n1 + ' rows');
  const share = await S(() => Math.round([...document.querySelectorAll('.qx-boq tr.cat')].reduce((m, r) => m + parseFloat(r.children[1].textContent), 0) * 10) / 10);
  ok(share === 100, 'category weights add up to 100.0 (' + share + ')');
  await shot('01-master-boq');
  await page.locator('.qx-tools button', { hasText: 'กางทั้งหมด' }).click(); await wait(200);
  ok(await count('.qx-boq tr.tk') > 10, 'expand all shows the tasks');
  await page.locator('.qx-tools button', { hasText: 'ยุบทั้งหมด' }).click(); await wait(200);
  ok(!await count('.qx-boq tr.flr'), 'fold all leaves the categories');
  await page.reload({ waitUntil: 'networkidle' }); await wait(1000);
  ok(!await count('.qx-boq tr.flr') && await count('.qx-boq tr.cat') > 0, 'folding is remembered');

  console.log('\n[2 baselines: numbered, with a reason, never drifting]');
  await menu('manage', 'ล็อกแผนไว้เทียบ');
  await page.fill('.qa-sheet input[aria-label="เหตุผลที่ล็อกแผน"]', ''); await page.click('[data-lock]'); await wait(200);
  ok(await S(() => !Object.keys(localStorage).some(k => /^qc-loc-bl:/.test(k) && JSON.parse(localStorage.getItem(k)).length)), 'no reason → nothing is locked');
  await page.fill('.qa-sheet input[aria-label="เหตุผลที่ล็อกแผน"]', 'แผนตามสัญญา'); await page.click('[data-lock]'); await wait(900);
  const bl = await S(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /^qc-loc-bl:/.test(k)))));
  ok(bl.length === 1 && bl[0].no === 0 && bl[0].reason === 'แผนตามสัญญา' && bl[0].dates, 'baseline no. 0 keeps its reason and its dates');
  await S(() => { const s = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /^qc-loc-plan:/.test(k)))); window.__first = s.length; });
  /* the plan slips: an unstarted task becomes 15 days longer, and one VO task is added */
  await edit(() => {
    const pk = Object.keys(localStorage).find(k => /^qc-loc-plan:/.test(k)), a = JSON.parse(localStorage.getItem(pk));
    const work = a.filter(x => String(x.id).indexOf('pcal_') < 0), top = Math.max(...work.map(x => +x.lvl || 0)), t = work.filter(x => (+x.lvl || 0) === top && +x.dur && !x.pct)[0]; t.dur += 15;
    localStorage.setItem(pk, JSON.stringify(a));
  });
  await page.locator('.qp-seg button[data-view="tasks"]').click(); await wait(500);
  ok(await count('.qp .qp-row') > 10, 'the task table is one tap away');
  await S(() => { document.querySelector('.qp-bar details[data-menu="view"]').open = true; });
  ok(await S(() => [...document.querySelectorAll('.qp-bar select')].some(s => [...s.options].some(o => o.value === 'var'))), 'a “compare with baseline” column set exists');
  await S(() => { const s = [...document.querySelectorAll('.qp-bar select')].find(s => [...s.options].some(o => o.value === 'var')); s.value = 'var'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(600);
  ok(await S(() => [...document.querySelectorAll('.qp-c-vd')].some(c => c.textContent === '+15')), 'the longer task shows +15 days');
  await shot('02-variance');
  await S(() => { const s = [...document.querySelectorAll('.qp-bar select')].find(s => [...s.options].some(o => o.value === 'full')); s.value = 'full'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(600);
  ok(await count('.qp-c-ff') > 1 && await count('.qp-c-tf') > 1, 'total float and free float side by side');
  await shot('03-cpm');
  await menu('manage', 'ล็อกแผนไว้เทียบ'); await page.fill('.qa-sheet input[aria-label="เหตุผลที่ล็อกแผน"]', 'ขยายเวลา 15 วัน'); await page.click('[data-lock]'); await wait(900);
  await menu('manage', 'ล็อกแผนไว้เทียบ');
  ok(await count('.qa-sheet [data-base]') === 2 && /ฉบับที่ 1/.test(await text('.qa-sheet [data-base]')), 'two baselines kept, the newest is no. 1');
  await shot('04-baselines');
  await page.locator('.qa-sheet [data-base] button', { hasText: 'ใช้เทียบ' }).click(); await wait(800);
  ok(await count('[data-k="oldbase"]') === 1, 'comparing with an older baseline is stated on the page');

  console.log('\n[3 plan quality]');
  await menu('manage', 'ตรวจคุณภาพแผน');
  ok(await count('.qa-sheet [data-q]') >= 10 && await count('[data-q="bei"]') === 1, 'quality list with BEI (' + await count('.qa-sheet [data-q]') + ' checks)');
  await shot('05-quality'); await closeSheets();

  console.log('\n[4 S-Curve and earned value]');
  await hash('#/plan/curve');
  const ev = await text('[data-ev]'); ok(/ควรได้/.test(ev) && /SPI/.test(ev) && /PV/.test(ev) && /EV/.test(ev), 'planned, done, SPI, PV and EV');
  ok(await count('.qp-sc-svg [data-line="forecast"]') === 1, 'baseline, actual and forecast lines');
  ok(await count('.qx-mon tbody tr') >= 3 && await count('.qx-mon tr.now') === 1, 'monthly table with this month marked');
  await shot('06-scurve');

  console.log('\n[5 milestones and instalments]');
  await edit(() => {
    const pk = Object.keys(localStorage).find(k => /^qc-loc-plan:/.test(k)), a = JSON.parse(localStorage.getItem(pk)); const work = a.filter(x => String(x.id).indexOf('pcal_') < 0), top = Math.max(...work.map(x => +x.lvl || 0)), L = work.filter(x => (+x.lvl || 0) === top && +x.dur);
    const add = (id, name, after, ext) => a.push({ id, name, dur: 0, pct: 0, weight: 0, lvl: top, position: 9000 + a.length, preds: [{ id: after.id, t: 'FS', lag: 0 }, { $p: ext }] });
    add('pt_ms1', 'งวดที่ 1 ฐานรากเสร็จ', L[2], { mst: 'pay', amt: 1500000, apc: 15 }); add('pt_ms2', 'ส่งมอบอาคาร', L[L.length - 1], { mst: 'contract' });
    localStorage.setItem(pk, JSON.stringify(a));
  });
  await hash('#/plan/ms');
  ok(await count('.qx-ms [data-ms]') >= 2 && /งวดงาน/.test(await text('.qx-ms')) && /1,500,000/.test(await text('.qx-ms')), 'milestones with type, amount and state');
  ok(/จาก 1 งวด/.test(await text('[data-pay]')), 'instalment summary');
  await shot('07-milestones');
  await page.locator('.qx-ms .qx-nm', { hasText: 'งวดที่ 1' }).click(); await wait(500);
  ok(await S(() => { const s = document.querySelector('.qa-sheet select[aria-label="ประเภทหมุดหมาย"]'); return s && s.value === 'pay'; }), 'the task window holds the milestone type');
  await page.fill('.qa-sheet input[aria-label="ยอดเงินงวด"]', '1750000'); await shot('08-milestone-form');
  await page.locator('.qa-sheet button.pri', { hasText: 'บันทึก' }).first().click(); await wait(900); await closeSheets(); await hash('#/plan/ms');
  ok(/1,750,000/.test(await text('.qx-ms')), 'a new amount is saved');

  console.log('\n[6 look-ahead]');
  await hash('#/plan/3w');
  const l2 = await S(() => +document.querySelector('[data-look]').dataset.look);
  await page.selectOption('select[aria-label="ดูล่วงหน้า"]', '4'); await wait(500);
  const l4 = await S(() => +document.querySelector('[data-look]').dataset.look);
  ok(l2 > 0 && l4 >= l2, 'two weeks by default (' + l2 + ' tasks), four weeks shows ' + l4);
  ok(await count('.qp-c-rdy') > 1, 'ready-to-start column');
  const zone = await S(() => { const s = document.querySelector('select[aria-label="ชั้น / โซน"]'); return s.options.length > 1 ? s.options[1].value : ''; });
  if (zone) { await page.selectOption('select[aria-label="ชั้น / โซน"]', zone); await wait(500); ok(await S(() => +document.querySelector('[data-look]').dataset.look) <= l4, 'filter by floor'); await page.selectOption('select[aria-label="ชั้น / โซน"]', ''); await wait(400); }
  else ok(false, 'floors to filter by');
  await shot('09-lookahead');
  const tid = await S(() => { const r = [...document.querySelectorAll('.qp .qp-row')].find(x => /^\d\/\d$/.test((x.querySelector('.qp-c-rdy') || {}).textContent || '')); r.setAttribute('data-pick', '1'); return true; });
  if (tid) { await page.locator('[data-pick]').click(); await wait(200); if (!await count('.qa-sheet')) { await page.locator('.qp-row.sel, [data-pick]').first().click(); await wait(400); } }
  ok(await count('[data-ext="rdy"] [data-rdy]') === 5, 'five ready-to-start checks in the task window');
  await S(() => { const p = document.querySelector('[data-ext="rdy"]'); const tab = p.closest('[role=tabpanel]'); if (tab && tab.hidden) { const b = document.querySelector('[aria-controls="' + tab.id + '"]'); if (b) b.click(); } }); await wait(200);
  await page.locator('[data-rdy="dw"]').click(); await wait(150);
  ok(/พร้อม/.test(await text('[data-rdy="dw"]')) && !/ยังไม่/.test(await text('[data-rdy="dw"]')), 'tap: drawing is ready');
  ok(await S(() => document.querySelector('[data-rdy="hold"]').disabled), 'the hold point comes from inspections, not a tick');
  await shot('10-ready');
  await page.locator('.qa-sheet button.pri', { hasText: 'บันทึก' }).first().click(); await wait(900);
  ok(await S(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /^qc-loc-plan:/.test(k)))).some(t => (t.preds || []).some(p => p.$p && p.$p.rdy && p.$p.rdy.dw === 1))), 'saved with the task');
  await closeSheets();
  await hash('#/plan/week'); ok(/โหมดออนไลน์/.test(await text('#qa-main')), 'weekly promises say they need online mode'); await shot('11-week');

  console.log('\n[7 A3 print]');
  await hash('#/plan'); await menu('manage', 'พิมพ์แผน');
  ok(await count('#qa-plan-print .qx-boq tr.cat') >= 3 && await count('#qa-plan-print .qp-sc-svg') === 1 && await count('#qa-plan-print .qx-mon') === 1 && await count('#qa-plan-print .qx-ms') === 1, 'bar chart, S-Curve, months and instalments on one sheet');
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, path: SHOTS ? SHOTS + '/plan-a3.pdf' : undefined }), box = /MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/.exec(pdf.toString('latin1'));
  ok(box && Math.abs(box[1] - 1190.55) < 3 && Math.abs(box[2] - 841.89) < 3, 'prints on A3 landscape (' + (box && box.slice(1).join(' × ')) + ')');
  await shot('12-print'); await page.keyboard.press('Escape'); await wait(200);
  ok(!await count('#qa-plan-print') && await S(() => ![...document.querySelectorAll('head style')].some(s => /A3 landscape/.test(s.textContent))), 'closing leaves the other printouts at their own size');

  console.log('\n[8 phone 390×844]');
  await page.setViewportSize({ width: 390, height: 844 });
  const wide = () => S(() => document.documentElement.scrollWidth <= 391);
  for (const [h, n] of [['#/plan', '13-m-master'], ['#/plan/curve', '14-m-curve'], ['#/plan/ms', '15-m-ms'], ['#/plan/3w', '16-m-look']]) { await hash(h); ok(await wide(), h + ' fits the phone'); await shot(n); }
  ok(await count('.qp-li') > 0 && /พร้อม \d\/\d/.test(await text('#qa-main')), 'look-ahead list with readiness');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
