/* Files and the trash: deleted reports (J21-10), a ZIP to take in (J21-11) and a ZIP for someone outside the project (J21-12);
   on a computer JD-44 and JD-45. What a file holds and how it is checked: pwa-send.js. The trash itself: index.html. */
window.QAui2files=function(A){
  'use strict';
  var el=A.el,U=A.u,P=U.pages;
  function mb(n){return n<1048576?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toFixed(1)+' MB'}
  function warn(){return el.apply(null,['div',{class:'u2-warn'}].concat([].slice.call(arguments)))}
  function copy(t,say){(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(function(){say('คัดลอกแล้ว · วางในแชทถึงผู้ส่งได้เลย')},function(){say('คัดลอกไม่ได้ · กดค้างที่ข้อความแล้วเลือกคัดลอก')})}

  /* ---------- J21-10 ---------- */
  P['data/trash']=function(){
    var Q=window.__qcActions,p=U.page({title:'ถังขยะ',sub:'เก็บไว้ 30 วัน แล้วลบถาวรให้เอง',back:['ข้อมูลในเครื่อง','#/data']}),off=A.ONLINE&&!navigator.onLine,l=Q.trash();
    if(off)p.add(el('p',{class:'u2-ok inf'},'ไม่มีอินเทอร์เน็ต · กู้คืนได้เลย ส่งขึ้นระบบเมื่อมีสัญญาณ · ลบถาวรได้ตอนมีอินเทอร์เน็ต'));
    if(!l.length)p.add(U.card(el('b',null,'ถังขยะว่าง'),U.mu('ร่างที่ลบจะอยู่ที่นี่ 30 วัน')));
    l.forEach(function(x){
      var m=(x.data||{}).meta||{},nm=x.folder?'โฟลเดอร์ '+x.folder:m.docno||m.reqTitle||m.work||A.docTitle(x.data),c=el('div',{class:'u2-del','data-id':x.id});
      function done(t,b){c.textContent='';c.appendChild(el('div',{class:'u2-ok'},t+' ',b||null))}
      function act(b,pr,fn){U.busy(b,pr.then(function(ok){if(ok===false)throw new Error('ทำไม่สำเร็จ ลองอีกครั้ง');fn()})).catch(function(){})}
      function show(){c.textContent='';
        var rs=U.btn('กู้คืน','',function(){act(rs,Q.restore(x.id),function(){
            var b=x.folder?null:U.btn('ย้ายกลับไปถังขยะ','',function(){act(b,Q.toTrash(x.id),show)});done('กู้คืน “'+nm+'” แล้ว'+(x.folder?'':' · อยู่ในคลังรายงาน'),b)})}),
          rm=U.btn('ลบถาวร','red',function(){ask()});rm.disabled=off;
        c.appendChild(U.card(el('b',null,U.dot(nm,m.docno?m.reqTitle||m.work:null)),U.mu(U.dot('ลบ '+A.fmtDate(x.data.deletedAt)+' '+A.fmtTime(x.data.deletedAt),'เหลือ '+x.left+' วัน',x.folder&&'รายงานข้างในไม่ถูกลบ')),el('div',{class:'u2-2b'},rs,rm)))}
      function ask(){c.textContent='';var y=U.btn('ยืนยัน ลบถาวร','red',function(){act(y,Q.purge(x.id),function(){done('ลบ “'+nm+'” ถาวรแล้ว')})});
        c.appendChild(el('div',{class:'u2-warn stop'},el('b',null,'ลบ “'+nm+'” ถาวรใช่ไหม'),' ลบแล้วกู้คืนไม่ได้'+(x.folder?'':' รวมรูปในรายงานด้วย'),el('div',{class:'u2-2b'},U.btn('ไม่ลบ','',show),y)))}
      show();p.add(c)});
    p.add(U.mu('เห็นเฉพาะที่คุณลบ · รายงานที่ลงนามแล้วไม่มีในถังขยะ'));
  };

  /* ---------- J21-11 ---------- */
  P['data/zip']=function(){
    var p=U.page({title:'นำเข้าไฟล์ ZIP',sub:'ไฟล์สำรองหรือไฟล์งานจากคนอื่น',back:['ข้อมูลในเครื่อง','#/data']}),box=el('div',{class:'u2-list'}),ft=el('div',{class:'u2-ct'}),turn=0,f=el('input',{type:'file',id:'zip-file',accept:'.zip,.qcz,application/zip,application/octet-stream',hidden:true,'aria-label':'เลือกไฟล์ ZIP'});
    p.add(box,f);
    if(A.ONLINE){p.add(warn('นำเข้าไฟล์ใช้ได้ในโหมดออฟไลน์ · โหมดออนไลน์ข้อมูลของคุณอยู่ในระบบแล้ว และคนในโครงการเห็นงานกันในแอป'));return}
    p.foot(ft);
    function put(nodes,foot){box.textContent='';ft.textContent='';nodes.forEach(function(n){if(n)box.appendChild(n)});foot.forEach(function(n){ft.appendChild(n)})}
    function choose(t){return U.btn(t,'pri',function(){f.click()})}
    function first(){turn++;put([U.card(el('b',null,'เลือกไฟล์ ZIP'),U.mu('ใช้ได้ทั้งไฟล์สำรองของแอป และไฟล์งานที่คนอื่นส่งมา แอปตรวจไฟล์ก่อน และให้คุณยืนยันก่อนนำเข้าเสมอ'))],[choose('เลือกไฟล์')])}
    f.addEventListener('change',function(){
      var x=f.files&&f.files[0],me=++turn;f.value='';if(!x)return;
      put([U.card(el('b',null,'กำลังตรวจไฟล์'),U.mu(x.name+' · '+mb(x.size)),U.mu('ยังไม่มีการเปลี่ยนข้อมูลในเครื่อง'))],[U.btn('ยกเลิก','',first)]);
      window.__qcSend.read(x).then(function(r){if(me!==turn||!box.isConnected)return;if(!r.ok)broken(r);else found(x,r)})});
    function broken(r){put([el('div',{class:'u2-warn stop'},el('b',null,'นำเข้าไม่ได้'),' ไฟล์ไม่ครบหรือเสียระหว่างส่ง ไม่ได้นำเข้าอะไรเลย ข้อมูลในเครื่องยังเหมือนเดิม ขอให้ผู้ส่งสร้างไฟล์แล้วส่งใหม่'),
      el('details',{class:'u2-more'},el('summary',null,'รายละเอียด'),r.errors.slice(0,8).map(U.mu))],[choose('เลือกไฟล์อื่น')])}
    function found(x,r){
      var n=r.n,todo=n.new+n.update+n.conflict;
      if(!todo&&(r.kind==='send'||!r.photos&&!r.more)){put([el('div',{class:'u2-ok'},el('b',null,'ทุกฉบับมีในเครื่องแล้ว'),' ไม่มีอะไรต้องนำเข้า')],[U.link('กลับไปข้อมูลในเครื่อง','#/data','pri')]);return}
      var go=U.btn('ยืนยัน นำเข้า'+(todo?' '+todo+' ฉบับ':''),'pri',function(){go.disabled=no.disabled=true;
        r.run(function(a,b){if(a%5===0||a===b)go.textContent='กำลังนำเข้ารูป '+a+' / '+b}).then(function(d){done(r,d)},function(e){go.disabled=no.disabled=false;go.textContent='ลองใหม่';A.flash('นำเข้าไม่สำเร็จ ('+e.message+') · ข้อมูลเดิมในเครื่องไม่ถูกแก้')})}),no=U.btn('ไม่นำเข้า','',first);
      put([U.set(x.name,[U.rows([r.kind==='send'?['ผู้ส่ง',r.from||'ไม่ระบุ']:['ไฟล์สำรอง',r.at?A.fmtDate(r.at)+' '+A.fmtTime(r.at):'ของแอปนี้'],r.code?['รหัสยืนยัน',r.code]:null,['รูปใหม่',r.photos+' รูป · ครบทุกไฟล์']])]),
        U.set('ในไฟล์มี '+(todo+n.same)+' ฉบับ',[U.rows([['ใหม่',n.new+' ฉบับ · จะเพิ่มเข้าเครื่อง'],['ใหม่กว่าในเครื่อง',n.update+' ฉบับ · จะใช้ฉบับในไฟล์แทน'],[r.kind==='send'?'เหมือนกัน':'ในเครื่องมีแล้ว',n.same+' ฉบับ · ข้าม'],r.kind==='send'?['แก้ไว้ทั้งสองฝั่ง',n.conflict+' ฉบับ · เก็บไว้ทั้งสองฉบับ ไม่ทับของเดิม']:null])]),
        el('details',{class:'u2-more'},el('summary',null,'ดูรายชื่อ'),r.items.map(function(i){return U.mu(U.dot(i.title||'ฉบับยังไม่ตั้งชื่อ',{new:'ใหม่',update:'แทนฉบับเดิม',same:'ข้าม',conflict:'เก็บทั้งสองฉบับ'}[i.kind]))}))].concat(r.warn.map(function(w){return warn(w)})),[go,no])}
    function done(r,d){
      var nodes=[el('div',{class:'u2-ok'},el('b',null,'นำเข้าแล้ว'),' '+U.dot('เพิ่ม '+d.added+' ฉบับ','แทนฉบับเก่า '+d.replaced+' ฉบับ','รูปใหม่ '+d.photos+' รูป','อยู่ในคลังรายงาน')),d.note?U.mu(d.note):null];
      if(r.kind==='send'){
        var who=el('input',{type:'text',value:QCU.ls('qc-sender-name')||'',placeholder:'ชื่อผู้รับ',autocomplete:'name'}),out=el('p',{class:'u2-mu',id:'rc-text',style:'white-space:pre-wrap'}),say=el('p',{class:'u2-ok',hidden:true}),txt='',
          tell=function(t){say.hidden=false;say.textContent=t},make=function(){var n=who.value.trim();txt='';b1.disabled=b2.disabled=!n;if(!n){out.textContent='กรอกชื่อผู้รับก่อน';return}
            r.receipt(n).then(function(x){if(who.value.trim()===n){txt=x.text;out.textContent=txt}})},
          b1=U.btn('คัดลอกข้อความ','',function(){QCU.lsSet('qc-sender-name',who.value.trim());copy(txt,tell)}),b2=U.btn('ส่งทาง LINE','',function(){QCU.lsSet('qc-sender-name',who.value.trim());if(navigator.share)navigator.share({text:txt}).then(function(){tell('เปิดเมนูแชร์ของเครื่องแล้ว')},function(){});else window.open('https://line.me/R/msg/text/?'+encodeURIComponent(txt),'_blank','noopener')});
        who.addEventListener('input',make);make();
        nodes.push(U.set('ส่งใบตอบรับให้ผู้ส่ง',[U.mu('ผู้ส่งจะรู้ว่าคุณได้รับไฟล์ครบ'),U.field('ชื่อผู้รับ',who),out,el('div',{class:'u2-2b'},b1,b2),say]))}
      put(nodes,[U.link('ไปคลังรายงาน','#/reports','pri')])}
    first();
  };

  /* ---------- J21-12 ---------- */
  P['reports/send']=function(id){
    var S=window.__qcSend,ls=QCU.ls,back=id?['รายงาน','#/reports/view/'+encodeURIComponent(id)]:['คลังรายงาน','#/reports'],p=U.page({title:'ส่งให้คนนอกโครงการ',sub:'เป็นไฟล์งานที่อีกฝ่ายเปิดในแอปได้',back:back,edit:true}),box=el('div',{class:'u2-list'}),ft=el('div',{class:'u2-ct'}),
      name=el('input',{type:'text',value:ls('qc-sender-name')||'',placeholder:'เช่น สมชาย ใจดี',autocomplete:'name'}),code=el('input',{type:'text',value:ls('qc-code')||'',maxlength:'6',placeholder:'เช่น A',autocapitalize:'characters'}),
      ext=el('select',null,el('option',{value:'zip'},'ZIP (ค่าเริ่มต้น)'),el('option',{value:'qcz'},'QCZ (ถ้า LINE หรืออีเมลไม่รับ ZIP)')),sel={},forms=[],sent=S.sent();
    ext.value=ls('qc-send-ext')==='qcz'?'qcz':'zip';if(id)sel[id]=1;p.add(box);p.foot(ft);
    function put(nodes,foot){box.textContent='';ft.textContent='';nodes.forEach(function(n){if(n)box.appendChild(n)});foot.forEach(function(n){if(n)ft.appendChild(n)});var sc=p.pad.parentElement;if(sc)sc.scrollTop=0}
    function chosen(){return Object.keys(sel).filter(function(k){return sel[k]})}
    function gapsOf(){return chosen().filter(function(k){return k.indexOf('f:')}).map(function(k){var d=window.__qcGetDoc(k),g=d&&S.gaps(d);return g&&g.blank+g.pend?{d:d,g:g}:null}).filter(Boolean)}
    var go=U.btn('','pri',function(){
      if(!name.value.trim()){A.flash('กรอกชื่อผู้ส่งก่อน');name.focus();return}
      QCU.lsSet('qc-sender-name',name.value.trim());QCU.lsSet('qc-code',code.value.trim().replace(/[^A-Za-z0-9ก-๙]/g,'').slice(0,6));QCU.lsSet('qc-send-ext',ext.value);
      var g=gapsOf();if(g.length)gapPage(g);else make(go)});
    function label(){var n=chosen().length;go.disabled=!n;go.textContent=!n?'เลือกรายงานก่อน':gapsOf().length?'ตรวจความครบ '+n+' ฉบับ':'สร้างไฟล์ '+n+' ฉบับ'}
    function tick(k,t,sub){var c=el('input',{type:'checkbox',checked:sel[k]?true:null});c.addEventListener('change',function(){sel[k]=c.checked?1:0;label()});return el('label',{class:'u2-ck u2-ckr'},c,el('span',null,el('b',null,t),sub?U.mu(sub):null))}
    function list(){
      var docs=window.__qcDocs().sort(function(a,b){return a.id===id?-1:b.id===id?1:String(b.data.updatedAt||'').localeCompare(String(a.data.updatedAt||''))});
      put([A.ONLINE?el('p',{class:'u2-ok inf'},'คนในโครงการเห็นรายงานในแอปอยู่แล้ว · หน้านี้ใช้กับคนนอกโครงการหรือต่างบริษัท'):null,
        U.field('ชื่อผู้ส่ง',name),U.field('รหัสผู้ตรวจ',code),U.mu('นำหน้าเลขที่ เพื่อไม่ให้ซ้ำกับผู้ตรวจอื่น'),U.field('ชนิดไฟล์',ext),el('h3',{class:'u2-h'},'รายงานที่จะส่ง'),docs.length+forms.length?null:U.mu('ยังไม่มีรายงานในเครื่อง')]
        .concat(docs.map(function(x){var m=x.data.meta||{},g=S.gaps(x.data),s=sent[x.id];return tick(x.id,S.titleOf(x.data),U.dot(m.date&&A.fmtDate(m.date),g.blank+g.pend?'ค้าง '+(g.blank+g.pend)+' ข้อ':'ครบ',s&&(s.ack?'ผู้รับยืนยันแล้ว':'เคยสร้างไฟล์ '+A.fmtDate(s.at))))}),
          forms.map(function(d){return tick('f:'+d.id,window.__qcForms.titleOf(d),'รายงานแบบอื่น')}),
          el('details',{class:'u2-more'},el('summary',null,'มีใบตอบรับจากผู้รับแล้ว'),receipt())),[go]);label()}
    function gapPage(g){put([warn(el('b',null,'มีรายงานที่ยังไม่ครบ'),el('br'),g.map(function(x){return el('span',null,S.titleOf(x.d)+' ยังค้าง '+(x.g.blank+x.g.pend)+' ข้อ',el('br'))}),'ส่งได้ แต่ผู้รับจะเห็นว่ายังไม่ปิดงาน')],[(function(){var b=U.btn('ส่งทั้งที่ยังไม่ครบ','pri',function(){make(b)});return b})(),U.btn('กลับไปเลือกใหม่','',list)])}
    function make(b){U.busy(b,S.build(chosen()).then(ready,function(e){list();box.insertBefore(el('div',{class:'u2-warn stop'},e.user?e.message:'สร้างไฟล์ไม่สำเร็จ: '+e.message,(e.list||[]).slice(0,8).map(U.mu)),box.firstChild)}))}
    function ready(k){
      var f=S.fileOf(k,ext.value),n=k.manifest.docs.length+(k.manifest.forms||[]).length,can=!!navigator.share&&(!navigator.canShare||navigator.canShare({files:[f]})),how=can?'share':'save',say=el('p',{class:'u2-ok',hidden:true}),tell=function(t){say.hidden=false;say.textContent=t};
      function save(){QCU.saveBlob(k.blob,f.name);S.markSent(k,'save');tell('บันทึกไฟล์แล้ว · แนบในแชทหรืออีเมลเอง แล้วรอใบตอบรับ')}
      put([U.set('ตรวจไฟล์แล้ว ครบ',[U.rows([['ไฟล์',f.name],['รายงาน',n+' ฉบับ'],['รูป',k.photos+' รูป · '+mb(k.size)],['รหัสยืนยัน',k.manifest.code]])]),k.size>15*1048576?warn('ไฟล์ใหญ่ '+mb(k.size)+' · อีเมลหรือ LINE อาจรับไม่ได้ ลองส่งทีละฉบับ'):null,
        el('h3',{class:'u2-h'},'ส่งทาง'),U.choice('ส่งทาง',[['share','LINE หรืออีเมล · เปิดเมนูแชร์ของเครื่อง',!can],['save','บันทึกไฟล์ · แล้วแนบเอง']],how,function(v){how=v}),say,U.set('ใบตอบรับจากผู้รับ',[receipt()])],
        [U.btn('ส่งไฟล์','pri',function(){if(how==='save'){save();return}
          navigator.share({files:[f],title:'ส่งงาน '+k.manifest.code}).then(function(){S.markSent(k,'share');tell('เปิดเมนูแชร์แล้ว · แอปรู้ไม่ได้ว่าปลายทางได้รับหรือยัง ให้รอใบตอบรับ')},function(e){if(e&&e.name==='AbortError')tell('ยกเลิกการส่ง ยังไม่มีการทำเครื่องหมายว่าส่งแล้ว');else save()})}),U.btn('เลือกรายงานใหม่','',list)])}
    function receipt(){
      var t=el('textarea',{rows:'3',placeholder:'วางที่นี่','aria-label':'ข้อความใบตอบรับ',id:'sd-receipt'}),out=el('div',{role:'status'}),b=U.btn('ตรวจใบตอบรับ','',function(){U.busy(b,S.verifyReceipt(t.value)).then(function(r){out.textContent='';out.appendChild(el('p',{class:r.ok?'u2-ok':'u2-warn stop'},r.msg))},function(){})});
      return el('div',{class:'u2-list'},U.mu('วางข้อความที่ผู้รับส่งกลับมา เพื่อยืนยันว่าได้ไฟล์ครบ'),el('div',{class:'u2-f'},t),b,out)}
    list();window.__qcForms.listDocs().then(function(l){if(!l.length||!go.isConnected)return;forms=l;list()});
  };
};
