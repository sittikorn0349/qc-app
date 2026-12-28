// Run: python3 -m http.server 8911 (repo root) & node tests/docs.e2e.js [path]
// Construction documents (Part B, pwa-app-docs.js, #/docs) against the in-browser fake server (online-mode.e2e.js FAKE, pb tables):
// per module: list, create (numbering), a status action, history, buttons hidden without permission, schema gating,
// phone layout without sideways scrolling; plus offline mode explains itself.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const { FAKE } = require('./online-mode.e2e.js');

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('fakeS')) sessionStorage.setItem('fakeS', JSON.stringify({ insp: {}, items: {}, folders: {}, blobs: {}, events: [], calls: [], zones: ['ชั้น 1'],
      /* W2: every optional feature switched on in this project (what off does: feat.e2e.js) */
      cals: { p1: { feat: { ctr_users: true, conditional: true, remote_sign: true, scores: true, docs: Object.fromEntries(['submittals', 'rfi', 'vo', 'claims', 'meetings', 'delays', 'transmittals', 'warranty', 'daily', 'concrete', 'incidents', 'permits'].map(k => [k, true])) } } } }));
    try { localStorage.setItem('qa-welcomed', '1'); } catch (e) {}
  });
  await ctx.addInitScript(FAKE);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('native dialog: ' + d.message()); d.dismiss(); });
  await page.goto(BASE + 'index.html?mode=online', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  const S = (f, a) => page.evaluate(f, a);
  async function until(fn, arg, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(120); } return false; }
  const hash = async h => { await S(x => { document.querySelectorAll('.qa-sheet,.qc-ask').forEach(n => { n.setAttribute('data-quiet', '1'); n.remove(); }); if (location.hash === x) window.__qcApp.render(); else location.hash = x; }, h); await page.waitForTimeout(500); };
  const mainText = () => S(() => document.querySelector('#qa-main').innerText);
  const BASEP = ['ins_view', 'ins_create', 'ins_recheck', 'ins_assign', 'ins_fix', 'ch_post', 'req_answer', 'req_create', 'pl_progress'];
  const perms = list => S(a => { window.__fake.S.pbPerms = a[1].slice(); const M = window.__qcApp.model(); M.perms = a[0].concat(a[1]); window.__qcApp.render(); }, [BASEP, list]);
  const schema = n => S(v => window.__qcOnline._schema(v), n);
  const top = () => page.locator('.qa-sheet').last();
  const det = () => page.locator('.qa-sheet[data-qd] .qdc-sb').first();
  const sheetText = () => S(() => [...document.querySelectorAll('.qa-sheet')].map(s => s.innerText).join('\n'));
  const flashT = () => S(() => { const f = document.getElementById('qa-flash'); return f && !f.hidden ? f.textContent : ''; });
  const act = async a => { await page.click('.qa-sheet[data-qd] .qdc-sb [data-act="' + a + '"]'); await page.waitForTimeout(300); };
  const okBtn = async () => { await top().locator('[data-ok]').click(); await page.waitForTimeout(500); };
  const fillTop = (k, v, tag = 'input') => top().locator('[data-f="' + k + '"] ' + tag).first().fill(v);
  const save = async (k = null) => { await top().locator(k ? '[data-save="' + k + '"]' : '[data-save]').last().click(); await page.waitForTimeout(600); };
  const rowsN = () => S(() => document.querySelectorAll('.qdc-row').length);
  const hasAct = a => S(x => !!document.querySelector('.qa-sheet[data-qd] .qdc-sb [data-act="' + x + '"]'), a);
  const evN = () => S(() => document.querySelectorAll('.qa-sheet[data-qd] .qdc-ev li').length);
  const inject = (t, row) => S(a => { const P = window.__fake.S.pb = window.__fake.S.pb || { t: {}, ev: [], cnt: {}, evn: 0 }; P.t[a[0]] = P.t[a[0]] || {}; P.t[a[0]][a[1].id] = Object.assign({ project_id: 'p1', created_at: new Date().toISOString(), attachments: [] }, a[1]); }, [t, row]);
  const setRow = (t, id, patch) => S(a => Object.assign(window.__fake.S.pb.t[a[0]][a[1]], a[2]), [t, id, patch]);
  const noSideways = () => S(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && [...document.querySelectorAll('.qa-sheet .qa-sb')].every(b => b.scrollWidth <= b.clientWidth + 1));
  const OTHER = await S(() => window.__fake.OTHER);
  await until(() => !!window.__qcApp && !!window.__qcOnline && !!window.__qcOnline.docs);

  console.log('\n[menu + schema gating]');
  await hash('#/me');
  ok(await S(() => !!document.querySelector('#qa-main a[href="#/docs"]')), 'ฉัน has a row to เอกสารก่อสร้าง');
  await schema(0); await hash('#/docs');
  ok(await until(() => document.querySelectorAll('.qdc-off').length >= 10), 'old server: every module is shown greyed out');
  ok(/ยังไม่รองรับ/.test(await mainText()), 'old server: explains that the server must be updated');
  await hash('#/docs/submittals');
  ok(await until(() => /เซิร์ฟเวอร์ของบริษัทยังไม่รองรับส่วนนี้/.test(document.querySelector('#qa-main').innerText)), 'module on an old server: explanation, no list');
  ok(!(await S(() => !!document.querySelector('.qdc-row'))), 'old server: no rows (nothing faked)');
  await schema(19); await perms(['sm_submit']); await hash('#/docs');
  ok(await until(() => !!document.querySelector('a[data-mod="submittals"]') && !!document.querySelector('a[data-mod="rfi"]') && !!document.querySelector('[data-mod="vo"].qdc-off')), 'server 19: submittals/RFI open, VO (20) still greyed');
  await schema(23); await hash('#/docs');
  ok(await until(() => !!document.querySelector('a[data-mod="permits"]') && !document.querySelector('[data-mod="claims"]')), 'server 23: all open; เบิกงวด hidden without money permissions');

  console.log('\n[B1.1 submittals]');
  await perms([]); await hash('#/docs/submittals');
  ok(await until(() => /ยังไม่มีเอกสาร/.test(document.querySelector('#qa-main').innerText)), 'empty list');
  ok(!(await S(() => !!document.getElementById('qdc-new'))), 'no sm_submit: no create button');
  await perms(['sm_submit']); await hash('#/docs/submittals');
  ok(await until(() => !!document.getElementById('qdc-new')), 'sm_submit: create button');
  await page.click('#qdc-new'); await page.waitForTimeout(300);
  await save('submitted'); ok(/ชื่อเรื่อง/.test(await flashT()), 'title is required');
  await fillTop('title', 'กระเบื้องห้องน้ำ'); await fillTop('due_date', '2020-01-01');
  await save('submitted');
  ok(await until(() => /SUB-0001/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'sent: numbered SUB-0001, detail opens');
  ok(/รอพิจารณา/.test(await sheetText()), 'status รอพิจารณา');
  ok(await until(() => document.querySelectorAll('.qdc-row').length === 1), 'list shows it');
  ok(!(await hasAct('approve')), 'no sm_review: no approve button');
  await perms(['sm_submit', 'sm_review']); await hash('#/docs/submittals');
  const subId = await S(() => document.querySelector('.qdc-row').dataset.id);
  await page.click('.qdc-row'); await page.waitForTimeout(400);
  ok(!(await hasAct('approve')) && await hasAct('withdraw'), 'own submittal: no approve even with sm_review (no self-approval), withdraw offered');
  ok(await S(() => /เลยกำหนด/.test(document.querySelector('.qdc-row').innerText)), 'overdue badge on the row');
  inject('submittals', { id: 'sm_other', doc_no: 'SUB-0002', rev: 0, title: 'เหล็กเสริม SD40', category: 'material', status: 'submitted', submitted_by: OTHER, reviewer_id: null, spec_ref: '', note: '', decision_note: '' });
  await S(() => { window.__fake.S.pb.cnt.SUB = 2; }); await hash('#/docs/submittals/sm_other');
  ok(await until(() => !!document.querySelector('.qa-sheet[data-qd]')), 'deep link opens the detail');
  ok(await hasAct('approve') && await hasAct('reject') && await hasAct('revise'), 'reviewer sees approve / revise / reject on someone else’s');
  ok(await S(() => [...document.querySelectorAll('.qdc-chips .qa-chip')].some(c => /รอฉันพิจารณา 1/.test(c.textContent))), 'chip รอฉันพิจารณา counts 1');
  await act('revise'); await okBtn();
  ok(/ความเห็น/.test(await flashT()) && await S(() => window.__fake.S.pb.t.submittals.sm_other.status === 'submitted'), 'revise without a comment is stopped');
  await top().locator('textarea').fill('ขอสเปกเพิ่ม'); await okBtn();
  ok(await until(() => window.__fake.S.pb.t.submittals.sm_other.status === 'revise_resubmit'), 'revise → แก้ไขแล้วส่งใหม่');
  ok(await until(() => /แก้ไขแล้วส่งใหม่/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'detail reopens with the new status');
  await S(() => window.__fake.S.pb.ev.push({ id: 99, doc_type: 'submittal', doc_id: 'sm_other', rev: 0, action: 'created', from_status: null, to_status: 'submitted', note: '', files: [], data: {}, actor: window.__fake.OTHER, at: new Date().toISOString() }));
  await hash('#/docs/submittals/sm_other');
  ok(await until(() => document.querySelectorAll('.qdc-ev li').length >= 2), 'history lists the steps');
  ok(/ให้แก้ไขแล้วส่งใหม่/.test(await sheetText()) && /สถานะ: รอพิจารณา เป็น แก้ไขแล้วส่งใหม่/.test(await sheetText()), 'history: who · what · from–to · comment');
  ok(!/→|➜|✓|✗/.test(await sheetText()), 'no arrow/tick characters used as icons');
  /* resubmit (my own, revise) */
  await setRow('submittals', subId, { status: 'revise_resubmit' }); await hash('#/docs/submittals/' + subId);
  ok(await until(() => !!document.querySelector('[data-act="resubmit"]')), 'sender gets ส่งใหม่');
  await act('resubmit'); await okBtn();
  ok(/ไฟล์ชุดใหม่/.test(await flashT()), 'resubmit needs the new files');

  console.log('\n[B1.2 RFI]');
  await perms(['rfi_ask']); await hash('#/docs/rfi');
  await until(() => !!document.getElementById('qdc-new')); await page.click('#qdc-new'); await page.waitForTimeout(300);
  ok(!(await S(() => !!document.querySelector('.qdc-ds'))), 'no drawing set: only ordinary attachments');
  /* a one-sheet drawing set in this project: the question can carry the sheet itself */
  await S(async () => { const load = src => new Promise((r, n) => { const e = document.createElement('script'); e.src = src; e.onload = r; e.onerror = n; document.head.appendChild(e); });
    await load('./pwa-drawset.js'); if (!window.jspdf) await load('./libs/jspdf.umd.min.js');
    const d = new window.jspdf.jsPDF({ format: 'a4' }); d.text('S-201', 100, 100); const p = window.__qcOnline.project();
    await window.QCDrawset.putSet({ project: p, files: [{ id: 'f1', name: 's.pdf', pages: 1, blob: d.output('blob') }], sheets: [{ id: 's1', file: 'f1', page: 1, sheetNo: 'S-201', name: 'แปลนคาน ชั้น 3', discipline: 'โครงสร้าง', floor: '3', kind: 'แปลน', qcCats: ['S4'], confidence: 1, thumb: '' }] });
    localStorage.setItem('qc-drawset-has:' + p, '1'); });
  await S(() => document.querySelectorAll('.qa-sheet').forEach(n => { n.setAttribute('data-quiet', '1'); n.remove(); })); await page.click('#qdc-new'); await page.waitForTimeout(300);
  await page.click('.qdc-ds'); await page.waitForSelector('.qds .qds-pick'); await page.click('.qds .qds-pick'); await page.click('.qds-foot button.pri');
  ok(await until(() => document.querySelectorAll('.qa-sheet .qdc-file').length === 1, null, 10000), 'a sheet of the drawing set is attached to the question');
  await fillTop('subject', 'ระดับคานชั้น 3'); await fillTop('question', 'แบบโครงสร้างกับสถาปัตย์ไม่ตรงกัน', 'textarea'); await fillTop('sheet', 'S-201');
  await save();
  ok(await until(() => /RFI-0001/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'RFI-0001 created');
  ok(/รอมอบผู้ตอบ/.test(await sheetText()) && !(await hasAct('answer')) && await hasAct('cancel'), 'asker: no answer button, can cancel');
  await perms(['rfi_ask', 'rfi_answer', 'vo_request']);
  inject('rfis', { id: 'rfi_o', doc_no: 'RFI-0002', subject: 'ท่อชนคาน', question: 'ย้ายท่อได้ไหม', sheet: 'M-101', asked_by: OTHER, assignee_id: null, status: 'open', answer: '', answer_files: [], cost_impact: false, time_impact: false });
  await hash('#/docs/rfi/rfi_o'); await until(() => !!document.querySelector('[data-act="answer"]'));
  await act('answer'); await okBtn(); ok(/คำตอบ/.test(await flashT()), 'empty answer is stopped');
  await top().locator('[data-f="text"] textarea').fill('ย้ายท่อลง 20 ซม.'); await top().locator('[data-f="cost"] input').check(); await okBtn();
  ok(await until(() => window.__fake.S.pb.t.rfis.rfi_o.status === 'answered' && window.__fake.S.pb.t.rfis.rfi_o.cost_impact), 'answered with cost impact');
  ok(await until(() => !!document.querySelector('[data-act="vo"]')), 'cost impact → shortcut เปิดใบงานเพิ่ม-ลด');
  ok(/มีผลต่อราคา/.test(await sheetText()), 'detail says it affects cost');
  await page.click('[data-act="vo"]'); await page.waitForTimeout(700);
  ok(await until(() => location.hash === '#/docs/vo' && document.querySelector('.qa-sheet [data-f="title"] input')?.value === 'ท่อชนคาน'), 'VO form opens prefilled from the RFI');
  await S(() => document.querySelectorAll('.qa-sheet').forEach(n => { n.setAttribute('data-quiet', '1'); n.remove(); }));

  console.log('\n[B1.6 daily logs]');
  await perms([]); await hash('#/docs/daily');
  ok(await until(() => !!document.querySelector('.qdc-cal')) && !(await S(() => !!document.getElementById('qdc-new'))), 'calendar shown; no dr_edit → no create');
  await perms(['dr_edit']); await hash('#/docs/daily'); await until(() => !!document.getElementById('qdc-new'));
  await page.click('#qdc-new'); await page.waitForTimeout(300);
  await top().locator('.qdc-quick .qa-chip', { hasText: 'ฝนบ่าย' }).click();
  ok(await top().locator('[data-f="rain_hours"] input').inputValue() === '2', 'weather quick pick fills rain hours');
  const mp = top().locator('[data-f="manpower"]');
  await mp.locator('button', { hasText: 'เพิ่มแถว' }).click(); await mp.locator('input[aria-label="ช่าง แถว 1"]').fill('ไม้แบบ'); await mp.locator('input[aria-label="คน แถว 1"]').fill('12');
  await mp.locator('button', { hasText: 'เพิ่มแถว' }).click(); await mp.locator('input[aria-label="ช่าง แถว 2"]').fill('เหล็ก'); await mp.locator('input[aria-label="คน แถว 2"]').fill('5');
  await fillTop('work_done', 'ผูกเหล็กพื้นชั้น 3', 'textarea'); await save();
  ok(await until(() => /รวม 17 คน/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'manpower total 12 + 5 = 17');
  ok(/ร่าง/.test(await sheetText()) && !(await hasAct('approve')), 'starts as draft; no dr_approve → no approve');
  ok(await until(() => !!document.querySelector('.qdc-day.has')), 'calendar marks the day');
  await S(() => document.querySelectorAll('.qa-sheet').forEach(n => { n.setAttribute('data-quiet', '1'); n.remove(); }));
  await page.click('#qdc-new'); await page.waitForTimeout(300); await save();
  ok(/อยู่แล้ว/.test(await flashT()), 'same day twice is refused in Thai');
  await perms(['dr_edit', 'dr_approve', 'dl_record']); await hash('#/docs/daily'); await until(() => !!document.querySelector('.qdc-row')); await page.click('.qdc-row'); await page.waitForTimeout(400);
  ok(await hasAct('delays'), 'rain day → สร้างเหตุล่าช้าจากวันนี้');
  await act('approve'); ok(await until(() => /อนุมัติแล้ว/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'approved');
  ok(!(await hasAct('edit')) && await hasAct('reopen'), 'approved: no edit, reopen offered');
  ok(await until(() => /อนุมัติ/.test(document.querySelector('.qdc-hist')?.innerText || '')), 'history shows the approval');

  console.log('\n[B1.7 concrete]');
  await S(() => window.__fake.addRequest({ id: 'rq1', project_id: 'p1', title: 'ตรวจเหล็กพื้นชั้น 3', status: 'requested', requested_by: window.__fake.OTHER, inspector_id: window.__fake.ME, scheduled_at: new Date().toISOString() }));
  await S(() => window.__qcOnline.sync()); await until(() => window.__qcOnline.requests().some(r => r.id === 'rq1'));
  await perms(['cc_pour', 'cc_approve', 'cc_test']); await hash('#/docs/concrete'); await until(() => !!document.getElementById('qdc-new'));
  await page.click('#qdc-new'); await page.waitForTimeout(300);
  await fillTop('location', 'พื้นชั้น 3 โซน A');
  const hasRq = await S(() => !!document.querySelector('.qa-sheet [data-f="request_id"] option[value="rq1"]'));
  if (hasRq) { await top().locator('[data-f="request_id"] select').selectOption('rq1'); }
  ok(!hasRq || /ยังไม่ผ่าน/.test(await top().locator('[data-f="request_id"]').innerText()), 'linked inspection not passed: red warning in the form');
  await save();
  ok(await until(() => /POUR-0001/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'POUR-0001 requested');
  ok(!(await hasAct('approve')), 'own pour: no approve');
  inject('pour_permits', { id: 'pp_o', doc_no: 'POUR-0002', location: 'คาน B2', element: 'beam', planned_at: new Date(Date.now() + 864e5).toISOString(), fc: 280, fc_unit: 'ksc', specimen: 'cylinder', status: 'requested', requested_by: OTHER, request_id: 'rq1', note: '', supplier: '', mix_code: '' });
  await hash('#/docs/concrete/pp_o'); await until(() => !!document.querySelector('[data-act="approve"]'));
  ok(/ยังไม่ผ่าน/.test(await S(() => document.querySelector('.qdc-warn')?.innerText || '')), 'detail warns: hold point not passed');
  await act('approve'); await okBtn();
  ok(/ยังไม่ผ่าน/.test(await flashT()) && await S(() => window.__fake.S.pb.t.pour_permits.pp_o.status === 'requested'), 'server refusal shown in Thai, still requested');
  await S(() => { window.__fake.S.reqs.rq1.status = 'passed'; window.__qcOnline.sync(); }); await until(() => window.__qcOnline.requests().some(r => r.id === 'rq1' && r.status === 'passed')); await hash('#/docs/concrete/pp_o'); await until(() => !!document.querySelector('[data-act="approve"]'));
  await act('approve'); await okBtn();
  ok(await until(() => window.__fake.S.pb.t.pour_permits.pp_o.status === 'approved'), 'hold point passed → approved');
  await until(() => !!document.querySelector('[data-act="cast"]')); await act('cast'); await okBtn();
  ok(await until(() => document.querySelectorAll('.qdc-set').length === 2), 'cast cylinders: 7 and 28-day sets');
  ok(/ต้องการ 182/.test(await sheetText()) && /ต้องการ 280/.test(await sheetText()), 'targets 182 (7 d) and 280 (28 d)');
  const set7 = page.locator('.qdc-set').first();
  for (const [i, v] of [[1, '185'], [2, '190'], [3, '200']]) await set7.locator('input[aria-label="ก้อนที่ ' + i + '"]').fill(v);
  await set7.locator('button', { hasText: 'บันทึกผล' }).click();
  ok(await until(() => /ผ่าน/.test(document.querySelector('.qdc-set')?.innerText || '') && /เฉลี่ย 191.7/.test(document.querySelector('.qdc-set')?.innerText || '')), '7-day average 191.7 passes');
  inject('concrete_samples', { id: 'cs_due', permit_id: 'pp_o', set_label: 'รถคันที่ 2', cast_on: '2026-01-01', age_days: 7, due_on: await S(() => { const d = new Date(Date.now() + 864e5); return d.toLocaleDateString('sv-SE'); }), specimens: 3, target: 182, tested_on: null, strengths: null, pass: null, lab: '' });
  await hash('#/docs/concrete');
  ok(await until(() => /ครบกำหนดทดสอบภายใน 7 วัน: 1 ชุด/.test(document.getElementById('qdc-due')?.innerText || '')), 'list: cylinders due card (untested sets due within 7 days)');

  console.log('\n[B2 safety: incidents + work permits]');
  await perms(['sf_report']); await hash('#/docs/incidents'); await until(() => !!document.getElementById('qdc-new'));
  await page.click('#qdc-new'); await page.waitForTimeout(300);
  ok(!(await S(() => !!document.querySelector('.qa-sheet [data-f="corrective_action"]'))), 'report form: no investigation fields');
  await fillTop('description', 'ไม้แบบหล่นจากชั้น 4 ไม่มีคนเจ็บ', 'textarea'); await save();
  ok(await until(() => /INC-0001/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'near miss reported: INC-0001');
  ok(!(await hasAct('investigate')) && !(await hasAct('close')), 'no sf_manage: no investigate/close');
  await perms(['sf_report', 'sf_manage']); await hash('#/docs/incidents'); await until(() => !!document.querySelector('.qdc-row'));
  ok(/เกือบเกิดอุบัติเหตุ/.test(await mainText()) && await S(() => /1/.test(document.querySelector('.qdc-kpis')?.innerText || '')), 'stats card');
  await page.click('.qdc-row'); await page.waitForTimeout(400);
  await act('close'); await okBtn();
  ok(/มาตรการแก้ไข/.test(await flashT()), 'closing without a corrective action is refused (Thai)');
  await S(() => [...document.querySelectorAll('.qa-sheet')].pop().remove()); await page.waitForTimeout(200);
  await act('edit'); await top().locator('[data-f="corrective_action"] textarea').fill('ติดตาข่ายกันตก'); await save('edit');
  await until(() => !!document.querySelector('[data-act="close"]')); await act('close'); await okBtn();
  ok(await until(() => /ปิดแล้ว/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'closed after the corrective action');
  await hash('#/docs/permits'); await until(() => !!document.getElementById('qdc-new'));
  await page.click('#qdc-new'); await page.waitForTimeout(300); await fillTop('location', 'หลังคา');
  await top().locator('[data-f="valid_to"] input').fill(await S(() => { const d = new Date(Date.now() + 9 * 864e5); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T10:00'; }));
  ok(await top().locator('[data-f="checklist"] .qdc-chk').count() >= 3, 'checklist for work at height');
  await save(); ok(/ไม่เกิน 7 วัน/.test(await flashT()), 'more than 7 days refused');
  await top().locator('[data-f="valid_to"] input').fill(await S(() => { const d = new Date(Date.now() + 864e5); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T10:00'; }));
  await top().locator('[data-f="checklist"] .qdc-chk input').first().check(); await save();
  ok(await until(() => /PTW-0001/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'PTW-0001 requested');
  ok(!(await hasAct('approve')) && await hasAct('cancel'), 'own permit: no approve (sf_manage), can cancel');
  inject('work_permits', { id: 'wp_o', doc_no: 'PTW-0002', permit_type: 'hot_work', location: 'ห้องเครื่อง', description: 'เชื่อม', status: 'requested', requested_by: OTHER, valid_from: new Date(Date.now() - 36e5).toISOString(), valid_to: new Date(Date.now() + 5 * 36e5).toISOString(), workers: [], checklist: {} });
  await hash('#/docs/permits/wp_o'); await until(() => !!document.querySelector('[data-act="approve"]')); await act('approve'); await okBtn();
  ok(await until(() => window.__fake.S.pb.t.work_permits.wp_o.status === 'approved'), 'someone else’s permit approved');
  await hash('#/docs/permits'); ok(await until(() => [...document.querySelectorAll('.qdc-chips .qa-chip')].some(c => /มีผลอยู่ตอนนี้ 1/.test(c.textContent))), 'chip มีผลอยู่ตอนนี้ = 1');

  console.log('\n[B1.3 VO]');
  await perms(['vo_request']); await hash('#/docs/vo'); await until(() => !!document.getElementById('qdc-new'));
  await page.click('#qdc-new'); await page.waitForTimeout(300); await fillTop('title', 'ลดงานฝ้า ชั้น 2'); await save();
  ok(await until(() => /VO-0001/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '') && /รอตีราคา/.test(document.querySelector('.qa-sheet[data-qd]').innerText)), 'VO-0001 รอตีราคา');
  await act('price'); await top().locator('[data-f="amount"] input').fill('-5000'); await okBtn();
  ok(await until(() => window.__fake.S.pb.t.variations && Object.values(window.__fake.S.pb.t.variations)[0].status === 'priced'), 'requester prices it (−5,000)');
  ok(!(await hasAct('approve')), 'no vo_approve: no approve');
  await perms(['vo_request', 'vo_approve']); const voId = await S(() => Object.keys(window.__fake.S.pb.t.variations)[0]);
  await hash('#/docs/vo/' + voId); await page.waitForTimeout(300);
  ok(!(await hasAct('approve')), 'own request: no approve even with vo_approve');
  await setRow('variations', voId, { requested_by: OTHER }); await hash('#/docs/vo/' + voId); await until(() => !!document.querySelector('[data-act="approve"]'));
  await act('approve'); ok(await until(id => window.__fake.S.pb.t.variations[id].status === 'approved', voId), 'approved by another person');
  await hash('#/docs/vo'); ok(await until(() => /−5,000\.00 บาท/.test(document.querySelector('.qdc-kpis')?.innerText || '')), 'register total shows the omission');

  console.log('\n[B3 transmittals]');
  await perms([]); await hash('#/docs/transmittals'); await page.waitForTimeout(300); ok(!(await S(() => !!document.getElementById('qdc-new'))), 'no tr_send: no create');
  await perms(['tr_send']); await hash('#/docs/transmittals'); await until(() => !!document.getElementById('qdc-new'));
  await page.click('#qdc-new'); await page.waitForTimeout(300); await fillTop('subject', 'ส่งแบบขยายบันได');
  const it = top().locator('[data-f="items"]'); await it.locator('button', { hasText: 'เพิ่มแถว' }).click(); await it.locator('input[aria-label="ชื่อเอกสาร แถว 1"]').fill('A-501'); await save();
  ok(await until(() => /ร่าง \(ยังไม่มีเลขที่\)/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'draft has no number');
  await act('issue'); ok(await until(() => /TR-0001/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'issued: TR-0001');
  await act('void'); await okBtn(); ok(/เหตุผล/.test(await flashT()), 'void needs a reason');
  await top().locator('textarea').fill('ส่งผิดชุด'); await okBtn();
  ok(await until(() => /ยกเลิก/.test(document.querySelector('.qa-sheet[data-qd] .qdc-l1')?.innerText || '')) && /TR-0001/.test(await sheetText()), 'void keeps the number');

  console.log('\n[B1.5 meetings]');
  await perms(['mt_manage']); await hash('#/docs/meetings'); await until(() => !!document.getElementById('qdc-new'));
  await page.click('#qdc-new'); await page.waitForTimeout(300); await save();
  ok(await until(() => /ครั้งที่ 1/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'meeting no. 1 (draft)');
  await act('add-item'); await top().locator('[data-f="body"] textarea').fill('ส่งแผนเทพื้นชั้น 4');
  await S(me => { const s = [...document.querySelectorAll('.qa-sheet')].pop().querySelector('[data-f="owner_id"] select'); s.value = me; }, await S(() => window.__fake.ME));
  await okBtn(); ok(await until(() => document.querySelectorAll('.qdc-item').length === 1), 'action item added');
  await act('issue'); await S(() => document.getElementById('qc-ask-ok')?.click());
  ok(await until(() => /ออกรายงานแล้ว/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'issued');
  ok(!(await hasAct('add-item')), 'issued: content locked');
  await hash('#/docs/meetings'); ok(await until(() => !!document.getElementById('qdc-myact')), 'งานจากที่ประชุมของฉัน card');
  await page.click('#qdc-new'); await page.waitForTimeout(300); await save();
  ok(await until(() => /ครั้งที่ 2/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '') && /งานยกมาจากครั้งก่อน \(1\)/.test(document.querySelector('.qa-sheet[data-qd]').innerText)), 'meeting 2 carries the open action');
  await page.locator('.qdc-item [data-st="done"]').first().click();
  ok(await until(() => Object.values(window.__fake.S.pb.t.meeting_items).some(i => i.carried_from && i.status === 'done')), 'owner ticks it done');

  console.log('\n[B1.8 delays]');
  await perms(['dl_record', 'dl_approve']); await hash('#/docs/delays'); await until(() => !!document.getElementById('qdc-new'));
  await page.click('#qdc-new'); await page.waitForTimeout(300); await fillTop('title', 'ฝนตกทั้งวัน'); await save();
  ok(await until(() => /DLY-0001/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'DLY-0001 recorded');
  await act('claim'); await okBtn(); ok(await until(() => /ยื่นขอขยายเวลา/.test(document.querySelector('.qa-sheet[data-qd] .qdc-l1')?.innerText || '')), 'claimed');
  ok(!(await hasAct('grant')), 'own record: no grant');
  await hash('#/docs/delays'); ok(await until(() => /สรุปตามเหตุ/.test(document.querySelector('#qa-main').innerText) && /ฝนตก · 1 ครั้ง/.test(document.querySelector('#qa-main').innerText)), 'summary by cause');

  console.log('\n[B1.4 payment claims]');
  await S(() => { const w = window.__fake.S.w; w.plan.t1 = { id: 't1', project_id: 'p1', name: 'งานฐานราก', wbs: '1', weight: 100000, pct: 50, position: 1, preds: [] }; });
  await perms(['pay_claim']); await hash('#/docs'); ok(await until(() => !!document.querySelector('a[data-mod="claims"]')), 'เบิกงวด shown to pay_claim');
  await hash('#/docs/claims'); await until(() => !!document.getElementById('qdc-new')); await page.click('#qdc-new'); await page.waitForTimeout(300);
  await top().locator('button.pri').click();
  ok(await until(() => /งวดที่ 1/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '') && /50,000/.test(document.querySelector('.qa-sheet[data-qd]').innerText)), 'claim 1 from the plan: 100,000 × 50% = 50,000');
  await act('submit'); await okBtn(); ok(await until(() => /รอรับรอง/.test(document.querySelector('.qa-sheet[data-qd] .qdc-l1')?.innerText || '')), 'submitted');

  console.log('\n[B4 warranty (staff)]');
  await perms(['wt_manage']); await hash('#/docs/warranty'); await until(() => !!document.getElementById('qdc-new'));
  await page.click('#qdc-new'); await page.waitForTimeout(300); await fillTop('unit_label', 'บ้าน A12'); await fillTop('description', 'น้ำรั่วใต้ซิงก์', 'textarea'); await save();
  ok(await until(() => /WTY-0001/.test(document.querySelector('.qa-sheet[data-qd]')?.innerText || '')), 'phone report: WTY-0001');
  await act('acknowledge'); await okBtn(); ok(await until(() => /รับเรื่องแล้ว/.test(document.querySelector('.qa-sheet[data-qd] .qdc-l1')?.innerText || '')), 'acknowledged');
  await perms([]); await hash('#/docs/warranty'); await until(() => !!document.querySelector('.qdc-row')); await page.click('.qdc-row'); await page.waitForTimeout(400);
  ok(!(await hasAct('acknowledge')) && !(await hasAct('close')) && !(await S(() => !!document.querySelector('.qdc-wl'))), 'no wt_manage: no actions, no links');

  console.log('\n[phone 390×844]');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const h of ['#/docs', '#/docs/submittals', '#/docs/daily', '#/docs/concrete/pp_o', '#/docs/transmittals']) { await hash(h); await page.waitForTimeout(400); ok(await noSideways(), 'no sideways scroll: ' + h); }
  ok(await S(() => getComputedStyle(document.querySelector('.qdc-row')).backgroundColor === 'rgb(255, 255, 255)'), 'rows are white cards');
  await hash('#/docs/concrete/pp_o'); await until(() => !!document.querySelector('.qa-sheet[data-qd]'));
  ok(await S(() => [...document.querySelectorAll('.qa-sheet[data-qd] button, .qdc-row')].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().height >= 40)), 'touch targets ≥ 40–44 px in the detail');
  await page.setViewportSize({ width: 1440, height: 900 });

  console.log('\n[offline mode explains itself]');
  const p2 = await (await browser.newContext()).newPage();
  await p2.addInitScript(() => { try { localStorage.setItem('qa-welcomed', '1'); } catch (e) {} });
  await p2.goto(BASE + 'index.html#/docs', { waitUntil: 'networkidle' }); await p2.waitForTimeout(1500);
  await p2.evaluate(() => { location.hash = '#/docs/rfi'; }); await p2.waitForTimeout(600);
  ok(/ใช้ได้ในโหมดออนไลน์เท่านั้น/.test(await p2.evaluate(() => document.querySelector('#qa-main')?.innerText || '')), 'offline: short explanation instead of the module');

  ok(!errs.length, 'no page errors / native dialogs' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error', e); process.exit(1); });
