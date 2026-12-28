/* Reports in the new front end: the library (J17-1, JD-9) and one report to read (J17-2). The report itself is made on the
   inspection pages (pwa-ui2-jobs.js); the full form (index.html) opens only for what those pages cannot do. */
window.QAui2reports=function(A){
  'use strict';
  var el=A.el,V=A.VIEWS,RES={ok:'ผ่าน',fix:'ต้องแก้',bad:'ไม่ผ่าน',na:'ไม่เกี่ยวข้อง'},KIND='all',Q='';
  function its(d){return (d.data.items||[]).filter(function(i){return !A.blankRow(i)})}
  function signed(d){var g=d.data.sign||{};return !!(g.done||(g.inspector&&g.inspector.img))}
  function state(d){
    var l=its(d),left=l.filter(function(i){return !i.res}).length,open=l.map(function(i){return A.findItem(d.id,i.id)}).filter(function(x){return x&&x.st.open});
    if(!signed(d))return [left||!l.length?'blu':'ora',left||!l.length?'กำลังตรวจ':'รอลงนาม'];
    return !open.length?['grn','ผ่าน']:open.some(function(x){return x.it.res==='bad'})?['red','ไม่ผ่าน']:open.every(function(x){return x.st.k==='re'})?['pur','รอตรวจซ้ำ']:['ora','ต้องแก้']}
  function docLine(d,go){var m=d.data.meta||{},n=A.u.line(go?function(){go(d)}:'#/reports/view/'+encodeURIComponent(d.id),m.docno||A.docTitle(d.data),state(d),A.u.dot(m.docno?m.reqTitle||m.work:null,m.date&&A.fmtDate(m.date),d.shared?A.W.nameOf(d.owner||d.data._owner):null));n.setAttribute('data-doc',d.id);return n}
  function notices(d){var by={},t=d.data.ntf||{};Object.keys(t).forEach(function(k){var n=t[k].n;if(n)(by[n]=by[n]||{n:n,at:t[k].at,ct:t[k].ct,ids:[]}).ids.push(k)});return Object.keys(by).map(function(k){return by[k]})}

  V.reports=function(what,id){
    if(what==='view')return view(id);
    var U=A.u,M=A.M,p=U.page({title:'คลังรายงาน',sub:(A.ui2.project()||{}).name||'',back:['โครงการ','#/']}),q=el('input',{type:'search',value:Q,placeholder:'เลขรายงาน ชื่องาน หรือเลขจุด'}),box=el('div',{class:'u2-list'});
    q.addEventListener('input',function(){Q=q.value;list()});
    p.add(U.field('ค้นหา',q),U.choice('ประเภท',[['all','ทั้งหมด'],['rep','ผลตรวจ'],['fix','ใบแจ้งแก้'],['open','มีจุดค้าง']],KIND,function(v){KIND=v;list()}),box);
    if(A.can('ins_assign')||A.can('mem_manage')||A.can('pl_edit'))p.add(U.line('#/weekly','ส่งรายงานให้เจ้าของงาน',null,'สรุปสัปดาห์ · พิมพ์ PDF'));
    p.add(U.btn('จัดการหลายฉบับ · โฟลเดอร์ · ส่งออก','',function(){window.__qcHome.list()}));
    function list(){
      var v=Q.trim().toLowerCase(),n=0,lim=60;box.textContent='';
      M.docs.slice().sort(function(a,b){var x=(a.data.meta||{}).date||'',y=(b.data.meta||{}).date||'';return x<y?1:x>y?-1:String(b.data.updatedAt||'').localeCompare(String(a.data.updatedAt||''))}).forEach(function(d){
        var m=d.data.meta||{},hit=!v||[m.docno,m.work,m.reqTitle,m.site,m.zone].concat((d.data.items||[]).map(function(i){return i.loc+' '+i.chk})).join(' ').toLowerCase().indexOf(v)>=0;
        if(KIND!=='fix'&&hit&&(KIND!=='open'||its(d).some(function(i){var x=A.findItem(d.id,i.id);return x&&x.st.open}))){n++;if(n<=lim)box.appendChild(docLine(d))}
        if(KIND==='all'||KIND==='fix')notices(d).forEach(function(t){if(!hit&&t.n.toLowerCase().indexOf(v)<0)return;n++;if(n>lim)return;var f=U.firm(t.ct);
          box.appendChild(U.line(t.ids.length===1?'#/t/'+encodeURIComponent(d.id)+'/'+encodeURIComponent(t.ids[0]):'#/reports/view/'+encodeURIComponent(d.id),'ใบแจ้งแก้ '+t.n,null,U.dot(f&&f.name,t.ids.length+' จุด',m.docno,t.at&&A.fmtDate(t.at))))})});
      if(!n)box.appendChild(U.mu(M.docs.length?'ไม่พบรายงานที่ตรงกัน':'ยังไม่มีรายงานในโครงการนี้'));if(n>lim)box.appendChild(U.mu('แสดง '+lim+' รายการแรกจาก '+n+' · พิมพ์คำค้นเพื่อหาให้แคบลง'))}
    list();U.firms().then(function(){if(box.isConnected)list()});
  };

  function view(id){
    var U=A.u,d=A.M.docs.filter(function(x){return x.id===id})[0],p=U.page({title:d?(d.data.meta||{}).docno||A.docTitle(d.data):'ไม่พบรายงาน',sub:d&&(d.data.meta.reqTitle||d.data.meta.work)||'',back:['คลังรายงาน','#/reports']});
    if(!d){p.add(U.mu('ไม่พบรายงานนี้ในเครื่อง · อาจถูกลบ หรือยังไม่ได้ดาวน์โหลด'));return}
    var m=d.data.meta||{},g=d.data.sign||{},l=its(d),k=function(r){return l.filter(function(i){return i.res===r}).length},s=state(d),sg=signed(d),ins=g.inspector||{},ctr=g.contractor||{},mine=A.isMine(d),off=l.filter(function(i){return i.res==='na'}).map(function(i){return {i:i,why:i.note}}).concat(m.na||[]);
    p.add(U.set('รายงานผลการตรวจ',[U.rows([['โครงการ',m.project||(A.ui2.project()||{}).name],['งาน',m.reqTitle||m.work||'–'],m.site?['สถานที่',m.site]:null,['วันที่ตรวจ',m.date?A.fmtDate(m.date):'–'],['ผล',U.dot('ผ่าน '+k('ok'),k('fix')&&'ต้องแก้ '+k('fix'),k('bad')&&'ไม่ผ่าน '+k('bad'),off.length&&'ไม่เกี่ยวข้อง '+off.length)],['ตอนนี้',U.pill(s)],
      ['ผู้ตรวจ',U.dot(ins.name||m.inspector,ins.lt||m.lt,ins.lic||m.lic)||'–'],['ลงนาม',sg?(ins.at||(g.done&&g.done.at)?A.fmtDate(ins.at||g.done.at)+' '+A.fmtTime(ins.at||g.done.at):'ลงนามแล้ว'):'ยังไม่ลงนาม'],
      g.ack?['โฟร์แมนรับทราบ',U.dot(g.ack.name||g.ack.who,g.ack.at&&A.fmtDate(g.ack.at)+' '+A.fmtTime(g.ack.at))]:null,ctr.img?['ผู้รับเหมา',U.dot(ctr.name,ctr.pos,'เซ็นรับทราบแล้ว')]:null])]));
    if(ins.img)p.add(el('div',{class:'u2-card'},el('span',{class:'u2-mu'},'ลายเซ็นผู้ตรวจ'),el('img',{class:'u2-sig',src:ins.img,alt:'ลายเซ็น '+(ins.name||'ผู้ตรวจ')}),ctr.img?[el('span',{class:'u2-mu'},'ลายเซ็นผู้รับเหมา'),el('img',{class:'u2-sig',src:ctr.img,alt:'ลายเซ็น '+(ctr.name||'ผู้รับเหมา')})]:null));
    ['bad','fix','','ok'].forEach(function(r){var x=l.filter(function(i){return (i.res||'')===r});if(!x.length)return;p.add(el('h3',{class:'u2-h'},(RES[r]||'ยังไม่ลงผล')+' ('+x.length+')'));
      x.forEach(function(i){var f=A.findItem(d.id,i.id),ph=(i.before||[]).concat(i.after||[]).slice(0,4),t=[A.locRest(i.loc,f&&f.zone),i.chk].filter(Boolean).join(' '),n=r==='bad'||r==='fix'||r==='ok'&&ph.length?U.line('#/t/'+encodeURIComponent(d.id)+'/'+encodeURIComponent(i.id),t,r==='ok'?null:f&&f.st.open?U.state(f):['grn',f?f.st.label:'ปิดแล้ว'],i.note||''):null;
        if(n)p.add(n);else p.add(el('div',{class:'u2-card'},el('b',null,t),i.note?U.mu(i.note):null));
        var fx=QCU.adjNote(m,i);if(fx)p.add(U.mu(fx));
        if(ph.length)p.add(el('div',{class:'u2-ph'},ph.map(function(a){return A.photoImg(a.a||a,'รูป '+t)})))})});
    if(off.length)p.add(el('h3',{class:'u2-h'},'ไม่เกี่ยวข้อง ('+off.length+')'));
    off.forEach(function(x){p.add(el('div',{class:'u2-card'},el('b',null,x.i.chk),x.why?U.mu('เหตุผล: '+x.why):null))});
    p.add(U.btn(sg&&mine?'ออกฉบับแก้ไข หรือเปิดแบบฟอร์มเต็ม':'เปิดแบบฟอร์มเต็ม','',function(){A.openDoc(id)}));
    if(sg)p.add(U.mu('ลงนามแล้วแก้ไม่ได้ · ถ้าต้องแก้ ผู้ตรวจออกฉบับแก้ไข R1'));
    var pdf=U.btn('บันทึกเป็นไฟล์ PDF','',function(){U.busy(pdf,A.loadDoc(id).then(function(){return window.__qcActions.pdfBlob('full')}).then(function(b){QCU.saveBlob(b,(m.docno||'รายงาน')+'.pdf')})).then(function(){A.flash('บันทึกไฟล์แล้ว')},function(){})});
    var more=!sg&&mine&&A.ONLINE&&A.ui2.role()==='qc',out=U.btn('ส่งให้คนนอก',more?'':'pri',function(){A.shareSheet(d)});if(more)p.add(out);
    p.foot(pdf,more?U.link('ตรวจต่อ','#/tasks/check/'+id,'pri'):out);
  }
  function openCube(id){return Promise.resolve(A.openDoc(id)).then(function(){setTimeout(function(){var e=document.getElementById('wf-cs');if(e)e.scrollIntoView({block:'center'})},400)})}
  return {docLine:docLine,docState:state,seeDoc:function(id){A.go('#/reports/view/'+encodeURIComponent(id))},openCube:openCube};
};
