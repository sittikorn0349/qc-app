/* The new front end, PRs 1.2–1.9: the pages of the canvas boards J1–J8 (pwa-ui2.js is the frame around them).
   No new VIEWS: a page is a sub-path of a page that exists (#/me/contractors, #/tasks/assign/<report>…), so with the old
   front end the same link still opens something. PAGES['view/sub'] draws it; everything is read and written through
   the same data as before (A.M, A.W, __qcForm.patchDoc, __qcOnline). Its CSS: .u2-* in pwa-app.css. */
window.QAui2jobs=function(A,U){
  'use strict';
  var el=A.el,can=A.can,M=A.M,PAGES={},SEV={critical:'วิกฤต',major:'สำคัญ',minor:'ทั่วไป'};
  function schema(){return A.ONLINE&&A.W.schema?A.W.schema()||0:0}
  function on(b,fn){b.addEventListener('click',fn);return b}

  /* ---------- parts of a page ---------- */
  function btn(label,cls,fn){return on(el('button',{type:'button',class:'u2-b '+(cls||'')},label),fn)}
  function link(label,href,cls){return el('a',{class:'u2-b '+(cls||''),href:href},label)}
  function card(){return el.apply(null,['div',{class:'u2-card'}].concat([].slice.call(arguments)))}
  function mu(t){return el('p',{class:'u2-mu'},t)}
  function pill(p){return p?el('span',{class:'u2-pill '+p[0]},p[1]):null}
  function dot(){return [].slice.call(arguments).filter(Boolean).join(' · ')}
  /* one line of a list: title, state (one or several), detail ›. to = a link or what to do */
  function line(to,title,st,sub){var go=typeof to==='function',b=el(go?'button':'a',go?{type:'button',class:'u2-row'}:{class:'u2-row',href:to});if(go)on(b,to);
    return add(b,el('span',null,el('b',null,title),(st&&typeof st[0]==='string'?[st]:st||[]).map(pill),sub?el('span',{class:'u2-mu'},sub):null),el('i',{'aria-hidden':'true'},'›'))}
  function add(box){[].slice.call(arguments,1).forEach(function(x){if(x)box.appendChild(x)});return box}
  function field(label,inp){return el('label',{class:'u2-f'},el('span',null,label),inp)}
  /* one of several: [[value,label,disabled]] */
  function choice(label,opts,cur,fn){
    var box=el('div',{class:'u2-ch',role:'radiogroup','aria-label':label});
    opts.forEach(function(o){var b=el('button',{type:'button',role:'radio','data-v':o[0],'aria-checked':String(o[0]===cur),disabled:o[2]||null},o[1]);
      on(b,function(){box.querySelectorAll('button').forEach(function(x){x.setAttribute('aria-checked',String(x===b))});fn(o[0])});box.appendChild(b)});
    return box;
  }
  /* title block, body, and the big buttons at the bottom. back = [label, href] */
  var touched=null;   /* the edit page someone has started to fill in */
  function page(o){
    var hd=el('header',{class:'qa-hd'},el('div',{class:'qa-tt'},el('h2',null,o.title),o.sub?el('div',{class:'qa-sub'},o.sub):null)),b=el('a',{class:'u2-back',href:o.back[1]},'‹ '+o.back[0]);
    if(A.wide())hd.insertBefore(b,hd.firstChild);else{U.top().hidden=false;U.top().insertBefore(b,U.top().firstChild)}
    var sc=A.scroller(),pad=el('div',{class:'u2-pg'}),ft=el('div',{class:'u2-ft',hidden:true});
    sc.appendChild(pad);A.mainEl.append(hd,sc,ft);touched=null;
    if(o.edit)['input','click'].forEach(function(e){pad.addEventListener(e,function(){touched=pad})});
    return {add:function(){[].slice.call(arguments).forEach(function(x){if(x)pad.appendChild(x)})},foot:function(){[].slice.call(arguments).forEach(function(x){if(x)ft.appendChild(x)});ft.hidden=!ft.children.length},pad:pad,head:hd};
  }
  function busy(b,p){b.disabled=true;return Promise.resolve(p).then(function(v){b.disabled=false;return v},function(e){b.disabled=false;A.flash(QCU.humanize?QCU.humanize(e):e.message);throw e})}

  /* ---------- a check that needs a fix, in the words of the boards ---------- */
  function code(x){return A.locRest(x.it.loc,x.zone)}
  function name(x){return [code(x),A.itemTitle(x.it)].filter(function(t,i,a){return t&&a.indexOf(t)===i}).join(' ')}
  function told(x){return (x.doc.data.ntf||{})[x.it.id]||null}
  function result(x){return x.it.res==='bad'?'ไม่ผ่าน':'ต้องแก้'}
  function href(x){return '#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(x.it.id)}
  function state(x){return x.st.k==='re'?['pur','รอตรวจซ้ำ']:x.st.late?['red2','เลยกำหนด']:told(x)?['gry','แจ้งแล้ว']:x.it.ct?['ora','ยังไม่แจ้งผู้รับเหมา']:['ora','รอแก้']}
  function detail(x){return dot(result(x),x.st.k==='re'?(x.it.asg?A.W.nameOf(x.it.asg)+'แจ้งแก้แล้ว':'แจ้งแก้แล้ว'):SEV[x.it.sev],x.st.k!=='re'&&x.it.due?'ครบกำหนด '+A.fmtDate(x.it.due):'')}

  /* ---------- contractors: contacts, not users ---------- */
  var F={p:null,list:null};
  function firms(){return F.p===M.project&&F.list||[]}
  function firm(id){return firms().filter(function(f){return f.id===id})[0]||null}
  function loadFirms(){
    if(!A.ONLINE||!M.project||!A.W.firms)return Promise.resolve([]);var p=M.project;
    return Promise.resolve(A.W.firms(p)).then(function(r){F={p:p,list:r?(r.firms||[]).slice().sort(function(a,b){return a.name<b.name?-1:1}):null};return firms()},function(){return firms()});
  }
  function openOf(id){return M.items.filter(function(x){return x.st.open&&x.it.ct===id})}
  function trades(){return QCU.ZCAT.groups(M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at})).map(function(g){return g.name})}
  /* whose work is this? the contractor named in the report, else the one who does this work group */
  function firmFor(d,zone){
    var m=String((d&&d.data.meta||{}).contractor||'').trim(),c=A.chById(zone);
    return firms().filter(function(f){return m&&f.name===m})[0]||firms().filter(function(f){return c&&(f.trades||[]).indexOf(c.category)>=0})[0]||null;
  }
  function tel(f){return f.phone?link('โทรหา'+(f.contact||f.name),'tel:'+f.phone.replace(/[^\d+]/g,'')):null}
  PAGES['me/contractors']=function(id){
    var L=['รายชื่อผู้รับเหมา','#/me/contractors'];
    if(id==='new')return addFirm(L);
    var f=id&&firm(id);
    if(!f){
      var pg=page({title:L[0],sub:U.projectName()+' · '+firms().length+' ราย',back:['ฉัน','#/me']});
      firms().forEach(function(f){pg.add(line('#/me/contractors/'+f.id,f.name,null,dot(f.contact,f.phone,'จุดค้าง '+openOf(f.id).length)))});
      if(!firms().length)pg.add(el('p',{class:'qa-empty'},'ยังไม่มีผู้รับเหมาในโครงการนี้'));
      pg.add(mu('ผู้รับเหมาไม่ต้องลงแอป · ส่งใบแจ้งแก้ทาง LINE หรือโทรหาได้จากหน้านี้'));
      if(schema()>=32&&(can('ins_assign')||can('mem_manage')))pg.foot(link('+ เพิ่มผู้รับเหมา','#/me/contractors/new','pri'));
      return;
    }
    var p=page({title:f.name,sub:f.contact||f.phone?'ผู้ติดต่อ '+dot(f.contact,f.phone):null,back:L}),its=openOf(f.id),by={};
    if(f.phone)p.add(card(el('div',{class:'u2-bs'},tel(f))));
    if(can('mem_manage')&&schema()>=32)p.add(card(mu('หมวดงานที่รับ'),el('b',null,(f.trades||[]).join(' · ')||'ยังไม่ระบุ'),el('div',{class:'u2-bs'},btn('แก้หมวดงาน','',function(){editTrades(f)}))));
    p.add(el('h3',{class:'u2-h'},'จุดค้าง ('+its.length+')'));
    if(!its.length)p.add(mu('ไม่มีจุดค้าง'));
    /* told ones one by one; the ones not sent yet as one line per sub-item */
    its.sort(function(a,b){return (b.st.late-a.st.late)||String(a.it.due||'9').localeCompare(b.it.due||'9')}).forEach(function(x){
      if(state(x)[1]==='ยังไม่แจ้งผู้รับเหมา'){(by[x.ch]=by[x.ch]||[]).push(x);return}
      p.add(line(href(x),name(x),state(x),detail(x)))});
    Object.keys(by).forEach(function(c){var x=by[c][0];
      p.add(line('#/c/'+encodeURIComponent(c),(x.zone||'ไม่ระบุงานย่อย')+' · '+by[c].length+' จุด',state(x),dot(result(x),'ตรวจ '+A.fmtDate((x.doc.data.meta||{}).date)+' ('+((x.doc.data.meta||{}).docno||'')+')')))});
  };
  function addFirm(back){
    var p=page({title:'เพิ่มผู้รับเหมา',sub:'เพิ่มเข้ารายชื่อของโครงการ',back:back,edit:1}),T=trades();
    var n=el('input',{type:'text',placeholder:'เช่น หจก. ประปาดี',maxlength:120}),c=el('input',{type:'text',placeholder:'เช่น คุณสมหญิง'}),t=el('input',{type:'tel',placeholder:'08x-xxx-xxxx'}),
      w=el('select',null,T.map(function(x){return el('option',{value:x},x)}));
    p.add(field('ชื่อบริษัท / ร้าน',n),field('ชื่อผู้ติดต่อ',c),field('เบอร์โทร',t),T.length?field('งานที่รับ',w):null,mu('ไม่ต้องให้ผู้รับเหมาลงแอป · แอปเปิด LINE พร้อมใบแจ้งแก้ให้คุณกดส่งเอง'));
    var ok=btn('เพิ่มเข้ารายชื่อ','pri',function(){
      var v=n.value.trim();if(!v){A.flash('ใส่ชื่อบริษัทหรือร้านก่อน');n.focus();return}
      if(firms().some(function(f){return f.name===v})){A.flash('มีชื่อนี้ในรายชื่อแล้ว');return}
      busy(ok,A.W.saveFirm({name:v,contact:c.value.trim(),phone:t.value.trim(),trades:T.length?[w.value]:[]})).then(loadFirms).then(function(){
        ok.replaceWith(el('p',{class:'u2-ok',role:'status'},'✓ เพิ่มเข้ารายชื่อแล้ว · ส่งใบแจ้งแก้ทาง LINE ได้เลย'),link('กลับรายชื่อผู้รับเหมา',back[1],'pri'))},function(){})});
    p.foot(link('ยกเลิก',back[1]),ok);
  }
  function editTrades(f){
    A.sheet('หมวดงานที่รับ · '+f.name,function(box,close){
      var cur=(f.trades||[]).slice();trades().concat(cur).filter(function(t,i,a){return a.indexOf(t)===i}).forEach(function(t){
        var i=el('input',{type:'checkbox',checked:cur.indexOf(t)>=0});i.addEventListener('change',function(){cur=cur.filter(function(x){return x!==t});if(i.checked)cur.push(t)});
        box.appendChild(el('label',{class:'u2-ck'},i,t))});
      var ok=btn('บันทึก','pri',function(){busy(ok,A.W.saveFirm(Object.assign({},f,{trades:cur}))).then(loadFirms).then(function(){close();A.flash('บันทึกหมวดงานแล้ว');A.render()},function(){})});
      box.append(ok,btn('ยกเลิก','',close));
    });
  }

  /* ---------- J2-3: how urgent, by when, and who fixes each check of my report ---------- */
  PAGES['tasks/assign']=function(docId){
    var xs=M.items.filter(function(x){return x.doc.id===docId&&x.st.open&&x.st.k!=='re'}),d=xs[0]&&xs[0].doc,m=d&&d.data.meta||{};
    var p=page({title:'จุดที่ต้องแก้ ('+xs.length+' จุด)',sub:dot(m.work||m.docno,'กำหนดความสำคัญ วันครบกำหนด ผู้รับเหมา'),back:['กลับ',d?href(xs[0]):'#/today'],edit:1});
    if(!d||!A.isMine(d)){p.add(el('p',{class:'qa-empty'},d?'กำหนดได้เฉพาะคนที่ทำรายงานนี้':'ไม่มีจุดที่ต้องแก้ในรายงานนี้'));return}
    var set={},DAYS={critical:1,major:3,minor:7},F0=firms();
    xs.forEach(function(x){var s=set[x.it.id]={sev:x.it.sev||'major',due:x.it.due||'',ct:x.it.ct||(firmFor(d,x.ch)||{}).id||''};
      if(!s.due)s.due=plus(DAYS[s.sev]);
      var due=el('input',{type:'date',value:s.due,min:A.today()});due.addEventListener('change',function(){s.due=due.value});
      var sel=el('select',null,el('option',{value:''},'ยังไม่ระบุ'),F0.map(function(f){return el('option',{value:f.id},f.name+(f.contact?' ('+f.contact+')':''))}));sel.value=s.ct;
      sel.addEventListener('change',function(){s.ct=sel.value;who()});
      p.add(el('section',{class:'u2-card','data-item':x.it.id},el('b',null,name(x)),x.it.note?mu(x.it.note):null,el('b',{class:'u2-sm'},'ความสำคัญ'),
        choice('ความสำคัญ '+name(x),Object.keys(SEV).map(function(k){return [k,SEV[k],k==='critical'&&!can('ins_critical')&&s.sev!=='critical']}),s.sev,function(v){s.sev=v;s.due=due.value=plus(DAYS[v])}),
        field('ครบกำหนด (เลือกเองได้)',due),F0.length?field('ผู้รับเหมา',sel):null,F0.length&&!x.it.ct&&s.ct?mu('เลือกให้จากผู้รับเหมาของงานนี้'):null))});
    if(!can('ins_critical'))p.add(mu('ระดับ “วิกฤต” ตั้งได้เฉพาะ PM'));
    /* who follows it: our foreman in the app, the contractor by PDF, or both (both needs 032) */
    var fm=null,mode='ct',wbox=el('section',{class:'u2-card',hidden:true});p.add(wbox);
    function ctName(){var f=firm(set[xs[0].it.id].ct);return f?f.name:''}
    function who(){
      if(!fm){wbox.hidden=true;return}wbox.hidden=false;wbox.textContent='';
      wbox.append(el('b',null,'ผู้รับผิดชอบแก้'+(xs.length>1?' (ทั้ง '+xs.length+' จุด)':'')),mu('โฟร์แมนเห็นจุดในแอป แจ้งแก้พร้อมรูปได้ · ผู้รับเหมาไม่มีบัญชี ได้ใบแจ้งแก้ PDF ทาง LINE'),
        choice('ผู้รับผิดชอบแก้',[schema()>=32&&ctName()?['both',fm.name+' + ผู้รับเหมาหลัก '+ctName()]:null,['fm',fm.name+' (ในแอปอย่างเดียว)'],['ct','ผู้รับเหมาอย่างเดียว (ส่ง PDF ทาง LINE)']].filter(Boolean),mode,function(v){mode=v}));
    }
    foremen(xs[0].ch).then(function(l){fm=l[0]||null;if(!fm)return;var a=xs[0].it;mode=a.asg===fm.id?(a.ct?'both':'fm'):a.asg||a.ct?'ct':schema()>=32&&ctName()?'both':'ct';who()});
    if(schema()>=32)p.add(link('+ เพิ่มผู้รับเหมา (ยังไม่อยู่ในรายชื่อ)','#/me/contractors/new','dash'));
    var next=el('div',{class:'u2-warn',hidden:true});p.add(next);
    blocked(xs[0].ch).then(function(ts){if(!ts.length)return;next.hidden=false;next.append('ผลต่อขั้นต่อไป: ',el('b',null,ts.join(', ')+' ยังห้ามทำต่อ'),' จนกว่าตรวจซ้ำผ่านครบ')});
    var save=btn('บันทึก','pri',function(){
      busy(save,window.__qcForm.patchDoc(docId,function(s){s.items.forEach(function(it){var v=set[it.id];if(!v)return;
        it.sev=v.sev;it.due=v.due;it.ct=mode==='fm'?'':v.ct;if(fm)it.asg=mode==='ct'?'':fm.id})})).then(function(){A.flash('บันทึกจุดที่ต้องแก้แล้ว');A.go(href(xs[0]))},function(){})});
    p.foot(save);
  };
  function plus(n){var d=new Date(A.today()+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  /* foremen of the project who can see this sub-item */
  function foremen(ch){
    if(!A.ONLINE)return Promise.resolve([]);
    return Promise.all([A.W.projectPeople(),A.W.access?A.W.access(ch).catch(function(){return []}):[]]).then(function(r){
      if((r[1]||[]).some(function(a){return a.role_id==='foreman'&&a.see==='deny'}))return [];
      return (r[0]||[]).filter(function(u){return (u.roles||[]).indexOf('foreman')>=0})}).catch(function(){return []})}
  /* plan steps that wait for this sub-item's checks */
  function blocked(ch){return Promise.resolve(A.W.plan()).then(function(ts){return (ts||[]).filter(function(t){return t.hold_channel_id===ch&&(+t.pct||0)<100}).map(function(t){return t.name})}).catch(function(){return []})}

  /* ---------- J6-2 / J6-3: Today, for the inspector and for the PM ---------- */
  function over(x){return x.st.open&&!!x.it.due&&x.it.due<A.today()}
  function sent(x){return !!told(x)||(!x.it.ct&&!!x.it.asg)}   /* our own foreman was told by the app */
  function some(l,f){return l.slice(0,3).map(f).join(' · ')+(l.length>3?' · และอีก '+(l.length-3):'')}
  function dayOf(iso){var d=new Date(iso);return isNaN(+d)?'':d.toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'})}
  function hold(q){var c=A.chByZoneName(q.loc);return q.hold?['red','หยุดรอตรวจ']:c&&c.hold==='W'?['gry','ตรวจร่วม']:null}
  /* what is waiting, from the same items and requests as the rest of the app. PM: the whole project; else my own */
  function waiting(){
    var pm=U.role()==='pm',me=A.myId(),td=A.today(),own=function(x){return pm||A.isMine(x.doc)},its=M.items.filter(function(x){return x.st.open});
    var rq=(A.ONLINE&&window.__qcOnline&&window.__qcOnline.requests&&window.__qcOnline.requests()||[]).filter(function(q){return ['done','passed','failed','cancelled'].indexOf(q.status)<0&&(pm||q.inspector_id===me||q.requested_by===me)})
      .sort(function(a,b){return String(a.scheduled_at)<String(b.scheduled_at)?-1:1});
    var ask=rq.filter(function(q){return !pm&&q.status==='requested'&&q.inspector_id===me&&q.requested_by!==me}),rest=rq.filter(function(q){return ask.indexOf(q)<0});
    return {pm:pm,all:its,ask:ask,day:rest.filter(function(q){return dayOf(q.scheduled_at)===td}),miss:rest.filter(function(q){return dayOf(q.scheduled_at)<td}),next:rest.filter(function(q){return dayOf(q.scheduled_at)>td}),
      late:its.filter(function(x){return over(x)&&(own(x)||x.it.asg===me)}).sort(function(a,b){return a.it.due<b.it.due?-1:a.it.due>b.it.due?1:(b.it.sev==='critical'?1:0)-(a.it.sev==='critical'?1:0)}),
      re:its.filter(function(x){return own(x)&&x.st.k==='re'}),tell:its.filter(function(x){return own(x)&&x.st.k!=='re'&&!sent(x)})};
  }
  /* one line per appointment, per request that waits for me, and per report made today */
  function req(q,late){var c=firm(q.contractor_id),i=q.inspector_id===A.myId();
    return line('#/tasks/req/'+q.id,(late?'เลยนัด: ':'')+q.title,[hold(q),late?['red2','เลยนัด']:q.status==='requested'?['ora','รอรับ']:['blu','นัดแล้ว'],untold(q)&&!late?['ora','ยังไม่แจ้งผู้รับเหมา']:null],
      dot((late?'นัด ':'')+(late||dayOf(q.scheduled_at)!==A.today()?A.fmtDate(dayOf(q.scheduled_at))+' ':'')+A.fmtTime(q.scheduled_at),i?null:A.W.nameOf(q.inspector_id),c&&c.name,late?'ยังไม่ได้ตรวจ':null))}
  function untold(q){return schema()>=32&&!!q.contractor_id&&!q.contractor_told_at}
  function asked(q){return line('#/tasks/req/'+q.id,q.title,[hold(q),['blu','รอรับ']],dot(A.W.nameOf(q.requested_by),'ขอ '+A.fmtDate(dayOf(q.scheduled_at))+' '+A.fmtTime(q.scheduled_at)))}
  function did(){
    return M.docs.filter(function(d){return (U.role()==='pm'||A.isMine(d))&&!d.data.deletedAt&&(d.data.meta||{}).date===A.today()&&(d.data.items||[]).some(function(i){return i.res})}).map(function(d){
      var m=d.data.meta,xs=M.items.filter(function(x){return x.doc.id===d.id}),op=xs.filter(function(x){return x.st.open}),c=xs[0]&&A.chById(xs[0].ch),n=op.filter(function(x){return !sent(x)&&x.st.k!=='re'}).length;
      function k(r){return d.data.items.filter(function(i){return i.res===r}).length}
      return line(c?'#/c/'+encodeURIComponent(c.id):function(){A.openDoc(d.id)},m.work||m.docno||'รายงานตรวจ',[c&&c.hold==='H'?['red','หยุดรอตรวจ']:null,op.length&&c&&c.hold==='H'?['red','ยังห้ามทำต่อ']:null],
        dot(m.docno,'ผ่าน '+k('ok'),k('fix')?'ต้องแก้ '+k('fix'):'',k('bad')?'ไม่ผ่าน '+k('bad'):'',op.length?n?'ยังไม่แจ้ง '+n:'แจ้งแล้ว':''))})}
  function today(pad){
    if(!A.ONLINE||(U.role()!=='pm'&&U.role()!=='qc'))return false;
    var w=waiting(),pm=w.pm,pl=el('div',{class:'u2-in'}),kp=pm?el('div',{class:'u2-kpi'}):null;pad.classList.add('u2-pg');
    function head(t,b){add(pad,el('div',{class:'u2-hr'},el('h3',{class:'u2-h'},t),b))}
    function appts(){
      head('นัดวันนี้',!pm&&can('req_create')?link('+ นัดตรวจ','#/tasks/book'):null);
      if(!w.day.length)pad.appendChild(mu('วันนี้ไม่มีนัดตรวจ'));w.day.forEach(function(q){pad.appendChild(req(q))})}
    function todo(){
      var by={},n=0,z={},no=w.tell.filter(function(x){if(x.it.ct)return true;n++;return false});no.forEach(function(x){by[x.it.ct]=1});w.tell.forEach(function(x){z[x.zone||'ไม่ระบุงานย่อย']=1});by=Object.keys(by);
      var tell=w.tell.length?line(by.length===1&&!n?'#/me/contractors/'+by[0]:'#/tasks/tell','ยังไม่แจ้งผู้รับเหมา '+(by.length?by.length+' ราย · ':'')+w.tell.length+' จุด',['ora','ยังไม่แจ้งผู้รับเหมา'],
        dot(some(Object.keys(z),String),some(by,function(c){return (firm(c)||{}).name||'ผู้รับเหมา'}),n?'ยังไม่ระบุผู้รับเหมา '+n+' จุด':'')):null;
      var re=w.re.length?line(w.re.length===1?href(w.re[0]):'#/tasks/re','รอตรวจซ้ำ '+w.re.length+' จุด',['pur','รอตรวจซ้ำ'],w.re.length===1?dot(name(w.re[0]),detail(w.re[0]).split(' · ').pop()):some(w.re,name)):null;
      var late=w.late.length?line('#/tasks/late','เลยกำหนด '+w.late.length+' จุด',['red2','เลยกำหนด'],some(w.late,function(x){return name(x)+(pm&&x.it.sev==='critical'?' (วิกฤต)':'')})):null;
      if(pm)add(pad,late,tell,re);else add(pad,tell,re,late);
      return !!(tell||re||late)}
    if(pm){
      [['–','ตามแผนถึงวันนี้'],['–','ทำได้จริง'],[w.all.length,'จุดค้าง',w.all.length],[w.late.length,'เลยกำหนด',w.late.length]].forEach(function(k){kp.appendChild(el('div',{class:k[2]?'bad':null},el('b',null,String(k[0])),el('span',null,k[1])))});
      pad.appendChild(kp);head('ต้องตัดสินใจ / ตามงาน');if(!todo())pl.appendChild(mu('ไม่มีเรื่องค้าง'));pad.appendChild(pl);appts();
      w.miss.forEach(function(q){pad.appendChild(req(q,true))});
      add(pad,line('#/overview','ภาพรวมโครงการ',null,'ตามแผน ทำได้จริง และจุดค้าง'));
    }else{
      appts();
      if(w.ask.length){head('คำขอตรวจ');w.ask.forEach(function(q){pad.appendChild(asked(q))})}
      if(w.tell.length||w.re.length||w.late.length||w.miss.length){head('ต้องทำต่อ');todo();w.miss.forEach(function(q){pad.appendChild(req(q,true))})}
      pad.appendChild(pl);
      var l=did();if(l.length){head('ตรวจแล้ววันนี้');l.forEach(function(x){pad.appendChild(x)})}
      pad.appendChild(el('p',{class:'u2-mu'},'จุดค้างทั้งโครงการ '+w.all.length+' จุด · ',el('a',{href:'#/'},'ดูในโครงการ ›')));
    }
    plan().then(function(D){if(!D||!D.ts.length||!pad.isConnected)return;
      /* the steps that a sub-item with open checks still locks */
      var ts=D.ts.filter(function(t){var c=t.hold_channel_id;return c&&(+t.pct||0)<100&&w.all.some(function(x){return x.ch===c&&(pm||A.isMine(x.doc))})});
      if(ts.length&&!pm)pl.appendChild(el('h3',{class:'u2-h'},'ปลดล็อกงาน (ยังห้ามทำต่อ)'));
      if(ts.length&&pl.firstChild&&pm)pl.textContent='';
      ts.slice(0,5).forEach(function(t){var xs=w.all.filter(function(x){return x.ch===t.hold_channel_id}),pour=/^เท/.test(t.name);
        pl.appendChild(line('#/c/'+encodeURIComponent(t.hold_channel_id),t.name,[['red','หยุดรอตรวจ'],['red',pour?'ยังห้ามเท':'ยังห้ามทำต่อ']],
          pm?dot(D.S.R[t.id]?'ตามแผน '+A.fmtDate(D.S.R[t.id].es):'','ยังต้องแก้ '+xs.length+' จุด'):'ปลดล็อกเมื่อตรวจซ้ำ '+some(xs,function(x){return code(x)||name(x)})+' ผ่านครบ'))});
      if(pm){var m=A.planMode(),b=kp.querySelectorAll('b');b[0].textContent=A.refPct(D,m,A.today()).toFixed(1)+'%';b[1].textContent=A.actualPct(D.ts,D.S,m).toFixed(1)+'%'}
    });
    return true;
  }
  /* the plan for this page, read again at most once a minute */
  var PL={p:null,at:0,v:null};
  function plan(){if(PL.p!==M.project||Date.now()-PL.at>60000)PL={p:M.project,at:Date.now(),v:Promise.resolve(A.planData()).catch(function(){PL.at=0;return null})};return PL.v}
  /* the number on the “วันนี้” tab: each thing on the page once */
  function count(){var r=U.role();if(!A.ONLINE||!M.project||(r!=='pm'&&r!=='qc'))return A.todayCount();var w=waiting();
    return w.late.concat(w.re,w.tell).filter(function(x,i,a){return a.indexOf(x)===i}).length+w.day.length+w.ask.length+w.miss.length}
  /* the lists behind the lines above (J4-5, J4-1, J3-1) */
  function listOf(title,key,st){PAGES['tasks/'+key]=function(){
    var l=waiting()[key],p=page({title:title+' '+l.length+' จุด',sub:'วันนี้ '+A.fmtDate(A.today()),back:['วันนี้','#/today']});
    l.forEach(function(x){var f=firm(x.it.ct);p.add(line(href(x),name(x),st(x),dot(result(x),x.it.sev==='critical'?'วิกฤต':'',x.st.k==='re'?detail(x).split(' · ').pop():'',x.it.due?'ครบกำหนด '+A.fmtDate(x.it.due):'',f&&f.name)))});
    if(!l.length)p.add(el('p',{class:'qa-empty'},'ไม่มีจุดในรายการนี้'))}}
  listOf('เลยกำหนด','late',function(x){return x.st.k==='re'?state(x):['red2','เลย '+Math.round((Date.parse(A.today())-Date.parse(x.it.due))/864e5)+' วัน']});
  listOf('รอตรวจซ้ำ','re',state);
  listOf('ยังไม่แจ้งผู้รับเหมา','tell',function(x){return x.it.ct?['ora','ยังไม่แจ้งผู้รับเหมา']:['ora','ยังไม่ระบุผู้รับเหมา']});

  /* ---------- J8-1, J1-1 → J1-3, J2-1b: pick the work, book it, tell the contractor, start ---------- */
  function group(p,t,l){if(l.length){p.add(el('h3',{class:'u2-h'},t));p.add.apply(null,l)}}
  function online(p){if(A.ONLINE)return true;p.add(el('p',{class:'qa-empty'},'นัดตรวจใช้ได้ในโหมดออนไลน์'));return false}
  PAGES['tasks/inspect']=function(){
    var w=waiting(),pm=w.pm,p=page({title:'+ ตรวจงาน'+(pm?' (PM): ดูและนัด':': เลือกงาน'),sub:pm?'PM นัดตรวจและดูผลได้ · ผู้ตรวจเป็นผู้บันทึกผลและลงนาม':'เลือกงานที่จะตรวจตอนนี้',back:['วันนี้','#/today']}),d=did();
    group(p,'คำขอตรวจ',w.ask.map(asked));group(p,'นัดวันนี้',w.day.map(function(q){return req(q)}));group(p,'เลยนัด',w.miss.map(function(q){return req(q,true)}));group(p,'ตรวจแล้ววันนี้',d);
    p.add(el('p',{class:'u2-ok inf'},'งานที่ยังไม่นัด ให้นัดก่อน จะได้บอกผู้รับเหมาให้เตรียมพร้อม'));
    /* other report forms (daily, safety…), and starting without an appointment while the server cannot book for yourself */
    if(!pm)p.add(btn(schema()<32?'ตรวจเลยโดยไม่นัด / รายงานแบบอื่น':'รายงานแบบอื่น','dash',function(){A.newReport(null)}));
    if(can('req_create'))p.foot(link('นัดตรวจงานอื่น','#/tasks/book','pri'));
  };
  /* the kind of check of a plan step: from its work form, else from its sub-item */
  function kind(t){var i=A.taskInfo(t),W=window.QCWF,f=W&&W.get(i.cat,i.name),s=f&&W.stage(f,W.stageFor(f,i.name)),c=A.chById(t.channel_id);return s?s.pt:c&&c.hold||''}
  function kindTx(k){return k==='H'?'หยุดรอตรวจ':k==='W'?'ตรวจร่วม':''}
  PAGES['tasks/book']=function(id){
    if(id)return bookForm(id);
    var p=page({title:'นัดตรวจ: เลือกงาน',sub:'แตะงานเพื่อไปเลือกวันเวลาและผู้รับเหมา',back:['วันนี้','#/today']}),w=waiting(),box=el('div',{class:'u2-in'}),booked={};if(!online(p))return;
    w.day.concat(w.miss,w.ask,w.next).forEach(function(q){if(q.task_id)booked[q.task_id]=1});
    group(p,'คำขอตรวจ ('+w.ask.length+')',w.ask.map(asked));p.add(box);
    p.add(link('+ งานอื่นที่ไม่มีในแผน','#/tasks/book/other','dash'));
    group(p,'นัดแล้ว / เลยนัด',w.day.concat(w.next).map(function(q){return req(q)}).concat(w.miss.map(function(q){return req(q,true)})));
    plan().then(function(D){if(!D)return;
      var R=D.S.R,lim=plus(14),l=D.ts.filter(function(t){return R[t.id]&&!R[t.id].sum&&(+t.pct||0)<100&&t.channel_id&&A.chById(t.channel_id)&&!booked[t.id]}).sort(function(a,b){return R[a.id].es<R[b.id].es?-1:1}),
        soon=l.filter(function(t){return R[t.id].es<=lim}),far=l.filter(function(t){return R[t.id].es>lim});
      function draw(l){var by={};l.forEach(function(t){var k=A.floorKeyOfCh(A.chById(t.channel_id));(by[k]=by[k]||[]).push(t)});
        Object.keys(by).sort(function(a,b){return a==='w'?1:b==='w'?-1:+a-+b}).forEach(function(k){box.appendChild(el('h3',{class:'u2-h'},A.floorLabelOf(k)));
          by[k].forEach(function(t){var h=A.heldBy(t),c=firmFor(null,t.channel_id),tx=dot(kindTx(kind(t)),c&&c.name,'ตามแผน '+A.fmtDate(R[t.id].es));
            box.appendChild(h?el('div',{class:'u2-card','data-held':t.id},el('b',null,t.name),mu(dot(tx,'นัดได้เมื่อ '+h.label+' ผ่าน'))):line('#/tasks/book/'+encodeURIComponent(t.id),t.name,null,tx))})})}
      draw(soon);if(!soon.length)box.appendChild(mu('ไม่มีงานในแผนช่วง 14 วันนี้'));
      if(far.length){var m=btn('งานที่เริ่มหลังจากนี้ ('+far.length+')','',function(){m.remove();draw(far)});box.appendChild(m)}
    });
  };
  function dl(iso,y){var d=dayOf(iso);
    return ['อา.','จ.','อ.','พุธ','พฤ.','ศ.','ส.'][new Date(d+'T12:00:00Z').getUTCDay()]+' '+new Date(iso).toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:y?'numeric':undefined})}
  function person(id){return id===A.myId()&&M.me&&M.me.name||A.W.nameOf(id)}   /* my own name, not “คุณ”: others read it too */
  /* who records results: ranks that may recheck, never a PM (owner's decision 8-2) */
  function inspects(u){var r=u.roles||[];return r.length?r.some(function(k){var x=M.roles.filter(function(y){return y.id===k})[0];return x&&x.perms.indexOf('ins_recheck')>=0})&&r.indexOf('pm')<0:u.base==='foreman'}
  function when(iso){return (dayOf(iso)===A.today()?'วันนี้ ':dl(iso)+' ')+A.fmtTime(iso)}
  function reqOf(id){return (window.__qcOnline&&window.__qcOnline.requests()||[]).filter(function(q){return q.id===id})[0]||null}
  function fname(f){return f.name+(f.contact?' ('+f.contact+')':'')}
  /* the date and time of a booking. v = {d,t} */
  function dayTime(p,v){
    var d=el('input',{type:'date',value:v.d,min:A.today()}),t=el('input',{type:'time',value:v.t}),opts=[['0','วันนี้ ('+dl(A.today()+'T12:00:00+07:00')+')'],['1','พรุ่งนี้ ('+dl(plus(1)+'T12:00:00+07:00')+')'],['x','เลือกวันอื่น']],
      ch=choice('วันที่ตรวจ',opts,v.d===A.today()?'0':v.d===plus(1)?'1':'x',function(k){if(k==='x'){d.focus();if(d.showPicker)try{d.showPicker()}catch(e){}}else d.value=v.d=plus(+k)});
    d.addEventListener('change',function(){v.d=d.value;var k=v.d===A.today()?'0':v.d===plus(1)?'1':'x';ch.querySelectorAll('button').forEach(function(b){b.setAttribute('aria-checked',String(b.getAttribute('data-v')===k))})});
    t.addEventListener('change',function(){v.t=t.value});
    p.add(el('b',null,'วันที่ตรวจ'),ch,el('div',{class:'u2-2'},field('วันที่ (เลือกเองได้)',d),field('เวลา',t)));
    return function(){var x=new Date(v.d+'T'+v.t+':00+07:00');if(isNaN(+x)){A.flash('ใส่วันและเวลานัดก่อน');return null}if(+x<Date.now()-6e4){A.flash('เวลานัดผ่านไปแล้ว เลือกเวลาใหม่');return null}return x.toISOString()}}
  function lineText(q){return 'นัดตรวจ '+q.title+' '+dl(q.scheduled_at,1)+' · '+A.fmtTime(q.scheduled_at)+' · ผู้ตรวจ '+person(q.inspector_id)+' · กรุณาเตรียมงานให้พร้อมก่อนเวลานัด'}
  /* LINE with a message ready to send; the person picks the chat and presses send */
  function lineUrl(t){return 'https://line.me/R/share?text='+encodeURIComponent(t)}
  function bookForm(id){
    var other=id==='other',p=page({title:'นัดตรวจ',sub:'กำลังเปิด…',back:['เลือกงาน','#/tasks/book'],edit:1});if(!online(p))return;
    if(other)form(null);else plan().then(function(D){form(D&&D.ts.filter(function(t){return t.id===id})[0]||null)});
    function form(t){
      if(!t&&!other){p.add(el('p',{class:'qa-empty'},'ไม่พบงานนี้ในแผน'));return}
      var i=t?A.taskInfo(t):{},k=t?kind(t):'',me=A.myId(),v={d:plus(1),t:'09:00'},ti=el('input',{type:'text',placeholder:'เช่น ตรวจเหล็กเสริมบันได'}),zs=M.channels.filter(function(c){return c.kind==='zone'&&!c.virtual&&!c.archived_at}),
        z=el('select',null,zs.map(function(c){return el('option',{value:c.id},c.name)})),ins=el('select'),ct=el('select',null,el('option',{value:''},'ยังไม่ระบุ'),firms().map(function(f){return el('option',{value:f.id},fname(f))})),
        tell=el('input',{type:'checkbox',checked:true}),tl=el('label',{class:'u2-ck'},tell,'บอกผู้รับเหมาทาง LINE หลังบันทึก'),hint=mu('เลือกให้จากงานนี้แล้ว');
      p.head.querySelector('h2').textContent='นัดตรวจ: '+(t?t.name:'งานอื่น');p.head.querySelector('.qa-sub').textContent=dot(kindTx(k),U.projectName());
      if(other)p.add(field('งานที่ตรวจ',ti),field('งานย่อย',z));
      var at=dayTime(p,v);
      function pick(){var f=firmFor(null,t?t.channel_id:z.value);ct.value=f?f.id:'';show()}
      function show(){hint.hidden=!ct.value;tl.hidden=!ct.value}
      ct.addEventListener('change',function(){show();hint.hidden=true});z.addEventListener('change',pick);
      p.add(field('ผู้ตรวจ',ins),firms().length?field('ผู้รับเหมา',ct):null,hint,tl);pick();
      var note=mu('');note.hidden=true;p.add(note);
      Promise.resolve(A.W.projectPeople()).then(function(l){
        l=(l||[]).filter(function(u){return inspects(u)&&(u.id!==me||schema()>=32)}).sort(function(a,b){return (b.id===me?1:0)-(a.id===me?1:0)});
        l.forEach(function(u){ins.appendChild(el('option',{value:u.id},u.name))});
        if(schema()<32&&U.role()==='qc'){note.hidden=false;note.textContent='ตอนนี้ยังนัดให้ตัวเองไม่ได้ · เลือกผู้ตรวจคนอื่น หรือกด “+ ตรวจงาน” แล้วตรวจเลย'}
        else if(!l.length){note.hidden=false;note.textContent='ยังไม่มีผู้ตรวจในโครงการนี้'}
      }).catch(function(){A.flash('โหลดรายชื่อผู้ตรวจไม่ได้ ลองใหม่เมื่อมีสัญญาณ')});
      var ok=btn('บันทึกนัด','pri',function(){
        var w=at(),title=t?t.name:ti.value.trim(),c=A.chById(t?t.channel_id:z.value);if(!w)return;
        if(!title){A.flash('ใส่ชื่องานที่ตรวจก่อน');ti.focus();return}if(!ins.value){A.flash('เลือกผู้ตรวจก่อน');return}
        busy(ok,window.__qcOnline.requestCreate({title:title,loc:c?c.name:'',cat:i.cat||'',hold:k?k==='H':!!c&&c.hold==='H',task:t?t.id:null,inspector:ins.value,ct:ct.value,at:w})).then(function(rid){
          var q=reqOf(rid);touched=null;LAST={id:rid,ct:ct.value};if(ct.value&&tell.checked&&q)window.open(lineUrl(lineText(q)),'_blank','noopener');A.go('#/tasks/booked/'+rid)},function(){})});
      p.foot(ok);
    }
  }
  var LAST={};   /* the contractor picked for the newest booking, where the server cannot keep it yet */
  PAGES['tasks/booked']=function(id){
    var q=reqOf(id),p=page({title:'บันทึกนัดแล้ว',sub:q&&q.title,back:['วันนี้','#/today']});if(!q){p.add(el('p',{class:'qa-empty'},'ไม่พบนัดนี้'));return}
    var f=firm(q.contractor_id||(LAST.id===id?LAST.ct:'')),home=link('กลับหน้าวันนี้','#/today','pri'),who=f&&(f.contact||f.name);
    p.add(el('div',{class:'u2-card'},el('b',null,(q.status==='requested'?'ส่งคำขอแล้ว: ':'นัดแล้ว: ')+dl(q.scheduled_at,1)+' · '+A.fmtTime(q.scheduled_at)),mu(dot('ผู้ตรวจ '+person(q.inspector_id),f&&'ผู้รับเหมา '+f.name)),
      f?mu(q.contractor_told_at?'แจ้ง'+who+'ทาง LINE แล้ว':'ยังไม่ได้แจ้งผู้รับเหมา · ส่งนัดทาง LINE ถึง'+who):null));
    if(!f||q.contractor_told_at){p.foot(home);return}
    var t=lineText(q);
    p.add(el('b',null,'ส่งนัดทาง LINE แล้วใช่ไหม'),el('p',{class:'u2-ok inf'},'แอปเปิด LINE พร้อมข้อความนี้ให้แล้ว · ส่งในแอป LINE แล้วกลับมากดยืนยัน'),el('div',{class:'u2-card'},el('span',null,t),
      el('div',{class:'u2-bs'},el('a',{class:'u2-b',href:lineUrl(t),target:'_blank',rel:'noopener'},'เปิด LINE'),btn('คัดลอกข้อความ','',function(){(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){A.flash('คัดลอกแล้ว')},function(){A.flash('คัดลอกไม่ได้')})}))));
    if(schema()>=32)p.add(el('p',{class:'u2-warn'},'ถ้ายังไม่ได้ส่ง นัดยังอยู่ แต่ขึ้นป้าย “ยังไม่แจ้งผู้รับเหมา” ในหน้าวันนี้'));
    var ok=btn('ส่งแล้ว · บันทึก','pri',function(){if(schema()<32){A.go('#/today');return}busy(ok,window.__qcOnline.requestAnswer(id,'told','',new Date().toISOString())).then(function(){A.flash('บันทึกว่าแจ้งผู้รับเหมาแล้ว');A.go('#/today')},function(){})});
    p.foot(link('ยังไม่ได้ส่ง','#/today'),ok);
  };
  function rows(l){return el('dl',{class:'u2-dl'},l.filter(Boolean).map(function(r){return el('div',null,el('dt',null,r[0]),el('dd',null,r[1]))}))}
  PAGES['tasks/req']=function(id){
    if(!id)return false;   /* the tab of the old list */
    var q=reqOf(id),me=A.myId(),p=page({title:q?q.title:'นัดตรวจ',sub:q&&dot(q.hold?'หยุดรอตรวจ':'','นัด'+when(q.scheduled_at)),back:['วันนี้','#/today']});if(!q){p.add(el('p',{class:'qa-empty'},'ไม่พบนัดนี้'));return}
    var c=A.chByZoneName(q.loc),f=firm(q.contractor_id)||firmFor(null,c&&c.id),mine=q.inspector_id===me,open=q.status==='requested'||q.status==='accepted',W=window.QCWF,wf=W&&W.get(q.cat,q.title),doc=M.docs.filter(function(d){return (d.data.meta||{}).req===id&&!d.data.deletedAt})[0];
    p.add(rows([f&&['ผู้รับเหมา',dot(f.name,[f.contact,f.phone].filter(Boolean).join(' '))],['ผู้ตรวจ',person(q.inspector_id)],q.requested_by!==q.inspector_id&&['ขอโดย',person(q.requested_by)],q.loc&&['งานย่อย',q.loc],wf&&['รายการตรวจ',wf.name],q.note&&['หมายเหตุ',q.note]]));
    if(q.hold)p.add(el('div',{class:'u2-warn'},'งานนี้ ',el('b',null,'หยุดรอตรวจ'),': ต้องตรวจผ่านก่อน จึงทำขั้นต่อไปได้'));
    if(!open)p.add(mu(q.status==='passed'?'ตรวจผ่านแล้ว':q.status==='failed'?'ตรวจแล้ว · รอแก้':'ยกเลิกแล้ว'));
    if(untold(q)&&open)p.add(link('ยังไม่แจ้งผู้รับเหมา · ส่งนัดทาง LINE','#/tasks/booked/'+id));
    if(open&&(mine||q.requested_by===me||U.role()==='pm'))p.foot(btn('ตัวเลือกอื่น','',function(){A.sheet('ตัวเลือกอื่น · '+q.title,function(box,close){
      function go(h){return function(){close();A.go(h)}}
      box.append(line(go('#/tasks/move/'+id),'เลื่อนนัด',null,'เลือกวันเวลาใหม่ + เหตุผล'));if(c)box.append(line(go('#/c/'+encodeURIComponent(c.id)),'คุยเรื่องงานนี้ในแชท',null,c.name));
      if(q.requested_by===me||U.role()==='pm')box.append(btn('ยกเลิกนัดนี้','red',function(){close();QCU.ask({title:'ยกเลิกนัดนี้ใช่ไหม',text:q.title+' · '+when(q.scheduled_at)+(q.hold?' · ถ้ายกเลิกนัด จะยังห้ามทำต่อจนกว่าตรวจผ่าน':''),ok:'ยืนยันยกเลิกนัด',cancel:'ไม่ยกเลิก',danger:true}).then(function(y){
        if(y)window.__qcOnline.requestAnswer(id,'cancel').then(function(){A.flash('ยกเลิกนัดแล้ว');A.go('#/today')})})}));
    })}));
    if(doc)p.foot(btn('เปิดรายงาน','pri',function(){A.openDoc(doc.id)}));
    else if(mine&&q.status==='requested'){var y=btn('รับนัด '+when(q.scheduled_at),'pri',function(){busy(y,window.__qcOnline.requestAnswer(id,'accept')).then(function(){A.flash('รับนัดแล้ว');A.render()},function(){})});p.foot(y)}
    else if(mine&&open)p.foot(btn('เริ่มตรวจ','pri',function(){A.reportForRequest(q)}));
  };
  PAGES['tasks/move']=function(id){
    var q=reqOf(id),p=page({title:'เลื่อนนัด'+(q?': '+q.title:''),sub:q&&'เดิม '+when(q.scheduled_at),back:['กลับ','#/tasks/req/'+id],edit:1});if(!q||!A.ONLINE)return;
    var why='ผู้รับเหมาไม่พร้อม',at=dayTime(p,{d:plus(1),t:A.fmtTime(q.scheduled_at)}),o=field('ระบุเหตุผล',el('input',{type:'text'}));o.hidden=true;
    p.add(el('b',null,'เหตุผล'),choice('เหตุผล',['ผู้รับเหมาไม่พร้อม','ผู้ตรวจติดงานอื่น','ฝนตก','อื่น ๆ'].map(function(x){return [x,x]}),why,function(v){why=v;o.hidden=v!=='อื่น ๆ'}),o);
    var ok=btn('บันทึกวันนัดใหม่','pri',function(){var w=at(),r=why==='อื่น ๆ'?o.querySelector('input').value.trim():why;if(!w)return;if(!r){A.flash('ใส่เหตุผลก่อน');return}
      busy(ok,window.__qcOnline.requestAnswer(id,'reschedule','เลื่อนจาก '+when(q.scheduled_at)+': '+r,w)).then(function(){touched=null;A.go('#/tasks/booked/'+id)},function(){})});
    p.foot(ok);
  };

  /* ---------- hooks for the frame ---------- */
  var seen=null;
  function start(){if(A.ONLINE&&M.project&&seen!==M.project){seen=M.project;loadFirms().then(function(l){if(l.length)A.render()})}}
  function draw(r){var f=PAGES[r.name+'/'+r.args[0]];if(!f||(r.name==='tasks'&&!A.ONLINE))return false;return f.apply(null,r.args.slice(1))!==false}
  return {editing:function(){return !!touched&&touched.isConnected},draw:draw,today:today,count:count,start:start,firmsOn:function(){return schema()>=15}};
};
