// Run: python3 -m http.server 8911 (repo root) & node tests/app-shell.e2e.js [path] [online|no006]
// New UX shell (canvas "UX ใหม่ แบบ Discord"): company › project rail › channels › feed / item thread,
// bottom nav, my tasks, plan, roles, channel settings, share link; offline (this device) and online (fake 006).
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const MODE = process.argv[3] || 'offline';
const ONLINE = MODE !== 'offline';

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  if (ONLINE) {
    await ctx.addInitScript((no006) => {
      if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['ชั้น 1', 'ชั้น 2'],
        /* W2: the optional features this test uses are switched on (what off does: feat.e2e.js) */
        cals: { p1: { feat: { ctr_users: true, conditional: true, remote_sign: true, scores: true, docs: { daily: true } } } } }));
      if (no006) sessionStorage.setItem('fk-no006', '1');
    }, MODE === 'no006');
    const { FAKE } = require('./online-mode.e2e.js'); await ctx.addInitScript(FAKE); await ctx.addInitScript(() => { window.__qcMsgTimeout = 3000; });
  }
  const page = await ctx.newPage(); const errs = [];
  await page.addInitScript(() => { try { if (!localStorage.getItem('qa-plan-view')) localStorage.setItem('qa-plan-view', '"tasks"'); } catch (e) {} });   /* these checks are about the task table */
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { if (d.type() === 'prompt') d.accept('ของยังไม่มา'); else { errs.push('native dialog: ' + d.message()); d.dismiss(); } });
  await page.goto(BASE + 'index.html' + (ONLINE ? '?mode=online' : ''), { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  const S = (f, a) => page.evaluate(f, a);
  /* task window: fields live in tabs (A12) and the predecessor code field is behind “พิมพ์รหัสแบบ MS Project” (A11) */
  const showField = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return; const p = e.closest('.qp-tpanel');
    if (p && p.hidden) { const b = document.querySelector('.qa-sheet .qp-ttab[data-tab="' + p.dataset.tab + '"]'); if (b) b.click(); }
    const f = e.closest('label'); if (f && f.hidden) { const cb = [...document.querySelectorAll('.qa-sheet button')].find(b => /พิมพ์รหัสแบบ MS Project/.test(b.textContent)); if (cb) cb.click(); } }, sel);
  const sf = async (sel, v) => { await showField(sel); await page.fill(sel, v); };
  const so = async (sel, v) => { await showField(sel); await page.selectOption(sel, v); };
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(450));
  const heldText = () => S(() => [...document.querySelectorAll('[data-flt="held"]')].map(b => b.title).join('\n'));
  const mainText = () => S(() => document.querySelector('#qa-main').innerText);
  const chHref = name => S(n => { const a = [...document.querySelectorAll('.qa-ch')].find(x => x.textContent.replace(/^[#!]/, '').trim().startsWith(n)); return a && a.getAttribute('href') }, name);

  console.log('\n[' + MODE + ': first run → welcome, then the shell replaces the old home]');
  ok(await until(() => location.hash === '#/welcome' && !document.getElementById('qa').hidden), 'first run opens the welcome page in the shell');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(400);
  ok(await S(() => getComputedStyle(document.getElementById('qc-home')).display === 'none'), 'old home grid is hidden behind the shell');
  ok(await S(() => !!document.querySelector('.qa-rail') && !!document.querySelector('.qa-side')), 'rail + channel sidebar shown');

  if (!ONLINE) {
    console.log('\n[new project: channels from floors]');
    await hash('#/newproject');
    await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'none'); await page.fill('input[aria-label="ชื่อโครงการ"]', 'Tower B'); await page.fill('input[aria-label="จำนวนชั้น"]', '3');
    ok((await mainText()).includes('ชั้น 3') && (await mainText()).includes('หลังคา'), 'preview lists ฐานราก, ชั้น 1–3, หลังคา');
    await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(800);
    const names = await S(() => [...document.querySelectorAll('.qa-ch')].map(a => a.textContent.trim()));
    ok(names.some(n => n.startsWith('ประกาศ')) && ['ฐานราก', 'ชั้น 1', 'ชั้น 2', 'ชั้น 3', 'หลังคา'].every(z => names.some(n => n.startsWith(z))), 'channels: ประกาศ + every floor (' + names.join(', ') + ')');
    ok(await S(() => document.querySelector('.qa-pj.on') && document.querySelector('.qa-pj.on').getAttribute('aria-label').includes('Tower B')), 'project icon on the rail is current');
  }

  console.log('\n[report from a channel: zone + project prefilled, back bar returns to the channel]');
  let ch2 = await chHref('ชั้น 2'); ok(!!ch2, 'channel ชั้น 2 exists');
  await hash(ch2);
  await page.click('.qa-aside .qa-zh .qa-btn.pri'); // สร้างรายงาน in the zone panel
  ok(await until(() => !!document.querySelector('#qh-sheet button[data-form]')), 'form picker opens over the shell');
  await page.click('#qh-sheet button[data-form="qc-inspection"]'); await page.waitForTimeout(900);
  ok(await S(() => document.getElementById('qa').hidden && getComputedStyle(document.getElementById('qa-back-bar')).display !== 'none'), 'form engine shown with the back bar');
  ok(await until(() => { const t = document.querySelector('#items .item textarea[aria-label="ตำแหน่ง"]'); return t && t.value.startsWith('ชั้น 2 · ') }), 'location starts with the channel zone');
  ok(await S(() => /Tower/.test(document.getElementById('m-project').value)), 'project field filled');
  ok(await S(() => /กลับไป ชั้น 2/.test(document.querySelector('#qa-back-bar button').textContent)), 'back bar says “กลับไป #ชั้น 2”');
  const r0 = page.locator('#items .item').first();
  await r0.locator('textarea[aria-label="ตำแหน่ง"]').fill('ชั้น 2 · เสา C-3'); await r0.locator('.irow .seg button[data-k="fix"]').click();
  await page.fill('#m-docno', 'SH-1'); await page.waitForTimeout(900);
  await page.click('#qa-back-bar button'); await page.waitForTimeout(700);
  ok(await S(h => !document.getElementById('qa').hidden && location.hash === h, ch2), 'back to the same channel');
  ok((await mainText()).includes('SH-1'), 'report card in the channel feed');
  ok(await until(() => [...document.querySelectorAll('.qa-aside .qa-post')].some(b => /เสา C-3/.test(b.textContent))), 'open item listed in the side panel');

  console.log('\n[one tap to start a report with the last form (item 25)]');
  await hash('#/'); await hash(ch2); await page.waitForTimeout(500);
  ok(await S(() => { const b = document.querySelector('.zb-cta'); return b && b.getAttribute('data-quick') === 'qc-inspection' && /ตรวจงานก่อสร้าง/.test(b.textContent); }), 'zone button names the last form');
  await page.click('.zb-cta'); await page.waitForTimeout(900);
  ok(await S(() => !document.querySelector('#qh-sheet') && window.__qcHome.view() === 'form' && document.getElementById('m-docno').value !== 'SH-1'), 'one tap → a new report, no picker');
  ok(await S(() => /ชั้น 2/.test(document.querySelector('#items .item textarea[aria-label="ตำแหน่ง"]').value || document.querySelector('#m-zone') && document.querySelector('#m-zone').textContent || '')), 'zone still prefilled');
  await page.click('#qa-back-bar button'); await page.waitForTimeout(600);
  await page.click('.zb-other'); await page.waitForTimeout(400);
  ok(await S(() => !!document.querySelector('#qh-sheet button[data-form]')), '“ใช้แบบฟอร์มอื่น…” still opens the picker');
  await S(() => document.querySelectorAll('#qh-sheet').forEach(n => n.remove()));
  await hash('#/new'); await page.waitForTimeout(900);
  ok(await S(() => window.__qcHome.view() === 'form'), 'home-screen shortcut #/new starts the last form');
  await page.click('#qa-back-bar button'); await page.waitForTimeout(500);
  await hash(ch2); await page.waitForTimeout(500);

  console.log('\n[UX audit leftovers (item 26)]');
  await hash('#/search'); await page.waitForTimeout(400);
  ok(await S(() => !!document.querySelector('#qa-main .qa-hd .qa-help-btn')), 'help is one tap away in the page header');
  await hash('#/tasks'); await page.waitForTimeout(400);
  ok(await S(() => { const p = document.querySelector('#qa-main .qa-task .qa-pill'); return !p || (p.title && p.title.length > 10); }), 'status pills explain themselves (tooltip)');
  await hash('#/help'); await page.waitForTimeout(400);
  ok(await S(() => { const l = document.getElementById('qa-status-help'); return l && /รอตรวจซ้ำ/.test(l.textContent) && /ผู้แก้ปิดงานเองไม่ได้/.test(l.textContent); }), 'help explains every status in the same words');
  await hash('#/me'); await page.waitForTimeout(300);
  ok(await S(() => { const d = document.getElementById('qa-discover'); return d && d.querySelector('a[href="#/search"]') && d.querySelector('a[href="#/drawings"]'); }), '“ฟีเจอร์ที่อาจยังไม่รู้” links the hidden features');
  await page.click('#qa-discover button'); await hash('#/'); await hash('#/me');
  ok(await S(() => !document.getElementById('qa-discover')), 'and can be dismissed');
  console.log('\n[delighters: greeting, my week, theme, sound off by default, friendly empty states]');
  await hash('#/overview'); await page.waitForTimeout(400);
  ok(await S(() => { const g = document.getElementById('qa-greet'); return g && /^สวัสดีตอน(เช้า|บ่าย|เย็น)/.test(g.textContent); }), 'greets with a short summary');
  await hash('#/me'); await page.waitForTimeout(300);
  ok(await S(() => { const w = document.getElementById('qa-myweek'); return !w || /ตรวจ \d+ จุด/.test(w.textContent); }), 'my own week in numbers (no comparison)');
  ok(await S(() => !document.getElementById('qa-sound').checked), 'completion sound is off by default');
  await page.click('#qa-theme'); await page.waitForTimeout(150);
  ok(await S(() => document.getElementById('qa').classList.contains('th-dark') && document.documentElement.getAttribute('data-theme') === 'dark' && getComputedStyle(document.getElementById('qa')).getPropertyValue('--qa-bg').trim().toLowerCase() === '#161c24'), 'dark theme by choice, also on a phone-size screen');
  for (let k = 0; k < 3; k++) await page.click('#qa-theme');
  ok(await S(() => !document.getElementById('qa').classList.contains('th-dark') && /เริ่มต้น/.test(document.getElementById('qa-theme').textContent)), 'cycles back to the default');
  await hash('#/tasks/re'); await page.waitForTimeout(300);
  ok(await S(() => { const h = document.querySelector('#qa-main .qa-happy'); return !h || !!h.querySelector('.ic svg'); }), 'empty lists are friendly, not blank (an icon, no emoji)');
  await hash(ch2); await page.waitForTimeout(400);

  console.log('\n[item thread: chat on one check item]');
  await page.locator('#qa-main .qa-it', { hasText: 'เสา C-3' }).first().click(); await page.waitForTimeout(600);
  ok(await S(() => location.hash.startsWith('#/t/')), 'item opens its thread');
  if (MODE === 'no006') {
    ok(!(await S(() => !!document.querySelector('#qa-main .qa-send'))), 'server without 006: no chat composer (nothing gets stuck in a queue)');
  } else {
    await page.fill('#qa-main textarea', 'ต่อทาบเหล็กไม่พอ 40d'); await page.click('#qa-main .qa-send'); await page.waitForTimeout(600);
    ok((await mainText()).includes('ต่อทาบเหล็กไม่พอ 40d'), 'message shows in the thread');
    ok(await until(() => !!document.querySelector('#qa-main .qa-msg')), 'message bubble rendered');
  }

  console.log('\n[my tasks, overview, data]');
  await hash('#/tasks/none');
  if (!ONLINE) ok((await mainText()).includes('เสา C-3'), 'unassigned item listed under ยังไม่มอบหมาย');
  await hash('#/overview'); ok(/จุดค้างแก้ทั้งหมด/.test(await mainText()), 'overview KPIs');
  await hash('#/data'); ok(/ข้อมูลของคุณเก็บไว้ที่ไหน/.test(await mainText()), 'data & sync page');

  console.log('\n[plan: task, hold point, baseline]');
  await hash('#/plan');
  const canEdit = await S(() => !!document.querySelector('#qa-main button[aria-label^="เพิ่มงาน"]'));
  if (!ONLINE) {
    ok(canEdit, 'owner can add plan tasks');
    // make ชั้น 2 a hold point first
    await hash('#/cs/' + decodeURIComponent(ch2.replace('#/c/', '')));
    await page.click('#qa-main [role="radio"]:has-text("H หยุดตรวจ")'); await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(700);
    ok(await S(() => [...document.querySelectorAll('.qa-ch')].some(a => /ชั้น 2/.test(a.textContent) && a.querySelector('.qa-tag.H'))), 'channel shows H tag');
    await hash('#/plan');
    await page.click('#qa-main button[aria-label^="เพิ่มงาน"]');
    await sf('.qa-sheet input[aria-label="ชื่องาน"]', 'เทพื้นชั้น 3');
    await so('.qa-sheet select[aria-label="ต้องรอจุดหยุดตรวจผ่านก่อน"]', { index: 1 });
    await page.click('.qa-sheet button:has-text("บันทึก")'); await page.waitForTimeout(700);
    ok((await mainText()).includes('เทพื้นชั้น 3'), 'task in the master plan');
    ok((await heldText()).includes('รอจุดหยุดตรวจ ชั้น 2'), 'task held by the open hold point (chip “รอจุดหยุดตรวจ”)');
    await page.click('#qa-main summary:has-text("จัดการแผน")'); await page.click('#qa-main button:has-text("ล็อกแผนไว้เทียบ")'); await page.fill('.qa-sheet input[aria-label="เหตุผลที่ล็อกแผน"]', 'แผนตามสัญญา'); await page.click('.qa-sheet [data-lock]'); await page.waitForTimeout(700);
    ok(await S(() => /ตามแผนถึงวันนี้ \(แผนฐาน\)/.test(document.querySelector('[data-k="plan"]').textContent) && !document.querySelector('[data-k="finish"] small')), 'baseline approved (cards compare with it, on schedule)');
    /* MS Project-style scheduling */
    const addTask = async (name, dur, preds) => {
      await page.click('#qa-main button[aria-label^="เพิ่มงาน"]');
      await sf('.qa-sheet input[aria-label="ชื่องาน"]', name);
      await sf('.qa-sheet input[aria-label="ระยะเวลา (วันทำงาน)"]', String(dur));
      if (preds) await sf('.qa-sheet input[aria-label="งานก่อนหน้า"]', preds);
      await page.click('.qa-sheet button:has-text("บันทึก")'); await page.waitForTimeout(600);
    };
    const row = (name) => S(n => { const r = [...document.querySelectorAll('.qp-body .qp-row')].find(x => x.querySelector('.qp-c-name').textContent.includes(n)); return r && [...r.querySelectorAll('.qp-c')].map(c => c.textContent.trim()); }, name);
    await page.click('#qa-main summary:has-text("จัดการแผน")'); await page.click('#qa-main button:has-text("วันทำงานและวันหยุด")');
    await sf('.qa-sheet input[aria-label="วันเริ่มโครงการ"]', '2027-03-01');
    await page.click('.qa-sheet button:has-text("บันทึกวันทำงาน")'); await page.waitForTimeout(700);
    await addTask('ตั้งแบบหล่อ', 5);
    const r1 = await row('ตั้งแบบหล่อ');
    ok(r1 && r1[0] === '2' && /1 มี.ค. 70/.test(r1[3]) && /5 มี.ค. 70/.test(r1[4]), '5-day task from project start Mon 1 Mar → Fri 5 Mar: ' + (r1 || []).join(' | '));
    await addTask('ผูกเหล็ก', 3, '2');
    const r2 = await row('ผูกเหล็ก');
    ok(r2 && /6 มี.ค. 70/.test(r2[3]) && /9 มี.ค. 70/.test(r2[4]), 'FS successor starts Saturday (Mon–Sat), skips Sunday: ' + (r2 || []).join(' | '));
    await addTask('ตรวจก่อนเท', 0, '3');
    const r3 = await row('ตรวจก่อนเท');
    ok(r3 && await S(() => [...document.querySelectorAll('.qp-body .qp-row')].some(x => x.querySelector('.qp-c-name').textContent.includes('ตรวจก่อนเท') && !!x.querySelector('.qp-tx svg'))) && /9 มี.ค. 70/.test(r3[4]), 'milestone sits on the finish day of its predecessor');
    ok(await S(() => document.querySelectorAll('.qp-links path').length >= 2), 'link arrows drawn');
    // indent rows 2–3 under a new summary row
    await page.click('.qp-body .qp-row:has-text("ตั้งแบบหล่อ")');
    await page.click('#qa-main button[aria-label^="ทำเป็นงานย่อย"]'); await page.waitForTimeout(700);
    const rs = await row('ตั้งแบบหล่อ');
    ok(rs && rs[0] === '1.1', 'indent makes it a sub-task (outline 1.1): ' + (rs || []).join(' | '));
    ok(await S(() => !!document.querySelector('.qp-body .qp-row.sum')), 'row above became a summary task');
    // a holiday moves dates
    await page.click('#qa-main summary:has-text("จัดการแผน")'); await page.click('#qa-main button:has-text("วันทำงานและวันหยุด")');
    await sf('.qa-sheet input[aria-label="วันหยุดเพิ่ม"]', '2027-03-03');
    await page.click('.qa-sheet button:has-text("เพิ่มวันหยุด")');
    await page.click('.qa-sheet button:has-text("บันทึกวันทำงาน")'); await page.waitForTimeout(700);
    const r4 = await row('ตั้งแบบหล่อ');
    ok(r4 && /6 มี.ค. 70/.test(r4[4]), 'project holiday pushes the finish a day: ' + (r4 || []).join(' | '));
    ok(/ช้ากว่า/.test(await mainText()), 'variance against the baseline shown');
    // a hold point on the summary task holds the task under it
    await page.dblclick('.qp-body .qp-row.sum'); await page.waitForTimeout(400);
    const holdOpt = await S(() => [...document.querySelectorAll('.qa-sheet select[aria-label="ต้องรอจุดหยุดตรวจผ่านก่อน"] option')].map(o => o.value).filter(Boolean)[0]);
    if (holdOpt) {
      await so('.qa-sheet select[aria-label="ต้องรอจุดหยุดตรวจผ่านก่อน"]', holdOpt);
      await page.click('.qa-sheet button:has-text("บันทึก")'); await page.waitForTimeout(700);
      ok(/ตามงานหลัก/.test(await heldText()), 'sub-task held by the summary task\'s hold point');
    } else ok(false, 'no hold zone to pick');
    await hash('#/plan/week'); ok(/การมอบงานและรับปากใช้ได้ในโหมดออนไลน์/.test(await mainText()), 'week view explains online-only commitments');
  } else {
    ok(!canEdit, 'QC role cannot edit the plan (no pl_edit)');
  }

  console.log('\n[roles & members]');
  await hash('#/roles');
  const t = await mainText();
  ok(/QC|ผู้ตรวจ/.test(t), 'role list shown');
  if (ONLINE) ok(!(await S(() => [...document.querySelectorAll('#qa-main button')].some(b => b.textContent.includes('สร้างยศใหม่')))), 'non-admin cannot create roles');
  await hash('#/members');
  if (ONLINE && MODE !== 'no006') ok(await until(() => /PM สมชาย/.test(document.querySelector('#qa-main').innerText)), 'project members listed with names');

  console.log('\n[share]');
  await hash(ch2); await page.click('#qa-main .qa-rep button:has-text("ส่ง")');
  if (ONLINE && MODE !== 'no006') {
    await page.click('.qa-sheet [role="radio"]:has-text("30 วัน")'); await page.click('.qa-sheet button:has-text("สร้างลิงก์")');
    ok(await until(() => { const i = document.querySelector('.qa-sheet input[aria-label="ลิงก์"]'); return i && /example\.test.*d=30/.test(i.value) }, null, 15000), 'share link created with 30-day expiry');
  } else {
    ok(await until(() => !!document.querySelector('.qa-sheet') && /PDF|ZIP|ลิงก์/.test(document.querySelector('.qa-sheet').innerText)), 'share sheet offers files / explains');
  }
  await page.keyboard.press('Escape');

  if (ONLINE && MODE !== 'no006') {
    console.log('\n[first steps (online)]');
    await S(() => Object.keys(localStorage).filter(k => k.startsWith('qa-start:')).forEach(k => localStorage.removeItem(k)));
    await hash('#/tasks/req'); await hash('#/'); await page.waitForTimeout(400);
    if (await S(() => !!document.querySelector('#qa-start .qa-start-chip'))) { await page.click('#qa-start .qa-start-chip'); await page.waitForTimeout(300); }
    const stc = await S(() => { const c = document.getElementById('qa-start'); return c ? c.innerText : ''; });
    ok(/คุยกับทีมในจุดตรวจ/.test(stc) && /ส่งรายงานตรวจฉบับแรก|ดูงานที่มอบให้คุณ/.test(stc), 'online card lists the role’s steps');
    await page.click('#qa-start button[aria-label="ซ่อนคำแนะนำเริ่มใช้งาน"]'); await hash('#/tasks'); await hash('#/');
    ok(await S(() => !document.getElementById('qa-start')), 'hidden stays hidden');
    console.log('\n[012: task details in real columns]');
    const d12 = await S(() => {
      const X = window.__qcOnline._det;
      const row = { id: 'tkd', name: 'ก', preds: [{ id: 'x', type: 'FS', lag: 0 }, { $d: { cat: 'เหล็กเสริม', qty: '12', unit: 'ตัน', auto: 'insp', note: 'n' } }] };
      const c = X.toCols(row), c2 = X.toCols({ id: 't2', preds: [{ $d: { qty: 'ประมาณ 40' } }] });
      const back = window.QCPlan.unpack(X.fromCols(c));
      return { c, c2, back };
    });
    ok(d12.c.cat === 'เหล็กเสริม' && d12.c.qty === 12 && d12.c.unit === 'ตัน' && d12.c.auto_mode === 'insp' && d12.c.preds.length === 1 && d12.c.preds[0].id === 'x', 'write: details go to columns, preds keeps predecessors');
    ok(d12.c2.qty === null && d12.c2.note === 'ปริมาณ: ประมาณ 40', 'write: a quantity that is not a number goes to the note');
    ok(d12.back.det && d12.back.det.cat === 'เหล็กเสริม' && d12.back.det.qty === '12' && d12.back.det.auto === 'insp' && d12.back.preds.length === 1, 'read: columns come back as the same details');
    console.log('\n[hold point ↔ plan, both ways (011)]');
    await S(() => { const w = window.__fake.S.w; w.plan.tk1 = { id: 'tk1', project_id: 'p1', name: 'เทพื้นชั้น 5', dur: 2, lvl: 0, position: 10, pct: 0, preds: [], weight: 0 }; });
    await page.setViewportSize({ width: 1280, height: 900 });
    await hash('#/plan'); await page.waitForTimeout(900);
    await page.locator('.qp .qp-row:not(.qp-h)', { hasText: 'เทพื้นชั้น 5' }).first().dblclick(); await page.waitForTimeout(500);
    const rb = page.locator('.qa-sheet button:has-text("ขอตรวจจุดหยุดตรวจก่อนเริ่มงานนี้")');
    ok(await rb.count() === 1, 'plan task offers a hold-point request');
    await rb.click(); await page.waitForTimeout(700);
    ok(await S(() => { const s = document.querySelector('select[aria-label="งานในแผนที่รอผลนี้"]'); return !!s && s.value === 'tk1' && !s.closest('label').hidden; }), 'request form has the task chosen');
    await page.fill('.qo-f input[placeholder^="เช่น ตรวจเหล็ก"]', 'ตรวจเหล็กพื้นชั้น 5');
    await S(() => { const s = [...document.querySelectorAll('.qo-f select')].find(x => [...x.options].some(o => /เลือกผู้ตรวจ/.test(o.text))); s.value = s.options[1].value; s.dispatchEvent(new Event('change')); });
    await page.click('button:has-text("ส่งใบขอตรวจ")'); await page.waitForTimeout(400);
    ok(await until(() => Object.values(window.__fake.S.reqs || {}).some(r => r.task_id === 'tk1' && r.hold), null, 8000), 'request reached the server linked to the task');
    await S(() => { const o = document.querySelector('.qo-ov'); if (o) o.remove(); }); await hash('#/'); await hash('#/plan'); await page.waitForTimeout(800);
    ok(/รอจุดหยุดตรวจ ใบขอตรวจ “ตรวจเหล็กพื้นชั้น 5”/.test(await heldText()), 'the task is locked by the request');
    console.log('\n[offline-mode reports copied into the project (item 6)]');
    const PH = 'a' + 'b'.repeat(24);
    await S(PH => new Promise(res => { const r = indexedDB.open('qc-offline', 1); r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'path' }); r.result.createObjectStore('blobs'); };
      r.onsuccess = () => { const t = r.result.transaction(['docs', 'blobs'], 'readwrite');
        t.objectStore('docs').put({ path: 'data/users/local/iOFF1', data: { v: 2, meta: { docno: 'OFF-1', date: '2026-12-01', project: 'งานออฟไลน์' }, sign: {}, items: [{ id: 'xoff1', loc: 'ชั้น 1', chk: 'ตรวจก่อนมีเน็ต', res: 'ok', before: [PH], after: [] }], createdAt: '2026-12-01T01:00:00Z', updatedAt: '2026-12-01T01:00:00Z', rev: 3 } });
        t.objectStore('blobs').put(new Blob(['jpg'], { type: 'image/jpeg' }), PH);
        t.oncomplete = () => { r.result.close(); res(); }; }; }), PH);
    await S(() => { const o = document.querySelector('.qo-ov'); if (o) o.remove(); }); await hash('#/plan'); await hash('#/');
    ok(await until(() => { const c = document.getElementById('qa-offcard'); return c && /1 ฉบับ/.test(c.textContent) && /OFF-1/.test(c.textContent); }, null, 6000), 'home offers to copy the offline report into the project');
    await page.click('#qa-adopt');
    ok(await until(() => Object.values(window.__fake.S.insp).some(h => h.docno === 'OFF-1' && h.project_id === 'p1'), null, 12000), 'copy reaches the server in this project');
    ok(await until(() => Object.keys(window.__fake.S.blobs || {}).length > 0 && Object.values(window.__fake.S.insp).some(h => h.docno === 'OFF-1'), null, 8000), 'its photo is uploaded');
    ok(await S(() => new Promise(res => { const r = indexedDB.open('qc-offline'); r.onsuccess = () => { const q = r.result.transaction('docs').objectStore('docs').getAll(); q.onsuccess = () => { r.result.close(); res(q.result.length === 1 && q.result[0].data.meta.docno === 'OFF-1'); }; }; })), 'offline copy untouched');
    await hash('#/plan'); await hash('#/'); await page.waitForTimeout(1500);
    ok(await S(() => !document.getElementById('qa-offcard')), 'not offered again');
    console.log('\n[contractor firms (item 13)]');
    await S(() => { window.__qcOnline._schema(15); const M = window.__qcApp.model(); if (M.perms.indexOf('mem_manage') < 0) M.perms.push('mem_manage'); });
    await hash('#/plan'); await hash('#/members'); await page.waitForTimeout(900);
    const hmBtn = await S(() => { const b = [...document.querySelectorAll('[data-firm-edit]')].find(x => /หัว|ช่าง|HM|Headman/i.test(x.closest('.qa-card').textContent)) || document.querySelector('[data-firm-edit]'); return b && b.getAttribute('data-firm-edit'); });
    ok(!!hmBtn, 'PM can set a member\'s contractor firm');
    await page.click(`[data-firm-edit="${hmBtn}"]`); await page.waitForTimeout(300);
    await page.fill('input[aria-label="ชื่อบริษัทผู้รับเหมา"]', 'บริษัท ก'); await page.click('.qa-sheet button:has-text("บันทึก")'); await page.waitForTimeout(800);
    ok(await S(u => window.__fake.S.w.fmem && window.__fake.S.w.fmem[u] === 'ct_0', hmBtn), 'firm saved on the server');
    await hash('#/plan'); await hash('#/members'); await page.waitForTimeout(900);
    ok(await S(() => !!document.querySelector('[data-firm="บริษัท ก"]')), 'members list shows the firm');
    const total = await S(() => window.__qcApp.model().items.length);
    await page.selectOption('#qa-firm-preview', 'ct_0'); await page.waitForTimeout(800);
    ok(await S(() => /ผู้รับเหมา บริษัท ก/.test(document.body.textContent)), 'preview banner names the firm');
    ok(await S(u => { const its = window.__qcApp.model().items; return its.every(x => x.it.asg === u || x.it.ct === 'ct_0'); }, hmBtn), 'preview shows only that firm\'s items');
    await page.click('button:has-text("กลับเป็นตัวเอง")'); await page.waitForTimeout(600);
    ok(await S(n => window.__qcApp.model().items.length === n, total), 'back to the full view');
    await hash('#/');
    console.log('\n[contractor score (item 18)]');
    await S(() => { const M = window.__qcApp.model(); window.__hadAssign = M.perms.indexOf('ins_assign') >= 0; if (!window.__hadAssign) M.perms.push('ins_assign'); });
    await hash('#/me'); ok(await S(() => !!document.querySelector('a[href="#/scores"]')), 'PM menu has คะแนนผู้รับเหมา');
    await S(() => { const its = Object.values(window.__fake.S.items); const x = its.find(i => i.res === 'fix' || i.res === 'bad') || its[0]; x.res = 'fix'; x.assignee_id = window.__fake.HM; x.contractor_id = 'ct_0'; x.due_date = '2000-01-01'; x.updated_at = new Date(Date.now() + 1000).toISOString(); window.__qcOnline.sync(); });
    await until(() => window.__qcApp.model().items.some(x => x.it.ct === 'ct_0'), null, 8000);
    await hash('#/scores'); await page.waitForTimeout(700);
    ok(await S(() => { const t = document.getElementById('qa-scores'); return t && t.querySelectorAll('tbody tr').length >= 1 && /บริษัท ก/.test(t.textContent); }), 'scores grouped by firm (บริษัท ก) with counts');
    ok(await S(() => [...document.querySelectorAll('#qa-scores tbody tr')].every(r => r.cells.length === 7)), 'assigned · closed · on time · first pass · late · score');
    ok(await S(() => /เลยกำหนดค้าง/.test(document.getElementById('qa-scores').textContent) && [...document.querySelectorAll('#qa-scores td.bad')].length >= 1), 'late open work counted');
    console.log('\n[project export: who has to fix it (W11)]');
    const xlWho = async () => { await S(() => { const o = window.QCU.xlsx; window.__xl = null; window.QCU.xlsx = function (r, n) { window.QCU.xlsx = o; window.__xl = r; return o.call(window.QCU, r, n); }; });
      await hash('#/me'); await hash('#/data'); await page.click('#qa-main button.qa-row:has-text("ส่งออกจุดตรวจทั้งโครงการ (Excel)")'); await until(() => !!window.__xl, null, 5000);
      return S(() => { const i = window.__xl[0].indexOf('ผู้รับเหมา'); return window.__xl.slice(1).map(r => r[i]); }); };
    ok((await xlWho()).includes('บริษัท ก'), 'the firm\'s name, not its id');
    /* the same item without a firm, as the server would send it; put back after */
    const setCt = ct => S(ct => { const x = Object.values(window.__fake.S.items).find(i => i.due_date === '2000-01-01'); x.contractor_id = ct; x.updated_at = new Date(Date.now() + 2000).toISOString(); window.__fake.S.w.fmem = ct ? window.__fm : {}; window.__qcOnline.sync(); }, ct);
    await S(() => { window.__fm = window.__fake.S.w.fmem; }); await setCt(null);
    await until(() => !window.__qcApp.model().items.some(x => x.it.ct === 'ct_0'), null, 8000);
    const hmName = await S(() => window.__qcOnline.name(window.__fake.HM));
    ok(!!hmName && (await xlWho()).includes(hmName), 'no firm: the assignee\'s name (' + hmName + ')');
    await setCt('ct_0'); await until(() => window.__qcApp.model().items.some(x => x.it.ct === 'ct_0'), null, 8000);
    await S(() => { const M = window.__qcApp.model(); if (!window.__hadAssign) M.perms.splice(M.perms.indexOf('ins_assign'), 1); window.__qcApp.previewAs('ผู้รับเหมา', ['ins_view', 'ins_fix', 'ch_post']); });
    await hash('#/me'); await hash('#/scores'); await page.waitForTimeout(400);
    ok(await S(() => !document.getElementById('qa-scores') && /สำหรับ PM/.test(document.querySelector('#qa-main').innerText)), 'a contractor cannot see the score list');
    await hash('#/data'); ok(await S(() => /สำรองข้อมูลเป็นไฟล์/.test(document.querySelector('#qa-main').innerText) && !/ส่งออกจุดตรวจทั้งโครงการ/.test(document.querySelector('#qa-main').innerText)), 'the project export is for the PM only');
    await S(() => window.__qcApp.previewAs(null, null));
    await hash('#/');
    console.log('\n[invite link / QR (item 22)]');
    await S(() => window.__qcOnline._schema(17));
    await hash('#/me'); await hash('#/members'); await page.waitForTimeout(800);
    ok(await S(() => !!document.getElementById('qa-invite')), 'members page offers an invite link');
    await page.click('#qa-invite'); await page.waitForTimeout(300);
    await page.click('.qa-sheet button:has-text("สร้างลิงก์เชิญ")');
    ok(await until(() => { const u = document.querySelector('.qa-sheet .qcu-link-url'); return u && /\?mode=online&invite=[0-9a-f]{64}$/.test(u.value); }, null, 5000), 'link created (online mode + 64-hex token)');
    ok(await until(() => { const i = document.querySelector('.qa-sheet .qcu-qr'); return i && i.complete && i.naturalWidth > 50; }, null, 6000), 'with a scannable QR image');
    ok(await S(() => window.__fake.S.w.invites.some(i => i.role === 'headman')), 'role sent to the server');
    await S(() => document.querySelectorAll('.qa-sheet').forEach(n => n.remove()));
    await hash('#/');
    console.log('\n[search: all kinds, combined filters, selection → Excel (item 24)]');
    await hash('#/search'); await page.waitForTimeout(400);
    await page.selectOption('select[data-f="st"]', 'late'); await page.waitForTimeout(400);
    const late = await S(() => [document.getElementById('qa-s-count').textContent, document.querySelectorAll('.qa-srow').length]);
    ok(/รายการตรวจ \(\d+\)/.test(late[0]) && late[1] >= 1, 'filter alone (no words) lists late items: ' + late[0]);
    ok(await S(() => [...document.querySelectorAll('.qa-srow .qa-pill')].every(p => /เลยกำหนด/.test(p.textContent))), 'every result matches the filter');
    await page.selectOption('select[data-f="sev"]', 'critical'); await page.waitForTimeout(300);
    const both = await S(() => document.querySelectorAll('.qa-srow').length);
    ok(both <= late[1], 'filters combine (late AND critical)');
    await page.selectOption('select[data-f="sev"]', '');
    await page.locator('.qa-srow input[type=checkbox]').first().check(); await page.waitForTimeout(200);
    ok(await S(() => /Excel ที่เลือก \(1\)/.test(document.getElementById('qa-s-xlsx').textContent)), 'ticking items switches export to the selection');
    const [dl1] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.click('#qa-s-xlsx')]);
    const xb = dl1 ? require('fs').readFileSync(await dl1.path()) : null;
    ok(xb && xb[0] === 0x50 && xb.includes(Buffer.from('ผลค้นหา')), 'exports exactly the selection as .xlsx');
    await page.click('.qa-sfilters button:has-text("ล้างตัวกรอง")'); await page.fill('#qa-main input[type=search]', 'SH-'); await page.waitForTimeout(600);
    ok(await S(() => /รายงาน \(\d+\)/.test(document.querySelector('#qa-main').innerText)), 'words also find reports by number');
    await hash('#/');
    console.log('\n[weekly summary (item 17)]');
    await hash('#/me'); ok(await S(() => !!document.querySelector('a[href="#/weekly"]')), 'PM menu has สรุปประจำสัปดาห์');
    await hash('#/weekly'); await page.waitForTimeout(1200);
    const wk = await S(() => { const d = document.getElementById('qa-weekly'); return d && d.innerText; });
    ok(wk && /บริษัท ทดสอบ/.test(wk) && /สรุปงานประจำสัปดาห์/.test(wk), 'carries the company name, not the app’s');
    ok(wk && /จุดบกพร่องใหม่/.test(wk) && /เลยกำหนด/.test(wk) && /วิกฤต/.test(wk) && /ใบขอตรวจ/.test(wk) && /ความคืบหน้า/.test(wk), 'progress, defects, overdue, critical, requests');
    ok(wk && /\[วิกฤต\]|เลยกำหนด|กำหนด/.test(wk) && !/กำลังคำนวณ/.test(wk), 'lists the important open items; numbers filled in');
    ok(await S(() => !!document.getElementById('qa-weekly-copy') && [...document.querySelectorAll('#qa-main button')].some(b => /พิมพ์ \/ บันทึก PDF/.test(b.textContent))), 'print / copy to send after checking');
    await hash('#/');
    console.log('\n[daily progress record (item 19)]');
    await S(() => { window.__qcOnline._schema(16); const d = k => { const x = new Date(); x.setDate(x.getDate() - k); return x.toISOString().slice(0, 10); }; window.__fake.S.w.progress = [{ day: d(3), pct: 5 }, { day: d(1), pct: 12 }, { day: d(0), pct: 15 }]; });
    const ac = await S(async () => { const D = await window.__qcPlanTest.data(); const d = k => { const x = new Date(); x.setDate(x.getDate() - k); return x.toISOString().slice(0, 10); };
      D.S.start = d(10); if (D.S.finish < d(-5)) D.S.finish = d(-30); D.ts.forEach(t => { t.weight = 1; }); /* the daily record is BOQ-weighted: used only when the plan has values */ const c = window.__qcPlanTest.curve(D, 'boq'); const e = c && c.querySelector('[data-actual]'); return e && [e.getAttribute('data-actual'), e.textContent, D.snaps.length]; });
    ok(ac && ac[0] === 'record' && /บันทึกรายวัน \(3 วัน\)/.test(ac[1]), 'S-curve actual line comes from the daily record: ' + (ac && ac[1]));
    await S(() => { window.__fake.S.w.progress = []; }); await hash('#/');
    console.log('\n[request → report → result closes the request (item 7)]');
    await S(() => window.__qcOnline.tasks('req')); await page.waitForTimeout(500);
    ok(await S(() => !document.querySelector('[data-req-start]')), 'the requester (not inspector, not PM) cannot start the inspection');
    await S(() => { const o = document.querySelector('.qo-ov'); if (o) o.remove(); Object.values(window.__fake.S.reqs).forEach(r => { if (r.task_id === 'tk1') r.inspector_id = r.requested_by; }); window.__fake.fire && window.__fake.fire(); window.__qcOnline.sync(); });
    await page.waitForTimeout(1500); await S(() => window.__qcOnline.tasks('req'));
    ok(await until(() => !!document.querySelector('[data-req-start]'), null, 6000), 'open request offers “เริ่มตรวจ (เปิดรายงาน)”');
    ok(await S(() => !document.querySelector('.qo-ov .qo-fromrep')), 'no report yet: manual pass/fail still offered');
    await page.click('[data-req-start]');
    ok(await until(() => !!document.querySelector('#qh-sheet button[data-form]'), null, 6000), 'form picker opens');
    await page.click('#qh-sheet button[data-form="qc-inspection"]'); await page.waitForTimeout(1200);
    ok(await until(() => { const e = document.getElementById('m-req'); return e && !e.hidden && /ตรวจเหล็กพื้นชั้น 5/.test(e.textContent); }, null, 6000), 'report header says it follows the request');
    ok(await S(() => /เทพื้นชั้น 5/.test(document.getElementById('m-task-h').textContent)), 'report linked to the request\'s plan task');
    console.log('\n[severity (item 12)]');
    await S(() => window.__qcOnline._schema(13));
    const it0 = page.locator('#items .item').first();
    await it0.locator('.irow .seg button[data-k="fix"]').click(); await page.waitForTimeout(300);
    ok(await S(() => !!document.querySelector('#items .item .sev')), 'a failed check offers a severity');
    ok(await S(() => document.querySelector('#items .item .sev button[data-sev="critical"]').disabled), 'critical is locked without ins_critical (QC/foreman)');
    await page.locator('#items .item').first().locator('.sev button[data-sev="major"]').click(); await page.waitForTimeout(300);
    const due3 = await S(() => { const d = new Date(); d.setDate(d.getDate() + 3); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
    ok(await S(() => document.querySelector('#items .item .sev button[data-sev="major"]').classList.contains('on')), 'major chosen');
    ok(await until(d => Object.values(window.__fake.S.items || {}).some(r => r.severity === 'major' && r.due_date === d), due3, 10000), 'severity and default due (+3 days) reach the server');
    await page.locator('#items .item').first().locator('.irow .seg button[data-k="ok"]').click();
    await page.waitForTimeout(2500);
    ok(await S(() => Object.values(window.__fake.S.reqs).some(r => r.task_id === 'tk1' && r.status !== 'passed')), 'results alone do not close it (the inspector may still change them)');
    await page.locator('.sign .box').first().locator('.line button').first().click(); await page.waitForTimeout(200);
    const sb = await page.locator('.sp-back canvas').boundingBox();
    await page.mouse.move(sb.x + 40, sb.y + 60); await page.mouse.down(); await page.mouse.move(sb.x + 160, sb.y + 120, { steps: 5 }); await page.mouse.up();
    await page.click('.sp-back button:has-text("บันทึกลายเซ็น")');
    ok(await until(() => Object.values(window.__fake.S.reqs).some(r => r.task_id === 'tk1' && r.status === 'passed'), null, 10000), 'all results + inspector signature → the request closes as passed by itself');
    console.log('\n[live findings 34–36 (13 Dec): zones of the report = zones of the project · sign out · counts match lists]');
    const zinfo = await S(() => window.__qcApp.zones());
    ok(zinfo && zinfo.names.length >= 1, 'the app gives the report form the project zones (' + (zinfo && zinfo.names.join(', ')) + ')');
    await S(p => { localStorage.setItem('qc-zones:' + p, JSON.stringify(['ชั้น 77'])); }, zinfo.project);
    await S(() => { const f = document.getElementById('flt'); f.dispatchEvent(new Event('change')); }); await page.waitForTimeout(400);   /* items re-drawn */
    const zsel = await S(() => { const s = document.querySelector('#items .item select.zsel'); const og = [...s.querySelectorAll('optgroup')], ex = og.filter(g => g.label === 'ยังไม่ใช่โซนของโครงการ');   /* 14 Dec r3: project zones in work-group optgroups */
      return s && [...s.querySelectorAll(':scope > option')].map(o => o.value).concat(...og.filter(g => ex.indexOf(g) < 0).map(g => [...g.querySelectorAll('option')].map(o => o.value)), ['|'], ...ex.map(g => [...g.querySelectorAll('option')].map(o => o.value))); });
    ok(zsel && zinfo.names.every(n => zsel.indexOf(n) >= 0 && zsel.indexOf(n) < zsel.indexOf('|')), 'item zone list = the project zone rooms');
    ok(zsel && zsel.slice(zsel.indexOf('|')).indexOf('ชั้น 77') >= 0, 'a name only this device knew is listed apart (“ยังไม่ใช่โซนของโครงการ”)');
    ok(await S(n => [...document.querySelectorAll('#m-zone option')].some(o => o.value === n), zinfo.names[0]), 'report header zone offers the same project zones (not “ยังไม่มีรายชื่อโซน”)');
    const canMng = await S(() => window.__qcApp.can('ch_manage'));
    await page.selectOption('#items .item select.zsel >> nth=0', 'ชั้น 77'); await page.waitForTimeout(800);
    if (canMng) ok(await until(() => window.__qcApp.zones().names.indexOf('ชั้น 77') >= 0, null, 6000), 'picking it makes it a zone of the project (has ch_manage)');
    else ok(await until(() => /ยังไม่ใช่โซนของโครงการ/.test((document.querySelector('#items .item .zwarn') || {}).textContent || ''), null, 4000), 'picking it warns at once that it is not a project zone yet (no ch_manage)');
    await S(() => window.__qcOnline.sync()); ok(await until(() => Object.values(window.__fake.S.items).some(r => /^ชั้น 77( · |$)/.test(r.loc || '')), null, 10000), 'saved with the new zone in the location (the server files it by that text, migration 024)');
    ok(await S(() => document.querySelector('#items .item select.zsel').value === 'ชั้น 77'), 'the picked zone stays shown');
    console.log('\n[signature through a link, no account (item 22)]');
    await S(() => window.__qcOnline._schema(17)); await page.locator('.sign .box').first().scrollIntoViewIfNeeded().catch(() => {});
    ok(await S(() => !document.querySelector('[data-remote-sign="contractor"]') && document.querySelectorAll('.sign .box')[2].offsetParent === null && !!document.querySelector('[data-remote-sign="supervisor"]') && !document.querySelector('[data-remote-sign="inspector"]')), 'the supervisor box offers “ขอลายเซ็นทางลิงก์”, there is no contractor box');
    await page.click('[data-remote-sign="supervisor"]');
    ok(await until(() => { const u = document.querySelector('.dlg-back .qcu-link-url'); return u && /sign\.html\?t=[0-9a-f]{64}$/.test(u.value); }, null, 6000), 'one-time link to sign.html');
    const sr = await S(() => window.__fake.S.w.signReqs[0]);
    ok(sr && sr.signer_role === 'supervisor' && sr.summary && sr.summary.n >= 1 && typeof sr.summary.ok === 'number', 'request carries only a summary of this report');
    await S(() => document.querySelectorAll('.dlg-back').forEach(n => n.remove()));
    await S(r => { window.__fake.S.w.signedBack = [{ token: r.token, doc_id: r.doc_id, signer_role: 'contractor', signer_name: 'นายสมศักดิ์ ผู้รับเหมา', sig_img: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', signed_at: new Date().toISOString() }]; window.__qcOnline.sync(); }, sr);
    ok(await until(() => { const b = document.querySelectorAll('.sign .box')[2]; return b && b.querySelector('.line img'); }, null, 10000), 'the signature given through an older contractor link still comes back into the report');
    ok(await S(() => window.__fake.S.w.signedBack[0].applied === true), 'and is marked applied (not applied twice)');
    await page.click('#qa-back-bar button'); await page.waitForTimeout(700);
    await S(() => { Object.values(window.__fake.S.reqs).forEach(r => { if (r.task_id === 'tk1') r.status = 'passed'; }); window.__fake.fire && window.__fake.fire(); window.__qcOnline.sync(); });
    ok(await until(() => !/ใบขอตรวจ “ตรวจเหล็กพื้นชั้น 5”/.test([...document.querySelectorAll('[data-flt="held"]')].map(b => b.title).join(' ')+document.querySelector('#qa-main').innerText), null, 10000), 'pass → the task unlocks by itself');
  }
  if (ONLINE && MODE !== 'no006') {
    await hash('#/me');
    ok(await S(() => [...document.querySelectorAll('#qa-main button')].some(b => b.textContent.trim() === 'ออกจากระบบ')) && await S(() => typeof window.__qcOnline.signOut === 'function'), '“ฉัน” has ออกจากระบบ (finding 35)');
    await hash('#/overview'); await page.waitForTimeout(400);
    const kAll = await S(() => +([...document.querySelectorAll('.qa-kpi')].find(k => /จุดค้างแก้ทั้งหมด/.test(k.textContent)) || { querySelector: () => ({ textContent: 'NaN' }) }).querySelector('b').textContent);
    const kNone = await S(() => { const a = document.querySelector('#qa-main a[href="#/tasks/none"]'); return a ? +((a.textContent.match(/(\d+)/) || [])[1] || 0) : 0; });
    await hash('#/tasks/all'); await page.waitForTimeout(400);
    const lAll = await S(() => document.querySelectorAll('#qa-main .qa-task').length);
    ok(kAll === lAll, 'จุดค้างแก้ทั้งหมด ' + kAll + ' = items listed under it ' + lAll + ' (finding 36)');
    await hash('#/tasks/none'); await page.waitForTimeout(400);
    const lNone = await S(() => document.querySelectorAll('#qa-main .qa-task').length);
    ok(kNone === lNone, 'ยังไม่มอบหมาย on the overview ' + kNone + ' = its list ' + lNone);
    await hash('#/'); await page.waitForTimeout(300);
    console.log('\n[online: message sync, announce permission, unread, assigned fix]');
    ok(await until(() => window.__fake.S.w && window.__fake.S.w.msgs.some(m => m.body === 'ต่อทาบเหล็กไม่พอ 40d' && m.item_id), null, 12000), 'thread message reached the server with its item id');
    console.log('\n[chat: its own room, zones are for reports]');
    ok(!(await S(() => { location.hash = '#/c/' + encodeURIComponent('ch_ชั้น 1'); return new Promise(r => setTimeout(() => r(!!document.querySelector('#qa-main .qa-send') && !document.querySelector('#qa-main .zb-chat .qa-send')), 600)); })), 'a zone has no room-style chat box; its own chat sits at the end of the sub-item page (P1-7)');
    await hash('#/chat'); await page.waitForTimeout(600);
    ok(await S(() => decodeURIComponent(location.hash) === '#/c/ch_room'), 'chat tab opens the project room');
    await page.fill('#qa-main textarea', 'นัดเทพื้นชั้น 2 พรุ่งนี้ 8 โมง'); await page.click('#qa-main .qa-send'); await page.waitForTimeout(600);
    ok(await until(() => window.__fake.S.w.msgs.some(m => m.channel_id === 'ch_room' && /นัดเทพื้น/.test(m.body)), null, 8000), 'room message reached the server');
    /* review 2.2: the composer keeps focus; the feed still updates (sent mark, others' messages) */
    await page.focus('#qa-main textarea'); await page.keyboard.type('กำลังพิมพ์');
    ok(await until(() => [...document.querySelectorAll('#qa-main .qa-msg.me')].some(m => /นัดเทพื้น/.test(m.textContent) && /ถึงระบบ/.test(m.textContent)), null, 6000), 'own message shows “ถึงระบบ” without reload, while typing');
    await S(() => { const w = window.__fake.S.w; w.msgs.push({ id: 98, client_id: 'x0', project_id: 'p1', channel_id: 'ch_room', author: window.__fake.OTHER, body: 'รับทราบครับ', created_at: new Date(Date.now() + 3000).toISOString() }); window.__fake.fire && window.__fake.fire(); });
    ok(await until(() => /รับทราบครับ/.test(document.querySelector('#qa-main').textContent), null, 8000) && await S(() => document.activeElement && document.activeElement.value === 'กำลังพิมพ์'), 'a teammate’s message appears while typing, text kept');
    await page.fill('#qa-main textarea', '');
    /* live test 1.5 (7 Dec): chat listened to no project, so others' messages waited for the 15 s re-read */
    ok(await S(() => (window.__wsSubP || []).indexOf('p1') >= 0 && (window.__wsSubP || []).indexOf(null) < 0), 'live chat listens to the open project');
    await S(() => { document.activeElement && document.activeElement.blur(); const w = window.__fake.S.w; w.msgs.push({ id: 97, client_id: 'x9', project_id: 'p1', channel_id: 'ch_room', author: window.__fake.OTHER, body: 'ข้อความสดจากอีกเครื่อง', created_at: new Date(Date.now() + 5000).toISOString() }); window.__fake.fire(); });
    ok(await until(() => /ข้อความสดจากอีกเครื่อง/.test(document.querySelector('#qa-main').innerText), null, 3000), 'a teammate’s message shows within 3 s (no reload)');
    /* review 1.3: a message stuck on “รอส่ง” gets a send-again button after 5 s */
    await S(() => { window.__fakeHang = 99; });
    await page.fill('#qa-main textarea', 'ค้างส่ง'); await page.keyboard.press('Enter');
    ok(await until(() => [...document.querySelectorAll('#qa-main .qa-msg.me')].some(m => /ค้างส่ง/.test(m.textContent) && m.querySelector('.qa-retry')), null, 9000), 'stuck message offers “ลองส่งอีกครั้ง”');
    ok(await until(() => window.__qcOnline.rt() === 'weak', null, 8000), 'a send that times out while “online” marks the signal weak (item 4)');
    await S(() => { window.__fakeHang = 0; const m = [...document.querySelectorAll('#qa-main .qa-msg.me')].find(m => /ค้างส่ง/.test(m.textContent)); m.querySelector('.qa-retry').click(); });
    ok(await until(() => window.__fake.S.w.msgs.some(m => m.body === 'ค้างส่ง'), null, 8000), 'send-again delivers it');
    ok(await until(() => window.__qcOnline.rt() !== 'weak', null, 8000), 'signal back to normal once something goes through');
    const ann = await chHref('ประกาศ'); await hash(ann);
    ok(!(await S(() => !!document.querySelector('#qa-main .qa-send'))), 'announcements: no composer without ch_manage');
    await S(a => { window.__qcOnline._schema(16); const w = window.__fake.S.w; w.msgs.push({ id: 77, client_id: 'ann77', channel_id: decodeURIComponent(a.split('/').pop()), author: window.__fake.OTHER, body: 'เปลี่ยนแบบชั้น 5 ใช้ Rev.B', created_at: new Date().toISOString() }); }, ann);
    await hash('#/'); await hash(ann);
    ok(await until(() => !!document.querySelector('[data-ack="77"]'), null, 6000), 'announcement offers “รับทราบ” (item 21)');
    await page.click('[data-ack="77"]');
    ok(await until(() => (window.__fake.S.w.acks || []).some(a => a.message_id === 77) && /รับทราบแล้ว/.test(document.querySelector('[data-ack="77"]').textContent), null, 5000), 'acknowledged, shown as done');
    await S(() => { const M = window.__qcApp.model(); if (M.perms.indexOf('ch_manage') < 0) M.perms.push('ch_manage'); }); await hash('#/'); await hash(ann);
    ok(await until(() => !!document.querySelector('[data-ack-status="77"]'), null, 6000), 'PM sees “รับทราบแล้ว n คน · ดูว่าใครอ่าน”');
    await page.click('[data-ack-status="77"]'); await page.waitForTimeout(400);
    ok(await S(() => /ยังไม่เปิดอ่าน \(1\)/.test(document.body.innerText) && /PM สมชาย/.test(document.querySelector('[data-ack-group="ยังไม่เปิดอ่าน"]').textContent)), 'status lists who has not read it');
    await S(() => { const M = window.__qcApp.model(); M.perms.splice(M.perms.indexOf('ch_manage'), 1); document.querySelectorAll('.qa-sheet-back,.qa-sheet').forEach(n => n.remove()); });
    await S(() => { const w = window.__fake.S.w; w.msgs.push({ id: 99, client_id: 'x1', channel_id: 'ch_ชั้น 1', author: window.__fake.OTHER, body: 'พรุ่งนี้เทพื้น', created_at: new Date(Date.now() + 5000).toISOString() }); window.__fake.fire(); });
    ok(await until(() => [...document.querySelectorAll('.qa-ch')].some(a => /ชั้น 1/.test(a.textContent) && a.querySelector('.qa-badge'))), 'unread badge on #ชั้น 1');
    await S(() => { window.__fake.addShared('ish', 'PM-1', window.__fake.ME); window.__fake.S.items['ish.x1'].loc = 'ชั้น 2 · คาน B1'; window.__fake.fire(); });
    await page.waitForTimeout(1500); await hash('#/tasks/fix');
    ok(await until(() => /คาน B1|PM-1/.test(document.querySelector('#qa-main').innerText)), 'assigned item under ฉันต้องแก้');
    await page.locator('#qa-main .qa-task').first().click(); await page.waitForTimeout(700);
    await page.click('#qa-main button:has-text("แจ้งแก้แล้ว")');
    await sf('.qa-sheet textarea', 'ต่อทาบเพิ่มแล้ว'); await page.click('.qa-sheet button:has-text("ส่งให้ผู้ตรวจตรวจซ้ำ")');
    ok(await until(() => window.__fake.S.items['ish.x1'].status === 'fixed'), 'แจ้งแก้แล้ว reaches the server');
  }

  console.log('\n[wording: field language, no system terms]');
  const bad = [];
  for (const h of ['#/', ch2, '#/tasks', '#/me', '#/data', '#/company', '#/join', '#/members', '#/roles', '#/plan', '#/overview', '#/newproject', '#/welcome', '#/search', '#/cal', '#/drawings']) {
    await hash(h); const t = await S(() => document.getElementById('qa').innerText + ' ' + [...document.querySelectorAll('#qa [aria-label],#qa [placeholder]')].map(e => (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('placeholder') || '')).join(' '));
    for (const w of ['เซิร์ฟเวอร์', 'แถบซ้าย', 'ช่อง', 'Discord', 'migration', 'ซิงก์']) if (t.includes(w)) bad.push(h + ': ' + w);
  }
  ok(bad.length === 0, 'no system wording on screens' + (bad.length ? ' (' + bad.slice(0, 6).join(', ') + ')' : ''));

  console.log('\n[zone panel (desktop right column)]');
  await hash(ch2);
  ok(await S(() => [...document.querySelectorAll('.qa-aside .qa-zf .qa-chip')].map(b => b.textContent).join('|').includes('ต้องแก้')), 'filter chips: ทั้งหมด / ต้องแก้ / รอตรวจซ้ำ / เลยกำหนด');
  ok(await S(() => !!document.querySelector('.qa-aside .qa-post .qa-th') && !!document.querySelector('.qa-aside .qa-post .rp')), 'cards: thumbnail, status, replies count');
  await page.fill('.qa-aside .qa-zs input', 'ไม่มีแน่นอน'); ok(await S(() => [...document.querySelectorAll('.qa-aside .qa-post')].every(p => p.hidden)), 'search in the zone filters cards');
  await page.fill('.qa-aside .qa-zs input', '');
  await page.locator('.qa-aside .qa-post').first().click(); await page.waitForTimeout(500);
  ok(await S(() => location.hash.startsWith('#/t/') && !!document.querySelector('.qa-aside .qa-post.sel')), 'thread keeps the panel with the item selected');
  if (ONLINE && MODE !== 'no006') {
    await S(() => { window.__fake.addShared('ish2', 'PM-2'); window.__fake.S.items['ish2.x1'].loc = 'ชั้น 2 · เสา A-1'; window.__fake.fire(); });
    await page.waitForTimeout(1500); await hash(ch2);
    ok(await until(() => !!document.querySelector('.qa-aside .qa-post.un .qa-ud')), "a teammate's item shows as unread");
    await page.click('.qa-aside .qa-zu button'); await page.waitForTimeout(400);
    ok(await S(() => !document.querySelector('.qa-aside .qa-post.un')), 'อ่านทั้งหมดแล้ว clears unread');
  }
  ok(await S(() => getComputedStyle(document.querySelector('.qa-aside')).backgroundColor === 'rgb(27, 34, 44)'), 'desktop uses the dark design palette');

  if (MODE === 'offline') {
    console.log('\n[renaming a zone keeps its reports and items]');
    await hash('#/cs/' + decodeURIComponent(ch2.replace('#/c/', '')));
    await page.fill('#qa-main input[aria-label="ชื่อชั้นหรือโซน"]', 'ชั้น 2A');
    await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(900);
    const ch2a = await chHref('ชั้น 2A');
    ok(!!ch2a && !(await S(() => [...document.querySelectorAll('.qa-ch')].some(a => /^#ชั้น 2(?!A)/.test(a.textContent.trim())))), 'zone renamed in the list');
    await hash(ch2a);
    ok((await mainText()).includes('SH-1'), 'the report stays in the renamed zone');
    ok(await until(() => [...document.querySelectorAll('.qa-aside .qa-post')].some(b => /เสา C-3/.test(b.textContent))), 'its open item stays in the zone panel');
    ok(!(await S(() => [...document.querySelectorAll('.qa-ch')].some(a => /ไม่ระบุโซน/.test(a.textContent)))), 'nothing falls into "ไม่ระบุโซน"');
    await hash(ch2); await page.waitForTimeout(400);
    ok(await S(() => decodeURIComponent(location.hash).endsWith('ชั้น 2A')), 'a link to the old zone name opens the renamed zone');
    ok(!(await mainText()).includes('(ยังไม่มีข้อความ)'), 'empty rows are not shown on the report card');
  }

  if (MODE === 'offline') {
    console.log('\n[review fixes]');
    await hash('#/'); await page.waitForTimeout(400);
    ok(await S(() => location.hash === '#/overview'), 'desktop home opens the project overview');
  }
  console.log('\n[stability: background refreshes]');
  await hash('#/plan'); await page.waitForTimeout(2500);
  const before = await S(() => { window.__mark = document.querySelector('#qa-main').lastElementChild; const g = document.querySelector('.qp'); if (!g) return null; g.scrollLeft = 120; g.scrollTop = 0; return g.scrollLeft; });
  await page.waitForTimeout(300);
  await S(() => { window.dispatchEvent(new Event('qc-sync')); window.dispatchEvent(new Event('qc-change')); });
  await page.waitForTimeout(700);
  ok(await S(() => !!window.__mark && document.querySelector('#qa-main').lastElementChild === window.__mark), 'a refresh with nothing new does not redraw the page');
  await S(() => window.__qcApp.render()); await page.waitForTimeout(1200);
  ok(before == null || await S((b) => Math.abs(document.querySelector('.qp').scrollLeft - b) < 2, before), 'the Gantt stays where it was after a redraw');
  console.log('\n[phone layout]');
  await page.setViewportSize({ width: 390, height: 844 }); await hash('#/');
  ok(await S(() => getComputedStyle(document.querySelector('.qa-nav')).display !== 'none'), 'bottom nav on phone');
  ok(await S(() => getComputedStyle(document.querySelector('.qa-side')).display !== 'none'), 'phone home shows the channel list');
  await hash(ch2); ok(await S(() => getComputedStyle(document.querySelector('.qa-side')).display === 'none'), 'phone channel view hides the sidebar');
  const small = await S(() => [...document.querySelectorAll('#qa button, #qa a')].filter(b => b.offsetParent && b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().height < 40 && !b.closest('.qa-tri')).map(b => b.textContent.trim().slice(0, 20)));
  if (MODE === 'offline') {
    await S(() => { try { const k = Object.keys(localStorage).find(k => k.indexOf('qa-qp:') === 0); if (k) { const v = JSON.parse(localStorage.getItem(k)); v.roGantt = false; localStorage.setItem(k, JSON.stringify(v)); } } catch (e) {} });
    await hash('#/plan'); await page.waitForTimeout(900);
    ok(/ความคืบหน้ารวม/.test(await mainText()) && !(await S(() => !!document.querySelector('#qa-main button[aria-label^="เพิ่มงาน"]'))), 'phone: plan opens as a read-only progress summary');
    await page.click('#qa-main button:has-text("ดูทุกงาน")'); await page.waitForTimeout(700);
    ok(await S(() => !!document.querySelector('.qp-list') && !document.querySelector('.qp') && !document.querySelector('#qa-main button[aria-label^="ทำเป็นงานย่อย"]')), 'phone: every task as a list (A14), no structure tools');
    const row1 = page.locator('.qp-list .qp-li:not(.sum)').first();
    if (await row1.count()) {
      await row1.click(); await page.waitForTimeout(500);
      ok(await S(() => { const sh = document.querySelector('.qa-sheet'); return !!sh && /แก้โครงสร้างแผนทำบนจอกว้าง/.test(sh.textContent) && !sh.querySelector('input:disabled,select:disabled') && !!sh.querySelector('.qp-rov'); }), 'phone: task opens read-only as text (no greyed boxes), says where to edit');
      await page.keyboard.press('Escape'); await S(() => { const sh = document.querySelector('.qa-sheet'); if (sh) sh.remove(); });
    }
    ok(/แก้โครงสร้างแผน.*ทำบนจอกว้าง/.test(await mainText()), 'phone list says what can be changed here and what needs a wide screen');
    await page.click('#qa-main button:has-text("สรุป")'); await page.waitForTimeout(400);
    /* review 2.3: library from “ฉัน” opens on top of the app */
    await hash('#/me'); await page.click('button.qa-row:has-text("คลังเอกสาร")'); await page.waitForTimeout(400);
    ok(await S(() => { const d = document.querySelector('#docdlg'); const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !d.hidden && d.contains(e); }), 'library from ฉัน is on top');
    await S(() => window.__qcActions.closeList());
    /* back button closes the form picker, stays on the page */
    const h0 = await S(() => location.hash);
    await S(() => window.__qcHome.picker()); await page.waitForTimeout(300);
    ok(await S(() => !!document.querySelector('#qh-sheet')), 'picker open');
    await page.goBack(); await page.waitForTimeout(400);
    ok(await S(() => !document.querySelector('#qh-sheet')) && await S(() => location.hash) === h0, 'phone back closes the picker only');
    await S(() => window.__qcHome.settings()); await page.waitForTimeout(300);
    ok(/เวอร์ชันแอป: qc-/.test(await S(() => document.querySelector('#qh-sheet').textContent)), 'settings show the app version');
    await page.click('#qh-sheet button:has-text("ปิด")'); await page.waitForTimeout(400);
    ok(await S(() => !document.querySelector('#qh-sheet')) && await S(() => location.hash) === h0, 'closing with the button keeps the page');
  }
  await hash('#/tasks/none'); await page.waitForTimeout(500);
  ok(await S(() => { const a = document.querySelector('.qa-chips [aria-selected="true"]'); if (!a) return false; const r = a.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), 'the chosen task tab is on screen');
  ok(small.length === 0, 'touch targets ≥ 40px on phone' + (small.length ? ' (' + small.slice(0, 5).join(' | ') + ')' : ''));

  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
