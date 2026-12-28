/* pwa-drawset.js — full drawing set: import one or more PDF files, read each page's drawing number from its title
 * block, sort the pages by discipline › floor, let a person confirm, then pick sheets from the set anywhere a drawing
 * is needed (design doc "qc-app-drawing-set-import", 24 Dec 2569).
 * Loaded on first use (window.QCDrawset). The rules part (CORE) has no DOM and is also used by node tests.
 *
 * How a page is read:
 *   1. text in the PDF (pdf.js getTextContent): every token that looks like a drawing number (S1-02, A2-02A, A2-01-B,
 *      EE-05, SN-0A …) whose letters are a known discipline prefix is a candidate; candidates are scored by where they
 *      sit (near a "หมายเลขแบบ / DWG NO" label, bottom-right, large text, alone in its text run). After a few clear
 *      pages the title-block spot is learned and candidates there win (section bubbles elsewhere lose).
 *   2. pages with no usable text (CAD text drawn as lines): OCR (tesseract.js, eng) of the learned title-block spot,
 *      or of the bottom-right corner when nothing is learned yet; only that small crop is rendered. The sheet name (and
 *      the number, if the small crop gave none) comes from a Thai + English OCR of the title block around that spot.
 *   3. name / floor / kind / discipline / QC work categories come from the sheet name and the rules table.
 * A new edition of the whole set is matched by drawing number (compareSets / mergeSets): changed sheets keep their
 * earlier edition, unchanged ones keep what a person confirmed, sheets missing from the new files stay unless cancelled.
 * Storage: this device (IndexedDB "qc-drawset", one set per project: the source PDFs + the confirmed register). Online,
 * from server version 40, a confirmed set also goes to the server (share): the other devices of the project fetch the
 * register when it changed (fresh) and each PDF when one of its sheets is opened. Sheets used in a report are uploaded as
 * images through the app's own image pipeline, so they reach every device that opens that report. */
(function(root){
  'use strict';
  /* ------------------------------------------------------------------ rules (no DOM) ------------------------------ */
  var DISC=['สถาปัตย์','โครงสร้าง','ไฟฟ้า','สุขาภิบาล','ปรับอากาศ','ภูมิสถาปัตย์','ตกแต่งภายใน','อื่นๆ'];
  /* drawing-number prefix → discipline (longest prefix wins); a company can change these (rules editor) */
  var DEFAULT_RULES=[['A','สถาปัตย์'],['AR','สถาปัตย์'],['S','โครงสร้าง'],['ST','โครงสร้าง'],['E','ไฟฟ้า'],['EE','ไฟฟ้า'],
    ['SN','สุขาภิบาล'],['SA','สุขาภิบาล'],['P','สุขาภิบาล'],['PB','สุขาภิบาล'],['M','ปรับอากาศ'],['AC','ปรับอากาศ'],['ME','ปรับอากาศ'],
    ['L','ภูมิสถาปัตย์'],['LA','ภูมิสถาปัตย์'],['ID','ตกแต่งภายใน'],['IN','ตกแต่งภายใน']];
  var NO_RE=/(^|[^A-Za-z0-9])([A-Z]{1,3})\s?(\d{0,2})\s?[-–—]\s?(\d{1,3}[A-Z]?)(?:\s?[-–]\s?([A-Z]))?(?=$|[^A-Za-z0-9])/g;
  var LABEL_RE=/หมายเลขแบบ|เลขที่แบบ|แบบเลขที่|แผ่นที่|DRAWING\s*NO|DWG\.?\s*NO|SHEET\s*NO/i;
  var NAME_RE=/แปลน|ผัง|รูปตัด|รูปด้าน|แบบขยาย|ขยาย|รายการ|มาตรฐาน|สัญลักษณ์|ISOMETRIC|สวิตช์|สวิทช์|เต้ารับ|ไฟฟ้า|ปรับอากาศ|น้ำดี|น้ำทิ้ง|สุขาภิบาล|โครงสร้าง|ฐานราก|หลังคา|บันได|ประตู|หน้าต่าง|ห้องน้ำ|ฝ้า|รายละเอียด|PLAN|SECTION|ELEVATION|DETAIL/i;
  var COVER_RE=/สารบัญ|รายการแบบ|ปกแบบ|DRAWING\s*LIST|LIST\s*OF\s*DRAWINGS|INDEX/i;
  function rulesOf(r){return (r&&r.length?r:DEFAULT_RULES).slice().sort(function(a,b){return b[0].length-a[0].length})}
  /* a token → normalised drawing number, or '' (letters must be a known prefix) */
  function normNo(pre,d1,d2,suf,rules){var R=rulesOf(rules);if(!R.some(function(r){return r[0]===pre}))return '';
    return pre+(d1||'')+'-'+d2+(suf?'-'+suf:'')}
  /* every drawing number in a text: [{no, index}] */
  function findNos(text,rules){var s=String(text||'').toUpperCase().replace(/[–—]/g,'-'),out=[],m;NO_RE.lastIndex=0;
    while((m=NO_RE.exec(s))){var n=normNo(m[2],m[3],m[4],m[5],rules);if(n)out.push({no:n,index:m.index+m[1].length});if(NO_RE.lastIndex===m.index)NO_RE.lastIndex++}
    return out}
  function discipline(no,name,rules){var p=String(no||'').split('-')[0].replace(/\d+$/,'');
    if(/ปรับอากาศ|AIR[- ]?CON/i.test(name||''))return 'ปรับอากาศ';
    var R=rulesOf(rules);for(var i=0;i<R.length;i++)if(p===R[i][0])return R[i][1];return 'อื่นๆ'}
  /* floor key: '1','2'… · 'B1' basement · 'F' foundation · 'R' roof · '' unknown */
  /* Thai vowel/tone marks are dropped first: PDF text often puts them out of order ("ชัน 1้") */
  function floorOf(name){var s=String(name||''),b=s.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g,'');var u=/ใตดน\s*(\d{1,2})?|\bB(?:ASEMENT)?\s*(\d)\b|\bBASEMENT\b/i.exec(b);if(u)return 'B'+(+(u[1]||u[2]||1));
    var m=/ชน(?:ท)?\s*(\d{1,2})/.exec(b)||/(\d{1,2})\s*(?:ST|ND|RD|TH)?\s*FL(?:OOR)?\b/i.exec(s)||/\bFL(?:OOR)?\.?\s*(\d{1,2})\b/i.exec(s)||/(?:^|\s)(\d{1,2})F\b/i.exec(s);
    if(m)return String(+m[1]);if(/ฐานราก|ฐานราก|FOUNDATION|FOOTING|เสาเข็ม/i.test(s)||/ฐานราก|ฐานรก/.test(b))return 'F';if(/หลังคา|ROOF/i.test(s)||/หลงคา|ดาดฟา/.test(b))return 'R';return ''}
  function floorLabel(k){return k==='F'?'ฐานราก':k==='R'?'หลังคา':/^B\d/.test(k||'')?'ชั้นใต้ดิน '+k.slice(1):k?'ชั้น '+k:'ไม่ระบุชั้น'}
  function floorRank(k){return k===''||k==null?200:k==='F'?0:k==='R'?199:/^B/.test(k)?-k.slice(1):+k}
  /* the app's floor level (QCU.FLOOR: null whole building, 0 foundation, 99 roof, -1… basement) → floor key */
  function floorKey(level){if(level===null||level===undefined||level==='')return '';level=+level;return level===0?'F':level===99?'R':level<0?'B'+(-level):String(level)}
  var KINDS=[['รายการประกอบแบบ',/รายการประกอบแบบ|SPECIFICATION|ข้อกำหนด/i],['มาตรฐาน',/มาตรฐาน|STANDARD|TYPICAL/i],['สัญลักษณ์',/สัญลักษณ์|LEGEND|SYMBOL/i],
    ['แบบขยาย',/แบบขยาย|ขยาย|DETAIL|รายละเอียด/i],['รูปตัด',/รูปตัด|SECTION/i],['รูปด้าน',/รูปด้าน|ELEVATION/i],['แปลน',/แปลน|ผัง|PLAN|สวิตช์|สวิทช์|เต้ารับ|น้ำดี|น้ำทิ้ง|ปรับอากาศ/i],['3 มิติ',/ISOMETRIC|3D|สามมิติ/i]];
  function kindOf(name){var s=String(name||'');for(var i=0;i<KINDS.length;i++)if(KINDS[i][1].test(s))return KINDS[i][0];return 'อื่นๆ'}
  /* QC work categories (QCU.WORK codes) a sheet helps to inspect — used to suggest sheets for a task */
  var QC_RULES=[[/ฐานราก|FOOTING|FOUNDATION/i,['S2','S4','S5']],[/เสาเข็ม|PILE/i,['S1']],[/คาน|BEAM/i,['S4','S5','S3']],[/เสา|COLUMN/i,['S4','S5','S3']],
    [/พื้น|SLAB/i,['S4','S5','S3']],[/โครงสร้าง|STRUCT/i,['S3','S4','S5']],[/เหล็กรูปพรรณ|โครงหลังคา|STEEL|TRUSS/i,['S6']],[/ผนัง|WALL/i,['A1','A2']],
    [/ห้องน้ำ|TOILET|BATH/i,['A3','A4','M2']],[/ฝ้า|CEILING/i,['A5']],[/ประตู|หน้าต่าง|DOOR|WINDOW/i,['A6']],[/หลังคา|ROOF/i,['A8','S6']],
    [/สวิตช์|สวิทช์|เต้ารับ|ไฟฟ้า|แสงสว่าง|LIGHT|POWER|ELECTR/i,['M1']],[/น้ำดี|น้ำทิ้ง|สุขาภิบาล|ประปา|SANIT|PLUMB|DRAIN/i,['M2']],[/รูปด้าน|ELEVATION/i,['A1','A2','A6','A7']]];
  function qcCatsOf(name,disc){var s=String(name||''),o=[];QC_RULES.forEach(function(r){if(r[0].test(s))r[1].forEach(function(c){if(o.indexOf(c)<0)o.push(c)})});
    if(!o.length){if(disc==='โครงสร้าง')o=['S4','S5'];else if(disc==='ไฟฟ้า')o=['M1'];else if(disc==='สุขาภิบาล')o=['M2'];else if(disc==='สถาปัตย์')o=['A1','A2']}
    return o}
  /* ---- one page's text runs → best drawing number ----
   * items: [{s:text, x, y, h}] with x,y the run's left/top as 0..1 of the page (y from the top), h its height (0..1)
   * learned: {x,y} title-block spot or null · out: {no, x, y, score, alone} or null */
  function bestNo(items,learned,rules){
    var labels=items.filter(function(it){return LABEL_RE.test(it.s)}),cands=[],maxH=0;
    items.forEach(function(it){findNos(it.s,rules).forEach(function(f){cands.push({no:f.no,x:it.x,y:it.y,h:it.h,len:it.s.trim().length,tl:f.no.length});if(it.h>maxH)maxH=it.h})});
    if(!cands.length)return null;
    cands.forEach(function(c){var sc=0;
      labels.forEach(function(l){var d=Math.hypot(l.x-c.x,(l.y-c.y)*1.4);if(d<0.12)sc=Math.max(sc,3*(1-d/0.12)+1)});
      if(c.x>0.55)sc+=1;if(c.y>0.6)sc+=1;if(c.x>0.55&&c.y>0.8)sc+=1;
      if(maxH&&c.h>=maxH*0.9)sc+=1;
      if(c.len<=c.tl+12)sc+=1.5;else sc-=1.5;                     /* alone in its run, not inside a sentence */
      if(learned){var dl=Math.hypot(c.x-learned.x,c.y-learned.y);if(dl<0.08)sc+=5*(1-dl/0.08);else sc-=1}
      c.score=sc});
    cands.sort(function(a,b){return b.score-a.score});
    var best=cands[0],distinct={};cands.forEach(function(c){distinct[c.no]=1});
    best.distinct=Object.keys(distinct).length;best.alone=best.len<=best.tl+12;return best}
  /* the sheet name: a text run with a drawing-name word, near the number (title block) if possible */
  /* the cell under (or beside) a "Drawing Title:" label holds the sheet name, whatever its words are; a line that only says what the set is for is not it */
  var TITLE_L=/DRAWING\s*TITLE|SHEET\s*TITLE|TITLE\s*:|ชื่อแบบ|แบบแสดง/i,STAGE_RE=/แบบ(?:ขออนุญา|เพื่อ|ก่อสร้างจริง|ประกวดราคา)|FOR\s+(?:PERMIT|CONSTRUCTION|APPROVAL|TENDER)/i;
  function titleLabel(items,at){return items.filter(function(it){return TITLE_L.test(it.s)&&it.s.length<=30&&(at?Math.abs(it.x-at.x)<0.3&&Math.abs(it.y-at.y)<0.35:it.x>0.55)})[0]||null}
  function cellName(items,l){var got=items.filter(function(it){return it!==l&&it.x>l.x-0.012&&it.y>l.y-0.002&&it.y<l.y+0.032&&/[ก-๙A-Za-z]{3}/.test(it.s)&&!STAGE_RE.test(it.s)&&!TITLE_L.test(it.s)&&!LABEL_RE.test(it.s)&&!findNos(it.s).length});
    got.sort(function(a,b){return Math.abs(a.y-b.y)<0.005?a.x-b.x:a.y-b.y});var n=got.map(function(i){return i.s}).join(' ').replace(/\s+/g,' ').trim();return n.length<=120?n:''}
  function bestName(items,at){var lb=titleLabel(items,at),cell=lb&&cellName(items,lb);if(cell)return cell;
    var pool=items.filter(function(it){return NAME_RE.test(it.s)&&!STAGE_RE.test(it.s)&&/[ก-๙A-Za-z]{3}/.test(it.s)&&it.s.trim().length<=80&&!findNos(it.s).length});
    if(!pool.length)return '';
    pool.forEach(function(it){var sc=it.h*100;if(at){var d=Math.hypot(it.x-at.x,(it.y-at.y)*1.2);sc+=d<0.25?6*(1-d/0.25):-2}if(/^แบบ(สถาปัตย์|โครงสร้าง)\s*หน้า/.test(it.s))sc-=10;it._n=sc});
    pool.sort(function(a,b){return b._n-a._n});return pool[0].s.replace(/\s+/g,' ').trim()}
  /* the edition in the title block: {rev, date}. A label (REV / REVISION NO / แก้ไขครั้งที่ / ฉบับที่) with its value in the same
   * run, or in the nearest short run to the right of or just under the label; only on the title-block side of the page. */
  var REV_L=/(?:\bREV(?:ISION)?\b\.?(?:\s*NO\b\.?)?|แก้ไขครั้งที่|ฉบับที่)/i,REV_V=/^\s*[:.#-]?\s*(\d{1,2}|[A-Z])\s*$/i;
  var DATE_RE=/(?:^|[^\d])(\d{1,2}[\/.-]\d{1,2}[\/.-](?:\d{4}|\d{2}))(?!\d)/;
  function revOf(items,at){var tb=items.filter(function(it){return at?Math.abs(it.x-at.x)<0.35&&Math.abs(it.y-at.y)<0.45:it.x>0.55||it.y>0.75}),out={rev:'',date:''};
    function near(l,re){var b=null,bd=9;tb.forEach(function(it){if(it===l)return;var m=re.exec(it.s);if(!m)return;var dx=it.x-l.x,dy=it.y-l.y,h=Math.max(l.h,it.h,0.006);
        if(dx<-0.01||dy<-h||(Math.abs(dy)>h&&dx>0.03)||dx>0.12||dy>h*3)return;var d=dx+dy*2;if(d<bd){bd=d;b=m[1]}});return b}
    tb.forEach(function(l){var m=REV_L.exec(l.s);
      if(m&&!out.rev){var r=REV_V.exec(l.s.slice(m.index+m[0].length)),v=r?r[1]:/^\s*\S*\s*$/.test(l.s.slice(m.index+m[0].length))?near(l,REV_V):null;if(v)out.rev=String(v).toUpperCase()}
      if(!out.date&&/วันที่|\bDATE\b/i.test(l.s)){var d=DATE_RE.exec(l.s);out.date=(d?d[1]:near(l,DATE_RE))||''}});
    return out}
  /* a whole page (text runs) → classification; notSheet for covers / index pages */
  function classifyItems(items,learned,rules){
    var all=items.map(function(i){return i.s}).join(' '),b=bestNo(items,learned,rules);
    var nearL=b&&learned&&Math.hypot(b.x-learned.x,b.y-learned.y)<0.08,cover=!b?COVER_RE.test(all):!nearL&&((b.distinct>=6&&b.score<4)||(b.distinct>=3&&COVER_RE.test(all)));
    if(cover)return {sheetNo:'',name:'',notSheet:true,confidence:0.9,source:'text'};
    if(!b)return null;
    var name=bestName(items,b),disc=discipline(b.no,name,rules),fl=floorOf(name),rv=revOf(items,b);
    var conf=Math.max(0.2,Math.min(0.99,0.35+b.score/10));
    return {sheetNo:b.no,name:name,discipline:disc,floor:fl,kind:kindOf(name),qcCats:qcCatsOf(name,disc),confidence:Math.round(conf*100)/100,source:'text',rev:rv.rev,revDate:rv.date,at:{x:b.x,y:b.y},notSheet:false}}
  /* learned title-block spot = median of confident pages' number positions */
  function learn(spots){if(spots.length<2)return null;var xs=spots.map(function(s){return s.x}).sort(function(a,b){return a-b}),ys=spots.map(function(s){return s.y}).sort(function(a,b){return a-b}),k=Math.floor(spots.length/2);
    return {x:xs[k],y:ys[k]}}
  /* OCR text of a crop → drawing number (fixes common OCR slips: O→0 after the dash, spaces, long dashes) */
  function noFromOcr(text,rules){var s=String(text||'').toUpperCase().replace(/[–—_]/g,'-').replace(/\s*-\s*/g,'-').replace(/\s+/g,' ');
    s=s.replace(/-([O0-9]{1,3})/g,function(m,g){return '-'+g.replace(/O/g,'0')}).replace(/([A-Z])O-/g,'$10-');
    var f=findNos(s,rules);return f.length?f[f.length-1].no:''}
  /* OCR puts a space between Thai words: take them out, keep one before a floor / number / Latin word */
  function cleanThai(t){return String(t||'').replace(/\s+/g,' ').replace(/([\u0E00-\u0E7F]) (?=[\u0E00-\u0E7F])/g,'$1').replace(/([^ (])(?=ชั้น\s*\d)/g,'$1 ').replace(/(ชั้น(?:ที่)?)(?=\d)/g,'$1 ').replace(/^[^ก-๙A-Za-z0-9]+|[^ก-๙A-Za-z0-9)]+$/g,'').trim()}
  /* Thai drawing words the reader mixes up letter by letter (ผ/ฝ, ส/ล, ต/ด/ค, a lost ํ) → the word that is meant */
  var SLIPS=[[/ํ([่้]?)า/g,'$1ำ'],[/(^|[^ห])น้า/g,'$1น้ำ'],[/^[A-Z0-9๐-๙] (?=[ก-ฮเแโใไ])/,''],[/ฝัง(?=ฐาน|คาน|พื้น|บริเวณ|เสา|เพดาน|ฝ้า|หลังคา|ไฟ|โครง)/g,'ผัง'],[/ก่อ[ลส]ร้าง/g,'ก่อสร้าง'],[/วั[ลส]ดุ/g,'วัสดุ'],[/(^|[^ก-๙])[สล]{0,2}ารบัญ/g,'$1สารบัญ'],
    [/[ตค]ิ[ดต][ดตค][ิั][้่]?ง/g,'ติดตั้ง'],[/รูป[ดค]ัด/g,'รูปตัด'],[/รูปต้าน/g,'รูปด้าน'],[/ก[ั้]น[สล]{1,2}าด/g,'กันสาด'],[/แปสน|^เปลน/g,'แปลน'],[/แปลน[หท]?พ[ิื]้?น/g,'แปลนพื้น'],[/ชัน(?= ?\d)/g,'ชั้น'],[/ฝ่า(?= ?ชั้น|เพดาน)/g,'ฝ้า'],[/^(?:[ชซข]?[ั้ิ่]?[อโ][อ]?|[ชซข][ั้])[กภ]ำหนด/g,'ข้อกำหนด'],
    [/มาดรฐาน/g,'มาตรฐาน'],[/ซัญลักษณ์/g,'สัญลักษณ์'],[/ระบับ/g,'ระบบ'],[/ส[ุ]?ขาภ[ิี][๊้]?บาล/g,'สุขาภิบาล'],[/(^|[^ก-ฮ])[1ๆห]มวด/g,'$1หมวด']];
  function fixThai(t){return SLIPS.reduce(function(s,r){return s.replace(r[0],r[1])},String(t||''))}
  /* lines of the title cell, top to bottom → {name, c: mean confidence} ('' when they are too unsure to use) */
  function cellText(lines){var good=lines.filter(function(l){return l.c>=80&&/[ก-๙A-Za-z]{3}/.test(l.s)&&!STAGE_RE.test(l.s)&&!TITLE_L.test(l.s)});
    var n=fixThai(cleanThai(good.map(function(l){return fixThai(cleanThai(l.s))}).join(' ')));
    return {name:n.length<=120?n:'',c:good.reduce(function(a,l){return a+l.c},0)/(good.length||1)}}
  /* two readings of one title cell ({name, c}) → the better name: a drawing word first, then clearly more of the name, then confidence; no usable word in either and stray signs → '' */
  function betterName(a,b){var ka=NAME_RE.test(a.name),kb=NAME_RE.test(b.name),junk=/[|@๐-๙]/;
    if(ka!==kb)return ka?a.name:b.name;
    var ha=/ชั้น(?:ที่)?$/.test(a.name),hb=/ชั้น(?:ที่)?$/.test(b.name);if(ha!==hb&&a.name&&b.name)return ha?b.name:a.name;   /* "ชั้น" with its number lost */
    if(!ka){if(junk.test(a.name))a={name:'',c:0};if(junk.test(b.name))b={name:'',c:0}}
    if(!a.name||!b.name)return a.name||b.name;var la=a.name.length,lb=b.name.length;
    if(Math.max(la,lb)>Math.min(la,lb)*1.25)return la>lb?a.name:b.name;return b.c>=a.c?b.name:a.name}
  /* a page with no number that lists the kinds of drawings in the set is its cover */
  function coverLines(it){return it.filter(function(l){return /^แบบ(?:ระบบ|วิศวกรรม|เพื่อ|สถาปัต|ภูมิ|สุขา|ไฟฟ้า|ตกแต่ง)|DRAWING\s*SET/i.test(l.s)}).length>=3}
  /* OCR lines of the title block → {name, no, rev, date} ([{s,x,y,h,c}] page coordinates 0..1, c = confidence 0..100) */
  function fromOcrLines(lines,at,rules){var it=lines.filter(function(l){return l.c>=45}).map(function(l){return {s:fixThai(cleanThai(l.s)),x:l.x,y:l.y,h:l.h}}).filter(function(l){return l.s});
    var nos=lines.map(function(l){return {s:noFromOcr(l.s,rules),x:l.x,y:l.y,h:l.h}}).filter(function(l){return l.s}),b=nos.length?bestNo(nos,at,rules):null,rv=revOf(it,at||b);
    return {name:bestName(it,at||b),no:b?b.no:'',at:b?{x:b.x,y:b.y}:null,rev:rv.rev,date:rv.date,cover:!at&&!b&&coverLines(it),label:titleLabel(it,at||b)}}
  /* the same page in two editions: the text says so when both have text; the picture (ink per small cell, 0..255) always must */
  function samePage(a,b){if(a.text&&b.text&&a.text!==b.text)return false;if(!a.ink||!b.ink||a.ink.length!==b.ink.length||a.inkW!==b.inkW)return false;
    for(var i=0;i<a.ink.length;i++)if(Math.abs(a.ink[i]-b.ink[i])>4)return false;return true}
  function sheetsOf(set){return ((set&&set.sheets)||[]).filter(function(s){return !s.notSheet&&!s.gone})}
  function byNo(list){var o={};list.forEach(function(s){if(s.sheetNo&&!o[s.sheetNo])o[s.sheetNo]=s});return o}
  /* a new full set against the confirmed one: same drawing number → changed / same; new; missing (old ones not in it) */
  function compareSets(old,cur){var o=byNo(sheetsOf(old)),c=byNo(sheetsOf(cur)),res={changed:[],same:[],added:[],missing:[]};
    Object.keys(c).forEach(function(k){res[!o[k]?'added':samePage(o[k],c[k])?'same':'changed'].push(k)});
    Object.keys(o).forEach(function(k){if(!c[k])res.missing.push(k)});return res}
  /* what a person confirmed for the old edition fills the new one, unless the new page itself says otherwise */
  function carryOver(old,cur){var os=sheetsOf(old),o=byNo(os);
    /* a page read from its picture that is identical to a confirmed one is that sheet, whatever the OCR said */
    sheetsOf(cur).forEach(function(s){if(s.source==='text')return;var p=os.filter(function(x){return x.ink&&samePage(x,s)})[0];if(p)s.sheetNo=p.sheetNo});
    sheetsOf(cur).forEach(function(s){var p=o[s.sheetNo];if(!p)return;var same=samePage(p,s);
      if(same||!s.name||s.name===p.name){['name','discipline','floor','kind','qcCats'].forEach(function(k){s[k]=p[k]});s.confidence=Math.max(s.confidence||0,s.source==='ocr'&&!same?0:0.9)}
      if(same&&!s.rev){s.rev=p.rev||'';s.revDate=s.revDate||p.revDate||''}});return cur}
  /* the set to keep after confirming a new edition. cancel: {sheetNo:1} = old sheets no longer in use. A sheet keeps its id
   * across editions; an earlier edition of a changed sheet stays in sheet.prev (newest first); files nothing points at go */
  function mergeSets(old,cur,cancel){var o=byNo(sheetsOf(old)),c=byNo(sheetsOf(cur)),cmp=compareSets(old,cur),seen={},ref={};cancel=cancel||{};
    var list=cur.sheets.map(function(s){var p=o[s.sheetNo];if(!p||s.notSheet||c[s.sheetNo]!==s)return s;
      var n=Object.assign({},s,{id:p.id,prev:p.prev||[]});if(cmp.changed.indexOf(s.sheetNo)>=0)n.prev=[{file:p.file,page:p.page,rev:p.rev||'',revDate:p.revDate||''}].concat(n.prev).slice(0,5);return n});
    list.forEach(function(s){if(!s.notSheet)seen[s.sheetNo]=1});
    old.sheets.forEach(function(p){if(p.notSheet||seen[p.sheetNo])return;list.push(cancel[p.sheetNo]&&!p.gone?Object.assign({},p,{gone:true}):p)});
    list.forEach(function(s){ref[s.file]=1;(s.prev||[]).forEach(function(v){ref[v.file]=1})});
    return Object.assign({},cur,{sheets:list,files:cur.files.concat(old.files||[]).filter(function(f,i,a){return ref[f.id]&&a.findIndex(function(x){return x.id===f.id})===i})})}
  function dupes(set){var n={},d={};sheetsOf(set).forEach(function(s){if(s.sheetNo){if(n[s.sheetNo])d[s.sheetNo]=1;n[s.sheetNo]=1}});return d}
  var CORE={DEFAULT_RULES:DEFAULT_RULES,DISC:DISC,findNos:findNos,discipline:discipline,floorOf:floorOf,floorLabel:floorLabel,kindOf:kindOf,qcCatsOf:qcCatsOf,
    bestNo:bestNo,bestName:bestName,classifyItems:classifyItems,learn:learn,noFromOcr:noFromOcr,
    floorKey:floorKey,floorRank:floorRank,revOf:revOf,cleanThai:cleanThai,fixThai:fixThai,cellText:cellText,betterName:betterName,fromOcrLines:fromOcrLines,samePage:samePage,sheetsOf:sheetsOf,compareSets:compareSets,carryOver:carryOver,mergeSets:mergeSets,dupes:dupes};
  if(typeof window==='undefined'){module.exports=CORE;return}

  /* ------------------------------------------------------------------ browser part ------------------------------- */
  var doc=root.document;
  function el(tag,attrs){var n=doc.createElement(tag);Object.keys(attrs||{}).forEach(function(k){var v=attrs[k];if(v==null)return;
      if(k==='style')n.style.cssText=v;else if(k.indexOf('on')===0)n.addEventListener(k.slice(2),v);else if(k==='class')n.className=v;else n.setAttribute(k,v)});
    for(var i=2;i<arguments.length;i++){var c=arguments[i];if(c==null||c===false)continue;(Array.isArray(c)?c:[c]).forEach(function(x){if(x!=null)n.appendChild(typeof x==='string'?doc.createTextNode(x):x)})}
    return n}
  function loadScript(src,test){if(test())return Promise.resolve();return new Promise(function(ok,no){var s=doc.createElement('script');s.src=src;s.onload=function(){test()?ok():no(new Error(src))};s.onerror=function(){no(new Error(src))};doc.head.appendChild(s)})}
  function pdfLib(){return loadScript('./libs/pdfjs/pdf.min.js',function(){return !!root.pdfjsLib}).then(function(){var L=root.pdfjsLib;if(!L.GlobalWorkerOptions.workerSrc)L.GlobalWorkerOptions.workerSrc='./libs/pdfjs/pdf.worker.min.js';return L})}
  /* ---- rules (this device; a company table on the server later) ---- */
  function getRules(){try{var r=JSON.parse(localStorage.getItem('qc-drawset-rules')||'null');if(Array.isArray(r)&&r.length)return r}catch(e){/* default */}return DEFAULT_RULES}
  function setRules(r){try{localStorage.setItem('qc-drawset-rules',JSON.stringify(r))}catch(e){/* full */}}
  /* ---- storage: IndexedDB, one record per project ---- */
  function idb(){return new Promise(function(ok,no){var r=indexedDB.open('qc-drawset',1);r.onupgradeneeded=function(){r.result.createObjectStore('sets',{keyPath:'project'})};r.onsuccess=function(){ok(r.result)};r.onerror=function(){no(r.error)}})}
  function getSet(p){return idb().then(function(d){return new Promise(function(ok,no){var q=d.transaction('sets','readonly').objectStore('sets').get(String(p));q.onsuccess=function(){ok(q.result||null)};q.onerror=function(){no(q.error)}})})}
  function putSet(s){s.updated=new Date().toISOString();return idb().then(function(d){return new Promise(function(ok,no){var t=d.transaction('sets','readwrite');t.objectStore('sets').put(s);t.oncomplete=function(){ok(s)};t.onerror=function(){no(t.error)}})})}
  function projectKey(fallbackName){try{var O=root.__qcOnline;var id=O&&O.project&&O.project();if(id)return String(id)}catch(e){/* offline build */}return String(fallbackName||'').trim()||'default'}
  /* ---- pdf.js helpers ---- */
  var docs={};   /* fileId → pdf document (open while the page is open) */
  function openPdf(blob,id){if(id&&docs[id])return Promise.resolve(docs[id]);
    return pdfLib().then(function(L){return blob.arrayBuffer().then(function(b){return L.getDocument({data:new Uint8Array(b),isEvalSupported:false}).promise})}).then(function(d){if(id)docs[id]=d;return d})}
  function closePdf(id){var d=docs[id];delete docs[id];if(d)try{d.destroy()}catch(e){/* closed */}}
  function pageItems(pg){var v=pg.getViewport({scale:1});return pg.getTextContent().then(function(tc){var out=[];
    tc.items.forEach(function(it){var s=(it.str||'').trim();if(!s)return;var t=it.transform,h=Math.hypot(t[2],t[3])||Math.abs(t[3])||1;
      var p=v.convertToViewportPoint(t[4],t[5]+h);out.push({s:s,x:p[0]/v.width,y:p[1]/v.height,h:h/v.height})});
    /* runs on one line that touch → one run (some PDFs give one glyph per run) */
    out.sort(function(a,b){return Math.abs(a.y-b.y)<a.h*0.5?a.x-b.x:a.y-b.y});var m=[];
    out.forEach(function(it){var l=m[m.length-1];if(l&&Math.abs(l.y-it.y)<Math.max(l.h,it.h)*0.5&&it.x-l.x2<0.012){l.s+=(it.x-l.x2>0.002?' ':'')+it.s;l.x2=it.x+it.s.length*it.h*0.5;l.h=Math.max(l.h,it.h)}
      else m.push({s:it.s,x:it.x,y:it.y,h:it.h,x2:it.x+it.s.length*it.h*0.5})});
    return m})}
  function renderCrop(pg,box,dpi){var v1=pg.getViewport({scale:1}),k=(dpi||170)/72;
    var vp=pg.getViewport({scale:k,offsetX:-box.x*v1.width*k,offsetY:-box.y*v1.height*k});
    var c=doc.createElement('canvas');c.width=Math.max(1,Math.round(box.w*v1.width*k));c.height=Math.max(1,Math.round(box.h*v1.height*k));
    var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);return pg.render({canvasContext:x,viewport:vp}).promise.then(function(){return c})}
  function renderLong(pg,long,type,q){var v=pg.getViewport({scale:1}),k=long/Math.max(v.width,v.height),vp=pg.getViewport({scale:k});
    var c=doc.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    return pg.render({canvasContext:x,viewport:vp}).promise.then(function(){return new Promise(function(ok,no){c.toBlob(function(b){b?ok(b):no(new Error('render'))},type||'image/jpeg',q||0.82)})})}
  /* one render of the page → its small picture (260 px) and its ink fingerprint (mean darkness of 10 px cells at 1400 px),
   * fine enough to see one changed dimension between two editions of the same sheet */
  function pagePrint(pg){var v=pg.getViewport({scale:1}),k=1400/Math.max(v.width,v.height),vp=pg.getViewport({scale:k}),c=doc.createElement('canvas');
    c.width=Math.round(vp.width);c.height=Math.round(vp.height);var x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    return pg.render({canvasContext:x,viewport:vp}).promise.then(function(){var N=10,W=Math.ceil(c.width/N),H=Math.ceil(c.height/N),sum=new Uint32Array(W*H),ink=new Uint8Array(W*H),d=x.getImageData(0,0,c.width,c.height).data;
      for(var y=0,i=0;y<c.height;y++)for(var q=0,r=Math.floor(y/N)*W;q<c.width;q++,i+=4)sum[r+Math.floor(q/N)]+=765-d[i]-d[i+1]-d[i+2];
      for(var j=0;j<sum.length;j++)ink[j]=Math.min(255,Math.round(sum[j]/(3*N*N)));
      var f=260/Math.max(c.width,c.height),t=doc.createElement('canvas');t.width=Math.round(c.width*f);t.height=Math.round(c.height*f);var g=t.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c,0,0,t.width,t.height);
      var out={thumb:t.toDataURL('image/jpeg',0.75),ink:ink,inkW:W};c.width=c.height=0;return out})}
  function textKey(items){var t=items.map(function(i){return i.s}).sort().join('|');if(!t)return '';var h=5381;for(var i=0;i<t.length;i++)h=((h*33)^t.charCodeAt(i))>>>0;return t.length+':'+h.toString(36)}
  /* ---- OCR (tesseract.js, loaded only when a page has no usable text) ----
   * 'no': English, drawing-number letters only · 'name': Thai + English, for the sheet name. Freed after an import. */
  var ocrP={};
  function ocrWorker(kind){if(!ocrP[kind])ocrP[kind]=loadScript('./libs/tesseract/tesseract.min.js',function(){return !!root.Tesseract}).then(function(){
      return root.Tesseract.createWorker(kind==='name'?['tha','eng']:'eng',1,{workerPath:'./libs/tesseract/worker.min.js',corePath:'./libs/tesseract/tesseract-core-lstm.wasm.js',langPath:'./libs/tesseract/lang',gzip:true,workerBlobURL:false,errorHandler:function(){/* the promise rejects */}})})
      .then(function(w){return w.setParameters(kind==='name'?{tessedit_pageseg_mode:'11'}:{tessedit_pageseg_mode:'11',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'}).then(function(){return w})})
      .catch(function(e){delete ocrP[kind];var x=/** @type {any} */(new Error('ocr'));x.ocr=true;x.cause=e;throw x});
    return ocrP[kind]}
  function ocrStop(){Object.keys(ocrP).forEach(function(k){ocrP[k].then(function(w){return w.terminate()}).catch(function(){/* gone */});delete ocrP[k]})}
  /* OCR of one box of the page → lines in page coordinates */
  function ocrBox(pg,b,kind,dpi){return renderCrop(pg,b,dpi).then(function(c){return ocrWorker(kind).then(function(w){return w.recognize(c)}).then(function(r){var D=(r&&r.data)||{};
      var ln=(D.lines||[]).map(function(l){return {s:String(l.text||'').trim(),c:l.confidence,x:b.x+l.bbox.x0/c.width*b.w,y:b.y+l.bbox.y0/c.height*b.h,h:(l.bbox.y1-l.bbox.y0)/c.height*b.h}});
      c.width=c.height=0;return {text:D.text||'',lines:ln}})})}
  /* the number: the learned spot first; else small tiles along the bottom-right, where title blocks keep it → {no, at} */
  function ocrNo(pg,learned,rules){
    var boxes=learned?[{x:Math.max(0,learned.x-0.05),y:Math.max(0,learned.y-0.03),w:0.14,h:0.07}]:[];
    [0.86,0.74,0.62].forEach(function(x){[0.9,0.8].forEach(function(y){boxes.push({x:x,y:y,w:0.14,h:0.1})})});
    var i=0;function next(){if(i>=boxes.length)return Promise.resolve({no:'',at:null});var b=boxes[i++];
      return ocrBox(pg,b,'no',200).then(function(r){var n=noFromOcr(r.text,rules);if(!n)return next();
        var l=r.lines.filter(function(l){return noFromOcr(l.s,rules)===n})[0]||{x:b.x+b.w/2,y:b.y+b.h/2};return {no:n,at:{x:l.x,y:l.y}}})}
    return next()}
  /* the title block around the number (or the bottom-right quarter): name, edition, and the number when still unknown */
  function ocrTitle(pg,at,rules){var b=at?{x:Math.max(0,at.x-0.24),y:Math.max(0,at.y-0.26)}:{x:0.6,y:0.55};b.w=Math.min(1-b.x,at?0.4:0.4);b.h=Math.min(1-b.y,at?0.34:0.45);
    var v=pg.getViewport({scale:1}),dpi=Math.min(200,2200/Math.max(b.w*v.width,b.h*v.height)*72);
    return ocrBox(pg,b,'name',dpi).then(function(r){var t=fromOcrLines(r.lines,at,rules);if(!t.label)return t;
      var y=t.label.y,x=t.label.x,first=r.lines.filter(function(l){return l.x>x-0.012&&l.y>y+0.003&&l.y<y+0.032&&!STAGE_RE.test(l.s)&&/[ก-๙A-Za-z]{3}/.test(l.s)}),c=first.reduce(function(a,l){return a+l.c},0)/(first.length||1);
      return ocrCell(pg,t.label).then(function(n){t.name=first.length||!n.name?betterName({name:t.name,c:c},n):n.name;return t})})}
  /* a second, closer look at the title cell alone, as a block of text: whole two-line names, no lost first letter */
  function ocrCell(pg,l){var x=l.x+0.0015,y=l.y+0.0045,b={x:x,y:y,w:Math.min(0.978-x,0.2),h:0.0225};if(b.w<0.03||y+b.h>1)return Promise.resolve({name:'',c:0});
    function mode(m){return ocrWorker('name').then(function(w){return w.setParameters({tessedit_pageseg_mode:m})})}
    return mode('6').then(function(){return ocrBox(pg,b,'name',300)}).then(function(r){return mode('11').then(function(){
      return cellText(r.lines)})})}
  /* ---- classify one or more PDF files ----
   * files: File[] · opts.onProgress(done,total,label) · opts.clipX: ignore text right of this fraction of the page (a
   * marked-up copy with a notes column) · out: {files:[{id,name,size,pages}], sheets:[…]} */
  function classifyPdf(files,opts){files=Array.isArray(files)?files:[files];opts=opts||{};var rules=opts.rules||getRules();
    var prog=opts.onProgress||function(){},out={files:[],sheets:[],ocrFailed:0},spots=[],learned=null,pending=[],total=0,done=0,stamp=Date.now().toString(36);
    function live(){if(opts.stopped&&opts.stopped()){var e=/** @type {any} */(new Error('stopped'));e.stopped=true;throw e}}
    function each(list,fn){return list.reduce(function(p,x,i){return p.then(function(){live();return fn(x,i)})},Promise.resolve())}
    function spot(at){if(at){spots.push(at);learned=learn(spots)}}
    return each(files,function(f,fi){var id='f'+stamp+fi;
      return openPdf(f,id).catch(function(e){throw new Error((f.name||'ไฟล์ '+(fi+1))+': '+(e&&e.name==='PasswordException'?'ไฟล์มีรหัสผ่าน':(e&&e.message)||e))}).then(function(d){
        total+=d.numPages;out.files.push({id:id,name:f.name||('ไฟล์ '+(fi+1)),size:f.size||0,pages:d.numPages,blob:f});var ps=[];for(var p=1;p<=d.numPages;p++)ps.push(p);
        return each(ps,function(p){return d.getPage(p).then(function(pg){return pageItems(pg).then(function(items){if(opts.clipX)items=items.filter(function(it){return it.x<opts.clipX});
          var r=classifyItems(items,learned,rules);
          return pagePrint(pg).then(function(pr){
            var s=Object.assign({id:id+'p'+p,file:id,page:p,confirmed:false},r||{sheetNo:'',name:'',discipline:'อื่นๆ',floor:'',kind:'อื่นๆ',qcCats:[],confidence:0,source:'none',rev:'',revDate:'',notSheet:false},pr,{text:textKey(items)});
            if(r&&!r.notSheet&&r.confidence>=0.65)spot(r.at);
            if(!r||(!r.notSheet&&!r.name))pending.push({s:s,at:r&&r.at});
            delete s.at;out.sheets.push(s);done++;prog(done,total,'อ่านหน้า '+done+' / '+total);pg.cleanup()})})})})})})
    /* second pass: OCR the pages with no number or no name in their text */
    .then(function(){if(opts.ocr===false)return;var k=0,off=false;
      return each(pending,function(x){var s=x.s;if(off){out.ocrFailed++;return}
        prog(k,pending.length,'อ่านกรอบชื่อแบบจากภาพ (OCR) '+(k+1)+' / '+pending.length);k++;
        return docs[s.file].getPage(s.page).then(function(pg){
          return (s.sheetNo?Promise.resolve({no:s.sheetNo,at:x.at}):ocrNo(pg,learned,rules)).then(function(n){
            var had=!!s.sheetNo;if(n.no&&!had){s.sheetNo=n.no;s.source='ocr';s.confidence=0.55;spot(n.at)}
            return ocrTitle(pg,n.at||learned,rules).then(function(t){
              if(!s.sheetNo&&t.no){s.sheetNo=t.no;s.source='ocr';s.confidence=0.4;spot(t.at)}
              if(!s.sheetNo&&!t.no&&t.cover){s.notSheet=true;s.source='ocr';s.confidence=0.6;return}
              if(t.name){s.name=t.name;s.nameOcr=true;s.floor=floorOf(t.name);s.kind=kindOf(t.name);if(had)s.confidence=Math.min(s.confidence,0.6)}
              s.rev=s.rev||t.rev;s.revDate=s.revDate||t.date;
              if(s.sheetNo){s.discipline=discipline(s.sheetNo,s.name,rules);s.qcCats=qcCatsOf(s.name,s.discipline)}})}).then(function(){pg.cleanup()})})
          .catch(function(e){if(e&&e.ocr){off=true;out.ocrFailed++}})})})   /* the reader itself cannot load: the rest is typed by hand */
    .then(function(){ocrStop();return out},function(e){ocrStop();out.files.forEach(function(f){closePdf(f.id)});throw e})}
  /* a marker so pages can show "from the drawing set" without loading this module */
  function mark(p,n){try{if(n)localStorage.setItem('qc-drawset-has:'+p,String(n));else localStorage.removeItem('qc-drawset-has:'+p)}catch(e){/* full */}}
  /* ---- the same set on the project's other devices (server version 40+) ----
   * localStorage qc-drawset-st:<project> = {v: server version this device has, up: 1 = confirmed here, not sent yet} */
  function state(p,st){var k='qc-drawset-st:'+p;try{if(st)localStorage.setItem(k,JSON.stringify(st));return JSON.parse(localStorage.getItem(k)||'null')||{}}catch(e){return {}}}
  function net(p){var O=root.__qcOnline;return O&&O.docs&&O.v&&O.v()>=40&&O.project()===p?O.docs:null}
  function b64(u){var s='';for(var i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)}
  function unb64(t){var s=atob(t),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}
  /* the server's register → a set as kept here; PDFs this device already holds are kept */
  function fromServer(p,r,have){var files={},ref={};((have&&have.files)||[]).forEach(function(f){if(f.blob)files[f.id]=f.blob});
    var sheets=r.sheets.map(function(s){var k=s.print||{};s=Object.assign(s,{confirmed:true,checked:true,thumb:k.thumb||'',text:k.text||'',ink:k.ink?unb64(k.ink):null,inkW:k.inkW,up:s.file+'p'+s.page});delete s.print;if(!s.gone)delete s.gone;
      [s].concat(s.prev).forEach(function(v){ref[v.file]=1});return s});
    var fs=r.files.filter(function(f){return ref[f.id]});
    fs.forEach(function(f){if(files[f.id])f.blob=files[f.id];f.skip.forEach(function(n){sheets.push({id:f.id+'p'+n,file:f.id,page:n,notSheet:true,confirmed:true,sheetNo:'',name:'',discipline:'อื่นๆ',floor:'',kind:'อื่นๆ',qcCats:[],confidence:1,source:'none',rev:'',revDate:''})});delete f.skip});
    return {project:p,files:fs,sheets:sheets,rules:getRules()}}
  function take(p){return Promise.all([net(p).act('drawing_set',{p_project:p}),getSet(p)]).then(function(r){if(!r[0])return r[1];
    return putSet(fromServer(p,r[0],r[1])).then(function(s){state(p,{v:r[0].version});mark(p,sheetsOf(s).length);return s})})}
  /* the server's version number and sheet count; null = none, or no server for this */
  function head(p){var D=net(p);return D?D.list('drawing_sets',{order:'project_id'}).then(function(l){return l[0]||null}):Promise.resolve(null)}
  /* the set to show: the server's when it is newer, unless this device holds a set it has not sent; without a signal what is here */
  function fresh(p){return getSet(p).then(function(set){var st=state(p);if(!net(p)||(set&&(st.up||!st.v)))return set;
    return head(p).then(function(h){return h&&h.version&&(!set||h.version!==st.v)?take(p):set}).catch(function(){if(set)return set;throw new Error('ยังไม่ได้โหลดชุดแบบลงเครื่องนี้ · ต้องมีสัญญาณครั้งแรก')})})}
  /* send the confirmed set: PDFs first, then the register in one step. over: replace a newer one made by someone else */
  function share(p,over){var D=net(p);if(!D)return Promise.resolve(false);
    return Promise.all([getSet(p),over?head(p):null]).then(function(r){var set=r[0];if(!set)return false;var base=over?(r[1]&&r[1].version)||0:state(p).v||0;
      return set.files.reduce(function(q,f){return q.then(function(){if(f.asset||!f.blob)return;
          return D.putFile(new Blob([f.blob],{type:'application/pdf'})).then(function(a){f.asset=a;return putSet(set)},function(e){throw /exceeded|too large|413/i.test((e&&(e.message||e.statusCode))||'')?new Error('ไฟล์ '+f.name+' ใหญ่เกินที่ระบบรับได้ · แยกเป็นไฟล์เล็กลงแล้วนำเข้าใหม่'):e})})},Promise.resolve())
        .then(function(){return D.act('save_drawing_set',{p_project:p,p_version:base,
          p_files:set.files.map(function(f){return {id:f.id,asset:f.asset,name:f.name,size:f.size,pages:f.pages,skip:set.sheets.filter(function(s){return s.notSheet&&s.file===f.id}).map(function(s){return s.page})}}),
          p_sheets:set.sheets.filter(function(s){return !s.notSheet}).map(function(s){var o={};['id','file','page','sheetNo','name','discipline','kind','floor','qcCats','gone','rev','revDate','confidence','source','prev'].forEach(function(k){o[k]=s[k]});
            if(s.up!==s.file+'p'+s.page)o.print={thumb:s.thumb,text:s.text,ink:s.ink?b64(s.ink):null,inkW:s.inkW};return o})})})
        .then(function(v){set.sheets.forEach(function(s){s.up=s.file+'p'+s.page});return putSet(set).then(function(){state(p,{v:v});return true})})})}
  /* ---- set helpers ---- */
  function flagged(s){return !s.notSheet&&!s.gone&&(!s.sheetNo||(!s.checked&&(s.confidence<0.7||!s.name)))}
  function label(s){return (s.sheetNo||'ไม่มีเลข')+(s.name?' · '+s.name:'')}
  function revLabel(s){return s.rev?'ฉบับ '+s.rev+(s.revDate?' ('+s.revDate+')':''):''}
  function css(){if(doc.getElementById('qds-css'))return;doc.head.appendChild(el('style',{id:'qds-css'},
    '.qds-back{position:fixed;inset:0;background:rgba(16,24,40,.55);z-index:9000;display:flex;align-items:stretch;justify-content:center}'+
    '.qds{background:#fff;width:min(1180px,100%);display:flex;flex-direction:column;font:15px/1.5 system-ui,"Sarabun",sans-serif;color:#101828}'+
    '.qds h2{font-size:18px;margin:0}.qds-head{display:flex;gap:8px;align-items:center;padding:12px 16px;border-bottom:1px solid #EAECF0;flex-wrap:wrap}'+
    '.qds-body{flex:1;overflow:auto;padding:12px 16px}.qds-foot{display:flex;gap:8px;padding:12px 16px;border-top:1px solid #EAECF0;flex-wrap:wrap;align-items:center}'+
    '.qds-btn{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #D0D5DD;background:#fff;font:inherit;cursor:pointer}.qds-btn.pri{background:#2F5D9A;color:#fff;border-color:#2F5D9A}'+
    '.qds-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}.qds-card{border:1px solid #EAECF0;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px}'+
    '.qds-card.flag{border-color:#FDB022;background:#FFFAEB}.qds-card.off{opacity:.55}.qds-card img{width:100%;height:150px;object-fit:contain;background:#F9FAFB;border-radius:6px}'+
    '.qds-card input,.qds-card select,.qds select,.qds input[type=search]{font:inherit;min-height:40px;border:1px solid #D0D5DD;border-radius:8px;padding:0 8px;width:100%;box-sizing:border-box}'+
    '.qds input[type=checkbox]{width:22px;height:22px;min-height:0;flex:0 0 22px;padding:0;margin:0}.qds-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center;flex:1}.qds-tools select{width:auto}.qds [hidden]{display:none}'+
    '.qds-row{display:flex;gap:6px}.qds-row>*{flex:1}.qds-g{margin:14px 0 6px;font-weight:700}.qds-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0}'+
    '.qds-chip{white-space:nowrap;min-height:36px;padding:0 12px;border-radius:18px;border:1px solid #D0D5DD;background:#fff;font:inherit;cursor:pointer}.qds-chip.on{background:#2F5D9A;color:#fff;border-color:#2F5D9A}'+
    '.qds-tag{font-size:13px;color:#B54708}.qds-mu{color:#667085;font-size:13px}.qds-pick{display:flex;gap:10px;align-items:center;border:1px solid #EAECF0;border-radius:10px;padding:6px;cursor:pointer;background:#fff;text-align:left;font:inherit;width:100%}'+
    '.qds-pick img{width:84px;height:60px;object-fit:contain;background:#F9FAFB;border-radius:6px}.qds-pick.on{border-color:#2F5D9A;box-shadow:0 0 0 2px #2F5D9A inset}'+
    '.qds-drop.over{outline:2px dashed #2F5D9A;outline-offset:4px;border-radius:10px}.qds-card img[draggable=true]{cursor:grab}.qds-miss{border:1px solid #FDB022;background:#FFFAEB;border-radius:10px;padding:10px 12px;margin-bottom:12px}'+
    '.qds-miss label{display:inline-flex;gap:6px;align-items:center;min-height:36px;margin-right:14px}.qds-new{font-size:13px;color:#175CD3}'+
    '@media(max-width:640px){.qds-foot{padding:8px 12px}.qds-tools:not([hidden]){flex:1 0 100%}.qds-tools select{flex:1}.qds-tools .qds-mu{flex:1 0 100%}.qds-body{padding:8px 12px}.qds-grid{grid-template-columns:1fr}}'+
    '.qds-bar{height:8px;background:#EAECF0;border-radius:4px;overflow:hidden}.qds-bar i{display:block;height:100%;background:#2F5D9A;width:0}'))}
  /* onEsc: what Escape does (the topmost dialog only); focus returns to where it was */
  function modal(title,sub,onEsc){css();var from=/** @type {any} */(doc.activeElement);var back=el('div',{class:'qds-back',role:'dialog','aria-modal':'true','aria-label':title}),
    box=el('div',{class:'qds'}),head=el('div',{class:'qds-head'},el('div',{style:'flex:1;min-width:200px'},el('h2',null,title),sub?el('div',{class:'qds-mu'},sub):null)),
    body=el('div',{class:'qds-body'}),foot=el('div',{class:'qds-foot'});box.appendChild(head);box.appendChild(body);box.appendChild(foot);back.appendChild(box);doc.body.appendChild(back);
    function key(e){if(e.key!=='Escape')return;var all=doc.querySelectorAll('.qds-back');if(all[all.length-1]!==back)return;e.preventDefault();e.stopPropagation();if(onEsc)onEsc()}
    doc.addEventListener('keydown',key,true);
    return {back:back,head:head,body:body,foot:foot,close:function(){doc.removeEventListener('keydown',key,true);back.remove();if(from&&from.isConnected&&from.focus)from.focus()}}}
  /* ---- import flow: choose files → read → review ---- */
  function importFlow(project,opts){opts=opts||{};project=String(project||'default');
    return new Promise(function(resolve){
      var M=modal('นำเข้าแบบเต็มเล่ม','เลือกไฟล์ PDF แบบทั้งชุด (หลายไฟล์ได้) · ระบบอ่านเลขแบบจากกรอบชื่อแบบและคัดแยกตามหมวดให้');
      var inp=el('input',{type:'file',accept:'application/pdf,.pdf',multiple:'multiple','aria-label':'ไฟล์แบบ PDF'}),bar=el('div',{class:'qds-bar'},el('i')),st=el('div',{class:'qds-mu'},'');
      M.body.appendChild(el('div',{style:'display:flex;flex-direction:column;gap:12px;max-width:560px'},inp,bar,st,
        el('div',{class:'qds-mu'},'ไฟล์อยู่ในเครื่องนี้ ไม่ถูกส่งไปที่อื่นระหว่างอ่าน · หน้าที่ไม่มีข้อความในไฟล์จะอ่านด้วย OCR (ครั้งแรกโหลดตัวอ่านประมาณ 8 MB) · แบบหลายสิบหน้าแนะนำให้ทำบนคอมพิวเตอร์')));
      var stopped=false,cancel=el('button',{type:'button',class:'qds-btn'},'ยกเลิก');cancel.addEventListener('click',function(){stopped=true;M.close();resolve(null)});M.foot.appendChild(cancel);
      inp.addEventListener('change',function(){var fs=[].slice.call(inp.files||[]);if(!fs.length)return;inp.disabled=true;
        classifyPdf(fs,{stopped:function(){return stopped},onProgress:function(d,t,l){bar.firstChild.style.width=Math.round(d/t*100)+'%';st.textContent=l}}).then(function(r){
          return fresh(project).then(function(old){if(stopped)return;var set={project:project,files:r.files,sheets:r.sheets,rules:getRules(),ocrFailed:r.ocrFailed};
            if(old&&sheetsOf(old).length)carryOver(old,set);else old=null;
            M.close();resolve(review(project,set,{old:old}))})}).catch(function(e){if(stopped)return;inp.value='';st.textContent='อ่านไฟล์ไม่สำเร็จ · '+((e&&e.message)||e)+' · ลองบันทึกเป็น PDF ใหม่ (ไม่มีรหัสผ่าน) แล้วเลือกอีกครั้ง';inp.disabled=false})})})}
  /* ---- review: grouped discipline › floor, unsure on top, edit inline, move many, confirm ---- */
  function review(project,set,opts){opts=opts||{};
    return new Promise(function(resolve){var sel={},old=opts.old||null,cancelOld={},dup={},stat={},many=(set.files||[]).length>1,fname={};
      (set.files||[]).forEach(function(f){fname[f.id]=f.name});
      var M=modal('ตรวจการคัดแยก',(set.files||[]).map(function(f){return f.name+' ('+f.pages+' หน้า)'}).join(' · '));
      if(set.ocrFailed)M.head.appendChild(el('div',{class:'qds-tag',role:'status',style:'width:100%'},'โหลดตัวอ่านจากภาพ (OCR) ไม่ได้ · '+set.ocrFailed+' หน้าต้องพิมพ์เลขหรือชื่อเอง หรือยกเลิกแล้วนำเข้าใหม่เมื่อมีสัญญาณ'));
      var cmpBox=el('div',{class:'qds-mu qds-cmp',style:'width:100%'});if(old)M.head.appendChild(cmpBox);
      function warn(s){return flagged(s)||!!(dup[s.sheetNo]&&!s.notSheet&&!s.gone)}
      function discSel(v){var s=el('select',{'aria-label':'หมวดแบบ'});DISC.forEach(function(d){var o=el('option',{value:d},d);if(d===v)o.selected=true;s.appendChild(o)});return s}
      function floorSel(v){var s=el('select',{'aria-label':'ชั้น'}),ks=['','F','1','2','3','4','5','6','7','8','9','10','R'];[v].concat(set.sheets.map(function(x){return x.floor})).forEach(function(k){if(k&&ks.indexOf(k)<0)ks.push(k)});ks.sort(function(a,b){return a===''?-1:b===''?1:floorRank(a)-floorRank(b)});ks.forEach(function(k){var o=el('option',{value:k},floorLabel(k));if(k===v)o.selected=true;s.appendChild(o)});return s}
      function card(s){var bad=warn(s),c=el('div',{class:'qds-card'+(bad?' flag':'')+(s.notSheet||s.gone?' off':'')});
        var ck=el('input',{type:'checkbox','aria-label':'เลือกหน้า '+s.page});ck.checked=!!sel[s.id];ck.addEventListener('change',function(){if(ck.checked)sel[s.id]=1;else delete sel[s.id];count()});
        var no=el('input',{type:'text',value:s.sheetNo||'',placeholder:'เลขแบบ','aria-label':'เลขแบบ'}),nm=el('input',{type:'text',value:s.name||'',placeholder:'ชื่อแผ่น','aria-label':'ชื่อแผ่น'}),rv=el('input',{type:'text',value:s.rev||'',placeholder:'ฉบับ','aria-label':'ฉบับ',style:'flex:0 0 72px',title:s.revDate?'วันที่ '+s.revDate:null});
        var ds=discSel(s.discipline),fl=floorSel(s.floor),ns=el('label',{class:'qds-mu',style:'display:flex;gap:6px;align-items:center'},el('input',{type:'checkbox'}),'ไม่ใช่แผ่นแบบ');ns.firstChild.checked=!!s.notSheet;
        no.addEventListener('change',function(){s.sheetNo=no.value.trim().toUpperCase();if(!s.disciplineSet){s.discipline=discipline(s.sheetNo,s.name,set.rules);ds.value=s.discipline}s.confidence=1;s.source='person';marks()});
        nm.addEventListener('change',function(){s.name=nm.value.trim();s.kind=kindOf(s.name);if(!s.disciplineSet){s.discipline=discipline(s.sheetNo,s.name,set.rules);ds.value=s.discipline}if(!s.floorSet){s.floor=floorOf(s.name);fl.value=s.floor}s.qcCats=qcCatsOf(s.name,s.discipline)});
        rv.addEventListener('change',function(){s.rev=rv.value.trim().toUpperCase()});
        ds.addEventListener('change',function(){s.discipline=ds.value;s.disciplineSet=true;s.qcCats=qcCatsOf(s.name,s.discipline)});fl.addEventListener('change',function(){s.floor=fl.value;s.floorSet=true});
        ns.firstChild.addEventListener('change',function(){s.notSheet=ns.firstChild.checked;draw()});
        c.appendChild(el('div',{style:'display:flex;justify-content:space-between;align-items:center;gap:6px'},el('label',{style:'display:flex;gap:6px;align-items:center',title:fname[s.file]||null},ck,'หน้า '+s.page+(many&&fname[s.file]?' · '+fname[s.file].replace(/\.pdf$/i,'').slice(0,14):'')),
          bad?el('span',{class:'qds-tag'},!s.sheetNo?'อ่านเลขไม่ได้':dup[s.sheetNo]?'เลขซ้ำ':s.source==='ocr'?'อ่านจากภาพ ตรวจอีกครั้ง':!s.name?'ไม่มีชื่อแผ่น':'ไม่แน่ใจ'):el('span',{class:stat[s.sheetNo]&&stat[s.sheetNo]!=='same'?'qds-new':'qds-mu'},s.gone||s.notSheet?'':({changed:'ฉบับใหม่',added:'แผ่นใหม่',same:'เหมือนเดิม'})[stat[s.sheetNo]]||(s.source==='ocr'?'OCR':''))));
        /* drag the picture onto a group (computer): the sheet, or all ticked sheets, moves there */
        var im=el('img',{src:s.thumb||'',alt:label(s),loading:'lazy',draggable:'true'});im.addEventListener('dragstart',function(e){dragId=s.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',s.id)});im.addEventListener('dragend',function(){dragId=''});
        c.appendChild(im);c.appendChild(el('div',{class:'qds-row'},no,rv));c.appendChild(nm);c.appendChild(el('div',{class:'qds-row'},ds,fl));
        var acts=el('div',{style:'display:flex;justify-content:space-between;align-items:center;gap:6px;min-height:40px'});
        if(s.gone){var rs=el('button',{type:'button',class:'qds-btn'},'นำกลับมาใช้');rs.addEventListener('click',function(){delete s.gone;draw()});acts.appendChild(rs)}
        else{acts.appendChild(ns);if(flagged(s)){var good=el('button',{type:'button',class:'qds-btn','aria-label':'ถูกต้องแล้ว หน้า '+s.page},'ถูกต้องแล้ว');good.addEventListener('click',function(){if(!s.sheetNo){no.focus();return}s.checked=true;draw()});acts.appendChild(good)}}
        c.appendChild(acts);return c}
      var dragId='';
      function dropTo(g,d,f){g.classList.add('qds-drop');g.addEventListener('dragover',function(e){if(!dragId)return;e.preventDefault();g.classList.add('over')});g.addEventListener('dragleave',function(e){if(!g.contains(e.relatedTarget))g.classList.remove('over')});
        g.addEventListener('drop',function(e){if(!dragId)return;e.preventDefault();var ids=sel[dragId]?sel:{};ids[dragId]=1;set.sheets.forEach(function(s){if(ids[s.id])moveTo(s,d,f)});sel={};dragId='';draw()})}
      function moveTo(s,d,f){if(d){s.discipline=d;s.disciplineSet=true;s.qcCats=qcCatsOf(s.name,d)}if(f!==null){s.floor=f;s.floorSet=true}}
      /* duplicates and the comparison with the old set follow the numbers as they are typed */
      function marks(){dup=dupes(set);stat={};if(!old)return;var c=compareSets(old,set);['changed','same','added'].forEach(function(k){c[k].forEach(function(n){stat[n]=k})});
        cmpBox.textContent='เทียบกับชุดเดิม: เปลี่ยน '+c.changed.length+' · เหมือนเดิม '+c.same.length+' · ใหม่ '+c.added.length+' · หายไป '+c.missing.length;return c}
      function missing(list){var o={};sheetsOf(old).forEach(function(s){o[s.sheetNo]=s});var box=el('div',{class:'qds-miss',role:'group','aria-label':'แผ่นที่ไม่มีในไฟล์ใหม่'},el('b',null,'ไม่มีในไฟล์ใหม่ '+list.length+' แผ่น · ยกเลิกแผ่นไหนบ้าง'),el('div',{class:'qds-mu'},'แผ่นที่ไม่ติ๊กยังใช้ฉบับเดิมต่อ'));
        if(list.length>1){var all=el('button',{type:'button',class:'qds-btn',style:'margin:6px 0'},'ติ๊กทั้งหมด');all.addEventListener('click',function(){list.forEach(function(n){cancelOld[n]=1});draw()});box.appendChild(all)}
        var w=el('div');list.forEach(function(n){var k=el('input',{type:'checkbox','aria-label':'ยกเลิก '+n});k.checked=!!cancelOld[n];k.addEventListener('change',function(){if(k.checked)cancelOld[n]=1;else delete cancelOld[n]});w.appendChild(el('label',null,k,label(o[n])))});box.appendChild(w);return box}
      function draw(){var top=M.body.scrollTop,cmp=marks();M.body.textContent='';var list=set.sheets,fl=list.filter(warn),ok=list.filter(function(s){return !warn(s)&&!s.notSheet&&!s.gone}),off=list.filter(function(s){return s.notSheet}),gone=list.filter(function(s){return s.gone&&!s.notSheet});
        if(cmp&&cmp.missing.length)M.body.appendChild(missing(cmp.missing));
        if(fl.length){M.body.appendChild(el('div',{class:'qds-g',style:'color:#B54708'},'ต้องตรวจ ('+fl.length+')'));var g=el('div',{class:'qds-grid'});fl.forEach(function(s){g.appendChild(card(s))});M.body.appendChild(g)}
        DISC.forEach(function(d){var inD=ok.filter(function(s){return s.discipline===d});if(!inD.length)return;
          var floors={};inD.forEach(function(s){(floors[s.floor]=floors[s.floor]||[]).push(s)});
          Object.keys(floors).sort(function(a,b){return floorRank(a)-floorRank(b)}).forEach(function(f){
            var sec=el('section',null,el('div',{class:'qds-g'},d+' › '+floorLabel(f)+' ('+floors[f].length+')'));M.body.appendChild(sec);dropTo(sec,d,f);var g=el('div',{class:'qds-grid'});
            floors[f].sort(function(a,b){return a.sheetNo<b.sheetNo?-1:1}).forEach(function(s){g.appendChild(card(s))});sec.appendChild(g)})});
        if(off.length){M.body.appendChild(el('div',{class:'qds-g qds-mu'},'ไม่ใช่แผ่นแบบ ('+off.length+')'));var g2=el('div',{class:'qds-grid'});off.forEach(function(s){g2.appendChild(card(s))});M.body.appendChild(g2)}
        if(gone.length){M.body.appendChild(el('div',{class:'qds-g qds-mu'},'ยกเลิกแล้ว ('+gone.length+')'));var g4=el('div',{class:'qds-grid'});gone.forEach(function(s){g4.appendChild(card(s))});M.body.appendChild(g4)}
        M.body.scrollTop=top;count()}
      var cnt=el('span',{class:'qds-mu'}),mvD=discSel(''),mvF=floorSel(''),mv=el('button',{type:'button',class:'qds-btn'},'ย้ายที่เลือก'),mn=el('button',{type:'button',class:'qds-btn'},'ไม่ใช่แผ่นแบบ'),mg=el('button',{type:'button',class:'qds-btn'},'ที่เลือกถูกแล้ว');
      mvD.insertBefore(el('option',{value:''},'หมวด…'),mvD.firstChild);mvD.value='';mvF.firstChild.textContent='ชั้น…';
      var tools=el('div',{class:'qds-tools',role:'group','aria-label':'จัดการหน้าที่เลือก'},cnt,mvD,mvF,mv,mg,mn);   /* only while something is ticked */
      function picked(){return set.sheets.filter(function(s){return sel[s.id]})}
      function count(){var n=picked().length;cnt.textContent=n?'เลือก '+n+' หน้า':'';tools.hidden=!n}
      mv.addEventListener('click',function(){picked().forEach(function(s){moveTo(s,mvD.value,mvF.value||null)});sel={};draw()});
      mg.addEventListener('click',function(){picked().forEach(function(s){if(s.sheetNo)s.checked=true});sel={};draw()});
      mn.addEventListener('click',function(){picked().forEach(function(s){s.notSheet=true});sel={};draw()});
      var rulesB=el('button',{type:'button',class:'qds-btn'},'กติการหัสแบบ');rulesB.addEventListener('click',function(){editRules(function(r){set.rules=r;set.sheets.forEach(function(s){if(!s.disciplineSet&&s.sheetNo)s.discipline=discipline(s.sheetNo,s.name,r)});draw()})});
      var cancel=el('button',{type:'button',class:'qds-btn'},'ยกเลิก'),ok=el('button',{type:'button',class:'qds-btn pri'},'ยืนยันทั้งชุด');
      cancel.addEventListener('click',function(){M.close();resolve(null)});
      ok.addEventListener('click',function(){var miss=sheetsOf(set).filter(function(s){return !s.sheetNo}),dn=Object.keys(dupes(set));
        if(miss.length&&!root.confirm('ยังมี '+miss.length+' หน้าที่ไม่มีเลขแบบ · ยืนยันต่อ (หน้าเหล่านี้จะใช้เลขหน้าแทน)?'))return;
        if(dn.length&&!root.confirm('มีเลขแบบซ้ำ: '+dn.slice(0,6).join(', ')+' · ยืนยันต่อ (เก็บทุกแผ่นไว้)?'))return;
        var out=old?mergeSets(old,set,cancelOld):set;
        out.sheets.forEach(function(s){s.confirmed=true;if(!s.notSheet&&!s.sheetNo)s.sheetNo='หน้า '+s.page;if(!s.notSheet&&!s.gone)s.checked=true;delete s.disciplineSet;delete s.floorSet});delete out.ocrFailed;
        ok.disabled=true;if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){/* best effort */});
        putSet(out).then(function(){mark(project,sheetsOf(out).length);state(project,{v:state(project).v,up:1});M.close();resolve(out)},function(e){ok.disabled=false;root.alert('บันทึกไม่สำเร็จ: '+(e&&e.name==='QuotaExceededError'?'พื้นที่ในเครื่องไม่พอ':(e&&e.message)||e))})});
      M.head.appendChild(rulesB);M.foot.appendChild(tools);M.foot.appendChild(el('span',{style:'flex:1'}));M.foot.appendChild(cancel);M.foot.appendChild(ok);
      draw()})}
  function editRules(done){var M=modal('กติการหัสแบบ','รหัสขึ้นต้นของเลขแบบ → หมวด (หนึ่งบรรทัดต่อหนึ่งกติกา เช่น A=สถาปัตย์) · ใช้กับเครื่องนี้',function(){M.close()});
    var ta=el('textarea',{rows:'14',style:'width:100%;font:inherit;border:1px solid #D0D5DD;border-radius:8px;padding:8px','aria-label':'กติการหัสแบบ'});ta.value=getRules().map(function(r){return r[0]+'='+r[1]}).join('\n');
    M.body.appendChild(ta);M.body.appendChild(el('div',{class:'qds-mu'},'หมวดที่ใช้ได้: '+DISC.join(' · ')));
    var c=el('button',{type:'button',class:'qds-btn'},'ยกเลิก'),s=el('button',{type:'button',class:'qds-btn pri'},'บันทึกกติกา');c.addEventListener('click',M.close);
    s.addEventListener('click',function(){var r=ta.value.split('\n').map(function(l){var m=/^\s*([A-Za-z]{1,3})\s*=\s*(.+?)\s*$/.exec(l);return m?[m[1].toUpperCase(),DISC.indexOf(m[2])>=0?m[2]:'อื่นๆ']:null}).filter(Boolean);
      if(!r.length)return;setRules(r);M.close();done(r)});M.foot.appendChild(c);M.foot.appendChild(s)}
  /* ---- shared sheet picker ----
   * opts: {project, work (category text or code), floor ('2','F','R'…), multi, title} → Promise<sheet[]|null> */
  function recentKey(p){return 'qc-drawset-recent:'+p}
  function pick(opts){opts=opts||{};var project=String(opts.project||'default');
    return fresh(project).then(function(set){if(!set||!sheetsOf(set).length)return null;
      return new Promise(function(resolve){var f={d:'',fl:'',k:'',q:''},chosen={},W=root.QCU&&root.QCU.WORK,codes=[].concat(opts.work||[]).map(function(w){return (W&&W.code(w))||String(w)}),wl=[].concat(opts.work||[]).slice(0,2).join(', ');
        var all=sheetsOf(set),recent=[];try{recent=JSON.parse(localStorage.getItem(recentKey(project))||'[]')}catch(e){/* none */}
        /* suggestions: sheets for this work on this floor first, then details of the work without a floor of their own */
        var fk=opts.floor?String(opts.floor):'',forWork=codes.length?all.filter(function(s){return codes.some(function(c){return (s.qcCats||[]).indexOf(c)>=0})}):fk?all:[];
        var sugg=(fk?forWork.filter(function(s){return s.floor===fk}).concat(forWork.filter(function(s){return !s.floor&&s.kind==='แบบขยาย'})):forWork).slice(0,6);
        var M=modal(opts.title||'เลือกแผ่นแบบ',all.length+' แผ่นในชุดแบบ'+(state(project).v?'':' · เก็บในเครื่องนี้'),function(){M.close();resolve(null)}),q=el('input',{type:'search',placeholder:'ค้นหาเลขหรือชื่อแผ่น เช่น S1-0','aria-label':'ค้นหาแผ่นแบบ'});
        q.addEventListener('input',function(){f.q=q.value.trim().toUpperCase();draw()});M.head.appendChild(el('div',{style:'width:100%'},q));
        function chips(key,vals,lab){var w=el('div',{class:'qds-chips',role:'group','aria-label':lab});[''].concat(vals).forEach(function(v){var b=el('button',{type:'button',class:'qds-chip'+(f[key]===v?' on':'')},v?(key==='fl'?floorLabel(v):v):'ทั้งหมด');
          b.addEventListener('click',function(){f[key]=v;draw()});w.appendChild(b)});return w}
        function uniq(a){return a.filter(function(v,i){return v&&a.indexOf(v)===i})}
        function row(s){var on=!!chosen[s.id],b=el('button',{type:'button',class:'qds-pick'+(on?' on':''),'aria-pressed':on?'true':'false'},el('img',{src:s.thumb||'',alt:''}),
            el('span',null,el('b',null,s.sheetNo||'ไม่มีเลข'),el('br'),s.name||'',el('br'),el('span',{class:'qds-mu'},s.discipline+' · '+floorLabel(s.floor)+' · '+s.kind+(s.rev?' · '+revLabel(s):'')),opts.info&&opts.info(s)?el('span',{class:'qds-tag'},el('br'),opts.info(s)):null));
          b.addEventListener('click',function(){if(!opts.multi){done([s]);return}if(chosen[s.id])delete chosen[s.id];else chosen[s.id]=1;draw()});return b}
        function done(list){try{var r=list.map(function(s){return s.id}).concat(recent.filter(function(id){return !list.some(function(s){return s.id===id})})).slice(0,8);localStorage.setItem(recentKey(project),JSON.stringify(r))}catch(e){/* full */}
          M.close();resolve(list)}
        function draw(){M.body.textContent='';
          M.body.appendChild(chips('d',uniq(all.map(function(s){return s.discipline})),'หมวด'));M.body.appendChild(chips('fl',uniq(all.map(function(s){return s.floor})).sort(function(a,b){return floorRank(a)-floorRank(b)}),'ชั้น'));M.body.appendChild(chips('k',uniq(all.map(function(s){return s.kind})),'ชนิด'));
          var filt=all.filter(function(s){return (!f.d||s.discipline===f.d)&&(!f.fl||s.floor===f.fl)&&(!f.k||s.kind===f.k)&&(!f.q||(s.sheetNo+' '+s.name).toUpperCase().indexOf(f.q)>=0)});
          if(sugg.length&&!f.q&&!f.d&&!f.fl&&!f.k){M.body.appendChild(el('div',{class:'qds-g'},'แนะนำสำหรับ '+[wl,fk?floorLabel(fk):''].filter(Boolean).join(' ')));var g=el('div',{class:'qds-grid'});sugg.forEach(function(s){g.appendChild(row(s))});M.body.appendChild(g)}
          var rec=recent.map(function(id){return all.filter(function(s){return s.id===id})[0]}).filter(Boolean);
          if(rec.length&&!f.q&&!f.d&&!f.fl&&!f.k){M.body.appendChild(el('div',{class:'qds-g'},'ล่าสุดที่เปิด'));var g3=el('div',{class:'qds-grid'});rec.slice(0,4).forEach(function(s){g3.appendChild(row(s))});M.body.appendChild(g3)}
          M.body.appendChild(el('div',{class:'qds-g'},'แผ่นทั้งหมด ('+filt.length+')'));var g2=el('div',{class:'qds-grid'});filt.sort(function(a,b){return a.sheetNo<b.sheetNo?-1:1}).forEach(function(s){g2.appendChild(row(s))});M.body.appendChild(g2);
          ok.textContent='เลือก ('+Object.keys(chosen).length+')';ok.disabled=!Object.keys(chosen).length}
        var cancel=el('button',{type:'button',class:'qds-btn'},'ยกเลิก'),ok=el('button',{type:'button',class:'qds-btn pri'},'เลือก');
        cancel.addEventListener('click',function(){M.close();resolve(null)});ok.addEventListener('click',function(){done(all.filter(function(s){return chosen[s.id]}))});
        M.foot.appendChild(el('span',{style:'flex:1'}));M.foot.appendChild(cancel);if(opts.multi)M.foot.appendChild(ok);
        draw();q.focus()})})}
  /* a PDF another device imported: fetched once, then kept here for work without a signal */
  function fetchFile(p,f){var D=net(p),lost=function(){throw new Error('แผ่นนี้ยังไม่ได้โหลดลงเครื่อง · ต้องมีสัญญาณครั้งแรกที่เปิด')};if(!D)return Promise.reject(new Error('แผ่นนี้ยังไม่ได้โหลดลงเครื่อง · ต้องมีสัญญาณครั้งแรกที่เปิด'));
    return D.getFile(f.asset).then(function(b){if(!b)lost();return getSet(p).then(function(set){((set&&set.files)||[]).forEach(function(x){if(x.id===f.id)x.blob=b});return set&&putSet(set)}).then(function(){return b},function(){return b /* no room to keep it: still shown */})},lost)}
  /* a sheet of the set as an image (for the plan pins of a report): JPEG, long side `long` px */
  function renderSheet(project,sheet,long){long=long||2400;return getSet(String(project||'default')).then(function(set){var f=(set&&set.files||[]).filter(function(x){return x.id===sheet.file})[0];
    if(!f||(!f.blob&&!f.asset))throw new Error('ไม่พบไฟล์แบบในเครื่องนี้ · นำเข้าแบบเต็มเล่มอีกครั้ง');
    return (f.blob?Promise.resolve(f.blob):fetchFile(String(project||'default'),f)).then(function(b){return openPdf(b,f.id)}).then(function(d){return d.getPage(sheet.page)}).then(function(pg){return renderLong(pg,long,'image/jpeg',0.85)})})}
  /* look at one sheet: rendered from the stored PDF, fit to the width; "ขนาดจริง" scrolls the full image; earlier editions too */
  function view(project,sheet){var url='',M=modal(label(sheet),sheet.discipline+' · '+floorLabel(sheet.floor)+' · หน้า '+sheet.page+' ของไฟล์',shut),img=el('img',{alt:label(sheet),style:'width:100%;background:#fff'}),turn=0;
    function shut(){turn++;if(url)URL.revokeObjectURL(url);url='';M.close()}
    function show(v){var t=++turn;M.body.textContent='';M.body.appendChild(el('div',{class:'qds-mu'},'กำลังเปิดแบบ…'));
      renderSheet(project,v,2600).then(function(b){if(t!==turn)return;if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(b);M.body.textContent='';img.src=url;M.body.appendChild(img)},function(e){if(t===turn)M.body.textContent=(e&&e.message)||'เปิดแบบไม่ได้'})}
    if((sheet.prev||[]).length){var vs=[sheet].concat(sheet.prev),se=el('select',{'aria-label':'ฉบับของแบบ',style:'width:auto'});vs.forEach(function(v,i){se.appendChild(el('option',{value:String(i)},i?'ฉบับก่อน'+(v.rev?' '+v.rev:i>1?' (ถอยไป '+i+')':'')+(v.revDate?' · '+v.revDate:''):'ฉบับปัจจุบัน'+(v.rev?' '+v.rev:'')))});
      var old=el('span',{class:'qds-tag',role:'status'});se.addEventListener('change',function(){old.textContent=+se.value?'ฉบับเก่า ห้ามใช้ก่อสร้าง':'';show(vs[+se.value])});M.head.appendChild(se);M.head.appendChild(old)}
    show(sheet);
    var z=el('button',{type:'button',class:'qds-btn'},'ขนาดจริง'),c=el('button',{type:'button',class:'qds-btn pri'},'ปิด');
    z.addEventListener('click',function(){var full=img.style.width!=='100%';img.style.width=full?'100%':'auto';img.style.maxWidth=full?'':'none';z.textContent=full?'ขนาดจริง':'พอดีจอ'});
    c.addEventListener('click',shut);M.foot.appendChild(el('span',{style:'flex:1'}));M.foot.appendChild(z);M.foot.appendChild(c)}
  root.QCDrawset=Object.assign({view:view,classifyPdf:classifyPdf,importFlow:importFlow,share:share,take:take,review:function(p){return fresh(p).then(function(s){return s?review(p,s):null})},pick:pick,
    renderSheet:renderSheet,getSet:getSet,putSet:putSet,projectKey:projectKey,label:label,revLabel:revLabel,rules:getRules,setRules:setRules},CORE);
})(typeof window!=='undefined'?window:globalThis);
