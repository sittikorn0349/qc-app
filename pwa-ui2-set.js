/* “ฉัน” and every settings page behind it (canvas J8-2, J15-2 new sub-item, J19-1, J19-2, J19-4, J19-5, J19-5b, J19-6, J19-7).
   The shell hands it A, like the pwa-app-*.js modules; pages are built from the parts in A.u (pwa-ui2.js, pwa-ui2-jobs.js). */
window.QAui2set=function(A){
  'use strict';
  var el=A.el,can=A.can,V=A.VIEWS,SUB={};
  var LT=['ภาคีวิศวกร','ภาคีวิศวกรพิเศษ','สามัญวิศวกร','วุฒิวิศวกร','ภาคีสถาปนิก','สามัญสถาปนิก','วุฒิสถาปนิก'],FLD=['โยธา','ไฟฟ้า','เครื่องกล','สิ่งแวดล้อม'];
  function ls(k){try{return localStorage.getItem(k)||''}catch(e){return ''}}
  function lsSet(k,v){try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k)}catch(e){}}
  function on(){return A.ONLINE&&window.__qcOnline||null}
  function pjName(){var p=A.ui2.project();return p?p.name:''}
  function fail(e){A.flash('บันทึกไม่สำเร็จ: '+QCU.errText(e))}
  function copy(t,ok){(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(function(){A.flash(ok||'คัดลอกแล้ว')},function(){A.flash('คัดลอกไม่ได้')})}
  function waiting(){var s=A.ONLINE&&window.__qcSync?window.__qcSync():null;return (s?s.pending||0:0)+(A.W.pendingMessages?A.W.pendingMessages():0)}
  function build(){var v=/** @type {HTMLMetaElement} */(document.querySelector('meta[name="qc-ver"]')),b=/** @type {HTMLMetaElement} */(document.querySelector('meta[name="qc-build"]'));return A.u.dot(v&&v.content,b&&b.content!=='dev'&&b.content)}

  V.me=function(sub){
    if(sub&&SUB[sub]){SUB[sub]();return}
    var U=A.u,M=A.M,me=M.me||{},pm=can('mem_manage'),lead=pm||can('ins_assign'),t=A.tasks(),O=on(),n=waiting();
    var p=U.page({title:'ฉัน',sub:U.dot(me.name,A.ui2.roleName(),M.company&&M.company.name)});
    var sb=!lead&&A.myScoreBadge&&A.myScoreBadge();if(sb)p.add(sb);
    p.add(U.set('ของฉัน',[
      U.item('#/me/set','ตั้งค่าของฉัน','ใบอนุญาต · LINE · ขนาดตัวอักษร'),
      U.item('#/data','ข้อมูลในเครื่อง',A.ONLINE?U.dot('ออนไลน์',n?null:'ส่งข้อมูลครบแล้ว','รอส่ง '+n):A.syncLine()),
      U.item('#/help','ช่วยเหลือ','วิธีใช้ตามบทบาท · คำที่ใช้ในแอป'),
      A.ONLINE?U.item('#/me/terms','ข้อตกลงและนโยบายความเป็นส่วนตัว','อ่านฉบับเต็ม · ดูวันที่ยอมรับ'):null].filter(Boolean)));
    A.live.meCard(p);
    if(M.project)p.add(U.set('งาน',[
      U.item('#/tasks','งานของฉัน',[['คำขอและนัด',t.req.length],['รอตรวจซ้ำ',t.re.length],['ต้องแก้',t.fix.length],['เลยกำหนด',t.late.length]].filter(function(x){return x[1]}).map(function(x){return x.join(' ')}).join(' · ')||'ไม่มีงานค้าง'),
      A.ui2.firmsOn()?U.item('#/me/contractors','รายชื่อผู้รับเหมา','เบอร์ติดต่อ · จุดค้างของแต่ละราย'):null,
      U.item('#/reports','คลังรายงาน','ผลตรวจ · ใบแจ้งแก้ · ส่งออก'),
      U.item('#/search','ค้นหาทั้งโครงการ','จุด · รายงาน · แผนงาน · แชท'),
      U.item('#/docs','เอกสารก่อสร้าง',['คลังเอกสารวัสดุ'].concat(A.docTypes().filter(function(m){return A.docOn(m.key)}).map(function(m){return m.title})).join(' · ')),
      U.item('#/cal','ปฏิทินนัดตรวจ','นัดตรวจและวันครบกำหนดแก้'),
      U.item('#/matrix','ตารางสถานะ','ชั้น × หมวดงาน'),
      U.item('#/me/other','รายงานแบบอื่น','แบบฟอร์มสำเร็จรูป หรือสร้างเอง'),
      U.item('#/data/zip','รับไฟล์ ZIP','งานที่เพื่อนส่งมา')]));
    var mg=[can('ch_manage')&&M.project&&!M.legacy?U.item('#/me/project','ตั้งค่าโครงการ','ข้อบังคับ · แผนงาน · ส่งออกข้อมูล'):null,
      M.project&&(pm||A.ONLINE)?U.item('#/members',pm?'คนและสิทธิ์':'คนในโครงการ',pm?'เชิญคน · บทบาท':'ใครอยู่ในโครงการนี้'):null,
      can('ch_manage')&&M.project&&!M.legacy?U.item('#/me/features','เอกสารและความสามารถเพิ่มเติม','เปิดเฉพาะที่โครงการนี้ใช้'):null,
      M.project&&(lead||can('pl_edit'))?U.item('#/weekly','สรุปประจำสัปดาห์ถึงเจ้าของงาน','ตรวจก่อนส่ง · พิมพ์ PDF'):null,
      lead&&A.featOn('scores')?U.item('#/scores','คะแนนผู้รับเหมา','ทันกำหนด · ผ่านรอบแรก'):null,
      can('*')||!A.ONLINE?U.item('#/roles','ยศและสิทธิ์','ใครทำอะไรได้บ้าง'):null,
      U.item('#/company','ตั้งค่าบริษัท',(M.company&&M.company.name)||'ชื่อ · มาตรฐาน · แผนและการชำระ')].filter(Boolean);
    p.add(U.set(pm||!A.ONLINE?'จัดการ (PM)':'โครงการและบริษัท',mg));
    if(O&&O.signOut)p.add(U.btn('ออกจากระบบ','red',function(){
      QCU.ask({title:'ออกจากระบบใช่ไหม',text:'ข้อมูลที่ยังไม่ส่ง '+waiting()+' รายการ · เข้าใหม่ด้วยบัญชีเดิมได้ทุกเมื่อ',ok:'ยืนยัน ออกจากระบบ',cancel:'ยกเลิก'}).then(function(y){if(y)O.signOut()})}));
    p.add(U.mu(U.dot(A.ONLINE?'ออนไลน์':'ออฟไลน์ (เครื่องนี้)',build())));
  };

  /* ---------- J19-1 ---------- */
  SUB.set=function(){
    var U=A.u,O=on(),acc=false,p=U.page({title:'ตั้งค่าของฉัน',sub:U.dot((A.M.me||{}).name,A.ui2.roleName()),back:['ฉัน','#/me'],edit:true});
    function inp(k,o){return el('input',Object.assign({type:'text',value:ls(k)},o))}
    var name=inp('qc-sender-name',{autocomplete:'name',id:'st-name'}),code=inp('qc-code',{maxlength:'6',autocapitalize:'characters',placeholder:'เช่น A',id:'st-code'});
    var lt=ls('qc-lic-type'),fld=ls('qc-lic-fld'),no=inp('qc-lic',{placeholder:'เช่น ภย.12345',id:'st-lic'}),exp=inp('qc-lic-exp',{type:'date',id:'st-exp'}),st=U.mu(''),lb=el('div'),fb=el('div');
    function pick(){lb.textContent='';lb.appendChild(U.choice('ประเภทใบอนุญาต',LT.map(function(x){return [x,x]}),lt,function(v){lt=v}));
      fb.textContent='';fb.appendChild(U.choice('สาขา',(FLD.indexOf(fld)<0&&fld?FLD.concat(fld):FLD).map(function(x){return [x,x]}),fld,function(v){fld=v}))}
    pick();
    if(O&&O.license)Promise.resolve(O.license()).then(function(r){if(!r||!lb.isConnected)return;acc=true;if(r.license_no)no.value=r.license_no;if(r.license_type)lt=r.license_type;if(r.license_expires)exp.value=r.license_expires;pick();
      st.textContent=(r.license_confirmed_at?'PM ยืนยันแล้ว '+A.fmtDate(r.license_confirmed_at):'รอ PM ยืนยัน')+' · แก้เลขหรือวันหมดอายุ ต้องให้ PM ยืนยันใหม่'},function(){});
    p.add(U.set('ชื่อบนรายงาน',[U.field('ชื่อ-สกุล',name),U.field('รหัสผู้ตรวจ (นำหน้าเลขที่เอกสาร ไม่เกิน 6 ตัว)',code)]),
      U.set('ใบอนุญาตประกอบวิชาชีพ',[st,el('b',null,'ประเภท'),lb,el('b',null,'สาขา'),fb,el('div',{class:'u2-2'},U.field('เลขทะเบียน',no),U.field('หมดอายุ',exp)),U.mu('แสดงในทุกรายงานที่ลงนาม · แอปไม่ได้ตรวจกับสภาวิชาชีพ · ถ้าหมดอายุจะลงนามไม่ได้')]));
    if(O&&O.line){var due=O.dueOn?O.dueOn():'unsupported';
      p.add(U.set('การแจ้งเตือน',[U.item(function(){O.line()},'LINE','รับงานที่มอบให้และผลตรวจทาง LINE แม้ปิดแอป'),
        due==='unsupported'?null:U.item(function(){O.askDue().then(function(r){A.flash(r==='granted'?'เปิดแจ้งเตือนในเครื่องนี้แล้ว':r==='denied'?'เครื่องนี้ปิดการแจ้งเตือนไว้ เปิดได้ที่การตั้งค่าเบราว์เซอร์':'ยังไม่ได้เปิดแจ้งเตือน');A.render()})},'แจ้งเตือนวันครบกำหนดในเครื่องนี้',due==='granted'?'เปิดอยู่ · วันละครั้ง':due==='denied'?'เครื่องนี้ปิดไว้':'ยังไม่เปิด · แตะเพื่อเปิด')]))}
    p.add(U.set('หน้าจอ',[U.sw('ตัวอักษรใหญ่','ทั้งแอป',ls('qa-big')==='1',function(v){lsSet('qa-big',v?'1':'0');A.applyPrefs()},{id:'st-big'}),
      U.sw('โหมดกลางแดด','สีเข้มขึ้น อ่านง่ายกลางแจ้ง',ls('qa-sun')==='1',function(v){lsSet('qa-sun',v?'1':'0');A.applyPrefs()},{id:'st-sun'}),
      U.sw('เสียงเมื่อผ่านครบทุกรายการ',null,ls('qc-sound')==='on',function(v){lsSet('qc-sound',v?'on':'off')},{id:'qa-sound'})]),
      U.set('แอป',[U.item('#/install','ติดตั้งเป็นแอป','มือถือ แท็บเล็ต และคอมพิวเตอร์'),U.item(newVersion,'ตรวจหาแอปรุ่นใหม่',build()),
        O&&O.toOffline?U.item(function(){O.toOffline()},'สลับไปโหมดออฟไลน์','ใช้คนเดียวในเครื่องนี้ · งานที่รอส่งยังอยู่ในบัญชีนี้'):null,
        !A.ONLINE&&!window.__QC_DEMO?U.item(toOnline,'ใช้โหมดออนไลน์','ทำงานร่วมทีม · ต้องมีบัญชี'):null,
        A.ONLINE&&A.live.v()>=47?U.item('#/me/leave','ขอลบบัญชีและข้อมูลส่วนตัว','ไม่ลบทันที · ผู้ดูแลยืนยันก่อน'):null,
        !A.ONLINE?U.item(function(){location.href=location.pathname+(window.__QC_DEMO?'':'?mode=demo')},window.__QC_DEMO?'ออกจากโหมดตัวอย่าง':'ลองโหมดตัวอย่าง','ข้อมูลสาธิต ไม่ปนข้อมูลจริง'):null]));
    var sv=U.btn('บันทึก','pri',function(){
      lsSet('qc-sender-name',name.value.trim());lsSet('qc-code',code.value.trim().replace(/[^A-Za-z0-9ก-๙]/g,'').slice(0,6));lsSet('qc-lic',no.value.trim());lsSet('qc-lic-type',lt);lsSet('qc-lic-fld',fld);lsSet('qc-lic-exp',exp.value);
      code.value=ls('qc-code');
      U.busy(sv,acc?O.saveLicense({no:no.value.trim(),type:lt,expires:exp.value}):null).then(function(){A.flash(acc?'บันทึกแล้ว · รอ PM ยืนยันใบอนุญาต':'บันทึกแล้ว · ใช้กับรายงานใหม่')},function(){})});
    p.foot(sv);
  };
  function newVersion(){if(!navigator.serviceWorker||!navigator.serviceWorker.getRegistration){A.flash('เครื่องนี้ตรวจรุ่นใหม่ไม่ได้');return}
    navigator.serviceWorker.getRegistration().then(function(r){return r&&r.update().then(function(){return r})}).then(function(r){A.flash(r&&(r.installing||r.waiting)?'กำลังโหลดรุ่นใหม่ · จะมีแถบให้แตะเมื่อพร้อม':'ใช้รุ่นล่าสุดอยู่แล้ว')},function(){A.flash('ตรวจไม่ได้ตอนนี้ · ลองเมื่อมีสัญญาณ')})}
  function toOnline(){QCU.ask({title:'เปลี่ยนเป็นโหมดออนไลน์',text:'ต้องมีบัญชีที่ผู้ดูแลเพิ่มเข้าโครงการแล้ว และต้องมีอินเทอร์เน็ตตอนตั้งค่าครั้งแรก · รายงานที่ทำไว้ในโหมดออฟไลน์ยังอยู่ในเครื่องนี้',ok:'ไปโหมดออนไลน์',cancel:'ยังไม่เปลี่ยน',danger:false})
    .then(function(y){if(y){lsSet('qc-mode','online');location.href=location.pathname+'?mode=online'}})}

  /* ---------- J19-6 ---------- */
  V.data=function(){
    var U=A.u,M=A.M,s=A.ONLINE&&window.__qcSync?window.__qcSync():null,q=A.W.pendingMessages?A.W.pendingMessages():0,pend=s?s.pending||0:0,mine=M.docs.filter(A.isMine),ph=0,bin=0;
    mine.forEach(function(d){(d.data.items||[]).forEach(function(i){ph+=(i.before||[]).length+(i.after||[]).length});bin+=(d.data.bin||[]).length});
    var p=U.page({title:'ข้อมูลในเครื่อง',sub:A.ONLINE?'ใช้ได้ตอนไม่มีอินเทอร์เน็ต · ส่งเองเมื่อมีสัญญาณ':'เก็บในเครื่องนี้เท่านั้น · สำรองเป็นไฟล์อย่างสม่ำเสมอ',back:['ฉัน','#/me']}),use=el('dd',null,'กำลังตรวจ…');
    if(window.__qcBackupBar)p.add(window.__qcBackupBar);
    var dl=U.rows([A.ONLINE?['รอส่ง',(pend+q)+' รายการ'+(pend+q?'':' · ส่งครบแล้ว')]:null,['รายงานของคุณ',mine.length+' ฉบับ · รูป '+ph+' รูป'],A.ONLINE&&s&&s.forms?['รายงานแบบอื่น',s.forms.ready?'ส่งให้ทีมได้':'ยังอยู่ในเครื่องนี้']:null,['ที่ถูกลบ (กู้คืนได้ 30 วัน)',bin+' รายการ']]);
    dl.appendChild(el('div',null,el('dt',null,'ใช้ที่เก็บในเครื่อง'),use));
    p.add(U.set('สถานะ',[el('b',{id:'qa-data-sync'},A.syncLine()),dl]));
    space(use);
    if(s&&s.state==='auth'&&on().relogin)p.add(el('p',{class:'u2-warn'},'การเข้าสู่ระบบหมดอายุ · งานที่ทำไว้ยังอยู่ในเครื่องครบ '+pend+' รายการ และจะส่งหลังเข้าสู่ระบบใหม่'),U.btn('เข้าสู่ระบบใหม่','pri',function(){on().relogin()}));
    if(s&&s.conflicts)p.add(el('p',{class:'u2-warn'},'ผลตรวจซ้ำชนกับคนอื่น '+s.conflicts+' รายการ: ระบบใช้ผลที่ถึงก่อน ผลของคุณเก็บไว้ในประวัติ'));
    if(A.ONLINE)p.add(U.btn('ส่งตอนนี้','',function(){window.__qcOnline.sync();A.flash('กำลังส่ง…');setTimeout(A.refresh,1500)}));
    var bk=U.item(function(){var n=bk.querySelector('.u2-mu'),t=n.textContent;bk.disabled=true;
      window.__qcActions.backup(function(i,of){if(i%5===0||i===of)n.textContent='กำลังรวมรูป '+i+' / '+of}).then(function(c){A.flash(U.dot('บันทึกไฟล์สำรองแล้ว',c.inspections+' ฉบับ','รูป '+c.photos,c.formDocs?'รายงานแบบอื่น '+c.formDocs:''))},function(e){A.flash(e&&e.code==='declined'?'ยกเลิกการบันทึกไฟล์สำรอง':'สำรองข้อมูลไม่สำเร็จ ลองอีกครั้ง')}).then(function(){bk.disabled=false;n.textContent=t})},'สำรองข้อมูลเป็นไฟล์ (ZIP)','รายงาน รูป แบบฟอร์ม และโซน');
    p.add(U.set('ไฟล์และถังขยะ',[bk,
      U.item('#/data/zip','นำเข้าไฟล์ ZIP','ไฟล์สำรอง หรือไฟล์ที่เพื่อนส่งมา'),
      U.item('#/data/trash','ถังขยะ','เอกสารที่ลบ · กู้คืนได้ 30 วัน')]));
    if(navigator.storage&&navigator.storage.persisted)navigator.storage.persisted().then(function(ok){if(ok||!p.pad.isConnected)return;
      p.add(U.set('เก็บข้อมูลถาวร',[U.mu('เบราว์เซอร์อาจลบข้อมูลเมื่อเครื่องเต็ม'),U.btn('ขอให้เก็บถาวร','',function(){navigator.storage.persist().then(function(y){A.flash(y?'เก็บถาวรแล้ว':'เบราว์เซอร์ยังไม่อนุญาต · สำรองเป็นไฟล์ไว้ด้วย')})})]))},function(){});
    var H=window.__qcHome,cov=H&&H.coverage?U.set('ข้อมูลของคุณเก็บไว้ที่ไหน',[]):null;
    if(cov){cov.id='qa-cov';p.add(cov);H.coverage().then(function(c){
      cov.appendChild(U.rows(c.rows.map(function(r){return [r[0]+(r[1]!==''?' ('+r[1]+')':''),r[3]?r[2]:el('b',{class:'u2-red'},r[2])]})));
      cov.appendChild(U.mu(c.lb?'สำรองเป็นไฟล์ล่าสุด '+A.fmtDate(new Date(c.lb).toISOString())+(c.changed?' · มี '+c.changed+' ฉบับแก้หลังจากนั้น':' · ไม่มีอะไรแก้หลังจากนั้น'):'ยังไม่เคยสำรองเป็นไฟล์'))},function(){})}
    var log=QCU.errLog?QCU.errLog():[];
    p.add(U.set('บันทึกปัญหา',[U.mu(log.length?'มีข้อผิดพลาด '+log.length+' ครั้ง ล่าสุด '+A.fmtDate(log[log.length-1].t)+' · คัดลอกแล้วส่งให้ผู้ดูแลแอป':'ยังไม่มีข้อผิดพลาด'),
      log.length?U.btn('คัดลอกบันทึกปัญหา','',function(){copy(JSON.stringify({ua:navigator.userAgent,at:new Date().toISOString(),log:log},null,1))}):null]));
  };
  function space(n){try{navigator.storage.estimate().then(function(e){n.textContent=e&&e.usage!=null?(e.usage/1048576).toFixed(0)+' MB':'ไม่ทราบ'},function(){n.textContent='ไม่ทราบ'})}catch(e){n.textContent='ไม่ทราบ'}}

  /* ---------- J19-2 ---------- */
  SUB.project=function(){
    var U=A.u,pj=A.ui2.project()||{},p=U.page({title:'ตั้งค่าโครงการ',sub:pj.name||'',back:['ฉัน','#/me']});
    p.add(el('div',{class:'u2-card'},el('b',null,'โครงการที่กำลังดู: '+(pj.name||'')),A.M.projects.length>1?U.btn('เปลี่ยนโครงการ ▾','',A.ui2.projectSheet):null),
      A.live.v()>=44?null:U.set('ข้อบังคับ',[U.rows([['งานหยุดรอตรวจ ต้องผ่านก่อนจึงทำต่อได้','เปิดเสมอ'],['ต้องมีรูปหลังแก้ก่อนตรวจซ้ำ','เปิดเสมอ']])]),
      U.set('แผนงานและข้อมูล',[A.planOn()?U.item('#/plan','แผนงาน','ปฏิทินงาน · วันเริ่ม · แผนฐาน'):null,U.item('#/me/features','เอกสารและความสามารถเพิ่มเติม','เปิดเฉพาะที่โครงการนี้ใช้'),
        can('mem_manage')?U.item(A.exportItems,'ส่งออกจุดตรวจทั้งโครงการ (Excel)','ทุกจุดที่ลงผลแล้ว ทุกสถานะ'):null,
        can('mem_manage')&&A.ONLINE?U.item('#/me/export','ส่งออกข้อมูลทั้งโครงการ','ไฟล์ zip: รายงาน PDF · รูป · Excel · แบบ'):null]));
    A.live.projectSettings(p);
  };

  /* ---------- J19-4 ---------- */
  SUB.features=function(){
    var U=A.u,p=U.page({title:'เอกสารและความสามารถเพิ่มเติม',sub:U.dot(pjName(),'ปิดไว้เป็นค่าเริ่มต้น เปิดเมื่อต้องใช้'),back:['ฉัน','#/me'],edit:true}),w=U.mu('กำลังโหลด…');p.add(w);
    A.featLoad(true).then(function(){if(!w.isConnected)return;w.remove();if(!A.featKnown()){p.add(el('p',{class:'u2-warn'},'ยังโหลดการตั้งค่าไม่ได้ · ตรวจสัญญาณแล้วเปิดใหม่อีกครั้ง'));return}A.featPage(p)});
  };

  /* ---------- J19-5, J19-5b ---------- */
  V.company=function(){
    var U=A.u,co=A.M.company||{},adm=A.ONLINE&&co.is_admin,p=U.page({title:'ตั้งค่าบริษัท',sub:co.name||'',back:['ฉัน','#/me'],edit:adm}),nm=el('input',{type:'text',value:co.name||''});
    if(!A.ONLINE)p.add(el('p',{class:'u2-ok inf'},'โหมดออฟไลน์ใช้คนเดียวในเครื่องนี้ · การเพิ่มคนและรหัสเข้าบริษัทใช้ได้ในโหมดออนไลน์'));
    if(adm)p.add(U.set('ชื่อ',[U.field('ชื่อบริษัทบนรายงาน',nm)]));
    p.add(U.set('ข้อมูลบริษัท',[U.rows([['คนในบริษัท',(co.members||1)+' คน'],['โครงการที่คุณอยู่',A.M.projects.length+' โครงการ']])]));
    if(adm){var code=el('b',{class:'u2-code'},'…'),rt=U.btn('เปลี่ยนรหัส','',null);
      A.W.companyCode().then(function(c){code.textContent=c||'ยังไม่มี'});
      QCU.arm(rt,{armed:'กดอีกครั้ง: รหัสเดิมจะใช้ไม่ได้',timeoutMs:4000,onConfirm:function(){A.W.rotateCode().then(function(c){code.textContent=c;A.flash('เปลี่ยนรหัสแล้ว')},fail)}});
      var jb=el('div');A.live.joinSwitch(jb);
      p.add(U.set('รหัสเข้าบริษัท',[jb,code,U.mu('คนที่ได้รหัสนี้เข้าบริษัทได้ แต่ยังไม่เห็นโครงการจนกว่า PM จะเพิ่ม'),U.btn('คัดลอกข้อความชวน','',function(){copy('เข้าบริษัท '+(co.name||'')+' ใน QC App: เปิด '+location.origin+location.pathname+'?mode=online แล้วใส่รหัส '+code.textContent,'คัดลอกแล้ว · วางใน LINE ได้เลย')}),rt]))}
    p.add(U.set('ตั้งค่า',[U.item('#/standards','มาตรฐานตั้งต้น',(co.standards||[]).join(' › ')||'รายการประกอบแบบ › มยผ. › วสท.'),U.item('#/roles','ยศและสิทธิ์','ชื่อ · สิทธิ์ · ลำดับ'),
      A.ONLINE?U.item('#/people','คนในบริษัท','ทุกคนที่เข้ามาในบริษัท'):null,adm?U.item('#/audit','ประวัติการเปลี่ยนสิทธิ์','ใคร เปลี่ยนอะไร เมื่อไร'):null,U.item('#/billing','แผนและการชำระ',PLAN[co.plan]||'')].concat(A.live.companyItems())));
    if(adm){var sv=U.btn('บันทึก','pri',function(){U.busy(sv,A.W.updateCompany({name:nm.value.trim()})).then(function(){p.pad.textContent='';A.flash('บันทึกแล้ว');A.reloadAll()},function(){})});p.foot(sv)}
  };
  var PLAN={trial:'ทดลองใช้',free:'เริ่มต้น (ฟรี)',team:'ทีม',org:'องค์กร',local:'เครื่องนี้'};
  V.billing=function(){
    var U=A.u,co=A.M.company||{},p=U.page({title:'แผนและการชำระ',sub:co.name||'',back:['ตั้งค่าบริษัท','#/company']});
    p.add(U.set('แผน',[U.rows([['ใช้อยู่',PLAN[co.plan]||'ไม่ระบุ'],['โครงการ',A.M.projects.length+' โครงการ'],['คนในบริษัท',(co.members||1)+' คน']])]),
      U.set('โครงการในแผน',[U.rows(A.M.projects.map(function(x){return [x.name,'ใช้งาน']}))]),el('p',{class:'u2-ok inf'},'ยังไม่มีระบบชำระเงินในแอป · เปลี่ยนแผนผ่านผู้ดูแลระบบ'));
  };

  /* ---------- J19-7 ---------- */
  var WORDS=[['หยุดรอตรวจ','งานต่อไปเริ่มไม่ได้จนกว่าจะตรวจผ่าน'],['ตรวจร่วม','เชิญผู้ตรวจมาดู ถ้าไม่มาตามนัดทำต่อได้'],['ต้องแก้','แก้เฉพาะจุดแล้วตรวจซ้ำ'],['ไม่ผ่าน','รื้อทำใหม่แล้วตรวจซ้ำ']];
  V.help=function(r){
    var U=A.u,H=A.helpText(),k=H[r]?r:A.myHelpRole(),p=U.page({title:'ช่วยเหลือ',sub:'แอปตรวจงานก่อสร้าง',back:['ฉัน','#/me']}),SH=window.__qcStatusHelp||{},ks=Object.keys(H).filter(function(x){return x!=='ct'||k==='ct'});
    var ch=el('div',{class:'u2-tabs',role:'tablist','aria-label':'บทบาท'});ks.forEach(function(x){ch.appendChild(el('a',{role:'tab',href:'#/help/'+x,'aria-selected':String(x===k)},H[x].name))});p.add(ch);
    var ol=el('ol',{class:'u2-ol qa-help'});H[k].steps.forEach(function(x){ol.appendChild(el('li',null,el('b',null,x[0]),el('span',{class:'u2-mu'},x[1])))});p.add(U.set('เริ่มต้น '+H[k].steps.length+' ขั้น',[ol]));
    p.add(U.set('คำที่ใช้ในแอป',[U.rows(WORDS)]),
      el('section',{class:'u2-set',id:'qa-status-help'},el('h3',null,'ความหมายสถานะ'),U.rows(['fix','asg','late','re','again','bad','closed','ok','carried'].filter(function(x){return SH[x]}).map(function(x){return SH[x]}))),
      U.set('ตั้งค่าเครื่อง',[U.item('#/me/set','ปรับขนาดตัวอักษร','ตัวอักษรใหญ่ · โหมดกลางแดด'),U.item('#/welcome','ติดตั้งและอนุญาต','กล้อง · การแจ้งเตือน'),U.item('#/data','ข้อมูลในเครื่อง','เก็บที่ไหน · สำรอง · ส่งออก')]));
  };

  /* ---------- a new sub-item, a new chat room ---------- */
  SUB.newsub=function(){
    var U=A.u,Z=QCU.ZCAT,none=!can('ch_manage'),p=U.page({title:'เพิ่มงานย่อย',sub:pjName(),back:['โครงการ','#/'],edit:true});if(none){p.add(U.mu('ต้องมีสิทธิ์จัดการงานย่อย'));return}
    var gs=Z.groups(A.M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at})).map(function(g){return g.name}).filter(function(n){return n!==Z.none}),all=Z.main.concat(gs).filter(function(n,i,a){return a.indexOf(n)===i});
    var s=el('select',{id:'ns-group'}),own=el('input',{type:'text',placeholder:'เช่น งานภายนอก'}),of=U.field('ชื่อหมวดงาน',own),nm=el('input',{type:'text',id:'ns-name',placeholder:'เช่น เสา-คาน-พื้น ชั้น 2'});
    all.concat('+').forEach(function(n){s.appendChild(el('option',{value:n},n==='+'?'หมวดอื่น…':n))});of.hidden=true;s.addEventListener('change',function(){of.hidden=s.value!=='+'});
    p.add(U.field('หมวดงาน',s),of,U.field('ชื่องานย่อย',nm),U.mu('ใส่ชั้นไว้ในชื่อ แอปจะจัดตามชั้นให้ · ตั้งขั้นตอนตรวจได้ในหน้าตั้งค่างานย่อย'));
    var b=U.btn('เพิ่มงานย่อย','pri',function(){var g=s.value==='+'?own.value.trim():s.value,n=nm.value.trim();if(!g||!n){A.flash('ใส่หมวดงานและชื่อก่อน');(g?nm:own).focus();return}
      U.busy(b,A.addSub(n,g)).then(function(c){p.pad.textContent='';A.go('#/c/'+encodeURIComponent(c.id))},function(){})});p.foot(b);
  };
  SUB.newroom=function(){
    var U=A.u,p=U.page({title:'สร้างห้องแชท',sub:pjName(),back:['แชท','#/chat'],edit:true}),nm=el('input',{type:'text',id:'nr-name',placeholder:'เช่น งานระบบ'});if(!can('ch_manage')){p.add(U.mu('ต้องมีสิทธิ์จัดการห้องแชท'));return}
    p.add(U.field('ชื่อห้อง',nm),U.mu('ทุกคนในโครงการเห็นห้องนี้'));
    var b=U.btn('สร้างห้อง','pri',function(){var n=nm.value.trim();if(!n){A.flash('ใส่ชื่อห้องก่อน');nm.focus();return}U.busy(b,A.addRoom(n)).then(function(c){p.pad.textContent='';A.go('#/c/'+encodeURIComponent(c.id))},function(){})});p.foot(b);
  };
  return {};
};
