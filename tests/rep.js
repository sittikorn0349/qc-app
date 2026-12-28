// Reports in tests: made and changed through the engine the pages call (window.__qcRep, window.__qcForm), read back as saved.
module.exports = p => {
  const S = (f, a) => p.evaluate(f, a);
  const R = {
    /* a new report of a form ('qc-inspection', 'safety', 'wf:rebar'); o = {project, zone, task, step, req, folder} */
    start: (form, o) => S(([f, x]) => window.__qcRep.start(f, x), [form || 'qc-inspection', o || {}]),
    doc: id => S(i => window.__qcForm.drain().then(() => JSON.parse(JSON.stringify(window.__qcForm.doc(i)))), id),
    meta: (id, m) => S(([i, x]) => window.__qcForm.patchDoc(i, s => { Object.assign(s.meta, x); }), [id, m]),
    /* the checks of the report, all replaced: [{loc, chk, res, note, …}] */
    items: (id, l) => S(([i, list]) => window.__qcForm.patchDoc(i, s => { s.items = list.map((x, k) => Object.assign({ id: 'i' + Date.now().toString(36) + k, loc: '', chk: '', res: '', note: '', cat: '', ref: '', rres: '', rnote: '', rdate: '', before: [], after: [] }, x)); }), [id, l]),
    /* some fields of one check, by its place in the list or its id */
    item: (id, k, m) => S(([i, n, x]) => window.__qcForm.patchDoc(i, s => { Object.assign(typeof n === 'number' ? s.items[n] : s.items.find(y => y.id === n), x); }), [id, k, m]),
    /* a photo of w × h on a check; answers its id in the photo store */
    photo: (id, k, w, h, to) => S(async ([i, n, W, H, t]) => {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#7A8899'; g.fillRect(0, 0, W, H); g.fillStyle = '#223'; g.fillRect(W / 4, H / 4, W / 3 + Math.random() * W / 8, H / 3);
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8)), a = (await (await window.claude.use('assets')).upload(b)).id;
      await window.__qcForm.patchDoc(i, s => { (typeof n === 'number' ? s.items[n] : s.items.find(y => y.id === n))[t].push({ a }); }); return a;
    }, [id, k, w || 640, h || 480, to || 'before']),
    /* signed by the inspector, as the signing page saves it (offline) */
    sign: (id, name, more) => S(([i, n, m]) => window.__qcForm.patchDoc(i, s => {
      const at = new Date().toISOString(), open = s.items.some(x => x.chk && (x.res === 'bad' || x.res === 'fix') && x.rres !== 'ok');
      s.sign.inspector = Object.assign({ name: n, date: s.meta.date, at, img: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }, m || {}); s.sign.done = { res: open ? 'fix' : 'ok', at };
    }), [id, name || 'วิศวกรสมชาย', more]),
    /* a PDF of the report: {n: pages, html: what is on them}. kind: 'full' | 'pend' */
    pdf: (id, kind) => S(async ([i, k]) => { window.__qcLastPlanPages = ''; const b = await window.__qcRep.file(k, window.__qcForm.doc(i), i), t = await b.text(); return { n: (t.match(/\/Type \/Page\b/g) || []).length, html: window.__qcLastPlanPages || '' }; }, [id, kind || 'full']),
  };
  /* on the page “เลือกแบบฟอร์ม”: tap a form, answer the new report's id */
  R.pick = async id => {
    await p.waitForSelector('#qa-main [data-form="' + id + '"]', { state: 'attached' });
    await S(f => { const b = document.querySelector('#qa-main [data-form="' + f + '"]'), d = b.closest('details'); if (d) d.open = true; b.click(); }, id);
    return R.opened();
  };
  /* the report of the page that just opened (its checks or its head) */
  R.opened = async () => { await p.waitForFunction(() => /^#\/(tasks\/check|reports\/info)\//.test(location.hash)); await p.waitForTimeout(500); return S(() => decodeURIComponent(location.hash.split('/')[3])); };
  return R;
};
