// Run: python3 -m http.server 8911 (repo root); node tests/phase0-online.e2e.js [path]
// Phase 0 security in the app itself: the real client against the real migrations (fixtures/pg-bridge.js), one browser per person.
const { chromium } = require('playwright');
const { open, person } = require('./fixtures/pg-bridge.js');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const uid = n => '00000000-0000-0000-0000-0000000000' + n;
const U = { pm: uid('01'), qc: uid('02'), qc2: uid('03'), fm: uid('04') }, NAME = { pm: 'สมชาย PM', qc: 'วิภา ตรวจ', qc2: 'กมล ตรวจ', fm: 'บุญมี โฟร์แมน' };
const PNG = 'data:image/png;base64,iVBORw0KGgo=';

(async () => {
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const srv = await open(), { db, one } = srv, browser = await chromium.launch(), pages = {};
  const until = async (f, ms = 12000) => { const t = Date.now(); for (;;) { let v = false; try { v = await f(); } catch (e) {} if (v) return v; if (Date.now() - t > ms) return false; await new Promise(r => setTimeout(r, 150)); } };
  const go = async (k, project) => { pages[k] = await person(browser, srv, U[k], k + '@example.com', project, BASE); await until(() => pages[k].evaluate(() => !!(window.__qcOnline && window.__qcOnline.role()))); return pages[k]; };
  const sync = async p => { await p.evaluate(() => window.__qcOnline.sync()); return until(() => p.evaluate(() => { const s = window.__qcSync(); return s.state === 'ok'; }), 15000); };
  const text = (p, sel) => p.evaluate(s => (document.querySelector(s) || {}).textContent || '', sel);
  /* the form is under the app shell: open a report there and draw a signature with the mouse */
  const openDoc = (p, d, i) => p.evaluate(([a, b]) => window.__qcApp.open(a, b || ''), [d, i]).then(() => p.waitForTimeout(700));
  async function sign(p, label) {
    await p.locator(`.sign button[aria-label="เซ็นชื่อด้วยนิ้ว ${label}"]`).click();
    if (!await p.locator('.sp-card').count()) throw new Error('no pad: ' + await p.evaluate(() => (document.querySelector('#status') || {}).textContent + ' | ' + JSON.stringify(window.__qcGetDoc(window.__qcForm.cur())).slice(0, 900)));
    const c = p.locator('.sp-card canvas'); await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox();
    await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 140, b.y + 90, { steps: 4 }); await p.mouse.up();
    await p.locator('.sp-card button:has-text("บันทึกลายเซ็น")').click();
  }
  async function report(p, docno, items, extra = {}) {
    const d = await p.evaluate(async ([no, its, x]) => {
      await window.__qcActions.newRecord(); const id = window.__qcForm.cur(), db = await window.claude.use('db'), u = window.__qcOnline.uid();
      const doc = { v: 2, kind: 'inspection', meta: Object.assign({ docno: no, project: 'อาคาร A', work: 'งานเหล็กเสริม', date: '2026-12-25' }, x.meta || {}), sign: {}, summary: '', remarks: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), rev: 1,
        items: its.map((t, i) => Object.assign({ id: 'i' + i, loc: 'ชั้น 1 · เสา C' + i, chk: 'ระยะหุ้มเหล็ก', note: '', cat: '', ref: '', before: [], after: [], rres: '', rdate: '', rnote: '' }, t)) };
      const nid = 'rep_' + no.replace(/\W/g, ''); await db.collection('data/users/' + u).doc(nid).set(doc); return nid;
    }, [docno, items, extra]);
    await sync(p); return d;
  }
  try {
    for (const k in U) await db.query(`insert into auth.users(id, email, raw_user_meta_data) values ($1,$2,$3)`, [U[k], k + '@example.com', { full_name: NAME[k] }]);
    await db.query(`update profiles set joined = true`); await db.query(`update profiles set org_role='admin' where id=$1`, [U.pm]);

    console.log('[P0-01–03 project and members]');
    let r = await db.transaction(async tx => { await tx.exec(`select set_config('request.jwt.claim.sub','${U.pm}',true); set local role authenticated`); return (await tx.query(`insert into projects(name) values ('อาคาร A') returning id`)).rows[0].id; });
    await db.query(`update projects set calendar='{"feat":{"remote_sign":true,"ctr_users":true,"docs":{"daily":true}}}' where id=$1`, [r]);   /* W2: optional features this test uses */
    const pm = await go('pm', r), P = r;
    const p2 = await pm.evaluate(() => window.__qcWS.createProject('อาคาร B', '').then(x => x.id));
    ok(await one(`select role from project_members where project_id=$1 and user_id=$2`, [p2, U.pm]) === 'pm', 'a project made in the app has its maker as PM');
    for (const [k, role] of [['qc', 'inspector'], ['qc2', 'inspector'], ['fm', 'foreman']]) await pm.evaluate(([p, u, x]) => window.__qcWS.addMember(p, u, x), [P, U[k], role]);
    ok(await one(`select string_agg(role, ',' order by role) from project_members where project_id=$1`, [P]) === 'foreman,inspector,inspector,pm', 'the app adds inspectors and a foreman through the role function');
    const qc = await go('qc', P), fm = await go('fm', P);
    ok(await qc.evaluate(() => window.__qcOnline.canCreate()) && !(await fm.evaluate(() => window.__qcOnline.canCreate())) && !(await pm.evaluate(() => window.__qcOnline.canCreate())), 'only the inspector may write reports');
    ok(await until(() => fm.evaluate(() => window.__qcApp.can('ins_fix') && window.__qcApp.can('req_create') && !window.__qcApp.can('ins_recheck'))), 'the foreman: fixes and requests, no recheck');
    ok(/เฉพาะผู้ตรวจ/.test(await text(pm, '#signlock')) && await pm.evaluate(() => document.querySelector('#m-docno').disabled), 'the PM\'s form is read-only and says why');

    console.log('\n[P0-04 a defect in my own report]');
    const d1 = await report(qc, 'QC-1', [{ res: 'fix', asg: U.fm }, { res: 'ok' }, { res: 'fix' }]);
    ok(await one(`select count(*)::int from inspection_items where inspection_id=$1`, [d1]) === 3 && await one(`select status from inspection_items where id=$1`, [d1 + '.i0']) === 'assigned', 'the report is on the server');
    await openDoc(qc, d1, 'i2');
    const it2 = qc.locator('.item').nth(2);
    await it2.locator('.act .seg button[data-k="ok"]').click(); await it2.locator('.act button:has-text("บันทึกผลตรวจซ้ำ")').click(); await qc.waitForTimeout(500);
    ok(await one(`select status from inspection_items where id=$1`, [d1 + '.i2']) === 'open', 'closing a point nobody reported fixed asks for a reason first (8-10)');
    await it2.locator('.act textarea').fill('แก้ต่อหน้าแล้ว'); await it2.locator('.act button:has-text("บันทึกผลตรวจซ้ำ")').click();
    ok(await until(async () => await one(`select status from inspection_items where id=$1`, [d1 + '.i2']) === 'approved'), 'with a reason it closes');
    ok(await one(`select count(*)::int from item_events where item_id=$1 and kind='inspector_verified_without_fix'`, [d1 + '.i2']) === 1, 'and the history says how');
    await sync(fm); await fm.evaluate(d => window.__qcOnline.reportFixed(d, 'i0', 'เสริมลูกปูนแล้ว', []), d1);
    ok(await until(async () => await one(`select status from inspection_items where id=$1`, [d1 + '.i0']) === 'fixed'), 'the foreman reports the other one fixed');

    console.log('\n[P0-06 signing locks the report]');
    await sync(qc); await openDoc(qc, d1);
    await sign(qc, 'ผู้ตรวจ');
    ok(await until(async () => await one(`select signed_at is not null from inspections where id=$1`, [d1])), 'the signature reaches the server through sign_report');
    ok(await one(`select signer_name_snap from inspection_signatures where inspection_id=$1`, [d1]) === NAME.qc && await one(`select coalesce(sign #>> '{inspector,img}','') from inspections where id=$1`, [d1]) === '', 'under the account\'s name; no image in the report row');
    ok(await until(() => qc.evaluate(() => !!document.querySelector('[data-signed="inspector"]') && document.querySelector('#m-docno').disabled && !document.querySelector('.act button').disabled)), 'the form is locked, the fix steps are not');
    await qc.evaluate(() => window.__qcActions.trashCurrent()); await sync(qc);
    ok(await one(`select deleted_at is null from inspections where id=$1`, [d1]), 'a signed report does not go to the bin (8-13)');
    await openDoc(qc, d1, 'i0'); const it0 = qc.locator('.item').nth(0);
    await it0.locator('.act .seg button[data-k="ok"]').click(); await it0.locator('.act button:has-text("บันทึกผลตรวจซ้ำ")').click();
    ok(await until(async () => await one(`select status from inspection_items where id=$1`, [d1 + '.i0']) === 'approved'), 'rechecking goes on after signing');
    /* signed on paper, changed before it was sent */
    const d2 = await report(qc, 'QC-2', [{ res: 'ok' }]); await openDoc(qc, d2);
    await qc.locator('input[data-path="sign.supervisor.name"]').fill('นาย ก'); await qc.context().setOffline(true);
    await sign(qc, 'ผู้ควบคุมงาน'); await qc.locator('.item textarea[aria-label="รายการตรวจ"]').first().fill('ระยะหุ้มเหล็ก แก้ทีหลัง'); await qc.evaluate(() => document.activeElement.blur()); await qc.waitForTimeout(1500);
    await qc.context().setOffline(false); await sync(qc);
    ok(await until(async () => await one(`select chk from inspection_items where id=$1`, [d2 + '.i0']) === 'ระยะหุ้มเหล็ก แก้ทีหลัง') && await one(`select count(*)::int from inspection_signatures where inspection_id=$1`, [d2]) === 0, 'a signature given before the report was changed is not sent');
    ok(await until(() => qc.evaluate(() => !!document.querySelector('.sign button[aria-label="เซ็นชื่อด้วยนิ้ว ผู้ควบคุมงาน"]'))), 'and the box is free to be signed again');

    await sync(pm); await openDoc(pm, d1);
    ok(await until(() => pm.evaluate(() => document.querySelector('#m-docno').value === 'QC-1' && !!document.querySelector('[data-signed="inspector"]'))), 'the PM opens the inspector\'s report from the app and sees the signature');

    console.log('\n[contractors do not sign]');
    const box = () => qc.evaluate(() => { const b = document.querySelectorAll('.sign .box')[2]; return { shown: b.offsetParent !== null, img: !!b.querySelector('.line img'), btn: !!b.querySelector('button') }; });
    ok(!(await box()).shown && await qc.evaluate(() => !/ผู้รับเหมาเซ็น|พยาน/.test(document.querySelector('.sign').innerText)), 'the form has no contractor box');
    const dOld = await report(qc, 'QC-OLD', [{ res: 'ok' }]); await sync(qc);
    await db.query(`insert into inspection_signatures(inspection_id, role, mode, signer_name_snap, sig_img, server_at, content_sha256) values ($1,'contractor','legacy','ช่างเก่า',$2,null,inspection_sha($1))`, [dOld, PNG]);
    await db.query(`update inspections set updated_at=now() where id=$1`, [dOld]); await sync(qc); await openDoc(qc, dOld);
    ok(await until(async () => { const b = await box(); return b.shown && b.img && !b.btn; }), 'an old contractor signature still shows and cannot be drawn again');

    console.log('\n[P0-07 copy]');
    await openDoc(qc, d1); await qc.evaluate(() => window.__qcActions.dupRecord()); await qc.waitForTimeout(600);
    const c = await qc.evaluate(() => { const id = window.__qcForm.cur(); return window.__qcForm.drain().then(() => ({ id, d: window.__qcGetDoc(id) })); });
    ok(c.id !== d1 && !Object.values(c.d.sign).some(x => x.img || x.date || x.srv) && !c.d.meta.req && !c.d.meta.revOf, 'nobody has signed the copy and it answers no request');
    ok(c.d.items.length === 3 && c.d.items.every(x => !x.cto && !x.cfrom && !x.did && !x.rres && !/^i\d$/.test(x.id)), 'its checks are new ones');
    const qv = await go('qc2', P); await sync(qv); await openDoc(qv, d1); await qv.evaluate(() => document.querySelector('#view-copy').click()); await qv.waitForTimeout(600);
    const c2 = await qv.evaluate(() => { const id = window.__qcForm.cur(); return window.__qcForm.drain().then(() => ({ id, d: window.__qcGetDoc(id) })); });
    ok(c2.id !== d1 && !Object.values(c2.d.sign).some(x => x.img || x.date || x.srv) && c2.d.items.every(x => !x.did && !x.rres), 'nor a colleague\'s copy of it');

    console.log('\n[P0-08 signature by link]');
    const link = await qc.evaluate(d => window.__qcOnline.askSign(d, 'supervisor', 'นาย ก', {}), d2), tok = /t=([^&]+)/.exec(link)[1];
    const sg = await srv.call(null, { kind: 'rpc', fn: 'submit_signature', args: { t: tok, name: 'นาย ก ใจดี', img: PNG } });
    ok(sg.data === true, 'the supervisor signs without an account' + (sg.error ? ' ' + sg.error.message : ''));
    await sync(qc); await openDoc(qc, d2);
    ok(await until(() => qc.evaluate(() => /ลงนามทางลิงก์/.test((document.querySelector('[data-signed="supervisor"]') || {}).textContent || ''))), 'it shows in the report by itself');

    console.log('\n[P0-05 hold point]');
    await db.query(`insert into plan_tasks(id, project_id, name, dur) values ('t1',$1,'เทพื้นชั้น 1',1)`, [P]);
    await until(() => fm.evaluate(() => window.__qcOnline.reqTask())); await fm.evaluate(() => window.__qcOnline.requestForm({ title: 'ตรวจเหล็กพื้น', cat: 'เหล็กเสริม', hold: true, task: 't1' })); await fm.waitForTimeout(500);
    const opts = await fm.evaluate(() => [...document.querySelectorAll('.qo-card select')].map(s => [...s.options].map(o => o.text)).find(o => /เลือกผู้ตรวจ/.test(o[0])));
    ok(opts.length === 3 && opts.slice(1).every(o => /ผู้ตรวจ/.test(o)), 'only inspectors can be chosen: ' + opts.join(' | '));
    await fm.evaluate(u => { const s = [...document.querySelectorAll('.qo-card select')].find(x => /เลือกผู้ตรวจ/.test(x.options[0].text)); s.value = u; }, U.qc);
    await fm.locator('.qo-card button:has-text("ส่งใบขอตรวจ")').click();
    const rid = await until(() => one(`select id from inspection_requests where task_id='t1'`));
    ok(rid && await one(`select status from task_hold_points where task_id='t1'`) === 'held', 'the request holds the task');
    await sync(qc); await qc.evaluate(() => window.__qcOnline.tasks('req')); await qc.waitForTimeout(400);
    ok(!(await qc.locator('.qo-req .qo-pass').count()) && /ผลตรวจมาจากรายงาน/.test(await text(qc, '.qo-req')), 'no “ผ่าน” button for a hold point: the result comes from the report');
    await sync(pm); await pm.evaluate(() => window.__qcOnline.tasks('req')); await pm.waitForTimeout(400);
    ok(!(await pm.locator('.qo-req .qo-pass, .qo-req [data-req-start]').count()), 'the PM sees the request without result buttons (8-2)');
    await pm.evaluate(() => document.querySelectorAll('.qo-ov').forEach(n => n.remove())); await qc.evaluate(() => document.querySelectorAll('.qo-ov').forEach(n => n.remove()));
    const held = await pm.evaluate(() => window.__qcWS.savePlanTask({ id: 't1', name: 'เทพื้นชั้น 1', dur: 1, pct: 50, preds: [] }).then(() => 'saved', e => QCU.humanize(e.message)));
    ok(/จุดหยุดตรวจยังไม่ผ่าน/.test(held), 'progress is refused while it is held, in Thai: ' + held);
    const d3 = await report(qc, 'QC-3', [{ res: 'ok' }], { meta: { req: rid } }); await openDoc(qc, d3); await sign(qc, 'ผู้ตรวจ');
    ok(await until(async () => await one(`select status from inspection_requests where id=$1`, [rid]) === 'passed', 20000) && await one(`select status from task_hold_points where task_id='t1'`) === 'released', 'signed with every check passed → the request passes and the task is released');

    console.log('\n[P0-09 one refusal does not stop the rest]');
    const d4 = await report(qc, 'QC-4', [{ res: 'fix', asg: U.fm }, { res: 'ok' }]);
    await fm.evaluate(() => window.__qcOnline.sync()); await db.query(`update inspection_items set status='fixed', fixed_by=$2, fixed_at=now() where id=$1`, [d4 + '.i0', U.fm]);
    await qc.evaluate(async d => { const db = await window.claude.use('db'), D = window.__qcGetDoc(d); D.items = [D.items[1]]; D.items[0].note = 'หมายเหตุใหม่'; D.rev++; await db.collection('data/users/' + window.__qcOnline.uid()).doc(d).set(D); }, d4); await sync(qc);
    ok(await until(async () => await one(`select note from inspection_items where id=$1`, [d4 + '.i1']) === 'หมายเหตุใหม่') && await one(`select count(*)::int from inspection_items where id=$1`, [d4 + '.i0']) === 1, 'a point somebody has fixed cannot be taken out; the rest is saved');
    ok(await until(() => qc.evaluate(d => window.__qcGetDoc(d).items.length === 2, d4)), 'and it is back on the screen');

    console.log('\n[P0-10 a room with 305 messages]');
    const ch = await one(`select id from channels where project_id=$1 and kind='topic' limit 1`, [P]) || (await qc.evaluate(() => window.__qcWS.channels())).find(x => x.kind === 'topic').id;
    await db.exec(`alter table messages disable trigger user`);
    await db.query(`insert into messages(client_id, project_id, channel_id, author, body, created_at) select 'c' || g, $1, $2, $3, 'ข้อความที่ ' || g, now() - interval '1 day' + g * interval '1 minute' from generate_series(1, 305) g`, [P, ch, U.fm]);
    await db.exec(`alter table messages enable trigger user`);
    await qc.evaluate(c => { if (window.__qcApp.show) window.__qcApp.show(); location.hash = '#/c/' + encodeURIComponent(c); }, ch);
    ok(await until(() => qc.evaluate(() => /ข้อความที่ 305(?!\d)/.test(document.querySelector('#qa-feed').textContent))), 'the newest message is there');
    ok(!/ข้อความที่ 5(?!\d)/.test(await text(qc, '#qa-feed')), 'the oldest five are not loaded yet');
    await qc.locator('[data-older]').click();
    ok(await until(() => qc.evaluate(() => /ข้อความที่ 1(?!\d)/.test(document.querySelector('#qa-feed').textContent))) && await qc.locator('#qa-feed .qa-msg').count() === 305, '“โหลดข้อความก่อนหน้า” brings them, none twice');
    ok(!(await qc.locator('[data-older]').count()), 'and there is nothing more to load');
    await qc.evaluate(() => { const x = document.querySelector('#qa-start .qa-start-h button'); if (x) x.click(); }); await qc.fill('#qa-main .qa-comp textarea', 'ข้อความใหม่'); await qc.locator('#qa-main .qa-send').click();
    ok(await until(() => qc.evaluate(() => /ข้อความใหม่/.test(document.querySelector('#qa-feed').textContent))), 'a new message shows at once');

    ok(Object.values(pages).every(p => !p.errs.length), 'no page errors ' + Object.values(pages).flatMap(p => p.errs).slice(0, 3).join(' | '));
  } catch (e) { fail++; console.log('  ✗ stopped:', e.stack.split('\n').slice(0, 4).join(' ')); }
  if (fail) console.log('server refusals:', JSON.stringify(srv.log.slice(-12), null, 1));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
