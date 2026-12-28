// Rules of pwa-drawset.js (drawing number, discipline, floor, kind, title-block choice) — node tests/drawset.unit.js
const C = require('../pwa-drawset.js');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('  ✗ ' + m); };
const nos = s => C.findNos(s).map(f => f.no);
ok(JSON.stringify(nos('S1-02 A2-02A A2-01-B EE-05 SN-0A S0-03')) === JSON.stringify(['S1-02','A2-02A','A2-01-B','EE-05','SN-0A','S0-03']), 'numbers of every kind');
ok(nos('SB-1 WF - 450x200 PICO-GU10 MEP-08 STR-18 ARC-06 DB12 C1 F2 -0.60').length === 0, 'not drawing numbers: steel labels, products, query codes, bars');
ok(nos('A2–02A').join() === 'A2-02A', 'long dash');
ok(C.discipline('S1-02') === 'โครงสร้าง' && C.discipline('A2-02A') === 'สถาปัตย์' && C.discipline('EE-05') === 'ไฟฟ้า' && C.discipline('SN-01') === 'สุขาภิบาล', 'discipline by prefix');
ok(C.discipline('EE-09', 'ระบบปรับอากาศ ชั้น 1') === 'ปรับอากาศ', 'air-con sheets inside the electrical set');
ok(C.discipline('X1-01') === 'อื่นๆ' || C.findNos('X1-01').length === 0, 'unknown prefix');
ok(C.discipline('Q-01', '', [['Q', 'สุขาภิบาล']]) === 'สุขาภิบาล', 'company rule');
ok(C.floorOf('แปลนโครงสร้างพื้นชั้น 2') === '2' && C.floorOf('แปลนโครงสร้างฐานราก') === 'F' && C.floorOf('แปลนโครงสร้างหลังคา') === 'R' && C.floorOf('รายการประกอบแบบ') === '', 'floor');
ok(C.kindOf('แปลนพื้นชั้น 1') === 'แปลน' && C.kindOf('รูปตัด A และ B') === 'รูปตัด' && C.kindOf('แบบขยายคาน (4)') === 'แบบขยาย' && C.kindOf('มาตรฐานงานโครงสร้าง 1') === 'มาตรฐาน', 'kind');
ok(C.qcCatsOf('แปลนโครงสร้างพื้นชั้น 2', 'โครงสร้าง').includes('S4') && C.qcCatsOf('สวิตช์ไฟ ชั้น 1', 'ไฟฟ้า').includes('M1') && C.qcCatsOf('แบบขยายห้องน้ำ 01', 'สถาปัตย์').includes('A3'), 'QC categories');
ok(C.noFromOcr('A2—O2A') === 'A2-02A' && C.noFromOcr('S1 - 02') === 'S1-02' && C.noFromOcr('xx') === '', 'OCR clean-up');
// a page: title block number bottom-right beats a section bubble and a sentence that names other sheets
const page = [
  { s: 'หมายเลขแบบ', x: 0.90, y: 0.94, h: 0.008 }, { s: 'A2-02A', x: 0.93, y: 0.955, h: 0.014 },
  { s: 'A3-01', x: 0.35, y: 0.40, h: 0.010 }, { s: 'ดูรายละเอียดใน S1-02 และ A7-03 ประกอบกัน', x: 0.2, y: 0.8, h: 0.008 },
  { s: 'แปลนพื้นชั้น 1', x: 0.90, y: 0.88, h: 0.012 }, { s: 'บ้านพักอาศัย', x: 0.9, y: 0.1, h: 0.01 }];
const r = C.classifyItems(page, null);
ok(r && r.sheetNo === 'A2-02A' && r.name === 'แปลนพื้นชั้น 1' && r.floor === '1' && r.discipline === 'สถาปัตย์' && !r.notSheet, 'title block wins: ' + JSON.stringify(r));
// learned spot wins over a bigger number elsewhere
const p2 = [{ s: 'S1-05', x: 0.93, y: 0.955, h: 0.010 }, { s: 'S1-01', x: 0.6, y: 0.7, h: 0.03 }];
ok(C.classifyItems(p2, { x: 0.93, y: 0.955 }).sheetNo === 'S1-05', 'learned title-block spot');
// index page: many different numbers, none in a title block
const idx = 'S1-01 S1-02 S1-03 S1-04 S2-01 S2-03 A1-02 A2-02A'.split(' ').map((s, i) => ({ s: s + ' แปลน', x: 0.1, y: 0.1 + i * 0.05, h: 0.008 }));
ok(C.classifyItems(idx, null).notSheet === true, 'index page → not a sheet');
ok(C.classifyItems([{ s: 'สารบัญแบบ', x: 0.4, y: 0.1, h: 0.02 }], null).notSheet === true, 'cover → not a sheet');
ok(C.classifyItems([{ s: 'ไม่มีอะไร', x: 0.4, y: 0.1, h: 0.02 }, { s: 'x', x: 0, y: 0, h: 0.01 }, { s: 'y', x: 0, y: 0, h: 0.01 }], null) === null, 'no number → OCR later');
ok(JSON.stringify(C.learn([{ x: 0.9, y: 0.95 }, { x: 0.92, y: 0.96 }, { x: 0.91, y: 0.94 }])) === JSON.stringify({ x: 0.91, y: 0.95 }), 'learn median');
// floors the first version missed: basements, roof deck, and the app's own floor levels (QCU.FLOOR)
ok(C.floorOf('2F FLOOR PLAN') === '2' && C.floorOf('แปลนพื้นชั้นใต้ดิน 1') === 'B1' && C.floorOf('BASEMENT PLAN') === 'B1' && C.floorOf('แปลนดาดฟ้า') === 'R' && C.floorLabel('B2') === 'ชั้นใต้ดิน 2', 'basement and roof deck');
ok([null, 0, 3, 99, -2].map(C.floorKey).join() === ',F,3,R,B2', 'app floor level → floor key');
ok(['R', '2', '', 'B1', 'F', '10', 'B2'].sort((a, b) => C.floorRank(a) - C.floorRank(b)).join() === 'B2,B1,F,2,10,R,', 'floors sort bottom to top');
// edition from the title block
const tb = l => [{ s: 'S1-01', x: 0.92, y: 0.95, h: 0.014 }].concat(l);
ok(C.classifyItems(tb([{ s: 'REV. B', x: 0.92, y: 0.90, h: 0.008 }]), null).rev === 'B', 'REV. B in one run');
{ const r = C.revOf(tb([{ s: 'REVISION', x: 0.86, y: 0.90, h: 0.008 }, { s: '3', x: 0.90, y: 0.90, h: 0.008 }, { s: 'วันที่', x: 0.86, y: 0.92, h: 0.008 }, { s: '12/11/2569', x: 0.90, y: 0.92, h: 0.008 }]), { x: 0.92, y: 0.95 });
  ok(r.rev === '3' && r.date === '12/11/2569', 'label and value in separate runs: ' + JSON.stringify(r)); }
ok(C.revOf(tb([{ s: 'REVISION DESCRIPTION', x: 0.86, y: 0.5, h: 0.008 }, { s: 'REV. B', x: 0.1, y: 0.1, h: 0.008 }]), { x: 0.92, y: 0.95 }).rev === '', 'a heading without a value, or text far from the title block, is not an edition');
// Thai OCR of a title block
ok(C.cleanThai('| แปลน โครงสร้าง พื้น ชั้น 2 .') === 'แปลนโครงสร้างพื้น ชั้น 2', 'spaces between Thai words removed: ' + C.cleanThai('| แปลน โครงสร้าง พื้น ชั้น 2 .'));
{ const L = (s, x, y, c) => ({ s, x, y, h: 0.008, c: c || 92 }), at = { x: 0.935, y: 0.952 };
  const cell = [L('[Drawing Title:', 0.88, 0.81), L("'แปลนโครงหลังคา", 0.91, 0.821), L('*แบบขออนุญาติก่อสร้าง', 0.884, 0.847), L('Sheet No:', 0.921, 0.925), L('S-05', 0.935, 0.952)];
  ok(C.fromOcrLines(cell.concat({ s: 'แบบขยายกันสาด', x: 0.777, y: 0.876, h: 0.014, c: 90 }), at).name === 'แปลนโครงหลังคา', 'the cell under "Drawing Title" wins over a bigger caption in the drawing');
  ok(C.fromOcrLines([L('Drawing Title:', 0.88, 0.809), L('ระบบประปา', 0.905, 0.821), L('แบบขออนุญาติก่อสร้าง', 0.884, 0.847)], at).name === 'ระบบประปา', 'a name with no known drawing word');
  ok(C.fromOcrLines([L('แบบขออนุญาติก่อสร้าง', 0.884, 0.847)], at).name === '', 'the purpose of the set is not a sheet name');
  ok(C.fromOcrLines(['แบบระบบปรับอากาศและระบายอากาศ', 'แบบวิศวกรรมโครงสร้าง', 'แบบเพื่อประกวดราคา'].map((s, i) => L(s, 0.62, 0.84 + i * 0.03)), null).cover === true, 'a cover that ticks the kinds of drawings');
  ok(!C.fromOcrLines(cell, at).cover, 'a numbered sheet is not a cover'); }
{ const T = [['ฝังฐานราก', 'ผังฐานราก'], ['แปลนขยายห้องน้า', 'แปลนขยายห้องน้ำ'], ['แบบขยายหน้าต่าง', 'แบบขยายหน้าต่าง'], ['รายละเอียดปั๊มนํ้า', 'รายละเอียดปั๊มน้ำ'], ['มาตรฐานการติดดิ้งวัลดุ', 'มาตรฐานการติดตั้งวัสดุ'], ['สลารบัญแบบ', 'สารบัญแบบ'], ['สารบัญแบบ', 'สารบัญแบบ'], ['รูปดัดขยาย', 'รูปตัดขยาย'], ['ระยะฝังเหล็ก', 'ระยะฝังเหล็ก'], ['ชั้น 1', 'ชั้น 1']];
  T.forEach(t => ok(C.fixThai(t[0]) === t[1], 'OCR slip ' + t[0] + ' → ' + C.fixThai(t[0]))); }
ok(C.betterName({ name: 'รูปตัด A', c: 85 }, { name: '๑ๆ|ชัด A ว', c: 90 }) === 'รูปตัด A', 'a real drawing word beats noise');
ok(C.betterName({ name: 'แปลนพื้นชั้นที่ 1', c: 81 }, { name: 'แปลนพื้นชั้น', c: 95 }) === 'แปลนพื้นชั้นที่ 1', 'the reading that kept the floor number');
ok(C.betterName({ name: '', c: 0 }, { name: '๑เดคา|', c: 90 }) === '', 'noise is no name');
{ const o = C.fromOcrLines([{ s: 'แปลน พื้น ชั้น 2', x: 0.86, y: 0.88, h: 0.012, c: 88 }, { s: 'ผัง @@ ขยะ', x: 0.86, y: 0.86, h: 0.012, c: 12 }, { s: 'A2-O3', x: 0.93, y: 0.955, h: 0.014, c: 80 }], null);
  ok(o.name === 'แปลนพื้น ชั้น 2' && o.no === 'A2-03', 'name and number from OCR lines, unsure lines ignored: ' + JSON.stringify(o)); }
// a new edition of the set
const ink = (n, v) => { const a = new Uint8Array(20); a[n] = v; return a };
const sh = (id, no, o) => Object.assign({ id, sheetNo: no, name: 'แปลน ' + no, discipline: 'โครงสร้าง', floor: '1', kind: 'แปลน', qcCats: ['S4'], confidence: 0.9, source: 'text', file: 'old', page: 1, ink: ink(0, 9), inkW: 5, text: 't' + no }, o);
const old = { project: 'p', files: [{ id: 'old' }], sheets: [sh('a', 'S1-01', { floor: 'F' }), sh('b', 'S1-02', { rev: 'A', page: 2 }), sh('c', 'S1-03'), sh('d', 'S1-04')] };
const cur = () => ({ project: 'p', files: [{ id: 'new' }], sheets: [sh('n1', 'S1-01', { file: 'new', floor: '' }), sh('n2', 'S1-02', { file: 'new', rev: 'B', ink: ink(3, 40) }), sh('n5', 'S1-05', { file: 'new' })] });
ok(JSON.stringify(C.compareSets(old, cur())) === JSON.stringify({ changed: ['S1-02'], same: ['S1-01'], added: ['S1-05'], missing: ['S1-03', 'S1-04'] }), 'compare by number and picture');
ok(!C.samePage(sh('x', 'A', { text: '1' }), sh('y', 'A', { text: '2' })) && C.samePage(sh('x', 'A', { ink: ink(0, 9) }), sh('y', 'A', { ink: ink(0, 11) })), 'different text = changed; rendering noise = same');
{ const c = C.carryOver(old, cur()); ok(c.sheets[0].floor === 'F', 'unchanged sheet keeps what a person confirmed');
  const m = C.mergeSets(old, c, { 'S1-04': 1 }), by = {}; m.sheets.forEach(s => by[s.sheetNo] = s);
  ok(by['S1-02'].id === 'b' && by['S1-02'].rev === 'B' && by['S1-02'].prev.length === 1 && by['S1-02'].prev[0].rev === 'A' && by['S1-02'].prev[0].file === 'old', 'changed sheet: same id, earlier edition kept');
  ok(by['S1-01'].id === 'a' && by['S1-01'].prev.length === 0, 'unchanged sheet: no new edition');
  ok(!by['S1-03'].gone && by['S1-04'].gone && C.sheetsOf(m).length === 4, 'missing sheet stays unless cancelled');
  ok(m.files.map(f => f.id).join() === 'new,old', 'files still pointed at are kept'); }
{ const c = cur(); c.sheets = c.sheets.concat([sh('n3', 'S1-03', { file: 'new' }), sh('n4', 'S1-04', { file: 'new' })]); c.sheets[1] = sh('n2', 'S1-02', { file: 'new' });
  ok(C.mergeSets(old, c, {}).files.map(f => f.id).join() === 'new', 'a file nothing points at is dropped'); }
{ const c = cur(); c.sheets[0].source = 'ocr'; c.sheets[0].sheetNo = 'S7-01'; c.sheets[0].text = ''; ok(C.carryOver(old, c).sheets[0].sheetNo === 'S1-01', 'identical page corrects a misread number'); }
{ const c = cur(); c.sheets.push(sh('n9', 'S1-02', { file: 'new' })); ok(C.dupes(c)['S1-02'] === 1 && new Set(C.mergeSets(old, c, {}).sheets.map(s => s.id)).size === 6, 'duplicate numbers are reported and never share an id'); }
console.log(`drawset unit: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
