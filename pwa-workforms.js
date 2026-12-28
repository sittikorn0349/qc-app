/* Work-specific inspection forms (design doc worktype-menu-system r3, section 10 + add-ons A3, A6).
   Each form is the main inspection form (index.html) with: its own title, a "ข้อมูลเฉพาะงาน" box in the report
   header, stages with a point type (H hold · W witness · R review), the attachments it needs, and the checklist of
   each stage taken from the main form's checklists (index.html TPL / TPL_STAGE) by category name — no checklist
   text is repeated here. Values live in the report header that already syncs: meta.wf (form id = its category),
   meta.wfx {key: value}, meta.stage, meta.wfdocs {docKey: {ok, ph:[photo ids]}}. No database change.
   Engineering numbers are never put here: criteria come from the project's own reports (index.html itpGet).

   Field: {k key, l label, t 'text'|'num'|'choice'|'date'|'time'|'dt', u unit (num), o options (choice),
           carry true = may be copied from another report of the same form (A6) / the same zone (10.3);
           dates, times, delivery note numbers, volumes, grid lines and sample counts are never carried}
   Stage: {k key, l label, pt 'H'|'W'|'R', kw regular expression on a task / request name that means this stage,
           src [{c TPL category, ts TPL_STAGE stage name, ix indices into TPL[c]}] — the first source whose category
           has a checklist is used (lets 'งานก่ออิฐ' work before and after "งานก่ออิฐ / ฉาบ" is split in two)}
   Doc: {k key, l label, opt true = only when the project requires it (never reported as missing)} */
(function(){
  'use strict';
  var ELEM=['ฐานราก','ตอม่อ','คานคอดิน','เสา','คาน','พื้น','คาน-พื้น','ผนัง คสล.','บันได'];
  var MASON='งานก่ออิฐ / ฉาบ';   /* the combined category in use until the split lands */
  var FORMS=[
    {id:'งานดิน / ฐานราก',g:'S',name:'งานดิน / ฐานราก / เสาเข็ม',title:'แบบฟอร์มตรวจงานดิน / ฐานราก / เสาเข็ม',icon:'wf-pile',cats:['งานดิน / ฐานราก','งานเสาเข็ม','งานดิน / เสาเข็ม'],struct:true,
      f:[{k:'pileType',l:'ชนิดเข็ม',t:'choice',o:['เข็มตอก','เข็มเจาะ','เข็มไมโครไพล์','เข็มเหล็ก','ไม่มีเข็ม (ฐานแผ่)'],carry:true},
        {k:'pileSize',l:'ขนาดเข็ม',t:'text',carry:true},{k:'pileLen',l:'ความยาวเข็ม',t:'num',u:'ม.',carry:true},
        {k:'pileNo',l:'เลขเข็ม / ฐานที่ตรวจ (เช่น F1–F6)',t:'text',carry:false},
        {k:'pitLvl',l:'ระดับก้นหลุมตามแบบ',t:'num',u:'ม.',carry:true},{k:'dwg',l:'แบบอ้างอิง',t:'text',carry:true}],
      st:[{k:'pre',l:'ก่อนตอก / เจาะ',pt:'R',kw:'ก่อนตอก|ก่อนเจาะ|ผัง',src:[{c:'งานเสาเข็ม',ts:'ก่อนทำ'}]},
        {k:'post',l:'หลังตอก: หนีศูนย์ ระดับตัดหัว',pt:'H',kw:'หนีศูนย์|ตัดหัว|หลังตอก|หลังเจาะ',src:[{c:'งานเสาเข็ม',ts:'หลังทำ (ก่อนทำฐานราก)'}]},
        {k:'pit',l:'ก่อนวางเหล็กฐานราก',pt:'H',kw:'หลุม|ฐานราก',src:[{c:'งานดิน / ฐานราก'}]}],
      docs:[{k:'pileCert',l:'ใบรับรองเข็ม'},{k:'pileLog',l:'บันทึกการตอก / เจาะ'},{k:'pileTest',l:'ผลทดสอบเข็ม (ถ้ากำหนด)',opt:true}]},
    {id:'แบบหล่อ / นั่งร้าน',g:'S',name:'งานแบบหล่อ / นั่งร้าน',title:'แบบฟอร์มตรวจงานแบบหล่อ / นั่งร้าน',icon:'construction',cats:['แบบหล่อ / นั่งร้าน'],struct:false,
      f:[{k:'elem',l:'องค์อาคาร',t:'choice',o:ELEM,carry:true},{k:'grid',l:'กริดไลน์ (เช่น C/2-3)',t:'text',carry:false},
        {k:'fwType',l:'ชนิดแบบหล่อ',t:'choice',o:['ไม้','เหล็ก','อะลูมิเนียม','พลาสติก'],carry:true},
        {k:'scafTag',l:'สถานะป้ายนั่งร้าน',t:'choice',o:['ป้ายเขียว · ใช้ได้','ป้ายแดง · ห้ามใช้','ไม่มีป้าย'],carry:false}],
      st:[{k:'pre',l:'ก่อนเท',pt:'W',kw:'ก่อนเท|แบบหล่อ',src:[{c:'แบบหล่อ / นั่งร้าน'}]},
        {k:'strip',l:'หลังเท: ถอดแบบ / ค้ำยัน',pt:'R',kw:'ถอดแบบ|ค้ำยัน',src:[{c:'แบบหล่อ / นั่งร้าน',ix:[1,2]}]}],
      docs:[]},
    {id:'เหล็กเสริม',g:'S',name:'งานเหล็กเสริม',title:'แบบฟอร์มตรวจงานเหล็กเสริม',icon:'wf-rebar',cats:['เหล็กเสริม'],struct:true,
      f:[{k:'elem',l:'องค์อาคาร',t:'choice',o:ELEM,carry:true},{k:'grid',l:'กริดไลน์ (เช่น C/2-3)',t:'text',carry:false},
        {k:'steelGr',l:'ชั้นคุณภาพเหล็ก',t:'choice',o:['SR24','SD30','SD40','SD50','SR24 + SD40','SR24 + SD50'],carry:true},
        {k:'cover',l:'ระยะหุ้มตามแบบ',t:'num',u:'มม.',carry:true},{k:'dwg',l:'แบบอ้างอิง',t:'text',carry:true}],
      st:[{k:'pre',l:'ก่อนเท',pt:'H',kw:'.',src:[{c:'เหล็กเสริม'}]}],
      docs:[{k:'millCert',l:'ใบรับรอง / ผลทดสอบแรงดึงของล็อตเหล็ก'}]},
    {id:'คอนกรีต',g:'S',name:'งานคอนกรีต',title:'แบบฟอร์มตรวจงานคอนกรีต',icon:'truck',cats:['คอนกรีต'],struct:true,
      f:[{k:'elem',l:'องค์อาคาร',t:'choice',o:ELEM,carry:true},{k:'vol',l:'ปริมาตร',t:'num',u:'ลบ.ม.',carry:false},
        {k:'fc',l:'กำลังอัดที่สั่ง',t:'num',u:'กก./ตร.ซม.',carry:true},{k:'spec',l:'ชนิดตัวอย่าง',t:'choice',o:['ทรงกระบอก','ทรงลูกบาศก์'],carry:true},
        {k:'plant',l:'ผู้ผลิต / แพลนท์',t:'text',carry:true},{k:'slump',l:'ค่ายุบตัวที่สั่ง',t:'num',u:'ซม.',carry:true},
        {k:'dn',l:'เลขใบส่งของ',t:'text',carry:false},{k:'cyl',l:'จำนวนก้อนตัวอย่าง',t:'num',u:'ก้อน',carry:false},
        {k:'tStart',l:'เวลาเริ่มเท',t:'dt',carry:false},{k:'tEnd',l:'เวลาเสร็จเท',t:'dt',carry:false},
        {k:'cure',l:'วิธีบ่ม',t:'choice',o:['บ่มน้ำ / ขังน้ำ','คลุมกระสอบเปียก','คลุมพลาสติก','สารเคมีบ่ม'],carry:true}],
      st:[{k:'pre',l:'ก่อนเท',pt:'R',kw:'ก่อนเท|^เท|ขอเท',src:[{c:'คอนกรีต',ts:'ก่อนเท'}]},
        {k:'during',l:'ระหว่างเท',pt:'W',kw:'ระหว่างเท',src:[{c:'คอนกรีต',ts:'ระหว่างเท'}]},
        {k:'post',l:'หลังเท: บ่ม ผิว ผลกด 7 / 28 วัน',pt:'R',kw:'บ่ม|หลังเท|ถอดแบบ|กดก้อน',src:[{c:'คอนกรีต',ts:'หลังเท'}]}],
      docs:[{k:'ticket',l:'ใบส่งคอนกรีต'},{k:'cube',l:'ผลทดสอบกำลังอัด'},{k:'pour',l:'ใบขออนุญาตเท (ถ้ามี)',opt:true}]},
    {id:'งานโครงสร้างเหล็ก',g:'S',name:'งานโครงสร้างเหล็ก',title:'แบบฟอร์มตรวจงานโครงสร้างเหล็ก',icon:'wf-beam',cats:['งานโครงสร้างเหล็ก'],struct:true,
      f:[{k:'mark',l:'ชิ้นส่วน / มาร์ก',t:'text',carry:false},{k:'stGr',l:'เกรดเหล็ก',t:'choice',o:['SS400','SM400','SM490','SM520','A36','A572 Gr.50'],carry:true},
        {k:'joint',l:'ชนิดรอยต่อ',t:'choice',o:['เชื่อม','สลักเกลียว','เชื่อม + สลักเกลียว'],carry:true},
        {k:'weld',l:'ขนาดรอยเชื่อม',t:'num',u:'มม.',carry:true},{k:'boltGr',l:'เกรดสลักเกลียว',t:'choice',o:['Gr. 4.6','Gr. 8.8','Gr. 10.9','A325','A490'],carry:true},
        {k:'paint',l:'ระบบสีกันสนิม',t:'text',carry:true},{k:'dft',l:'ความหนาฟิล์มที่กำหนด',t:'num',u:'ไมครอน',carry:true}],
      st:[{k:'pre',l:'ก่อนติดตั้ง',pt:'R',kw:'ก่อนติดตั้ง|รับเหล็ก',src:[{c:'งานโครงสร้างเหล็ก',ix:[0,1]}]},
        {k:'during',l:'ระหว่างติดตั้ง',pt:'W',kw:'ติดตั้ง|เชื่อม|ขัน',src:[{c:'งานโครงสร้างเหล็ก',ix:[2,3,4]}]},
        {k:'post',l:'หลังติดตั้ง: สี ซ่อมรอยเชื่อม',pt:'R',kw:'สี|หลังติดตั้ง',src:[{c:'งานโครงสร้างเหล็ก',ix:[5]}]}],
      docs:[{k:'millCert',l:'ใบรับรองเหล็ก'},{k:'weldTest',l:'ผลตรวจรอยเชื่อม (ถ้ากำหนด)',opt:true}]},
    {id:'งานหลังคา',g:'S',name:'งานหลังคา',title:'แบบฟอร์มตรวจงานหลังคา',icon:'wf-roof',cats:['งานหลังคา'],struct:true,
      f:[{k:'frame',l:'ชนิดโครงหลังคา',t:'choice',o:['เหล็กรูปพรรณ','เหล็กกล่อง','เหล็กรีดเย็น','ไม้','คอนกรีต'],carry:true},
        {k:'cover',l:'วัสดุมุง',t:'choice',o:['กระเบื้องคอนกรีต','กระเบื้องลอนคู่','เมทัลชีท','แผ่นหลังคาไวนิล','ดาดฟ้า คสล.'],carry:true},
        {k:'purlin',l:'ระยะแป',t:'num',u:'ซม.',carry:true},{k:'slope',l:'ความลาดชัน',t:'num',u:'องศา',carry:true},{k:'dwg',l:'แบบอ้างอิง',t:'text',carry:true}],
      st:[{k:'frame',l:'โครงหลังคา (ก่อนมุง)',pt:'H',kw:'โครง',src:[{c:'งานหลังคา',ix:[0,1,2]}]},
        {k:'cover',l:'มุงหลังคา: ทดสอบฉีดน้ำ',pt:'R',kw:'มุง|ฉีดน้ำ',src:[{c:'งานหลังคา',ix:[3,4,5]}]}],
      docs:[{k:'matCert',l:'ใบรับรองวัสดุ'}]},
    {id:'งานก่ออิฐ',g:'A',name:'งานก่ออิฐ',title:'แบบฟอร์มตรวจงานก่ออิฐ',icon:'wf-brick',cats:['งานก่ออิฐ',MASON],
      f:[{k:'brick',l:'ชนิดอิฐ',t:'choice',o:['อิฐมอญ','อิฐมวลเบา','คอนกรีตบล็อก'],carry:true},{k:'wallT',l:'ความหนาผนัง',t:'num',u:'ซม.',carry:true},
        {k:'mortar',l:'ปูนก่อ',t:'text',carry:true},{k:'dwg',l:'แบบผนังอ้างอิง',t:'text',carry:true}],
      st:[{k:'post',l:'หลังก่อ (ก่อนฉาบ)',pt:'H',kw:'.',src:[{c:'งานก่ออิฐ'},{c:MASON,ts:'ก่ออิฐ (ก่อนฉาบ)'}]}],
      docs:[]},
    {id:'งานฉาบ',g:'A',name:'งานฉาบ',title:'แบบฟอร์มตรวจงานฉาบ',icon:'wf-trowel',cats:['งานฉาบ'],
      f:[{k:'plaster',l:'ชนิดปูนฉาบ',t:'choice',o:['ปูนฉาบทั่วไป','ปูนฉาบอิฐมวลเบา','ปูนฉาบสำเร็จรูป','ปูนฉาบผิวบาง (สกิมโค้ท)'],carry:true},
        {k:'plT',l:'ความหนาที่กำหนด',t:'num',u:'มม.',carry:true},{k:'side',l:'ภายใน / ภายนอก',t:'choice',o:['ภายใน','ภายนอก','ภายใน + ภายนอก'],carry:true},
        {k:'wallDone',l:'วันที่ก่อเสร็จ (ระยะรอก่อนฉาบ)',t:'date',carry:false}],
      st:[{k:'post',l:'หลังฉาบ (ก่อนปูกระเบื้อง / ทาสี)',pt:'H',kw:'.',src:[{c:'งานฉาบ'},{c:MASON,ts:'ฉาบ'}]}],
      docs:[]},
    {id:'งานกันซึม',g:'A',name:'งานกันซึม',title:'แบบฟอร์มตรวจงานกันซึม',icon:'droplet',cats:['งานกันซึม'],
      f:[{k:'wpSys',l:'ระบบกันซึม / ผลิตภัณฑ์',t:'text',carry:true},{k:'coats',l:'จำนวนชั้น',t:'num',u:'ชั้น',carry:true},
        {k:'area',l:'พื้นที่ (ห้อง / ตร.ม.)',t:'text',carry:false},{k:'wLvl',l:'ระดับน้ำทดสอบ',t:'num',u:'ซม.',carry:true},
        {k:'tStart',l:'เวลาเริ่มขังน้ำ',t:'dt',carry:false},{k:'tEnd',l:'เวลาสิ้นสุดขังน้ำ',t:'dt',carry:false}],
      st:[{k:'pre',l:'ก่อนทา',pt:'R',kw:'ก่อนทา|ทากันซึม',src:[{c:'งานกันซึม',ix:[0,1,2,3]}]},
        {k:'pond',l:'ทดสอบขังน้ำ (ก่อนปูกระเบื้อง)',pt:'H',kw:'ขังน้ำ|ทดสอบ',src:[{c:'งานกันซึม',ix:[4]}]}],
      docs:[{k:'tds',l:'ข้อมูลผลิตภัณฑ์'}]},
    {id:'งานพื้น / กระเบื้อง',g:'A',name:'งานพื้น / กระเบื้อง',title:'แบบฟอร์มตรวจงานพื้น / กระเบื้อง',icon:'wf-tile',cats:['งานพื้น / กระเบื้อง'],
      f:[{k:'tile',l:'รุ่น / ขนาดกระเบื้อง',t:'text',carry:true},{k:'lot',l:'ล็อตกระเบื้อง',t:'text',carry:true},
        {k:'adh',l:'ปูนกาว',t:'text',carry:true},{k:'fall',l:'ความลาดลงท่อตามแบบ',t:'num',u:'%',carry:true}],
      st:[{k:'post',l:'หลังปู',pt:'R',kw:'.',src:[{c:'งานพื้น / กระเบื้อง'}]}],
      docs:[]},
    {id:'งานฝ้าเพดาน',g:'A',name:'งานฝ้าเพดาน',title:'แบบฟอร์มตรวจงานฝ้าเพดาน',icon:'wf-ceiling',cats:['งานฝ้าเพดาน'],
      f:[{k:'board',l:'ชนิดแผ่น',t:'choice',o:['ยิปซัมบอร์ด','ยิปซัมกันชื้น','ไฟเบอร์ซีเมนต์','ฝ้าทีบาร์','ไม้ฝา / ระแนง'],carry:true},
        {k:'frame',l:'ชนิดโครง',t:'text',carry:true},{k:'clg',l:'ระดับฝ้าตามแบบ',t:'num',u:'ม.',carry:true}],
      st:[{k:'pre',l:'ก่อนปิดแผ่น (งานระบบเหนือฝ้าผ่านแล้ว)',pt:'H',kw:'ก่อนปิด|โครงฝ้า',src:[{c:'งานฝ้าเพดาน',ts:'ก่อนปิดแผ่น'}]},
        {k:'post',l:'หลังปิดแผ่น',pt:'R',kw:'หลังปิด|ฉาบรอยต่อ',src:[{c:'งานฝ้าเพดาน',ts:'หลังปิดแผ่น'}]}],
      docs:[]},
    {id:'งานประตู-หน้าต่าง',g:'A',name:'งานประตู-หน้าต่าง',title:'แบบฟอร์มตรวจงานประตู-หน้าต่าง',icon:'door-open',cats:['งานประตู-หน้าต่าง'],
      f:[{k:'code',l:'รหัสบาน (D1, W2…)',t:'text',carry:false},{k:'model',l:'วัสดุ / รุ่น',t:'text',carry:true}],
      st:[{k:'post',l:'หลังติดตั้ง',pt:'R',kw:'ติดตั้ง',src:[{c:'งานประตู-หน้าต่าง',ix:[0,1,2,3]}]},
        {k:'leak',l:'ทดสอบน้ำรั่ว (บานภายนอก)',pt:'W',kw:'น้ำรั่ว|ฉีดน้ำ',src:[{c:'งานประตู-หน้าต่าง',ix:[4]}]}],
      docs:[]},
    {id:'งานสี',g:'A',name:'งานสี',title:'แบบฟอร์มตรวจงานสี',icon:'wf-roller',cats:['งานสี'],
      f:[{k:'paintSys',l:'ระบบสี / รหัสสี',t:'text',carry:true},{k:'coats',l:'จำนวนเที่ยว',t:'num',u:'เที่ยว',carry:true},
        {k:'side',l:'ภายใน / ภายนอก',t:'choice',o:['ภายใน','ภายนอก','ภายใน + ภายนอก'],carry:true},{k:'moist',l:'ความชื้นผนังที่วัดได้',t:'num',u:'%',carry:false}],
      st:[{k:'pre',l:'ก่อนทา (รองพื้น)',pt:'R',kw:'ก่อนทา|รองพื้น',src:[{c:'งานสี',ix:[0,1]}]},
        {k:'post',l:'หลังทา',pt:'R',kw:'หลังทา|ทาสีจริง|เก็บงาน',src:[{c:'งานสี',ix:[2,3,4]}]}],
      docs:[{k:'tds',l:'ข้อมูลผลิตภัณฑ์'}]},
    {id:'งานไฟฟ้า',g:'M',name:'งานไฟฟ้า',title:'แบบฟอร์มตรวจงานไฟฟ้า',icon:'zap',cats:['งานไฟฟ้า'],
      f:[{k:'circuit',l:'วงจร / แผงไฟ',t:'text',carry:false},{k:'wire',l:'ขนาดสาย',t:'text',carry:true},
        {k:'meter',l:'เครื่องมือวัด',t:'text',carry:true},{k:'calib',l:'วันสอบเทียบเครื่องมือ',t:'date',carry:false}],
      st:[{k:'pre',l:'ก่อนปิดผนัง / ฝ้า',pt:'H',kw:'ก่อนปิด|ท่อร้อยสาย|ฝังท่อ',src:[{c:'งานไฟฟ้า',ts:'ก่อนปิดผนัง / ฝ้า'}]},
        {k:'post',l:'หลังเดินสาย: ค่าฉนวน หลักดิน เครื่องตัดไฟรั่ว',pt:'R',kw:'หลัง|ทดสอบ|ค่าฉนวน',src:[{c:'งานไฟฟ้า',ts:'หลังเดินสาย'}]}],
      docs:[{k:'test',l:'ผลทดสอบ'}]},
    {id:'งานสุขาภิบาล',g:'M',name:'งานสุขาภิบาล',title:'แบบฟอร์มตรวจงานสุขาภิบาล',icon:'gauge',cats:['งานสุขาภิบาล'],
      f:[{k:'sys',l:'ระบบ',t:'choice',o:['น้ำดี','น้ำทิ้ง','อากาศ','น้ำฝน','ดับเพลิง'],carry:true},{k:'pipe',l:'ชนิด / ขนาดท่อ',t:'text',carry:true},
        {k:'pTest',l:'แรงดันทดสอบ',t:'num',u:'บาร์',carry:true},{k:'tTest',l:'เวลาทดสอบ',t:'num',u:'นาที',carry:true},{k:'pDrop',l:'แรงดันที่ตก',t:'num',u:'บาร์',carry:false}],
      st:[{k:'pre',l:'ก่อนฝัง / ปิด: ทดสอบแรงดัน',pt:'H',kw:'ก่อน|แรงดัน|ฝังท่อ',src:[{c:'งานสุขาภิบาล',ts:'ก่อนฝัง / ปิด'}]},
        {k:'post',l:'หลังติดตั้ง: ทดสอบการไหล',pt:'R',kw:'หลัง|การไหล|สุขภัณฑ์',src:[{c:'งานสุขาภิบาล',ts:'หลังติดตั้ง'}]}],
      docs:[{k:'pressure',l:'ผลทดสอบแรงดัน'}]},
    {id:'ตรวจรับก่อนส่งมอบ',g:'X',name:'ตรวจรับก่อนส่งมอบ',title:'แบบฟอร์มตรวจรับก่อนส่งมอบ',icon:'wf-key',cats:['ตรวจรับก่อนส่งมอบ'],
      f:[{k:'room',l:'ห้อง / พื้นที่',t:'text',carry:false},{k:'recv',l:'ผู้รับมอบ',t:'text',carry:true}],
      st:[{k:'walk',l:'เดินตรวจทั้งห้อง',pt:'R',kw:'.',src:[{c:'ตรวจรับก่อนส่งมอบ'}]}],
      docs:[]}
  ];
  var GROUPS=[['S','งานโครงสร้าง'],['A','งานสถาปัตย์'],['M','งานระบบ'],['X','ส่งมอบ']];
  var PT={H:'จุดหยุดรอตรวจ (H)',W:'จุดร่วมตรวจ (W)',R:'ตรวจทาน (R)'};
  var by={};FORMS.forEach(function(f){by[f.id]=f;f.cats.forEach(function(c){if(!by[c])by[c]=f})});
  function sp(s){return String(s||'').replace(/\s+/g,'')}
  /** category (or form id) → form; a "งานก่ออิฐ / ฉาบ" task or request about plastering only gets the plastering form.
   *  in: c category text (any spelling QCU.WORK knows), hint task / request name · out: form or null */
  function get(c,hint){
    c=String(c||'').trim();if(!c)return null;
    if(by[c]&&sp(c)!==sp(MASON))return by[c];
    var n=window.QCU&&QCU.WORK?QCU.WORK.norm(c):c;
    if(sp(c)===sp(MASON)||sp(n)===sp(MASON)){var h=String(hint||'')+' '+(sp(c)===sp(MASON)?'':c);return /ฉาบ/.test(h)&&!/ก่อ/.test(h)?by['งานฉาบ']:by['งานก่ออิฐ']}
    if(by[n])return by[n];
    for(var i=0;i<FORMS.length;i++)if(FORMS[i].cats.some(function(x){return sp(x)===sp(c)||sp(x)===sp(n)}))return FORMS[i];
    return null;
  }
  function stage(f,k){return f&&(f.st.filter(function(s){return s.k===k})[0]||null)}
  /** task / request name → stage key ('' when the name does not say; a form with one stage → that stage) */
  function stageFor(f,hint){if(!f)return '';if(f.st.length===1)return f.st[0].k;var h=String(hint||'');if(!h)return '';
    for(var j=0;j<f.st.length;j++){if(h.indexOf(f.st[j].l)>=0)return f.st[j].k}   /* a request titled by reqTitle() names its stage in full */
    for(var i=0;i<f.st.length;i++){if(f.st[i].kw!=='.'&&new RegExp(f.st[i].kw).test(h))return f.st[i].k}return ''}
  function field(f,k){return f&&(f.f.filter(function(x){return x.k===k})[0]||null)}
  /* A3: structural forms at a hold point need the supervising engineer's licence type and number */
  function needsEngineer(f,stK){var s=stage(f,stK);return !!(f&&f.struct&&s&&s.pt==='H')}
  /* category icons (same stroke style as QCU.IP); only added when the name is not taken */
  var ICONS={
    'wf-pile':'<path d="M4 4h16"/><path d="M7 4v13l1 3 1-3V4M15 4v13l1 3 1-3V4"/>',
    'wf-rebar':'<path d="M3 8h18M3 16h18M8 3v18M16 3v18"/>',
    'wf-beam':'<path d="M5 4h14M5 20h14M12 4v16"/>',
    'wf-roof':'<path d="M2 12 12 4l10 8"/><path d="M5 10v10h14V10"/><path d="M9 20v-6h6v6"/>',
    'wf-brick':'<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 12h18M9 5v7M15 12v7"/>',
    'wf-trowel':'<path d="M3 14 14 3l7 7-11 11H3z"/><path d="M8 14h6"/>',
    'wf-tile':'<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 12h18M12 3v18"/>',
    'wf-ceiling':'<path d="M3 4h18M3 9h18M7 4v5M17 4v5M12 9v4"/><path d="M9 16a3 3 0 0 0 6 0z"/>',
    'wf-roller':'<rect x="3" y="3" width="14" height="6" rx="1"/><path d="M17 6h3v5h-8v3"/><rect x="10" y="14" width="4" height="7" rx="1"/>',
    'wf-key':'<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M14 9l2 2"/>'
  };
  if(window.QCU&&QCU.IP)Object.keys(ICONS).forEach(function(k){if(!QCU.IP[k])QCU.IP[k]=ICONS[k]});
  /* A1: the title of an inspection request asked for one step of a sub-item: the form, then its stage in full, so
     get(cat, title) + stageFor(form, title) give the same form and stage back when the inspector starts the report */
  function reqTitle(f,stK){var s=stage(f,stK);return 'ตรวจ'+f.name+(s&&f.st.length>1?' · '+s.l:'')}
  function num(x){x=String(x==null?'':x).replace(/,/g,'').trim();return x===''||isNaN(+x)?null:+x}
  function isoAdd(iso,n){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso||''));if(!m)return '';var d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]+n));return d.toISOString().slice(0,10)}
  function signedBy(d,k){var g=d&&d.sign&&d.sign[k||'inspector'];return !!(g&&g.img)}
  var CONC='คอนกรีต';
  /** A2: compressive tests of one pour (a concrete report of the stage "ระหว่างเท", or one with a pour time and no stage).
   *  in: a report document d (meta.wf, meta.stage, meta.wfx {fc, cyl, tStart, tEnd}, meta.cs {d7|d28:{v:[..], res, at, by}})
   *  out: null when d is not such a report, else {open (inspector signed: the tests are due), pour (YYYY-MM-DD), fc (number|null),
   *       n (samples on the form), per (inputs per age), ages:[{age 7|28, due, v:[numbers], avg, pct (% of fc), res 'ok'|'bad'|'',
   *       done, late}], pending:[ages not entered], next (first pending age)}.
   *  rule (doc A2): 28 days decides: average ≥ fc → 'ok', below → 'bad'. 7 days is a trend (% of fc); its result is what the
   *  inspector chose (cs.d7.res), never computed. Nothing here blocks the plan. */
  function cubes(d,today){
    var m=d&&d.meta,f=m&&!(m.form==='safety')&&m.wf?get(m.wf):null;if(!f||f.id!==CONC)return null;
    var x=(m.wfx&&typeof m.wfx==='object')?m.wfx:{},pourT=String(x.tEnd||x.tStart||'');
    if(!(m.stage==='during'||(!m.stage&&pourT)))return null;
    var pour=/^\d{4}-\d{2}-\d{2}/.test(pourT)?pourT.slice(0,10):String(m.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(pour))return null;
    var fc=num(x.fc),n=num(x.cyl),cs=(m.cs&&typeof m.cs==='object')?m.cs:{},td=today||'';
    var per=n&&n>0?Math.max(1,Math.floor(n/2)):3;
    var ages=[7,28].map(function(a){var r=cs['d'+a]&&typeof cs['d'+a]==='object'?cs['d'+a]:{},raw=Array.isArray(r.v)?r.v:[],v=raw.map(num).filter(function(q){return q!=null&&q>0});
      var avg=v.length?v.reduce(function(s,q){return s+q},0)/v.length:null,pct=avg!=null&&fc?Math.round(avg/fc*100):null;
      var res=a===28?(avg==null||fc==null?'':avg>=fc?'ok':'bad'):(r.res==='ok'||r.res==='bad'?r.res:'');
      var due=isoAdd(pour,a);return {age:a,due:due,v:v,raw:raw,avg:avg,pct:pct,res:res,done:v.length>0,late:!v.length&&!!td&&due<td,at:r.at||'',by:r.by||'',item:r.item||''}});
    var pending=ages.filter(function(q){return !q.done});
    return {open:signedBy(d,'inspector'),pour:pour,fc:fc,n:n,per:per,ages:ages,pending:pending,next:pending[0]||null};
  }
  /* report passed as a whole: the inspector signed it and no failed check is still open (rechecked ok or carried on) */
  function passed(d){if(!signedBy(d,'inspector'))return false;var its=(d.items||[]).filter(function(it){return it&&(it.res||String(it.chk||'').trim())});
    return its.length>0&&its.every(function(it){return it.res==='ok'||((it.res==='fix'||it.res==='bad')&&(it.rres==='ok'||!!it.cto||it.st==='carried'))})}
  function inZone(d,zone){var m=d&&d.meta||{};if(!zone)return false;if(String(m.zone||'').trim()===zone)return true;
    return !m.zone&&(d.items||[]).some(function(it){var l=String(it.loc||'');return l===zone||l.indexOf(zone+' · ')===0})}
  /** 3: before a pour — have the formwork and the rebar of the same sub-item already passed?
   *  in: docs = report documents of the project (data objects), zone = sub-item name, self = the concrete report's id (skipped)
   *  out: [{k:'fw'|'rb', l, ok, docno, date}] from the newest signed report of each form in that zone ('' docno when none) */
  var PRE=[['fw','แบบหล่อ / นั่งร้าน','แบบหล่อ'],['rb','เหล็กเสริม','เหล็กเสริม']];
  function prePour(docs,zone,self){
    return PRE.map(function(p){var best=null,bk='',any=null;
      (docs||[]).forEach(function(d){var m=d&&d.meta;if(!m||d.deletedAt||(self&&d.id===self)||!m.wf||get(m.wf)!==by[p[1]]||!inZone(d,zone))return;
        if(p[0]==='fw'&&m.stage&&m.stage!=='pre')return;   /* the formwork check before the pour, not the stripping one */
        any=any||d;if(!signedBy(d,'inspector'))return;var k=(m.date||'')+'|'+(d.updatedAt||'');if(k>bk){bk=k;best=d}});
      var src=best||any,ok=!!best&&passed(best);
      return {k:p[0],l:p[2],ok:ok,signed:!!best,docno:src?String(src.meta.docno||''):'',date:src?String(src.meta.date||''):''}});
  }
  var API={forms:FORMS,groups:GROUPS,PT:PT,get:get,stage:stage,stageFor:stageFor,field:field,needsEngineer:needsEngineer,
    reqTitle:reqTitle,cubes:cubes,passed:passed,inZone:inZone,prePour:prePour,signed:signedBy,isoAdd:isoAdd};
  window.QCWF=API;
  if(window.QCU)QCU.WORKFORMS=API;
})();
