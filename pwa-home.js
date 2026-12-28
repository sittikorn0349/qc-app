/* The form used last and where each kind of data is kept: for the pages of the app shell (pwa-ui2-*.js, pwa-app-zones.js). */
(function(){
  'use strict';
  var U=window.QCU,ls=U.ls;
  var FORMS=[{id:'qc-inspection',name:'แบบฟอร์มตรวจงานก่อสร้าง',sub:'งาน QC ตามมาตรฐาน'},{id:'safety',name:'แบบตรวจความปลอดภัย',sub:'นั่งร้าน · ราวกันตก · ประชุมก่อนเริ่มงาน'}];
  /* the last inspection form chosen (kept by __qcRep.start): the picker shows it first, and a zone starts with it */
  function lastForm(){var id=ls('qc-form')||'',w=id.indexOf('wf:')===0&&window.QCWF?window.QCWF.get(id.slice(3)):null;return w?{id:id,name:w.title}:FORMS.filter(function(f){return f.id===id})[0]||null}
  /* where each kind of data lives (the review's main point: users must see what is and is not backed up / synced) */
  function coverage(){
    var ON=!!window.__ONLINE,sy=ON&&window.__qcSync?window.__qcSync():null,lb=+(ls('qc-last-backup')||0),lbIso=lb?new Date(lb).toISOString():'';
    var docs=window.__qcDocs?window.__qcDocs():[],changed=docs.filter(function(d){return !lb||(d.data.updatedAt||'')>lbIso}).length;
    var F=window.__qcForms,zn=window.QC&&QC.zonesAll?Object.keys(QC.zonesAll()).length:0;
    return Promise.all([F?F.listDocs():[],F?F.customs():[]]).then(function(r){
      var fd=r[0]||[],cf=r[1]||[],fch=fd.filter(function(d){return !lb||(d.updatedAt||'')>lbIso}).length,fs=sy&&sy.forms;
      var BK='อยู่ในไฟล์สำรอง และส่งเอกสารได้';
      var rows=[
        ['ฉบับตรวจงาน รูป ลายเซ็น หมุดบนแบบ',docs.length,ON?('ส่งขึ้นระบบ'+(sy&&sy.pending?' · รอส่ง '+sy.pending+' รายการ':' ครบแล้ว')):'ในเครื่องนี้ · '+BK,ON?!(sy&&sy.pending):true],
        ['รายงานแบบอื่น (ประจำวัน ใบขอเท ฯลฯ)',fd.length,ON?(fs&&fs.ready?('ส่งขึ้นระบบ'+(fs.pending?' · รอส่ง '+fs.pending:' ครบแล้ว')):'ในเครื่องนี้เท่านั้น ยังไม่ซิงก์ ('+((fs&&fs.why)||'เซิร์ฟเวอร์ยังไม่เปิดส่วนนี้')+') · สำรองด้วยไฟล์'):'ในเครื่องนี้ · '+BK,ON?!!(fs&&fs.ready&&!fs.pending):true],
        ['แบบฟอร์มที่สร้างเอง',cf.length,ON&&fs&&fs.ready?'แชร์ให้ทีมในโครงการ':'ในเครื่องนี้ · อยู่ในไฟล์สำรอง · แชร์ให้ทีมด้วยไฟล์แบบฟอร์ม',true],
        ['รายชื่อโซน / ชั้นของโครงการ',zn,'ในเครื่องนี้ · อยู่ในไฟล์สำรอง',true],
        ['การตั้งค่าเครื่อง (ชื่อผู้ส่ง รหัสเลขที่ กรอกเร็ว)','','ในเครื่องนี้เท่านั้น ไม่ต้องสำรอง',true]
      ];
      return {rows:rows,lb:lb,changed:changed+fch,online:ON};
    });
  }
  window.__qcHome={lastForm:lastForm,coverage:coverage};
})();
