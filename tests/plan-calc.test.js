// node tests/plan-calc.test.js — baseline, S-curve, earned value, float, milestones, plan quality, PPC (pwa-plan-calc.js)
const P = require('../pwa-plan.js'), C = require('../pwa-plan-calc.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
const eq = (a, b, m) => { const s = JSON.stringify(a) === JSON.stringify(b); ok(s, m + (s ? '' : ' — got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b))); };
const near = (a, b, m) => ok(Math.abs(a - b) < 0.05, m + ' (' + a.toFixed(2) + ')');
const CAL = P.Calendar({ work: [1, 2, 3, 4, 5], hol: [] });
/* the same D the app builds (planData) */
const data = (ts, td, o = {}) => {
  const run = (f, st) => P.schedule(ts, { cal: CAL, start: '2027-03-01', status: st || td, forecast: f });
  const D = { ts, td, S: run(false), F: run(true), BS: null, bts: null, snaps: o.snaps || [] };
  if (o.base) { D.bts = o.base; D.BS = C.baseline(o.base, { cal: o.cal || CAL, start: '2027-03-01', on: o.on || '2027-03-01', dates: o.dates }); }
  return D;
};

console.log('\n[free float, every link type]');
const two = (type, lag, extra) => P.schedule([{ id: 'A', dur: 3 }, { id: 'B', dur: 4, preds: [{ id: 'A', type, lag }] }, { id: 'Z', dur: 20 }].concat(extra || []), { cal: CAL, start: '2027-03-01' });
eq(['FS', 'SS', 'FF'].map(t => two(t, 2).R.A.ff), [0, 0, 0], 'a link that sets the successor’s date leaves no free float (FS, SS, FF)');
let S = P.schedule([{ id: 'A', dur: 3 }, { id: 'W', dur: 8 }, { id: 'B', dur: 2, preds: [{ id: 'A' }, { id: 'W' }] }, { id: 'Z', dur: 20 }], { cal: CAL, start: '2027-03-01' });
eq([S.R.A.ff, S.R.A.tf, S.R.W.ff, S.R.W.tf], [5, 15, 0, 10], 'FS: A can slip 5 days before B moves, 15 before the project does');
S = P.schedule([{ id: 'A', dur: 3 }, { id: 'W', dur: 8 }, { id: 'B', dur: 2, preds: [{ id: 'A', type: 'SS' }, { id: 'W' }] }, { id: 'Z', dur: 20 }], { cal: CAL, start: '2027-03-01' });
eq(S.R.A.ff, 8, 'SS: counted from its start');
S = P.schedule([{ id: 'A', dur: 3 }, { id: 'B', dur: 9, preds: [{ id: 'A', type: 'FF' }] }, { id: 'Z', dur: 20 }], { cal: CAL, start: '2027-03-01' });
eq(S.R.A.ff, 6, 'FF: up to the successor’s finish');
S = P.schedule([{ id: 'A', dur: 3 }, { id: 'B', dur: 2, preds: [{ id: 'A', type: 'SF', lag: 1 }] }, { id: 'Z', dur: 20 }], { cal: CAL, start: '2027-03-01' });
eq(S.R.A.ff, 1, 'SF: successor finish − lag − own start');
ok(C.near({ tf: 5 }) && !C.near({ tf: 6 }) && !C.near({ tf: 0 }) && !C.near({ tf: 3, done: true }), 'nearly critical = 1–5 days of float, not finished');

console.log('\n[baseline never moves]');
const snap = [{ id: 'A', dur: 10, pct: 40, cons: { type: 'SNET', date: '2027-03-01' } }, { id: 'B', dur: 5, preds: [{ id: 'A' }] }];
const fin = td => data(snap, td, { base: snap, on: '2027-03-05' }).BS.finish;
eq([fin('2027-03-08'), fin('2027-04-20'), fin('2027-09-01')], ['2027-03-19', '2027-03-19', '2027-03-19'], 'an older baseline (no dates kept): same finish whenever it is opened');
ok(data(snap, '2027-04-20').S.finish > '2027-04-20', 'while the plan itself does move');
const lock = P.schedule(snap, { cal: CAL, start: '2027-03-01', status: '2027-03-05' }), kept = C.freeze(lock, null);
const six = P.Calendar({ work: [1, 2, 3, 4, 5, 6], hol: ['2027-03-03'] });
let B = C.baseline(snap, { cal: six, start: '2027-03-01', on: '2027-03-05', dates: kept });
eq([B.R.A.es, B.R.A.ef, B.R.B.ef, B.finish], [lock.R.A.es, lock.R.A.ef, lock.R.B.ef, lock.finish], 'dates kept at the lock: changing the working calendar later does not move it');
eq(JSON.parse(JSON.stringify(kept)).R.B, [lock.R.B.es, lock.R.B.ef, 5], 'kept as start, finish, duration');
const tree = [{ id: 'S', lvl: 0 }, { id: 'A', lvl: 1, dur: 3 }, { id: 'B', lvl: 1, dur: 2, preds: [{ id: 'A' }] }], tl = P.schedule(tree, { cal: CAL, start: '2027-03-01' });
B = C.baseline(tree, { cal: CAL, start: '2027-05-03', on: '2027-05-03', dates: C.freeze(tl) });
eq([B.R.S.es, B.R.S.ef, B.start], ['2027-03-01', '2027-03-05', '2027-03-01'], 'a category spans the kept dates of its tasks');
const cur = data([{ id: 'A', dur: 12 }, { id: 'B', dur: 5, preds: [{ id: 'A' }] }], '2027-03-01', { base: [{ id: 'A', dur: 10 }, { id: 'B', dur: 5, preds: [{ id: 'A' }] }] });
eq((v => [v.start, v.finish, v.dur])(P.variance(cur.S, cur.BS, 'B')), [2, 2, 0], 'variance: start +2, finish +2, duration 0');

console.log('\n[weights and shares]');
let ts = [{ id: 'S', lvl: 0, weight: 900 }, { id: 'A', lvl: 1, dur: 2 }, { id: 'B', lvl: 1, dur: 4 }, { id: 'M', lvl: 1, dur: 0 }, { id: 'X', lvl: 0, dur: 3, weight: 100 }];
S = P.schedule(ts, { cal: CAL, start: '2027-03-01' }); let W = C.weights(ts, S, 'boq');
eq([W.w.A, W.w.B, W.w.M, W.w.X, W.total, W.spread], [300, 600, 0, 100, 1000, true], 'a value on a category is spread over its tasks by days');
eq(C.weights(ts.map(t => Object.assign({}, t, { weight: 0 })), S, 'boq').mode, 'days', 'no value anywhere → by days');
for (const l of [[1, 1, 1], [1, 2, 3, 4, 5, 6, 7], [333.33, 0, 12.5, 999]]) near(C.shares(l).reduce((a, b) => a + b, 0), 100, 'shares add up to 100.0');
eq(C.shares([1, 1, 1]).slice().sort(), [33.3, 33.3, 33.4], 'thirds: 33.4 + 33.3 + 33.3');

console.log('\n[work added after the lock (VO)]');
const b0 = [{ id: 'A', dur: 5, weight: 1200 }], done = { id: 'A', dur: 5, weight: 1200, pct: 100, astart: '2027-03-01', afinish: '2027-03-05' };
let D = data([done, { id: 'V', dur: 5, weight: 800, preds: [{ id: 'A' }] }], '2027-03-08', { base: b0 });
near(C.actual(D, 'boq'), 100, 'work on plan stays 100% done'); near(C.planAt(D, 'boq', D.td), 100, 'against 100% planned — not 40% late');
eq((v => [v.n, v.value, v.pct, v.ids])(C.scope(D, 'boq').vo), [1, 800, 0, ['V']], 'the added work is reported apart: 1 task, 800');
D = data([done], '2027-03-08', { base: b0.concat([{ id: 'GONE', dur: 5, weight: 500 }]) });
near(C.actual(D, 'boq'), 100, 'a task deleted since the lock is out of both sides');
D = data([{ id: 'A', lvl: 0 }, { id: 'A1', lvl: 1, dur: 1, weight: 600, pct: 100 }, { id: 'A2', lvl: 1, dur: 1, weight: 600 }], '2027-03-08', { base: b0 });
near(C.actual(D, 'boq'), 50, 'a baseline task split into sub-tasks still counts, and they are not VO'); eq(C.scope(D, 'boq').vo, null, 'no VO then');

console.log('\n[S-curve, forecast, earned value]');
ts = [{ id: 'A', dur: 10, weight: 700, pct: 50, astart: '2027-03-01' }, { id: 'B', dur: 10, weight: 300, preds: [{ id: 'A' }] }];
const plan = [{ id: 'A', dur: 10, weight: 700 }, { id: 'B', dur: 10, weight: 300, preds: [{ id: 'A' }] }];
D = data(ts, '2027-03-15', { base: plan });
const E = C.earned(D, 'boq');
near(E.plan, 73, 'planned today: all of A + 1 day of B'); near(E.act, 35, 'done today: half of A');
eq([Math.round(E.pv), Math.round(E.ev), Math.round(E.sv), E.bac, E.spi.toFixed(2)], [730, 350, -380, 1000, '0.48'], 'PV 730 · EV 350 · SV −380 · BAC 1000 · SPI 0.48');
eq(C.earned(D, 'days').pv, null, 'no baht figures when weighted by days');
eq(D.F.finish, '2027-04-02', 'forecast finish: 5 days left of A, then B');
near(C.forecastAt(D, 'boq', D.td), 35, 'forecast starts from what is done'); near(C.forecastAt(D, 'boq', D.F.finish), 100, 'and reaches 100% on the forecast finish');
ok(C.forecastAt(D, 'boq', '2027-03-19') > 35 && C.forecastAt(D, 'boq', '2027-03-19') < C.forecastAt(D, 'boq', '2027-03-26'), 'rising in between');
D = data([{ id: 'A', dur: 5 }, { id: 'B', dur: 2, preds: [{ id: 'A' }] }], '2027-03-22');
eq([D.S.R.A.es, D.F.R.A.es, D.F.finish], ['2027-03-01', '2027-03-22', '2027-03-30'], 'work not started: the plan keeps its date, the forecast starts today');
D = data(ts, '2027-03-15', { base: plan }); let M = C.monthly(D, 'boq');
eq(M.map(r => r.m), ['2027-03', '2027-04'], 'months from start to forecast finish');
eq([M[0].act, M[1].act, M[1].fc], [35, null, 100], 'actual up to this month, forecast after');
for (const n of [3, 7, 11]) { const lt = Array.from({ length: n }, (_, i) => ({ id: 't' + i, dur: 17, weight: 100 + i * 37, preds: i ? [{ id: 't' + (i - 1) }] : [] }));
  const m = C.monthly(data(lt, '2027-03-15'), 'boq'); ok(m.reduce((a, r) => a + Math.round(r.planInc * 10), 0) === 1000 && m[m.length - 1].plan === 100, n + ' tasks: monthly plan adds up to exactly 100.0%'); }

console.log('\n[actual line: daily records]');
const snaps = [{ day: '2027-03-05', pct: 10 }, { day: '2027-03-10', pct: 25 }];
D = data(ts, '2027-03-15', { base: plan, snaps });
eq(C.actualAt(D, 'boq', '2027-03-08'), 10, 'the record of that day or the one before it');
ok(C.actualAt(D, 'boq', '2027-03-03') > 0, 'before the first record: worked out from the dates, not 0');
D = data(ts.concat([{ id: 'V', dur: 2, weight: 100 }]), '2027-03-15', { base: plan, snaps });
eq(C.records(D, 'boq').length, 0, 'records include the VO, so they are not mixed with baseline figures');

console.log('\n[path to a milestone, milestone status]');
ts = [{ id: 'A', dur: 5 }, { id: 'B', dur: 2 }, { id: 'M', dur: 0, preds: [{ id: 'A' }, { id: 'B' }] }, { id: 'X', dur: 30 }];
eq(Object.keys(C.drivers(P.schedule(ts, { cal: CAL, start: '2027-03-01' }), 'M')).sort(), ['A', 'M'], 'only the tasks that set its date');
eq(Object.keys(C.drivers(P.schedule([{ id: 'S', lvl: 0 }, { id: 'A', lvl: 1, dur: 5 }, { id: 'B', lvl: 1, dur: 1 }, { id: 'M', lvl: 0, dur: 0, preds: [{ id: 'S' }] }], { cal: CAL, start: '2027-03-01' }), 'M')).sort(), ['A', 'M'], 'through a link on a category');
const ms = (p, td, held) => { const t = [{ id: 'A', dur: 5, ...p.a }, { id: 'M', dur: 0, preds: [{ id: 'A' }], ...p.m }]; const d = data(t, td, { base: [{ id: 'A', dur: 5 }, { id: 'M', dur: 0, preds: [{ id: 'A' }] }] }); return C.milestone(d, t[1], held); };
eq(ms({}, '2027-03-01').st, 'ok', 'on plan');
eq(ms({ a: { astart: '2027-03-01', pct: 80 } }, '2027-03-05', t => t.id === 'A').st, 'risk', 'still on time but its driving task waits for a hold point → at risk');
let m1 = ms({}, '2027-03-04'); eq([m1.st, m1.diff > 0], ['late', true], 'forecast after the baseline date → late');
m1 = ms({ a: { pct: 100, astart: '2027-03-01', afinish: '2027-03-05' }, m: { pct: 100, afinish: '2027-03-05' } }, '2027-03-20'); eq([m1.st, m1.act, m1.diff], ['done', '2027-03-05', 0], 'done, with its real date');
ok(ms({}, '2027-03-01').soon && !ms({}, '2027-02-01').soon, 'due within 14 days → soon');

console.log('\n[plan quality]');
D = data([{ id: 'A', dur: 50 }, { id: 'B', dur: 5, preds: [{ id: 'A', lag: -2 }] }, { id: 'L', dur: 3, cons: { type: 'SNET', date: '2027-03-10' } }, { id: 'H', dur: 2, preds: [{ id: 'B', type: 'SS', lag: 1 }], cons: { type: 'FNLT', date: '2027-03-20' } }], '2027-03-01');
const Q = {}; C.quality(D).forEach(q => { Q[q.k] = q; });
eq([Q.nopred.ids, Q.nosucc.ids.includes('L'), Q.lead.n, Q.lag.n, Q.notfs.n, Q.hard.ids, Q.long.ids], [['L'], true, 1, 1, 1, ['H'], ['A']], 'no predecessor, no successor, lead, lag, not FS, fixed date, too long');
ok(Q.neg.n > 0 && !Q.neg.ok, 'negative float'); ok(Q.resp.n === 4 && !Q.missed, 'no owner; missed work needs a baseline');
D = data([{ id: 'A', dur: 5 }], '2027-03-22', { base: [{ id: 'A', dur: 5 }] }); const Q2 = {}; C.quality(D).forEach(q => { Q2[q.k] = q; });
eq([Q2.missed.n, Q2.bei.val, Q2.cpli.ok], [1, 0, false], 'missed against the baseline, BEI, CPLI');

console.log('\n[PPC and reasons]');
const cm = [['done'], ['done'], ['blocked', 'วัสดุยังไม่มา: เหล็ก DB16'], ['promised'], ['assigned'], ['declined', 'คนไม่พอ: ']].map(([state, blocker], i) => ({ task_id: 't' + i, week: '2027-03-01', state, blocker: blocker || '' }));
eq(C.ppc(cm), [{ week: '2027-03-01', promised: 4, done: 2, open: 1, ppc: 50 }], '2 of 4 promised = 50% (unanswered and turned down do not count)');
eq(C.ppc([{ week: '2027-03-01', state: 'assigned' }])[0].ppc, null, 'nothing promised → no figure');
eq(C.reasons(cm.concat([{ week: '2027-03-01', state: 'blocked', blocker: 'ฝนตก' }])).map(r => r.why + r.n), ['วัสดุยังไม่มา1', 'คนไม่พอ1', 'อื่น ๆ1'], 'reasons counted by kind; older free text under อื่น ๆ');

console.log('\n[the day a task really passed]');
const it = o => Object.assign({ res: 'ok' }, o), rep = (date, ...items) => ({ date, items });
eq(C.passedOn([rep('2027-03-04', it(), it({ res: 'fix', rres: 'ok', rdate: '2027-03-09' }))]), '2027-03-09', 'the last recheck, not today');
eq(C.passedOn([rep('2027-03-04', it(), it({ res: 'na' }))]), '2027-03-04', '“ไม่เกี่ยวข้อง” does not keep the task open');
eq([C.passedOn([rep('2027-03-04', it({ res: 'na' }))]), C.passedOn([rep('2027-03-04', it({ res: '' }), it())]), C.passedOn([])], [null, null, null], 'only n/a, or an item with no result → not finished');
eq(C.passedOn([rep('2027-03-04', it({ res: 'bad', cto: 'd2.i1' }))], () => ({ it: it({ res: 'bad', rres: 'ok', rdate: '2027-03-12' }), date: '2027-03-10' })), '2027-03-12', 'carried to a newer report: closed there');
eq(C.passedOn([rep('2027-03-04', it({ res: 'bad', cto: 'd2.i1' }))], () => null), null, 'carried and not found → not finished');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
