// Run: python3 -m http.server 8911 (repo root); node tests/phase1b-online.e2e.js [path]
// Migrations 043–048 in the app itself (041: phase1-online.e2e.js): the real client against the real migrations (fixtures/pg-bridge.js), one browser per person.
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

    const d1 = await report(qc, 'QC-1', [{ res: 'ok' }, { res: 'fix', note: 'ระยะน้อย' }]); let t = ''; ok(await sign(qc, d1), 'a signed report to begin with');

    console.log('[043 notifications]');
    ok(await until(() => fm.evaluate(() => /แจ้งเตือน/.test(document.querySelector('#qa').textContent))), 'the foreman is in');
    await db.query(`insert into notifications(user_id, kind, project_id, title, body) values ($1,'progress_due',$2,'ถึงรอบอัปเดตงาน: 2 งาน','อาคาร A')`, [U.fm, P]);
    t = await show(fm, '#/noti'); ok(await has(fm, /ถึงรอบอัปเดตงาน: 2 งาน/) && /ใหม่/.test(await text(fm)), 'the list is the server\'s', t);
    ok(await until(() => one(`select count(*)::int = 0 from notifications where user_id=$1 and read_at is null`, [U.fm])), 'seen is seen');
    ok(await has(pm, /./) && (await show(pm, '#/noti'), await has(pm, /ยังไม่เชื่อม LINE 4 คน/)), 'the PM sees who has no LINE', await text(pm));

    console.log('[044–045 progress on site]');
    await as(U.pm, `insert into channels(id, project_id, name, kind, category, position, level) values ('z3',$1,'เหล็กเสา ชั้น 3','zone','งานโครงสร้าง',1,3),('z2',$1,'ผนัง ชั้น 2','zone','งานสถาปัตย์',2,2)`, [P]);
    const td = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
    await pm.evaluate(() => window.__qcApp.reload());
    ok(await pm.evaluate(d => window.__qcWS.savePlanRows([{ id: 't1', name: 'ผูกเหล็กเสา', dur: 5, start: d, pct: 0, preds: [], position: 10, lvl: 0, channel_id: 'z3', weight: 1 }, { id: 't2', name: 'ก่อผนัง', dur: 5, start: d, pct: 0, preds: [], position: 20, lvl: 0, channel_id: 'z2', weight: 1 }]).then(n => n, e => e.message), td) === 2, 'the plan is saved in one go');
    ok(/must|ผิด|bad|name/.test(await pm.evaluate(() => window.__qcWS.savePlanRows([{ id: 't9', name: 'ดี', dur: 1, preds: [], position: 30 }, { id: 't8', name: '', dur: 1, preds: [], position: 40 }]).then(() => 'saved', e => e.message))) && await one(`select count(*)::int from plan_tasks where id in ('t8','t9')`) === 0, 'all of it or nothing');
    await fm.evaluate(() => window.__qcApp.reload());
    t = await show(fm, '#/tasks/week/1'); ok(await has(fm, /ผูกเหล็กเสา/) && /ก่อผนัง/.test(await text(fm)) && /ต้องอัปเดต 2 งาน/.test(await text(fm)), 'the foreman sees the work of the week', await text(fm));
    await show(pm, '#/me/floors/' + U.fm); await has(pm, /เลือกชั้น/); await pm.check('[data-f="3"]'); await pm.locator('.u2-ft .pri').click();
    ok(await until(() => one(`select floors = '{3}' from project_members where user_id=$1`, [U.fm])), 'the PM says which floors are theirs');
    await fm.evaluate(() => window.__qcApp.reload()); await fm.reload({ waitUntil: 'load' }); await until(() => fm.evaluate(() => !!(window.__qcOnline && window.__qcOnline.v() >= 48)));
    t = await show(fm, '#/tasks/week/1'); ok(await has(fm, /ต้องอัปเดต 1 งาน/) && !/ก่อผนัง/.test(await text(fm)), 'only those are listed', await text(fm));
    await fm.locator('a', { hasText: 'อัปเดตงาน' }).first().click(); await has(fm, /ค่าเดิมเลือกไว้/);
    await fm.locator('[data-task=t1] [data-v="50"]').click(); await fm.locator('[data-task=t1] [role=switch]').click(); await fm.locator('[data-task=t1] input').fill('รอเหล็ก DB16'); await fm.locator('.u2-ft .pri').click();
    ok(await has(fm, /ส่งแล้ว: อัปเดต 1 งาน/) && await one(`select pct::int from plan_tasks where id='t1'`) === 50 && await one(`select blocker from plan_commitments where task_id='t1' and self`) === 'รอเหล็ก DB16', 'one tap and it is in the plan, with the problem', await text(fm));
    ok(await one(`select count(*)::int from notifications where kind='plan_blocked' and user_id=$1`, [U.pm]) === 1, 'and the PM is told');
    t = await show(fm, '#/today'); ok(!/ถึงรอบอัปเดตงาน/.test(t), 'nothing more is asked of the foreman', t);

    console.log('[settings]');
    await show(pm, '#/me/planset'); await has(pm, /ทุก 3 วัน/); await pm.locator('[data-v="3day"]').click(); await pm.fill('[aria-label="วันหยุด"]', '2028-01-03'); await pm.fill('[aria-label="ชื่อวันหยุด"]', 'ชดเชยปีใหม่'); await pm.locator('button', { hasText: '+ เพิ่มวันหยุด' }).click();
    ok(await until(() => one(`select name from public_holidays where day='2028-01-03'`)) === 'ชดเชยปีใหม่', 'a holiday of a later year'); await pm.locator('.u2-ft .pri').click();
    ok(await until(async () => await one(`select progress_every from company`) === '3day'), 'the company\'s rhythm');
    await show(pm, '#/me/project'); await has(pm, /วันส่งมอบงาน/); await pm.locator('input[type=number]').fill('5'); await pm.locator('input[type=date]').fill('2026-12-20'); await pm.locator('[aria-label="ต้องมีรูปหลังแก้ก่อนตรวจซ้ำ"]').click(); await pm.locator('.u2-ft .pri').click();
    ok(await until(() => one(`select due_days=5 and handover_date='2026-12-20' and photo_after from projects where id=$1`, [P])), 'the project\'s own settings', await one(`select row_to_json(p)::text from projects p where id=$1`, [P]));
    await show(pm, '#/company'); ok(await has(pm, /เข้าบริษัทด้วยรหัสได้/), 'joining by code can be closed'); await pm.locator('[aria-label="เข้าบริษัทด้วยรหัสได้"]').click(); ok(await until(async () => await one(`select join_open from company`) === false), 'and is');

    console.log('[047 leaving, how long things are kept]');
    await show(qc, '#/me/leave'); await has(qc, /เหตุผล/); await qc.fill('.u2-pg textarea', 'ย้ายงาน'); await qc.locator('.u2-ft .red').click();
    ok(await has(qc, /ส่งคำขอลบแล้ว/) && await one(`select state from deletion_requests`) === 'open', 'asked'); await qc.locator('button', { hasText: 'ยกเลิกคำขอ' }).click(); ok(await until(async () => await one(`select state from deletion_requests`) === 'withdrawn'), 'and taken back');
    await as(U.qc2, `select request_deletion('')`); await show(pm, '#/me/leavers'); ok(await has(pm, /กมล ตรวจ/), 'the admin sees who asks', await text(pm));
    await pm.locator('.u2-card .red').first().click(); await pm.locator('button', { hasText: 'ยืนยัน ลบ' }).click(); ok(await until(() => one(`select anonymized_at is not null from profiles where id=$1`, [U.qc2])), 'and does it');
    await show(pm, '#/me/retention'); ok(await has(pm, /เก็บถึง20|เก็บถึง/) && /2579/.test(await text(pm)), 'kept ten years after the hand-over', await text(pm));
    await pm.locator('button', { hasText: 'พักการลบ' }).first().click(); await pm.fill('[aria-label="เหตุผล"]', 'คดี 1/2570'); await pm.locator('.u2-card .red').last().click(); ok(await until(async () => await one(`select legal_hold from projects where id=$1`, [P]) === 'คดี 1/2570'), 'a dispute stops it');

    console.log('[whole project in one file]');
    await show(pm, '#/me/export'); await pm.locator('.u2-ft .pri').click(); ok(await until(async () => /ไฟล์พร้อมแล้ว/.test(await text(pm)), 40000), 'made', await text(pm));
    const zip = await pm.evaluate(() => new Promise(r => { QCU.saveBlob = async (b, n) => { r([n, Array.from(new Uint8Array(await b.arrayBuffer()))]); }; document.querySelector('.u2-ft .pri').click(); }));
    require('fs').writeFileSync('/tmp/export.zip', Buffer.from(zip[1])); const ls = require('child_process').execFileSync('python3', ['-I', '-c', 'import zipfile,json,sys;z=zipfile.ZipFile("/tmp/export.zip");print(z.testzip());print("\\n".join(z.namelist()));d=json.loads(z.read("data.json"));print({k:len(v) for k,v in d["tables"].items() if v})']).toString();
    ok(/^None/.test(ls) && /รายงาน\/QC-1 งานเหล็กเสริม\.pdf/.test(ls) && /จุดตรวจ\.xlsx/.test(ls) && /แผนงาน\.xlsx/.test(ls) && /'inspection_items': 2/.test(ls) && /'plan_tasks': 2/.test(ls), 'reports, Excel and the rows are in it', ls);
    ok(!/project_invites|sign_requests|share_links/.test(ls), 'nothing in it opens a door'); t = await show(qc, '#/me/export'); ok(/เฉพาะ PM/.test(t) && !await qc.locator('.u2-ft .pri').count(), 'the PM only');

    console.log('[046 plan and read only]');
    await db.exec(`update company set plan='team', project_quota=1, paid_until=current_date+20, price_month=990, sales_url='https://line.me/x'`);
    t = await show(pm, '#/billing'); ok(await has(pm, /1 จาก 1 โครงการ/) && /990 บาท/.test(await text(pm)), 'the plan as it is', await text(pm));
    await show(pm, '#/newproject'); ok(await has(pm, /โควตาเต็ม/), 'a full plan says so before anything is typed', await text(pm)); await pm.locator('button', { hasText: 'ขอเพิ่ม 1 โครงการ' }).click();
    ok(await has(pm, /ส่งคำขอแล้ว/) && await one(`select want from plan_requests`) === 'more', 'the wish reaches the seller', await text(pm));
    await db.exec(`update company set paid_until=current_date-9`); await show(pm, '#/billing'); await has(pm, /อ่านอย่างเดียว/); t = await show(pm, '#/today'); ok(await has(pm, /แผนหมดอายุแล้ว/), 'an ended plan is said on “วันนี้”', await text(pm));
    ok(/หมดอายุ/.test(await pm.evaluate(() => window.__qcWS.savePlanRows([{ id: 't7', name: 'x', dur: 1, preds: [], position: 50 }]).then(() => 'saved', e => QCU.errText(e)))), 'writing is refused in plain words');
    await show(pm, '#/me/readonly'); ok(await has(pm, /ส่งออกข้อมูลทั้งโครงการ/), 'taking everything along stays possible'); await db.exec(`update company set plan='org', project_quota=null, paid_until=null`);

    console.log('[048 terms]');
    const c5 = await person(browser, srv, U.fm, 'fm@example.com', P, BASE, { consent: false }); pages.c5 = c5;
    ok(await until(() => c5.locator('.u2-gate').count(), 9000) && await c5.locator('.u2-gate .pri').isDisabled(), 'the terms come first'); await c5.check('[data-ok=terms]'); await c5.check('[data-ok=privacy]'); await c5.locator('.u2-gate .pri').click();
    ok(await until(() => one(`select count(*)::int = 2 from policy_consents where user_id=$1`, [U.fm])) && await until(async () => !await c5.locator('.u2-gate').count()), 'accepted once, on record'); t = await show(c5, '#/me/terms'); ok(await has(c5, /ยอมรับ \d/), 'and can be read again');

    //NEXT
    ok(!errs().length, 'no page errors', errs());
  } catch (e) { fail++; console.log('  ✗ stopped:', e.stack.split('\n').slice(0, 4).join('\n')); }
  console.log(`\n${pass} passed, ${fail} failed`); if (srv.log.length && process.env.LOG) console.log(srv.log.slice(-8));
  await browser.close(); process.exit(fail ? 1 : 0);
})();
