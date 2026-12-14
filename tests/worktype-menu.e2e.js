// Run: python3 -m http.server 8911 (repo root) & node tests/worktype-menu.e2e.js [path]
// Work-type menu (design doc docs/design/worktype-menu-system-design-r3.md items 1–5, acceptance 8.1–8.6 and 8.9):
// templates บ้านพักอาศัย / อาคาร build work groups + sub-items per floor and a 3-level plan with cross holds, the
// links of 3.4 and the prop-removal wait; the side menu groups sub-items by work group (+ per group, fold, counts);
// sub-items move between groups and keep their reports and plan tasks; report zone pickers are grouped; old projects,
// old plans and old reports (งานก่ออิฐ / ฉาบ) keep working; masonry and plastering are separate checklists.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const ONLINE = process.argv[3] === 'online';   // online (fake server of online-mode.e2e.js): the template's pending job makes the sub-items

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (ONLINE) {
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['ชั้น 1', 'ชั้น 2'] })); });
    const { FAKE } = require('./online-mode.e2e.js'); await ctx.addInitScript(FAKE);
  }
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const S = (f, a) => page.evaluate(f, a);
  const hash = h => S(x => { location.hash = x }, h).then(() => page.waitForTimeout(600));
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }
  const noHScroll = () => S(() => { const m = document.querySelector('.qa-side .qa-scroll'), q = document.getElementById('qa-main'); return (!m || m.scrollWidth <= m.clientWidth + 1) && (!q || q.scrollWidth <= q.clientWidth + 1); });
  /* index.html's checklists, read from the page source the way the database test reads the file */
  const html = await (await fetch(BASE + 'index.html')).text();
  const grab = (src, start) => { const i = src.indexOf(start), s0 = src.indexOf('{', i); let d = 0, j = s0; for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return Function('return ' + src.slice(s0, j + 1))(); };
  const TPL = grab(html, 'var TPL={'), SPEC = grab(html, 'var ITP_SPEC={');

  async function newProject(name, tpl, floors, lag) {
    await hash('#/'); await hash('#/newproject');
    await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', tpl);
    await page.fill('input[aria-label="ชื่อโครงการ"]', name); await page.fill('input[aria-label="จำนวนชั้น"]', String(floors));
    if (lag != null) await page.fill('#qa-np-lag', String(lag));
    await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(1500);
    await until(() => !localStorage.getItem('qa-newproj-plan'), null, 8000); await page.waitForTimeout(600);
  }
  const menu = () => S(() => [...document.querySelectorAll('.qa-side .qa-grp')].map(g => ({ g: g.dataset.group, n: [...g.querySelectorAll('a.qa-ch')].map(a => a.querySelector('span[title]').textContent), c: g.querySelector('.qa-grp-c').textContent, open: g.querySelector('.qa-grp-t').getAttribute('aria-expanded') })));
  const plan = () => S(() => window.__qcApp.ws().plan());
  const chans = () => S(() => window.__qcApp.model().channels.filter(c => c.kind === 'zone').map(c => ({ id: c.id, name: c.name, category: c.category, position: c.position, hold: c.hold })));

  await page.goto(BASE + 'index.html' + (ONLINE ? '?mode=online' : ''), { waitUntil: 'networkidle' }); await page.waitForTimeout(ONLINE ? 1500 : 1000);
  await until(() => location.hash === '#/welcome');
  await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(300);

  if (ONLINE) {
    console.log('\n[online: a new house project gets its sub-items, work groups and plan once it opens (3.5)]');
    /* the new-project page is for org admins; the fake user is staff, so the page's own steps are done here:
       create the project, leave the pending job, open the project */
    const pid = await S(() => window.__qcWS.createProject('บ้านออนไลน์', '').then(r => { window.__fake.S.w.my[r.id] = ['pm'];
      localStorage.setItem('qa-newproj-plan', JSON.stringify({ id: r.id, tpl: 'house', opts: { floors: 2, base: true, roof: true, lag: 7 } })); return r.id; }));
    await page.waitForTimeout(400);   /* the fake server keeps its state every 100 ms; opening a project may reload the page */
    await S(id => window.__qcWS.switchProject(id), pid); await page.waitForTimeout(1500); await hash('#/');
    ok(await until(() => !localStorage.getItem('qa-newproj-plan'), null, 10000), 'pending job finished');
    await hash('#/overview'); await hash('#/');
    const mo = await menu();
    ok(mo.map(g => g.g + ':' + g.n.length).join('|') === 'งานโครงสร้าง:4|งานสถาปัตย์:7|งานระบบ:2', 'menu ' + mo.map(g => g.g + ' ' + g.n.length).join(' · '));
    const Po = await plan(), Co = await chans();
    ok(Po.filter(t => t.lvl === 1).length === 13 && Po.filter(t => t.lvl === 1).every(t => t.channel_id && (Co.find(c => c.id === t.channel_id) || {}).name === t.name), 'plan: 13 sub-item rows bound to the server\'s channel ids');
    ok(Co.every(c => c.category !== 'โซนงาน') && Co.map(c => c.position).join() === Co.map((c, i) => i).join(), 'categories and positions stored on the channels');
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
    console.log(`\n${pass} passed, ${fail} failed`);
    await browser.close();
    process.exit(fail ? 1 : 0);
  }

  console.log('\n[masonry and plastering are two checklist categories (3.1.1)]');
  const W = await S(() => { const W = QCU.WORK; const sel = document.createElement('select'); W.options(sel); const old = document.createElement('select'); W.options(old, ['งานก่ออิฐ / ฉาบ']);
    return { a1: W.code('งานก่ออิฐ'), a2: W.code('งานฉาบ'), n1: W.norm('ก่ออิฐ'), n2: W.norm('ฉาบ'), n3: W.norm('ฉาบปูน'), keep: W.norm('งานก่ออิฐ / ฉาบ'), inCats: W.cats.indexOf('งานก่ออิฐ / ฉาบ'),
      offered: [...sel.options].some(o => o.value === 'งานก่ออิฐ / ฉาบ'), oldShown: [...old.options].some(o => o.value === 'งานก่ออิฐ / ฉาบ'), grp: W.group('งานก่ออิฐ / ฉาบ') }; });
  ok(W.a1 === 'A1' && W.a2 === 'A2', 'งานก่ออิฐ = A1, งานฉาบ = A2');
  ok(W.n1 === 'งานก่ออิฐ' && W.n2 === 'งานฉาบ' && W.n3 === 'งานฉาบ', 'typed ก่ออิฐ / ฉาบ / ฉาบปูน map onto the new categories');
  ok(W.keep === 'งานก่ออิฐ / ฉาบ' && W.inCats < 0 && !W.offered && W.oldShown && W.grp === 'งานสถาปัตย์', 'the combined name stays valid for old reports, is not offered for new items, still shows on an old item');
  ok(TPL['งานก่ออิฐ'].length === 7 && TPL['งานฉาบ'].length === 6 && !TPL['งานก่ออิฐ / ฉาบ'], 'checklists: งานก่ออิฐ 7 checks, งานฉาบ 6 checks');
  ok(SPEC['ตำแหน่งและขนาดช่องเปิดประตู-หน้าต่างตรงตามแบบ'].u === 'มม.' && SPEC['ระยะดิ่งและความเรียบของผนัง'].u === 'มม.' && TPL['งานก่ออิฐ'].indexOf('ตำแหน่งและขนาดช่องเปิดประตู-หน้าต่างตรงตามแบบ') >= 0 && TPL['งานฉาบ'].indexOf('ระยะดิ่งและความเรียบของผนัง') >= 0, 'measured checks in mm: openings (masonry), plumb and flatness (plaster)');

  console.log('\n[8.1 house 2 floors: menu by work group]');
  await hash('#/newproject');
  await page.selectOption('select[aria-label="แม่แบบแผนงาน"]', 'house'); await page.fill('input[aria-label="จำนวนชั้น"]', '2');
  ok(await S(() => !document.getElementById('qa-np-lag').closest('label').hidden && document.getElementById('qa-np-lag').value === '7'), 'new-project page: prop-removal wait, 7 days by default');
  ok(await S(() => [...document.querySelectorAll('#qa-np-prev .qa-np-g')].map(g => g.dataset.group || 'ทั่วไป').join('|') === 'งานโครงสร้าง|งานสถาปัตย์|งานระบบ|ทั่วไป'), 'preview grouped by work group');
  await newProject('บ้านทดสอบหมวดงาน', 'house', 2);
  const m1 = await menu();
  ok(m1.map(g => g.g + ':' + g.n.length).join('|') === 'งานโครงสร้าง:4|งานสถาปัตย์:7|งานระบบ:2', 'groups in table order: ' + m1.map(g => g.g + ' ' + g.n.length).join(' · '));
  ok(m1[0].n.join('|') === 'ฐานราก|เสา-คาน-พื้น ชั้น 1|เสา-คาน-พื้น ชั้น 2|โครงหลังคา', 'งานโครงสร้าง in order');
  ok(m1[1].n.join('|') === 'ก่ออิฐ ชั้น 1|ก่ออิฐ ชั้น 2|ฉาบ ชั้น 1|ฉาบ ชั้น 2|มุงหลังคา|ฝ้า / พื้น / สี|ตรวจรับก่อนส่งมอบ', 'งานสถาปัตย์ in the order of 3.1');
  ok(m1[2].n.join('|') === 'ไฟฟ้า-สุขาภิบาล ชั้น 1|ไฟฟ้า-สุขาภิบาล ชั้น 2', 'งานระบบ in order');
  ok(m1.map(g => g.c).join() === '4,7,2', 'each group header shows its sub-item count');
  ok(await S(() => [...document.querySelectorAll('.qa-side .qa-grp [data-add]')].map(b => b.dataset.add).join('|') === 'งานโครงสร้าง|งานสถาปัตย์|งานระบบ'), 'every group has its own +');
  ok(await S(() => Math.min(...[...document.querySelectorAll('.qa-grp-t, .qa-grp [data-add], .qa-navby button')].map(b => b.getBoundingClientRect().height)) >= 44), 'group buttons ≥ 44 px');

  console.log('\n[8.2 plan: 3 levels bound to the sub-items]');
  const P = await plan(), C = await chans(), chId = n => (C.find(c => c.name === n) || {}).id;
  const l0 = P.filter(t => t.lvl === 0), l1 = P.filter(t => t.lvl === 1), l2 = P.filter(t => t.lvl === 2);
  ok(l0.map(t => t.name).join('|') === 'งานโครงสร้าง|งานสถาปัตย์|งานระบบ' && l0.every(t => !t.channel_id), '3 work-group rows, not bound to a zone');
  ok(l1.length === 13 && l1.every(t => t.channel_id && t.channel_id === chId(t.name)), '13 sub-item rows, each bound by channel_id to the sub-item of the same name');
  const catOf = t => ((t.preds || []).find(p => p.$d) || {}).$d.cat;
  const noList = l2.filter(t => !TPL[catOf(t)]).map(t => t.name + '=' + catOf(t));
  ok(l2.length > 30 && !noList.length, l2.length + ' tasks, every task category has a checklist' + (noList.length ? ' — ' + noList.join(', ') : ''));
  ok(l2.every(t => { const s = P.slice(0, P.indexOf(t)).reverse().find(x => x.lvl === 1); return s && s.channel_id === t.channel_id; }), 'every task sits under its sub-item and in its zone');
  ok(await S(() => window.__qcApp.model().channels.filter(c => c.kind === 'zone').every(c => c.category && c.category !== 'โซนงาน')), 'every sub-item has its work group stored (category)');

  console.log('\n[8.3 holds across sub-items, links and the prop-removal wait]');
  const T = (sub, name) => { const s = P.findIndex(t => t.lvl === 1 && t.name === sub); for (let k = s + 1; k < P.length && P[k].lvl === 2; k++) if (P[k].name === name) return P[k]; return null; };
  const links = t => (t.preds || []).filter(p => p.id);
  const pl2 = T('ฉาบ ชั้น 2', 'ฉาบ');
  ok(pl2 && pl2.hold_channel_id === chId('ก่ออิฐ ชั้น 2'), '“ฉาบ ชั้น 2” holds on “ก่ออิฐ ชั้น 2”');
  ok(pl2 && links(pl2).some(p => p.id === T('ไฟฟ้า-สุขาภิบาล ชั้น 2', 'ตรวจท่อและทดสอบแรงดันก่อนปิดผนัง').id) && links(pl2).some(p => p.id === T('ก่ออิฐ ชั้น 2', 'ตรวจแนวผนัง ช่องเปิด เสาเอ็น-ทับหลัง').id), '… and waits for the pipe check of ไฟฟ้า-สุขาภิบาล ชั้น 2 and the wall check of ก่ออิฐ ชั้น 2');
  ok(T('มุงหลังคา', 'มุงหลังคา').hold_channel_id === chId('โครงหลังคา') && links(T('มุงหลังคา', 'มุงหลังคา')).some(p => p.id === T('โครงหลังคา', 'ตรวจโครงหลังคา').id), '“มุงหลังคา” holds on “โครงหลังคา” and starts after its check');
  const br1 = T('ก่ออิฐ ชั้น 1', 'ก่ออิฐ'), pour1 = T('เสา-คาน-พื้น ชั้น 1', 'เทคอนกรีตคาน-พื้น');
  ok(links(br1).some(p => p.id === pour1.id && p.lag === 7 && p.type === 'FS'), '“ก่ออิฐ ชั้น 1” starts after the slab pour of ชั้น 1 + 7 days');
  ok(links(T('เสา-คาน-พื้น ชั้น 1', 'แบบหล่อและเหล็กเสา')).some(p => p.id === T('ฐานราก', 'เทคอนกรีตฐานราก / คานคอดิน').id) && links(T('โครงหลังคา', 'โครงหลังคา')).some(p => p.id === T('เสา-คาน-พื้น ชั้น 2', 'เทคอนกรีตคาน-พื้น').id), 'structure one after another: ฐานราก › ชั้น 1 › ชั้น 2 › โครงหลังคา');
  ok(links(T('ไฟฟ้า-สุขาภิบาล ชั้น 1', 'เดินท่อร้อยสาย / ท่อน้ำในผนัง')).some(p => p.id === br1.id), 'services of a floor start after its brickwork');
  const fin = T('ฝ้า / พื้น / สี', 'กันซึมและทดสอบขังน้ำ');
  ok(['ฉาบ ชั้น 1', 'ฉาบ ชั้น 2'].every(s => links(fin).some(p => p.id === T(s, 'ตรวจงานฉาบ').id)) && links(fin).some(p => p.id === T('มุงหลังคา', 'มุงหลังคา').id), 'house: finishes after the plaster check of every floor and the roofing');
  ok(links(T('ตรวจรับก่อนส่งมอบ', 'ตรวจรับงานก่อนส่งมอบ')).some(p => p.id === T('ฝ้า / พื้น / สี', 'ฝ้า / พื้น / สี').id), 'handover after the finishes');
  ok(T('ฐานราก', 'เทคอนกรีตฐานราก / คานคอดิน').hold_channel_id === chId('ฐานราก') && T('ฐานราก', 'ตรวจเหล็กฐานราก / คานคอดิน').hold_channel_id == null, 'a pour holds on its own sub-item');
  const pt = await S(() => window.__qcApp.planTasks()), es = n => pt.find(t => t.id === n.id);
  const gap = (new Date(es(br1).es) - new Date(es(pour1).ef)) / 864e5;
  ok(gap >= 7, 'scheduled: brickwork starts ' + gap + ' days after the pour finishes');
  ok(await S(() => (window.__qcApp.model().channels.find(c => c.name === 'ก่ออิฐ ชั้น 1') || {}).hold === 'H' && !(window.__qcApp.model().channels.find(c => c.name === 'ฉาบ ชั้น 1') || {}).hold), 'sub-items others wait for are marked H');

  console.log('\n[prop-removal wait set to 10 when creating]');
  await newProject('บ้านรอค้ำยัน 10 วัน', 'house', 2, 10);
  const P10 = await plan(), idOf = {}; P10.forEach(t => { idOf[t.id] = t });
  const brk = P10.filter(t => t.lvl === 2 && t.name === 'ก่ออิฐ');
  ok(brk.length === 2 && brk.every(t => (t.preds || []).some(p => p.id && idOf[p.id].name === 'เทคอนกรีตคาน-พื้น' && p.lag === 10)), 'every brickwork link waits 10 days');
  ok(P10.filter(t => t.lvl === 2).every(t => (t.preds || []).filter(p => p.id && p.lag).every(p => p.lag === 10 && t.name === 'ก่ออิฐ')), 'no other link has a wait');
  await hash('#/newproject');
  ok(await S(() => document.getElementById('qa-np-lag').value === '10'), 'the next new project starts from 10 (remembered on this device)');

  console.log('\n[8.4 building, 5 floors]');
  await newProject('อาคาร 5 ชั้น ทดสอบ', 'bldg', 5);
  const C5 = await chans(), names5 = C5.map(c => c.name), P5 = await plan();
  ok([1, 2, 3, 4, 5].every(i => names5.indexOf('ฝ้า / พื้น / สี ชั้น ' + i) >= 0 && names5.indexOf('ตรวจรับก่อนส่งมอบ ชั้น ' + i) >= 0), 'ฝ้า / พื้น / สี ชั้น 1–5 and ตรวจรับก่อนส่งมอบ ชั้น 1–5');
  const T5 = (sub, name) => { const s = P5.findIndex(t => t.lvl === 1 && t.name === sub); for (let k = s + 1; k < P5.length && P5[k].lvl === 2; k++) if (P5[k].name === name) return P5[k]; return null; };
  const f3 = (T5('ฝ้า / พื้น / สี ชั้น 3', 'กันซึมและทดสอบขังน้ำ').preds || []).filter(p => p.id);
  ok(f3.length === 1 && f3[0].id === T5('ฉาบ ชั้น 3', 'ตรวจงานฉาบ').id, 'ฝ้า / พื้น / สี ชั้น 3 waits only for the plaster check of ชั้น 3');
  ok((T5('ตรวจรับก่อนส่งมอบ ชั้น 3', 'ตรวจรับงานก่อนส่งมอบ').preds || []).some(p => p.id === T5('ฝ้า / พื้น / สี ชั้น 3', 'ฝ้า / พื้น / สี').id), 'handover ชั้น 3 after finishes ชั้น 3');
  ok(T5('ก่ออิฐ ชั้น 4', 'ก่ออิฐ').dur === 5 && T5('ไฟฟ้า-สุขาภิบาล ชั้น 4', 'เดินสายและติดตั้งอุปกรณ์').dur === 4, 'building durations (brickwork 5, services 4 + 4)');
  const m5 = await menu();
  ok(m5.map(g => g.g + ':' + g.n.length).join('|') === 'งานโครงสร้าง:7|งานสถาปัตย์:21|งานระบบ:5', 'menu ' + m5.map(g => g.g + ' ' + g.n.length).join(' · '));

  console.log('\n[factory / warehouse template]');
  await newProject('โกดังทดสอบ', 'shed', 1);
  const ms = await menu(), Ps = await plan();
  ok(ms.map(g => g.g + ':' + g.n.join(',')).join('|') === 'งานโครงสร้าง:ฐานราก,เสาและพื้นโรงงาน,โครงหลังคาเหล็ก|งานสถาปัตย์:มุงหลังคาและผนัง|งานระบบ:ไฟฟ้า-ประปา', 'shed: groups and sub-items of 3.3');
  const Cs = await chans();
  ok(Ps.find(t => t.lvl === 2 && t.name === 'มุงหลังคาและผนัง').hold_channel_id === Cs.find(c => c.name === 'โครงหลังคาเหล็ก').id, 'roofing and walls hold on the steel roof frame');

  console.log('\n[8.5 + per group, duplicate names, moving between groups]');
  await S(() => { const p = window.__qcApp.model().projects.find(x => x.name === 'บ้านทดสอบหมวดงาน'); window.__qcApp.ws().switchProject(p.id); }); await page.waitForTimeout(1200); await hash('#/');
  /* a report filed in ก่ออิฐ ชั้น 1, to see that it stays with the sub-item */
  await S(async () => {
    const db = await window.claude.use('db'), now = new Date().toISOString();
    await db.collection('data/users/local').doc('wm1').set({ v: 2, meta: { project: 'บ้านทดสอบหมวดงาน', docno: 'WM-1', date: now.slice(0, 10) }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [{ id: 'w1', loc: 'ก่ออิฐ ชั้น 1 · ผนังห้องนอน', chk: 'ช่องเปิด D5 เยื้อง', res: 'fix', note: '', cat: 'งานก่ออิฐ', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }] });
  });
  await page.waitForTimeout(1000); await hash('#/');
  ok((await menu()).find(g => g.g === 'งานสถาปัตย์').open === 'true', 'a group with open items is open');
  await page.click('.qa-grp [data-add="งานระบบ"]'); await page.waitForTimeout(300);
  ok(await S(() => document.querySelector('.qa-addsub input').placeholder === 'เช่น ไฟฟ้า-สุขาภิบาล ชั้น 3'), 'the + of งานระบบ suggests a name of that group');
  await page.fill('.qa-addsub input', 'ไฟฟ้า-สุขาภิบาล ชั้น 3'); await page.click('.qa-addsub button[type="submit"]'); await page.waitForTimeout(1200); await hash('#/');
  ok((await menu()).find(g => g.g === 'งานระบบ').n.join('|') === 'ไฟฟ้า-สุขาภิบาล ชั้น 1|ไฟฟ้า-สุขาภิบาล ชั้น 2|ไฟฟ้า-สุขาภิบาล ชั้น 3', 'new sub-item at the end of งานระบบ');
  await page.click('.qa-grp [data-add="งานสถาปัตย์"]'); await page.waitForTimeout(300);
  await page.fill('.qa-addsub input', 'ฉาบ ชั้น 1'); await page.click('.qa-addsub button[type="submit"]'); await page.waitForTimeout(600);
  ok(await S(() => { const w = document.querySelector('.qa-addsub .qa-warn'); return w && !w.hidden && /มีข้อย่อยชื่อ/.test(w.textContent); }), 'a duplicate name is refused with a warning');
  ok((await chans()).filter(c => c.name === 'ฉาบ ชั้น 1').length === 1, '… and nothing was added');
  await page.click('.qa-addsub button:has-text("ยกเลิก")'); await page.waitForTimeout(300);

  const before = await chans(), brickCh = before.find(c => c.name === 'ก่ออิฐ ชั้น 1').id;
  const boundBefore = (await plan()).filter(t => t.channel_id === brickCh).map(t => t.id).sort().join();
  await hash('#/cs/' + encodeURIComponent(brickCh));
  ok(await S(() => { const s = document.getElementById('qa-cs-cat'); return s && s.value === 'งานสถาปัตย์' && [...s.options].map(o => o.value).slice(0, 3).join('|') === 'งานโครงสร้าง|งานสถาปัตย์|งานระบบ' && [...s.options].some(o => o.value === 'ยังไม่จัดหมวด') && [...s.options].some(o => o.value === '__new'); }), 'settings: the work group is a picker (3 main groups, ยังไม่จัดหมวด, new…)');
  ok(await S(() => document.getElementById('qa-cs-up').disabled && !document.getElementById('qa-cs-down').disabled), 'first in its group: up off, down on');
  await page.selectOption('#qa-cs-cat', 'งานระบบ'); await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(1200); await hash('#/');
  const mv = await menu();
  ok(mv.find(g => g.g === 'งานระบบ').n.slice(-1)[0] === 'ก่ออิฐ ชั้น 1' && mv.find(g => g.g === 'งานสถาปัตย์').n.indexOf('ก่ออิฐ ชั้น 1') < 0, 'moved: now last in งานระบบ');
  const after1 = await chans(), bound1 = (await plan()).filter(t => t.channel_id === brickCh).map(t => t.id).sort().join();
  ok(after1.find(c => c.name === 'ก่ออิฐ ชั้น 1').id === brickCh && bound1 === boundBefore && boundBefore.length > 0, 'same id; its plan rows still bound');
  ok(await S(id => window.__qcApp.model().items.filter(x => x.ch === id && x.it.id === 'w1').length === 1, brickCh), 'its report item still in it');
  await hash('#/cs/' + encodeURIComponent(brickCh));
  await page.selectOption('#qa-cs-cat', 'งานสถาปัตย์'); await page.click('#qa-main button.qa-btn.pri.big'); await page.waitForTimeout(1200);
  await hash('#/cs/' + encodeURIComponent(brickCh));
  for (let k = 0; k < 6 && !(await S(() => document.getElementById('qa-cs-up').disabled)); k++) { await page.click('#qa-cs-up'); await page.waitForTimeout(700); }
  await hash('#/');
  const back = await menu();
  ok(back.find(g => g.g === 'งานสถาปัตย์').n.join('|') === 'ก่ออิฐ ชั้น 1|ก่ออิฐ ชั้น 2|ฉาบ ชั้น 1|ฉาบ ชั้น 2|มุงหลังคา|ฝ้า / พื้น / สี|ตรวจรับก่อนส่งมอบ', 'moved back and up to its place with เลื่อนขึ้น');
  ok((await plan()).filter(t => t.channel_id === brickCh).map(t => t.id).sort().join() === boundBefore && await S(id => window.__qcApp.model().items.some(x => x.ch === id && x.it.id === 'w1'), brickCh), 'after going and coming back: plan rows and report still bound');
  ok(await S(() => window.__qcApp.model().items.filter(x => x.it.id === 'w1')[0].ch !== '__nozone'), 'the item never fell into “ไม่ระบุโซน”');

  console.log('\n[fold / unfold, remembered]');
  await S(() => Object.keys(localStorage).filter(k => k.startsWith('qa-grp:')).forEach(k => localStorage.removeItem(k))); await hash('#/overview'); await hash('#/');
  ok((await menu()).map(g => g.open).join() === 'false,true,false', 'by default only the group with open items is open');
  await page.click('.qa-grp[data-group="งานสถาปัตย์"] .qa-grp-t'); await page.waitForTimeout(300);
  ok(await S(() => document.querySelector('.qa-grp[data-group="งานสถาปัตย์"] .qa-grp-t').getAttribute('aria-expanded') === 'false' && document.querySelector('.qa-grp[data-group="งานสถาปัตย์"] [id^="qa-grp-"]').hidden), 'a group folds');
  await page.click('.qa-grp[data-group="งานโครงสร้าง"] .qa-grp-t'); await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await hash('#/');
  ok((await menu()).map(g => g.open).join() === 'true,false,false', 'folded / unfolded as left, after reopening the app');
  await page.click('.qa-grp[data-group="งานสถาปัตย์"] .qa-grp-t'); await page.waitForTimeout(300);

  console.log('\n[overview: open items by work group › sub-item]');
  await hash('#/overview');
  ok(await S(() => { const c = document.querySelector('.qa-ov-grp'); return c && /แยกตามหมวดงาน/.test(c.textContent) && [...c.querySelectorAll('.qa-ov-gh')].map(h => h.dataset.group).join('|') === 'งานโครงสร้าง|งานสถาปัตย์|งานระบบ'; }), 'groups in menu order');
  ok(await S(() => { const a = document.querySelector('.qa-ov-z[data-zone="ก่ออิฐ ชั้น 1"]'); return a && /งานสถาปัตย์ › ก่ออิฐ ชั้น 1 · ค้าง 1/.test(a.getAttribute('aria-label')); }), 'row reads งานสถาปัตย์ › ก่ออิฐ ชั้น 1 · ค้าง 1');

  console.log('\n[8.6 report zone pickers grouped]');
  await S(() => window.__qcApp.open('wm1')); await page.waitForTimeout(1500);
  await until(() => window.__qcHome && window.__qcHome.view() === 'form');
  await until(() => !!document.querySelector('#m-zone optgroup'));
  const zp = await S(() => { const s = document.getElementById('m-zone'); return { label: document.querySelector('label[for="m-zone"]').textContent, groups: [...s.querySelectorAll('optgroup')].map(g => g.label), first: [...s.querySelectorAll('optgroup')][1] ? [...[...s.querySelectorAll('optgroup')][1].querySelectorAll('option')].map(o => o.value).slice(0, 3) : [] }; });
  ok(zp.label === 'หมวดงาน / ข้อย่อย', 'header label: หมวดงาน / ข้อย่อย');
  ok(zp.groups.slice(0, 3).join('|') === 'งานโครงสร้าง|งานสถาปัตย์|งานระบบ', 'header picker grouped in the menu\'s order (' + zp.groups.join(', ') + ')');
  ok(zp.first.join('|') === 'ก่ออิฐ ชั้น 1|ก่ออิฐ ชั้น 2|ฉาบ ชั้น 1', 'sub-items in the menu\'s order inside a group');
  const ip = await S(() => { const s = document.querySelector('#items .item select.zsel'); return s && { g: [...s.querySelectorAll('optgroup')].map(g => g.label).slice(0, 3).join('|'), v: s.value, aria: s.getAttribute('aria-label') }; });
  ok(ip && ip.g === 'งานโครงสร้าง|งานสถาปัตย์|งานระบบ' && ip.v === 'ก่ออิฐ ชั้น 1' && /หมวดงาน \/ ข้อย่อย/.test(ip.aria), 'item picker grouped too; the item shows its sub-item');
  await page.selectOption('#items .item select.zsel >> nth=0', 'ฉาบ ชั้น 1'); await page.waitForTimeout(600);
  ok(await S(() => /^ฉาบ ชั้น 1 · ผนังห้องนอน/.test(document.querySelector('#items .item .loc textarea').value)), 'picking a sub-item writes it before the location text');
  await page.selectOption('#items .item select.zsel >> nth=0', 'ก่ออิฐ ชั้น 1'); await page.waitForTimeout(600);
  await S(() => { location.hash = '#/'; window.__qcHome.go('home'); }); await page.waitForTimeout(1000);

  console.log('\n[8.9 old project, old plan, old report]');
  await S(async () => {
    const db = await window.claude.use('db'), now = new Date().toISOString();
    await db.collection('data/users/local').doc('old1').set({ v: 2, meta: { project: 'บ้านคุณเดิม', docno: 'OLD-1', date: '2026-11-30' }, sign: {}, createdAt: now, updatedAt: now, rev: 1,
      items: [{ id: 'o1', loc: 'ชั้น 2 · ห้องน้ำ 4', chk: 'ผนังร้าว', res: 'fix', note: '', cat: 'งานก่ออิฐ / ฉาบ', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' },
        { id: 'o2', loc: 'ฐานราก · F3', chk: 'ระยะหุ้ม', res: 'ok', note: '', cat: 'เหล็กเสริม', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }] });
    localStorage.setItem('qc-zones:บ้านคุณเดิม', JSON.stringify(['ฐานราก', 'ชั้น 1', 'ชั้น 2']));
    localStorage.setItem('qc-loc-plan:L:บ้านคุณเดิม', JSON.stringify([{ id: 'op1', name: 'ชั้น 2', lvl: 0, dur: 1, position: 10, preds: [], pct: 0, weight: 0, channel_id: 'L:บ้านคุณเดิม::ชั้น 2' }, { id: 'op2', name: 'ก่ออิฐ', lvl: 1, dur: 6, position: 20, preds: [], pct: 0, weight: 0, channel_id: 'L:บ้านคุณเดิม::ชั้น 2' }]));
  });
  await page.waitForTimeout(800); await hash('#/');
  await until(() => window.__qcApp.reload().then(() => window.__qcApp.model().projects.some(x => x.name === 'บ้านคุณเดิม')), null, 8000);
  await S(() => { const p = window.__qcApp.model().projects.find(x => x.name === 'บ้านคุณเดิม'); window.__qcApp.ws().switchProject(p.id); }); await page.waitForTimeout(1500); await hash('#/');
  const mo = await menu();
  ok(mo.length === 1 && mo[0].g === 'ยังไม่จัดหมวด' && mo[0].n.join('|') === 'ฐานราก|ชั้น 1|ชั้น 2' && mo[0].open === 'true', 'old zones under “ยังไม่จัดหมวด”, open (it has open items)');
  ok(await S(() => window.__qcApp.model().items.filter(x => x.it.id === 'o1')[0].zone === 'ชั้น 2'), 'old items stay in their zones');
  ok(JSON.stringify((await plan()).map(t => [t.id, t.lvl, t.name, t.channel_id])) === JSON.stringify([['op1', 0, 'ชั้น 2', 'L:บ้านคุณเดิม::ชั้น 2'], ['op2', 1, 'ก่ออิฐ', 'L:บ้านคุณเดิม::ชั้น 2']]), 'old plan unchanged');
  await S(() => window.__qcApp.open('old1')); await page.waitForTimeout(1500);
  await until(() => window.__qcHome && window.__qcHome.view() === 'form');
  ok(await S(() => { const s = document.querySelector('#items .item select[aria-label^="หมวดงาน"]'); return s && s.value === 'งานก่ออิฐ / ฉาบ'; }), 'old report opens; its item keeps “งานก่ออิฐ / ฉาบ”');
  ok(await S(() => { const s = document.getElementById('tpl'); return s && ![...s.options].some(o => o.value === 'งานก่ออิฐ / ฉาบ') && [...s.options].some(o => o.value === 'งานก่ออิฐ') && [...s.options].some(o => o.value === 'งานฉาบ'); }), 'new checklists offer งานก่ออิฐ and งานฉาบ, not the combined one');
  ok(await S(() => document.getElementById('m-zone').querySelector('optgroup') && document.getElementById('m-zone').querySelector('optgroup').label === 'ยังไม่จัดหมวด'), 'old project: zone picker shows the one group “ยังไม่จัดหมวด”');
  await S(() => { location.hash = '#/'; window.__qcHome.go('home'); }); await page.waitForTimeout(1000);

  console.log('\n[the checklist-category view stays reachable]');
  ok(await S(() => [...document.querySelectorAll('.qa-navby button')].map(b => b.textContent + '=' + b.getAttribute('aria-pressed')).join('|') === 'ตามหมวดงาน (ปกติ)=true|ตามหมวดรายการตรวจ=false|ตามชั้น=false'), 'toggle: ตามหมวดงาน (ปกติ) / ตามหมวดรายการตรวจ / ตามชั้น (A7)');
  await page.click('.qa-navby button[data-by="cat"]'); await page.waitForTimeout(800);
  ok(await S(() => !!document.querySelector('#qa a.qa-ch[data-cat="งานก่ออิฐ / ฉาบ"]') && !document.querySelector('.qa-grp')), 'by checklist category: the old category is listed (under งานสถาปัตย์)');
  await page.click('.qa-navby button[data-by="zone"]'); await page.waitForTimeout(600);

  console.log('\n[phone 390×844, dark and light]');
  await S(() => { const p = window.__qcApp.model().projects.find(x => x.name === 'อาคาร 5 ชั้น ทดสอบ'); window.__qcApp.ws().switchProject(p.id); }); await page.waitForTimeout(1200);
  await page.setViewportSize({ width: 390, height: 844 }); await hash('#/');
  ok(await noHScroll(), 'no horizontal scroll (menu with 33 sub-items)');
  ok(await S(() => [...document.querySelectorAll('.qa-side .qa-ch')].every(a => a.getBoundingClientRect().height >= 44)), 'rows ≥ 44 px');
  await hash('#/cs/' + encodeURIComponent((await chans())[3].id));
  ok(await noHScroll(), 'no horizontal scroll (sub-item settings)');
  await hash('#/newproject'); ok(await noHScroll(), 'no horizontal scroll (new project)');
  const col = () => S(() => { const t = document.querySelector('.qa-grp-t'); return t ? getComputedStyle(t).color : ''; });
  for (const th of ['dark', 'light']) {
    await S(t => localStorage.setItem('qa-theme', JSON.stringify(t)), th); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await hash('#/');
    const c = await col(), bg = await S(() => getComputedStyle(document.querySelector('.qa-side')).backgroundColor);
    const lum = s => { const m = (s.match(/\d+/g) || [0, 0, 0]).map(Number); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
    ok(c && Math.abs(lum(c) - lum(bg)) > 100, th + ': group header readable (' + c + ' on ' + bg + ')');
  }
  await S(() => localStorage.removeItem('qa-theme'));

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
