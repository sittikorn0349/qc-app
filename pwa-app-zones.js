/* Zones as report boards: progress ring, report cards, zone panel, plan tasks of the zone
   Split out of pwa-app.js: the shell hands this module a context A (its helpers, and getters for shared state:
   M, W, mainEl, asideEl, ONLINE, route, root, liveFeed, sticky); the module returns what the shell uses from it. Loaded before pwa-app.js. */
window.QAzones=function(A){
  'use strict';
  var actualPct=A.actualPct,blankRow=A.blankRow,can=A.can,chById=A.chById,colorOf=A.colorOf,el=A.el,findItem=A.findItem,fmtDate=A.fmtDate,fmtDay=A.fmtDay,header=A.header,heldBy=A.heldBy,ic=A.ic,ini=A.ini,isMine=A.isMine,itemTitle=A.itemTitle,itemsIn=A.itemsIn,linkedReports=A.linkedReports,locRest=A.locRest,lsJ=A.lsJ,lsSJ=A.lsSJ,myId=A.myId,newReport=A.newReport,newReportFor=A.newReportFor,photoImg=A.photoImg,planData=A.planData,planMode=A.planMode,planOn=A.planOn,plannedPct=A.plannedPct,refName=A.refName,render=A.render,repCard=A.repCard,scroller=A.scroller,sidOf=A.sidOf,statusOf=A.statusOf,today=A.today,txt=A.txt;
  /* ---------- a zone = where reports are sent (no chat here): progress at a glance + the reports ---------- */
  function zoneStats(chId){
    var its=itemsIn(chId).filter(function(x){return x.st.k!=='none'||x.it.chk||x.it.note}),open=0,late=0,re=0,done=0,checked=0;
    its.forEach(function(x){if(x.st.k==='carried')return;if(x.st.k!=='none')checked++;if(x.st.open){open++;if(x.st.late)late++;if(x.st.k==='re')re++}else if(x.st.k!=='none')done++});
    return {its:its,open:open,late:late,re:re,done:done,checked:checked,pct:checked?Math.round(done/checked*100):0};
  }
  function ring(pct,size,color){
    var NS='http://www.w3.org/2000/svg',r=(size-8)/2,C=2*Math.PI*r,svg=document.createElementNS(NS,'svg');
    svg.setAttribute('viewBox','0 0 '+size+' '+size);svg.setAttribute('width',size);svg.setAttribute('height',size);svg.setAttribute('aria-hidden','true');
    function c_(st,w,da,doff){var e=document.createElementNS(NS,'circle');e.setAttribute('cx',String(size/2));e.setAttribute('cy',String(size/2));e.setAttribute('r',String(r));e.setAttribute('fill','none');e.setAttribute('stroke',st);e.setAttribute('stroke-width',w);
      if(da){e.setAttribute('stroke-dasharray',da);e.setAttribute('stroke-dashoffset',doff);e.setAttribute('stroke-linecap','round');e.setAttribute('transform','rotate(-90 '+size/2+' '+size/2+')')}svg.appendChild(e)}
    c_('var(--qa-soft)',8);if(pct>0)c_(color,8,C+' '+C,C*(1-pct/100));return svg}
  function zoneBoard(c,chId){
    var docs=(A.M.byChannel[chId]||[]).slice().sort(function(a,b){return String(b.data.updatedAt||'').localeCompare(String(a.data.updatedAt||''))});
    var Z=zoneStats(chId),mayNew=can('ins_create')&&!c.virtual;
    var right=[];
    if(can('ch_manage')&&!c.virtual)right.push(el('a',{class:'qa-ib',href:'#/cs/'+encodeURIComponent(chId),'aria-label':'ตั้งค่าโซนนี้'},ic('gear')));
    var nb=el('button',{type:'button',class:'qa-btn pri sm qa-mainnew',style:'margin-left:4px'},ic('plus',18),'ส่งรายงาน');nb.addEventListener('click',function(){newReport(chId)});
    if(mayNew)right.push(nb);
    A.mainEl.appendChild(header(c.name+(c.hold?' · '+c.hold:''),docs.length+' รายงาน · ค้าง '+Z.open+(c.standard_ref?' · '+c.standard_ref:''),{right:right}));
    var sc=scroller(),pad=el('div',{class:'zb'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    /* hero: how far the zone is */
    var col=Z.late?'var(--qa-red)':Z.open?'var(--qa-ora)':'var(--qa-grn)';
    var rg=el('div',{class:'zb-ring',title:'ร้อยละของรายการที่ตรวจแล้วและผ่านหรือแก้เสร็จแล้ว (ไม่ใช่ความคืบหน้าของงาน)'},ring(Z.pct,92,col),el('div',{class:'zb-ring-t'},el('b',null,Z.checked?Z.pct+'%':'–'),el('span',null,Z.checked?'ตรวจผ่าน '+Z.done+'/'+Z.checked:'ยังไม่มีผลตรวจ')));
    function stat(n,label,cls,href){return el(href?'a':'div',{class:'zb-stat'+(cls?' '+cls:''),href:href||null},el('b',null,String(n)),el('span',null,label))}
    var last=docs[0]&&(docs[0].data.meta&&docs[0].data.meta.date||docs[0].data.updatedAt);
    var hero=el('section',{class:'zb-hero','aria-label':'สรุปโซน '+c.name},
      el('div',{class:'zb-hero-top'},rg,el('div',{class:'zb-hero-tx'},
        el('div',{class:'zb-kicker'},c.hold==='H'?'จุดหยุดตรวจ (Hold point)':c.hold==='W'?'จุดเชิญตรวจ (Witness point)':(c.category&&c.category!=='โซนงาน'?c.category:'พื้นที่ส่งรายงาน')),
        el('h3',null,c.name),
        el('div',{class:'zb-sub'},last?'ตรวจล่าสุด '+fmtDay(last):'ยังไม่มีการตรวจ'))),
      el('div',{class:'zb-stats'},stat(docs.length,'รายงาน'),stat(Z.checked,'จุดที่ตรวจ'),stat(Z.open,'ค้างแก้',Z.open?'warn':''),stat(Z.late,'เลยกำหนด',Z.late?'bad':''),stat(Z.re,'รอตรวจซ้ำ',Z.re?'info':'')));
    if(c.hold==='H'&&Z.open)hero.appendChild(el('div',{class:'zb-alert',role:'note'},ic('lock',16),el('span',null,'งานถัดไปในโซนนี้ยังเริ่มไม่ได้ จนกว่าจุดค้าง '+Z.open+' จุดจะผ่านการตรวจซ้ำ')));
    /* P1-7: one primary button that follows the state of the sub-item (ขอตรวจ / เริ่มตรวจ / ตรวจซ้ำ), filled by subItem() */
    var ctaHost=el('div',{class:'zb-ctas'});hero.appendChild(ctaHost);
    pad.appendChild(hero);
    var SI=c.virtual?null:subItem(c,chId,docs,pad,ctaHost,mayNew);
    /* filter */
    var f=A.sticky.zbCh===chId&&A.sticky.zb||'all';
    var withOpen=function(d){return repStats(d,chId).open>0};
    var F=[['all','ทั้งหมด',docs.length],['open','มีจุดค้าง',docs.filter(withOpen).length],['done','ปิดครบ',docs.filter(function(d){return !withOpen(d)}).length]];
    var seg=el('div',{class:'zb-seg',role:'tablist','aria-label':'กรองรายงาน'});
    F.forEach(function(x){var b=el('button',{type:'button',role:'tab','aria-selected':f===x[0]?'true':'false'},x[1],el('span',{class:'n'},String(x[2])));
      b.addEventListener('click',function(){A.sticky.zb=x[0];A.sticky.zbCh=chId;render()});seg.appendChild(b)});
    if(docs.length)pad.appendChild(el('div',{class:'zb-bar'},el('h4',null,'รายงานในโซนนี้'),seg));
    var shown=docs.filter(function(d){return f==='all'||(f==='open'?withOpen(d):!withOpen(d))});
    var grid=el('div',{class:'zb-grid'});shown.forEach(function(d){grid.appendChild(repCard(d,chId))});
    if(shown.length)pad.appendChild(grid);
    if(!docs.length)pad.appendChild(el('div',{class:'zb-empty'},emptyArt(),el('b',null,'ยังไม่มีรายงานในโซนนี้'),
      el('span',null,mayNew?'กด “ส่งรายงานในโซนนี้” เพื่อเริ่มตรวจ · รายงานทุกฉบับของโซนจะรวมอยู่ที่นี่':'เมื่อมีคนส่งรายงานในโซนนี้ จะขึ้นที่นี่')));
    else if(!shown.length)pad.appendChild(el('p',{class:'qa-empty'},f==='open'?'ไม่มีรายงานที่ยังค้าง':'ยังไม่มีรายงานที่ปิดครบ'));
    /* zones are for reports only (no chat). The plan tasks of this zone sit under the summary, with a report button each */
    if(!c.virtual)planData().then(function(D){if(A.route.name!=='c'||A.route.args[0]!==chId||!pad.isConnected)return;
      var tz=D.ts.filter(function(t){var x=D.S.R[t.id];return x&&!x.sum&&(t.channel_id===chId||t.hold_channel_id===chId)});if(!tz.length)return;
      var td=today(),box=el('section',{class:'zb-plan','aria-label':'งานตามแผนในโซนนี้'},el('div',{class:'zb-bar'},el('h4',null,'งานตามแผนในโซนนี้'),planOn()?el('a',{href:'#/plan',class:'qa-btn sm ghost'},'เปิดแผนงาน'):null));
      tz.sort(function(a,b){return D.S.R[a.id].es<D.S.R[b.id].es?-1:1}).forEach(function(t){var x=D.S.R[t.id],h=heldBy(t),pc=Math.round(+t.pct||0),late=pc<100&&x.ef<td,now=pc<100&&x.es<=td;
        var st=pc>=100?['qa-p-ok','เสร็จ']:h?['qa-p-bad','รอจุดหยุดตรวจ']:late?['qa-p-bad','เลยกำหนด']:now?['qa-p-fix','กำลังทำ']:['','ยังไม่ถึง'];
        var row=el('div',{class:'zb-task'},el('div',{class:'zb-task-t'},el('b',null,t.name),el('span',null,fmtDate(x.es)+' – '+fmtDate(x.ef)+' · '+pc+'%'+(t.det&&t.det.resp?' · '+t.det.resp:'')+' · รายงาน '+linkedReports(t.id).length+(h?' · '+h.label+' '+h.why:''))),
          el('div',{class:'zb-task-bar'},el('i',{style:'width:'+pc+'%'})),el('span',{class:'qa-pill '+st[0]},st[1]));
        if(mayNew&&pc<100){var b=el('button',{type:'button',class:'qa-btn sm'},'ส่งรายงานงานนี้');b.addEventListener('click',function(){newReportFor(t)});row.appendChild(b)}
        box.appendChild(row)});
      pad.insertBefore(box,SI&&SI.after&&SI.after.isConnected?SI.after.nextSibling:hero.nextSibling);
      if(SI)SI.plan(D);
      /* the other number: how far the work itself has got, from the plan (separate from the inspection pass rate in the ring) */
      var mode=planMode(),tb=D.BS?tz.filter(function(t){return D.BS.R[t.id]}):tz,ac=actualPct(tb.length?tb:tz,D.S,mode),pl=tb.length?plannedPct(tb,D.BS||D.S,mode,td):plannedPct(tz,D.S,mode,td);   /* same tasks on both sides: added work is not “late” */
      hero.appendChild(el('div',{class:'zb-planprog'},el('span',{class:'zb-planprog-l'},'ความคืบหน้าตามแผนงาน'),el('div',{class:'zb-task-bar'},el('i',{style:'width:'+Math.round(ac)+'%'})),
        el('span',null,el('b',null,ac.toFixed(0)+'%'),' · '+refName(D)+' ณ วันนี้ '+pl.toFixed(0)+'%')))}).catch(function(){});
    if(SI)SI.chat();
    zonePanel(chId,null);
  }
  /* ---------- P1-7: one page per sub-item ----------
     Everything about one sub-item (zone channel) on its own page: its inspection steps (work form × stage, H/W/R) with
     their status, the inspection requests waiting, the open items, compressive tests due, the latest reports and the chat.
     Steps come from the plan tasks of the zone (their category → work form; all stages of that form) and from the work
     forms of the reports already filed there. A step's status is read from its newest report in the zone:
       ok ผ่าน (inspector signed, nothing open) · re รอตรวจซ้ำ · fix รอแก้ · doing กำลังตรวจ (not signed) ·
       req ขอตรวจแล้ว (an open request for that step) · todo ยังไม่ตรวจ.
     Primary button: ตรวจซ้ำ (a fixed item waits for my recheck) › เริ่มตรวจ (a request for me / the next step) ›
     ขอตรวจ (I request inspections, I do not inspect). Nothing here writes anything by itself. */
  var ST_L={ok:['ผ่าน','qa-p-ok'],re:['รอตรวจซ้ำ','qa-p-re'],fix:['รอแก้','qa-p-bad'],doing:['กำลังตรวจ','qa-p-fix'],req:['ขอตรวจแล้ว','qa-p-pur'],todo:['ยังไม่ตรวจ','qa-p-mu']};
  function subItem(c,chId,docs,pad,ctaHost,mayNew){
    var W=window.QCWF,O=A.ONLINE&&window.__qcOnline,me=myId(),D=null;
    var reqs=O&&O.requests?(O.requests()||[]).filter(function(r){return r.status!=='cancelled'&&(String(r.loc||'').trim()===c.name||String(r.loc||'').indexOf(c.name+' ')===0)}):[];
    var openReq=reqs.filter(function(r){return r.status==='requested'||r.status==='accepted'}),failReq=reqs.filter(function(r){return r.status==='failed'});
    function reqStep(r){var f=W&&W.get(r.cat,r.title);return f?f.id+'|'+(W.stageFor(f,r.title||'')||(f.st.length===1?f.st[0].k:'')):''}
    function repOf(r){var d=docs.filter(function(x){return (x.data.meta||{}).req===r.id})[0];return d||null}
    function steps(){if(!W)return [];var out=[],by={};
      function add(f,sk,t){var k=f.id+'|'+sk,s=W.stage(f,sk);if(!s)return;if(by[k]){if(t&&!by[k].task)by[k].task=t;return}by[k]={k:k,f:f,s:s,task:t||null};out.push(by[k])}
      function addForm(f,t,hint){var sk=W.stageFor(f,hint||'');f.st.forEach(function(s){add(f,s.k,sk===s.k?t:null)});if(t&&!sk)out.forEach(function(o){if(o.f===f&&!o.task)o.task=t})}
      if(D)D.ts.forEach(function(t){var x=D.S.R[t.id];if(!x||x.sum||t.channel_id!==chId)return;var i=A.taskInfo(t),f=W.get(i.cat,i.name);if(f)addForm(f,t,i.name)});
      docs.slice().reverse().forEach(function(d){var m=d.data.meta||{},f=m.wf&&W.get(m.wf);if(f)addForm(f,null,'')});
      reqs.forEach(function(r){var f=W.get(r.cat,r.title);if(f)addForm(f,null,'')});
      out.forEach(function(o){var rs=docs.filter(function(d){var m=d.data.meta||{};return m.wf&&W.get(m.wf)===o.f&&(m.stage===o.s.k||(!m.stage&&o.f.st.length===1))})
          .sort(function(a,b){var x=(a.data.meta.date||'')+(a.data.updatedAt||''),y=(b.data.meta.date||'')+(b.data.updatedAt||'');return x<y?1:x>y?-1:0});
        o.doc=rs[0]||null;o.req=openReq.filter(function(r){return reqStep(r)===o.k})[0]||null;o.failed=failReq.filter(function(r){return reqStep(r)===o.k})[0]||null;
        if(o.doc){var R=repStats(o.doc,null),sg=W.signed(o.doc.data,'inspector');o.st=!sg?'doing':R.re?'re':R.open?'fix':'ok';o.R=R}
        else o.st=o.req?'req':'todo';
        o.cube=o.doc&&W.cubes(o.doc.data,today())});
      return out}
    function startStep(o){if(o.task)newReportFor(o.task,{wf:o.f.id,stage:o.s.k});else newReport(chId,false,{wf:o.f.id,stage:o.s.k})}
    function askStep(o){O.requestForm({title:W.reqTitle(o.f,o.s.k),loc:c.name,cat:o.f.id,hold:o.s.pt==='H',task:o.task?o.task.id:null,next:o.task&&o.s.pt==='H'?o.task.name:''})}
    function startReq(r){var d=repOf(r);if(d)A.openDoc(d.id);else if(window.__qcApp&&window.__qcApp.reportForRequest)window.__qcApp.reportForRequest(r)}
    function goItem(x){if(A.ONLINE)location.hash='#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(x.it.id);else A.openDoc(x.doc.id,x.it.id)}
    var stepBox=el('section',{class:'zb-sub zb-steps','aria-label':'ขั้นตอนตรวจของ '+c.name}),reqBox=el('section',{class:'zb-sub zb-reqs','aria-label':'ใบขอตรวจของ '+c.name,hidden:true}),
      openBox=el('section',{class:'zb-sub zb-open','aria-label':'จุดค้างใน '+c.name,hidden:true}),cubeBox=el('section',{class:'zb-sub zb-cubes','aria-label':'ผลกดคอนกรีตที่รอ',hidden:true});
    pad.append(stepBox,reqBox,openBox,cubeBox);
    function primary(ST){ctaHost.textContent='';
      var re=itemsIn(chId).filter(function(x){return x.st.open&&x.st.k==='re'&&(!A.ONLINE||isMine(x.doc)||can('ins_recheck'))});
      var mineReq=openReq.filter(function(r){return r.inspector_id===me||can('*')})[0];
      var cur=ST.filter(function(o){return o.st==='todo'||o.st==='req'||o.st==='doing'})[0]||null,b=null,lf=null;
      function btn(label,icon,mode,fn,extra){b=el('button',Object.assign({type:'button',class:'qa-btn pri big zb-cta','data-mode':mode},extra||{}),ic(icon,20),label);b.addEventListener('click',fn);ctaHost.appendChild(b)}
      if(re.length&&(can('ins_recheck')||can('ins_create')||!A.ONLINE))btn('ตรวจซ้ำ · '+re.length+' จุดแก้แล้ว รอตรวจ','refresh','recheck',function(){goItem(re[0])});
      else if(mineReq&&(can('req_answer')||can('ins_create')))btn('เริ่มตรวจ · '+mineReq.title,'clipboard-check','request',function(){startReq(mineReq)});
      else if(A.ONLINE&&O&&O.requestForm&&can('req_create')&&!can('req_answer')&&cur&&cur.st==='todo'&&cur.s.pt!=='R')btn('ขอตรวจ · '+cur.f.name+(cur.f.st.length>1?' '+cur.s.l.split(':')[0]:''),'cal','ask',function(){askStep(cur)});
      else if(mayNew&&cur&&(cur.st==='todo'||cur.st==='req'||cur.st==='doing'))btn((cur.st==='doing'?'ตรวจต่อ · ':'เริ่มตรวจ · ')+cur.f.name+(cur.f.st.length>1?' '+cur.s.l.split(':')[0]:''),'clipboard-check','start',function(){if(cur.st==='doing')A.openDoc(cur.doc.id);else startStep(cur)});
      else if(mayNew){lf=window.__qcHome&&window.__qcHome.lastForm&&window.__qcHome.lastForm();
        /* item 25: no step to follow — one tap starts the last form used in this zone */
        btn(lf?'เริ่มตรวจ · '+lf.name.replace(/^แบบ(ฟอร์ม)?/,''):'เริ่มตรวจในข้อย่อยนี้','plus','quick',function(){newReport(chId,!!lf)},{'data-quick':lf?lf.id:null})}
      if(mayNew){var other=el('button',{type:'button',class:'qa-btn sm ghost zb-other'},'ใช้แบบฟอร์มอื่น…');other.addEventListener('click',function(){newReport(chId)});ctaHost.appendChild(other)}
      return b}
    function draw(){var ST=steps();stepBox.textContent='';
      stepBox.appendChild(el('div',{class:'zb-bar'},el('h4',null,'ขั้นตอนตรวจ'),ST.length?el('span',{class:'zb-sub-n'},'ผ่าน '+ST.filter(function(o){return o.st==='ok'}).length+'/'+ST.length):null));
      if(!ST.length)stepBox.appendChild(el('p',{class:'zb-sub-e'},'ยังไม่มีขั้นตอนตรวจของข้อย่อยนี้ · ผูกงานในแผนกับหมวดงาน หรือเริ่มตรวจด้วยแบบฟอร์มเฉพาะงาน แล้วขั้นตอน H / W จะขึ้นที่นี่'));
      ST.forEach(function(o){var L=ST_L[o.st],sub=[];
        if(o.doc)sub.push((o.doc.data.meta.docno||'รายงาน')+' · '+fmtDate(o.doc.data.meta.date||''));
        if(o.R&&o.R.open)sub.push('ค้าง '+o.R.open);
        if(o.req)sub.push('นัด '+fmtDate(o.req.scheduled_at));
        if(o.failed&&o.st!=='ok')sub.push('ใบขอตรวจไม่ผ่าน · รอแก้');
        if(o.cube&&o.cube.open&&o.cube.next)sub.push('รอผลกด '+o.cube.next.age+' วัน ('+fmtDate(o.cube.next.due)+')');
        if(o.task&&o.s.pt==='H'&&A.heldBy)sub.push('จุดหยุดตรวจของงาน “'+o.task.name+'”');
        var row=el('button',{type:'button',class:'zb-step st-'+o.st,'data-step':o.k,'data-st':o.st,'aria-label':o.f.name+' '+o.s.l+' · '+WFpt(o.s.pt)+' · '+L[0]},
          el('span',{class:'zb-pt pt-'+o.s.pt,'aria-hidden':'true'},o.s.pt),
          el('span',{class:'zb-step-t'},el('b',null,o.f.name+(o.f.st.length>1?' · '+o.s.l:'')),sub.length?el('span',null,sub.join(' · ')):null),
          el('span',{class:'qa-pill '+L[1]},L[0]));
        row.addEventListener('click',function(){if(o.doc)A.openDoc(o.doc.id);else if(o.req&&(o.req.inspector_id===me||can('*')))startReq(o.req);
          else if(mayNew)startStep(o);else if(A.ONLINE&&O&&O.requestForm&&can('req_create')&&o.s.pt!=='R'&&!o.req)askStep(o);else A.flash('ยังไม่มีรายงานของขั้นตอนนี้')});
        stepBox.appendChild(row)});
      primary(ST)}
    function WFpt(p){return W&&W.PT[p]||p}
    /* requests waiting in this sub-item (online) */
    function drawReqs(){reqBox.textContent='';var list=openReq.concat(failReq);reqBox.hidden=!list.length;if(!list.length)return;
      reqBox.appendChild(el('div',{class:'zb-bar'},el('h4',null,'ใบขอตรวจที่รอ'),el('button',{type:'button',class:'qa-btn sm ghost',onclick:function(){O.tasks('req')}},'ดูทั้งหมด')));
      list.forEach(function(r){var mine=r.inspector_id===me||can('*'),fx=r.status==='failed',rep=repOf(r);
        var row=el('button',{type:'button',class:'zb-req','data-req':r.id},el('span',{class:'zb-step-t'},el('b',null,r.title),
            el('span',null,(fx?'ไม่ผ่าน · รอแก้แล้วตรวจซ้ำ':(r.status==='accepted'?'รับนัดแล้ว':'รอรับนัด')+' · นัด '+fmtDate(r.scheduled_at))+' · '+(mine?'คุณเป็นผู้ตรวจ':'ผู้ตรวจ '+A.W.nameOf(r.inspector_id)))),
          el('span',{class:'qa-pill '+(fx?'qa-p-bad':r.hold?'qa-p-pur':'qa-p-re')},fx?'รอแก้':r.hold?'H':'W'));
        row.addEventListener('click',function(){if(rep)A.openDoc(rep.id);else if(mine&&!fx)startReq(r);else O.tasks('req')});reqBox.appendChild(row)})}
    /* open items of this sub-item: the most urgent first */
    function drawOpen(){openBox.textContent='';var its=itemsIn(chId).filter(function(x){return x.st.open});openBox.hidden=!its.length;if(!its.length)return;
      var rank=function(x){return x.st.late?0:x.st.k==='re'?1:2};its.sort(function(a,b){return rank(a)-rank(b)});
      openBox.appendChild(el('div',{class:'zb-bar'},el('h4',null,'จุดค้าง '+its.length)));
      /* gap 2: the same swipe as “งานของฉัน” (left = assign, right = passed, undo 5 s) with buttons for mouse / keyboard */
      var sw=its.slice(0,6).map(function(x){return A.swipeCard(x,taskCard(x))});
      if(sw.some(function(n){return n.classList&&n.classList.contains('qs-item')}))openBox.appendChild(el('p',{class:'qs-hint'},'ปัดซ้าย = มอบหมาย · ปัดขวา = ผ่าน (เลิกทำได้ 5 วินาที)'));
      sw.forEach(function(n){openBox.appendChild(n)});
      if(its.length>6)openBox.appendChild(el('a',{class:'qa-btn sm ghost',href:'#/search'},'ดูอีก '+(its.length-6)+' จุดในหน้าค้นหา'))}
    /* A2: compressive tests of the pours in this sub-item */
    function drawCubes(){cubeBox.textContent='';if(!W)return;var rows=[];
      docs.forEach(function(d){var cb=W.cubes(d.data,today());if(cb&&cb.open)rows.push({d:d,c:cb})});cubeBox.hidden=!rows.length;if(!rows.length)return;
      cubeBox.appendChild(el('div',{class:'zb-bar'},el('h4',null,'ผลกดคอนกรีต 7 / 28 วัน')));
      rows.forEach(function(x){var a28=x.c.ages[1],nx=x.c.next,st=nx?(nx.late?['qa-p-bad','เลยกำหนด · รอผล '+nx.age+' วัน']:['qa-p-fix','รอผล '+nx.age+' วัน']):a28.res==='bad'?['qa-p-bad','28 วัน ต่ำกว่าที่สั่ง']:['qa-p-ok','ครบ · '+(a28.pct!=null?a28.pct+'%':'กรอกแล้ว')];
        var row=el('button',{type:'button',class:'zb-req zb-cube','data-cube':x.d.id},el('span',{class:'zb-step-t'},el('b',null,(x.d.data.meta.docno||'รายงานคอนกรีต')+' · เท '+fmtDate(x.c.pour)),
          el('span',null,x.c.ages.map(function(a){return a.age+' วัน: '+(a.done?a.avg.toFixed(0)+(a.pct!=null?' ('+a.pct+'%)':''):'ครบ '+fmtDate(a.due))}).join(' · '))),el('span',{class:'qa-pill '+st[0]},st[1]));
        row.addEventListener('click',function(){Promise.resolve(A.openDoc(x.d.id)).then(function(){setTimeout(function(){var n=document.getElementById('wf-cs');if(n)n.scrollIntoView({block:'center'})},400)})});cubeBox.appendChild(row)})}
    draw();drawReqs();drawOpen();drawCubes();
    /* the chat of this sub-item, at the end of the page (zone channel messages; offline: kept on this device) */
    function chat(){var ch=chById(chId);if(!ch||ch.virtual||ch.legacy||!A.W.messages)return;
      var box=el('section',{class:'zb-sub zb-chat','aria-label':'แชทของ '+c.name},el('div',{class:'zb-bar'},el('h4',null,'แชทของข้อย่อยนี้')));
      var feed=el('div',{class:'qa-feed zb-feed'});box.appendChild(feed);pad.appendChild(box);
      var k0='';function load(){A.W.messages({channel:chId}).then(function(ms){if(!feed.isConnected)return;var k=A.feedKey(ms);if(k===k0)return;k0=k;feed.textContent='';
          (ms||[]).slice().sort(function(a,b){return String(a.created_at).localeCompare(String(b.created_at))}).slice(-30).forEach(function(m){feed.appendChild(A.msgView(m))});
          if(!(ms||[]).length)feed.appendChild(el('p',{class:'zb-sub-e'},'ยังไม่มีข้อความ · คุยเรื่องของข้อย่อยนี้ได้ที่นี่ (เรื่องของจุดตรวจแต่ละจุด คุยในหน้าจุดนั้น)'))}).catch(function(){})}
      load();A.liveFeed=load;
      if(A.canPost(ch))box.appendChild(A.composer({channel:chId,label:'ข้อความถึง '+c.name,placeholder:'ข้อความถึง '+c.name+'…',note:A.ONLINE?null:'โหมดออฟไลน์: ข้อความเก็บในเครื่องนี้เท่านั้น'}))}
    return {after:cubeBox,plan:function(d){D=d;draw()},chat:chat};
  }
  function emptyArt(){var d=document.createElement('div');d.className='zb-art';d.setAttribute('aria-hidden','true');
    d.innerHTML='<svg viewBox="0 0 120 96" width="120" height="96"><rect x="24" y="10" width="72" height="80" rx="8" fill="var(--qa-soft)"/><rect x="44" y="4" width="32" height="14" rx="4" fill="var(--qa-pri)"/><rect x="36" y="32" width="12" height="12" rx="3" fill="var(--qa-grn)" opacity=".85"/><rect x="54" y="35" width="30" height="6" rx="3" fill="var(--qa-bd)"/><rect x="36" y="52" width="12" height="12" rx="3" fill="var(--qa-ora)" opacity=".85"/><rect x="54" y="55" width="24" height="6" rx="3" fill="var(--qa-bd)"/><rect x="36" y="72" width="12" height="12" rx="3" fill="var(--qa-bd)"/><rect x="54" y="75" width="28" height="6" rx="3" fill="var(--qa-bd)"/></svg>';return d}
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
    var who=it.asg?A.W.nameOf(it.asg):(x.st.open?'ยังไม่มอบหมาย':(isMine(x.doc)?'คุณ':A.W.nameOf(x.doc.owner||x.doc.data._owner)));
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
  function stColor(st){return {ok:'var(--qa-grn)',re:'var(--qa-blu)',bad:'var(--qa-red)',fix:'var(--qa-ora)',mu:'var(--qa-mu)'}[stKey(st)]}
  function taskCard(x,extra){
    var c=stColor(x.st),b=el('a',{class:'qa-task',href:'#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(x.it.id),style:'border-left-color:'+c});
    var sh=window.__qcStatusHelp&&window.__qcStatusHelp[x.st.k];
    b.append(el('span',{class:'qa-pill qa-p-'+stKey(x.st),title:sh?sh[1]:null},x.st.label),el('b',null,itemTitle(x.it)),
      el('span',{class:'m'},el('span',null,(x.zone||'ไม่ระบุโซน')+(function(){var r=locRest(x.it.loc,x.zone),t=itemTitle(x.it);return r&&r!==t?' · '+r:''})()+' · '+(x.doc.data.meta&&x.doc.data.meta.docno||'')+(x.it.asg?' · '+A.W.nameOf(x.it.asg):'')+(extra?' · '+extra:'')),el('span',null,x.it.due?(x.st.late?'เลย '+fmtDate(x.it.due):'ครบ '+fmtDate(x.it.due)):'')));
    return b;
  }

  /* ---------- work categories across floors (design doc 13 Dec 2569 “หมวดงาน × พื้นที่”, screens 2–3) ----------
     catModel(): the categories that have report items or plan tasks in the open project, in the shared list's groups
     (S / A / M / X; text outside the list under “อื่นๆ”), each {cat, code, items, tasks, open, late}.
     Plan tasks come from a per-project cache (catPlanLoad), so the side menu draws at once and fills in when it arrives. */
  var CATP={pj:null,rows:[],sig:'',at:0,busy:false},CAT_IC={S:'construction',A:'building',M:'zap',X:'clipboard-check'};
  function catPlanLoad(done,force){var pj=A.M.project;
    if(!planOn()){CATP={pj:pj,rows:[],sig:'',at:Date.now(),busy:false};return Promise.resolve(null)}
    if(CATP.busy||(!force&&CATP.pj===pj&&Date.now()-CATP.at<5000))return Promise.resolve(null);
    CATP.busy=true;
    return planData().then(function(D){var rows=[];
      D.ts.forEach(function(t){var x=D.S.R[t.id];if(!x||x.sum)return;var i=A.taskInfo(t);if(i.cat)rows.push({t:t,x:x,cat:QCU.WORK.norm(i.cat),zone:i.zone,pct:+t.pct||0})});
      var sig=JSON.stringify(rows.map(function(r){return [r.t.id,r.cat,r.zone,r.pct]})),changed=CATP.pj!==pj||sig!==CATP.sig;
      CATP={pj:pj,rows:rows,sig:sig,at:Date.now(),busy:false};if(changed&&done)done();return D},
      function(){CATP.busy=false;return null})}
  /* zones with plan work under way (0 < % < 100), from the same cache: the side menu opens their work groups */
  function zoneBusy(){var o={};if(CATP.pj!==A.M.project)return o;CATP.rows.forEach(function(r){if(r.pct>0&&r.pct<100&&r.t.channel_id)o[r.t.channel_id]=1});return o}
  function catModel(){var W=QCU.WORK,M=A.M,by={},rows=CATP.pj===M.project?CATP.rows:[];
    function get(c){return by[c]=by[c]||{cat:c,code:W.code(c),items:[],tasks:[],open:0,late:0}}
    M.items.forEach(function(x){var c=W.norm(x.it.cat);if(!c||x.st.k==='carried'||x.st.k==='none')return;var o=get(c);o.items.push(x);if(x.st.open){o.open++;if(x.st.late)o.late++}});
    rows.forEach(function(r){get(r.cat).tasks.push(r)});
    var out=W.groups.map(function(g){return {code:g.code,name:g.name,cats:g.cats.map(function(c){return by[c[1]]}).filter(Boolean)}}),
      other=Object.keys(by).filter(function(c){return W.all.indexOf(c)<0}).sort(function(a,b){return a.localeCompare(b,'th')}).map(function(c){return by[c]});
    if(other.length)out.push({code:'',name:'อื่นๆ',cats:other});
    return out.filter(function(g){return g.cats.length})}
  /* side menu, “ตามหมวดงาน”: one row per category (icon of its group, code + name, open count — red when late) */
  function catNav(){var box=el('div',{class:'qa-catnav'}),G=catModel(),cur=A.route.name==='cat'?A.route.args[0]:null;
    catPlanLoad(function(){A.renderSide()});
    if(!G.length){box.appendChild(el('p',{class:'qa-empty',style:'margin:0;padding:4px 12px;text-align:left'},'ยังไม่มีรายการตรวจหรืองานในแผนที่ระบุหมวดงาน'));return box}
    G.forEach(function(g){box.appendChild(el('div',{class:'qa-catg'},(g.code?g.code+' · ':'')+g.name));
      g.cats.forEach(function(c){var on=cur===c.cat;
        var a=el('a',{class:'qa-ch'+(on?' on':''),href:'#/cat/'+encodeURIComponent(c.cat),'data-cat':c.cat,'aria-current':on?'page':null},
          el('span',{class:'h','aria-hidden':'true'},ic(CAT_IC[g.code]||'list',16)),
          el('span',{style:'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'},c.code?el('span',{class:'qa-catcode'},c.code):null,c.cat));
        if(c.open)a.appendChild(el('span',{class:'qa-pill '+(c.late?'qa-p-bad':'qa-p-mu'),'aria-label':'ค้าง '+c.open+(c.late?' มีเลยกำหนด':''),title:c.late?'มีจุดเลยกำหนด':'จุดค้าง'},String(c.open)));
        box.appendChild(a)})});
    return box}
  /* #/cat/<name>: one category across all floors — its items per floor (each opens the item's thread) and its plan tasks */
  A.VIEWS.cat=function(name){var W=QCU.WORK;name=W.norm(name||'');
    var g=W.group(name),code=W.code(name);
    var hd=header(name||'หมวดงาน',(code?code+' · ':'')+(g||'หมวดงาน')+' · ทุกชั้น/โซน',{back:'#/'});A.mainEl.appendChild(hd);
    var sc=scroller(),pad=el('div',{class:'qa-pad qa-catv'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    function draw(){pad.textContent='';
      var c=catModel().reduce(function(f,gr){return f.concat(gr.cats)},[]).filter(function(x){return x.cat===name})[0];
      if(!c){pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีรายการตรวจหรืองานในแผนของหมวดนี้'));return}
      var re=c.items.filter(function(x){return x.st.open&&x.st.k==='re'}).length;
      pad.appendChild(el('div',{class:'zb-stats qa-cat-stats'},
        el('div',{class:'zb-stat'},el('b',null,String(c.items.length)),el('span',null,'รายการตรวจ')),
        el('div',{class:'zb-stat'+(c.open?' warn':'')},el('b',null,String(c.open)),el('span',null,'ค้างแก้')),
        el('div',{class:'zb-stat'+(c.late?' bad':'')},el('b',null,String(c.late)),el('span',null,'เลยกำหนด')),
        el('div',{class:'zb-stat'+(re?' info':'')},el('b',null,String(re)),el('span',null,'รอตรวจซ้ำ')),
        el('div',{class:'zb-stat'},el('b',null,String(c.tasks.length)),el('span',null,'งานในแผน'))));
      /* floors in the project's order; items / tasks without a floor last */
      var zch=A.M.channels.filter(function(z){return z.kind==='zone'}),zs=zch.map(function(z){return z.name}),fl={};
      function F(z){z=z||'';return fl[z]=fl[z]||{items:[],tasks:[]}}
      c.items.forEach(function(x){F(x.ch==='__nozone'?'':x.zone).items.push(x)});
      c.tasks.forEach(function(r){F(r.zone).tasks.push(r)});
      /* gap 1: lower floors first (the sub-item's floor, QCU.FLOOR), whole-building sub-items after, no sub-item last;
         inside one floor the project's order */
      var lvOf=function(z){var c=zch.filter(function(x){return x.name===z})[0];return c?QCU.FLOOR.of(c):null};
      var keys=Object.keys(fl).sort(function(a,b){if(!a!==!b)return a?-1:1;var f=QCU.FLOOR.cmp(a?lvOf(a):null,b?lvOf(b):null);if(f)return f;
        var i=a?zs.indexOf(a):999,j=b?zs.indexOf(b):999;if(i<0)i=998;if(j<0)j=998;return i-j||a.localeCompare(b,'th')});
      keys.forEach(function(z){var f=fl[z],open=f.items.filter(function(x){return x.st.open}),late=open.some(function(x){return x.st.late});
        var sec=el('section',{class:'qa-catfl','data-zone':z||'-','aria-label':(z||'ไม่ระบุชั้น/โซน')+' · '+name});
        sec.appendChild(el('div',{class:'qa-sec'},el('span',null,z||'ไม่ระบุชั้น/โซน'),open.length?el('span',{class:'qa-pill '+(late?'qa-p-bad':'qa-p-mu')},'ค้าง '+open.length):null));
        f.items.slice().sort(function(a,b){return (+b.st.open)-(+a.st.open)||(+!!b.st.late)-(+!!a.st.late)}).forEach(function(x){sec.appendChild(taskCard(x))});
        f.tasks.forEach(function(r){var held=A.heldBy(r.t),b=el('button',{type:'button',class:'qa-row qa-cattask','data-task':r.t.id},ic('plan',18),
            el('span',{style:'flex:1;min-width:0'},el('b',null,r.t.name),el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},'งานในแผน · '+fmtDate(r.x.es)+' – '+fmtDate(r.x.ef)+(held?' · รอตรวจ':''))),
            el('span',{class:'qa-pill '+(r.pct>=100?'qa-p-ok':'qa-p-mu')},Math.round(r.pct)+'%'));
          if(D)b.addEventListener('click',function(){A.taskSheet(r.t,D,function(){catPlanLoad(null,true).then(function(D2){if(D2)D=D2;draw()})},{ro:true})});
          else b.disabled=true;
          sec.appendChild(b)});
        pad.appendChild(sec)});
    }
    var D=null;draw();
    catPlanLoad(null,true).then(function(D2){if(D2){D=D2;draw()}});
  };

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

  return {timelineOf:timelineOf,zoneBusy:zoneBusy,catModel:catModel,catNav:catNav,catPlanLoad:catPlanLoad,emptyArt:emptyArt,isUnread:isUnread,markSeen:markSeen,postCard:postCard,repStats:repStats,ring:ring,seenMap:seenMap,sigOf:sigOf,stColor:stColor,stKey:stKey,taskCard:taskCard,zoneBoard:zoneBoard,zonePanel:zonePanel,zoneStats:zoneStats};
};
