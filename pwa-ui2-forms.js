/* The record forms (daily report, pour permit… and the forms a PM builds): choose one (J21-6, JD-41), the ones already filled
   (J21-7, JD-42), fill one in (J21-8, JD-42f) and build one (J21-9, JD-43). Data, PDF and storage: pwa-forms.js. */
window.QAui2forms=function(A){
  'use strict';
  var el=A.el,U=A.u,P=U.pages,F=function(){return window.__qcForms},HOLD={H:['red','หยุดรอตรวจ'],W:['blu','ตรวจร่วม']};
  /* building forms is for people who run the project (offline: the device's owner) */
  function mayBuild(){return !A.buildOn||A.buildOn()}
  function clock(iso){return A.fmtTime(iso)+' น.'}
  function foreign(d){return !!(A.ONLINE&&d._owner&&d._owner!==A.myId())}
  function lines(s){return String(s||'').split('\n').map(function(x){return x.trim()}).filter(Boolean)}
  function commas(s){return String(s||'').split(',').map(function(x){return x.trim()}).filter(Boolean)}
  function inp(type,v,fn,at){
    var i=el(type==='area'?'textarea':'input',Object.assign(type==='area'?{rows:'3'}:{type:type==='number'?'text':type,inputmode:type==='number'?'decimal':null},at||{}));
    i.value=v==null?'':v;i.addEventListener('input',function(){fn(i.value)});return i;
  }
  function pick(opts,v,fn,at){var s=el('select',at||null,opts.map(function(o){return el('option',{value:o[0]},o[1])}));s.value=v||'';s.addEventListener('change',function(){fn(s.value)});return s}
  /* "ask first" in place: what · [no] [yes] */
  function confirm(text,yes,fn,no){return el('div',{class:'u2-warn stop'},text,el('div',{class:'u2-2b'},U.btn('ไม่ลบ','',no),U.btn(yes,'red',fn)))}

  /* ---------- J21-6 choose a form. For an inspection report: the zone, plan task or request it was asked for is kept in pwa-app.js ---------- */
  P['tasks/forms']=function(){
    var p=U.page({title:'เลือกแบบฟอร์ม',sub:'แบบที่ใช้บ่อยอยู่บนสุด · เปิดหมวดเพื่อดูทั้งหมด',back:['กลับ','#/tasks/inspect']}),WF=window.QCWF,last=window.__qcHome&&window.__qcHome.lastForm(),built=el('div',{class:'u2-list'});
    function name(f){return f.title.replace(/^แบบฟอร์มตรวจ/,'')}
    function insp(id,title,pt,sub){var n=U.line(function(){A.startForm(id)},title,HOLD[pt],sub);n.setAttribute('data-form',id);return n}
    function wf(f){return insp('wf:'+f.id,name(f),['H','W'].filter(function(k){return f.st.some(function(s){return s.pt===k})})[0],f.st.map(function(s){return s.l.split(':')[0]}).join(' · '))}
    function rec(f,sub){var n=U.line(function(){start(f.id)},f.name,null,sub);n.setAttribute('data-form',f.id);return n}
    function group(t,list,open){return el('details',{class:'u2-card u2-grp',open:open||null},el('summary',null,el('span',null,t),el('span',{class:'u2-on'},list.length+' แบบ')),list)}
    if(last){var used=A.M.docs.filter(A.isMine).filter(function(d){var m=d.data.meta||{};return last.id.indexOf('wf:')===0?m.wf===last.id.slice(3):!m.wf&&(m.form==='safety')===(last.id==='safety')}).map(function(d){return (d.data.meta||{}).date||''}).sort().pop(),lf=last.id.indexOf('wf:')===0&&WF.get(last.id.slice(3));
      p.add(el('h3',{class:'u2-h'},'ใช้ล่าสุด'),insp(last.id,lf?name(lf):last.name,lf&&['H','W'].filter(function(k){return lf.st.some(function(s){return s.pt===k})})[0],used?'ใช้เมื่อ '+A.fmtDate(used):''))}
    p.add(el('p',{class:'u2-ok inf'},el('b',null,'ตรวจงาน'),' · ข้อที่ไม่ผ่านจะส่งไปแก้ ตรวจซ้ำ และลงนาม'));
    if(WF)WF.groups.forEach(function(g,i){var l=WF.forms.filter(function(f){return f.g===g[0]});if(l.length)p.add(group(g[1],l.map(wf),!last&&!i))});
    p.add(group('ทุกงาน',[insp('qc-inspection','แบบทั่วไป','','ตรวจงานที่ไม่มีแบบเฉพาะ'),insp('safety','แบบตรวจความปลอดภัย','','นั่งร้าน · ราวกันตก · ประชุมก่อนเริ่มงาน')]),
      el('p',{class:'u2-ok inf'},el('b',null,'บันทึกเป็นหลักฐาน'),' · เก็บและพิมพ์ PDF ไม่มีการส่งไปแก้'),
      group('แบบสำเร็จรูป',F().builtins.map(function(f){return rec(f,f.sub)})),built,
      U.link('รายงานแบบอื่นที่บันทึกไว้','#/me/other'));
    F().reload().then(function(cs){
      if(!built.isConnected)return;
      if(!cs.length)built.appendChild(U.mu('บริษัทยังไม่มีแบบฟอร์มของตัวเอง'+(mayBuild()?'':' · PM สร้างได้ที่หน้านี้')));
      else built.appendChild(group('แบบของบริษัท',[].concat.apply([],cs.map(function(f){
        return [rec(f,U.dot(f.sub,f._owner&&'สร้างโดย'+A.W.nameOf(f._owner),f.updatedAt&&A.fmtDate(f.updatedAt)))].concat(mayBuild()&&!(A.ONLINE&&f._owner&&f._owner!==A.myId())?U.link('แก้แบบฟอร์มนี้','#/me/form/'+encodeURIComponent(f.id)):[])})),true))});
    if(mayBuild())p.foot(U.link('+ สร้างแบบฟอร์มเอง','#/me/form'));
  };
  function start(id){return F().newDoc(id,(A.ui2.project()||{}).name).then(function(d){A.go('#/me/fill/'+encodeURIComponent(d.id))})}

  /* ---------- J21-7 the ones already filled ---------- */
  function failed(d){var n=0;d.form.widgets.forEach(function(w){if(w.type==='checklist')(d.values[w.id]||[]).forEach(function(x){if(x&&x.r&&x.r===(w.options||[])[1])n++})});return n}
  P['me/other']=function(){
    var p=U.page({title:'รายงานแบบอื่น',sub:'บันทึกเป็นหลักฐาน · ไม่มีการส่งไปแก้',back:['ฉัน','#/me']}),box=el('div',{class:'u2-list'}),team=el('div',{class:'u2-list'}),s=A.ONLINE&&window.__qcSync?window.__qcSync().forms:null;
    if(A.ONLINE&&!navigator.onLine)p.add(el('p',{class:'u2-ok inf'},U.dot('ไม่มีอินเทอร์เน็ต · เปิดและกรอกได้',s&&s.pending?'รอส่ง '+s.pending:'')));
    if(s&&s.ready===false)p.add(el('p',{class:'u2-warn'},'ยังไม่ส่งขึ้นระบบ · เก็บในเครื่องนี้ สำรองเป็นไฟล์ไว้ด้วย'));
    p.add(box);
    F().listDocs().then(function(l){
      if(A.ONLINE)l=l.filter(function(d){return !d._project||d._project===A.M.project});
      if(!l.length)box.appendChild(U.mu('ยังไม่มีรายงาน เลือกแบบฟอร์มเพื่อเริ่ม เช่น รายงานประจำวัน'));
      l.forEach(function(d){box.appendChild(row(d))})});
    function row(d){
      var t=F().part(d),nm=[t.name,t.no].filter(Boolean).join(' '),n=failed(d),c=el('div',{class:'u2-del','data-fid':d.id});
      function show(){c.textContent='';
        c.appendChild(U.line('#/me/fill/'+encodeURIComponent(d.id),nm,null,U.dot(d._owner&&A.ONLINE?A.W.nameOf(d._owner):t.project,n?'มี '+n+' ข้อไม่ผ่าน':'','แก้ล่าสุด '+A.fmtDate(d.updatedAt)+' '+A.fmtTime(d.updatedAt))));
        if(!foreign(d))c.appendChild(U.btn('ลบ','red',ask))}
      function ask(){c.lastChild.replaceWith(confirm('ลบ “'+nm+'” ใช่ไหม','ยืนยัน ลบ',function(){F().drop(d.id).then(gone,function(){A.flash('ลบไม่สำเร็จ ลองอีกครั้ง')})},show))}
      function gone(){c.textContent='';c.appendChild(el('div',{class:'u2-ok'},'ลบ “'+nm+'” แล้ว ',U.btn('เอากลับมา','',function(){F().undrop(d).then(show)})))}
      show();return c}
    var set=el('div',{class:'u2-list'});p.add(el('h3',{class:'u2-h'},'แบบฟอร์มของทีม'),U.mu('ส่งแบบฟอร์มที่สร้างเองเป็นไฟล์ ให้โครงการอื่นใช้แบบเดียวกัน'),set,team);
    F().reload().then(function(cs){
      var id=cs.length?cs[0].id:'',f=el('input',{type:'file',accept:'.json,application/json',hidden:true,'aria-label':'นำเข้าแบบฟอร์มจากไฟล์'});
      if(cs.length>1)set.appendChild(U.field('แบบฟอร์ม',pick(cs.map(function(x){return [x.id,x.name]}),id,function(v){id=v})));
      f.addEventListener('change',function(){var x=f.files&&f.files[0];f.value='';if(!x)return;
        F().importForm(x).then(function(m){team.textContent='';team.appendChild(el('p',{class:'u2-ok'},'นำเข้าแบบฟอร์ม “'+m.name+'” แล้ว · อยู่ในหน้าเลือกแบบฟอร์ม'))},function(){team.textContent='';team.appendChild(el('p',{class:'u2-warn'},'ไฟล์นี้ไม่ใช่แบบฟอร์มของแอปนี้'))})});
      var ex=U.btn('ส่งออกเป็นไฟล์','',function(){var x=F().get(id);QCU.saveBlob(F().formFile(x),'แบบฟอร์ม_'+String(x.name).replace(/[\\\/:*?"<>|\s]+/g,'_')+'.json');team.textContent='';team.appendChild(el('p',{class:'u2-ok'},'บันทึกไฟล์ “'+x.name+'” แล้ว'))});
      if(!cs.length){ex.disabled=true;set.appendChild(U.mu('ยังไม่มีแบบฟอร์มที่สร้างเอง'))}
      set.appendChild(el('div',{class:'u2-2b'},ex,U.btn('นำเข้าจากไฟล์','',function(){f.click()}),f))});
    if(A.can('ins_create')||!A.ONLINE)p.foot(U.link('+ สร้างรายงาน','#/tasks/forms','pri'));
  };

  /* ---------- J21-8 fill one in: every change is kept on this device by itself ---------- */
  var S={d:null,t:0};
  /* leaving the page, or the app, before the short pause is over */
  function flush(){clearTimeout(S.t);var d=S.d;S.t=0;if(!d||!d.dirty)return Promise.resolve();var x=Object.assign({},d);delete x.dirty;d.dirty=false;
    return F().save(x).then(function(){d.updatedAt=x.updatedAt;if(S.d===d&&S.say)S.say('บันทึกแล้ว '+clock(x.updatedAt)+(A.ONLINE&&!navigator.onLine?' · รอส่ง':''))},function(){d.dirty=true;if(S.d===d&&S.say)S.say('บันทึกไม่สำเร็จ · พื้นที่ในเครื่องอาจเต็ม')})}
  window.addEventListener('pagehide',flush);window.addEventListener('hashchange',flush);document.addEventListener('visibilitychange',function(){if(document.hidden)flush()});
  P['me/fill']=function(id){
    var p=U.page({title:'รายงานแบบอื่น',sub:'กำลังเปิด…',back:['รายงานแบบอื่น','#/me/other'],edit:true}),sub=p.head.querySelector('.qa-sub'),h=p.head.querySelector('h1,h2');
    flush().then(function(){return S.d&&S.d.id===id?S.d:F().getDocs([id]).then(function(a){return a[0]})}).then(function(d){
      if(!p.pad.isConnected)return;
      if(!d){S.d=null;h.textContent='ไม่พบรายงานนี้';sub.textContent='อาจถูกลบ หรือยังไม่ได้ดาวน์โหลด';return}
      S.d=d;S.say=function(t){sub.textContent=t};
      var t=F().part(d),ro=foreign(d);h.textContent=[t.name,t.no].filter(Boolean).join(' ');sub.textContent=ro?'ของ'+A.W.nameOf(d._owner)+' · เปิดดูอย่างเดียว':d.createdAt===d.updatedAt?'ฉบับใหม่ · บันทึกให้เองระหว่างกรอก':'บันทึกแล้ว '+A.fmtDate(d.updatedAt)+' '+clock(d.updatedAt);
      p.add(el('p',{class:'u2-ok inf'},'บันทึกเป็นหลักฐาน · ไม่มีการส่งไปแก้หรือตรวจซ้ำ'));
      var body=el('fieldset',{class:'u2-fs',disabled:ro||null});p.add(body);parts(body,d.form.widgets,d.values,function(){d.dirty=true;clearTimeout(S.t);S.t=setTimeout(flush,400);sub.textContent='กำลังบันทึก…'},d);
      var b=U.btn('พิมพ์ / บันทึกเป็น PDF','pri',function(){U.busy(b,flush().then(function(){return F().pdf(d,function(i,n){A.flash('กำลังสร้าง PDF หน้า '+i+' จาก '+n)})}).then(function(f){QCU.saveBlob(f.blob,f.name);A.flash('สร้าง PDF แล้ว '+f.pages+' หน้า')})).catch(function(){})});
      p.foot(b)});
  };
  /* the parts of a form. touch() after every change; d = the report being filled, none in the builder's preview */
  function parts(box,ws,V,touch,d){ws.forEach(function(w){if(V[w.id]===undefined)V[w.id]=F().blank(w);var n=part(w,V,touch,d);n.setAttribute('data-type',w.type);box.appendChild(n)})}
  /* pressing the chosen answer again clears it */
  function seg(label,opts,v,fn){
    var c=U.choice(label,opts.map(function(o){return [o,o]}),v,fn);
    c.addEventListener('click',function(e){var b=/** @type {HTMLElement} */(e.target).closest('button');if(b&&b.getAttribute('aria-checked')==='true'){e.stopPropagation();b.setAttribute('aria-checked','false');fn('')}},true);
    c.querySelectorAll('button').forEach(function(b,i){b.setAttribute('data-r',/ไม่เกี่ยว/.test(opts[i])?'na':/^ไม่|^ห้าม|ข้อบกพร่อง/.test(opts[i])?'bad':i?'':'ok')});return c}
  function part(w,V,touch,d){
    var v=V[w.id],sec=U.set(w.label||'',[]);
    switch(w.type){
      case 'heading':return el('h3',{class:'u2-h'},w.label||'');
      case 'note':sec.appendChild(el('p',{class:'u2-mu',style:'white-space:pre-wrap'},w.text||''));break;
      case 'fields':(w.fields||[]).forEach(function(f,i){
        function set(x){v[i]=x;touch()}
        var f2=U.field(f.label,f.type==='select'?pick([['','เลือก']].concat((f.options||[]).map(function(o){return [o,o]})),v[i],set):inp(f.type||'text',v[i],set));if(f.auto==='docno')f2.appendChild(U.mu('รันเลขให้แล้ว'));sec.appendChild(f2)});break;
      case 'text':sec.appendChild(el('div',{class:'u2-f'},inp(w.multiline?'area':'text',v,function(x){V[w.id]=x;touch()},{'aria-label':w.label})));break;
      case 'choice':sec.appendChild(seg(w.label,w.options||[],v,function(x){V[w.id]=x;touch()}));break;
      case 'checklist':checklist(sec,w,v,touch,d);break;
      case 'table':table(sec,w,v,touch);break;
      case 'photos':photos(sec,w,v,touch,d);break;
      case 'signatures':sec.appendChild(U.mu('ลงนามบนเอกสารที่พิมพ์'));
        (w.roles||[]).forEach(function(r,i){var s=v[i]||(v[i]={name:'',date:''});
          sec.appendChild(el('div',{class:'u2-2'},U.field(r,inp('text',s.name,function(x){s.name=x;touch()},{placeholder:'ชื่อ-สกุล'})),U.field('วันที่',inp('date',s.date,function(x){s.date=x;touch()},{'aria-label':'วันที่ '+r}))))});
    }
    return sec;
  }
  /* what failed stays a record; it goes on to an inspection report when someone has to fix it (decision B, docs/FEATURE-REVIEW.md):
     one item for each failed check that was not sent before */
  function checklist(sec,w,v,touch,d){
    var bad=(w.options||[])[1],n=el('p',{class:'u2-mu'}),out=el('div',{class:'u2-list'});sec.appendChild(n);
    function left(){return (w.items||[]).map(function(t,i){return {i:i,chk:t,note:(v[i]||{}).n||'',r:v[i]||{}}}).filter(function(x){return bad&&x.r.r===bad&&!x.r.sent})}
    function sum(){
      var done=v.filter(function(x){return x&&x.r}).length,fl=v.filter(function(x){return x&&bad&&x.r===bad}).length,l=left();
      n.textContent=U.dot('ตรวจแล้ว '+done+'/'+(w.items||[]).length,fl?bad+' '+fl:'');out.textContent='';if(!d||!fl)return;
      if(l.length){var b=U.btn('ส่ง '+l.length+' ข้อที่'+bad+' ไปตามแก้','',function(){U.busy(b,send(l))});b.setAttribute('data-handoff',w.id);
        out.append(U.mu('มี '+l.length+' ข้อ'+bad+' · แบบนี้บันทึกอย่างเดียว ถ้าต้องให้ช่างแก้ ให้ส่งไปเป็นรายงานตรวจงาน'),b)}
      else out.appendChild(U.mu('ส่งไปตามแก้แล้วทุกข้อ ('+fl+' ข้อ)'))}
    function send(l){var t=F().part(d),a=window.__qcActions;
      return Promise.resolve(a.fromChecks({from:[t.name,t.no].filter(Boolean).join(' '),project:t.project,work:(w.label||'')+' · '+t.name,items:l})).then(function(id){
        if(!id)throw new Error('สร้างรายงานตรวจงานไม่สำเร็จ');
        l.forEach(function(x){x.r.sent=new Date().toISOString()});touch();sum();
        out.appendChild(el('div',{class:'u2-ok'},'สร้างรายงานตรวจงานแล้ว มี '+l.length+' ข้อ ',U.link('เปิดรายงานตรวจงาน','#/tasks/check/'+encodeURIComponent(id))))})}
    (w.items||[]).forEach(function(t,i){
      var r=v[i]||(v[i]={r:'',n:''}),row=el('div',{class:'u2-pos'},el('b',null,(i+1)+'. '+t)),note=w.note===false?null:inp('text',r.n,function(x){r.n=x;touch()},{'aria-label':'หมายเหตุ '+t,placeholder:'หมายเหตุ'});
      row.appendChild(seg('ผล '+t,w.options||[],r.r,function(x){r.r=x;touch();sum()}));if(note)row.appendChild(el('div',{class:'u2-f'},note));sec.appendChild(row)});
    sec.appendChild(out);sum();
  }
  function table(sec,w,v,touch){
    var cols=w.columns||[],box=el('div',{class:'u2-list'});
    function draw(){box.textContent='';v.forEach(function(r,i){
      var g=el('div',{class:'u2-tr'});cols.forEach(function(c,k){g.appendChild(U.field(c.label,inp(c.type==='number'?'number':'text',r[k],function(x){r[k]=x;touch()},{'aria-label':c.label+' แถวที่ '+(i+1)})))});
      var b=U.btn('ลบ','red',function(){v.splice(i,1);touch();draw()});b.setAttribute('aria-label','ลบแถวที่ '+(i+1));g.appendChild(b);box.appendChild(g)})}
    draw();sec.append(box,U.btn('+ เพิ่มแถว','dash',function(){v.push(cols.map(function(){return ''}));touch();draw();var l=box.lastChild&&/** @type {Element} */(box.lastChild).querySelector('input');if(l)l.focus()}));
  }
  function photos(sec,w,v,touch,d){
    var box=el('div',{class:'u2-list'}),f=el('input',{type:'file',accept:'image/*',multiple:true,hidden:true,'aria-label':'เลือกรูป'});
    function draw(){box.textContent='';v.forEach(function(x,i){
      var g=el('div',{class:'u2-ph1'},el('img',{src:x.d,alt:x.c||'รูปที่ '+(i+1)}),el('div',{class:'u2-list'},
        w.caption===false?null:el('div',{class:'u2-f'},inp('text',x.c,function(t){x.c=t;touch()},{'aria-label':'คำบรรยายรูปที่ '+(i+1),placeholder:'คำบรรยาย'})),
        /* x.o = the original, x.d = what is shown, x.s = the marks */
        el('div',{class:'u2-2b'},U.btn(x.o?'แก้ที่วาด':'วาดบนรูป','',function(){mark(x)}),
          U.btn('ลบรูป','red',function(){v.splice(i,1);touch();draw()}))));
      box.appendChild(g)})}
    function mark(x){A.sheet('วาดบนรูป',function(b,close){
      var D=A.rep.pad(x.o||x.d,x.s||[],null),ok=U.btn('ใช้รูปนี้','pri',function(){U.busy(ok,D.out()).then(function(r){
        if(!r.shapes.length){if(x.o)x.d=x.o;delete x.o;delete x.s}else{if(!x.o)x.o=x.d;x.d=r.dataURL;x.s=r.shapes}touch();draw();close()},function(){})});
      ok.disabled=true;b.append(D.node,ok,U.btn('ยกเลิก','',close));D.ready.then(function(){ok.disabled=false},function(e){close();A.flash(e.message)})})}
    f.addEventListener('change',function(){var fs=[].slice.call(f.files||[]);f.value='';
      fs.reduce(function(c,x){return c.then(function(){return F().readPhoto(x).then(function(u){v.push({d:u,c:''});touch()})})},Promise.resolve()).then(draw,function(){draw();A.flash('อ่านรูปไม่ได้')})});
    draw();sec.append(box,U.btn('+ เพิ่มรูป','dash',function(){if(d)f.click()}),f);
  }

  /* ---------- J21-9 build a form ---------- */
  var B=null,ICON=[['doc','เอกสาร'],['clipboard-check','เช็กลิสต์'],['hard-hat','หมวกนิรภัย'],['calendar-days','ปฏิทิน'],['truck','รถขนส่ง'],['package','วัสดุ'],['droplet','น้ำ'],['construction','นั่งร้าน'],['gauge','เกจวัด'],['zap','ไฟฟ้า'],['door-open','ประตู']];
  function sum(w){var n=function(a,u){return (a||[]).length+' '+u};
    return U.dot(w.label,w.type==='fields'?n(w.fields,'ช่อง'):w.type==='checklist'?n(w.items,'ข้อ'):w.type==='choice'?n(w.options,'ตัวเลือก'):w.type==='table'?n(w.columns,'คอลัมน์'):w.type==='signatures'?(w.roles||[]).join(' · '):w.type==='text'&&w.multiline?'พิมพ์ได้หลายบรรทัด':'')}
  P['me/form']=function(id,show){
    var src=id&&id!=='new'?F().get(id):null,key=id||'new';
    if(src===undefined||id&&id!=='new'&&!src){F().reload().then(function(){if(F().get(id))A.render();else A.go('#/tasks/forms')});return}
    if(!B||B.key!==key)B={key:key,saved:!!src,f:src?QCU.clone(src):{id:QCU.uid('c'),name:'',sub:'',short:'CF',widgets:[]},open:''};
    var f=B.f;if(!mayBuild()){var no=U.page({title:'สร้างแบบฟอร์ม',back:['เลือกแบบฟอร์ม','#/tasks/forms']});no.add(U.mu('ผู้ดูแลโครงการ (PM) สร้างและแก้แบบฟอร์มได้'));return}
    var p=U.page({title:'สร้างแบบฟอร์ม',sub:show?'ตัวอย่าง · ยังไม่เก็บข้อมูล':B.saved?'บันทึกแล้ว · ทีมเลือกใช้ได้ในหน้าเลือกแบบฟอร์ม':'แบบใหม่ · ยังไม่บันทึก',back:show?['กลับไปแก้','#/me/form/'+encodeURIComponent(key)]:['เลือกแบบฟอร์ม','#/tasks/forms'],edit:!show}),say=p.head.querySelector('.qa-sub');
    if(show){p.add(el('h3',{class:'u2-h'},f.name||'แบบฟอร์มใหม่'));parts(p.pad,f.widgets,{},function(){});p.foot(U.link('กลับไปแก้แบบฟอร์ม','#/me/form/'+encodeURIComponent(key),'pri'));return}
    var name=inp('text',f.name,function(x){f.name=x;dirty()},{id:'qb-name',placeholder:'เช่น ตรวจความสะอาดหน้างาน'}),list=el('div',{class:'u2-list'}),plus=el('div',{class:'u2-list'}),foot=el('div',{class:'u2-list'}),lost=null,
      sv=U.btn('บันทึกแบบฟอร์ม','pri',function(){U.busy(sv,save()).then(function(){A.flash('บันทึกแบบฟอร์มแล้ว');if(key!==f.id){A.go('#/me/form/'+encodeURIComponent(f.id));return}A.mainEl.textContent='';P['me/form'](key)},function(){})}),
      use=B.saved?U.btn('ใช้แบบฟอร์มนี้','pri',function(){U.busy(use,start(f.id))}):null;
    p.add(el('p',{class:'u2-ok inf'},'ใช้บันทึกและพิมพ์ PDF · ไม่มีการส่งไปแก้'),U.field('ชื่อแบบฟอร์ม',name),U.field('คำอธิบายสั้น',inp('text',f.sub,function(x){f.sub=x;dirty()},{placeholder:'เช่น ใช้ตรวจอะไร'})),
      U.field('ไอคอน',pick(ICON,f.icon||'doc',function(v){f.icon=v==='doc'?undefined:v;dirty()})));
    if(!f.widgets.length)p.add(U.field('เริ่มจากแบบฟอร์มที่มี (ไม่บังคับ)',pick([['','เริ่มจากหน้าว่าง']].concat(F().builtins.concat(F().customs()).map(function(x){return [x.id,x.name]})),'',function(v){var s=F().get(v);if(!s)return;
      f.widgets=QCU.clone(s.widgets).map(function(w){w.id=QCU.uid('w');return w});if(!f.name){name.value=f.name=s.name+' (ปรับเอง)'}dirty();draw()},{id:'qb-start'})));
    var head=el('h3',{class:'u2-h'});p.add(head,list,plus,foot);
    function dirty(){say.textContent='ยังไม่บันทึก';B.dirty=true;if(use&&use.isConnected)use.replaceWith(sv)}
    function draw(){
      head.textContent='ส่วนประกอบ ('+f.widgets.length+')';list.textContent='';
      f.widgets.forEach(function(w,i){
        if(lost&&lost.i===i)list.appendChild(undo());
        function mv(k){var j=i+k;f.widgets.splice(i,1);f.widgets.splice(j,0,w);dirty();draw()}
        var up=U.btn('ขึ้น','',function(){mv(-1)}),dn=U.btn('ลง','',function(){mv(1)}),n=U.mu(sum(w)),c=el('div',{class:'u2-card','data-w':w.id},el('b',null,F().widgets[w.type].name),n,
          el('div',{class:'u2-4b'},up,dn,U.btn(B.open===w.id?'เสร็จ':'แก้','',function(){B.open=B.open===w.id?'':w.id;draw()}),U.btn('ลบ','red',function(){f.widgets.splice(i,1);lost={i:i,w:w};dirty();draw()})));
        up.disabled=!i;dn.disabled=i===f.widgets.length-1;
        if(B.open===w.id)conf(c,w,function(){n.textContent=sum(w);dirty()});list.appendChild(c)});
      if(lost&&lost.i>=f.widgets.length)list.appendChild(undo());
      if(!f.widgets.length&&!lost)list.appendChild(U.mu('ยังไม่มีส่วนประกอบ กด “เพิ่มส่วนประกอบ” เพื่อเริ่ม'))}
    function undo(){var x=lost;return el('div',{class:'u2-ok'},'ลบส่วน “'+F().widgets[x.w.type].name+'” แล้ว ',U.btn('เอากลับมา','',function(){f.widgets.splice(x.i,0,x.w);lost=null;dirty();draw()}))}
    function adder(open){plus.textContent='';if(!open){plus.appendChild(U.btn('+ เพิ่มส่วนประกอบ','dash',function(){adder(true)}));return}
      plus.appendChild(U.set('เพิ่มส่วนประกอบ',Object.keys(F().widgets).map(function(k){var W=F().widgets[k];
        return U.item(function(){var w=Object.assign({id:QCU.uid('w'),type:k},W.make());f.widgets.push(w);B.open=w.id;lost=null;dirty();draw();adder(false);if(list.lastChild)/** @type {Element} */(list.lastChild).scrollIntoView({block:'center'})},W.name,W.desc,{'data-add':k})})))}
    function save(){
      if(!f.name.trim()){name.focus();return Promise.reject(new Error('ตั้งชื่อแบบฟอร์มก่อน'))}
      if(!f.widgets.length)return Promise.reject(new Error('เพิ่มส่วนประกอบอย่างน้อย 1 ส่วน'));
      return F().saveForm(f).then(function(){B={key:f.id,saved:true,f:f,open:''}})}
    draw();adder(false);
    if(B.saved){var rm=U.btn('ลบแบบฟอร์มนี้','red',function(){rm.replaceWith(ask)}),ask=confirm('ลบแบบฟอร์มนี้ใช่ไหม รายงานที่กรอกไปแล้วยังเปิดได้','ยืนยัน ลบแบบฟอร์ม',function(){F().dropForm(f.id).then(function(){B=null;A.flash('ลบแบบฟอร์มแล้ว');A.go('#/tasks/forms')})},function(){ask.replaceWith(rm)});foot.appendChild(rm)}
    p.foot(B.saved&&!B.dirty?use:sv,U.link('ดูตัวอย่าง','#/me/form/'+encodeURIComponent(key)+'/show'));
  };
  /* what can be set on one part */
  function conf(c,w,touch){
    function set(k,fn){return function(x){w[k]=fn?fn(x):x;touch()}}
    function tick(t,v,fn){var i=el('input',{type:'checkbox',checked:v||null});i.addEventListener('change',function(){fn(i.checked);touch()});return el('label',{class:'u2-ck'},i,t)}
    c.appendChild(U.field('ชื่อที่แสดง',inp('text',w.label,set('label'))));
    switch(w.type){
      case 'note':c.appendChild(U.field('ข้อความ',inp('area',w.text,set('text'))));break;
      case 'text':c.appendChild(tick('พิมพ์ได้หลายบรรทัด',!!w.multiline,function(v){w.multiline=v}));break;
      case 'choice':c.appendChild(U.field('ตัวเลือก (บรรทัดละ 1 ข้อ)',inp('area',(w.options||[]).join('\n'),set('options',lines))));break;
      case 'checklist':c.append(U.field('รายการตรวจ (บรรทัดละ 1 ข้อ)',inp('area',(w.items||[]).join('\n'),set('items',lines),{rows:'6'})),
        U.field('ผลที่เลือกได้ (คั่นด้วย ,)',inp('text',(w.options||[]).join(', '),set('options',commas))),U.mu('ข้อที่ 2 ถือเป็นผลไม่ผ่าน'),tick('มีช่องหมายเหตุต่อข้อ',w.note!==false,function(v){w.note=v}));break;
      case 'table':c.append(U.field('คอลัมน์ (บรรทัดละ 1 คอลัมน์ ใส่ # ท้ายชื่อถ้าเป็นตัวเลข)',inp('area',(w.columns||[]).map(function(x){return x.label+(x.type==='number'?' #':'')}).join('\n'),set('columns',function(s){return lines(s).map(function(x){return {label:x.replace(/#\s*$/,'').trim(),type:/#\s*$/.test(x)?'number':'text'}})}))),
        U.field('แถวตั้งต้น (ไม่บังคับ บรรทัดละ 1 แถว)',inp('area',(w.rows||[]).map(function(r){return r[0]}).join('\n'),set('rows',function(s){return lines(s).map(function(x){return [x].concat((w.columns||[]).slice(1).map(function(){return ''}))})}))));break;
      case 'photos':c.appendChild(tick('มีคำบรรยายใต้รูป',w.caption!==false,function(v){w.caption=v}));break;
      case 'signatures':c.appendChild(U.field('ผู้ลงนาม (บรรทัดละ 1 ฝ่าย)',inp('area',(w.roles||[]).join('\n'),set('roles',lines))));break;
      case 'fields':
        /* a line keeps its kind and what fills it in when only its place changes */
        var box=el('div',{class:'u2-list'}),kinds=el('div',{class:'u2-list'});
        c.append(U.field('ช่อง (บรรทัดละ 1 ช่อง)',inp('area',(w.fields||[]).map(function(x){return x.label}).join('\n'),function(s){var old=(w.fields||[]).slice(),l=lines(s);
          w.fields=l.map(function(t,i){return old.filter(function(x){return x.label===t})[0]||(old[i]&&l.indexOf(old[i].label)<0?Object.assign({},old[i],{label:t}):{label:t,type:'text'})});draw();touch()},{rows:'4'})),box);box.appendChild(el('details',{class:'u2-more'},el('summary',null,'ชนิดของแต่ละช่อง'),kinds));
        var draw=function(){kinds.textContent='';(w.fields||[]).forEach(function(x){
          var o=U.field('ตัวเลือก (คั่นด้วย ,)',inp('text',(x.options||[]).join(', '),function(s){x.options=commas(s);touch()}));o.hidden=x.type!=='select';
          kinds.appendChild(el('div',{class:'u2-pos'},el('b',null,x.label),el('div',{class:'u2-2b'},pick([['text','ข้อความ'],['number','ตัวเลข'],['date','วันที่'],['select','ตัวเลือก']],x.type||'text',function(v){x.type=v;o.hidden=v!=='select';touch()},{'aria-label':'ชนิดช่อง '+x.label}),
            pick([['','ไม่กรอกให้']].concat(Object.keys(F().auto).map(function(k){return [k,F().auto[k]]})),x.auto||'',function(v){x.auto=v;touch()},{'aria-label':'กรอกอัตโนมัติ '+x.label})),o))})};draw();
    }
  }
};
