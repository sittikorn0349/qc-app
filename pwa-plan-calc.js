/* QC plan figures: weights, baseline, S-curve, earned value, milestones, plan quality, weekly reliability (PPC).
   Pure functions over the schedules of pwa-plan.js. No DOM: used by pwa-app-plan.js, pwa-plan-pro.js and node tests.
   D (planData() in pwa-app-plan.js) = {ts, S: the plan, F: the forecast (work not started cannot start before today),
   bts, BS: the locked baseline or null, snaps: daily records, td: today}. Weighting mode: 'boq' value | 'days'. */
(/** @param {any} root */function(root){
  'use strict';
  /** @type {any} */
  var QP=typeof module!=='undefined'&&module.exports?require('./pwa-plan.js'):root.QCPlan;
  function r1(n){return Math.round(n*10)/10}
  function isLeaf(S,t){return !!S.R[t.id]&&!S.R[t.id].sum}
  function leafTs(ts,S){return ts.filter(function(t){return isLeaf(S,t)})}
  function leavesOf(S,id){var x=S.R[id];if(!x)return [];if(!x.sum)return [id];return x.kids.reduce(function(a,k){return a.concat(leavesOf(S,k))},[])}
  function plus(iso,n){return QP.ymd(Date.parse(iso+'T00:00:00Z')+n*864e5)}
  function days(a,b){return Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/864e5)}
  /** Weight of every work task.
   *  boq: the task's own value; a value entered on a category (summary) whose tasks have none is spread over them by
   *  working days. No value anywhere → by working days. days: working days (a milestone weighs nothing).
   *  out: {w: id → weight, mode: the one really used, total, spread: a category value was spread} */
  function weights(ts,S,mode){
    var w={},lv=leafTs(ts,S),spread=false,total=0;
    function byDays(){lv.forEach(function(t){w[t.id]=S.R[t.id].ms?0:Math.max(1,S.R[t.id].dur)});if(!lv.some(function(t){return w[t.id]>0}))lv.forEach(function(t){w[t.id]=1})}
    if(mode==='boq'){
      lv.forEach(function(t){w[t.id]=+t.weight||0});
      ts.filter(function(t){return S.R[t.id]&&S.R[t.id].sum&&+t.weight>0}).sort(function(a,b){return S.R[b.id].lvl-S.R[a.id].lvl}).forEach(function(t){
        var k=leavesOf(S,t.id);if(k.some(function(i){return w[i]>0}))return;
        var d=k.map(function(i){return S.R[i].ms?0:Math.max(1,S.R[i].dur)}),m=d.reduce(function(a,b){return a+b},0);if(!m){d=k.map(function(){return 1});m=k.length}
        k.forEach(function(i,n){w[i]=+t.weight*d[n]/m});spread=true});
      if(!lv.some(function(t){return w[t.id]>0})){mode='days';byDays()}
    }else{mode='days';byDays()}
    lv.forEach(function(t){total+=w[t.id]});
    return {w:w,mode:mode,total:total,spread:spread}}
  /* percentages rounded to 0.1 that add up to exactly 100.0 (largest remainder) */
  function shares(list){var sum=list.reduce(function(a,b){return a+b},0);if(!sum)return list.map(function(){return 0});
    var raw=list.map(function(v){return v/sum*1000}),out=raw.map(Math.floor),left=1000-out.reduce(function(a,b){return a+b},0);
    raw.map(function(v,i){return [v-out[i],i]}).sort(function(a,b){return b[0]-a[0]||a[1]-b[1]}).slice(0,left).forEach(function(x){out[x[1]]++});
    return out.map(function(v){return v/10})}

  /* ---------- baseline ---------- */
  /* what is kept when a plan is locked: the dates of every work task and the calendar they were worked out on */
  function freeze(S,conf){var R={};Object.keys(S.R).forEach(function(id){var x=S.R[id];if(!x.sum)R[id]=[x.es,x.ef,x.dur]});return {v:1,cal:conf||null,R:R}}
  /** A baseline as a schedule that never moves.
   *  ts = its snapshot rows; o = {cal, start, on: day it was approved, dates: freeze() result or null}
   *  With kept dates they are used as they are. Baselines locked before dates were kept are scheduled as of the day they
   *  were approved (not today), so opening the plan later does not move them. */
  function baseline(ts,o){
    var S=QP.schedule(ts,{cal:o.cal,start:o.start||undefined,status:o.on}),K=o.dates&&o.dates.R;if(!K)return S;
    var R=S.R,lv=leafTs(ts,S).map(function(t){return R[t.id]});
    leafTs(ts,S).forEach(function(t){var k=K[t.id],x=R[t.id];if(!k)return;x.es=k[0];x.ef=k[1];x.dur=k[2];x.s=S.cal.iStart(k[0]);x.e=x.s+k[2]});
    ts.forEach(function(t){var x=R[t.id];if(!x||!x.sum)return;var a=leavesOf(S,t.id).map(function(i){return R[i]});
      x.s=Math.min.apply(null,a.map(function(q){return q.s}));x.e=Math.max.apply(null,a.map(function(q){return q.e}));x.dur=x.e-x.s;
      x.es=a.map(function(q){return q.es}).sort()[0];x.ef=a.map(function(q){return q.ef}).sort().pop()});
    if(lv.length){S.start=lv.map(function(x){return x.es}).sort()[0];S.finish=lv.map(function(x){return x.ef}).sort().pop()}
    return S}

  /* ---------- progress ---------- */
  /** What progress is measured over: with a baseline, its tasks at its values, minus tasks deleted since; without one,
   *  the plan. Work added after the lock (VO) is reported apart, so adding it cannot make work on plan look late.
   *  out: {rows:[{id, w, x: current schedule row, pct 0..1}], total, mode, spread, same: every task and weight is still
   *        the plan's, vo: null | {n, value, pct, ids}} */
  function scope(D,mode){
    if(D._sc&&D._sc.k===mode)return D._sc.v;
    var W=weights(D.ts,D.S,mode),by={},v=/** @type {any} */(null);D.ts.forEach(function(t){by[t.id]=t});
    function pct(id){var x=D.S.R[id];return Math.max(0,Math.min(1,(x.sum?x.pct:+by[id].pct||0)/100))}
    function row(id,w){return {id:id,w:w,x:D.S.R[id],pct:pct(id)}}
    function sum(a){return a.reduce(function(m,r){return m+r.w},0)}
    if(!D.BS){v={rows:leafTs(D.ts,D.S).map(function(t){return row(t.id,W.w[t.id])}),mode:W.mode,spread:W.spread,same:true,vo:null}}
    else{
      var B=weights(D.bts,D.BS,mode),useCur=W.mode==='boq'&&B.mode!=='boq',cov={},rows=[],same=!useCur;   /* locked before values were entered: today's values */
      leafTs(D.bts,D.BS).forEach(function(t){if(!D.S.R[t.id]){same=false;return}
        var lv=leavesOf(D.S,t.id),cw=lv.reduce(function(m,i){return m+(W.w[i]||0)},0),w=useCur?cw:B.w[t.id];lv.forEach(function(i){cov[i]=1});
        if(Math.abs(cw-w)>0.005)same=false;rows.push(row(t.id,w))});
      var add=leafTs(D.ts,D.S).filter(function(t){return !cov[t.id]&&!(D.S.R[t.id].ms&&!W.w[t.id])}),aw=add.map(function(t){return W.w[t.id]}),val=aw.reduce(function(a,b){return a+b},0);
      if(add.length)same=false;
      v={rows:rows,mode:useCur?'boq':B.mode,spread:useCur?W.spread:B.spread,same:same,
        vo:add.length?{n:add.length,value:val,mode:W.mode,ids:add.map(function(t){return t.id}),pct:val?add.reduce(function(m,t,i){return m+aw[i]*pct(t.id)},0)/val*100:0}:null}}
    v.total=sum(v.rows);D._sc={k:mode,v:v};return v}
  function over(sc,f){return sc.total?sc.rows.reduce(function(m,r){return m+r.w*f(r)},0)/sc.total*100:0}
  /* a − b as printed: both to one decimal first, so the three figures on paper always agree */
  function diff1(a,b){return (Math.round(a*10)-Math.round(b*10))/10}
  function planAt(D,mode,at){var S=D.BS||D.S;return over(scope(D,mode),function(r){return S.frac(r.id,at)})}
  function actual(D,mode){return over(scope(D,mode),function(r){return r.pct})}
  /* actual % on a past day when there is no record of it: 0 before the actual start, then a straight line to the
     actual finish (or today) */
  function estimate(D,mode,at){var by={};D.ts.forEach(function(t){by[t.id]=t});
    return over(scope(D,mode),function(r){if(!r.pct)return 0;var t=by[r.id],st=(r.x.sum?r.x.astart:t.astart)||r.x.es||D.td,af=r.x.sum?r.x.afinish:t.afinish,fi=r.pct>=1&&af?af:D.td;
      if(fi<st)fi=st;if(at<st)return 0;if(at>=fi)return r.pct;return r.pct*days(at,st)/Math.max(1,days(fi,st))})}
  /* daily records count the plan's own BOQ values: they fit only while the measured work is still the same */
  function records(D,mode){var sc=scope(D,mode);return sc.mode==='boq'&&sc.same&&!sc.spread?(D.snaps||[]).map(function(r){return {day:String(r.day).slice(0,10),pct:+r.pct||0}}).sort(function(a,b){return a.day<b.day?-1:1}):[]}
  function actualAt(D,mode,at){if(at>D.td)return null;if(at===D.td)return actual(D,mode);
    var v=null;records(D,mode).forEach(function(r){if(r.day<=at)v=r.pct});return v==null?estimate(D,mode,at):v}
  /* forecast from today: what is left of each task, spread over its forecast days */
  function forecastAt(D,mode,at){if(at<=D.td)return actualAt(D,mode,at);var c=D.F.cal,i=c.iFinish(at)+1,n=c.iStart(D.td);
    return over(scope(D,mode),function(r){if(r.pct>=1)return 1;var f=D.F.R[r.id],s=Math.max(f.s,n),d=f.e-s;return r.pct+(1-r.pct)*(d>0?Math.max(0,Math.min(1,(i-s)/d)):i>s?1:0)})}
  /** Earned value today. pv / ev / sv / bac in baht only when weighted by BOQ value (else null). spi = EV ÷ PV. */
  function earned(D,mode){var sc=scope(D,mode),p=planAt(D,mode,D.td),a=actual(D,mode),b=sc.mode==='boq'?sc.total:null;
    return {plan:p,act:a,gap:diff1(a,p),spi:p>0?a/p:null,bac:b,pv:b&&b*p/100,ev:b&&b*a/100,sv:b&&b*(a-p)/100}}
  /** Month by month, cumulative and per month. The monthly plan figures add up to exactly 100.0.
   *  out: [{m 'YYYY-MM', end, plan, planInc, act|null, actInc|null, fc|null (from this month on)}] */
  function monthly(D,mode){
    var A=[D.S.start,D.F.start],Z=[D.S.finish,D.F.finish];if(D.BS){A.push(D.BS.start);Z.push(D.BS.finish)}
    var s=A.sort()[0],e=Z.sort().pop(),out=[],y=+s.slice(0,4),m=+s.slice(5,7),pp=0,pa=0,g=0;
    while(g++<600){var end=QP.ymd(Date.UTC(y,m,0)),k=end.slice(0,7);if(k>e.slice(0,7))break;
      var now=k===D.td.slice(0,7),p=r1(planAt(D,mode,end)),a=k<=D.td.slice(0,7)?r1(actualAt(D,mode,now?D.td:end)):null;
      out.push({m:k,end:end,now:now,plan:p,planInc:r1(p-pp),act:a,actInc:a==null?null:r1(a-pa),fc:k>=D.td.slice(0,7)?r1(forecastAt(D,mode,end)):null});
      pp=p;if(a!=null)pa=a;m++;if(m>12){m=1;y++}}
    return out}

  /* ---------- critical path ---------- */
  var NEAR=5;   /* working days of float that count as nearly critical */
  function near(x){return !x.sum&&!x.done&&x.tf>0&&x.tf<=NEAR}
  /** The chain of tasks that sets the date of one task (usually a milestone): from it back through every link that
   *  is holding a start date. out: {id: 1}, the task itself included */
  function drivers(S,id){var seen={},q=leavesOf(S,id).filter(function(i){return S.R[i].e===S.R[id].e});
    while(q.length){var i=q.pop();if(seen[i])continue;seen[i]=1;var x=S.R[i];
      (S.links[i]||[]).forEach(function(l){var p=S.R[l.id];if(!p)return;
        var v=(l.type==='FS'||l.type==='FF'?p.e:p.s)+l.lag-(l.type==='FF'||l.type==='SF'?x.dur:0);if(v<x.s)return;
        leavesOf(S,l.id).forEach(function(k){var y=S.R[k];if(l.type==='FS'||l.type==='FF'?y.e===p.e:y.s===p.s)q.push(k)})})}
    return seen}

  /* ---------- milestones ---------- */
  /** Status of a milestone t against its promised date (baseline; without one, its own fixed date; else the plan's).
   *  done · late: forecast after that date, or it has passed · risk: still on time, but a task that sets its date is
   *  behind or waiting for a hold point (held) · ok. soon: due within 14 days. */
  function milestone(D,t,held){
    var x=D.S.R[t.id],b=D.BS&&D.BS.R[t.id],c=t.cons&&t.cons.date&&/^(FNLT|MFO|MSO|SNLT)$/.test(t.cons.type)?t.cons.date:'',cal=D.S.cal;
    var ref=b?b.ef:c||x.ef,done=x.done,fc=done?(t.afinish||x.ef):D.F.R[t.id].ef,diff=cal.iFinish(fc)-cal.iFinish(ref),st='ok',why=[];
    if(!done){var dr=drivers(D.F,t.id);
      D.ts.forEach(function(q){var y=D.S.R[q.id];if(q.id===t.id||!dr[q.id]||y.done)return;if(y.late||y.lateFinish||y.slip>0||(held&&held(q)))why.push(q.id)})}
    if(done)st='done';else if(diff>0||ref<D.td)st='late';else if(why.length||(held&&held(t)))st='risk';
    return {t:t,ref:ref,based:b?'base':c?'date':'plan',fc:fc,act:done?fc:'',diff:diff,st:st,why:why,soon:!done&&days(ref,D.td)<=14}}

  /* ---------- plan quality: the DCMA 14-point idea, the points this plan has data for ---------- */
  /** out: [{k, n: tasks that fail, of, pct, max: allowed %, ok, ids}] plus index rows {k, val, min, ok} */
  function quality(D){
    var S=D.S,lv=leafTs(D.ts,S),open=lv.filter(function(t){return !S.R[t.id].done}),work=open.filter(function(t){return !S.R[t.id].ms}),out=[],succ={},links=[];
    lv.forEach(function(t){(S.links[t.id]||[]).forEach(function(l){leavesOf(S,l.id).forEach(function(i){succ[i]=1});links.push({id:t.id,type:l.type,lag:l.lag})})});
    var P=S.start,Z=S.finish,ol=links.filter(function(l){return !S.R[l.id].done});
    function add(k,bad,of,max){var ids=bad.map(function(b){return b.id}),p=of?bad.length/of*100:0;out.push({k:k,n:bad.length,of:of,pct:p,max:max,ok:p<=max,ids:ids})}
    add('nopred',open.filter(function(t){return !(S.links[t.id]||[]).length&&S.R[t.id].es>P}),open.length,5);
    add('nosucc',open.filter(function(t){return !succ[t.id]&&S.R[t.id].ef<Z}),open.length,5);
    add('lead',ol.filter(function(l){return l.lag<0}),ol.length,0);
    add('lag',ol.filter(function(l){return l.lag>0}),ol.length,5);
    add('notfs',ol.filter(function(l){return l.type!=='FS'}),ol.length,10);
    add('hard',open.filter(function(t){return t.cons&&/^(MSO|MFO|SNLT|FNLT)$/.test(t.cons.type)}),open.length,5);
    add('float',work.filter(function(t){return S.R[t.id].tf>44}),work.length,5);
    add('neg',open.filter(function(t){return S.R[t.id].tf<0}),open.length,0);
    add('long',work.filter(function(t){return S.R[t.id].dur>44}),work.length,5);
    add('dates',lv.filter(function(t){return (t.astart&&t.astart>D.td)||(t.afinish&&(t.afinish>D.td||(t.astart&&t.afinish<t.astart)))||(t.afinish&&(+t.pct||0)<100)}),lv.length,0);
    add('resp',work.filter(function(t){return !(t.det&&t.det.resp)}),work.length,5);
    if(D.BS){var due=leafTs(D.bts,D.BS).filter(function(t){return S.R[t.id]&&D.BS.R[t.id].ef<=D.td}),dn=lv.filter(function(t){return S.R[t.id].done}).length;
      add('missed',due.filter(function(t){var x=S.R[t.id],y=D.ts.filter(function(q){return q.id===t.id})[0];return !x.done||(y&&(y.afinish||x.ef)>D.BS.R[t.id].ef)}),due.length,5);
      if(due.length)out.push({k:'bei',val:dn/due.length,min:0.95,ok:dn/due.length>=0.95});
      var n=S.cal.iStart(D.td),left=S.cal.iFinish(D.F.finish)+1-n,fl=S.cal.iFinish(D.BS.finish)-S.cal.iFinish(D.F.finish);
      if(left>0)out.push({k:'cpli',val:(left+fl)/left,min:0.95,ok:(left+fl)/left>=0.95})}
    return out}

  /* ---------- weekly reliability ---------- */
  /** PPC = work finished ÷ work promised, per week. Work nobody has answered for yet, or that was turned down, was never
   *  promised, so it does not count. out: [{week, promised, done, ppc|null, open (not answered)}] oldest first */
  function ppc(cm){var w={};(cm||[]).forEach(function(c){if(c.self)return;var k=String(c.week).slice(0,10),r=w[k]=w[k]||{week:k,promised:0,done:0,open:0};
      if(c.state==='assigned')r.open++;else if(c.state!=='declined'){r.promised++;if(c.state==='done')r.done++}});
    return Object.keys(w).sort().map(function(k){var r=w[k];r.ppc=r.promised?Math.round(r.done/r.promised*100):null;return r})}
  /* reasons are stored as “หมวด: รายละเอียด” */
  function reasons(cm){var n={};(cm||[]).forEach(function(c){if(!c.blocker||(c.state!=='blocked'&&c.state!=='declined'))return;var k=String(c.blocker).split(':')[0].trim();if(WHY.indexOf(k)<0)k='อื่น ๆ';n[k]=(n[k]||0)+1});
    return Object.keys(n).map(function(k){return {why:k,n:n[k]}}).sort(function(a,b){return b.n-a.n})}
  var WHY=['วัสดุยังไม่มา','แบบไม่ชัด / รอแบบ','คนไม่พอ','งานก่อนหน้ายังไม่เสร็จ','รอผลตรวจ','ใบอนุญาต','อากาศ','เครื่องจักร','อื่น ๆ'];

  /* the day a task was really finished: the last day its report items passed or were closed. Items marked “ไม่เกี่ยวข้อง”
     need nothing; an item carried to a newer report counts by where it ended up (find(cto) → that item + its report).
     out: null (not finished) | 'YYYY-MM-DD' */
  function passedOn(reports,find){var last='',n=0,ok=true;
    function one(it,date,hop){if(it.cto||it.st==='carried'){var to=hop<20&&it.cto?find(it.cto):null;if(!to){ok=false;return}one(to.it,to.date,hop+1);return}
      if(it.res==='na'){n++;return}
      if(it.res==='ok'){n++;if(date>last)last=date;return}
      if((it.res==='fix'||it.res==='bad')&&it.rres==='ok'){n++;var d=it.rdate||date;if(d>last)last=d;return}
      ok=false}
    reports.forEach(function(r){r.items.forEach(function(it){one(it,r.date,0)})});
    return ok&&n&&last?last:null}

  var API={diff1:diff1,weights:weights,shares:shares,freeze:freeze,baseline:baseline,scope:scope,planAt:planAt,actual:actual,actualAt:actualAt,estimate:estimate,records:records,forecastAt:forecastAt,earned:earned,monthly:monthly,
    near:near,NEAR:NEAR,drivers:drivers,milestone:milestone,quality:quality,ppc:ppc,reasons:reasons,WHY:WHY,passedOn:passedOn,leafTs:leafTs,leavesOf:leavesOf,plus:plus,days:days};
  if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.QCPlanCalc=API;
})(typeof window!=='undefined'?window:this);
