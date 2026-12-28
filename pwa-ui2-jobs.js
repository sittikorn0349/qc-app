/* The pages of the five jobs (canvas boards J1–J8), inside the frame of pwa-ui2.js. PAGES['view/sub'] draws #/view/sub;
   everything is read and written through A.M, A.W, __qcForm.patchDoc and __qcOnline. CSS: .u2-* in pwa-app.css. */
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
    var hd=U.head(o);
    var sc=A.scroller(),pad=el('div',{class:'u2-pg'}),ft=el('div',{class:'u2-ft',hidden:true});
    sc.appendChild(pad);A.mainEl.append(hd,sc,ft);touched=null;
    if(o.edit)['input','click'].forEach(function(e){pad.addEventListener(e,function(){touched=pad})});
    return {add:function(){[].slice.call(arguments).forEach(function(x){if(x)pad.appendChild(x)})},foot:function(){[].slice.call(arguments).forEach(function(x){if(x)ft.appendChild(x)});ft.hidden=!ft.children.length},pad:pad,head:hd};
  }
  /* rows inside one card with a small title (J8-2, J19-*); a switch row; label–value rows are rows() below */
  function set(title,list){return add.apply(null,[el('section',{class:'u2-set','aria-label':title},title?el('h3',null,title):null)].concat(list))}
  function item(to,title,sub,at){var go=typeof to==='function',n=el(go?'button':'a',Object.assign(go?{type:'button',class:'u2-it'}:{class:'u2-it',href:to},at),el('span',null,el('b',null,title),sub?el('span',{class:'u2-mu'},sub):null),el('i',{'aria-hidden':'true'},'›'));return go?on(n,to):n}
  function sw(title,sub,val,fn,at){var s=el('span',{class:'u2-on'},val?'เปิด':'ปิด'),b=el('button',Object.assign({type:'button',role:'switch',class:'qa-sw','aria-checked':String(!!val),'aria-label':title},at));
    on(b,function(){val=!val;b.setAttribute('aria-checked',String(val));s.textContent=val?'เปิด':'ปิด';fn(val,b)});return el('div',{class:'u2-it'},el('span',null,el('b',null,title),sub?el('span',{class:'u2-mu'},sub):null),s,b)}
  A.u={pages:PAGES,typed:function(b,fn){typed(b,fn)},camera:function(l,c,f,lib){return camera(l,c,f,lib)},spec:function(ms){return spec(ms)},page:page,btn:btn,link:link,card:card,mu:mu,pill:pill,dot:dot,line:line,add:add,field:field,choice:choice,busy:function(b,p){return busy(b,p)},set:set,item:item,sw:sw,rows:function(l){return rows(l)},on:on,name:function(x){return name(x)},over:function(x){return over(x)},state:function(x){return state(x)},detail:function(x){return detail(x)},firm:function(id){return firm(id)},firms:function(){return loadFirms()}};
  function busy(b,p){b.disabled=true;return Promise.resolve(p).then(function(v){b.disabled=false;return v},function(e){b.disabled=false;A.flash(QCU.humanize?QCU.humanize(e):e.message);throw e})}

  /* ---------- a check that needs a fix, in the words of the boards ---------- */
  function code(x){return A.locRest(x.it.loc,x.zone)}
  function name(x){return [code(x),A.itemTitle(x.it)].filter(function(t,i,a){return t&&a.indexOf(t)===i}).join(' ')}
  /* told, unless it failed a recheck after that */
  function told(x){var t=(x.doc.data.ntf||{})[x.it.id];return t&&!t.again&&!(x.it.rres==='bad'&&x.it.rat>t.at)?t:null}
  function result(x){return x.it.res==='bad'?'ไม่ผ่าน':'ต้องแก้'}
  function href(x){return '#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(x.it.id)}
  function state(x){return x.st.k==='re'?['pur','รอตรวจซ้ำ']:x.st.late?['red2','เลยกำหนด']:told(x)?['gry','แจ้งแล้ว']:x.it.ct?['ora','ยังไม่แจ้งผู้รับเหมา']:['ora','รอแก้']}
  /* who said it is fixed: our foreman in the app, or the contractor by phone, LINE or on site */
  function fixedBy(x){var f=((x.doc.data.ntf||{})[x.it.id]||{}).fx;return f?(f.who||'ผู้รับเหมา')+'แจ้งแก้แล้ว '+A.fmtDate(dayOf(f.at))+' '+A.fmtTime(f.at)+(f.how?' ('+f.how+')':''):(x.it.asg?A.W.nameOf(x.it.asg):'')+'แจ้งแก้แล้ว'}
  function detail(x){return dot(result(x),x.st.k==='re'?fixedBy(x):SEV[x.it.sev],x.st.k!=='re'&&x.it.due?'ครบกำหนด '+A.fmtDate(x.it.due):'')}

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
      if(state(x)[1]==='ยังไม่แจ้งผู้รับเหมา'){(by[x.doc.id]=by[x.doc.id]||[]).push(x);return}
      p.add(line(href(x),name(x),state(x),detail(x)))});
    Object.keys(by).forEach(function(c){var x=by[c][0];
      p.add(line('#/tasks/notice/'+c+'/'+f.id,(x.zone||'ไม่ระบุงานย่อย')+' · '+by[c].length+' จุด',state(x),dot(result(x),'ตรวจ '+A.fmtDate((x.doc.data.meta||{}).date)+' ('+((x.doc.data.meta||{}).docno||'')+')')))});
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
  /* the project's own number of days for a normal point (#/me/project) */
  var PJD={p:null,n:null};function dueDays(){if(schema()>=44&&PJD.p!==M.project){PJD={p:M.project,n:null};A.live.settings().then(function(s){if(s.pj&&s.p===PJD.p)PJD.n=s.pj.due_days},function(){PJD.p=null})}}
  PAGES['tasks/assign']=function(docId){
    var xs=M.items.filter(function(x){return x.doc.id===docId&&x.st.open&&x.st.k!=='re'}),d=xs[0]&&xs[0].doc,m=d&&d.data.meta||{};
    var p=page({title:'จุดที่ต้องแก้ ('+xs.length+' จุด)',sub:dot(m.work||m.docno,'กำหนดความสำคัญ วันครบกำหนด ผู้รับเหมา'),back:['กลับ',d?signed(d.data)?href(xs[0]):'#/tasks/done/'+docId:'#/today'],edit:1});
    if(!d||!A.isMine(d)){p.add(el('p',{class:'qa-empty'},d?'กำหนดได้เฉพาะคนที่ทำรายงานนี้':'ไม่มีจุดที่ต้องแก้ในรายงานนี้'));return}
    var set={},DAYS={critical:1,major:3,minor:7},F0=firms();function pmMay(){return can('mem_manage')}
    if(PJD.p===M.project&&PJD.n!=null)DAYS.major=PJD.n;
    xs.forEach(function(x){var s=set[x.it.id]={sev:x.it.sev||'major',due:x.it.due||'',ct:x.it.ct||(firmFor(d,x.ch)||{}).id||''};
      if(!s.due)s.due=plus(DAYS[s.sev]);
      /* the contractor was given this date: only the PM moves it (042) */
      var fixed=!!(x.it.due&&told(x)&&schema()>=42&&!pmMay()),due=el('input',{type:'date',value:s.due,min:fixed?null:A.today(),disabled:fixed?true:null});due.addEventListener('change',function(){s.due=due.value});
      var sel=el('select',null,el('option',{value:''},'ยังไม่ระบุ'),F0.map(function(f){return el('option',{value:f.id},f.name+(f.contact?' ('+f.contact+')':''))}));sel.value=s.ct;
      sel.addEventListener('change',function(){s.ct=sel.value;who()});
      p.add(el('section',{class:'u2-card','data-item':x.it.id},el('b',null,name(x)),x.it.note?mu(x.it.note):null,el('b',{class:'u2-sm'},'ความสำคัญ'),
        choice('ความสำคัญ '+name(x),Object.keys(SEV).map(function(k){return [k,SEV[k],k==='critical'&&!can('ins_critical')&&s.sev!=='critical']}),s.sev,function(v){s.sev=v;if(!fixed)s.due=due.value=plus(DAYS[v])}),
        field(fixed?'ครบกำหนด (แจ้งผู้รับเหมาแล้ว)':'ครบกำหนด (เลือกเองได้)',due),fixed?link('ขอเลื่อนวันกับ PM','#/tasks/extend/'+key(x)):null,F0.length?field('ผู้รับเหมา',sel):null,F0.length&&!x.it.ct&&s.ct?mu('เลือกให้จากผู้รับเหมาของงานนี้'):null))});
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
    var nx=U.role()==='qc'&&!signed(d.data),save=btn(nx?'ถัดไป: ลงนาม':'บันทึก','pri',function(){
      busy(save,window.__qcForm.patchDoc(docId,function(s){s.items.forEach(function(it){var v=set[it.id];if(!v)return;
        it.sev=v.sev;it.due=v.due;it.ct=mode==='fm'?'':v.ct;if(fm)it.asg=mode==='ct'?'':fm.id})})).then(function(){A.flash('บันทึกจุดที่ต้องแก้แล้ว');A.go(nx?'#/tasks/sign/'+docId:href(xs[0]))},function(){})});
    p.foot(save);
  };
  function plus(n){var d=new Date(A.today()+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  /* foremen of the project who can see this sub-item */
  function foremen(ch){
    if(!A.ONLINE)return Promise.resolve([]);
    return Promise.all([A.W.projectPeople(),A.W.access&&!M.legacy?A.W.access(ch).catch(function(){return []}):[]]).then(function(r){
      if((r[1]||[]).some(function(a){return a.role_id==='foreman'&&a.see==='deny'}))return [];
      return (r[0]||[]).filter(function(u){return (u.roles||[]).indexOf('foreman')>=0})}).catch(function(){return []})}
  function fmName(ch){return foremen(ch).then(function(l){return !l.length?'':l.length===1?person(l[0].id):'โฟร์แมนที่ดูแลชั้นนี้'})}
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
  function asked(q){return line('#/tasks/req/'+q.id,q.title,[hold(q),nego(q).k==='offer'?['ora','รอ'+A.W.nameOf(q.requested_by)+'ตอบ']:['blu','รอรับ']],dot(A.W.nameOf(q.requested_by),'ขอ '+A.fmtDate(dayOf(q.scheduled_at))+' '+A.fmtTime(q.scheduled_at)))}
  function did(){
    return M.docs.filter(function(d){return (U.role()==='pm'||A.isMine(d))&&!d.data.deletedAt&&(d.data.meta||{}).date===A.today()&&(d.data.items||[]).some(function(i){return i.res})}).map(function(d){
      var m=d.data.meta,xs=M.items.filter(function(x){return x.doc.id===d.id}),op=xs.filter(function(x){return x.st.open}),c=xs[0]&&A.chById(xs[0].ch),n=op.filter(function(x){return !sent(x)&&x.st.k!=='re'}).length;
      function k(r){return d.data.items.filter(function(i){return i.res===r}).length}
      var go=A.isMine(d)&&U.role()==='qc'&&!signed(d.data);
      return line(go?'#/tasks/check/'+d.id:c?'#/c/'+encodeURIComponent(c.id):function(){A.seeDoc(d.id)},m.work||m.docno||'รายงานตรวจ',[go?['ora','ยังไม่ลงนาม']:null,c&&c.hold==='H'?['red','หยุดรอตรวจ']:null,op.length&&c&&c.hold==='H'?['red','ยังห้ามทำต่อ']:null],
        dot(m.docno,'ผ่าน '+k('ok'),k('fix')?'ต้องแก้ '+k('fix'):'',k('bad')?'ไม่ผ่าน '+k('bad'):'',op.length?n?'ยังไม่แจ้ง '+n:'แจ้งแล้ว':''))})}
  function today(pad){
    var wl=A.live.warnLine();if(wl)pad.appendChild(wl);
    if(fm())return fmToday(pad);if(U.role()==='qc')takeAcks();
    var w=waiting(),pm=w.pm,pl=el('div',{class:'u2-in'}),kp=pm?el('div',{class:'u2-kpi'}):null;pad.classList.add('u2-pg');
    function head(t,b){add(pad,el('div',{class:'u2-hr'},el('h3',{class:'u2-h'},t),b))}
    function appts(){
      head('นัดวันนี้',!pm&&can('req_create')?link('+ นัดตรวจ','#/tasks/book'):null);
      if(!w.day.length)pad.appendChild(mu('วันนี้ไม่มีนัดตรวจ'));w.day.forEach(function(q){pad.appendChild(req(q))})}
    function todo(){
      var by={},n=0,z={},no=w.tell.filter(function(x){if(x.it.ct)return true;n++;return false});no.forEach(function(x){by[x.it.ct]=1});w.tell.forEach(function(x){z[x.zone||'ไม่ระบุงานย่อย']=1});by=Object.keys(by);
      var tell=w.tell.length?line('#/tasks/tell','ยังไม่แจ้งผู้รับเหมา '+(by.length?by.length+' ราย · ':'')+w.tell.length+' จุด',['ora','ยังไม่แจ้งผู้รับเหมา'],
        dot(some(Object.keys(z),String),some(by,function(c){return (firm(c)||{}).name||'ผู้รับเหมา'}),n?'ยังไม่ระบุผู้รับเหมา '+n+' จุด':'')):null;
      var re=w.re.length?line(w.re.length===1?href(w.re[0]):'#/tasks/re','รอตรวจซ้ำ '+w.re.length+' จุด',['pur','รอตรวจซ้ำ'],w.re.length===1?dot(name(w.re[0]),detail(w.re[0]).split(' · ').pop()):some(w.re,name)):null;
      var late=w.late.length?line('#/tasks/late','เลยกำหนด '+w.late.length+' จุด',['red2','เลยกำหนด'],some(w.late,function(x){return name(x)+(pm&&x.it.sev==='critical'?' (วิกฤต)':'')})):null;
      if(pm)add(pad,late,tell,re);else add(pad,tell,re,late);
      return !!(tell||re||late)}
    if(pm)exts().then(function(m){if(!pad.isConnected)return;var l=w.all.filter(function(x){return m[x.doc.id+'.'+x.it.id]}),h=pad.querySelector('.u2-hr');if(!l.length||!h)return;
      l.forEach(function(x){var e=m[x.doc.id+'.'+x.it.id];h.after(line('#/tasks/extend/'+x.doc.id+'/'+x.it.id,'ขอเลื่อนวัน: '+name(x),['ora','รอ PM อนุมัติ'],dot(A.W.nameOf(e.actor),'ขอเป็น '+A.fmtDate(e.to_value),e.note)))});
      pl.querySelectorAll('.u2-mu').forEach(function(q){if(q.textContent==='ไม่มีเรื่องค้าง')q.remove()})});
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
    plan().then(function(D){if(!pad.isConnected)return;
      /* a project without a plan: the hold points themselves */
      if(!D||!D.ts.length){if(pm)return;var hz=M.channels.filter(function(c){return c.hold==='H'&&w.all.some(function(x){return x.ch===c.id&&A.isMine(x.doc)})});if(hz.length)pl.appendChild(el('h3',{class:'u2-h'},'งานที่ยังห้ามทำต่อ'));
        hz.slice(0,5).forEach(function(c){pl.appendChild(line('#/c/'+encodeURIComponent(c.id),c.name,[['red','หยุดรอตรวจ'],['red','ยังห้ามทำต่อ']],'ทำต่อได้เมื่อตรวจซ้ำผ่านครบ '+w.all.filter(function(x){return x.ch===c.id}).length+' จุด'))});return}
      /* the steps that a sub-item with open checks still locks */
      var ts=D.ts.filter(function(t){var c=t.hold_channel_id;return c&&(+t.pct||0)<100&&w.all.some(function(x){return x.ch===c&&(pm||A.isMine(x.doc))})});
      if(ts.length&&!pm)pl.appendChild(el('h3',{class:'u2-h'},'งานที่ยังห้ามทำต่อ'));
      if(ts.length&&pl.firstChild&&pm)pl.textContent='';
      ts.slice(0,5).forEach(function(t){var xs=w.all.filter(function(x){return x.ch===t.hold_channel_id}),pour=/^เท/.test(t.name);
        pl.appendChild(line('#/c/'+encodeURIComponent(t.hold_channel_id),t.name,[['red','หยุดรอตรวจ'],['red',pour?'ยังห้ามเท':'ยังห้ามทำต่อ']],
          pm?dot(D.S.R[t.id]?'ตามแผน '+A.fmtDate(D.S.R[t.id].es):'','ยังต้องแก้ '+xs.length+' จุด'):(pour?'เทได้':'ทำต่อได้')+'เมื่อตรวจซ้ำ '+some(xs,function(x){return code(x)||name(x)})+' ผ่านครบ'))});
      if(pm){var m=A.planMode(),b=kp.querySelectorAll('b');b[0].textContent=A.refPct(D,m,A.today()).toFixed(1)+'%';b[1].textContent=A.actualPct(D.ts,D.S,m).toFixed(1)+'%'}
    });
    return true;
  }
  /* the plan for this page, read again at most once a minute (D: what the last read gave, for the project menu) */
  var PL={p:null,at:0,v:null,D:null};
  /* the plan with this task in it: one just added is not in the copy kept for a minute */
  function planWith(id){return plan().then(function(D){if(D&&D.ts.some(function(t){return t.id===id}))return D;PL.at=0;return plan()})}
  function plan(){if(PL.p!==M.project||Date.now()-PL.at>60000){var q=PL={p:M.project,at:Date.now(),D:PL.p===M.project?PL.D:null,v:Promise.resolve(A.planData()).then(function(D){return q.D=D},function(){q.at=0;return null})}}return PL.v}
  /* the number on the “วันนี้” tab: each thing on the page once */
  function count(){var r=U.role();if(r==='fm'&&A.ONLINE&&M.project){var f=work();return f.fix.length+f.offer.length}if(!M.project)return 0;var w=waiting();
    return w.late.concat(w.re,w.tell).filter(function(x,i,a){return a.indexOf(x)===i}).length+w.day.length+w.ask.length+w.miss.length}
  /* the lists behind the lines above (J4-5, J4-1, J3-1) */
  function listOf(title,key,st){PAGES['tasks/'+key]=function(){
    var l=waiting()[key],p=page({title:title+' '+l.length+' จุด',sub:'วันนี้ '+A.fmtDate(A.today()),back:['วันนี้','#/today']});
    l.forEach(function(x){var f=firm(x.it.ct);p.add(line(href(x),name(x),st(x),dot(result(x),x.it.sev==='critical'?'วิกฤต':'',x.st.k==='re'?detail(x).split(' · ').pop():'',x.it.due?'ครบกำหนด '+A.fmtDate(x.it.due):'',f&&f.name)))});
    if(!l.length)p.add(el('p',{class:'qa-empty'},'ไม่มีจุดในรายการนี้'))}}
  listOf('เลยกำหนด','late',function(x){return x.st.k==='re'?state(x):['red2','เลย '+Math.round((Date.parse(A.today())-Date.parse(x.it.due))/864e5)+' วัน']});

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
  PAGES['tasks/book']=function(id,hp){
    if(id)return bookForm(id,hp);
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
  function bookForm(id,hp){
    var other=id==='other',p=page({title:'นัดตรวจ',sub:'กำลังเปิด…',back:['เลือกงาน','#/tasks/book'],edit:1});if(!online(p))return;
    if(other)form(null);else planWith(id).then(function(D){form(D&&D.ts.filter(function(t){return t.id===id})[0]||null)});
    function form(t){
      if(!t&&!other){p.add(el('p',{class:'qa-empty'},'ไม่พบงานนี้ในแผน'));return}
      var i=t?A.taskInfo(t):{},k=hp==='hold'?'H':t?kind(t):'',me=A.myId(),v={d:plus(1),t:'09:00'},ti=el('input',{type:'text',placeholder:'เช่น ตรวจเหล็กเสริมบันได'}),zs=M.channels.filter(function(c){return c.kind==='zone'&&!c.virtual&&!c.archived_at}),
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
        busy(ok,window.__qcOnline.requestCreate({title:title,loc:c?c.name:'',cat:i.cat||'',hold:k?k==='H':!!c&&c.hold==='H',task:t?t.id:null,replaces:failedReq(t,i.cat),inspector:ins.value,ct:ct.value,at:w})).then(function(rid){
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
    p.add(el('b',null,'ส่งนัดทาง LINE แล้วใช่ไหม'),el('p',{class:'u2-ok inf'},'แอปเปิด LINE พร้อมข้อความนี้ให้แล้ว · ส่งในแอป LINE แล้วกลับมากดยืนยัน'),lineCard(t));
    if(schema()>=32)p.add(el('p',{class:'u2-warn'},'ถ้ายังไม่ได้ส่ง นัดยังอยู่ แต่ขึ้นป้าย “ยังไม่แจ้งผู้รับเหมา” ในหน้าวันนี้'));
    var ok=btn('ส่งแล้ว · บันทึก','pri',function(){if(schema()<32){A.go('#/today');return}busy(ok,window.__qcOnline.requestAnswer(id,'told','',new Date().toISOString())).then(function(){A.flash('บันทึกว่าแจ้งผู้รับเหมาแล้ว');A.go('#/today')},function(){})});
    p.foot(link('ยังไม่ได้ส่ง','#/today'),ok);
  };
  function rows(l){return el('dl',{class:'u2-dl'},l.filter(Boolean).map(function(r){return el('div',null,el('dt',null,r[0]),el('dd',null,r[1]))}))}
  function more(q,c){return btn('ตัวเลือกอื่น','',function(){A.sheet('ตัวเลือกอื่น · '+q.title,function(box,close){
      function go(h){return function(){close();A.go(h)}}
      box.append(line(go('#/tasks/move/'+q.id),'เลื่อนนัด',null,'เลือกวันเวลาใหม่ + เหตุผล'));if(c)box.append(line(go('#/c/'+encodeURIComponent(c.id)),'คุยเรื่องงานนี้ในแชท',null,c.name));
      if(q.requested_by===A.myId()||U.role()==='pm')box.append(btn('ยกเลิกนัดนี้','red',function(){close();QCU.ask({title:'ยกเลิกนัดนี้ใช่ไหม',text:q.title+' · '+when(q.scheduled_at)+(q.hold?' · ถ้ายกเลิกนัด จะยังห้ามทำต่อจนกว่าตรวจผ่าน':''),ok:'ยืนยันยกเลิกนัด',cancel:'ไม่ยกเลิก',danger:true}).then(function(y){
        if(y)window.__qcOnline.requestAnswer(q.id,'cancel').then(function(){A.flash('ยกเลิกนัดแล้ว');A.go('#/today')})})}));
    })})}
  PAGES['tasks/req']=function(id){
    if(!id){if(!fm())return false;myVisits();return}   /* else the tab of the old list */
    var q=reqOf(id),me=A.myId();if(q&&q.status==='requested'&&q.inspector_id===me&&q.requested_by!==me)return askIn(q);if(q&&(fm()||(q.status==='requested'&&q.requested_by===me&&nego(q).k)))return askMine(q);
    var p=page({title:q?q.title:'นัดตรวจ',sub:q&&dot(q.hold?'หยุดรอตรวจ':'','นัด'+when(q.scheduled_at)),back:['วันนี้','#/today']});if(!q){p.add(el('p',{class:'qa-empty'},'ไม่พบนัดนี้'));return}
    var c=A.chByZoneName(q.loc),f=firm(q.contractor_id)||firmFor(null,c&&c.id),mine=q.inspector_id===me,open=q.status==='requested'||q.status==='accepted',W=window.QCWF,wf=W&&W.get(q.cat,q.title),doc=M.docs.filter(function(d){return (d.data.meta||{}).req===id&&!d.data.deletedAt})[0];
    p.add(rows([f&&['ผู้รับเหมา',dot(f.name,[f.contact,f.phone].filter(Boolean).join(' '))],['ผู้ตรวจ',person(q.inspector_id)],q.requested_by!==q.inspector_id&&['ขอโดย',person(q.requested_by)],q.loc&&['งานย่อย',q.loc],wf&&['รายการตรวจ',wf.name],nego(q).note&&['หมายเหตุ',nego(q).note]]));
    var ph=el('div',{class:'u2-in'});p.add(ph);showPhotos(p,q,ph);
    if(q.hold)p.add(el('div',{class:'u2-warn'},'งานนี้ ',el('b',null,'หยุดรอตรวจ'),': ต้องตรวจผ่านก่อน จึงทำขั้นต่อไปได้'));
    if(!open)p.add(mu(q.status==='passed'?'ตรวจผ่านแล้ว':q.status==='failed'?'ตรวจแล้ว · รอแก้':'ยกเลิกแล้ว'));
    if(untold(q)&&open)p.add(link('ยังไม่แจ้งผู้รับเหมา · ส่งนัดทาง LINE','#/tasks/booked/'+id));
    if(open&&(mine||q.requested_by===me||U.role()==='pm'))p.foot(more(q,c));
    if(doc)p.foot(link(mine&&!signed(doc.data)?'ตรวจต่อ':'ดูผลตรวจ',(mine&&!signed(doc.data)?'#/tasks/check/':'#/tasks/done/')+doc.id,'pri'));
    else if(mine&&q.status==='requested'){var y=btn('รับนัด '+when(q.scheduled_at),'pri',function(){busy(y,window.__qcOnline.requestAnswer(id,'accept')).then(function(){A.flash('รับนัดแล้ว');A.render()},function(){})});p.foot(y)}
    else if(mine&&open)p.foot(btn('เริ่มตรวจ','pri',function(){A.reportForRequest(q)}));
  };
  PAGES['tasks/move']=function(id){
    var q=reqOf(id),p=page({title:'เลื่อนนัด'+(q?': '+q.title:''),sub:q&&'เดิม '+when(q.scheduled_at),back:['กลับ','#/tasks/req/'+id],edit:1});if(!q||!A.ONLINE)return;
    var of=q.inspector_id===q.requested_by?'':q.inspector_id===A.myId()?'offer':q.requested_by===A.myId()&&fm()?'ask':'',why='',at=dayTime(p,{d:plus(1),t:A.fmtTime(q.scheduled_at)}),o=field('ระบุเหตุผล',el('input',{type:'text'}));o.hidden=true;
    p.add(el('b',null,'เหตุผล'),choice('เหตุผล',['ผู้รับเหมาไม่พร้อม','ผู้ตรวจติดงานอื่น','ฝนตก','อื่น ๆ'].map(function(x){return [x,x]}),why,function(v){why=v;o.hidden=v!=='อื่น ๆ'}),o);
    var ok=btn('บันทึกวันนัดใหม่','pri',function(){var w=at(),r=why==='อื่น ๆ'?o.querySelector('input').value.trim():why;if(!w)return;if(!r){A.flash(why?'ใส่เหตุผลก่อน':'เลือกเหตุผลก่อน');return}
      busy(ok,window.__qcOnline.requestAnswer(id,'reschedule',of?negoNote(q,of,r):'เลื่อนจาก '+when(q.scheduled_at)+': '+r,w)).then(function(){touched=null;if(of==='offer')A.lsSJ(OFF+id,w);A.go('#/tasks/'+(of?'req/':'booked/')+id)},function(){})});
    p.foot(ok);
  };

  /* ---------- J2-2a → J2-4: inspect, sum up, sign ---------- */
  var RES={ok:'ผ่าน',fix:'ต้องแก้',bad:'ไม่ผ่าน'};
  function frm(){return window.__qcForm}
  function signed(d){var g=d&&d.sign||{};return !!((schema()<36&&g.done)||(g.inspector&&g.inspector.img))}   /* 036: the signature decides; the server may have refused it */
  function anyDoc(id){var m=M.docs.filter(function(x){return x.doc===id||x.id===id})[0];return m&&!A.isMine(m)?m.data:frm().doc(id)||(m&&m.data)}
  function real(d){return d.items.filter(function(i){return i.chk||i.res||i.note})}
  function zone(it){var c=A.chByZoneName(it.loc);return c?c.name:''}
  function spot(it){return A.locRest(it.loc,zone(it)).replace(/ ·\s*$/,'')}
  function spec(ms){if(!ms)return '';if(ms.s)return ms.s==='ตามแบบ'?'':/^ตามแบบ/.test(ms.s)?ms.s:'ตามแบบ '+ms.s;var u=ms.u?' '+ms.u:'';return ms.lo&&ms.hi?'ตามแบบ '+(ms.lo===ms.hi?ms.lo:ms.lo+'–'+ms.hi)+u:ms.lo?'ตามแบบ ไม่น้อยกว่า '+ms.lo+u:ms.hi?'ตามแบบ ไม่เกิน '+ms.hi+u:''}
  function found(it){return dot(it.ms&&it.ms.v?'วัดได้ '+it.ms.v+(it.ms.u?' '+it.ms.u:''):'',it.ms&&it.ms.v?spec(it.ms).replace('ตามแบบ','แบบกำหนด'):'',it.note)}
  /* keep what is typed: shortly after the last key, and when leaving the box */
  function typed(b,fn){var t=null,was=b.value;function go(){clearTimeout(t);if(b.value!==was){was=b.value;fn(b.value.trim())}}b.addEventListener('input',function(){clearTimeout(t);t=setTimeout(go,400)});b.addEventListener('change',go)}
  function hm(iso){return iso?A.fmtTime(iso):''}
  function clock(iso){var t=new Date(iso);return dl(iso,1)+' '+t.toLocaleTimeString('th-TH',{timeZone:'Asia/Bangkok',hour12:false})+' น. (ICT)'}
  function full(id){return link('ดูทั้งรายงาน (ข้อมูลรายงาน รายละเอียดข้อ เอกสาร)','#/reports/all/'+encodeURIComponent(id))}
  function camera(label,cls,fn,lib){
    var fi=el('input',{type:'file',accept:'image/*',capture:lib?null:'environment',multiple:true,hidden:true}),b=el('label',{class:'u2-b '+cls},label,fi);
    fi.addEventListener('change',function(){var fs=[].slice.call(fi.files||[]);fi.value='';if(!fs.length)return;window.claude.use('assets').then(function(a){return Promise.all(fs.map(function(f){return A.shrink(f).then(function(b){return a.upload(b)}).then(function(x){return {a:x.id}})}))})
      .then(fn).catch(function(e){A.flash('เพิ่มรูปไม่สำเร็จ: '+e.message)})});return b}
  function pics(l,t){return (l||[]).length?el('div',{class:'u2-ph'},l.map(function(q){return A.photoBig(q.a||q,t)})):null}
  PAGES['tasks/check']=function(id){
    var d=anyDoc(id);if(d&&signed(d))return PAGES['tasks/done'](id);
    var p=page({title:'ตรวจ: '+(d?d.meta.reqTitle||d.meta.taskName||d.meta.work||'':''),sub:' ',back:['วันนี้','#/today'],edit:1});
    if(!d||U.role()!=='qc'){p.add(el('p',{class:'qa-empty'},d?'ผู้ตรวจเป็นผู้บันทึกผล':'ไม่พบรายงานนี้ในเครื่อง'));return}
    var its=real(d),groups=[],n=0,next=btn('','pri',function(){A.go('#/tasks/done/'+id)}),c=its[0]&&A.chByZoneName(its[0].loc);
    if(!its.length)p.add(mu('ยังไม่มีรายการตรวจในรายงานนี้ · กด “+ เพิ่มข้อตรวจ” หรือเลือกขั้นตอนใน “ดูทั้งรายงาน”'));
    if(!navigator.onLine)p.add(el('div',{class:'u2-warn'},'ไม่มีอินเทอร์เน็ต · ผลตรวจและรูปบันทึกในเครื่อง ส่งเองเมื่อมีสัญญาณ'));
    function left(){return its.filter(function(i){return !i.res||QCU.measWhy(i)}).length}
    function count(){var l=left();p.head.querySelector('.qa-sub').textContent=dot(d.meta.docno,c&&c.hold==='H'?'หยุดรอตรวจ':'','ตรวจแล้ว '+(its.length-l)+'/'+its.length);
      next.disabled=!!l||!its.length;next.textContent=l?'เหลืออีก '+l+' ข้อ':'ตรวจครบ · ถัดไป: สรุปผล'}
    /* kept at once: the answer on screen and in the report, with the time of the first and the last one */
    function keep(it,f){f(it);count();var done=!left();return frm().patchDoc(id,function(s){var t=s.items.filter(function(x){return x.id===it.id})[0];if(!t){t=JSON.parse(JSON.stringify(it));var k=s.items.map(function(x){return x.id}).indexOf(it.after0);delete t.after0;s.items.splice(k<0?s.items.length:k+1,0,t)}f(t);
      var now=new Date().toISOString();if(!s.meta.t0)s.meta.t0=now;if(done)s.meta.t1=now}).catch(function(e){A.flash('บันทึกไม่สำเร็จ: '+e.message)})}
    its.forEach(function(it){var g=groups[groups.length-1];if(g&&g.chk===it.chk)g.l.push(it);else groups.push({chk:it.chk,l:[it],n:++n})});
    /* the list fitted to the site: f changes the whole report, then the page is drawn again at the same place */
    function fit(f,close,say){return frm().patchDoc(id,function(s){f(s);var r=real(s);if(r.length&&r.every(function(i){return i.res}))s.meta.t1=new Date().toISOString()}).then(function(){
      var y=p.pad.parentNode.scrollTop;touched=null;close();A.render();var sc=A.mainEl.querySelector('.u2-pg');if(sc)sc.parentNode.scrollTop=y;A.flash(say)})}
    function addSheet(){A.sheet('เพิ่มข้อตรวจ',function(box,close){
      var t=el('input',{type:'text',maxlength:'300',placeholder:'เช่น เหล็กเสริมริมระเบียง'}),ok=btn('เพิ่มในใบนี้','pri',function(){var v=t.value.trim();if(!v){A.flash('พิมพ์ข้อที่ต้องตรวจก่อน');return}
        if(its.some(function(i){return i.chk.trim()===v})){A.flash('มีข้อนี้อยู่แล้ว · ใช้ “+ เพิ่มตำแหน่ง” ของข้อนั้น');return}
        var l=its[its.length-1]||{},z=zone(l)||(c&&c.name)||d.meta.zone||'',q={id:'i'+QCU.randHex(8),loc:z?z+' · ':'',chk:v,res:'',note:'',cat:l.cat||d.meta.wf||'',ref:'',before:[],after:[]};
        busy(ok,fit(function(s){s.items=real(s).concat([q]);s.meta.adj=Object.assign({},s.meta.adj);s.meta.adj[q.id]={add:1}},close,'เพิ่มข้อตรวจแล้ว')).catch(function(){})});
      box.append(field('ต้องตรวจอะไร',t),mu('เพิ่มเฉพาะใบนี้ · รายงานพิมพ์ว่า “เพิ่มที่หน้างาน”'),ok);t.focus()})}
    function fitSheet(g){A.sheet('ปรับข้อ '+g.n,function(box,close){
      var ids=g.l.map(function(i){return i.id}),mine=function(i){return ids.indexOf(i.id)>=0},t=el('textarea',{rows:'2',maxlength:'300'});t.value=g.chk;
      var ok=btn('บันทึกคำที่แก้','pri',function(){var v=t.value.trim();if(!v||v===g.chk){A.flash(v?'ยังไม่ได้แก้คำ':'ข้อความว่างไม่ได้');return}
        if(its.some(function(i){return !mine(i)&&i.chk.trim()===v})){A.flash('มีข้อนี้อยู่แล้ว');return}
        busy(ok,fit(function(s){var a=s.meta.adj=Object.assign({},s.meta.adj);s.items.filter(mine).forEach(function(i){var o=a[i.id]||{};if(!o.add){var was=o.was||i.chk;if(was===v)delete a[i.id];else a[i.id]={was:was}}i.chk=v})},close,'แก้คำแล้ว')).catch(function(){})});
      box.append(field('แก้คำให้ตรงหน้างาน',t),ok,el('b',null,'หรือข้อนี้ไม่เกี่ยวข้องกับงานนี้'));
      /* a photo or something to fix is evidence: it cannot be put aside as “not applicable” */
      if(g.l.some(function(i){return i.res==='fix'||i.res==='bad'||(i.before||[]).length||(i.after||[]).length||i.cfrom||i.cto})){box.append(mu('ข้อนี้มีรูปหรือผลที่ต้องแก้แล้ว จึงเลือกไม่เกี่ยวข้องไม่ได้'));return}
      var w=el('input',{type:'text',maxlength:'200'}),no=btn('ไม่เกี่ยวข้อง ตามเหตุผลนี้','',function(){var v=w.value.trim();if(!v){A.flash('ใส่เหตุผลก่อน');return}off(v,no)});
      function off(why,b){busy(b,fit(function(s){s.meta.na=(s.meta.na||[]).concat(s.items.filter(mine).map(function(i){return {i:JSON.parse(JSON.stringify(i)),why:why,at:s.items.indexOf(i)}}));s.items=s.items.filter(function(i){return !mine(i)})},close,'ย้ายไปไม่เกี่ยวข้องแล้ว')).catch(function(){})}
      box.append(mu('ถ้าแค่ยังตรวจไม่ได้ตอนนี้ ให้เว้นไว้ก่อน อย่าเลือกข้อนี้'));
      ['ไม่มีในแบบ','ตรวจแล้วในใบอื่น'].forEach(function(x){var b=btn(x,'',function(){off(x,b)});box.append(b)});
      box.append(field('เหตุผลอื่น',w),no)})}
    function one(it,many){
      var box=el('div',{class:'u2-pos','data-item':it.id}),more=el('div',{class:'u2-in'}),ph=el('div',{class:'u2-ph'}),lo=el('input',{type:'text','aria-label':'ตำแหน่ง',placeholder:'ตำแหน่ง เช่น B2-1',value:spot(it)});
      typed(lo,function(v){var z=zone(it)||(c&&c.name)||'';keep(it,function(t){t.loc=z?z+' · '+v:v;t.zid=''})});
      var r=choice('ผล '+it.chk+' '+spot(it),[['ok','ผ่าน'],['fix','ต้องแก้'],['bad','ไม่ผ่าน']],it.res,function(v){keep(it,function(t){t.res=v});draw()}),clash=el('div',{class:'u2-warn'},'ผลไม่ตรงกับค่าที่วัด · เขียนเหตุผลในสิ่งที่พบ');r.classList.add('u2-r3');
      function pics(){ph.textContent='';(it.before||[]).forEach(function(q){if(q.a||typeof q==='string')ph.appendChild(A.photoBig(q.a||q,'รูปที่พบ'))})}
      var cam=camera('+ รูป','',function(l){return keep(it,function(t){t.before=(t.before||[]).concat(l)}).then(pics)});
      var mv=el('input',{type:'text',inputmode:it.ms&&(it.ms.lo||it.ms.hi)?'decimal':null,placeholder:'ค่าที่วัดได้','aria-label':'ค่าที่วัดได้',value:it.ms&&it.ms.v||''});
      typed(mv,function(v){var was=QCU.measVerdict(it.ms),ms=Object.assign({u:'',lo:'',hi:''},it.ms||{},{v:v}),res=QCU.measRes(it.res,was,QCU.measVerdict(ms)),ch=res!==it.res;keep(it,function(t){t.ms=Object.assign({},ms);t.res=res});
        if(ch)[].forEach.call(r.children,function(b){b.setAttribute('aria-checked',String(b.getAttribute('data-v')===res))});draw()});
      /* the note box stays the same box while it is needed: someone may be typing in it */
      function draw(){clash.hidden=!QCU.measWhy(it);var k=it.res==='ok'?QCU.measVerdict(it.ms)==='bad'?'why':'':it.res==='fix'||it.res==='bad'?'fix':'';if(k===more.dataset.k)return;more.dataset.k=k;more.textContent='';if(k){var nt=el('textarea',{rows:'2'});nt.value=it.note||'';typed(nt,function(v){keep(it,function(t){t.note=v});clash.hidden=!QCU.measWhy(it)});more.append(it.res==='ok'?'':mu('ต้องแก้ = แก้แล้วตรวจซ้ำ · ไม่ผ่าน = รื้อทำใหม่'),field('สิ่งที่พบ',nt))}}
      box.append(field('ตำแหน่ง',lo),r,el('div',{class:'u2-2 m'},field('ค่าที่วัดได้'+(it.ms&&it.ms.u?' ('+it.ms.u+')':''),mv),cam),clash,more,ph);draw();pics();return box;
    }
    var old=groups.filter(function(g){return g.l.every(function(i){return i.res==='ok'})}),first=true;
    groups.forEach(function(g){
      var ok=old.indexOf(g)>=0,cd=el(ok?'details':'section',{class:'u2-card'}),h=[el('b',null,g.n+' '+(g.chk||'รายการตรวจ')),spec(g.l[0].ms)?mu(spec(g.l[0].ms)):null];
      if(ok)cd.appendChild(el('summary',null,g.n+' '+g.chk+' · ผ่านแล้ว'));else add(cd,h[0],h[1]);
      var fx=QCU.adjNote(d.meta,g.l[0]);if(fx)cd.appendChild(mu(fx));
      g.l.forEach(function(it){cd.appendChild(one(it))});
      var ad=btn('+ เพิ่มตำแหน่ง','dash',function(){var l=g.l[g.l.length-1],q=Object.assign({},l,{id:'i'+QCU.randHex(8),res:'',note:'',before:[],after:[],loc:(zone(l)||(c&&c.name)||'')+' · ',ms:l.ms?Object.assign({},l.ms,{v:''}):null,due:'',asg:'',sev:'',did:'',after0:l.id});
        g.l.push(q);its.splice(its.indexOf(l)+1,0,q);keep(q,function(){});var o=one(q);cd.insertBefore(o,ad.parentNode);o.querySelector('input').focus()});
      cd.appendChild(el('div',{class:'u2-bs'},ad,btn('ปรับข้อนี้','',function(){fitSheet(g)})));p.add(cd);
    });
    p.add(btn('+ เพิ่มข้อตรวจ','dash',addSheet));
    var off=d.meta.na||[];if(off.length)p.add(el('h3',{class:'u2-h'},'ไม่เกี่ยวข้อง ('+off.length+')'));
    off.forEach(function(x){var b=btn('เอาข้อนี้กลับมา','',function(){busy(b,fit(function(s){s.meta.na=(s.meta.na||[]).filter(function(y){return y.i.id!==x.i.id});
        if(!s.items.some(function(i){return i.id===x.i.id}))s.items.splice(Math.min(x.at,s.items.length),0,Object.assign({before:[],after:[]},x.i))},function(){},'เอาข้อนี้กลับมาแล้ว')).catch(function(){})});
      p.add(el('div',{class:'u2-card'},el('b',null,[x.i.chk,spot(x.i)].filter(Boolean).join(' · ')),mu('เหตุผล: '+x.why),b))});
    p.add(full(id));count();p.foot(next);
  };
  PAGES['tasks/done']=function(id){
    var d=anyDoc(id),p=page({title:'ผลตรวจ: '+(d?d.meta.reqTitle||d.meta.taskName||d.meta.work||'':''),sub:d&&d.meta.docno,back:d&&!signed(d)&&U.role()==='qc'?['กลับไปแก้ผล','#/tasks/check/'+id]:['วันนี้','#/today']});if(!d){p.add(el('p',{class:'qa-empty'},'ไม่พบรายงานนี้'));return}
    var w0=docOf(id);if(w0&&A.isMine(w0)&&signed(d)&&!d.sign.ack)takeAcks(1);
    var its=real(d),k=function(r){return its.filter(function(i){return i.res===r})},ok=k('ok'),open=k('bad').concat(k('fix')),na=k('na').map(function(i){return {i:i,why:i.note}}).concat(d.meta.na||[]),fitted=its.map(function(i){return [i,QCU.adjNote(d.meta,i)]}).filter(function(x){return x[1]}),g=d.sign,sg=signed(d),ph=its.reduce(function(a,i){return a+(i.before||[]).length},0),l=its.length-ok.length-open.length-k('na').length;
    p.add(el('div',{class:'u2-card'},el('div',null,pill(['grn','ผ่าน '+ok.length]),' ',k('fix').length?pill(['ora','ต้องแก้ '+k('fix').length]):null,' ',k('bad').length?pill(['red','ไม่ผ่าน '+k('bad').length]):null,' ',na.length?pill(['gry','ไม่เกี่ยวข้อง '+na.length]):null),
      mu(dot((l?'ตรวจแล้ว ':'ตรวจครบ ')+(its.length-l)+'/'+its.length,d.meta.t0?hm(d.meta.t0)+(d.meta.t1?'–'+hm(d.meta.t1):''):'',ph?'มีรูป '+ph+' รูป':''))));
    if(sg)p.add(rows([['ผล',{ok:'ผ่าน',fix:'ต้องแก้ · ยังห้ามทำต่อ',bad:'ไม่ผ่าน · ยังห้ามทำต่อ'}[(g.done||{}).res]||(open.length?'ต้องแก้':'ผ่าน')],['ผู้ลงนาม',dot(g.inspector.name,g.inspector.lt,g.inspector.lic)],g.inspector.srv&&g.inspector.at&&g.inspector.mode!=='legacy'?['เวลาลงนาม',clock(g.inspector.at)+' · เวลาระบบ']:g.done&&['เวลาลงนาม',clock(g.done.at)+' · เวลาเครื่อง'+(schema()>=36&&!g.inspector.srv?' · รอส่งขึ้นระบบ':'')],ctrTx(g)&&['ผู้รับเหมา',ctrTx(g)],g.ack&&['โฟร์แมนรับทราบ',dot(g.ack.name,clock(g.ack.at),'เวลาระบบ')]]));
    if(sg&&!g.ack&&w0)p.add(ackRow({d:w0}));
    if(open.length)p.add(el('h3',{class:'u2-h'},'จุดที่ต้องแก้ ('+open.length+')'));
    open.forEach(function(i){var im=(i.before||[])[0];p.add(el('div',{class:'u2-card'},el('div',null,pill([i.res==='bad'?'red':'ora','ผล: '+RES[i.res]])),el('b',null,[spot(i),i.chk].filter(Boolean).join(' ')),found(i)?mu(found(i)):null,im?el('div',{class:'u2-ph'},A.photoImg(im.a||im,'รูป '+spot(i))):null))});
    if(ok.length)p.add(el('details',{class:'u2-card'},el('summary',null,'ผ่าน '+ok.length+' ข้อ'),ok.map(function(i){return mu([i.chk,spot(i)].filter(Boolean).join(' · '))})));
    if(na.length)p.add(el('details',{class:'u2-card',open:''},el('summary',null,'ไม่เกี่ยวข้อง '+na.length+' ข้อ'),na.map(function(x){return mu([x.i.chk,spot(x.i),x.why&&'เหตุผล: '+x.why].filter(Boolean).join(' · '))})));
    if(fitted.length)p.add(el('details',{class:'u2-card',open:''},el('summary',null,'ปรับที่หน้างาน '+fitted.length+' ข้อ'),fitted.map(function(x){return mu([x[0].chk,spot(x[0]),x[1]].filter(Boolean).join(' · '))})));
    if(sg){p.add(btn('ดูรายงาน','',function(){A.seeDoc(id)}));
      var tell=M.items.filter(function(x){return x.doc.id===id&&x.st.open&&x.st.k!=='re'&&!sent(x)}).length;
      p.foot(link('กลับหน้าวันนี้','#/today',tell?'':'pri'),tell?link('ถัดไป: แจ้งผู้รับเหมา ('+tell+' จุด)','#/tasks/tell','pri'):null);return}
    if(U.role()!=='qc'||l)return;
    p.foot(open.length?link('ตรวจครบ · ถัดไป: จุดที่ต้องแก้','#/tasks/assign/'+id,'pri'):link('ถัดไป: ลงนาม','#/tasks/sign/'+id,'pri'));
  };
  function ctrTx(g){var c=g.contractor||{};return c.img?dot(c.name,c.pos,'เซ็นรับทราบแล้ว'):''}   /* only on reports signed before the contractor's step was taken out */
  /* ---------- J3-1 → J3-3: the fix notice of one report for one contractor, sent by the person in LINE ---------- */
  var NT={};   /* what was made for sending while the app is open: report/contractor → {n, blob, url} */
  function docOf(id){return M.docs.filter(function(d){return d.id===id})[0]||null}
  /* the next notice number: its floor, and one running number for the project (แจ้ง-2F-011) */
  function nextNo(ch){var k=A.floorKeyOfCh(A.chById(ch)),n=0;M.docs.forEach(function(d){var t=d.data.ntf||{};Object.keys(t).forEach(function(i){up(t[i].n)})});Object.keys(NT).forEach(function(i){up(NT[i].n)});
    function up(s){n=Math.max(n,+(/(\d+)$/.exec(s||'')||[0,0])[1])}
    return 'แจ้ง-'+(k==='w'?'':(+k<0?'B'+-k:k+'F')+'-')+String(n+1).padStart(3,'0')}
  function notices(l){var by={};l.forEach(function(x){var k=x.doc.id+'/'+x.it.ct;(by[k]=by[k]||[]).push(x)});return Object.keys(by).map(function(k){return {k:k,xs:by[k],d:by[k][0].doc,f:firm(by[k][0].it.ct)}})}
  function jobOf(d){var m=d.data.meta||{};return (m.work||m.reqTitle||'งานตรวจ')+(m.docno?' ('+m.docno+')':'')}
  function longD(iso){return new Date(iso+(iso.length>10?'':'T12:00:00+07:00')).toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric'})}
  PAGES['tasks/tell']=function(){
    var l=waiting().tell,p=page({title:'ยังไม่แจ้งผู้รับเหมา',sub:'วันนี้ '+A.fmtDate(A.today()),back:['วันนี้','#/today']}),none={},done={};
    notices(l.filter(function(x){return x.it.ct})).forEach(function(g){
      p.add(line('#/tasks/notice/'+g.k,((g.f||{}).name||'ผู้รับเหมา')+' · '+g.xs.length+' จุด',['ora','ยังไม่แจ้งผู้รับเหมา'],dot(some(g.xs,function(x){return code(x)||name(x)}),jobOf(g.d))))});
    l.forEach(function(x){if(!x.it.ct)(none[x.doc.id]=none[x.doc.id]||[]).push(x)});
    Object.keys(none).forEach(function(k){var x=none[k][0];p.add(line(A.isMine(x.doc)?'#/tasks/assign/'+k:href(x),jobOf(x.doc)+' · '+none[k].length+' จุด',['ora','ยังไม่ระบุผู้รับเหมา'],some(none[k],name)))});
    if(!l.length)p.add(el('p',{class:'qa-empty'},'แจ้งผู้รับเหมาครบแล้ว'));
    M.docs.forEach(function(d){var t=d.data.ntf||{};if(U.role()==='pm'||A.isMine(d))Object.keys(t).forEach(function(i){if(dayOf(t[i].at)!==A.today())return;var g=done[d.id+t[i].n]=done[d.id+t[i].n]||{t:t[i],d:d,c:0};g.c++})});
    group(p,'แจ้งแล้ววันนี้',Object.keys(done).map(function(k){var g=done[k],x=M.items.filter(function(x){return x.doc.id===g.d.id})[0];
      return line(x&&x.ch?'#/c/'+encodeURIComponent(x.ch):function(){A.seeDoc(g.d.id)},((firm(g.t.ct)||{}).name||'ผู้รับเหมา')+' · '+g.c+' จุด',['gry','แจ้งแล้ว'],dot('ใบแจ้งแก้ เลขที่ '+g.t.n,'LINE '+A.fmtTime(g.t.at)))}));
  };
  /* the notice being sent: its checks that were not told yet, and what the contractor must know */
  function notice(id,ct){
    var xs=M.items.filter(function(x){return x.doc.id===id&&x.it.ct===ct&&x.st.open&&x.st.k!=='re'&&!told(x)}),d=docOf(id),k=id+'/'+ct;if(!d||!xs.length)return null;
    var N=NT[k];if(!N||N.ok)N=NT[k]={};N.n=N.n||nextNo(xs[0].ch);
    var due=xs.map(function(x){return x.it.due}).filter(Boolean).sort()[0]||'',P=d.data.plan,pins=P&&P.pins||{},sh=(P&&P.sheets||[]).filter(function(s,i){return xs.some(function(x){return (pins[x.it.id]||[]).some(function(q){return q.s===i})})});
    return {k:k,N:N,xs:xs,d:d,f:firm(ct),due:due,sheets:sh.map(function(s,i){return s.name||'แผ่น '+(i+1)}),again:xs.some(function(x){return (d.data.ntf||{})[x.it.id]}),by:person(A.isMine(d)?A.myId():d.owner||A.myId())};
  }
  function gone(p){p.add(el('p',{class:'qa-empty'},'ไม่มีจุดที่ต้องแจ้งในใบนี้แล้ว'));p.foot(link('กลับหน้าวันนี้','#/today','pri'))}
  PAGES['tasks/notice']=function(id,ct){
    var o=notice(id,ct),p=page({title:'ใบแจ้งแก้',sub:o&&'เลขที่ '+o.N.n+(o.again?' · แจ้งซ้ำหลังตรวจซ้ำ':''),back:['กลับ','#/tasks/tell']});if(!o)return gone(p);
    var f=o.f||{name:'ผู้รับเหมา'},eff='ไม่มีงานที่ต้องหยุดรอ',R=[['ถึง',dot(f.name,f.contact,f.phone)],['งาน',jobOf(o.d)],['ครบกำหนด',o.due?longD(o.due):'ยังไม่กำหนด'],['ผลต่องาน','กำลังดูจากแผน…'],['ผู้แจ้ง',o.by+' · ผู้ตรวจ']],box=rows(R),ck=o.N.plan===undefined?true:o.N.plan;
    p.add(box);var wait=blocked(o.xs[0].ch).then(function(ts){if(ts.length)eff=ts.map(function(t){return t+(/^เท/.test(t)?' ยังห้ามเท':' ยังห้ามทำต่อ')}).join(' · ');R[3][1]=eff;box.querySelectorAll('dd')[3].textContent=eff});
    if(A.isMine(o.d)&&U.role()==='qc'&&!signed(o.d.data))p.add(el('div',{class:'u2-warn'},'รายงานนี้ยังไม่ลงนาม · ลงนามก่อนแล้วค่อยส่ง'),link('ไปลงนาม','#/tasks/done/'+id));
    o.xs.forEach(function(x){var im=x.it.before||[];p.add(el('div',{class:'u2-card','data-item':x.it.id},el('b',null,name(x)),mu(dot(x.st.k!=='re'&&x.it.rres==='bad'?'ตรวจซ้ำยังไม่ผ่าน'+(x.it.rnote?' '+x.it.rnote:''):'',found(x.it),result(x),SEV[x.it.sev])),
      im.length?el('div',{class:'u2-ph'},im.slice(0,3).map(function(q){return A.photoImg(q.a||q,'รูป '+(code(x)||name(x)))})):null))});
    if(o.sheets.length){var c=el('input',{type:'checkbox',checked:ck});c.addEventListener('change',function(){ck=c.checked;o.N.blob=null});p.add(el('label',{class:'u2-ck'},c,el('span',null,el('b',null,'แนบแบบพร้อมหมุด ('+o.sheets.join(', ')+')'),mu('ผู้รับเหมาเห็นตำแหน่งจุดบนแบบในไฟล์เดียวกัน'))))}
    p.add(mu('ส่งเป็นลิงก์ใน LINE ผู้รับเหมาเปิดดูได้โดยไม่ต้องลงแอป'));
    var go=btn('ส่งทาง LINE','pri',function(){go.textContent='กำลังทำใบแจ้งแก้…';
      busy(go,wait.then(function(){return window.__qcActions.noticePdf({doc:o.d.data,id:id,ids:o.xs.map(function(x){return x.it.id}),plan:ck&&o.sheets.length>0,title:'ใบแจ้งแก้ เลขที่ '+o.N.n,rows:R})}).then(function(b){o.N.blob=b;o.N.plan=ck;o.N.url='';
        /* no signal: the file can still be sent */
        return A.W.share(id,b,30).then(function(u){o.N.url=u},function(){})})).then(function(){A.go('#/tasks/sent/'+o.k)},function(){go.textContent='ส่งทาง LINE'})});
    p.foot(f.phone?link('โทรหา'+(f.contact||f.name),'tel:'+f.phone.replace(/[^\d+]/g,'')):null,go);
  };
  /* the message, ready in LINE, and a way to copy it */
  function lineCard(t,more){return el('div',{class:'u2-card'},el('span',null,t),el('div',{class:'u2-bs'},el('a',{class:'u2-b',href:lineUrl(t),target:'_blank',rel:'noopener'},'เปิด LINE'),btn('คัดลอกข้อความ','',function(){(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){A.flash('คัดลอกแล้ว')},function(){A.flash('คัดลอกไม่ได้')})}),more))}
  function sendFile(b,fn,n){var file=null;try{file=new File([b],fn,{type:'application/pdf'})}catch(e){}
    function save(){var a=el('a',{href:URL.createObjectURL(b),download:fn});document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},6e4);A.flash('บันทึกไฟล์แล้ว · แนบใน LINE เอง')}
    if(file&&navigator.share&&navigator.canShare&&navigator.canShare({files:[file]}))navigator.share({files:[file],title:n}).catch(function(e){if(e.name!=='AbortError')save()});else save()}
  PAGES['tasks/sent']=function(id,ct){
    var ok0=NT[id+'/'+ct],o=ok0&&ok0.ok?null:notice(id,ct);if(ok0&&ok0.ok){var q=page({title:'ใบแจ้งแก้',sub:ok0.n,back:['วันนี้','#/today']});q.add(ok0.ok);q.foot(link('กลับหน้าวันนี้','#/today','pri'));return}
    if(o&&!o.N.blob){A.go('#/tasks/notice/'+o.k);return}
    var p=page({title:o&&o.again?'ส่งใบแจ้งแก้ซ้ำแล้วใช่ไหม':'ส่งใบแจ้งแก้แล้วใช่ไหม',sub:o&&dot(o.N.n,(o.f||{}).name),back:['กลับ','#/tasks/notice/'+id+'/'+ct]});if(!o)return gone(p);
    var N=o.N,f=o.f||{name:'ผู้รับเหมา'},t='ใบแจ้งแก้ เลขที่ '+N.n+' · '+jobOf(o.d)+' · '+o.xs.length+' จุด'+(o.due?' · ครบกำหนด '+longD(o.due):'')+(N.url?' · เปิดดู '+N.url:''),mine=A.isMine(o.d);
    p.add(el('div',{class:'u2-card'},'ถ้าส่งใน LINE แล้ว กด “ส่งแล้ว” ระบบจะเปลี่ยนสถานะเป็น แจ้งแล้ว'+(o.due?' และเริ่มนับวันครบกำหนด '+A.fmtDate(o.due):'')));
    if(!N.url)p.add(el('div',{class:'u2-warn'},'สร้างลิงก์ไม่ได้ตอนนี้ · ส่งเป็นไฟล์ PDF แทน'));
    p.add(lineCard(t,btn('ส่งเป็นไฟล์ PDF','',function(){sendFile(N.blob,'ใบแจ้งแก้_'+N.n+'.pdf',N.n)})));
    if(!mine&&schema()<32){p.add(mu('ผู้ตรวจที่ทำรายงานนี้เป็นคนกดบันทึกว่าส่งแล้ว'));p.foot(link('กลับหน้าวันนี้','#/today','pri'));return}
    var ok=btn('ส่งแล้ว','pri',function(){
      var at=new Date().toISOString(),ids=o.xs.map(function(x){return x.it.id});
      function note(){return Promise.all(ids.map(function(i){return A.W.itemNote(id,i,'notified',N.n)}))}
      /* my report: kept in it (works without a signal); its history needs 032. Someone else's: the server marks it */
      busy(ok,mine?window.__qcForm.patchDoc(id,function(s){s.ntf=Object.assign({},s.ntf);ids.forEach(function(i){s.ntf[i]={at:at,by:A.myId(),ct:ct,n:N.n}})}).then(function(){if(schema()>=32)note().catch(function(){})}):note()).then(function(){
        NT[o.k]={n:N.n,ok:el('div',{class:'u2-ok',role:'status'},el('b',null,'บันทึกแล้ว · ส่งใบแจ้งแก้แล้ว'),mu(N.n+' ถึง '+fname(f)+' ทาง LINE · '+clock(at)),mu(jobOf(o.d)+' · '+ids.length+' จุด เปลี่ยนเป็น “แจ้งแล้ว”'))};
        if(!mine){ids.forEach(function(i){(o.d.data.ntf=o.d.data.ntf||{})[i]={at:at,by:A.myId(),ct:ct,n:N.n}});window.__qcOnline.sync()}A.render()},function(){})});
    p.foot(link('ยังไม่ได้ส่ง','#/tasks/notice/'+o.k),ok);
  };

  /* a box to sign in with a finger */
  function pad(label,fn){
    var cv=el('canvas',{width:'600',height:'240',class:'u2-cv','aria-label':label}),x=cv.getContext('2d'),last=null,any=false;x.lineWidth=3;x.lineCap=x.lineJoin='round';x.strokeStyle='#0B1F3A';
    function at(e){var r=cv.getBoundingClientRect();return [(e.clientX-r.left)*600/r.width,(e.clientY-r.top)*240/r.height]}
    function to(q){x.beginPath();x.moveTo(last[0],last[1]);x.lineTo(q[0],q[1]);x.stroke();last=q;if(!any){any=true;if(fn)fn(true)}}
    cv.addEventListener('pointerdown',function(e){last=at(e);try{cv.setPointerCapture(e.pointerId)}catch(y){}to([last[0]+.5,last[1]+.5])});
    cv.addEventListener('pointermove',function(e){if(last)to(at(e))});['pointerup','pointercancel'].forEach(function(t){cv.addEventListener(t,function(){last=null})});
    return {el:cv,clear:function(){x.clearRect(0,0,600,240);any=false;if(fn)fn(false)},img:function(){return any?cv.toDataURL('image/png'):(A.flash('เซ็นชื่อในกรอบก่อน'),null)}};
  }
  /* what is being signed, until “ยืนยันลงนาม”: {res, ins} */
  var SG={};
  /* 036: the licence of the account, which the server puts on the signature. null = not asked yet, or an older server */
  var LC=null;
  function licence(){var O=window.__qcOnline;if(schema()<36||!O||!O.license)return;Promise.resolve(O.license()).then(function(r){if(!r||JSON.stringify(r)===JSON.stringify(LC))return;LC=r;if(/^#\/tasks\/(re)?sign\/[^/]+(\/[^/]+)?$/.test(location.hash)&&!touched)A.render()},function(){})}
  function me(){var l=function(k){return (QCU.ls(k)||'').trim()};if(schema()>=36&&LC)return {name:(M.me&&M.me.name)||l('qc-sender-name'),lt:LC.license_type||'',fld:l('qc-lic-fld'),lic:LC.license_no||'',exp:LC.license_expires||'',ok:!!LC.license_confirmed_at};return {name:(M.me&&M.me.name)||l('qc-sender-name'),lt:l('qc-lic-type'),fld:l('qc-lic-fld'),lic:l('qc-lic'),exp:l('qc-lic-exp')}}
  function expired(g){return schema()>=36&&!!g.exp&&g.exp<A.today()}
  function lic(g){return dot('ผู้ตรวจ',g.lt&&g.lt+(g.fld?' สาขา'+g.fld:''),g.lic,g.exp&&'หมดอายุ '+dl(g.exp+'T12:00:00+07:00',1).replace(/^\S+ /,''))}
  PAGES['tasks/sign']=function(id,step){
    var d=anyDoc(id);if(d&&signed(d))return PAGES['tasks/done'](id);
    var its=d?real(d):[],open=its.filter(function(i){return i.res==='fix'||i.res==='bad'}),bad=open.some(function(i){return i.res==='bad'}),base='#/tasks/sign/'+id,S=SG[id]=SG[id]||{},g=me(),h=d&&dot(d.meta.docno,d.meta.reqTitle||d.meta.taskName||d.meta.work);
    if(!d||U.role()!=='qc'||!its.length||its.some(function(i){return !i.res||QCU.measWhy(i)})){page({title:'ลงนามผลตรวจ',sub:h,back:['กลับ','#/tasks/done/'+id]}).add(el('p',{class:'qa-empty'},!d?'ไม่พบรายงานนี้ในเครื่อง':U.role()!=='qc'?'ผู้ตรวจเป็นผู้ลงนาม':its.some(function(i){return !i.res})?'ยังตรวจไม่ครบทุกข้อ':'มีข้อที่ผลไม่ตรงกับค่าที่วัด · กลับไปเขียนเหตุผลก่อน'));return}
    var c=A.chByZoneName(its[0].loc);
    var t0=d.meta.t0||new Date().toISOString(),o={ch:c&&c.id,base:base,no:d.meta.docno,S:S,g:g,cert:'ข้าพเจ้ารับรองว่า ข้าพเจ้าตรวจงานนี้ด้วยตนเองเมื่อ '+dl(t0,1)+' เวลา '+hm(t0)+(d.meta.t1?'–'+hm(d.meta.t1):'')+' ค่าที่วัดและผลที่บันทึกตรงกับสภาพหน้างานขณะตรวจ'};
    if(signSteps(o,step))return;licence();
    var p=page({title:'ลงนามผลตรวจ',sub:h,back:['กลับ',open.length?'#/tasks/assign/'+id:'#/tasks/done/'+id]});
    if(!S.res||(S.res==='ok')!==!open.length)S.res=!open.length?'ok':bad?'bad':'fix';
    var ch=choice('ผลตรวจ',[['ok','ผ่าน · อนุญาตให้ทำต่อได้',!!open.length],['fix','ต้องแก้ · ยังห้ามทำต่อ'+(open.length&&!bad?' (ระบบแนะนำ: มี '+open.length+' จุดต้องแก้)':''),!open.length],['bad','ไม่ผ่าน · ยังห้ามทำต่อ'+(bad?' (ระบบแนะนำ: มีจุดที่ไม่ผ่าน)':''),!open.length]],S.res,function(v){S.res=v});ch.classList.add('col');
    var off=noNet(p);p.add(el('b',null,'ผลตรวจ (ผู้ตรวจเลือกเอง · ระบบแนะนำ)'),ch,mu(open.length?'“ผ่าน” ใช้เมื่อไม่มีจุดที่ต้องแก้ · “ไม่ผ่าน” ใช้เมื่อต้องรื้อหรือทำใหม่':'ไม่มีจุดที่ต้องแก้'));
    signCards(p,o);
    var pl=el('div',{class:'u2-warn',hidden:true});p.add(pl);if(c)blocked(c.id).then(function(t){if(!t.length)return;pl.hidden=false;pl.append(el('b',null,'ผลต่อแผน: '),t.join(', ')+(open.length?' ทำต่อได้เมื่อตรวจซ้ำผ่าน':' ทำต่อได้หลังลงนาม')+' · แอปอัปเดตแผนให้เองเมื่อข้อมูลส่งถึงระบบ')});
    p.add(el('div',{class:'u2-warn'},el('b',null,'ลงนามแล้วแก้ไม่ได้'),' ถ้าต้องแก้ ต้องออกฉบับแก้ไข'));
    if(expired(g)){p.foot(link('กลับหน้าวันนี้','#/today','pri'));return}
    if(!S.ins){p.foot(link('ถัดไป: เซ็นชื่อผู้ตรวจ',base+'/me','pri'));return}
    var ok=btn(off?'ยืนยันลงนาม (บันทึกในเครื่อง)':'ยืนยันลงนาม','pri',function(){busy(ok,frm().patchDoc(id,function(s){
        if(s.sign.inspector)['srv','ck','mode','licOk'].forEach(function(f){delete s.sign.inspector[f]});   /* signed again after the server refused */
        s.sign.inspector=Object.assign({},s.sign.inspector,g,{ok:undefined,img:S.ins.img,at:S.ins.at,date:dayOf(S.ins.at)});
        s.sign.done={res:S.res,at:new Date().toISOString(),cert:S.ins.cert};
        if(schema()>=36)s.sign.inspector.ck=window.__qcOnline.signKey(id,s)})   /* what was read while signing: changed before it is sent = sign again (pushSigns) */).then(function(){delete SG[id];A.flash(!navigator.onLine?'บันทึกในเครื่องแล้ว · ส่งเองเมื่อมีสัญญาณ':schema()>=36?'ลงนามแล้ว · กำลังส่งขึ้นระบบ':'ลงนามแล้ว');A.go('#/tasks/done/'+id)},function(){})});
    p.foot(ok);
  };
  /* the step of signing: me. o = {base, no, S, g, cert}; false = the page itself */
  function signSteps(o,step){
    if(step!=='me')return false;var base=o.base,S=o.S,g=o.g;
    var p=page({title:'เซ็นชื่อผู้ตรวจ',sub:o.no,back:['กลับ',base],edit:1}),b=pad('เซ็นชื่อผู้ตรวจ ลากนิ้วในกรอบ'),ck=el('input',{type:'checkbox'}),cert=o.cert;
    p.add(mu('เซ็นชื่อด้วยนิ้วในกรอบนี้'),b.el,rows([['ชื่อ',g.name],['ตำแหน่ง',lic(g)],['เวลา','บันทึกเมื่อกดใช้ลายเซ็น · เวลาเครื่อง']]),el('label',{class:'u2-ck'},ck,el('span',null,cert)));
    p.foot(btn('ล้างแล้วเซ็นใหม่','',b.clear),btn('ใช้ลายเซ็นนี้','pri',function(){var i=b.img();if(!i)return;if(!ck.checked){A.flash('กดยืนยันคำรับรองก่อน');return}touched=null;S.ins={img:i,at:new Date().toISOString(),cert:cert};A.go(base)}));
    return true;
  }
  /* who signs and what was signed so far, on the page itself */
  function noNet(p){if(navigator.onLine)return false;var n=A.ONLINE&&window.__qcSync?window.__qcSync().pending:0;p.add(el('div',{class:'u2-warn'},'ไม่มีอินเทอร์เน็ต'+(n?' · รอส่ง '+n:'')+' · เก็บในเครื่องนี้ ส่งเองเมื่อมีสัญญาณ'));return true}
  function signCards(p,o){
    var S=o.S,g=o.g,srv=schema()>=36&&!o.rx?navigator.onLine?' · เวลาระบบ: บันทึกเมื่อกดยืนยันลงนาม':' · เวลาระบบ: รอส่ง (บันทึกเมื่อมีสัญญาณ)':'';
    p.add(el('b',null,'ผู้ตรวจ'),rows([['ชื่อ',g.name],['ประเภท',g.lt||'ยังไม่ได้ใส่'],['สาขา',g.fld||'ยังไม่ได้ใส่'],['เลขทะเบียน',g.lic||'ยังไม่ได้ใส่'],['หมดอายุ',g.exp?dl(g.exp+'T12:00:00+07:00',1).replace(/^\S+ /,''):'ยังไม่ได้ใส่']]),
      mu('ข้อมูลใบอนุญาตดึงจากตั้งค่าของฉัน แก้ที่นี่ไม่ได้ · ไม่ได้ตรวจกับสภาวิศวกร'));
    if(!g.lt||!g.fld||!g.lic||!g.exp)p.add(el('div',{class:'u2-warn'},'ใบอนุญาตยังไม่ครบ · รายงานจะพิมพ์เท่าที่มี ',el('a',{href:'#/me/set'},'ใส่ในตั้งค่าของฉัน ›')));
    if(g.exp&&g.exp<A.today())p.add(el('div',{class:'u2-warn'},'ใบอนุญาตหมดอายุแล้ว'+(schema()>=36?' · ลงนามไม่ได้จนกว่าจะแก้วันหมดอายุ ':''),schema()>=36?el('a',{href:'#/me/set'},'แก้ในตั้งค่าของฉัน ›'):null));
    else if(schema()>=36&&g.ok===false)p.add(mu('PM ยังไม่ได้ยืนยันใบอนุญาตนี้ · ลงนามได้ รายงานจะบอกว่ายังไม่ยืนยัน'));
    if(S.ins)p.add(el('b',null,'ลายเซ็นผู้ตรวจ'),el('div',{class:'u2-card'},el('img',{class:'u2-sg',src:S.ins.img,alt:'ลายมือชื่อ '+g.name}),mu(dot(g.name,clock(S.ins.at),'เวลาเครื่อง')+srv)));
    var n=mu('');n.hidden=true;p.add(n);if(o.ch)fmName(o.ch).then(function(f){if(f){n.hidden=false;n.textContent='ลงนามแล้ว แอปแจ้ง'+f+'ให้รับทราบในเครื่องของเขา'+(navigator.onLine?'':'เมื่อมีสัญญาณ')}});
  }

  /* ---------- J4: one check that needs a fix, from “told” to “closed” ---------- */
  var PREV=['วันนี้','#/today'];   /* the list this check was opened from */
  function find(id,iid){return M.items.filter(function(x){return x.doc.id===id&&x.it.id===iid})[0]||null}
  function key(x){return x.doc.id+'/'+x.it.id}
  function zoneTx(x){return dot(x.zone,(firm(x.it.ct)||{}).name)}
  function lateTx(x){var n=Math.round((Date.parse(x.it.due)-Date.parse(A.today()))/864e5);return longD(x.it.due)+(n<0?' (เลย '+-n+' วัน)':n?' (อีก '+n+' วัน)':' (วันนี้)')}
  function mayCheck(x){return U.role()==='qc'&&x.it.asg!==A.myId()&&can('ins_recheck')}
  function nope(x,t,back){var p=page({title:t,sub:x&&name(x),back:back||PREV});p.add(el('p',{class:'qa-empty'},'ไม่พบจุดนี้ หรือปิดไปแล้ว'));p.foot(link('กลับหน้าวันนี้','#/today','pri'))}
  /* requests for more time that the PM has not answered yet: check → its event (kept on the server from 032 on) */
  var EX={p:null,at:0,v:null};
  function exts(){
    if(schema()<32)return Promise.resolve({});
    var ids=M.items.filter(function(x){return x.st.open&&x.it.due}).map(function(x){return x.doc.id+'.'+x.it.id}),k=ids.join();
    if(EX.p!==k||Date.now()-EX.at>30000){EX={p:k,at:Date.now(),v:Promise.resolve(ids.length?A.W.itemEvents(ids):[]).then(function(l){var m={};(l||[]).forEach(function(e){if(/^extend_/.test(e.kind))m[e.item_id]=e});Object.keys(m).forEach(function(k){if(m[k].kind!=='extend_req')delete m[k]});return m},function(){EX.at=0;return {}})}}
    return EX.v}
  PAGES['tasks/re']=function(){
    var l=waiting().re,p=page({title:'ตรวจซ้ำ',sub:'วันนี้ '+A.fmtDate(A.today()),back:['วันนี้','#/today']}),me=A.myId(),next=M.items.filter(function(x){return x.st.open&&x.st.k!=='re'&&told(x)&&(U.role()==='pm'||A.isMine(x.doc))});
    group(p,'รอตรวจซ้ำ (แจ้งแก้แล้ว)',l.map(function(x){return line(mayCheck(x)?'#/tasks/recheck/'+key(x):href(x),name(x),['pur','รอตรวจซ้ำ'],dot(fixedBy(x),(x.it.after||[]).length?'มีรูปหลังแก้ '+x.it.after.length+' รูป':'',over(x)?'เลยกำหนด '+Math.round((Date.parse(A.today())-Date.parse(x.it.due))/864e5)+' วัน':''))}));
    if(!l.length)p.add(mu('ยังไม่มีจุดที่แจ้งแก้แล้ว'));
    group(p,'แจ้งผู้รับเหมาแล้ว · รอแก้',next.map(function(x){return line(href(x),name(x),state(x),dot(told(x).n,x.it.due&&'ครบกำหนด '+A.fmtDate(x.it.due)))}));
  };
  /* a check followed up in the next round's report */
  function carried(x){var to=String(x.it.cto||''),n=to.indexOf('.'),p=page({title:name(x),sub:x.zone,back:PREV});p.add(el('p',{class:'u2-ok inf'},'จุดนี้ตามต่อในรายงานรอบถัดไป'),found(x.it)?mu(found(x.it)):null);
    if(n>0)p.foot(link('ไปที่ฉบับใหม่','#/t/'+encodeURIComponent(to.slice(0,n))+'/'+encodeURIComponent(to.slice(n+1)),'pri'))}
  function pinned(x){var P=x.doc.data.plan;return !!(P&&(P.pins&&P.pins[x.it.id]||[]).some(function(q){return P.sheets[q.s]}))}
  function itemPage(id,iid,sub){
    var x=find(id,iid),r=U.role(),pm=r==='pm';if(sub==='chat'&&x&&(pm||r==='qc'||r==='fm'))return itemChat(x);if(!x)return nope(null,'จุดตรวจ');if(x.st.k==='carried')return carried(x);if(r==='fm'||(x.it.asg===A.myId()&&!A.isMine(x.doc)&&x.st.open&&can('ins_fix')))return fmItem(x);
    var it=x.it,d=x.doc,m=d.data.meta||{},f=firm(it.ct),t=told(x),mine=A.isMine(d),op=x.st.open,re=x.st.k==='re',sg=lastRx(x),
      p=page({title:name(x),sub:dot(m.work||m.reqTitle,m.docno,'ตรวจ '+A.fmtDate(m.date)),back:PREV}),
      R=rows([t&&['ใบแจ้งแก้',dot(t.n,'LINE '+A.fmtDate(dayOf(t.at))+' '+A.fmtTime(t.at))],it.due&&['ครบกำหนด',op?lateTx(x):longD(it.due)],f&&['ผู้รับเหมา',dot(f.name,f.contact,f.phone)],it.asg&&['ผู้แก้ในแอป',A.W.nameOf(it.asg)],
        ['สถานะ',!op?'ปิดแล้ว · ตรวจซ้ำผ่าน'+(it.rdate?' '+A.fmtDate(it.rdate):''):re?fixedBy(x):it.rres==='bad'?'ตรวจซ้ำยังไม่ผ่าน'+(it.rnote?': '+it.rnote:''):t?'ผู้รับเหมายังไม่แจ้งว่าแก้แล้ว':f?'ยังไม่แจ้งผู้รับเหมา':'รอแก้'],
        re&&['รอ','ผู้ตรวจตรวจซ้ำ ('+person(mine?A.myId():d.owner)+')'],sg&&['ลงนามตรวจซ้ำ',dot((sg.ins||{}).name,clock(sg.at))]]);
    p.add(el('div',{class:'u2-card'},el('div',null,pill([it.res==='bad'?'red':'ora',result(x)]),' ',it.sev?pill([it.sev==='critical'?'red2':'ora',SEV[it.sev]]):null,' ',op?pill(state(x)):pill(['grn','ปิดแล้ว'])),found(it)?mu(found(it)):null),R);
    if(op)blocked(x.ch).then(function(l){if(l.length)R.appendChild(el('div',null,el('dt',null,'ผลต่องาน'),el('dd',null,l.join(', ')+' ยังห้ามทำต่อ')))});
    if((it.before||[]).length)p.add(mu('รูปที่พบ'),pics(it.before,'รูปที่พบ '+name(x)));if((it.after||[]).length)p.add(mu('รูปหลังแก้'),pics(it.after,'รูปหลังแก้ '+name(x)));
    if(op&&t&&schema()>=32)Promise.resolve(A.W.itemEvents([A.sidOf(id,iid)])).then(function(l){var e=(l||[]).filter(function(e){return e.kind==='notified'&&/^ทวง/.test(e.note||'')}).pop();if(e)R.appendChild(el('div',null,el('dt',null,'ทวงล่าสุด'),el('dd',null,dot(A.fmtDate(dayOf(e.created_at))+' '+A.fmtTime(e.created_at),e.note.replace(/^ทวง → /,'ถึง'),'โดย '+A.W.nameOf(e.actor)))))},function(){});
    var ask=null,bs=el('div',{class:'u2-bs'});
    add(bs,op&&!re&&mine&&!pm&&t?link('ผู้รับเหมาแจ้งว่าแก้แล้ว','#/tasks/fixed/'+key(x)):null,op&&!re&&f&&!t&&(mine||pm)?link('แจ้งผู้รับเหมา','#/tasks/notice/'+id+'/'+it.ct):null,op&&!re&&f&&t&&over(x)?link('ทวงทาง LINE','#/tasks/line/'+key(x)+'/nudge'):null,f?tel(f):null,
      link('คุยเรื่องงานนี้',href(x)+'/chat'),op&&!re&&mine&&!pm?link('แก้วัน ผู้แก้ ความสำคัญ','#/tasks/assign/'+id):op&&!mine&&can('ins_assign')?btn('มอบหมายผู้แก้','',function(){A.assignSheet_(x)}):null,pinned(x)||mine?link(pinned(x)?'ดูบนแบบ':'ปักหมุดบนแบบ','#/reports/pin/'+encodeURIComponent(id)+'/'+encodeURIComponent(iid)):null,link('ดูรายงาน','#/reports/view/'+encodeURIComponent(id)));p.add(bs);
    exts().then(function(m){var e=m[id+'.'+iid];if(!p.pad.isConnected||!op)return;if(e){R.appendChild(el('div',null,el('dt',null,'ขอเลื่อนวัน'),el('dd',null,dot('ขอเป็น '+A.fmtDate(e.to_value),'ส่ง '+A.fmtDate(dayOf(e.created_at))+' '+A.fmtTime(e.created_at),'รอ PM อนุมัติ'))));
      if(pm)bs.appendChild(link('ตอบคำขอเลื่อนวัน','#/tasks/extend/'+key(x)))}else if(ask)ask.hidden=false});
    if(op&&!re&&!pm&&it.due&&schema()>=32){ask=link('ขอเลื่อนวัน','#/tasks/extend/'+key(x));ask.hidden=true}
    var h=link('ประวัติงาน','#/c/'+encodeURIComponent(x.ch),op&&mayCheck(x)?'':'pri');
    p.foot(ask?el('div',{class:'u2-bs'},h,ask):h,op&&mayCheck(x)?link('ตรวจซ้ำจุดนี้','#/tasks/recheck/'+key(x),'pri'):null);
  }
  /* J4-0r: the contractor called, wrote or said on site that it is fixed */
  PAGES['tasks/fixed']=function(id,iid){
    var x=find(id,iid);if(!x||!x.st.open||!A.isMine(x.doc))return nope(x,'ผู้รับเหมาแจ้งว่าแก้แล้ว');
    var xs=M.items.filter(function(y){return y.doc.id===id&&y.it.ct===x.it.ct&&y.st.open&&y.st.k!=='re'&&told(y)}),f=firm(x.it.ct)||{},how='โทร',on={},
      p=page({title:'ผู้รับเหมาแจ้งว่าแก้แล้ว',sub:dot(jobOf(x.doc),(told(x)||{}).n),back:[code(x)||'กลับ',href(x)],edit:1}),who=el('input',{type:'text',value:f.contact||f.name||''}),box=el('div',{class:'u2-card'},el('b',null,'จุดที่บอกว่าแก้แล้ว'));
    xs.forEach(function(y){on[y.it.id]=y===x;var c=el('input',{type:'checkbox',checked:y===x});c.addEventListener('change',function(){on[y.it.id]=c.checked});box.appendChild(el('label',{class:'u2-ck'},c,name(y)))});
    p.add(el('b',null,'แจ้งทางไหน'),choice('แจ้งทางไหน',['โทร','LINE','บอกที่หน้างาน'].map(function(k){return [k,k]}),how,function(v){how=v}),box,field('ผู้แจ้ง',who),el('p',{class:'u2-ok inf'},'บันทึกแล้วสถานะเปลี่ยนเป็น “รอตรวจซ้ำ” · ยังห้ามทำต่อจนกว่าตรวจซ้ำผ่าน'));
    function save(b,to){var ids=Object.keys(on).filter(function(k){return on[k]});if(!ids.length){A.flash('เลือกจุดก่อน');return}
      busy(b,frm().patchDoc(id,function(s){s.ntf=Object.assign({},s.ntf);ids.forEach(function(k){s.ntf[k]=Object.assign({},s.ntf[k],{fx:{at:new Date().toISOString(),how:how,who:who.value.trim(),by:A.myId()}})})})).then(function(){touched=null;A.flash('บันทึกแล้ว · รอตรวจซ้ำ');A.go(to(ids))},function(){})}
    var a=btn('บันทึก · ตรวจซ้ำทีหลัง','',function(){save(a,function(){return '#/tasks/re'})}),b=btn('บันทึก · ตรวจซ้ำตอนนี้','pri',function(){save(b,function(l){return '#/tasks/recheck/'+id+'/'+(on[iid]?iid:l[0])})});p.foot(a,b);
  };
  /* J4-2: look again, with a photo after the fix; then sign (J4-2s) */
  var RS={};   /* rechecks being filled in: check → {after, res, ms, why, note, ins} */
  function rxs(x){var r=(x.doc.data.sign||{}).rx||{};return Object.keys(r).filter(function(k){return r[k].item===x.it.id}).sort(function(a,b){return r[a].at<r[b].at?-1:1}).map(function(k){return r[k]})}
  function lastRx(x){return rxs(x).pop()||null}
  PAGES['tasks/recheck']=function(id,iid){
    var x=find(id,iid);if(!x||!x.st.open||x.st.k==='carried')return nope(x,'ตรวจซ้ำ');
    if(!mayCheck(x)){page({title:'ตรวจซ้ำ',sub:name(x),back:['กลับ',href(x)]}).add(el('p',{class:'qa-empty'},U.role()==='qc'?'คุณเป็นผู้แก้จุดนี้ จึงปิดงานเองไม่ได้':'ผู้ตรวจเป็นผู้ตรวจซ้ำและลงนาม'));return}
    var it=x.it,re=x.st.k==='re',k=key(x),S=RS[k]=RS[k]||{after:[],t0:new Date().toISOString()},same=M.items.filter(function(y){return y.doc.id===id&&(y===x||(y.st.open&&y.st.k==='re'))}),mv=el('input',{type:'text',placeholder:'ค่าที่วัดได้',value:S.ms||''}),
      p=page({title:'ตรวจซ้ำ: '+(code(x)||A.itemTitle(it)),sub:dot(A.itemTitle(it),same.length>1?'จุดที่ '+(same.indexOf(x)+1)+' จาก '+same.length:''),back:[code(x)||'กลับ',href(x)],edit:1}),af=el('div',{class:'u2-in'}),more=el('div',{class:'u2-in'}),rsn=el('div',{class:'u2-in'}),next=btn('','pri',go);
    var had=(it.after||[]).filter(function(a){return re||it.rres!=='bad'});
    p.add(re?el('div',{class:'u2-warn'},fixedBy(x)):el('div',{class:'u2-warn'},'ยังไม่มีใครแจ้งว่าแก้แล้ว · ตรวจแล้วปิดได้ แต่ต้องเขียนเหตุผล'));
    rxs(x).forEach(function(v,i){if(v.res!=='ok')p.add(el('div',{class:'u2-card'},el('b',null,'ตรวจซ้ำครั้งที่ '+(i+1)),mu(dot(clock(v.t0||v.at),v.ms&&'วัด '+v.ms,it.ms&&spec(it.ms),RES[v.res],v.note))))});
    p.add(el('div',{class:'u2-card'},el('b',null,'ก่อนแก้'),found(it)?mu(found(it)):null,pics(it.before,'รูปก่อนแก้')||mu('ไม่มีรูป')),el('div',{class:'u2-card'},el('b',null,'หลังแก้'),af,more));
    function mver(){return QCU.measVerdict(it.ms&&Object.assign({},it.ms,{v:S.ms||''}))}
    function off(){var v=mver();return !!S.res&&!!v&&(v==='ok')!==(S.res==='ok')}
    typed(mv,function(v){var was=mver();S.ms=v;S.res=QCU.measRes(S.res,was,mver());more.querySelectorAll('[data-v]').forEach(function(b){if(b.parentNode===more.res)b.setAttribute('aria-checked',String(b.getAttribute('data-v')===S.res))});reason(true)});
    function draw(){
      af.textContent='';add(af,pics(had.concat(S.after),'รูปหลังแก้'),camera('+ รูปหลังแก้','dash',function(l){S.after=S.after.concat(l.map(function(q){return q.a}));draw()}));more.textContent='';
      var ok=had.length+S.after.length>0;if(!ok){S.res='';more.appendChild(mu('ต้องมีรูปหลังแก้ก่อน จึงเลือกผลได้'))}
      else{var c=choice('ผลตรวจซ้ำ',[['ok','ผ่าน'],['fix','ต้องแก้'],['bad','ไม่ผ่าน']],S.res,function(v){S.res=v;S.why='';reason(true)});c.classList.add('u2-r3');more.res=c;
        add(more,field('ค่าที่วัดได้'+(it.ms&&it.ms.u?' '+it.ms.u:''),mv),it.ms&&spec(it.ms)?mu(spec(it.ms)):null,c,mu('ต้องแก้ = แก้แล้วตรวจซ้ำ · ไม่ผ่าน = รื้อทำใหม่'));
        more.appendChild(rsn)}
      reason(ok)}
    /* the reason box below the result; the value and the result stay where they are while someone types */
    function reason(ok){
      rsn.textContent='';if(ok){
        if(off())rsn.appendChild(el('div',{class:'u2-warn'},'ผลไม่ตรงกับค่าที่วัด · เขียนเหตุผลในรายละเอียด'));
        if(S.res&&(S.res!=='ok'||!re||off())){var nt=el('textarea',{rows:'2'}),bad=S.res!=='ok';nt.value=S.note||'';typed(nt,function(v){S.note=v});
          if(bad&&!S.why)S.why='แก้ยังไม่ครบตามแบบ';
          add(rsn,el('b',null,bad||re?'เหตุผล':'เหตุผลที่ปิดโดยยังไม่มีใครแจ้งแก้'),bad?choice('เหตุผล',['แก้ยังไม่ครบตามแบบ','ยังไม่ได้แก้','แก้แล้วเกิดปัญหาใหม่','อื่น ๆ'].map(function(v){return [v,v]}),S.why,function(v){S.why=v}):null,field('รายละเอียด',nt),
            bad&&it.due?mu('ครบกำหนดคงเดิม '+longD(it.due)+(schema()>=32?' · ขอเลื่อนได้หลังลงนาม (PM อนุมัติ)':'')):null)}}
      next.disabled=!ok||!S.res;next.textContent=!ok?'ถ่ายรูปหลังแก้ก่อน':!S.res?'เลือกผลก่อน':'บันทึกผลจุดนี้ · ถัดไป: ลงนาม'}
    function go(){if((off()||(S.res==='ok'?!re:S.why==='อื่น ๆ'))&&!(S.note||'').trim()){A.flash('เขียนเหตุผลก่อน');var t=more.querySelector('textarea');if(t)t.focus();return}
      touched=null;S.ins=null;S.re=re;A.go('#/tasks/resign/'+k)}
    draw();p.foot(next);
  };
  PAGES['tasks/resign']=function(id,iid,step){
    var x=find(id,iid),k=id+'/'+iid,S=RS[k];if(x&&x.st.open&&!(S&&S.res)){A.go('#/tasks/recheck/'+k);return}if(!x||!x.st.open||!mayCheck(x))return nope(x,'ลงนามผลตรวจซ้ำ');
    var g=me(),mine=A.isMine(x.doc),bad=S.res!=='ok',o={rx:1,ch:x.ch,base:'#/tasks/resign/'+k,no:'ตรวจซ้ำ '+(code(x)||name(x)),S:S,g:g,cert:'ข้าพเจ้ารับรองว่า ข้าพเจ้าตรวจซ้ำจุดนี้ด้วยตนเองเมื่อ '+dl(S.t0,1)+' ตามเวลาตรวจที่บันทึกในจุด ค่าที่วัดและผลที่บันทึกตรงกับสภาพหน้างานขณะตรวจ'};
    if(signSteps(o,step))return;licence();
    var p=page({title:'ลงนามผลตรวจซ้ำ: '+(code(x)||name(x)),sub:A.itemTitle(x.it),back:['กลับ','#/tasks/recheck/'+k]}),nt=dot(S.ms&&'วัดได้ '+S.ms,bad&&S.why,S.note);
    p.add(el('div',{class:'u2-card'},el('div',null,pill([bad?S.res==='bad'?'red':'ora':'grn',RES[S.res]])),el('b',null,(code(x)||name(x))+(bad?' '+RES[S.res]:' ผ่านหลังแก้')+' · '+clock(S.t0)),nt?mu(nt):null));signCards(p,o);
    if(!mine&&schema()<32)p.add(el('div',{class:'u2-warn'},'รายงานนี้เป็นของ '+A.W.nameOf(x.doc.owner)+' · ตอนนี้เก็บผลและรูปได้ แต่ยังเก็บลายเซ็นไม่ได้'));
    p.add(el('div',{class:'u2-warn'},el('b',null,'ลงนามแล้วแก้ไม่ได้'),' ถ้าต้องแก้ ต้องออกฉบับแก้ไข'));
    if(expired(g)){p.foot(link('กลับหน้าวันนี้','#/today','pri'));return}
    if(!S.ins){p.foot(link('ถัดไป: เซ็นชื่อผู้ตรวจ',o.base+'/me','pri'));return}
    var ok=btn(bad?'ลงนาม · ถัดไป: แจ้งผู้รับเหมาอีกครั้ง':'ลงนามผลตรวจซ้ำ','pri',function(){
      var at=new Date().toISOString(),sk=iid+'@'+at,v={item:iid,res:S.res,ms:S.ms||'',note:dot(bad&&S.why,S.note),early:S.re?undefined:true,fx:((x.doc.data.ntf||{})[iid]||{}).fx,t0:S.t0,at:at,cert:S.ins.cert,ins:Object.assign({},g,{img:S.ins.img})},r=bad?'bad':'ok',srv=schema()>=35;
      if(srv&&!bad&&!nt)nt=v.fx?fixedBy(x):'';   /* 035: the server asks for a reason when nobody reported the fix in the app */
      busy(ok,mine?frm().patchDoc(id,function(s){var t=s.items.filter(function(i){return i.id===iid})[0];if(!t)throw new Error('ไม่พบจุดนี้');
          if(!srv){t.after=(t.after||[]).concat(S.after.map(function(a){return {a:a}}));t.rres=r;t.rdate=A.today();t.rnote=nt;t.st=bad?'rejected':'approved'}s.sign.rx=Object.assign({},s.sign.rx);s.sign.rx[sk]=v;
          if(s.ntf&&s.ntf[iid]){s.ntf=Object.assign({},s.ntf);s.ntf[iid]=Object.assign({},s.ntf[iid],{again:bad||undefined});delete s.ntf[iid].fx}}).then(function(){if(srv)return window.__qcOnline.recheck(id,iid,r,nt,S.after)})
        :(schema()>=32?A.W.recheckSign(id,iid,sk,v):Promise.resolve()).then(function(){return window.__qcOnline.recheck(id,iid,r,nt,S.after)})).then(function(){delete RS[k];A.flash('ลงนามแล้ว');A.go('#/tasks/result/'+k)},function(){})});
    p.foot(ok);
  };
  /* J4-3: what this result changes: what is left, and which work may go on */
  PAGES['tasks/result']=function(id,iid){
    var x=find(id,iid);if(!x)return nope(x,'ผลตรวจซ้ำ');
    var all=M.items.filter(function(y){return y.ch===x.ch&&(y.doc.id===id||y.st.open)&&(y.it.res==='fix'||y.it.res==='bad')&&y.st.k!=='carried'}),left=all.filter(function(y){return y.st.open}),n=all.length-left.length,bad=x.st.open,sg=lastRx(x),
      p=page({title:(left.length?'ผ่าน ':'ผ่านครบ ')+n+'/'+all.length+' จุด',sub:dot((x.doc.data.meta||{}).work||x.zone),back:['วันนี้','#/today']}),st=el('div',{class:'u2-in'});
    p.add(st,rows(all.map(function(y){return [code(y)||A.itemTitle(y.it),!y.st.open?'ผ่าน'+(y.it.rdate?' · '+A.fmtDate(y.it.rdate):''):y.st.k==='again'||(y===x&&bad)?'ต้องแก้อีก · '+(y.it.rnote||''):y.st.k==='re'?'ยังไม่ตรวจซ้ำ':'รอแก้']})));
    if(sg){p.add(ackRow({d:x.doc,r:sg}));if(A.isMine(x.doc)&&!sg.ack)takeAcks(1)}
    if(sg&&sg.early&&sg.note)p.add(mu('เหตุผลที่ปิดก่อนมีคนแจ้งแก้: '+sg.note));
    plan().then(function(D){if(!st.isConnected)return;var ts=(D&&D.ts||[]).filter(function(t){return t.hold_channel_id===x.ch&&(+t.pct||0)<100}),h=ts.filter(function(t){return A.heldBy(t)}),fr=ts.filter(function(t){return !A.heldBy(t)});
      if(left.length||h.length)st.appendChild(el('div',{class:'u2-card'},el('div',null,pill(['red',h[0]&&/^เท/.test(h[0].name)?'ยังห้ามเท':'ยังห้ามทำต่อ'])),el('b',null,h.length?h.map(function(t){return t.name}).join(', '):'ยังมีจุดค้างในงานย่อยนี้'),mu(left.length?'เหลือ '+some(left,function(y){return code(y)||name(y)}):A.heldBy(h[0]).label+' · '+A.heldBy(h[0]).why)));
      if(!left.length&&fr.length)st.appendChild(el('div',{class:'u2-card'},el('div',null,pill(['grn',/^เท/.test(fr[0].name)?'อนุญาตให้เทได้':'อนุญาตให้ทำต่อ'])),el('b',null,fr.map(function(t){return t.name}).join(', ')),mu(D.S.R[fr[0].id]?'ทำได้ตามแผน '+A.fmtDate(D.S.R[fr[0].id].es):''),sg&&sg.ins&&!bad?mu(dot('ผู้อนุญาต: '+sg.ins.name,sg.ins.lic,clock(sg.at),'เวลาเครื่อง')):null))});
    var f=firm(x.it.ct),nx=left.filter(function(y){return y!==x&&y.st.k==='re'&&mayCheck(y)})[0],bs=el('div',{class:'u2-bs'});
    add(bs,f?link('ส่งผลให้ผู้รับเหมาทาง LINE','#/tasks/line/'+key(x)+'/result'):null,bad&&x.it.due&&schema()>=32?link('ขอเลื่อนวัน','#/tasks/extend/'+key(x)):null,nx||bad?link('กลับหน้าวันนี้','#/today'):link('ประวัติงาน','#/c/'+encodeURIComponent(x.ch)));
    p.foot(bs,bad&&f?link('ถัดไป: แจ้งผู้รับเหมาอีกครั้ง','#/tasks/notice/'+id+'/'+x.it.ct,'pri'):nx?link('ตรวจซ้ำจุดถัดไป: '+(code(nx)||name(nx)),'#/tasks/recheck/'+key(nx),'pri'):link('กลับหน้าวันนี้','#/today','pri'));
  };
  /* one message about one check, sent by hand in LINE: J3-3-NUDGE, J4-3L, J10-5L */
  PAGES['tasks/line']=function(id,iid,what){
    var x=find(id,iid);if(!x)return nope(x,'ส่งทาง LINE');
    var it=x.it,f=firm(it.ct)||{name:'ผู้รับเหมา'},j=dot(name(x),x.zone),sg=lastRx(x),L={
      nudge:['ส่งข้อความทวงแล้วใช่ไหม',(f.contact||f.name)+' '+j+' เลยกำหนด '+longD(it.due||A.today())+' แล้ว รบกวนแจ้งวันแก้เสร็จ',href(x),'ทวง'],
      result:['ส่งผลตรวจซ้ำทาง LINE แล้วใช่ไหม','ผลตรวจซ้ำ '+j+(sg?' · '+dl(sg.at,1)+' '+A.fmtTime(sg.at):'')+'\n'+(x.st.open?RES[sg&&sg.res==='bad'?'bad':'fix']+(it.rnote?' ('+it.rnote+')':'')+(it.due?' · ครบกำหนด '+longD(it.due):''):'ผ่าน'+(sg&&sg.ms?' (วัด '+sg.ms+')':'')),'#/tasks/result/'+id+'/'+iid,'ผลตรวจซ้ำ'],
      due:['ส่งวันครบกำหนดใหม่ทาง LINE แล้วใช่ไหม','เลื่อนวันครบกำหนด '+j+' เป็น '+longD(it.due||A.today())+' (PM อนุมัติแล้ว) · งานยังห้ามทำต่อจนกว่าตรวจซ้ำผ่าน',href(x),'วันครบกำหนดใหม่']}[what]||null;if(!L)return nope(x,'ส่งทาง LINE');
    var p=page({title:L[0],sub:dot(name(x),fname(f)),back:['กลับ',L[2]]});p.add(el('p',{class:'u2-ok inf'},'เปิด LINE ส่งข้อความนี้ แล้วกลับมากดยืนยัน'),lineCard(L[1]));
    if(schema()<32){p.foot(link('กลับ',L[2],'pri'));return}
    p.add(mu('กด “ส่งแล้ว” แอปบันทึกเวลาส่งไว้ในประวัติงาน'));
    var ok=btn('ส่งแล้ว · บันทึก','pri',function(){busy(ok,A.W.itemNote(id,iid,'notified','',L[3]+' → '+(f.contact||f.name)+' ทาง LINE')).then(function(){A.flash('บันทึกในประวัติงานแล้ว');A.go(what==='nudge'?L[2]:'#/today')},function(){})});p.foot(link('ยังไม่ได้ส่ง',L[2]),ok);
  };
  /* J10-5: ask for more days (inspector), answer (PM). The due date itself moves only when the PM approves */
  PAGES['tasks/extend']=function(id,iid,step){
    var x=find(id,iid),pm=U.role()==='pm';if(!x||!x.st.open||!x.it.due||schema()<32)return nope(x,'ขอเลื่อนวันครบกำหนด');
    var it=x.it,back=['กลับ',href(x)],T={title:(pm?step==='no'?'ไม่อนุมัติการเลื่อนวัน: ':'อนุมัติเลื่อนวันครบกำหนด: ':'ขอเลื่อนวันครบกำหนด: ')+(code(x)||''),sub:dot(name(x),zoneTx(x)),back:step?['กลับ','#/tasks/extend/'+key(x)]:back,edit:1},p=page(T);
    function plusOf(n){var d=new Date(it.due+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
    function short(iso){return dl(iso+'T12:00:00+07:00')}
    exts().then(function(m){var e=m[id+'.'+iid];if(!p.pad.isConnected)return;
      if(pm&&!e){p.add(mu('ไม่มีคำขอเลื่อนวันที่รออนุมัติ'));p.foot(link('กลับหน้าวันนี้','#/today','pri'));return}
      if(!pm&&e){p.head.querySelector('h2').textContent='ส่งคำขอแล้ว · รอ PM อนุมัติ';p.add(el('div',{class:'u2-card'},el('b',null,'ขอเลื่อนเป็น: '+longD(e.to_value)),mu(dot('ขอโดย '+A.W.nameOf(e.actor),A.fmtDate(dayOf(e.created_at))+' '+A.fmtTime(e.created_at),e.note)),mu('ระหว่างรอ ครบกำหนดยังเป็น '+longD(it.due))),mu(e.actor!==A.myId()?'ส่งคำขอนี้แล้ว คุณไม่ต้องส่งซ้ำ':'เมื่อ PM ตอบ แอปจะแจ้งคุณ'+(fm()?'':' แล้วค่อยบอกผู้รับเหมา')));p.foot(link('กลับไปที่จุด '+(code(x)||''),href(x),'pri'));return}
      if(step==='no')return reject(e);
      var late=over(x),n=late?[2,3]:[1,2],v=e?e.to_value:plusOf(n[0]),why=fm()?'รอวัสดุ':'ผู้รับเหมาขอเลื่อน',nt=el('input',{type:'text'}),d=el('input',{type:'date',value:v,min:plusOf(1)}),eff=el('div',{class:'u2-warn'});
      p.add(pm?el('p',{class:'u2-ok inf'},el('b',null,'คำขอจาก'+A.W.nameOf(e.actor)),' · '+dot(A.fmtDate(dayOf(e.created_at))+' '+A.fmtTime(e.created_at),'ขอเลื่อนเป็น '+longD(e.to_value),e.note)):el('p',{class:'u2-ok inf'},'PM เป็นผู้อนุมัติ · ครบกำหนดยังเป็น '+longD(it.due)+' จนกว่าจะอนุมัติ'),
        rows([['เดิม',lateTx(x)],['ผล',dot(result(x),SEV[it.sev])]]),el('b',null,'วันครบกำหนดใหม่'),mu('นับจากวันครบกำหนดเดิม '+A.fmtDate(it.due)));
      var opts=n.map(function(k){return [plusOf(k),'+'+k+' วัน ('+short(plusOf(k))+')']}).concat([['x','เลือกวันอื่น']]),ch=choice('วันครบกำหนดใหม่',opts,opts.some(function(o){return o[0]===v})?v:'x',function(k){if(k!=='x'){d.value=v=k;show()}else d.focus()});
      d.addEventListener('change',function(){v=d.value;ch.querySelectorAll('button').forEach(function(b){b.setAttribute('aria-checked',String(b.getAttribute('data-v')===v))});show()});
      p.add(ch,field('วันที่ (เลือกเองได้)',d));if(!pm)p.add(el('b',null,'เหตุผล'),choice('เหตุผล',['ผู้รับเหมาขอเลื่อน','รอวัสดุ','ฝนตก','อื่น ๆ'].slice(fm()?1:0).map(function(k){return [k,k]}),why,function(k){why=k}),field('รายละเอียด',nt));
      p.add(eff,el('div',{class:'u2-warn'},'ถึงเลื่อนวันแล้ว งานยังห้ามทำต่อเหมือนเดิม จนกว่าตรวจซ้ำผ่าน'));
      var steps=[];plan().then(function(D){steps=(D&&D.ts||[]).filter(function(t){return t.hold_channel_id===x.ch&&(+t.pct||0)<100&&D.S.R[t.id]}).map(function(t){return [t.name,D.S.R[t.id].es]});show()});
      function show(){var l=steps.filter(function(t){return v>=t[1]});eff.hidden=!l.length;eff.textContent='ผลต่อแผน: '+l.map(function(t){return t[0]+' ตามแผนเริ่ม '+A.fmtDate(t[1])}).join(', ')+' · ครบกำหนดใหม่ '+A.fmtDate(v)+' ชนกับแผน'}show();
      var ok=btn(pm?'อนุมัติและบันทึกวันใหม่':'ส่งคำขอถึง PM','pri',function(){
        if(!v||v<=it.due){A.flash('วันใหม่ต้องหลังวันเดิม');return}if(!pm&&why==='อื่น ๆ'&&!nt.value.trim()){A.flash('ใส่เหตุผลก่อน');nt.focus();return}
        busy(ok,A.W.itemNote(id,iid,pm?'extend_ok':'extend_req',v,pm?'':dot(why,nt.value.trim()))).then(function(r){if(r==='closed'||r==='gone')throw new Error('จุดนี้ปิดไปแล้ว');EX.at=0;touched=null;
          if(pm){it.due=v;window.__qcOnline.sync();done(v)}else A.render()}).catch(function(e){if(e&&e.message)A.flash(e.message)})});
      p.foot(pm?link('ไม่อนุมัติ (ใส่เหตุผล)','#/tasks/extend/'+key(x)+'/no'):null,ok)});
    function done(v){A.mainEl.textContent='';var q=page({title:'เลื่อนวันแล้ว',sub:T.sub,back:['วันนี้','#/today'],edit:1});touched=q.pad;q.add(el('div',{class:'u2-card'},el('b',null,'ครบกำหนดใหม่: '+longD(v)),mu('PM อนุมัติแล้ว · ยังไม่ได้แจ้งผู้รับเหมา')));
      q.foot(link('กลับหน้าวันนี้','#/today'),it.ct?link('แจ้งวันใหม่ให้ผู้รับเหมาทาง LINE','#/tasks/line/'+key(x)+'/due','pri'):null)}
    function reject(e){
      var why=it.sev==='critical'?'เป็นงานวิกฤต ต้องแก้ตามเดิม':'กระทบแผน ต้องแก้ตามเดิม',nt=el('textarea',{rows:'2'});p.add(rows([['ขอเลื่อนเป็น',longD(e.to_value)],['ครบกำหนด','คงเดิม '+lateTx(x)]]),el('b',null,'เหตุผลที่ไม่อนุมัติ'),mu('ผู้ขอจะเห็นเหตุผลนี้ในแจ้งเตือนและประวัติงาน'),choice('เหตุผลที่ไม่อนุมัติ',[why,'ให้เลื่อนได้น้อยกว่าที่ขอ','อื่น ๆ'].map(function(k){return [k,k]}),why,function(k){why=k}),field('รายละเอียด',nt),el('div',{class:'u2-warn'},'งานยังห้ามทำต่อจนกว่าตรวจซ้ำผ่าน'));
      var ok=btn('บันทึก ไม่อนุมัติ · แจ้ง'+A.W.nameOf(e.actor),'pri',function(){if(why==='อื่น ๆ'&&!nt.value.trim()){A.flash('ใส่เหตุผลก่อน');nt.focus();return}
        busy(ok,A.W.itemNote(id,iid,'extend_no','',dot(why,nt.value.trim()))).then(function(){EX.at=0;A.mainEl.textContent='';var q=page({title:'ไม่อนุมัติแล้ว',sub:T.sub,back:['วันนี้','#/today'],edit:1});touched=q.pad;q.add(el('div',{class:'u2-card'},el('b',null,'ครบกำหนดคงเดิม '+lateTx(x)),mu('เหตุผล: '+dot(why,nt.value.trim()))),el('p',{class:'u2-ok inf'},'แจ้ง'+A.W.nameOf(e.actor)+'แล้ว · งานยังห้ามทำต่อจนกว่าตรวจซ้ำผ่าน'));
          q.foot(link('กลับหน้าวันนี้','#/today'),link('ไปประวัติงาน','#/c/'+encodeURIComponent(x.ch),'pri'))},function(){})});p.foot(ok)}
  };

  /* ---------- J7-1: a sub-item in one line ---------- */
  function reqs(ch){return (A.ONLINE&&window.__qcOnline&&window.__qcOnline.requests&&window.__qcOnline.requests()||[]).filter(function(q){return (q.status==='requested'||q.status==='accepted')&&(A.chByZoneName(q.loc)||{}).id===ch}).sort(function(a,b){return String(a.scheduled_at)<String(b.scheduled_at)?-1:1})}
  function zoneSum(c){
    var D=PL.p===M.project?PL.D:null,xs=A.itemsIn(c.id).filter(function(x){return x.st.open}),re=xs.filter(function(x){return x.st.k==='re'}).length,bad=xs.filter(function(x){return x.st.k!=='re'&&x.it.res==='bad'}).length,fix=xs.length-re-bad,
      tell=xs.filter(function(x){return x.st.k!=='re'&&!sent(x)&&x.it.ct}),q=reqs(c.id).filter(function(q){return dayOf(q.scheduled_at)>=A.today()})[0],
      T=D?D.ts.filter(function(t){var r=D.S.R[t.id];return r&&!r.sum&&(t.channel_id===c.id||t.hold_channel_id===c.id)}):[],h=xs.length?T.filter(function(t){return t.hold_channel_id===c.id&&(+t.pct||0)<100})[0]:null,no=h&&/^เท/.test(h.name)?'ยังห้ามเท':'ยังห้ามทำต่อ',
      o={open:xs.length,re:re,bad:bad,fix:fix,tell:tell,q:q,step:h,no:h||c.hold==='H'?no:'',es:h&&D.S.R[h.id]?D.S.R[h.id].es:'',late:xs.some(function(x){return x.st.late})},w=q?'นัด'+when(q.scheduled_at):'';
    if(xs.length){
      o.st=o.late?['red2','เลยกำหนด']:o.no?['red',o.no]:tell.length?['ora','ยังไม่แจ้งผู้รับเหมา']:fix+bad?['ora','รอแก้']:['pur','รอตรวจซ้ำ'];
      o.sub=dot(fix?'ต้องแก้ '+fix:'',bad?'ไม่ผ่าน '+bad:'',re?'รอตรวจซ้ำ '+re:'',tell.length&&!o.late&&!o.no?(firm(tell[0].it.ct)||{}).name:'',w||(h&&o.es?h.name+' ตามแผน '+A.fmtDate(o.es):''));return o}
    var done=(M.byChannel[c.id]||[]).some(function(d){return !d.data.deletedAt&&signed(d.data)}),p=T.length?Math.round(A.actualPct(T,D.S,A.planMode())):0,s=T.map(function(t){return D.S.R[t.id].es}).sort()[0];
    if(done){o.st=['grn','อนุญาตให้ทำต่อ'];o.sub=dot('ผ่านครบ',w,T.length&&p<100?'ทำแล้ว '+p+'%':'')}
    else if(T.length){o.st=p>=100?['gry','ปิดแล้ว']:p?['blu','กำลังทำ']:['gry','ยังไม่เริ่ม'];o.sub=dot(p&&p<100?p+'%':'',p?'':(s>A.today()?'เริ่ม ':'ตามแผนเริ่ม ')+A.fmtDate(s),w)}
    else o.sub=w;
    return o}

  /* ---------- J15-1: a sub-item: what comes next, and everything that happened ---------- */
  var KIND={told:'แจ้งผู้รับเหมา',said:'แจ้งผู้รับเหมา',fixed:'แจ้งแก้แล้ว',call:'ผู้รับเหมาแจ้ง',clash:'ตรวจซ้ำชนกัน',extend_req:'ขอเลื่อนวัน',extend_ok:'อนุมัติเลื่อนวัน',extend_no:'ไม่อนุมัติเลื่อนวัน',due:'เปลี่ยนวันครบกำหนด',assign:'มอบหมายผู้แก้',edited:'แก้รายงาน',late:'เลยกำหนด',tell:'จุดต้องแก้',msg:'คุยเรื่องงานนี้'};
  function codes(l){return some(l,function(x){return code(x)||name(x)}).replace(/ · /g,', ')}
  function go2(t,h){return typeof h==='function'?on(el('button',{type:'button',class:'u2-go'},t+' ›'),h):el('a',{class:'u2-go',href:h},t+' ›')}
  function evCard(r,c){
    var xs=r.xs,x=xs[0],t=KIND[r.k],tx='',L=[],by=r.sys?'ระบบ':r.who||(r.by===A.myId()?'คุณ':A.W.nameOf(r.by)),at=A.fmtTime(r.t),q=r.req,op=xs.filter(function(x){return x.st.open});
    if(r.k==='rep'){var m=r.doc.data.meta||{},s=r.s,no=s.its.filter(function(i){return i.res==='fix'||i.res==='bad'}),left=M.items.filter(function(y){return y.doc.id===r.doc.id&&y.ch===c.id&&y.st.open}),any=s.ok+no.length;
      t=!any?'เริ่มตรวจ':no.length?'ผลตรวจ':'ผลตรวจ ผ่าน';if(r.at)at='ลงนาม '+at;
      tx=dot(m.work||m.reqTitle,m.docno,s.ok?'ผ่าน '+s.ok:'',s.fix?'ต้องแก้ '+s.fix:'',s.bad?'ไม่ผ่าน '+s.bad:'')+(no.length?' ('+some(no,function(i){return A.locRest(i.loc,c.name)||A.itemTitle(i)}).replace(/ · /g,', ')+')':'')+(!any?'':!r.signed?' · ยังไม่ลงนาม':left.length?c.hold==='H'?' · ยังห้ามทำต่อ':'':' · อนุญาตให้ทำต่อ');
      L.push(go2('ดูรายงาน',function(){A.seeDoc(r.doc.id)}));left.slice(0,3).forEach(function(y){L.push(go2('เปิดจุด '+(code(y)||name(y)),href(y)))})}
    else if(q){var o=q.status==='requested'||q.status==='accepted',d=dayOf(q.scheduled_at),miss=o&&d<A.today(),nx=o&&r.t>new Date().toISOString();
      t='นัดตรวจ'+(nx?' (ถัดไป)':'');if(d!==A.today()&&nx)at=when(q.scheduled_at);
      tx=dot(q.title+(q.hold?' (หยุดรอตรวจ)':c.hold==='W'?' (ตรวจร่วม)':''),{passed:'ตรวจผ่านแล้ว',failed:'ตรวจแล้ว · รอแก้',done:'ตรวจแล้ว',cancelled:'ยกเลิกนัดแล้ว'}[q.status]||(miss?'เลยนัด':q.status==='requested'?'รอผู้ตรวจรับ':d===A.today()?'นัดไว้วันนี้':''),miss&&q.result_note);
      if(o)L.push(miss&&(q.inspector_id===A.myId()||q.requested_by===A.myId()||U.role()==='pm')?go2('นัดใหม่','#/tasks/move/'+q.id):go2('ดูนัด','#/tasks/req/'+q.id))}
    else if(r.k==='told')tx=dot('ใบแจ้งแก้ เลขที่ '+r.n+' ถึง '+((firm(r.ct)||{}).name||'ผู้รับเหมา'),xs.length+' จุด ('+codes(xs)+')',x&&x.it.due&&xs.every(function(y){return y.it.due===x.it.due})?'ครบกำหนด '+A.fmtDate(x.it.due):'');
    else if(r.k==='re'){t=r.c==='grn'?'ผลตรวจซ้ำ ผ่าน':'ผลตรวจซ้ำ';tx=dot(name(x),r.c==='grn'?'':RES[r.res]||'ต้องแก้',r.nt,r.signed?'ลงนามแล้ว':'')}
    else if(r.k==='call'||r.k==='fixed'){tx=dot(codes(xs)+' แก้แล้ว',r.how,r.nt);if(op.length&&op[0].st.k==='re')L.push(mayCheck(op[0])?go2('ตรวจซ้ำ','#/tasks/recheck/'+key(op[0])):go2('ดูจุดนี้',href(op[0])))}
    else if(r.k==='late'){tx=codes(xs)+' เลยกำหนด '+A.fmtDate(r.to);L.push(go2('ดู '+(code(x)||name(x)),href(x)))}
    else if(r.k==='tell')tx=dot('ยังไม่แจ้งผู้รับเหมา '+((firm(r.ct)||{}).name||''),codes(xs));
    else if(r.k==='due')tx=codes(xs)+' '+dot(r.from?'จาก '+A.fmtDate(r.from)+' เป็น '+A.fmtDate(r.to):r.to?'เป็น '+A.fmtDate(r.to):'ไม่กำหนดวัน');
    else if(r.k==='assign')tx=codes(xs)+' ให้ '+A.W.nameOf(r.to);
    else if(r.k==='msg'){tx=(code(x)||name(x))+': “'+(r.msg.body||'ส่งรูป')+'”';L.push(go2('เปิดบทสนทนา',href(x)+'/chat'))}
    else tx=dot(codes(xs),r.to?(r.k==='extend_ok'?'ครบกำหนดใหม่ ':'ขอเป็น ')+A.fmtDate(r.to):'',r.nt);
    return el('div',{class:'u2-ev'+(nx?' nx':''),'data-k':r.k},el('div',null,el('b',{class:r.c||''},t),el('span',null,dot(by,at))),el('p',null,tx),r.seen?el('p',{class:'u2-mu'},'โฟร์แมนรับทราบ: '+r.seen):null,L.reduce(function(b,n){b.appendChild(n);return b},el('div',{class:'u2-gos'})))}
  function dayTx(t){var d=dayOf(t);return (d===A.today()?'วันนี้ · ':'')+longD(d||A.today())}
  /* messages and cards, a line per day; the oldest behind a button */
  var ALLOF='';   /* the page whose older rows are shown */
  function feed(box,l,draw){
    var h=location.hash,n=ALLOF===h?0:l.length-30,last='';box.textContent='';
    if(n>0){box.appendChild(btn('ดูก่อนหน้านี้ ('+n+')','',function(){ALLOF=h;feed(box,l,draw)}))}
    l.slice(Math.max(n,0)).forEach(function(r){var d=dayTx(r.t);if(d!==last)box.appendChild(el('div',{class:'u2-day'},last=d));box.appendChild(draw(r))})}
  /* read again when the server says something new, drawn again only when it changed */
  function live(box,read,draw,none){
    var k0='';function load(){return read().then(function(l){if(!box.isConnected)return;var k=l.map(function(r){return [r.k,r.t,r.c,(r.xs||[]).length,r.msg&&[r.msg.id,r.msg.pending,r.msg.failed],r.seen].join()}).join('|');if(k===k0&&k0)return;
      var sc=box.closest('.qa-scroll'),end=k0&&sc&&sc.scrollHeight-sc.scrollTop-sc.clientHeight<120;k0=k||' ';feed(box,l,draw);if(!l.length)box.appendChild(mu(none));if(end)sc.scrollTop=sc.scrollHeight},function(){})}
    load();A.liveFeed=load}
  function talk(p,ch,o,label){if(!A.canPost(ch))return;var ft=A.mainEl.querySelector('.u2-ft');ft.hidden=false;
    ft.appendChild(el('div',{class:'u2-talk'},el('span',{class:'u2-mu'},label),A.composer(Object.assign({channel:ch.id,label:label,placeholder:'พิมพ์ข้อความ…'},o))))}
  function top(n){var t=A.wide()?A.mainEl.querySelector('.qa-hd'):U.top();if(n)t.appendChild(n)}
  function zonePage(c){
    var z=zoneSum(c),pm=U.role()==='pm',p=page({title:c.name,sub:dot('งานย่อย',U.projectName()),back:['โครงการ','#/']}),nx=el('p',{class:'u2-nx'}),box=el('div',{class:'u2-tl'});
    if(A.M.unread[c.id]){A.W.markRead(c.id);A.M.unread[c.id]=0}
    if(can('ch_manage')&&!c.virtual)top(el('a',{class:'u2-tb',href:'#/cs/'+encodeURIComponent(c.id)},'ตั้งค่า'));
    var pl=el('div',{class:'u2-pls'}),f=z.tell[0]&&firm(z.tell[0].it.ct);
    function card(){z=zoneSum(c);pl.textContent='';(z.open?[z.no?['red',z.no]:null,z.late?['red2','เลยกำหนด']:null,z.fix?['ora','ต้องแก้ '+z.fix]:null,z.bad?['red','ไม่ผ่าน '+z.bad]:null,z.re?['pur','รอตรวจซ้ำ '+z.re]:null,z.tell.length?['ora','ยังไม่แจ้งผู้รับเหมา']:null]:[z.st]).forEach(function(s){if(s)pl.appendChild(pill(s))});
      var t=z.q&&dayOf(z.q.scheduled_at)===A.today()?'ตรวจ'+z.q.title+' '+when(z.q.scheduled_at):f?'แจ้ง '+dot(f.name,f.contact):z.step?z.step.name+' (หยุดรอตรวจ)'+(z.es?' ตามแผน '+A.fmtDate(z.es):'')+' · '+z.no:z.q?'ตรวจ'+z.q.title+' '+when(z.q.scheduled_at):'';
      nx.textContent=t?'ถัดไป: '+t:z.open?'':z.sub||(A.itemsIn(c.id).some(function(x){return x.it.res})?'ตรวจแล้ว · ไม่มีจุดค้าง · รายงานยังไม่ลงนาม':'ยังไม่มีการตรวจ')}
    card();plan().then(function(){if(nx.isConnected)card()});
    p.add(el('div',{class:'u2-card'},pl,nx),line('#/c/'+encodeURIComponent(c.id)+'/all','ขั้นตอนตรวจและรายงาน',null,(M.byChannel[c.id]||[]).length+' รายงาน'),el('h3',{class:'u2-h'},'ประวัติงาน'),box);
    var re=A.itemsIn(c.id).filter(function(x){return x.st.open&&x.st.k==='re'&&mayCheck(x)}),q=z.q&&dayOf(z.q.scheduled_at)===A.today()&&z.q.inspector_id===A.myId()?z.q:null,tl=z.tell.filter(function(x){return pm||A.isMine(x.doc)}),ns=notices(tl);
    if(re.length)p.foot(link('ตรวจซ้ำ ('+re.length+' จุด)',re.length===1?'#/tasks/recheck/'+key(re[0]):'#/tasks/re','pri'));
    else if(q)p.foot(link('ไปที่นัด '+A.fmtTime(q.scheduled_at),'#/tasks/req/'+q.id,'pri'));
    else if(tl.length&&!pm)p.foot(link('แจ้งผู้รับเหมา ('+tl.length+' จุด)',ns.length===1?'#/tasks/notice/'+ns[0].k:'#/tasks/tell','pri'));
    talk(p,c,{},'คุยเรื่องงานนี้');
    live(box,function(){return Promise.all([A.timelineOf(c.id),fmName(c.id)]).then(function(r){return seenIn(r[0],r[1])})},function(r){return r.k==='msg'&&!r.xs.length?A.msgView(r.msg):evCard(r,c)},'ยังไม่มีอะไรเกิดขึ้นในงานนี้');
    if(A.wide())A.zonePanel(c.id,null)}
  /* J12-2: the messages about one check */
  function itemChat(x){
    var c=A.chById(x.ch)||{},t=told(x),i=A.sidOf(x.doc.id,x.it.id),p=page({title:'คุยเรื่องงานนี้: '+name(x),sub:dot('แชทของงานนี้ (แยกจากแชททั้งโครงการ)',x.zone),back:['กลับ',href(x)]}),box=el('div',{class:'u2-tl'});
    top(el('a',{class:'u2-tb',href:'#/c/'+encodeURIComponent(x.ch)},'ประวัติงาน'));
    p.add(el('div',{class:'u2-card'},el('div',null,pill([x.it.res==='bad'?'red':'ora',result(x)]),' ',x.st.open?pill(state(x)):pill(['grn','ปิดแล้ว'])),mu(dot(found(x.it),x.it.due&&'ครบกำหนด '+A.fmtDate(x.it.due))||name(x))));
    if((x.it.before||[]).length)p.add(pics(x.it.before,'รูปที่พบ '+name(x)));
    p.add(box,mu('ข้อความในหน้านี้แสดงใน “ประวัติงาน” ของงานย่อยด้วย'));
    if(!c.virtual&&!c.legacy&&c.id)talk(p,c,{item:i,doc:x.doc.id},'คุยเรื่องงานนี้');
    live(box,function(){return A.W.messages({item:i}).then(msgs)},function(r){return A.msgView(r.msg)},'ยังไม่มีข้อความ')}
  function msgs(l){return (l||[]).map(function(m){return {k:'msg',t:m.created_at,msg:m}}).sort(function(a,b){return Date.parse(a.t)-Date.parse(b.t)})}
  /* J12-1: the project's room, with what was said and sent in the sub-items in the last two weeks */
  function roomPage(c){
    var rs=A.chatRooms(),box=el('div',{class:'u2-tl'}),p=page({title:rs.filter(function(r){return r.kind==='topic'}).length>1?c.name:'แชททั้งโครงการ',sub:U.projectName(),back:['วันนี้','#/today']}),from=new Date(Date.now()-14*864e5).toISOString();
    if(A.M.unread[c.id]){A.W.markRead(c.id);A.M.unread[c.id]=0}
    A.lsSJ('qa-lastroom:'+M.project,c.id);
    if(can('ch_manage'))top(el('a',{class:'u2-tb',href:'#/cs/'+encodeURIComponent(c.id)},'ตั้งค่า'));
    if(A.W.projectPeople)Promise.resolve(A.W.projectPeople()).then(function(l){if(l&&l.length&&p.head.isConnected)p.head.querySelector('.qa-sub').textContent=dot(U.projectName(),l.length+' คน: '+l.slice(0,6).map(function(u){return A.W.nameOf(u.id)}).join(' ')+(l.length>6?' …':''))},function(){});
    if(rs.length>1&&!A.wide())p.add(choice('ห้อง',rs.map(function(r){var n=A.unreadOf(r.id);return [r.id,r.name+(n?' ('+n+')':'')]}),c.id,function(id){A.go('#/c/'+encodeURIComponent(id))}));
    p.add(box);talk(p,c,{},'แชททั้งโครงการ');
    var old=[],more=null,size=A.W.MSG_PAGE||300;   /* a room shows its newest page; earlier ones are fetched with a button */
    function early(ms){if(!more){if(!A.ONLINE||ms.length<size)return;more=btn('โหลดข้อความก่อนหน้านี้','',function(){busy(more,A.W.messages({channel:c.id,before:((old[0]||ms[0])||{}).created_at})).then(function(l){old=(l||[]).concat(old);if((l||[]).length<size)more.hidden=true;ALLOF=location.hash;A.liveFeed()},function(){})});more.setAttribute('data-older','1');p.pad.insertBefore(more,box)}}
    live(box,function(){return Promise.all([A.W.messages({channel:c.id}).then(function(l){l=(l||[]).filter(function(m){return !old.some(function(o){return o.id===m.id})});early(l);if(c.kind==='announce')setTimeout(function(){if(box.isConnected)A.ackBars(box,l)},0);return old.concat(l)}),A.W.messages({project:M.project}).catch(function(){return []})]).then(function(r){
      var out=msgs(r[0]),by={},sent={};
      msgs(r[1]).forEach(function(m){var i=m.msg.item_id,k=i+dayOf(m.t),d=i.indexOf('.'),x=M.items.filter(function(y){return A.sidOf(y.doc.id,y.it.id)===i})[0];if(x&&m.t>from){m.k='work';m.x=x;by[k]=m}});
      M.docs.forEach(function(d){var n=d.data.ntf||{};Object.keys(n).forEach(function(i){var v=n[i];if(v.n&&v.at>from)sent[d.id+v.n+v.ct]={k:'sys',t:v.at,tx:'ส่งใบแจ้งแก้ เลขที่ '+v.n+' ถึง '+((firm(v.ct)||{}).name||'ผู้รับเหมา')}})});
      return out.concat(Object.keys(by).map(function(k){return by[k]}),Object.keys(sent).map(function(k){return sent[k]})).sort(function(a,b){return Date.parse(a.t)-Date.parse(b.t)})})},
      function(r){return r.k==='sys'?el('p',{class:'u2-sys'},dot('ระบบ',A.fmtTime(r.t),r.tx)):r.k==='work'?el('div',{class:'u2-ev'},el('div',null,el('b',{class:'pur'},'คุยในงาน · '+name(r.x))),el('p',null,(r.msg.author===A.myId()?'คุณ':A.W.nameOf(r.msg.author))+': '+(r.msg.body||'ส่งรูป')+' · '+A.fmtTime(r.t)),el('div',{class:'u2-gos'},go2('เปิดงานนี้',href(r.x)+'/chat'))):A.msgView(r.msg)},'ยังไม่มีข้อความ · เริ่มคุยกับทีมได้เลย');
  }

  /* ---------- PR 1.9: the foreman (J6-5, J1-5, J1-7, J4-6, J2-4f, J7-1-F), and the inspector's side of a request (J1-6) ---------- */
  function fm(){return U.role()==='fm'}
  /* the floors a foreman may see: the sub-items the PM left open for them (channel_access) */
  function floors(){var n=M.channels.filter(function(c){return c.kind==='zone'&&!c.virtual&&!c.archived_at}).map(function(c){return A.floorKeyOfCh(c)}).filter(function(k,i,a){return k!=='w'&&+k>0&&a.indexOf(k)===i}).map(Number).sort(function(a,b){return a-b}),o=[];
    n.forEach(function(k){var l=o[o.length-1];if(l&&k===l[1]+1)l[1]=k;else o.push([k,k])});return n.length?'ชั้น '+o.map(function(l){return l[0]===l[1]?l[0]:l[0]+'–'+l[1]}).join(', '):''}
  function zoneOfReq(q){return A.chByZoneName(q.loc)}
  function openReq(q){return q.status==='requested'||q.status==='accepted'}
  /* 037: asking again after a fail takes over the hold point of the failed request */
  function failedReq(t,cat){if(!t)return null;var l=window.__qcOnline.requests().filter(function(q){return q.task_id===t.id}),f=l.filter(function(q){return q.status==='failed'&&(q.title===t.name||(cat&&q.cat===cat))&&!l.some(function(n){return n.replaces_request_id===q.id&&n.status!=='cancelled'})}).sort(function(a,b){return a.created_at<b.created_at?1:-1})[0];return f?f.id:null}
  /* what waits for the foreman: checks given to them, and requests of their floors */
  function work(){
    var me=A.myId(),rq=(window.__qcOnline&&window.__qcOnline.requests&&window.__qcOnline.requests()||[]).filter(function(q){return openReq(q)&&(q.requested_by===me||zoneOfReq(q))}).sort(function(a,b){return Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at)}),
      its=M.items.filter(function(x){return x.st.open&&x.it.asg===me}).sort(function(a,b){return (a.st.k==='re'?1:0)-(b.st.k==='re'?1:0)||String(a.it.due||'9').localeCompare(b.it.due||'9')});
    return {its:its,fix:its.filter(function(x){return x.st.k!=='re'}),re:its.filter(function(x){return x.st.k==='re'}),rq:rq,offer:rq.filter(function(q){return q.requested_by===me&&q.status==='requested'&&nego(q).k==='offer'})}}
  /* the inspector's appointment for this check: same sub-item, same work */
  function visit(x){var m=x.doc.data.meta||{};return reqs(x.ch).filter(function(q){return q.status==='accepted'&&dayOf(q.scheduled_at)>=A.today()&&(q.title===m.work||q.title===m.reqTitle||q.title===m.taskName)})[0]||null}
  function mineLine(x,f7){
    var it=x.it,re=x.st.k==='re',v=visit(x),t=told(x),n=over(x)?Math.round((Date.parse(A.today())-Date.parse(it.due))/864e5):0;
    return line(href(x),name(x)+(f7||A.floorKeyOf(x)==='w'&&!x.zone?'':' · '+(A.floorKeyOf(x)==='w'?x.zone:A.floorLabelOf(A.floorKeyOf(x)))),re?['pur',f7?'รอตรวจซ้ำ':'แจ้งแก้แล้ว · รอตรวจซ้ำ']:n&&!f7?['red2','เลยกำหนด '+n+' วัน']:it.res==='bad'?['red','ไม่ผ่าน']:['ora','ต้องแก้'],
      dot(f7&&!re?workOf(x.doc):'',re?(it.asg===A.myId()?'คุณแจ้งแก้แล้ว':fixedBy(x))+((it.after||[]).length&&!f7?' พร้อมรูป '+it.after.length+' รูป':''):it.res==='bad'?'ไม่ผ่าน':'',!re&&it.sev==='critical'?'วิกฤต':'',re||!it.due?'':(f7&&n?'เลยกำหนด ':'ครบกำหนด ')+A.fmtDate(it.due),!re&&t&&!f7?'ใบแจ้งแก้ส่งแล้ว '+A.fmtDate(dayOf(t.at)):'',v?'ตรวจซ้ำ'+when(v.scheduled_at):''))}
  function rqPill(q){var k=nego(q).k;return q.status==='accepted'?['blu','นัดแล้ว']:k==='offer'?['ora','ผู้ตรวจเสนอเวลาใหม่']:k==='ok'?['blu','รับเวลาแล้ว']:['blu','รอผู้ตรวจรับ']}
  function rqLine(q){var a=q.status==='accepted';return line('#/tasks/req/'+q.id,q.title,rqPill(q),dot((a?'':'ขอ ')+when(q.scheduled_at),a?person(q.inspector_id):'ส่งถึง'+person(q.inspector_id)+' '+(dayOf(q.created_at)===A.today()?'':A.fmtDate(dayOf(q.created_at))+' ')+A.fmtTime(q.created_at)))}
  /* steps of the plan on these floors: which may be asked for now, which were, and which are still held */
  function askable(D){
    var R=D.S.R,all=window.__qcOnline.requests(),far=plus(14),old=plus(-14);
    return D.ts.filter(function(t){var r=R[t.id],c=t.channel_id&&A.chById(t.channel_id),p=+t.pct||0;return r&&!r.sum&&c&&c.id===t.channel_id&&(p<100?(p>0||r.es<=far):!!kind(t)&&r.ef>=old)}).map(function(t){
      var l=all.filter(function(q){return q.task_id===t.id}),q=l.filter(openReq)[0],h=A.heldBy(t);if(h&&!h.via&&h.req&&h.req.status==='failed')h=null;   /* its own failed request does not stop it: asking again is how it clears */
      if(!q&&(l.some(function(x){return x.status==='passed'})||M.docs.some(function(d){var m=d.data.meta||{};return (m.task===t.id||m.work===t.name||m.reqTitle===t.name)&&d.data.items.some(function(i){return i.res})})))return null;   /* inspected already: what is left are its checks */
      return {t:t,q:q,h:q?null:h,k:q?'asked':h?'held':'ok',es:R[t.id].es}}).filter(Boolean).sort(function(a,b){return a.es<b.es?-1:a.es>b.es?1:0})}
  function readyLine(o){var p=+o.t.pct||0;return line('#/tasks/ask/'+encodeURIComponent(o.t.id),o.t.name,['grn','พร้อมขอตรวจ'],dot(p>=100?'ทำเสร็จแล้ว':p?'ทำแล้ว '+Math.round(p)+'%':'','ยังไม่ได้ขอตรวจ','ตามแผน '+A.fmtDate(o.es)))}
  function soon(o){return o.k==='ok'&&((+o.t.pct||0)>0||o.es<=A.today())}
  function checker(x){var v=lastRx(x);return v&&v.ins&&v.ins.name||person(x.doc.owner)}
  /* J6-5, on a computer JD-1f (what can be asked for comes first) */
  function fmToday(pad){
    var w=work(),B=['stop','go','mine','rq','ready','ack','round'].reduce(function(o,k){o[k]=el('div',{class:'u2-in','data-box':k});return o},/** @type {Object<string,any>} */({})),fl=floors();pad.classList.add('u2-pg');
    function put(b,t,l){if(!l.length)return;if(t)b.appendChild(el('h3',{class:'u2-h'},t));l.forEach(function(x){b.appendChild(x)})}
    put(B.mine,'จุดค้างของฉัน '+w.its.length+(w.its.length?' · ต้องแก้ '+w.fix.length+' · รอตรวจซ้ำ '+w.re.length:''),[B.stop].concat(w.its.length?w.its.map(function(x){return mineLine(x)}):[mu('ไม่มีจุดค้าง')]));
    put(B.rq,'นัดและคำขอตรวจ ('+w.rq.length+')',w.rq.map(rqLine));
    (A.wide()?[B.round,B.go,B.ack,B.ready,B.mine,B.rq]:[B.round,B.go,B.ack,B.mine,B.rq,B.ready]).forEach(function(b){pad.appendChild(b)});
    pad.appendChild(el('p',{class:'u2-ok inf'},dot(fl?'คุณเห็นเฉพาะงาน'+fl:'','ปิดงานและลงนามผลตรวจได้เฉพาะผู้ตรวจ','เลื่อนวันต้องขอ PM')));
    A.live.roundCard(B.round);
    plan().then(function(D){if(!D||!pad.isConnected)return;
      put(B.ready,'งานพร้อมขอตรวจ',askable(D).filter(soon).slice(0,8).map(readyLine));
      D.ts.forEach(function(t){var c=t.hold_channel_id&&A.chById(t.hold_channel_id),r=D.S.R[t.id];if(!c||c.id!==t.hold_channel_id||(+t.pct||0)>=100||!r)return;var xs=A.itemsIn(c.id),op=xs.filter(function(x){return x.st.open}),pour=/^เท/.test(t.name);
        if(op.length){if(op.some(function(x){return x.it.asg===A.myId()}))B.stop.appendChild(el('div',{class:'u2-warn stop'},t.name+': '+(pour?'ยังห้ามเท':'ยังห้ามทำต่อ')));return}
        /* J6-5u: released by the last recheck */
        var cl=xs.filter(function(x){return x.it.rres==='ok'});if(!cl.length||(+t.pct||0)>0||A.heldBy(t)||cl.every(function(x){return String(x.it.rdate||'')<plus(-7)}))return;
        B.go.appendChild(el('div',{class:'u2-card'},el('b',null,'เริ่มได้แล้ว: '+t.name),el('div',null,pill(['grn',pour?'อนุญาตให้เทได้':'อนุญาตให้ทำต่อ'])),rows([['ตามแผน',longD(r.es)]].concat(cl.slice(-4).map(function(x){var v=lastRx(x);return [code(x)||A.itemTitle(x.it),'ตรวจซ้ำผ่าน '+A.fmtDate(x.it.rdate)+(v?' '+A.fmtTime(v.t0||v.at):'')]}),[['ผู้ตรวจ',checker(cl[cl.length-1])]])),mu('เริ่มงานได้เลย ไม่ต้องรอ PM แจ้ง')))})});
    ackDocs().then(function(l){if(!pad.isConnected||!l.length)return;var one=A.wide()?null:l.filter(function(o){return o.r&&!mineOf(o)})[0];   /* J6-5u: the newest recheck is signed for on the card itself */
      l.forEach(function(o){if(mineOf(o))B.ack.appendChild(ackCard(o))});if(one)B.ack.appendChild(ackCard(one,pad));l=l.filter(function(o){return o!==one&&!mineOf(o)});
      put(B.ack,'ผลตรวจรอคุณรับทราบ ('+l.length+')',l.map(function(o){return line('#/tasks/ack/'+o.d.id+(o.r?'/'+encodeURIComponent(o.k):''),ackName(o),['ora','รอรับทราบ'],'ผล '+ackBy(o))}))});
    return true}

  /* ---------- J1-5 → J1-5n: ask for an inspection ---------- */
  PAGES['tasks/ask']=function(tid,hp){
    var p=page({title:'ขอตรวจ',sub:'ส่งถึงผู้ตรวจ · ผู้ตรวจรับหรือเสนอเวลาอื่น',back:['วันนี้','#/today'],edit:1}),fl=floors(),S={t:tid&&tid!=='other'?tid:'',ph:[],at:'0'},me=A.myId();if(!online(p))return;
    if(!can('req_create')){p.add(el('p',{class:'qa-empty'},'ยศของคุณขอตรวจไม่ได้'));return}
    (S.t?planWith(S.t):plan()).then(function(D){
      if(!p.pad.isConnected)return;var L=D?askable(D):[],by={},zs=M.channels.filter(function(c){return c.kind==='zone'&&!c.virtual&&!c.archived_at});L.forEach(function(o){by[o.t.id]=o});
      if(S.t&&by[S.t]&&by[S.t].k==='asked'){A.go('#/tasks/req/'+by[S.t].q.id);return}if(!by[S.t]||by[S.t].k!=='ok')S.t='';if(!S.t&&(tid==='other'||!L.some(function(o){return o.k==='ok'})))S.t='*';
      var tx=el('input',{type:'text',placeholder:'เช่น เหล็กเสริมบันได'}),z=el('select',null,zs.map(function(c){return el('option',{value:c.id},c.name)})),oth=el('div',{class:'u2-in'},field('งานที่ขอตรวจ',tx),field('งานย่อย',z)),ord={ok:0,asked:1,held:2};
      function pick(){oth.hidden=S.t!=='*';p.head.querySelector('h2').textContent='ขอตรวจ'+(by[S.t]?': '+by[S.t].t.name:'')}
      p.add(el('b',null,'งาน'),mu('เฉพาะงานชั้นของฉัน'+(fl?' ('+fl+')':'')),choice('งาน',L.slice().sort(function(a,b){return ord[a.k]-ord[b.k]}).map(function(o){return [o.t.id,o.t.name+(o.k==='asked'?' · ขอแล้ว '+(dayOf(o.q.created_at)===A.today()?'':A.fmtDate(dayOf(o.q.created_at))+' ')+A.fmtTime(o.q.created_at):o.k==='held'?' · ยังขอไม่ได้':''),o.k!=='ok']}).concat([['*','งานอื่นที่ไม่มีในแผน']]),S.t,function(v){S.t=v;pick()}),oth);
      var no=L.filter(function(o){return o.k!=='ok'});
      if(no.length)p.add(el('details',{class:'u2-warn'},el('summary',null,'ทำไมบางงานกดขอไม่ได้'),no.map(function(o){return mu(o.t.name+(o.k==='asked'?' ขอไว้แล้ว '+(o.q.status==='accepted'?'เป็นนัดแล้ว':'รอผู้ตรวจรับ'):' ขอได้เมื่อ '+(o.h.req?o.h.label:some(A.itemsIn(o.h.ch.id).filter(function(x){return x.st.open}),function(x){return code(x)||name(x)}).replace(/ · /g,', '))+' ผ่าน'))})));
      var ph=el('div',{class:'u2-in'});function shots(){ph.textContent='';add(ph,pics(S.ph,'รูปความพร้อม'),camera(S.ph.length?'+ ถ่ายรูปเพิ่ม':'+ ถ่ายรูป','dash',function(l){S.ph=S.ph.concat(l.map(function(q){return q.a}));shots()}),S.ph.length?el('p',{class:'u2-ok'},'ถ่ายแล้ว '+S.ph.length+' รูป · รูปความพร้อมแนบไปกับคำขอตรวจ'):null)}
      p.add(el('b',null,'รูปความพร้อม'),mu('อย่างน้อย 1 รูป'),ph);shots();
      var T=times([[1,'09:00'],[1,'13:00']],function(v){S.at=v});p.add(el('b',null,'เวลาที่สะดวก'),T.el);
      var ins=el('select'),nt=el('textarea',{rows:'2'});p.add(field('ถึงผู้ตรวจ',ins),field('หมายเหตุ',nt));pick();
      Promise.resolve(A.W.projectPeople()).then(function(l){l=(l||[]).filter(function(u){return inspects(u)&&u.id!==me});l.forEach(function(u){ins.appendChild(el('option',{value:u.id},u.name))});if(!l.length)p.add(mu('ยังไม่มีผู้ตรวจในโครงการนี้'))}).catch(function(){A.flash('โหลดรายชื่อผู้ตรวจไม่ได้ ลองใหม่เมื่อมีสัญญาณ')});
      var ok=btn('ส่งคำขอตรวจ','pri',function(){
        var o=by[S.t],t=o&&o.t,title=t?t.name:tx.value.trim(),c=A.chById(t?t.channel_id:z.value),at;if(!t&&S.t!=='*'){A.flash('เลือกงานก่อน');return}
        if(!title){A.flash('ใส่ชื่องานที่ขอตรวจก่อน');tx.focus();return}if(!c){A.flash('เลือกงานย่อยก่อน');return}if(!S.ph.length){A.flash('ถ่ายรูปความพร้อมอย่างน้อย 1 รูป');return}at=T.get();if(!at)return;if(!ins.value){A.flash('เลือกผู้ตรวจก่อน');return}
        var k=t&&hp==='hold'&&t.id===tid?'H':t?kind(t):'',i=t?A.taskInfo(t):{};
        busy(ok,window.__qcOnline.requestCreate({title:title,loc:c.name,cat:i.cat||'',hold:k?k==='H':c.hold==='H',task:t?t.id:null,replaces:failedReq(t,i.cat),inspector:ins.value,ct:(firmFor(null,c.id)||{}).id||'',at:at,note:nt.value.trim()})).then(function(id){
          /* the photos go into the history of the sub-item: there is no place for them on the request itself */
          A.W.post({client_id:'rqp_'+id,channel_id:c.id,body:'ขอตรวจ '+title+' · ขอเวลา '+dl(at)+' '+A.fmtTime(at)+' · รูปความพร้อม '+S.ph.length+' รูป',files:S.ph});touched=null;A.go('#/tasks/asked/'+id)},function(){})});
      p.foot(ok)});
  };
  /* times to pick: [[days from today or a date, 'HH:MM']], or another one */
  function times(l,fn,first){
    var v={d:plus(1),t:'09:00'},x=el('div',{class:'u2-in',hidden:true}),cur='0',o=l.map(function(q,i){var d=typeof q[0]==='number'?plus(q[0]):q[0];return [String(i),dl(d+'T12:00:00+07:00')+' '+q[1],false,new Date(d+'T'+q[1]+':00+07:00').toISOString()]}).filter(function(q){return Date.parse(q[3])>Date.now()}),
      at=dayTime({add:function(){[].slice.call(arguments).forEach(function(n){x.appendChild(n)})}},v),ch=choice('เวลา',o.concat([['x','เลือกเอง']]),cur=o.length?o[0][0]:'x',function(k){cur=k;x.hidden=k!=='x'});x.hidden=cur!=='x';if(first)ch.classList.add('col');
    return {el:el('div',{class:'u2-in'},ch,x),get:function(){return cur==='x'?at():o.filter(function(q){return q[0]===cur})[0][3]}}}
  function workOf(d){var m=d.data.meta||{};return m.work||m.reqTitle||m.taskName||'รายงานตรวจ'}
  function longT(iso){return dl(iso,1)+' '+A.fmtTime(iso)}
  function sentAt(q){return (dayOf(q.created_at)===A.today()?'':A.fmtDate(dayOf(q.created_at))+' ')+A.fmtTime(q.created_at)}
  /* the readiness photos of a request: a message of the person who asked */
  function reqPhotos(q){var c=zoneOfReq(q);return !c||!A.W.messages?Promise.resolve([]):Promise.resolve(A.W.messages({channel:c.id,all:1})).then(function(l){var m=(l||[]).filter(function(m){return m.client_id==='rqp_'+q.id&&m.author===q.requested_by})[0];return m&&m.photos||[]},function(){return []})}
  function showPhotos(p,q,box){reqPhotos(q).then(function(l){if(!l.length||!box.isConnected)return;box.append(el('b',null,'รูปความพร้อม ('+l.length+')'),schema()<33&&q.requested_by!==A.myId()?mu('ส่งมาแล้ว · เปิดดูได้หลังอัปเดตฐานข้อมูล'):pics(l,'รูปความพร้อม '+q.title))})}
  PAGES['tasks/asked']=function(id){
    var q=reqOf(id),p=page({title:'ส่งคำขอตรวจแล้ว',sub:'รอผู้ตรวจรับ',back:['วันนี้','#/today']});if(!q){p.add(el('p',{class:'qa-empty'},'ไม่พบคำขอนี้'));return}
    var r=rows([['งาน',q.title],['ขอเวลา',longT(q.scheduled_at)],['ถึง',person(q.inspector_id)+' · ส่ง '+sentAt(q)],['สถานะ',q.pend?'รอสัญญาณ · จะส่งเองเมื่อมีสัญญาณ':'รอผู้ตรวจรับ']]);p.add(r,mu('เมื่อผู้ตรวจตอบ แอปจะแจ้งคุณ'));
    reqPhotos(q).then(function(l){if(l.length&&r.isConnected)r.querySelectorAll('dd')[2].textContent+=' พร้อมรูป '+l.length+' รูป'});p.foot(link('กลับหน้าวันนี้','#/today','pri'))};
  function myVisits(){
    var w=work(),p=page({title:'นัดตรวจของฉัน',sub:dot(floors(),M.me&&M.me.name),back:['วันนี้','#/today']}),td=A.today(),by={};
    w.rq.filter(function(q){return q.status==='accepted'}).forEach(function(q){var d=dayOf(q.scheduled_at);(by[d]=by[d]||[]).push(q)});
    Object.keys(by).sort().forEach(function(d){group(p,(d===td?'วันนี้ ':d<td?'เลยนัด ':'')+dl(d+'T12:00:00+07:00'),by[d].map(function(q){return line('#/tasks/req/'+q.id,A.fmtTime(q.scheduled_at)+' '+q.title,d<td?['red2','เลยนัด']:['blu','นัดแล้ว'],dot(some(w.its.filter(function(x){return visit(x)===q}),function(x){return code(x)||name(x)}),person(q.inspector_id)))}))});
    if(w.fix.length)p.add(el('p',{class:'u2-ok inf'},'ก่อนตรวจ ต้องมีรูปหลังแก้ทุกจุด'));
    group(p,'คำขอที่ส่งไว้',w.rq.filter(function(q){return q.status!=='accepted'}).map(rqLine));if(!w.rq.length)p.add(mu('ยังไม่มีนัดหรือคำขอตรวจ'));else p.add(el('p',{class:'u2-ok inf'},'เมื่อผู้ตรวจรับ คำขอจะเป็น “นัดแล้ว”'))}

  /* ---------- J1-6, J1-7: agree on another time. The request keeps its number; who offered what is written in its note,
     because the server has one time per request and only the inspector can accept it ---------- */
  var NG={offer:'ผู้ตรวจเสนอเวลาใหม่',ok:'รับเวลานี้แล้ว',ask:'ขอเวลาอื่น'};
  function nego(q){
    var t=String(q.note||''),m=/^(.+?) \(เดิม ([^\n]*)\)(?:\nเหตุผล: ([^\n]*))?(?:\nหมายเหตุ: ([\s\S]*))?$/.exec(t),k=m&&Object.keys(NG).filter(function(k){return NG[k]===m[1]})[0];
    return k?{k:k,was:m[2].split(', '),why:m[3]||'',note:m[4]||''}:{k:'',was:[],why:'',note:t}}
  function negoNote(q,k,why){var n=nego(q),w=n.was.concat(k==='ok'?[]:[dl(q.scheduled_at)+' '+A.fmtTime(q.scheduled_at)]).slice(-6);return NG[k]+' (เดิม '+w.join(', ')+')'+(k==='ok'?n.why?'\nเหตุผล: '+n.why:'':why?'\nเหตุผล: '+why.replace(/\s+/g,' '):'')+(n.note?'\nหมายเหตุ: '+n.note:'')}
  /* the person who asked took the time this phone's owner offered: accept it, so it becomes an appointment */
  var OFF='qa-offer:',done1={};
  function settle(){if(U.role()!=='qc'||!window.__qcOnline||!window.__qcOnline.requests)return;window.__qcOnline.requests().forEach(function(q){
    if(q.status!=='requested'||q.inspector_id!==A.myId()||done1[q.id]||nego(q).k!=='ok'||Date.parse(A.lsJ(OFF+q.id,''))!==Date.parse(q.scheduled_at))return;done1[q.id]=1;window.__qcOnline.requestAnswer(q.id,'accept').catch(function(){delete done1[q.id]})})}
  /* J1-6: a request waiting for me; J1-6ps: waiting for the person who asked */
  function askIn(q){
    var n=nego(q),who=person(q.requested_by),c=zoneOfReq(q),f=firm(q.contractor_id)||firmFor(null,c&&c.id),wait=n.k==='offer',was=n.was[n.was.length-1],box=el('div',{class:'u2-in'}),
      p=page({title:wait?'ส่งเวลาใหม่แล้ว · รอ'+who+'ตอบ':'คำขอตรวจจาก'+who,sub:dot(q.title,q.hold?'หยุดรอตรวจ':c&&c.hold==='W'?'ตรวจร่วม':''),back:['วันนี้','#/today']});
    p.add(rows(wait?[['คำขอเดิม',was],['เสนอใหม่',longT(q.scheduled_at)],n.why&&['เหตุผล',n.why],['ส่งถึง',who]]:[['จาก',who],['ส่งเมื่อ',(dayOf(q.created_at)===A.today()?'วันนี้ ':'')+sentAt(q)],['ขอเวลา',longT(q.scheduled_at)],n.was.length&&['เวลาที่คุยกันก่อนหน้า',n.was.join(' · ')],n.k==='ask'&&n.why&&['เหตุผล',n.why],f&&['ผู้รับเหมาหลัก',f.name]]),box,n.note?mu('หมายเหตุ: “'+n.note+'”'):null);showPhotos(p,q,box);
    if(wait){p.add(el('p',{class:'u2-ok inf'},who+'กดรับเวลานี้หรือขอเวลาอื่นได้ · ระหว่างรอยังไม่เป็นนัด'));p.foot(link('กลับหน้าวันนี้','#/today','pri'));return}
    if(n.k==='ok')p.add(el('p',{class:'u2-ok'},who+'รับเวลานี้แล้ว · กดรับนัดเพื่อยืนยัน'));p.add(el('p',{class:'u2-ok inf'},'รับแล้วกลายเป็นนัด · โฟร์แมนและทีมเห็นนัดทันที'));
    var y=btn('รับนัด '+when(q.scheduled_at),'pri',function(){busy(y,window.__qcOnline.requestAnswer(q.id,'accept')).then(function(){A.flash('รับนัดแล้ว');A.go('#/tasks/booked/'+q.id)},function(){})});p.foot(link('เสนอเวลาอื่น','#/tasks/propose/'+q.id),y)}
  /* J1-5d, J1-7, J1-7s, J1-7ok: my own request */
  function askMine(q){
    var n=nego(q),ins=person(q.inspector_id),c=zoneOfReq(q),f=firm(q.contractor_id)||firmFor(null,c&&c.id),st=q.status,box=el('div',{class:'u2-in'}),was=n.was[n.was.length-1],mine=q.requested_by===A.myId(),
      doc=M.docs.filter(function(d){return (d.data.meta||{}).req===q.id})[0],T=st==='accepted'?'นัดตรวจแล้ว':st==='passed'?'ตรวจผ่านแล้ว':st==='failed'?'ตรวจแล้ว · รอแก้':st==='cancelled'?'ยกเลิกแล้ว':n.k==='offer'?'ผู้ตรวจเสนอเวลาใหม่':n.k==='ask'?'ส่งเวลาใหม่แล้ว · รอผู้ตรวจตอบ':n.k==='ok'?'รับเวลาแล้ว':'คำขอตรวจ: '+q.title,
      p=page({title:T,sub:T.indexOf(q.title)<0?q.title:'ส่งถึง'+ins+' · '+(dayOf(q.created_at)===A.today()?'วันนี้ ':'')+sentAt(q),back:['วันนี้','#/today']}),F=f&&['ผู้รับเหมาหลัก',f.name];
    p.add(rows(st==='requested'&&n.k==='offer'?[[mine?'คุณขอ':'ขอไว้',was],['ผู้ตรวจเสนอ',longT(q.scheduled_at)],n.why&&['เหตุผล',n.why],['จาก',ins]]
      :st==='requested'&&n.k==='ask'?[['ขอใหม่',longT(q.scheduled_at)],['เวลาเดิม',was+' (ไม่ใช้แล้ว)'],n.why&&['เหตุผล',n.why],['ส่งถึง',ins],['สถานะ','คำขอเดิม · รอผู้ตรวจรับ']]
      :[[openReq(q)&&st!=='accepted'?'ขอเวลา':'นัด',longT(q.scheduled_at)],['ผู้ตรวจ',ins],F,!mine&&['ขอโดย',person(q.requested_by)],['สถานะ',st==='requested'?n.k==='ok'?'คุณรับเวลาที่ผู้ตรวจเสนอแล้ว · จะเป็นนัดเมื่อแอปของผู้ตรวจได้รับ':'รอผู้ตรวจรับ':st==='accepted'?'นัดแล้ว':T],st!=='requested'&&q.result_note&&['หมายเหตุผู้ตรวจ',q.result_note]]),box);
    if(n.note)p.add(mu('หมายเหตุ: “'+n.note+'”'));showPhotos(p,q,box);
    if(st==='requested'&&n.k==='offer'&&mine){var y=btn('รับเวลา '+dl(q.scheduled_at)+' '+A.fmtTime(q.scheduled_at),'pri',function(){busy(y,window.__qcOnline.requestAnswer(q.id,'reschedule',negoNote(q,'ok'),q.scheduled_at)).then(function(){A.render()},function(){})});p.foot(link('ขอเวลาอื่น','#/tasks/propose/'+q.id),y);return}
    if(st==='requested')p.add(mu('เมื่อผู้ตรวจตอบ แอปจะแจ้งคุณ'));else if(st==='accepted')p.add(mu('นัดขึ้นในหน้าวันนี้ของคุณและของผู้ตรวจแล้ว'));
    p.foot(openReq(q)&&(mine||U.role()==='pm')?more(q,c):null,doc?link('ดูผลตรวจ','#/tasks/done/'+doc.id):null,link('กลับหน้าวันนี้','#/today','pri'))}
  /* J1-6p, J1-7p */
  PAGES['tasks/propose']=function(id){
    var q=reqOf(id);if(!q||q.status!=='requested'){A.go('#/tasks/req/'+id);return}
    var me=A.myId(),ins=q.inspector_id===me,n=nego(q),d=dayOf(q.scheduled_at),h=+A.fmtTime(q.scheduled_at).slice(0,2),p=page({title:ins?'เสนอเวลาอื่น: '+q.title:'ขอเวลาอื่น',sub:ins?dot('คำขอจาก'+person(q.requested_by),dl(q.scheduled_at)+' '+A.fmtTime(q.scheduled_at)):q.title+' · คำขอเดิม',back:[ins?'คำขอ':'ข้อเสนอของผู้ตรวจ','#/tasks/req/'+id],edit:1}),
      nx=function(k){var x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+k);return x.toISOString().slice(0,10)},T=times(ins?[[d,String(Math.min(h+2,16)).padStart(2,'0')+':00'],[nx(1),'09:00']].filter(function(o,i){return i||h<15}):[[nx(1),'09:00'],[nx(1),'13:00']],function(){},true),nt=el('input',{type:'text'});
    if(!ins)p.add(rows([['คุณขอ',n.was[n.was.length-1]||'–'],['ผู้ตรวจเสนอ',dl(q.scheduled_at)+' '+A.fmtTime(q.scheduled_at)]]));
    p.add(el('b',null,ins?'เวลาที่เสนอ':'เวลาที่ขอใหม่'),T.el,field('เหตุผล (ไม่บังคับ)',nt),el('p',{class:'u2-ok inf'},ins?person(q.requested_by)+'ได้แจ้งเตือน แล้วกดรับหรือขอเวลาอื่น':'ส่งในคำขอเดิม ไม่สร้างคำขอใหม่'));
    var ok=btn(ins?'ส่งเวลาใหม่ให้โฟร์แมน':'ส่งเวลาใหม่ให้ผู้ตรวจ','pri',function(){var at=T.get();if(!at)return;if(Date.parse(at)===Date.parse(q.scheduled_at)){A.flash('เลือกเวลาที่ต่างจากเดิม');return}
      busy(ok,window.__qcOnline.requestAnswer(id,'reschedule',negoNote(q,ins?'offer':'ask',nt.value.trim()),at)).then(function(){if(ins){A.lsSJ(OFF+id,at);delete done1[id]}touched=null;A.go('#/tasks/req/'+id)},function(){})});
    p.foot(ins?null:link('ยกเลิก','#/tasks/req/'+id),ok)};

  /* ---------- J4-6: one check given to me ---------- */
  var FX={};   /* being filled in: check → {ph, note} */
  function fmItem(x){
    var it=x.it,m=x.doc.data.meta||{},f=firm(it.ct),t=told(x),me=A.myId(),mine=it.asg===me,re=x.st.k==='re',op=x.st.open,v=visit(x),k=key(x),S=FX[k]=FX[k]||{ph:[],note:''},ins=person(x.doc.owner),
      p=page({title:op&&re?'แจ้งแก้แล้ว · รอตรวจซ้ำ':name(x),sub:op&&re?dot(name(x),x.zone):dot(m.work||m.reqTitle,m.docno),back:PREV,edit:op&&mine&&!re}),chat=link('คุยเรื่องงานนี้',href(x)+'/chat');
    if(re||!op){
      var R0=rows([op&&['แจ้งเมื่อ',mine?'กำลังโหลด…':fixedBy(x)],['รูปหลังแก้',(it.after||[]).length+' รูป'],it.fnote&&['บอกผู้ตรวจ',it.fnote],['ผู้ตรวจ',ins],op?v&&['ตรวจซ้ำ',when(v.scheduled_at)]:['สถานะ','ปิดแล้ว · ตรวจซ้ำผ่าน'+(it.rdate?' '+A.fmtDate(it.rdate):'')]]);
      if(op&&mine)(function sent(){Promise.resolve(A.W.itemEvents([A.sidOf(x.doc.id,it.id)])).catch(function(){return []}).then(function(l){var e=(l||[]).filter(function(e){return e.kind==='status'&&e.to_value==='fixed'}).pop();R0.querySelector('dd').textContent=e?longT(e.created_at):navigator.onLine===false?'รอสัญญาณ · จะส่งเองเมื่อมีสัญญาณ':'กำลังส่ง';if(!e)setTimeout(function(){if(R0.isConnected)sent()},3000)})})();
      p.add(R0,pics(it.after,'หลังแก้ '+name(x)),
        op?el('p',{class:'u2-ok inf'},'ปิดงานได้เฉพาะผู้ตรวจหลังตรวจซ้ำผ่าน'):null,el('div',{class:'u2-bs'},chat));p.foot(link('กลับหน้าวันนี้','#/today','pri'));return}
    var R=rows([['ผล',dot(it.res==='bad'?'ไม่ผ่าน (รื้อทำใหม่)':'ต้องแก้',SEV[it.sev])],found(it)&&[it.ms&&it.ms.v?'วัดได้':'ที่พบ',found(it).replace(/^วัดได้ /,'')],it.rres==='bad'&&['ตรวจซ้ำ','ยังไม่ผ่าน'+(it.rnote?': '+it.rnote:'')],it.due&&['ครบกำหนด',lateTx(x)],f&&['ผู้รับเหมาหลัก',dot(f.name,t&&'ได้ใบแจ้งแก้ '+t.n+' ทาง LINE '+A.fmtDate(dayOf(t.at)))],v&&['ตรวจซ้ำ',when(v.scheduled_at)]]),ex=null;p.add(R);
    if((it.before||[]).length)p.add(mu('ก่อนแก้ '+(code(x)||'')+' · โดย'+ins),pics(it.before,'ก่อนแก้ '+name(x)));
    if(!mine){p.add(mu(it.asg?'ผู้แก้: '+A.W.nameOf(it.asg):'ผู้ตรวจยังไม่ได้มอบจุดนี้ให้คุณ จึงแจ้งแก้แล้วไม่ได้'),el('div',{class:'u2-bs'},chat));p.foot(link('กลับหน้าวันนี้','#/today','pri'));return}
    var af=el('div',{class:'u2-in'}),nt=el('textarea',{rows:'2'}),bs=el('div',{class:'u2-bs'}),ok=btn('','pri',send);nt.value=S.note;typed(nt,function(v){S.note=v});
    function draw(){af.textContent='';add(af,pics(S.ph,'หลังแก้ '+name(x)),camera(S.ph.length?'+ ถ่ายรูปเพิ่ม':'+ ถ่ายรูปหลังแก้','dash',function(l){S.ph=S.ph.concat(l.map(function(q){return q.a}));draw()}),S.ph.length?el('p',{class:'u2-ok'},'ถ่ายแล้ว '+S.ph.length+' รูป'):null);ok.disabled=!S.ph.length;ok.textContent=S.ph.length?'แจ้งแก้แล้ว (ส่งรูปให้ผู้ตรวจ)':'ถ่ายรูปหลังแก้ก่อน'}
    p.add(el('b',null,'รูปหลังแก้'),mu('ถ่ายจากตำแหน่งเดิม · ผู้ตรวจใช้ดูก่อนตรวจซ้ำ'),af,field('บอกผู้ตรวจ',nt),el('p',{class:'u2-warn'},'กดแจ้งแก้แล้ว งานยังไม่ปิด · ผู้ตรวจต้องตรวจซ้ำและลงนามก่อน จึงปิดได้'),el('div',{class:'u2-bs'},chat));draw();
    if(f&&t)bs.appendChild(link('ส่งใบแจ้งแก้ทาง LINE อีกครั้ง','#/tasks/forward/'+k));
    if(it.due&&schema()>=32){ex=link('ขอเลื่อนวัน','#/tasks/extend/'+k);bs.appendChild(ex);exts().then(function(m){var e=m[x.doc.id+'.'+it.id];if(!e||!ex.isConnected)return;ex.textContent='ดูคำขอเลื่อน (รอ PM)';R.appendChild(el('div',null,el('dt',null,'ขอเลื่อนวัน'),el('dd',null,'ขอเป็น '+A.fmtDate(e.to_value)+' · รอ PM')))})}
    p.foot(bs.children.length?bs:null,ok);
    function send(){S.note=nt.value.trim();busy(ok,window.__qcOnline.reportFixed(x.doc.id,it.id,S.note,S.ph)).then(function(){delete FX[k];touched=null;A.flash('แจ้งแก้แล้ว · รอผู้ตรวจตรวจซ้ำ');A.render()},function(){})}
  }
  /* J4-6f, J4-6fs: send the notice on to the contractor again */
  PAGES['tasks/forward']=function(id,iid,ok1){
    var x=find(id,iid),t=x&&told(x),f=x&&firm(x.it.ct);if(!x||!t||!f)return nope(x,'ส่งใบแจ้งแก้ทาง LINE');var c=code(x)||name(x),w=f.contact||f.name;
    if(ok1){var q=page({title:'ส่งต่อใบแจ้งแก้แล้ว: '+c,sub:dot(f.name,f.contact),back:['วันนี้','#/today']});
      q.add(el('p',{class:'u2-ok'},'ส่งทาง LINE แล้ว · บันทึกในประวัติงาน'),rows([['จุด',dot(name(x),x.zone)],['ใบแจ้งแก้',t.n],['ส่งโดย',person(A.myId())],['บันทึกไว้ที่','ประวัติงานของจุดนี้ · ผู้ตรวจและ PM เห็น'],['ผู้รับเหมา',dot(f.name,f.contact,f.phone)],['ต่อไป','เมื่อแก้แล้ว ถ่ายรูปหลังแก้และกด “แจ้งแก้แล้ว” ที่หน้าจุด']]));q.foot(link('กลับหน้าวันนี้','#/today','pri'));return}
    var p=page({title:'ส่งต่อให้ผู้รับเหมาแล้วใช่ไหม',sub:dot('ใบแจ้งแก้ '+t.n,'จุด '+c,fname(f)),back:[c,href(x)]}),tx='ใบแจ้งแก้ เลขที่ '+t.n+' · '+dot(name(x),x.zone,found(x.it))+(x.it.due?' · ครบกำหนด '+longD(x.it.due):''),
      pdf=btn('ส่งเป็นไฟล์ PDF','',function(){busy(pdf,window.__qcActions.noticePdf({doc:x.doc.data,id:id,ids:[iid],plan:!!x.doc.data.plan,title:'ใบแจ้งแก้ เลขที่ '+t.n,rows:[['ถึง',dot(f.name,f.contact,f.phone)],['งาน',jobOf(x.doc)],['ครบกำหนด',x.it.due?longD(x.it.due):'ยังไม่กำหนด'],['ผู้แจ้ง',person(A.myId())+' · โฟร์แมน']]})).then(function(b){sendFile(b,'ใบแจ้งแก้_'+t.n+'.pdf',t.n)},function(){})});
    p.add(el('p',{class:'u2-ok inf'},'ส่งใน LINE แล้วกลับมากดยืนยัน'),lineCard(tx,pdf),rows([['ไฟล์','ใบแจ้งแก้ '+t.n+' · เฉพาะ '+c],['ส่งจาก',person(A.myId())]]));
    if(schema()<32){p.foot(link('กลับไปที่จุด',href(x),'pri'));return}
    p.add(mu('กด “ส่งแล้ว” แอปบันทึกในประวัติงานว่าโฟร์แมนส่งต่อเมื่อไร'));
    var y=btn('ส่งแล้ว · บันทึก','pri',function(){busy(y,A.W.itemNote(id,iid,'notified','','ส่งต่อใบแจ้งแก้ '+t.n+' → '+w+' ทาง LINE')).then(function(){A.go('#/tasks/forward/'+key(x)+'/ok')},function(){})});p.foot(link('ยังไม่ได้ส่ง · กลับไปที่จุด',href(x)),y)};

  /* ---------- J2-4f: “seen”, signed by the foreman on their own phone. It is a message of theirs in the history of the
     sub-item (the server says who and when), with the signature as its picture; the inspector's app copies it into the report ---------- */
  /* o = {d: the report, r: one signed recheck of it, k: its key}; without r it is the result of the report itself */
  function signedAt(o){var g=o.d.data.sign||{};return o.r?o.r.at:(g.done||{}).at||(g.inspector||{}).date||''}
  function ackId(o){return 'ack_'+o.d.id+'_'+(o.r?o.r.item+'_':'')+(Date.parse(signedAt(o))||0).toString(36)+'_'}
  function zoneOf(o){var x=M.items.filter(function(x){return x.doc.id===o.d.id&&(!o.r||x.it.id===o.r.item)&&x.ch!=='__nozone'})[0];return x?x.ch:''}
  function sumTx(d){var k=function(r){return d.data.items.filter(function(i){return i.res===r}).length};return dot(k('fix')?'ต้องแก้ '+k('fix')+' จุด':'',k('bad')?'ไม่ผ่าน '+k('bad')+' จุด':'','ผ่าน '+k('ok')+' ข้อ')}
  function resTx(o){if(!o.r)return sumTx(o.d);var x=find(o.d.id,o.r.item),m=dot(o.r.ms&&'วัด '+o.r.ms,x&&spec(x.it.ms));return RES[o.r.res]+(m?' ('+m+')':'')}
  function ackBy(o){var g=o.d.data.sign||{},i=(o.r?o.r.ins:g.inspector)||{};return dot(resTx(o),'ลงนามโดย'+(i.name||person(o.d.owner))+(o.r||g.done?' '+A.fmtTime(signedAt(o)):''))}
  function ackName(o){if(!o.r)return dot(workOf(o.d),o.d.data.meta.docno);var x=find(o.d.id,o.r.item),f=x?A.floorKeyOf(x):'w';return 'ผลตรวจซ้ำ '+(x?code(x)||name(x):'')+(f==='w'?'':' '+A.floorLabelOf(f))}
  /* the signed results of these reports from the last two weeks, newest first */
  function results(ds){var l=[];ds.forEach(function(d){var rx=(d.data.sign||{}).rx||{};if(signed(d.data))l.push({d:d});Object.keys(rx).forEach(function(k){l.push({d:d,r:rx[k],k:k})})});return l.filter(recent).sort(function(a,b){return Date.parse(signedAt(b))-Date.parse(signedAt(a))})}
  function recent(o){var t=signedAt(o);return !!t&&dayOf(t)>=plus(-14)&&!!zoneOf(o)}
  function isAck(m,o){return m.client_id===ackId(o)+String(m.author).slice(0,8)&&m.author!==(o.r&&o.r.by||o.d.owner)}
  function acksOf(l){var by={};l.forEach(function(o){by[zoneOf(o)]=1});
    return Promise.all(Object.keys(by).map(function(c){return Promise.resolve(A.W.messages({channel:c,all:1})).catch(function(){return []})})).then(function(r){var ms=[].concat.apply([],r).filter(function(m){return /^ack_/.test(m.client_id||'')});
      return l.map(function(o){return Object.assign({msgs:ms.filter(function(m){return isAck(m,o)})},o)})})}
  var LA='';   /* signed for on Today just now: its card says so until the next one */
  function mineOf(o){return o.msgs.filter(function(m){return m.author===A.myId()})[0]}
  function ackDocs(){return acksOf(results(M.docs.filter(function(d){return !A.isMine(d)}))).then(function(l){return l.filter(function(o){return !mineOf(o)||ackId(o)===LA})})}
  /* who has seen it: from the report, else from the message; '' = nobody was asked */
  function seenTx(o,m,f){var a=(o.r||o.d.data.sign||{}).ack;return a?dot(a.name,clock(a.at),'เวลาระบบ'):m?dot(person(m.author),m.pending?'รอสัญญาณ':clock(m.created_at)+' · เวลาระบบ'):f&&recent(o)?'รอ'+f+'รับทราบ':''}
  function ackRow(o){var b=el('div',{class:'u2-in'}),c=zoneOf(o);if(c)Promise.all([acksOf([o]),fmName(c)]).then(function(r){var t=seenTx(o,r[0][0].msgs[0],r[1]);if(t&&b.isConnected)b.appendChild(rows([['โฟร์แมนรับทราบ',t]]))});return b}
  /* in the history a receipt is a line of the result it belongs to, not a message */
  function seenIn(l,f){var ms=l.filter(function(r){return r.k==='msg'&&/^ack_/.test(r.msg.client_id||'')}),used=[];
    l.forEach(function(r){if(!(r.k==='rep'&&r.signed)&&!r.rx)return;var o={d:r.rx?r.xs[0].doc:r.doc,r:r.rx},m=ms.filter(function(m){return isAck(m.msg,o)});used=used.concat(m);r.seen=seenTx(o,m[0]&&m[0].msg,f)});
    return l.filter(function(r){return used.indexOf(r)<0})}
  /* the inspector's app: “seen” is written into their report */
  var AK=0;
  function takeAcks(now){if((!now&&Date.now()-AK<60000)||!A.ONLINE||!A.W.messages)return;AK=Date.now();
    acksOf(results(M.docs.filter(function(d){return A.isMine(d)}))).then(function(l){var by={};
      l.forEach(function(o){var m=o.msgs.filter(function(m){return !m.pending})[0],a=(o.r||o.d.data.sign||{}).ack;if(m&&!(a&&a.at===m.created_at))(by[o.d.id]=by[o.d.id]||[]).push({k:o.k,a:{by:m.author,name:A.W.nameOf(m.author),at:m.created_at}})});
      Object.keys(by).forEach(function(id){frm().patchDoc(id,function(s){by[id].forEach(function(v){if(!v.k)s.sign.ack=v.a;else if((s.sign.rx||{})[v.k]){s.sign.rx=Object.assign({},s.sign.rx);s.sign.rx[v.k]=Object.assign({},s.sign.rx[v.k],{ack:v.a})}})}).catch(function(){})})})}
  /* the box to sign in and its buttons */
  function ackPad(o,done){
    var ok=btn('เซ็นชื่อก่อน','pri',function(){
        if(b.img())busy(ok,new Promise(function(y){b.el.toBlob(y,'image/png')}).then(function(f){return window.claude.use('assets').then(function(a){return a.upload(f)})}).then(function(r){return A.W.post({client_id:ackId(o)+A.myId().slice(0,8),channel_id:zoneOf(o),inspection_id:o.d.id,body:'รับทราบ'+(o.r?ackName(o):'ผลตรวจ '+jobOf(o.d))+' · '+resTx(o),files:[r.id]})})).then(function(){touched=null;done()},function(){})}),
      b=pad('ลายมือชื่อ '+person(A.myId())+' ลากนิ้วในกรอบ',function(any){ok.disabled=!any;ok.textContent=any?'รับทราบผลตรวจ':'เซ็นชื่อก่อน'});
    ok.disabled=true;
    return {ok:ok,clear:btn('ล้างแล้วเซ็นใหม่','',b.clear),el:el('div',{class:'u2-in'},el('p',{class:'u2-ok inf'},'การรับทราบ ไม่ใช่การรับรองงาน'),mu('เซ็นชื่อด้วยนิ้วในกรอบนี้'),b.el,mu('ลายมือชื่อ '+person(A.myId())+' · เวลารับทราบ = เวลาระบบตอนกดปุ่ม'))}}
  function ackCard(o,pg){
    var m=mineOf(o),c=el('div',{class:'u2-card','data-ack':o.k},el('b',null,ackName(o)),el('div',null,pill(m?['grn','รับทราบแล้ว']:['ora','รอรับทราบ'])),mu('ผล '+ackBy(o)));
    if(m)return add(c,rows([['โฟร์แมนรับทราบ',dot(person(m.author),m.pending?'รอสัญญาณ':clock(m.created_at)+' · เวลาระบบ')]]));
    var a=ackPad(o,function(){LA=ackId(o);A.render()});a.el.addEventListener('pointerdown',function(){touched=pg});on(a.clear,function(){touched=null});return add(c,a.el,el('div',{class:'u2-bs'},a.clear,a.ok))}
  PAGES['tasks/ack']=function(id,k){
    var d=docOf(id),g=d&&d.data.sign||{},r=k&&(g.rx||{})[k],o={d:d,r:r,k:k},p=page({title:'รับทราบผลตรวจ',sub:d&&(r?ackName(o):dot(workOf(d),d.data.meta.docno)),back:['วันนี้','#/today'],edit:1});if(!d||(k?!r:!signed(d.data))||!zoneOf(o)){p.add(el('p',{class:'qa-empty'},'ไม่พบผลตรวจนี้'));return}
    var i=(r?r.ins:g.inspector)||{},xs=M.items.filter(function(x){return x.doc.id===id&&(r?x.it.id===r.item:x.it.res==='fix'||x.it.res==='bad')}),op=xs.filter(function(x){return x.st.open}),due=op.map(function(x){return x.it.due}).filter(Boolean).sort()[0],box=el('div',{class:'u2-in'});p.add(box);
    acksOf([o]).then(function(l){if(!box.isConnected)return;var m=mineOf(l[0]);if(m)seen1(m);else ask()});
    function base(){return [['ผล',resTx(o)+(xs.length&&!r?' ('+some(xs,function(x){return code(x)||A.itemTitle(x.it)}).replace(/ · /g,', ')+')':'')],op.length&&['ผลต่องาน','กำลังดูจากแผน…'],due&&['ครบกำหนดแก้',longD(due)]]}
    function effect(R,n){if(op.length)blocked(op[0].ch).then(function(l){R.querySelectorAll('dd')[n].textContent=l.length?l.map(function(t){return t+(/^เท/.test(t)?' ยังห้ามเท':' ยังห้ามทำต่อ')}).join(' · '):'ไม่มีงานที่ต้องหยุดรอ'})}
    function ask(){
      var R=rows(base().concat([['ลงนามโดย',dot(i.name||person(d.owner),i.lt&&i.lic?i.lt+' '+i.lic:i.lic,r||g.done?clock(signedAt(o)):'')]])),a=ackPad(o,function(){A.render()});
      box.append(R,a.el);effect(R,1);p.foot(a.clear,a.ok)}
    function seen1(m){
      p.head.querySelector('h2').textContent='รับทราบผลตรวจแล้ว';var b0=base(),R=rows([['รับทราบโดย',person(A.myId())+' · ในเครื่องตัวเอง'],['เวลารับทราบ',m.pending?'รอสัญญาณ · เวลาระบบจะบันทึกเมื่อส่งถึง':clock(m.created_at)+' · เวลาระบบ']].concat(b0));
      box.append(R,m.photos&&m.photos.length?pics(m.photos,'ลายมือชื่อ '+person(A.myId())):el('i'),el('p',{class:'u2-ok'},'บันทึกการรับทราบแล้ว · การรับทราบไม่ใช่การรับรองงาน'));effect(R,3);
      var l=op.filter(function(x){return x.it.asg===A.myId()&&x.st.k!=='re'}).slice(0,3);if(l.length)box.appendChild(mu('ต่อไป: แก้ แล้วถ่ายรูปแจ้ง'));l.forEach(function(x){box.appendChild(link('ดูจุด '+(code(x)||name(x)),href(x)))});p.foot(link('กลับหน้าวันนี้','#/today','pri'));
      if(m.pending)A.liveFeed=function(){if(box.isConnected)A.render()}}
  };

  /* ---------- J7-1-F: the project, floor by floor ---------- */
  function fmFloors(pad){
    var fl=floors(),by={},w=work(),D=PL.p===M.project?PL.D:null;function at(k){return by[k]=by[k]||[]}
    pad.appendChild(line(schema()>=44?'#/tasks/week':'#/plan','งานสัปดาห์นี้'+(fl?' ('+fl+')':''),null,'แผนงาน'));
    M.items.filter(function(x){return x.st.open&&x.ch!=='__nozone'}).sort(function(a,b){return String(a.it.due||'9').localeCompare(b.it.due||'9')}).forEach(function(x){at(A.floorKeyOf(x)).push(mineLine(x,1))});
    if(D){D.ts.forEach(function(t){var c=t.hold_channel_id&&A.chById(t.hold_channel_id);if(!c||c.id!==t.hold_channel_id||(+t.pct||0)>=100)return;var xs=A.itemsIn(c.id).filter(function(x){return x.st.open});if(xs.length)at(A.floorKeyOfCh(c)).push(line('#/c/'+encodeURIComponent(c.id),t.name,['red','หยุดรอตรวจ'],(/^เท/.test(t.name)?'ยังห้ามเท':'ยังห้ามทำต่อ')+' · เริ่มได้เมื่อ '+some(xs,function(x){return code(x)||name(x)}).replace(/ · /g,', ')+' ตรวจซ้ำผ่าน'))});
      askable(D).filter(soon).forEach(function(o){at(A.floorKeyOfCh(A.chById(o.t.channel_id))).push(readyLine(o))})}
    w.rq.forEach(function(q){at(A.floorKeyOfCh(zoneOfReq(q))).push(rqLine(q))});
    Object.keys(by).sort(function(a,b){return a==='w'?1:b==='w'?-1:+a-+b}).forEach(function(k){var s=el('section',{'data-floor':k},el('h2',{class:'u2-h'},A.floorLabelOf(k)));by[k].forEach(function(n){s.appendChild(n)});pad.appendChild(s)});
    if(D&&D.ts.some(function(t){return t.channel_id&&!A.chById(t.channel_id)}))pad.appendChild(el('section',null,el('h2',{class:'u2-h'},'ชั้นอื่น'),el('div',{class:'u2-card'},el('div',null,pill(['gry','ดูไม่ได้'])),mu('ไม่อยู่ในความดูแลของคุณ · PM เพิ่มชั้นให้ได้'))));
  }

  /* ---------- hooks for the frame ---------- */
  var seen=null;
  function start(){if(A.ONLINE&&M.project&&seen!==M.project){seen=M.project;loadFirms().then(function(l){if(l.length)A.render()})}}
  function draw(r){if(A.ONLINE){settle();dueDays()}var h='#/'+[r.name].concat(r.args).join('/'),w={'#/today':'วันนี้','#/tasks/late':'เลยกำหนด','#/tasks/re':'ตรวจซ้ำ','#/':fm()&&!A.wide()?'โครงการ':''}[h]||(r.name==='me'&&r.args[1]?'ผู้รับเหมา':r.name==='c'?'งานย่อย':'');if(w)PREV=[w,h];
    var c=r.name==='c'&&!r.args[1]&&A.chById(r.args[0]);if(c&&c.id===r.args[0]){if(c.kind!=='zone'&&!c.virtual){roomPage(c);return true}zonePage(c);return true}
    if(r.name==='t')return itemPage.apply(null,r.args)!==false;var f=PAGES[r.name+'/'+r.args[0]];if(!f)return false;return f.apply(null,r.args.slice(1))!==false}
  return {editing:function(){return !!touched&&touched.isConnected},draw:draw,zone:zoneSum,floors:floors,fmFloors:fmFloors,plan:plan,today:today,count:count,start:start,firmsOn:function(){return schema()>=15}};
};
