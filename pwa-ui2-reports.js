/* Reports in the new front end: the library with its folders (J17-1, JD-9) and one report to read (J17-2). The report itself is made
   on the inspection pages (pwa-ui2-jobs.js); all of it, check by check: pwa-ui2-rep.js. */
window.QAui2reports=function(A){
  'use strict';
  var el=A.el,V=A.VIEWS,RES={ok:'ผ่าน',fix:'ต้องแก้',bad:'ไม่ผ่าน',na:'ไม่เกี่ยวข้อง'},KIND='all',Q='',FO='all',SORT='new',RNG='',FROM='',TO='',SEL=null;
  function its(d){return (d.data.items||[]).filter(function(i){return !A.blankRow(i)})}
  function signed(d){var g=d.data.sign||{};return !!(g.done||(g.inspector&&g.inspector.img))}
  function state(d){
    var l=its(d),left=l.filter(function(i){return !i.res}).length,open=l.map(function(i){return A.findItem(d.id,i.id)}).filter(function(x){return x&&x.st.open});
    if(!signed(d))return [left||!l.length?'blu':'ora',left||!l.length?'กำลังตรวจ':'รอลงนาม'];
    return !open.length?['grn','ผ่าน']:open.some(function(x){return x.it.res==='bad'})?['red','ไม่ผ่าน']:open.every(function(x){return x.st.k==='re'})?['pur','รอตรวจซ้ำ']:['ora','ต้องแก้']}
  function docLine(d,go){var m=d.data.meta||{},n=A.u.line(go?function(){go(d)}:'#/reports/view/'+encodeURIComponent(d.id),m.docno||A.docTitle(d.data),state(d),A.u.dot(m.docno?m.reqTitle||m.work:null,m.date&&A.fmtDate(m.date),d.shared?A.W.nameOf(d.owner||d.data._owner):null));n.setAttribute('data-doc',d.id);return n}
  function notices(d){var by={},t=d.data.ntf||{};Object.keys(t).forEach(function(k){var n=t[k].n;if(n)(by[n]=by[n]||{n:n,at:t[k].at,ct:t[k].ct,ids:[]}).ids.push(k)});return Object.keys(by).map(function(k){return by[k]})}

  /* sort, dates and folders stay as they were set until the app is opened again; SEL: the reports ticked, null when not picking */
  V.reports=function(what,id){
    if(what==='view')return view(id);
    var U=A.u,M=A.M,R=window.__qcRep,F=R.folder,qc=A.ui2.role()==='qc',wide=A.wide();SEL=null;
    var p=U.page({title:'คลังรายงาน',sub:(A.ui2.project()||{}).name||'',back:['โครงการ','#/'],edit:1}),q=el('input',{type:'search',value:Q,placeholder:'เลขรายงาน ชื่องาน หรือเลขจุด'}),fo=el('div',{class:'u2-in','data-folders':'1'}),say=el('div',{class:'u2-in',role:'status'}),opt=el('div',{class:'u2-in'}),box=el('div',{class:'u2-list'}),after=el('div',{class:'u2-list'}),ft=A.mainEl.querySelector('.u2-ft'),mode='',pick=false;
    q.addEventListener('input',function(){Q=q.value;list()});
    p.add(el('p',{class:'u2-mu'},'รายงานที่ลงนามแล้วแก้ไม่ได้ · ร่างยังแก้และลบได้'),U.field('ค้นหา',q),U.choice('ประเภท',[['all','ทั้งหมด'],['rep','ผลตรวจ'],['fix','ใบแจ้งแก้'],['open','มีจุดค้าง']],KIND,function(v){KIND=v;list()}),fo,say,opt,box,after);
    /* folders: their reports are never deleted with them */
    function name(){var f=R.folders().filter(function(x){return x.id===FO})[0];if(!f&&FO!=='none')FO='all';return f?f.name:FO==='none'?'ไม่ได้จัดโฟลเดอร์':'ทุกฉบับ'}
    function count(k){return M.docs.filter(function(d){return R.folderOf(d.id)===k}).length}
    function tell(t,b){say.textContent='';if(t)say.appendChild(el('div',{class:'u2-ok'},t,b||null))}
    function box1(label,v,ok,fn){var i=el('input',{type:'text',maxlength:'60',placeholder:'เช่น ส่งเจ้าของงาน'}),b=U.btn(ok,'pri',function(){var t=i.value.trim();if(!t){A.flash('พิมพ์ชื่อโฟลเดอร์ก่อน');i.focus();return}U.busy(b,Promise.resolve(fn(t)).then(function(r){if(!r)throw new Error('ทำไม่สำเร็จ ลองอีกครั้ง');mode='';folders();list()})).catch(function(){})});i.value=v;return el('div',{class:'u2-card'},U.field(label,i),el('div',{class:'u2-2b'},U.btn('ยกเลิก','',function(){mode='';folders()}),b))}
    function folders(){
      fo.textContent='';var n=name(),l=R.folders(),real=FO!=='all'&&FO!=='none';
      if(!wide&&!pick)fo.appendChild(U.btn('โฟลเดอร์: '+n+' · เปลี่ยน','',function(){pick=true;folders()}));
      else{fo.appendChild(U.choice('โฟลเดอร์',[['all','ทุกฉบับ']].concat(l.map(function(f){return [f.id,f.name+' · '+count(f.id)+' ฉบับ']}),[['none','ไม่ได้จัดโฟลเดอร์']]),FO,function(v){FO=v;pick=false;mode='';tell('');folders();list()}));
        if(mode==='new')fo.appendChild(box1('ชื่อโฟลเดอร์ใหม่','','สร้างโฟลเดอร์',function(t){return F.add(t).then(function(id){if(id){FO=id;pick=false;tell('สร้างโฟลเดอร์ “'+t+'” แล้ว')}return id})}));
        else fo.appendChild(el('div',{class:'u2-bs'},U.btn('+ โฟลเดอร์ใหม่','dash',function(){mode='new';folders()}),wide?null:U.btn('ปิด','',function(){pick=false;mode='';folders()})))}
      if(!real||pick&&!wide||mode==='new')return;
      if(mode==='name')fo.appendChild(box1('ชื่อโฟลเดอร์',n,'บันทึกชื่อ',function(t){return F.name(FO,t)}));
      else if(mode==='del'){var y=U.btn('ยืนยัน ลบโฟลเดอร์','red',function(){var id=FO;U.busy(y,F.del(id).then(function(ok){if(!ok)throw new Error('ลบโฟลเดอร์ไม่สำเร็จ ลองอีกครั้ง')})).then(function(){FO='all';mode='';folders();list();
          var b=U.btn('เอากลับมา','',function(){U.busy(b,window.__qcActions.restore(id)).then(function(){FO=id;tell('เอาโฟลเดอร์ “'+n+'” กลับมาแล้ว');folders();list()},function(){})});tell('ย้ายโฟลเดอร์ “'+n+'” ไปถังขยะแล้ว · รายงานข้างในยังอยู่ครบ',b)},function(){})});
        fo.appendChild(el('div',{class:'u2-warn'},'ลบโฟลเดอร์นี้ใช่ไหม รายงานข้างในไม่ถูกลบ จะไปอยู่ที่ “ไม่ได้จัดโฟลเดอร์” · กู้คืนโฟลเดอร์ได้ 30 วัน',el('div',{class:'u2-2b'},U.btn('ไม่ลบ','',function(){mode='';folders()}),y)))}
      else fo.appendChild(el('div',{class:'u2-bs'},qc?U.btn('+ ฉบับใหม่ในโฟลเดอร์นี้','',function(){A.newReport(null,false,null,null,null,FO)}):null,U.btn('เปลี่ยนชื่อโฟลเดอร์','',function(){mode='name';folders()}),U.btn('ลบโฟลเดอร์','red',function(){mode='del';folders()})));
    }
    /* order, dates, pick several */
    function sel(label,opts,v,fn){var s=el('select',null,opts.map(function(o){return el('option',{value:o[0]},o[1])}));s.value=v;s.addEventListener('change',function(){fn(s.value)});return U.field(label,s)}
    function options(){
      opt.textContent='';opt.appendChild(el('div',{class:'u2-2b'},sel('เรียงตาม',[['new','ใหม่สุดก่อน'],['old','เก่าสุดก่อน'],['no','เลขที่รายงาน']],SORT,function(v){SORT=v;list()}),sel('ช่วงวันที่',[['','ทุกวัน'],['7','7 วันล่าสุด'],['m','เดือนนี้'],['x','เลือกวันเอง']],RNG,function(v){RNG=v;options();list()})));
      if(RNG==='x'){var a=el('input',{type:'date',value:FROM}),b=el('input',{type:'date',value:TO});a.addEventListener('change',function(){FROM=a.value;list()});b.addEventListener('change',function(){TO=b.value;list()});opt.appendChild(el('div',{class:'u2-2b'},U.field('ตั้งแต่วันที่',a),U.field('ถึงวันที่',b)))}
      opt.appendChild(U.btn(SEL?'เลิกเลือก':'เลือกหลายฉบับ','',function(){SEL=SEL?null:{};mode='';options();list()}));
    }
    function inRange(m){var d=String(m.date||'').slice(0,10),t=A.today();if(RNG==='7'){var x=new Date(t+'T12:00:00');x.setDate(x.getDate()-6);return d>=x.toLocaleDateString('sv-SE')&&d<=t}if(RNG==='m')return d.slice(0,7)===t.slice(0,7);if(RNG==='x')return (!FROM||d>=FROM)&&(!TO||d<=TO);return true}
    function no(d){return String((d.data.meta||{}).docno||A.docTitle(d.data))}
    function shown(){
      var v=Q.trim().toLowerCase();
      return M.docs.filter(function(d){var m=d.data.meta||{};return (FO==='all'||R.folderOf(d.id)===(FO==='none'?'':FO))&&inRange(m)}).sort(function(a,b){if(SORT==='no')return no(a).localeCompare(no(b),'th',{numeric:true});
          var x=(a.data.meta||{}).date||'',y=(b.data.meta||{}).date||'',c=x<y?1:x>y?-1:String(b.data.updatedAt||'').localeCompare(String(a.data.updatedAt||''));return SORT==='old'?-c:c})
        .map(function(d){var m=d.data.meta||{};return {d:d,m:m,hit:!v||[m.docno,m.work,m.reqTitle,m.site,m.zone].concat((d.data.items||[]).map(function(i){return i.loc+' '+i.chk+' '+(i.note||'')})).join(' ').toLowerCase().indexOf(v)>=0,v:v}});
    }
    /* a report went to the trash or came back: read the reports again first */
    function again(){window.__qcApp.sig();options();folders();list()}
    function list(){
      var n=0,lim=60;box.textContent='';name();
      shown().forEach(function(x){
        var d=x.d,m=x.m;
        if(KIND!=='fix'&&x.hit&&(KIND!=='open'||its(d).some(function(i){var y=A.findItem(d.id,i.id);return y&&y.st.open}))){n++;if(n<=lim)box.appendChild(SEL?tick(d):docLine(d))}
        if(!SEL&&(KIND==='all'||KIND==='fix'))notices(d).forEach(function(t){if(!x.hit&&t.n.toLowerCase().indexOf(x.v)<0)return;n++;if(n>lim)return;var f=U.firm(t.ct);
          box.appendChild(U.line(t.ids.length===1?'#/t/'+encodeURIComponent(d.id)+'/'+encodeURIComponent(t.ids[0]):'#/reports/view/'+encodeURIComponent(d.id),'ใบแจ้งแก้ '+t.n,null,U.dot(f&&f.name,t.ids.length+' จุด',m.docno,t.at&&A.fmtDate(t.at))))})});
      if(!n)box.appendChild(U.mu(!M.docs.length?'ยังไม่มีรายงานในโครงการนี้':FO!=='all'&&FO!=='none'&&!count(FO)?'ยังไม่มีรายงานในโฟลเดอร์นี้ · กด “เลือกหลายฉบับ” จากทุกฉบับ แล้วย้ายเข้ามา':'ไม่พบรายงานที่ตรงกัน'));
      if(n>lim)box.appendChild(U.mu('แสดง '+lim+' รายการแรกจาก '+n+' · พิมพ์คำค้นเพื่อหาให้แคบลง'));
      after.textContent='';if(!SEL){after.appendChild(U.link('รายงานแบบอื่น','#/me/other'));if(A.can('ins_assign')||A.can('mem_manage')||A.can('pl_edit'))after.appendChild(U.line('#/weekly','ส่งรายงานให้เจ้าของงาน',null,'สรุปสัปดาห์ · พิมพ์ PDF'))}
      foot();
    }
    function tick(d){var m=d.data.meta||{},c=el('input',{type:'checkbox',checked:SEL[d.id]||null});c.addEventListener('change',function(){if(c.checked)SEL[d.id]=1;else delete SEL[d.id];mode='';foot()});
      return el('label',{class:'u2-ck u2-card row','data-doc':d.id},c,el('span',null,el('b',null,m.docno||A.docTitle(d.data)),el('span',{class:'u2-mu'},' '+U.dot(signed(d)?'':'ร่าง',m.docno?m.reqTitle||m.work:'',m.date&&A.fmtDate(m.date),state(d)[1]))))}
    /* what can be done with the ticked ones */
    function foot(){
      ft.textContent='';ft.hidden=!SEL;if(!SEL)return;var ds=M.docs.filter(function(d){return SEL[d.id]}),n=ds.length,own=ds.filter(A.isMine),dr=own.filter(function(d){return !signed(d)}),out=el('div',{class:'u2-in col'});ft.appendChild(out);
      if(!n){out.appendChild(U.mu('ยังไม่ได้เลือกรายงาน'));return}
      if(mode==='move'){out.append(el('b',null,'ย้าย '+own.length+' ฉบับไปที่'),el('div',{class:'u2-bs'},R.folders().concat([{id:'',name:'ไม่ได้จัดโฟลเดอร์'}]).map(function(f){var b=U.btn(f.name,'',function(){U.busy(b,own.reduce(function(c,d){return c.then(function(){return F.move(d.id,f.id)}).then(function(ok){if(!ok)throw new Error('ย้ายไม่สำเร็จ ลองอีกครั้ง')})},Promise.resolve())).then(function(){SEL=null;mode='';options();folders();list();tell('ย้าย '+own.length+' ฉบับไปที่ “'+f.name+'” แล้ว')},function(){})});return b})),U.btn('ยกเลิกการย้าย','',function(){mode='';foot()}));return}
      function done(){tell('สร้างไฟล์แล้ว · อยู่ในโฟลเดอร์ดาวน์โหลด')}
      var pend=ds.some(function(d){return its(d).some(R.isPend)}),xl=U.btn('Excel เฉพาะข้อที่ยังค้าง','',function(){if(!pend){A.flash('ฉบับที่เลือกไม่มีข้อที่ยังค้าง');return}QCU.saveBlob(R.openXlsx(ds.map(function(d){return {id:d.id,data:d.data}})),'ข้อที่ยังค้าง_'+n+'ฉบับ_'+A.today()+'.xlsx');done()}),
        pdf=U.btn('รวม PDF '+n+' ฉบับ','pri',function(){U.busy(pdf,R.files(ds.map(function(d){return {id:d.id,data:d.data}})).then(function(b){QCU.saveBlob(b,'รายงาน_'+n+'ฉบับ_'+A.today()+'.pdf')})).then(done,function(){})});
      if(qc&&dr.length){var rm=U.btn('ย้ายร่างไปถังขยะ'+(dr.length>1?' ('+dr.length+' ฉบับ)':''),'red',function(){var ids=dr.map(function(d){return d.id});
          U.busy(rm,ids.reduce(function(c,i){return c.then(function(){return window.__qcActions.toTrash(i)}).then(function(ok){if(ok===false)throw new Error('ย้ายไม่สำเร็จ ลองอีกครั้ง')})},Promise.resolve())).then(function(){SEL=null;again();
            var b=U.btn('เอากลับมา','',function(){U.busy(b,ids.reduce(function(c,i){return c.then(function(){return window.__qcActions.restore(i)})},Promise.resolve())).then(function(){tell('เอาร่างกลับมาแล้ว');again()},function(){})});
            tell('ย้ายร่าง '+ids.length+' ฉบับไปถังขยะแล้ว · กู้คืนได้ 30 วัน',el('div',{class:'u2-2b'},b,U.link('ดูถังขยะ','#/data/trash')))},function(){})});rm.id='lib-trash';out.appendChild(rm)}
      if(qc&&dr.length<n)out.appendChild(U.mu('ย้ายไปถังขยะได้เฉพาะร่างของคุณ'));
      if(own.length)out.appendChild(U.btn('ย้ายไปโฟลเดอร์'+(own.length<n?' (เฉพาะของคุณ '+own.length+' ฉบับ)':''),'',function(){mode='move';foot()}));
      out.appendChild(el('div',{class:'u2-2b'},xl,pdf));
    }
    folders();options();list();U.firms().then(function(){if(box.isConnected&&!SEL)list()});
  };

  function view(id){
    var U=A.u,d=A.M.docs.filter(function(x){return x.id===id})[0],p=U.page({title:d?(d.data.meta||{}).docno||A.docTitle(d.data):'ไม่พบรายงาน',sub:d&&(d.data.meta.reqTitle||d.data.meta.work)||'',back:['คลังรายงาน','#/reports']});
    if(!d){p.add(U.mu('ไม่พบรายงานนี้ในเครื่อง · อาจถูกลบ หรือยังไม่ได้ดาวน์โหลด'));return}
    var m=d.data.meta||{},g=d.data.sign||{},l=its(d),k=function(r){return l.filter(function(i){return i.res===r}).length},s=state(d),sg=signed(d),ins=g.inspector||{},ctr=g.contractor||{},sup=g.supervisor||{},mine=A.isMine(d),off=l.filter(function(i){return i.res==='na'}).map(function(i){return {i:i,why:i.note}}).concat(m.na||[]);
    p.add(U.set('รายงานผลการตรวจ',[U.rows([['โครงการ',m.project||(A.ui2.project()||{}).name],['งาน',m.reqTitle||m.work||'–'],m.site?['สถานที่',m.site]:null,['วันที่ตรวจ',m.date?A.fmtDate(m.date):'–'],['ผล',U.dot('ผ่าน '+k('ok'),k('fix')&&'ต้องแก้ '+k('fix'),k('bad')&&'ไม่ผ่าน '+k('bad'),off.length&&'ไม่เกี่ยวข้อง '+off.length)],['ตอนนี้',U.pill(s)],
      ['ผู้ตรวจ',U.dot(ins.name||m.inspector,ins.lt||m.lt,ins.lic||m.lic)||'–'],['ลงนาม',sg?(ins.at||(g.done&&g.done.at)?A.fmtDate(ins.at||g.done.at)+' '+A.fmtTime(ins.at||g.done.at):'ลงนามแล้ว'):'ยังไม่ลงนาม'],
      d.data.summary&&!g.done?['สรุปผล',d.data.summary]:null,d.data.remarks?['ข้อสังเกต',d.data.remarks]:null,
      g.ack?['โฟร์แมนรับทราบ',U.dot(g.ack.name||g.ack.who,g.ack.at&&A.fmtDate(g.ack.at)+' '+A.fmtTime(g.ack.at))]:null,sup.img?['ผู้ควบคุมงาน',U.dot(sup.name,sup.lt,sup.lic,sup.mode==='link'||sup.remote?'ลงนามทางลิงก์':'ลงนามแล้ว')]:null,ctr.img?['ผู้รับเหมา',U.dot(ctr.name,ctr.pos,'เซ็นรับทราบแล้ว')]:null])]));
    var sig=[['ลายเซ็นผู้ตรวจ',ins],['ลายเซ็นผู้ควบคุมงาน',sup],['ลายเซ็นผู้รับเหมา',ctr]].filter(function(x){return x[1].img});
    if(sig.length)p.add(el('div',{class:'u2-card'},sig.map(function(x){return [el('span',{class:'u2-mu'},x[0]),el('img',{class:'u2-sig',src:x[1].img,alt:x[0]+' '+(x[1].name||'')})]})));
    ['bad','fix','','ok'].forEach(function(r){var x=l.filter(function(i){return (i.res||'')===r});if(!x.length)return;p.add(el('h3',{class:'u2-h'},(RES[r]||'ยังไม่ลงผล')+' ('+x.length+')'));
      x.forEach(function(i){var f=A.findItem(d.id,i.id),ph=(i.before||[]).concat(i.after||[]).slice(0,4),t=[A.locRest(i.loc,f&&f.zone),i.chk].filter(Boolean).join(' '),n=r==='bad'||r==='fix'||r==='ok'&&ph.length?U.line('#/t/'+encodeURIComponent(d.id)+'/'+encodeURIComponent(i.id),t,r==='ok'?null:f&&f.st.open?U.state(f):['grn',f?f.st.label:'ปิดแล้ว'],i.note||''):null;
        if(n)p.add(n);else p.add(el('div',{class:'u2-card'},el('b',null,t),i.note?U.mu(i.note):null));
        var fx=QCU.adjNote(m,i);if(fx)p.add(U.mu(fx));
        if(ph.length)p.add(el('div',{class:'u2-ph'},ph.map(function(a){return A.photoBig(a.a||a,'รูป '+t,((i.mk||{})[a.a||a]||{}).o)})))})});
    if(off.length)p.add(el('h3',{class:'u2-h'},'ไม่เกี่ยวข้อง ('+off.length+')'));
    off.forEach(function(x){p.add(el('div',{class:'u2-card'},el('b',null,x.i.chk),x.why?U.mu('เหตุผล: '+x.why):null))});
    p.add(U.link('ดูทั้งรายงาน (ข้อมูลรายงาน รายละเอียดข้อ เอกสาร)','#/reports/all/'+encodeURIComponent(id)));
    if(m.revBy)p.add(el('p',{class:'u2-ok inf'},'มีฉบับแก้ไข R'+(m.revByNo||'')+' แทนฉบับนี้แล้ว'),U.link('เปิดฉบับแก้ไข','#/reports/view/'+encodeURIComponent(m.revBy)));
    if(sg&&!m.revBy){p.add(U.link('แฟ้มหลักฐาน (ทุกรอบของงานนี้)','#/reports/proof/'+encodeURIComponent(id)));if(mine&&A.ui2.role()==='qc')p.add(A.ui2.revise(id))}
    if(sg&&A.ONLINE&&window.__qcOnline.seal){var sl=el('p',{class:'u2-mu'});p.add(sl);window.__qcOnline.seal(id).then(function(c){if(c)sl.append('รหัสยืนยันเอกสาร ',el('a',{href:QCU.verifyUrl(c),target:'_blank',rel:'noopener'},QCU.code(c)));else sl.remove()},function(){sl.remove()})}
    if(sg)p.add(U.mu('ลงนามแล้วแก้ไม่ได้ · ถ้าต้องแก้ ผู้ตรวจออกฉบับแก้ไข R1'));
    var pdf=U.btn('บันทึกเป็นไฟล์ PDF','',function(){U.busy(pdf,window.__qcRep.file('full',d.data,id).then(function(b){QCU.saveBlob(b,(m.docno||'รายงาน')+'.pdf')})).then(function(){A.flash('บันทึกไฟล์แล้ว')},function(){})});
    var more=!sg&&mine&&A.ONLINE&&A.ui2.role()==='qc',out=U.btn('ส่งให้คนนอก',more?'':'pri',function(){A.shareSheet(d)});if(more)p.add(out);
    p.foot(pdf,more?U.link('ตรวจต่อ','#/tasks/check/'+id,'pri'):out);
  }
  function openCube(id){A.go('#/reports/cubes/'+encodeURIComponent(id))}
  return {docLine:docLine,docState:state,seeDoc:function(id){A.go('#/reports/view/'+encodeURIComponent(id))},openCube:openCube};
};
