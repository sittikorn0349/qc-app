// Run: python3 -m http.server 8911 (repo root) & node tests/subitem.e2e.js [path]
// Usability review 14 Dec, P1-7 (one page per sub-item: steps H/W/R with status, requests, open items, reports, chat,
// one primary button by state), P1-8 (one "+ สร้าง" with two groups) and P1-9 (the old status-pill menu moved into the
// app shell). Offline app shell first, then online with the fake server.
const { chromium } = require('playwright');
const { FAKE } = require('./online-mode.e2e.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  let ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  let page = await ctx.newPage(); let errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const chHref = name => S(n => { const a = [...document.querySelectorAll('.qa-ch')].find(x => x.textContent.replace(/^[#!]/, '').trim().startsWith(n)); return a && a.getAttribute('href') }, name);
  const nItems = () => S(() => document.querySelectorAll('#items .item').length);
  async function results(list) { for (let k = 0; k < list.length; k++) { await page.locator('#items .item').nth(k).locator('.irow .seg button[data-k="' + list[k] + '"]').click(); await page.waitForTimeout(100); } }
  async function signInspector() {
    await page.locator('.sign .box').first().locator('.line button').first().click(); await page.waitForTimeout(200);
    const cv = await page.locator('.sp-card canvas').boundingBox();
    await page.mouse.move(cv.x + 30, cv.y + 100); await page.mouse.down(); for (let k = 0; k < 6; k++) await page.mouse.move(cv.x + 40 + k * 30, cv.y + 100 + (k % 2 ? -30 : 30)); await page.mouse.up();
    await page.locator('.sp-card button:has-text("บันทึกลายเซ็น")').click(); await page.waitForTimeout(700);
  }
  const steps = () => S(() => [...document.querySelectorAll('.zb-steps .zb-step')].map(b => b.getAttribute('data-step') + '=' + b.getAttribute('data-st')));
  const cta = () => S(() => { const b = document.querySelector('.zb-ctas .zb-cta'); return b ? { mode: b.getAttribute('data-mode'), t: b.textContent.trim() } : null; });

  await page.goto(BASE + 'index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);
  await hash('#/newproject');
  await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'house');
  await page.fill('input[aria-label="ชื่อโครงการ"]', 'บ้านหน้าเดียว'); await page.fill('input[aria-label="จำนวนชั้น"]', '2');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(2500);

  console.log('\n[P1-8: one “+ สร้าง”, two groups]');
  ok(await S(() => { const f = document.querySelector('.qa-fab'); return f && /สร้าง/.test(f.textContent); }), 'bottom button reads “สร้าง”');
  await S(() => window.__qcHome.picker()); await page.waitForTimeout(400);
  const pk = await S(() => { const sh = document.querySelector('#qh-sheet'), all = [...sh.querySelectorAll('.qh-grp, .qh-lbl, button[data-form], #qh-build')];
    const ix = n => all.indexOf(n); const g = k => sh.querySelector('.qh-grp[data-grp="' + k + '"]');
    return { title: sh.querySelector('h2').textContent, ins: !!g('inspect') && /มีคนตามแก้/.test(g('inspect').textContent), rec: !!g('record') && /เก็บเป็นหลักฐาน/.test(g('record').textContent),
      wfIn: ix(sh.querySelector('[data-form="wf:คอนกรีต"]')) > ix(g('inspect')) && ix(sh.querySelector('[data-form="wf:คอนกรีต"]')) < ix(g('record')),
      genIn: ix(sh.querySelector('[data-form="qc-inspection"]')) < ix(g('record')) && ix(sh.querySelector('[data-form="safety"]')) < ix(g('record')),
      recIn: ix(sh.querySelector('[data-form="daily"]')) > ix(g('record')),
      custom: [...sh.querySelectorAll('.qh-lbl')].some(l => /แบบฟอร์มที่สร้างเอง/.test(l.textContent) && ix(l) > ix(g('record'))) && ix(sh.querySelector('#qh-build')) > ix(g('record')) }; });
  ok(/^สร้าง/.test(pk.title) && pk.ins && pk.rec, 'picker “' + pk.title + '”: ตรวจงาน · มีคนตามแก้ / บันทึก · เก็บเป็นหลักฐาน');
  ok(pk.wfIn && pk.genIn, 'work forms and the general / safety forms are under ตรวจงาน');
  ok(pk.recIn && pk.custom, 'ready-made forms and custom forms (+ builder) are under บันทึก');
  await S(() => document.querySelector('#qh-sheet .qh-card > button.btn:last-child').click()); await page.waitForTimeout(300);

  console.log('\n[P1-7 offline: the sub-item page]');
  const zh = await chHref('เสา-คาน-พื้น ชั้น 1'); await hash(zh); await page.waitForTimeout(800);
  let st = []; await until(() => document.querySelectorAll('.zb-steps .zb-step').length >= 6, null, 6000); st = await steps();
  ok(['เหล็กเสริม|pre', 'คอนกรีต|pre', 'คอนกรีต|during', 'คอนกรีต|post', 'แบบหล่อ / นั่งร้าน|pre'].every(k => st.includes(k + '=todo')), 'steps from the plan tasks of the sub-item: ' + st.join(', '));
  ok(await S(() => { const b = document.querySelector('.zb-step[data-step="เหล็กเสริม|pre"] .zb-pt'); return b && b.textContent === 'H'; }), 'each step shows its point type (rebar = H)');
  let c = await cta(); ok(c && c.mode === 'start' && /^เริ่มตรวจ · งานเหล็กเสริม/.test(c.t), 'primary button: ' + (c && c.t));
  ok(await S(() => !!document.querySelector('.zb-ctas .zb-other')), '“ใช้แบบฟอร์มอื่น…” stays one tap away');
  ok(await S(() => document.querySelector('.zb-reqs').hidden), 'no request list offline');
  await page.click('.zb-ctas .zb-cta'); await page.waitForTimeout(1200);
  ok(await until(() => window.__qcHome.view() === 'form' && (document.querySelector('.top h1') || {}).textContent === 'แบบฟอร์มตรวจงานเหล็กเสริม'), 'one tap → the rebar form');
  ok(await S(() => !document.querySelector('#qh-sheet') && /ตรวจเหล็ก|เหล็ก/.test(document.getElementById('m-task-h').textContent) && document.getElementById('m-zone').value === 'เสา-คาน-พื้น ชั้น 1'), 'no picker; linked to the plan task and the sub-item');
  await page.fill('#m-docno', 'SI-RB'); await results(['fix'].concat(Array((await nItems()) - 1).fill('ok'))); await signInspector();
  await page.click('#qa-back-bar button'); await page.waitForTimeout(900);
  await until(() => document.querySelectorAll('.zb-steps .zb-step').length >= 6);
  st = await steps(); ok(st.includes('เหล็กเสริม|pre=fix'), 'signed with a check to fix → step “รอแก้”');
  ok(await S(() => { const o = document.querySelector('.zb-open'); return o && !o.hidden && /จุดค้าง 1/.test(o.textContent) && o.querySelectorAll('.qa-task').length === 1; }), 'open item listed on the page');
  ok(await S(() => /SI-RB/.test(document.querySelector('#qa-main').innerText)), 'latest reports on the page');
  c = await cta(); ok(c && c.mode === 'start' && /^เริ่มตรวจ · งานคอนกรีต/.test(c.t), 'primary moves on to the next step: ' + (c && c.t));
  ok(await S(() => /รอแก้/.test(document.querySelector('.zb-step[data-step="เหล็กเสริม|pre"]').textContent)), 'step row says รอแก้');
  /* chat of the sub-item */
  ok(await S(() => { const ch = document.querySelector('.zb-chat'); return ch && !!ch.querySelector('textarea') && !!ch.querySelector('.qa-send'); }), 'chat with a composer at the end of the page');
  await page.fill('.zb-chat textarea', 'เทพรุ่งนี้ 8 โมง'); await page.click('.zb-chat .qa-send'); await page.waitForTimeout(800);
  ok(await until(() => /เทพรุ่งนี้ 8 โมง/.test(document.querySelector('.zb-chat .zb-feed').textContent)), 'a message shows in the sub-item chat');
  /* the concrete step opens the concrete form at that stage */
  await page.click('.zb-step[data-step="คอนกรีต|during"]'); await page.waitForTimeout(1200);
  ok(await until(() => (document.querySelector('.top h1') || {}).textContent === 'แบบฟอร์มตรวจงานคอนกรีต' && document.querySelector('#wf-body [data-wfstage="during"]').getAttribute('aria-pressed') === 'true'), 'a step row starts its form at its stage (คอนกรีต · ระหว่างเท)');
  await page.click('#qa-back-bar button'); await page.waitForTimeout(800);
  st = await steps(); ok(st.includes('คอนกรีต|during=doing'), 'unsigned report → “กำลังตรวจ”');

  console.log('\n[phone 390 dark]');
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ colorScheme: 'dark' }); await hash('#/'); await hash(zh); await page.waitForTimeout(900);
  const lay = await S(() => { const small = [...document.querySelectorAll('.zb-sub button, .zb-sub a.qa-btn, .zb-ctas button')].filter(n => n.offsetParent && n.getBoundingClientRect().height < 43.5).map(n => n.className + ':' + n.textContent.slice(0, 20));
    const txt = [...document.querySelectorAll('.zb-step-t b, .zb-step-t span')].filter(n => n.offsetParent && parseFloat(getComputedStyle(n).fontSize) < 13).length;
    return { over: document.documentElement.scrollWidth > window.innerWidth + 1 || [...document.querySelectorAll('.zb-sub')].some(s => s.getBoundingClientRect().right > window.innerWidth + 1), small, txt }; });
  ok(!lay.over, 'fits 390 px');
  ok(lay.small.length === 0, 'targets ≥ 44 px ' + JSON.stringify(lay.small));
  ok(lay.txt === 0, 'step text ≥ 13 px');
  ok(errs.length === 0, 'no page errors offline' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await ctx.close();

  console.log('\n[online: ขอตรวจ (requester) → เริ่มตรวจ (inspector) → ตรวจซ้ำ]');
  ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['เสา-คาน-พื้น ชั้น 1'] }));
    sessionStorage.setItem('fk-schema', '30'); localStorage.setItem('qa-welcomed', '1');
  });
  await ctx.addInitScript(FAKE);
  page = await ctx.newPage(); errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await until(() => window.__qcApp && window.__qcApp.model().channels.some(c => c.name === 'เสา-คาน-พื้น ชั้น 1'), null, 10000);
  await S(() => { const w = window.__fake.S.w; w.my.p1 = ['headman'];
    w.plan.tkR = { id: 'tkR', project_id: 'p1', name: 'ตรวจเหล็กคาน-พื้น', dur: 2, lvl: 0, position: 10, pct: 0, weight: 0, channel_id: 'ch_เสา-คาน-พื้น ชั้น 1', preds: [{ $d: { cat: 'เหล็กเสริม' } }] }; });
  await S(() => window.__qcApp.reload()); await page.waitForTimeout(1200);
  const zo = 'ch_' + 'เสา-คาน-พื้น ชั้น 1';
  await hash('#/c/' + encodeURIComponent(zo)); await page.waitForTimeout(1200);
  ok(await until(() => { const b = document.querySelector('.zb-ctas .zb-cta'); return b && b.getAttribute('data-mode') === 'ask'; }, null, 8000), 'requester (no inspection rights): primary “' + ((await cta()) || {}).t + '”');
  await page.click('.zb-ctas .zb-cta'); await page.waitForTimeout(600);
  const rf = await S(() => { const card = document.querySelector('.qo-card'); const v = l => { const f = [...card.querySelectorAll('label.qo-f')].find(x => x.textContent.indexOf(l) === 0); return f && f.querySelector('input,select').value; };
    return { title: v('งานที่ขอตรวจ'), loc: v('ตำแหน่ง'), cat: v('หมวดงาน'), hold: card.querySelector('.qo-chk input').checked }; });
  ok(rf.title === 'ตรวจงานเหล็กเสริม' && rf.loc === 'เสา-คาน-พื้น ชั้น 1' && rf.cat === 'เหล็กเสริม' && rf.hold, 'request form filled from the step (work, sub-item, category, H) ' + JSON.stringify(rf));
  await page.selectOption('.qo-card label.qo-f:has-text("ผู้ตรวจ") select', { label: 'PM สมชาย (PM)' });
  await page.click('.qo-card button:has-text("ส่งใบขอตรวจ")');
  ok(await until(() => Object.values(window.__fake.S.reqs || {}).some(r => r.title === 'ตรวจงานเหล็กเสริม' && r.cat === 'เหล็กเสริม' && r.hold), null, 8000), 'request reached the server');
  await S(() => document.querySelectorAll('.qo-ov').forEach(o => o.remove()));
  await hash('#/'); await hash('#/c/' + encodeURIComponent(zo)); await page.waitForTimeout(1000);
  ok(await until(() => { const r = document.querySelector('.zb-reqs'); return r && !r.hidden && /ตรวจงานเหล็กเสริม/.test(r.textContent); }), 'request listed on the sub-item page');
  ok((await steps()).includes('เหล็กเสริม|pre=req'), 'step says “ขอตรวจแล้ว”');
  /* now I am the inspector of a request in this sub-item */
  await S(() => { const w = window.__fake.S.w; w.my.p1 = ['qc'];
    window.__fake.addRequest({ id: 'req_me', project_id: 'p1', title: 'ตรวจงานเหล็กเสริม', loc: 'เสา-คาน-พื้น ชั้น 1', cat: 'เหล็กเสริม', hold: true, task_id: 'tkR',
      inspector_id: window.__fake.ME, requested_by: window.__fake.OTHER, scheduled_at: new Date(Date.now() + 3600000).toISOString() }); window.__fake.fire(); window.__qcOnline.sync(); });
  await S(() => window.__qcApp.reload()); await page.waitForTimeout(1500);
  await hash('#/'); await hash('#/c/' + encodeURIComponent(zo)); await page.waitForTimeout(1000);
  ok(await until(() => { const b = document.querySelector('.zb-ctas .zb-cta'); return b && b.getAttribute('data-mode') === 'request'; }, null, 8000), 'inspector: primary “' + ((await cta()) || {}).t + '”');
  await page.click('.zb-ctas .zb-cta');
  ok(await until(() => window.__qcHome.view() === 'form' && (document.querySelector('.top h1') || {}).textContent === 'แบบฟอร์มตรวจงานเหล็กเสริม' && !document.getElementById('m-req').hidden, null, 8000), 'opens the work form linked to the request');
  await page.click('#qa-back-bar button'); await page.waitForTimeout(500);
  /* someone else's report in this sub-item: its fixed item waits for my recheck */
  await S(() => { window.__fake.addShared('ish1', 'PM-9', window.__fake.HM); const it = window.__fake.S.items['ish1.x1']; it.loc = 'เสา-คาน-พื้น ชั้น 1 · คาน B1';
    window.__fake.fixedBy('ish1.x1', 'แก้แล้ว'); window.__fake.fire(); window.__qcOnline.sync(); });
  await page.waitForTimeout(2000); await hash('#/'); await hash('#/c/' + encodeURIComponent(zo)); await page.waitForTimeout(1000);
  ok(await until(() => { const b = document.querySelector('.zb-ctas .zb-cta'); return b && b.getAttribute('data-mode') === 'recheck'; }, null, 10000), 'a fixed item waits → primary “' + ((await cta()) || {}).t + '”');
  await page.click('.zb-ctas .zb-cta'); await page.waitForTimeout(800);
  ok(await S(() => /^#\/t\/ish1\//.test(location.hash) && [...document.querySelectorAll('#qa-main button')].some(b => b.textContent.trim() === 'ตรวจซ้ำ')), 'goes to the item with its “ตรวจซ้ำ” button');

  console.log('\n[P1-9: the old menu lives in the shell; the pill is gone]');
  ok(await S(() => { const p = document.querySelector('.qo-pill'), t = document.querySelector('.qo-tb'); return (!p || getComputedStyle(p).display === 'none') && (!t || getComputedStyle(t).display === 'none'); }), 'status pill and its task button not shown in the app shell');
  await S(() => window.__qcApp.open(Object.keys(window.__fake.S.insp)[0] || 'ish1')); await page.waitForTimeout(1000);
  ok(await S(() => { const p = document.querySelector('.qo-pill'); return !p || getComputedStyle(p).display === 'none'; }), 'not on the form page either');
  await page.click('#qa-back-bar button'); await page.waitForTimeout(500);
  await hash('#/me'); await page.waitForTimeout(500);
  const me = await S(() => document.querySelector('#qa-main').innerText);
  ok(/เชื่อม LINE รับแจ้งเตือน/.test(me) && /แจ้งเตือนกำหนดแก้ในเครื่องนี้/.test(me) && /สลับไปโหมดออฟไลน์/.test(me) && /ออกจากระบบ/.test(me), '“ฉัน”: LINE, due reminders, switch to offline, sign out');
  await page.click('#qa-main .qa-row:has-text("เชื่อม LINE")'); await page.waitForTimeout(600);
  ok(await S(() => /LINE/.test((document.querySelector('.qo-card') || {}).textContent || '')), 'LINE opens the same linking panel');
  await S(() => document.querySelectorAll('.qo-ov').forEach(o => o.remove()));
  await hash('#/data'); await page.waitForTimeout(400);
  ok(await S(() => [...document.querySelectorAll('#qa-main button')].some(b => /ส่งตอนนี้/.test(b.textContent)) && !document.getElementById('qa-relogin')), '“ข้อมูลในเครื่อง”: send now; no re-login while signed in');
  ok(errs.length === 0, 'no page errors online' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
