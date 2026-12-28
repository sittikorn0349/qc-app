// Run: python3 -m http.server 8911 (repo root); node tests/phase1-online.e2e.js [path]
// Migration 041 in the app itself (043–048: phase1b-online.e2e.js): the real client against the real migrations (fixtures/pg-bridge.js), one browser per person.
const { chromium } = require('playwright');
const { open, person } = require('./fixtures/pg-bridge.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const uid = n => '00000000-0000-0000-0000-0000000000' + n;
const U = { pm: uid('01'), qc: uid('02'), qc2: uid('03'), fm: uid('04') }, NAME = { pm: 'สมชาย PM', qc: 'วิภา ตรวจ', qc2: 'กมล ตรวจ', fm: 'บุญมี โฟร์แมน' };

(async () => {
  let pass = 0, fail = 0;
  const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m, d === undefined ? '' : JSON.stringify(d).slice(0, 600)); } };
  const srv = await open(), { db, one } = srv, browser = await chromium.launch(), pages = {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async (f, ms = 12000) => { const t = Date.now(); for (;;) { let v = false; try { v = await f(); } catch (e) {} if (v) return v; if (Date.now() - t > ms) return false; await sleep(150); } };
  const as = (u, s, a) => db.transaction(async tx => { await tx.exec(`select set_config('request.jwt.claim.sub','${u}',true); set local role authenticated`); return (await tx.query(s, a)).rows; });
  const go = async (k, project) => { pages[k] = await person(browser, srv, U[k], k + '@example.com', project, BASE); pages[k].setDefaultTimeout(9000); await until(() => pages[k].evaluate(() => !!(window.__qcOnline && window.__qcOnline.role()))); return pages[k]; };
  const sync = async p => { await p.evaluate(() => window.__qcOnline.sync()); return until(() => p.evaluate(() => window.__qcSync().state === 'ok'), 15000); };
  const text = (p, sel) => p.evaluate(s => (document.querySelector(s) || {}).textContent || '', sel || '#qa-main');
  const show = async (p, h) => { await p.evaluate(x => { location.hash = '#/'; location.hash = x; }, h); await p.waitForTimeout(700); return text(p); };
  const has = (p, re, ms) => until(async () => re.test(await text(p)), ms || 6000);
  async function sign(p, d) {
    await show(p, '#/tasks/sign/' + d); await p.locator('.u2-ft .pri').click(); await p.waitForTimeout(400);
    const c = p.locator('.u2-pg canvas:visible'); if (!await c.count()) throw new Error('no pad: ' + await text(p));
    await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox();
    await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 140, b.y + 80, { steps: 4 }); await p.mouse.up();
    await p.check('.u2-ck input'); await p.locator('.u2-ft .pri').click(); await p.waitForTimeout(400); await p.locator('.u2-ft .pri').click(); await p.waitForTimeout(400);
    await sync(p); return until(() => one(`select signed_at is not null from inspections where id=$1`, [d]));
  }
  async function report(p, docno, items, meta) {
    const d = await p.evaluate(async ([no, its, x]) => {
      const d2 = await window.claude.use('db'), u = window.__qcOnline.uid();
      const doc = { v: 2, kind: 'inspection', meta: Object.assign({ docno: no, project: 'อาคาร A', work: 'งานเหล็กเสริม', date: '2026-12-25' }, x || {}), sign: {}, summary: '', remarks: '',
        items: its.map((t, i) => Object.assign({ id: 'i' + i, loc: 'ชั้น 1 · เสา C' + i, chk: 'ระยะหุ้มเหล็ก', note: '', cat: '', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '', asg: '', due: '' }, t)), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), rev: 0, folder: '', deletedAt: '' };
      const nid = 'rep_' + no.replace(/\W/g, ''); await d2.collection('data/users/' + u).doc(nid).set(doc); return nid;
    }, [docno, items, meta]);
    await sync(p); return d;
  }
  const errs = () => Object.keys(pages).filter(k => k !== 'v').map(k => pages[k]).flatMap(p => p.errs);
  try {
    for (const k in U) await db.query(`insert into auth.users(id, email, raw_user_meta_data) values ($1,$2,$3)`, [U[k], k + '@example.com', { full_name: NAME[k] }]);
    await db.query(`update profiles set joined = true`); await db.query(`update profiles set org_role='admin' where id=$1`, [U.pm]);
    const P = (await as(U.pm, `insert into projects(name) values ('อาคาร A') returning id`))[0].id;
    for (const [k, role] of [['qc', 'inspector'], ['qc2', 'inspector'], ['fm', 'foreman']]) await as(U.pm, `insert into project_members(project_id, user_id, role) values ($1,$2,$3)`, [P, U[k], role]).catch(async () => { const r = await one(`select id from roles where base=$1 order by position limit 1`, [role]); await as(U.pm, `select set_member_roles($1,$2,$3)`, [P, U[k], [r]]); });
    const pm = await go('pm', P), qc = await go('qc', P), fm = await go('fm', P);

    console.log('[041 revision, code, evidence file, public page]');
    const d1 = await report(qc, 'QC-1', [{ res: 'ok' }, { res: 'fix', note: 'ระยะน้อย' }]);
    ok(await sign(qc, d1), 'signed');
    const c1 = await until(() => one(`select code from evidence_seals where inspection_id=$1`, [d1]));
    ok(c1 && /รหัสยืนยันเอกสาร [0-9A-F]{4}-/.test(await show(qc, '#/reports/view/' + d1)) || await has(qc, /รหัสยืนยันเอกสาร [0-9A-F]{4}-/), 'the report shows its code');
    await show(qc, '#/reports/revise/' + d1); await qc.locator('.u2-pg textarea').nth(0).fill('ตำแหน่ง'); await qc.locator('.u2-pg textarea').nth(1).fill('พิมพ์ผิด'); await qc.locator('.u2-ft .pri').click();
    ok(await until(() => /tasks\/check\//.test(qc.url())), 'a revision is started'); const d2 = decodeURIComponent(qc.url().split('/').pop()); await sync(qc);
    ok(await until(() => one(`select revision_of from inspections where id=$1`, [d2])) === d1 && await one(`select superseded_by is null from inspections where id=$1`, [d1]), 'the server knows what it revises; the original still counts');
    ok(await one(`select count(distinct defect_id)::int from inspection_items where res='fix'`) === 1, 'the open point is one defect, not two');
    ok(!/แทนฉบับนี้แล้ว/.test(await show(qc, '#/reports/all/' + d1)) && /ทำฉบับแก้ไขต่อ/.test(await text(qc)), 'until it is signed the original is not called replaced, and the draft is found again');
    ok(await sign(qc, d2), 'the revision is signed'); await sync(qc); await sync(pm);
    ok(/แทนฉบับนี้แล้ว/.test(await show(pm, '#/reports/all/' + d1)), 'now the original says it is replaced');
    const pdf = await qc.evaluate(async id => { const b = await window.__qcRep.file('full', window.__qcGetDoc(id), id); return { n: b.size, html: window.__qcLastPlanPages }; }, d1); ok(pdf.n > 5000, 'its PDF is made');
    ok(/มีรายงาน|รอบ 1/.test(await show(pm, '#/reports/proof/' + d2)) && await has(pm, /รหัสยืนยันเอกสาร [0-9A-F]{4}-/), 'the evidence file has a code of its own', await text(pm));
    const cf = await one(`select code from evidence_seals where kind='file'`), size = await pm.evaluate(() => new Promise(r => { const f = QCU.saveBlob; QCU.saveBlob = (b, n) => { QCU.saveBlob = f; r([b.size, n]); }; document.querySelector('.u2-ft .pri').click(); }));
    ok(size[0] > 5000 && /^แฟ้มหลักฐาน-QC-1/.test(size[1]), 'and is saved as one PDF', size);
    const v = await person(browser, srv, null, '', '', BASE); pages.v = v;
    const look = async c => { await v.goto(BASE + 'verify.html?c=' + c); await until(async () => !/กำลังตรวจ/.test(await text(v, '#out')) && await text(v, '#out')); return text(v, '#out'); };
    let t = await look(c1); ok(/ถูกแทนด้วยฉบับใหม่แล้ว/.test(t) && /QC-1-R1/.test(t) && /วิภา/.test(t), 'anyone can see that the first one is replaced', t);
    await v.locator('a.b').first().click(); ok(await until(async () => /เป็นฉบับล่าสุด/.test(await text(v, '#out'))), 'and go on to the one in force', await text(v, '#out'));
    t = await look(cf); ok(/แฟ้มหลักฐาน/.test(t) && /เป็นฉบับล่าสุด/.test(t), 'the file too', t); t = await look('0000-0000-0000'); ok(/ไม่พบรหัสนี้/.test(t), 'a wrong code says so and what to do');

    ok(!errs().length, 'no page errors', errs());
  } catch (e) { fail++; console.log('  ✗ stopped:', e.stack.split('\n').slice(0, 4).join('\n')); }
  console.log(`\n${pass} passed, ${fail} failed`); if (srv.log.length && process.env.LOG) console.log(srv.log.slice(-20));
  await browser.close(); process.exit(fail ? 1 : 0);
})();
