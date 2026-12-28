// Run: python3 -m http.server 8911 (repo root); node tests/drawset-sync.e2e.js [path]
// Migration 040: a drawing set confirmed on one device shows on the others. The real client against the real migrations
// (fixtures/pg-bridge.js), one browser per person: import, open elsewhere, new edition, two people at once, no signal, rights.
const { chromium } = require('playwright');
const { open, person } = require('./fixtures/pg-bridge.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const uid = n => '00000000-0000-0000-0000-0000000000' + n, U = { pm: uid('01'), qc: uid('02'), fm: uid('04'), out: uid('09') };
(async () => {
  let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const srv = await open(), { db, one } = srv, browser = await chromium.launch(), pages = [];
  const until = async (f, ms = 15000) => { const t = Date.now(); for (;;) { let v = false; try { v = await f(); } catch (e) {} if (v) return v; if (Date.now() - t > ms) return false; await new Promise(r => setTimeout(r, 150)); } };
  const as = async (u, sql, p = []) => { try { return await db.transaction(async tx => { await tx.exec(`select set_config('request.jwt.claim.sub','${u}',true); set local role authenticated`); return { rows: (await tx.query(sql, p)).rows }; }); } catch (e) { return { err: e.message, rows: [] }; } };
  const card = p => p.evaluate(() => (document.querySelector('.qa-ds') || {}).textContent || '');
  const drawings = async p => { await p.evaluate(() => { location.hash = '#/'; }); await p.waitForTimeout(150); await p.evaluate(() => { location.hash = '#/drawings'; }); await until(() => p.$('.qa-ds')); };
  const go = async (k, project) => { const p = await person(browser, srv, U[k], k + '@example.com', project, BASE); pages.push(p); p.setDefaultTimeout(8000); p.on('dialog', d => d.accept());
    await until(() => p.evaluate(() => !!(window.__qcOnline && window.__qcOnline.role() && window.__qcOnline.v() >= 40))); await drawings(p); return p; };
  const pdf = (p, list) => p.evaluate(async l => {
    await new Promise((y, n) => { if (window.jspdf) return y(); const s = document.createElement('script'); s.src = './libs/jspdf.umd.min.js'; s.onload = y; s.onerror = n; document.head.appendChild(s); });
    const d = new window.jspdf.jsPDF({ unit: 'mm', format: 'a3', orientation: 'landscape' });
    l.forEach((x, i) => { if (i) d.addPage('a3', 'landscape'); d.rect(10, 10, 400, 277); if (!x[0]) { d.setFontSize(22); d.text('DRAWING LIST', 160, 40); return; }
      if (x[2]) d.rect(60, 60, 120, 90); d.setFontSize(9); d.text('DRAWING TITLE', 352, 250); d.setFontSize(12); d.text(x[1], 352, 258); d.setFontSize(8); if (x[2]) d.text(x[2], 385, 270); d.text('DWG NO', 352, 270); d.setFontSize(18); d.text(x[0], 375, 280); });
    return d.output('datauristring').split(',')[1]; }, list);
  async function load(p, btn, name, list) { const b = await pdf(p, list); await p.click(`.qa-ds button:has-text("${btn}")`); await p.waitForSelector('.qds input[type=file]');
    await p.setInputFiles('.qds input[type=file]', { name, mimeType: 'application/pdf', buffer: Buffer.from(b, 'base64') });
    await p.waitForSelector('.qds-foot button:has-text("ยืนยันทั้งชุด")', { timeout: 20000 }); }
  const confirm = async p => { await p.click('.qds-foot button:has-text("ยืนยันทั้งชุด")'); await until(async () => !(await p.$('.qds-back'))); };
  const picks = async p => { await p.click('.qa-ds button:has-text("ดูแบบในชุด")'); await p.waitForSelector('.qds .qds-pick'); return p.evaluate(() => [...new Set([...document.querySelectorAll('.qds .qds-pick')].map(b => b.textContent))]); };
  const big = (p, no) => until(() => p.evaluate(n => { const i = document.querySelector(`.qds img[alt^="${n}"][style*="background"]`); return i && i.naturalWidth > 1000; }, no));
  const shut = async p => { for (let i = 0; i < 3 && await p.$('.qds-back'); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); } };
  const minute = p => p.evaluate(() => { const n = Date.now, o = (window.__ff = (window.__ff || 0) + 61e3); if (!window.__now) window.__now = n; const r = window.__now; Date.now = () => r.call(Date) + o; });
  try {
    for (const k in U) await db.query(`insert into auth.users(id, email, raw_user_meta_data) values ($1,$2,$3)`, [U[k], k + '@example.com', { full_name: k }]);
    await db.query(`update profiles set joined = true`); await db.query(`update profiles set org_role='admin' where id=$1`, [U.pm]);
    const P = (await as(U.pm, `insert into projects(name) values ('อาคาร A') returning id`)).rows[0].id;
    const P2 = (await as(U.pm, `insert into projects(name) values ('อาคาร B') returning id`)).rows[0].id;
    await db.query(`insert into project_members(project_id,user_id,role) values ($1,$2,'pm'),($1,$3,'foreman'),($1,$4,'foreman'),($5,$2,'pm'),($5,$6,'pm') on conflict do nothing`, [P, U.pm, U.qc, U.fm, P2, U.out]);
    await db.query(`delete from member_roles where project_id=$1 and user_id=any($2)`, [P, [U.qc, U.fm]]);
    await db.query(`insert into member_roles(project_id,user_id,role_id) values ($1,$2,'qc'),($1,$3,'foreman'),($1,$4,'pm') on conflict do nothing`, [P, U.qc, U.fm, U.pm]);

    console.log('[imported on one device, open on another]');
    const qc = await go('qc', P), fm = await go('fm', P);
    ok(/ยังไม่มีชุดแบบ/.test(await card(fm)) && !(await fm.$('.qa-ds button')), 'a foreman without a set is told who imports it, and has no import button');
    await load(qc, 'นำเข้าแบบเต็มเล่ม', 'set.pdf', [['', ''], ['S1-01', 'FOUNDATION PLAN'], ['S1-02', '1ST FLOOR STRUCTURAL PLAN'], ['A2-02A', '1ST FLOOR PLAN']]); await confirm(qc);
    ok(await until(async () => /3 แผ่น.*ทุกคนในโครงการเปิดดูได้/.test(await card(qc))), 'QC engineer confirms: sent, 3 sheets: ' + await card(qc));
    ok(await one(`select version*100+sheets from drawing_sets where project_id='${P}'`) === 103, 'server holds version 1 with 3 sheets');
    await minute(fm); await drawings(fm);
    ok(await until(async () => /3 แผ่น/.test(await card(fm))), 'the foreman\'s phone shows the set: ' + await card(fm));
    let l = await picks(fm); ok(l.length === 3 && l.some(t => /S1-02/.test(t) && /1ST FLOOR/.test(t)), 'same sheets, numbers and names in the picker');
    ok(await fm.evaluate(() => [...document.querySelectorAll('.qds-pick img')].every(i => /^data:image/.test(i.src))), 'with their small pictures');
    await fm.click('.qds .qds-pick:has-text("S1-01")'); ok(await big(fm, 'S1-01'), 'the sheet opens large from the other device\'s PDF'); await shut(fm);
    const calls = srv.call; let down = 0; srv.call = (u, r) => { if (r.kind === 'blob') down++; return calls(u, r); };
    await picks(fm); await fm.click('.qds .qds-pick:has-text("S1-02")'); ok(await big(fm, 'S1-02') && down === 0, 'the PDF is kept: another sheet needs no second download'); await shut(fm);
    ok(!(await fm.$('.qa-ds button:has-text("นำเข้า")')) && !(await fm.$('.qa-ds button:has-text("ตรวจ")')), 'a foreman can only look');

    console.log('[corrected and a new edition from another person]');
    const pm = await go('pm', P); ok(await until(async () => /3 แผ่น/.test(await card(pm))), 'PM sees it at once');
    await pm.click('.qa-ds button:has-text("ตรวจการคัดแยก")'); await pm.waitForSelector('.qds-card');
    await pm.evaluate(() => { const i = [...document.querySelectorAll('.qds-card')].find(c => c.querySelector('input[aria-label="เลขแบบ"]').value === 'S1-01').querySelector('input[aria-label="ชื่อแผ่น"]'); i.value = 'แปลนฐานราก'; i.dispatchEvent(new Event('change')); });
    await confirm(pm); ok(await until(async () => await one(`select version from drawing_sets where project_id='${P}'`) === 2), 'PM corrects a name: version 2');
    ok(await until(async () => /ทุกคน/.test(await card(pm))), 'sent');
    await load(pm, 'นำเข้าฉบับใหม่ทั้งเล่ม', 'set-b.pdf', [['S1-01', 'FOUNDATION PLAN'], ['S1-02', '1ST FLOOR STRUCTURAL PLAN', 'REV. B'], ['S1-03', '2ND FLOOR STRUCTURAL PLAN']]);
    const cmp = await pm.evaluate(() => document.querySelector('.qds-cmp').textContent);
    ok(/เปลี่ยน 1 · เหมือนเดิม 1 · ใหม่ 1 · หายไป 1/.test(cmp), 'compared with the set another device imported: ' + cmp);
    await pm.click('.qds-miss input[type=checkbox]'); await confirm(pm);
    ok(await until(async () => await one(`select version from drawing_sets where project_id='${P}'`) === 3), 'version 3');
    await minute(fm); await drawings(fm); l = await picks(fm);
    ok(l.length === 3 && l.some(t => /S1-01/.test(t) && /แปลนฐานราก/.test(t)) && l.some(t => /S1-03/.test(t)) && !l.some(t => /A2-02A/.test(t)), 'the foreman gets the new edition, the corrected name, and not the cancelled sheet: ' + l.join(' | '));
    await fm.click('.qds .qds-pick:has-text("S1-02")'); await big(fm, 'S1-02');
    ok((await fm.$$('.qds select[aria-label="ฉบับของแบบ"] option')).length === 2, 'the changed sheet offers its earlier edition');
    await fm.selectOption('.qds select[aria-label="ฉบับของแบบ"]', '1'); ok(await until(() => fm.evaluate(() => /ห้ามใช้ก่อสร้าง/.test(document.querySelector('.qds').textContent))) && await big(fm, 'S1-02'), 'which opens, marked as old'); await shut(fm);
    await picks(fm); await fm.click('.qds .qds-pick:has-text("S1-01")'); await big(fm, 'S1-01'); ok(!(await fm.$('.qds select[aria-label="ฉบับของแบบ"]')), 'an unchanged sheet has no earlier edition'); await shut(fm);
    ok(await one(`select count(*)::int from drawings where project_id='${P}'`) === 4 && await one(`select count(*)::int from drawing_revisions`) === 6, 'nothing deleted on the server');

    console.log('[two people at once]');
    await qc.evaluate(() => { window.__hold = window.QCDrawset.getSet(window.__qcOnline.project()); });
    await qc.evaluate(async () => { const D = window.QCDrawset, p = window.__qcOnline.project(), s = await D.getSet(p); s.sheets.find(x => x.sheetNo === 'S1-02').name = 'ของ QC'; await D.putSet(s); localStorage.setItem('qc-drawset-st:' + p, JSON.stringify({ v: 1, up: 1 })); });   /* confirmed on version 1, not sent */
    await minute(qc); await drawings(qc);
    ok(await until(async () => /คนอื่นส่งชุดแบบที่ใหม่กว่า/.test(await card(qc))), 'QC, still on version 1 with an unsent set, is told: ' + await card(qc));
    ok(await qc.evaluate(() => window.QCDrawset.share(window.__qcOnline.project()).then(() => false, e => /changed/.test(e.message))), 'sending it as if nothing happened is refused');
    ok(await one(`select version from drawing_sets where project_id='${P}'`) === 3, 'and nothing was overwritten');
    await qc.click('.qa-ds button:has-text("ใช้ชุดในระบบแทน")'); ok(await until(async () => /3 แผ่น.*ทุกคน/.test(await card(qc))), 'QC takes the server\'s set: ' + await card(qc));
    ok((await picks(qc)).some(t => /S1-03/.test(t)), 'with the new sheet'); await shut(qc);

    console.log('[sending fails, then works]');
    srv.call = (u, r) => r.kind === 'rpc' && r.fn === 'save_drawing_set' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : calls(u, r);
    await qc.click('.qa-ds button:has-text("ตรวจการคัดแยก")'); await qc.waitForSelector('.qds-card'); await confirm(qc);
    ok(await until(async () => /อยู่ในเครื่องนี้เท่านั้น/.test(await card(qc))), 'the card says it is only on this device');
    srv.call = calls; await qc.click('.qa-ds button:has-text("ส่งให้ทุกเครื่อง")');
    ok(await until(async () => await one(`select version from drawing_sets where project_id='${P}'`) === 4) && await until(async () => /ทุกคน/.test(await card(qc))), 'one press sends it');
    srv.call = (u, r) => u === U.fm ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : calls(u, r);
    l = await picks(fm); await fm.click('.qds .qds-pick:has-text("S1-02")'); ok(l.length === 3 && await big(fm, 'S1-02'), 'without a signal the foreman still opens what was opened before'); await shut(fm); srv.call = calls;

    console.log('[rights on the server]');
    const path = await one(`select asset from drawing_files where project_id='${P}' limit 1`), see = async u => (await as(u, `select 1 from storage.objects where name=$1`, [path])).rows.length;
    ok(await see(U.fm) === 1 && await see(U.out) === 0, 'members can open the PDF, an outsider cannot');
    ok((await as(U.out, `select 1 from drawing_files union all select 1 from drawing_sets union all select 1 from drawings union all select 1 from drawing_revisions`)).rows.length === 0 && (await as(U.out, `select drawing_set($1) s`, [P])).rows[0].s === null, 'an outsider reads nothing');
    const save = (u, p, v, f, s) => as(u, `select save_drawing_set($1,$2,$3::jsonb,$4::jsonb)`, [p, v, JSON.stringify(f), JSON.stringify(s)]);
    ok(/not allowed/.test((await save(U.fm, P, 4, [], [])).err) && /not allowed/.test((await save(U.out, P, 4, [], [])).err), 'a foreman and an outsider cannot save a set');
    ok(/not your file/.test((await save(U.out, P2, 0, [{ id: 'x', asset: path }], [])).err), 'someone else\'s file cannot be pulled into another project');
    const sid = await one(`select id from drawings where project_id='${P}' limit 1`);
    ok(/another project/.test((await save(U.out, P2, 0, [{ id: 'x', asset: U.out + '/abc123' }], [{ id: sid, file: 'x', page: 1 }])).err), 'nor a sheet of another project');
    ok((await as(U.pm, `insert into drawing_files(project_id,id,asset) values ($1,'z',$2)`, [P, path])).err && (await as(U.pm, `update drawing_sets set version=99 where project_id=$1`, [P])).err, 'files and version are not written directly');
    ok((await as(U.out, `insert into drawing_rules(prefix,discipline) values ('Z','ไฟฟ้า')`)).err && !(await as(U.pm, `insert into drawing_rules(prefix,discipline) values ('Z','ไฟฟ้า')`)).err, 'the company list of prefixes is for the admin');
    const errs = pages.flatMap(p => p.errs); ok(!errs.length, 'no page errors' + (errs[0] ? ' — ' + errs[0] : ''));
  } catch (e) { fail++; console.log('  ✗ stopped:', e.stack.split('\n').slice(0, 4).join('\n')); console.log(srv.log.slice(-5)); }
  await browser.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
