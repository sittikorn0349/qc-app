/* One report, all of it: its checks and options (J21-1, JD-40, JD-40c), its head (J21-2, JD-40b), one check (J21-3), drawing on a
   photo (J21-4, JD-40d), adding checks (J21-5), its pins on the drawings (J16-9), the tests of a pour, and a revision (J17-5).
   Everything is kept as it is typed. What the report itself does: window.__qcRep and __qcForm in index.html. */
window.QAui2rep=function(A){
  'use strict';
  var el=A.el,U=A.u,P=U.pages,M=A.M,RES={ok:['grn','ผ่าน'],fix:['ora','ต้องแก้'],bad:['red','ไม่ผ่าน'],na:['gry','ไม่เกี่ยวข้อง'],'':['blu','ยังไม่ตรวจ']},SEV=[['minor','ทั่วไป'],['major','สำคัญ'],['critical','วิกฤต']],SEVD={minor:7,major:3,critical:1},FLT={};
  var E=function(){return window.__qcRep},enc=encodeURIComponent;
  function url(){return '#/reports/'+[].slice.call(arguments).map(enc).join('/')}
  function say(e){A.flash(QCU.humanize?QCU.humanize(e):e.message)}
  function warn(){return el.apply(null,['div',{class:'u2-warn'}].concat([].slice.call(arguments)))}
  function good(){return el.apply(null,['div',{class:'u2-ok'}].concat([].slice.call(arguments)))}
  function none(t){return el('p',{class:'qa-empty'},t)}
  function aid(q){return q&&q.a||q}
  /* draw the page again, at the same place, also when someone has started to fill it in */
  function again(){var sc=A.mainEl.querySelector('.qa-scroll'),y=sc?sc.scrollTop:0;A.mainEl.textContent='';A.render();sc=A.mainEl.querySelector('.qa-scroll');if(sc)sc.scrollTop=y}
  /* a report as this person sees it: d, whether it is theirs to change, and why not */
  function rep(id){
    var w=M.docs.filter(function(x){return x.id===id})[0],mine=!w||A.isMine(w),d=mine?window.__qcForm.doc(id)||w&&w.data:w.data;if(!d)return null;
    var g=(d.sign||{}).inspector||{},st=(d.meta||{}).revBy?'old':E().signed(d)?'signed':mine&&A.ui2.role()==='qc'?'':'other';
    return {id:id,d:d,m:d.meta||{},mine:mine,st:st,edit:!st,g:g,owner:w&&(w.owner||w.data._owner),name:(d.meta||{}).docno||A.docTitle(d),work:(d.meta||{}).reqTitle||(d.meta||{}).taskName||(d.meta||{}).work||'',its:d.items.filter(function(i){return !A.blankRow(i)})};
  }
  /* 041: the draft that will replace this signed report, if one was started */
  function draftOf(id){var x=M.docs.filter(function(d){var m=d.data.meta||{};return m.revOf===id&&A.isMine(d)&&!E().signed(d.data)})[0];return x&&x.id}
  function reviseLink(id,cls){var d=draftOf(id);return d?U.link('ทำฉบับแก้ไขต่อ (ร่าง)','#/tasks/check/'+enc(d),cls):U.link('ออกฉบับแก้ไข',url('revise',id),cls)}
  A.ui2.revise=reviseLink;
  function save(id,f){return window.__qcForm.patchDoc(id,f).catch(function(e){A.flash('บันทึกไม่สำเร็จ: '+e.message);throw e})}
  function itemOf(s,iid){return s.items.filter(function(x){return x.id===iid})[0]}
  function open(it){return E().isPend(it)}
  function spec(it){var t=U.spec(it.ms);return U.dot(it.ms&&it.ms.v?'วัดได้ '+it.ms.v+(it.ms.u?' '+it.ms.u:''):'',it.ms&&it.ms.v?t.replace('ตามแบบ','แบบ'):t,!t&&it.ref?'ตามแบบ '+it.ref:'')}
  function nm(it){return [A.locRest(it.loc,(A.chByZoneName(it.loc)||{}).name).replace(/ ·\s*$/,''),it.chk].filter(Boolean).join(' ')||'(ยังไม่มีข้อความ)'}
  function gone(p){p.add(none('ไม่พบรายงานนี้ในเครื่อง · อาจถูกลบ หรือยังไม่ได้ดาวน์โหลด'))}
  /* why it cannot be changed, or that there is no internet */
  function banner(p,R){
    var g=R.g,at=g.at||((R.d.sign||{}).done||{}).at;
    if(R.st==='signed')p.add(el('p',{class:'u2-ok inf'},U.dot('ลงนามแล้ว'+(at?' '+A.fmtDate(at)+' '+A.fmtTime(at)+' น.':''),'แก้ไม่ได้')));
    if(R.st==='old')p.add(el('p',{class:'u2-ok inf'},'มีฉบับแก้ไข R'+R.m.revByNo+' แทนฉบับนี้แล้ว · ฉบับนี้เก็บไว้ดูอย่างเดียว'),U.link('เปิดฉบับแก้ไข R'+R.m.revByNo,url('all',R.m.revBy)));
    if(R.st==='other')p.add(el('p',{class:'u2-ok inf'},R.mine?'ดูอย่างเดียว · ผลตรวจบันทึกและลงนามได้เฉพาะผู้ตรวจของโครงการ':'รายงานของ'+A.W.nameOf(R.owner)+' · อ่านอย่างเดียว'+(A.ui2.role()==='qc'?' · ถ้าจะใช้ต่อ ให้ทำสำเนาเป็นร่างของคุณ':'')));
    if(R.edit&&!navigator.onLine){var n=A.ONLINE&&window.__qcSync?window.__qcSync().pending:0;p.add(warn('ไม่มีอินเทอร์เน็ต · บันทึกในเครื่องแล้ว'+(n?' · รอส่ง '+n:'')))}
    if(R.edit&&R.m.revOf)p.add(el('p',{class:'u2-ok inf'},U.dot('ฉบับแก้ไข R'+R.m.revNo,R.m.revWhat&&'แก้เรื่อง '+R.m.revWhat,R.m.revWhy&&'เหตุผล '+R.m.revWhy)),U.link('เปิดฉบับเดิม',url('all',R.m.revOf)));
  }
  function tabs(p,R,on){
    var l=A.wide()?[['all','ข้อตรวจ',url('all',R.id)],['info','ข้อมูลรายงาน',url('info',R.id)],['more','เอกสารและตัวเลือก',url('all',R.id,'more')]]:[['all','ข้อตรวจ',url('all',R.id)],['more','เอกสารและตัวเลือก',url('all',R.id,'more')]];
    p.add(el('nav',{class:'u2-tabs','aria-label':'ส่วนของรายงาน'},l.map(function(t){return el('a',{href:t[2],'aria-selected':String(t[0]===on),'aria-current':t[0]===on?'page':null},t[1])})));
  }
  function copyBtn(R,label,cls){var b=U.btn(label,cls,function(){U.busy(b,E().dup(R.id,R.d)).then(function(n){A.go(url('info',n,'copy'))},function(){})});return b}

  /* ---------- J21-1, JD-40: the checks, and what can be done with the report ---------- */
  P['reports/all']=function(id,sub,iid){
    var R=rep(id),p=U.page({title:'รายงาน '+(R?R.name:''),sub:R&&U.dot(R.work,R.m.date&&A.fmtDate(R.m.date)),back:['คลังรายงาน','#/reports'],edit:1});if(!R)return gone(p);
    if(R.edit&&R.its.length)p.head.querySelectorAll('.u2-back').forEach(function(b){b.href='#/tasks/check/'+enc(id);b.textContent='‹ กลับไปหน้าตรวจ'});
    if(sub==='more'){tabs(p,R,'more');banner(p,R);return options(p,R)}
    tabs(p,R,'all');banner(p,R);
    var its=R.its,left=its.filter(function(i){return !i.res}).length,cur=FLT[id]||'all',box=el('div',{class:'u2-list'}),side=A.wide()?el('div',{class:'u2-list u2-panel'}):null,add=sub==='add',sel=sub==='i'&&its.filter(function(i){return i.id===iid})[0];
    var fl=el('div');
    function filters(){fl.textContent='';left=its.filter(function(i){return !i.res}).length;fl.appendChild(U.choice('แสดง',[['all','ทั้งหมด '+its.length],['pend','ยังค้าง '+its.filter(open).length],['no','ยังไม่ตรวจ '+left]],cur,function(v){FLT[id]=cur=v;list()}))}
    function list(){box.textContent='';
      its.forEach(function(it,n){
        if(cur==='pend'&&!open(it)||cur==='no'&&it.res)return;
        var t=(n+1)+' · '+nm(it),s=U.dot(spec(it),it.ms&&it.ms.v||it.res&&!spec(it)?'':it.res||spec(it)?'':'ตรวจด้วยตา',(it.before||[]).length?'รูป '+it.before.length:'',QCU.adjNote(R.m,it)),x;
        if(side){x=el('div',{class:'u2-card','data-item':it.id,'aria-current':sel===it?'true':null},el('b',null,t),s?U.mu(s):null);
          if(R.edit)x.appendChild(U.add(U.choice('ผล '+t,[['ok','ผ่าน'],['fix','ต้องแก้'],['bad','ไม่ผ่าน']],it.res,function(v){it.res=v;filters();save(id,function(S){itemOf(S,it.id).res=v}).catch(function(){});if(v!=='ok')A.go(url('all',id,'i',it.id))})));else x.appendChild(el('div',null,U.pill(RES[it.res||''])));
          x.appendChild(sel===it?U.mu('เปิดอยู่ทางขวา'):U.link('ดูรายละเอียด',url('all',id,'i',it.id)))}
        else{x=U.line(url('item',id,it.id),t,RES[it.res||''],s);x.setAttribute('data-item',it.id)}
        box.appendChild(x);
        /* deleted on this device, changed on another one: nothing is lost without a word */
        if(R.edit&&R.d.cf&&R.d.cf[it.id])box.appendChild(warn(el('b',null,'คุณลบข้อนี้ไว้ แต่มีการแก้จากอีกเครื่องหลังจากนั้น'),' · จึงยังไม่ลบ',el('div',{class:'u2-2b'},U.btn('เก็บข้อนี้ไว้','',function(){save(id,function(S){delete S.cf[it.id]}).then(again,function(){})}),U.btn('ลบต่อ','red',function(){save(id,function(S){delete S.cf[it.id];toBin(S,it.id)}).then(again,function(){})}))));
      });
      if(!box.children.length)box.appendChild(U.mu(its.length?(cur==='no'?'ตรวจครบทุกข้อแล้ว':'ไม่มีข้อที่ยังค้าง'):'ยังไม่มีข้อตรวจ เพิ่มจากแม่แบบหมวดงาน คัดลอกจากรายงานก่อน หรือเขียนข้อเอง'))}
    if(its.length)p.add(fl);filters();list();
    var more=R.edit?U.link('+ เพิ่มข้อตรวจ',side?url('all',id,'add'):url('add',id),'dash'):null;
    if(side){
      p.pad.classList.add('two');p.add(el('div',{class:'u2-split'},U.add(box,more),side));
      if(add&&R.edit)addForm(side,R);else if(sel)oneCheck(side,R,sel);else side.appendChild(U.mu(its.length?'เลือก “ดูรายละเอียด” ของข้อที่ต้องการ':'กด “+ เพิ่มข้อตรวจ” เพื่อเริ่ม'));
    }else p.add(box);
    if(R.edit){if(its.length)p.foot(U.link(left?'กลับไปตรวจต่อ · เหลือ '+left+' ข้อ':'กลับไปหน้าตรวจ','#/tasks/check/'+enc(id),'pri'));if(!side)p.foot(more)}
    else end(p,R);
  };
  function end(p,R){
    if(R.st==='signed'&&R.mine&&A.ui2.role()==='qc')p.foot(reviseLink(R.id,'pri'));
    else if(R.st==='other'&&A.ui2.role()==='qc')p.foot(copyBtn(R,'ทำสำเนาเป็นร่างของฉัน','pri'));
    else p.foot(U.link('กลับไปคลังรายงาน','#/reports','pri'));
  }
  /* deleted checks and photos stay with the report for 30 days */
  function toBin(S,iid){var i=S.items.map(function(x){return x.id}).indexOf(iid);if(i<0)return;S.bin.unshift({t:'item',at:new Date().toISOString(),i:i,item:S.items.splice(i,1)[0]})}
  function unBin(S,k){var e=S.bin[k];if(!e)return false;
    if(e.t==='item'){S.bin.splice(k,1);S.items.splice(Math.min(e.i,S.items.length),0,e.item);return true}
    var it=itemOf(S,e.item);if(!it){var j=S.bin.map(function(x){return x.t==='item'&&x.item.id}).indexOf(e.item);if(j<0)return false;unBin(S,j);it=itemOf(S,e.item);k=S.bin.indexOf(e)}   /* a photo of a deleted check brings the check back */
    S.bin.splice(k,1);it[e.k].splice(Math.min(e.j,it[e.k].length),0,e.p);return true}
  var KIND={};
  function options(p,R){
    var id=R.id,d=R.d,m=R.m,bin=(d.bin||[]).map(function(e,k){return {e:e,k:k}});
    if(R.edit){
      p.add(U.set('แก้รายงานนี้',[U.item(url('info',id),'ข้อมูลรายงาน','หัวรายงาน · ข้อมูลเฉพาะงาน · ข้อสังเกต'),U.item(url('pin',id),'ปักหมุดบนแบบ',(function(n){return n?'ปักแล้ว '+n+' จุด':'ยังไม่ได้ปัก · ไม่บังคับ'})(R.its.filter(function(i){return ((d.plan||{}).pins||{})[i.id]}).length))]));
      if(bin.length){var bl=el('div',{class:'u2-list'});p.add(el('h3',{class:'u2-h'},'ข้อที่ลบแล้ว'),bl);
        bin.forEach(function(x){var e=x.e,it=e.t==='item'?e.item:itemOf(d,e.item)||((bin.filter(function(y){return y.e.t==='item'&&y.e.item.id===e.item})[0]||{}).e||{}).item||{},b=U.btn('กู้คืน','',function(){
            U.busy(b,save(id,function(S){var k=S.bin.map(function(y){return y.at+y.t+(y.t==='item'?y.item.id:y.item+aid(y.p))}).indexOf(e.at+e.t+(e.t==='item'?e.item.id:e.item+aid(e.p)));if(!unBin(S,k))throw new Error('ข้อนี้ถูกลบถาวรแล้ว')})).then(function(){c.textContent='';c.appendChild(good('กู้คืนแล้ว'))},function(){})}),
          c=el('div',{class:'u2-card','data-bin':x.k},e.t==='ph'?el('div',{class:'u2-ph'},A.photoImg(aid(e.p),'รูปที่ลบ')):null,el('b',null,(e.t==='ph'?(e.k==='after'?'รูปหลังแก้ของ ':'รูปของ '):'')+'“'+nm(it)+'”'),U.mu('ลบ '+A.fmtDate(e.at)+' '+A.fmtTime(e.at)+' น. · เก็บไว้อีก '+E().binDays(e.at)+' วัน'),b);bl.appendChild(c)})}
    }else p.add(U.set('',[U.item(url('info',id),'ข้อมูลรายงาน','หัวรายงาน · ข้อมูลเฉพาะงาน · ข้อสังเกต')]));
    /* files */
    var kinds=[['full','PDF รายงานเต็ม','ทุกข้อ รูป และลายเซ็น'],['pend','PDF เฉพาะข้อที่ยังค้าง','ใช้คุยกับผู้รับเหมา'],['xlsx','Excel','ตารางข้อตรวจทั้งหมด'],['a3','แผ่นแผนผังสำหรับช่าง (A3)','แบบพร้อมหมุดและเลขข้อ']],k=KIND[id]||'full',res=el('div',{class:'u2-in'}),
      ch=U.choice('ชนิดไฟล์',kinds.map(function(x){return [x[0],[el('b',null,x[1]),el('span',{class:'u2-mu'},x[2])]]}),k,function(v){KIND[id]=k=v;res.textContent=''}),
      mk=U.btn('สร้างไฟล์ที่เลือก','',function(){
        res.textContent='';var pend=R.its.some(open);if((k==='pend'||k==='a3')&&!pend){res.appendChild(warn('ไม่มีข้อที่ยังค้าง'));return}
        if(k==='a3'&&!(d.plan&&d.plan.sheets.length)){res.appendChild(warn('รายงานนี้ยังไม่มีแบบและหมุด'));return}
        U.busy(mk,k==='a3'?E().crewSheet(d,id):E().file(k,d,id).then(function(b){var fn=(k==='pend'?'ข้อที่ยังค้าง_':'รายงาน_')+R.name.replace(/[\\/:*?"<>|]+/g,'_')+(k==='xlsx'?'.xlsx':'.pdf');QCU.saveBlob(b,fn);return b}))
          .then(function(){if(res.isConnected)res.appendChild(good(k==='a3'?'เปิดหน้าพิมพ์แล้ว':'สร้างไฟล์แล้ว · อยู่ในโฟลเดอร์ดาวน์โหลด'))},function(){})});
    ch.classList.add('col');mk.id='rep-file';
    p.add(el('h3',{class:'u2-h'},'สร้างเอกสาร'),U.card(ch,mk,res));
    if(R.st==='signed')p.add(U.link('แฟ้มหลักฐาน (ทุกรอบของงานนี้)',url('proof',id)));
    /* go on from this report */
    if(A.ui2.role()!=='qc'){end(p,R);return}
    p.add(el('h3',{class:'u2-h'},'ทำต่อจากรายงานนี้'),U.card(el('b',null,'ทำสำเนาเป็นร่างใหม่'),U.mu('ใช้ข้อตรวจเดิม · ล้างผล รูป และลายเซ็น'),copyBtn(R,'ทำสำเนา')));
    var n=R.its.filter(open).length;
    if(R.st==='signed'&&R.mine&&n){var nr=U.btn('สร้าง','',function(){U.busy(nr,E().round(id)).then(function(x){A.go(url('info',x,'round'))},function(){})});nr.id='rep-round';
      p.add(U.card(el('b',null,'ตรวจรอบใหม่จากข้อที่ค้าง'),U.mu('สร้างรายงานใหม่จาก '+n+' ข้อที่ยังต้องแก้'),nr))}
    if(R.mine&&R.st!=='old')p.add(U.set('',[U.item('#/reports/send/'+enc(id),'ส่งให้คนนอกโครงการ','เป็นไฟล์งาน ZIP ที่อีกฝ่ายเปิดในแอปได้')]));
    if(R.edit){var tb=el('div',{class:'u2-in'});
      (function ask(on){tb.textContent='';if(!on){tb.appendChild(U.btn('ย้ายไปถังขยะ','red',function(){ask(1)}));return}
        var y=U.btn('ยืนยัน ย้ายไปถังขยะ','red',function(){U.busy(y,window.__qcActions.toTrash(id).then(function(ok){if(ok===false)throw new Error('ย้ายไม่สำเร็จ ลองอีกครั้ง')})).then(function(){A.flash('ย้ายไปถังขยะแล้ว · กู้คืนได้ภายใน 30 วัน');A.go('#/data/trash')},function(){})});
        tb.appendChild(warn('ย้ายรายงานนี้ไปถังขยะใช่ไหม กู้คืนได้ภายใน 30 วัน',el('div',{class:'u2-2b'},U.btn('ไม่ย้าย','',function(){ask(0)}),y)))})(0);p.add(tb);
      p.foot(U.link('กลับไปหน้าตรวจ','#/tasks/check/'+enc(id),'pri'))}
    else{if(R.st==='signed'&&R.mine)p.add(U.mu('รายงานที่ลงนามแล้วย้ายไปถังขยะไม่ได้ · ถ้าต้องแก้ ให้ออกฉบับแก้ไข'));end(p,R)}
  }

  /* ---------- J21-3: one check, every box ---------- */
  P['reports/item']=function(id,iid){
    var R=rep(id),it=R&&R.its.filter(function(i){return i.id===iid})[0],n=R?R.its.indexOf(it)+1:0,p=U.page({title:it?'ข้อ '+n+' · '+nm(it):'ข้อตรวจ',sub:R&&U.dot(R.name,R.work),back:['รายงาน',url('all',id)],edit:1});
    if(!it){p.add(none('ไม่พบข้อนี้ · อาจถูกลบแล้ว ดูได้ที่ “ข้อที่ลบแล้ว” ของรายงาน'));return}
    oneCheck(p.pad,R,it,p);
  };
  var PH={};   /* the photo that is open for editing */
  function oneCheck(box,R,it,p){
    var id=R.id,n=R.its.indexOf(it)+1,x=A.findItem(id,it.id);function add(){[].slice.call(arguments).forEach(function(c){if(c)box.appendChild(c)})}
    if(!p)add(el('h3',{class:'u2-h'},'ข้อ '+n+' · '+nm(it)));
    if(!R.edit){
      if(R.st==='signed')add(U.mu('ลงนามแล้ว · แก้ไม่ได้'));
      add(U.card(el('div',null,U.pill(RES[it.res||'']),' ',it.sev?U.pill([it.sev==='critical'?'red2':'ora',SEV.filter(function(s){return s[0]===it.sev})[0][1]]):null),spec(it)?U.mu(spec(it)):null),
        U.rows([['ตำแหน่ง',it.loc||'–'],it.ref&&['อ้างอิงแบบ',it.ref],it.cat&&['หมวด',it.cat],it.note&&['หมายเหตุ',it.note]]),shots(it.before,R,'รูปที่พบ',it.mk));
      if(pins(R,it.id).length)add(U.link('หมุดบนแบบ',url('pin',id,it.id)));
      if(it.res==='fix'||it.res==='bad'){
        var f=U.firm(it.ct),t=((R.d.ntf||{})[it.id]||{});
        add(el('h3',{class:'u2-h'},'การแก้และตรวจซ้ำ'),U.rows([['ผู้แก้',f?U.dot(f.name,f.contact):it.asg?A.W.nameOf(it.asg):'ยังไม่ระบุ'],it.due&&['ครบกำหนด',A.fmtDate(it.due)],['สถานะ',it.rres==='ok'?'ตรวจซ้ำผ่าน'+(it.rdate?' '+A.fmtDate(it.rdate):''):x?U.dot(x.st.label,t.at&&'แจ้งแล้ว '+A.fmtDate(t.at)+' '+A.fmtTime(t.at)):''],it.rnote&&['หมายเหตุตรวจซ้ำ',it.rnote]]),shots(it.after,R,'รูปหลังแก้',it.mk));
        var go=x&&x.st.open&&A.ui2.role()==='qc'&&A.can('ins_recheck')&&it.asg!==A.myId()?U.link('ไปตรวจซ้ำจุดนี้','#/tasks/recheck/'+enc(id)+'/'+enc(it.id),'pri'):U.link('ดูการติดตามจุดนี้','#/t/'+enc(id)+'/'+enc(it.id),'pri');
        if(p)p.foot(go);else add(go)}
      else if(p)p.foot(U.link('กลับไปรายงาน',url('all',id),'pri'));
      return;
    }
    function keep(f){f(it);return save(id,function(S){var t=itemOf(S,it.id);if(t)f(t)}).catch(function(){})}
    function text(lab,k,at,area){var i=el(area?'textarea':'input',Object.assign(area?{rows:'3'}:{type:'text'},at||{}));i.value=it[k]||'';U.typed(i,function(v){keep(function(t){t[k]=v;if(k==='loc')t.zid=''});if(k==='note')show()});return U.field(lab,i)}
    /* result and how serious; how serious sets the day it is due, when there is none */
    var sv=el('div',{class:'u2-in'}),rb=el('div'),why=el('div',{class:'u2-warn'},'ผลไม่ตรงกับค่าที่วัด · เขียนเหตุผลในช่องหมายเหตุ');
    function result(){show();rb.textContent='';rb.appendChild(U.choice('ผลตรวจ',[['ok','ผ่าน'],['fix','ต้องแก้'],['bad','ไม่ผ่าน']],it.res,function(v){keep(function(t){t.res=v});show();sever()}));rb.firstChild.classList.add('u2-r3');sever()}
    function sever(){sv.textContent='';if(it.res!=='fix'&&it.res!=='bad')return;var crit=E().mayCritical();
      sv.append(U.mu('ต้องแก้ = แก้แล้วตรวจซ้ำ · ไม่ผ่าน = รื้อทำใหม่'),el('b',null,'ความรุนแรง'),U.choice('ความรุนแรง',SEV.map(function(s){return [s[0],s[1],s[0]==='critical'&&!crit&&it.sev!=='critical']}),it.sev,function(v){var due=it.due;if(!due){var q=new Date(A.today()+'T12:00:00');q.setDate(q.getDate()+SEVD[v]);due=q.toLocaleDateString('sv-SE')}keep(function(t){t.sev=v;t.due=due})}));
      if(!crit)sv.appendChild(U.mu('“วิกฤต” เลือกได้เฉพาะ PM'))}
    /* the measured value decides the result when there is something to compare it with */
    var ms=Object.assign({v:'',u:'',lo:'',hi:'',s:''},it.ms||{}),crit=el('p',{class:'u2-mu'}),inp={};
    function meas(k,lab,at){var i=el('input',Object.assign({type:'text',inputmode:k==='u'||k==='s'?null:'decimal'},at||{}));i.value=ms[k]||'';
      inp[k]=i;U.typed(i,function(v){var was=E().verdict(it.ms),r=(k==='lo'||k==='hi')&&QCU.measRange(v);if(r){ms.lo=inp.lo.value=String(r[0]);ms.hi=inp.hi.value=String(r[1])}else ms[k]=v;
        var o=ms.v||ms.lo||ms.hi||ms.u?Object.assign({},ms):null,res=k==='v'?QCU.measRes(it.res,was,E().verdict(o)):it.res;keep(function(t){t.ms=o&&Object.assign({},o);t.res=res});if(k!=='v')E().itpKeep(it);result()});return U.field(lab,i)}
    function show(){var r=E().verdict(it.ms);crit.textContent=U.dot(U.spec(it.ms).replace('ตามแบบ','แบบกำหนด')||(it.ref?'ตามแบบ '+it.ref:''),r==='ok'?'อยู่ในเกณฑ์':r==='bad'?'นอกเกณฑ์':'',QCU.measSwap(it.ms)&&'เกณฑ์สลับกัน: ค่าต่ำสุดมากกว่าค่าสูงสุด');why.hidden=!QCU.measWhy(it)}
    result();
    add(U.card(el('b',null,'ผลตรวจ'),rb,sv,meas('v','ค่าที่วัดได้'+(ms.u?' ('+ms.u+')':'')),crit,why,
      el('details',{class:'u2-more'},el('summary',null,'แก้เกณฑ์และหน่วย'),el('div',{class:'u2-in'},el('div',{class:'u2-2b'},meas('lo','ไม่น้อยกว่า'),meas('hi','ไม่เกิน')),el('div',{class:'u2-2b'},meas('u','หน่วย',{placeholder:'เช่น มม.'}),meas('s','อ้างอิงเกณฑ์',{placeholder:'เช่น ตามแบบ'}))))));
    /* photos */
    var ph=el('div',{class:'u2-card','data-photos':'1'});add(ph);photos(ph,R,it,keep);
    /* the rest */
    var cat=el('select',null,el('option',{value:''},'ไม่ระบุ'));E().catOptions(cat,it.cat);cat.addEventListener('change',function(){keep(function(t){t.cat=cat.value})});
    var note=text('หมายเหตุ สิ่งที่พบและข้อแก้ไข','note',null,true),ta=note.querySelector('textarea');
    add(U.card(el('b',null,'รายละเอียดข้อนี้'),text('ตำแหน่ง','loc',{placeholder:'เช่น ชั้น 2 · คาน B2-3'}),U.link('หมุดบนแบบ · '+(pins(R,it.id).length?pinTx(R,it.id)+' · แตะเพื่อย้ายหรือดู':'ยังไม่ได้ปัก'),url('pin',id,it.id)),
      text('รายการตรวจ','chk'),U.field('หมวด',cat),text('อ้างอิงแบบ','ref',{placeholder:'เช่น ส-06'}),note,often(ta),mic(ta)));
    /* the same check at the next place, and delete */
    var nx=el('div',{class:'u2-in'}),nb=U.btn('เพิ่ม','',function(){var q={id:'i'+QCU.randHex(8),chk:it.chk,cat:it.cat,ref:it.ref,loc:String(it.loc||'').replace(/[^\s·]+$/,'').trim(),res:'',note:'',before:[],after:[],ms:it.ms?Object.assign({},it.ms,{v:''}):null};
        U.busy(nb,save(id,function(S){S.items.splice(S.items.indexOf(itemOf(S,it.id))+1,0,q)})).then(function(){A.flash('เพิ่มเป็นข้อ '+(n+1)+' แล้ว · ใส่ตำแหน่งใหม่');A.go(p?url('item',id,q.id):url('all',id,'i',q.id))},function(){})}),dl=el('div',{class:'u2-in'});
    (function ask(on){dl.textContent='';if(!on){dl.appendChild(U.btn('ลบข้อนี้','red',function(){ask(1)}));return}
      var y=U.btn('ยืนยัน ลบข้อนี้','red',function(){U.busy(y,save(id,function(S){toBin(S,it.id)})).then(function(){A.flash('ลบข้อ '+n+' แล้ว · กู้คืนได้ที่ “ข้อที่ลบแล้ว” ของรายงานนี้');A.go(url('all',id))},function(){})});
      dl.appendChild(warn('ลบข้อ '+n+' ใช่ไหม กู้คืนได้ที่ “ข้อที่ลบแล้ว” ของรายงานนี้',el('div',{class:'u2-2b'},U.btn('ไม่ลบ','',function(){ask(0)}),y)))})(0);
    nx.append(el('b',null,'ตรวจข้อเดียวกันที่ตำแหน่งถัดไป'),U.mu('ใช้รายการและเกณฑ์เดิม · ใส่ตำแหน่งใหม่'),nb);
    add(el('h3',{class:'u2-h'},'ตัวเลือกอื่น'),el('div',{class:'u2-card'},nx),dl);
    if(p){var k=R.its.length,to=null,ti=0;for(var i=1;i<k&&!to;i++){var y=R.its[(n-1+i)%k];if(!y.res){to=y;ti=(n-1+i)%k+1}}
      p.foot(to?U.link('บันทึก · ไปข้อ '+ti+' ที่ยังไม่ตรวจ',url('item',id,to.id),'pri'):U.link('บันทึก · กลับไปรายงาน',url('all',id),'pri'))}
  }
  function pins(R,iid){var P=R.d.plan;return P&&(P.pins[iid]||[]).filter(function(q){return P.sheets[q.s]})||[]}
  function pinTx(R,iid){var q=pins(R,iid)[0];return R.d.plan.sheets[q.s].name||'แผ่น '+(q.s+1)}
  function shots(l,R,t,mk){return (l||[]).length?el('div',{class:'u2-in'},U.mu(t),el('div',{class:'u2-ph'},l.map(function(q){var c=(R.m.cap||{})[aid(q)];return el('figure',{class:'u2-fg'},A.photoBig(aid(q),c||t,((mk||{})[aid(q)]||{}).o),c?el('figcaption',null,c):null)}))):null}
  function photos(box,R,it,keep){
    var id=R.id,K=id+'/'+it.id,cap=R.m.cap=Object.assign({},R.m.cap);
    function draw(){
      box.textContent='';var l=it.before,k=PH[K];if(!(k<l.length))k=PH[K]=-1;
      box.appendChild(el('div',{class:'u2-hr'},el('b',null,'รูปที่พบ'),el('span',{class:'u2-on'},l.length+' รูป')));
      if(l.length)box.appendChild(el('div',{class:'u2-ph'},l.map(function(q,j){return U.on(el('button',{type:'button',class:'u2-phb','aria-pressed':String(j===k),'aria-label':'รูป '+(j+1)},A.photoImg(aid(q),cap[aid(q)]||'รูป '+(j+1)),el('span',null,'รูป '+(j+1))),function(){PH[K]=j===k?-1:j;draw()})})));
      if(l.length&&k<0)box.appendChild(U.mu('แตะรูปเพื่อใส่คำบรรยาย วาด ย้าย หรือลบ'));
      if(k>=0)one(k);
      box.appendChild(el('div',{class:'u2-2b'},U.camera('+ ถ่ายรูป','',more),U.camera('+ เลือกจากเครื่อง','',more,true)));
      if(!navigator.onLine)box.appendChild(U.mu('ไปข้ออื่นต่อได้ รูปส่งเองจนครบเมื่อมีสัญญาณ'));
      if((it.after||[]).length)box.appendChild(shots(it.after,R,'รูปหลังแก้',it.mk));
    }
    function more(n){return keep(function(t){t.before=t.before.concat(n.map(function(q){return {a:q.a}}))}).then(function(){if(n.length===1)PH[K]=it.before.length-1;draw()})}
    function swap(k,a){return keep(function(t){t.before[k]={a:a}})}
    function one(k){
      var q=it.before[k],a=aid(q),c=el('input',{type:'text',maxlength:'200'});c.value=cap[a]||'';
      U.typed(c,function(v){if(v)cap[a]=v;else delete cap[a];save(id,function(S){S.meta.cap=Object.assign({},S.meta.cap);if(v)S.meta.cap[a]=v;else delete S.meta.cap[a]}).catch(function(){})});
      var tn=U.btn('หมุน 90°','',function(){var l=(it.mk||{})[a];U.busy(tn,E().photo.turn(a).then(function(n){return swap(k,n).then(function(){return moveCap(a,n)})})).then(draw,function(){})});
      function moveCap(from,to){var v=cap[from];if(!v)return;cap[to]=v;return save(id,function(S){S.meta.cap=Object.assign({},S.meta.cap);S.meta.cap[to]=v})}
      box.appendChild(el('div',{class:'u2-in u2-sub'},el('b',null,'รูปที่ '+(k+1)),U.field('คำบรรยาย',c),U.btn('ดูรูปใหญ่','',function(){A.viewPhoto(a,cap[a]||'รูปที่ '+(k+1),((it.mk||{})[a]||{}).o)}),U.link('วาดบนรูป (ลูกศร วงกลม ข้อความ)',url('draw',id,it.id,a)),
        it.before.length>1?U.btn('ย้ายไปลำดับหลัง','',function(){var j=(k+1)%it.before.length;keep(function(t){var x=t.before.splice(k,1)[0];t.before.splice(j,0,x)}).then(function(){PH[K]=j;A.flash('รูปนี้เป็นรูปที่ '+(j+1)+' แล้ว');draw()})}):null,
        el('div',{class:'u2-2b'},U.camera('เปลี่ยนรูป','',function(n){return bin(k).then(function(){return keep(function(t){t.before.splice(k,0,{a:n[0].a})})}).then(draw)},true),tn),
        U.btn('ลบรูปนี้','red',function(){var at=new Date().toISOString();bin(k,at).then(function(){PH[K]=-1;draw();var u=U.btn('ลบแล้ว · แตะเพื่อเอากลับมา','',function(){save(id,function(S){unBin(S,S.bin.map(function(e){return e.at}).indexOf(at))}).then(function(){it.before.splice(k,0,q);draw()},function(){})});box.insertBefore(u,box.children[1]||null)})})));
    }
    /* a deleted photo stays with the report for 30 days, like a deleted check */
    function bin(k,at){var q=it.before[k];it.before.splice(k,1);return save(id,function(S){var t=itemOf(S,it.id),x=t.before.splice(k,1)[0];if(x)S.bin.unshift({t:'ph',at:at||new Date().toISOString(),item:it.id,k:'before',j:k,p:x})}).catch(function(e){it.before.splice(k,0,q);throw e})}
    draw();
  }
  /* notes this person writes again and again, on this device only */
  function often(ta){
    var h={};try{h=JSON.parse(QCU.ls('qc-note-hist')||'{}')||{}}catch(e){}
    ta.addEventListener('blur',function(){var v=ta.value.trim();if(v.length<4||v.length>160)return;h[v]=(h[v]||0)+1;var o={};Object.keys(h).sort(function(a,b){return h[b]-h[a]}).slice(0,40).forEach(function(k){o[k]=h[k]});QCU.lsSet('qc-note-hist',JSON.stringify(o))});
    var l=Object.keys(h).filter(function(k){return h[k]>=2}).sort(function(a,b){return h[b]-h[a]}).slice(0,3);
    return l.length?el('div',{class:'u2-bs'},l.map(function(k){return U.btn(k.length>36?k.slice(0,34)+'…':k,'',function(){ta.value=(ta.value.trim()?ta.value.trim()+' ':'')+k;ta.dispatchEvent(new Event('change'))})})):null;
  }
  var SR=window.SpeechRecognition||window['webkitSpeechRecognition'],rec=null;
  function mic(ta){
    if(!SR)return null;var why=U.mu('เสียงจะถูกส่งไปแปลงเป็นข้อความผ่านอินเทอร์เน็ตโดยเบราว์เซอร์ · แตะอีกครั้งเพื่อเริ่ม'),b=U.btn('พูดแทนพิมพ์','',function(){
      if(rec){rec.stop();return}
      if(!navigator.onLine){A.flash('พูดแทนพิมพ์ต้องใช้อินเทอร์เน็ต ตอนนี้ไม่มีสัญญาณ');return}
      if(QCU.ls('qc-voice-ok')!=='1'&&!why.isConnected){b.after(why);return}
      QCU.lsSet('qc-voice-ok','1');why.remove();
      var r=rec=new SR();r.lang='th-TH';r.interimResults=false;b.textContent='กำลังฟัง · แตะเพื่อหยุด';
      r.onresult=function(e){var t='';for(var i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)t+=e.results[i][0].transcript;if(t){ta.value=(ta.value.trim()?ta.value.trim()+' ':'')+t.trim();ta.dispatchEvent(new Event('change'))}};
      r.onerror=function(e){A.flash(e.error==='not-allowed'?'ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน':'แปลงเสียงไม่สำเร็จ ลองอีกครั้ง')};
      r.onend=function(){rec=null;b.textContent='พูดแทนพิมพ์'};
      try{r.start()}catch(e){rec=null;b.textContent='พูดแทนพิมพ์'}});
    return b;
  }

  /* ---------- J21-4: draw on a photo. The photo itself is kept: what is shown is a second picture, and the marks as a list ---------- */
  var COL=[['#ff3b30','แดง'],['#ff9500','ส้ม'],['#ffffff','ขาว'],['#111111','ดำ']];
  /* pad(src, shapes) → {node, out()}; also used by the record forms (pwa-ui2-forms.js) */
  function pad(src,shapes,color){
    var cv=el('canvas',{class:'u2-dr','aria-label':'รูปสำหรับวาด'}),cx=cv.getContext('2d'),img=new Image(),W=0,H=0,lw=4,fs=20,L=[],cur=null,tool='arrow',col=color||COL[0][0],at=null;
    var tx=el('input',{type:'text',maxlength:'80'}),tb=el('div',{class:'u2-in',hidden:true},U.field('ข้อความบนรูป',tx),U.btn('ใส่ข้อความ','',function(){var v=tx.value.trim();if(v&&at)L.push({t:'text',c:col,a:at,s:v});at=null;tb.hidden=true;draw()})),un=U.btn('ย้อนกลับ 1 ขั้น','',function(){L.pop();draw()});
    var help=U.mu('ลากบนรูปเพื่อวาด · ใช้สองนิ้วเพื่อขยาย'),Z=1,TX=0,TY=0,pt={},pinch=null;
    function arrow(a,b){var ang=Math.atan2(b.y-a.y,b.x-a.x),len=Math.hypot(b.x-a.x,b.y-a.y),h=Math.max(lw*4,len*0.18);if(len<2)return;
      cx.beginPath();cx.moveTo(a.x,a.y);cx.lineTo(b.x,b.y);cx.stroke();cx.beginPath();cx.moveTo(b.x,b.y);cx.lineTo(b.x-h*Math.cos(ang-0.45),b.y-h*Math.sin(ang-0.45));cx.lineTo(b.x-h*Math.cos(ang+0.45),b.y-h*Math.sin(ang+0.45));cx.closePath();cx.fill()}
    /* rect and stamp: marks made with older versions */
    function shape(s){cx.save();cx.strokeStyle=cx.fillStyle=s.c;cx.lineWidth=lw;cx.lineCap=cx.lineJoin='round';cx.shadowColor='rgba(0,0,0,.55)';cx.shadowBlur=lw;
      if(s.t==='pen'){cx.beginPath();s.p.forEach(function(q,j){if(j)cx.lineTo(q.x,q.y);else cx.moveTo(q.x,q.y)});cx.stroke()}
      else if(s.t==='circle'){cx.beginPath();cx.ellipse((s.a.x+s.b.x)/2,(s.a.y+s.b.y)/2,Math.max(1,Math.abs(s.b.x-s.a.x)/2),Math.max(1,Math.abs(s.b.y-s.a.y)/2),0,0,Math.PI*2);cx.stroke()}
      else if(s.t==='arrow')arrow(s.a,s.b);
      else if(s.t==='rect')cx.strokeRect(Math.min(s.a.x,s.b.x),Math.min(s.a.y,s.b.y),Math.abs(s.b.x-s.a.x),Math.abs(s.b.y-s.a.y));
      else{cx.shadowBlur=0;cx.font='600 '+fs+'px '+getComputedStyle(document.body).fontFamily;var ls=String(s.s||'').split('\n'),g=Math.round(fs*0.3),w=0;ls.forEach(function(l){w=Math.max(w,cx.measureText(l).width)});
        var bh=ls.length*fs*1.25+g*2,x=Math.min(Math.max(0,s.a.x),W-w-g*2),y=Math.min(Math.max(0,s.a.y),H-bh);cx.fillRect(x,y,w+g*2,bh);cx.fillStyle=s.c==='#ffffff'||s.c==='#ffcc00'?'#111':'#fff';cx.textBaseline='top';ls.forEach(function(l,j){cx.fillText(l,x+g,y+g+j*fs*1.25)})}
      cx.restore()}
    function draw(){if(W){cx.drawImage(img,0,0,W,H);L.forEach(shape);if(cur)shape(cur)}un.disabled=!L.length}
    function scale(s,x,y){var o=JSON.parse(JSON.stringify(s));['a','b'].forEach(function(k){if(o[k])o[k]={x:o[k].x*x,y:o[k].y*y}});if(o.p)o.p=o.p.map(function(q){return {x:q.x*x,y:q.y*y}});return o}
    function pos(e){var r=cv.getBoundingClientRect();return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height}}
    function two(){var k=Object.keys(pt),a=pt[k[0]],b=pt[k[1]];return {d:Math.hypot(a.x-b.x,a.y-b.y)||1,x:(a.x+b.x)/2,y:(a.y+b.y)/2}}
    cv.addEventListener('pointerdown',function(e){if(!W)return;e.preventDefault();pt[e.pointerId]={x:e.clientX,y:e.clientY};try{cv.setPointerCapture(e.pointerId)}catch(x){}
      var n=Object.keys(pt).length;if(n===2){cur=null;draw();var t=two();pinch={d:t.d,x:t.x,y:t.y,z:Z,tx:TX,ty:TY};return}if(n>2||pinch)return;
      var q=pos(e);if(tool==='text'){at=q;tb.hidden=false;tx.value='';tx.focus();return}cur=tool==='pen'?{t:'pen',c:col,p:[q]}:{t:tool,c:col,a:q,b:q};draw()});
    cv.addEventListener('pointermove',function(e){if(pt[e.pointerId])pt[e.pointerId]={x:e.clientX,y:e.clientY};
      if(pinch&&Object.keys(pt).length>=2){var t=two();Z=Math.max(1,Math.min(5,pinch.z*t.d/pinch.d));TX=Z>1.01?pinch.tx+t.x-pinch.x:0;TY=Z>1.01?pinch.ty+t.y-pinch.y:0;cv.style.transform=Z>1.01?'translate('+TX+'px,'+TY+'px) scale('+Z+')':'';return}
      if(!cur)return;var q=pos(e);if(cur.t==='pen')cur.p.push(q);else cur.b=q;draw()});
    function up(e){delete pt[e.pointerId];if(pinch){if(!Object.keys(pt).length)pinch=null;return}if(!cur)return;if(cur.t==='pen'?cur.p.length>1:Math.hypot(cur.b.x-cur.a.x,cur.b.y-cur.a.y)>lw*2)L.push(cur);cur=null;draw()}
    cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
    var ready=new Promise(function(ok,fail){img.onload=function(){var k=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));W=cv.width=Math.round(img.naturalWidth*k);H=cv.height=Math.round(img.naturalHeight*k);var m=Math.max(W,H);lw=Math.max(4,Math.round(m/110));fs=Math.max(20,Math.round(m/22));L=(shapes||[]).map(function(s){return scale(s,W,H)});draw();ok()};img.onerror=function(){fail(new Error('เปิดรูปไม่ได้ · ต่ออินเทอร์เน็ตแล้วลองอีกครั้ง'))}});img.src=src;
    draw();
    return {node:el('div',{class:'u2-in'},el('div',{class:'u2-drw'},cv),help,tb,el('b',null,'เครื่องมือ'),U.choice('เครื่องมือ',[['arrow','ลูกศร'],['circle','วงกลม'],['pen','ปากกา'],['text','ข้อความ']],tool,function(v){tool=v;tb.hidden=true;help.textContent=v==='text'?'แตะตรงที่จะวางข้อความ':'ลากบนรูปเพื่อวาด · ใช้สองนิ้วเพื่อขยาย'}),
        el('b',null,'สี'),U.choice('สี',COL,col,function(v){col=v}),un),ready:ready,
      /* {blob, dataURL, shapes}: places on the photo as parts of its width and height; no marks: shapes is empty */
      out:function(){cur=null;draw();return new Promise(function(ok,fail){cv.toBlob(function(b){if(b)ok({blob:b,dataURL:cv.toDataURL('image/jpeg',0.85),w:W,h:H,shapes:L.map(function(s){var o=scale(s,1/W,1/H);['a','b'].forEach(function(k){if(o[k])o[k]={x:+o[k].x.toFixed(4),y:+o[k].y.toFixed(4)}});if(o.p)o.p=o.p.map(function(q){return {x:+q.x.toFixed(4),y:+q.y.toFixed(4)}});return o})});else fail(new Error('บันทึกรูปไม่สำเร็จ'))},'image/jpeg',0.85)})}};
  }
  P['reports/draw']=function(id,iid,a){
    var R=rep(id),it=R&&itemOf(R.d,iid),back=A.wide()?url('all',id,'i',iid):url('item',id,iid),k=it?it.before.map(aid).indexOf(a):-1,p=U.page({title:'วาดบนรูป',sub:it&&'ข้อ '+(R.its.map(function(x){return x.id}).indexOf(iid)+1)+' · '+nm(it)+' · รูปที่ '+(k+1),back:['ยกเลิก',back],edit:1});
    if(k<0||!R.edit){p.add(none(k<0?'ไม่พบรูปนี้':'ลงนามแล้ว · วาดเพิ่มไม่ได้'));return}
    var lay=(it.mk||{})[a],orig=lay?lay.o:a,box=el('div',{class:'u2-in'},U.mu('กำลังเปิดรูป…'));p.add(box,U.mu('รูปต้นฉบับยังเก็บไว้ · แก้ที่วาดได้จนกว่าจะลงนาม'));
    E().photo.url(orig).then(function(src){if(!src)throw new Error('เปิดรูปไม่ได้ · ต่ออินเทอร์เน็ตแล้วลองอีกครั้ง');var D=pad(src,lay&&lay.s,null);box.textContent='';box.appendChild(D.node);
      var ok=U.btn('ใช้รูปนี้ · กลับไปข้อตรวจ','pri',function(){U.busy(ok,D.out().then(function(r){
          return (r.shapes.length?window.claude.use('assets').then(function(s){return s.upload(r.blob)}).then(function(u){return u.id}):Promise.resolve(orig)).then(function(n){if(n===a)return;return save(id,function(S){var t=itemOf(S,iid),j=t.before.map(aid).indexOf(a),c=(S.meta.cap||{})[a];if(j<0)return;t.before[j]={a:n};t.mk=Object.assign({},t.mk);delete t.mk[a];if(r.shapes.length)t.mk[n]={o:orig,s:r.shapes};if(c){S.meta.cap=Object.assign({},S.meta.cap);S.meta.cap[n]=c}})})
            .then(function(){if(lay&&a!==orig)E().photo.drop(a)})})).then(function(){A.go(back)},function(){})});
      return D.ready.then(function(){if(p.pad.isConnected)p.foot(ok)})}).catch(function(e){box.textContent='';box.appendChild(warn(e.message))});
  };

  /* ---------- J21-5: add checks ---------- */
  P['reports/add']=function(id){
    var R=rep(id),p=U.page({title:'เพิ่มข้อตรวจ',sub:R&&R.name+' · ข้อใหม่ต่อท้ายเป็นข้อ '+(R.its.length+1),back:['รายงาน',url('all',id)],edit:1});if(!R)return gone(p);if(!R.edit){p.add(none('รายงานนี้แก้ไม่ได้'));return}
    addForm(p.pad,R,p);
  };
  var ADD={k:'tpl'};
  function addForm(box,R,p){
    var id=R.id,body=el('div',{class:'u2-in'}),ft=p?A.mainEl.querySelector('.u2-ft'):el('div',{class:'u2-in'}),cat0=R.its.map(function(i){return i.cat}).filter(Boolean).pop()||R.m.taskCat||R.m.wf||'';
    if(!p)box.appendChild(el('h3',{class:'u2-h'},'เพิ่มข้อตรวจ'));
    box.append(U.choice('เพิ่มจาก',[['tpl','จากแม่แบบ'],['prev','รายงานก่อน'],['own','เขียนเอง']],ADD.k,function(v){ADD.k=v;draw()}),body);if(!p)box.appendChild(ft);
    function put(b,l,adj){return U.busy(b,save(id,function(S){var z=S.meta.zone||'',all=S.items.filter(function(i){return !E().blank(i)});S.items=all.concat(l.map(function(q){q=Object.assign({id:'i'+QCU.randHex(8),loc:'',res:'',note:'',cat:'',ref:'',before:[],after:[]},q);if(!q.loc&&z)q.loc=z+' · ';if(adj)S.meta.adj=Object.assign({},S.meta.adj),S.meta.adj[q.id]={add:1};return q}))})).then(function(){A.flash('เพิ่ม '+l.length+' ข้อแล้ว');A.go(url('all',id));if(!p)again()},function(){})}
    /* a list to tick; what the report has already is not offered twice */
    function ticks(l,make){
      var on={},have=R.its.map(function(i){return i.chk.trim()}),lb=el('div',{class:'u2-in'}),b=U.btn('','pri',function(){put(b,l.filter(function(x,i){return on[i]}).map(make))});
      function n(){var c=Object.keys(on).filter(function(k){return on[k]}).length;b.disabled=!c;b.textContent=c?'เพิ่ม '+c+' ข้อที่เลือก':'เลือกข้อก่อน'}
      l.forEach(function(x,i){var t=String(x.chk||x),dup=have.indexOf(t.trim())>=0;on[i]=!dup;var c=el('input',{type:'checkbox',checked:!dup||null});c.addEventListener('change',function(){on[i]=c.checked;n()});lb.appendChild(el('label',{class:'u2-ck'},c,el('span',null,t,dup?el('span',{class:'u2-mu'},' (มีในรายงานนี้แล้ว)'):null)))});
      if(!l.length)lb.appendChild(U.mu('ไม่มีข้อตรวจ'));n();ft.textContent='';ft.appendChild(b);ft.hidden=false;return lb;
    }
    function draw(){
      body.textContent='';ft.textContent='';var T=E().tpl;
      if(ADD.k==='tpl'){
        var s=el('select',null,T.cats().map(function(c){return el('option',{value:c},c)})),st=el('select'),sf=U.field('ขั้นตอน',st),lb=el('div');
        if(T.cats().indexOf(cat0)>=0)s.value=cat0;
        var stages=function(){var l=T.stages(s.value);st.textContent='';st.appendChild(el('option',{value:''},'ทุกขั้นตอน'));l.forEach(function(x,i){st.appendChild(el('option',{value:String(i)},x))});sf.hidden=!l.length;list()};
        var list=function(){lb.textContent='';var c=s.value;lb.appendChild(ticks(T.list(c,st.value===''?null:+st.value),function(x){var q=E().item(x,c);q.id='i'+QCU.randHex(8);return q}))};
        s.addEventListener('change',stages);st.addEventListener('change',list);body.append(U.field('หมวดงาน',s),sf,lb);stages();
      }else if(ADD.k==='prev'){
        var ds=M.docs.filter(function(d){return d.id!==id&&(d.data.items||[]).some(function(i){return i.chk})}).sort(function(a,b){return String((b.data.meta||{}).date||'').localeCompare(String((a.data.meta||{}).date||''))}),q=el('select',null,ds.map(function(d){var m=d.data.meta||{};return el('option',{value:d.id},U.dot(m.docno||A.docTitle(d.data),m.docno&&(m.reqTitle||m.work),m.date&&A.fmtDate(m.date)))})),l2=el('div');
        if(!ds.length){body.appendChild(U.mu('ยังไม่มีรายงานก่อนหน้าในโครงการนี้'));return}
        var pick=function(){l2.textContent='';var seen={},d=ds.filter(function(x){return x.id===q.value})[0].data;l2.appendChild(ticks(d.items.filter(function(i){var k=(i.chk||'').trim();if(!k||seen[k])return false;seen[k]=1;return true}),function(i){return {chk:i.chk,cat:i.cat||'',ref:i.ref||'',ms:i.ms?{v:'',u:i.ms.u||'',lo:i.ms.lo||'',hi:i.ms.hi||'',s:i.ms.s||''}:null}}))};
        q.addEventListener('change',pick);body.append(U.field('คัดลอกจากรายงาน',q),l2,U.mu('คัดลอกเฉพาะรายการและเกณฑ์ · ไม่คัดลอกผลและรูป'));pick();
      }else{
        var f=function(ph){return el('input',{type:'text',maxlength:'300',placeholder:ph})},a=f('เช่น ระยะต่อทาบเหล็กคาน'),lo=f('เช่น คาน B2-4'),c=f('เช่น 0.48 ม.'),r=f('เช่น ส-07');
        var b=U.btn('เพิ่มข้อนี้','pri',function(){var v=a.value.trim();if(!v){A.flash('พิมพ์รายการตรวจก่อน');a.focus();return}
          var z=R.m.zone,L=lo.value.trim(),m=/^([\d.,]+)\s*(\S*)$/.exec(c.value.trim());
          put(b,[{chk:v,loc:L?(z?z+' · ':'')+L:'',ref:r.value.trim(),cat:cat0,ms:c.value.trim()?m?{v:'',u:m[2],lo:m[1],hi:'',s:''}:{v:'',u:'',lo:'',hi:'',s:c.value.trim()}:null}],true)});
        body.append(U.field('รายการตรวจ',a),U.field('ตำแหน่ง',lo),U.field('เกณฑ์ตามแบบ (ถ้ามี)',c),U.field('อ้างอิงแบบ',r));ft.appendChild(b);ft.hidden=false;
      }
    }
    draw();
  }

  /* ---------- J21-2, JD-40b: the head of the report ---------- */
  P['reports/info']=function(id,how){
    var R=rep(id),neu=how==='copy'||how==='round'||how==='new',p=U.page({title:'ข้อมูลรายงาน',sub:R&&U.dot(neu?'ร่างใหม่':R.name,R.work),back:['รายงาน',url('all',id)],edit:1});if(!R)return gone(p);
    if(A.wide())tabs(p,R,'info');banner(p,R);var m=R.m,d=R.d,WF=window.QCWF,f=m.wf&&WF?WF.get(m.wf):null;
    if(!R.edit){
      var x=m.wfx||{},w=m.wfdocs||{},g=R.g,done=(d.sign||{}).done;
      p.add(U.set('หัวรายงาน',[U.rows([['ชนิดแบบฟอร์ม',f?f.title:m.form==='safety'?'แบบตรวจความปลอดภัย':'แบบทั่วไป'],['เลขที่เอกสาร',m.docno||'–'],['งานที่ตรวจ',m.work||'–'],['วันที่ตรวจ',m.date?A.fmtDate(m.date):'–'],m.site&&['สถานที่ก่อสร้าง',m.site],['ผู้รับเหมา',m.contractor||'–'],m.weather&&['สภาพอากาศ',m.weather]])]),
        U.set('ผูกกับงาน',[U.rows([['โซน',m.zone||'–'],['งานจากแผน',m.taskName||'ไม่ผูก'],['คำขอตรวจ',m.req?m.reqTitle||'ผูกแล้ว':'ไม่ผูก']])]));
      if(f)p.add(U.set('ข้อมูลเฉพาะงาน · '+f.name,[U.rows([m.stage&&WF.stage(f,m.stage)&&['ขั้นตอน',WF.stage(f,m.stage).l]].concat(f.f.map(function(q){return x[q.k]?[q.l,String(x[q.k]).replace('T',' ')+(q.u?' '+q.u:'')]:null}),f.docs.map(function(q){var e=w[q.k];return [q.l,e&&(e.ok||(e.ph||[]).length||(e.f||[]).length||(e.lib||[]).length)?'แนบแล้ว':'ยังไม่แนบ']})))]));
      if(E().cubes(d))p.add(U.link('ผลทดสอบกำลังอัดคอนกรีต 7 / 28 วัน',url('cubes',id)));
      p.add(U.set('สรุปและลงนาม',[U.rows([['สรุปผล',{ok:'ผ่าน',fix:'ต้องแก้',bad:'ไม่ผ่าน'}[(done||{}).res]||d.summary||(R.its.some(open)?'ต้องแก้':'ผ่าน')],d.remarks&&['ข้อสังเกต',d.remarks],['ผู้ตรวจ',U.dot(g.name,g.lt,g.lic)||'–'],g.img&&['ลงนาม',g.at||g.date?A.fmtDate(g.at||g.date)+(g.at?' '+A.fmtTime(g.at)+' น.':''):'ลงนามแล้ว']])]));
      p.foot(U.link('กลับไปรายงาน',url('all',id),'pri'));return}
    if(how==='copy')p.add(good('ทำสำเนาแล้ว · ข้อตรวจครบ '+R.its.length+' ข้อ · ล้างผล รูป และลายเซ็นให้แล้ว'));
    if(how==='round')p.add(good('สร้างรอบใหม่แล้ว · มี '+R.its.length+' ข้อที่ค้าง · ผู้แก้และวันครบกำหนดเดิม'));
    var box=el('div',{class:'u2-in'});p.add(box);
    p.foot(neu?U.link('บันทึก · ไปหน้าตรวจ','#/tasks/check/'+enc(id),'pri'):U.link('บันทึก · กลับไปรายงาน',url('all',id),'pri'));
    E().open(id).then(function(ok){if(!box.isConnected)return;if(!ok){box.appendChild(warn('เปิดรายงานไม่สำเร็จ ลองอีกครั้ง'));return}head(box,id)});
  };
  function head(box,id){
    var E_=E(),WF=window.QCWF,S=function(){return E_.s()},m=S().meta;
    function put(k,v){save(id,function(s){s.meta[k]=v}).catch(function(){})}
    function text(lab,k,at){var i=el('input',Object.assign({type:'text'},at||{}));i.value=m[k]||'';U.typed(i,function(v){put(k,v)});return U.field(lab,i)}
    /* engine steps change several boxes at once: do it, then draw this page again */
    function step(fn){Promise.resolve(window.__qcForm.drain()).then(fn).then(function(){return window.__qcForm.drain()}).then(again,say)}
    var f=E_.wf.get(),kind;
    if(E_.safety())kind=U.rows([['ชนิดแบบฟอร์ม','แบบตรวจความปลอดภัย']]);
    else{var ks=el('select',{id:'rep-wf'},el('option',{value:''},'แบบทั่วไป'));if(WF)WF.groups.forEach(function(g){var l=WF.forms.filter(function(x){return x.g===g[0]});if(l.length)ks.appendChild(el('optgroup',{label:g[1]},l.map(function(x){return el('option',{value:x.id},x.title.replace(/^แบบฟอร์มตรวจ/,''))})))});ks.value=f?f.id:'';ks.addEventListener('change',function(){step(function(){E_.wf.set(ks.value)})});kind=U.field('ชนิดแบบฟอร์ม',ks)}
    var no=text('เลขที่เอกสาร','docno');box.append(U.card(el('b',null,'หัวรายงาน'),kind,no,text('งานที่ตรวจ','work'),text('วันที่ตรวจ','date',{type:'date'}),text('โครงการ','project'),text('สถานที่ก่อสร้าง','site'),text('ผู้รับเหมา','contractor'),text('สภาพอากาศ','weather')));
    /* zone, plan task, request */
    var z=el('select',{id:'rep-zone'}),zb=el('div',{class:'u2-in'});E_.zoneOpts(z);z.addEventListener('change',function(){step(function(){E_.zone(z.value)})});
    var nz=m.zone?E_.noZone(m.zone).length:0;if(nz){var za=U.btn('ใส่โซนนี้ให้ทุกข้อที่ยังไม่มีโซน','',function(){E_.zoneAll();window.__qcForm.drain().then(function(){zb.textContent='';zb.appendChild(good('ใส่ “'+m.zone+'” ให้ '+nz+' ข้อแล้ว'))})});zb.appendChild(za)}
    var t=el('select',{id:'rep-task'},el('option',{value:''},'ไม่ผูกกับแผนงาน')),tf=U.field('งานจากแผนงาน',t);
    if(m.task){t.appendChild(el('option',{value:m.task},m.taskName||m.work||'งานในแผน'));t.value=m.task}
    if(window.__qcApp&&A.planOn())window.__qcApp.planTasks().then(function(ts){
      var g={},order=[];ts.sort(function(a,b){return +(b.zone===m.zone)-+(a.zone===m.zone)}).forEach(function(x){var k=x.zone||x.group||'งานอื่น';if(!g[k]){g[k]=[];order.push(k)}g[k].push(x)});t.textContent='';t.appendChild(el('option',{value:''},'ไม่ผูกกับแผนงาน'));
      order.forEach(function(k){t.appendChild(el('optgroup',{label:k},g[k].map(function(x){return el('option',{value:x.id},(x.wbs?x.wbs+' ':'')+x.name)})))});t.value=m.task||'';
      if(m.task&&t.value!==m.task){t.appendChild(el('option',{value:m.task},m.taskName||'งานในแผน'));t.value=m.task}
      t.addEventListener('change',function(){step(function(){return E_.task(ts.filter(function(x){return x.id===t.value})[0]||null)})})},function(){});
    else tf.hidden=!m.task;
    box.append(U.card(el('b',null,'ผูกกับงาน'),U.field('โซนของรายงาน',z),zb,tf,A.ONLINE?U.rows([['คำขอตรวจ',m.req?m.reqTitle||'ผูกแล้ว':'ยังไม่ผูก']]):null));
    if(f)workForm(box,id,f,step);
    if(E_.cubes(S()))box.appendChild(U.link('ผลทดสอบกำลังอัดคอนกรีต 7 / 28 วัน',url('cubes',id)));
    var rm=el('textarea',{rows:'3',placeholder:'สิ่งที่ต้องแก้ก่อนตรวจซ้ำ'});rm.value=S().remarks||'';U.typed(rm,function(v){save(id,function(s){s.remarks=v}).catch(function(){})});
    box.append(U.card(el('b',null,'สรุปและข้อสังเกต'),U.mu('ผลสรุปเลือกในหน้าลงนาม ตอนตรวจครบแล้ว'),U.field('ข้อสังเกตเพิ่มเติม',rm)),U.mu('ชื่อและใบอนุญาตของผู้ตรวจดึงจาก “ตั้งค่าของฉัน” ตอนลงนาม'));
  }
  /* the boxes of this kind of work: definitions in pwa-workforms.js, kept in meta.stage, meta.wfx and meta.wfdocs */
  function workForm(box,id,f,step){
    var W=E().wf,WF=window.QCWF,m=E().s().meta,c=U.card(el('b',null,'ข้อมูลเฉพาะ'+(/^งาน/.test(f.name)?'':'งาน')+f.name));box.appendChild(c);
    var st=el('select',{id:'rep-stage'},m.stage?null:el('option',{value:''},'เลือกขั้นตอน'),f.st.map(function(s){return el('option',{value:s.k},s.l+' · '+WF.PT[s.pt])}));st.value=m.stage||'';st.addEventListener('change',function(){step(function(){W.stage(st.value)})});c.append(U.field('ขั้นตอนที่ตรวจ',st),U.mu('เลือกแล้วเพิ่มข้อตรวจของขั้นตอนนั้นให้ ข้อเดิมยังอยู่'));
    f.f.forEach(function(q){
      var v=(m.wfx||{})[q.k],i;v=v==null?'':String(v);
      if(q.t==='choice'){i=el('select',{'data-wf':q.k},el('option',{value:''},'เลือก'),q.o.map(function(o){return el('option',{value:o},o)}));if(v&&q.o.indexOf(v)<0)i.appendChild(el('option',{value:v},v))}
      else i=el('input',{'data-wf':q.k,type:{date:'date',time:'time',dt:'datetime-local'}[q.t]||'text',inputmode:q.t==='num'?'decimal':null,autocomplete:'off'});
      i.value=v;U.typed(i,function(n){save(id,function(s){var x=s.meta.wfx=Object.assign({},s.meta.wfx);if(n==='')delete x[q.k];else x[q.k]=n}).catch(function(){})});c.appendChild(U.field(q.l+(q.u?' ('+q.u+')':''),i))});
    var src=W.src();if(src)c.appendChild(U.btn('ใช้ข้อมูลจาก '+src,'',function(){var n=0;step(function(){n=W.fill();A.flash(n?'เติมให้ '+n+' ช่องที่ยังว่าง':'ไม่มีช่องว่างที่เติมได้')})}));
    /* papers this form asks for */
    if(f.docs.length){c.appendChild(el('b',null,'เอกสารแนบที่ต้องมี'));f.docs.forEach(function(q){var d=el('div',{class:'u2-in u2-sub','data-doc':q.k});c.appendChild(d);paper(d,q)})}
    var ms=el('p',{class:'u2-mu',id:'rep-miss'});function miss(){var l=W.missing();ms.textContent=l.length?'ยังไม่แนบ: '+l.map(function(q){return q.l}).join(', ')+' · ลงนามได้ แต่ PDF จะระบุว่ายังไม่แนบ':''}miss();c.appendChild(ms);
    function paper(d,q){
      var e=W.docs()[q.k]||{},redo=function(){if(!d.isConnected)return;d.textContent='';paper(d,q);miss()};
      function set(fn){return save(id,function(s){var w=s.meta.wfdocs=Object.assign({},s.meta.wfdocs),x=w[q.k]=Object.assign({ok:false,ph:[]},w[q.k]||{});fn(x)}).then(redo,function(){})}
      var ck=el('input',{type:'checkbox',checked:e.ok||null});ck.addEventListener('change',function(){set(function(x){x.ok=ck.checked})});
      d.append(el('label',{class:'u2-ck'},ck,el('span',null,q.l)));
      var n=(e.ph||[]).length+(e.f||[]).length+(e.lib||[]).length;if(n)d.appendChild(U.mu('แนบแล้ว '+n));
      (e.ph||[]).forEach(function(a){d.appendChild(el('div',{class:'u2-hr'},el('div',{class:'u2-ph'},A.photoImg(a,q.l)),U.btn('ลบ','red',function(){set(function(x){x.ph=(x.ph||[]).filter(function(y){return y!==a})}).then(function(){E().photo.drop(a)})})))});
      (e.f||[]).forEach(function(x){d.appendChild(el('div',{class:'u2-hr'},U.btn('ไฟล์: '+(x.n||'PDF'),'',function(){W.open(x)}),U.btn('ลบ','red',function(){set(function(y){y.f=(y.f||[]).filter(function(z){return z.a!==x.a})}).then(function(){E().photo.drop(x.a)})})))});
      (e.lib||[]).forEach(function(x){d.appendChild(el('div',{class:'u2-hr'},U.btn('คลัง: '+(x.l||'เอกสาร')+(W.gone(x)?' (ลบจากคลังแล้ว)':''),'',function(){W.openLib(x)}),U.btn('เอาออก','',function(){W.unpick(q,x.id);window.__qcForm.drain().then(redo)})))});
      d.appendChild(el('div',{class:'u2-bs'},U.camera('+ แนบรูป','',function(l){return set(function(x){x.ph=(x.ph||[]).concat(l.map(function(y){return y.a}));x.ok=true})},true),window.QCLIB?U.btn('+ แนบไฟล์ PDF','',function(){W.pdf(q,redo)}):null,window.QCLIB?U.btn('เลือกจากคลัง','',function(){W.lib(q,redo)}):null));
    }
    /* did the formwork and the steel under this pour pass? */
    var pp=E().prePour();if(pp){var no=pp.l.filter(function(q){return !q.ok});c.append(el('b',null,'ตรวจก่อนเท'),U.mu('ดูจากรายงานที่ลงนามแล้ว'));
      if(!pp.zone)c.appendChild(warn('เลือกโซนของรายงานก่อน จึงตรวจได้ว่าแบบหล่อและเหล็กเสริมผ่านแล้วหรือยัง'));
      pp.l.forEach(function(q){c.appendChild(el('div',{'data-pp':q.name},U.pill(q.ok?['grn','ผ่าน']:['red','ยังไม่ผ่าน']),' ',q.tx))});
      if(no.length)c.appendChild(warn(no.map(function(q){return q.name}).join(' และ ')+'ของ “'+pp.zone+'” ยังไม่ผ่าน · ควรตรวจให้ผ่านก่อนเท'))}
  }

  /* ---------- the compressive tests of a pour, 7 and 28 days: results of a later day, so also after signing ---------- */
  P['reports/cubes']=function(id){
    var R=rep(id),c=R&&E().cubes(R.d),p=U.page({title:'ผลทดสอบกำลังอัดคอนกรีต',sub:R&&U.dot(R.name,R.work),back:['รายงาน',url('all',id)],edit:1});if(!R)return gone(p);if(!c){p.add(none('รายงานนี้ไม่มีการเทคอนกรีต'));return}
    p.add(U.rows([['วันเท',A.fmtDate(c.pour)],['กำลังอัดที่สั่ง',c.fc!=null?c.fc+' กก./ตร.ซม.':'ยังไม่กรอก'],['ตัวอย่าง',c.n!=null?c.n+' ก้อน':'ยังไม่กรอก']]));
    if(!c.open){p.add(U.mu('กรอกผลได้เมื่อผู้ตรวจลงนามแล้ว · ผล 7 วันครบ '+A.fmtDate(c.ages[0].due)+' · ผล 28 วันครบ '+A.fmtDate(c.ages[1].due)));return}
    var may=R.mine&&A.ui2.role()==='qc';
    c.ages.forEach(function(a){
      var st=!a.done?a.late?['red2','เลยกำหนด']:['blu','รอผล']:a.res==='ok'?['grn',a.age===28?'ผ่าน':'ผ่านตามแนวโน้ม']:a.res==='bad'?['red',a.age===28?'ไม่ผ่าน':'ต่ำกว่าแนวโน้ม']:['gry','กรอกแล้ว'],k=U.card(el('div',null,el('b',null,'ผลกด '+a.age+' วัน '),U.pill(st)),U.mu('ครบกำหนด '+A.fmtDate(a.due)+(a.done?' · เฉลี่ย '+a.avg.toFixed(1)+' กก./ตร.ซม.'+(a.pct!=null?' · '+a.pct+'% ของที่สั่ง':''):'')));k.setAttribute('data-age',a.age);p.add(k);
      if(!may){k.appendChild(U.mu(a.v.length?'ค่าที่วัด '+a.v.join(', '):'ยังไม่มีผล · ผู้ตรวจเจ้าของรายงานเป็นผู้บันทึก'));return}
      var g=el('div',{class:'u2-2b'}),vals=a.raw.slice();while(vals.length<c.per)vals.push('');
      function cell(v,i){var x=el('input',{type:'text',inputmode:'decimal'});x.value=v;g.appendChild(U.field('ก้อนที่ '+(i+1),x))}vals.forEach(cell);
      function send(v,r){U.busy(b,E().open(id).then(function(){return E().cube(a.age,v,r)})).then(again,function(){})}
      var b=U.btn('บันทึกผล '+a.age+' วัน','',function(){send([].map.call(g.querySelectorAll('input'),function(x){return x.value.trim()}).filter(Boolean))});
      k.append(g,el('div',{class:'u2-bs'},U.btn('+ เพิ่มก้อน','dash',function(){cell('',g.children.length)}),b));
      if(a.age===7&&a.done)k.append(U.mu('ผล 7 วันเป็นแนวโน้ม ผู้ตรวจเป็นคนตัดสิน'),U.choice('ผลตามผู้ตรวจ',[['ok','ผ่านตามแนวโน้ม'],['bad','ต่ำกว่าแนวโน้ม']],a.res,function(v){send(null,v)}))});
    p.add(U.mu('ผล 28 วันต่ำกว่าที่สั่ง ระบบเพิ่มข้อไม่ผ่าน ให้วิศวกรพิจารณา'));
  };

  /* ---------- J17-5: a revision. The signed report stays as it is ---------- */
  P['reports/revise']=function(id){
    var R=rep(id),p=U.page({title:'ออกฉบับแก้ไข',sub:R&&R.name,back:['รายงาน',url('all',id)],edit:1});if(!R)return gone(p);
    if(R.st!=='signed'||!R.mine||A.ui2.role()!=='qc'){p.add(none(R.st==='old'?'มีฉบับแก้ไขแทนฉบับนี้แล้ว':'ออกฉบับแก้ไขได้เฉพาะผู้ตรวจที่ลงนามรายงานนี้'));return}
    if(draftOf(id)){A.go('#/tasks/check/'+enc(draftOf(id)));return}
    var n=(+R.m.revNo||0)+1,base=R.m.revNo?R.name.replace(/\s*Rev\.\d+$|-R\d+$/,''):R.name,a=el('textarea',{rows:'2',placeholder:'เช่น ข้อ 6 เพิ่มตำแหน่งที่วัด'}),b=el('textarea',{rows:'2'}),
      told=Object.keys(R.d.ntf||{}).map(function(k){return U.firm(R.d.ntf[k].ct)}).filter(function(f,i,l){return f&&l.indexOf(f)===i});
    p.add(el('p',{class:'u2-ok inf'},'ฉบับเดิมเก็บไว้ครบ แก้ไม่ได้ · ฉบับแก้ไขได้เลขใหม่ และต้องลงนามใหม่'),U.rows([['ฉบับเดิม',R.name],['ฉบับใหม่',base+'-R'+n+' (ฉบับแก้ไข R'+n+')']]),U.field('แก้เรื่องอะไร',a),U.field('เหตุผลที่ต้องแก้',b),
      told.length?U.mu(told.map(function(f){return f.contact||f.name}).join(', ')+' ได้รับใบแจ้งแก้จากรายงานนี้แล้ว ควรได้ฉบับแก้ไขด้วย'):null);
    var go=U.btn('ถัดไป: แก้เนื้อหาและลงนาม','pri',function(){if(!a.value.trim()||!b.value.trim()){A.flash('เขียนว่าแก้เรื่องอะไร และเหตุผลก่อน');(a.value.trim()?b:a).focus();return}
      U.busy(go,E().revise(id,a.value.trim(),b.value.trim())).then(function(x){A.go('#/tasks/check/'+enc(x))},function(){})});
    p.foot(U.link('ยกเลิก',url('all',id)),go);
  };

  /* ---------- J17-3, J17-6, J17-3s: the evidence file: every round of the same work in one PDF, under one code ---------- */
  /* the reports that belong together: carried on (items' cfrom/cto) or revised (meta.revOf) */
  function rounds(id){
    var by={},to={},seen={},q=[id];M.docs.forEach(function(d){by[d.id]=d;to[d.id]=to[d.id]||[]});
    M.docs.forEach(function(d){var l=[(d.data.meta||{}).revOf];(d.data.items||[]).forEach(function(i){[i.cfrom,i.cto].forEach(function(x){if(x)l.push(String(x).split('.')[0])})});
      l.forEach(function(x){if(x&&by[x]&&x!==d.id){to[d.id].push(x);to[x].push(d.id)}})});
    while(q.length){var x=q.pop();if(seen[x]||!by[x])continue;seen[x]=1;q=q.concat(to[x])}
    return Object.keys(seen).map(function(k){return by[k]}).sort(function(a,b){var m=a.data.meta||{},n=b.data.meta||{};return String(m.date||'').localeCompare(String(n.date||''))||(+m.revNo||0)-(+n.revNo||0)||String(a.data.createdAt||'').localeCompare(String(b.data.createdAt||''))});
  }
  P['reports/proof']=function(id){
    var R=rep(id),p=U.page({title:'แฟ้มหลักฐาน',sub:R&&U.dot(R.work,R.m.zone,'ทุกรอบ'),back:['รายงาน',url('all',id)]});if(!R)return gone(p);
    var all=rounds(id),l=all.filter(function(d){return E().signed(d.data)&&!(d.data.meta||{}).revBy}),un=all.filter(function(d){return !E().signed(d.data)}).length;
    if(!l.length){p.add(none('ยังไม่มีรายงานที่ลงนามแล้ว จึงยังทำแฟ้มหลักฐานไม่ได้'));return}
    function at(x){return x?A.fmtDate(x)+' '+A.fmtTime(x)+' น.':''}
    var rs=l.map(function(d,k){var x=d.data,m=x.meta||{},g=(x.sign||{}).inspector||{},it=x.items.filter(function(i){return !A.blankRow(i)}),bad=it.filter(function(i){return i.res==='fix'||i.res==='bad'}),ok2=bad.filter(function(i){return i.rres==='ok'}),
        go=bad.filter(function(i){return i.cto}).length,nt=Object.keys(x.ntf||{}).map(function(q){return x.ntf[q].n}).filter(function(n,i,a){return n&&a.indexOf(n)===i}),o=m.revOf&&all.filter(function(q){return q.id===m.revOf})[0];
      return {id:d.id,t:'รอบ '+(k+1)+' · '+A.fmtDate(m.date),rows:[['รายงาน',U.dot(m.docno||A.docTitle(x),o&&'แทนฉบับเดิม '+((o.data.meta||{}).docno||''),m.revWhat&&'แก้เรื่อง '+m.revWhat)],['ผลตรวจ',U.dot(it.length+' ข้อ','ผ่าน '+(it.length-bad.length),bad.length&&'ต้องแก้ '+bad.length+' จุด')],
        ['ลงนาม',U.dot(g.name||m.inspector,g.lt,g.lic,at(g.at||((x.sign||{}).done||{}).at))],['โฟร์แมนรับทราบ',x.sign.ack?U.dot(x.sign.ack.name||x.sign.ack.who,at(x.sign.ack.at)):'ยังไม่รับทราบ'],
        nt.length?['ใบแจ้งแก้',nt.join(', ')]:null,bad.length?['ตรวจซ้ำ',U.dot(ok2.length&&'ผ่านแล้ว '+ok2.length,go&&'ตามต่อรอบถัดไป '+go,bad.length-ok2.length-go>0&&'ยังค้าง '+(bad.length-ok2.length-go))]:null].filter(Boolean)}});
    rs.forEach(function(x){p.add(U.set(x.t,[U.rows(x.rows),U.item(url('all',x.id),'เปิดรายงานนี้')]))});
    if(un)p.add(warn('มีรายงานที่ยังไม่ลงนาม '+un+' ฉบับ · ยังไม่รวมในแฟ้ม'));
    var on=A.ONLINE&&window.__qcOnline.v()>=41,cd=el('div',{class:'u2-in'}),CODE='',title='แฟ้มหลักฐาน · '+(R.work||R.name),root=all[0],name='แฟ้มหลักฐาน-'+String((root.data.meta||{}).docno||R.name).replace(/[\\/:*?"<>|]+/g,'_')+'.pdf';p.add(cd);
    /* the same reports again give the same code; a new round gives a new one and the old file counts as replaced */
    function seal(){if(!on||CODE)return Promise.resolve(CODE);return A.W.call('seal_file',{p_project:M.project,p_key:root.id,p_title:U.dot(R.work,R.m.zone)||R.name,p_reports:l.map(function(d){return d.id})}).then(function(c){CODE=c;
      cd.textContent='';cd.appendChild(U.set('',[U.item(QCU.verifyUrl(c),'รหัสยืนยันเอกสาร '+QCU.code(c),'สแกนคิวอาร์ในไฟล์เพื่อดูว่าเป็นฉบับล่าสุดหรือไม่ · แตะเพื่อลองตรวจ')]));return c},
      function(e){if(!navigator.onLine)throw new Error('ต่ออินเทอร์เน็ตก่อน แล้วลองอีกครั้ง · แฟ้มต้องขอรหัสจากระบบ');throw e})}
    function make(){return seal().then(function(c){return E().proofFile({title:'แฟ้มหลักฐานการตรวจงาน',meta:Object.assign({},R.m,{docno:'',date:'',revNo:'',weather:''}),code:c,rows:[['จำนวนรอบ',l.length+' รอบ'],['ใช้กับ',U.dot(R.work,R.m.zone)||'-']],rounds:rs},l.map(function(d){return {id:d.id,data:d.data}}))})}
    if(on&&navigator.onLine)seal().catch(function(){});
    var sv=U.btn('บันทึกเป็นไฟล์ PDF','pri',function(){U.busy(sv,make().then(function(b){QCU.saveBlob(b,name)})).then(function(){A.flash('บันทึกไฟล์แล้ว')},function(){})}),
      sh=navigator.canShare&&U.btn('ส่งให้เจ้าของงาน','',function(){U.busy(sh,make().then(function(b){var f=new File([b],name,{type:'application/pdf'}),o={files:[f],title:title,text:U.dot(title,R.m.project)+(CODE?'\nตรวจรหัสเอกสาร: '+QCU.verifyUrl(CODE):'')};
        if(!navigator.canShare(o)){QCU.saveBlob(b,name);A.flash('เครื่องนี้แชร์ไฟล์ไม่ได้ · บันทึกไฟล์ให้แล้ว');return}
        return navigator.share(o).catch(function(e){if(e&&e.name==='AbortError')return;QCU.saveBlob(b,name);A.flash('เปิดเมนูแชร์ไม่ได้ · บันทึกไฟล์ให้แล้ว')})})).catch(function(){})});
    p.foot(sh||null,sv);
  };

  /* ---------- J16-9, J16-3: pins of a report on its drawings. One pin for a check; x and y are parts of the sheet's width and height ---------- */
  var PIN={bad:['red','ต้องแก้'],re:['pur','รอตรวจซ้ำ'],ok:['grn','ผ่าน'],none:['gry','ยังไม่ลงผล']};
  function pinSt(it){return !it.res?'none':!open(it)?'ok':it.st==='fixed'?'re':'bad'}
  P['reports/pin']=function(id,iid,sheetNo){
    var R=rep(id),cur=R&&(R.its.filter(function(i){return i.id===iid})[0]||R.its.filter(open)[0]||R.its[0]),back=cur&&iid?A.wide()?url('all',id,'i',iid):url('item',id,iid):url('all',id,'more');
    var p=U.page({title:'หมุดบนแบบ',sub:R&&U.dot(R.name,R.work),back:['กลับ',back],edit:1});if(!R)return gone(p);
    if(!cur&&!(R.d.plan&&R.d.plan.sheets.length)){p.add(none('เพิ่มข้อตรวจก่อน แล้วจึงปักหมุดได้'));return}
    banner(p,R);var box=el('div',{class:'u2-in'});p.add(box);
    var PL=R.d.plan||null,k=0,ghost=null,V={s:1,tx:0,ty:0,fit:1},stage,view,ft=A.mainEl.querySelector('.u2-ft');
    (function(){var q=cur&&pins(R,cur.id)[0],z=cur?E().plan.forZone(cur,PL):-1;k=sheetNo!=null&&sheetNo!==''&&PL&&PL.sheets[+sheetNo]?+sheetNo:q?q.s:Math.max(0,z)})();
    function store(){return save(id,function(S){S.plan=PL?JSON.parse(JSON.stringify(PL)):null})}
    function sheet(){return PL&&PL.sheets[k]}
    function apply(){stage.style.transform='translate('+V.tx+'px,'+V.ty+'px) scale('+V.s+')';stage.style.setProperty('--inv',String(1/V.s))}
    function clamp(){var s=sheet(),r=view.getBoundingClientRect(),w=s.w*V.s,h=s.h*V.s,g=60;V.tx=w<=r.width?(r.width-w)/2:Math.min(g,Math.max(r.width-w-g,V.tx));V.ty=h<=r.height?(r.height-h)/2:Math.min(g,Math.max(r.height-h-g,V.ty))}
    function fit(){var s=sheet(),r=view.getBoundingClientRect();if(!s||!r.width)return;V.fit=Math.min(r.width/s.w,r.height/s.h)||1;V.s=V.fit;clamp();apply()}
    function zoom(f,x,y){var r=view.getBoundingClientRect(),n=Math.max(V.fit*0.8,Math.min(V.fit*8,V.s*f));x=x==null?r.width/2:x-r.left;y=y==null?r.height/2:y-r.top;V.tx=x-(x-V.tx)*(n/V.s);V.ty=y-(y-V.ty)*(n/V.s);V.s=n;clamp();apply()}
    function add(l){PL=PL||{sheets:[],pins:{}};var at=PL.sheets.length;l.forEach(function(x){PL.sheets.push({a:x.a,name:x.name,w:x.w,h:x.h})});k=at;return store().then(draw,function(){})}
    function filePick(label,cls){var fi=el('input',{type:'file',accept:'image/*,application/pdf,.pdf',hidden:true}),b=el('label',{class:'u2-b '+(cls||'')},label,fi),PX=E().plan;
      fi.addEventListener('change',function(){var f=fi.files&&fi.files[0];fi.value='';if(!f)return;var base=(f.name||'แบบ').replace(/\.[a-z0-9]+$/i,'').slice(0,30),pdf=f.type==='application/pdf'||/\.pdf$/i.test(f.name||'');A.flash(pdf?'กำลังเปิดไฟล์ PDF…':'กำลังเตรียมรูปแบบ…');
        (pdf?PX.pages(f,function(i,n){A.flash('กำลังเตรียมแบบหน้า '+i+' / '+n)}).then(function(ps){return ps.reduce(function(c,b,i){return c.then(function(l){return PX.keep(b,ps.length>1?base.slice(0,22)+' · หน้า '+(i+1):base).then(function(x){return l.concat([x])})})},Promise.resolve([])).then(function(l){if(ps.more)A.flash('ไฟล์มี '+ps.total+' หน้า · เพิ่มให้ '+ps.length+' หน้าแรก แยกไฟล์ถ้าต้องการหน้าที่เหลือ');return l})}):PX.keep(f,base).then(function(x){return [x]})).then(add)
          .catch(function(e){A.flash('เพิ่มแบบไม่สำเร็จ'+(e&&e.code==='too_large'?' · ไฟล์ใหญ่เกิน':e&&e.code==='pdf'?' · เปิด PDF นี้ไม่ได้ เช่น มีรหัสผ่าน ลองบันทึกเป็นรูปแล้วเพิ่มใหม่':e&&e.code==='pdflib'?' · ต้องต่ออินเทอร์เน็ตครั้งแรกที่เปิด PDF':''))})});return b}
    /* sheets from the project's full drawing set, suggested by this check's work category and place */
    function setPick(cls){if(!A.drawsetCount())return null;var b=U.btn('+ จากชุดแบบ',cls||'',function(){
        A.drawsetPages({work:(cur&&cur.cat)||R.m.taskCat||'',loc:(cur&&cur.loc)||'',multi:true,title:'เลือกแผ่นจากชุดแบบ'},function(i,n){A.flash('กำลังเตรียมแบบ '+i+' / '+n)})
          .then(function(ps){return ps.reduce(function(c,x){return c.then(function(l){return E().plan.keep(x.blob,x.name).then(function(y){return l.concat([y])})})},Promise.resolve([]))}).then(function(l){if(l.length)return add(l)})
          .catch(function(e){A.flash('เพิ่มแบบจากชุดแบบไม่สำเร็จ'+(e&&e.message?' · '+e.message:''))})});return b}
    function draw(){
      box.textContent='';ft.textContent='';ft.hidden=true;ghost=null;var s=sheet();
      if(cur&&R.its.length>1){var cs=el('select',{id:'pin-item'},R.its.map(function(i,n){return el('option',{value:i.id},(n+1)+' · '+nm(i)+(PL&&(PL.pins[i.id]||[]).length?' ✓':''))}));cs.value=cur.id;cs.addEventListener('change',function(){cur=R.its.filter(function(i){return i.id===cs.value})[0];var q=PL&&(PL.pins[cur.id]||[])[0],z=E().plan.forZone(cur,PL);k=q?q.s:z>=0?z:k;draw()});box.appendChild(U.field('ข้อที่จะปัก',cs))}
      else if(cur)box.appendChild(el('b',null,nm(cur)));
      if(!s){
        box.appendChild(U.mu(R.edit?'ยังไม่มีแบบในรายงานนี้ · เพิ่มไฟล์ PDF หรือรูปถ่ายของแบบ แล้วแตะจุดบนแบบเพื่อวางหมุด':'รายงานนี้ไม่มีแบบ'));
        if(R.edit){box.appendChild(filePick('+ เพิ่มแบบ (รูป / PDF)'));var ds=setPick();if(ds)box.appendChild(ds);E().open(id).then(function(){var l=E().plan.project();if(l.length&&box.isConnected&&!sheet())box.append(el('b',null,'หรือใช้แบบที่มีในโครงการนี้แล้ว'),el('div',{class:'u2-list'},l.map(function(x,i){return U.btn(x.name||'แบบ '+(i+1),'',function(){add([x])})})))})}
        return}
      if(PL.sheets.length>1){var sh=U.choice('แผ่นแบบ',PL.sheets.map(function(x,i){return [String(i),x.name||'แผ่น '+(i+1)]}),String(k),function(v){k=+v;draw()});box.appendChild(sh)}else box.appendChild(el('b',null,s.name||'แบบ'));
      var nb=E().plan.newer(s);if(nb)box.appendChild(warn(el('b',null,'แบบฉบับนี้ถูกยกเลิกแล้ว'),' · มีฉบับใหม่ “'+nb+'” · ตรวจตำแหน่งกับฉบับใหม่ก่อนสั่งแก้',U.btn('รายงานที่ใช้แบบฉบับเก่า (Excel)','',function(){QCU.saveBlob(QCU.xlsx(E().plan.stale(),'ใช้แบบผิดฉบับ'),'ใช้แบบผิดฉบับ.xlsx')})));
      stage=el('div',{class:'u2-pls-st',style:'width:'+s.w+'px;height:'+s.h+'px'},el('div',{class:'u2-pins'}));view=el('div',{class:'u2-plv'},stage);box.appendChild(view);
      var hint=U.mu(''),ok=false,PS=k;
      E().plan.url(s.a).then(function(d){if(!stage.isConnected||PS!==k)return;if(!d){hint.textContent='แบบแผ่นนี้ยังไม่มาถึงเครื่องนี้ · ต่ออินเทอร์เน็ตแล้วเปิดใหม่';return}stage.insertBefore(el('img',{src:d,alt:'แบบ '+(s.name||''),draggable:'false',width:String(s.w),height:String(s.h)}),stage.firstChild);ok=true;paint()});
      box.append(hint,el('div',{class:'u2-bs'},U.btn('ย่อ','',function(){zoom(1/1.5)}),U.btn('พอดีจอ','',fit),U.btn('ขยาย','',function(){zoom(1.5)})),
        el('div',{class:'u2-lg'},['bad','re','ok','none'].map(function(x){return el('span',null,U.pill(PIN[x]))})));
      function paint(){var L=stage.querySelector('.u2-pins');L.textContent='';
        R.its.forEach(function(it,n){(PL.pins[it.id]||[]).forEach(function(q){if(q.s!==k||ghost&&it===cur)return;var b=el('button',{type:'button',class:'u2-pin '+PIN[pinSt(it)][0]+(it===cur?' cur':''),'data-pin':it.id,style:'left:'+q.x*100+'%;top:'+q.y*100+'%','aria-label':'หมุดข้อ '+(n+1)+' '+nm(it)+' '+PIN[pinSt(it)][1]},String(n+1));
          U.on(b,function(e){e.stopPropagation();cur=it;ghost=null;paint()});L.appendChild(b)})});
        if(ghost)L.appendChild(el('span',{class:'u2-pin blu cur',style:'left:'+ghost.x*100+'%;top:'+ghost.y*100+'%'},String(R.its.indexOf(cur)+1)));
        var has=cur&&(PL.pins[cur.id]||[]).length,sl=box.querySelector('#pin-item');if(sl)sl.value=cur.id;ft.textContent='';ft.hidden=false;
        hint.textContent=!ok?'กำลังเปิดแบบ…':!R.edit?'ดูอย่างเดียว · ถ่างนิ้วเพื่อขยาย':ghost?'แตะที่อื่นเพื่อย้ายหมุดก่อนบันทึกได้':has?'ข้อ '+(R.its.indexOf(cur)+1)+' ปักแล้ว · แตะที่อื่นบนแบบเพื่อย้าย':'แตะบนแบบตรงจุดที่ตรวจ';
        if(ghost){var g=ghost,b=U.btn('ใช้ตำแหน่งนี้','pri',function(){PL.pins[cur.id]=[{s:k,x:g.x,y:g.y}];U.busy(b,store()).then(function(){ghost=null;A.flash('บันทึกตำแหน่งบนแบบแล้ว');paint()},function(){})});ft.append(U.btn('ยกเลิก','',function(){ghost=null;paint()}),b);return}
        if(R.edit&&has)ft.appendChild(U.btn('ลบหมุดข้อนี้','red',function(){var was=PL.pins[cur.id],w=cur;delete PL.pins[cur.id];store().then(function(){paint();hint.after(U.btn('ลบหมุดแล้ว · แตะเพื่อเอากลับมา','',function(e){PL.pins[w.id]=was;e.target.remove();store().then(paint,function(){})}))},function(){PL.pins[w.id]=was})}));
        var nx=R.edit&&R.its.filter(function(i){return !(PL.pins[i.id]||[]).length&&i!==cur})[0];if(has&&nx)ft.appendChild(U.btn('ไปข้อที่ยังไม่ได้ปัก','',function(){cur=nx;paint()}));
        ft.appendChild(U.link(iid?'กลับไปข้อตรวจ':'กลับไปรายงาน',back,'pri'))}
      /* one finger moves, two fingers or the wheel zoom, a tap places */
      var pt={},st=null;
      view.addEventListener('pointerdown',function(e){if(e.target.closest('button'))return;try{view.setPointerCapture(e.pointerId)}catch(x){}pt[e.pointerId]={x:e.clientX,y:e.clientY};var a=Object.keys(pt);
        if(a.length===1)st={x:e.clientX,y:e.clientY,tx:V.tx,ty:V.ty};else if(a.length===2){var u=pt[a[0]],w=pt[a[1]];st={two:1,mv:1,d:Math.hypot(u.x-w.x,u.y-w.y)||1}}});
      view.addEventListener('pointermove',function(e){if(!pt[e.pointerId]||!st)return;pt[e.pointerId]={x:e.clientX,y:e.clientY};var a=Object.keys(pt);
        if(st.two&&a.length===2){var u=pt[a[0]],w=pt[a[1]],d=Math.hypot(u.x-w.x,u.y-w.y)||1;zoom(d/st.d,(u.x+w.x)/2,(u.y+w.y)/2);st.d=d;return}
        if(a.length!==1||st.two)return;var dx=e.clientX-st.x,dy=e.clientY-st.y;if(Math.abs(dx)+Math.abs(dy)>6)st.mv=1;if(st.mv){V.tx=st.tx+dx;V.ty=st.ty+dy;clamp();apply()}});
      function up(e){if(!pt[e.pointerId])return;delete pt[e.pointerId];if(Object.keys(pt).length)return;var t=st;st=null;if(!t||t.mv||e.type!=='pointerup'||!R.edit||!ok||!cur)return;
        var r=stage.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;if(x<0||x>1||y<0||y>1)return;ghost={x:x,y:y};paint()}
      view.addEventListener('pointerup',up);view.addEventListener('pointercancel',up);
      view.addEventListener('wheel',function(e){e.preventDefault();zoom(e.deltaY<0?1.2:1/1.2,e.clientX,e.clientY)},{passive:false});
      paint();fit();
      if(R.edit){var nmI=el('input',{type:'text',maxlength:'40'});nmI.value=s.name||'';U.typed(nmI,function(v){if(v){s.name=v;store().catch(function(){})}});var pn=Object.keys(PL.pins).reduce(function(a,i){return a+PL.pins[i].filter(function(q){return q.s===k}).length},0),dl=el('div',{class:'u2-in'});
        (function ask(on){dl.textContent='';if(!on){dl.appendChild(U.btn('ลบแผ่นนี้','red',function(){ask(1)}));return}
          dl.appendChild(warn('ลบแผ่นนี้ใช่ไหม'+(pn?' หมุด '+pn+' จุดบนแผ่นนี้จะหายไปด้วย':''),el('div',{class:'u2-2b'},U.btn('ไม่ลบ','',function(){ask(0)}),U.btn('ยืนยัน ลบแผ่นนี้','red',function(){
            PL.sheets.splice(k,1);Object.keys(PL.pins).forEach(function(i){PL.pins[i]=PL.pins[i].filter(function(q){return q.s!==k}).map(function(q){return q.s>k?{s:q.s-1,x:q.x,y:q.y}:q});if(!PL.pins[i].length)delete PL.pins[i]});k=0;if(!PL.sheets.length)PL=null;store().then(draw,function(){})}))))})(0);
        box.append(el('details',{class:'u2-card'},el('summary',null,'แบบในรายงานนี้'),el('div',{class:'u2-in'},U.field('ชื่อแผ่นนี้',nmI),filePick('+ เพิ่มแบบ (รูป / PDF)'),setPick(),dl)))}
    }
    draw();
  };
  return {pad:pad};
};
