// The test-database switch (localStorage qc-dev-cfg, docs/TEST-DB.md) works on the developer's own computer only:
// on github.io (main app and beta) the app always talks to the live database, whatever is stored in the browser.
const { chromium } = require('playwright');
const http = require('http');
const LIVE = 'https://kcuhizrtegornpqtaijx.supabase.co', DEV = 'http://127.0.0.1:54321';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
const get = path => new Promise((res, rej) => http.get('http://localhost:8911' + path, r => { const b = []; r.on('data', d => b.push(d)); r.on('end', () => res({ status: r.statusCode, contentType: r.headers['content-type'], body: Buffer.concat(b) })); }).on('error', rej));
(async () => {
  const b = await chromium.launch();
  /* which address does createClient get? the library is replaced: nothing leaves this computer */
  async function url(origin, dir, cfg) {
    const c = await b.newContext({ serviceWorkers: 'block' });
    await c.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) return r.abort();
      const p = u.pathname.replace(dir, '/');
      if (/supabase\.min\.js$/.test(p)) return r.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(u,k){window.__got=[u,k];throw new Error("stop")}}' });
      return r.fulfill(await get(p === '/' ? '/index.html' : p));
    });
    await c.addInitScript(v => { if (v) localStorage.setItem('qc-dev-cfg', v); }, cfg);
    const p = await c.newPage();
    await p.goto(origin + dir + 'index.html?mode=online', { waitUntil: 'domcontentloaded' });
    const got = await p.evaluate(() => window.__got);
    await c.close();
    return got || [];
  }
  const cfg = JSON.stringify({ url: DEV, key: 'k' });
  for (const [o, d, n] of [['https://sittikorn0349.github.io', '/qc-app/', 'main app'], ['https://sittikorn0349.github.io', '/qc-app/beta/', 'beta'], ['https://localhost.example.com', '/', 'a look-alike host']])
    ok((await url(o, d, cfg))[0] === LIVE, `${n}: qc-dev-cfg is ignored, live database`);
  ok((await url('http://localhost:8911', '/', cfg)).join() === DEV + ',k', 'localhost + qc-dev-cfg: the test database');
  ok((await url('http://127.0.0.1:8911', '/', cfg))[0] === DEV, '127.0.0.1 too');
  ok((await url('http://localhost:8911', '/', null))[0] === LIVE, 'localhost without it: as before');
  ok((await url('http://localhost:8911', '/', '{broken'))[0] === LIVE, 'a broken value is ignored');
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
