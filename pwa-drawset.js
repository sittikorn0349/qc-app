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
 *      or of the bottom-right corner when nothing is learned yet; only that small crop is rendered.
 *   3. name / floor / kind / discipline / QC work categories come from the sheet name and the rules table.
 * Storage: this device (IndexedDB "qc-drawset", one set per project: the source PDFs + the confirmed register).
 * A server register (migration 033, draft) can replace it later; sheets used in a report are uploaded as images
 * through the app's own image pipeline, so they reach every device that opens that report. */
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
  /* floor key: '1','2'… · 'F' foundation · 'R' roof · '' unknown */
  /* Thai vowel/tone marks are dropped first: PDF text often puts them out of order ("ชัน 1้") */
  function floorOf(name){var s=String(name||''),b=s.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g,'');var m=/ชน(?:ท)?\s*(\d{1,2})/.exec(b)||/(\d{1,2})\s*(?:ST|ND|RD|TH)?\s*FL(?:OOR)?\b/i.exec(s)||/\bFL(?:OOR)?\.?\s*(\d{1,2})\b/i.exec(s);
    if(m)return String(+m[1]);if(/ฐานราก|ฐานราก|FOUNDATION|FOOTING|เสาเข็ม/i.test(s)||/ฐานราก|ฐานรก/.test(b))return 'F';if(/หลังคา|ROOF/i.test(s)||/หลงคา/.test(b))return 'R';return ''}
  function floorLabel(k){return k==='F'?'ฐานราก':k==='R'?'หลังคา':k?'ชั้น '+k:'ไม่ระบุชั้น'}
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
  function bestName(items,at){var pool=items.filter(function(it){return NAME_RE.test(it.s)&&/[ก-๙A-Za-z]{3}/.test(it.s)&&it.s.trim().length<=80&&!findNos(it.s).length});
    if(!pool.length)return '';
    pool.forEach(function(it){var sc=it.h*100;if(at){var d=Math.hypot(it.x-at.x,(it.y-at.y)*1.2);sc+=d<0.25?6*(1-d/0.25):-2}if(/^แบบ(สถาปัตย์|โครงสร้าง)\s*หน้า/.test(it.s))sc-=10;it._n=sc});
    pool.sort(function(a,b){return b._n-a._n});return pool[0].s.replace(/\s+/g,' ').trim()}
  /* a whole page (text runs) → classification; notSheet for covers / index pages */
  function classifyItems(items,learned,rules){
    var all=items.map(function(i){return i.s}).join(' '),b=bestNo(items,learned,rules);
    var nearL=b&&learned&&Math.hypot(b.x-learned.x,b.y-learned.y)<0.08,cover=!b?COVER_RE.test(all):!nearL&&((b.distinct>=6&&b.score<4)||(b.distinct>=3&&COVER_RE.test(all)));
    if(cover)return {sheetNo:'',name:'',notSheet:true,confidence:0.9,source:'text'};
    if(!b)return null;
    var name=bestName(items,b),disc=discipline(b.no,name,rules),fl=floorOf(name);
    var conf=Math.max(0.2,Math.min(0.99,0.35+b.score/10));
    return {sheetNo:b.no,name:name,discipline:disc,floor:fl,kind:kindOf(name),qcCats:qcCatsOf(name,disc),confidence:Math.round(conf*100)/100,source:'text',at:{x:b.x,y:b.y},notSheet:false}}
  /* learned title-block spot = median of confident pages' number positions */
  function learn(spots){if(spots.length<2)return null;var xs=spots.map(function(s){return s.x}).sort(),ys=spots.map(function(s){return s.y}).sort(),k=Math.floor(spots.length/2);
    return {x:xs[k],y:ys[k]}}
  /* OCR text of a crop → drawing number (fixes common OCR slips: O→0 after the dash, spaces, long dashes) */
  function noFromOcr(text,rules){var s=String(text||'').toUpperCase().replace(/[–—_]/g,'-').replace(/\s*-\s*/g,'-').replace(/\s+/g,' ');
    s=s.replace(/-([O0-9]{1,3})/g,function(m,g){return '-'+g.replace(/O/g,'0')}).replace(/([A-Z])O-/g,'$10-');
    var f=findNos(s,rules);return f.length?f[f.length-1].no:''}
  var CORE={DEFAULT_RULES:DEFAULT_RULES,DISC:DISC,findNos:findNos,discipline:discipline,floorOf:floorOf,floorLabel:floorLabel,kindOf:kindOf,qcCatsOf:qcCatsOf,
    bestNo:bestNo,bestName:bestName,classifyItems:classifyItems,learn:learn,noFromOcr:noFromOcr};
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
  function blobURL(b){return new Promise(function(ok){var r=new FileReader();r.onload=function(){ok(r.result)};r.readAsDataURL(b)})}
  /* ---- OCR (tesseract.js, loaded only when a page has no usable text) ---- */
  var ocrP=null;
  function ocrWorker(){if(!ocrP)ocrP=loadScript('./libs/tesseract/tesseract.min.js',function(){return !!root.Tesseract}).then(function(){
      return root.Tesseract.createWorker('eng',1,{workerPath:'./libs/tesseract/worker.min.js',corePath:'./libs/tesseract/tesseract-core-lstm.wasm.js',langPath:'./libs/tesseract/lang',gzip:true,workerBlobURL:false})})
      .then(function(w){return w.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'}).then(function(){return w})})
      .catch(function(e){ocrP=null;throw e});
    return ocrP}
  function ocrNo(pg,learned,rules){
    var boxes=learned?[{x:Math.max(0,learned.x-0.05),y:Math.max(0,learned.y-0.03),w:0.14,h:0.07}]:[];
    /* no learned spot (or nothing there): small tiles along the bottom-right, where title blocks keep the number */
    [0.86,0.74,0.62].forEach(function(x){[0.9,0.8].forEach(function(y){boxes.push({x:x,y:y,w:0.14,h:0.1})})});
    var i=0;function next(){if(i>=boxes.length)return Promise.resolve('');var b=boxes[i++];
      return renderCrop(pg,b,200).then(function(c){return ocrWorker().then(function(w){return w.recognize(c)})}).then(function(r){var n=noFromOcr(r&&r.data&&r.data.text,rules);return n||next()})}
    return next()}
  /* ---- classify one or more PDF files ----
   * files: File[] · opts.onProgress(done,total,label) · opts.clipX: ignore text right of this fraction of the page (a
   * marked-up copy with a notes column) · out: {files:[{id,name,size,pages}], sheets:[…]} */
  function classifyPdf(files,opts){files=Array.isArray(files)?files:[files];opts=opts||{};var rules=opts.rules||getRules();
    var prog=opts.onProgress||function(){},out={files:[],sheets:[]},spots=[],learned=null,pending=[];
    var total=0,done=0,chain=Promise.resolve();
    files.forEach(function(f,fi){chain=chain.then(function(){var id='f'+Date.now().toString(36)+fi;
      return openPdf(f,id).then(function(d){total+=d.numPages;out.files.push({id:id,name:f.name||('ไฟล์ '+(fi+1)),size:f.size||0,pages:d.numPages,blob:f});
        var pc=Promise.resolve();
        for(var p=1;p<=d.numPages;p++)(function(p){pc=pc.then(function(){return d.getPage(p).then(function(pg){
          return pageItems(pg).then(function(items){if(opts.clipX)items=items.filter(function(it){return it.x<opts.clipX});var r=classifyItems(items,learned,rules);
            return renderLong(pg,260,'image/jpeg',0.7).then(blobURL).then(function(th){
              var s=Object.assign({id:id+'p'+p,file:id,page:p,thumb:th,confirmed:false,rev:''},r||{sheetNo:'',name:'',discipline:'อื่นๆ',floor:'',kind:'อื่นๆ',qcCats:[],confidence:0,source:'none',notSheet:false});
              if(r&&!r.notSheet&&r.confidence>=0.65){spots.push(r.at);learned=learn(spots)}
              if(!r)pending.push(s);delete s.at;out.sheets.push(s);done++;prog(done,total,'อ่านหน้า '+done+' / '+total);pg.cleanup()})})})})})(p);
        return pc})})});
    /* second pass: OCR the pages that had no number in their text, at the learned title-block spot */
    return chain.then(function(){if(!pending.length||opts.ocr===false)return;var k=0;var oc=Promise.resolve();
      pending.forEach(function(s){oc=oc.then(function(){var d=docs[s.file];return d.getPage(s.page).then(function(pg){return ocrNo(pg,learned,rules).then(function(no){
          k++;prog(k,pending.length,'อ่านเลขแบบจากภาพ (OCR) '+k+' / '+pending.length);
          if(no){s.sheetNo=no;s.discipline=discipline(no,'',rules);s.qcCats=qcCatsOf('',s.discipline);s.source='ocr';s.confidence=0.55}})}).catch(function(){k++})})});
      return oc}).then(function(){return out})}
  /* a marker so pages can show "from the drawing set" without loading this module */
  function mark(p,n){try{if(n)localStorage.setItem('qc-drawset-has:'+p,String(n));else localStorage.removeItem('qc-drawset-has:'+p)}catch(e){/* full */}}
  /* ---- set helpers ---- */
  function sheetsOf(set){return ((set&&set.sheets)||[]).filter(function(s){return !s.notSheet})}
  function flagged(s){return !s.notSheet&&(!s.sheetNo||s.confidence<0.7||!s.name)}
  function label(s){return (s.sheetNo||'ไม่มีเลข')+(s.name?' · '+s.name:'')}
  function css(){if(doc.getElementById('qds-css'))return;doc.head.appendChild(el('style',{id:'qds-css'},
    '.qds-back{position:fixed;inset:0;background:rgba(16,24,40,.55);z-index:9000;display:flex;align-items:stretch;justify-content:center}'+
    '.qds{background:#fff;width:min(1180px,100%);display:flex;flex-direction:column;font:15px/1.5 system-ui,"Sarabun",sans-serif;color:#101828}'+
    '.qds h2{font-size:18px;margin:0}.qds-head{display:flex;gap:8px;align-items:center;padding:12px 16px;border-bottom:1px solid #EAECF0;flex-wrap:wrap}'+
    '.qds-body{flex:1;overflow:auto;padding:12px 16px}.qds-foot{display:flex;gap:8px;padding:12px 16px;border-top:1px solid #EAECF0;flex-wrap:wrap;align-items:center}'+
    '.qds-btn{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #D0D5DD;background:#fff;font:inherit;cursor:pointer}.qds-btn.pri{background:#2F5D9A;color:#fff;border-color:#2F5D9A}'+
    '.qds-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}.qds-card{border:1px solid #EAECF0;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px}'+
    '.qds-card.flag{border-color:#FDB022;background:#FFFAEB}.qds-card.off{opacity:.55}.qds-card img{width:100%;height:150px;object-fit:contain;background:#F9FAFB;border-radius:6px}'+
    '.qds-card input,.qds-card select,.qds select,.qds input[type=search]{font:inherit;min-height:40px;border:1px solid #D0D5DD;border-radius:8px;padding:0 8px;width:100%;box-sizing:border-box}'+
    '.qds-row{display:flex;gap:6px}.qds-row>*{flex:1}.qds-g{margin:14px 0 6px;font-weight:700}.qds-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0}'+
    '.qds-chip{white-space:nowrap;min-height:36px;padding:0 12px;border-radius:18px;border:1px solid #D0D5DD;background:#fff;font:inherit;cursor:pointer}.qds-chip.on{background:#2F5D9A;color:#fff;border-color:#2F5D9A}'+
    '.qds-tag{font-size:13px;color:#B54708}.qds-mu{color:#667085;font-size:13px}.qds-pick{display:flex;gap:10px;align-items:center;border:1px solid #EAECF0;border-radius:10px;padding:6px;cursor:pointer;background:#fff;text-align:left;font:inherit;width:100%}'+
    '.qds-pick img{width:84px;height:60px;object-fit:contain;background:#F9FAFB;border-radius:6px}.qds-pick.on{border-color:#2F5D9A;box-shadow:0 0 0 2px #2F5D9A inset}'+
    '.qds-bar{height:8px;background:#EAECF0;border-radius:4px;overflow:hidden}.qds-bar i{display:block;height:100%;background:#2F5D9A;width:0}'))}
  function modal(title,sub){css();var back=el('div',{class:'qds-back',role:'dialog','aria-modal':'true','aria-label':title}),
    box=el('div',{class:'qds'}),head=el('div',{class:'qds-head'},el('div',{style:'flex:1;min-width:200px'},el('h2',null,title),sub?el('div',{class:'qds-mu'},sub):null)),
    body=el('div',{class:'qds-body'}),foot=el('div',{class:'qds-foot'});box.appendChild(head);box.appendChild(body);box.appendChild(foot);back.appendChild(box);doc.body.appendChild(back);
    return {back:back,head:head,body:body,foot:foot,close:function(){back.remove()}}}
  /* ---- import flow: choose files → read → review ---- */
  function importFlow(project,opts){opts=opts||{};project=String(project||'default');
    return new Promise(function(resolve){
      var M=modal('นำเข้าแบบเต็มเล่ม','เลือกไฟล์ PDF แบบทั้งชุด (หลายไฟล์ได้) · ระบบอ่านเลขแบบจากกรอบชื่อแบบและคัดแยกตามหมวดให้');
      var inp=el('input',{type:'file',accept:'application/pdf,.pdf',multiple:'multiple','aria-label':'ไฟล์แบบ PDF'}),bar=el('div',{class:'qds-bar'},el('i')),st=el('div',{class:'qds-mu'},'');
      M.body.appendChild(el('div',{style:'display:flex;flex-direction:column;gap:12px;max-width:560px'},inp,bar,st,
        el('div',{class:'qds-mu'},'ไฟล์อยู่ในเครื่องนี้ ไม่ถูกส่งไปที่อื่นระหว่างอ่าน · หน้าที่ไม่มีข้อความในไฟล์จะอ่านด้วย OCR (ครั้งแรกโหลดตัวอ่านประมาณ 8 MB)')));
      var cancel=el('button',{type:'button',class:'qds-btn'},'ยกเลิก');cancel.addEventListener('click',function(){M.close();resolve(null)});M.foot.appendChild(cancel);
      inp.addEventListener('change',function(){var fs=[].slice.call(inp.files||[]);if(!fs.length)return;inp.disabled=true;
        classifyPdf(fs,{onProgress:function(d,t,l){bar.firstChild.style.width=Math.round(d/t*100)+'%';st.textContent=l}}).then(function(r){
          return getSet(project).then(function(old){var set={project:project,files:r.files,sheets:r.sheets,rules:getRules()};
            if(old&&old.sheets&&old.sheets.length)set.compare=compareSets(old,set);
            M.close();resolve(review(project,set,{fresh:true}))})}).catch(function(e){st.textContent='อ่านไฟล์ไม่สำเร็จ: '+((e&&e.message)||e)+' · ไฟล์อาจมีรหัสผ่าน ลองบันทึกเป็น PDF ใหม่';inp.disabled=false})})})}
  /* a new full set against the confirmed one: same drawing number → changed / same; new; missing */
  function compareSets(old,cur){var o={},c={},res={changed:[],same:[],added:[],missing:[]};
    sheetsOf(old).forEach(function(s){if(s.sheetNo)o[s.sheetNo]=s});sheetsOf(cur).forEach(function(s){if(s.sheetNo)c[s.sheetNo]=s});
    Object.keys(c).forEach(function(k){if(!o[k])res.added.push(k);else if(o[k].thumb!==c[k].thumb)res.changed.push(k);else res.same.push(k)});
    Object.keys(o).forEach(function(k){if(!c[k])res.missing.push(k)});return res}
  /* ---- review: grouped discipline › floor, unsure on top, edit inline, move many, confirm ---- */
  function review(project,set,opts){opts=opts||{};
    return new Promise(function(resolve){var sel={};
      var M=modal('ตรวจการคัดแยก',(set.files||[]).map(function(f){return f.name+' ('+f.pages+' หน้า)'}).join(' · '));
      var cmp=set.compare;if(cmp)M.head.appendChild(el('div',{class:'qds-mu',style:'width:100%'},'เทียบกับชุดเดิม: เปลี่ยน '+cmp.changed.length+' · เหมือนเดิม '+cmp.same.length+' · ใหม่ '+cmp.added.length+' · หายไป '+cmp.missing.length+(cmp.missing.length?' ('+cmp.missing.slice(0,6).join(', ')+(cmp.missing.length>6?'…':'')+')':'')));
      function discSel(v){var s=el('select',{'aria-label':'หมวดแบบ'});DISC.forEach(function(d){var o=el('option',{value:d},d);if(d===v)o.selected=true;s.appendChild(o)});return s}
      function floorSel(v){var s=el('select',{'aria-label':'ชั้น'}),ks=['','F','1','2','3','4','5','6','7','8','9','10','R'];if(v&&ks.indexOf(v)<0)ks.push(v);ks.forEach(function(k){var o=el('option',{value:k},floorLabel(k));if(k===v)o.selected=true;s.appendChild(o)});return s}
      function card(s){var c=el('div',{class:'qds-card'+(flagged(s)?' flag':'')+(s.notSheet?' off':'')});
        var ck=el('input',{type:'checkbox','aria-label':'เลือกหน้า '+s.page});ck.checked=!!sel[s.id];ck.addEventListener('change',function(){if(ck.checked)sel[s.id]=1;else delete sel[s.id];count()});
        var no=el('input',{type:'text',value:s.sheetNo||'',placeholder:'เลขแบบ','aria-label':'เลขแบบ'}),nm=el('input',{type:'text',value:s.name||'',placeholder:'ชื่อแผ่น','aria-label':'ชื่อแผ่น'});
        var ds=discSel(s.discipline),fl=floorSel(s.floor),ns=el('label',{class:'qds-mu',style:'display:flex;gap:6px;align-items:center'},el('input',{type:'checkbox'}),'ไม่ใช่แผ่นแบบ');ns.firstChild.checked=!!s.notSheet;
        no.addEventListener('change',function(){s.sheetNo=no.value.trim().toUpperCase();if(!s.disciplineSet){s.discipline=discipline(s.sheetNo,s.name,set.rules);ds.value=s.discipline}s.confidence=1;s.source=s.source||'person'});
        nm.addEventListener('change',function(){s.name=nm.value.trim();s.kind=kindOf(s.name);if(!s.floorSet){s.floor=floorOf(s.name);fl.value=s.floor}s.qcCats=qcCatsOf(s.name,s.discipline)});
        ds.addEventListener('change',function(){s.discipline=ds.value;s.disciplineSet=true});fl.addEventListener('change',function(){s.floor=fl.value;s.floorSet=true});
        ns.firstChild.addEventListener('change',function(){s.notSheet=ns.firstChild.checked;draw()});
        c.appendChild(el('div',{style:'display:flex;justify-content:space-between;align-items:center'},el('label',{style:'display:flex;gap:6px;align-items:center'},ck,'หน้า '+s.page),
          flagged(s)?el('span',{class:'qds-tag'},!s.sheetNo?'อ่านเลขไม่ได้':s.source==='ocr'?'อ่านจากภาพ ตรวจอีกครั้ง':'ไม่แน่ใจ'):el('span',{class:'qds-mu'},s.source==='ocr'?'OCR':'')));
        c.appendChild(el('img',{src:s.thumb||'',alt:label(s)}));c.appendChild(no);c.appendChild(nm);c.appendChild(el('div',{class:'qds-row'},ds,fl));c.appendChild(ns);return c}
      function draw(){M.body.textContent='';var list=set.sheets,fl=list.filter(flagged),ok=list.filter(function(s){return !flagged(s)&&!s.notSheet}),off=list.filter(function(s){return s.notSheet});
        if(fl.length){M.body.appendChild(el('div',{class:'qds-g',style:'color:#B54708'},'ต้องตรวจ ('+fl.length+')'));var g=el('div',{class:'qds-grid'});fl.forEach(function(s){g.appendChild(card(s))});M.body.appendChild(g)}
        DISC.forEach(function(d){var inD=ok.filter(function(s){return s.discipline===d});if(!inD.length)return;
          var floors={};inD.forEach(function(s){(floors[s.floor]=floors[s.floor]||[]).push(s)});
          Object.keys(floors).sort(function(a,b){var r=function(k){return k==='F'?-1:k==='R'?99:k===''?100:+k};return r(a)-r(b)}).forEach(function(f){
            M.body.appendChild(el('div',{class:'qds-g'},d+' › '+floorLabel(f)+' ('+floors[f].length+')'));var g=el('div',{class:'qds-grid'});
            floors[f].sort(function(a,b){return a.sheetNo<b.sheetNo?-1:1}).forEach(function(s){g.appendChild(card(s))});M.body.appendChild(g)})});
        if(off.length){M.body.appendChild(el('div',{class:'qds-g qds-mu'},'ไม่ใช่แผ่นแบบ ('+off.length+')'));var g2=el('div',{class:'qds-grid'});off.forEach(function(s){g2.appendChild(card(s))});M.body.appendChild(g2)}
        count()}
      var cnt=el('span',{class:'qds-mu'}),mvD=discSel(''),mvF=floorSel(''),mv=el('button',{type:'button',class:'qds-btn'},'ย้ายที่เลือก'),mn=el('button',{type:'button',class:'qds-btn'},'ไม่ใช่แผ่นแบบ');
      mvD.insertBefore(el('option',{value:''},'หมวด…'),mvD.firstChild);mvD.value='';mvF.firstChild.textContent='ชั้น…';
      function picked(){return set.sheets.filter(function(s){return sel[s.id]})}
      function count(){var n=picked().length;cnt.textContent=n?'เลือก '+n+' หน้า':'';mv.disabled=!n;mn.disabled=!n}
      mv.addEventListener('click',function(){picked().forEach(function(s){if(mvD.value){s.discipline=mvD.value;s.disciplineSet=true}if(mvF.value!==''){s.floor=mvF.value;s.floorSet=true}});sel={};draw()});
      mn.addEventListener('click',function(){picked().forEach(function(s){s.notSheet=true});sel={};draw()});
      var rulesB=el('button',{type:'button',class:'qds-btn'},'กติการหัสแบบ');rulesB.addEventListener('click',function(){editRules(function(r){set.rules=r;set.sheets.forEach(function(s){if(!s.disciplineSet&&s.sheetNo)s.discipline=discipline(s.sheetNo,s.name,r)});draw()})});
      var cancel=el('button',{type:'button',class:'qds-btn'},'ยกเลิก'),ok=el('button',{type:'button',class:'qds-btn pri'},'ยืนยันทั้งชุด');
      cancel.addEventListener('click',function(){M.close();resolve(null)});
      ok.addEventListener('click',function(){var miss=set.sheets.filter(function(s){return !s.notSheet&&!s.sheetNo});
        if(miss.length&&!root.confirm('ยังมี '+miss.length+' หน้าที่ไม่มีเลขแบบ · ยืนยันต่อ (หน้าเหล่านี้จะใช้เลขหน้าแทน)?'))return;
        set.sheets.forEach(function(s){s.confirmed=true;if(!s.notSheet&&!s.sheetNo)s.sheetNo='หน้า '+s.page;delete s.disciplineSet;delete s.floorSet});
        ok.disabled=true;putSet(set).then(function(){mark(project,sheetsOf(set).length);M.close();resolve(set)},function(e){ok.disabled=false;root.alert('บันทึกไม่สำเร็จ: '+((e&&e.message)||e))})});
      M.foot.appendChild(el('div',{style:'display:flex;gap:6px;flex-wrap:wrap;align-items:center;flex:1'},cnt,mvD,mvF,mv,mn,rulesB));M.foot.appendChild(cancel);M.foot.appendChild(ok);
      draw()})}
  function editRules(done){var M=modal('กติการหัสแบบ','รหัสขึ้นต้นของเลขแบบ → หมวด (หนึ่งบรรทัดต่อหนึ่งกติกา เช่น A=สถาปัตย์) · ใช้กับเครื่องนี้');
    var ta=el('textarea',{rows:'14',style:'width:100%;font:inherit;border:1px solid #D0D5DD;border-radius:8px;padding:8px','aria-label':'กติการหัสแบบ'});ta.value=getRules().map(function(r){return r[0]+'='+r[1]}).join('\n');
    M.body.appendChild(ta);M.body.appendChild(el('div',{class:'qds-mu'},'หมวดที่ใช้ได้: '+DISC.join(' · ')));
    var c=el('button',{type:'button',class:'qds-btn'},'ยกเลิก'),s=el('button',{type:'button',class:'qds-btn pri'},'บันทึกกติกา');c.addEventListener('click',M.close);
    s.addEventListener('click',function(){var r=ta.value.split('\n').map(function(l){var m=/^\s*([A-Za-z]{1,3})\s*=\s*(.+?)\s*$/.exec(l);return m?[m[1].toUpperCase(),DISC.indexOf(m[2])>=0?m[2]:'อื่นๆ']:null}).filter(Boolean);
      if(!r.length)return;setRules(r);M.close();done(r)});M.foot.appendChild(c);M.foot.appendChild(s)}
  /* ---- shared sheet picker ----
   * opts: {project, work (category text or code), floor ('2','F','R'…), multi, title} → Promise<sheet[]|null> */
  function recentKey(p){return 'qc-drawset-recent:'+p}
  function pick(opts){opts=opts||{};var project=String(opts.project||'default');
    return getSet(project).then(function(set){if(!set||!sheetsOf(set).length)return null;
      return new Promise(function(resolve){var f={d:'',fl:'',k:'',q:''},chosen={},W=root.QCU&&root.QCU.WORK,code=opts.work?(W&&W.code(opts.work))||String(opts.work):'';
        var all=sheetsOf(set),recent=[];try{recent=JSON.parse(localStorage.getItem(recentKey(project))||'[]')}catch(e){/* none */}
        var sugg=code?all.filter(function(s){return (s.qcCats||[]).indexOf(code)>=0&&(!opts.floor||s.floor===String(opts.floor)||s.kind==='แบบขยาย')}).slice(0,6):[];
        var M=modal(opts.title||'เลือกแผ่นแบบ',all.length+' แผ่นในชุดแบบ'),q=el('input',{type:'search',placeholder:'ค้นหาเลขหรือชื่อแผ่น เช่น S1-0','aria-label':'ค้นหาแผ่นแบบ'});
        q.addEventListener('input',function(){f.q=q.value.trim().toUpperCase();draw()});M.head.appendChild(el('div',{style:'width:100%'},q));
        function chips(key,vals,lab){var w=el('div',{class:'qds-chips',role:'group','aria-label':lab});[''].concat(vals).forEach(function(v){var b=el('button',{type:'button',class:'qds-chip'+(f[key]===v?' on':'')},v?(key==='fl'?floorLabel(v):v):'ทั้งหมด');
          b.addEventListener('click',function(){f[key]=v;draw()});w.appendChild(b)});return w}
        function uniq(a){return a.filter(function(v,i){return v&&a.indexOf(v)===i})}
        function row(s){var on=!!chosen[s.id],b=el('button',{type:'button',class:'qds-pick'+(on?' on':''),'aria-pressed':on?'true':'false'},el('img',{src:s.thumb||'',alt:''}),
            el('span',null,el('b',null,s.sheetNo||'ไม่มีเลข'),el('br'),s.name||'',el('br'),el('span',{class:'qds-mu'},s.discipline+' · '+floorLabel(s.floor)+' · '+s.kind)));
          b.addEventListener('click',function(){if(!opts.multi){done([s]);return}if(chosen[s.id])delete chosen[s.id];else chosen[s.id]=1;draw()});return b}
        function done(list){try{var r=list.map(function(s){return s.id}).concat(recent.filter(function(id){return !list.some(function(s){return s.id===id})})).slice(0,8);localStorage.setItem(recentKey(project),JSON.stringify(r))}catch(e){/* full */}
          M.close();resolve(list)}
        function draw(){M.body.textContent='';
          M.body.appendChild(chips('d',uniq(all.map(function(s){return s.discipline})),'หมวด'));M.body.appendChild(chips('fl',uniq(all.map(function(s){return s.floor})),'ชั้น'));M.body.appendChild(chips('k',uniq(all.map(function(s){return s.kind})),'ชนิด'));
          var filt=all.filter(function(s){return (!f.d||s.discipline===f.d)&&(!f.fl||s.floor===f.fl)&&(!f.k||s.kind===f.k)&&(!f.q||(s.sheetNo+' '+s.name).toUpperCase().indexOf(f.q)>=0)});
          if(sugg.length&&!f.q&&!f.d&&!f.fl&&!f.k){M.body.appendChild(el('div',{class:'qds-g'},'แนะนำสำหรับ '+(opts.work||'')+(opts.floor?' '+floorLabel(String(opts.floor)):'')));var g=el('div',{class:'qds-grid'});sugg.forEach(function(s){g.appendChild(row(s))});M.body.appendChild(g)}
          var rec=recent.map(function(id){return all.filter(function(s){return s.id===id})[0]}).filter(Boolean);
          if(rec.length&&!f.q&&!f.d&&!f.fl&&!f.k){M.body.appendChild(el('div',{class:'qds-g'},'ล่าสุดที่เปิด'));var g3=el('div',{class:'qds-grid'});rec.slice(0,4).forEach(function(s){g3.appendChild(row(s))});M.body.appendChild(g3)}
          M.body.appendChild(el('div',{class:'qds-g'},'แผ่นทั้งหมด ('+filt.length+')'));var g2=el('div',{class:'qds-grid'});filt.sort(function(a,b){return a.sheetNo<b.sheetNo?-1:1}).forEach(function(s){g2.appendChild(row(s))});M.body.appendChild(g2);
          ok.textContent='เลือก ('+Object.keys(chosen).length+')';ok.disabled=!Object.keys(chosen).length}
        var cancel=el('button',{type:'button',class:'qds-btn'},'ยกเลิก'),ok=el('button',{type:'button',class:'qds-btn pri'},'เลือก');
        cancel.addEventListener('click',function(){M.close();resolve(null)});ok.addEventListener('click',function(){done(all.filter(function(s){return chosen[s.id]}))});
        M.foot.appendChild(el('span',{style:'flex:1'}));M.foot.appendChild(cancel);if(opts.multi)M.foot.appendChild(ok);
        draw();q.focus()})})}
  /* a sheet of the set as an image (for the plan pins of a report): JPEG, long side `long` px */
  function renderSheet(project,sheet,long){return getSet(String(project||'default')).then(function(set){var f=(set&&set.files||[]).filter(function(x){return x.id===sheet.file})[0];
    if(!f)throw new Error('ไม่พบไฟล์แบบในเครื่องนี้ · นำเข้าแบบเต็มเล่มอีกครั้ง');
    return openPdf(f.blob,f.id).then(function(d){return d.getPage(sheet.page)}).then(function(pg){return renderLong(pg,long||2400,'image/jpeg',0.85)})})}
  /* look at one sheet: rendered from the stored PDF, fit to the width; "ขนาดจริง" scrolls the full image */
  function view(project,sheet){var M=modal(label(sheet),sheet.discipline+' · '+floorLabel(sheet.floor)+' · หน้า '+sheet.page+' ของไฟล์'),img=el('img',{alt:label(sheet),style:'width:100%;background:#fff'});
    M.body.appendChild(el('div',{class:'qds-mu'},'กำลังเปิดแบบ…'));
    renderSheet(project,sheet,2600).then(function(b){M.body.textContent='';img.src=URL.createObjectURL(b);M.body.appendChild(img)},function(e){M.body.textContent=(e&&e.message)||'เปิดแบบไม่ได้'});
    var z=el('button',{type:'button',class:'qds-btn'},'ขนาดจริง'),c=el('button',{type:'button',class:'qds-btn pri'},'ปิด');
    z.addEventListener('click',function(){var full=img.style.width!=='100%';img.style.width=full?'100%':'auto';img.style.maxWidth=full?'':'none';z.textContent=full?'ขนาดจริง':'พอดีจอ'});
    c.addEventListener('click',M.close);M.foot.appendChild(el('span',{style:'flex:1'}));M.foot.appendChild(z);M.foot.appendChild(c)}
  root.QCDrawset=Object.assign({view:view,classifyPdf:classifyPdf,importFlow:importFlow,review:function(p){return getSet(p).then(function(s){return s?review(p,s):null})},pick:pick,
    renderSheet:renderSheet,getSet:getSet,putSet:putSet,projectKey:projectKey,sheetsOf:sheetsOf,label:label,compareSets:compareSets,rules:getRules,setRules:setRules},CORE);
})(typeof window!=='undefined'?window:globalThis);
