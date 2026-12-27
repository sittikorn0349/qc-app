// Run: python3 -m http.server 8911 (repo root); node tests/ui2-phase0.e2e.js [path]
// The new front end on a server with migrations 034–038: signing, rechecks and hold points go through the server's own steps.
const { chromium } = require('playwright');
const { open, person } = require('./fixtures/pg-bridge.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const U = { pm: '00000000-0000-0000-0000-000000000001', qc: '00000000-0000-0000-0000-000000000002', fm: '00000000-0000-0000-0000-000000000004' }, NAME = { pm: 'สมชาย PM', qc: 'วิภา ตรวจ', fm: 'บุญมี โฟร์แมน' };
(async () => {
  let pass = 0, fail = 0;
  const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m, x === undefined ? '' : JSON.stringify(x)); } };
  const srv = await open(), { db, one } = srv, browser = await chromium.launch(), errs = [];
  const until = async (f, ms = 12000) => { const t = Date.now(); for (;;) { let v = false; try { v = await f(); } catch (e) {} if (v) return v; if (Date.now() - t > ms) return false; await new Promise(r => setTimeout(r, 150)); } };
  const enter = async (k, project) => { const p = await person(browser, srv, U[k], k + '@example.com', project, BASE); p.on('pageerror', e => errs.push(e.message));
    await p.evaluate(() => { localStorage.setItem('qa-ui', 'new'); localStorage.setItem('qa-welcomed', '1'); }); await p.reload(); await until(() => p.evaluate(() => !!(window.__qcOnline && window.__qcOnline.role() && window.__qcApp.ui2))); return p; };
  const sync = async p => { await p.evaluate(() => window.__qcOnline.sync()); await until(() => p.evaluate(() => window.__qcSync().state === 'ok'), 15000); await p.waitForTimeout(300); };
  const go = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(700); };
  const text = p => p.$eval('#qa .qa-main', e => e.innerText), next = async p => { await p.click('.u2-ft .pri'); await p.waitForTimeout(700); };
  const pen = async p => { const c = p.locator('.u2-pg canvas:visible'); await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox(); await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 150, b.y + 80, { steps: 4 }); await p.mouse.up(); };
  const me = async p => { await next(p); await pen(p); await p.check('.u2-ck input'); await next(p); };
  const report = async (p, no, its, meta) => { const d = await p.evaluate(async ([no, its, meta]) => { const store = await window.claude.use('db'), id = 'rep_' + no.replace(/\W/g, ''), at = new Date().toISOString();
      await store.collection('data/users/' + window.__qcOnline.uid()).doc(id).set({ v: 2, kind: 'inspection', meta: Object.assign({ docno: no, project: 'อาคาร A', work: 'เหล็กเสา ชั้น 1', date: at.slice(0, 10) }, meta), sign: {}, summary: '', remarks: '', createdAt: at, updatedAt: at, rev: 1,
        items: its.map((t, i) => Object.assign({ id: 'i' + i, loc: 'เสา ชั้น 1 · C' + i, chk: 'ระยะหุ้มเหล็ก', note: '', cat: '', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }, t)) }); return id; }, [no, its, meta || {}]);
    await sync(p); await p.reload(); await until(() => p.evaluate(i => !!(window.__qcApp && window.__qcApp.ui2 && window.__qcOnline.role() && window.__qcApp.model().docs.some(d => d.id === i)), d)); await p.waitForTimeout(500); return d; };
  const row = (d, r) => db.query(`select * from inspection_signatures where inspection_id=$1 and role=$2 and voided_at is null`, [d, r]).then(x => x.rows[0]);
  try {
    for (const k in U) await db.query(`insert into auth.users(id, email, raw_user_meta_data) values ($1,$2,$3)`, [U[k], k + '@example.com', { full_name: NAME[k] }]);
    await db.query(`update profiles set joined = true`); await db.query(`update profiles set org_role='admin' where id=$1`, [U.pm]);
    const P = await db.transaction(async tx => { await tx.exec(`select set_config('request.jwt.claim.sub','${U.pm}',true); set local role authenticated`); return (await tx.query(`insert into projects(name) values ('อาคาร A') returning id`)).rows[0].id; });
    await db.query(`select set_config('request.jwt.claim.sub',$1,false)`, [U.pm]);
    await db.query(`select set_member_roles($1,$2,array['qc'])`, [P, U.qc]); await db.query(`select set_member_roles($1,$2,array['foreman'])`, [P, U.fm]); await db.query(`select set_config('request.jwt.claim.sub','',false)`);
    await db.query(`insert into channels(id,project_id,name,category,kind,position,hold) values ('z1',$1,'เสา ชั้น 1','งานโครงสร้าง','zone',1,'H')`, [P]);
    await db.query(`insert into plan_tasks(id,project_id,name,lvl,position,start,dur,pct,channel_id,cat,preds) values ('t1',$1,'เหล็กเสา ชั้น 1',0,1,current_date-1,4,50,'z1','เหล็กเสริม','[]')`, [P]);
    await db.query(`insert into plan_tasks(id,project_id,name,lvl,position,start,dur,pct,channel_id,cat,preds) values ('t2',$1,'เหล็กคาน ชั้น 1',0,2,current_date-1,4,50,'z1','เหล็กเสริม','[]')`, [P]);
    await db.query(`insert into contractors(id,project_id,name) values ('c1',$1,'บจก. ทดสอบ')`, [P]);
    await db.query(`update profiles set license_no='สย. 1', license_type='สามัญวิศวกร', license_expires=current_date-1 where id=$1`, [U.qc]);
    const qc = await enter('qc', P);

    console.log('[signing]');
    const d1 = await report(qc, 'QC-1', [{ res: 'fix', sev: 'major' }, { res: 'ok' }, { res: 'fix', sev: 'major' }]);
    await go(qc, '#/tasks/sign/' + d1); await qc.waitForTimeout(600);
    ok(/หมดอายุแล้ว · ลงนามไม่ได้/.test(await text(qc)) && !await qc.$('.u2-ft a[href$="/me"]'), 'an expired licence of the account: cannot sign', await text(qc));
    await db.query(`update profiles set license_expires=current_date+300 where id=$1`, [U.qc]); await go(qc, '#/today'); await go(qc, '#/tasks/sign/' + d1); await qc.waitForTimeout(600);
    ok(/สย\. 1/.test(await text(qc)) && /PM ยังไม่ได้ยืนยันใบอนุญาต/.test(await text(qc)), 'the licence comes from the account, and says it is not confirmed', await text(qc));
    await me(qc); await qc.click('text=อยู่แต่ไม่ยอมลงนาม'); await qc.waitForTimeout(500);
    ok(/พยาน \(ต้องมี\)/.test(await text(qc)) && !/ไม่มีพยาน/.test(await text(qc)), 'a refusal needs a witness'); await next(qc); ok(/\/no$/.test(await qc.evaluate(() => location.hash)), 'without one it stays here');
    await qc.click('.u2-pg button[data-v="*"]'); const box = qc.locator('.u2-pg input[type=text]:visible'); await box.nth(0).fill('คุณพยาน'); await box.nth(1).fill('ตัวแทนเจ้าของงาน'); await pen(qc); await next(qc); await next(qc);
    ok(await until(async () => !!await row(d1, 'inspector')), 'the signature is made by the server');
    const s = await row(d1, 'inspector'), c = await row(d1, 'contractor');
    ok(s.signer_id === U.qc && s.license_no_snap === 'สย. 1' && c.mode === 'refused' && c.witness_name === 'คุณพยาน' && /ไม่เห็นด้วย/.test(c.reason), 'who, the licence, the refusal with its witness', [s, c]);
    ok(await one(`select signed_at is not null from inspections where id=$1`, [d1]) && await one(`select sign #>> '{done,at}' from inspections where id=$1`, [d1]) && !await one(`select sign #>> '{inspector,img}' from inspections where id=$1`, [d1]), 'locked; the result keeps its time; no image in the report');
    await sync(qc); await go(qc, '#/tasks/done/' + d1); let t = await text(qc); ok(/เวลาลงนาม[\s\S]*เวลาระบบ/.test(t) && /อยู่แต่ไม่ยอมลงนาม[\s\S]*คุณพยาน/.test(t) && !await qc.$('a[href*="/tasks/sign/"]'), 'the result shows the server’s time', t);
    const d2 = await report(qc, 'QC-2', [{ res: 'ok' }]); await go(qc, '#/tasks/sign/' + d2); await me(qc); await pen(qc); await qc.locator('.u2-pg input[type=text]').first().fill('คุณช่าง'); await next(qc); await next(qc);
    ok(await until(async () => { const x = await row(d2, 'contractor'); return x && x.mode !== 'absent' && x.signer_name_snap === 'คุณช่าง' && await row(d2, 'inspector'); }), 'the contractor signs on this phone');

    console.log('\n[the server refuses]');
    const d3 = await report(qc, 'QC-3', [{ res: 'ok' }]); await go(qc, '#/tasks/sign/' + d3); await me(qc); await qc.click('text=ไม่อยู่หน้างาน'); await qc.waitForTimeout(400);
    await db.query(`update profiles set license_expires=current_date-1 where id=$1`, [U.qc]); await next(qc); await sync(qc); await go(qc, '#/today'); await go(qc, '#/tasks/done/' + d3);
    ok(!await row(d3, 'inspector') && await until(() => qc.$('a[href*="/tasks/sign/"]')), 'not signed on the server: not shown as signed', await text(qc)); await db.query(`update profiles set license_expires=current_date+300 where id=$1`, [U.qc]);

    console.log('\n[recheck of a signed report]');
    const ph = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') };
    const recheck = async (i, v, why) => { await go(qc, '#/tasks/recheck/' + d1 + '/' + i); await qc.setInputFiles('.u2-pg input[type=file]', ph); await qc.waitForTimeout(700); await qc.click('.u2-r3 [data-v=' + v + ']'); if (why) await qc.fill('.u2-pg textarea', why); await next(qc); await me(qc); await qc.click('text=ไม่อยู่หน้างาน'); await qc.fill('.u2-pg label:has-text("เหตุผลที่ไม่อยู่") input', 'ออกไปซื้อของ'); await qc.click('text=ไม่อยู่หน้างาน'); await qc.waitForTimeout(400); await next(qc); await sync(qc); };
    const it = i => db.query(`select status, rnote, cardinality(after) n from inspection_items where id=$1`, [d1 + '.' + i]).then(x => x.rows[0]);
    await recheck('i0', 'ok', 'เห็นแก้หน้างาน'); let x = await it('i0'); ok(x.status === 'approved' && x.n === 1 && /เห็นแก้หน้างาน/.test(x.rnote), 'closed with a reason, by the server, with the photo', x);
    await recheck('i2', 'bad'); x = await it('i2'); ok(x.status === 'rejected', 'not fixed yet', x);
    ok(await one(`select count(*)::int from inspections i, jsonb_object_keys(i.sign->'rx') where i.id=$1`, [d1]) === 2 && await one(`select signed_at is not null from inspections where id=$1`, [d1]), 'both rechecks are signed; the report stays locked');
    await go(qc, '#/t/' + d1 + '/i2'); ok(/ตรวจซ้ำยังไม่ผ่าน/.test(await text(qc)), 'and the page says so', await text(qc));

    console.log('\n[asking again after a fail]');
    await db.query(`insert into inspection_requests(id,project_id,title,loc,cat,hold,task_id,requested_by,inspector_id,scheduled_at,status) values ('q1',$1,'เหล็กคาน ชั้น 1','เสา ชั้น 1','เหล็กเสริม',true,'t2',$2,$3,now(),'requested')`, [P, U.fm, U.qc]);
    await db.query(`update inspection_requests set status='failed' where id='q1'`); const fm = await enter('fm', P); await go(fm, '#/tasks/ask/t2'); await fm.setInputFiles('.u2-pg input[type=file]', ph); await fm.waitForTimeout(700); await next(fm); await sync(fm);
    const q = (await db.query(`select id, replaces_request_id r, status from inspection_requests where id<>'q1'`)).rows; ok(q.length === 1 && q[0].r === 'q1' && q[0].status === 'requested', 'the new request takes over the failed one', [q, await text(fm)]);
    ok(await one(`select count(*)::int from task_hold_points where task_id='t2'`) === 1 && await one(`select request_id from task_hold_points where task_id='t2'`) === (q[0] || {}).id, 'one hold point, decided by the new request');
    ok(!errs.length, 'no page errors', errs);
  } catch (e) { fail++; console.log('  ✗ ui2-phase0 stopped:', e.message.slice(0, 700)); }
  await browser.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
