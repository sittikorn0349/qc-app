// Run: python3 -m http.server 8911 (repo root) & node tests/quick.e2e.js [path] [online]
// Usability review 14 Dec, P2:
//  12 quick capture from a photo: a floating camera on the sub-item page → photo → ผ่าน / ต้องแก้ / ไม่ผ่าน + note → into
//     that day's draft report of the sub-item (one per day per sub-item, made when missing); ≤ 4 taps from opening the
//     app to a failed item with its photo; the report in the form is changed in place; checklist / signing later.
//  13 one hand: open-item lists swipe left = assign, right = passed (undo for 5 s); buttons for mouse / keyboard;
//     the actions of a check item stay at the bottom of a phone screen.
// online: the fake server of online-mode.e2e.js (own report → the store; someone else's → the recheck action).
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const ONLINE = process.argv[3] === 'online';
const PHOTO = '/tmp/qc-photo.jpg';

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  /* a phone: touch, coarse pointer (swipe; the buttons are for mouse / keyboard) */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  if (ONLINE) {
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['ก่ออิฐ ชั้น 2', 'ฉาบ ชั้น 2'] })); });
    const { FAKE } = require('./online-mode.e2e.js'); await ctx.addInitScript(FAKE);
  }
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const noHScroll = () => S(() => { const d = document.documentElement; return d.scrollWidth <= d.clientWidth + 1 && [...document.querySelectorAll('.qq-sb, #qa .qa-scroll')].every(s => s.scrollWidth <= s.clientWidth + 1); });
  const today = () => S(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }));
  const quickDocs = (z) => S(z => (window.__qcDocs() || []).filter(d => d.data.meta && d.data.meta.quick && (!z || d.data.meta.zone === z)).map(d => ({ id: d.id, q: d.data.meta.quick, zone: d.data.meta.zone, project: d.data.meta.project, work: d.data.meta.work,
    items: (d.data.items || []).map(i => ({ id: i.id, res: i.res, note: i.note, loc: i.loc, ph: (i.before || []).length, zid: i.zid || '', rres: i.rres || '', asg: i.asg || '' })) })), z);
  /* a touch swipe on an element: pointer events of a finger (dx > 0 = to the right) */
  const swipe = (sel, dx) => S(([sel, dx]) => { const n = document.querySelector(sel); if (!n) return false; const r = n.getBoundingClientRect(), y = r.top + r.height / 2, x0 = r.left + r.width / 2;
    const ev = (t, x) => n.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }));
    ev('pointerdown', x0); for (let k = 1; k <= 8; k++) ev('pointermove', x0 + dx * k / 8); ev('pointerup', x0 + dx); n.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return true; }, [sel, dx]);
  let taps = 0; const tap = async sel => { taps++; await page.tap(sel); };

  await page.goto(BASE + 'index.html' + (ONLINE ? '?mode=online' : ''), { waitUntil: 'networkidle' }); await page.waitForTimeout(ONLINE ? 1500 : 1000);
  await until(() => location.hash === '#/welcome');
  await page.tap('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);
  let PJ = 'Tower A';
  if (ONLINE) {
    await S(() => { window.__fake.S.w.my.p1 = ['pm']; }); await page.waitForTimeout(400);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800);
  } else {
    PJ = 'บ้านบันทึกด่วน';
    await hash('#/newproject');
    await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'house');
    await page.fill('input[aria-label="ชื่อโครงการ"]', PJ); await page.fill('input[aria-label="จำนวนชั้น"]', '2');
    await page.tap('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(1500);
    await until(() => !localStorage.getItem('qa-newproj-plan'), null, 8000); await page.waitForTimeout(600);
  }
  /* "opening the app": the project page of the phone */
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await hash('#/');
  const zid = await S(() => (window.__qcApp.model().channels.find(c => c.name === 'ก่ออิฐ ชั้น 2') || {}).id);

  console.log('\n[P2-12: from opening the app to a failed item with its photo]');
  const zoneRow = '#qa .qa-side a.qa-ch[href="#/c/' + encodeURIComponent(zid) + '"]';
  await S(sel => { const a = document.querySelector(sel); const g = a && a.closest('.qa-grp'); if (g && g.querySelector('[id^="qa-grp-"]').hidden) g.querySelector('.qa-grp-t').click(); }, zoneRow); await page.waitForTimeout(300);
  await tap(zoneRow); await page.waitForTimeout(700);
  ok(await S(() => !!document.querySelector('#qa-main .qq-fab')), 'the sub-item page has the floating camera');
  const fab = await S(() => { const b = document.querySelector('#qa-main .qq-fab').getBoundingClientRect(), m = document.getElementById('qa-main').getBoundingClientRect(), n = document.querySelector('.qa-nav').getBoundingClientRect(); return { w: b.width, h: b.height, inMain: b.right <= m.right + 1 && b.bottom <= m.bottom + 1, aboveNav: b.bottom <= n.top + 1, label: document.querySelector('#qa-main .qq-fab').getAttribute('aria-label') }; });
  ok(fab.w >= 48 && fab.h >= 48 && fab.inMain && fab.aboveNav, 'camera ≥ 48 px, bottom right of the page, above the bottom bar (' + fab.w + '×' + fab.h + ')');
  ok(/ก่ออิฐ ชั้น 2/.test(fab.label), 'its label names the sub-item: ' + fab.label);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), tap('#qa-main .qq-fab')]);
  ok(fc.isMultiple() === false && await S(() => document.querySelector('#qa-main .qq-file').getAttribute('capture') === 'environment'), 'opens the camera (capture = environment)');
  taps++; await fc.setFiles(PHOTO); await page.waitForTimeout(500);   /* the shutter: one tap in the phone's camera */
  ok(await S(() => !!document.querySelector('.qq-sheet') && !!document.querySelector('.qq-sheet img.qq-img')), 'one sheet: the photo, a note, three results');
  const sh = await S(() => ({ btn: [...document.querySelectorAll('.qq-r')].map(b => b.textContent.trim() + ':' + Math.round(b.getBoundingClientRect().height)), note: document.querySelector('.qq-note').getAttribute('placeholder'), fs: parseFloat(getComputedStyle(document.querySelector('.qq-note')).fontSize), help: parseFloat(getComputedStyle(document.querySelector('.qq-help')).fontSize) }));
  ok(sh.btn.join() === 'ผ่าน:60,ต้องแก้:60,ไม่ผ่าน:60', 'ผ่าน / ต้องแก้ / ไม่ผ่าน, 60 px each (' + sh.btn.join(', ') + ')');
  ok(/ไมค์/.test(sh.note) && sh.fs >= 16 && sh.help >= 13, 'note says the keyboard microphone types speech; text ≥ 16 / 13 px');
  ok(await noHScroll(), 'no horizontal scroll at 390 px');
  await tap('.qq-r[data-res="bad"]'); await page.waitForTimeout(1500);
  ok(taps <= 4, 'taps from the project page: ' + taps + ' (sub-item, camera, shutter, ไม่ผ่าน)');
  const day = await today();
  let q = await quickDocs('ก่ออิฐ ชั้น 2');
  ok(q.length === 1 && q[0].q === day && q[0].project === PJ && q[0].items.length === 1, 'a draft report of today for the sub-item (' + JSON.stringify(q.map(x => [x.q, x.project, x.items.length])) + ')');
  ok(q[0] && q[0].items[0].res === 'bad' && q[0].items[0].ph === 1 && /^ก่ออิฐ ชั้น 2/.test(q[0].items[0].loc), 'item: ไม่ผ่าน, its photo, located in the sub-item');
  ok(await S(([d, z]) => window.__qcApp.model().items.some(x => x.doc.id === d && x.ch === z), [q[0] && q[0].id, zid]), 'the item belongs to the sub-item (its zone in the app)');
  ok(await S(() => /รายงานร่างวันนี้/.test((document.querySelector('.qc-snack') || {}).textContent || '') && !!document.querySelector('.qc-snack button')), 'snackbar: saved into today\'s draft · “เปิดรายงาน”');
  ok(await S(() => !document.querySelector('.qq-sheet')), 'sheet closed');

  console.log('\n[the same day and sub-item: the same report; another sub-item: its own]');
  const cap = async (res, note) => { const [f] = await Promise.all([page.waitForEvent('filechooser'), page.tap('#qa-main .qq-fab')]); await f.setFiles(PHOTO); await page.waitForTimeout(400); if (note) await page.fill('.qq-note', note); await page.tap('.qq-r[data-res="' + res + '"]'); await page.waitForTimeout(1500); };
  await cap('fix', 'ปูนก่อไม่เต็มแนว');
  q = await quickDocs('ก่ออิฐ ชั้น 2');
  ok(q.length === 1 && q[0].items.length === 2 && q[0].items[1].res === 'fix' && q[0].items[1].note === 'ปูนก่อไม่เต็มแนว', 'second capture → same report, 2 items, note kept');
  const z2 = await S(() => (window.__qcApp.model().channels.find(c => c.name === 'ฉาบ ชั้น 2') || {}).id);
  await hash('#/c/' + encodeURIComponent(z2)); await cap('ok');
  ok((await quickDocs('ฉาบ ชั้น 2')).length === 1 && (await quickDocs()).length === 2, 'another sub-item → its own draft report');
  ok(await S(() => window.__qcApp.model().items.some(x => x.zone === 'ก่ออิฐ ชั้น 2' && x.it.res === 'bad' && x.st.open)), 'the failed item is an open item of the sub-item');
  /* the report open in the form is changed in place: open it, come back, capture again */
  const qid = q[0].id;
  await hash('#/c/' + encodeURIComponent(zid));
  await S(() => document.querySelector('.qc-snack') && document.querySelector('.qc-snack').remove());
  await S(id => window.__qcApp.open(id), qid); await page.waitForTimeout(1200);
  ok(await S(id => window.__qcForm.cur() === id, qid), '“เปิดรายงาน” path: the draft opens in the form (checklist, signing later)');
  await S(() => { window.__qcHome.go('home'); }); await page.waitForTimeout(600); await hash('#/c/' + encodeURIComponent(zid));
  await cap('bad', 'รอยร้าว');
  ok(await S(id => window.__qcForm.cur() === id && document.querySelectorAll('#items .item').length === 3, qid), 'report open in the form: the item is added there (3 rows), nothing lost');
  q = await quickDocs('ก่ออิฐ ชั้น 2');
  ok(q.length === 1 && q[0].items.length === 3, 'saved: still one report, 3 items');

  console.log('\n[dark]');
  await S(() => { localStorage.setItem('qa-theme', '"dark"'); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await hash('#/c/' + encodeURIComponent(zid));
  const [f3] = await Promise.all([page.waitForEvent('filechooser'), page.tap('#qa-main .qq-fab')]); await f3.setFiles(PHOTO); await page.waitForTimeout(400);
  ok(await S(() => { const b = getComputedStyle(document.querySelector('.qq-sb')).backgroundColor; const t = getComputedStyle(document.querySelector('.qq-sb')).color; return b !== 'rgb(247, 248, 250)' && t !== 'rgb(11, 18, 32)'; }), 'dark: the sheet is dark');
  await page.tap('.qq-sheet .qq-btn:not(:first-child)'); await page.waitForTimeout(300);   /* ยกเลิก */
  ok(await S(() => !document.querySelector('.qq-sheet')) && (await quickDocs('ก่ออิฐ ชั้น 2'))[0].items.length === 3, 'ยกเลิก: nothing saved');
  await S(() => { localStorage.removeItem('qa-theme'); });

  console.log('\n[P2-13: swipe in the open-item list (phone)]');
  /* own report: unassigned open items are mine to assign; passing them = recheck ok in my report */
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await hash('#/tasks/none');
  const cards = await S(() => [...document.querySelectorAll('#qa-main .qs-item')].map(n => n.dataset.item));
  ok(cards.length >= 3, 'unassigned list: ' + cards.length + ' swipeable cards');
  ok(await S(() => !!document.querySelector('#qa-main .qs-hint') && getComputedStyle(document.querySelector('#qa-main .qs-hint')).display !== 'none'), 'phone: the hint “ปัดซ้าย = มอบหมาย · ปัดขวา = ผ่าน”');
  ok(await S(() => getComputedStyle(document.querySelector('#qa-main .qs-acts')).display === 'none'), 'phone: the buttons give way to the swipe');
  const target = cards[0], sel = '#qa-main .qs-item[data-item="' + target + '"] .qs-card';
  const [tDoc, tItem] = target.split('/');
  const rresOf = () => S(([d, i]) => { const x = (window.__qcDocs() || []).find(y => y.id === d); const it = x && x.data.items.find(y => y.id === i); return it ? (it.rres || '') : null; }, [tDoc, tItem]);
  /* a short drag is not a swipe */
  await swipe(sel, 30); await page.waitForTimeout(300);
  ok(await S(s => !document.querySelector(s).closest('.qs-item').classList.contains('qs-gone') && location.hash === '#/tasks/none', sel), 'a short drag does nothing (and is not a tap)');
  await swipe(sel, 260); await page.waitForTimeout(300);
  ok(await S(s => document.querySelector(s).closest('.qs-item').classList.contains('qs-gone'), sel), 'swipe right: the item leaves the list at once');
  ok(await S(() => /ตรวจซ้ำผ่าน/.test(document.querySelector('.qc-snack').textContent) && document.querySelector('.qc-snack button').textContent === 'เลิกทำ'), 'snackbar “ตรวจซ้ำผ่าน · ปิดงาน …” with เลิกทำ');
  ok(await S(() => document.querySelector('.qc-snack button').getBoundingClientRect().height >= 44), 'เลิกทำ ≥ 44 px');
  await page.tap('.qc-snack button'); await page.waitForTimeout(5600);
  ok(await S(s => !document.querySelector(s).closest('.qs-item').classList.contains('qs-gone'), sel) && await rresOf() === '', 'เลิกทำ: back in the list, nothing saved after 5 s');
  await swipe(sel, 260); await page.waitForTimeout(5800);
  ok(await rresOf() === 'ok', 'after 5 s: recheck “ผ่าน” saved in the report');
  await hash('#/tasks/all');
  ok(await S(t => !document.querySelector('#qa-main .qs-item[data-item="' + t + '"]'), target), 'closed: no longer an open item');
  /* swipe left */
  const t2 = await S(() => (document.querySelector('#qa-main .qs-item') || {}).dataset.item);
  await swipe('#qa-main .qs-item[data-item="' + t2 + '"] .qs-card', -260); await page.waitForTimeout(900);
  if (ONLINE) {
    ok(await S(() => !!document.querySelector('.qa-sheet select[aria-label="มอบหมายให้"]')), 'swipe left (own report, online): the assign sheet');
    await page.waitForTimeout(400);
    await page.selectOption('.qa-sheet select[aria-label="มอบหมายให้"]', await S(() => window.__fake.HM));
    await page.tap('.qa-sheet .qa-btn.pri.big'); await page.waitForTimeout(1500);
    ok(await S(([d, i]) => { const x = (window.__qcDocs() || []).find(y => y.id === d); const it = x && x.data.items.find(y => y.id === i); return it && it.asg === window.__fake.HM; }, t2.split('/')), 'assigned: saved in my report');
  } else {
    ok(await S(() => document.body.classList.contains('qc-home-on') === false), 'swipe left (offline, no team list): the report opens at the item to assign there');
    await S(() => { window.__qcHome.go('home'); }); await page.waitForTimeout(500);
  }
  if (ONLINE) {
    console.log('\n[online: someone else\'s report waiting for my recheck]');
    await S(() => { window.__fake.addShared('ish9', 'PM-9', window.__fake.HM); window.__fake.S.items['ish9.x1'].loc = 'ก่ออิฐ ชั้น 2 · ผนัง'; window.__fake.fixedBy('ish9.x1', 'แก้แล้ว'); window.__fake.fire(); });
    await page.waitForTimeout(2500); await hash('#/tasks/all');
    const re = '#qa-main .qs-item[data-item="ish9/x1"] .qs-card';
    ok(await until(s => !!document.querySelector(s), re, 6000), 'the fixed item (รอตรวจซ้ำ) is in the open list, swipeable');
    await swipe(re, 260); await page.waitForTimeout(5800);
    ok(await S(() => window.__fake.S.calls.indexOf('recheck') >= 0 && window.__fake.S.items['ish9.x1'].rres === 'ok'), 'swipe right → the recheck action (ผ่าน) on the server');
  }

  console.log('\n[P2-13: desktop — the same actions as buttons]');
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  if (ONLINE) { await ctx2.addInitScript(() => { if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['ก่ออิฐ ชั้น 2'] })); }); const { FAKE } = require('./online-mode.e2e.js'); await ctx2.addInitScript(FAKE); }
  const p2 = await ctx2.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.goto(BASE + 'index.html' + (ONLINE ? '?mode=online' : ''), { waitUntil: 'networkidle' }); await p2.waitForTimeout(ONLINE ? 1800 : 1000);
  await p2.evaluate(() => { localStorage.setItem('qa-welcomed', '1'); });
  await p2.evaluate(async (a) => { const db = await window.claude.use('db'), now = new Date().toISOString();
    const col = a.on ? db.collection('data/users/' + (await (await window.claude.use('user')).id())) : db.collection('data/users/local');
    await col.doc('dk1').set({ v: 2, meta: { project: a.pj, docno: 'DK-1', date: a.day }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [{ id: 'k1', loc: 'โถง', chk: 'ตรวจโต๊ะ', res: 'fix', note: '', cat: '', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }] }); }, { on: ONLINE, pj: ONLINE ? 'Tower A' : 'โต๊ะทำงาน', day });
  await p2.waitForTimeout(1200);
  if (!ONLINE) { const pid = await p2.evaluate(() => (window.__qcApp.model().projects.find(p => p.name === 'โต๊ะทำงาน') || {}).id); await p2.evaluate(id => window.__qcApp.ws().switchProject(id), pid); await p2.waitForTimeout(1000); }
  await p2.evaluate(() => { location.hash = '#/tasks/all'; }); await p2.waitForTimeout(900);
  const dk = '#qa-main .qs-item[data-item="dk1/k1"]';
  ok(await p2.evaluate(s => { const a = document.querySelector(s + ' .qs-acts'); return !!a && getComputedStyle(a).display !== 'none' && !!a.querySelector('[data-act="assign"]') && !!a.querySelector('[data-act="pass"]'); }, dk), 'desktop: “มอบหมาย” and “ผ่าน (ปิดงาน)” buttons on the card');
  ok(await p2.evaluate(() => { const h = document.querySelector('#qa-main .qs-hint'); return !h || getComputedStyle(h).display === 'none'; }), 'desktop: no swipe hint');
  ok(await p2.evaluate(s => Math.min(...[...document.querySelectorAll(s + ' .qs-acts button')].map(b => b.getBoundingClientRect().height)) >= 44, dk), 'buttons ≥ 44 px');
  await p2.evaluate(s => document.querySelector(s + ' [data-act="pass"]').click(), dk); await p2.waitForTimeout(400);
  ok(await p2.evaluate(s => document.querySelector(s).classList.contains('qs-gone') && /เลิกทำ/.test(document.querySelector('.qc-snack').textContent), dk), 'button “ผ่าน”: same as the swipe (gone, undo offered)');
  await p2.waitForTimeout(5600);
  ok(await p2.evaluate(() => { const x = (window.__qcDocs() || []).find(y => y.id === 'dk1'); return x && x.data.items[0].rres === 'ok'; }), 'saved after 5 s');
  await ctx2.close();

  console.log('\n[P2-13: a check item\'s actions stay at the bottom of the phone screen]');
  await page.setViewportSize({ width: 390, height: 844 });
  const anyItem = await S(() => { const x = window.__qcApp.model().items.find(y => y.st.open); return x ? '#/t/' + encodeURIComponent(x.doc.id) + '/' + encodeURIComponent(x.it.id) : ''; });
  await hash(anyItem);
  ok(await S(() => { const a = document.querySelector('#qa .qa-feed > .qa-actions'); return a && getComputedStyle(a).position === 'sticky' && getComputedStyle(a).bottom === '0px'; }), 'item page: actions sticky at the bottom');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
