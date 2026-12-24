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
console.log(`drawset unit: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
