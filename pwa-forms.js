/* Form engine: forms described as data (a list of widgets), saved on this device, exported to an A4 PDF: the built-in forms
   (daily report, pour permit, material receiving…) and the forms people build themselves. No screens here: the pages that
   pick, list, fill and build them are in pwa-ui2-forms.js. Public API: window.__qcForms, at the end of this file. */
(function(){
  'use strict';
  var U=window.QCU;  /* shared helpers: pwa-util.js */
  var $=U.$,el=U.el,ls=U.ls,lsSet=U.lsSet,clone=U.clone;
  /* ---------- helpers ---------- */
  var uid=QCU.uid,today=QCU.today,fmtDate=QCU.thDate;   /* shared helpers (pwa-util.js) */

  /* ---------- storage (IndexedDB, own database so the original form's data is untouched) ---------- */
  var dbP=null;
  function db(){
    if(dbP)return dbP;
    dbP=new Promise(function(res,rej){
      var r=indexedDB.open('qc-forms',1);
      r.onupgradeneeded=function(){var d=r.result;if(!d.objectStoreNames.contains('docs'))d.createObjectStore('docs',{keyPath:'id'});if(!d.objectStoreNames.contains('forms'))d.createObjectStore('forms',{keyPath:'id'})};
      r.onsuccess=function(){res(r.result)};r.onerror=function(){rej(r.error)};
    });
    return dbP;
  }
  function tx(store,mode,fn){return db().then(function(d){return new Promise(function(res,rej){var t=d.transaction(store,mode),s=t.objectStore(store),out=fn(s);t.oncomplete=function(){res(out&&out.result!==undefined?out.result:out)};t.onerror=function(){rej(t.error)}})})}
  function all(store){return tx(store,'readonly',function(s){return s.getAll()})}
  function put(store,v){return tx(store,'readwrite',function(s){s.put(v)})}
  function del(store,id){return tx(store,'readwrite',function(s){s.delete(id)})}

  /* ---------- widget catalogue (also the builder palette) ---------- */
  var WIDGETS={
    heading:{name:'หัวข้อ',desc:'ชื่อส่วนของเอกสาร',make:function(){return {label:'หัวข้อใหม่'}}},
    fields:{name:'ช่องข้อมูล',desc:'ชุดช่องกรอก เช่น โครงการ วันที่ ตำแหน่ง',make:function(){return {label:'ข้อมูลทั่วไป',fields:[{label:'โครงการ',type:'text',auto:'project'},{label:'เลขที่เอกสาร',type:'text',auto:'docno'},{label:'วันที่',type:'date',auto:'date'}]}}},
    text:{name:'ข้อความ',desc:'ช่องพิมพ์ยาว เช่น หมายเหตุ ปัญหา',make:function(){return {label:'หมายเหตุ',multiline:true}}},
    choice:{name:'ตัวเลือก',desc:'เลือกได้ 1 ข้อ เช่น ผลการพิจารณา',make:function(){return {label:'ผลการพิจารณา',options:['ผ่าน','ผ่านโดยมีเงื่อนไข','ไม่ผ่าน']}}},
    checklist:{name:'เช็กลิสต์',desc:'รายการตรวจ กดผล ผ่าน/ไม่ผ่าน ต่อข้อ',make:function(){return {label:'รายการตรวจ',items:['รายการที่ 1','รายการที่ 2'],options:['ผ่าน','ไม่ผ่าน','ไม่เกี่ยว'],note:true}}},
    table:{name:'ตาราง',desc:'กรอกเป็นแถว เช่น แรงงาน เครื่องจักร',make:function(){return {label:'ตาราง',columns:[{label:'รายการ',type:'text'},{label:'จำนวน',type:'number'}],rows:[]}}},
    photos:{name:'รูปถ่าย',desc:'แนบรูปพร้อมคำบรรยาย',make:function(){return {label:'รูปประกอบ',caption:true}}},
    signatures:{name:'ลงนาม',desc:'ช่องลงนามหลายฝ่าย',make:function(){return {label:'ลงนาม',roles:['ผู้ตรวจ','ผู้ควบคุมงาน']}}},
    note:{name:'ข้อความคงที่',desc:'คำอธิบายที่พิมพ์ลงเอกสาร',make:function(){return {label:'',text:'ข้อความอธิบาย'}}}
  };
  var AUTO={project:'โครงการ (ล่าสุด)',docno:'เลขที่รันอัตโนมัติ',date:'วันนี้',inspector:'ชื่อผู้กรอก'};

  /* ---------- built-in forms ---------- */
  function W(type,props){var w=Object.assign({id:'w'+(++W.n),type:type},props);return w}W.n=0;
  var HEAD=function(extra){return W('fields',{label:'ข้อมูลทั่วไป',fields:[{label:'โครงการ',type:'text',auto:'project'},{label:'เลขที่เอกสาร',type:'text',auto:'docno'},{label:'วันที่',type:'date',auto:'date'}].concat(extra||[])})};
  var BUILTINS=[
    {id:'daily',name:'รายงานประจำวัน',sub:'แรงงาน เครื่องจักร งานที่ทำ ปัญหา รูป',short:'DR',builtin:true,widgets:[
      HEAD([{label:'สภาพอากาศ เช้า',type:'select',options:['แดด','เมฆมาก','ฝนตกเล็กน้อย','ฝนตกหนัก']},{label:'สภาพอากาศ บ่าย',type:'select',options:['แดด','เมฆมาก','ฝนตกเล็กน้อย','ฝนตกหนัก']},{label:'ผู้รายงาน',type:'text',auto:'inspector'}]),
      W('table',{label:'แรงงาน',columns:[{label:'ประเภทช่าง',type:'text'},{label:'จำนวน (คน)',type:'number'},{label:'หมายเหตุ',type:'text'}],rows:[['ช่างไม้','',''],['ช่างเหล็ก','',''],['ช่างปูน','',''],['กรรมกร','','']]}),
      W('table',{label:'เครื่องจักร / อุปกรณ์',columns:[{label:'รายการ',type:'text'},{label:'จำนวน',type:'number'},{label:'ชั่วโมงใช้งาน',type:'number'}],rows:[]}),
      W('table',{label:'งานที่ทำวันนี้',columns:[{label:'ตำแหน่ง / โซน',type:'text'},{label:'รายละเอียดงาน',type:'text'},{label:'ความคืบหน้า (%)',type:'number'}],rows:[]}),
      W('text',{label:'ปัญหา / อุปสรรค',multiline:true}),
      W('text',{label:'แผนงานพรุ่งนี้',multiline:true}),
      W('photos',{label:'รูปประกอบ',caption:true}),
      W('signatures',{label:'ลงนาม',roles:['ผู้รายงาน','ผู้ควบคุมงาน']})]},
    {id:'pour',name:'ใบขออนุญาตเทคอนกรีต',sub:'ตรวจความพร้อมก่อนเท และอนุมัติ 3 ฝ่าย',short:'PP',builtin:true,widgets:[
      HEAD([{label:'ตำแหน่งที่เท',type:'text'},{label:'เวลาเริ่มเท',type:'text'},{label:'ปริมาณ (ลบ.ม.)',type:'number'},{label:'กำลังอัด (ksc)',type:'text'},{label:'ผู้ผลิตคอนกรีต',type:'text'},{label:'ค่ายุบตัวที่กำหนด (ซม.)',type:'text'}]),
      W('checklist',{label:'ตรวจความพร้อมก่อนเท',options:['พร้อม','ไม่พร้อม','ไม่เกี่ยว'],note:true,items:['เหล็กเสริมตรวจผ่านแล้ว (ระบุเลขใบตรวจในหมายเหตุ)','ระยะหุ้ม / ลูกปูนครบ','แบบหล่อแข็งแรง ได้แนวและระดับ ไม่รั่ว','ค้ำยันมั่นคง ตรวจแล้ว','ท่อและงานระบบที่ฝังติดตั้งและตรวจแล้ว','ทำความสะอาดแบบหล่อ ไม่มีเศษวัสดุหรือน้ำขัง','เครื่องจี้ ปั๊ม ไฟส่องสว่าง พร้อมและมีสำรอง','เตรียมแบบหล่อตัวอย่างและกรวยวัดค่ายุบตัว','สภาพอากาศเหมาะสม']}),
      W('photos',{label:'รูปความพร้อมก่อนเท',caption:true}),
      W('choice',{label:'ผลการพิจารณา',options:['อนุญาตให้เท','อนุญาตโดยมีเงื่อนไข','ไม่อนุญาต']}),
      W('text',{label:'เงื่อนไข / หมายเหตุ',multiline:true}),
      W('signatures',{label:'ลงนาม',roles:['ผู้รับเหมา (ผู้ขอ)','วิศวกรผู้ควบคุมงาน','ผู้แทนเจ้าของงาน']})]},
    {id:'material',name:'บันทึกตรวจรับวัสดุ',sub:'ตรวจวัสดุเข้าหน้างานตามสเปก',short:'MR',builtin:true,widgets:[
      HEAD([{label:'ชื่อวัสดุ',type:'text'},{label:'ผู้จำหน่าย',type:'text'},{label:'เลขที่ใบส่งของ',type:'text'},{label:'จำนวนที่ส่ง',type:'number'},{label:'หน่วย',type:'text'}]),
      W('checklist',{label:'ตรวจรับ',options:['ผ่าน','ไม่ผ่าน','ไม่เกี่ยว'],note:true,items:['ชนิด ขนาด ยี่ห้อ ตรงตามข้อกำหนดหรือที่อนุมัติ','จำนวนตรงกับใบส่งของ','มีใบรับรองหรือผลทดสอบจากผู้ผลิต','สภาพดี ไม่ชำรุด ไม่เป็นสนิม ไม่เปียกชื้น','กองเก็บถูกวิธี ยกพ้นพื้น มีผ้าคลุม']}),
      W('photos',{label:'รูปวัสดุ / ป้ายสินค้า / ใบส่งของ',caption:true}),
      W('choice',{label:'ผลการตรวจรับ',options:['รับ','รับบางส่วน','ไม่รับ / ส่งคืน']}),
      W('text',{label:'หมายเหตุ',multiline:true}),
      W('signatures',{label:'ลงนาม',roles:['ผู้ตรวจรับ','ผู้ส่งของ']})]},
    /* 8.3 template library: more ready-made field forms (copy any of them into the builder to adapt) */
    {id:'waterproof',name:'ตรวจงานกันซึม (ทดสอบขังน้ำ)',sub:'ก่อนปิดผิว: ขังน้ำ 24–48 ชม. ตรวจรอยรั่ว',short:'WP',builtin:true,group:'สถาปัตย์',widgets:[
      HEAD([{label:'ตำแหน่ง / ห้อง',type:'text'},{label:'ระบบกันซึม',type:'text'},{label:'เริ่มขังน้ำ',type:'text'},{label:'สิ้นสุด',type:'text'},{label:'ระดับน้ำ (ซม.)',type:'number'}]),
      W('checklist',{label:'ตรวจก่อนและระหว่างทดสอบ',options:['ผ่าน','ไม่ผ่าน','ไม่เกี่ยว'],note:true,items:['ผิวพื้นสะอาด แห้ง ไม่มีรอยแตก','ทาซ้อนทับตามจำนวนชั้นที่กำหนด','ยกขอบผนังตามระยะที่กำหนด','รอบท่อ / ช่องเปิด ปิดครบ','ระดับน้ำคงที่ตลอดการทดสอบ','ไม่พบน้ำซึมใต้พื้น / ห้องข้างล่าง']}),
      W('photos',{label:'รูปก่อน / ระหว่าง / หลังทดสอบ',caption:true}),
      W('choice',{label:'ผลการทดสอบ',options:['ผ่าน ปิดผิวได้','ไม่ผ่าน ต้องแก้แล้วทดสอบใหม่']}),
      W('text',{label:'หมายเหตุ',multiline:true}),
      W('signatures',{label:'ลงนาม',roles:['ผู้รับเหมา','ผู้ควบคุมงาน']})]},
    {id:'scaffold',name:'ตรวจนั่งร้านประจำวัน',sub:'ก่อนเริ่มงาน: ฐาน ค้ำยัน ราวกันตก ป้ายสถานะ',short:'SC',builtin:true,group:'ความปลอดภัย',widgets:[
      HEAD([{label:'ตำแหน่งนั่งร้าน',type:'text'},{label:'ความสูง (ม.)',type:'number'},{label:'ผู้ติดตั้ง',type:'text'}]),
      W('checklist',{label:'รายการตรวจ',options:['ผ่าน','ไม่ผ่าน','ไม่เกี่ยว'],note:true,items:['ฐานรองแข็งแรง ไม่ทรุด มีแผ่นรองฐาน','ค้ำยันทแยงครบ ยึดแน่น','ยึดโยงกับโครงสร้างตามระยะ','พื้นทางเดินเต็ม ไม่มีช่องว่าง','ราวกันตกบน-กลาง และขอบกันของตก','บันไดขึ้นลงมั่นคง','ป้ายสถานะ (เขียว / แดง) ติดถูกต้อง']}),
      W('photos',{label:'รูปนั่งร้าน',caption:true}),
      W('choice',{label:'สถานะ',options:['ใช้งานได้ (ป้ายเขียว)','ห้ามใช้ (ป้ายแดง)']}),
      W('signatures',{label:'ลงนาม',roles:['ผู้ตรวจ (จป.)','หัวหน้างาน']})]},
    {id:'pressure',name:'ทดสอบแรงดันท่อ',sub:'ท่อน้ำดี / ดับเพลิง ก่อนปิดผนัง-ฝ้า',short:'PT',builtin:true,group:'งานระบบ',widgets:[
      HEAD([{label:'ระบบ / ช่วงท่อ',type:'text'},{label:'ชนิดและขนาดท่อ',type:'text'},{label:'แรงดันทดสอบ (บาร์)',type:'number'},{label:'ระยะเวลา (ชม.)',type:'number'}]),
      W('table',{label:'บันทึกแรงดัน',columns:[{label:'เวลา',type:'text'},{label:'แรงดัน (บาร์)',type:'number'},{label:'หมายเหตุ',type:'text'}],rows:[['เริ่ม','',''],['ระหว่างทาง','',''],['สิ้นสุด','','']]}),
      W('checklist',{label:'ตรวจ',options:['ผ่าน','ไม่ผ่าน','ไม่เกี่ยว'],note:true,items:['เกจวัดสอบเทียบแล้ว','ไม่พบรอยรั่วที่ข้อต่อ','แรงดันลดลงไม่เกินเกณฑ์']}),
      W('photos',{label:'รูปเกจและจุดทดสอบ',caption:true}),
      W('choice',{label:'ผลการทดสอบ',options:['ผ่าน','ไม่ผ่าน']}),
      W('signatures',{label:'ลงนาม',roles:['ผู้รับเหมางานระบบ','ผู้ควบคุมงาน']})]},
    {id:'elec',name:'ตรวจงานไฟฟ้าก่อนปิดฝ้า / ผนัง',sub:'ท่อร้อยสาย กล่อง ต่อลงดิน ค่าฉนวน',short:'EL',builtin:true,group:'งานระบบ',widgets:[
      HEAD([{label:'พื้นที่ / ชั้น',type:'text'},{label:'แบบอ้างอิง',type:'text'}]),
      W('checklist',{label:'รายการตรวจ',options:['ผ่าน','ไม่ผ่าน','ไม่เกี่ยว'],note:true,items:['ชนิด ขนาดท่อและสายตรงตามแบบ','ยึดท่อตามระยะ ไม่หย่อน','กล่องต่อสายมีฝาปิด เข้าถึงได้','สายดินต่อครบทุกจุด','วัดค่าความเป็นฉนวนผ่านเกณฑ์','ป้ายวงจรในตู้ตรงกับแบบ']}),
      W('table',{label:'ผลวัดค่า',columns:[{label:'วงจร',type:'text'},{label:'ค่าฉนวน (MΩ)',type:'number'},{label:'ค่าดิน (Ω)',type:'number'}],rows:[['','',''],['','','']]}),
      W('photos',{label:'รูปประกอบ',caption:true}),
      W('signatures',{label:'ลงนาม',roles:['ผู้รับเหมางานไฟฟ้า','วิศวกรไฟฟ้า']})]},
    {id:'handover',name:'ตรวจรับห้องก่อนส่งมอบ',sub:'ข้อบกพร่องรายห้อง พร้อมรูป',short:'HO',builtin:true,group:'ส่งมอบ',widgets:[
      HEAD([{label:'ห้อง / ยูนิต',type:'text'},{label:'ผู้รับมอบ',type:'text'}]),
      W('checklist',{label:'รายการตรวจ',options:['ผ่าน','มีข้อบกพร่อง','ไม่เกี่ยว'],note:true,items:['ประตู หน้าต่าง เปิดปิดสนิท','ผนัง ฝ้า สีเรียบ ไม่มีรอยร้าว','พื้น กระเบื้อง ไม่โก่ง ไม่กลวง','สุขภัณฑ์ ก๊อกน้ำ ไม่รั่ว','ปลั๊ก สวิตช์ ดวงโคม ใช้งานได้','ระบายน้ำพื้นห้องน้ำ / ระเบียง']}),
      W('photos',{label:'รูปข้อบกพร่อง',caption:true}),
      W('text',{label:'ข้อบกพร่องอื่น',multiline:true}),
      W('signatures',{label:'ลงนาม',roles:['ผู้ส่งมอบ','ผู้รับมอบ']})]}
  ];
  var CUSTOM=[];
  function loadCustom(){return all('forms').then(function(a){CUSTOM=a.sort(function(x,y){return (y.updatedAt||'').localeCompare(x.updatedAt||'')});return CUSTOM}).catch(function(){return CUSTOM})}
  function get(id){return BUILTINS.concat(CUSTOM).filter(function(f){return f.id===id})[0]}

  /* ---------- documents ---------- */
  function blankValue(w){
    switch(w.type){
      case 'fields':var o={};(w.fields||[]).forEach(function(f,i){o[i]=''});return o;
      case 'checklist':return (w.items||[]).map(function(){return {r:'',n:''}});
      case 'table':return (w.rows&&w.rows.length?clone(w.rows):[(w.columns||[]).map(function(){return ''})]);
      case 'photos':return [];
      case 'signatures':var s={};(w.roles||[]).forEach(function(r,i){s[i]={name:'',date:''}});return s;
      default:return '';
    }
  }
  function autoVal(a,form,docs){
    if(a==='date')return today();
    if(a==='inspector')return ls('qc-sender-name')||'';
    if(a==='project'){var m=$('#m-project');return ls('qcf-last-project')||(m&&m.value)||''}
    if(a==='docno'){
      var code=(ls('qc-code')||'').trim(),n=docs.filter(function(d){return d.formId===form.id}).length+1;
      return (code?code+'-':'')+(form.short||'F')+'-'+String(n).padStart(3,'0');
    }
    return '';
  }
  function newDoc(formId,project){
    var form=get(formId);if(!form)return Promise.reject(new Error('form'));
    return all('docs').then(function(docs){
      var v={};
      form.widgets.forEach(function(w){
        v[w.id]=blankValue(w);
        if(w.type==='fields')(w.fields||[]).forEach(function(f,i){if(f.auto)v[w.id][i]=f.auto==='project'&&project||autoVal(f.auto,form,docs)});
      });
      var d={id:uid('f'),formId:form.id,form:clone(form),values:v,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
      return put('docs',d).then(function(){return d});
    });
  }
  function titleOf(d){
    var f=d.form,head=f.widgets.filter(function(w){return w.type==='fields'})[0],v=head?d.values[head.id]||{}:{},no='',pj='';
    if(head)head.fields.forEach(function(x,i){if(x.auto==='docno')no=v[i];if(x.auto==='project')pj=v[i]});
    return {name:f.name,no:no||'',project:pj||'',date:d.updatedAt};
  }

  /* one change to a filled form: kept at once, then the sync and the other pages hear about it */
  function changed(){try{window.dispatchEvent(new Event('qc-change'))}catch(e){}}
  function tell(type,id){try{window.dispatchEvent(new CustomEvent(type,{detail:{id:id}}))}catch(e){}}
  function save(d){
    d.updatedAt=new Date().toISOString();
    var head=d.form.widgets.filter(function(w){return w.type==='fields'})[0];
    if(head)head.fields.forEach(function(f,i){if(f.auto==='project'&&d.values[head.id]&&d.values[head.id][i])lsSet('qcf-last-project',d.values[head.id][i])});
    return put('docs',clone(d)).then(changed);
  }
  function readPhoto(file){
    return new Promise(function(res,rej){
      var r=new FileReader();r.onerror=rej;r.onload=function(){
        var img=new Image();img.onerror=rej;img.onload=function(){
          var m=1600,s=Math.min(1,m/Math.max(img.width,img.height)),c=document.createElement('canvas');
          c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
          res(c.toDataURL('image/jpeg',0.82));
        };img.src=/** @type {string} */(r.result);
      };r.readAsDataURL(file);
    });
  }
  /* ---------- PDF (A4 sheets drawn as HTML, then html2canvas + jsPDF like the original form) ---------- */
  var CSS=[
    '#qcf-pdf{position:fixed;left:-10000px;top:0}.qcf-sheet{width:794px;height:1123px;background:#fff;color:#111;padding:40px 44px;box-sizing:border-box;font-family:var(--font);font-size:13px;line-height:1.45;position:relative;overflow:hidden}',
    '.qcf-sheet h1{font-size:20px;margin:0 0 4px;text-align:center}.qcf-sheet .xsub{text-align:center;color:#555;font-size:12px;margin-bottom:10px}',
    '.qcf-sheet h2{font-size:14px;margin:12px 0 6px;padding-bottom:3px;border-bottom:1.5px solid #333}',
    '.qcf-sheet table{width:100%;border-collapse:collapse}.qcf-sheet td,.qcf-sheet th{border:1px solid #999;padding:4px 6px;vertical-align:top;text-align:left}.qcf-sheet th{background:#eee;font-weight:600}',
    '.qcf-sheet .xkv td:nth-child(odd){background:#f5f5f5;width:18%;color:#333}.qcf-sheet th{color:#111!important;background:#e9ecef!important}',
    '.qcf-sheet .xph{display:flex;flex-wrap:wrap;gap:8px}.qcf-sheet .xph figure{margin:0;width:226px}.qcf-sheet .xph img{width:226px;height:170px;object-fit:cover;border:1px solid #999}.qcf-sheet figcaption{font-size:11px;color:#333}',
    '.qcf-sheet .xsg{display:flex;gap:10px}.qcf-sheet .xsg>div{flex:1;border:1px solid #999;padding:8px;text-align:center}.qcf-sheet .xsg .xln{height:40px;border-bottom:1px dotted #333;margin-bottom:4px}',
    '.qcf-sheet .pn{position:absolute;left:44px;right:44px;bottom:18px;display:flex;justify-content:space-between;font-size:11px;color:#555}',
    '.qcf-sheet .runhead{display:flex;justify-content:space-between;font-size:11px;color:#555;border-bottom:1px solid #999;padding-bottom:4px;margin-bottom:8px}',
    '.qcf-sheet .xchk{font-weight:600}.qcf-sheet .xbad{color:#b0261f}.qcf-sheet .xok{color:#1b7545}'
  ].join('\n');
  function pdfBlocks(d){
    var out=[];
    function H(t){var h=el('h2',null,t||'');h.__keep=true;return h}
    d.form.widgets.forEach(function(w){
      var v=d.values[w.id];
      switch(w.type){
        case 'heading':out.push(el('h2',null,w.label||''));break;
        case 'note':out.push(el('div',null,w.label?H(w.label):null,el('div',{style:'white-space:pre-wrap'},w.text||'')));break;
        case 'fields':
          var t=el('table',{class:'xkv'}),tb=el('tbody'),fs=w.fields||[];
          for(var i=0;i<fs.length;i+=2){
            var tr=el('tr');[i,i+1].forEach(function(k){if(k<fs.length){var x=v[k];tr.appendChild(el('td',null,fs[k].label));tr.appendChild(el('td',null,fs[k].type==='date'?fmtDate(x):(x||'-')))}else{tr.appendChild(el('td'));tr.appendChild(el('td'))}});
            tb.appendChild(tr);
          }
          t.appendChild(tb);out.push(el('div',null,w.label&&w.label!=='ข้อมูลทั่วไป'?H(w.label):null,t));break;
        case 'text':out.push(el('div',null,H(w.label),el('div',{style:'white-space:pre-wrap;min-height:20px'},v||'-')));break;
        case 'choice':out.push(el('div',null,H(w.label),el('div',null,(w.options||[]).map(function(o){return el('span',{style:'margin-right:18px'+(o===v?';font-weight:700':'')},(o===v?'☑ ':'☐ ')+o)}))));break;
        case 'checklist':
          out.push(H(w.label));
          var head=el('tr',null,el('th',{style:'width:6%'},'ลำดับ'),el('th',null,'รายการ'),el('th',{style:'width:16%'},'ผล'));if(w.note!==false)head.appendChild(el('th',{style:'width:28%'},'หมายเหตุ'));
          (w.items||[]).forEach(function(it,i){
            var x=v[i]||{},bad=x.r&&x.r===(w.options||[])[1];
            var tr=el('tr',null,el('td',{style:'text-align:center'},String(i+1)),el('td',null,it),el('td',{class:'xchk '+(bad?'xbad':x.r?'xok':'')},x.r||'-'));
            if(w.note!==false)tr.appendChild(el('td',null,x.n||''));
            out.push({table:true,head:head,row:tr});
          });
          break;
        case 'table':
          out.push(H(w.label));
          var th=el('tr',null,el('th',{style:'width:6%'},'ลำดับ'),(w.columns||[]).map(function(c){return el('th',null,c.label)}));
          var rows=(v||[]).filter(function(r){return r.some(function(c){return String(c||'').trim()})});
          if(!rows.length)rows=[(w.columns||[]).map(function(){return '-'})];
          rows.forEach(function(r,i){out.push({table:true,head:th,row:el('tr',null,el('td',{style:'text-align:center'},String(i+1)),r.map(function(c){return el('td',null,c||'')}))})});
          break;
        case 'photos':
          if(!v||!v.length)break;
          out.push(H(w.label));
          for(var p=0;p<v.length;p+=3)out.push(el('div',{class:'xph'},v.slice(p,p+3).map(function(x,k){return el('figure',null,el('img',{src:x.d,alt:''}),el('figcaption',null,'รูปที่ '+(p+k+1)+(x.c?' '+x.c:'')))})));
          break;
        case 'signatures':
          out.push(el('div',null,H(w.label),el('div',{class:'xsg'},(w.roles||[]).map(function(r,i){var s=(v||{})[i]||{};return el('div',null,el('div',{style:'font-weight:600'},r),el('div',{class:'xln'}),el('div',null,'('+(s.name||'..............................')+')'),el('div',null,'วันที่ '+(fmtDate(s.date)||'....../....../......')))}))));
          break;
      }
    });
    return out;
  }
  var PAGE_H=1123-40-60;
  function buildSheets(d){
    if(!$('#qcf-css')){var st=el('style',{id:'qcf-css'});st.textContent=CSS;document.head.appendChild(st)}
    var host=$('#qcf-pdf')||document.body.appendChild(el('div',{id:'qcf-pdf','aria-hidden':'true'}));
    host.textContent='';
    var t=titleOf(d),sheets=[],sh,body,curTable=null,curHead=null;
    function newSheet(first){
      sh=el('div',{class:'sheet qcf-sheet'});body=el('div');sh.appendChild(body);host.appendChild(sh);sheets.push(sh);curTable=null;curHead=null;
      if(first){body.appendChild(el('h1',null,d.form.name));body.appendChild(el('div',{class:'xsub'},[t.project,t.no?'เลขที่ '+t.no:''].filter(Boolean).join(' · ')))}
      else body.appendChild(el('div',{class:'runhead'},el('span',null,t.project||d.form.name),el('span',null,t.no?'เลขที่ '+t.no:d.form.name)));
    }
    newSheet(true);
    pdfBlocks(d).forEach(function(b){
      if(b.table){
        if(!curTable||curHead!==b.head){curTable=el('tbody');curHead=b.head;body.appendChild(el('table',null,el('thead',null,b.head.cloneNode(true)),curTable))}
        curTable.appendChild(b.row);
        if(body.offsetHeight>PAGE_H){
          if(curTable.children.length>1){curTable.removeChild(b.row);newSheet(false);curTable=el('tbody');curHead=b.head;body.appendChild(el('table',null,el('thead',null,b.head.cloneNode(true)),curTable));curTable.appendChild(b.row)}
          else{var tbl=curTable.parentNode,prev=tbl.previousSibling,kept=prev&&prev.__keep?prev:null;if(body.children.length>(kept?2:1)){tbl.remove();if(kept)kept.remove();newSheet(false);if(kept)body.appendChild(kept);body.appendChild(tbl)}}
        }
        return;
      }
      curTable=null;curHead=null;body.appendChild(b);
      if(body.offsetHeight>PAGE_H&&body.children.length>1){var pv=b.previousSibling,kp=pv&&pv.__keep&&body.children.length>2?pv:null;body.removeChild(b);if(kp)kp.remove();newSheet(false);if(kp)body.appendChild(kp);body.appendChild(b)}
    });
    sheets.forEach(function(s,i){s.appendChild(el('div',{class:'pn'},el('span',null,d.form.name+(t.no?' · '+t.no:'')),el('span',null,'หน้า '+(i+1)+' / '+sheets.length)))});
    return sheets;
  }
  /* {blob, name}; step(page, of) while it is being made */
  var busy=false;
  function pdf(d,step){
    if(busy)return Promise.reject(new Error('กำลังสร้าง PDF อยู่'));
    if(!window.jspdf||!window.html2canvas)return Promise.reject(new Error('ไม่พบตัวสร้าง PDF'));
    busy=true;var sheets;
    return ((document.fonts&&document.fonts.ready)?document.fonts.ready:Promise.resolve()).then(function(){
      sheets=buildSheets(d);
      var imgs=[].slice.call($('#qcf-pdf').querySelectorAll('img'));
      return Promise.all(imgs.map(function(i){return i.complete?0:new Promise(function(r){i.onload=i.onerror=r})}));
    }).then(function(){
      var out=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait'}),chain=/** @type {Promise<any>} */(Promise.resolve());
      sheets.forEach(function(s,i){chain=chain.then(function(){if(step)step(i+1,sheets.length);
        return window.html2canvas(s,{scale:2,backgroundColor:'#ffffff',logging:false,scrollX:0,scrollY:0,windowWidth:900,windowHeight:1200,
          onclone:function(doc){var r=doc.getElementById('qcf-pdf');if(r){r.style.position='absolute';r.style.left='0';r.style.top='0'}}
        }).then(function(c){if(i>0)out.addPage();out.addImage(c.toDataURL('image/jpeg',0.88),'JPEG',0,0,210,297,undefined,'FAST')})})});
      return chain.then(function(){var t=titleOf(d);return {blob:out.output('blob'),name:(d.form.name+'_'+(t.no||t.project||today())).replace(/[\\\/:*?"<>|]+/g,'_')+'.pdf',pages:sheets.length}});
    }).finally(function(){var h=$('#qcf-pdf');if(h)h.textContent='';busy=false});
  }

  /* ---------- forms people build: kept here, shared as a small file (no account needed) ---------- */
  function saveForm(f){f.updatedAt=new Date().toISOString();f.custom=true;return put('forms',clone(f)).then(loadCustom).then(changed)}
  function formFile(f){return new Blob([JSON.stringify({format:'qc-form',version:1,exportedAt:new Date().toISOString(),form:f},null,1)],{type:'application/json'})}
  function importForm(file){
    return file.text().then(function(t){var o=JSON.parse(t);if(!o||o.format!=='qc-form'||!o.form||!Array.isArray(o.form.widgets))throw new Error('bad');
      var fm=clone(o.form);fm.id=uid('c');fm.builtin=false;delete fm._owner;return saveForm(fm).then(function(){return fm})});
  }

  loadCustom();
  window.__qcForms={
    builtins:BUILTINS,customs:function(){return CUSTOM},reload:loadCustom,get:get,
    newDoc:newDoc,save:save,part:titleOf,readPhoto:readPhoto,pdf:pdf,widgets:WIDGETS,auto:AUTO,blank:blankValue,
    /* online: the sync also takes it off the server, and puts it back when the person changes their mind */
    drop:function(id){return del('docs',id).then(function(){tell('qc-form-deleted',id);changed()})},
    undrop:function(d){return put('docs',clone(d)).then(function(){tell('qc-form-restored',d.id);changed()})},
    saveForm:saveForm,dropForm:function(id){return del('forms',id).then(loadCustom).then(changed)},formFile:formFile,importForm:importForm,
    count:function(){return all('docs').then(function(a){return a.length}).catch(function(){return 0})},
    /* data access for backup / send / restore (index.html buildBackup, pwa-send.js) */
    titleOf:function(d){var t=titleOf(d);return t.name+(t.no?' · '+t.no:'')},
    listDocs:function(){return all('docs').then(function(a){return a.sort(function(x,y){return (y.updatedAt||'').localeCompare(x.updatedAt||'')})}).catch(function(){return []})},
    getDocs:function(ids){return all('docs').then(function(a){var m={};a.forEach(function(d){m[d.id]=d});return ids.map(function(id){return m[id]||null})})},
    exportAll:function(){return Promise.all([all('docs'),all('forms')]).then(function(r){return {docs:r[0],forms:r[1]}}).catch(function(){return {docs:[],forms:[]}})},
    /* merge by id; an existing copy that is the same age or newer is kept (never overwrite newer local work) */
    importAll:function(data){
      data=data||{};var n={docs:0,forms:0,skipped:0};
      return Promise.all([all('docs'),all('forms')]).then(function(r){
        var have=[{},{}];r[0].forEach(function(d){have[0][d.id]=d});r[1].forEach(function(f){have[1][f.id]=f});
        var chain=Promise.resolve();
        [['docs',data.docs||[],0],['forms',data.forms||[],1]].forEach(function(g){
          g[1].forEach(function(x){
            if(!x||!x.id)return;var ex=have[g[2]][x.id];
            if(ex&&(ex.updatedAt||'')>=(x.updatedAt||'')){n.skipped++;return}
            chain=chain.then(function(){return put(g[0],x)}).then(function(){n[g[0]]++});
          });
        });
        return chain;
      }).then(function(){return loadCustom()}).then(function(){try{window.dispatchEvent(new Event('qc-change'))}catch(e){}return n});
    },
    removeDocs:function(ids){var chain=Promise.resolve();(ids||[]).forEach(function(id){chain=chain.then(function(){return del('docs',id)})});return chain.then(function(){try{window.dispatchEvent(new Event('qc-change'))}catch(e){}})},
    putDocs:function(list){var chain=Promise.resolve();(list||[]).forEach(function(d){chain=chain.then(function(){return put('docs',d)})});return chain.then(function(){try{window.dispatchEvent(new Event('qc-change'))}catch(e){}})}
  };
})();
