/* Plan module: table + Gantt like Microsoft Project, task details, plan ↔ zone ↔ report automation, S-curve
   Split out of pwa-app.js: the shell hands this module a context A (its helpers, and getters for shared state:
   W, M, mainEl, ONLINE, route); the module returns what the shell uses from it. Loaded before pwa-app.js. */
window.QAplan=function(A){
  'use strict';
  var el=A.el,today=A.today,flash=A.flash,fmtDate=A.fmtDate,can=A.can,ic=A.ic,sheet=A.sheet,reloadAll=A.reloadAll,planOn=A.planOn,myId=A.myId,lsSJ=A.lsSJ,lsJ=A.lsJ,chById=A.chById,statusOf=A.statusOf,scroller=A.scroller,repStats=A.repStats,render=A.render,openDoc=A.openDoc,newReportFor=A.newReportFor,itemsIn=A.itemsIn,header=A.header,blankRow=A.blankRow,VIEWS=A.VIEWS;
  /* ---------- plan (docs/PLAN-SCHEDULE.md): table + Gantt like Microsoft Project, on a working-day calendar ---------- */
  function dIso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  function dAdd(iso,n){var d=new Date(iso+'T00:00:00');d.setDate(d.getDate()+n);return dIso(d)}
  function dDiff(a,b){return Math.round((new Date(a+'T00:00:00').getTime()-new Date(b+'T00:00:00').getTime())/864e5)}
  function monday(iso){var d=new Date((iso||today())+'T00:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));return dIso(d)}
  var QP=window.QCPlan,C=window.QCPlanCalc;
  /* project calendar settings: {lw: weeks the look-ahead shows (1–4, default 2), work:[1..6], th:true, off:[{d,n}], on:[dates], start} */
  function calConf(c){c=c||{};return {a3:c.a3==='off'?'off':undefined,sample:typeof c.sample==='boolean'?c.sample:undefined,lw:+c.lw>=1&&+c.lw<=4?+c.lw:undefined,work:Array.isArray(c.work)&&c.work.length?c.work:[1,2,3,4,5,6],th:c.th!==false,off:(c.off||[]).filter(function(x){return x&&x.d}),on:(c.on||[]).slice(),start:c.start||''}}
  function calOf(c){c=calConf(c);var hol=c.th?Object.assign({},QP.TH_HOL):{};c.off.forEach(function(x){hol[x.d]=x.n||'วันหยุดโครงการ'});
    try{return QP.Calendar({work:c.work,hol:hol,on:c.on})}catch(e){return QP.Calendar({})}}
  function sortTs(ts){return (ts||[]).filter(function(t){return t&&String(t.id).indexOf('pcal_')!==0}).slice().sort(function(a,b){return (a.position||0)-(b.position||0)})}
  /* one schedule for a task list; forecast: work not started yet cannot start before today */
  function sched(ts,conf,forecast){var c=calConf(conf);return QP.schedule(ts,{cal:calOf(c),start:c.start||undefined,status:today(),forecast:!!forecast})}
  /** Compare the plan with one of its baselines (b = a row of W.baselines(), null = none). A baseline keeps the dates of
   *  the day it was locked (b.dates); older ones without dates are worked out as of that day, never as of today. */
  function useBase(D,b){D.base=b||null;D.bts=D.BS=null;D._sc=null;if(!b||!b.snapshot||!b.snapshot.length)return D;
    var K=b.dates&&b.dates.R?b.dates:null,c=calConf(K&&K.cal||D.conf);D.bts=sortTs(b.snapshot.map(QP.unpack));
    D.BS=C.baseline(D.bts,{cal:calOf(c),start:c.start,on:b.approved_at?dIso(new Date(b.approved_at)):today(),dates:K});return D}
  /* the plan, its latest baseline and the calendar, scheduled */
  function planData(){
    return Promise.all([A.W.plan(),A.W.baselines(),A.W.calendar?A.W.calendar():Promise.resolve(null),A.W.progress?A.W.progress():null]).then(function(r){
      var ts=sortTs((r[0]||[]).map(function(x){return window.QCPlan?QCPlan.unpack(x):x})),bases=r[1]||[],conf=calConf(r[2]);
      PLAN_ALL=ts;
      return useBase({ts:ts,bases:bases,conf:conf,td:today(),S:sched(ts,conf),F:sched(ts,conf,true),snaps:(r[3]||[]).filter(function(x){return x&&x.day})},bases[0]);
    });
  }
  /* compatibility for the week view and the S-curve: R[id].es/ef/dur/float/crit */
  function cpm(ts,conf){var S=sched(sortTs(ts),conf);Object.keys(S.R).forEach(function(k){S.R[k].float=S.R[k].tf});return {R:S.R,end:S.finish,S:S}}
  function maxD(a,b){return a>b?a:b}
  /* a hold point on a task or on any summary task above it keeps the task from starting (review #13) */
  var PLAN_ALL=[];
  var PLAN_CATS=(window.QCU&&QCU.WORK)?QCU.WORK.cats.slice():['เหล็กเสริม','แบบหล่อ / นั่งร้าน','คอนกรีต','งานก่ออิฐ / ฉาบ','งานไฟฟ้า','งานสุขาภิบาล','งานสถาปัตย์ / อื่นๆ'];   /* the shared list (pwa-util.js) */
  function linkedReports(id){return A.M.docs.filter(function(d){var m=d.data&&d.data.meta;return m&&m.task===id&&!d.data.deletedAt}).sort(function(a,b){return String(b.data.meta.date||'').localeCompare(String(a.data.meta.date||''))})}
  /* what a report needs to know about a task: name, its group (nearest summary task) and category, zone */
  function taskInfo(t){var an=PLAN_ALL.length?ancestorsOf(t):[],g=an[0]||null,c=t.channel_id&&chById(t.channel_id);
    var cat=(t.det&&t.det.cat)||an.map(function(a){return a.det&&a.det.cat}).filter(Boolean)[0]||'';
    if(window.QCU&&QCU.WORK)cat=QCU.WORK.norm(cat);   /* one category list for plan and report (design doc 13 Dec) */
    return {id:t.id,name:t.name,wbs:t.wbs||'',group:g?g.name:'',cat:cat,zone:c&&c.kind==='zone'?c.name:'',zoneId:c?c.id:''}}
  function ancestorsOf(t){var ts=PLAN_ALL,i=ts.findIndex(function(x){return x.id===t.id}),lv=+t.lvl||0,out=[];
    for(var j=i-1;j>=0&&lv>0;j--){var l=+ts[j].lvl||0;if(l<lv){out.push(ts[j]);lv=l}}return out}
  /* a task waits for (1) a hold zone that still has open items, or (2) a hold-point inspection request linked to it
     that has not passed yet. Both clear by themselves: close the items / pass the request → the task can start. */
  /** Hold-point requests that currently lock a plan task (011).
   *  out: the latest non-cancelled hold request per task_id whose status is not 'passed'
   *       (a re-request after a fail replaces the old one; same rule as answer_commitment on the server) */
  function reqHolds(){var O=window.__qcOnline;if(!O||!O.requests)return [];var last={};   /* the latest request per task decides (a re-request after a fail replaces it) */
    (O.requests()||[]).forEach(function(r){if(!r.hold||!r.task_id||r.status==='cancelled')return;var c=last[r.task_id];if(!c||String(r.created_at||'9')>String(c.created_at||''))last[r.task_id]=r});
    return Object.keys(last).map(function(k){return last[k]}).filter(function(r){return r.status!=='passed'})}
  /** Is plan task t (or a summary task above it) waiting for a hold point?
   *  in:  t = plan task row
   *  out: null (free) | {label, why, n, via, ch|req}: the first hold found walking up from t —
   *       a linked H request not passed yet, or a hold zone (hold_channel_id) with open items
   *  clears by itself: pass the request / close the zone's items; nothing is written */
  function heldBy(t){var list=[t].concat(ancestorsOf(t)),rq=reqHolds();
    for(var k=0;k<list.length;k++){
      var r=rq.filter(function(q){return q.task_id===list[k].id})[0];
      if(r)return {req:r,ch:{name:r.title},n:1,via:k?list[k]:null,label:'ใบขอตรวจ “'+r.title+'”',why:r.status==='failed'?'ตรวจไม่ผ่าน ต้องแก้แล้วขอตรวจใหม่':'รอผลตรวจ'+(r.scheduled_at?' นัด '+fmtDate(r.scheduled_at):'')};
      var c=list[k].hold_channel_id&&chById(list[k].hold_channel_id);if(!c)continue;
      var o=itemsIn(c.id).filter(function(x){return x.st.open});if(o.length)return {ch:c,n:o.length,via:k?list[k]:null,label:c.name,why:'ค้าง '+o.length+' รายการ'}}
    return null}
  function leafTs(ts,S){return ts.filter(function(t){return S.R[t.id]&&!S.R[t.id].sum})}
  /* % by value needs values: a plan with no BOQ value at all is weighted by working days instead (otherwise every
     percentage reads 0 however much work is done). effMode tells which one is really used. */
  function effMode(ts,S,mode){return C.weights(ts,S,mode).mode}
  /* “แผน” to measure against: the locked baseline when there is one (so moving the live plan cannot make the job look on
     time), else the live plan. C.earned(D, mode) gives both sides over the same work (added work is apart). */
  /** Planned % at date `at` to measure progress against: the locked baseline if one exists, else the live plan.
   *  in: D = planData() result, mode = 'dur'|'boq' weighting, at = 'YYYY-MM-DD'  out: 0..100 */
  function refPct(D,mode,at){return C.planAt(D,mode,at)}
  function refName(D){return D.BS?'แผนฐาน':'แผน'}
  /* of any set of tasks of a schedule (a zone's, a category's) */
  function pctOf(ts,S,mode,f){var W=C.weights(ts,S,mode);return W.total?leafTs(ts,S).reduce(function(m,t){return m+W.w[t.id]*f(t)},0)/W.total*100:0}
  function plannedPct(ts,S,mode,at){return pctOf(ts,S,mode,function(t){return S.frac(t.id,at)})}
  function actualPct(ts,S,mode){return pctOf(ts,S,mode,function(t){return (+t.pct||0)/100})}
  /* % of a summary row, weighted the same way as the total */
  function sumPct(D,t,mode){var blk=blockOf(D.ts,D.ts.indexOf(t)),W=D._w&&D._w.k===mode?D._w.v:(D._w={k:mode,v:C.weights(D.ts,D.S,mode)}).v,w=0,p=0;
    leafTs(blk,D.S).forEach(function(q){w+=W.w[q.id];p+=W.w[q.id]*(+q.pct||0)});return w?p/w:D.S.R[t.id].pct||0}
  function planMode(){var p=A.M.projects.filter(function(x){return x.id===A.M.project})[0]||{};return lsJ('qa-wt:'+A.M.project,p.weighting||'boq')}
  /* A13 contract — S-curve: full card width, title on top, month ticks, % every 25, short colour keys, the figures and the
   *  date they are for, tap / hover anywhere on the chart for that day's values.
   *  lines: แผนฐาน (locked baseline; without one the plan, blue) · คาดการณ์ (dotted, from today: what is left at its
   *  forecast dates) · ทำได้จริง (green: the daily record when the server keeps one, else estimated from dates and %). */
  function scurve(D,mode){
    var ts=D.ts,S=D.S;if(!leafTs(ts,S).length)return null;
    var s=S.start,e=maxD(S.finish,D.F.finish);if(D.BS){if(D.BS.start<s)s=D.BS.start;e=maxD(e,D.BS.finish)}var n=Math.max(1,dDiff(e,s)),td=today();
    if(td<S.start)return el('div',{class:'qp-sc qp-sc-empty','data-sc-empty':'1'},el('b',null,'ความคืบหน้าสะสม (S-curve)'),el('span',null,'ยังไม่ถึงวันเริ่มงาน ('+fullD(S.start)+') · กราฟจะเริ่มแสดงเมื่อเริ่มงาน'));
    var narrow=window.innerWidth<760,ML=36,MR=10,MT=10,MB=24,W=narrow?400:1000,H=narrow?180:220,Wd=W-ML-MR,Hd=H-MT-MB;
    function px(d){return ML+Math.max(0,Math.min(1,dDiff(d,s)/n))*Wd}function py(p){return MT+Hd-Math.max(0,Math.min(100,p))/100*Hd}
    var recs=C.records(D,mode),rec=recs.length>0,STEPS=48,E=C.earned(D,mode),acNow=E.act,plNow=E.plan,tx=px(td),ty=py(acNow);
    function planAt(d){return C.planAt(D,mode,d)}function actAt(d){return C.actualAt(D,mode,d)}
    var pts=[],fpts=[[tx,ty]],apts=[],r0=rec?recs[0].day:'';
    for(var i=0;i<=STEPS;i++){var at=dAdd(s,Math.round(n*i/STEPS));pts.push([px(at),py(planAt(at))]);if(at>td&&at<=dAdd(D.F.finish,1))fpts.push([px(at),py(C.forecastAt(D,mode,at))]);
      if(at<td&&(!rec||at<r0))apts.push([px(at),py(actAt(at))])}
    if(D.F.finish>td)fpts.push([px(D.F.finish),py(100)]);fpts.sort(function(a,b){return a[0]-b[0]});
    recs.forEach(function(r){if(r.day>=s&&r.day<td)apts.push([px(r.day),py(r.pct)])});
    if(td>=s)apts.push([tx,ty]);
    function path(a){return a.map(function(p,i){return (i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)}).join(' ')}
    var NS='http://www.w3.org/2000/svg',svg=/** @type {SVGSVGElement} */(document.createElementNS(NS,'svg'));
    svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('role','img');svg.setAttribute('class','qp-sc-svg');
    svg.setAttribute('aria-label','เส้นความคืบหน้า: '+refName(D)+' '+plNow.toFixed(1)+'% ทำได้จริง '+acNow.toFixed(1)+'%');
    function add(tag,a,txt){var x=document.createElementNS(NS,tag);Object.keys(a).forEach(function(k){x.setAttribute(k,a[k])});if(txt!=null)x.textContent=txt;svg.appendChild(x);return x}
    [0,25,50,75,100].forEach(function(g){add('line',{x1:ML,y1:py(g),x2:W-MR,y2:py(g),stroke:'currentColor','stroke-opacity':g%50?'.07':'.14'});add('text',{x:ML-6,y:py(g)+4,'text-anchor':'end','font-size':'11',fill:'currentColor','fill-opacity':'.6'},g+'%')});
    /* month ticks (every 2nd / 3rd month on long projects) */
    var months=[],d0=dObj(s);d0.setDate(1);if(dIso(d0)<s)d0.setMonth(d0.getMonth()+1);
    while(dIso(d0)<=e){months.push(dIso(d0));d0.setMonth(d0.getMonth()+1)}
    var every=months.length>14?3:months.length>8?2:1;
    months.forEach(function(m,k){var x=px(m);add('line',{x1:x,y1:MT,x2:x,y2:MT+Hd,stroke:'currentColor','stroke-opacity':'.06'});if(k%every)return;var dm=dObj(m);
      add('text',{x:x,y:H-8,'text-anchor':'middle','font-size':'11',fill:'currentColor','fill-opacity':'.65'},TH_MON[dm.getMonth()]+' '+String((dm.getFullYear()+543)%100).padStart(2,'0'))});
    add('path',{d:path(pts),fill:'none',stroke:'#2F5D9A','stroke-width':'2.5'});
    if(fpts.length>1)add('path',{d:path(fpts),fill:'none',stroke:'currentColor','stroke-opacity':'.6','stroke-dasharray':'3 4','stroke-width':'2','data-line':'forecast'});
    if(td>=s&&td<=e)add('line',{x1:tx,y1:MT,x2:tx,y2:MT+Hd,stroke:'#C2372E','stroke-dasharray':'4 4'});
    if(apts.length>1)add('path',{d:path(apts),fill:'none',stroke:'#1E7A46','stroke-width':'2.5'});
    if(td>=s)add('circle',{cx:tx,cy:ty,r:5,fill:'#1E7A46'});
    /* tap / hover: values of that day */
    var cur=add('line',{x1:0,y1:MT,x2:0,y2:MT+Hd,stroke:'currentColor','stroke-opacity':'.35',visibility:'hidden'});
    var hit=add('rect',{x:ML,y:MT,width:Wd,height:Hd,fill:'transparent','data-sc-hit':'1',style:'cursor:crosshair'});
    var tip=el('div',{class:'qp-sc-tip',hidden:true,role:'status'});
    function show(ev){var r=svg.getBoundingClientRect(),vx=(ev.clientX-r.left)*W/r.width;if(vx<ML||vx>W-MR){hide();return}
      var d=dAdd(s,Math.round((vx-ML)/Wd*n)),a=actAt(d),p=planAt(d);
      cur.setAttribute('x1',String(vx));cur.setAttribute('x2',String(vx));cur.setAttribute('visibility','visible');
      tip.hidden=false;tip.textContent=fmtDate(d)+' · '+refName(D)+' '+p.toFixed(1)+'%'+(a!=null?' · จริง '+a.toFixed(1)+'%':' · คาดการณ์ '+C.forecastAt(D,mode,d).toFixed(1)+'%');
      tip.style.left=Math.max(0,Math.min(r.width-180,(ev.clientX-r.left)-90))+'px'}
    function hide(){tip.hidden=true;cur.setAttribute('visibility','hidden')}
    hit.addEventListener('pointermove',show);hit.addEventListener('pointerdown',show);hit.addEventListener('pointerleave',hide);
    var g=E.gap,started=td>=s;
    var head=el('div',{class:'qp-sc-hd'},el('b',null,'ความคืบหน้าสะสม (S-curve)'),
      started?el('div',{class:'qp-sc-now'},'ข้อมูลถึง '+fullD(td)+': ',el('span',null,'ควรได้ '+plNow.toFixed(1)+'%'),' · ',el('span',{class:'act'},'ทำได้ '+acNow.toFixed(1)+'%'),' · ',el('span',{class:g<0?'bad':'good'},(g<0?'ช้า ':'เร็ว ')+Math.abs(g).toFixed(1)+'%')):null);
    var key=el('div',{class:'qp-sc-key'});
    key.appendChild(el('span',null,el('i',{style:'background:#2F5D9A'}),D.BS?baseName(D.base,D.bases)+(D.base.approved_at?' ('+fmtDate(D.base.approved_at)+')':''):'แผน (ยังไม่ล็อกแผนฐาน)'));
    key.appendChild(el('span',null,el('i',{class:'dot'}),'คาดการณ์ (เสร็จ '+fmtDate(D.F.finish)+')'));
    key.appendChild(el('span',{'data-actual':rec?'record':'estimate'},el('i',{style:'background:#1E7A46'}),rec?'ทำได้จริงจากบันทึกรายวัน ('+recs.length+' วัน)':'ทำได้จริง (ประมาณจาก % ปัจจุบัน)'));
    key.appendChild(el('span',null,el('i',{class:'today'}),'วันนี้'));
    return el('div',{class:'qp-sc'},head,el('div',{class:'qp-sc-plot'},svg,tip),key);
  }
  /* test hooks (item 19): the S-curve from given plan data */
  window.__qcPlanTest={data:function(){return planData()},curve:function(D,m){return scurve(D,m)}};
  /* item 20: import a plan (MS Project XML / Excel / CSV), appended after the current plan */
  function importSheet(D,done){
    sheet('นำเข้าแผนงาน',function(box,close){
      box.appendChild(el('p',{style:'margin:0;font-size:13px;color:var(--qa-mu)'},'Microsoft Project: บันทึกเป็น XML (File → Save As → XML) · Excel/CSV: แถวแรกเป็นหัวตาราง ชื่องาน, ระดับ, ระยะเวลา, เริ่ม, งานก่อนหน้า, มูลค่า, % (มีแค่ “ชื่องาน” ก็ได้)'));
      var inp=el('input',{type:'file',accept:'.xml,.xlsx,.csv,.txt',id:'qa-plan-import','aria-label':'ไฟล์แผนงาน'}),pv=el('div',{role:'status'}),go=el('button',{type:'button',class:'qa-btn pri big',disabled:true},'นำเข้า');
      var got=null;
      inp.addEventListener('change',function(){var f=inp.files&&inp.files[0];if(!f)return;pv.textContent='กำลังอ่าน…';go.disabled=true;
        window.QCPlanImport.parse(f).then(function(r){got=r;pv.textContent='';
          pv.appendChild(el('b',null,r.source+': '+r.rows.length+' งาน'+(r.rows.some(function(x){return x._preds.length})?' · มีความสัมพันธ์งานก่อนหน้า':'')));
          pv.appendChild(el('ul',{style:'margin:6px 0;padding-left:18px;font-size:13px'},r.rows.slice(0,8).map(function(x){return el('li',{style:'padding-left:'+(x.lvl*12)+'px'},x.name+' · '+x.dur+' วัน')})));
          if(r.rows.length>8)pv.appendChild(el('div',{class:'qa-sm'},'… และอีก '+(r.rows.length-8)+' งาน'));
          if(r.warnings.length)pv.appendChild(el('div',{class:'qa-note warn',style:'font-size:13px'},r.warnings.slice(0,5).join(' · ')));
          go.disabled=!r.rows.length;go.textContent='เพิ่ม '+r.rows.length+' งานต่อท้ายแผน';
        },function(e){pv.textContent='อ่านไฟล์ไม่ได้: '+((e&&e.message)||'')})});
      go.addEventListener('click',function(){if(!got)return;go.disabled=true;go.textContent='กำลังบันทึก…';
        var pos=(D.ts.reduce(function(m,t){return Math.max(m,+t.position||0)},0))+10,nid=function(){return 'pt_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)};
        got.rows.forEach(function(x){x._id=nid()});
        var rows=got.rows.map(function(x,i){var preds=x._preds.map(function(p){return {id:p.to._id,type:p.type,lag:p.lag}});
          return {id:x._id,name:x.name.slice(0,200),lvl:x.lvl,dur:x.dur,position:pos+i*10,pct:x.pct,weight:x.weight,preds:preds,
            cons:x.start&&!preds.length?{type:'SNET',date:x.start}:{type:'ASAP'},astart:x.pct>0&&x.start?x.start:null,channel_id:null,hold_channel_id:null}});
        saveRows(rows).then(function(){close();flash('นำเข้า '+rows.length+' งานแล้ว');done()},function(e){go.disabled=false;go.textContent='ลองอีกครั้ง';flash('บันทึกไม่สำเร็จ: '+((e&&e.message)||''))});
      });
      box.append(inp,pv,go);
    });
  }
  /* baselines are numbered from 0 (the first plan agreed on) */
  function baseNo(b,all){if(b.no!=null)return +b.no;var i=(all||[]).indexOf(b);return i>=0&&all.length<5?all.length-1-i:null}
  function baseName(b,all){var n=baseNo(b,all);return 'แผนฐาน'+(n==null?'':' ฉบับที่ '+n)}
  function slipOf(D){var c=D.S.cal;return D.BS?c.iFinish(D.F.finish)-c.iFinish(D.BS.finish):0}
  function finText(D){var k=slipOf(D);return 'คาดว่าเสร็จ '+fmtDate(D.F.finish)+(D.BS?' · แผนฐาน '+fmtDate(D.BS.finish)+(k?' ('+(k>0?'ช้ากว่า ':'เร็วกว่า ')+Math.abs(k)+' วันทำงาน)':''):'')}
  /* work added after the baseline was locked: said apart, never mixed into “ช้า/เร็ว” */
  function voText(D,mode){var v=C.scope(D,mode).vo;return v?'งานเพิ่มหลังล็อกแผนฐาน (VO) '+v.n+' งาน'+(v.mode==='boq'&&v.value?' · '+Math.round(v.value).toLocaleString('th-TH')+' บาท':'')+' · ทำได้ '+v.pct.toFixed(1)+'% (ไม่รวมใน % ข้างบน)':''}
  function progressCard(pad){
    var box=el('div',{class:'qa-card',style:'padding:12px 14px;display:flex;flex-direction:column;gap:8px'});pad.appendChild(box);
    box.appendChild(el('b',null,'ความคืบหน้าตามแผน'));
    planData().then(function(D){var ts=D.ts;
      if(!ts.length){box.appendChild(el('span',{style:'color:var(--qa-mu)'},'ยังไม่มีแผนงาน · เพิ่มได้ที่ “แผนงาน”'));return}
      var mode=planMode(),E=C.earned(D,mode),pl=E.plan,ac=E.act,gap=E.gap,al=PRO.msAlert(D);
      if(al)box.appendChild(al);
      if(today()<D.S.start&&ac===0){   /* not started yet: no "ahead of plan" (review #11) */
        box.append(el('span',null,'ยังไม่ถึงวันเริ่มงาน · เริ่ม '+fmtDate(D.S.start)+' · คาดว่าเสร็จ '+fmtDate(D.S.finish)+' ('+D.S.days+' วันทำงาน)'),el('a',{href:'#/plan',class:'qa-btn sm'},'เปิดแผนงาน'));return}
      box.append(el('div',{style:'display:flex;gap:16px;flex-wrap:wrap'},el('span',null,refName(D)+' ',el('b',null,pl.toFixed(1)+'%')),el('span',null,'ทำได้ ',el('b',null,ac.toFixed(1)+'%')),
        el('span',{style:'color:'+(gap<-5?'var(--qa-red)':gap<0?'var(--qa-ora)':'var(--qa-grn)')},(gap>=0?'เร็วกว่า':'ช้ากว่า')+refName(D)+' '+Math.abs(gap).toFixed(1)+'%')),
        el('span',{style:'font-size:13px'},finText(D)),
        el('span',{style:'font-size:13px;color:var(--qa-mu)'},'คิด % จาก'+(effMode(ts,D.S,mode)!==mode?' (ยังไม่มีมูลค่างาน) ':'')+(effMode(ts,D.S,mode)==='days'?'จำนวนวันทำงาน':'มูลค่าตาม BOQ')+(D.base?' · '+baseName(D.base,D.bases)+' อนุมัติ '+fmtDate(D.base.approved_at):' · ยังไม่มีแผนฐาน')));
      var vt=voText(D,mode);if(vt)box.appendChild(el('span',{style:'font-size:13px','data-vo':'1'},vt));
      var sv=scurve(D,mode);if(sv)box.appendChild(sv);
      if(planOn())box.appendChild(el('a',{href:'#/plan',class:'qa-btn sm'},'เปิดแผนงาน'));
    }).catch(function(){box.appendChild(el('span',{style:'color:var(--qa-mu)'},'โหลดแผนงานไม่สำเร็จ'))});
  }

  /* --- the Gantt view --- */
  var QP_ZOOM={day:{px:30,label:'รายวัน'},week:{px:12,label:'รายสัปดาห์'},month:{px:4,label:'รายเดือน'},fit:{px:0,label:'ทั้งโครงการ (พอดีจอ)'}};
  function fullD(iso){var d=dObj(iso);return d.getDate()+' '+TH_MON[d.getMonth()]+' '+(d.getFullYear()+543)}
  /* A8: constraint names in field language (MS Project's in the option tooltip) */
  var CONS_TH={ASAP:'ตามงานก่อนหน้า',SNET:'เริ่มไม่ก่อน…',SNLT:'เริ่มไม่หลัง…',FNET:'เสร็จไม่ก่อน…',FNLT:'ต้องเสร็จภายใน…',MSO:'ต้องเริ่มวันที่…',MFO:'ต้องเสร็จวันที่…',ALAP:'ช้าที่สุดที่ทำได้'};
  var TH_MON=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'],TH_DOW=['อา','จ','อ','พ','พฤ','ศ','ส'];
  function dObj(iso){return new Date(iso+'T00:00:00')}
  function shortD(iso){if(!iso)return '';var d=dObj(iso);return d.getDate()+' '+TH_MON[d.getMonth()]+' '+String(d.getFullYear()+543).slice(-2)}
  function qpState(){return lsJ('qa-qp:'+A.M.project,{zoom:'fit',cols:'',fold:{},sel:''})}
  function qpSave(st){lsSJ('qa-qp:'+A.M.project,st)}
  /* descendants of a row (by outline) */
  function blockOf(ts,i){var lv=+ts[i].lvl||0,j=i+1;while(j<ts.length&&(+ts[j].lvl||0)>lv)j++;return ts.slice(i,j)}
  /* save the rows whose order or level changed */
  function saveRows(rows){var p=Promise.resolve();rows.forEach(function(r){p=p.then(function(){return A.W.savePlanTask(r)})});return p}
  /* plan automation (whoever may edit the plan, when the app sees the change):
     - a report linked to a task → the task has started (actual start = first report date)
     - a task set “เสร็จเองเมื่อตรวจผ่าน” → 100% + actual finish when all its linked report items are passed/closed,
       or its latest hold-point request passed */
  var autoT=null,autoAt=0;
  function planAutoSoon(){if(!can('pl_edit'))return;clearTimeout(autoT);autoT=setTimeout(planAuto,Math.max(1500,5000-(Date.now()-autoAt)))}
  /** Plan updates that follow from inspections (runs for users with pl_edit, ≥5 s apart, after renders).
   *  writes, per leaf task:
   *   - actual start = date of its first linked report, if it has none yet
   *   - if det.auto==='insp' and pct<100: pct=100 + actual finish = the day the last item passed or was closed
   *     (QCPlanCalc.passedOn), or the day its latest hold request passed; never while a hold point is open
   *  never lowers progress or clears dates; returns a promise (saved rows) */
  function planAuto(){autoAt=Date.now();if(!can('pl_edit'))return Promise.resolve();
    return planData().then(function(D){var rows=[],msg=[],td=today(),O=window.__qcOnline,rq=O&&O.requests?O.requests()||[]:[];
      D.ts.forEach(function(t){var x=D.S.R[t.id];if(!x||x.sum)return;var lr=linkedReports(t.id),ch={};
        if(lr.length&&!t.astart){var d0=lr.map(function(d){return d.data.meta.date||''}).filter(Boolean).sort()[0]||td;ch.astart=d0>td?td:d0}
        if(t.det&&t.det.auto==='insp'&&(+t.pct||0)<100){
          /* finished on the day the inspection passed, not the day this app was opened; “ไม่เกี่ยวข้อง” items need nothing,
             items carried to a newer report count by where they ended up; a hold point still open keeps it unfinished */
          var done=heldBy(t)?null:C.passedOn(lr.map(function(d){return {date:d.data.meta.date||'',items:(d.data.items||[]).filter(function(it){return !blankRow(it)})}}),function(to){
            var k=to.indexOf('.'),d=A.M.docs.filter(function(x){return x.id===to.slice(0,k)})[0],it=d&&(d.data.items||[]).filter(function(i){return i.id===to.slice(k+1)})[0];return it?{it:it,date:d.data.meta.date||''}:null});
          var mine=rq.filter(function(r){return r.task_id===t.id&&r.status!=='cancelled'}).sort(function(a,b){return String(a.created_at||'9')<String(b.created_at||'9')?1:-1})[0];
          if(!done&&mine&&mine.status==='passed'&&!heldBy(t))done=mine.result_at?dIso(new Date(mine.result_at)):td;
          if(done){if(done>td)done=td;ch.pct=100;ch.afinish=done;var a0=t.astart||ch.astart;if(!a0||a0>done)ch.astart=done;msg.push(t.name+' เสร็จ (ตรวจผ่าน '+fmtDate(done)+')')}}
        if(Object.keys(ch).length){if(ch.astart&&!ch.pct)msg.push(t.name+' เริ่มแล้ว (มีรายงานตรวจ)');rows.push(rowOf(Object.assign({},t,ch)))}});
      if(!rows.length)return;
      return saveRows(rows).then(function(){flash('อัปเดตแผนงานอัตโนมัติ: '+msg.slice(0,2).join(' · ')+(msg.length>2?' และอีก '+(msg.length-2):''));if(A.route.name==='plan'||A.route.name==='overview')render()},function(){});
    }).catch(function(e){try{console.warn('planAuto',e&&e.message)}catch(x){}})}
  function detOf(t){var d=t&&(t.det||((t.preds||[]).filter(function(p){return p&&p.$d})[0]||{}).$d);if(!d)return null;var o={};['cat','resp','unit','qty','note','auto'].forEach(function(k){if(d[k]!=null&&d[k]!=='')o[k]=d[k]});return Object.keys(o).length?o:null}
  /* milestone type / amount and the ready-to-start checks ride inside preds as {"$p": {...}} (no schema change) */
  function extOf(t){var d=t&&(t.ext||((t.preds||[]).filter(function(p){return p&&p.$p})[0]||{}).$p);if(!d)return null;var o={};['mst','amt','apc','rdy'].forEach(function(k){if(d[k]!=null&&d[k]!=='')o[k]=d[k]});if(o.rdy&&!Object.keys(o.rdy).length)delete o.rdy;return Object.keys(o).length?o:null}
  function packed(t){var a=[],d=detOf(t),e=extOf(t);if(d)a.push({$d:d});if(e)a.push({$p:e});return a}
  function rowOf(t){return {id:t.id,name:t.name,wbs:t.wbs||'',start:t.start||null,dur:Math.max(0,Math.round(+t.dur||0)),weight:+t.weight||0,pct:+t.pct||0,preds:(t.preds||[]).filter(function(p){return p&&!p.$x&&!p.$d&&!p.$p}).concat(packed(t)),
    channel_id:t.channel_id||null,hold_channel_id:t.hold_channel_id||null,position:t.position||0,lvl:+t.lvl||0,cons:t.cons||null,astart:t.astart||null,afinish:t.afinish||null}}
  function renumber(ts){return ts.map(function(t,i){var r=rowOf(t);r.position=(i+1)*10;return r})}

  /* ---------- QC status matrix (design doc 13 Dec 2569, screen 1): rows = zones, columns = work categories ----------
     One cell = what is known about that category on that floor: its plan tasks and the report items filed there.
     State, most urgent first: มีจุดค้าง (open items) · รอตรวจ (a hold point not passed) · กำลังทำ · ผ่าน · ยังไม่เริ่ม. */
  var MX_ST={late:['เลยกำหนด','#B42318','#FEE4E2'],open:['มีจุดค้าง','#B54708','#FEF0C7'],hold:['รอตรวจ (H)','#6941C6','#EBE9FE'],doing:['กำลังทำ','#175CD3','#D1E9FF'],done:['ผ่าน','#067647','#DCFAE6'],todo:['ยังไม่เริ่ม','var(--qa-mu)','var(--qa-soft)']};
  function mxCells(D){var W=window.QCU&&QCU.WORK,norm=function(c){return W?W.norm(c):c},M=A.M,cells={},cats={};
    var zones=M.channels.filter(function(c){return c.kind==='zone'});
    function cell(zid,cat){var k=zid+'|'+cat;cats[cat]=1;return cells[k]=cells[k]||{zid:zid,cat:cat,tasks:[],items:[],held:0}}
    (D?D.ts:[]).forEach(function(t){var x=D.S.R[t.id];if(!x||x.sum)return;var info=taskInfo(t),z=zones.filter(function(c){return c.name===info.zone})[0];if(!z||!info.cat)return;
      var c=cell(z.id,norm(info.cat));c.tasks.push({t:t,x:x,pct:+t.pct||0});if(heldBy(t))c.held++});
    M.items.forEach(function(it){if(!it.it.cat||!it.ch||it.ch==='__nozone')return;if(it.st.k==='none'||it.st.k==='carried')return;cell(it.ch,norm(it.it.cat)).items.push(it)});
    Object.keys(cells).forEach(function(k){var c=cells[k],open=c.items.filter(function(i){return i.st.open});
      c.open=open.length;c.late=open.filter(function(i){return i.st.late}).length;
      var allDone=c.tasks.length?c.tasks.every(function(o){return o.pct>=100}):c.items.length>0&&!c.open;
      c.st=c.late?'late':c.open?'open':c.held&&!allDone?'hold':allDone?'done':(c.items.length||c.tasks.some(function(o){return o.pct>0}))?'doing':'todo'});
    var order=W?W.cats:[];
    return {zones:zones,cats:Object.keys(cats).sort(function(a,b){var i=order.indexOf(a),j=order.indexOf(b);return (i<0?99:i)-(j<0?99:j)||a.localeCompare(b,'th')}),cells:cells}}
  VIEWS.matrix=function(){
    A.mainEl.appendChild(A.header('ตารางสถานะ QC','ชั้น/โซน × หมวดงาน · แตะช่องเพื่อดูงานและจุดค้าง',{back:'#/overview'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    var legend=el('div',{class:'qa-chips',style:'flex-wrap:wrap'});Object.keys(MX_ST).forEach(function(k){var s=MX_ST[k];legend.appendChild(el('span',{class:'qa-pill',style:'background:'+s[2]+';color:'+s[1]},s[0]))});pad.appendChild(legend);
    var box=el('div',{class:'qa-mx-wrap'},el('p',{class:'qa-empty'},'กำลังโหลด…'));pad.appendChild(box);
    (planOn()?planData():Promise.resolve(null)).then(function(D){return D},function(){return null}).then(function(D){
      var m=mxCells(D);box.textContent='';
      if(!m.zones.length||!m.cats.length){box.appendChild(el('p',{class:'qa-empty'},m.zones.length?'ยังไม่มีงานในแผนหรือรายการตรวจที่ระบุหมวดงาน':'ยังไม่มีชั้น/โซนในโครงการ'));return}
      var W=window.QCU&&QCU.WORK,tb=el('table',{class:'qa-mx',role:'grid','aria-label':'สถานะ QC ตามชั้นและหมวดงาน'}),hr=el('tr',null,el('th',{scope:'col'},'ชั้น / โซน'));
      m.cats.forEach(function(c){hr.appendChild(el('th',{scope:'col',title:c},el('span',{class:'qa-mx-code'},W?W.code(c):''),el('span',{class:'qa-mx-cat'},c)))});tb.appendChild(el('thead',null,hr));
      var bd=el('tbody');m.zones.forEach(function(z){var tr=el('tr',null,el('th',{scope:'row'},z.name));
        m.cats.forEach(function(c){var x=m.cells[z.id+'|'+c];if(!x){tr.appendChild(el('td',{class:'qa-mx-none','aria-label':z.name+' · '+c+' · ไม่มีงาน'}));return}
          var s=MX_ST[x.st],b=el('button',{type:'button',class:'qa-mx-c','data-st':x.st,'data-zone':z.name,'data-cat':c,style:'background:'+s[2]+';color:'+s[1],'aria-label':z.name+' · '+c+' · '+s[0]+(x.open?' · ค้าง '+x.open:'')},
            x.open?String(x.open):x.st==='done'?ic('check',16):x.st==='hold'?ic('lock',14):'');
          b.addEventListener('click',function(){mxSheet(z,c,x)});tr.appendChild(el('td',null,b))});bd.appendChild(tr)});
      tb.appendChild(bd);box.appendChild(tb);
    }).catch(function(e){box.textContent='';box.appendChild(el('p',{class:'qa-empty'},'โหลดตารางไม่สำเร็จ'));try{console.error(e)}catch(_){}});
  };
  function mxSheet(z,c,x){sheet(z.name+' · '+c,function(box,close){var s=MX_ST[x.st],b=el('div',{style:'display:flex;flex-direction:column;gap:8px'});
    b.appendChild(el('p',{style:'margin:0'},el('span',{class:'qa-pill',style:'background:'+s[2]+';color:'+s[1]},s[0]),' ',x.tasks.length+' งานในแผน · '+x.items.length+' รายการตรวจ'+(x.open?' · ค้าง '+x.open:'')));
    x.tasks.forEach(function(o){b.appendChild(el('div',{class:'qa-row',style:'cursor:default'},ic('plan',18),el('span',{style:'flex:1'},el('b',null,o.t.name),el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},fmtDate(o.x.es)+' – '+fmtDate(o.x.ef)+' · '+Math.round(o.pct)+'%'+(heldBy(o.t)?' · รอตรวจ':'')))))});
    x.items.filter(function(i){return i.st.open}).forEach(function(i){var a=el('a',{class:'qa-row',href:'#/t/'+encodeURIComponent(i.doc.id)+'/'+encodeURIComponent(i.it.id),style:'text-decoration:none;color:inherit',onclick:close},ic('warn',18),el('span',{style:'flex:1'},el('b',null,i.it.chk||i.it.note||'รายการตรวจ'),el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},(i.it.loc||'')+' · '+i.st.label)));b.appendChild(a)});
    if(can('ins_create')){var nb=el('button',{type:'button',class:'qa-btn pri'},ic('plus',18),'เริ่มตรวจ '+c+' · '+z.name);
      nb.addEventListener('click',function(){close();var t=x.tasks.filter(function(o){return o.pct<100})[0]||x.tasks[0];if(t)A.newReportFor(t.t);else A.newReport(z.id)});b.appendChild(nb)}
    var cb=el('button',{type:'button',class:'qa-btn'},'ปิด');cb.addEventListener('click',close);b.appendChild(cb);box.appendChild(b)})}
  VIEWS.plan=function(tab){
    if(!planOn()){A.mainEl.appendChild(el('div',{class:'qa-pad'},el('p',{class:'qa-empty'},'บัญชีนี้ไม่ได้ใช้แผนงาน · ถ้าต้องอัปเดตความคืบหน้า ขอให้ผู้ดูแลโครงการเพิ่มสิทธิ์ “อัปเดตความคืบหน้า”'),el('a',{href:'#/',class:'qa-btn'},'กลับหน้าแรก')));return}
    tab=tab||'master';
    var st=qpState();
    A.mainEl.appendChild(header('แผนงาน','ตาราง + แกนต์ · นับวันทำงาน',{back:'#/'}));
    var tl=el('div',{role:'tablist','aria-label':'มุมมองแผน',class:'qp-tabs'});
    [['master','แผนหลัก'],['curve','S-Curve'],['ms','หมุดหมาย'],['3w','แผนล่วงหน้า'],['week','สัปดาห์นี้']].forEach(function(x){tl.appendChild(el('a',{role:'tab',href:'#/plan/'+x[0],'aria-selected':tab===x[0]?'true':'false',class:'qa-chip'+(tab===x[0]?' on':'')},x[1]))});
    A.mainEl.appendChild(tl);
    if(PRO.TABS[tab]){var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
      (function fill(){viewData().then(function(D){pad.textContent='';PRO.TABS[tab](pad,D,fill)}).catch(function(e){pad.appendChild(el('p',{class:'qa-empty'},'โหลดแผนไม่สำเร็จ: '+e.message))})})();return}
    var wrap=el('div',{class:'qp-wrap'});A.mainEl.appendChild(wrap);
    /* phones and narrow tablets: a read-only summary first (decision 9.1: the full editor is for a wide screen);
       the Gantt stays one tap away, view-only */
    var narrow=window.innerWidth<900;
    viewData().then(function(D){if(narrow&&tab==='3w')PRO.lookList(wrap,D);else if(narrow&&!st.roGantt)planSummary(wrap,D,tab,st);else if(narrow)planList(wrap,D,tab,st);else drawPlan(wrap,D,tab,st,{})}).catch(function(e){wrap.appendChild(el('p',{class:'qa-empty'},'โหลดแผนไม่สำเร็จ: '+e.message))});
  };
  /* the plan page may compare with an older baseline (มุมมองบนเครื่องนี้); everywhere else the latest one counts */
  function viewData(){return planData().then(function(D){var k=qpState().bl,b=k&&D.bases.filter(function(x){return String(x.id)===String(k)})[0];return b&&b!==D.base?useBase(D,b):D})}
  function planSummary(wrap,D,tab,st){
    wrap.textContent='';
    var sc=el('div',{class:'qa-scroll'}),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);wrap.appendChild(sc);
    var ts=D.ts,S=D.S,R=S.R,mode=planMode(),lv=leafTs(ts,S);
    pad.appendChild(el('div',{class:'qa-note info',style:'padding:10px 12px;border-radius:10px;background:var(--qa-soft);font-size:14px'},'แก้แผน ย้ายลำดับ และเส้นทางงาน ใช้บนคอมหรือแท็บเล็ตแนวนอน · บนมือถือดูสรุปความคืบหน้า และอัปเดต % งานของคุณได้'));
    if(!ts.length){pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีงานในแผน'));return}
    var al=PRO.msAlert(D);if(al)pad.appendChild(al);
    var E=C.earned(D,mode),pl=E.plan,ac=E.act,gap=E.gap,before=today()<S.start&&ac===0;
    var card=el('div',{class:'qa-card',style:'padding:12px 14px;display:flex;flex-direction:column;gap:6px'});pad.appendChild(card);
    card.appendChild(el('b',null,'ความคืบหน้ารวม'));
    if(before)card.appendChild(el('span',null,'ยังไม่ถึงวันเริ่มงาน · เริ่ม '+fmtDate(S.start)));
    else card.appendChild(el('div',{style:'display:flex;gap:14px;flex-wrap:wrap;font-size:15px'},el('span',null,refName(D)+' ',el('b',null,pl.toFixed(1)+'%')),el('span',null,'ทำได้ ',el('b',null,ac.toFixed(1)+'%')),
      el('span',{style:'color:'+(gap<-5?'var(--qa-red)':gap<0?'var(--qa-ora)':'var(--qa-grn)')},(gap>=0?'เร็วกว่า':'ช้ากว่า')+refName(D)+' '+Math.abs(gap).toFixed(1)+'%')));
    if(!D.BS&&!before)card.appendChild(el('span',{style:'font-size:13px;color:var(--qa-mu)'},'ยังไม่ได้ล็อกแผนฐาน · เทียบกับแผนปัจจุบันซึ่งแก้ได้ ล็อกแผนฐานเพื่อวัดผลจริง'));
    card.appendChild(el('span',{style:'font-size:14px'},finText(D)));
    function list(title,rows,why){if(!rows.length)return;
      var c=el('div',{class:'qa-card'});rows.slice(0,12).forEach(function(t){var x=R[t.id],h=heldBy(t);
        var b=el('button',{type:'button',class:'qa-row',style:'width:100%;text-align:left;background:none;border:0;color:inherit'},el('span',{style:'flex:1;min-width:0'},el('b',null,x.out+' '+t.name),
          el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},shortD(x.es)+' – '+shortD(x.ef)+' · '+Math.round(+t.pct||0)+'%'+(h?' · รอจุดหยุดตรวจ '+h.label:''))),el('span',{class:'qa-pill qa-p-bad'},why(t,x)));
        b.addEventListener('click',function(){taskSheet(t,D,function(){planData().then(function(D2){planSummary(wrap,D2,tab,qpState())})},{ro:true})});c.appendChild(b)});
      pad.append(el('div',{class:'qa-sec'},el('span',null,title+' ('+rows.length+')')),c)}
    list('งานวิกฤตที่ช้ากว่าแผน',lv.filter(function(t){var x=R[t.id];return x.crit&&!x.done&&(x.late||x.lateFinish||x.slip>0||x.tf<0)}),function(t,x){return x.slip?'ช้า '+x.slip+' วัน':x.lateFinish?'เลยกำหนดเสร็จ':'ยังไม่เริ่ม'});
    list('ควรเริ่มแล้วแต่ยัง 0%',lv.filter(function(t){var x=R[t.id];return x.late&&!x.crit}),function(){return 'ยังไม่เริ่ม'});
    var now=lv.filter(function(t){var x=R[t.id];return !x.done&&x.es<=today()&&x.ef>=today()});
    if(now.length){var c2=el('div',{class:'qa-card'});now.slice(0,15).forEach(function(t){var x=R[t.id];var b=el('button',{type:'button',class:'qa-row',style:'width:100%;text-align:left;background:none;border:0;color:inherit'},
        el('span',{style:'flex:1;min-width:0'},el('b',null,x.out+' '+t.name),el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},'ถึง '+shortD(x.ef))),el('span',{class:'qa-pill qa-p-mu'},Math.round(+t.pct||0)+'%'));
      b.addEventListener('click',function(){taskSheet(t,D,function(){planData().then(function(D2){planSummary(wrap,D2,tab,qpState())})},{ro:true})});c2.appendChild(b)});
      pad.append(el('div',{class:'qa-sec'},el('span',null,'งานที่ควรทำอยู่ตอนนี้ ('+now.length+')')),c2)}
    var g=el('button',{type:'button',class:'qa-btn big',style:'margin-top:8px'},'ดูทุกงาน');
    g.addEventListener('click',function(){var q=qpState();q.roGantt=true;qpSave(q);planList(wrap,D,tab,q)});pad.appendChild(g);
  }
  /* design doc 13 Dec 2569 (screen 3) — the plan by work category: category › floor › task, read-only rows in the
   *  phone-list style (name, %, bar on the project's time span with today's line, dates, "ช้า n วัน"); a tap opens the
   *  task window (progress only). The 3-week tab keeps its window. The editable table is not touched. */
  function planByCat(D,tab,reopen){
    var W=QCU.WORK,ts=D.ts,S=D.S,R=S.R,td=today(),by={},from=tab==='3w'?monday(td):null,to=from&&dAdd(from,20);
    leafTs(ts,S).forEach(function(t){var x=R[t.id];if(from&&(x.ef<from||x.es>to||(+t.pct||0)>=100))return;
      var i=taskInfo(t),c=i.cat?W.norm(i.cat):'',z=i.zone||'';(by[c]=by[c]||{})[z]=(by[c][z]||[]).concat([t])});
    var zs=A.M.channels.filter(function(c){return c.kind==='zone'}).map(function(c){return c.name});
    function ord(list,a,b){var i=a?list.indexOf(a):999,j=b?list.indexOf(b):999;if(i<0)i=998;if(j<0)j=998;return i-j||a.localeCompare(b,'th')}
    var s0=S.start,n=Math.max(1,dDiff(S.finish,s0)),pos=function(d){return Math.max(0,Math.min(100,dDiff(d,s0)/n*100))};
    var list=el('div',{class:'qp-list qp-bycat',role:'list','aria-label':'งานตามหมวดงาน'});
    var cats=Object.keys(by).sort(function(a,b){return ord(W.cats,a,b)});
    if(!cats.length)list.appendChild(el('p',{class:'qa-empty'},'ไม่มีงานในช่วงนี้'));
    cats.forEach(function(c){var zk=Object.keys(by[c]).sort(function(a,b){return ord(zs,a,b)}),all=[];zk.forEach(function(z){all=all.concat(by[c][z])});
      var avg=Math.round(all.reduce(function(s,t){return s+(+t.pct||0)},0)/all.length);
      list.appendChild(el('div',{class:'qp-cat-h',role:'heading','aria-level':'3','data-cat':c||'-'},W.code(c)?el('span',{class:'qa-catcode'},W.code(c)):null,el('span',{class:'qp-cat-name'},c||'ไม่ระบุหมวดงาน'),el('span',{class:'qp-cat-n'},all.length+' งาน · '+avg+'%')));
      zk.forEach(function(z){list.appendChild(el('div',{class:'qp-cat-z','data-zone':z||'-'},QCU.ic('zone',14),z||'ไม่ระบุชั้น/โซน'));
        by[c][z].forEach(function(t){var x=R[t.id],pc=Math.round(+t.pct||0),slip=x.slip>0?x.slip:(x.lateFinish&&!x.done?Math.max(1,dDiff(td,x.ef)):0);
          var b=el('button',{type:'button',role:'listitem',class:'qp-li'+(x.crit&&!x.done?' crit':''),'data-id':t.id});
          b.append(el('div',{class:'qp-li-t'},el('span',{class:'qp-li-n'},x.out+' ',x.ms?QCU.ic('diamond',12):null,(x.ms?' ':'')+t.name),el('b',{class:'qp-li-p'+(!pc&&x.es<=td&&!x.done?' zero':'')},pc+'%')),
            el('div',{class:'qp-li-bar'},el('span',{class:'qp-li-now',style:'left:'+pos(td)+'%'}),el('span',{class:'qp-li-b',style:'left:'+Math.min(98.5,pos(x.es))+'%;width:'+Math.max(1.5,pos(dAdd(x.ef,1))-Math.min(98.5,pos(x.es)))+'%'},el('i',{style:'width:'+pc+'%'}))),
            el('div',{class:'qp-li-m'},shortD(x.es)+' – '+shortD(x.ef),slip?el('span',{class:'bad'},' · ช้า '+slip+' วัน'):null,heldBy(t)?' · รอตรวจ':null));
          b.addEventListener('click',function(){taskSheet(t,D,reopen,{ro:true})});list.appendChild(b)})})});
    return list}
  /* A14 contract — phones: every task as a row (name, %, an 8px bar placed on the whole project's time span with today's
   *  line, dates and "ช้า n วัน"); summary rows fold; chips ทั้งหมด / สัปดาห์นี้ / ช้า / วิกฤต; tapping a row opens the task
   *  window on its progress tab (anyone with pl_progress can update %; structure is edited on a wide screen). */
  function planList(wrap,D,tab,st){
    wrap.textContent='';var ts=D.ts,S=D.S,R=S.R,td=today(),wk0=monday(td),wk1=dAdd(wk0,6),f=st.listF||'all',fold=st.lfold||{};
    var bar=el('div',{class:'qp-bar qp-lbar',role:'toolbar','aria-label':'เครื่องมือรายการงาน'});wrap.appendChild(bar);
    var bk=el('button',{type:'button',class:'qa-btn sm'},QCU.ic('back',16),'สรุป');bk.addEventListener('click',function(){var q=qpState();q.roGantt=false;qpSave(q);planSummary(wrap,D,tab,q)});bar.appendChild(bk);
    var gb=el('button',{type:'button',class:'qa-btn sm qp-grp','aria-pressed':st.grp==='cat'?'true':'false',title:'จัดกลุ่มตามหมวดงาน'},QCU.ic('list',16),'ตามหมวดงาน');
    gb.addEventListener('click',function(){st.grp=st.grp==='cat'?'':'cat';qpSave(st);planList(wrap,D,tab,st)});bar.appendChild(gb);
    if(st.grp==='cat'){var gsc=el('div',{class:'qa-scroll'});gsc.appendChild(planByCat(D,tab,function(){planData().then(function(D2){planList(wrap,D2,tab,qpState())})}));wrap.appendChild(gsc);return}
    var chips=el('div',{class:'qp-chips',role:'group','aria-label':'ตัวกรอง'});bar.appendChild(chips);
    var isLate=function(x){return x.late||x.lateFinish||x.slip>0},FL={all:function(){return true},week:function(x){return !x.done&&x.es<=wk1&&x.ef>=wk0},late:isLate,crit:function(x){return x.crit&&!x.done}};
    [['all','ทั้งหมด'],['week','สัปดาห์นี้'],['late','ช้า'],['crit','วิกฤต']].forEach(function(c){var b=el('button',{type:'button',class:'qp-chip'+(f===c[0]?' on':''),'aria-pressed':f===c[0]?'true':'false','data-lf':c[0]},c[1]);
      b.addEventListener('click',function(){st.listF=c[0];qpSave(st);planList(wrap,D,tab,st)});chips.appendChild(b)});
    var s0=S.start,e0=S.finish,n=Math.max(1,dDiff(e0,s0)),pos=function(d){return Math.max(0,Math.min(100,dDiff(d,s0)/n*100))};
    wrap.appendChild(el('div',{class:'qp-lnote'},(can('pl_progress')||can('pl_edit')?'แตะงานเพื่ออัปเดต % เสร็จและวันจริง · ':'')+'แก้โครงสร้างแผน (เพิ่ม/ลบงาน งานก่อนหน้า) ทำบนจอกว้าง'));
    var sc=el('div',{class:'qa-scroll'}),list=el('div',{class:'qp-list',role:'list'});sc.appendChild(list);wrap.appendChild(sc);
    var hideLv=null,shown=0;
    ts.forEach(function(t){var x=R[t.id];if(!x)return;var lv=+t.lvl||0;if(hideLv!=null&&lv>hideLv)return;hideLv=null;
      if(x.sum){if(f!=='all'){var blk=blockOf(ts,ts.indexOf(t));if(!blk.some(function(q){var y=R[q.id];return y&&!y.sum&&FL[f](y)}))return}}
      else if(!FL[f](x))return;
      var pc=Math.round(x.sum?sumPct(D,t,planMode()):+t.pct||0),slip=x.slip>0?x.slip:(x.lateFinish&&!x.done?Math.max(1,dDiff(td,x.ef)):0);
      var b=el('button',{type:'button',role:'listitem',class:'qp-li'+(x.sum?' sum':'')+(x.crit&&!x.done?' crit':''),style:'padding-left:'+(10+lv*12)+'px','data-id':t.id});
      var top=el('div',{class:'qp-li-t'});
      if(x.sum){var fb=el('span',{class:'qp-li-fold','aria-hidden':'true'},QCU.ic(fold[t.id]?'chev':'chev-down',14));top.appendChild(fb)}
      top.append(el('span',{class:'qp-li-n'},x.out+' ',x.ms?QCU.ic('diamond',12):null,(x.ms?' ':'')+t.name),el('b',{class:'qp-li-p'+(!pc&&x.es<=td&&!x.done?' zero':'')},pc+'%'));
      var tl=el('div',{class:'qp-li-bar'},el('span',{class:'qp-li-now',style:'left:'+pos(td)+'%'}),el('span',{class:'qp-li-b'+(x.sum?' sum':''),style:'left:'+pos(x.es)+'%;width:'+Math.max(1.5,pos(dAdd(x.ef,1))-pos(x.es))+'%'},el('i',{style:'width:'+pc+'%'})));
      var meta=el('div',{class:'qp-li-m'},shortD(x.es)+' – '+shortD(x.ef),slip?el('span',{class:'bad'},' · ช้า '+slip+' วัน'):null,x.crit&&!x.done&&!x.sum?el('span',{class:'crit'},' · วิกฤต'):null);
      b.append(top,tl,meta);
      b.addEventListener('click',function(){if(x.sum){fold[t.id]=!fold[t.id];st.lfold=fold;qpSave(st);planList(wrap,D,tab,st);return}
        taskSheet(t,D,function(){planData().then(function(D2){planList(wrap,D2,tab,qpState())})},{ro:true})});
      list.appendChild(b);shown++;
      if(x.sum&&fold[t.id])hideLv=lv});
    if(!shown)list.appendChild(el('p',{class:'qa-empty'},f==='late'?'ไม่มีงานที่ช้า':f==='crit'?'ไม่มีงานวิกฤตที่ยังไม่เสร็จ':f==='week'?'สัปดาห์นี้ไม่มีงาน':'ยังไม่มีงานในแผน'));
  }
  function drawPlan(wrap,D,tab,st,o){
    o=o||{};wrap.textContent='';
    var ts=D.ts,S=D.S,R=S.R,edit=can('pl_edit')&&!o.ro,mode=planMode(),cal=S.cal,phone=window.innerWidth<760;
    var sel=ts.filter(function(t){return t.id===st.sel})[0]?st.sel:'';
    function redraw(){viewData().then(function(D2){drawPlan(wrap,D2,tab,qpState(),o)})}
    function persist(rows,msg){return saveRows(rows).then(function(){if(msg)flash(msg);redraw()},function(e){flash('บันทึกไม่สำเร็จ: '+e.message);redraw()})}
    /* toolbar */
    var bar=el('div',{class:'qp-bar',role:'toolbar','aria-label':'เครื่องมือแผนงาน'});wrap.appendChild(bar);
    if(o.ro){var sb=el('button',{type:'button',class:'qa-btn sm'},QCU.ic('back',16),'สรุป');sb.addEventListener('click',function(){var q=qpState();q.roGantt=false;qpSave(q);planSummary(wrap,D,tab,q)});bar.appendChild(sb);wrap.appendChild(el('div',{class:'qa-note qp-ronote'},(can('pl_progress')||can('pl_edit')?'อัปเดตความคืบหน้าได้ทุกจอ: แตะงานเพื่อใส่ % เสร็จและวันจริง · ':'ดูอย่างเดียวบนจอนี้ · ')+'แก้โครงสร้างแผน (เพิ่ม/ลบงาน งานก่อนหน้า ย่อหน้า) ทำบนจอกว้าง'))}
    function tb(label,icon,fn,opt){opt=opt||{};var b=el('button',{type:'button',class:'qa-btn sm'+(opt.pri?' pri':''),title:opt.title||label,'aria-label':opt.title||label,disabled:opt.off?true:null},icon?ic(icon,16):null,opt.iconOnly?null:label);b.addEventListener('click',fn);bar.appendChild(b);return b}
    var i0=ts.findIndex(function(t){return t.id===sel});
    /* A7 contract — one row: [+ งาน] [+ จุดสำคัญ] | [มุมมอง ▾] [จัดการแผน ▾] | [วันนี้] … [สัญลักษณ์ ?].
     *  Structure tools (ทำเป็นงานย่อย / ยกขึ้น / ↑ / ↓ / ลบ) float over the selected row only; shortcuts unchanged.
     *  A8 wording; the MS Project names stay in tooltips. */
    /* the plan opens collapsed by BOQ category × floor (Thai bar chart); every task is one tap away. The choice is kept on
       this device. A plan with no categories, a chosen filter and the look-ahead always show the task table. */
    var hasCat=tab==='master'&&!o.ro&&leafTs(ts,S).some(function(t){return taskInfo(t).cat}),boq=hasCat&&!st.flt&&lsJ('qa-plan-view','boq')==='boq';
    if(hasCat){var vg=el('div',{class:'qp-seg',role:'group','aria-label':'มุมมองแผน'});[['boq','หมวด × ชั้น'],['tasks','ทุกงาน']].forEach(function(v){var on=boq===(v[0]==='boq'),b=el('button',{type:'button','data-view':v[0],'aria-pressed':on?'true':'false'},v[1]);
        b.addEventListener('click',function(){lsSJ('qa-plan-view',v[0]);if(v[0]==='boq'){st.flt='';qpSave(st)}drawPlan(wrap,D,tab,st,o)});vg.appendChild(b)});bar.appendChild(vg)}
    if(edit&&!boq){
      tb('งาน','plus',function(){addTask(false)},{pri:true,title:'เพิ่มงานใต้แถวที่เลือก (Insert)'});
      tb('จุดสำคัญ','plus',function(){addTask(true)},{title:'เพิ่มจุดสำคัญ (0 วัน)'});
      bar.appendChild(el('span',{class:'qp-sep','aria-hidden':'true'}));
    }
    function menu(label,id){var d=el('details',{class:'qp-menu','data-menu':id}),sm=el('summary',{class:'qa-btn sm'},label,QCU.ic('chev-down',14)),pop=el('div',{class:'qp-pop',role:'group','aria-label':label});
      d.append(sm,pop);bar.appendChild(d);
      d.addEventListener('toggle',function(){if(d.open)[].forEach.call(bar.querySelectorAll('details[open]'),function(x){if(x!==d)x.open=false})});
      return pop}
    function row_(pop,lab,ctl){pop.appendChild(el('label',{class:'qp-mrow'},el('span',null,lab),ctl));return ctl}
    var vw=menu('มุมมอง','view');
    var zs=el('select',{'aria-label':'ช่วงที่เห็น',class:'qp-sel'});Object.keys(QP_ZOOM).forEach(function(k){zs.appendChild(el('option',{value:k},QP_ZOOM[k].label))});zs.value=tab==='3w'?(st.zoom3w||'day'):(st.zoom||'fit');
    zs.addEventListener('change',function(){if(tab==='3w')st.zoom3w=zs.value;else st.zoom=zs.value;qpSave(st);drawPlan(wrap,D,tab,st,o)});row_(vw,'ช่วงที่เห็น',zs);
    if(!phone){var cs=el('select',{'aria-label':'คอลัมน์',class:'qp-sel'},el('option',{value:'full'},'ครบ'),el('option',{value:'short'},'น้อย'),D.BS?el('option',{value:'var'},'เทียบแผนฐาน'):null,el('option',{value:'off'},'ซ่อน (เหลือชื่องาน)'));cs.value=st.tableOff?'off':(st.cols||'short');
      cs.addEventListener('change',function(){if(cs.value==='off')st.tableOff=true;else{st.tableOff=false;st.cols=cs.value}qpSave(st);drawPlan(wrap,D,tab,st,o)});row_(vw,'คอลัมน์',cs)}
    var wt=el('select',{'aria-label':'คิด % จาก',class:'qp-sel',title:'BOQ = มูลค่างาน · วันทำงาน = ระยะเวลาของแต่ละงาน'},el('option',{value:'boq'},'มูลค่างาน'),el('option',{value:'days'},'จำนวนวัน'));
    wt.value=mode;wt.addEventListener('change',function(){lsSJ('qa-wt:'+A.M.project,wt.value);if(edit)A.W.setProject({weighting:wt.value}).catch(function(){});redraw()});row_(vw,'คิด % จาก',wt);
    var co=el('input',{type:'checkbox','aria-label':'แสดงเฉพาะงานวิกฤต',checked:st.critOnly?true:null});co.addEventListener('change',function(){st.critOnly=co.checked;qpSave(st);drawPlan(wrap,D,tab,st,o)});
    vw.appendChild(el('label',{class:'qp-mrow chk'},co,el('span',null,'แสดงเฉพาะงานวิกฤต')));
    /* the tasks that set the date of one milestone */
    var msl=leafTs(ts,S).filter(function(t){return R[t.id].ms}),ps=null;
    if(st.flt==='path'&&!msl.some(function(t){return t.id===st.path}))st.flt='';
    if(msl.length&&tab==='master'){ps=el('select',{'aria-label':'เส้นทางสู่หมุดหมาย',class:'qp-sel'},el('option',{value:''},'ไม่เลือก'));msl.forEach(function(t){ps.appendChild(el('option',{value:t.id},t.name))});ps.value=st.flt==='path'?st.path:'';
      ps.addEventListener('change',function(){st.path=ps.value;st.flt=ps.value?'path':'';qpSave(st);drawPlan(wrap,D,tab,st,o)});row_(vw,'เส้นทางสู่หมุดหมาย',ps)}
    var canImp=can('pl_edit')&&window.QCPlanImport,canBl=can('pl_baseline')&&ts.length;
    if(canImp||edit||canBl){var mg=menu('จัดการแผน','manage');
      function mb(lab,fn,title){var b=el('button',{type:'button',class:'qp-mitem',title:title||lab},lab);b.addEventListener('click',fn);mg.appendChild(b);return b}
      if(canImp)mb('นำเข้าแผน',function(){importSheet(D,redraw)},'จาก Microsoft Project (XML), Excel หรือ CSV');
      mb('วันทำงานและวันหยุด',function(){calendarSheet(D,redraw)},'วันทำงาน วันหยุด และวันเริ่มโครงการของแผนงาน (ไม่ใช่นัดตรวจ)');
      mb('พิมพ์แผน + S-Curve (A3)',function(){PRO.printSheet(D)},'Bar chart ตามหมวดงาน S-Curve ตารางรายเดือน และงวดงาน');
      mb('ตรวจคุณภาพแผน',function(){PRO.qualitySheet(D)},'งานที่ไม่มีงานก่อนหน้า/งานต่อ เวลาเผื่อติดลบ งานยาวผิดปกติ ฯลฯ');
      if(canBl||D.bases.length)mb('ล็อกแผนไว้เทียบ (แผนฐาน)',function(){PRO.baselineSheet(D,!!canBl,redraw)},'ล็อกแผนนี้ไว้เทียบกับของจริง ดูฉบับก่อน และเลือกฉบับที่ใช้เทียบ')}
    bar.appendChild(el('span',{class:'qp-sep','aria-hidden':'true'}));
    var todayBtn=null;tb('วันนี้','',function(){if(todayBtn)todayBtn()},{title:'เลื่อนไปที่วันนี้'});
    /* A10: what the colours mean — a popover on the right of the toolbar, never under the chart */
    var lg=el('details',{class:'qp-menu qp-legm','data-menu':'legend'},el('summary',{class:'qa-btn sm','aria-label':'ความหมายสีและสัญลักษณ์'},'สัญลักษณ์ ?'));bar.appendChild(lg);
    /* A9 contract — four large cards: ตามแผนถึงวันนี้ = refPct(today) · ทำได้จริง = actualPct · ต่าง = their difference
     *  (green ahead / red behind) · คาดว่าเสร็จ (+ slip against the baseline). Under them, chips that filter the table to
     *  that group (st.flt: crit | late | held | conf); the count on a chip = the rows it leaves (plus their summaries).
     *  A0: no BOQ value at all → % by working days, said next to the numbers; some tasks without a value → warned. */
    var held=leafTs(ts,S).filter(function(t){var h=heldBy(t);return h&&(+t.pct||0)<100});
    var grp={crit:leafTs(ts,S).filter(function(t){return R[t.id].crit}),late:leafTs(ts,S).filter(function(t){return R[t.id].late||R[t.id].lateFinish}),
      held:held,near:leafTs(ts,S).filter(function(t){return C.near(R[t.id])}),conf:ts.filter(function(t){return R[t.id]&&R[t.id].conf}),
      path:st.flt==='path'?(function(){var dr=C.drivers(S,st.path);return leafTs(ts,S).filter(function(t){return dr[t.id]})})():[]};
    if(ts.length){var kE=C.earned(D,mode),kPl=kE.plan,kAc=kE.act,kG=kE.gap,kSlip=slipOf(D),vo=voText(D,mode),al=PRO.msAlert(D);
      if(al&&tab==='master')wrap.appendChild(al);
      var kp=el('div',{class:'qp-kpi',role:'group','aria-label':'สรุปความคืบหน้า'});
      kp.append(el('div',{class:'qp-k','data-k':'plan'},el('span',null,'ตามแผนถึงวันนี้'+(D.BS?' (แผนฐาน)':'')),el('b',null,kPl.toFixed(1)+'%')),
        el('div',{class:'qp-k','data-k':'actual'},el('span',null,'ทำได้จริง'),el('b',null,kAc.toFixed(1)+'%')),
        el('div',{class:'qp-k '+(kG<0?'bad':'good'),'data-k':'gap'},el('span',null,'ต่าง'),el('b',null,(kG<0?'−':'+')+Math.abs(kG).toFixed(1)+'% '),el('small',null,kG<0?'ช้ากว่าแผน':'เร็วกว่าแผน')),
        el('div',{class:'qp-k'+(kSlip>0?' bad':''),'data-k':'finish'},el('span',null,'คาดว่าเสร็จ'),el('b',null,fullD(D.F.finish)),kSlip?el('small',null,(kSlip>0?'ช้ากว่าแผนฐาน ':'เร็วกว่าแผนฐาน ')+Math.abs(kSlip)+' วัน'):null));
      wrap.appendChild(kp);
      var em=effMode(ts,S,mode),noVal=leafTs(ts,S).filter(function(t){return !(+t.weight>0)&&!S.R[t.id].ms}).length;
      if(em!==mode){var why=el('button',{type:'button',class:'qp-k-note','data-k':'by-days','aria-expanded':'false'},'คิด % จากจำนวนวัน (ยังไม่ใส่มูลค่างาน)',QCU.ic('help',14));
        var expl=el('div',{class:'qp-k-help',hidden:true},'ใส่ “มูลค่างาน (BOQ)” ในรายละเอียดของแต่ละงาน (แท็บรายละเอียด) หรือนำเข้าแผนจาก Excel ที่มีคอลัมน์มูลค่า เมื่อมีมูลค่าแล้ว % จะคิดตามมูลค่าเอง');
        why.addEventListener('click',function(){expl.hidden=!expl.hidden;why.setAttribute('aria-expanded',expl.hidden?'false':'true')});kp.append(why,expl)}
      else if(mode==='boq'&&noVal)kp.appendChild(el('div',{class:'qp-k-note warn','data-k':'partial'},'มี '+noVal+' งานยังไม่ใส่มูลค่า จะไม่นับใน %'));
      if(vo)kp.appendChild(el('div',{class:'qp-k-note','data-k':'vo'},vo));
      if(D.base&&D.base!==D.bases[0])kp.appendChild(el('div',{class:'qp-k-note warn','data-k':'oldbase'},'กำลังเทียบกับ'+baseName(D.base,D.bases)+' ไม่ใช่ฉบับล่าสุด (เฉพาะเครื่องนี้)'));
      var chips=el('div',{class:'qp-chips',role:'toolbar','aria-label':'กรองตามกลุ่ม'});
      [['crit','งานวิกฤต'],['near','เกือบวิกฤต'],['path','เส้นทางสู่หมุดหมาย'],['late','ช้ากว่ากำหนด'],['held','รอจุดหยุดตรวจ'],['conf','วันขัดข้อบังคับ']].forEach(function(c){var n=grp[c[0]].length;if(!n&&c[0]!=='crit')return;
        var on=st.flt===c[0],b=el('button',{type:'button',class:'qp-chip'+(on?' on':'')+(/crit|near|path/.test(c[0])?'':' bad'),'aria-pressed':on?'true':'false','data-flt':c[0],title:c[0]==='near'?'เผื่อได้ไม่เกิน '+C.NEAR+' วันทำงาน ช้ากว่านี้จะกลายเป็นงานวิกฤต':c[0]==='held'?held.map(function(t){var h=heldBy(t);return 'รอจุดหยุดตรวจ '+h.label+' ผ่าน: '+t.name+(h.via?' (ตามงานหลัก '+h.via.name+')':'')}).join('\n'):null},c[1]+' '+n);
        b.addEventListener('click',function(){st.flt=on?'':c[0];qpSave(st);drawPlan(wrap,D,tab,st,o)});chips.appendChild(b)});
      if(st.flt)chips.appendChild(el('span',{class:'qp-chip-note'},'แสดงเฉพาะกลุ่มที่เลือก · กดชิปอีกครั้งเพื่อแสดงทั้งหมด'));
      wrap.appendChild(chips)}
    var info=el('div',{class:'qp-info'});wrap.appendChild(info);
    if(ts.length){
      info.append(el('span',null,'เริ่ม ',el('b',null,shortD(S.start))),el('span',null,'เสร็จ ',el('b',null,shortD(S.finish))),el('span',null,el('b',null,String(S.days)),' วันทำงาน'));
      S.warn.forEach(function(w){info.appendChild(el('span',{class:'bad'},w))});
    }
    /* phone: one summary line; the rest on demand, so the Gantt gets the screen (review #9) */
    if(phone&&info.children.length>3){var more=[].slice.call(info.children,3);more.forEach(function(n){n.hidden=true});
      var mb=el('button',{type:'button',class:'qa-btn sm','aria-expanded':'false'},'สรุปเพิ่ม '+more.length);
      mb.addEventListener('click',function(){var o=mb.getAttribute('aria-expanded')!=='true';more.forEach(function(n){n.hidden=!o});mb.setAttribute('aria-expanded',o?'true':'false');mb.textContent=o?'ซ่อน':'สรุปเพิ่ม '+more.length});info.appendChild(mb)}
    if(!ts.length){wrap.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีงานในแผน'+(edit?' · กด “งาน” เพื่อเริ่ม':'')));return}
    if(boq){PRO.boqView(wrap,D,mode,redraw);todayBtn=function(){};return}
    if(tab==='3w')wrap.appendChild(PRO.lookBar(D,st,function(){drawPlan(wrap,D,tab,st,o)}));
    /* visible rows: folding + the 3-week window */
    var fold=st.fold||{},vis=[],hideLv=null,from=tab==='3w'?monday(today()):today(),to=tab==='3w'?PRO.lookTo(D,st):dAdd(from,20),lk=tab==='3w'?PRO.lookTasks(D,st):null;
    ts.forEach(function(t){var lv=+t.lvl||0;if(hideLv!=null&&lv>hideLv)return;hideLv=null;
      if(tab==='3w'){var x=R[t.id];if(!x)return;if(x.sum?!blockOf(ts,ts.indexOf(t)).some(function(q){return lk.indexOf(q)>=0}):lk.indexOf(t)<0)return}
      if(st.critOnly&&!st.flt){var xc=R[t.id];if(!xc||!(xc.crit||xc.sum))return}
      if(st.flt&&grp[st.flt]){var xs=R[t.id];if(!xs)return;if(xs.sum){if(!grp[st.flt].some(function(g){return blockOf(ts,ts.indexOf(t)).indexOf(g)>=0}))return}else if(grp[st.flt].indexOf(t)<0)return}
      vis.push(t);if(R[t.id]&&R[t.id].sum&&fold[t.id])hideLv=lv});
    /* time range (calendar days) */
    /* A6: the look-ahead tab shows its own 1–4 weeks, by day unless chosen otherwise (its own setting) */
    var zk=tab==='3w'?(st.zoom3w||'day'):(st.zoom||'fit'),zoom=QP_ZOOM[zk]||QP_ZOOM.week,px=zoom.px;
    var s0=S.start,e0=S.finish;if(D.BS){if(D.BS.start<s0)s0=D.BS.start;if(D.BS.finish>e0)e0=D.BS.finish}
    if(today()<s0)s0=today();if(today()>e0)e0=today();
    if(tab==='3w'){s0=from;e0=to}
    else{s0=dAdd(monday(s0),-7);e0=dAdd(e0,zk==='month'?45:14)}
    var nd=dDiff(e0,s0)+1,GW=nd*px;
    function X(iso){return dDiff(iso,s0)*px}
    if(!st.cols)st.cols=(wrap.clientWidth||window.innerWidth)<1250?'short':'full';
    var nmW=+st.nameW>0?Math.max(120,Math.min(420,+st.nameW)):null;
    var cols=st.tableOff&&!phone?[['out','ที่',36],['name','ชื่องาน',nmW||180]]:phone?[['out','ที่',30],['name','ชื่องาน',150],['dur','วัน',40]]:(st.cols==='short'?[['out','#',44],['name','ชื่องาน',220],['dur','ระยะเวลา',70],['es','เริ่ม',84],['ef','เสร็จ',84]]:
      [['out','ที่',48],['name','ชื่องาน',250],['dur','ระยะเวลา',72],['es','เริ่ม',84],['ef','เสร็จ',84],['pred','งานก่อนหน้า',100],['pct','%',46],['tf','เผื่อรวม',62],['ff','เผื่ออิสระ',70]]);
    if(st.cols==='var'&&!phone&&!st.tableOff)cols=D.BS?[['out','ที่',44],['name','ชื่องาน',200],['es','เริ่ม',80],['ef','เสร็จ',80],['bs','ฐาน: เริ่ม',80],['bf','ฐาน: เสร็จ',80],['vs','เริ่ม ±วัน',72],['vf','เสร็จ ±วัน',76],['vd','ระยะ ±วัน',74]]:cols;
    if(tab==='3w'&&!phone)cols=[['out','ที่',44],['name','ชื่องาน',220],['es','เริ่ม',74],['ef','เสร็จ',74],['resp','ผู้รับผิดชอบ',110],['pct','%',46],['rdy','พร้อม',62]];
    if(nmW&&!phone)cols.forEach(function(c){if(c[0]==='name')c[2]=nmW});
    var LW=cols.reduce(function(m,c){return m+(+c[2])},0),RH=34;
    /* A4: "whole project" fits the timeline to the space next to the table */
    var avail=Math.max(120,(wrap.clientWidth||A.mainEl.clientWidth||window.innerWidth)-LW-4-18);   /* 18: room for a vertical scrollbar */
    if(zk==='fit')px=Math.max(0.3,Math.min(30,avail/nd));
    else if(tab==='3w'&&zk==='day')px=Math.max(px,avail/nd);   /* those weeks fill the width */
    GW=nd*px;var zv=zk==='fit'?(px>=20?'day':px>=6?'week':'month'):zk;
    var grid=el('div',{class:'qp',role:'grid','aria-label':'แผนงาน '+vis.length+' แถว','aria-rowcount':String(vis.length+1),tabindex:'0',style:'--qpL:'+LW+'px;--qpW:'+GW+'px;--qpH:'+RH+'px'});wrap.appendChild(grid);
    /* header */
    var hd=el('div',{class:'qp-row qp-h',role:'row'}),hl=el('div',{class:'qp-l'});
    cols.forEach(function(c){var hc=el('div',{class:'qp-c qp-c-'+c[0],role:'columnheader',style:'width:'+c[2]+'px'},c[1]);
      if(c[0]==='name'&&!phone){var gr=el('span',{class:'qp-grip',role:'separator','aria-label':'ลากเพื่อปรับความกว้างของชื่องาน','aria-orientation':'vertical'});
        gr.addEventListener('pointerdown',function(ev){ev.preventDefault();var x0=ev.clientX,w0=+c[2];try{gr.setPointerCapture(ev.pointerId)}catch(e){}
          function mv(e2){var w=Math.max(120,Math.min(420,w0+e2.clientX-x0));hc.style.width=w+'px'}
          function upE(e2){gr.removeEventListener('pointermove',mv);gr.removeEventListener('pointerup',upE);st.nameW=Math.max(120,Math.min(420,w0+e2.clientX-x0));qpSave(st);drawPlan(wrap,D,tab,st,o)}
          gr.addEventListener('pointermove',mv);gr.addEventListener('pointerup',upE)});hc.appendChild(gr)}
      hl.appendChild(hc)});
    var hr=el('div',{class:'qp-r qp-scale','aria-hidden':'true'}),t1=el('div',{class:'qp-t1'}),t2=el('div',{class:'qp-t2'});hr.append(t1,t2);
    (function(){var d=dObj(s0),i=0,lastTop='';
      while(i<nd){var iso=dIso(d),top,bot,span=1;
        if(zv==='day'){top=TH_MON[d.getMonth()]+' '+(d.getFullYear()+543);bot=String(d.getDate())}
        else if(zv==='week'){top=TH_MON[d.getMonth()]+' '+(d.getFullYear()+543);span=d.getDay()===1?7:((8-d.getDay())%7||7);bot=d.getDay()===1||i===0?String(d.getDate()):''}
        else{top=String(d.getFullYear()+543);var dm=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();span=dm-d.getDate()+1;bot=TH_MON[d.getMonth()]}
        span=Math.min(span,nd-i);
        if(top!==lastTop){t1.appendChild(el('span',{style:'left:'+(i*px)+'px'},top));lastTop=top}
        var cell=el('span',{style:'left:'+(i*px)+'px;width:'+(span*px)+'px',class:zv==='day'&&!cal.isWork(iso)?'off':''},zv==='day'?bot+' '+TH_DOW[d.getDay()]:bot);t2.appendChild(cell);
        d.setDate(d.getDate()+span);i+=span}})();
    hd.append(hl,hr);grid.appendChild(hd);
    /* body */
    var body=el('div',{class:'qp-body',style:'height:'+(vis.length*RH)+'px'});grid.appendChild(body);
    /* background: non-working days, week lines, today */
    var bg=el('div',{class:'qp-bg','aria-hidden':'true'});
    if(zv!=='month'){var d2=dObj(s0);for(var k=0;k<nd;k++){var iso2=dIso(d2);if(!cal.isWork(iso2))bg.appendChild(el('span',{class:'off',style:'left:'+(k*px)+'px;width:'+px+'px',title:cal.holName(iso2)||''}));d2.setDate(d2.getDate()+1)}}
    bg.appendChild(el('span',{class:'now',style:'left:'+(X(today())+px/2)+'px'}));
    body.appendChild(bg);
    var outOf={},byId={};ts.forEach(function(t){byId[t.id]=t;if(R[t.id])outOf[t.id]=R[t.id].out});
    /* A5: the selected task's predecessors and successors get a frame */
    var linked={};if(sel){ts.forEach(function(t){(t.preds||[]).forEach(function(p){if(!p||!p.id)return;if(t.id===sel)linked[p.id]=1;if(p.id===sel)linked[t.id]=1})})}
    var rowY={};
    vis.forEach(function(t,ri){
      var x=R[t.id];if(!x)return;rowY[t.id]=ri;
      var row=el('div',{class:'qp-row'+(t.id===sel?' sel':'')+(linked[t.id]?' linked':'')+(x.sum?' sum':'')+(x.crit?' crit':'')+(C.near(x)?' near':''),role:'row','aria-rowindex':String(ri+2),'aria-selected':t.id===sel?'true':'false','data-id':t.id,style:'top:'+(ri*RH)+'px'});
      var l=el('div',{class:'qp-l'});
      var vb=st.cols==='var'&&D.BS?QP.variance(S,D.BS,t.id):null,rd=tab==='3w'&&!x.sum&&!x.ms&&!(+t.pct)?PRO.ready(t):null;
      cols.forEach(function(c){var v='',cl='qp-c qp-c-'+c[0];
        if(c[0]==='out'){v=x.out;if(x.conf)cl+=' warn'}
        else if(c[0]==='name'){var nm=el('span',{class:'qp-nm',style:'padding-left:'+(x.lvl*14)+'px'});
          if(x.sum){var fb=el('button',{type:'button',class:'qp-fold','aria-label':(fold[t.id]?'ขยาย ':'ย่อ ')+t.name,'aria-expanded':fold[t.id]?'false':'true'},QCU.ic(fold[t.id]?'chev':'chev-down',14));
            fb.addEventListener('click',function(ev){ev.stopPropagation();fold[t.id]=!fold[t.id];st.fold=fold;qpSave(st);drawPlan(wrap,D,tab,st,o)});nm.appendChild(fb)}
          else nm.appendChild(el('span',{class:'qp-fold sp'}));
          nm.appendChild(el('span',{class:'qp-tx'},x.ms?QCU.ic('diamond',12):null,(x.ms?' ':'')+(t.wbs?t.wbs+' ':'')+(t.name||'(ไม่มีชื่อ)')));
          var h=heldBy(t);if(h)nm.appendChild(el('span',{class:'qp-lock',title:'รอจุดหยุดตรวจ '+h.label+' ผ่าน ('+h.why+')'},ic('lock',14)));
          l.appendChild(el('div',{class:cl,role:'gridcell',style:'width:'+c[2]+'px'},nm));return}
        else if(c[0]==='dur')v=x.ms?'0 วัน':x.dur+' วัน';
        else if(c[0]==='es')v=shortD(x.es);else if(c[0]==='ef')v=shortD(x.ef);
        else if(c[0]==='pred')v=QP.predText(t.preds,function(id){return outOf[id]});
        else if(c[0]==='pct')v=Math.round(x.sum?sumPct(D,t,mode):+t.pct||0)+'%';
        else if(c[0]==='ff')v=x.sum?'':x.done?'—':String(x.ff);
        else if(c[0]==='resp')v=(t.det&&t.det.resp)||'';
        else if(c[0]==='rdy'){v=rd?rd.n+'/'+rd.of:'';if(rd&&rd.n<rd.of)cl+=' neg'}
        else if(c[0]==='bs')v=vb?shortD(String(vb.bs)):'งานเพิ่ม';else if(c[0]==='bf')v=vb?shortD(String(vb.bf)):'';
        else if(/^v[sfd]$/.test(String(c[0]))&&vb){var q=+(c[0]==='vs'?vb.start:c[0]==='vf'?vb.finish:vb.dur);v=q>0?'+'+q:String(q);if(q>0)cl+=' neg'}
        else if(c[0]==='tf')v=x.sum?'':x.done?'—':(x.tf<0?'<':'')+x.tf;
        if(c[0]==='tf'&&x.tf<0)cl+=' neg';
        l.appendChild(el('div',{class:cl,role:'gridcell',style:'width:'+c[2]+'px',title:c[0]==='out'&&x.conf?x.conf:rd&&c[0]==='rdy'?rd.text:null},v))});
      var r=el('div',{class:'qp-r'});
      /* bars */
      var bx=X(x.es),bw=Math.max(px*0.6,X(x.ef)+px-bx);
      if(D.BS&&D.BS.R[t.id]){var b=D.BS.R[t.id];r.appendChild(el('span',{class:'qp-bl'+(b.ms?' ms':''),style:'left:'+X(b.es)+'px;width:'+(b.ms?8:Math.max(px*0.6,X(b.ef)+px-X(b.es)))+'px'}))}
      if(x.ms){r.appendChild(el('span',{class:'qp-ms'+(x.crit?' crit':'')+(x.done?' done':''),style:'left:'+(X(x.ef)+(x.drv==='finish'?px:0)-7)+'px'}));r.appendChild(el('span',{class:'qp-lb',style:'left:'+(X(x.ef)+(x.drv==='finish'?px:0)+10)+'px'},shortD(x.ef)))}
      else if(x.sum){r.appendChild(el('span',{class:'qp-sb',style:'left:'+bx+'px;width:'+bw+'px'},el('i',{style:'width:'+Math.round(sumPct(D,t,mode))+'%'})))}
      else{var pc=Math.max(0,Math.min(100,+t.pct||0));
        /* A3: two tones (done = dark, left = light) at full height; % inside a wide bar, after a narrow one;
           "0%" in red once the start date has passed with nothing done; "+n วัน" when later than the baseline */
        var started=x.es<=today()||x.late||(!!t.astart&&t.astart<=today()),zero=!pc&&started&&!x.done,inside=bw>=40;
        var bar=el('span',{class:'qp-b'+(x.crit?' crit':C.near(x)?' near':'')+(x.done?' done':'')+((x.late||x.lateFinish)?' late':''),style:'left:'+bx+'px;width:'+bw+'px','data-pct':String(pc),title:t.name+' · '+shortD(x.es)+' – '+shortD(x.ef)+' · '+x.dur+' วันทำงาน'},el('i',{style:'width:'+pc+'%'}),
          inside&&(pc||zero)?el('em',{class:zero?'zero':''},x.done?'100%':pc+'%'):null);
        r.appendChild(bar);
        var vr=D.BS&&QP.variance(S,D.BS,t.id),slip=vr&&!D.BS.R[t.id].ms?Math.max(0,vr.finish):0;
        if((!inside&&(pc||zero))||slip>0)r.appendChild(el('span',{class:'qp-lb'+(zero?' zero':''),style:'left:'+(bx+bw+6)+'px'},!inside&&(pc||zero)?pc+'%':'',slip>0?el('b',{class:'qp-slip',title:'ช้ากว่าแผนฐาน '+slip+' วันทำงาน'},(!inside&&(pc||zero)?' ':'')+'+'+slip+' วัน'):null))}
      row.append(l,r);body.appendChild(row);
      row.addEventListener('click',function(){if(phone||o.ro||st.sel===t.id){taskSheet(t,D,redraw,o.ro?{ro:true}:undefined);return}st.sel=t.id;qpSave(st);drawPlan(wrap,D,tab,st,o)});
      /* no dblclick handler: a double-click is already select + open; a second handler opened two sheets */
    });
    /* dependency arrows (own links; summary links drawn from/to the summary bar) */
    var NS='http://www.w3.org/2000/svg',svg=/** @type {SVGSVGElement} */(document.createElementNS(NS,'svg'));svg.setAttribute('class','qp-links');svg.setAttribute('aria-hidden','true');
    svg.setAttribute('width',String(GW));svg.setAttribute('height',String(vis.length*RH));svg.style.left=LW+'px';
    var defs=document.createElementNS(NS,'defs');defs.innerHTML='<marker id="qpa" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="currentColor"/></marker>';svg.appendChild(defs);
    function edge(id,end){var x=R[id];if(x.ms){var m=X(x.ef)+(x.drv==='finish'?px:0);return end?m+6:m-6}return end?X(x.ef)+px:X(x.es)}
    vis.forEach(function(t){(t.preds||[]).forEach(function(p){if(!R[p.id]||rowY[p.id]==null||rowY[t.id]==null)return;
      var ty=p.type||'FS',fromEnd=ty==='FS'||ty==='FF',toEnd=ty==='FF'||ty==='SF';
      var x1=edge(p.id,fromEnd),y1=rowY[p.id]*RH+RH/2,x2=edge(t.id,toEnd),y2=rowY[t.id]*RH+RH/2,dn=y2>y1?1:-1,d;
      var out1=fromEnd?x1+8:x1-8;
      if(!toEnd&&x2-8>=out1-0.5&&fromEnd)d='M'+x1+' '+y1+'H'+(x2-8>out1?out1:x2-8)+'V'+y2+'H'+x2;
      else{var xin=toEnd?x2+8:x2-8,ym=y2-dn*RH/2;d='M'+x1+' '+y1+'H'+out1+'V'+ym+'H'+xin+'V'+y2+'H'+x2}
      var pth=document.createElementNS(NS,'path');pth.setAttribute('d',d);pth.setAttribute('class',(R[t.id].crit&&R[p.id].crit?'crit':'')+(sel&&(t.id===sel||p.id===sel)?' on':''));pth.setAttribute('marker-end','url(#qpa)');svg.appendChild(pth)})});
    body.appendChild(svg);
    /* A7: structure tools only for the selected row, floating just above it (on the table side, always in view) */
    if(edit&&sel&&rowY[sel]!=null&&i0>=0){var ri0=rowY[sel],tx0=ts[i0],blk0=blockOf(ts,i0);
      var rt=el('div',{class:'qp-rowtools',role:'toolbar','aria-label':'จัดโครงสร้างงานที่เลือก',style:'top:'+Math.max(0,ri0*RH-30)+'px'+(ri0===0?';transform:translateY('+(RH+30)+'px)':'')});
      function rb(lab,title,fn,off){var b=el('button',{type:'button',class:'qa-btn sm',title:title,'aria-label':title,disabled:off?true:null},lab);b.addEventListener('click',function(ev){ev.stopPropagation();fn()});rt.appendChild(b);return b}
      rb(el('span',{style:'display:inline-flex;align-items:center;gap:4px'},'ทำเป็นงานย่อย',QCU.ic('arrow-right',16)),'ทำเป็นงานย่อยของงานด้านบน (Alt+Shift+ลูกศรขวา)',function(){indent(1)},i0<1);
      rb(el('span',{style:'display:inline-flex;align-items:center;gap:4px'},QCU.ic('arrow-left',16),'ยกขึ้น'),'ยกขึ้นหนึ่งระดับ (Alt+Shift+ลูกศรซ้าย)',function(){indent(-1)},!(+tx0.lvl));
      rb(QCU.ic('arrow-up',16),'เลื่อนขึ้น (Alt+Shift+ลูกศรขึ้น)',function(){move(-1)},i0<1);
      rb(QCU.ic('arrow-down',16),'เลื่อนลง (Alt+Shift+ลูกศรลง)',function(){move(1)},false);
      var del=rb('ลบ',blk0.length>1?'ลบงานนี้และงานย่อย '+(blk0.length-1)+' งาน':'ลบงานนี้',function(){},false);del.classList.add('danger');
      QCU.arm(del,{armed:'กดอีกครั้งเพื่อลบ',onConfirm:function(){var p=Promise.resolve();blk0.forEach(function(b){p=p.then(function(){return A.W.deletePlanTask(b.id)})});p.then(function(){st.sel='';qpSave(st);flash('ลบแล้ว');redraw()},function(e){flash(e.message)})}});
      body.appendChild(rt);var placeRt=function(){rt.style.left=((grid.scrollLeft||0)+LW+8)+'px'};placeRt();grid.addEventListener('scroll',placeRt)}
    /* legend */
    var legBox=el('div',{class:'qp-pop qp-legpop'});lg.appendChild(legBox);
    legBox.appendChild(el('div',{class:'qp-leg'},el('span',null,el('i',{class:'qp-b'}),'งาน'),el('span',null,el('i',{class:'qp-b crit'}),'งานวิกฤต (เลื่อนแล้วงานทั้งโครงการเลื่อน)'),
      el('span',null,el('i',{class:'qp-b near'}),'เกือบวิกฤต (เผื่อไม่เกิน '+C.NEAR+' วัน)'),
      el('span',null,el('i',{class:'qp-sb'}),'งานหลัก'),el('span',null,el('i',{class:'qp-ms'}),'จุดสำคัญ'),D.BS?el('span',null,el('i',{class:'qp-bl'}),'แผนฐาน'):null,
      el('span',null,el('i',{class:'qp-now'}),'วันนี้'),el('span',null,'พื้นเทา = วันหยุด'),el('span',null,phone?'แตะแถวเพื่อแก้':'คลิกแถวเพื่อเลือก · ดับเบิลคลิกหรือ Enter เพื่อแก้')));
    /* scroll today into view once */
    grid.addEventListener('scroll',function(){clearTimeout(grid._t);grid._t=setTimeout(function(){var q=qpState();q.sx=grid.scrollLeft;q.sy=grid.scrollTop;q.z=zk+'|'+tab;qpSave(q)},150)});
    /* A4: opening the plan goes to today; within the same visit a redraw keeps where you were */
    var fresh=!wrap._seen;wrap._seen=1;
    if(zk==='fit'&&!wrap._rz){wrap._rz=1;var rzT=0;window.addEventListener('resize',function onRz(){if(!wrap.isConnected){window.removeEventListener('resize',onRz);return}clearTimeout(rzT);rzT=setTimeout(function(){var q=qpState();if((tab==='3w'?q.zoom3w:q.zoom||'fit')==='fit')drawPlan(wrap,D,tab,q,o)},200)})}
    function toToday(){var fx=today()>=S.start&&today()<=S.finish?today():S.start;grid.scrollLeft=Math.max(0,X(fx)-200)}
    todayBtn=function(){toToday()};
    requestAnimationFrame(function(){if(!fresh&&st.sx!=null&&st.z===zk+'|'+tab){grid.scrollLeft=st.sx;grid.scrollTop=st.sy||0;grid._sx=1}
      if(grid._sx==null){toToday();grid._sx=1}
      var sr=grid.querySelector('.qp-row.sel');if(st.sy==null&&sr&&sr.offsetTop>grid.clientHeight-60)grid.scrollTop=sr.offsetTop-grid.clientHeight/2});
    /* keyboard: ↑↓ select, Enter edit, Alt+Shift+→/← indent, Insert add, Delete remove */
    grid.addEventListener('keydown',function(ev){var vi=vis.findIndex(function(t){return t.id===sel});
      if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){if(ev.altKey&&ev.shiftKey&&edit){move(ev.key==='ArrowUp'?-1:1);ev.preventDefault();return}
        var ni=Math.max(0,Math.min(vis.length-1,vi+(ev.key==='ArrowDown'?1:-1)));if(vi<0)ni=0;st.sel=vis[ni].id;qpSave(st);ev.preventDefault();drawPlan(wrap,D,tab,st,o);setTimeout(function(){var g=wrap.querySelector('.qp');if(g)g.focus()},0)}
      else if(ev.key==='Enter'&&vi>=0){taskSheet(vis[vi],D,redraw);ev.preventDefault()}
      else if(edit&&ev.altKey&&ev.shiftKey&&(ev.key==='ArrowRight'||ev.key==='ArrowLeft')){indent(ev.key==='ArrowRight'?1:-1);ev.preventDefault()}
      else if(edit&&ev.key==='Insert'){addTask(false);ev.preventDefault()}});
    function addTask(ms){
      var at=i0>=0?i0+blockOf(ts,i0).length:ts.length,lv=i0>=0?(+ts[i0].lvl||0):0;
      if(i0>=0&&R[ts[i0].id]&&R[ts[i0].id].sum&&!fold[ts[i0].id])at=i0+1,lv=(+ts[i0].lvl||0)+1;
      taskSheet(null,D,redraw,{at:at,lvl:lv,ms:ms});
    }
    function indent(dir){if(i0<0)return;var blk=blockOf(ts,i0),lv=+ts[i0].lvl||0;
      if(dir>0){var prev=ts[i0-1];if(!prev)return;if(lv+1>(+prev.lvl||0)+1){flash('ทำเป็นงานย่อยได้ทีละ 1 ระดับ');return}}
      else if(!lv)return;
      var rows=blk.map(function(t){var r=rowOf(t);r.lvl=Math.max(0,(+t.lvl||0)+dir);return r});
      /* a task that becomes a summary keeps its links but its own duration no longer counts */
      persist(rows,dir>0?'ย่อหน้าแล้ว':'ถอยออกแล้ว')}
    function move(dir){if(i0<0)return;var blk=blockOf(ts,i0),lv=+ts[i0].lvl||0,list=ts.slice();
      if(dir<0){var j=i0-1;while(j>=0&&(+ts[j].lvl||0)>lv)j--;if(j<0||(+ts[j].lvl||0)<lv)return;
        list.splice(i0,blk.length);list.splice.apply(list,[j,0].concat(blk))}
      else{var k=i0+blk.length;if(k>=ts.length||(+ts[k].lvl||0)<lv)return;var nb=blockOf(ts,k);
        list.splice(i0,blk.length);list.splice.apply(list,[i0+nb.length,0].concat(blk))}
      persist(renumber(list).filter(function(r,i){return list[i].position!==r.position}),null)}
  }
  /* working calendar */
  function calendarSheet(D,done){
    var c=calConf(D.conf),edit=can('pl_edit');
    sheet('วันทำงานของแผนงาน',function(box,close){
      box.appendChild(el('p',{style:'margin:0;font-size:14px;color:var(--qa-mu)'},'แผนนับเฉพาะวันทำงาน งาน 5 วันที่เริ่มวันจันทร์จะเสร็จวันศุกร์ วันหยุดจะถูกข้าม'));
      var wd=el('div',{class:'qp-days',role:'group','aria-label':'วันทำงาน'});
      [1,2,3,4,5,6,0].forEach(function(d){var cb=el('input',{type:'checkbox',checked:c.work.indexOf(d)>=0?true:null,disabled:edit?null:true});cb.addEventListener('change',function(){c.work=c.work.filter(function(x){return x!==d});if(cb.checked)c.work.push(d)});
        wd.appendChild(el('label',null,cb,['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'][d]))});
      box.appendChild(el('div',{class:'qa-field'},el('span',null,'วันทำงาน'),wd));
      var th=el('input',{type:'checkbox',checked:c.th?true:null,disabled:edit?null:true});th.addEventListener('change',function(){c.th=th.checked;draw()});
      box.appendChild(el('label',{style:'display:flex;gap:8px;align-items:center;min-height:44px'},th,'หยุดวันหยุดนักขัตฤกษ์ (ตามประกาศ ปี 2569–2570)'));
      var stI=el('input',{type:'date',value:c.start||D.S.start,'aria-label':'วันเริ่มโครงการ',disabled:edit?null:true});stI.addEventListener('change',function(){c.start=stI.value});
      box.appendChild(el('label',{class:'qa-field'},el('span',null,'วันเริ่มโครงการ (งานที่ไม่มีงานก่อนหน้าเริ่มวันนี้)'),stI));
      var lwS=el('select',{'aria-label':'แผนล่วงหน้าแสดง',disabled:edit?null:true});[1,2,3,4].forEach(function(n){lwS.appendChild(el('option',{value:n},n+' สัปดาห์'))});lwS.value=String(c.lw||2);lwS.addEventListener('change',function(){c.lw=+lwS.value});
      box.appendChild(el('label',{class:'qa-field'},el('span',null,'แผนล่วงหน้าแสดง (ค่าเริ่มต้นของโครงการ)'),lwS));
      var list=el('div',{class:'qp-hols'});box.appendChild(el('div',{class:'qa-field'},el('span',null,'วันหยุดตั้งแต่วันนี้'),list));
      function draw(){list.textContent='';var cal=calOf(c),fromD=today(),rows=[];
        if(c.th)Object.keys(QP.TH_HOL).forEach(function(k){if(k>=fromD)rows.push({d:k,n:QP.TH_HOL[k],th:true})});
        c.off.forEach(function(x){if(x.d>=fromD)rows.push({d:x.d,n:x.n||'วันหยุดโครงการ'})});
        rows.sort(function(a,b){return a.d<b.d?-1:1});
        rows.forEach(function(r){var on=c.on.indexOf(r.d)>=0,line=el('div',{class:'qp-hol'+(on?' work':'')},el('span',null,shortD(r.d)+' · '+r.n+(on?' (ทำงาน)':'')));
          if(edit){var b=el('button',{type:'button',class:'qa-btn sm'},r.th?(on?'หยุด':'ทำงานวันนี้'):'เอาออก');b.addEventListener('click',function(){
            if(r.th){if(on)c.on=c.on.filter(function(x){return x!==r.d});else c.on.push(r.d)}else c.off=c.off.filter(function(x){return x.d!==r.d});draw()});line.appendChild(b)}
          list.appendChild(line)});
        if(!rows.length)list.appendChild(el('span',{style:'color:var(--qa-mu)'},'ไม่มี'))}
      draw();
      if(edit){var nd=el('input',{type:'date','aria-label':'วันหยุดเพิ่ม'}),nn=el('input',{type:'text','aria-label':'ชื่อวันหยุด',placeholder:'เช่น หยุดเทคอนกรีตไม่ได้'}),ab=el('button',{type:'button',class:'qa-btn sm'},'เพิ่มวันหยุด');
        ab.addEventListener('click',function(){if(!nd.value)return;c.off=c.off.filter(function(x){return x.d!==nd.value}).concat([{d:nd.value,n:nn.value.trim()||'วันหยุดโครงการ'}]);c.on=c.on.filter(function(x){return x!==nd.value});nd.value='';nn.value='';draw()});
        box.appendChild(el('div',{style:'display:flex;gap:6px;flex-wrap:wrap;align-items:center'},nd,nn,ab));
        var sv=el('button',{type:'button',class:'qa-btn pri big'},'บันทึกวันทำงาน');
        sv.addEventListener('click',function(){if(!c.work.length){flash('เลือกวันทำงานอย่างน้อย 1 วัน');return}sv.disabled=true;
          Promise.resolve(A.W.setCalendar(c)).then(function(){close();flash('บันทึกวันทำงานแล้ว · วันในแผนคำนวณใหม่');done()},function(e){sv.disabled=false;flash(e.message)})});
        box.appendChild(sv)}
    });
  }
  /* one task: like the MS Project task information dialog */
  function taskSheet(t,D,done,o){
    o=o||{};var ts=D.ts,S=D.S,x=t&&S.R[t.id],edit=can('pl_edit')&&!o.ro,prog=can('pl_progress')||can('pl_edit'),sum=!!(x&&x.sum);
    var outOf={},byOut={};ts.forEach(function(q){if(S.R[q.id]){outOf[q.id]=S.R[q.id].out;byOut[S.R[q.id].out]=q.id}});
    sheet(t?(x?x.out+' · ':'')+t.name:(o.ms?'จุดสำคัญใหม่':'งานใหม่'),function(box,close){
      var d=t?JSON.parse(JSON.stringify(rowOf(t))):{name:'',wbs:'',dur:o.ms?0:5,weight:0,pct:0,preds:[],channel_id:null,hold_channel_id:null,lvl:o.lvl||0,cons:null,astart:null,afinish:null};
      d.det=JSON.parse(JSON.stringify((t&&t.det)||{}));d.ext=JSON.parse(JSON.stringify((t&&extOf(t))||{}));
      if(t&&!d.cons&&d.start)d.cons={type:'SNET',date:d.start};
      function fld(lbl,inp,hint){return el('label',{class:'qa-field'},el('span',null,lbl),inp,hint?el('span',{class:'qp-hint'},hint):null)}
      function txt(k,lbl,type,extra,dis){var i=el('input',Object.assign({type:type||'text',value:d[k]==null?'':String(d[k]),'aria-label':lbl,disabled:dis?true:null},extra||{}));
        i.addEventListener('input',function(){d[k]=type==='number'?(i.value===''?null:+i.value):i.value});return i}
      var two=function(a,b){return el('div',{class:'qp-two'},a,b)};
      /* A12 contract — header (name + facts), then three tabs: ความคืบหน้า (default for an existing task) · กำหนดการ
       *  (default for a new one) · รายละเอียด. Save / delete stay at the bottom (sticky). Accounts with only pl_progress
       *  see the other tabs as read-only text (review 2.1). The saved object `d` is unchanged. */
      var pP=el('div',{class:'qp-tpanel',role:'tabpanel','data-tab':'prog','aria-label':'ความคืบหน้า'}),pS=el('div',{class:'qp-tpanel',role:'tabpanel','data-tab':'sched','aria-label':'กำหนดการ'}),pD=el('div',{class:'qp-tpanel',role:'tabpanel','data-tab':'det','aria-label':'รายละเอียด'});
      var tabsB=el('div',{class:'qp-ttabs',role:'tablist','aria-label':'ส่วนของงาน'}),tabBtn={};
      function showTab(k){[pP,pS,pD].forEach(function(p){p.hidden=p.getAttribute('data-tab')!==k});Object.keys(tabBtn).forEach(function(n){tabBtn[n].setAttribute('aria-selected',n===k?'true':'false')})}
      [['prog','ความคืบหน้า'],['sched','กำหนดการ'],['det','รายละเอียด']].forEach(function(z){if(z[0]==='prog'&&(!t||sum))return;var b=el('button',{type:'button',role:'tab','data-tab':z[0],class:'qp-ttab'},z[1]);b.addEventListener('click',function(){showTab(z[0])});tabBtn[z[0]]=b;tabsB.appendChild(b)});
      function thd(inp){var n=el('span',{class:'qp-thd'});function up(){n.textContent=inp.value?fullD(inp.value):''}inp.addEventListener('change',up);up();return el('span',{class:'qp-dwrap'},inp,n)}
      box.appendChild(fld('ชื่องาน',txt('name','ชื่องาน','text',{},!edit)));
      if(x)box.appendChild(el('div',{class:'qp-facts'},el('span',null,'เริ่ม ',el('b',null,shortD(x.es))),el('span',null,'เสร็จ ',el('b',null,shortD(x.ef))),el('span',null,el('b',null,String(x.dur)),' วันทำงาน'),
        !sum&&!x.done?el('span',{class:x.tf<0?'bad':x.crit?'crit':''},x.crit?'งานวิกฤต':(C.near(x)?'เกือบวิกฤต · ':'')+'เผื่อได้ '+x.tf+' วัน'+(x.ff<x.tf?' (ไม่กระทบงานถัดไป '+x.ff+' วัน)':'')):null,x.conf?el('span',{class:'bad'},x.conf):null,
        x.slip?el('span',{class:'bad'},'งานที่เหลือทำให้เสร็จช้ากว่าที่วางไว้ '+x.slip+' วัน'):null,
        (function(){var v=D.BS&&QP.variance(S,D.BS,t.id);return v?el('span',{class:v.finish>0?'bad':''},'แผนฐาน '+shortD(v.bs)+' – '+shortD(v.bf)+(v.finish?' · '+(v.finish>0?'ช้า ':'เร็ว ')+Math.abs(v.finish)+' วัน':'')):null})()));
      if(sum)box.appendChild(el('p',{class:'qp-hint'},'งานหลัก: วันเริ่ม วันเสร็จ และ % คำนวณจากงานย่อย · งานก่อนหน้าที่ใส่ที่นี่ใช้กับงานย่อยทั้งหมด'));
      var durI=txt('dur','ระยะเวลา (วันทำงาน)','number',{min:'0',step:'1',inputmode:'numeric'},!edit||sum);
      var msC=el('input',{type:'checkbox',checked:(+d.dur||0)===0?true:null,disabled:!edit||sum?true:null});msC.addEventListener('change',function(){if(msC.checked){d.dur=0;durI.value='0'}else if(!(+d.dur)){d.dur=1;durI.value='1'}});
      durI.addEventListener('input',function(){msC.checked=(+durI.value||0)===0});
      box.append(tabsB,pP,pS,pD);
      if(!sum)pS.appendChild(two(fld('ระยะเวลา (วันทำงาน)',durI),el('label',{class:'qp-check'},msC,'จุดสำคัญ (0 วัน)')));
      /* constraint */
      var ct=el('select',{'aria-label':'ข้อบังคับวัน',disabled:edit?null:true});Object.keys(QP.CONS).forEach(function(k){ct.appendChild(el('option',{value:k,title:k},CONS_TH[k]||QP.CONS[k]))});ct.value=d.cons&&d.cons.type||'ASAP';
      var cd=el('input',{type:'date','aria-label':'วันที่ของข้อบังคับ',value:d.cons&&d.cons.date||'',disabled:edit?null:true});cd.hidden=ct.value==='ASAP';
      ct.addEventListener('change',function(){cd.hidden=ct.value==='ASAP';if(!cd.hidden&&!cd.value)cd.value=x?x.es:today()});
      var cdF=fld('วันที่',thd(cd));cdF.hidden=ct.value==='ASAP';ct.addEventListener('change',function(){cdF.hidden=ct.value==='ASAP'});
      pS.appendChild(two(fld('กำหนดวัน',ct,'ปกติ “ตามงานก่อนหน้า” · ชื่อแบบ MS Project อยู่ในคำอธิบายของตัวเลือก'),cdF));
      /* predecessors, MS Project style text */
      var pt=el('input',{type:'text','aria-label':'งานก่อนหน้า',value:QP.predText(d.preds,function(id){return outOf[id]}),placeholder:'เช่น 3, 5SS+2, 7FF-1',disabled:edit?null:true,autocomplete:'off'});
      var pm=el('span',{class:'qp-hint'});
      function chkP(){var r=QP.parsePreds(pt.value,function(n){return byOut[n]}),me=t&&t.id;
        var bad=r.bad.slice();r.links=r.links.filter(function(l){if(l.id===me){bad.push(outOf[l.id]+' (ตัวเอง)');return false}return true});
        pm.textContent=bad.length?'ไม่พบแถว: '+bad.join(', '):r.links.map(function(l){var q=ts.filter(function(z){return z.id===l.id})[0];return outOf[l.id]+' '+(q?q.name:'')+' · '+QP.LINKS[l.type]+(l.lag?' '+(l.lag>0?'+':'')+l.lag+' วัน':'')}).join(' / ')||'ไม่มี';
        pm.className='qp-hint'+(bad.length?' bad':'');return {links:r.links,bad:bad}}
      pt.addEventListener('input',chkP);chkP();
      var ptF=fld('รหัสงานก่อนหน้าแบบ MS Project',pt,'FS = เสร็จแล้วเริ่ม (ค่าปกติ) · SS = เริ่มพร้อม · FF = เสร็จพร้อม · SF = เริ่มแล้วเสร็จ · +2 = รอ 2 วันทำงาน · -1 = เหลื่อมกัน 1 วัน');
      /* A11 contract — pick predecessors in words: เริ่มหลังงาน [task, searchable] · แบบ (FS เสร็จแล้วจึงเริ่ม / SS เริ่มพร้อมกัน /
       *  FF เสร็จพร้อมกัน; SF only in code mode) · รอ n วัน (negative = เหลื่อมกัน). It writes the same {id,type,lag} list through
       *  the code field (two-way). Not offered: the task itself, its summary tasks, its sub-tasks. A loop is flagged at once. */
      var pe=el('div',{class:'qp-preds'}),pList=el('div',{class:'qp-plist'}),pdl=el('datalist',{id:'qp-ptasks'});
      var meIdx=t?ts.indexOf(t):-1,banned={};if(t){banned[t.id]=1;ancestorsOf(t).forEach(function(q){banned[q.id]=1});blockOf(ts,meIdx).forEach(function(q){banned[q.id]=1})}
      ts.forEach(function(q){if(!banned[q.id]&&S.R[q.id])pdl.appendChild(el('option',{value:outOf[q.id]+' '+q.name}))});
      function links(){return QP.parsePreds(pt.value,function(n){return byOut[n]}).links}
      function loopWith(id){if(!t)return false;var seen={},st_=[id];while(st_.length){var c=st_.pop();if(c===t.id)return true;if(seen[c])continue;seen[c]=1;var q=ts.filter(function(z){return z.id===c})[0];(q&&q.preds||[]).forEach(function(p){if(p&&p.id)st_.push(p.id)})}return false}
      function write(ls){pt.value=QP.predText(ls,function(id){return outOf[id]});chkP();drawP()}
      function drawP(){pList.textContent='';var ls=links();
        ls.forEach(function(l,k){var q=ts.filter(function(z){return z.id===l.id})[0];
          var who=el('input',{type:'text',list:'qp-ptasks','aria-label':'เริ่มหลังงาน','data-pred':String(k),value:outOf[l.id]+' '+(q?q.name:''),disabled:edit?null:true,autocomplete:'off'});
          who.addEventListener('change',function(){var n=(who.value.trim().match(/^[\d.]+/)||[''])[0],id=byOut[n];if(!id||banned[id]){who.value=outOf[l.id]+' '+(q?q.name:'');flash('เลือกงานจากรายการ');return}var L=links();L[k].id=id;write(L)});
          var ty=el('select',{'aria-label':'แบบ',disabled:edit?null:true});[['FS','เสร็จแล้วจึงเริ่ม'],['SS','เริ่มพร้อมกัน'],['FF','เสร็จพร้อมกัน']].concat(l.type==='SF'?[['SF','เริ่มแล้วจึงเสร็จ (SF)']]:[]).forEach(function(o2){ty.appendChild(el('option',{value:o2[0],title:o2[0]},o2[1]))});ty.value=l.type||'FS';
          ty.addEventListener('change',function(){var L=links();L[k].type=ty.value;write(L)});
          var lg=el('input',{type:'number',step:'1','aria-label':'รอ (วันทำงาน)',value:String(l.lag||0),inputmode:'numeric',disabled:edit?null:true});
          var lgT=el('span',{class:'qp-hint'},(+l.lag||0)<0?'เหลื่อมกัน '+(-l.lag)+' วัน':'');
          lg.addEventListener('change',function(){var L=links();L[k].lag=Math.round(+lg.value||0);write(L)});
          var x_=el('button',{type:'button',class:'qa-ic','aria-label':'เอางานก่อนหน้านี้ออก',disabled:edit?null:true},QCU.ic('x',16));x_.addEventListener('click',function(){var L=links();L.splice(k,1);write(L)});
          pList.appendChild(el('div',{class:'qp-prow'+(loopWith(l.id)?' bad':'')},who,ty,el('label',{class:'qp-lag'},'รอ',lg,'วัน',lgT),x_))});
        if(!ls.length)pList.appendChild(el('div',{class:'qp-hint'},'ไม่มีงานก่อนหน้า · เริ่มได้ตั้งแต่วันเริ่มโครงการ (หรือตามกำหนดวัน)'));
        var lp=ls.filter(function(l){return loopWith(l.id)});if(lp.length){pm.textContent='วนกันเป็นวง: '+lp.map(function(l){return outOf[l.id]}).join(', ')+' ต้องมาหลังงานนี้อยู่แล้ว · เอาออกก่อนบันทึก';pm.className='qp-hint bad'}}
      var addP=el('button',{type:'button',class:'qa-btn sm',disabled:edit?null:true},'+ เพิ่มงานก่อนหน้า');
      addP.addEventListener('click',function(){var L=links(),cand=ts.filter(function(q){return !banned[q.id]&&S.R[q.id]&&!L.some(function(l){return l.id===q.id})}),prev=meIdx>0?ts[meIdx-1]:null;
        var pick=prev&&!banned[prev.id]&&cand.indexOf(prev)>=0?prev:cand[cand.length-1];if(!pick){flash('ไม่มีงานให้เลือก');return}L.push({id:pick.id,type:'FS',lag:0});write(L);
        var ins=pList.querySelectorAll('input[list]');if(ins.length){ins[ins.length-1].focus();ins[ins.length-1].select()}});
      var codeB=el('button',{type:'button',class:'qa-btn sm ghost','aria-expanded':'false'},'พิมพ์รหัสแบบ MS Project');ptF.hidden=true;
      codeB.addEventListener('click',function(){ptF.hidden=!ptF.hidden;codeB.setAttribute('aria-expanded',ptF.hidden?'false':'true')});
      pt.addEventListener('change',drawP);
      pe.append(el('div',{class:'qp-sec'},'เริ่มหลังงาน'),pList,el('div',{class:'qp-pbar'},addP,codeB),ptF,pm,pdl);pS.appendChild(pe);drawP();
      /* progress and actual dates */
      if(!sum&&(prog||edit)&&t){
        var pc=el('input',{type:'number',min:'0',max:'100',step:'5','aria-label':'ความคืบหน้า %',value:String(+d.pct||0),inputmode:'numeric'});
        var as=el('input',{type:'date','aria-label':'เริ่มจริง',value:d.astart||''}),af=el('input',{type:'date','aria-label':'เสร็จจริง',value:d.afinish||''});
        pc.addEventListener('input',function(){d.pct=Math.max(0,Math.min(100,+pc.value||0))});as.addEventListener('change',function(){d.astart=as.value||null});af.addEventListener('change',function(){d.afinish=af.value||null;if(af.value){d.pct=100;pc.value='100'}});
        var qk=el('div',{class:'qp-quick',role:'group','aria-label':'% เสร็จ แบบเร็ว'});[0,25,50,75,100].forEach(function(v){var b=el('button',{type:'button',class:'qa-btn sm','data-pct':String(v)},v+'%');b.addEventListener('click',function(){d.pct=v;pc.value=String(v);if(v>=100&&!af.value){af.value=today();d.afinish=af.value;af.dispatchEvent(new Event('change'))}});qk.appendChild(b)});
        pP.appendChild(fld('% เสร็จ',el('span',{class:'qp-pcw'},qk,pc)));
        pP.appendChild(el('div',{class:'qp-two'},fld('เริ่มจริง',thd(as)),fld('เสร็จจริง',thd(af))));
      }
      if(!sum)pD.appendChild(two(fld('มูลค่างาน (BOQ, บาท)',txt('weight','มูลค่าตาม BOQ','number',{min:'0',inputmode:'decimal'},!edit)),fld('รหัสงานของคุณ (ไม่บังคับ)',txt('wbs','รหัสงาน','text',{},!edit))));
      /* task details (stored with the task): what kind of work, who, how much, and whether an inspection finishes it */
      (function(){var D_=d.det;function dt(k,lbl,extra){var i=el('input',Object.assign({type:'text','aria-label':lbl,value:D_[k]==null?'':String(D_[k]),disabled:edit?null:true},extra||{}));i.addEventListener('input',function(){D_[k]=i.value});return i}
        var cl=el('datalist',{id:'qp-cats'});PLAN_CATS.forEach(function(c){cl.appendChild(el('option',{value:c}))});pD.appendChild(cl);
        pD.appendChild(two(fld('หมวดงาน',dt('cat','หมวดงาน',{list:'qp-cats',placeholder:sum?'หมวดของงานย่อยทั้งหมด':'เช่น เหล็กเสริม'})),fld('ผู้รับผิดชอบ / ผู้รับเหมา',dt('resp','ผู้รับผิดชอบ',{placeholder:'เช่น ช่างสมศักดิ์ / บ.ก่อสร้าง'}))));
        if(!sum){pD.appendChild(two(fld('ปริมาณงาน',dt('qty','ปริมาณงาน',{inputmode:'decimal',placeholder:'เช่น 120'})),fld('หน่วย',dt('unit','หน่วย',{placeholder:'เช่น ตร.ม., ตัน, จุด'}))));
          var au=el('input',{type:'checkbox',checked:D_.auto==='insp'?true:null,disabled:edit?null:true});au.addEventListener('change',function(){D_.auto=au.checked?'insp':''});
          pD.appendChild(el('label',{class:'qp-check'},au,'เสร็จเองเมื่อตรวจผ่าน (รายงานที่ผูกกับงานนี้ผ่านครบ หรือใบขอตรวจผ่าน)'))}
        var nt=el('textarea',{rows:'2','aria-label':'หมายเหตุงาน',disabled:edit?null:true});nt.value=D_.note||'';nt.addEventListener('input',function(){D_.note=nt.value});pD.appendChild(fld('หมายเหตุ',nt));
      })();
      if(!sum)PRO.extForm(t,d,x,edit||(!!t&&can('pl_edit')),t?pP:pS,fld);
      /* reports linked to this task (report header “งานจากแผนงาน”) */
      if(t){var lr=linkedReports(t.id);var lw=el('div',{class:'qp-task-reports'},el('div',{class:'qp-sec'},'รายงานตรวจของงานนี้ ('+lr.length+')'));
        lr.slice(0,6).forEach(function(dd){var st=repStats(dd);lw.appendChild(el('button',{type:'button',class:'qa-row',onclick:function(){close();openDoc(dd.id)}},el('span',{class:'qa-rt'},el('b',null,(dd.data.meta.docno||'')+' '+(dd.data.meta.work||'')),el('span',null,fmtDate(dd.data.meta.date)+' · ผ่าน '+st.ok+' · ค้าง '+st.open))))});
        if(can('ins_create')){var nr=el('button',{type:'button',class:'qa-btn'},ic('plus',16),'ส่งรายงานตรวจของงานนี้');nr.addEventListener('click',function(){close();newReportFor(t)});lw.appendChild(nr)}
        pP.appendChild(lw)}
      function chSel(lbl,k,filter){var s=el('select',{'aria-label':lbl,disabled:edit?null:true},el('option',{value:''},'—'));
        A.M.channels.filter(filter).forEach(function(c){s.appendChild(el('option',{value:c.id},c.name+(c.hold?' ('+c.hold+')':'')))});s.value=d[k]||'';s.addEventListener('change',function(){d[k]=s.value||null});return s}
      pS.appendChild(two(fld('ชั้น / โซน',chSel('ชั้น / โซน','channel_id',function(c){return c.kind==='zone'})),fld('ต้องรอจุดหยุดตรวจผ่านก่อน',chSel('ต้องรอจุดหยุดตรวจผ่านก่อน','hold_channel_id',function(c){return c.kind==='zone'&&c.hold==='H'}))));
      var h=t&&heldBy(t);if(h)(sum?pS:pP).appendChild(el('div',{class:'qa-note bad'},'ยังเริ่มไม่ได้: จุดหยุดตรวจ '+h.label+' · '+h.why));
      /* plan → request: ask for the hold-point inspection this task waits for; passing it unlocks the task by itself */
      (function(){var O=window.__qcOnline;if(!t||sum||!O||!O.reqTask||!O.reqTask())return;
        var mine=(O.requests()||[]).filter(function(r){return r.task_id===t.id&&r.status!=='cancelled'});
        mine.slice(-2).forEach(function(r){pP.appendChild(el('div',{class:'qa-note '+(r.status==='passed'?'ok':'')},'ใบขอตรวจ “'+r.title+'”: '+({requested:'รอผู้ตรวจรับนัด',accepted:'รับนัดแล้ว',passed:'ตรวจผ่าน · งานนี้เริ่มได้',failed:'ตรวจไม่ผ่าน'}[r.status]||r.status)))});
        if(O.canCreate&&O.canCreate()&&!mine.some(function(r){return r.status==='requested'||r.status==='accepted'})){
          var rb=el('button',{type:'button',class:'qa-btn'},ic('lock',16),'ขอตรวจจุดหยุดตรวจก่อนเริ่มงานนี้');
          rb.addEventListener('click',function(){close();O.requestForm({hold:true,task:t.id,next:t.name})});pP.appendChild(rb)}})();
      var acts=el('div',{class:'qa-actions qp-tacts'});
      if(edit||prog){var sv=el('button',{type:'button',class:'qa-btn pri big'},'บันทึก');sv.addEventListener('click',function(){
          if(!String(d.name||'').trim()){flash('ใส่ชื่องาน');return}
          var P_=chkP();if(P_.bad.length){flash('แก้งานก่อนหน้าก่อน: '+P_.bad.join(', '));return}
          if(h&&(+d.pct||0)>(+(t&&t.pct)||0)){flash('ยังเริ่มไม่ได้จนกว่าจุดหยุดตรวจ '+h.label+' จะผ่าน');return}
          if(d.astart&&d.afinish&&d.afinish<d.astart){flash('วันเสร็จจริงต้องไม่ก่อนวันเริ่มจริง');return}
          if((d.astart&&d.astart>today())||(d.afinish&&d.afinish>today())){flash('วันจริงต้องไม่เกินวันนี้');return}
          var row=rowOf(Object.assign({},t||{},d));
          if(edit){row.preds=P_.links.concat(packed(d));row.cons=ct.value==='ASAP'?{type:'ASAP'}:{type:ct.value,date:cd.value||null};if(row.cons.type!=='ASAP'&&!row.cons.date){flash('ใส่วันที่ของข้อบังคับ');return}
            row.start=row.cons.type==='SNET'||row.cons.type==='MSO'?row.cons.date:null}
          /* MS Project: % > 0 sets the actual start to the planned start, 100% sets the actual finish */
          if(x&&!sum){if((+row.pct||0)>0&&!row.astart)row.astart=x.es<=today()?x.es:today();if((+row.pct||0)>=100&&!row.afinish)row.afinish=x.ef<=today()?x.ef:today();if((+row.pct||0)<100)row.afinish=null}
          var rows=[row];
          if(!t){var list=ts.slice(),at=o.at==null?list.length:o.at;row.position=0;list.splice(at,0,row);delete row.id;rows=renumber(list);rows[at]=Object.assign(rows[at],{id:undefined});
            rows=rows.filter(function(r,i){return i===at||list[i].position!==r.position});rows.forEach(function(r){if(r.id===undefined)delete r.id})}
          sv.disabled=true;saveRows(rows).then(function(){close();flash('บันทึกแล้ว');done()},function(e){sv.disabled=false;flash(e.message)})});acts.appendChild(sv)}
      if(edit&&t){var blk=blockOf(ts,ts.indexOf(t)),dl=el('button',{type:'button',class:'qa-btn danger'},blk.length>1?'ลบงานนี้และงานย่อย '+(blk.length-1)+' งาน':'ลบงาน');
        QCU.arm(dl,{armed:'กดอีกครั้งเพื่อลบ',onConfirm:function(){var p=Promise.resolve();blk.forEach(function(b){p=p.then(function(){return A.W.deletePlanTask(b.id)})});p.then(function(){close();flash('ลบแล้ว');done()},function(e){flash(e.message)})}});acts.appendChild(dl)}
      if(o.ro||!edit){   /* review 2.1: what cannot be changed here is shown as text, not as greyed-out boxes that look editable */
        box.querySelectorAll('input:disabled,select:disabled').forEach(function(i){
          if(i.type==='checkbox'){var lb=i.closest('label');if(lb&&!i.checked)lb.remove();else i.remove();return}
          var v=i.tagName==='SELECT'?((i.options[i.selectedIndex]||{}).text||''):i.value;i.replaceWith(el('span',{class:'qp-rov'},v&&v!=='—'?v:'—'))});
        box.insertBefore(el('div',{class:'qa-note'},o.ro?(prog&&!sum&&t?'อัปเดต % เสร็จและวันจริงด้านล่างได้ · ':'ดูอย่างเดียวบนจอนี้ · ')+'แก้โครงสร้างแผนทำบนจอกว้าง':'คุณดูแผนได้ · แก้แผนได้เฉพาะผู้มีสิทธิ์แก้แผนงาน'+(prog&&!sum&&t?' · อัปเดต % เสร็จและวันจริงได้':'')),box.firstChild);
      }
      box.appendChild(acts);
      showTab(t&&!sum?'prog':'sched');
    });
  }
  var CM_TH={assigned:'รอรับปาก',promised:'รับปากแล้ว',declined:'ทำไม่ได้',blocked:'ติดอุปสรรค',done:'เสร็จ',held:'รอจุดหยุดตรวจ'};
  /* after an answer: render(), not reloadAll() — that one skips the redraw when only a commitment changed */
  function answerRow(t,c){
    var w=el('div',{class:'qa-actions'});
    [['promised','รับปาก'],['done','เสร็จ'],['blocked','ติดอุปสรรค'],['declined','ทำไม่ได้']].forEach(function(s){if(c.state===s[0])return;
      var b=el('button',{type:'button',class:'qa-btn sm'+(s[0]==='done'||s[0]==='promised'?' pri':'')},s[1]);
      function send(why){return A.W.answer(t.id,c.week,s[0],why,s[0]==='done'?100:null).then(function(st){flash(st==='held'?'ยังเริ่มไม่ได้: จุดหยุดตรวจยังไม่ผ่าน':'บันทึกแล้ว');render()},function(e){flash(e.message)})}
      b.addEventListener('click',function(){var h=(s[0]==='done'||s[0]==='promised')&&heldBy(t);
        if(h){flash((s[0]==='done'?'ยังปิดงานไม่ได้':'ยังเริ่มไม่ได้')+': จุดหยุดตรวจ '+h.label+' ยังไม่ผ่าน');return}
        if(s[0]==='blocked'||s[0]==='declined')PRO.whySheet(t.name,s[1],send);else send('')});w.appendChild(b)});
    return w;
  }
  function assignSheet(t,wk){
    sheet('มอบงาน · '+t.name,function(box,close){
      var s=el('select',{'aria-label':'มอบให้',style:'min-height:48px;border-radius:8px;border:1px solid #C9D2DC'});
      A.W.projectPeople().then(function(ps){(ps||[]).forEach(function(p){s.appendChild(el('option',{value:p.id},p.name||p.email))})});
      var b=el('button',{type:'button',class:'qa-btn pri big'},'มอบงาน');
      b.addEventListener('click',function(){if(!s.value)return;b.disabled=true;A.W.assign({task_id:t.id,week:wk,user_id:s.value}).then(function(){close();flash('มอบงานแล้ว · รอรับปาก');render()},function(e){b.disabled=false;flash(e.message)})});
      box.append(el('label',{class:'qa-field'},el('span',null,'มอบให้'),s),b);
    });
  }
  function planTasksMine(pad){
    if(!A.ONLINE){pad.appendChild(el('p',{class:'qa-empty'},'งานในแผนที่ถูกมอบให้คุณใช้ได้ในโหมดออนไลน์'));return}
    planData().then(function(D){var ts=D.ts,C={R:D.S.R},wk=monday();
      return A.W.commitments(ts.map(function(t){return t.id})).then(function(cm){
        var mine=(cm||[]).filter(function(c){return c.user_id===myId()&&c.week===wk});
        mine.forEach(function(c){var t=ts.filter(function(x){return x.id===c.task_id})[0];if(!t)return;
          var card=el('div',{class:'qa-card',style:'padding:10px 12px;display:flex;flex-direction:column;gap:6px'},el('b',null,t.name),el('span',{style:'font-size:13px;color:var(--qa-mu)'},(CM_TH[c.state]||c.state)+' · '+fmtDate(C.R[t.id].es)+' – '+fmtDate(C.R[t.id].ef)));
          card.appendChild(answerRow(t,c));pad.appendChild(card)});
        if(!mine.length)pad.appendChild(el('p',{class:'qa-empty'},'สัปดาห์นี้ยังไม่มีงานในแผนที่มอบให้คุณ'));
      })}).catch(function(e){pad.appendChild(el('p',{class:'qa-empty'},e.message))});
  }
  /* figures, look-ahead, milestones, baselines, print: pwa-plan-pro.js */
  var PRO=window.QAplanPro(A,{C:C,blockOf:blockOf,answerRow:answerRow,assignSheet:assignSheet,baseName:baseName,baseNo:baseNo,calOf:calOf,dAdd:dAdd,dDiff:dDiff,dIso:dIso,effMode:effMode,extOf:extOf,finText:finText,fullD:fullD,heldBy:heldBy,leafTs:leafTs,monday:monday,planMode:planMode,qpSave:qpSave,qpState:qpState,refName:refName,rowOf:rowOf,saveRows:saveRows,scurve:scurve,shortD:shortD,slipOf:slipOf,taskInfo:taskInfo,taskSheet:taskSheet,voText:voText,TH_MON:TH_MON,CM_TH:CM_TH});
  return {actualPct:actualPct,ancestorsOf:ancestorsOf,answerRow:answerRow,assignSheet:assignSheet,blockOf:blockOf,calConf:calConf,calOf:calOf,calendarSheet:calendarSheet,cpm:cpm,dAdd:dAdd,dDiff:dDiff,dIso:dIso,dObj:dObj,detOf:detOf,drawPlan:drawPlan,heldBy:heldBy,leafTs:leafTs,linkedReports:linkedReports,maxD:maxD,monday:monday,planAuto:planAuto,planAutoSoon:planAutoSoon,planData:planData,planMode:planMode,planSummary:planSummary,planTasksMine:planTasksMine,plannedPct:plannedPct,progressCard:progressCard,qpSave:qpSave,qpState:qpState,refName:refName,refPct:refPct,renumber:renumber,reqHolds:reqHolds,rowOf:rowOf,saveRows:saveRows,sched:sched,scurve:scurve,shortD:shortD,sortTs:sortTs,taskInfo:taskInfo,taskSheet:taskSheet};
};
