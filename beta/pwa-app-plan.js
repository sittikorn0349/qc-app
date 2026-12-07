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
  var QP=window.QCPlan;
  /* project calendar settings: {work:[1..6], th:true, off:[{d,n}], on:[dates], start} */
  function calConf(c){c=c||{};return {work:Array.isArray(c.work)&&c.work.length?c.work:[1,2,3,4,5,6],th:c.th!==false,off:(c.off||[]).filter(function(x){return x&&x.d}),on:(c.on||[]).slice(),start:c.start||''}}
  function calOf(c){c=calConf(c);var hol=c.th?Object.assign({},QP.TH_HOL):{};c.off.forEach(function(x){hol[x.d]=x.n||'วันหยุดโครงการ'});
    try{return QP.Calendar({work:c.work,hol:hol,on:c.on})}catch(e){return QP.Calendar({})}}
  function sortTs(ts){return (ts||[]).filter(function(t){return t&&String(t.id).indexOf('pcal_')!==0}).slice().sort(function(a,b){return (a.position||0)-(b.position||0)})}
  /* one schedule for a task list (the baseline is scheduled on the same calendar) */
  function sched(ts,conf){var c=calConf(conf);return QP.schedule(ts,{cal:calOf(c),start:c.start||undefined,status:today()})}
  /* the plan, its latest baseline and the calendar, scheduled */
  function planData(){
    return Promise.all([A.W.plan(),A.W.baselines(),A.W.calendar?A.W.calendar():Promise.resolve(null),A.W.progress?A.W.progress():null]).then(function(r){
      var ts=sortTs((r[0]||[]).map(function(x){return window.QCPlan?QCPlan.unpack(x):x})),bases=r[1]||[],base=bases[0]||null,conf=calConf(r[2]),S=sched(ts,conf);
      PLAN_ALL=ts;
      var BS=base&&base.snapshot&&base.snapshot.length?sched(sortTs(base.snapshot.map(QP.unpack)),conf):null;
      return {ts:ts,base:base,conf:conf,S:S,BS:BS,snaps:(r[3]||[]).filter(function(x){return x&&x.day})};
    });
  }
  /* compatibility for the week view and the S-curve: R[id].es/ef/dur/float/crit */
  function cpm(ts,conf){var S=sched(sortTs(ts),conf);Object.keys(S.R).forEach(function(k){S.R[k].float=S.R[k].tf});return {R:S.R,end:S.finish,S:S}}
  function maxD(a,b){return a>b?a:b}
  /* a hold point on a task or on any summary task above it keeps the task from starting (review #13) */
  var PLAN_ALL=[];
  var PLAN_CATS=['เหล็กเสริม','แบบหล่อ / นั่งร้าน','คอนกรีต','งานก่ออิฐ / ฉาบ','งานไฟฟ้า','งานสุขาภิบาล','งานสถาปัตย์ / อื่นๆ','งานโครงสร้างเหล็ก','งานดิน / ฐานราก','งานหลังคา'];
  function linkedReports(id){return A.M.docs.filter(function(d){var m=d.data&&d.data.meta;return m&&m.task===id&&!d.data.deletedAt}).sort(function(a,b){return String(b.data.meta.date||'').localeCompare(String(a.data.meta.date||''))})}
  /* what a report needs to know about a task: name, its group (nearest summary task) and category, zone */
  function taskInfo(t){var an=PLAN_ALL.length?ancestorsOf(t):[],g=an[0]||null,c=t.channel_id&&chById(t.channel_id);
    var cat=(t.det&&t.det.cat)||an.map(function(a){return a.det&&a.det.cat}).filter(Boolean)[0]||'';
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
      var o=itemsIn(c.id).filter(function(x){return x.st.open});if(o.length)return {ch:c,n:o.length,via:k?list[k]:null,label:'#'+c.name,why:'ค้าง '+o.length+' รายการ'}}
    return null}
  function leafTs(ts,S){return ts.filter(function(t){return S.R[t.id]&&!S.R[t.id].sum})}
  function weightOf(t,mode,S){return mode==='days'?Math.max(1,S&&S.R[t.id]?S.R[t.id].dur:(+t.dur||1)):(+t.weight||0)}
  /* “แผน” to measure against: the locked baseline when there is one (so moving the live plan cannot make the job look on time), else the live plan */
  function baseTs(D){if(!D.BS)return null;if(!D._bts)D._bts=sortTs(D.base.snapshot.map(QP.unpack));return D._bts}
  /** Planned % at date `at` to measure progress against: the locked baseline if one exists, else the live plan.
   *  in: D = planData() result, mode = 'dur'|'boq' weighting, at = 'YYYY-MM-DD'  out: 0..100 */
  function refPct(D,mode,at){return D.BS?plannedPct(baseTs(D),D.BS,mode,at):plannedPct(D.ts,D.S,mode,at)}
  function refName(D){return D.BS?'แผนฐาน':'แผน'}
  function plannedPct(ts,S,mode,at){var W_=0,P=0;leafTs(ts,S).forEach(function(t){var w=weightOf(t,mode,S);W_+=w;P+=w*S.frac(t.id,at)});return W_?P/W_*100:0}
  function actualPct(ts,S,mode){var W_=0,P=0;leafTs(ts,S).forEach(function(t){var w=weightOf(t,mode,S);W_+=w;P+=w*(+t.pct||0)/100});return W_?P/W_*100:0}
  /* actual progress on a past date, from the actual start/finish and today's % (the app keeps no daily snapshots):
     a task counts 0 before its actual start, its % from its actual finish (or today), straight line in between */
  function actualPctAt(ts,S,mode,at){var W_=0,P=0,td=today();leafTs(ts,S).forEach(function(t){var w=weightOf(t,mode,S);W_+=w;var pc=(+t.pct||0)/100;if(!pc)return;
      var st=t.astart||(S.R[t.id]&&S.R[t.id].es)||td,fi=(pc>=1&&t.afinish)?t.afinish:td;if(fi<st)fi=st;
      if(at<st)return;if(at>=fi){P+=w*pc;return}var a=dDiff(at,st),b=Math.max(1,dDiff(fi,st));P+=w*pc*a/b});return W_?P/W_*100:0}
  function planMode(){var p=A.M.projects.filter(function(x){return x.id===A.M.project})[0]||{};return lsJ('qa-wt:'+A.M.project,p.weighting||'boq')}
  function scurve(D,mode){
    var ts=D.ts,S=D.S;if(!leafTs(ts,S).length)return null;
    var s=S.start,e=S.finish;if(D.BS){if(D.BS.start<s)s=D.BS.start;if(D.BS.finish>e)e=D.BS.finish}var n=Math.max(1,dDiff(e,s));
    var Wd=320,Hd=120,pts=[],bpts=[];
    for(var i=0;i<=24;i++){var at=dAdd(s,Math.round(n*i/24));pts.push([i/24*Wd,Hd-plannedPct(ts,S,mode,at)/100*Hd]);if(D.BS)bpts.push([i/24*Wd,Hd-plannedPct(baseTs(D),D.BS,mode,at)/100*Hd])}
    var tx=Math.max(0,Math.min(1,dDiff(today(),s)/n))*Wd,ty=Hd-actualPct(ts,S,mode)/100*Hd,apts=[];
    /* item 19: with recorded daily progress (server 016, value-weighted) the actual line is the record, not an estimate */
    var rec=mode==='boq'&&D.snaps&&D.snaps.length>0;
    if(rec)D.snaps.forEach(function(r){var d=String(r.day).slice(0,10);if(d<s||d>today())return;apts.push([dDiff(d,s)/n*Wd,Hd-Math.max(0,Math.min(100,+r.pct||0))/100*Hd])});
    else for(var j=0;j<=24;j++){var aj=dAdd(s,Math.round(n*j/24));if(aj>today())break;apts.push([j/24*Wd,Hd-actualPctAt(ts,S,mode,aj)/100*Hd])}
    if(apts.length&&tx>apts[apts.length-1][0])apts.push([tx,ty]);
    function path(a){return a.map(function(p,i){return (i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)}).join(' ')}
    var NS='http://www.w3.org/2000/svg',svg=/** @type {SVGSVGElement} */(document.createElementNS(NS,'svg'));svg.setAttribute('viewBox','-4 -4 '+(Wd+8)+' '+(Hd+8));svg.setAttribute('role','img');
    svg.setAttribute('aria-label','เส้นความคืบหน้า: '+refName(D)+' '+refPct(D,mode,today()).toFixed(1)+'% ทำได้ '+actualPct(ts,S,mode).toFixed(1)+'%');svg.style.cssText='width:100%;max-width:520px;height:auto';
    function add(tag,a){var x=document.createElementNS(NS,tag);Object.keys(a).forEach(function(k){x.setAttribute(k,a[k])});svg.appendChild(x);return x}
    add('rect',{x:0,y:0,width:Wd,height:Hd,fill:'none',stroke:'currentColor','stroke-opacity':'.15'});
    /* with a locked baseline: baseline = the solid blue reference; today's (editable) plan only a faint dotted line */
    if(bpts.length){add('path',{d:path(pts),fill:'none',stroke:'currentColor','stroke-opacity':'.4','stroke-dasharray':'2 3','stroke-width':'1.2'});add('path',{d:path(bpts),fill:'none',stroke:'#2F5D9A','stroke-width':'2'})}
    else add('path',{d:path(pts),fill:'none',stroke:'#2F5D9A','stroke-width':'2'});
    add('line',{x1:tx,y1:0,x2:tx,y2:Hd,stroke:'#C2372E','stroke-dasharray':'3 3'});
    if(apts.length>1)add('path',{d:path(apts),fill:'none',stroke:'#E8590C','stroke-width':'2'});
    add('circle',{cx:tx,cy:ty,r:4,fill:'#E8590C'});
    /** @type {Array<[number,string]>} */([[0,'100%'],[Hd/2,'50%'],[Hd,'0%']]).forEach(function(g){add('line',{x1:0,y1:g[0],x2:Wd,y2:g[0],stroke:'currentColor','stroke-opacity':'.08'});var tt=add('text',{x:2,y:g[0]?g[0]-2:9,'font-size':'8',fill:'currentColor','fill-opacity':'.55'});tt.textContent=g[1]});
    var cap=el('div',{style:'display:flex;justify-content:space-between;font-size:11px;color:var(--qa-mu);max-width:520px'},el('span',null,fmtDate(s)),el('span',{'data-actual':rec?'record':'estimate'},'เส้นแดง = วันนี้ · เส้นส้ม = '+(rec?'ทำได้จริงจากบันทึกรายวัน ('+D.snaps.length+' วัน)':'ทำได้จริง (ประมาณจาก % ปัจจุบัน)')),el('span',null,fmtDate(e)));
    return el('div',null,el('b',{style:'font-size:14px'},'S-curve: '+refName(D)+' เทียบ ทำได้จริง'),svg,cap,el('div',{style:'font-size:12px;color:var(--qa-mu)'},
      (bpts.length?'เส้นน้ำเงิน = แผนฐานที่ล็อกไว้'+(D.base&&D.base.created_at?' ('+fmtDate(D.base.created_at)+')':'')+' · เส้นจุด = แผนปัจจุบัน':'เส้นน้ำเงิน = แผนปัจจุบัน (ยังไม่ล็อกแผนฐาน เส้นนี้ขยับตามการแก้แผน)')+' · เส้นส้ม = ทำได้จริง (คิดจากวันเริ่ม/เสร็จจริงและ % ล่าสุด)'));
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
          if(r.warnings.length)pv.appendChild(el('div',{class:'qa-note warn',style:'font-size:12px'},r.warnings.slice(0,5).join(' · ')));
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
  function progressCard(pad){
    var box=el('div',{class:'qa-card',style:'padding:12px 14px;display:flex;flex-direction:column;gap:8px'});pad.appendChild(box);
    box.appendChild(el('b',null,'ความคืบหน้าตามแผน'));
    planData().then(function(D){var ts=D.ts;
      if(!ts.length){box.appendChild(el('span',{style:'color:var(--qa-mu)'},'ยังไม่มีแผนงาน · เพิ่มได้ที่ “แผนงาน”'));return}
      var mode=planMode(),pl=refPct(D,mode,today()),ac=actualPct(ts,D.S,mode),gap=ac-pl;
      if(today()<D.S.start&&ac===0){   /* not started yet: no "ahead of plan" (review #11) */
        box.append(el('span',null,'ยังไม่ถึงวันเริ่มงาน · เริ่ม '+fmtDate(D.S.start)+' · คาดว่าเสร็จ '+fmtDate(D.S.finish)+' ('+D.S.days+' วันทำงาน)'),el('a',{href:'#/plan',class:'qa-btn sm'},'เปิดแผนงาน'));return}
      box.append(el('div',{style:'display:flex;gap:16px;flex-wrap:wrap'},el('span',null,refName(D)+' ',el('b',null,pl.toFixed(1)+'%')),el('span',null,'ทำได้ ',el('b',null,ac.toFixed(1)+'%')),
        el('span',{style:'color:'+(gap<-5?'var(--qa-red)':gap<0?'var(--qa-ora)':'var(--qa-grn)')},(gap>=0?'เร็วกว่า':'ช้ากว่า')+refName(D)+' '+Math.abs(gap).toFixed(1)+'%')),
        el('span',{style:'font-size:13px'},'คาดว่าเสร็จ '+fmtDate(D.S.finish)+(D.BS?' · แผนฐาน '+fmtDate(D.BS.finish)+(D.S.finish>D.BS.finish?' (ช้ากว่า '+(calOf(D.conf).diff(D.BS.finish,D.S.finish))+' วันทำงาน)':''):'')),
        el('span',{style:'font-size:12px;color:var(--qa-mu)'},'ถ่วงน้ำหนักด้วย'+(mode==='days'?'จำนวนวันทำงาน':'มูลค่าตาม BOQ')+(D.base?' · แผนฐานอนุมัติ '+fmtDate(D.base.approved_at):' · ยังไม่มีแผนฐาน')));
      var sv=scurve(D,mode);if(sv)box.appendChild(sv);
      if(planOn())box.appendChild(el('a',{href:'#/plan',class:'qa-btn sm'},'เปิดแผนงาน'));
    }).catch(function(){box.appendChild(el('span',{style:'color:var(--qa-mu)'},'โหลดแผนงานไม่สำเร็จ'))});
  }

  /* --- the Gantt view --- */
  var QP_ZOOM={day:{px:30,label:'วัน'},week:{px:12,label:'สัปดาห์'},month:{px:4,label:'เดือน'}};
  var TH_MON=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'],TH_DOW=['อา','จ','อ','พ','พฤ','ศ','ส'];
  function dObj(iso){return new Date(iso+'T00:00:00')}
  function shortD(iso){if(!iso)return '';var d=dObj(iso);return d.getDate()+' '+TH_MON[d.getMonth()]+' '+String(d.getFullYear()+543).slice(-2)}
  function qpState(){return lsJ('qa-qp:'+A.M.project,{zoom:'week',cols:'',fold:{},sel:''})}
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
   *   - if det.auto==='insp' and pct<100: pct=100 + actual finish=today when every non-blank item of its linked
   *     reports is ok or closed (none carried), or its latest hold request passed
   *  never lowers progress or clears dates; returns a promise (saved rows) */
  function planAuto(){autoAt=Date.now();if(!can('pl_edit'))return Promise.resolve();
    return planData().then(function(D){var rows=[],msg=[],td=today(),O=window.__qcOnline,rq=O&&O.requests?O.requests()||[]:[];
      D.ts.forEach(function(t){var x=D.S.R[t.id];if(!x||x.sum)return;var lr=linkedReports(t.id),ch={};
        if(lr.length&&!t.astart){var d0=lr.map(function(d){return d.data.meta.date||''}).filter(Boolean).sort()[0]||td;ch.astart=d0>td?td:d0}
        if(t.det&&t.det.auto==='insp'&&(+t.pct||0)<100){
          var its=[];lr.forEach(function(d){(d.data.items||[]).forEach(function(it){if(!blankRow(it))its.push(it)})});
          var repOk=its.length&&its.every(function(it){var st=statusOf(it);return it.res==='ok'||(!st.open&&(it.res==='fix'||it.res==='bad')&&st.k!=='carried')});
          var mine=rq.filter(function(r){return r.task_id===t.id&&r.status!=='cancelled'}).sort(function(a,b){return String(a.created_at||'9')<String(b.created_at||'9')?1:-1})[0];
          if(repOk||(mine&&mine.status==='passed')){ch.pct=100;ch.afinish=td;if(!t.astart&&!ch.astart)ch.astart=td;msg.push(t.name+' เสร็จ (ตรวจผ่าน)')}}
        if(Object.keys(ch).length){if(ch.astart&&!ch.pct)msg.push(t.name+' เริ่มแล้ว (มีรายงานตรวจ)');rows.push(rowOf(Object.assign({},t,ch)))}});
      if(!rows.length)return;
      return saveRows(rows).then(function(){flash('อัปเดตแผนงานอัตโนมัติ: '+msg.slice(0,2).join(' · ')+(msg.length>2?' และอีก '+(msg.length-2):''));if(A.route.name==='plan'||A.route.name==='overview')render()},function(){});
    }).catch(function(e){try{console.warn('planAuto',e&&e.message)}catch(x){}})}
  function detOf(t){var d=t&&(t.det||((t.preds||[]).filter(function(p){return p&&p.$d})[0]||{}).$d);if(!d)return null;var o={};['cat','resp','unit','qty','note','auto'].forEach(function(k){if(d[k]!=null&&d[k]!=='')o[k]=d[k]});return Object.keys(o).length?o:null}
  function rowOf(t){return {id:t.id,name:t.name,wbs:t.wbs||'',start:t.start||null,dur:Math.max(0,Math.round(+t.dur||0)),weight:+t.weight||0,pct:+t.pct||0,preds:(t.preds||[]).filter(function(p){return p&&!p.$x&&!p.$d}).concat(detOf(t)?[{$d:detOf(t)}]:[]),
    channel_id:t.channel_id||null,hold_channel_id:t.hold_channel_id||null,position:t.position||0,lvl:+t.lvl||0,cons:t.cons||null,astart:t.astart||null,afinish:t.afinish||null}}
  function renumber(ts){return ts.map(function(t,i){var r=rowOf(t);r.position=(i+1)*10;return r})}

  VIEWS.plan=function(tab){
    if(!planOn()){A.mainEl.appendChild(el('div',{class:'qa-pad'},el('p',{class:'qa-empty'},'บัญชีนี้ไม่ได้ใช้แผนงาน · ถ้าต้องอัปเดตความคืบหน้า ขอให้ผู้ดูแลโครงการเพิ่มสิทธิ์ “อัปเดตความคืบหน้า”'),el('a',{href:'#/',class:'qa-btn'},'กลับหน้าแรก')));return}
    tab=tab||'master';
    var st=qpState();
    A.mainEl.appendChild(header('แผนงาน','ตาราง + แกนต์ · นับวันทำงาน',{back:'#/'}));
    var tl=el('div',{role:'tablist','aria-label':'มุมมองแผน',class:'qp-tabs'});
    [['master','แผนหลัก'],['3w','3 สัปดาห์'],['week','สัปดาห์นี้']].forEach(function(x){tl.appendChild(el('a',{role:'tab',href:'#/plan/'+x[0],'aria-selected':tab===x[0]?'true':'false',class:'qa-chip'+(tab===x[0]?' on':'')},x[1]))});
    A.mainEl.appendChild(tl);
    if(tab==='week'){var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
      planData().then(function(D){var C={R:D.S.R};Object.keys(C.R).forEach(function(k){C.R[k].float=C.R[k].tf});planWeek(pad,leafTs(D.ts,D.S),C)}).catch(function(e){pad.appendChild(el('p',{class:'qa-empty'},'โหลดแผนไม่สำเร็จ: '+e.message))});return}
    var wrap=el('div',{class:'qp-wrap'});A.mainEl.appendChild(wrap);
    /* phones and narrow tablets: a read-only summary first (decision 9.1: the full editor is for a wide screen);
       the Gantt stays one tap away, view-only */
    var narrow=window.innerWidth<900;
    planData().then(function(D){if(narrow&&!st.roGantt)planSummary(wrap,D,tab,st);else drawPlan(wrap,D,tab,st,{ro:narrow})}).catch(function(e){wrap.appendChild(el('p',{class:'qa-empty'},'โหลดแผนไม่สำเร็จ: '+e.message))});
  };
  function planSummary(wrap,D,tab,st){
    wrap.textContent='';
    var sc=el('div',{class:'qa-scroll'}),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);wrap.appendChild(sc);
    var ts=D.ts,S=D.S,R=S.R,mode=planMode(),lv=leafTs(ts,S);
    pad.appendChild(el('div',{class:'qa-note info',style:'padding:10px 12px;border-radius:10px;background:var(--qa-soft);font-size:14px'},'แก้แผน ย้ายลำดับ และเส้นทางงาน ใช้บนคอมหรือแท็บเล็ตแนวนอน · บนมือถือดูสรุปความคืบหน้า และอัปเดต % งานของคุณได้'));
    if(!ts.length){pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีงานในแผน'));return}
    var pl=refPct(D,mode,today()),ac=actualPct(ts,S,mode),gap=ac-pl,before=today()<S.start&&ac===0;
    var card=el('div',{class:'qa-card',style:'padding:12px 14px;display:flex;flex-direction:column;gap:6px'});pad.appendChild(card);
    card.appendChild(el('b',null,'ความคืบหน้ารวม'));
    if(before)card.appendChild(el('span',null,'ยังไม่ถึงวันเริ่มงาน · เริ่ม '+fmtDate(S.start)));
    else card.appendChild(el('div',{style:'display:flex;gap:14px;flex-wrap:wrap;font-size:15px'},el('span',null,refName(D)+' ',el('b',null,pl.toFixed(1)+'%')),el('span',null,'ทำได้ ',el('b',null,ac.toFixed(1)+'%')),
      el('span',{style:'color:'+(gap<-5?'var(--qa-red)':gap<0?'var(--qa-ora)':'var(--qa-grn)')},(gap>=0?'เร็วกว่า':'ช้ากว่า')+refName(D)+' '+Math.abs(gap).toFixed(1)+'%')));
    if(!D.BS&&!before)card.appendChild(el('span',{style:'font-size:13px;color:var(--qa-mu)'},'ยังไม่ได้ล็อกแผนฐาน · เทียบกับแผนปัจจุบันซึ่งแก้ได้ ล็อกแผนฐานเพื่อวัดผลจริง'));
    card.appendChild(el('span',{style:'font-size:14px'},'คาดว่าเสร็จ '+fmtDate(S.finish)+(D.BS?' · แผนฐาน '+fmtDate(D.BS.finish)+(S.finish>D.BS.finish?' (ช้ากว่า '+calOf(D.conf).diff(D.BS.finish,S.finish)+' วันทำงาน)':''):'')));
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
    var g=el('button',{type:'button',class:'qa-btn big',style:'margin-top:8px'},'ดูแกนต์');
    g.addEventListener('click',function(){var q=qpState();q.roGantt=true;qpSave(q);drawPlan(wrap,D,tab,q,{ro:true})});pad.appendChild(g);
  }
  function drawPlan(wrap,D,tab,st,o){
    o=o||{};wrap.textContent='';
    var ts=D.ts,S=D.S,R=S.R,edit=can('pl_edit')&&!o.ro,mode=planMode(),cal=S.cal,phone=window.innerWidth<760;
    var sel=ts.filter(function(t){return t.id===st.sel})[0]?st.sel:'';
    function redraw(){planData().then(function(D2){drawPlan(wrap,D2,tab,qpState(),o)})}
    function persist(rows,msg){return saveRows(rows).then(function(){if(msg)flash(msg);redraw()},function(e){flash('บันทึกไม่สำเร็จ: '+e.message);redraw()})}
    /* toolbar */
    var bar=el('div',{class:'qp-bar',role:'toolbar','aria-label':'เครื่องมือแผนงาน'});wrap.appendChild(bar);
    if(o.ro){var sb=el('button',{type:'button',class:'qa-btn sm'},'← สรุป');sb.addEventListener('click',function(){var q=qpState();q.roGantt=false;qpSave(q);planSummary(wrap,D,tab,q)});bar.appendChild(sb);wrap.appendChild(el('div',{class:'qa-note qp-ronote'},(can('pl_progress')||can('pl_edit')?'อัปเดตความคืบหน้าได้ทุกจอ: แตะงานเพื่อใส่ % เสร็จและวันจริง · ':'ดูอย่างเดียวบนจอนี้ · ')+'แก้โครงสร้างแผน (เพิ่ม/ลบงาน งานก่อนหน้า ย่อหน้า) ทำบนจอกว้าง'))}
    function tb(label,icon,fn,opt){opt=opt||{};var b=el('button',{type:'button',class:'qa-btn sm'+(opt.pri?' pri':''),title:opt.title||label,'aria-label':opt.title||label,disabled:opt.off?true:null},icon?ic(icon,16):null,opt.iconOnly?null:label);b.addEventListener('click',fn);bar.appendChild(b);return b}
    var i0=ts.findIndex(function(t){return t.id===sel});
    if(edit){
      tb('งาน','plus',function(){addTask(false)},{pri:true,title:'เพิ่มงานใต้แถวที่เลือก'});
      tb('จุดสำคัญ','plus',function(){addTask(true)},{title:'เพิ่มจุดสำคัญ (0 วัน)'});
      tb('ย่อหน้า','',function(){indent(1)},{off:i0<1,title:'ย่อหน้า: เป็นงานย่อยของงานด้านบน (Alt+Shift+→)'});
      tb('ถอยออก','',function(){indent(-1)},{off:i0<0||!(+ts[i0].lvl),title:'ถอยออก (Alt+Shift+←)'});
      tb('ขึ้น','',function(){move(-1)},{off:i0<1,title:'เลื่อนขึ้น'});
      tb('ลง','',function(){move(1)},{off:i0<0,title:'เลื่อนลง'});
    }
    var zs=el('select',{'aria-label':'ซูมแกนต์',class:'qp-sel'});Object.keys(QP_ZOOM).forEach(function(k){zs.appendChild(el('option',{value:k},'มาตราส่วน: '+QP_ZOOM[k].label))});zs.value=st.zoom||'week';
    zs.addEventListener('change',function(){st.zoom=zs.value;qpSave(st);drawPlan(wrap,D,tab,st,o)});bar.appendChild(zs);
    if(!phone){var cs=el('select',{'aria-label':'คอลัมน์',class:'qp-sel'},el('option',{value:'full'},'ตารางเต็ม'),el('option',{value:'short'},'ตารางย่อ'));cs.value=st.cols||'short';
      cs.addEventListener('change',function(){st.cols=cs.value;qpSave(st);drawPlan(wrap,D,tab,st,o)});bar.appendChild(cs)}
    if(can('pl_edit')&&window.QCPlanImport)tb('นำเข้า','doc',function(){importSheet(D,redraw)},{title:'นำเข้าแผนจาก Microsoft Project (XML), Excel หรือ CSV'});
    tb('วันทำงาน','cal',function(){calendarSheet(D,redraw)},{title:'วันทำงาน วันหยุด และวันเริ่มโครงการของแผนงาน (ไม่ใช่นัดตรวจ)'});
    var wt=el('select',{'aria-label':'ถ่วงน้ำหนักความคืบหน้า',class:'qp-sel'},el('option',{value:'boq'},'ถ่วงด้วย BOQ'),el('option',{value:'days'},'ถ่วงด้วยวันทำงาน'));
    wt.value=mode;wt.addEventListener('change',function(){lsSJ('qa-wt:'+A.M.project,wt.value);if(edit)A.W.setProject({weighting:wt.value}).catch(function(){});redraw()});if(edit||!phone)bar.appendChild(wt);
    if(can('pl_baseline')&&ts.length){var ap=tb('อนุมัติแผนฐาน','lock',function(){},{});
      QCU.arm(ap,{armed:'กดอีกครั้ง: ล็อกแผนนี้เป็นแผนฐาน',timeoutMs:4000,onConfirm:function(){A.W.approveBaseline().then(function(){flash('อนุมัติแผนฐานแล้ว');redraw()},function(e){flash(e.message)})}})}
    /* summary line */
    var crit=leafTs(ts,S).filter(function(t){return R[t.id].crit}).length,lateN=leafTs(ts,S).filter(function(t){return R[t.id].late||R[t.id].lateFinish}).length,
      conf=ts.filter(function(t){return R[t.id]&&R[t.id].conf}).length;
    var info=el('div',{class:'qp-info'});wrap.appendChild(info);
    if(ts.length){
      info.append(el('span',null,'เริ่ม ',el('b',null,shortD(S.start))),el('span',null,'เสร็จ ',el('b',null,shortD(S.finish))),el('span',null,el('b',null,String(S.days)),' วันทำงาน'),
        el('span',null,refName(D)+' ',el('b',null,refPct(D,mode,today()).toFixed(1)+'%'),' · ทำได้ ',el('b',null,actualPct(ts,S,mode).toFixed(1)+'%')));
      if(D.BS){var fv=cal.iStart(S.finish)-cal.iStart(D.BS.finish);info.appendChild(el('span',{class:fv>0?'bad':''},'เทียบแผนฐาน: '+(fv>0?'ช้ากว่า '+fv+' วัน':fv<0?'เร็วกว่า '+(-fv)+' วัน':'ตรงแผน')))}
      info.appendChild(el('span',{class:'crit'},'งานวิกฤต '+crit));
      if(lateN)info.appendChild(el('span',{class:'bad'},'ช้ากว่ากำหนด '+lateN));
      if(conf)info.appendChild(el('span',{class:'bad'},'วันขัดกับข้อบังคับ '+conf));
      S.warn.forEach(function(w){info.appendChild(el('span',{class:'bad'},w))});
      ts.forEach(function(t){if(R[t.id]&&R[t.id].sum)return;var h=heldBy(t);if(h&&(+t.pct||0)<100)info.appendChild(el('span',{class:'bad'},'รอจุดหยุดตรวจ '+h.label+' ผ่าน: '+t.name+(h.via?' (ตามงานหลัก '+h.via.name+')':'')))});
    }
    /* phone: one summary line; the rest on demand, so the Gantt gets the screen (review #9) */
    if(phone&&info.children.length>3){var more=[].slice.call(info.children,3);more.forEach(function(n){n.hidden=true});
      var mb=el('button',{type:'button',class:'qa-btn sm','aria-expanded':'false'},'สรุปเพิ่ม '+more.length);
      mb.addEventListener('click',function(){var o=mb.getAttribute('aria-expanded')!=='true';more.forEach(function(n){n.hidden=!o});mb.setAttribute('aria-expanded',o?'true':'false');mb.textContent=o?'ซ่อน':'สรุปเพิ่ม '+more.length});info.appendChild(mb)}
    if(!ts.length){wrap.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีงานในแผน'+(edit?' · กด “งาน” เพื่อเริ่ม':'')));return}
    /* visible rows: folding + the 3-week window */
    var fold=st.fold||{},vis=[],hideLv=null,from=today(),to=dAdd(from,21);
    ts.forEach(function(t){var lv=+t.lvl||0;if(hideLv!=null&&lv>hideLv)return;hideLv=null;
      if(tab==='3w'){var x=R[t.id];if(!x||x.ef<from||x.es>to)return;if(!x.sum&&(+t.pct||0)>=100)return}
      vis.push(t);if(R[t.id]&&R[t.id].sum&&fold[t.id])hideLv=lv});
    /* time range (calendar days) */
    var zoom=QP_ZOOM[st.zoom]||QP_ZOOM.week,px=zoom.px;
    var s0=S.start,e0=S.finish;if(D.BS){if(D.BS.start<s0)s0=D.BS.start;if(D.BS.finish>e0)e0=D.BS.finish}
    if(today()<s0)s0=today();if(today()>e0)e0=today();
    if(tab==='3w'){s0=from;e0=to}
    s0=dAdd(monday(s0),-7);e0=dAdd(e0,st.zoom==='month'?45:14);
    var nd=dDiff(e0,s0)+1,GW=nd*px;
    function X(iso){return dDiff(iso,s0)*px}
    if(!st.cols)st.cols=(wrap.clientWidth||window.innerWidth)<1250?'short':'full';
    var cols=phone?[['out','#',30],['name','ชื่องาน',150],['dur','วัน',40]]:(st.cols==='short'?[['out','#',44],['name','ชื่องาน',220],['dur','ระยะเวลา',70],['es','เริ่ม',84],['ef','เสร็จ',84]]:
      [['out','#',48],['name','ชื่องาน',250],['dur','ระยะเวลา',72],['es','เริ่ม',84],['ef','เสร็จ',84],['pred','งานก่อนหน้า',100],['pct','%',46],['tf','เผื่อ',50]]);
    var LW=cols.reduce(function(m,c){return m+(+c[2])},0),RH=34;
    var grid=el('div',{class:'qp',role:'grid','aria-label':'แผนงาน '+vis.length+' แถว','aria-rowcount':String(vis.length+1),tabindex:'0',style:'--qpL:'+LW+'px;--qpW:'+GW+'px;--qpH:'+RH+'px'});wrap.appendChild(grid);
    /* header */
    var hd=el('div',{class:'qp-row qp-h',role:'row'}),hl=el('div',{class:'qp-l'});
    cols.forEach(function(c){hl.appendChild(el('div',{class:'qp-c qp-c-'+c[0],role:'columnheader',style:'width:'+c[2]+'px'},c[1]))});
    var hr=el('div',{class:'qp-r qp-scale','aria-hidden':'true'}),t1=el('div',{class:'qp-t1'}),t2=el('div',{class:'qp-t2'});hr.append(t1,t2);
    (function(){var d=dObj(s0),i=0,lastTop='';
      while(i<nd){var iso=dIso(d),top,bot,span=1;
        if(st.zoom==='day'){top=TH_MON[d.getMonth()]+' '+(d.getFullYear()+543);bot=String(d.getDate())}
        else if(st.zoom==='week'){top=TH_MON[d.getMonth()]+' '+(d.getFullYear()+543);span=d.getDay()===1?7:((8-d.getDay())%7||7);bot=d.getDay()===1||i===0?String(d.getDate()):''}
        else{top=String(d.getFullYear()+543);var dm=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();span=dm-d.getDate()+1;bot=TH_MON[d.getMonth()]}
        span=Math.min(span,nd-i);
        if(top!==lastTop){t1.appendChild(el('span',{style:'left:'+(i*px)+'px'},top));lastTop=top}
        var cell=el('span',{style:'left:'+(i*px)+'px;width:'+(span*px)+'px',class:st.zoom==='day'&&!cal.isWork(iso)?'off':''},st.zoom==='day'?bot+' '+TH_DOW[d.getDay()]:bot);t2.appendChild(cell);
        d.setDate(d.getDate()+span);i+=span}})();
    hd.append(hl,hr);grid.appendChild(hd);
    /* body */
    var body=el('div',{class:'qp-body',style:'height:'+(vis.length*RH)+'px'});grid.appendChild(body);
    /* background: non-working days, week lines, today */
    var bg=el('div',{class:'qp-bg','aria-hidden':'true'});
    if(st.zoom!=='month'){var d2=dObj(s0);for(var k=0;k<nd;k++){var iso2=dIso(d2);if(!cal.isWork(iso2))bg.appendChild(el('span',{class:'off',style:'left:'+(k*px)+'px;width:'+px+'px',title:cal.holName(iso2)||''}));d2.setDate(d2.getDate()+1)}}
    bg.appendChild(el('span',{class:'now',style:'left:'+(X(today())+px/2)+'px'}));
    body.appendChild(bg);
    var outOf={},byId={};ts.forEach(function(t){byId[t.id]=t;if(R[t.id])outOf[t.id]=R[t.id].out});
    var rowY={};
    vis.forEach(function(t,ri){
      var x=R[t.id];if(!x)return;rowY[t.id]=ri;
      var row=el('div',{class:'qp-row'+(t.id===sel?' sel':'')+(x.sum?' sum':'')+(x.crit?' crit':''),role:'row','aria-rowindex':String(ri+2),'aria-selected':t.id===sel?'true':'false','data-id':t.id,style:'top:'+(ri*RH)+'px'});
      var l=el('div',{class:'qp-l'});
      cols.forEach(function(c){var v='',cl='qp-c qp-c-'+c[0];
        if(c[0]==='out'){v=x.out;if(x.conf)cl+=' warn'}
        else if(c[0]==='name'){var nm=el('span',{class:'qp-nm',style:'padding-left:'+(x.lvl*14)+'px'});
          if(x.sum){var fb=el('button',{type:'button',class:'qp-fold','aria-label':(fold[t.id]?'ขยาย ':'ย่อ ')+t.name,'aria-expanded':fold[t.id]?'false':'true'},fold[t.id]?'▸':'▾');
            fb.addEventListener('click',function(ev){ev.stopPropagation();fold[t.id]=!fold[t.id];st.fold=fold;qpSave(st);drawPlan(wrap,D,tab,st,o)});nm.appendChild(fb)}
          else nm.appendChild(el('span',{class:'qp-fold sp'}));
          nm.appendChild(el('span',{class:'qp-tx'},(x.ms?'◆ ':'')+(t.wbs?t.wbs+' ':'')+(t.name||'(ไม่มีชื่อ)')));
          var h=heldBy(t);if(h)nm.appendChild(el('span',{class:'qp-lock',title:'รอจุดหยุดตรวจ '+h.label+' ผ่าน ('+h.why+')'},ic('lock',14)));
          l.appendChild(el('div',{class:cl,role:'gridcell',style:'width:'+c[2]+'px'},nm));return}
        else if(c[0]==='dur')v=x.ms?'0 วัน':x.dur+' วัน';
        else if(c[0]==='es')v=shortD(x.es);else if(c[0]==='ef')v=shortD(x.ef);
        else if(c[0]==='pred')v=QP.predText(t.preds,function(id){return outOf[id]});
        else if(c[0]==='pct')v=Math.round(x.sum?x.pct:+t.pct||0)+'%';
        else if(c[0]==='tf')v=x.sum?'':x.done?'—':(x.tf<0?'<':'')+x.tf;
        if(c[0]==='tf'&&x.tf<0)cl+=' neg';
        l.appendChild(el('div',{class:cl,role:'gridcell',style:'width:'+c[2]+'px',title:c[0]==='out'&&x.conf?x.conf:null},v))});
      var r=el('div',{class:'qp-r'});
      /* bars */
      var bx=X(x.es),bw=Math.max(px*0.6,X(x.ef)+px-bx);
      if(D.BS&&D.BS.R[t.id]){var b=D.BS.R[t.id];r.appendChild(el('span',{class:'qp-bl'+(b.ms?' ms':''),style:'left:'+X(b.es)+'px;width:'+(b.ms?8:Math.max(px*0.6,X(b.ef)+px-X(b.es)))+'px'}))}
      if(x.ms){r.appendChild(el('span',{class:'qp-ms'+(x.crit?' crit':'')+(x.done?' done':''),style:'left:'+(X(x.ef)+(x.drv==='finish'?px:0)-7)+'px'}));r.appendChild(el('span',{class:'qp-lb',style:'left:'+(X(x.ef)+(x.drv==='finish'?px:0)+10)+'px'},shortD(x.ef)))}
      else if(x.sum){r.appendChild(el('span',{class:'qp-sb',style:'left:'+bx+'px;width:'+bw+'px'},el('i',{style:'width:'+Math.round(x.pct||0)+'%'})))}
      else{var pc=Math.max(0,Math.min(100,+t.pct||0));
        r.appendChild(el('span',{class:'qp-b'+(x.crit?' crit':'')+(x.done?' done':'')+((x.late||x.lateFinish)?' late':''),style:'left:'+bx+'px;width:'+bw+'px',title:t.name+' · '+shortD(x.es)+' – '+shortD(x.ef)+' · '+x.dur+' วันทำงาน'},el('i',{style:'width:'+pc+'%'})));
        if(st.zoom!=='month'||bw>40)r.appendChild(el('span',{class:'qp-lb',style:'left:'+(bx+bw+6)+'px'},pc?pc+'%':''))}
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
      var pth=document.createElementNS(NS,'path');pth.setAttribute('d',d);pth.setAttribute('class',R[t.id].crit&&R[p.id].crit?'crit':'');pth.setAttribute('marker-end','url(#qpa)');svg.appendChild(pth)})});
    body.appendChild(svg);
    /* legend */
    var legBox=phone?el('details',{class:'qp-legd'},el('summary',null,'ความหมายของสีและสัญลักษณ์')):wrap;if(phone)wrap.appendChild(legBox);
    legBox.appendChild(el('div',{class:'qp-leg'},el('span',null,el('i',{class:'qp-b'}),'งาน'),el('span',null,el('i',{class:'qp-b crit'}),'งานวิกฤต (เลื่อนแล้วงานทั้งโครงการเลื่อน)'),
      el('span',null,el('i',{class:'qp-sb'}),'งานหลัก'),el('span',null,el('i',{class:'qp-ms'}),'จุดสำคัญ'),D.BS?el('span',null,el('i',{class:'qp-bl'}),'แผนฐาน'):null,
      el('span',null,el('i',{class:'qp-now'}),'วันนี้'),el('span',null,'พื้นเทา = วันหยุด'),el('span',null,phone?'แตะแถวเพื่อแก้':'คลิกแถวเพื่อเลือก · ดับเบิลคลิกหรือ Enter เพื่อแก้')));
    /* scroll today into view once */
    grid.addEventListener('scroll',function(){clearTimeout(grid._t);grid._t=setTimeout(function(){var q=qpState();q.sx=grid.scrollLeft;q.sy=grid.scrollTop;q.z=st.zoom;qpSave(q)},150)});
    requestAnimationFrame(function(){if(st.sx!=null&&st.z===st.zoom){grid.scrollLeft=st.sx;grid.scrollTop=st.sy||0;grid._sx=1}
      if(grid._sx==null){var fx=today()>=S.start&&today()<=S.finish?today():S.start;grid.scrollLeft=Math.max(0,X(fx)-(today()>=S.start&&today()<=S.finish?200:3*px));grid._sx=1}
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
      if(dir>0){var prev=ts[i0-1];if(!prev)return;if(lv+1>(+prev.lvl||0)+1){flash('ย่อหน้าได้ทีละ 1 ระดับ');return}}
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
      d.det=JSON.parse(JSON.stringify((t&&t.det)||{}));
      if(t&&!d.cons&&d.start)d.cons={type:'SNET',date:d.start};
      function fld(lbl,inp,hint){return el('label',{class:'qa-field'},el('span',null,lbl),inp,hint?el('span',{class:'qp-hint'},hint):null)}
      function txt(k,lbl,type,extra,dis){var i=el('input',Object.assign({type:type||'text',value:d[k]==null?'':String(d[k]),'aria-label':lbl,disabled:dis?true:null},extra||{}));
        i.addEventListener('input',function(){d[k]=type==='number'?(i.value===''?null:+i.value):i.value});return i}
      var two=function(a,b){return el('div',{class:'qp-two'},a,b)};
      box.appendChild(fld('ชื่องาน',txt('name','ชื่องาน','text',{},!edit)));
      if(x)box.appendChild(el('div',{class:'qp-facts'},el('span',null,'เริ่ม ',el('b',null,shortD(x.es))),el('span',null,'เสร็จ ',el('b',null,shortD(x.ef))),el('span',null,el('b',null,String(x.dur)),' วันทำงาน'),
        !sum&&!x.done?el('span',{class:x.tf<0?'bad':x.crit?'crit':''},x.crit?'งานวิกฤต':'เผื่อได้ '+x.tf+' วัน'):null,x.conf?el('span',{class:'bad'},x.conf):null,
        x.slip?el('span',{class:'bad'},'งานที่เหลือทำให้เสร็จช้ากว่าที่วางไว้ '+x.slip+' วัน'):null,
        (function(){var v=D.BS&&QP.variance(S,D.BS,t.id);return v?el('span',{class:v.finish>0?'bad':''},'แผนฐาน '+shortD(v.bs)+' – '+shortD(v.bf)+(v.finish?' · '+(v.finish>0?'ช้า ':'เร็ว ')+Math.abs(v.finish)+' วัน':'')):null})()));
      if(sum)box.appendChild(el('p',{class:'qp-hint'},'งานหลัก: วันเริ่ม วันเสร็จ และ % คำนวณจากงานย่อย · งานก่อนหน้าที่ใส่ที่นี่ใช้กับงานย่อยทั้งหมด'));
      var durI=txt('dur','ระยะเวลา (วันทำงาน)','number',{min:'0',step:'1',inputmode:'numeric'},!edit||sum);
      var msC=el('input',{type:'checkbox',checked:(+d.dur||0)===0?true:null,disabled:!edit||sum?true:null});msC.addEventListener('change',function(){if(msC.checked){d.dur=0;durI.value='0'}else if(!(+d.dur)){d.dur=1;durI.value='1'}});
      durI.addEventListener('input',function(){msC.checked=(+durI.value||0)===0});
      if(!sum)box.appendChild(two(fld('ระยะเวลา (วันทำงาน)',durI),el('label',{class:'qp-check'},msC,'จุดสำคัญ (0 วัน)')));
      /* constraint */
      var ct=el('select',{'aria-label':'ข้อบังคับวัน',disabled:edit?null:true});Object.keys(QP.CONS).forEach(function(k){ct.appendChild(el('option',{value:k},QP.CONS[k]))});ct.value=d.cons&&d.cons.type||'ASAP';
      var cd=el('input',{type:'date','aria-label':'วันที่ของข้อบังคับ',value:d.cons&&d.cons.date||'',disabled:edit?null:true});cd.hidden=ct.value==='ASAP';
      ct.addEventListener('change',function(){cd.hidden=ct.value==='ASAP';if(!cd.hidden&&!cd.value)cd.value=x?x.es:today()});
      var cdF=fld('วันที่',cd);cdF.hidden=ct.value==='ASAP';ct.addEventListener('change',function(){cdF.hidden=ct.value==='ASAP'});
      box.appendChild(two(fld('ข้อบังคับวัน',ct,'ปกติใช้ “เร็วที่สุด” ให้วันตามงานก่อนหน้า'),cdF));
      /* predecessors, MS Project style text */
      var pt=el('input',{type:'text','aria-label':'งานก่อนหน้า',value:QP.predText(d.preds,function(id){return outOf[id]}),placeholder:'เช่น 3, 5SS+2, 7FF-1',disabled:edit?null:true,autocomplete:'off'});
      var pm=el('span',{class:'qp-hint'});
      function chkP(){var r=QP.parsePreds(pt.value,function(n){return byOut[n]}),me=t&&t.id;
        var bad=r.bad.slice();r.links=r.links.filter(function(l){if(l.id===me){bad.push(outOf[l.id]+' (ตัวเอง)');return false}return true});
        pm.textContent=bad.length?'ไม่พบแถว: '+bad.join(', '):r.links.map(function(l){var q=ts.filter(function(z){return z.id===l.id})[0];return outOf[l.id]+' '+(q?q.name:'')+' · '+QP.LINKS[l.type]+(l.lag?' '+(l.lag>0?'+':'')+l.lag+' วัน':'')}).join(' / ')||'ไม่มี';
        pm.className='qp-hint'+(bad.length?' bad':'');return {links:r.links,bad:bad}}
      pt.addEventListener('input',chkP);chkP();
      box.appendChild(fld('งานก่อนหน้า (เลขแถว + ชนิด + วันเผื่อ)',pt,'FS = เสร็จแล้วเริ่ม (ค่าปกติ) · SS = เริ่มพร้อม · FF = เสร็จพร้อม · SF = เริ่มแล้วเสร็จ · +2 = รอ 2 วันทำงาน · -1 = เหลื่อมกัน 1 วัน'));
      box.appendChild(pm);
      /* progress and actual dates */
      if(!sum&&(prog||edit)&&t){
        var pc=el('input',{type:'number',min:'0',max:'100',step:'5','aria-label':'ความคืบหน้า %',value:String(+d.pct||0),inputmode:'numeric'});
        var as=el('input',{type:'date','aria-label':'เริ่มจริง',value:d.astart||''}),af=el('input',{type:'date','aria-label':'เสร็จจริง',value:d.afinish||''});
        pc.addEventListener('input',function(){d.pct=Math.max(0,Math.min(100,+pc.value||0))});as.addEventListener('change',function(){d.astart=as.value||null});af.addEventListener('change',function(){d.afinish=af.value||null;if(af.value){d.pct=100;pc.value='100'}});
        box.appendChild(el('div',{class:'qp-three'},fld('% เสร็จ',pc),fld('เริ่มจริง',as),fld('เสร็จจริง',af)));
      }
      if(!sum)box.appendChild(two(fld('มูลค่าตาม BOQ (บาท)',txt('weight','มูลค่าตาม BOQ','number',{min:'0',inputmode:'decimal'},!edit)),fld('รหัสงานของคุณ (ไม่บังคับ)',txt('wbs','รหัสงาน','text',{},!edit))));
      /* task details (stored with the task): what kind of work, who, how much, and whether an inspection finishes it */
      (function(){var D_=d.det;function dt(k,lbl,extra){var i=el('input',Object.assign({type:'text','aria-label':lbl,value:D_[k]==null?'':String(D_[k]),disabled:edit?null:true},extra||{}));i.addEventListener('input',function(){D_[k]=i.value});return i}
        var cl=el('datalist',{id:'qp-cats'});PLAN_CATS.forEach(function(c){cl.appendChild(el('option',{value:c}))});box.appendChild(cl);
        box.appendChild(el('div',{class:'qp-sec'},'รายละเอียดงาน'));
        box.appendChild(two(fld('หมวดงาน',dt('cat','หมวดงาน',{list:'qp-cats',placeholder:sum?'หมวดของงานย่อยทั้งหมด':'เช่น เหล็กเสริม'})),fld('ผู้รับผิดชอบ / ผู้รับเหมา',dt('resp','ผู้รับผิดชอบ',{placeholder:'เช่น ช่างสมศักดิ์ / บ.ก่อสร้าง'}))));
        if(!sum){box.appendChild(two(fld('ปริมาณงาน',dt('qty','ปริมาณงาน',{inputmode:'decimal',placeholder:'เช่น 120'})),fld('หน่วย',dt('unit','หน่วย',{placeholder:'เช่น ตร.ม., ตัน, จุด'}))));
          var au=el('input',{type:'checkbox',checked:D_.auto==='insp'?true:null,disabled:edit?null:true});au.addEventListener('change',function(){D_.auto=au.checked?'insp':''});
          box.appendChild(el('label',{class:'qp-check'},au,'เสร็จเองเมื่อตรวจผ่าน (รายงานที่ผูกกับงานนี้ผ่านครบ หรือใบขอตรวจผ่าน)'))}
        var nt=el('textarea',{rows:'2','aria-label':'หมายเหตุงาน',disabled:edit?null:true});nt.value=D_.note||'';nt.addEventListener('input',function(){D_.note=nt.value});box.appendChild(fld('หมายเหตุ',nt));
      })();
      /* reports linked to this task (report header “งานจากแผนงาน”) */
      if(t){var lr=linkedReports(t.id);var lw=el('div',{class:'qp-links'},el('div',{class:'qp-sec'},'รายงานตรวจของงานนี้ ('+lr.length+')'));
        lr.slice(0,6).forEach(function(dd){var st=repStats(dd);lw.appendChild(el('button',{type:'button',class:'qa-row',onclick:function(){close();openDoc(dd.id)}},el('span',{class:'qa-rt'},el('b',null,(dd.data.meta.docno||'')+' '+(dd.data.meta.work||'')),el('span',null,fmtDate(dd.data.meta.date)+' · ผ่าน '+st.ok+' · ค้าง '+st.open))))});
        if(can('ins_create')){var nr=el('button',{type:'button',class:'qa-btn'},ic('plus',16),'ส่งรายงานตรวจของงานนี้');nr.addEventListener('click',function(){close();newReportFor(t)});lw.appendChild(nr)}
        box.appendChild(lw)}
      function chSel(lbl,k,filter){var s=el('select',{'aria-label':lbl,disabled:edit?null:true},el('option',{value:''},'—'));
        A.M.channels.filter(filter).forEach(function(c){s.appendChild(el('option',{value:c.id},'#'+c.name+(c.hold?' ('+c.hold+')':'')))});s.value=d[k]||'';s.addEventListener('change',function(){d[k]=s.value||null});return s}
      box.appendChild(two(fld('ชั้น / โซน',chSel('ชั้น / โซน','channel_id',function(c){return c.kind==='zone'})),fld('ต้องรอจุดหยุดตรวจผ่านก่อน',chSel('ต้องรอจุดหยุดตรวจผ่านก่อน','hold_channel_id',function(c){return c.kind==='zone'&&c.hold==='H'}))));
      var h=t&&heldBy(t);if(h)box.appendChild(el('div',{class:'qa-note bad'},'ยังเริ่มไม่ได้: จุดหยุดตรวจ '+h.label+' · '+h.why));
      /* plan → request: ask for the hold-point inspection this task waits for; passing it unlocks the task by itself */
      (function(){var O=window.__qcOnline;if(!t||sum||!O||!O.reqTask||!O.reqTask())return;
        var mine=(O.requests()||[]).filter(function(r){return r.task_id===t.id&&r.status!=='cancelled'});
        mine.slice(-2).forEach(function(r){box.appendChild(el('div',{class:'qa-note '+(r.status==='passed'?'ok':'')},'ใบขอตรวจ “'+r.title+'”: '+({requested:'รอผู้ตรวจรับนัด',accepted:'รับนัดแล้ว',passed:'ตรวจผ่าน · งานนี้เริ่มได้',failed:'ตรวจไม่ผ่าน'}[r.status]||r.status)))});
        if(O.canCreate&&O.canCreate()&&!mine.some(function(r){return r.status==='requested'||r.status==='accepted'})){
          var rb=el('button',{type:'button',class:'qa-btn'},ic('lock',16),'ขอตรวจจุดหยุดตรวจก่อนเริ่มงานนี้');
          rb.addEventListener('click',function(){close();O.requestForm({hold:true,task:t.id,next:t.name})});box.appendChild(rb)}})();
      var acts=el('div',{class:'qa-actions'});
      if(edit||prog){var sv=el('button',{type:'button',class:'qa-btn pri big'},'บันทึก');sv.addEventListener('click',function(){
          if(!String(d.name||'').trim()){flash('ใส่ชื่องาน');return}
          var P_=chkP();if(P_.bad.length){flash('แก้งานก่อนหน้าก่อน: '+P_.bad.join(', '));return}
          if(h&&(+d.pct||0)>(+(t&&t.pct)||0)){flash('ยังเริ่มไม่ได้จนกว่าจุดหยุดตรวจ '+h.label+' จะผ่าน');return}
          if(d.astart&&d.afinish&&d.afinish<d.astart){flash('วันเสร็จจริงต้องไม่ก่อนวันเริ่มจริง');return}
          if((d.astart&&d.astart>today())||(d.afinish&&d.afinish>today())){flash('วันจริงต้องไม่เกินวันนี้');return}
          var row=rowOf(Object.assign({},t||{},d));
          if(edit){row.preds=P_.links.concat(detOf(d)?[{$d:detOf(d)}]:[]);row.cons=ct.value==='ASAP'?{type:'ASAP'}:{type:ct.value,date:cd.value||null};if(row.cons.type!=='ASAP'&&!row.cons.date){flash('ใส่วันที่ของข้อบังคับ');return}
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
    });
  }
  var CM_TH={assigned:'รอรับปาก',promised:'รับปากแล้ว',declined:'ทำไม่ได้',blocked:'ติดอุปสรรค',done:'เสร็จ',held:'รอจุดหยุดตรวจ'};
  function planWeek(pad,ts,C){
    var wk=monday(),end=dAdd(wk,6);
    var cand=ts.filter(function(t){var x=C.R[t.id];return x&&x.es<=end&&x.ef>=wk&&(+t.pct||0)<100});
    pad.appendChild(el('p',{style:'margin:0;color:var(--qa-mu)'},'สัปดาห์ '+fmtDate(wk)+' – '+fmtDate(end)+' · มอบงาน → คนรับปาก → รายงานเสร็จ/ติดอุปสรรค'));
    if(!A.ONLINE){pad.appendChild(el('div',{class:'qa-note info'},'การมอบงานและรับปากใช้ได้ในโหมดออนไลน์ · ในโหมดนี้ปรับ % ได้ที่แผนหลัก'))}
    A.W.commitments(cand.map(function(t){return t.id})).then(function(cm){cm=(cm||[]).filter(function(c){return c.week===wk});
      var by={};cm.forEach(function(c){by[c.task_id]=c});
      var ppc=cm.length?Math.round(cm.filter(function(c){return c.state==='done'}).length/cm.length*100):null;
      if(ppc!=null)pad.appendChild(el('div',{class:'qa-card',style:'padding:12px 14px'},el('b',null,'ทำตามที่รับปาก (PPC) '+ppc+'%'),el('span',{style:'display:block;font-size:12px;color:var(--qa-mu)'},'งานที่เสร็จ ÷ งานที่รับปากสัปดาห์นี้')));
      cand.forEach(function(t){var c=by[t.id],h=heldBy(t);
        var card=el('div',{class:'qa-card',style:'padding:10px 12px;display:flex;flex-direction:column;gap:6px'},el('b',null,t.name),
          el('span',{style:'font-size:13px;color:var(--qa-mu)'},fmtDate(C.R[t.id].es)+' – '+fmtDate(C.R[t.id].ef)+' · '+Math.round(+t.pct||0)+'%'+(c?' · '+A.W.nameOf(c.user_id)+': '+(CM_TH[c.state]||c.state):' · ยังไม่มอบ')));
        if(c&&c.blocker)card.appendChild(el('span',{class:'qa-pill qa-p-bad'},'อุปสรรค: '+c.blocker));
        if(h)card.appendChild(el('span',{class:'qa-pill qa-p-bad'},'รอจุดหยุดตรวจ '+h.label));
        if(A.ONLINE&&!c&&can('pl_assign')){var a=el('button',{type:'button',class:'qa-btn sm'},'มอบงานสัปดาห์นี้');a.addEventListener('click',function(){assignSheet(t,wk)});card.appendChild(a)}
        if(A.ONLINE&&c&&c.user_id===myId())card.appendChild(answerRow(t,c));
        pad.appendChild(card)});
      if(!cand.length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีงานในแผนสัปดาห์นี้'));
    }).catch(function(e){pad.appendChild(el('p',{class:'qa-empty'},e.message))});
  }
  function answerRow(t,c){
    var w=el('div',{class:'qa-actions'});
    [['promised','รับปาก'],['done','เสร็จ'],['blocked','ติดอุปสรรค'],['declined','ทำไม่ได้']].forEach(function(s){if(c.state===s[0])return;
      var b=el('button',{type:'button',class:'qa-btn sm'+(s[0]==='done'||s[0]==='promised'?' pri':'')},s[1]);
      b.addEventListener('click',function(){var why='';if(s[0]==='blocked'||s[0]==='declined'){why=prompt('เหตุผล (เช่น ของยังไม่มา ฝนตก)')||'';if(!why)return}
        A.W.answer(t.id,c.week,s[0],why,s[0]==='done'?100:null).then(function(st){flash(st==='held'?'ยังเริ่มไม่ได้: จุดหยุดตรวจยังไม่ผ่าน':'บันทึกแล้ว');reloadAll()},function(e){flash(e.message)})});w.appendChild(b)});
    return w;
  }
  function assignSheet(t,wk){
    sheet('มอบงาน · '+t.name,function(box,close){
      var s=el('select',{'aria-label':'มอบให้',style:'min-height:48px;border-radius:8px;border:1px solid #C9D2DC'});
      A.W.projectPeople().then(function(ps){(ps||[]).forEach(function(p){s.appendChild(el('option',{value:p.id},p.name||p.email))})});
      var b=el('button',{type:'button',class:'qa-btn pri big'},'มอบงาน');
      b.addEventListener('click',function(){if(!s.value)return;b.disabled=true;A.W.assign({task_id:t.id,week:wk,user_id:s.value}).then(function(){close();flash('มอบงานแล้ว · รอรับปาก');reloadAll()},function(e){b.disabled=false;flash(e.message)})});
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

  return {actualPct:actualPct,actualPctAt:actualPctAt,ancestorsOf:ancestorsOf,answerRow:answerRow,assignSheet:assignSheet,baseTs:baseTs,blockOf:blockOf,calConf:calConf,calOf:calOf,calendarSheet:calendarSheet,cpm:cpm,dAdd:dAdd,dDiff:dDiff,dIso:dIso,dObj:dObj,detOf:detOf,drawPlan:drawPlan,heldBy:heldBy,leafTs:leafTs,linkedReports:linkedReports,maxD:maxD,monday:monday,planAuto:planAuto,planAutoSoon:planAutoSoon,planData:planData,planMode:planMode,planSummary:planSummary,planTasksMine:planTasksMine,planWeek:planWeek,plannedPct:plannedPct,progressCard:progressCard,qpSave:qpSave,qpState:qpState,refName:refName,refPct:refPct,renumber:renumber,reqHolds:reqHolds,rowOf:rowOf,saveRows:saveRows,sched:sched,scurve:scurve,shortD:shortD,sortTs:sortTs,taskInfo:taskInfo,taskSheet:taskSheet,weightOf:weightOf};
};
