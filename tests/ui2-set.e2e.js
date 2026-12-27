// The new front end as the only one: ฉัน and its settings (J19), the data page (J19-6), the report library and one report (J17),
// the overview (J6-4), notifications (J18-2); every page opens for every role without an error, in the new look, within the screen.
const { run } = require('./ui2-fx.js');
const PAGES = ['#/today', '#/', '#/me', '#/me/set', '#/me/project', '#/me/features', '#/data', '#/company', '#/help', '#/install', '#/reports', '#/overview', '#/noti', '#/search', '#/tasks', '#/tasks/all',
  '#/cal', '#/drawings', '#/matrix', '#/plan', '#/docs', '#/members', '#/roles', '#/weekly', '#/newproject', '#/welcome', '#/join', '#/c/s2', '#/c/s2/all', '#/me/newsub'];
run('ui2-set', async ({ open, ok }) => {
  let p, t;
  /* ---------- every page, every role ---------- */
  for (const role of ['qc', 'pm', 'foreman']) {
    p = await open(role); const bad = [];
    for (const h of PAGES) {
      await p.go(h); await p.waitForTimeout(250);
      const r = await p.evaluate(() => { const m = document.querySelector('#qa-main'), s = location.hash === '#/' ? document.querySelector('.qa-side') : m, hd = s && s.querySelector('.qa-hd'), v = hd && getComputedStyle(hd).backgroundColor;
        return { t: s ? s.innerText.trim() : '', navy: v === 'rgb(11, 31, 58)', hd: !!hd }; });
      if (!r.t || /แสดงหน้านี้ไม่สำเร็จ/.test(r.t)) bad.push(h + ' empty or failed'); if (r.hd && !r.navy) bad.push(h + ' header not navy'); if (await p.wide() > 0) bad.push(h + ' wider than the phone');
    }
    ok(!bad.length, role + ': ' + PAGES.length + ' pages open in the new look', bad); await p.ctx.close();
  }

  /* ---------- the overview counts like Today ---------- */
  p = await open('pm'); await p.go('#/overview'); await p.waitForTimeout(500); t = await p.$$eval('.u2-kpi b', a => a.map(e => e.textContent)); ok(t.length === 4 && /%/.test(t[0]) && t[2] === '7' && t[3] === '2', 'overview: plan, done, 7 open, 2 overdue', t); await p.ctx.close();

  /* ---------- settings ---------- */
  p = await open('qc'); await p.go('#/me/set'); await p.fill('#st-code', 'ab1'); await p.click('.u2-ft .pri'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => localStorage.getItem('qc-code')) === 'ab1', 'settings are saved on this device');
  await p.click('#st-big'); ok(await p.evaluate(() => localStorage.getItem('qa-big')) === '1', 'large text on'); await p.click('#st-big'); await p.shot('set');
  await p.go('#/data'); await p.waitForTimeout(400); t = await p.text();
  ok(['สถานะ', 'รอส่ง', 'สำรองข้อมูลเป็นไฟล์', 'ถังขยะ', 'ข้อมูลของคุณเก็บไว้ที่ไหน'].every(x => t.includes(x)), 'the data page', t.slice(0, 300)); await p.shot('data');

  /* ---------- the report library ---------- */
  await p.go('#/reports'); const n = await p.$$eval('[data-doc]', a => a.length); ok(n >= 3, 'all reports of the project', n);
  await p.click('.u2-pg [role=radio]:has-text("มีจุดค้าง")'); const o = await p.$$eval('[data-doc]', a => a.length); ok(o > 0 && o <= n, 'only those with open checks', [n, o]);
  await p.click('.u2-pg [role=radio]:has-text("ทั้งหมด")'); await p.fill('.u2-pg input[type=search]', 'ไม่มีแน่นอน'); ok(!(await p.$('[data-doc]')) && (await p.text()).includes('ไม่พบรายงานที่ตรงกัน'), 'search without a result says so');
  await p.fill('.u2-pg input[type=search]', ''); await p.go('#/reports/view/rb2'); await p.waitForTimeout(300); t = await p.text(); await p.shot('report');
  ok(['รายงานผลการตรวจ', 'ผู้ตรวจ', 'ลงนาม', 'ต้องแก้'].every(x => t.includes(x)) && (await p.$$eval('.u2-ft .u2-b', a => a.map(e => e.innerText))).includes('บันทึกเป็นไฟล์ PDF'), 'one report to read, with its PDF', t.slice(0, 300));
  await p.go('#/reports/view/nothing'); ok((await p.text()).includes('ไม่พบรายงานนี้'), 'a report that is not here'); await p.ctx.close();

  /* ---------- who may not ---------- */
  p = await open('foreman'); await p.go('#/me'); t = await p.text(); ok(!t.includes('ตั้งค่าโครงการ') && !t.includes('ยศและสิทธิ์'), 'a foreman does not get the project settings', t); await p.ctx.close();
});
