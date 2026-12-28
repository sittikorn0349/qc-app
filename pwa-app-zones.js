/* One sub-item: its inspection steps and reports, its timeline, the list of checks beside it on a computer
   Split out of pwa-app.js: the shell hands this module a context A (its helpers, and getters for shared state:
   M, W, mainEl, asideEl, ONLINE, route, root, liveFeed, sticky); the module returns what the shell uses from it. Loaded before pwa-app.js. */
window.QAzones=function(A){
  'use strict';
  var blankRow=A.blankRow,can=A.can,chById=A.chById,colorOf=A.colorOf,el=A.el,findItem=A.findItem,fmtDate=A.fmtDate,go=A.go,header=A.header,heldBy=A.heldBy,ic=A.ic,ini=A.ini,isMine=A.isMine,itemTitle=A.itemTitle,itemsIn=A.itemsIn,locRest=A.locRest,lsJ=A.lsJ,lsSJ=A.lsSJ,myId=A.myId,newReport=A.newReport,newReportFor=A.newReportFor,photoImg=A.photoImg,planData=A.planData,planOn=A.planOn,render=A.render,sidOf=A.sidOf,statusOf=A.statusOf,today=A.today,txt=A.txt;
  /* ---------- a zone = where reports are sent (no chat here): progress at a glance + the reports ---------- */
  function zoneStats(chId){
    var its=itemsIn(chId).filter(function(x){return x.st.k!=='none'||x.it.chk||x.it.note}),open=0,late=0,re=0,done=0,checked=0;
    its.forEach(function(x){if(x.st.k==='carried')return;if(x.st.k!=='none')checked++;if(x.st.open){open++;if(x.st.late)late++;if(x.st.k==='re')re++}else if(x.st.k!=='none')done++});
    return {its:its,open:open,late:late,re:re,done:done,checked:checked,pct:checked?Math.round(done/checked*100):0};
  }
  /* ---------- the inspection steps and the reports of one sub-item (#/c/<id>/all) ----------
     Steps come from the plan tasks of the zone (their category → work form; all stages of that form) and from the work
     forms of the reports already filed there. A step's status is read from its newest report in the zone:
       ok ผ่าน (inspector signed, nothing open) · re รอตรวจซ้ำ · fix รอแก้ · doing กำลังตรวจ (not signed) ·
       req ขอตรวจแล้ว (an open request for that step) · todo ยังไม่ตรวจ.
     The big button: ตรวจซ้ำ (a fixed item waits for my recheck) › เริ่มตรวจ (a request for me / the next step) ›
     ขอตรวจ (I request inspections, I do not inspect). Nothing here writes anything by itself. */
  var ST_L={ok:['grn','ผ่าน'],re:['pur','รอตรวจซ้ำ'],fix:['ora','มีจุดค้าง'],doing:['blu','กำลังทำ'],req:['blu','กำลังทำ'],todo:['gry','ยังไม่เริ่ม']},PT_L={H:'หยุดรอตรวจ',W:'ตรวจร่วม',R:'ตรวจทั่วไป'};
  function zoneBoard(c,chId){
    var U=A.u,W=window.QCWF,O=A.ONLINE&&window.__qcOnline,me=myId(),D=null,ask=A.ui2.role()==='fm',mayNew=can('ins_create')&&!c.virtual&&!ask;
    var docs=(A.M.byChannel[chId]||[]).slice().sort(function(a,b){return String(b.data.updatedAt||'').localeCompare(String(a.data.updatedAt||''))}),Z=zoneStats(chId);
    var p=U.page({title:'ขั้นตอนตรวจและรายงาน',sub:U.dot(c.name,docs.length+' รายงาน','ค้าง '+Z.open),back:[c.name,'#/c/'+encodeURIComponent(chId)]});
    if(c.hold==='H'&&Z.open)p.add(el('p',{class:'u2-warn',role:'note'},'งานถัดไปยังเริ่มไม่ได้ จนกว่าจุดค้าง '+Z.open+' จุดจะผ่านการตรวจซ้ำ'));
    var stepBox=el('section',{class:'u2-list','aria-label':'ขั้นตอนตรวจ'}),reqBox=el('section',{class:'u2-list','aria-label':'นัดและคำขอตรวจ'}),cubeBox=el('section',{class:'u2-list','aria-label':'ผลกดคอนกรีต'}),repBox=el('section',{class:'u2-list','aria-label':'รายงาน'});
    p.add(stepBox,reqBox,cubeBox,repBox);
    function h(t){return el('h3',{class:'u2-h'},t)}
    var reqs=c.virtual||!O||!O.requests?[]:(O.requests()||[]).filter(function(r){return r.status!=='cancelled'&&(String(r.loc||'').trim()===c.name||String(r.loc||'').indexOf(c.name+' ')===0)});
    var openReq=reqs.filter(function(r){return r.status==='requested'||r.status==='accepted'}),failReq=reqs.filter(function(r){return r.status==='failed'});
    function reqStep(r){var f=W&&W.get(r.cat,r.title);return f?f.id+'|'+(W.stageFor(f,r.title||'')||(f.st.length===1?f.st[0].k:'')):''}
    function steps(){if(!W||c.virtual)return [];var out=[],by={};
      function add(f,sk,t){var k=f.id+'|'+sk,s=W.stage(f,sk);if(!s)return;if(by[k]){if(t&&!by[k].task)by[k].task=t;return}by[k]={k:k,f:f,s:s,task:t||null};out.push(by[k])}
      function addForm(f,t,hint){var sk=W.stageFor(f,hint||'');f.st.forEach(function(s){add(f,s.k,sk===s.k?t:null)});if(t&&!sk)out.forEach(function(o){if(o.f===f&&!o.task)o.task=t})}
      if(D)D.ts.forEach(function(t){var x=D.S.R[t.id];if(!x||x.sum||t.channel_id!==chId)return;var i=A.taskInfo(t),f=W.get(i.cat,i.name);if(f)addForm(f,t,i.name)});
      docs.slice().reverse().forEach(function(d){var m=d.data.meta||{},f=m.wf&&W.get(m.wf);if(f)addForm(f,null,'')});
      reqs.forEach(function(r){var f=W.get(r.cat,r.title);if(f)addForm(f,null,'')});
      out.forEach(function(o){var rs=docs.filter(function(d){var m=d.data.meta||{};return m.wf&&W.get(m.wf)===o.f&&(m.stage===o.s.k||(!m.stage&&o.f.st.length===1))})
          .sort(function(a,b){var x=(a.data.meta.date||'')+(a.data.updatedAt||''),y=(b.data.meta.date||'')+(b.data.updatedAt||'');return x<y?1:x>y?-1:0});
        o.doc=rs[0]||null;o.req=openReq.filter(function(r){return reqStep(r)===o.k})[0]||null;o.failed=failReq.filter(function(r){return reqStep(r)===o.k})[0]||null;
        /* the worst of every report of the step: something open, waiting for a recheck, not signed yet, passed */
        if(o.doc){var R={open:0,re:0},dr=null;rs.forEach(function(d){if(!W.signed(d.data,'inspector')){dr=dr||d;return}var s=repStats(d,null);R.open+=s.open;R.re+=s.re});
          if(dr)o.doc=dr;o.draft=!!dr;o.st=R.open>R.re?'fix':R.re?'re':dr?'doing':'ok';o.R=R}
        else o.st=o.req?'req':'todo';
        o.cube=o.doc&&W.cubes(o.doc.data,today())});
      return out}
    function startStep(o){if(o.task)newReportFor(o.task,{wf:o.f.id,stage:o.s.k});else newReport(chId,false,{wf:o.f.id,stage:o.s.k})}
    function askStep(o){go('#/tasks/'+(ask?'ask':'book')+(o&&o.task?'/'+encodeURIComponent(o.task.id):''))}
    function toReq(r){go('#/tasks/req/'+r.id)}
    function stepName(o){return o.f.name+(o.f.st.length>1?' · '+o.s.l:'')}
    function primary(ST){
      var ft=A.mainEl.querySelector('.u2-ft');ft.textContent='';
      function b(label,mode,fn,at){var n=U.btn(label,'pri',fn);n.setAttribute('data-mode',mode);if(at)n.setAttribute('data-quick',at);p.foot(n)}
      var re=itemsIn(chId).filter(function(x){return x.st.open&&x.st.k==='re'&&(!A.ONLINE||isMine(x.doc)||can('ins_recheck'))}),mineReq=openReq.filter(function(r){return r.inspector_id===me})[0];
      var cur=ST.filter(function(o){return o.st==='todo'||o.st==='req'||o.draft})[0]||null;
      if(re.length&&!ask&&(can('ins_recheck')||can('ins_create')))b('ตรวจซ้ำ ('+re.length+' จุด)','recheck',function(){go(re.length>1?'#/tasks/re':'#/t/'+encodeURIComponent(re[0].doc.id)+'/'+encodeURIComponent(re[0].it.id))});
      else if(mineReq)b('ไปที่นัด '+mineReq.title,'request',function(){toReq(mineReq)});
      else if(ask&&can('req_create'))b('ขอตรวจ'+(cur&&cur.st==='todo'?': '+stepName(cur):''),'ask',function(){askStep(cur)});
      else if(mayNew&&cur)b((cur.draft?'ตรวจต่อ: ':'เริ่มตรวจ: ')+stepName(cur),'start',function(){if(cur.draft)see(cur.doc);else startStep(cur)});
      else if(mayNew){var lf=window.__qcHome&&window.__qcHome.lastForm&&window.__qcHome.lastForm();
        /* item 25: no step to follow — one tap starts the last form used in this zone */
        b(lf?'เริ่มตรวจ: '+lf.name.replace(/^แบบ(ฟอร์ม)?/,''):'เริ่มตรวจในงานย่อยนี้','quick',function(){newReport(chId,!!lf)},lf&&lf.id)}}
    function see(d){if(A.isMine(d)&&!(d.data.sign&&d.data.sign.inspector&&d.data.sign.inspector.img)&&A.ONLINE&&A.ui2.role()==='qc')go('#/tasks/check/'+d.id);else A.seeDoc(d.id)}
    function draw(){var ST=steps();stepBox.textContent='';
      if(!c.virtual){stepBox.appendChild(h('ขั้นตอนตรวจ'+(ST.length?' (ผ่าน '+ST.filter(function(o){return o.st==='ok'}).length+'/'+ST.length+')':'')));
        if(!ST.length)stepBox.appendChild(U.mu('ยังไม่มีขั้นตอนของงานย่อยนี้ · ผูกงานในแผนกับหมวดงาน หรือเริ่มตรวจด้วยแบบฟอร์มเฉพาะงาน แล้วขั้นตอนจะขึ้นที่นี่'))}
      ST.forEach(function(o){
        var n=U.line(function(){if(o.doc)see(o.doc);else if(o.req)toReq(o.req);else if(mayNew)startStep(o);else if(can('req_create')&&A.ONLINE)askStep(o);else A.flash('ยังไม่มีรายงานของขั้นตอนนี้')},stepName(o),ST_L[o.st],
          U.dot(PT_L[o.s.pt],o.doc&&o.doc.data.meta.docno,o.doc&&fmtDate(o.doc.data.meta.date||''),o.R&&o.R.open&&'ค้าง '+o.R.open,o.req&&'นัด '+fmtDate(o.req.scheduled_at),o.failed&&o.st!=='ok'&&'ตรวจไม่ผ่าน รอแก้',o.cube&&o.cube.open&&o.cube.next&&'รอผลกด '+o.cube.next.age+' วัน ('+fmtDate(o.cube.next.due)+')'));
        n.setAttribute('data-step',o.k);n.setAttribute('data-st',o.st);n.setAttribute('data-pt',o.s.pt);stepBox.appendChild(n)});
      /* the drawings of this sub-item, suggested by its work and floor (only when the project has a drawing set) */
      if(!c.virtual&&A.drawsetCount()){var cur=ST.filter(function(o){return o.st==='todo'||o.st==='req'||o.draft})[0],dw=U.btn('ดูแบบ','',function(){
          A.drawsetView({work:(cur?[cur]:ST).map(function(o){return o.f.id}),level:QCU.FLOOR.of(c),title:'แบบของ '+c.name})});dw.classList.add('zb-draw');stepBox.appendChild(dw)}
      primary(ST)}
    openReq.concat(failReq).forEach(function(r,i){if(!i)reqBox.appendChild(h('นัดและคำขอตรวจ'));var bad=r.status==='failed',n=U.line('#/tasks/req/'+r.id,r.title,bad?['red','ไม่ผ่าน']:r.status==='accepted'?['blu','รับนัดแล้ว']:['ora','รอรับนัด'],U.dot('นัด '+fmtDate(r.scheduled_at),r.inspector_id===me?'คุณเป็นผู้ตรวจ':'ผู้ตรวจ '+A.W.nameOf(r.inspector_id)));n.setAttribute('data-req',r.id);reqBox.appendChild(n)});
    /* A2: compressive tests of the pours in this sub-item */
    if(W)docs.forEach(function(d){var cb=W.cubes(d.data,today());if(!cb||!cb.open)return;if(!cubeBox.children.length)cubeBox.appendChild(h('ผลกดคอนกรีต 7 / 28 วัน'));
      var a28=cb.ages[1],nx=cb.next,n=U.line(function(){A.openCube(d.id)},U.dot(d.data.meta.docno||'รายงานคอนกรีต','เท '+fmtDate(cb.pour)),nx?(nx.late?['red2','เลยกำหนด']:['ora','รอผล '+nx.age+' วัน']):a28.res==='bad'?['red','28 วัน ต่ำกว่าที่สั่ง']:['grn','ครบ'],
        cb.ages.map(function(a){return a.age+' วัน: '+(a.done?a.avg.toFixed(0)+(a.pct!=null?' ('+a.pct+'%)':''):'ครบ '+fmtDate(a.due))}).join(' · '));n.setAttribute('data-cube',d.id);cubeBox.appendChild(n)});
    repBox.appendChild(h('รายงาน ('+docs.length+')'));docs.forEach(function(d){repBox.appendChild(A.docLine(d,see))});
    if(!docs.length)repBox.appendChild(U.mu('ยังไม่มีรายงานในงานย่อยนี้'));
    if(mayNew)repBox.appendChild(U.btn('ตรวจด้วยแบบฟอร์มอื่น','',function(){newReport(chId)}));
    draw();
    if(!c.virtual&&planOn())planData().then(function(d){if(!stepBox.isConnected)return;D=d;draw();
      var td=today(),tz=D.ts.filter(function(t){var x=D.S.R[t.id];return x&&!x.sum&&(t.channel_id===chId||t.hold_channel_id===chId)}).sort(function(a,b){return D.S.R[a.id].es<D.S.R[b.id].es?-1:1});if(!tz.length)return;
      p.add(el('section',{class:'u2-list','aria-label':'งานในแผน'},h('งานในแผน'),tz.map(function(t){var x=D.S.R[t.id],hb=heldBy(t),pc=Math.round(+t.pct||0),late=pc<100&&x.ef<td;
        return U.line('#/plan',t.name,pc>=100?['grn','เสร็จ']:hb?['red','ยังห้ามทำต่อ']:late?['red2','เลยกำหนด']:x.es<=td?['blu','กำลังทำ']:['gry','ยังไม่ถึง'],U.dot(fmtDate(x.es)+' – '+fmtDate(x.ef),pc+'%',hb&&hb.why))})))}).catch(function(){});
  }
  function repStats(d,chId){var its=(d.data.items||[]).filter(function(it){if(blankRow(it))return false;var x=findItem(d.id,it.id);return !chId||!x||x.ch===chId});
    var o={its:its,ok:0,fix:0,bad:0,open:0,re:0,closed:0,photos:[]};
    its.forEach(function(it){var st=statusOf(it);if(it.res==='ok')o.ok++;else if(it.res==='fix')o.fix++;else if(it.res==='bad')o.bad++;
      if(st.k!=='carried'){if(st.open)o.open++;else if(it.res==='fix'||it.res==='bad')o.closed++}if(st.k==='re')o.re++;
      (it.before||[]).concat(it.after||[]).forEach(function(p){if(o.photos.length<3&&p)o.photos.push(p)})});
    return o}
  /* ---------- zone panel (desktop right column, canvas Main): every check item in the zone ---------- */
  function sigOf(x){var it=x.it;return [it.res,it.rres,it.st,it.asg,it.due,(it.after||[]).length,it.fnote||''].join('|')}
  function seenMap(){return lsJ('qa-seen:'+(myId()||''),{})}
  function isUnread(x){if(isMine(x.doc))return false;return seenMap()[x.doc.id+'/'+x.it.id]!==sigOf(x)}
  function markSeen(list){var m=seenMap();[].concat(list).forEach(function(x){m[x.doc.id+'/'+x.it.id]=sigOf(x)});lsSJ('qa-seen:'+(myId()||''),m)}
  var REP={};
  function zonePanel(chId,selKey){
    var c=chById(chId);if(!c)return;
    var its=itemsIn(chId).filter(function(x){return x.st.k!=='none'||(x.it.chk||x.it.note)});
    var rank=function(x){return x.st.open?(x.st.late?0:x.st.k==='re'?2:1):3};
    its.sort(function(a,b){return rank(a)-rank(b)||String(b.doc.data.updatedAt||'').localeCompare(String(a.doc.data.updatedAt||''))});
    A.asideEl.hidden=false;
    var flt=A.sticky.zf&&A.sticky.zfCh===chId?A.sticky.zf:'all',q=A.sticky.zfCh===chId&&A.sticky.zq||'';
    /* header: zone, what it covers, create report */
    var hd=el('header',{class:'qa-zh'});
    var top=el('div',{class:'qa-zh-top'},el('span',{class:'h','aria-hidden':'true'},ic(c.kind==='announce'?'megaphone':'zone',18)),
      el('div',{class:'qa-tt'},el('h2',null,c.name),el('div',{class:'qa-sub'},[c.category&&c.category!=='โซนงาน'?c.category:'',c.standard_ref||'',its.length+' จุด'].filter(Boolean).join(' · '))));
    if(can('ins_create')&&!c.virtual&&c.kind!=='announce'){var nb=el('button',{type:'button',class:'qa-btn pri sm','aria-haspopup':'dialog'},ic('plus',18),'สร้างรายงาน');nb.addEventListener('click',function(){newReport(chId)});top.appendChild(nb)}
    hd.appendChild(top);
    var sl=el('label',{class:'qa-zs'},ic('search',16));var si=el('input',{type:'search','aria-label':'ค้นหาในโซนนี้',placeholder:'ค้นหาในโซนนี้ · Ctrl+K',value:q});sl.appendChild(si);hd.appendChild(sl);
    var unread=its.filter(isUnread);
    if(unread.length){var ur=el('div',{class:'qa-zu',role:'status'},el('span',{class:'d','aria-hidden':'true'}),el('span',{style:'flex:1'},'ยังไม่อ่าน '+unread.length+' รายการ'));
      var ra=el('button',{type:'button'},'อ่านทั้งหมดแล้ว');ra.addEventListener('click',function(){markSeen(unread);if(A.M.unread[chId]){A.W.markRead(chId);A.M.unread[chId]=0}render()});ur.appendChild(ra);hd.appendChild(ur)}
    var cats={};its.forEach(function(x){var k=(x.it.cat||'').trim();if(k)cats[k]=(cats[k]||0)+1});
    var F=[['all','ทั้งหมด',its.length],['fix','ต้องแก้',its.filter(function(x){return x.st.open&&x.st.k!=='re'}).length],['re','รอตรวจซ้ำ',its.filter(function(x){return x.st.k==='re'}).length],['late','เลยกำหนด',its.filter(function(x){return x.st.late}).length]]
      .concat(Object.keys(cats).sort(function(a,b){return cats[b]-cats[a]}).slice(0,6).map(function(k){return ['cat:'+k,k,null]}));
    var fr=el('div',{class:'qa-chips qa-zf',role:'group','aria-label':'กรองรายการ'});
    F.forEach(function(f){var b=el('button',{type:'button',class:'qa-chip'+(f[0]==='fix'?' fix':''),'aria-pressed':flt===f[0]?'true':'false'},f[1]+(f[2]!=null?' '+f[2]:''));
      b.addEventListener('click',function(){A.sticky.zf=f[0];A.sticky.zfCh=chId;render()});fr.appendChild(b)});
    hd.appendChild(fr);A.asideEl.appendChild(hd);
    var list=el('div',{class:'qa-scroll qa-zl'});A.asideEl.appendChild(list);
    var shown=its.filter(function(x){return flt==='all'||(flt==='fix'&&x.st.open&&x.st.k!=='re')||(flt==='re'&&x.st.k==='re')||(flt==='late'&&x.st.late)||(flt.indexOf('cat:')===0&&(x.it.cat||'').trim()===flt.slice(4))});
    var cards=shown.map(function(x){var n=postCard(x,selKey===x.doc.id+'/'+x.it.id);list.appendChild(n);return {n:n,t:(itemTitle(x.it)+' '+(x.it.loc||'')+' '+(x.it.cat||'')+' '+(x.it.note||'')).toLowerCase()}});
    var empty=el('p',{class:'qa-empty',hidden:true},'ไม่มีรายการที่ตรงกัน');list.appendChild(empty);
    function filt(){var v=si.value.trim().toLowerCase();A.sticky.zq=si.value;A.sticky.zfCh=chId;var k=0;cards.forEach(function(c_){var on=!v||c_.t.indexOf(v)>=0;c_.n.hidden=!on;if(on)k++});empty.hidden=k>0}
    si.addEventListener('input',filt);filt();
    if(!shown.length){empty.hidden=false;empty.textContent=its.length?'ไม่มีรายการในกลุ่มนี้':'ยังไม่มีจุดตรวจในโซนนี้ · กด “+ สร้าง” เพื่อเริ่มตรวจ'}
    var sel=list.querySelector('.qa-post.sel');if(sel)setTimeout(function(){sel.scrollIntoView({block:'nearest'})},0);
    if(!c.virtual&&A.W.replies)A.W.replies(chId).then(function(n){REP[chId]=n||{};list.querySelectorAll('.qa-post').forEach(function(p_){var k=p_.getAttribute('data-sid'),r=(n||{})[k]||0;var e=p_.querySelector('.rp');if(e)e.lastChild.textContent=String(r);var sy=p_.querySelector('.sy');if(sy)sy.hidden=!(n||{})['~'+k]})}).catch(function(){});
  }
  function postCard(x,sel){
    var it=x.it,un=isUnread(x),sid=sidOf(x.doc.id,it.id),rest=locRest(it.loc,x.zone);
    var a=el('a',{class:'qa-post'+(sel?' sel':'')+(un?' un':''),href:'#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(it.id),'data-sid':sid,'aria-current':sel?'true':null,
      'aria-label':(un?'ยังไม่อ่าน · ':'')+x.st.label+' · '+itemTitle(it)+(rest?' · '+rest:'')});
    if(un)a.appendChild(el('span',{class:'qa-ud','aria-hidden':'true',title:'ยังไม่อ่าน'}));
    var th=el('div',{class:'qa-th'});var ph=(it.before||[])[0]||(it.after||[])[0];
    if(ph){var im=photoImg(ph,'');im.alt='';th.appendChild(im)}else th.appendChild(ic('camera',22));
    a.appendChild(th);
    var who=it.asg?A.W.nameOf(it.asg):(x.st.open?'ยังไม่ระบุผู้แก้':(isMine(x.doc)?'คุณ':A.W.nameOf(x.doc.owner||x.doc.data._owner)));
    var due=it.due&&x.st.open?(x.st.late?'เลย '+fmtDate(it.due):'ครบ '+fmtDate(it.due)):'';
    var body=el('div',{class:'qa-pb'},
      el('div',{class:'l1'},el('span',{class:'qa-pill qa-p-'+stKey(x.st)},x.st.label),el('span',{class:'mu'},[it.cat||'',rest].filter(Boolean).join(' · ')||(x.doc.data.meta&&x.doc.data.meta.docno)||'')),
      el('b',null,itemTitle(it)),
      el('div',{class:'l3'},el('span',{class:'w'},(it.asg||!x.st.open)?el('span',{class:'qa-av xs',style:'background:'+colorOf(it.asg||x.doc.owner||myId()),'aria-hidden':'true'},ini(it.asg?who:(isMine(x.doc)?(A.M.me&&A.M.me.name):who))):null,txt(who)),
        due?el('span',{class:x.st.late?'late':''},due):null,
        el('span',{class:'rp','aria-label':'ข้อความ'},ic('chat',14),txt(String(((REP[x.ch]||{})[sid])||0))),
        el('span',{class:'sy',hidden:true},'รอส่ง')));
    a.appendChild(body);
    return a;
  }
  function stKey(st){return st.k==='ok'||st.k==='closed'?'ok':st.k==='re'?'re':(st.late||st.k==='bad'||st.k==='again')?'bad':st.k==='none'?'mu':'fix'}
  function taskCard(x,extra){
    var U=A.u,sh=window.__qcStatusHelp&&window.__qcStatusHelp[x.st.k],r=locRest(x.it.loc,x.zone),t=itemTitle(x.it),m=x.doc.data.meta||{};
    var b=U.line('#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(x.it.id),r&&r!==t?r+' '+t:t,x.st.open?[U.state(x),x.it.sev==='critical'?['red','วิกฤต']:null].filter(Boolean):['grn',x.st.label],
      U.dot(x.zone||'ไม่ระบุงานย่อย',m.docno,x.it.asg&&A.W.nameOf(x.it.asg),x.it.due&&x.st.open&&'ครบกำหนด '+A.fmtDate(x.it.due),extra));
    b.classList.add('qa-task');if(sh)b.title=sh[1];return b;
  }

  /* ---------- everything that happened in a sub-item, oldest first, each thing once ----------
     Reports and what they keep (ntf, sign.rx: also there without the server's history), what the server logged for their
     checks, the appointments, and the messages. A row: k kind, t time, by a user (who: a name), xs its checks, c colour. */
  function timelineOf(chId){
    var c=chById(chId)||{},xs=itemsIn(chId),by={},ids=[],docs=(A.M.byChannel[chId]||[]).filter(function(d){return !d.data.deletedAt}),R=[],G={},ck=[],on=A.ONLINE;
    xs.forEach(function(x){var i=sidOf(x.doc.id,x.it.id);by[i]=x;ids.push(i)});
    for(var n=0;n<ids.length;n+=100)ck.push(ids.slice(n,n+100));
    /* several checks changed by one tap (one notice, one “fixed” call) are one row */
    function row(key,r,x){var g=key&&G[key];if(!g){g=Object.assign({xs:[]},r);if(key)G[key]=g;R.push(g)}else if(r.t<g.t)g.t=r.t;if(x&&g.xs.indexOf(x)<0)g.xs.push(x);return g}
    function ms(t){return Date.parse(t)||0}
    function own(d){return isMine(d)?myId():d.owner}
    function min(t){return String(t||'').slice(0,16)}
    return Promise.all([on?Promise.all(ck.map(function(l){return A.W.itemEvents(l)})).then(function(a){return [].concat.apply([],a.map(function(l){return l||[]}))}).catch(function(){return []}):[],
      A.W.messages&&!c.virtual&&!c.legacy?Promise.resolve(A.W.messages({channel:chId,all:1})).catch(function(){return []}):[]]).then(function(r){
      var E=r[0],rc={},td=today();
      docs.forEach(function(d){var s=repStats(d,chId),g=d.data.sign||{},sg=A.W.schema&&A.W.schema()>=36?!!(g.inspector&&g.inspector.img):!!(g.done||(g.inspector&&(g.inspector.img||g.inspector.name)));
        row('',{k:'rep',t:(g.done||{}).at||d.data.createdAt||(d.data.meta||{}).date||'',by:own(d),at:!!(g.done||{}).at,doc:d,s:s,signed:sg,c:s.bad||s.fix?'red':s.ok?'grn':'blu'})});
      E.forEach(function(e){var x=by[e.item_id],k=e.kind,at=e.created_at,to=e.to_value||'',nt=e.note||'';if(!x)return;var one=k+'|'+e.actor+'|'+min(at)+'|';
        if(k==='notified')row(to?'n|'+x.doc.id+'|'+x.it.ct+'|'+to:one+nt,{k:to?'told':'said',t:at,by:e.actor,n:to,nt:nt,ct:x.it.ct,c:'blu'},x);
        else if(k==='status'&&to==='fixed')row(one+nt,{k:'fixed',t:at,by:e.actor,nt:nt,c:'pur'},x);
        else if(k==='recheck'||(k==='status'&&(to==='approved'||to==='rejected')))(rc[e.item_id]=rc[e.item_id]||[]).push({t:at,by:e.actor,res:to==='ok'||to==='approved'?'ok':'bad',nt:nt,k:k});
        else if(k==='recheck_conflict')row('',{k:'clash',t:at,by:e.actor,nt:nt,c:'ora'},x);
        else if(/^extend_/.test(k))row('',{k:k,t:at,by:e.actor,to:to,nt:nt,c:k==='extend_ok'?'grn':k==='extend_no'?'red':'ora'},x);
        else if(k==='due'){if(!E.some(function(o){return o.kind==='extend_ok'&&o.item_id===e.item_id&&Math.abs(ms(o.created_at)-ms(at))<2000}))row(one+to,{k:'due',t:at,by:e.actor,from:e.from_value,to:to,c:'blu'},x)}
        else if(k==='assign'&&to)row(one+to,{k:'assign',t:at,by:e.actor,to:to,c:'blu'},x);
        else if(k==='edited')row('e|'+e.actor+'|'+x.doc.id+'|'+String(at).slice(0,13),{k:'edited',t:at,by:e.actor,doc:x.doc,c:'gry'},x)});
      xs.forEach(function(x){var id=sidOf(x.doc.id,x.it.id),D=x.doc.data,it=x.it,f=(D.ntf||{})[it.id],l=rc[id]||[],rx=(D.sign||{}).rx||{};
        if(f&&f.n)row('n|'+x.doc.id+'|'+f.ct+'|'+f.n,{k:'told',t:f.at,by:f.by,n:f.n,ct:f.ct,c:'blu'},x);
        function call(q){if(q)row('f|'+x.doc.id+'|'+q.at,{k:'call',t:q.at,by:q.by,who:q.who,how:q.how,c:'pur'},x)}
        call(f&&f.fx);
        /* one recheck: the signed one in the report, the server's 'recheck' and the change of status are the same thing */
        l=l.filter(function(e){return e.k==='recheck'||!l.some(function(o){return o.k==='recheck'&&o.res===e.res&&Math.abs(ms(o.t)-ms(e.t))<2000})});
        Object.keys(rx).map(function(k){return rx[k]}).filter(function(v){return v&&v.item===it.id}).sort(function(a,b){return a.at<b.at?1:-1}).forEach(function(v){
          var q=v.res==='ok'?'ok':'bad',m=l.filter(function(e){return e.res===q&&ms(e.t)>=ms(v.at)-300000})[0];if(m)l.splice(l.indexOf(m),1);call(v.fx);
          row('',{k:'re',rx:v,t:v.at,by:m?m.by:v.by||own(x.doc),res:v.res,nt:[v.ms?'วัดได้ '+v.ms:'',v.note].filter(Boolean).join(' · '),signed:true,c:q==='ok'?'grn':'red'},x);l.any=true});
        l.forEach(function(e){row('',{k:'re',t:e.t,by:e.by,res:e.res,nt:e.nt,c:e.res==='ok'?'grn':'red'},x)});
        if(it.rres&&!l.length&&!l.any&&!(rc[id]||[]).length)row('',{k:'re',t:it.rdate||'',by:own(x.doc),res:it.rres,nt:it.rnote,c:it.rres==='ok'?'grn':'red'},x);
        if(it.st==='fixed'&&!E.some(function(e){return e.item_id===id&&e.kind==='status'&&e.to_value==='fixed'}))row('',{k:'fixed',t:it.rat||D.updatedAt||'',by:it.asg,nt:it.fnote,c:'pur'},x);
        /* what the app itself says today */
        if(!x.st.open)return;var am=td+'T01:00:00.000Z',t0=D.createdAt||'';
        if(it.due&&it.due<td)row('late|'+it.due,{k:'late',t:new Date(ms(it.due+'T01:00:00Z')+864e5).toISOString(),to:it.due,sys:true,c:'red'},x);
        if(it.ct&&!f&&x.st.k!=='re'&&!E.some(function(e){return e.item_id===id&&e.kind==='notified'&&e.to_value}))row('tell|'+it.ct,{k:'tell',t:am>t0?am:t0,ct:it.ct,sys:true,c:'ora'},x)});
      (on&&window.__qcOnline&&window.__qcOnline.requests&&window.__qcOnline.requests()||[]).forEach(function(q){var z=A.chByZoneName(q.loc);if(z&&z.id===chId)row('',{k:'req',t:q.scheduled_at,by:q.inspector_id,req:q,c:'blu'})});
      (r[1]||[]).forEach(function(m){row('',{k:'msg',t:m.created_at,by:m.author,msg:m},m.item_id&&by[m.item_id])});
      return R.sort(function(a,b){return ms(a.t)-ms(b.t)})});
  }

  return {timelineOf:timelineOf,repStats:repStats,taskCard:taskCard,zoneBoard:zoneBoard,zonePanel:zonePanel};
};
