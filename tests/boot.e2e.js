// Opening the app: nothing of the report form (or an old version) shows before the first page is drawn; a failed start says so;
// an installed older version is replaced at once, its cached app files are cleared, and what is stored on the device stays.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m, x === undefined ? '' : JSON.stringify(x)); } };
// an older version, as it is on people's phones: cache first, its own reload note, no pwa-ui2.js
const OLD = { '/index.html': `<!doctype html><title>old</title><h1>หน้าเก่า</h1><script>navigator.serviceWorker.register('./sw.js')</script>`,
  '/sw.js': `var V='qc-v53';self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(['./','./index.html'])).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>e.respondWith(caches.open(V).then(c=>c.match(e.request,{ignoreSearch:true})).then(h=>h||fetch(e.request))));`,
  '/sign.html': '<!doctype html><title>sign</title><h1>กำลังลงนาม</h1>' };
const S = { old: false, bump: '', slow: 0, lose: '' };
const server = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  const send = (b, t) => setTimeout(() => { r.writeHead(200, { 'Content-Type': t, 'Cache-Control': 'no-store' }); r.end(b); }, /\.js$/.test(u) ? S.slow : 0), t = TYPES[path.extname(u)] || 'application/octet-stream';
  if (S.old) return OLD[u] ? send(OLD[u], t) : (r.writeHead(404), r.end());
  if (S.lose && u === S.lose) { r.writeHead(500); return r.end(); }
  const f = path.join(ROOT, u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (u === '/sw.js' && S.bump) b = b.toString().replace(/qc-v\d+/, S.bump); send(b, t);
});
(async () => {
  await new Promise(r => server.listen(0, r)); const BASE = `http://localhost:${server.address().port}/`, b = await chromium.launch();
  const open = async (o) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, ...o }); await c.route(/fonts\.|supabase\.co/, r => r.abort()); const p = await c.newPage(); p.setDefaultTimeout(20000); return { c, p }; };
  // every drawn frame: is anything on screen that is not the start-up screen, a page of the app or the sign-in window
  const watch = p => p.addInitScript(() => { window.__seen = []; const look = () => { if (document.body) window.__seen.push([...document.body.children].filter(n => !/^(SCRIPT|STYLE|TEMPLATE|LINK)$/.test(n.tagName) && !n.matches('#qc-boot, #qa, .qo-ov') && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden' && n.innerText.trim()).map(n => n.id || n.className).join()); requestAnimationFrame(look); }; requestAnimationFrame(look); });

  console.log('[start-up on a slow connection]');
  for (const [n, q, first] of [['on this device', '', '#qa-main'], ['online', '?mode=online', '.qo-ov']]) {
    const { c, p } = await open({ serviceWorkers: 'block' }); await watch(p); S.slow = 60;
    p.goto(BASE + 'index.html' + q).catch(() => {}); await p.waitForSelector('#qc-boot');
    ok(/กำลังเปิดแอป/.test(await p.innerText('#qc-boot')), n + ': the start-up screen comes first');
    await p.waitForSelector(first, { state: 'visible' }); await p.waitForTimeout(300); const seen = await p.evaluate(() => window.__seen);
    ok(seen.length > 5 && seen.every(v => !v) && !(await p.$('.wrap, #items, #m-docno')), n + ': nothing of the old look shows on the way', [seen.length, [...new Set(seen)]]);
    if (!q) ok(!(await p.isVisible('#qc-boot')), 'the start-up screen is gone when the first page is there');
    else { const t = await p.innerText('.qo-ov'); ok(/เข้าสู่ระบบ/.test(t) && /เข้าด้วย Google/.test(t) && /ใช้แบบออฟไลน์/.test(t), 'sign-in in the new look', t);
      ok(await p.$eval('.qo-ov h2', e => getComputedStyle(e).backgroundColor === 'rgb(11, 31, 58)' && e.getBoundingClientRect().width === innerWidth && e.getBoundingClientRect().top === 0), 'its header is navy and as wide as the phone');
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/login.png' }); }
    await c.close();
  }
  S.slow = 0;

  console.log('[a start that fails]');
  { const { c, p } = await open({ serviceWorkers: 'block' }); S.lose = '/pwa-app.js'; await p.goto(BASE + 'index.html'); await p.waitForSelector('#qc-boot button');
    ok(/ใช้เวลานานกว่าปกติ[\s\S]*ลองใหม่/.test(await p.innerText('#qc-boot')), 'says that it takes long, and what is saved is kept'); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/failed.png' });
    S.lose = ''; await p.click('#qc-boot button'); await p.waitForSelector('#qa-main', { state: 'visible' }); ok(true, '"ลองใหม่" opens the app'); await c.close(); }

  console.log('[from an installed older version]');
  { const { c, p } = await open(); S.old = true; await p.goto(BASE); await p.waitForFunction(() => navigator.serviceWorker.controller);
    const sg = await c.newPage(); await sg.goto(BASE + 'sign.html');
    await p.evaluate(async () => { localStorage.setItem('keep', '1'); await caches.open('qc-beta-v40'); await new Promise((r, j) => { const q = indexedDB.open('mine', 1); q.onupgradeneeded = () => q.result.createObjectStore('docs').put('รายงาน', 'a'); q.onsuccess = () => { q.result.close(); r(); }; q.onerror = j; }); });
    const titles = []; p.on('response', async r => { if (r.url() === BASE) titles.push(/<title>old/.test(await r.text().catch(() => '')) ? 'old' : 'new'); });
    S.old = false; await p.goto(BASE).catch(() => {});
    await p.waitForSelector('#qa-main', { state: 'visible' }); ok(titles[0] === 'old' && titles.length === 2, 'the old version opens from its cache once and is replaced by itself, without a tap', titles);
    ok(await p.evaluate(() => /อัปเดตเป็นรุ่นใหม่/.test(document.querySelector('#qc-boot span').textContent)), 'its first start says that it was updated');
    const ks = await p.evaluate(() => caches.keys()); ok(!ks.includes('qc-v53') && ks.includes('qc-beta-v40') && ks.some(k => /^qc-v\d+$/.test(k)), 'the old app files are cleared, the test version’s are left alone', ks);
    ok(await p.evaluate(() => new Promise(r => { const q = indexedDB.open('mine', 1); q.onsuccess = () => { const g = q.result.transaction('docs').objectStore('docs').get('a'); g.onsuccess = () => r(g.result === 'รายงาน' && localStorage.getItem('keep') === '1'); }; })), 'what is stored on the device stays');
    ok(/กำลังลงนาม/.test(await sg.innerText('body')), 'a page someone is signing on is not reopened'); await sg.close();

    // the same, but a report was saved a moment ago: left alone, so nothing being typed is lost
    const k = await open(); S.old = true; await k.p.goto(BASE); await k.p.waitForFunction(() => navigator.serviceWorker.controller);
    await k.p.evaluate(() => new Promise((r, j) => { const q = indexedDB.open('qc-offline', 1); q.onupgradeneeded = () => { q.result.createObjectStore('docs', { keyPath: 'path' }).put({ path: 'x', data: { updatedAt: new Date().toISOString() } }); q.result.createObjectStore('blobs'); }; q.onsuccess = () => { q.result.close(); window.__first = 1; r(); }; q.onerror = j; }));
    S.old = false; await k.p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => 1)); await k.p.waitForFunction(() => caches.keys().then(a => !a.includes('qc-v53'))); await k.p.waitForTimeout(1500);
    ok(await k.p.evaluate(() => window.__first === 1), 'a report saved a moment ago: the open page is not reloaded under the person’s hands');
    await k.p.goto(BASE); await k.p.waitForSelector('#qa-main', { state: 'visible' }); ok(true, 'and the next opening is the new version'); await k.c.close();

    console.log('[from one new version to the next]');
    await p.goto(BASE); await p.waitForSelector('#qa-main', { state: 'visible' }); await p.waitForFunction(() => navigator.serviceWorker.controller);
    S.bump = 'qc-v9001'; await p.evaluate(() => { window.__first = 1; }); await p.reload(); await p.evaluate(() => { window.__first = 1; });
    await p.waitForFunction(() => !window.__first && window.__qcApp); ok(true, 'just opened and not touched: goes to the new version at once');
    await p.waitForTimeout(2000); await p.keyboard.press('Shift'); await p.evaluate(() => { window.__first = 1; });
    S.bump = 'qc-v9002'; await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => 1));   /* what coming back to the app does */
    await p.waitForSelector('.qc-update'); await p.waitForTimeout(800); ok(await p.evaluate(() => window.__first === 1), 'already in use: only the note, no reload while working'); await c.close(); }
  await b.close(); server.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ✗ stopped:', e.message.split('\n')[0]); console.log(pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
