// node tests/plan-engine.test.js — scheduling rules checked against Microsoft Project results (day resolution)
const P = require('../pwa-plan.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' — got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)));
const MF = { work: [1, 2, 3, 4, 5], hol: [] };           // MS Project's standard calendar
const run = (ts, o) => P.schedule(ts, Object.assign({ calendar: MF, start: '2027-03-01' }, o || {}));

console.log('\n[links, Mon–Fri]');
let S = run([
  { id: 'A', dur: 5 }, { id: 'B', dur: 3, preds: [{ id: 'A', type: 'FS' }] },
  { id: 'C', dur: 2, preds: [{ id: 'A', type: 'SS', lag: 2 }] },
  { id: 'D', dur: 4, preds: [{ id: 'B', type: 'FF' }] },
  { id: 'E', dur: 2, preds: [{ id: 'A', type: 'SF' }] },
  { id: 'M', dur: 0, preds: [{ id: 'B', type: 'FS' }] },
]);
eq([S.R.A.es, S.R.A.ef], ['2027-03-01', '2027-03-05'], '5-day task Mon→Fri');
eq([S.R.B.es, S.R.B.ef], ['2027-03-08', '2027-03-10'], 'FS successor starts next working day (skips weekend)');
eq([S.R.C.es, S.R.C.ef], ['2027-03-03', '2027-03-04'], 'SS+2');
eq([S.R.D.es, S.R.D.ef], ['2027-03-05', '2027-03-10'], 'FF: finishes with B');
eq([S.R.E.es, S.R.E.ef], ['2027-03-01', '2027-03-02'], 'SF held at project start');
eq(S.R.M.ef, '2027-03-10', 'milestone after B shows on B\'s finish day');
eq([S.R.A.crit, S.R.B.crit, S.R.C.crit, S.R.C.tf], [true, true, false, 4], 'critical path A→B, C has 4 days float');
eq(S.finish, '2027-03-10', 'project finish');

console.log('\n[negative lag, lag across a weekend]');
S = run([{ id: 'A', dur: 5 }, { id: 'B', dur: 2, preds: [{ id: 'A', type: 'FS', lag: -2 }] }, { id: 'C', dur: 1, preds: [{ id: 'A', type: 'FS', lag: 2 }] }]);
eq(S.R.B.es, '2027-03-04', 'FS-2 overlaps two days');
eq(S.R.C.es, '2027-03-10', 'FS+2 counts working days');

console.log('\n[Mon–Sat with Thai holidays]');
S = P.schedule([{ id: 'A', dur: 5 }, { id: 'B', dur: 2, preds: [{ id: 'A' }] }], { start: '2026-12-01' });
eq([S.R.A.es, S.R.A.ef], ['2026-12-01', '2026-12-08'], 'Dec 5 (Sat), Sunday and Dec 7 (substitute) skipped');
eq([S.R.B.es, S.R.B.ef], ['2026-12-09', '2026-12-11'], 'Dec 10 skipped');
S = P.schedule([{ id: 'A', dur: 6 }], { start: '2027-03-01' });
eq(S.R.A.ef, '2027-03-06', 'Saturday is a working day');
S = P.schedule([{ id: 'A', dur: 3 }], { start: '2027-03-01', calendar: { work: [1, 2, 3, 4, 5, 6], hol: [], on: [], off: ['2027-03-02'] } });
eq(S.R.A.ef, '2027-03-04', 'project holiday added by hand');

console.log('\n[outline: summary tasks]');
S = run([{ id: 'S', lvl: 0, name: 'โครงสร้าง' }, { id: 'A', lvl: 1, dur: 3 }, { id: 'B', lvl: 1, dur: 2, preds: [{ id: 'A' }] }, { id: 'X', lvl: 0, dur: 1, preds: [{ id: 'S' }] }]);
eq([S.R.S.sum, S.R.S.es, S.R.S.ef, S.R.S.dur, S.R.S.out, S.R.B.out], [true, '2027-03-01', '2027-03-05', 5, '1', '1.2'], 'summary spans its tasks; outline numbers');
eq(S.R.X.es, '2027-03-08', 'link from a summary waits for its last task');
S = run([{ id: 'Z', dur: 2 }, { id: 'S', lvl: 0, preds: [{ id: 'Z' }] }, { id: 'A', lvl: 1, dur: 1 }, { id: 'B', lvl: 1, dur: 1 }]);
eq([S.R.A.es, S.R.B.es], ['2027-03-03', '2027-03-03'], 'link into a summary moves every task under it');
S = run([{ id: 'S', lvl: 0 }, { id: 'A', lvl: 1, dur: 4, pct: 50 }, { id: 'B', lvl: 1, dur: 4, pct: 100 }]);
eq(Math.round(S.R.S.pct), 75, 'summary % is duration-weighted');

console.log('\n[constraints]');
S = run([{ id: 'A', dur: 2, cons: { type: 'SNET', date: '2027-03-06' } }]);
eq(S.R.A.es, '2027-03-08', 'SNET on a Saturday (Mon–Fri) → Monday');
S = run([{ id: 'A', dur: 5 }, { id: 'B', dur: 2, preds: [{ id: 'A' }], cons: { type: 'MSO', date: '2027-03-03' } }]);
ok(S.R.B.es === '2027-03-03' && /ต้องเริ่ม/.test(S.R.B.conf), 'MSO holds the date and reports the conflict');
S = run([{ id: 'A', dur: 5 }, { id: 'B', dur: 2, preds: [{ id: 'A' }], cons: { type: 'FNLT', date: '2027-03-08' } }]);
ok(/เสร็จไม่หลัง/.test(S.R.B.conf) && S.R.B.tf < 0, 'FNLT missed → conflict + negative float');
S = run([{ id: 'A', dur: 3, cons: { type: 'FNET', date: '2027-03-12' } }]);
eq([S.R.A.es, S.R.A.ef], ['2027-03-10', '2027-03-12'], 'FNET');
S = run([{ id: 'A', dur: 2, start: '2027-03-03' }]);
eq(S.R.A.es, '2027-03-03', 'plans made before constraints: start date kept as "start no earlier than"');

console.log('\n[actual dates and progress]');
S = run([{ id: 'A', dur: 5, astart: '2027-03-02', pct: 40 }, { id: 'B', dur: 1, preds: [{ id: 'A' }] }], { status: '2027-03-10' });
eq([S.R.A.es, S.R.A.ef, S.R.A.slip], ['2027-03-02', '2027-03-12', 4], 'behind schedule: remaining 3 days from the status date (4 days later than planned Mar 8)');
eq(S.R.B.es, '2027-03-15', 'successor moves');
S = run([{ id: 'A', dur: 5, astart: '2027-03-01', afinish: '2027-03-03', pct: 100 }, { id: 'B', dur: 1, preds: [{ id: 'A' }] }]);
eq([S.R.A.dur, S.R.B.es], [3, '2027-03-04'], 'finished early: actual duration, successor pulled in');
S = run([{ id: 'A', dur: 2 }], { status: '2027-03-05' });
ok(S.R.A.late && S.R.A.lateFinish, 'not started by its start date → flagged late');

console.log('\n[loops, links text]');
S = run([{ id: 'A', dur: 1, preds: [{ id: 'B' }] }, { id: 'B', dur: 1, preds: [{ id: 'A' }] }]);
ok(S.loop && S.warn.length === 1, 'a loop is reported, not hung');
const outs = { '1': 'A', '2': 'B', '3': 'C' };
const pr = P.parsePreds('1, 2SS+3; 3FF-1', o => outs[o]);
eq(pr.links, [{ id: 'A', type: 'FS', lag: 0 }, { id: 'B', type: 'SS', lag: 3 }, { id: 'C', type: 'FF', lag: -1 }], 'predecessor text like MS Project');
eq(P.predText(pr.links, id => ({ A: '1', B: '2', C: '3' })[id]), '1, 2SS+3, 3FF-1', 'and back to text');
eq(P.parsePreds('9, x', o => outs[o]).bad, ['9', 'x'], 'unknown rows reported');

console.log('\n[baseline variance]');
const base = run([{ id: 'A', dur: 5 }]), cur = run([{ id: 'A', dur: 7 }]);
eq(P.variance(cur, base, 'A').finish, 2, 'finish 2 working days later than baseline');

console.log('\n[older server: fields ride inside preds]');
const row = { id: 'x', name: 'a', preds: [{ id: 'A', type: 'FS', lag: 0 }], lvl: 2, cons: { type: 'MSO', date: '2027-03-01' }, astart: '2027-03-01', afinish: null };
const pk = P.pack(row);
ok(!('lvl' in pk) && !('cons' in pk) && pk.preds.length === 2 && pk.preds[1].$x.lvl === 2, 'packed');
eq(P.unpack(pk), Object.assign({}, row, { afinish: undefined }), 'unpacked back');
eq(P.pack(P.unpack(P.pack(row))).preds.length, 2, 'packing twice does not duplicate');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
