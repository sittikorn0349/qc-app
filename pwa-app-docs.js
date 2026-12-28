/* Construction documents (Part B, docs/PLAN-CONSTRUCTION.md; database: migrations 019–023)
   ขออนุมัติวัสดุ · คำถามเรื่องแบบ · งานเพิ่ม-ลด · เบิกงวด · ประชุม · เหตุล่าช้า · รายงานประจำวัน · คอนกรีต · ความปลอดภัย · หนังสือ/ใบนำส่ง · แจ้งซ่อม
   Views: #/docs (menu), #/docs/<module>, #/docs/<module>/<id> (the detail sheet over the list), #/docs/<module>/new (the create form).
   Online only: document numbers, approvals and history come from the server (window.__qcOnline.docs, pwa-shell-online.js).
   Each module waits for the server's database version (qc_schema) and explains itself when the server is older.
   The server checks every permission again; the buttons shown here only follow my_permissions so nobody meets a refusal by design. */
window.QAdocs=function(A){
  'use strict';
  var VIEWS=A.VIEWS,el=A.el,ic=A.ic,header=A.header,scroller=A.scroller,flash=A.flash,can=A.can,sheet=A.sheet;
  function O(){return window.__qcOnline&&window.__qcOnline.docs}
  function me(){return A.myId()}
  function nm(u){return u?(A.W.nameOf(u)||'สมาชิก'):''}
  function pad2(n){return (n<10?'0':'')+n}
  function isoDay(d){return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate())}
  function addDays(s,n){var d=new Date(s+'T00:00:00');d.setDate(d.getDate()+n);return isoDay(d)}
  function fD(s){if(!s)return '';var d=new Date(/^\d{4}-\d{2}-\d{2}$/.test(s)?s+'T00:00:00':s);return isNaN(+d)?s:d.toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit'})}
  function fDT(s){if(!s)return '';var d=new Date(s);return isNaN(+d)?s:fD(s)+' '+d.toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'})}
  function localDT(s){var d=s?new Date(s):new Date();if(isNaN(+d))return '';return isoDay(d)+'T'+pad2(d.getHours())+':'+pad2(d.getMinutes())}
  function num(v){return v===''||v==null||isNaN(+v)?null:+v}
  function money(n,sign){n=+n||0;return (sign&&n>0?'+':n<0?'−':'')+Math.abs(n).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2})+' บาท'}
  function ask(t,danger){return QCU.ask({title:t,ok:'ยืนยัน',danger:danger!==false})}
  function late(d){return !!d&&d<A.today()}
  /* server messages are short English (spec 0.1): say them in Thai */
  function thErr(e){var m=String((e&&(e.message||e.code))||e||'');
    var L=/** @type {Array<[RegExp,string]>} */([[/own|yourself/i,'อนุมัติหรือตัดสินงานที่ตัวเองส่งไม่ได้ ต้องให้อีกคนพิจารณา'],[/comment is required/i,'ต้องเขียนความเห็นก่อน'],[/reason is required/i,'ต้องใส่เหตุผลก่อน'],
      [/answer required/i,'ต้องเขียนคำตอบก่อน'],[/hold-point/i,'ใบขอตรวจที่ผูกไว้ยังไม่ผ่าน จึงยังอนุญาตให้เทไม่ได้'],[/period is already over/i,'เลยช่วงเวลาของใบอนุญาตแล้ว ให้ขอใหม่'],
      [/corrective action/i,'บันทึกมาตรการแก้ไขก่อนปิดเรื่อง (กด “แก้ไข / ผลสอบสวน”)'],[/price it first|amount required/i,'ต้องใส่ราคาก่อน'],[/whole-number/i,'จำนวนคนต้องเป็นจำนวนเต็ม'],
      [/duplicate|unique|23505/i,'มีเอกสารนี้อยู่แล้ว (เช่น รายงานของวันนี้ทำไว้แล้ว)'],[/7 days|valid_to|check constraint/i,'ช่วงเวลาไม่ถูกต้อง (ใบอนุญาตใช้ได้ไม่เกิน 7 วัน และต้องจบหลังเริ่ม)'],
      [/still waiting/i,'ยังมีงวดที่รอรับรองอยู่ ทำงวดใหม่ไม่ได้'],[/after the last certified/i,'วันสิ้นงวดต้องหลังงวดที่รับรองแล้ว'],[/choose who/i,'เลือกคนก่อน'],[/date required/i,'เลือกวันก่อน'],
      [/not in this project|not a member|member/i,'คนหรือเอกสารที่เลือกไม่ได้อยู่ในโครงการนี้'],[/carried/i,'งานนี้ยกไปการประชุมครั้งถัดไปแล้ว อัปเดตที่ครั้งใหม่'],
      [/not allowed|only |42501|permission|rls|row-level/i,'คุณไม่มีสิทธิ์ทำขั้นนี้'],[/not found/i,'ไม่พบเอกสารนี้ หรือคุณไม่มีสิทธิ์เห็น'],
      [/ is |already|nothing to|not waiting|cannot/i,'สถานะของเอกสารเปลี่ยนไปแล้ว ลองเปิดใหม่อีกครั้ง'],[/fetch|network|timeout|failed to/i,'ส่งไม่สำเร็จ ตรวจสัญญาณแล้วลองอีกครั้ง']]);
    for(var i=0;i<L.length;i++)if(L[i][0].test(m))return L[i][1];return 'บันทึกไม่สำเร็จ'+(m?' ('+m.slice(0,80)+')':'')}
  var COL={ok:'var(--qa-grn)',fix:'var(--qa-ora)',bad:'var(--qa-red)',re:'var(--qa-blu)',mu:'var(--qa-bd)',pur:'var(--qa-pur)'};
  function pill(st){return el('span',{class:'qa-pill qa-p-'+(st?st[1]:'mu')},st?st[0]:'')}
  function opts(o){return Object.keys(o).map(function(k){return [k,o[k]]})}

  /* ---------- people with a permission (pickers) ---------- */
  var PEOPLE=null;
  function people(){if(!PEOPLE)PEOPLE=Promise.resolve(A.W.projectPeople()).then(function(p){return (p||[]).filter(function(x){return x.base!=='viewer'})},function(){PEOPLE=null;return []});return PEOPLE}
  function holds(p,perm){var R=A.M.roles||[],ids=(p.roles&&p.roles.length)?p.roles:[p.base==='inspector'?'qc':p.base==='foreman'&&!(A.W.schema&&A.W.schema()>=34)?'qc':p.base];
    return ids.some(function(id){var r=R.filter(function(x){return x.id===id})[0];return r&&(r.perms.indexOf('*')>=0||r.perms.indexOf(perm)>=0)})}

  /* ---------- labels ---------- */
  var ACT={created:'สร้าง',submit:'ส่ง',assign:'มอบหมาย',approve:'อนุมัติ',approve_noted:'อนุมัติตามเงื่อนไข',revise:'ให้แก้ไขแล้วส่งใหม่',reject:'ไม่อนุมัติ',resubmit:'ส่งใหม่',
    withdraw:'ถอนเรื่อง',answer:'ตอบ',reopen:'เปิดอีกครั้ง',close:'ปิดเรื่อง',cancel:'ยกเลิก',price:'ตีราคา',certify:'รับรอง','return':'ส่งคืน',snapshot:'ดึงความคืบหน้า',
    issue:'ออกเอกสาร',claim:'ยื่นขอขยายเวลา',unclaim:'ถอนคำขอ',grant:'อนุมัติขยายเวลา',poured:'เทแล้ว',test:'ใส่ผลกำลังอัด',investigate:'เริ่มสอบสวน',acknowledge:'รับทราบ',
    'void':'ยกเลิกเอกสาร',schedule:'นัดวัน',fixed:'แก้เสร็จ'};

  /* ---------- module definitions ---------- */
  var D={},ORDER=[];
  function def(o){D[o.key]=o;ORDER.push(o.key)}
  /* the types as the switches see them (pwa-app-feat.js) */
  function docTypes(){return ORDER.map(function(k){return D[k]})}
  var SUB_CAT={material:'วัสดุ',shop_drawing:'แบบขยาย (Shop drawing)',sample:'ตัวอย่าง',method:'วิธีการทำงาน',other:'อื่น ๆ'};
  def({key:'submittals',group:'doc',title:'ขออนุมัติวัสดุ',desc:'วัสดุ · แบบขยาย · ตัวอย่าง · วิธีการทำงาน',icon:'package',min:19,table:'submittals',type:'submittal',act:'submittal_act',create:'sm_submit',
    st:{draft:['ร่าง','mu'],submitted:['รอพิจารณา','fix'],approved:['อนุมัติ','ok'],approved_as_noted:['อนุมัติตามเงื่อนไข','ok'],revise_resubmit:['แก้ไขแล้วส่งใหม่','pur'],rejected:['ไม่อนุมัติ','bad'],withdrawn:['ถอนแล้ว','mu']},
    chips:[['wait','รอฉันพิจารณา',function(r){return r.status==='submitted'&&r.submitted_by!==me()&&(r.reviewer_id===me()||(!r.reviewer_id&&can('sm_review')))}],['late','เลยกำหนด',function(r){return r.status==='submitted'&&late(r.due_date)}]],
    name:function(r){return r.doc_no+(r.rev>0?' rev.'+r.rev:'')},head:function(r){return r.title},
    meta:function(r){return [SUB_CAT[r.category]||'',nm(r.submitted_by),r.due_date?'ตอบภายใน '+fD(r.due_date):'',r.reviewer_id?'ผู้พิจารณา '+nm(r.reviewer_id):'']},
    late:function(r){return r.status==='submitted'&&late(r.due_date)},
    fields:[{k:'title',l:'ชื่อเรื่อง',t:'text',req:1,ph:'เช่น กระเบื้องพื้นห้องน้ำ ชั้น 2–8'},{k:'category',l:'หมวด',t:'sel',opts:opts(SUB_CAT),def:'material'},
      {k:'spec_ref',l:'อ้างอิงข้อกำหนด / แบบ',t:'text',ph:'เช่น รายการประกอบแบบ หมวด 09 / A-301'},{k:'reviewer_id',l:'ผู้พิจารณา',t:'member',perm:'sm_review',help:'ไม่เลือก = ทุกคนที่มีสิทธิ์พิจารณาได้รับแจ้ง'},
      {k:'due_date',l:'ต้องการคำตอบภายใน',t:'date'},{k:'attachments',l:'ไฟล์แนบ (PDF / รูป)',t:'files'},{k:'note',l:'รายละเอียดเพิ่มเติม',t:'area'}],
    saves:[['draft','บันทึกร่าง',''],['submitted','ส่งขออนุมัติ','pri']],saveTo:'status',
    show:[['หมวด',function(r){return SUB_CAT[r.category]}],['อ้างอิง',function(r){return r.spec_ref}],['ผู้ส่ง',function(r){return nm(r.submitted_by)+(r.submitted_at?' · '+fDT(r.submitted_at):'')}],
      ['ผู้พิจารณา',function(r){return r.reviewer_id?nm(r.reviewer_id):'ทุกคนที่มีสิทธิ์พิจารณา'}],['ตอบภายใน',function(r){return fD(r.due_date)}],['รายละเอียด',function(r){return r.note}],
      ['ผลพิจารณา',function(r){return r.decided_at?nm(r.decided_by)+' · '+fDT(r.decided_at)+(r.decision_note?' · “'+r.decision_note+'”':''):''}]],
    files:function(r){return [['ไฟล์ปัจจุบัน'+(r.rev>0?' (rev.'+r.rev+')':''),r.attachments]]},oldFiles:true,
    edit:function(r){return r.status==='draft'&&r.submitted_by===me()},del:function(r){return r.status==='draft'&&r.submitted_by===me()},
    actions:function(r){var mine=r.submitted_by===me(),rv=can('sm_review'),s=r.status,o=[];
      if(s==='draft'&&mine)o.push({a:'submit',l:'ส่งขออนุมัติ',c:'pri'});
      if(s==='submitted'&&rv&&!mine)o.push({a:'approve',l:'อนุมัติ',c:'pri'},{a:'approve_noted',l:'อนุมัติตามเงื่อนไข',note:'req'},{a:'revise',l:'แก้ไขแล้วส่งใหม่',note:'req'},{a:'reject',l:'ไม่อนุมัติ',c:'danger',note:'req'});
      if((s==='draft'||s==='submitted')&&rv)o.push({a:'assign',l:'เปลี่ยนผู้พิจารณา',x:[{k:'reviewer',l:'ผู้พิจารณา',t:'member',perm:'sm_review',req:1}]});
      if((s==='revise_resubmit'||s==='rejected')&&mine)o.push({a:'resubmit',l:'ส่งใหม่ (แนบไฟล์ชุดใหม่)',c:'pri',note:'opt',x:[{k:'files',l:'ไฟล์ชุดใหม่',t:'files',req:1}]});
      if(['draft','submitted','revise_resubmit','rejected'].indexOf(s)>=0&&(mine||rv))o.push({a:'withdraw',l:'ถอนเรื่อง',c:'danger',note:'opt'});
      return o},
    args:function(r,a,v){return {p_id:r.id,p_action:a,p_note:v.note||'',p_files:v.files||null,p_reviewer:v.reviewer||null}}});

  def({key:'rfi',group:'doc',title:'คำถามเรื่องแบบ (RFI)',desc:'แบบไม่ชัด / ขัดกัน · มีผู้ตอบและกำหนดตอบ',icon:'help',min:19,table:'rfis',type:'rfi',act:'rfi_act',create:'rfi_ask',
    st:{open:['รอมอบผู้ตอบ','fix'],assigned:['รอคำตอบ','fix'],answered:['ตอบแล้ว','re'],closed:['ปิดแล้ว','ok'],cancelled:['ยกเลิก','mu']},
    chips:[['wait','รอฉันตอบ',function(r){return (r.status==='open'||r.status==='assigned')&&(r.assignee_id===me()||(!r.assignee_id&&can('rfi_answer')))}],['late','เลยกำหนด',function(r){return (r.status==='open'||r.status==='assigned')&&late(r.due_date)}]],
    name:function(r){return r.doc_no},head:function(r){return r.subject},
    meta:function(r){return [r.sheet?'แบบ '+r.sheet:'',nm(r.asked_by),r.assignee_id?'ผู้ตอบ '+nm(r.assignee_id):'',r.due_date?'ตอบภายใน '+fD(r.due_date):'']},
    late:function(r){return (r.status==='open'||r.status==='assigned')&&late(r.due_date)},
    fields:[{k:'subject',l:'เรื่อง',t:'text',req:1,ph:'เช่น ระดับคานชั้น 3 ไม่ตรงกับแบบสถาปัตย์'},{k:'question',l:'คำถาม',t:'area',req:1},{k:'sheet',l:'แผ่นแบบ (ชื่อ / เลขที่)',t:'text',ph:'เช่น S-201'},
      {k:'assignee_id',l:'ผู้ตอบ',t:'member',perm:'rfi_answer',help:'ไม่เลือก = ทุกคนที่ตอบได้รับแจ้ง',create:1},{k:'due_date',l:'ต้องการคำตอบภายใน',t:'date'},{k:'attachments',l:'รูป / ไฟล์ประกอบ',t:'files'}],
    saves:[[null,'ส่งคำถาม','pri']],
    show:[['คำถาม',function(r){return r.question}],['แผ่นแบบ',function(r){return r.sheet}],['ผู้ถาม',function(r){return nm(r.asked_by)+' · '+fDT(r.created_at)}],['ผู้ตอบ',function(r){return nm(r.assignee_id)}],
      ['ตอบภายใน',function(r){return fD(r.due_date)}],['คำตอบ',function(r){return r.answer?r.answer+' ('+nm(r.answered_by)+' · '+fDT(r.answered_at)+')':''}],
      ['ผลกระทบ',function(r){return r.status==='answered'||r.status==='closed'?(r.cost_impact||r.time_impact?'มีผลต่อ'+[r.cost_impact?'ราคา':'',r.time_impact?'เวลา':''].filter(Boolean).join(' และ '):'ไม่มีผลต่อราคา/เวลา'):''}]],
    files:function(r){return [['ไฟล์ประกอบคำถาม',r.attachments],['ไฟล์ประกอบคำตอบ',r.answer_files]]},
    edit:function(r){return (r.status==='open'||r.status==='assigned')&&r.asked_by===me()},
    actions:function(r){var boss=can('rfi_answer'),mine=r.asked_by===me(),s=r.status,o=[],open=s==='open'||s==='assigned';
      if(open&&(boss||r.assignee_id===me()))o.push({a:'answer',l:'ตอบคำถาม',c:'pri',x:[{k:'text',l:'คำตอบ',t:'area',req:1},{k:'files',l:'แนบแบบแก้ไข / ไฟล์',t:'files'},{k:'cost',l:'มีผลต่อราคา',t:'chk'},{k:'time',l:'มีผลต่อเวลา',t:'chk'}]});
      if(open&&boss)o.push({a:'assign',l:r.assignee_id?'เปลี่ยนผู้ตอบ':'มอบผู้ตอบ',x:[{k:'assignee',l:'ผู้ตอบ',t:'member',perm:'rfi_answer',req:1},{k:'due',l:'ตอบภายใน',t:'date',def:r.due_date||''}]});
      if(s==='answered'&&(boss||mine))o.push({a:'close',l:'ปิดเรื่อง',c:'pri'},{a:'reopen',l:'ถามเพิ่ม',x:[{k:'text',l:'คำถามเพิ่ม',t:'area',req:1}]});
      if(open&&(boss||mine))o.push({a:'cancel',l:'ยกเลิกคำถาม',c:'danger',note:'opt'});
      if((s==='answered'||s==='closed')&&r.cost_impact&&can('vo_request'))o.push({go:'vo',l:'เปิดใบงานเพิ่ม-ลด',pre:{rfi_id:r.id,reason:'rfi',title:r.subject}});
      if((s==='answered'||s==='closed')&&r.time_impact&&can('dl_record'))o.push({go:'delays',l:'บันทึกเหตุล่าช้า',pre:{rfi_id:r.id,cause:'design_change',title:r.subject,started_on:A.today()}});
      return o},
    args:function(r,a,v){return {p_id:r.id,p_action:a,p_text:v.text||v.note||'',p_files:v.files||null,p_assignee:v.assignee||null,p_due:v.due||null,p_cost:a==='answer'?!!v.cost:null,p_time:a==='answer'?!!v.time:null}}});

  var VO_WHY={owner_request:'เจ้าของงานสั่ง / ขอเพิ่ม',design_change:'เปลี่ยนแบบ',site_condition:'สภาพหน้างาน',rfi:'จากคำถามเรื่องแบบ',other:'อื่น ๆ'};
  def({key:'vo',group:'doc',title:'งานเพิ่ม-ลด',desc:'ขอเปลี่ยนแปลงงาน · ตีราคา · อนุมัติ',icon:'construction',min:20,table:'variations',type:'vo',act:'vo_act',create:'vo_request',
    st:{requested:['รอตีราคา','fix'],priced:['รออนุมัติ','re'],approved:['อนุมัติแล้ว','ok'],rejected:['ไม่อนุมัติ','bad'],withdrawn:['ถอนแล้ว','mu']},
    chips:[['wait','รอฉัน',function(r){return r.requested_by!==me()&&(r.status==='priced'&&can('vo_approve')||r.status==='requested'&&can('vo_price'))}]],
    name:function(r){return r.doc_no},head:function(r){return r.title},
    meta:function(r){return [VO_WHY[r.reason]||'',nm(r.requested_by),r.amount!=null?money(r.amount,1):'',r.days?r.days+' วัน':'']},
    top:function(rows,box){var ap=0,wait=0,days=0;rows.forEach(function(r){if(r.status==='approved'){ap+=+r.amount||0;days+=+r.days||0}if(r.status==='priced')wait+=+r.amount||0});
      box.appendChild(kpis([[money(ap,1),'อนุมัติแล้ว (สุทธิ)'],[money(wait,1),'รออนุมัติ'],[days+' วัน','เวลาที่ได้เพิ่ม']]))},
    fields:[{k:'title',l:'เรื่อง',t:'text',req:1},{k:'reason',l:'เหตุ',t:'sel',opts:opts(VO_WHY),def:'owner_request'},{k:'rfi_id',l:'อ้างอิงคำถามเรื่องแบบ',t:'ref',from:'rfis',lab:function(x){return x.doc_no+' '+x.subject}},
      {k:'description',l:'รายละเอียดงานที่เปลี่ยน',t:'area'},{k:'task_ids',l:'งานในแผนที่เกี่ยวข้อง',t:'tasks'},{k:'attachments',l:'ไฟล์ประกอบ',t:'files'}],
    saves:[[null,'ส่งคำขอ','pri']],
    show:[['เหตุ',function(r){return VO_WHY[r.reason]}],['รายละเอียด',function(r){return r.description}],['ผู้ขอ',function(r){return nm(r.requested_by)+' · '+fDT(r.created_at)}],
      ['ราคา',function(r){return r.amount!=null?money(r.amount,1)+' · '+(r.days||0)+' วัน ('+nm(r.priced_by)+')':''}],['งานในแผน',function(r){return (r.task_ids||[]).length?(r.task_ids.length+' งาน'):''}],
      ['ผลพิจารณา',function(r){return r.decided_at?nm(r.decided_by)+' · '+fDT(r.decided_at)+(r.decision_note?' · “'+r.decision_note+'”':''):''}]],
    files:function(r){return [['ไฟล์ประกอบ',r.attachments]]},
    edit:function(r){return r.status==='requested'&&r.requested_by===me()},
    actions:function(r){var mine=r.requested_by===me(),s=r.status,o=[],open=s==='requested'||s==='priced';
      if(open&&(mine||can('vo_price')))o.push({a:'price',l:s==='priced'?'ตีราคาใหม่':'ตีราคา',c:s==='requested'?'pri':'',x:[{k:'amount',l:'จำนวนเงิน (บาท · งานลดใส่ติดลบ)',t:'num',req:1,def:r.amount},{k:'days',l:'จำนวนวันที่ขอ',t:'num',def:r.days||0},{k:'files',l:'แนบ BOQ',t:'files'}],note:'opt'});
      if(s==='priced'&&can('vo_approve')&&!mine)o.push({a:'approve',l:'อนุมัติ',c:'pri'});
      if(open&&can('vo_approve')&&!mine)o.push({a:'reject',l:'ไม่อนุมัติ',c:'danger',note:'req'});
      if(open&&(mine||can('vo_price')))o.push({a:'withdraw',l:'ถอนคำขอ',c:'danger',note:'opt'});
      return o},
    args:function(r,a,v){return {p_id:r.id,p_action:a,p_note:v.note||'',p_amount:a==='price'?num(v.amount):null,p_days:a==='price'?Math.round(num(v.days)||0):null,p_files:v.files||null}}});

  def({key:'claims',group:'doc',title:'เบิกงวด',desc:'มูลค่างานตามแผน × % ความคืบหน้า',icon:'card',min:20,table:'pay_claims',type:'claim',act:'claim_act',order:'claim_no',
    see:function(){return can('pay_claim')||can('pay_certify')},create:'pay_claim',newLabel:'ทำงวด / ดึงความคืบหน้าล่าสุด',
    st:{draft:['ร่าง','mu'],submitted:['รอรับรอง','fix'],certified:['รับรองแล้ว','ok']},
    name:function(r){return 'งวดที่ '+r.claim_no},head:function(r){return 'ถึงวันที่ '+fD(r.period_end)},
    meta:function(r){return ['สะสม '+money(r.gross),'งวดนี้ '+money(r.status==='certified'?r.certified_amount:(+r.gross||0)-(+r.previous||0))]},
    newForm:function(done){sheet('ทำงวดเบิก',function(box,close){var d=el('input',{type:'date',value:A.today(),'aria-label':'วันสิ้นงวด'});
      var b=el('button',{type:'button',class:'qa-btn pri big'},'ดึงความคืบหน้าล่าสุด');
      box.append(el('p',{class:'qa-sm'},'ระบบดึงมูลค่าและ % ความคืบหน้าของงานในแผน ณ ตอนนี้ มาทำเป็นงวดร่าง (ถ้ามีร่างอยู่แล้วจะดึงใหม่ทับร่างเดิม)'),el('label',{class:'qa-field'},el('span',null,'วันสิ้นงวด'),d),b);
      b.addEventListener('click',function(){if(!d.value){flash('เลือกวันสิ้นงวด');return}b.disabled=true;
        O().act('claim_snapshot',{p:O().project(),period_end:d.value}).then(function(id){close();flash('ทำงวดร่างแล้ว');done(id)},function(e){b.disabled=false;flash(thErr(e))})})})},
    show:[['วันสิ้นงวด',function(r){return fD(r.period_end)}],['ส่งโดย',function(r){return r.submitted_at?nm(r.submitted_by)+' · '+fDT(r.submitted_at):''}],
      ['รับรองโดย',function(r){return r.certified_at?nm(r.certified_by)+' · '+fDT(r.certified_at):''}],['หมายเหตุผู้รับรอง',function(r){return r.cert_note}]],
    extra:claimLines,
    actions:function(r){var o=[];if(r.status==='draft'&&can('pay_claim'))o.push({a:'submit',l:'ส่งขอเบิก',c:'pri',note:'opt'},{fn:'snap',l:'ดึงความคืบหน้าล่าสุด'});
      if(r.status==='submitted'&&can('pay_certify')&&r.submitted_by!==me())o.push({a:'certify',l:'รับรอง',c:'pri',x:[{k:'amount',l:'ยอดที่รับรอง (บาท)',t:'num',req:1,def:((+r.gross||0)-(+r.previous||0)).toFixed(2)}],note:'opt'},{a:'return',l:'ส่งคืนให้แก้',c:'danger',note:'req'});
      return o},
    args:function(r,a,v){return {p_id:r.id,p_action:a,p_note:v.note||'',p_amount:a==='certify'?num(v.amount):null}}});

  var SERIES={site:'ประชุมประจำสัปดาห์',safety:'ประชุมความปลอดภัย',design:'ประชุมเรื่องแบบ'};
  def({key:'meetings',group:'doc',title:'รายงานการประชุม',desc:'วาระ · มติ · งานที่ต้องทำ ยกไปครั้งถัดไปเอง',icon:'people',min:21,table:'meetings',type:'meeting',order:'held_at',create:'mt_manage',
    st:{draft:['ร่าง','fix'],issued:['ออกรายงานแล้ว','ok']},
    chips:[['site','ประจำสัปดาห์',function(r){return r.series==='site'}],['safety','ความปลอดภัย',function(r){return r.series==='safety'}],['design','เรื่องแบบ',function(r){return r.series==='design'}]],
    pre:myActions,
    name:function(r){return 'ครั้งที่ '+r.meeting_no},head:function(r){return r.title},meta:function(r){return [SERIES[r.series]||r.series,fDT(r.held_at),r.place]},
    fields:[{k:'series',l:'ชุดการประชุม',t:'sel',opts:opts(SERIES),def:'site',create:1},{k:'title',l:'ชื่อการประชุม',t:'text',req:1,def:'ประชุมประจำสัปดาห์'},{k:'held_at',l:'วันเวลา',t:'dt',req:1},
      {k:'place',l:'สถานที่',t:'text',ph:'เช่น สำนักงานสนาม'},{k:'attendees',l:'ผู้เข้าประชุม',t:'rows',cols:[{k:'name',l:'ชื่อ',w:2},{k:'org',l:'หน่วยงาน',w:2},{k:'present',l:'มา',t:'chk',def:true}]},{k:'notes',l:'หมายเหตุ',t:'area'}],
    saves:[[null,'สร้างการประชุม','pri']],
    show:[['ชุด',function(r){return SERIES[r.series]||r.series}],['วันเวลา',function(r){return fDT(r.held_at)}],['สถานที่',function(r){return r.place}],
      ['ผู้เข้าประชุม',function(r){return (r.attendees||[]).map(function(x){return x.name+(x.org?' ('+x.org+')':'')+(x.present===false?' · ไม่มา':'')}).join(', ')}],['หมายเหตุ',function(r){return r.notes}],
      ['ออกรายงาน',function(r){return r.issued_at?nm(r.issued_by)+' · '+fDT(r.issued_at):''}]],
    edit:function(r){return r.status==='draft'&&can('mt_manage')},
    extra:meetingItems,
    actions:function(r){return r.status==='draft'&&can('mt_manage')?[{fn:'issue',l:'ออกรายงาน (ล็อกเนื้อหา แจ้งผู้รับผิดชอบ)',c:'pri'}]:[]}});

  var CAUSE={rain:'ฝนตก',material:'วัสดุมาล่าช้า',design_change:'เปลี่ยนแบบ',owner_instruction:'คำสั่งเจ้าของงาน',other:'อื่น ๆ'};
  def({key:'delays',group:'doc',title:'บันทึกเหตุล่าช้า',desc:'หลักฐานเพื่อขอขยายเวลา',icon:'clock',min:21,table:'delay_events',type:'delay',act:'delay_act',create:'dl_record',
    st:{recorded:['บันทึกไว้','mu'],claimed:['ยื่นขอขยายเวลา','fix'],granted:['อนุมัติ','ok'],rejected:['ไม่อนุมัติ','bad']},
    chips:[['wait','รอฉันพิจารณา',function(r){return r.status==='claimed'&&can('dl_approve')&&r.recorded_by!==me()}]],
    name:function(r){return r.doc_no},head:function(r){return r.title},
    meta:function(r){return [CAUSE[r.cause]||'',fD(r.started_on)+(r.ended_on?' ถึง '+fD(r.ended_on):' (ยังไม่จบ)'),r.days+' วัน',r.status==='granted'?'ได้ '+r.granted_days+' วัน':'']},
    top:function(rows,box){var d=O();d.act('delay_summary',{p:d.project()}).then(function(s){if(!box.isConnected||!(s||[]).length)return;
      var t=el('div',{class:'qa-card qdc-sum'},el('b',null,'สรุปตามเหตุ'));(s||[]).forEach(function(x){t.appendChild(el('div',{class:'qdc-kv'},el('span',null,(CAUSE[x.cause]||x.cause)+' · '+x.events+' ครั้ง'),el('span',null,'เสีย '+(+x.days)+' วัน · ยื่น '+(+x.claimed)+' · ได้ '+(+x.granted))))});box.appendChild(t)},function(){})},
    fields:[{k:'cause',l:'เหตุ',t:'sel',opts:opts(CAUSE),def:'rain'},{k:'title',l:'เรื่อง',t:'text',req:1,ph:'เช่น ฝนตกหนักช่วงบ่าย หยุดงานเทพื้น'},{k:'started_on',l:'เริ่ม',t:'date',req:1,def:A.today()},
      {k:'ended_on',l:'จบ (ว่าง = ยังไม่จบ)',t:'date'},{k:'days',l:'จำนวนวันทำงานที่เสีย',t:'num',def:1},{k:'description',l:'รายละเอียด',t:'area'},{k:'task_ids',l:'งานในแผนที่กระทบ',t:'tasks'},
      {k:'rfi_id',l:'อ้างอิงคำถามเรื่องแบบ',t:'ref',from:'rfis',lab:function(x){return x.doc_no+' '+x.subject}},{k:'vo_id',l:'อ้างอิงงานเพิ่ม-ลด',t:'ref',from:'variations',lab:function(x){return x.doc_no+' '+x.title},min:20},{k:'attachments',l:'หลักฐาน (รูป / ไฟล์)',t:'files'}],
    saves:[[null,'บันทึก','pri']],
    show:[['เหตุ',function(r){return CAUSE[r.cause]}],['ช่วงวันที่',function(r){return fD(r.started_on)+(r.ended_on?' ถึง '+fD(r.ended_on):' (ยังไม่จบ)')}],['วันที่เสีย',function(r){return r.days+' วัน'}],
      ['รายละเอียด',function(r){return r.description}],['ผู้บันทึก',function(r){return nm(r.recorded_by)}],['ผลพิจารณา',function(r){return r.decided_at?nm(r.decided_by)+' · '+(r.status==='granted'?'ให้ '+r.granted_days+' วัน':'ไม่อนุมัติ')+(r.decision_note?' · “'+r.decision_note+'”':''):''}]],
    files:function(r){return [['หลักฐาน',r.attachments]]},
    edit:function(r){return r.status==='recorded'&&can('dl_record')},
    actions:function(r){var s=r.status,o=[],mine=r.recorded_by===me();
      if(s==='recorded'&&can('dl_record'))o.push({a:'claim',l:'ยื่นขอขยายเวลา',c:'pri',note:'opt'});
      if(s==='claimed'&&can('dl_approve')&&!mine)o.push({a:'grant',l:'อนุมัติขยายเวลา',c:'pri',x:[{k:'days',l:'จำนวนวันที่ให้',t:'num',req:1,def:r.days}],note:'opt'},{a:'reject',l:'ไม่อนุมัติ',c:'danger',note:'req'});
      if(s==='claimed'&&can('dl_record'))o.push({a:'unclaim',l:'ถอนคำขอ',note:'opt'});
      return o},
    args:function(r,a,v){return {p_id:r.id,p_action:a,p_note:v.note||'',p_days:a==='grant'?num(v.days):null}}});

  var TR_KIND={transmittal:'ใบนำส่งเอกสาร',letter_out:'หนังสือออก',letter_in:'ลงรับหนังสือเข้า',memo:'บันทึกภายใน'};
  var PURPOSE={approval:'เพื่ออนุมัติ',info:'เพื่อทราบ',construction:'เพื่อก่อสร้าง'};
  def({key:'transmittals',group:'doc',title:'หนังสือ / ใบนำส่ง',desc:'ทะเบียนเอกสารเข้า-ออก เลขที่รันต่อเนื่อง',icon:'send',min:23,table:'transmittals',type:'transmittal',act:'transmittal_act',create:'tr_send',
    st:{draft:['ร่าง','mu'],issued:['ออกแล้ว','re'],acknowledged:['รับทราบแล้ว','ok'],'void':['ยกเลิก','bad']},
    chips:opts(TR_KIND).map(function(k){return [k[0],k[1],function(r){return r.kind===k[0]}]}).concat([['wait','รอฉันรับทราบ',function(r){return r.status==='issued'&&r.to_user===me()}]]),
    name:function(r){return r.doc_no||'ร่าง (ยังไม่มีเลขที่)'},head:function(r){return r.subject},
    meta:function(r){return [TR_KIND[r.kind],r.to_party?'ถึง '+r.to_party:'',r.from_party?'จาก '+r.from_party:'',r.issued_at?fD(r.issued_at):'']},
    fields:[{k:'kind',l:'ชนิด',t:'sel',opts:opts(TR_KIND),def:'transmittal'},{k:'subject',l:'เรื่อง',t:'text',req:1},{k:'to_party',l:'ถึง',t:'text'},{k:'from_party',l:'จาก',t:'text'},{k:'cc',l:'สำเนาถึง',t:'text'},
      {k:'ref_no',l:'เลขที่อ้างถึง / เลขของอีกฝ่าย',t:'text'},{k:'to_user',l:'แจ้งสมาชิก (ไม่บังคับ)',t:'member'},{k:'body',l:'ข้อความ',t:'area'},
      {k:'items',l:'รายการเอกสาร',t:'rows',cols:[{k:'title',l:'ชื่อเอกสาร',w:3},{k:'rev',l:'rev',w:1},{k:'copies',l:'ชุด',t:'num',w:1},{k:'purpose',l:'วัตถุประสงค์',t:'sel',opts:opts(PURPOSE),w:2}]},
      {k:'attachments',l:'ไฟล์แนบ',t:'files'},{k:'reply_to',t:'hidden'}],
    saves:[[null,'บันทึกร่าง','pri']],
    show:[['ชนิด',function(r){return TR_KIND[r.kind]}],['ถึง',function(r){return r.to_party}],['จาก',function(r){return r.from_party}],['สำเนาถึง',function(r){return r.cc}],['อ้างถึง',function(r){return r.ref_no}],
      ['แจ้งสมาชิก',function(r){return nm(r.to_user)}],['ข้อความ',function(r){return r.body}],
      ['รายการเอกสาร',function(r){return (r.items||[]).map(function(x){return x.title+(x.rev?' rev.'+x.rev:'')+(x.copies?' · '+x.copies+' ชุด':'')+(x.purpose?' · '+(PURPOSE[x.purpose]||x.purpose):'')}).join('\n')}],
      ['ออกโดย',function(r){return r.issued_at?nm(r.issued_by)+' · '+fDT(r.issued_at):''}],['ผู้รับ',function(r){return r.ack_at?r.ack_name+' · '+fDT(r.ack_at):''}],['เหตุที่ยกเลิก',function(r){return r.void_note}]],
    files:function(r){return [['ไฟล์แนบ',r.attachments]]},
    edit:function(r){return r.status==='draft'&&can('tr_send')},del:function(r){return r.status==='draft'&&r.created_by===me()},
    actions:function(r){var s=r.status,o=[],ts=can('tr_send');
      if(s==='draft'&&ts)o.push({a:'issue',l:'ออกเลขที่และส่ง',c:'pri'});
      if(s==='issued'&&(ts||r.to_user===me()))o.push({a:'acknowledge',l:'บันทึกว่ารับแล้ว',c:'pri',x:[{k:'note',l:'ชื่อผู้รับ',t:'text',def:r.to_user===me()?nm(me()):''}]});
      if((s==='issued'||s==='acknowledged')&&ts)o.push({go:'transmittals',l:'ตอบหนังสือนี้',pre:{reply_to:r.id,ref_no:r.doc_no,subject:'ตอบ: '+r.subject,to_party:r.from_party,from_party:r.to_party,kind:r.kind==='letter_in'?'letter_out':r.kind}},{a:'void',l:'ยกเลิกเอกสาร',c:'danger',note:'req'});
      return o},
    args:function(r,a,v){return {p_id:r.id,p_action:a,p_note:v.note||''}}});

  var WT_ST={'new':['แจ้งใหม่','fix'],acknowledged:['รับเรื่องแล้ว','re'],scheduled:['นัดแล้ว','re'],fixed:['แก้แล้ว','pur'],closed:['ปิดแล้ว','ok'],rejected:['ไม่รับเรื่อง','bad']};
  def({key:'warranty',group:'doc',title:'แจ้งซ่อมหลังส่งมอบ',desc:'งานซ่อมในช่วงรับประกัน · มอบช่าง · นัดวัน',icon:'door-open',min:23,table:'warranty_defects',type:'warranty',act:'warranty_act',create:'wt_manage',
    st:WT_ST,
    chips:[['mine','มอบให้ฉัน',function(r){return r.assignee_id===me()&&['closed','rejected','fixed'].indexOf(r.status)<0}]],
    pre:warrantyLinks,
    name:function(r){return r.doc_no},head:function(r){return (r.unit_label?r.unit_label+' · ':'')+r.description.slice(0,80)},
    meta:function(r){return [r.location,r.reporter_name,r.assignee_id?'ช่าง '+nm(r.assignee_id):'',r.scheduled_on?'นัด '+fD(r.scheduled_on):'']},
    fields:[{k:'unit_label',l:'บ้าน / ยูนิต',t:'text',req:1},{k:'reporter_name',l:'ชื่อผู้แจ้ง',t:'text'},{k:'reporter_phone',l:'เบอร์โทร',t:'text'},{k:'location',l:'ตำแหน่ง',t:'text',ph:'เช่น ห้องน้ำชั้น 2'},
      {k:'description',l:'อาการที่แจ้ง',t:'area',req:1},{k:'photos',l:'รูป',t:'files',img:1}],
    saves:[[null,'บันทึกเรื่องแจ้งซ่อม','pri']],
    show:[['บ้าน / ยูนิต',function(r){return r.unit_label}],['ผู้แจ้ง',function(r){return [r.reporter_name,r.reporter_phone].filter(Boolean).join(' · ')}],['ตำแหน่ง',function(r){return r.location}],
      ['อาการ',function(r){return r.description}],['ช่าง',function(r){return nm(r.assignee_id)}],['วันนัด',function(r){return fD(r.scheduled_on)}],['คำตอบถึงเจ้าของ',function(r){return r.response_note}],['แจ้งเมื่อ',function(r){return fDT(r.created_at)}]],
    files:function(r){return [['รูปจากเจ้าของ',r.photo_data,1],['รูปจากทีมงาน',r.photos]]},
    actions:function(r){var s=r.status,b=can('wt_manage'),o=[],open=['closed','rejected'].indexOf(s)<0,N={k:'note',l:'คำตอบถึงเจ้าของ (เจ้าของเห็นข้อความนี้)',t:'area'};
      if(b&&s==='new')o.push({a:'acknowledge',l:'รับเรื่อง',c:'pri',x:[N]});
      if(b&&open)o.push({a:'assign',l:r.assignee_id?'เปลี่ยนช่าง':'มอบช่าง',x:[{k:'assignee',l:'ช่าง',t:'member',req:1},N]},{a:'schedule',l:'นัดวันเข้าซ่อม',x:[{k:'date',l:'วันนัด',t:'date',req:1},N]});
      if(open&&s!=='fixed'&&(b||r.assignee_id===me()))o.push({a:'fixed',l:'แก้เสร็จแล้ว',c:s==='scheduled'?'pri':'',x:[N]});
      if(b&&s==='fixed')o.push({a:'close',l:'ปิดเรื่อง',c:'pri',x:[N]});
      if(b&&open)o.push({a:'reject',l:'ไม่รับเรื่อง',c:'danger',x:[{k:'note',l:'เหตุผล (เจ้าของเห็นข้อความนี้)',t:'area',req:1}]});
      if(b&&['fixed','closed','rejected'].indexOf(s)>=0)o.push({a:'reopen',l:'เปิดเรื่องอีกครั้ง',x:[N]});
      return o},
    args:function(r,a,v){return {p_id:r.id,p_action:a,p_note:v.note||'',p_assignee:v.assignee||null,p_date:v.date||null}}});

  var WEATHER=[['แดด',0],['ครึ้ม',0],['ฝนเช้า',2],['ฝนบ่าย',2],['ฝนทั้งวัน',8]];
  def({key:'daily',group:'site',title:'รายงานประจำวัน',desc:'สภาพอากาศ · กำลังคน · เครื่องจักร · งานที่ทำ',icon:'calendar-days',min:22,table:'daily_logs',type:'daily',act:'daily_log_act',order:'day',create:'dr_edit',
    st:{draft:['ร่าง','fix'],approved:['อนุมัติแล้ว','ok']},
    pre:dailyCalendar,
    name:function(r){return fD(r.day)},head:function(r){return r.work_done?r.work_done.slice(0,90):'รายงานประจำวัน'},
    meta:function(r){return [r.weather,(+r.rain_hours?'ฝน '+(+r.rain_hours)+' ชม.':''),'คน '+(r.manpower_total||0)]},
    fields:[{k:'day',l:'วันที่',t:'date',req:1,def:A.today(),create:1},{k:'weather',l:'สภาพอากาศ',t:'text',quick:WEATHER},{k:'rain_hours',l:'ชั่วโมงที่ฝนตก',t:'num',def:0},
      {k:'manpower',l:'กำลังคน',t:'rows',cols:[{k:'firm',l:'บริษัท',w:2,list:'firms'},{k:'trade',l:'ช่าง',w:2},{k:'count',l:'คน',t:'num',w:1,int:1}]},
      {k:'equipment',l:'เครื่องจักร',t:'rows',cols:[{k:'name',l:'ชื่อ',w:3},{k:'count',l:'คัน',t:'num',w:1},{k:'hours',l:'ชม.',t:'num',w:1}]},
      {k:'work_done',l:'งานที่ทำวันนี้',t:'area'},{k:'notes',l:'หมายเหตุ',t:'area'},{k:'photos',l:'รูป',t:'files',img:1}],
    saves:[[null,'บันทึก','pri']],
    show:[['สภาพอากาศ',function(r){return r.weather+(+r.rain_hours?' · ฝน '+(+r.rain_hours)+' ชม.':'')}],
      ['กำลังคน',function(r){return (r.manpower||[]).map(function(x){return [x.firm,x.trade].filter(Boolean).join(' ')+' '+x.count+' คน'}).join('\n')+((r.manpower||[]).length?'\nรวม '+r.manpower_total+' คน':'')}],
      ['เครื่องจักร',function(r){return (r.equipment||[]).map(function(x){return x.name+(x.count?' '+x.count+' คัน':'')+(x.hours?' · '+x.hours+' ชม.':'')}).join('\n')}],
      ['งานที่ทำ',function(r){return r.work_done}],['หมายเหตุ',function(r){return r.notes}],['บันทึกโดย',function(r){return nm(r.created_by)}],['อนุมัติ',function(r){return r.approved_at?nm(r.approved_by)+' · '+fDT(r.approved_at):''}]],
    files:function(r){return [['รูป',r.photos]]},
    edit:function(r){return r.status==='draft'&&can('dr_edit')},
    actions:function(r){var o=[];if(can('dr_approve'))o.push(r.status==='draft'?{a:'approve',l:'อนุมัติรายงาน',c:'pri'}:{a:'reopen',l:'เปิดให้แก้ไข'});
      if(+r.rain_hours>0&&can('dl_record'))o.push({go:'delays',l:'สร้างเหตุล่าช้าจากวันนี้',pre:{cause:'rain',title:'ฝนตก '+(+r.rain_hours)+' ชม. ('+fD(r.day)+')',started_on:r.day,ended_on:r.day,days:+r.rain_hours>=4?1:0.5}});
      return o},
    args:function(r,a){return {p_id:r.id,p_action:a}}});

  var ELEM={footing:'ฐานราก',column:'เสา',beam:'คาน',slab:'พื้น',wall:'ผนัง',stair:'บันได',other:'อื่น ๆ'};
  def({key:'concrete',group:'site',title:'คอนกรีต',desc:'ใบขอเท · ลูกปูน 7/28 วัน',icon:'truck',min:22,table:'pour_permits',type:'pour',act:'pour_act',order:'planned_at',create:'cc_pour',
    st:{requested:['รออนุญาต','fix'],approved:['อนุญาตแล้ว','re'],poured:['เทแล้ว','ok'],rejected:['ไม่อนุญาต','bad'],cancelled:['ยกเลิก','mu']},
    chips:[['wait','รอฉันอนุญาต',function(r){return r.status==='requested'&&can('cc_approve')&&r.requested_by!==me()}]],
    pre:cylindersDue,byDay:'planned_at',
    name:function(r){return r.doc_no},head:function(r){return (ELEM[r.element]||'')+' · '+r.location},
    meta:function(r){return [fDT(r.planned_at),r.volume_m3?r.volume_m3+' ลบ.ม.':'',"fc' "+(+r.fc)+' '+r.fc_unit,nm(r.requested_by)]},
    fields:[{k:'location',l:'ตำแหน่ง',t:'text',req:1,ph:'เช่น พื้นชั้น 3 โซน A'},{k:'element',l:'ส่วนของโครงสร้าง',t:'sel',opts:opts(ELEM),def:'slab'},{k:'planned_at',l:'วันเวลาที่จะเท',t:'dt',req:1},
      {k:'volume_m3',l:'ปริมาณ (ลบ.ม.)',t:'num'},{k:'fc',l:"กำลังอัดที่ต้องการ (fc')",t:'num',req:1,def:280},{k:'fc_unit',l:'หน่วย',t:'sel',opts:[['ksc','กก./ตร.ซม. (ksc)'],['MPa','MPa']],def:'ksc'},
      {k:'specimen',l:'แบบตัวอย่าง',t:'sel',opts:[['cylinder','ทรงกระบอก'],['cube','ลูกบาศก์']],def:'cylinder'},{k:'supplier',l:'ผู้ผลิตคอนกรีต',t:'text'},{k:'mix_code',l:'รหัสส่วนผสม',t:'text'},{k:'slump_mm',l:'ค่ายุบตัว (มม.)',t:'num'},
      {k:'request_id',l:'ใบขอตรวจก่อนเท (จุดหยุดรอตรวจ)',t:'req'},{k:'task_id',l:'งานในแผน',t:'task'},{k:'note',l:'หมายเหตุ',t:'area'},{k:'attachments',l:'ไฟล์แนบ',t:'files'}],
    saves:[[null,'ส่งขออนุญาตเท','pri']],
    show:[['ตำแหน่ง',function(r){return (ELEM[r.element]||'')+' · '+r.location}],['วันเวลาที่จะเท',function(r){return fDT(r.planned_at)}],['ปริมาณ',function(r){return r.volume_m3?r.volume_m3+' ลบ.ม.'+(r.actual_volume_m3?' · เทจริง '+r.actual_volume_m3+' ลบ.ม.':''):''}],
      ["fc'",function(r){return (+r.fc)+' '+r.fc_unit+' · '+(r.specimen==='cube'?'ลูกบาศก์':'ทรงกระบอก')}],['ผู้ผลิต / ส่วนผสม',function(r){return [r.supplier,r.mix_code,r.slump_mm?'ยุบตัว '+r.slump_mm+' มม.':''].filter(Boolean).join(' · ')}],
      ['ใบขอตรวจ',function(r){var q=reqOf(r.request_id);return r.request_id?(q?q.title+' · '+reqSt(q):'ผูกไว้'):'ไม่ได้ผูก'}],['ผู้ขอ',function(r){return nm(r.requested_by)}],
      ['ผลพิจารณา',function(r){return r.approved_at?nm(r.approved_by)+' · '+fDT(r.approved_at)+(r.decision_note?' · “'+r.decision_note+'”':''):''}],['เทเมื่อ',function(r){return fDT(r.poured_at)}],['หมายเหตุ',function(r){return r.note}]],
    files:function(r){return [['ไฟล์แนบ',r.attachments]]},
    warn:function(r){var q=reqOf(r.request_id);if(r.status!=='requested')return '';if(!r.request_id)return 'ใบนี้ไม่ได้ผูกใบขอตรวจ ตรวจให้แน่ใจว่าตรวจเหล็ก/แบบหล่อผ่านแล้วก่อนอนุญาต';
      return q&&q.status!=='passed'?'ใบขอตรวจที่ผูกไว้ยังไม่ผ่าน ('+reqSt(q)+') จึงยังอนุญาตให้เทไม่ได้':''},
    edit:function(r){return r.status==='requested'&&r.requested_by===me()},
    extra:samples,
    actions:function(r){var s=r.status,o=[],boss=can('cc_approve'),mine=r.requested_by===me();
      if(s==='requested'&&boss&&!mine)o.push({a:'approve',l:'อนุญาตให้เท',c:'pri',note:'opt'},{a:'reject',l:'ไม่อนุญาต',c:'danger',note:'req'});
      if(s==='approved'&&(boss||mine||can('cc_pour')))o.push({a:'poured',l:'บันทึกว่าเทแล้ว',c:'pri',x:[{k:'volume',l:'ปริมาณที่เทจริง (ลบ.ม.)',t:'num',def:r.volume_m3}]});
      if((s==='approved'||s==='poured')&&can('cc_test'))o.push({fn:'cast',l:'เก็บลูกปูน'});
      if((s==='requested'||s==='approved')&&(boss||mine))o.push({a:'cancel',l:'ยกเลิก',c:'danger',note:'opt'});
      return o},
    args:function(r,a,v){return {p_id:r.id,p_action:a,p_note:v.note||'',p_volume:a==='poured'?num(v.volume):null}}});

  var INC_KIND={injury:'มีผู้บาดเจ็บ',property:'ทรัพย์สินเสียหาย',near_miss:'เกือบเกิดอุบัติเหตุ',unsafe_act:'การกระทำไม่ปลอดภัย',unsafe_condition:'สภาพไม่ปลอดภัย',environment:'สิ่งแวดล้อม'};
  var SEV={low:'ต่ำ',medium:'ปานกลาง',high:'สูง',critical:'วิกฤต'};
  def({key:'incidents',group:'safe',title:'แจ้งเหตุ / เกือบเกิดอุบัติเหตุ',desc:'แจ้งด่วนพร้อมรูป · สอบสวน · มาตรการแก้ไข',icon:'warn',min:23,table:'safety_incidents',type:'incident',act:'incident_act',create:'sf_report',newLabel:'แจ้งเหตุ',
    st:{open:['แจ้งแล้ว','fix'],investigating:['กำลังสอบสวน','re'],closed:['ปิดแล้ว','ok']},
    chips:[['serious','บาดเจ็บ / รุนแรง',function(r){return r.kind==='injury'||r.severity==='high'||r.severity==='critical'}],['near','เกือบเกิดอุบัติเหตุ',function(r){return r.kind==='near_miss'}]],
    top:function(rows,box){var nm_=0,ld=0;rows.forEach(function(r){if(r.kind==='near_miss')nm_++;ld+=+r.lost_days||0});box.appendChild(kpis([[String(rows.length),'เหตุทั้งหมด'],[String(nm_),'เกือบเกิดอุบัติเหตุ'],[String(ld),'วันหยุดงาน']]))},
    name:function(r){return r.doc_no},head:function(r){return (INC_KIND[r.kind]||'')+' · '+r.description.slice(0,80)},
    meta:function(r){return ['ระดับ'+(SEV[r.severity]||''),fDT(r.occurred_at),r.location,nm(r.reported_by)]},
    late:function(r){return r.status!=='closed'&&(r.kind==='injury'||r.severity==='high'||r.severity==='critical')},
    fields:[{k:'kind',l:'ชนิดเหตุ',t:'sel',opts:opts(INC_KIND),def:'near_miss'},{k:'severity',l:'ระดับ',t:'sel',opts:opts(SEV),def:'low'},{k:'occurred_at',l:'เกิดเมื่อ',t:'dt',req:1},
      {k:'location',l:'ตำแหน่ง',t:'text'},{k:'description',l:'เกิดอะไรขึ้น',t:'area',req:1},{k:'persons',l:'ผู้เกี่ยวข้อง / ผู้บาดเจ็บ',t:'rows',cols:[{k:'name',l:'ชื่อ',w:2},{k:'firm',l:'บริษัท',w:2},{k:'injury',l:'อาการบาดเจ็บ',w:2}]},
      {k:'immediate_action',l:'สิ่งที่ทำทันที',t:'area'},{k:'photos',l:'รูป',t:'files',img:1},
      {k:'root_cause',l:'สาเหตุ (ผลสอบสวน)',t:'area',edit:1},{k:'corrective_action',l:'มาตรการแก้ไข / ป้องกัน',t:'area',edit:1},{k:'lost_days',l:'วันหยุดงาน',t:'num',edit:1,int:1}],
    saves:[[null,'แจ้งเหตุ','pri']],
    show:[['ชนิด / ระดับ',function(r){return INC_KIND[r.kind]+' · ระดับ'+SEV[r.severity]}],['เกิดเมื่อ',function(r){return fDT(r.occurred_at)}],['ตำแหน่ง',function(r){return r.location}],['เกิดอะไรขึ้น',function(r){return r.description}],
      ['ผู้เกี่ยวข้อง',function(r){return (r.persons||[]).map(function(x){return x.name+(x.firm?' ('+x.firm+')':'')+(x.injury?' · '+x.injury:'')}).join('\n')}],['สิ่งที่ทำทันที',function(r){return r.immediate_action}],
      ['สาเหตุ',function(r){return r.root_cause}],['มาตรการแก้ไข',function(r){return r.corrective_action}],['วันหยุดงาน',function(r){return r.lost_days?String(r.lost_days):''}],['ผู้แจ้ง',function(r){return nm(r.reported_by)}]],
    files:function(r){return [['รูป',r.photos]]},
    edit:function(r){return (r.reported_by===me()&&r.status==='open')||(can('sf_manage')&&r.status!=='closed')},editLabel:function(){return can('sf_manage')?'แก้ไข / ผลสอบสวน':'แก้ไข'},
    actions:function(r){var s=r.status,o=[];if(!can('sf_manage'))return o;
      if(s==='open')o.push({a:'investigate',l:'เริ่มสอบสวน',c:'pri',note:'opt'});
      if(s!=='closed')o.push({a:'close',l:'ปิดเรื่อง',c:s==='investigating'?'pri':'',note:'opt'});
      if(s==='closed')o.push({a:'reopen',l:'เปิดสอบสวนอีกครั้ง',note:'opt'});
      return o},
    args:function(r,a,v){return {p_id:r.id,p_action:a,p_note:v.note||''}}});

  var PTW={height:'ทำงานบนที่สูง',hot_work:'งานความร้อน / ประกายไฟ',confined_space:'ทำงานในที่อับอากาศ',excavation:'งานขุด',electrical:'งานไฟฟ้า',lifting:'งานยก',other:'อื่น ๆ'};
  var CHECK={height:['เข็มขัดนิรภัยเต็มตัว','ราวกันตก / ตาข่าย','นั่งร้านมีป้ายเขียว','กั้นพื้นที่ด้านล่าง'],hot_work:['ถังดับเพลิงพร้อมใช้','มีผู้เฝ้าไฟ','ย้ายวัสดุติดไฟออก','ผ้ากันสะเก็ดไฟ'],
    confined_space:['วัดก๊าซก่อนเข้า','มีผู้เฝ้าระวังปากทาง','ระบายอากาศ','อุปกรณ์ช่วยชีวิต'],excavation:['ค้ำยันดิน / ลาดดิน','กั้นขอบบ่อและป้ายเตือน','ตรวจท่อ/สายใต้ดิน','ทางขึ้นลง'],
    electrical:['ตัดไฟและล็อก/แขวนป้าย','ตรวจไม่มีแรงดัน','อุปกรณ์ฉนวน','ผู้มีใบอนุญาตไฟฟ้า'],lifting:['ปั้นจั่นผ่านการตรวจ','ผู้ให้สัญญาณ','ตรวจสลิง/โซ่','กั้นรัศมีการยก'],other:['ประชุมก่อนเริ่มงาน','อุปกรณ์ป้องกันส่วนบุคคล']};
  function ptwSt(r){var exp=r.status==='approved'&&new Date(r.valid_to)<new Date();return exp?['หมดอายุ','bad']:null}
  def({key:'permits',group:'safe',title:'ใบอนุญาตทำงาน',desc:'ที่สูง · งานร้อน · ที่อับอากาศ · ไม่เกิน 7 วัน',icon:'key',min:23,table:'work_permits',type:'permit',act:'permit_act',create:'sf_report',
    st:{requested:['รออนุมัติ','fix'],approved:['อนุญาตแล้ว','ok'],rejected:['ไม่อนุญาต','bad'],closed:['ปิดแล้ว','mu'],cancelled:['ยกเลิก','mu']},stOf:ptwSt,
    chips:[['now','มีผลอยู่ตอนนี้',function(r){var t=new Date();return r.status==='approved'&&new Date(r.valid_from)<=t&&t<=new Date(r.valid_to)}],['wait','รอฉันอนุมัติ',function(r){return r.status==='requested'&&can('sf_manage')&&r.requested_by!==me()}]],
    name:function(r){return r.doc_no},head:function(r){return (PTW[r.permit_type]||'')+' · '+r.location},
    meta:function(r){return [fDT(r.valid_from)+' ถึง '+fDT(r.valid_to),nm(r.requested_by),(r.workers||[]).length?(r.workers.length+' คน'):'']},
    fields:[{k:'permit_type',l:'ชนิดงาน',t:'sel',opts:opts(PTW),def:'height'},{k:'location',l:'ตำแหน่ง',t:'text',req:1},{k:'description',l:'งานที่จะทำ',t:'area'},
      {k:'valid_from',l:'เริ่ม',t:'dt',req:1},{k:'valid_to',l:'สิ้นสุด (ไม่เกิน 7 วัน)',t:'dt',req:1,defH:8},{k:'checklist',l:'มาตรการป้องกัน',t:'checklist',dep:'permit_type',lists:CHECK},
      {k:'workers',l:'ผู้ปฏิบัติงาน',t:'rows',cols:[{k:'name',l:'ชื่อ',w:3},{k:'firm',l:'บริษัท',w:2}]},{k:'attachments',l:'ไฟล์แนบ',t:'files'}],
    check:function(v){var a=new Date(v.valid_from),b=new Date(v.valid_to);if(!(b>a))return 'เวลาสิ้นสุดต้องหลังเวลาเริ่ม';if(+b-+a>7*864e5)return 'ใบอนุญาตใช้ได้ไม่เกิน 7 วัน';return ''},
    saves:[[null,'ขออนุญาต','pri']],
    show:[['ชนิดงาน',function(r){return PTW[r.permit_type]}],['ตำแหน่ง',function(r){return r.location}],['งาน',function(r){return r.description}],['ช่วงเวลา',function(r){return fDT(r.valid_from)+' ถึง '+fDT(r.valid_to)}],
      ['มาตรการป้องกัน',function(r){var c=r.checklist||{};return Object.keys(c).filter(function(k){return c[k]}).join('\n')}],['ผู้ปฏิบัติงาน',function(r){return (r.workers||[]).map(function(x){return x.name+(x.firm?' ('+x.firm+')':'')}).join('\n')}],
      ['ผู้ขอ',function(r){return nm(r.requested_by)}],['ผลพิจารณา',function(r){return r.approved_at?nm(r.approved_by)+' · '+fDT(r.approved_at)+(r.decision_note?' · “'+r.decision_note+'”':''):''}],['ปิดเมื่อ',function(r){return r.closed_at?fDT(r.closed_at)+(r.close_note?' · '+r.close_note:''):''}]],
    files:function(r){return [['ไฟล์แนบ',r.attachments]]},
    edit:function(r){return r.status==='requested'&&r.requested_by===me()},
    warn:function(r){return r.status==='requested'&&new Date(r.valid_to)<=new Date()?'เลยช่วงเวลาที่ขอแล้ว อนุมัติไม่ได้ ให้ผู้ขอยกเลิกแล้วขอใหม่':''},
    actions:function(r){var s=r.status,o=[],boss=can('sf_manage'),mine=r.requested_by===me();
      if(s==='requested'&&boss&&!mine&&new Date(r.valid_to)>new Date())o.push({a:'approve',l:'อนุญาต',c:'pri',note:'opt'});
      if(s==='requested'&&boss&&!mine)o.push({a:'reject',l:'ไม่อนุญาต',c:'danger',note:'req'});
      if(s==='approved'&&(boss||mine))o.push({a:'close',l:'ปิดใบอนุญาต (งานเสร็จ)',note:'opt'});
      if(s==='requested'&&(boss||mine))o.push({a:'cancel',l:'ยกเลิก',c:'danger',note:'opt'});
      return o},
    args:function(r,a,v){return {p_id:r.id,p_action:a,p_note:v.note||''}}});

  function kpis(list){var k=el('div',{class:'qdc-kpis'});list.forEach(function(x){k.appendChild(el('div',{class:'qa-kpi'},el('b',null,x[0]),el('span',null,x[1])))});return k}
  /* inspection requests (hold points) for the pour form */
  function reqOf(id){if(!id)return null;var O_=window.__qcOnline;return ((O_&&O_.requests&&O_.requests())||[]).filter(function(x){return x.id===id})[0]||null}
  function reqSt(q){return {requested:'รอรับนัด',accepted:'รับนัดแล้ว',passed:'ผ่านแล้ว',failed:'ไม่ผ่าน',cancelled:'ยกเลิก'}[q.status]||q.status}

  /* ---------- gate: online + server version ---------- */
  function gate(pad,min,go){
    if(!A.ONLINE){pad.appendChild(el('div',{class:'qa-note info qdc-gate'},el('b',null,'ใช้ได้ในโหมดออนไลน์เท่านั้น'),el('span',null,'เอกสารก่อสร้างต้องได้เลขที่และการอนุมัติจากเซิร์ฟเวอร์ของบริษัท โหมดออฟไลน์ไม่มีเซิร์ฟเวอร์ · เปลี่ยนโหมดได้ที่ ฉัน › การแจ้งเตือน · ตั้งค่า')));return}
    var d=O();if(!d||!d.available()){pad.appendChild(el('div',{class:'qa-note warn qdc-gate'},el('b',null,'ยังเปิดใช้ไม่ได้'),el('span',null,'แอปรุ่นนี้ยังติดต่อส่วนเอกสารก่อสร้างของเซิร์ฟเวอร์ไม่ได้')));return}
    var w=el('p',{class:'qa-empty'},'กำลังโหลด…');pad.appendChild(w);
    d.schema().then(function(v){if(!w.isConnected)return;w.remove();
      if(v==null){pad.appendChild(el('div',{class:'qa-note warn qdc-gate'},el('b',null,'ยังติดต่อเซิร์ฟเวอร์ไม่ได้'),el('span',null,'ตรวจสัญญาณแล้วเปิดหน้านี้อีกครั้ง')));return}
      if(min&&!(v>=min)){pad.appendChild(oldNote());return}go(v)})}
  function oldNote(){return el('div',{class:'qa-note warn qdc-gate',role:'status'},el('b',null,'เซิร์ฟเวอร์ของบริษัทยังไม่รองรับส่วนนี้'),el('span',null,'ต้องให้ผู้ดูแลระบบอัปเดตฐานข้อมูลของบริษัทก่อน แล้วเมนูนี้จะใช้ได้เอง ข้อมูลอื่นในแอปใช้ได้ตามปกติ'))}

  /* ---------- #/docs: the menu ---------- */
  VIEWS.docs=function(key,id){
    if(key==='matlib'&&window.QCLIB)return window.QCLIB.page(A,id);   /* A5 library (pwa-matlib.js): offline too */
    if(key&&D[key])return listView(D[key],id);
    A.mainEl.appendChild(header('เอกสารก่อสร้าง','เฉพาะเอกสารที่โครงการนี้เปิดใช้',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad qdc'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    if(window.QCLIB)pad.appendChild(A.group('คลังเอกสาร',[el('a',{class:'qa-row',href:'#/docs/matlib','data-mod':'matlib'},el('span',{class:'qa-ico'},ic('package',20)),
      el('span',{class:'qa-rt'},el('b',null,'คลังเอกสารวัสดุ'),el('span',null,'ใบรับรอง · ผลทดสอบ · อนุมัติวัสดุ · ใช้ซ้ำในหลายรายงาน')),ic('chev',20))]));
    gate(pad,0,function(v){A.featReady().then(function(){if(!pad.isConnected)return;
      [['site','หน้างาน'],['doc','เอกสารโครงการ'],['safe','ความปลอดภัย']].forEach(function(g){
        var rows=ORDER.map(function(k){return D[k]}).filter(function(m){return m.group===g[0]&&A.docOn(m.key)&&(!m.see||m.see())}).map(function(m){
          var on=v>=m.min,a=el(on?'a':'div',{class:'qa-row'+(on?'':' qdc-off'),href:on?'#/docs/'+m.key:null,'data-mod':m.key,'aria-disabled':on?null:'true'},
            el('span',{class:'qa-ico'},ic(m.icon,20)),el('span',{class:'qa-rt'},el('b',null,m.title),el('span',null,on?m.desc:'เซิร์ฟเวอร์ของบริษัทยังไม่รองรับ · ต้องอัปเดตก่อน')),on?ic('chev',20):null);return a});
        if(rows.length)pad.appendChild(A.group(g[1],rows))});
      if(!A.featKnown()){pad.appendChild(el('div',{class:'qa-note warn'},'ยังโหลดการตั้งค่าของโครงการไม่ได้ · ตรวจสัญญาณแล้วเปิดหน้านี้อีกครั้ง'));return}
      if(A.can('ch_manage')){var fb=el('button',{type:'button',class:'qa-btn',id:'qdc-feat'},'เลือกเอกสารที่โครงการนี้ใช้');fb.addEventListener('click',function(){A.go('#/me/features')});pad.appendChild(fb)}
      oldTypes(pad,v)})});
  };
  /* types switched off that have documents: they open from here to read; new ones cannot be made */
  function oldTypes(pad,v){
    var off=docTypes().filter(function(m){return !A.docOn(m.key)&&v>=m.min&&(!m.see||m.see())});
    Promise.all(off.map(function(m){return O().list(m.table,{order:false,cols:'id',limit:1}).then(function(r){return (r||[]).length?m:null},function(){return null})})).then(function(ms){
      ms=ms.filter(Boolean);if(!ms.length||!pad.isConnected)return;
      pad.appendChild(A.group('ฉบับเดิม · ปิดการสร้างใหม่แล้ว',ms.map(function(m){return el('a',{class:'qa-row',href:'#/docs/'+m.key,'data-old':m.key},el('span',{class:'qa-ico'},ic(m.icon,20)),el('span',{class:'qa-rt'},el('b',null,m.title),el('span',null,'เปิดอ่านได้')),ic('chev',20))})))})}

  /* ---------- list of one module ---------- */
  var FILTER={};
  function listView(m,openId){
    closeAll();
    var right=[];
    if(m.create&&can(m.create)&&A.ONLINE&&A.docOn(m.key)){var nb=el('button',{type:'button',class:'qa-btn pri sm qdc-new',id:'qdc-new'},ic('plus',18),m.newLabel||'สร้าง');nb.addEventListener('click',function(){newDoc(m)});right.push(nb)}
    A.mainEl.appendChild(header(m.title,m.desc,{back:'#/docs',right:right}));
    var sc=scroller(),pad=el('div',{class:'qa-pad qdc'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    if(m.see&&!m.see()){pad.appendChild(el('p',{class:'qa-empty'},'ส่วนนี้เห็นได้เฉพาะผู้มีสิทธิ์ทำหรือรับรองเบิกงวด'));return}
    gate(pad,m.min,function(){
      if(A.featKnown()&&!A.docOn(m.key))pad.appendChild(el('div',{class:'qa-note info qdc-offnote'},offText(m)));
      var box=el('div',{class:'qdc-list'},el('p',{class:'qa-empty'},'กำลังโหลด…'));pad.appendChild(box);
      O().list(m.table,{order:m.order||'created_at'}).then(function(rows){if(!box.isConnected)return;box.textContent='';rows=rows||[];CACHE[m.key]=rows;
        if(m.pre)m.pre(box,rows);
        if(m.top)m.top(rows,box);
        drawList(m,box,rows);
        if(openId==='new'){try{history.replaceState(null,'','#/docs/'+m.key)}catch(e){}newDoc(m,PREFILL);PREFILL=null}
        else if(openId){var r=rows.filter(function(x){return x.id===openId})[0];if(r)detail(m,r);else flash('ไม่พบเอกสารนี้ หรือคุณไม่มีสิทธิ์เห็น')}
      },function(e){if(!box.isConnected)return;box.textContent='';box.appendChild(el('div',{class:'qa-note bad'},thErr(e)))});
    });
  }
  var CACHE={},PREFILL=null;
  function stOf(m,r){return (m.stOf&&m.stOf(r))||m.st[r.status]||[r.status,'mu']}
  function drawList(m,box,rows){
    var f=FILTER[m.key]||{c:'',q:''};FILTER[m.key]=f;
    var chips=el('div',{class:'qa-chips qdc-chips',role:'tablist','aria-label':'กรองตามสถานะ'}),list=el('div',{class:'qdc-rows'});
    var C=/** @type {any[]} */([['','ทั้งหมด',function(){return true}]]).concat(m.chips||[]).concat(Object.keys(m.st).map(function(k){return ['s:'+k,m.st[k][0],function(r){return r.status===k}]}));
    C=C.filter(function(c){return !c[0]||c[0].indexOf('s:')!==0||rows.some(c[2])||f.c===c[0]});
    var q=el('input',{type:'search',class:'qdc-q','aria-label':'ค้นหาในรายการ',placeholder:'ค้นหา เลขที่ / เรื่อง',value:f.q});
    function draw(){chips.textContent='';list.textContent='';
      C.forEach(function(c){var n=rows.filter(c[2]).length,b=el('button',{type:'button',role:'tab',class:'qa-chip','aria-selected':f.c===c[0]?'true':'false','data-chip':c[0]||'all'},c[1]+(n||!c[0]?' '+n:''));
        b.addEventListener('click',function(){f.c=c[0];draw()});chips.appendChild(b)});
      var cf=(C.filter(function(c){return c[0]===f.c})[0]||C[0])[2],v=f.q.trim().toLowerCase();
      var shown=rows.filter(function(r){return cf(r)&&(!v||[m.name(r),m.head(r)].concat(m.meta(r)).join(' ').toLowerCase().indexOf(v)>=0)});
      var lastDay='';
      shown.forEach(function(r){
        if(m.byDay){var dy=String(r[m.byDay]||'').slice(0,10);if(dy!==lastDay){lastDay=dy;list.appendChild(el('div',{class:'qa-sec'},el('span',null,fD(r[m.byDay]))))}}
        var st=stOf(m,r),lt=m.late&&m.late(r);
        var a=el('button',{type:'button',class:'qa-task qdc-row','data-id':r.id,style:'border-left-color:'+(lt?'var(--qa-red)':COL[st[1]]||COL.mu)},
          el('span',{class:'qdc-l1'},el('b',{class:'qdc-no'},m.name(r)),pill(st),lt?el('span',{class:'qa-pill qa-p-bad'},m.key==='incidents'?'ด่วน':'เลยกำหนด'):null),
          el('span',{class:'qdc-t'},m.head(r)),el('span',{class:'m'},m.meta(r).filter(Boolean).join(' · ')));
        a.addEventListener('click',function(){go(m,r.id)});list.appendChild(a)});
      if(!shown.length)list.appendChild(el('p',{class:'qa-empty'},rows.length?'ไม่มีเอกสารที่ตรงกับตัวกรอง':(m.create&&can(m.create)&&A.docOn(m.key)?'ยังไม่มีเอกสาร · กด “'+(m.newLabel||'สร้าง')+'” ด้านบน':'ยังไม่มีเอกสาร')));
      requestAnimationFrame(function(){var on=chips.querySelector('[aria-selected="true"]');if(on&&on.scrollIntoView)try{on.scrollIntoView({inline:'nearest',block:'nearest'})}catch(e){}})}
    var t;q.addEventListener('input',function(){f.q=q.value;clearTimeout(t);t=setTimeout(draw,150)});
    box.append(el('div',{class:'qdc-bar'},chips,q),list);draw();
  }
  function go(m,id){var h='#/docs/'+m.key+'/'+encodeURIComponent(id);if(location.hash===h)A.render();else location.hash=h}
  function back(m,id){if(location.hash!=='#/docs/'+m.key+'/'+encodeURIComponent(id))return;try{history.replaceState(null,'','#/docs/'+m.key)}catch(e){}}
  function reload(m,id){if(id)go(m,id);else{var h='#/docs/'+m.key;if(location.hash===h)A.render();else location.hash=h}}

  /* ---------- the detail sheet ---------- */
  function openSheet(title,build,onClose){
    sheet(title,build);var s=A.root.lastElementChild;
    if(s&&s.classList.contains('qa-sheet')){s.setAttribute('data-qd','1');s.querySelector('.qa-sb').classList.add('qdc-sb');
      if(onClose){var mo=new MutationObserver(function(){if(!s.isConnected){mo.disconnect();if(!s.hasAttribute('data-quiet'))onClose()}});mo.observe(A.root,{childList:true})}}
    return s}
  /* closed by the app (a redraw, after an action): the address stays as it is; closed by the person: back to the list */
  function closeAll(){document.querySelectorAll('.qa-sheet[data-qd]').forEach(function(n){n.setAttribute('data-quiet','1');n.remove()})}
  function detail(m,r){
    openSheet(m.name(r)+' · '+m.head(r),function(box,close){
      var st=stOf(m,r);
      box.appendChild(el('div',{class:'qdc-l1'},pill(st),m.late&&m.late(r)?el('span',{class:'qa-pill qa-p-bad'},m.key==='incidents'?'ด่วน':'เลยกำหนด'):null));
      var w=m.warn&&m.warn(r);if(w)box.appendChild(el('div',{class:'qa-note bad qdc-warn',role:'alert'},ic('warn',18),el('span',null,w)));
      /* actions first: on a phone the buttons are what people came for */
      var acts=el('div',{class:'qdc-acts'});
      (m.actions?m.actions(r):[]).filter(function(x){return !x.go||A.docOn(x.go)}).forEach(function(x){var b=el('button',{type:'button',class:'qa-btn '+(x.c||''),'data-act':x.a||x.fn||x.go},x.l);
        b.addEventListener('click',function(){runAction(m,r,x)});acts.appendChild(b)});
      if(m.edit&&m.edit(r)){var eb=el('button',{type:'button',class:'qa-btn','data-act':'edit'},ic('pencil',18),m.editLabel?m.editLabel():'แก้ไข');eb.addEventListener('click',function(){editDoc(m,r)});acts.appendChild(eb)}
      if(m.del&&m.del(r)){var db=el('button',{type:'button',class:'qa-btn danger','data-act':'delete'},ic('trash',18),'ลบร่าง');
        db.addEventListener('click',function(){ask('ลบร่างนี้?').then(function(y){if(!y)return;db.disabled=true;O().remove(m.table,r.id).then(function(){closeAll();flash('ลบแล้ว');reload(m)},function(e){db.disabled=false;flash(thErr(e))})})});acts.appendChild(db)}
      if(acts.children.length)box.appendChild(acts);
      var dl=el('dl',{class:'qdc-dl'});
      (m.show||[]).forEach(function(s){var v=s[1](r);if(v==null||v==='')return;dl.append(el('dt',null,s[0]),el('dd',null,String(v)))});
      box.appendChild(dl);
      (m.files?m.files(r):[]).forEach(function(f){if((f[1]||[]).length)box.appendChild(fileList(f[0],f[1],f[2]))});
      if(m.extra)m.extra(m,r,box);
      var hist=el('section',{class:'qdc-hist','aria-label':'ประวัติ'},el('h3',null,'ประวัติ'),el('p',{class:'qa-sm'},'กำลังโหลด…'));box.appendChild(hist);
      O().events(m.type,r.id).then(function(ev){drawHist(m,r,hist,ev||[],box)},function(){hist.lastChild.textContent='โหลดประวัติไม่สำเร็จ'});
      var cb=el('button',{type:'button',class:'qa-btn ghost qdc-close'},'ปิด');cb.addEventListener('click',close);box.appendChild(cb);
    },function(){back(m,r.id)});
  }
  function drawHist(m,r,hist,ev,box){
    hist.removeChild(hist.lastChild);
    if(!ev.length){hist.appendChild(el('p',{class:'qa-sm'},'ยังไม่มีประวัติ'));return}
    var ol=el('ol',{class:'qdc-ev'});
    ev.forEach(function(e){var from=e.from_status&&m.st[e.from_status]?m.st[e.from_status][0]:'',to=e.to_status&&m.st[e.to_status]?m.st[e.to_status][0]:'';
      var d=e.data||{},ex=[];if(d.amount!=null)ex.push(money(d.amount,1));if(d.days!=null)ex.push(d.days+' วัน');if(d.volume!=null)ex.push(d.volume+' ลบ.ม.');
      if(d.age!=null)ex.push('อายุ '+d.age+' วัน เฉลี่ย '+d.avg+(d.pass===false?' ไม่ผ่าน':d.pass?' ผ่าน':''));if(d.reviewer)ex.push('ผู้พิจารณา '+nm(d.reviewer));if(d.assignee)ex.push('มอบให้ '+nm(d.assignee));
      if(d.period_end)ex.push('สิ้นงวด '+fD(d.period_end));if(d.doc_no&&e.action==='issue')ex.push('ได้เลขที่ '+d.doc_no);
      var li=el('li',null,el('div',{class:'qdc-ev1'},el('b',null,nm(e.actor)||'ระบบ'),el('span',null,ACT[e.action]||e.action),m.key==='submittals'?el('span',{class:'qa-pill qa-p-mu'},'rev.'+(e.rev||0)):null,el('time',null,fDT(e.at))),
        from||to?el('div',{class:'qdc-ev2'},from&&to&&from!==to?'สถานะ: '+from+' เป็น '+to:'สถานะ: '+(to||from)):null,ex.length?el('div',{class:'qdc-ev2'},ex.join(' · ')):null,e.note?el('div',{class:'qdc-ev3'},'“'+e.note+'”'):null);
      if((e.files||[]).length)li.appendChild(fileList('ไฟล์ในขั้นนี้',e.files));ol.appendChild(li)});
    hist.appendChild(ol);
    /* submittal: files of earlier revisions stay openable (they live in the history) */
    if(m.oldFiles&&r.rev>0){var old={};ev.forEach(function(e){if((e.files||[]).length&&(e.rev||0)<r.rev)old[e.rev||0]=e.files});
      Object.keys(old).forEach(function(k){var fl=fileList('ไฟล์ rev.'+k,old[k]);fl.classList.add('qdc-oldrev');hist.parentNode.insertBefore(fl,hist)})}
  }
  /* files: images as thumbnails, everything else as a button that opens it */
  function fileList(label,paths,dataUrls){
    var w=el('div',{class:'qdc-files'},el('span',{class:'qdc-flab'},label));
    (paths||[]).forEach(function(p,i){
      if(dataUrls||/^data:image\//.test(p)){w.appendChild(el('img',{src:p,alt:label+' '+(i+1),class:'qdc-thumb'}));return}
      var b=el('button',{type:'button',class:'qdc-file'},ic('doc',18),'ไฟล์ '+(i+1));w.appendChild(b);
      O().file(p).then(function(bl){if(!bl){b.appendChild(el('span',{class:'qa-sm'},' (ยังไม่ได้อัปโหลด)'));return}
        var u=URL.createObjectURL(bl);if(/^image\//.test(bl.type)){var im=el('img',{src:u,alt:label+' '+(i+1),class:'qdc-thumb'});b.textContent='';b.appendChild(im)}else b.lastChild.textContent='PDF '+(i+1);
        b.addEventListener('click',function(){window.open(u,'_blank')})},function(){});
    });return w}

  /* ---------- actions ---------- */
  function runAction(m,r,x){
    if(x.go){closeAll();PREFILL=x.pre||null;location.hash='#/docs/'+x.go+'/new';return}
    if(x.fn==='issue')return simple('ออกรายงานการประชุมนี้? หลังออกแล้วแก้เนื้อหาไม่ได้',function(){return O().act('meeting_issue',{m:r.id})},m,r,'ออกรายงานแล้ว · แจ้งผู้รับผิดชอบงานแล้ว');
    if(x.fn==='snap')return simple('ดึงความคืบหน้าล่าสุดมาทับงวดร่างนี้?',function(){return O().act('claim_snapshot',{p:O().project(),period_end:r.period_end})},m,r,'ดึงความคืบหน้าแล้ว');
    if(x.fn==='cast')return castSheet(m,r);
    var fields=(x.x||[]).slice();if(x.note)fields.push({k:'note',l:x.note==='req'?'ความเห็น / เหตุผล (จำเป็น)':'ความเห็น (ไม่บังคับ)',t:'area',req:x.note==='req'});
    if(!fields.length&&!x.c&&!/approve|submit|issue|close/.test(x.a))return ask(x.l+'?').then(function(y){if(y)doAct(m,r,x,{},null)});
    if(!fields.length)return doAct(m,r,x,{},null);
    openSheet(x.l+' · '+m.name(r),function(box){var F=form(box,fields,{});
      var b=el('button',{type:'button',class:'qa-btn big '+(x.c==='danger'?'danger':'pri'),'data-ok':x.a},x.l);box.appendChild(b);
      b.addEventListener('click',function(){var v=F.values();if(v===null)return;b.disabled=true;doAct(m,r,x,v,b)})});
  }
  function doAct(m,r,x,v,b){
    return O().act(m.act,m.args(r,x.a,v)).then(function(){closeAll();flash(x.l+' แล้ว');reload(m,r.id)},function(e){if(b)b.disabled=false;flash(thErr(e))})}
  function simple(q,fn,m,r,ok){ask(q,false).then(function(y){if(y)fn().then(function(){closeAll();flash(ok);reload(m,r.id)},function(e){flash(thErr(e))})})}

  /* ---------- create / edit ---------- */
  function offText(m){return 'โครงการนี้ปิด “'+m.title+'” ไว้ · ฉบับเดิมเปิดอ่านได้ แต่สร้างใหม่ไม่ได้ · PM เปิดได้ที่ ฉัน › ตั้งค่าโครงการ › ฟีเจอร์เสริม'}
  function newDoc(m,pre){
    /* the one place every new document starts (button, calendar day, link …/new, “go” action): the switch is checked here */
    if(!A.docOn(m.key)){if(A.featKnown())flash(offText(m));else A.featReady().then(function(){if(A.docOn(m.key))newDoc(m,pre);else flash(A.featKnown()?offText(m):'ยังโหลดการตั้งค่าของโครงการไม่ได้ · ตรวจสัญญาณแล้วลองอีกครั้ง')});return}
    if(m.newForm)return m.newForm(function(id){reload(m,id)});
    openSheet((m.newLabel||'สร้าง')+' · '+m.title,function(box){
      var fs=m.fields.filter(function(f){return !f.edit}),F=form(box,fs,pre||{});
      var bar=el('div',{class:'qdc-acts'});
      (m.saves||[[null,'บันทึก','pri']]).forEach(function(s){var b=el('button',{type:'button',class:'qa-btn big '+s[2],'data-save':s[0]||'save'},s[1]);
        b.addEventListener('click',function(){var v=F.values();if(v===null)return;var er=m.check&&m.check(v);if(er){flash(er);return}
          if(m.saveTo&&s[0])v[m.saveTo]=s[0];clean(v);bar.querySelectorAll('button').forEach(function(x){x.disabled=true});
          O().insert(m.table,v).then(function(row){closeAll();flash(row&&row.doc_no?'บันทึกแล้ว · ได้เลขที่ '+row.doc_no:'บันทึกแล้ว');reload(m,row&&row.id)},
            function(e){bar.querySelectorAll('button').forEach(function(x){x.disabled=false});flash(thErr(e))})});bar.appendChild(b)});
      box.appendChild(bar);
    });
  }
  function editDoc(m,r){
    openSheet('แก้ไข · '+m.name(r),function(box){
      var fs=m.fields.filter(function(f){return !f.create&&f.t!=='hidden'&&(!f.edit||can('sf_manage'))}),F=form(box,fs,r);
      var b=el('button',{type:'button',class:'qa-btn pri big','data-save':'edit'},'บันทึกการแก้ไข');box.appendChild(b);
      b.addEventListener('click',function(){var v=F.values();if(v===null)return;var er=m.check&&m.check(v);if(er){flash(er);return}clean(v);b.disabled=true;
        O().update(m.table,r.id,v).then(function(){closeAll();flash('บันทึกแล้ว');reload(m,r.id)},function(e){b.disabled=false;flash(thErr(e))})});
    });
  }
  function clean(v){Object.keys(v).forEach(function(k){if(v[k]===undefined)delete v[k]})}

  /* ---------- form builder ---------- */
  function form(box,fields,init){
    var F={},deps=[];
    fields.forEach(function(f){var x=field(f,init,F);if(!x)return;F[f.k]=x;if(x.node)box.appendChild(x.node);if(f.dep)deps.push(f)});
    deps.forEach(function(f){var src=F[f.dep];if(src&&src.input)src.input.addEventListener('change',function(){F[f.k].redraw(src.get())});F[f.k].redraw(src?src.get():'')});
    return {values:function(){var v={},bad=null;fields.forEach(function(f){var x=F[f.k];if(!x)return;var val=x.get();
      if(f.req&&(val==null||val===''||(Array.isArray(val)&&!val.length))&&!bad){bad=f;flash('กรอก “'+f.l+'” ก่อน');try{(x.input||x.node).focus()}catch(e){}}v[f.k]=val});return bad?null:v}};
  }
  function lab(f,inp,extra){var n=el('label',{class:'qa-field','data-f':f.k},el('span',null,f.l+(f.req?' *':'')),inp);if(extra)n.appendChild(extra);if(f.help)n.appendChild(el('span',{class:'qa-sm qdc-help'},f.help));return n}
  function field(f,init,F){
    var v=init[f.k]!==undefined&&init[f.k]!==null?init[f.k]:(typeof f.def==='function'?f.def():f.def);
    var inp,node;
    switch(f.t){
      case 'hidden':return {get:function(){return v||null}};
      case 'text':inp=el('input',{type:'text',value:v==null?'':v,placeholder:f.ph||null,'aria-label':f.l});
        if(f.quick){var qb=el('div',{class:'qa-chips qdc-quick'});f.quick.forEach(function(q){var b=el('button',{type:'button',class:'qa-chip'},q[0]);
          b.addEventListener('click',function(){inp.value=q[0];var rh=F.rain_hours;if(rh&&rh.input&&q[1]!=null&&(!+rh.input.value||!q[1]))rh.input.value=q[1]});qb.appendChild(b)});node=lab(f,inp,qb)}
        return {node:node||lab(f,inp),input:inp,get:function(){return inp.value.trim()}};
      case 'area':inp=el('textarea',{placeholder:f.ph||null,'aria-label':f.l});inp.value=v==null?'':v;return {node:lab(f,inp),input:inp,get:function(){return inp.value.trim()}};
      case 'num':inp=el('input',{type:'number',inputmode:'decimal',step:'any',value:v==null?'':v,'aria-label':f.l});
        return {node:lab(f,inp),input:inp,get:function(){var n=num(inp.value);return n==null?null:(f.int?Math.round(n):n)}};
      case 'date':inp=el('input',{type:'date',value:v?String(v).slice(0,10):'','aria-label':f.l});return {node:lab(f,inp),input:inp,get:function(){return inp.value||null}};
      case 'dt':inp=el('input',{type:'datetime-local',value:v?localDT(v):localDT(f.defH?new Date(Date.now()+f.defH*36e5).toISOString():null),'aria-label':f.l});
        return {node:lab(f,inp),input:inp,get:function(){return inp.value?new Date(inp.value).toISOString():null}};
      case 'sel':inp=el('select',{'aria-label':f.l});f.opts.forEach(function(o){inp.appendChild(el('option',{value:o[0]},o[1]))});if(v!=null)inp.value=v;return {node:lab(f,inp),input:inp,get:function(){return inp.value}};
      case 'chk':inp=el('input',{type:'checkbox',checked:v?true:null});node=el('label',{class:'qdc-chk','data-f':f.k},inp,el('span',null,f.l));return {node:node,input:inp,get:function(){return inp.checked}};
      case 'member':inp=el('select',{'aria-label':f.l},el('option',{value:''},'— ไม่ระบุ —'));
        people().then(function(ps){var list=f.perm?ps.filter(function(p){return holds(p,f.perm)}):ps;if(!list.length)list=ps;
          list.forEach(function(p){inp.appendChild(el('option',{value:p.id},(p.name||p.email||'สมาชิก')+(p.id===me()?' (ฉัน)':'')))});if(v)inp.value=v});
        return {node:lab(f,inp),input:inp,get:function(){return inp.value||null}};
      case 'ref':inp=el('select',{'aria-label':f.l},el('option',{value:''},'— ไม่อ้างอิง —'));
        O().schema().then(function(s){if(f.min&&!(s>=f.min))return;return O().list(f.from,{}).then(function(rows){(rows||[]).forEach(function(x){inp.appendChild(el('option',{value:x.id},f.lab(x)))});if(v)inp.value=v})}).catch(function(){});
        return {node:lab(f,inp),input:inp,get:function(){return inp.value||null}};
      case 'req':inp=el('select',{'aria-label':f.l},el('option',{value:''},'— ไม่ผูก —'));var wn=el('span',{class:'qdc-reqwarn',role:'status'});
        var RQ=(window.__qcOnline&&window.__qcOnline.requests&&window.__qcOnline.requests())||[];
        RQ.filter(function(q){return q.status!=='cancelled'}).forEach(function(q){inp.appendChild(el('option',{value:q.id},(q.title||'ใบขอตรวจ')+' · '+reqSt(q)))});if(v)inp.value=v;
        var upd=function(){var q=reqOf(inp.value);wn.textContent=q&&q.status!=='passed'?'ใบขอตรวจนี้ยังไม่ผ่าน ('+reqSt(q)+') ผู้อนุมัติจะยังอนุญาตให้เทไม่ได้':(inp.value?'':'ไม่ผูกใบขอตรวจ: ผู้อนุมัติจะเห็นคำเตือน')};inp.addEventListener('change',upd);upd();
        return {node:lab(f,inp,wn),input:inp,get:function(){return inp.value||null}};
      case 'task':case 'tasks':return taskField(f,v);
      case 'files':return filesField(f,v);
      case 'rows':return rowsField(f,v);
      case 'checklist':var wrap=el('fieldset',{class:'qdc-checks','data-f':f.k},el('legend',null,f.l)),cur=Object.assign({},v||{});
        return {node:wrap,redraw:function(t){var keep={};wrap.querySelectorAll('.qdc-chk').forEach(function(n){n.remove()});
          (f.lists[t]||[]).forEach(function(lbl){var c=el('input',{type:'checkbox',checked:cur[lbl]?true:null});c.addEventListener('change',function(){cur[lbl]=c.checked});keep[lbl]=1;wrap.appendChild(el('label',{class:'qdc-chk'},c,el('span',null,lbl)))});
          Object.keys(cur).forEach(function(k){if(!keep[k])delete cur[k]})},get:function(){var o={};Object.keys(cur).forEach(function(k){if(cur[k])o[k]=true});return o}};
    }
    return null;
  }
  function taskField(f,v){var many=f.t==='tasks',sel=many?(v||[]).slice():v||null;
    var w=el('div',{class:'qa-field','data-f':f.k},el('span',null,f.l));
    if(!A.planOn()){w.appendChild(el('span',{class:'qa-sm'},'โครงการนี้ยังไม่มีแผนงาน'));return {node:w,get:function(){return many?[]:null}}}
    var inp=el('select',{'aria-label':f.l},el('option',{value:''},many?'— เพิ่มงาน —':'— ไม่ผูก —')),tray=el('div',{class:'qdc-tags'});w.append(inp,tray);var NAME={};
    function draw(){tray.textContent='';if(!many)return;sel.forEach(function(id){var x=el('button',{type:'button',class:'qa-chip on','aria-label':'เอาออก '+(NAME[id]||id)},NAME[id]||id,ic('x',14));
      x.addEventListener('click',function(){sel=sel.filter(function(y){return y!==id});draw()});tray.appendChild(x)})}
    A.planData().then(function(Dp){Dp.ts.filter(function(t){var x=Dp.S.R[t.id];return x&&!x.sum}).forEach(function(t){NAME[t.id]=(t.wbs?t.wbs+' ':'')+t.name;inp.appendChild(el('option',{value:t.id},NAME[t.id]))});if(!many&&sel)inp.value=sel;draw()}).catch(function(){});
    inp.addEventListener('change',function(){if(!many){sel=inp.value||null;return}if(inp.value&&sel.indexOf(inp.value)<0)sel.push(inp.value);inp.value='';draw()});
    return {node:w,input:inp,get:function(){return many?sel.slice():sel}}}
  function filesField(f,v){var list=(v||[]).slice(),busy=0;
    var w=el('div',{class:'qa-field qdc-ff','data-f':f.k},el('span',null,f.l+(f.req?' *':''))),tray=el('div',{class:'qdc-files'});
    var fi=el('input',{type:'file',accept:f.img?'image/*':'image/*,application/pdf',multiple:true,hidden:true,'aria-label':f.l});
    var add=el('label',{class:'qa-btn sm qdc-attach'},ic(f.img?'camera':'plus',18),f.img?'ถ่าย / เลือกรูป':'แนบไฟล์',fi);
    function draw(){tray.textContent='';list.forEach(function(p,i){var x=el('button',{type:'button',class:'qdc-file','aria-label':'เอาไฟล์ '+(i+1)+' ออก'},ic('doc',16),'ไฟล์ '+(i+1),ic('x',14));
      x.addEventListener('click',function(){list.splice(i,1);draw()});tray.appendChild(x)});if(busy)tray.appendChild(el('span',{class:'qa-sm'},'กำลังแนบ '+busy+' ไฟล์…'))}
    /* sheets of the project's drawing set as attachments (a question about a drawing, a submittal …) */
    var ds=!f.img&&A.drawsetCount()?el('button',{type:'button',class:'qa-btn sm qdc-ds'},ic('drawing',18),'จากชุดแบบ'):null;
    if(ds)ds.addEventListener('click',function(){ds.disabled=true;A.drawsetFiles({multi:true,title:'แนบแผ่นแบบ'}).then(function(fs){ds.disabled=false;put(fs)},function(){ds.disabled=false;flash('เปิดชุดแบบไม่สำเร็จ')})});
    fi.addEventListener('change',function(){var fs=[].slice.call(fi.files||[]);fi.value='';put(fs)});
    function put(fs){busy+=fs.length;draw();
      fs.forEach(function(file){(/^image\//.test(file.type)?A.shrink(file):Promise.resolve(file)).then(function(b){return O().attach(b)}).then(function(p){busy--;list.push(p);draw()},function(){busy--;draw();flash('แนบไฟล์ไม่สำเร็จ (ไฟล์ใหญ่เกิน 20 MB?)')})})}
    w.append(add,ds||'',tray);draw();return {node:w,input:fi,get:function(){if(busy){flash('รอให้แนบไฟล์เสร็จก่อน');return f.req?null:list.slice()}return list.slice()}}}
  function rowsField(f,v){var rows=(v||[]).map(function(x){return Object.assign({},x)});
    var w=el('fieldset',{class:'qdc-rowsf','data-f':f.k},el('legend',null,f.l)),body=el('div',{class:'qdc-rowsb'}),FIRMS=null;
    var add=el('button',{type:'button',class:'qa-btn sm ghost'},ic('plus',16),'เพิ่มแถว');
    function blank(){var o={};f.cols.forEach(function(c){o[c.k]=c.def!==undefined?c.def:(c.t==='num'?'':'')});return o}
    function draw(){body.textContent='';rows.forEach(function(r,i){var line=el('div',{class:'qdc-rowl'});
      f.cols.forEach(function(c){var inp;
        if(c.t==='chk'){inp=el('input',{type:'checkbox',checked:r[c.k]!==false&&r[c.k]?true:null});inp.addEventListener('change',function(){r[c.k]=inp.checked});line.appendChild(el('label',{class:'qdc-chk sm'},inp,el('span',null,c.l)));return}
        if(c.t==='sel'){inp=el('select',{'aria-label':c.l+' แถว '+(i+1)},el('option',{value:''},c.l));c.opts.forEach(function(o){inp.appendChild(el('option',{value:o[0]},o[1]))});inp.value=r[c.k]||''}
        else inp=el('input',{type:c.t==='num'?'number':'text',inputmode:c.t==='num'?'decimal':null,placeholder:c.l,'aria-label':c.l+' แถว '+(i+1),value:r[c.k]==null?'':r[c.k],list:c.list&&FIRMS?'qdc-firms':null});
        inp.style.flex=String(c.w||1);inp.addEventListener('input',function(){r[c.k]=inp.value});inp.addEventListener('change',function(){r[c.k]=inp.value});line.appendChild(inp)});
      var x=el('button',{type:'button',class:'qa-ib qdc-rm','aria-label':'ลบแถว '+(i+1)},ic('trash',18));x.addEventListener('click',function(){rows.splice(i,1);draw()});line.appendChild(x);body.appendChild(line)})}
    add.addEventListener('click',function(){rows.push(blank());draw();var l=body.lastChild&&body.lastChild.querySelector('input,select');if(l)l.focus()});
    if(f.cols.some(function(c){return c.list})&&A.W.firms)Promise.resolve(A.W.firms()).then(function(x){if(!x||!(x.firms||[]).length)return;FIRMS=x.firms;var dl=el('datalist',{id:'qdc-firms'});x.firms.forEach(function(fm){dl.appendChild(el('option',{value:fm.name}))});w.appendChild(dl);draw()}).catch(function(){});
    w.append(body,add);draw();
    return {node:w,get:function(){return rows.filter(function(r){return f.cols.some(function(c){return c.t!=='chk'&&String(r[c.k]==null?'':r[c.k]).trim()!==''})}).map(function(r){var o={};
      f.cols.forEach(function(c){var x=r[c.k];if(c.t==='num'){x=num(x);if(x!=null&&c.int)x=Math.round(x)}else if(c.t==='chk')x=x!==false&&!!x;else x=String(x==null?'':x).trim();o[c.k]=x});return o})}}}

  /* ---------- daily: month calendar (days without a report are grey) + this week's manpower ---------- */
  var MONTH={};
  function dailyCalendar(box,rows){var pk=O().project(),mo=MONTH[pk]||A.today().slice(0,7);MONTH[pk]=mo;
    var by={};rows.forEach(function(r){by[String(r.day).slice(0,10)]=r});
    var cal=el('div',{class:'qa-card qdc-cal'});box.appendChild(cal);
    var wk=addDays(A.today(),-((new Date(A.today()+'T00:00:00').getDay()+6)%7)),wsum=0,wdays=0;
    for(var i=0;i<7;i++){var r0=by[addDays(wk,i)];if(r0){wsum+=r0.manpower_total||0;wdays++}}
    function draw(){cal.textContent='';var y=+mo.slice(0,4),mm=+mo.slice(5,7),first=new Date(y,mm-1,1),days=new Date(y,mm,0).getDate();
      var pv=el('button',{type:'button',class:'qa-ib','aria-label':'เดือนก่อน'},ic('arrow-left',20)),nx=el('button',{type:'button',class:'qa-ib','aria-label':'เดือนถัดไป'},ic('arrow-right',20));
      pv.addEventListener('click',function(){var d=new Date(y,mm-2,1);mo=isoDay(d).slice(0,7);MONTH[pk]=mo;draw()});nx.addEventListener('click',function(){var d=new Date(y,mm,1);mo=isoDay(d).slice(0,7);MONTH[pk]=mo;draw()});
      cal.appendChild(el('div',{class:'qdc-calh'},pv,el('b',null,first.toLocaleDateString('th-TH',{month:'long',year:'numeric'})),nx));
      var g=el('div',{class:'qdc-calg',role:'grid'});['จ','อ','พ','พฤ','ศ','ส','อา'].forEach(function(d){g.appendChild(el('span',{class:'qdc-dow'},d))});
      for(var k=0;k<(first.getDay()+6)%7;k++)g.appendChild(el('span'));
      for(var d=1;d<=days;d++){(function(ds){var r=by[ds],fut=ds>A.today();
        var b=el('button',{type:'button',class:'qdc-day'+(r?(r.status==='approved'?' ok':' has'):'')+(ds===A.today()?' today':''),'data-day':ds,disabled:fut&&!r?true:null,'aria-label':fD(ds)+(r?(r.status==='approved'?' อนุมัติแล้ว':' มีรายงาน'):' ยังไม่มีรายงาน')},String(+ds.slice(8)));
        b.addEventListener('click',function(){if(r)go(D.daily,r.id);else if(can('dr_edit'))newDoc(D.daily,{day:ds});else flash('ยังไม่มีรายงานของวันนี้')});g.appendChild(b)})(mo+'-'+pad2(d))}
      cal.appendChild(g);cal.appendChild(el('div',{class:'qa-sm qdc-calf'},'สัปดาห์นี้: กำลังคนรวม '+wsum+' แรง'+(wdays?' (เฉลี่ย '+Math.round(wsum/wdays)+' คน/วัน จาก '+wdays+' วัน)':'')))}
    draw()}

  /* ---------- concrete: cylinder sets ---------- */
  function cylindersDue(box){O().list('concrete_samples',{order:'due_on',asc:true}).then(function(ss){if(!box.isConnected)return;
    var lim=addDays(A.today(),7),due=(ss||[]).filter(function(s){return !s.tested_on&&s.due_on<=lim});if(!due.length)return;
    var c=el('div',{class:'qa-note warn qdc-due',id:'qdc-due'},el('b',null,'ลูกปูนครบกำหนดทดสอบภายใน 7 วัน: '+due.length+' ชุด'));
    due.slice(0,8).forEach(function(s){var r=(CACHE.concrete||[]).filter(function(p){return p.id===s.permit_id})[0];var a=el('button',{type:'button',class:'qdc-link'},(r?r.doc_no+' '+r.location:'')+' · อายุ '+s.age_days+' วัน · ครบ '+fD(s.due_on)+(late(s.due_on)?' (เลยกำหนด)':''));
      a.addEventListener('click',function(){go(D.concrete,s.permit_id)});c.appendChild(a)});box.insertBefore(c,box.firstChild)},function(){})}
  function samples(m,r,box){if(r.status!=='approved'&&r.status!=='poured')return;
    var sec=el('section',{class:'qdc-samples','aria-label':'ลูกปูน'},el('h3',null,'ลูกปูน'));box.appendChild(sec);
    O().list('concrete_samples',{eq:{permit_id:r.id},order:'due_on',asc:true}).then(function(ss){
      if(!(ss||[]).length){sec.appendChild(el('p',{class:'qa-sm'},can('cc_test')?'ยังไม่ได้เก็บลูกปูน · กด “เก็บลูกปูน”':'ยังไม่ได้เก็บลูกปูน'));return}
      ss.forEach(function(s){var card=el('div',{class:'qa-card qdc-set','data-set':s.id});
        card.appendChild(el('div',{class:'qdc-l1'},el('b',null,(s.set_label?s.set_label+' · ':'')+'อายุ '+s.age_days+' วัน'),el('span',{class:'qa-sm'},'ครบ '+fD(s.due_on)),
          s.pass===true?el('span',{class:'qa-pill qa-p-ok'},'ผ่าน'):s.pass===false?el('span',{class:'qa-pill qa-p-bad'},'ไม่ผ่าน'):(late(s.due_on)?el('span',{class:'qa-pill qa-p-bad'},'เลยกำหนดทดสอบ'):el('span',{class:'qa-pill qa-p-mu'},'รอผล'))));
        card.appendChild(el('div',{class:'qa-sm'},'ต้องการ '+(s.target!=null?(+s.target)+' '+r.fc_unit:'ไม่กำหนด')+(s.avg_strength!=null?' · เฉลี่ย '+(+s.avg_strength)+' · ต่ำสุด '+(+s.min_strength):'')+(s.lab?' · '+s.lab:'')));
        if(can('cc_test')){var ins=[],row=el('div',{class:'qdc-str'});for(var i=0;i<(s.specimens||3);i++){var x=el('input',{type:'number',inputmode:'decimal',step:'any','aria-label':'ก้อนที่ '+(i+1),placeholder:'ก้อน '+(i+1),value:s.strengths&&s.strengths[i]!=null?s.strengths[i]:''});ins.push(x);row.appendChild(x)}
          var lb=el('input',{type:'text',placeholder:'ห้องแล็บ','aria-label':'ห้องแล็บ',value:s.lab||''}),sv=el('button',{type:'button',class:'qa-btn sm pri'},'บันทึกผล');row.append(lb,sv);card.appendChild(row);
          sv.addEventListener('click',function(){var vs=ins.map(function(x){return num(x.value)});if(vs.some(function(x){return x==null||x<0})){flash('ใส่กำลังอัดให้ครบทุกก้อน');return}sv.disabled=true;
            O().update('concrete_samples',s.id,{strengths:vs,lab:lb.value.trim()}).then(function(n){flash(n&&n.pass===false?'บันทึกแล้ว · ไม่ผ่าน แจ้งผู้อนุมัติแล้ว':'บันทึกผลแล้ว');closeAll();go(m,r.id)},function(e){sv.disabled=false;flash(thErr(e))})})}
        else if(s.strengths)card.appendChild(el('div',{class:'qa-sm'},'ผลรายก้อน: '+s.strengths.join(', ')));
        sec.appendChild(card)})},function(){sec.appendChild(el('p',{class:'qa-sm'},'โหลดลูกปูนไม่สำเร็จ'))})}
  function castSheet(m,r){openSheet('เก็บลูกปูน · '+r.doc_no,function(box){
    var F=form(box,[{k:'cast',l:'วันที่เก็บ',t:'date',req:1,def:(r.poured_at||A.today()).slice(0,10)},{k:'label',l:'ชื่อชุด (ไม่บังคับ)',t:'text',ph:'เช่น รถคันที่ 3'},{k:'n',l:'จำนวนก้อนต่อชุด',t:'num',def:3,int:1},{k:'ages',l:'อายุทดสอบ (วัน)',t:'text',def:'7, 28'}],{});
    var b=el('button',{type:'button',class:'qa-btn pri big','data-ok':'cast'},'สร้างชุดลูกปูน');box.appendChild(b);
    b.addEventListener('click',function(){var v=F.values();if(!v)return;var ages=String(v.ages||'').split(/[^0-9]+/).filter(Boolean).map(Number);if(!ages.length){flash('ใส่อายุทดสอบ');return}b.disabled=true;
      O().act('cast_cylinders',{p_permit:r.id,p_cast:v.cast,p_label:v.label||'',p_specimens:v.n||3,p_ages:ages}).then(function(n){closeAll();flash('สร้างชุดลูกปูน '+n+' ชุดแล้ว');go(m,r.id)},function(e){b.disabled=false;flash(thErr(e))})})})}

  /* ---------- meetings: items, carried actions, my actions ---------- */
  var KIND={agenda:'วาระ',info:'แจ้งเพื่อทราบ',decision:'มติ',action:'งานที่ต้องทำ'},AST={open:['ค้าง','fix'],done:['เสร็จ','ok'],dropped:['ไม่ทำแล้ว','mu'],carried:['ยกไปครั้งถัดไป','re']};
  function meetingItems(m,r,box){var sec=el('section',{class:'qdc-items','aria-label':'รายการในที่ประชุม'},el('h3',null,'วาระและงาน'));box.appendChild(sec);
    var editable=r.status==='draft'&&can('mt_manage');
    O().list('meeting_items',{eq:{meeting_id:r.id},order:'ord',asc:true}).then(function(items){items=items||[];
      var carried=items.filter(function(i){return i.carried_from}),own=items.filter(function(i){return !i.carried_from});
      if(carried.length){sec.appendChild(el('div',{class:'qa-sec'},el('span',null,'งานยกมาจากครั้งก่อน ('+carried.length+')')));carried.forEach(function(i){sec.appendChild(itemCard(i,editable,r,m))})}
      own.forEach(function(i){sec.appendChild(itemCard(i,editable,r,m))});
      if(!items.length)sec.appendChild(el('p',{class:'qa-sm'},'ยังไม่มีรายการ'));
      if(editable){var add=el('button',{type:'button',class:'qa-btn','data-act':'add-item'},ic('plus',18),'เพิ่มรายการ');add.addEventListener('click',function(){addItem(m,r,items)});sec.appendChild(add)}
    },function(){sec.appendChild(el('p',{class:'qa-sm'},'โหลดรายการไม่สำเร็จ'))})}
  function itemCard(i,editable,r,m){var c=el('div',{class:'qa-card qdc-item','data-item':i.id});
    var age=i.carried_from?Math.max(0,Math.round((Date.now()-new Date(r.held_at).getTime())/864e5)):0;
    c.appendChild(el('div',{class:'qdc-l1'},el('span',{class:'qa-pill qa-p-mu'},KIND[i.kind]||i.kind),i.kind==='action'&&i.status?pill(AST[i.status]):null,i.topic?el('b',null,i.topic):null));
    c.appendChild(el('div',null,i.body));
    var who=i.owner_id?nm(i.owner_id):i.owner_name;
    if(i.kind==='action')c.appendChild(el('div',{class:'qa-sm'},[who?'ผู้รับผิดชอบ '+who:'',i.due_date?'ภายใน '+fD(i.due_date)+(i.status==='open'&&late(i.due_date)?' (เลยกำหนด)':''):'',i.origin_id?'ยกมาแล้ว '+age+' วัน':'',i.done_note?'“'+i.done_note+'”':''].filter(Boolean).join(' · ')));
    var bar=el('div',{class:'qdc-acts sm'});
    if(i.kind==='action'&&i.status&&i.status!=='carried'&&(i.owner_id===me()||can('mt_manage'))){
      (i.status==='open'?[['done','เสร็จแล้ว','pri'],['dropped','ไม่ทำแล้ว','']]:[['open','เปิดใหม่','']]).forEach(function(x){var b=el('button',{type:'button',class:'qa-btn sm '+x[2],'data-st':x[0]},x[1]);
        b.addEventListener('click',function(){b.disabled=true;O().act('action_update',{p_item:i.id,p_status:x[0],p_note:''}).then(function(){closeAll();flash('อัปเดตแล้ว');go(m,r.id)},function(e){b.disabled=false;flash(thErr(e))})});bar.appendChild(b)})}
    if(editable&&!i.carried_from){var d=el('button',{type:'button',class:'qa-btn sm ghost','aria-label':'ลบรายการ'},ic('trash',16),'ลบ');
      d.addEventListener('click',function(){ask('ลบรายการนี้?').then(function(y){if(y)O().remove('meeting_items',i.id).then(function(){closeAll();go(m,r.id)},function(e){flash(thErr(e))})})});bar.appendChild(d)}
    if(bar.children.length)c.appendChild(bar);return c}
  function addItem(m,r,items){openSheet('เพิ่มรายการ · ครั้งที่ '+r.meeting_no,function(box){
    var F=form(box,[{k:'kind',l:'ชนิด',t:'sel',opts:opts(KIND),def:'action'},{k:'topic',l:'หัวข้อ',t:'text'},{k:'body',l:'รายละเอียด',t:'area',req:1},{k:'owner_id',l:'ผู้รับผิดชอบ (สมาชิก)',t:'member'},
      {k:'owner_name',l:'หรือผู้รับผิดชอบภายนอก',t:'text',ph:'เช่น ผู้แทนเจ้าของ'},{k:'due_date',l:'กำหนดเสร็จ',t:'date'}],{});
    var b=el('button',{type:'button',class:'qa-btn pri big','data-ok':'item'},'เพิ่ม');box.appendChild(b);
    b.addEventListener('click',function(){var v=F.values();if(!v)return;v.meeting_id=r.id;v.ord=items.reduce(function(a,i){return Math.max(a,i.ord||0)},0)+1;if(v.kind!=='action'){v.owner_id=null;v.due_date=null}clean(v);b.disabled=true;
      O().insert('meeting_items',v).then(function(){closeAll();flash('เพิ่มแล้ว');go(m,r.id)},function(e){b.disabled=false;flash(thErr(e))})})})}
  function myActions(box){O().list('meeting_items',{eq:{owner_id:me(),kind:'action',status:'open'},order:'due_date',asc:true}).then(function(items){if(!box.isConnected||!(items||[]).length)return;
    var c=el('div',{class:'qa-note info qdc-mine',id:'qdc-myact'},el('b',null,'งานจากที่ประชุมของฉัน ('+items.length+')'));
    items.forEach(function(i){var mt=(CACHE.meetings||[]).filter(function(x){return x.id===i.meeting_id})[0];var b=el('button',{type:'button',class:'qdc-link'},i.body.slice(0,80)+(i.due_date?' · ภายใน '+fD(i.due_date):'')+(mt?' · ครั้งที่ '+mt.meeting_no:''));
      b.addEventListener('click',function(){go(D.meetings,i.meeting_id)});c.appendChild(b)});box.insertBefore(c,box.firstChild)},function(){})}

  /* ---------- claims: lines, totals, retention ---------- */
  function claimLines(m,r,box){var sec=el('section',{class:'qdc-claim','aria-label':'รายการงานในงวด'},el('h3',null,'รายการงาน'));box.appendChild(sec);
    var ed=r.status==='draft'&&can('pay_claim'),gross=+r.gross||0,prev=+r.previous||0,thisP=r.status==='certified'?+r.certified_amount:gross-prev,ret=thisP*(+r.retention_pct||0)/100;
    var sum=el('dl',{class:'qdc-dl qdc-sumdl'});[['มูลค่างานสะสม',money(gross)],['หัก เบิกแล้วงวดก่อน',money(prev)],['งวดนี้'+(r.status==='certified'?' (รับรองแล้ว)':''),money(thisP)],['หัก เงินประกัน '+(+r.retention_pct||0)+'%',money(ret)],['ยอดเบิก',money(thisP-ret)]]
      .forEach(function(x){sum.append(el('dt',null,x[0]),el('dd',null,x[1]))});sec.appendChild(sum);
    if(ed){var rp=el('input',{type:'number',step:'any',value:+r.retention_pct||0,'aria-label':'เงินประกัน %'}),rb=el('button',{type:'button',class:'qa-btn sm'},'บันทึก');
      rb.addEventListener('click',function(){rb.disabled=true;O().update('pay_claims',r.id,{retention_pct:num(rp.value)||0}).then(function(){closeAll();go(m,r.id)},function(e){rb.disabled=false;flash(thErr(e))})});
      sec.appendChild(el('label',{class:'qdc-inline'},el('span',null,'เงินประกัน %'),rp,rb))}
    var wrap=el('div',{class:'qdc-tblw'});sec.appendChild(wrap);
    O().list('pay_claim_lines',{noProject:true,eq:{claim_id:r.id},order:'position',asc:true}).then(function(ls){
      var t=el('table',{class:'qdc-tbl'},el('thead',null,el('tr',null,el('th',null,'WBS'),el('th',null,'งาน'),el('th',null,'มูลค่า'),el('th',null,'% ก่อน'),el('th',null,'% งวดนี้'),el('th',null,'สะสม')))),tb=el('tbody');t.appendChild(tb);
      (ls||[]).forEach(function(l){var pc;if(ed){pc=el('input',{type:'number',step:'any',min:0,max:100,value:+l.pct,'aria-label':'% งวดนี้ '+l.name,class:'qdc-pct'});
          pc.addEventListener('change',function(){var v=Math.max(0,Math.min(100,num(pc.value)||0));O().update('pay_claim_lines',{claim_id:r.id,task_id:l.task_id},{pct:v}).then(function(){closeAll();go(m,r.id)},function(e){flash(thErr(e))})})}
        tb.appendChild(el('tr',null,el('td',null,l.wbs||''),el('td',null,l.name),el('td',{class:'n'},(+l.value).toLocaleString('th-TH')),el('td',{class:'n'},(+l.prev_pct)+'%'),el('td',{class:'n'},pc||(+l.pct)+'%'),el('td',{class:'n'},(+(l.amount!=null?l.amount:l.value*l.pct/100)).toLocaleString('th-TH',{maximumFractionDigits:2}))))});
      if(!(ls||[]).length)wrap.appendChild(el('p',{class:'qa-sm'},'ไม่มีงานที่มีมูลค่าในแผน (ใส่มูลค่างานในแผนงานก่อน)'));else wrap.appendChild(t)},function(){wrap.appendChild(el('p',{class:'qa-sm'},'โหลดรายการไม่สำเร็จ'))})}

  /* ---------- warranty: unit links (staff) ---------- */
  function warrantyLinks(box){if(!can('wt_manage'))return;var c=el('details',{class:'qa-card qdc-wl'},el('summary',null,'ลิงก์แจ้งซ่อมของแต่ละยูนิต'));box.insertBefore(c,box.firstChild);
    var body=el('div');c.appendChild(body);
    c.addEventListener('toggle',function(){if(!c.open||body.children.length)return;load()});
    function load(){body.textContent='';O().list('warranty_links',{}).then(function(ls){
      body.appendChild(el('p',{class:'qa-sm'},'ส่งลิงก์ให้เจ้าของบ้าน/ห้องเพื่อแจ้งซ่อมได้โดยไม่ต้องมีบัญชี (หน้าแจ้งซ่อมสำหรับเจ้าของยังไม่เปิดในแอปรุ่นนี้)'));
      (ls||[]).forEach(function(l){var off=!!l.revoked_at||new Date(l.expires_at)<new Date(),url=location.origin+location.pathname+'?mode=online&w='+l.token;
        var rw=el('div',{class:'qdc-kv'},el('span',null,el('b',null,l.unit_label),' · '+(off?(l.revoked_at?'เพิกถอนแล้ว':'หมดอายุ'):'ใช้ได้ถึง '+fD(l.expires_at))),off?null:el('input',{type:'text',readonly:true,value:url,'aria-label':'ลิงก์ของ '+l.unit_label,class:'qdc-url'}));
        if(!off){var x=el('button',{type:'button',class:'qa-btn sm ghost'},'เพิกถอน');x.addEventListener('click',function(){ask('เพิกถอนลิงก์ของ '+l.unit_label+'?').then(function(y){if(y)O().update('warranty_links',{token:l.token},{revoked_at:new Date().toISOString()}).then(load,function(e){flash(thErr(e))})})});rw.appendChild(x)}
        body.appendChild(rw)});
      var u=el('input',{type:'text',placeholder:'บ้านเลขที่ / ห้อง','aria-label':'ยูนิตใหม่'}),b=el('button',{type:'button',class:'qa-btn sm pri'},'สร้างลิงก์');
      b.addEventListener('click',function(){if(!u.value.trim()){flash('ใส่ชื่อยูนิต');return}b.disabled=true;O().insert('warranty_links',{unit_label:u.value.trim()}).then(load,function(e){b.disabled=false;flash(thErr(e))})});
      body.appendChild(el('div',{class:'qdc-inline'},u,b))},function(e){body.appendChild(el('p',{class:'qa-sm'},thErr(e)))})}}

  return {docTypes:docTypes};
};
