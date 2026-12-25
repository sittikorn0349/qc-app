/* QC plan scheduling engine (docs/PLAN-SCHEDULE.md): working-day calendar, outline (summary tasks),
   FS/SS/FF/SF links with lag, date constraints, actual dates, critical path — Microsoft Project rules
   at day resolution. No DOM: used by pwa-app.js and by node tests (module.exports).

   Time model: each working day has an index. A task occupies indexes s .. e-1 (e = s + duration), so a
   5-day task starting Monday finishes Friday and its FS successor starts the next working day.
   A milestone (0 days) sits at s; when it is driven by a finish it is shown on the previous working day
   ("end of that day"), as MS Project shows it. */
(/** @param {any} root */function(root){
  'use strict';
  var DAY=86400000;
  /* official Thai public holidays (and substitution days) — projects can add or remove days */
  var TH_HOL={
    '2026-01-01':'วันขึ้นปีใหม่','2026-01-02':'วันหยุดพิเศษ','2026-03-03':'วันมาฆบูชา','2026-04-06':'วันจักรี',
    '2026-04-13':'วันสงกรานต์','2026-04-14':'วันสงกรานต์','2026-04-15':'วันสงกรานต์','2026-05-01':'วันแรงงาน',
    '2026-05-04':'วันฉัตรมงคล','2026-05-31':'วันวิสาขบูชา','2026-06-03':'วันเฉลิมฯ พระราชินี','2026-07-28':'วันเฉลิมฯ ร.10',
    '2026-07-29':'วันอาสาฬหบูชา','2026-07-30':'วันเข้าพรรษา','2026-08-12':'วันแม่แห่งชาติ','2026-10-13':'วันนวมินทรมหาราช',
    '2026-10-23':'วันปิยมหาราช','2026-12-05':'วันพ่อแห่งชาติ','2026-12-07':'ชดเชยวันพ่อแห่งชาติ','2026-12-10':'วันรัฐธรรมนูญ',
    '2026-12-31':'วันสิ้นปี',
    '2027-01-01':'วันขึ้นปีใหม่','2027-02-21':'วันมาฆบูชา','2027-02-22':'ชดเชยวันมาฆบูชา','2027-04-06':'วันจักรี',
    '2027-04-13':'วันสงกรานต์','2027-04-14':'วันสงกรานต์','2027-04-15':'วันสงกรานต์','2027-05-01':'วันแรงงาน',
    '2027-05-03':'ชดเชยวันแรงงาน','2027-05-04':'วันฉัตรมงคล','2027-05-20':'วันวิสาขบูชา','2027-06-03':'วันเฉลิมฯ พระราชินี',
    '2027-07-18':'วันอาสาฬหบูชา','2027-07-19':'ชดเชยวันอาสาฬหบูชา','2027-07-28':'วันเฉลิมฯ ร.10','2027-08-12':'วันแม่แห่งชาติ',
    '2027-10-13':'วันนวมินทรมหาราช','2027-10-23':'วันปิยมหาราช','2027-10-25':'ชดเชยวันปิยมหาราช','2027-12-05':'วันพ่อแห่งชาติ',
    '2027-12-06':'ชดเชยวันพ่อแห่งชาติ','2027-12-10':'วันรัฐธรรมนูญ','2027-12-31':'วันสิ้นปี'
  };
  var CONS={ASAP:'เร็วที่สุด',SNET:'เริ่มไม่ก่อน',SNLT:'เริ่มไม่หลัง',FNET:'เสร็จไม่ก่อน',FNLT:'เสร็จไม่หลัง',MSO:'ต้องเริ่มวันที่',MFO:'ต้องเสร็จวันที่'};
  var LINKS={FS:'เสร็จ→เริ่ม',SS:'เริ่ม→เริ่ม',FF:'เสร็จ→เสร็จ',SF:'เริ่ม→เสร็จ'};

  function ymd(t){var d=new Date(t);return d.getUTCFullYear()+'-'+('0'+(d.getUTCMonth()+1)).slice(-2)+'-'+('0'+d.getUTCDate()).slice(-2)}
  function tOf(s){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s||'');return m?Date.UTC(+m[1],+m[2]-1,+m[3]):NaN}
  function okDate(s){return !isNaN(tOf(s))}

  /* calendar: {work:[1..6] (0=Sunday), hol:{date:name} or [dates], on:[extra working dates]} */
  function Calendar(o){
    o=o||{};
    var work=Array.isArray(o.work)&&o.work.length?o.work:[1,2,3,4,5,6],wk={};work.forEach(function(d){wk[d]=1});
    var hol={};var h=o.hol==null?TH_HOL:o.hol;
    if(Array.isArray(h))h.forEach(function(x){if(typeof x==='string')hol[x]=1;else if(x&&x.d)hol[x.d]=x.n||1});else Object.keys(h).forEach(function(k){hol[k]=h[k]});
    (o.off||[]).forEach(function(x){hol[typeof x==='string'?x:x.d]=1});
    var on={};(o.on||[]).forEach(function(x){on[x]=1});
    function isWork(s){if(on[s])return true;if(hol[s])return false;return !!wk[new Date(tOf(s)).getUTCDay()]}
    if(!work.some(function(d){return d>=0&&d<=6})&&!Object.keys(on).length)throw new Error('ปฏิทินต้องมีวันทำงานอย่างน้อย 1 วันต่อสัปดาห์');
    /* working-day index counted from a fixed anchor: cum[k] = working days before day k, wd[i] = day of the i-th working day */
    var A=Date.UTC(2000,0,1),cum=[0],wd=[],W=[];
    function upto(k){if(k>80000)throw new Error('วันที่ไกลเกินไป');while(W.length<=k){var j=W.length,w=isWork(ymd(A+j*DAY));W.push(w);cum[j+1]=cum[j]+(w?1:0);if(w)wd.push(j)}}
    function kOf(s){var t=tOf(s);if(isNaN(t))throw new Error('วันที่ไม่ถูกต้อง: '+s);var k=Math.round((t-A)/DAY);if(k<0)throw new Error('วันที่ก่อนปี 2000');return k}
    function iStart(s){var k=kOf(s);upto(k+400);while(!W[k]){k++;upto(k+400)}return cum[k]}
    function iFinish(s){var k=kOf(s);upto(k+1);while(k>0&&!W[k])k--;return W[k]?cum[k]:0}
    function dateAt(i){i=Math.max(0,i);var g=0;while(wd.length<=i&&g++<1000)upto(W.length+366);return ymd(A+wd[i]*DAY)}
    return {isWork:isWork,iStart:iStart,iFinish:iFinish,dateAt:dateAt,holName:function(s){return typeof hol[s]==='string'?hol[s]:hol[s]?'วันหยุด':''},
      /* working days from a to b (b - a), both as start-of-day dates */
      diff:function(a,b){return iStart(b)-iStart(a)},
      add:function(s,n){return dateAt(iStart(s)+n)},
      work:work.slice(),hol:hol};
  }

  /* outline: parent / children from position order and lvl */
  function outline(ts){
    var stack=[],info={},num=[];
    ts.forEach(function(t,i){
      var lv=Math.max(0,Math.min(9,+t.lvl||0));
      if(stack.length&&lv>stack.length)lv=stack.length;          /* cannot skip a level */
      while(stack.length>lv)stack.pop();
      var parent=stack.length?stack[stack.length-1]:null;
      num.length=lv+1;num[lv]=(num[lv]||0)+1;
      info[t.id]={lvl:lv,parent:parent,kids:[],out:num.slice(0,lv+1).join('.'),i:i};
      if(parent)info[parent].kids.push(t.id);
      stack.push(t.id);
      for(var k=lv+1;k<num.length;k++)num[k]=0;
    });
    return info;
  }
  function consOf(t){
    var c=t.cons&&t.cons.type?t.cons:null;
    if(!c&&t.start&&okDate(t.start))return {type:'SNET',date:t.start};     /* plans made before constraints existed */
    return c||{type:'ASAP'};
  }

  /* schedule(tasks, {cal, start, status, forecast}) — tasks in display order
     forecast: work not started yet cannot start before the status date (the plan itself keeps its planned dates) */
  /** CPM schedule, like MS Project (working days only).
   *  in:  tsIn = tasks in outline order {id, lvl, dur (working days, 0 = milestone), preds:[{id,type FS|SS|FF|SF,lag}],
   *       cons:{type ASAP|SNET|FNLT|MSO|..., date}, pct, astart, afinish}; opt = {start (project start), cal (Calendar)}
   *  out: {R: id → {es, ef, ls, lf (dates), tf (total float, days), crit, sum, pct, done, ...}, start, finish, days, warn, loop}
   *  rules: forward pass from preds + constraints; actual dates override; backward pass for float; summary tasks
   *         roll up from their leaves; a dependency loop is reported in `loop` instead of hanging
   *  pure (does not change tsIn) */
  function schedule(tsIn,opt){
    opt=opt||{};
    var cal=opt.cal||Calendar(opt.calendar),ts=(tsIn||[]).filter(function(t){return t&&t.id}),by={};ts.forEach(function(t){by[t.id]=t});
    var O=outline(ts),status=opt.status?cal.iStart(opt.status):null;
    function anc(id){var a=[],p=O[id]&&O[id].parent;while(p){a.push(p);p=O[p].parent}return a}
    function leaves(id){var o=O[id];if(!o.kids.length)return [id];var a=[];o.kids.forEach(function(k){a=a.concat(leaves(k))});return a}
    function isSum(id){return O[id]&&O[id].kids.length>0}
    var starts=ts.map(function(t){var c=consOf(t);return c.date||t.astart}).filter(okDate);
    var P=opt.start&&okDate(opt.start)?cal.iStart(opt.start):starts.length?Math.min.apply(null,starts.map(cal.iStart)):cal.iStart(opt.status||ymd(Date.now()));
    var R={},warn=[];
    /* links that apply to a task: its own and those of its summary tasks (MS Project: a link on a
       summary moves everything under it); a link to one's own summary task makes no sense and is ignored */
    function linksOf(id){var out=[],a=anc(id),bad={};a.forEach(function(x){bad[x]=1});bad[id]=1;
      [id].concat(a).forEach(function(x){(by[x].preds||[]).forEach(function(p){if(!by[p.id]||bad[p.id]||(isSum(id)?false:anc(p.id).indexOf(id)>=0))return;
        out.push({id:p.id,type:LINKS[p.type]?p.type:'FS',lag:Math.round(+p.lag||0),own:x===id})})});
      return out}
    var leafIds=ts.filter(function(t){return !isSum(t.id)}).map(function(t){return t.id});
    var L={};leafIds.forEach(function(id){L[id]=linksOf(id)});
    function inheritedCons(id){var c=null;anc(id).forEach(function(a){var x=consOf(by[a]);if(x.type==='SNET'||x.type==='MSO')c=c&&cal.iStart(c.date)>cal.iStart(x.date)?c:{type:'SNET',date:x.date}});return c}
    /* summaries roll up from their leaves */
    function roll(){ts.forEach(function(t){if(!isSum(t.id))return;var lv=leaves(t.id).map(function(k){return R[k]}).filter(Boolean);if(!lv.length)return;
      var s=Math.min.apply(null,lv.map(function(r){return r.s})),e=Math.max.apply(null,lv.map(function(r){return r.e}));
      R[t.id]=Object.assign(R[t.id]||{},{s:s,e:e,sum:true})})}
    function val(id){return R[id]}
    function fix0(t){return !!(t.astart&&okDate(t.astart))||!!(t.afinish&&okDate(t.afinish))||(+t.pct||0)>0}   /* started or finished */
    /* forward pass by relaxation: converges in (longest chain) rounds; still moving after n rounds = a loop */
    leafIds.forEach(function(id){R[id]={s:P,e:P+Math.max(0,Math.round(+by[id].dur||0))}});roll();
    var moved=true,round=0,n=ts.length+2;
    while(moved&&round++<n){
      moved=false;
      leafIds.forEach(function(id){
        var t=by[id],d=Math.max(0,Math.round(+t.dur||0)),c=consOf(t),ic=inheritedCons(id),s=P,drv='',fix=false,conf='';
        if(t.astart&&okDate(t.astart)){s=cal.iStart(t.astart);fix=true;drv='actual'}
        else{
          L[id].forEach(function(l){var q=val(l.id);if(!q)return;var v;
            if(l.type==='FS')v=q.e+l.lag;else if(l.type==='SS')v=q.s+l.lag;else if(l.type==='FF')v=q.e+l.lag-d;else v=q.s+l.lag-d;
            if(v>s){s=v;drv=l.type==='FS'||l.type==='FF'?'finish':'start'}});
          if(ic&&cal.iStart(ic.date)>s){s=cal.iStart(ic.date);drv=''}
          if(c.type==='SNET'&&okDate(c.date)&&cal.iStart(c.date)>s){s=cal.iStart(c.date);drv=''}
          if(c.type==='FNET'&&okDate(c.date)&&cal.iFinish(c.date)+1-d>s){s=cal.iFinish(c.date)+1-d;drv=''}
          if(c.type==='MSO'&&okDate(c.date)){var m=cal.iStart(c.date);if(m<s)conf='ต้องเริ่ม '+c.date+' แต่งานก่อนหน้ายังไม่เสร็จ';s=m;drv='';fix=true}
          if(c.type==='MFO'&&okDate(c.date)){var m2=cal.iFinish(c.date)+1-d;if(m2<s)conf='ต้องเสร็จ '+c.date+' แต่งานก่อนหน้ายังไม่เสร็จ';s=m2;drv='';fix=true}
        }
        if(!fix&&(+t.pct||0)>0&&(+t.pct||0)<100&&status!=null&&s<=status){fix=true;drv='actual'}   /* progress without an actual start: started as planned */
        if(opt.forecast&&!fix0(t)&&status!=null&&s<status){s=status;drv=''}
        var e=s+d,done=false,slip=0;
        if(t.afinish&&okDate(t.afinish)){e=Math.max(s,cal.iFinish(t.afinish)+(d===0&&cal.iFinish(t.afinish)<s?0:1));if(d===0)e=s;done=true}
        else if(fix&&drv==='actual'&&status!=null&&(+t.pct||0)<100){var rem=Math.ceil(d*(1-(+t.pct||0)/100));if(status+rem>e){slip=status+rem-e;e=status+rem}}
        if(!done&&(+t.pct||0)>=100&&!t.afinish){done=true}
        if(c.type==='SNLT'&&okDate(c.date)&&s>cal.iStart(c.date))conf='เริ่มช้ากว่ากำหนด "เริ่มไม่หลัง '+c.date+'"';
        if(c.type==='FNLT'&&okDate(c.date)&&e>cal.iFinish(c.date)+1)conf='เสร็จช้ากว่ากำหนด "เสร็จไม่หลัง '+c.date+'"';
        var r=R[id];if(!r||r.s!==s||r.e!==e)moved=true;
        R[id]={s:s,e:e,drv:drv,fix:fix,done:done,slip:slip,conf:conf};
      });
      roll();
    }
    var loop=moved;
    if(loop)warn.push('มีงานที่เชื่อมกันเป็นวง (งาน A รองาน B และ B รอ A) วันที่อาจไม่ถูกต้อง ตรวจงานก่อนหน้า');
    /* backward pass on leaves: late finish from successors (links to a summary apply to all its leaves) */
    var succ={};leafIds.forEach(function(id){succ[id]=[]});
    leafIds.forEach(function(id){L[id].forEach(function(l){(isSum(l.id)?leaves(l.id):[l.id]).forEach(function(p){if(succ[p])succ[p].push({id:id,type:l.type,lag:l.lag})})})});
    var F=leafIds.reduce(function(m,id){return Math.max(m,R[id].e)},P);
    if(opt.finish&&okDate(opt.finish))F=Math.max(F,cal.iFinish(opt.finish)+1);
    leafIds.forEach(function(id){R[id].lf=F});
    moved=true;round=0;
    while(moved&&round++<n){
      moved=false;
      leafIds.forEach(function(id){
        var t=by[id],r=R[id],d=r.e-r.s,lf=F,c=consOf(t);
        succ[id].forEach(function(x){var q=R[x.id];if(q.lf==null)return;var qls=q.lf-(q.e-q.s),v;
          if(x.type==='FS')v=qls-x.lag;else if(x.type==='SS')v=qls-x.lag+d;else if(x.type==='FF')v=q.lf-x.lag;else v=q.lf-x.lag+d;
          if(v<lf)lf=v});
        if(c.type==='FNLT'&&okDate(c.date))lf=Math.min(lf,cal.iFinish(c.date)+1);
        if(c.type==='SNLT'&&okDate(c.date))lf=Math.min(lf,cal.iStart(c.date)+d);
        if(r.fix||r.done)lf=Math.min(lf,r.e);
        if(r.lf!==lf){r.lf=lf;moved=true}
      });
    }
    /* free float: how far a task can slip before it moves any successor */
    leafIds.forEach(function(id){var r=R[id],ff=F-r.e;
      succ[id].forEach(function(x){var q=R[x.id];ff=Math.min(ff,(x.type==='FS'||x.type==='SS'?q.s:q.e)-x.lag-(x.type==='FS'||x.type==='FF'?r.e:r.s))});r.ff=Math.max(0,ff)});
    /* outputs */
    var out={};
    ts.forEach(function(t){var r=R[t.id],o=O[t.id];if(!r)return;var d=r.e-r.s,ms=!isSum(t.id)&&Math.round(+t.dur||0)===0;
      var x={s:r.s,e:r.e,dur:d,sum:isSum(t.id),ms:ms,lvl:o.lvl,out:o.out,parent:o.parent,kids:o.kids.slice(),drv:r.drv||'',conf:r.conf||'',slip:r.slip||0,done:!!r.done};
      x.es=cal.dateAt(r.s);
      x.ef=d>0?cal.dateAt(r.e-1):(r.drv==='finish'&&r.s>0?cal.dateAt(r.s-1):x.es);   /* milestone at the end of the day it follows */
      if(ms)x.es=x.ef;
      if(!x.sum){x.lf_i=r.lf;x.ls_i=r.lf-d;x.tf=r.lf-r.e;x.ff=Math.min(r.ff,Math.max(0,x.tf));x.crit=x.tf<=0&&!r.done;x.lf=d>0?cal.dateAt(r.lf-1):cal.dateAt(r.lf);x.ls=cal.dateAt(r.lf-d)}
      x.late=status!=null&&!t.astart&&!x.sum&&r.s<status&&(+t.pct||0)===0;
      x.lateFinish=status!=null&&!x.sum&&!x.done&&r.e<=status&&(+t.pct||0)<100;
      out[t.id]=x});
    /* summary: float = least float underneath; % = duration-weighted (MS Project) */
    ts.forEach(function(t){var x=out[t.id];if(!x||!x.sum)return;var lv=leaves(t.id).map(function(k){return {r:out[k],t:by[k]}}).filter(function(z){return z.r});
      x.tf=Math.min.apply(null,lv.map(function(z){return z.r.tf}));x.crit=lv.some(function(z){return z.r.crit});
      var W=0,Pc=0;lv.forEach(function(z){var w=Math.max(z.r.dur,z.r.ms?0:1);W+=w;Pc+=w*(+z.t.pct||0)});x.pct=W?Pc/W:0;x.done=lv.every(function(z){return z.r.done});
      x.astart=lv.map(function(z){return z.t.astart}).filter(okDate).sort()[0]||'';
      x.afinish=x.done?lv.map(function(z){return z.t.afinish}).filter(okDate).sort().pop()||'':''});
    var end=cal.dateAt(Math.max(P,F-1));
    return {R:out,links:L,start:cal.dateAt(P),finish:end,days:F-P,cal:cal,warn:warn,loop:loop,
      /* share of a task's working days done by a date (for the planned S-curve) */
      frac:function(id,at){var x=out[id];if(!x)return 0;var i=cal.iFinish(at)+1;if(x.dur<=0)return i>x.s?1:0;return Math.max(0,Math.min(1,(i-x.s)/x.dur))}};
  }
  /* variance against a baseline schedule, in working days (+ = later than baseline). Compared by date on the
     current calendar: a locked baseline keeps its own calendar, so its day numbers are not the plan's. */
  function variance(cur,base,id){
    var a=cur.R[id],b=base&&base.R[id];if(!a||!b)return null;var c=cur.cal;
    return {start:c.iStart(a.es)-c.iStart(b.es),finish:c.iFinish(a.ef)-c.iFinish(b.ef),dur:a.dur-b.dur,bs:b.es,bf:b.ef};
  }
  /* "12FS+2", "5SS", "7FF-1" → link list; and back */
  function parsePreds(txt,byOut){
    var out=[],err=[];
    String(txt||'').split(/[,;\s]+/).filter(Boolean).forEach(function(tok){
      var m=/^([0-9.]+)\s*(FS|SS|FF|SF)?\s*([+-]\s*\d+)?\s*(?:วัน|d)?$/i.exec(tok);
      if(!m){err.push(tok);return}
      var id=byOut(m[1]);if(!id){err.push(tok);return}
      out.push({id:id,type:(m[2]||'FS').toUpperCase(),lag:m[3]?parseInt(m[3].replace(/\s/g,''),10):0});
    });
    return {links:out,bad:err};
  }
  function predText(preds,outOf){
    return (preds||[]).map(function(p){var o=outOf(p.id);if(!o)return '';var t=p.type&&p.type!=='FS'?p.type:'',l=+p.lag||0;
      return o+(t||(l?'FS':''))+(l?(l>0?'+':'')+l:'')}).filter(Boolean).join(', ');
  }
  /* a server without migration 008 has no lvl/cons/astart/afinish columns: those ride inside preds as {"$x":{...}} */
  var XF=['lvl','cons','astart','afinish'];
  function pack(row){var r=Object.assign({},row),x={},any=false;XF.forEach(function(k){if(k in r){if(r[k]!=null&&r[k]!==''&&!(k==='lvl'&&!r[k])){x[k]=r[k];any=true}delete r[k]}});
    r.preds=(r.preds||[]).filter(function(e){return !e||!e.$x});if(any)r.preds=r.preds.concat([{$x:x}]);return r}
  function unpack(row){if(!row)return row;var r=Object.assign({},row),x=null;
    r.preds=(r.preds||[]).filter(function(e){if(e&&e.$x){x=e.$x;return false}if(e&&e.$d){if(!r.det)r.det=e.$d;return false}if(e&&e.$p){if(!r.ext)r.ext=e.$p;return false}return !(e&&e.$cal)});   /* $d: task details (หมวด หน่วย ปริมาณ ผู้รับผิดชอบ หมายเหตุ อัตโนมัติ), no schema change; $p: milestone type and ready-to-start checks (r.ext) */
    if(x)XF.forEach(function(k){if(r[k]==null||r[k]===''||(k==='lvl'&&!r[k]))r[k]=x[k]});return r}
  var API={Calendar:Calendar,pack:pack,unpack:unpack,schedule:schedule,variance:variance,outline:outline,consOf:consOf,parsePreds:parsePreds,predText:predText,
    TH_HOL:TH_HOL,CONS:CONS,LINKS:LINKS,ymd:ymd};
  if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.QCPlan=API;
})(typeof window!=='undefined'?window:this);
