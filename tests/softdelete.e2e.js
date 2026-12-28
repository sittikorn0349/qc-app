// Run: python3 -m http.server 8911 (repo root) & node tests/softdelete.e2e.js [path] [online]
// Soft delete for check items and photos: undo toast, per-document bin ("รายการที่ถูกลบ"), 30-day purge,
// bin kept in backups / left out of sent packages; online: deleted here + edited elsewhere = conflict for the user.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = 'http://localhost:8911/' + (process.argv[2] || '');
const ONLINE = process.argv[3] === 'online';
const PNG = '/tmp/qc-sd.png';
if (!fs.existsSync(PNG)) fs.writeFileSync(PNG, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.addInitScript(() => { try { localStorage.setItem('qa-welcomed', '1'); } catch (e) {} });
  if (ONLINE) { const { FAKE } = require('./online-mode.e2e.js'); await ctx.addInitScript(FAKE); }
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('native dialog: ' + d.message()); d.dismiss(); });
  const url = BASE + 'index.html' + (ONLINE ? '?mode=online' : '');
  await page.goto(url, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  const S = (f, a) => page.evaluate(f, a);
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(200); } return false; }
  const T = require('./rep.js')(page), go = h => S(x => { location.hash = x; }, h).then(() => page.waitForTimeout(400)), btn = t => page.locator('#qa-main button', { hasText: t }).first();

  console.log('\n[setup: a document with 3 items, a photo on item 1]');
  const docId = await T.start(); await T.meta(docId, { project: 'Tower A', docno: 'SD-1' });
  await T.items(docId, [{ id: 'sd1', loc: 'เสา C-3', chk: 'ระยะหุ้ม', res: 'fix' }, { id: 'sd2', loc: 'คาน B-2', chk: 'ระยะทาบ', res: 'fix' }, { id: 'sd3', loc: 'พื้น S-1', chk: 'แบบหล่อ', res: 'fix' }]);
  const photoId = await T.photo(docId, 'sd1'); await T.doc(docId);
  const aid = q => q && q.a || q, locs = async () => (await T.doc(docId)).items.map(i => i.loc).join('|');
  ok(!!photoId && !/^data:/.test(photoId), 'photo stored (' + String(photoId).slice(0, 12) + '…)');

  console.log('\n[delete a check and a photo on the pages]');
  await go('#/reports/item/' + docId + '/sd2'); await btn('ลบข้อนี้').click(); ok(await locs() === 'เสา C-3|คาน B-2|พื้น S-1', 'first press only asks (nothing deleted)');
  await btn('ยืนยัน ลบข้อนี้').click(); await page.waitForTimeout(800); let d = await T.doc(docId);
  ok(await locs() === 'เสา C-3|พื้น S-1' && d.bin.length === 1 && d.bin[0].item.loc === 'คาน B-2', 'the check is out of the report, kept in its bin');
  await go('#/reports/item/' + docId + '/sd1'); await page.locator('.u2-phb').first().click(); await btn('ลบรูปนี้').click(); await page.waitForTimeout(800); d = await T.doc(docId);
  ok(!d.items[0].before.length && d.bin.length === 2, 'photo removed, kept in the bin'); await page.waitForTimeout(1700);
  ok(await S((id) => window.__qcBlob(id).then(b => !!b, () => false), photoId), 'photo file still in the device store (restorable)');

  console.log('\n[later: reload, restore from "ข้อที่ลบแล้ว"]');
  await page.goto(url, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__qcApp && window.__qcRep); await page.waitForTimeout(800); await go('#/reports/all/' + docId + '/more');
  const rows = await S(() => [...document.querySelectorAll('#qa-main [data-bin]')].map(r => r.textContent));
  ok(rows.length === 2 && /รูปของ .*ระยะหุ้ม/.test(rows[0]) && /ระยะทาบ/.test(rows[1]), 'newest first: the photo, then item 2 ' + JSON.stringify(rows));
  ok(/เก็บไว้อีก 30 วัน/.test(rows[0] || ''), 'shows days left (30)');
  for (const k of [1, 0]) { await page.locator('#qa-main [data-bin="' + k + '"] button').click(); await page.waitForTimeout(500); }
  d = await T.doc(docId); ok(await locs() === 'เสา C-3|คาน B-2|พื้น S-1' && aid(d.items[0].before[0]) === photoId && !d.bin.length, 'item 2 and the photo are back, the bin is empty');
  ok(d.items[1].chk === 'ระยะทาบ' && d.items[1].res === 'fix', 'with everything that was filled in');
  const del = (iid) => S(([i, x]) => window.__qcForm.patchDoc(i, s => { const k = s.items.findIndex(q => q.id === x); s.bin.unshift({ t: 'item', at: new Date().toISOString(), i: k, item: s.items.splice(k, 1)[0] }); }), [docId, iid]);

  if (!ONLINE) {
    console.log('\n[backup keeps the bin; sent package leaves it out]');
    await del('sd3'); await T.doc(docId);
    const bk = await S(async () => {
      const d = window.__qcGetDoc(window.__qcForm.cur());
      const r = await QC.buildBackup({ records: [{ id: window.__qcForm.cur(), data: d }], folders: [], trashRecs: [], trashFolders: [], getPhoto: () => null });
      const z = await QC.readZip(r.blob), data = JSON.parse(await (await z.read('data.json')).text());
      return (data.inspections[0].bin || []).length;
    });
    ok(bk === 1, 'backup data.json carries the bin (1 entry)');
    const pk = await S(async () => { const p = await window.__qcSend.build([window.__qcForm.cur()], 'tester'); const z = await QC.readZip(p.blob); const docs = JSON.parse(await (await z.read('docs.json')).text()); return docs.map(x => !!x.bin); }).catch(e => 'err:' + e.message);
    ok(Array.isArray(pk) && pk.every(x => x === false), 'send package has no bin ' + JSON.stringify(pk));

    console.log('\n[30 days later: purged for good, photo file deleted]');
    // a deleted photo, and every bin entry aged by 31 days (as if deleted a month ago)
    await S(i => window.__qcForm.patchDoc(i, s => { const it = s.items[0]; s.bin.unshift({ t: 'ph', at: '', item: it.id, k: 'before', j: 0, p: it.before.shift() }); const old = new Date(Date.now() - 31 * 864e5).toISOString(); s.bin.forEach(e => { e.at = old; }); }), docId);
    await T.doc(docId);
    const aged = await S((id) => (window.__qcGetDoc(id).bin || []).every(e => Date.now() - new Date(e.at) > 30 * 864e5), docId);
    ok(aged, 'bin entries dated 31 days ago');
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500);
    ok(await until((id) => { const d = window.__qcGetDoc(id); return d && !(d.bin || []).length; }, docId), 'purged at start-up (bin empty)');
    ok(await until((id) => window.__qcBlob(id).then(b => !b, () => true), photoId), 'the deleted photo file is removed from the device');
  } else {
    console.log('\n[online: deleted here, edited on another device → conflict, not a silent delete]');
    ok(await until((no) => { const S = window.__fake.S, h = Object.values(S.insp).find(x => x.docno === no); return h && Object.values(S.items).filter(i => i.inspection_id === h.id).length === 3; }, 'SD-1', 12000), 'document synced with 3 items');
    const sid = await S((no) => { const S = window.__fake.S, h = Object.values(S.insp).find(x => x.docno === no); return Object.values(S.items).find(i => i.inspection_id === h.id && i.loc === 'คาน B-2').id; }, 'SD-1');
    await S((s) => { const it = window.__fake.S.items[s]; it.note = 'แก้จากอีกเครื่อง'; }, sid);   // no realtime event: this device has not seen it
    const sid2 = (await T.doc(docId)).items[1].id; await del(sid2);
    ok(await until(i => { const d = window.__qcForm.doc(i); return d && d.cf && Object.keys(d.cf).length === 1; }, docId), 'item comes back, flagged as a conflict');
    ok(await S((s) => !!window.__fake.S.items[s], sid), 'server row NOT deleted');
    await go('#/reports/all/' + docId); const card = await page.locator('#qa-main .u2-warn', { hasText: 'แก้จากอีกเครื่อง' }).textContent().catch(() => '');
    ok(/คุณลบข้อนี้ไว้/.test(card) && (await T.doc(docId)).items[1].note === 'แก้จากอีกเครื่อง', 'the report says so; the other device\'s edit is kept');
    ok(await until((no) => { const h = Object.values(window.__fake.S.insp).find(x => x.docno === no); return h && h.extra && h.extra.cf && Object.keys(h.extra.cf).length === 1; }, 'SD-1'), 'conflict flag synced (teammates see it too)');
    await btn('ลบต่อ').click(); await page.waitForTimeout(300);
    ok(await until((s) => !window.__fake.S.items[s], sid, 10000), '"ลบต่อ" → now deleted on the server');
    ok(await until((no) => { const h = Object.values(window.__fake.S.insp).find(x => x.docno === no); return h && h.extra && (h.extra.bin || []).some(e => e.t === 'item' && e.item.loc === 'คาน B-2'); }, 'SD-1'), 'and kept in the synced bin');
    console.log('\n[online: restore after the delete was synced]');
    await go('#/reports/all/' + docId + '/more'); await page.locator('#qa-main [data-bin] button').first().click();
    ok(await until((no) => { const S = window.__fake.S, h = Object.values(S.insp).find(x => x.docno === no); return Object.values(S.items).some(i => i.inspection_id === h.id && i.loc === 'คาน B-2'); }, 'SD-1', 10000), 'restored item is back on the server (same id, not a tombstone)');
  }

  ok(!errs.length, 'no page errors / native dialogs' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
