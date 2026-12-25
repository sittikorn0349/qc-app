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
  /* one line of a list: title, state, detail › */
  function line(href,title,st,sub){return el('a',{class:'u2-row',href:href},el('span',null,el('b',null,title),pill(st),sub?el('span',{class:'u2-mu'},sub):null),el('i',{'aria-hidden':'true'},'›'))}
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

  /* ---------- hooks for the frame ---------- */
  var asked=null;
  function start(){if(A.ONLINE&&M.project&&asked!==M.project){asked=M.project;loadFirms().then(function(l){if(l.length)A.render()})}}
  function draw(r){var f=PAGES[r.name+'/'+r.args[0]];if(!f)return false;f.apply(null,r.args.slice(1));return true}
  return {editing:function(){return !!touched&&touched.isConnected},draw:draw,start:start,firmsOn:function(){return schema()>=15}};
};
