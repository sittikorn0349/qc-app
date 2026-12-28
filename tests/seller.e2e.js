// Run: python3 -m http.server 8911 (repo root) & node tests/seller.e2e.js
// Seller's back office on its real SQL (PGlite). Only the sign-in service and the Edge Function are played here.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), UID = '00000000-0000-0000-0000-00000000000a';
const STUBS = fs.readFileSync(path.join(ROOT, 'supabase/tests/seller.test.mjs'), 'utf8').match(/const STUBS = `([\s\S]*?)`;/)[1];
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
(async () => {
  const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite');
  const db = new PGlite(); await db.exec(STUBS); await db.exec(`insert into auth.users values ('${UID}')`); await db.exec(fs.readFileSync(path.join(ROOT, 'seller/db/001_seller.sql'), 'utf8'));
  await db.exec(`update seller.settings set setup_hash = seller.sha('SETUP'), own_ref = 'aaaaaaaaaaaaaaaaaaaa', blocked_refs = '{bbbbbbbbbbbbbbbbbbbb}'`);
  let pass = 0, fail = 0, factor = null, up = true, chain = Promise.resolve(); const ok = (c, m) => { if (c) pass++; else fail++; console.log(c ? '  ✓' : '  ✗', m); };
  const user = () => ({ id: UID, aud: 'authenticated', email: 'o@x', factors: factor ? [factor] : [], app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
  const sess = aal => ({ access_token: [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: UID, aal, amr: [], exp: 4e9 }), 'x'].join('.'), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4e9, user: user() });
  const call = (jwt, fn, a) => (chain = chain.catch(() => 0).then(async () => {
    const k = Object.keys(a); await db.query(`select set_config('request.jwt.claims', $1, false)`, [jwt ? Buffer.from(jwt.split('.')[1], 'base64url').toString() : '']); await db.exec('set role ' + (jwt ? 'authenticated' : 'anon'));
    try { return (await db.query(`select to_jsonb(public.${fn}(${k.map((x, i) => x + ' => $' + (i + 1)).join(',')})) v`, k.map(x => a[x]))).rows[0].v; } finally { await db.exec('reset role'); } }));
  const browser = await chromium.launch();
  for (const [w, h] of [[390, 844], [1280, 850]]) {
    const first = w === 390, ctx = await browser.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => ok(false, 'page error: ' + e.message)); p.on('console', m => { if (/Content Security/.test(m.text())) ok(false, m.text()); });
    await p.route(/fonts\.g/, r => r.abort());
    await p.route(/supabase\.co/, async r => {
      const q = r.request(), u = new URL(q.url()), jwt = (q.headers().authorization || '').replace('Bearer ', ''), body = q.postDataJSON() || {}, J = (o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(o) });
      if (q.method() === 'OPTIONS') return J({}); const P = u.pathname;
      if (P.endsWith('/token')) return body.password === 'right-password' ? J(sess('aal1')) : J({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
      if (P.endsWith('/user')) return J(user());
      if (P.endsWith('/factors')) { factor = { id: 'f1', factor_type: 'totp', status: 'unverified', friendly_name: 'x' }; return J({ id: 'f1', type: 'totp', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg"/>', secret: 'ABC', uri: 'otpauth://x' } }); }
      if (P.endsWith('/challenge')) return J({ id: 'ch', type: 'totp', expires_at: 4e9 });
      if (P.endsWith('/verify')) { if (body.code !== '123456') return J({ error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' }, 422); factor.status = 'verified'; return J(sess('aal2')); }
      if (P.endsWith('/logout')) return J({});
      if (P.endsWith('/seller-ops')) { if (body.action === 'keys') return J({ mgmt: false }); await call(jwt, 'seller_ops_result', { p_customer: body.customer, p_ok: up, p_ms: 90 }); return J({ ok: up, ms: 90 }); }
      try { return J(await call(jwt, P.split('/').pop(), body)); } catch (e) { return J({ message: e.message, code: e.code }, 400); }
    });
    const T = () => p.innerText('#main'), D = () => p.innerText('#dlg'), c = (a, v) => p.click(`[data-a="${a}"]${v != null ? `[data-v="${v}"]` : ''}`), go = x => p.evaluate(x => { location.hash = x; }, x), has = (sel, t) => p.waitForFunction(([s, t]) => document.querySelector(s).innerText.includes(t), [sel, t]);
    const closed = () => p.waitForFunction(() => !document.getElementById('dlg').open);
    await p.goto('http://localhost:8911/seller/index.html');
    await p.fill('#ge', 'o@x.co'); await p.fill('#gp', 'nope'); await p.click('#gf .btn'); await has('#gerr', 'ไม่ถูกต้อง'); ok(true, w + ': a wrong password is explained');
    await p.fill('#gp', 'right-password'); await p.click('#gf .btn'); await p.waitForSelector('#gc');
    ok(await p.locator('#gqr').count() === (first ? 1 : 0), first ? 'the first time asks to set up the second step' : 'later only the 6 digits are asked');
    await p.fill('#gc', '000000'); await p.click('#gf .btn'); await has('#gerr', '6 หลักไม่ถูกต้อง'); await p.fill('#gc', '123 456'); await p.click('#gf .btn');
    if (first) { await p.waitForSelector('#gk'); await p.fill('#gk', 'zzz'); await p.click('#gf .btn'); await has('#gerr', 'รหัสตั้งค่าไม่ถูกต้อง'); await p.fill('#gk', 'SETUP'); await p.click('#gf .btn'); }
    await p.waitForSelector('#app:not([hidden])');
    if (first) {
      await has('#main', 'เพิ่มลูกค้ารายแรก'); await c('edit', ''); ok(!(await p.isVisible('#fq')), 'a trial does not ask for a number of projects'); await c('yes'); await has('#derr', 'ใส่ชื่อบริษัท');
      await p.fill('#fn', '<b>หนึ่ง'); await p.fill('#fw', 'คุณก'); await p.click('#dlg summary'); await p.fill('#fr', 'bbbbbbbbbbbbbbbbbbbb'); await c('yes'); await has('#derr', 'แอปจริง'); ok(true, 'the live project is refused in plain words');
      await p.fill('#fr', 'aaaaaaaaaaaaaaaaaaaa'); await p.fill('#fk', 'sb_secret_x'); await c('yes'); await has('#derr', 'กุญแจลับ'); await p.fill('#fk', 'sb_publishable_x'); await c('yes'); await closed();
      await has('#main', '<b>หนึ่ง'); await has('#main', 'ตอบใน'); ok((await T()).includes('ทดลอง เหลือ 30 วัน'), 'the customer is added and its server checked at once');
    }
    const id = (await db.query('select id from seller.customers')).rows[0].id;
    if (first) {
      await c('edit', id); await p.selectOption('#fp', 'project'); await p.fill('#fq', '2'); await c('yes'); await closed(); await has('#main', '1,980 บาทต่อเดือน');
      await c('pay', id); await c('yes'); await closed(); await go('money'); await has('#main', 'รายเดือน'); await c('void', 1); await c('yes'); await closed(); await has('#main', 'ยกเลิกแล้ว'); ok(true, 'a payment is noted and undone');
      await c('prices'); await p.fill('#p_proj_month', '1.5'); await c('yes'); await has('#derr', 'เต็มบาท'); await p.fill('#p_proj_month', '1000'); await c('yes'); await closed(); await has('#main', '1,000 บาทต่อเดือน'); ok(true, 'prices can be changed');
      await go('customers-' + id); await c('key', id); await c('yes'); await p.waitForSelector('#fm'); const key = (await p.inputValue('#fm')).match(/REPORT_KEY=(\w+)/)[1]; await c('no');
      await call('', 'seller_backup_report', { p_key: key, p_ok: false, p_note: 'disk' }); up = false; await c('check', id); await has('#toast', 'เปิดไม่ได้'); await go('home'); await has('#main', 'มี 2 เรื่องรอคุณ'); ok((await T()).includes('ไม่สำเร็จ'), 'a server that is down and a failed backup come up on the first page');
      await c('it', id); ok((await p.inputValue('#fm')).includes('disk'), 'the message for IT is ready'); await c('no'); await go('customers-' + id); await c('restart', id); ok((await D()).includes('ยังใช้ปุ่มนี้ไม่ได้'), 'restart says why it cannot yet'); await c('no');
      await go('history'); await has('#main', 'ยกเลิกรายการรับเงิน'); ok(true, 'the log shows it');
    }
    for (const x of ['home', 'customers', 'customers-' + id, 'money', 'servers', 'history']) { await go(x); await p.waitForTimeout(60); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + ' ' + x.slice(0, 11) + ': nothing sticks out'); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${x.slice(0, 11)}-${w}.png` }); }
    await p.click('#main [data-a=out], nav [data-a=out] >> visible=true').catch(async () => { await go('home'); await p.click('[data-a=out] >> visible=true'); });
    await p.waitForSelector('#ge'); ok(!(await p.innerHTML('body')).includes('หนึ่ง'), w + ': signing out leaves nothing on the page'); up = true; await ctx.close();
  }
  const own = f => fs.existsSync(path.join(ROOT, 'seller', f)), mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'seller/manifest.webmanifest'), 'utf8'));
  ok(mf.display === 'standalone' && mf.icons.every(i => own(i.src)) && !/(src|href)="\.\.\//.test(fs.readFileSync(path.join(ROOT, 'seller/index.html'), 'utf8')), 'it can be installed as an app of its own and needs no file outside its folder');
  ok(fs.readFileSync(path.join(ROOT, 'seller/supabase.min.js')).equals(fs.readFileSync(path.join(ROOT, 'libs/supabase.min.js'))), 'its copy of the Supabase library is the app’s version');
  await browser.close(); console.log(`seller: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
