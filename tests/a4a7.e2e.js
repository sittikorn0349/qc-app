// Run: python3 -m http.server 8911 (repo root) & node tests/a4a7.e2e.js [path] [online]
// Add-ons doc docs/design/worktype-addons-A1-A7.md:
//  A7 "ชั้น" as data of its own: templates set each sub-item's floor, old zones read it from the name, the settings page
//     edits it (a rename keeps it), the side menu "ตามชั้น" lists a floor across work groups (acceptance 16), and
//     A6 "ใช้ข้อมูลจาก…" takes the nearest floor below by that data (not the newest report of any zone).
//  A4 "จัดโครงการเดิมเข้าหมวดงาน": an old project (ฐานราก / ชั้น 1 / ชั้น 2 / หลังคา) gets a group + floor suggested per
//     zone in one sheet; applying keeps the ids (reports stay bound); can be run again for what is left.
// online: the fake server of online-mode.e2e.js at schema 29 (channels.level) — the floor is stored on the channel; at
//     an older schema it is not sent.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const ONLINE = process.argv[3] === 'online';

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (ONLINE) {
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['ฐานราก', 'ชั้น 1', 'ชั้น 2', 'หลังคา'] })); sessionStorage.setItem('fk-schema', '29'); });
    const { FAKE } = require('./online-mode.e2e.js'); await ctx.addInitScript(FAKE);
  }
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const noHScroll = () => S(() => { const d = document.documentElement, m = document.getElementById('qa-main'); return d.scrollWidth <= d.clientWidth + 1 && (!m || m.scrollWidth <= m.clientWidth + 1) && [...document.querySelectorAll('#qa .qa-scroll, .qa-sheet .qa-sb')].every(s => s.scrollWidth <= s.clientWidth + 1); });
  const chans = () => S(() => window.__qcApp.model().channels.filter(c => c.kind === 'zone').map(c => ({ id: c.id, name: c.name, category: c.category, position: c.position, level: c.level, floor: QCU.FLOOR.of(c) })));
  const byName = async n => (await chans()).find(c => c.name === n);
  const menu = () => S(() => [...document.querySelectorAll('.qa-side .qa-grp')].map(g => g.dataset.group + ':' + [...g.querySelectorAll('a.qa-ch')].map(a => a.querySelector('span[title]').getAttribute('title')).join(',')).join('|'));

  await page.goto(BASE + 'index.html' + (ONLINE ? '?mode=online' : ''), { waitUntil: 'networkidle' }); await page.waitForTimeout(ONLINE ? 1500 : 1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);

  /* an old project: zones from before the work-type menu, reports with items in them */
  const d = k => { const x = new Date(); x.setDate(x.getDate() + k); return x.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };
  const PJ = ONLINE ? 'Tower A' : 'บ้านคุณพจน์ (สำเนา)';
  if (ONLINE) {
    await S(() => { window.__fake.S.w.my.p1 = ['pm']; }); await page.waitForTimeout(400);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800); await hash('#/');
  }
  await S(async (a) => {
    const db = await window.claude.use('db'), now = new Date().toISOString();
    const col = a.on ? db.collection('data/users/' + (await (await window.claude.use('user')).id())) : db.collection('data/users/local');
    const it = (id, loc, cat, res) => ({ id, loc, chk: 'ตรวจ ' + id, res, note: '', cat, ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' });
    await col.doc('pj1').set({ v: 2, meta: { project: a.pj, docno: 'PJ-1', date: a.d1 }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [it('f1', 'ฐานราก · F1', 'คอนกรีต', 'ok'), it('s1', 'ชั้น 1 · คาน B1', 'เหล็กเสริม', 'fix'),
        it('w1', 'ชั้น 2 · ผนังห้องนอน', 'งานก่ออิฐ', 'fix'), it('w2', 'ชั้น 2 · ช่องเปิด D5', 'งานก่ออิฐ', 'bad'), it('s2', 'ชั้น 2 · พื้น', 'เหล็กเสริม', 'ok'),
        it('r1', 'หลังคา · แป', 'งานหลังคา', 'ok')] });
  }, { on: ONLINE, pj: PJ, d1: d(-3) });
  await page.waitForTimeout(1000);
  if (!ONLINE) { const pid = await S(n => window.__qcApp.model().projects.find(p => p.name === n).id, PJ); await S(id => window.__qcApp.ws().switchProject(id), pid); await page.waitForTimeout(1200); }
  await hash('#/'); await hash('#/overview');

  console.log('\n[A7: old zones read their floor from the name]');
  const c0 = await chans();
  ok(['ฐานราก:0', 'ชั้น 1:1', 'ชั้น 2:2', 'หลังคา:99'].every(x => c0.some(c => c.name + ':' + c.floor === x)), 'ฐานราก 0 · ชั้น 1 · ชั้น 2 · หลังคา 99 (' + c0.map(c => c.name + ':' + c.floor).join(', ') + ')');

  console.log('\n[A4: the overview offers to sort the old project]');
  ok(await S(() => !!document.querySelector('#qa-main .qa-a4 [data-a4]')), 'overview: “โครงการนี้ยังไม่จัดหมวดงาน · จัดตอนนี้”');
  await hash('#/');
  ok(await S(() => !!document.querySelector('.qa-grp[data-group="ยังไม่จัดหมวด"] [data-a4]')), 'side menu: the “ยังไม่จัดหมวด” group has “จัดเข้าหมวดงาน…”');
  await page.click('.qa-grp[data-group="ยังไม่จัดหมวด"] [data-a4]'); await page.waitForTimeout(700);
  const rows = await S(() => [...document.querySelectorAll('.qa-a4-r')].map(r => ({ z: r.dataset.zone, g: r.querySelector('.qa-a4-g').value, l: (r.querySelector('.qa-a4-l') || {}).value, why: r.querySelector('.qa-a4-n span').textContent, mix: !!r.querySelector('.qa-a4-mix') })));
  ok(rows.map(r => r.z).join() === 'ฐานราก,ชั้น 1,ชั้น 2,หลังคา', 'one sheet, zones by floor (' + rows.map(r => r.z).join(', ') + ')');
  const R = z => rows.find(r => r.z === z) || {};
  ok(R('ฐานราก').g === 'งานโครงสร้าง' && R('ชั้น 1').g === 'งานโครงสร้าง', 'ฐานราก / ชั้น 1 (rebar, concrete) → งานโครงสร้าง');
  ok(R('ชั้น 2').g === 'งานสถาปัตย์' && R('ชั้น 2').mix && /ก่ออิฐ|สถาปัตย์/.test(R('ชั้น 2').why), 'ชั้น 2 (masonry 2, rebar 1) → งานสถาปัตย์, marked as mixed (' + R('ชั้น 2').why + ')');
  ok(R('ฐานราก').l === '0' && R('ชั้น 2').l === '2' && R('หลังคา').l === '99', 'floor suggested per zone (0 / 2 / 99)');
  ok(await S(() => Math.min(...[...document.querySelectorAll('.qa-a4-r select, #qa-a4-go, #qa-a4-all')].map(b => b.getBoundingClientRect().height)) >= 44), 'selects and the button ≥ 44 px');
  await page.selectOption('.qa-a4-r[data-zone="ชั้น 2"] .qa-a4-g', 'งานโครงสร้าง');
  await page.selectOption('.qa-a4-r[data-zone="หลังคา"] .qa-a4-g', 'ยังไม่จัดหมวด');
  ok((await page.textContent('#qa-a4-go')).trim() === 'จัดหมวด 3 ข้อย่อย', 'button counts what will move: ' + (await page.textContent('#qa-a4-go')).trim());
  const idsBefore = (await chans()).map(c => c.name + '=' + c.id).sort().join();
  await page.click('#qa-a4-go'); await page.waitForTimeout(1500);
  ok(!(await S(() => !!document.querySelector('.qa-a4-sheet'))), 'sheet closes after applying');
  const m1 = await menu();
  ok(/^งานโครงสร้าง:ฐานราก,ชั้น 1,ชั้น 2\|ยังไม่จัดหมวด:หลังคา$/.test(m1), 'menu: งานโครงสร้าง ฐานราก › ชั้น 1 › ชั้น 2 (floor order) · หลังคา left (' + m1 + ')');
  ok((await chans()).map(c => c.name + '=' + c.id).sort().join() === idsBefore, 'same zones, same ids');
  const bound = await S(() => window.__qcApp.model().items.filter(x => x.doc.id === 'pj1').map(x => x.it.id + ':' + x.zone).sort().join());
  ok(bound === 'f1:ฐานราก,r1:หลังคา,s1:ชั้น 1,s2:ชั้น 2,w1:ชั้น 2,w2:ชั้น 2', 'every item still in its zone (' + bound + ')');
  ok((await byName('ชั้น 2')).level === 2 && (await byName('ฐานราก')).level === 0, 'the floor is stored on the zone (level ' + (await byName('ชั้น 2')).level + ')');
  if (ONLINE) ok(await S(() => { const c = Object.values(window.__fake.S.w.chs).find(x => x.name === 'ชั้น 2'); return c.level === 2 && c.category === 'งานโครงสร้าง'; }), 'online: the server row has category and level');
  console.log('\n[A4 again: only what is left]');
  await hash('#/overview');
  ok(await S(() => !!document.querySelector('#qa-main .qa-a4')), 'banner still there for หลังคา');
  await page.click('#qa-main .qa-a4 [data-a4]'); await page.waitForTimeout(700);
  ok((await S(() => [...document.querySelectorAll('.qa-a4-r')].map(r => r.dataset.zone).join())) === 'หลังคา', 'second round lists only หลังคา');
  await page.selectOption('#qa-a4-all', 'งานโครงสร้าง'); await page.waitForTimeout(200);
  ok(await S(() => document.querySelector('.qa-a4-r[data-zone="หลังคา"] .qa-a4-g').value === 'งานโครงสร้าง'), '“ตั้งทุกแถวเป็น…” sets every row');
  await page.click('#qa-a4-go'); await page.waitForTimeout(1500); await hash('#/overview');
  ok(!(await S(() => !!document.querySelector('#qa-main .qa-a4'))), 'all sorted: no banner');

  console.log('\n[A7: by-floor menu, unreadable names, settings]');
  await hash('#/');
  /* a sub-item whose name has no floor */
  await page.click('.qa-grp[data-group="งานโครงสร้าง"] [data-add]'); await page.waitForTimeout(300);
  await page.fill('.qa-addsub input', 'งานรั้ว'); await page.click('.qa-addsub button[type=submit]'); await page.waitForTimeout(1500);
  await hash('#/');
  await page.click('.qa-navby button[data-by="floor"]'); await page.waitForTimeout(700);
  const fl = await S(() => [...document.querySelectorAll('.qa-flg')].map(g => g.querySelector('.qa-flg-h span').textContent + ':' + [...g.querySelectorAll('a.qa-ch')].map(a => a.querySelector('span[title]').getAttribute('title') + (a.classList.contains('qa-flg-warn') ? '!' : '')).join(',')));
  ok(fl.join('|') === 'ฐานราก:ฐานราก|ชั้น 1:ชั้น 1|ชั้น 2:ชั้น 2|หลังคา:หลังคา|ทั้งอาคาร:งานรั้ว!', 'ตามชั้น: lower floors first, whole building last; งานรั้ว warned (' + fl.join(' | ') + ')');
  const zr = await byName('งานรั้ว');
  await hash('#/cs/' + encodeURIComponent(zr.id));
  ok(await S(() => /อ่านชั้นจากชื่อนี้ไม่ได้/.test(document.getElementById('qa-cs-lvh').textContent) && document.getElementById('qa-cs-lvh').classList.contains('warn')), 'settings: “อ่านชั้นจากชื่อนี้ไม่ได้” warning');
  ok(await S(() => document.getElementById('qa-cs-level').value === ''), 'floor select starts at ทั้งอาคาร');
  await page.selectOption('#qa-cs-level', '1');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(1200);
  ok((await byName('งานรั้ว')).floor === 1, 'floor set to ชั้น 1 on the settings page');
  /* rename: the floor stays */
  const z2 = await byName('ชั้น 2');
  await hash('#/cs/' + encodeURIComponent(z2.id));
  ok(await S(() => document.getElementById('qa-cs-level').value === '2' && /ชั้นที่อ่านจากชื่อ: ชั้น 2/.test(document.getElementById('qa-cs-lvh').textContent)), 'ชั้น 2: select shows ชั้น 2, “ชั้นที่อ่านจากชื่อ: ชั้น 2”');
  await page.fill('input[aria-label="ชื่อชั้นหรือโซน"]', 'โครงสร้างชั้นบน'); await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(1400);
  ok((await byName('โครงสร้างชั้นบน') || {}).floor === 2, 'renamed to “โครงสร้างชั้นบน” (no floor in the name): still ชั้น 2');
  await hash('#/');
  const fl2 = await S(() => [...document.querySelectorAll('.qa-flg')].map(g => g.querySelector('.qa-flg-h span').textContent + ':' + [...g.querySelectorAll('a.qa-ch')].map(a => a.querySelector('span[title]').getAttribute('title')).join(',')));
  ok(fl2.join('|') === 'ฐานราก:ฐานราก|ชั้น 1:ชั้น 1,งานรั้ว|ชั้น 2:โครงสร้างชั้นบน|หลังคา:หลังคา', 'ตามชั้น after: งานรั้ว under ชั้น 1, the renamed zone under ชั้น 2 (' + fl2.join(' | ') + ')');
  await page.click('.qa-navby button[data-by="zone"]'); await page.waitForTimeout(500);
  await hash('#/cs/' + encodeURIComponent(z2.id));
  await page.fill('input[aria-label="ชื่อชั้นหรือโซน"]', 'ชั้น 2'); await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(1400);

  if (ONLINE) {
    console.log('\n[online: a server before 029 is not sent the floor]');
    const r = await S(async () => { window.__qcOnline._schema(28); const c = window.__qcApp.model().channels.find(x => x.name === 'หลังคา');
      const sent = []; const orig = window.__qcOnlineApi.ws.saveChannel; window.__qcOnlineApi.ws.saveChannel = function (row) { sent.push(JSON.parse(JSON.stringify(row))); return orig.apply(this, arguments); };
      await window.__qcWS.saveChannel({ id: c.id, name: c.name, category: c.category, kind: 'zone', position: c.position, level: 5 });
      window.__qcOnlineApi.ws.saveChannel = orig; window.__qcOnline._schema(29); return sent; });
    ok(r.length === 1 && !('level' in r[0]), 'schema 28: the row goes without level');
    ok(await S(() => Object.values(window.__fake.S.w.chs).find(x => x.name === 'หลังคา').level === 99), 'the stored floor did not change');
  }

  if (!ONLINE) {
    console.log('\n[A6 + A7: "ใช้ข้อมูลจาก" takes the nearest floor below, by the floor data]');
    /* concrete reports: floor 1 (oldest), งานรั้ว (set to floor 1 above; newer), foundation (newest) — and floor 2 to fill */
    await S(async (a) => {
      const db = await window.claude.use('db'), now = new Date().toISOString(), col = db.collection('data/users/local');
      const mk = (id, zone, date, wfx, upd) => col.doc(id).set({ v: 2, meta: { project: a.pj, docno: id, date, zone, wf: 'คอนกรีต', stage: 'pre', wfx }, sign: {}, createdAt: now, updatedAt: upd, rev: 1, items: [] });
      await mk('cn1', 'ชั้น 1', a.d5, { plant: 'แพลนท์ชั้นหนึ่ง', fc: '240' }, '2026-01-01T00:00:00Z');
      await mk('cnr', 'งานรั้ว', a.d2, { plant: 'แพลนท์รั้ว', fc: '210' }, '2026-01-02T00:00:00Z');
      await mk('cn0', 'ฐานราก', a.d1, { plant: 'แพลนท์ฐาน', fc: '280' }, '2026-01-03T00:00:00Z');
      await mk('cn2', 'ชั้น 2', a.d0, {}, '2026-01-04T00:00:00Z');
    }, { pj: PJ, d5: d(-5), d2: d(-2), d1: d(-1), d0: d(0) });
    await page.waitForTimeout(900);
    await S(() => window.__qcApp.open('cn2')); await page.waitForTimeout(1200);
    const lbl = await S(() => { const b = document.getElementById('wf-carry'); return b ? b.textContent : ''; });
    ok(/ใช้ข้อมูลจาก งานรั้ว/.test(lbl), 'floor 2 → “' + lbl + '” (floor 1 by its stored floor; newest of floor 1; not the newer foundation report)');
    await page.click('#wf-carry'); await page.waitForTimeout(500);
    ok(await S(() => document.querySelector('[data-wf="plant"]').value === 'แพลนท์รั้ว'), 'its values filled in');
    /* a sub-item without a floor: the newest report of the form, as before */
    await S(async (a) => { const db = await window.claude.use('db'), now = new Date().toISOString();
      await db.collection('data/users/local').doc('cnw').set({ v: 2, meta: { project: a.pj, docno: 'cnw', date: a.d0, zone: 'ไม่มีชั้น', wf: 'คอนกรีต', stage: 'pre', wfx: {} }, sign: {}, createdAt: now, updatedAt: now, rev: 1, items: [] }); }, { pj: PJ, d0: d(0) });
    await page.waitForTimeout(700); await S(() => window.__qcApp.open('cnw')); await page.waitForTimeout(1200);
    const lbl2 = await S(() => { const b = document.getElementById('wf-carry'); return b ? b.textContent : ''; });
    ok(/ใช้ข้อมูลจาก ชั้น 2/.test(lbl2) || /ใช้ข้อมูลจาก ฐานราก/.test(lbl2), 'no floor: the newest report of the form (' + lbl2 + ')');
    await S(() => { window.__qcHome.go('home'); location.hash = '#/'; }); await page.waitForTimeout(800);

    console.log('\n[A7: templates set the floor]');
    await hash('#/newproject');
    await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'house');
    await page.fill('input[aria-label="ชื่อโครงการ"]', 'บ้านชั้นจากแม่แบบ'); await page.fill('input[aria-label="จำนวนชั้น"]', '2');
    await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(1500);
    await until(() => !localStorage.getItem('qa-newproj-plan'), null, 8000); await page.waitForTimeout(600);
    const meta = await S(() => JSON.parse(localStorage.getItem('qc-loc-chmeta:บ้านชั้นจากแม่แบบ') || '{}'));
    ok(meta['ก่ออิฐ ชั้น 2'] && meta['ก่ออิฐ ชั้น 2'].lv === 2 && meta['ฐานราก'].lv === 0 && meta['มุงหลังคา'].lv === 99 && meta['ฝ้า / พื้น / สี'].lv === null, 'stored per sub-item: ก่ออิฐ ชั้น 2 → 2, ฐานราก → 0, มุงหลังคา → 99, ฝ้า / พื้น / สี → whole building');
    await hash('#/');
    await page.click('.qa-navby button[data-by="floor"]'); await page.waitForTimeout(700);
    const f2 = await S(() => { const g = [...document.querySelectorAll('.qa-flg')].find(x => x.dataset.floor === '2'); return g ? [...g.querySelectorAll('a.qa-ch')].map(a => a.querySelector('span[title]').getAttribute('title')) : []; });
    ok(f2.join() === 'เสา-คาน-พื้น ชั้น 2,ก่ออิฐ ชั้น 2,ฉาบ ชั้น 2,ไฟฟ้า-สุขาภิบาล ชั้น 2', 'acceptance 16 — ตามชั้น · ชั้น 2: ' + f2.join(', '));
    ok(await S(() => [...document.querySelectorAll('.qa-flg')].every(g => g.dataset.floor !== '' || ![...g.querySelectorAll('.qa-flg-warn')].length)), 'template names: nothing to warn about (whole-building sub-items have their floor set)');

    console.log('\n[phone 390 px, dark]');
    await page.setViewportSize({ width: 390, height: 844 }); await hash('#/');
    ok(await noHScroll(), 'by-floor menu: no horizontal scroll at 390 px');
    ok(await S(() => Math.min(...[...document.querySelectorAll('.qa-navby button')].map(b => b.getBoundingClientRect().height)) >= 44), 'three menu choices ≥ 44 px at 390 px');
    await S(() => { localStorage.setItem('qa-theme', '"dark"'); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    const zc = (await chans())[0]; await hash('#/cs/' + encodeURIComponent(zc.id));
    ok(await noHScroll(), 'settings with the floor field: no horizontal scroll');
    ok(await S(() => { const s = getComputedStyle(document.getElementById('qa-cs-level')); return s.backgroundColor !== 'rgb(255, 255, 255)' && parseFloat(s.fontSize) >= 14 && document.getElementById('qa-cs-level').getBoundingClientRect().height >= 44; }), 'dark: floor select dark, ≥ 14 px text, ≥ 44 px');
    await S(() => { localStorage.removeItem('qa-theme'); });
  }

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
