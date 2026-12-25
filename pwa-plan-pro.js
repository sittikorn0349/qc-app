/* Plan pages around the Gantt: collapsed bar chart (BOQ category × floor), S-Curve + earned value, milestones and
   payment instalments, look-ahead with ready-to-start checks, weekly promises (PPC), baselines, plan quality, A3 print.
   Started by pwa-app-plan.js: A = the app's context, P = the plan module's helpers. Figures come from pwa-plan-calc.js. */
window.QAplanPro=function(A,P){
  'use strict';
  var el=A.el,ic=A.ic,can=A.can,today=A.today,flash=A.flash,fmtDate=A.fmtDate,sheet=A.sheet,C=P.C,shortD=P.shortD,fullD=P.fullD,dAdd=P.dAdd,dDiff=P.dDiff;
  function pc(n){return n.toFixed(1)+'%'}
  function money(n){return Math.round(n).toLocaleString('th-TH')}
  function sgn(n,u){return n?(n>0?'+':'−')+Math.abs(n)+(u||''):'0'}
  function monTh(k){return P.TH_MON[+k.slice(5,7)-1]+' '+(+k.slice(0,4)+543)}
  function btn(t,fn,cls){var b=el('button',{type:'button',class:'qa-btn '+(cls||'')},t);b.addEventListener('click',fn);return b}
  function table(heads,rows,cls){   /* a head starting with “>” is a number column */
    return el('div',{class:'qx-sc'},el('table',{class:'qx '+(cls||'')},el('thead',null,el('tr',null,heads.map(function(h){return el('th',{class:h[0]==='>'?'n':null},h.replace(/^>/,''))}))),
      el('tbody',null,rows.map(function(r){return el('tr',r.attr||null,r.cells.map(function(c,i){return el('td',{class:heads[i][0]==='>'?'n':null},c)}))}))))}
  function pill(st,t){return el('span',{class:'qa-pill '+({done:'qa-p-ok',ok:'qa-p-ok',risk:'qa-p-fix',late:'qa-p-bad'}[st]||'qa-p-mu')},t)}

  /* ---------- bar chart by BOQ category × floor ---------- */
  /** Categories in the shared list's order, floors in the project's order. Weights are the same as the total's; the shares
   *  of the floor rows add up to exactly 100.0. A group: {name, zone, tasks, share, es, ef, bes, bef, plan, act, crit} */
  function boqModel(D,mode){
    var W=window.QCU&&QCU.WORK,S=D.S,w=C.weights(D.ts,S,mode).w,by={},zs=A.M.channels.filter(function(c){return c.kind==='zone'}).map(function(c){return c.name});
    P.leafTs(D.ts,S).forEach(function(t){if(S.R[t.id].ms&&!w[t.id])return;var i=P.taskInfo(t),c=i.cat?(W?W.norm(i.cat):i.cat):'',z=i.zone||'';by[c]=by[c]||{};(by[c][z]=by[c][z]||[]).push(t)});
    function ord(l,a,b){var i=a?l.indexOf(a):999,j=b?l.indexOf(b):999;return (i<0?998:i)-(j<0?998:j)||a.localeCompare(b,'th')}
    function sum(list,f){return list.reduce(function(m,t){return m+f(t)},0)}
    function agg(name,zone,list){var tw=sum(list,function(t){return w[t.id]}),R=S.R,b=D.BS?list.filter(function(t){return D.BS.R[t.id]}):[];
      function first(a){return a.sort()[0]||''}function last(a){return a.sort().pop()||''}
      function avg(f){return tw?sum(list,function(t){return w[t.id]*f(t)})/tw:sum(list,f)/list.length}
      return {name:name,zone:zone,tasks:list,w:tw,share:0,es:first(list.map(function(t){return R[t.id].es})),ef:last(list.map(function(t){return R[t.id].ef})),bes:first(b.map(function(t){return D.BS.R[t.id].es})),bef:last(b.map(function(t){return D.BS.R[t.id].ef})),
        plan:avg(function(t){return 100*(D.BS&&D.BS.R[t.id]?D.BS:S).frac(t.id,D.td)}),act:avg(function(t){return +t.pct||0}),crit:list.some(function(t){return R[t.id].crit&&!R[t.id].done})}}
    var cats=Object.keys(by).sort(function(a,b){return ord(W?W.cats:[],a,b)}).map(function(c){var all=[],fl=Object.keys(by[c]).sort(function(a,b){return ord(zs,a,b)}).map(function(z){all=all.concat(by[c][z]);return agg(z||'ไม่ระบุชั้น/โซน',z,by[c][z])});
      var g=agg(c||'ไม่ระบุหมวดงาน','',all);g.key=c;g.floors=fl;return g});
    var flat=[].concat.apply([],cats.map(function(c){return c.floors})),sh=C.shares(flat.map(function(f){return f.w}));flat.forEach(function(f,i){f.share=sh[i]});
    cats.forEach(function(c){c.share=sum(c.floors,function(f){return f.share})});
    return cats}
  /* time axis shared by the rows: percent positions */
  function axis(D){var s=[D.S.start].concat(D.BS?[D.BS.start]:[]).sort()[0],e=[D.S.finish,D.F.finish].concat(D.BS?[D.BS.finish]:[]).sort().pop(),n=Math.max(1,dDiff(e,s)+1);
    function x(d){return Math.max(0,Math.min(100,dDiff(d,s)/n*100))}
    var ms=[],k=s.slice(0,8)+'01',tot=0;while(k<=e){ms.push(k);k=dAdd(k,32).slice(0,8)+'01'}tot=ms.length;var ev=Math.ceil(tot/12);
    return {x:x,head:function(){return el('div',{class:'qx-ax'},ms.map(function(m,i){return i%ev||(!i&&ms[1]&&x(ms[1])<7)?null:el('span',{style:'left:'+x(m<s?s:m)+'%'},monTh(m).replace(/ 25/,' '))}))},
      bar:function(g){var l=x(g.es),r=x(dAdd(g.ef,1));return el('div',{class:'qx-bar'},g.bes?el('i',{class:'base',style:'left:'+x(g.bes)+'%;width:'+Math.max(.6,x(dAdd(g.bef,1))-x(g.bes))+'%'}):null,
        el('b',{class:g.crit?'crit':'',style:'left:'+l+'%;width:'+Math.max(.6,r-l)+'%'},el('i',{style:'width:'+Math.min(100,g.act)+'%'})),D.td>=s&&D.td<=e?el('u',{style:'left:'+x(D.td)+'%'}):null)}}}
  var COLS=['รายการ','>น้ำหนัก %','เริ่ม','เสร็จ','>ควรได้ %','>ทำได้ %','>ต่าง'];
  function gapEl(d){return el('span',{class:d<0?'bad':''},(d<0?'−':d>0?'+':'')+Math.abs(d).toFixed(1))}
  function cells(D,g){return [g.share.toFixed(1),shortD(g.es),shortD(g.ef),g.plan.toFixed(1),g.act.toFixed(1),gapEl(C.diff1(g.act,g.plan))]}
  function boqView(wrap,D,mode,redraw){
    var st=P.qpState(),M=boqModel(D,mode),X=axis(D),rows=M.length+M.reduce(function(n,c){return n+c.floors.length},0),open=st.boq||{},few=rows<=40;   /* 15–40 rows by default: floors stay folded on a big project */
    function isOpen(k,d){return open[k]==null?d:open[k]}
    function put(k,v){open[k]=v;st.boq=open;P.qpSave(st);draw()}
    var sc=el('div',{class:'qx-wrap'});wrap.appendChild(sc);
    function all(v){open={};M.forEach(function(c){open[c.key]=v;c.floors.forEach(function(f){open[c.key+'|'+f.zone]=v})});st.boq=open;P.qpSave(st);draw()}
    function row(cls,name,k,o,vals,g,click){
      var nm=k==null?el('button',{type:'button',class:'qx-nm'},name):el('button',{type:'button',class:'qx-nm','aria-expanded':o?'true':'false'},QCU.ic(o?'chev-down':'chev',14),name);
      nm.addEventListener('click',click||function(){put(k,!o)});
      return el('tr',{class:cls,'data-key':k||null},el('td',null,nm),vals.map(function(v,i){return el('td',{class:COLS[i+1][0]==='>'?'n':null},v)}),el('td',{class:'qx-t'},X.bar(g)))}
    function draw(){sc.textContent='';
      var tb=el('tbody');
      M.forEach(function(c){var o=isOpen(c.key,few),code=window.QCU&&QCU.WORK&&c.key?QCU.WORK.code(c.key):'';
        tb.appendChild(row('cat',(code?code+' ':'')+c.name,c.key,o,cells(D,c),c));if(!o)return;
        c.floors.forEach(function(f){var k=c.key+'|'+f.zone,o2=isOpen(k,false);tb.appendChild(row('flr',f.name+' ('+f.tasks.length+')',k,o2,cells(D,f),f));if(!o2)return;
          f.tasks.forEach(function(t){var x=D.S.R[t.id],b=D.BS&&D.BS.R[t.id],g={es:x.es,ef:x.ef,bes:b?b.es:'',bef:b?b.ef:'',act:+t.pct||0,plan:100*(b?D.BS:D.S).frac(t.id,D.td),crit:x.crit};
            var v=cells(D,Object.assign({share:0},g));v[0]='';tb.appendChild(row('tk',(x.ms?'◆ ':'')+t.name+(P.heldBy(t)?' · รอจุดหยุดตรวจ':''),null,false,v,g,function(){P.taskSheet(t,D,redraw)}))})})});
      sc.append(el('div',{class:'qx-tools'},btn('กางทั้งหมด',function(){all(true)},'sm'),btn('ยุบทั้งหมด',function(){all(false)},'sm'),el('span',{class:'qp-hint'},'น้ำหนักคิดจาก'+(P.effMode(D.ts,D.S,mode)==='boq'?'มูลค่างาน (BOQ)':'จำนวนวันทำงาน')+(D.BS?' · เส้นบางใต้แท่ง = แผนฐาน':''))),
        el('table',{class:'qx qx-boq','aria-label':'แผนงานตามหมวดงานและชั้น'},el('thead',null,el('tr',null,COLS.map(function(h){return el('th',{class:h[0]==='>'?'n':null},h.replace('>',''))}),el('th',{class:'qx-t'},X.head()))),tb))}
    draw()}

  /* ---------- S-Curve, earned value, month by month ---------- */
  function tiles(D,mode){var E=C.earned(D,mode),k=P.slipOf(D);
    function t(l,v,s,cls){return el('div',{class:'qp-k '+(cls||'')},el('span',null,l),el('b',null,v),s?el('small',null,s):null)}
    var a=[t('ควรได้',pc(E.plan),P.refName(D)),t('ทำได้จริง',pc(E.act)),t(E.gap<0?'ล่าช้า':'เร็วกว่าแผน',pc(Math.abs(E.gap)),'',E.gap<0?'bad':'good'),
      t('SPI',E.spi==null?'–':E.spi.toFixed(2),E.spi==null?'':E.spi>=1?'ทันแผน':'ทำได้น้อยกว่าแผน',E.spi!=null&&E.spi<.95?'bad':''),t('คาดว่าเสร็จ',fullD(D.F.finish),k?(k>0?'ช้ากว่า':'เร็วกว่า')+'แผนฐาน '+Math.abs(k)+' วันทำงาน':'',k>0?'bad':'')];
    if(E.bac)a.push(t('PV มูลค่าที่ควรได้',money(E.pv),'บาท'),t('EV มูลค่าที่ทำได้',money(E.ev),'บาท'),t('ต่าง (SV)',(E.sv<0?'−':'+')+money(Math.abs(E.sv)),'จากมูลค่ารวม '+money(E.bac)+' บาท',E.sv<0?'bad':''));
    return el('div',{class:'qp-kpi','data-ev':'1'},a)}
  function monthTable(D,mode){var b=C.earned(D,mode).bac;
    return table(['เดือน','>แผนเดือนนี้','>แผนสะสม','>ทำได้เดือนนี้','>ทำได้สะสม','>ต่าง','>คาดการณ์สะสม'].concat(b?['>แผนสะสม (บาท)']:[]),C.monthly(D,mode).map(function(m){var g=m.act==null?null:C.diff1(m.act,m.plan);
      return {attr:m.now?{class:'now'}:null,cells:[monTh(m.m)+(m.now?' (ถึงวันนี้)':''),m.planInc.toFixed(1),m.plan.toFixed(1),m.act==null?'':m.actInc.toFixed(1),m.act==null?'':m.act.toFixed(1),g==null||m.now?'':gapEl(g),m.fc==null?'':m.fc.toFixed(1)].concat(b?[money(b*m.plan/100)]:[])}}),'qx-mon')}
  function curveTab(pad,D){var mode=P.planMode();
    if(!D.ts.length){pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีงานในแผน'));return}
    var card=el('div',{class:'qa-card qx-card'},tiles(D,mode)),sv=P.scurve(D,mode),vo=P.voText(D,mode);if(sv)card.appendChild(sv);
    card.appendChild(el('span',{class:'qp-hint'},'คิด % จาก'+(P.effMode(D.ts,D.S,mode)==='boq'?'มูลค่างาน (BOQ)':'จำนวนวันทำงาน'+(mode==='boq'?' เพราะยังไม่ใส่มูลค่างาน':''))+(D.base?' · เทียบกับ'+P.baseName(D.base,D.bases):' · ยังไม่ได้ล็อกแผนฐาน จึงเทียบกับแผนปัจจุบันซึ่งแก้ได้')));
    if(vo)card.appendChild(el('span',{class:'qp-hint','data-vo':'1'},vo));
    pad.append(card,el('div',{class:'qa-sec'},el('span',null,'รายเดือน (%)')),el('div',{class:'qa-card'},monthTable(D,mode)),el('div',null,btn('พิมพ์แผน + S-Curve (A3)',function(){printSheet(D)},'pri')))}

  /* ---------- milestones ---------- */
  var MST={contract:'ตามสัญญา',pay:'งวดงาน/งวดเงิน',int:'ภายใน'},MS_ST={done:'เสร็จ',ok:'ตามแผน',risk:'เสี่ยง',late:'ล่าช้า'};
  function ext(t){return P.extOf(t)||{}}
  function milestones(D){return P.leafTs(D.ts,D.S).filter(function(t){return D.S.R[t.id].ms}).map(function(t){var m=C.milestone(D,t,P.heldBy);m.x=ext(t);return m}).sort(function(a,b){return a.ref<b.ref?-1:a.ref>b.ref?1:0})}
  function msTable(D,list,click){var pay=list.some(function(m){return m.x.amt||m.x.apc});
    return table(['หมุดหมาย','สถานะ','วันตามแผน','คาดการณ์','วันจริง','>ต่าง (วัน)','ประเภท'].concat(pay?['>ยอดเงิน (บาท)','>% สัญญา']:[]),list.map(function(m){
      var n=click?el('button',{type:'button',class:'qx-nm'},m.t.name):m.t.name;if(click)n.addEventListener('click',function(){click(m.t)});
      var who=m.why.map(function(id){return (D.ts.filter(function(t){return t.id===id})[0]||{}).name}).filter(Boolean);
      return {attr:{'data-ms':m.st},cells:[n,el('span',null,pill(m.st,MS_ST[m.st]),m.st==='risk'&&who.length?el('small',{class:'qx-why'},'รอ/ช้า: '+who.slice(0,2).join(', ')+(who.length>2?' และอีก '+(who.length-2):'')):null),shortD(m.ref),m.act?'':shortD(m.fc),shortD(m.act),sgn(m.diff),MST[m.x.mst]||MST.int].concat(pay?[m.x.amt?money(+m.x.amt):'',m.x.apc?String(m.x.apc):'']:[])}}),'qx-ms')}
  function msTab(pad,D,redraw){var L=milestones(D);
    if(!L.length){pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีหมุดหมาย · เพิ่มได้ที่ “แผนหลัก” ปุ่ม “จุดสำคัญ”'));return}
    var pay=L.filter(function(m){return m.x.mst==='pay'}),al=msAlert(D,true),go=function(t){P.taskSheet(t,D,redraw,window.innerWidth<900?{ro:true}:undefined)};if(al)pad.appendChild(al);
    pad.append(el('div',{class:'qa-card'},msTable(D,L,go)),el('span',{class:'qp-hint'},'วันตามแผน = '+(D.BS?P.baseName(D.base,D.bases)+' (งานที่เพิ่มหลังล็อกใช้วันในแผนปัจจุบัน)':'วันในแผนปัจจุบัน เพราะยังไม่ได้ล็อกแผนฐาน')+' · เสี่ยง = ยังทันอยู่ แต่งานที่กำหนดวันของหมุดหมายช้าหรือรอจุดหยุดตรวจ'));
    if(pay.length){var tot=function(f){return pay.filter(f).reduce(function(m,x){return m+(+x.x.amt||0)},0)};
      pad.append(el('div',{class:'qa-sec'},el('span',null,'งวดงาน')),el('div',{class:'qa-card qx-card','data-pay':'1'},el('b',null,'ครบแล้ว '+pay.filter(function(m){return m.st==='done'}).length+' จาก '+pay.length+' งวด · '+money(tot(function(m){return m.st==='done'}))+' จาก '+money(tot(function(){return true}))+' บาท'),
        el('span',{class:'qp-hint'},'“ครบ” หมายถึงงานถึงหมุดหมายแล้ว ไม่ได้หมายถึงได้รับเงินแล้ว'),el('div',null,btn('พิมพ์รายงานงวดงาน (A3)',function(){printSheet(D)}))))}}
  /* what needs attention: late, at risk, or due within 14 days. null when nothing does */
  function msAlert(D,plain){var L=milestones(D).filter(function(m){return m.st==='late'||m.st==='risk'||m.soon});if(!L.length)return null;
    var late=L.filter(function(m){return m.st==='late'});
    return el('div',{class:'qa-note '+(late.length?'bad':'warn'),'data-msalert':'1'},el('b',null,'หมุดหมายที่ต้องดู '+L.length+' รายการ: '),L.slice(0,3).map(function(m){var d=dDiff(m.ref,D.td);
      return m.t.name+' ('+MS_ST[m.st]+' · '+(d<0?'เลยกำหนด '+-d+' วัน':d?'อีก '+d+' วันถึงกำหนด':'ครบกำหนดวันนี้')+(m.diff>0?' · คาดช้า '+m.diff+' วันทำงาน':'')+')'}).join(' · ')+(L.length>3?' และอีก '+(L.length-3):''),plain?null:el('a',{href:'#/plan/ms',class:'qa-sm'},' ดูทั้งหมด'))}

  /* ---------- ready to start ---------- */
  var RDY=[['dw','แบบ'],['mt','วัสดุ'],['hold','จุดหยุดตรวจ'],['pm','ใบอนุญาต'],['mn','คนงาน']];
  /* each check: 1 ready · 'na' not needed · else not yet. The hold point is read from inspections, nobody ticks it */
  function ready(t){var r=ext(t).rdy||{},no=[],n=0,of=0;RDY.forEach(function(k){var v=k[0]==='hold'?(P.heldBy(t)?0:1):r[k[0]];if(v==='na')return;of++;if(v)n++;else no.push(k[1])});
    return {n:n,of:of,no:no,text:no.length?'ยังไม่พร้อม: '+no.join(', '):'พร้อมเริ่ม'}}
  /* fields added to the task window: milestone type and money, or the ready-to-start checks */
  function extForm(t,d,x,edit,into,fld){var E=d.ext;
    var mb=el('div',{class:'qp-three','data-ext':'ms'}),rb=el('div',{'data-ext':'rdy'});
    var ty=el('select',{'aria-label':'ประเภทหมุดหมาย',disabled:edit?null:true});['int','contract','pay'].forEach(function(k){ty.appendChild(el('option',{value:k},MST[k]))});ty.value=E.mst||'int';
    function num(k,l){var i=el('input',{type:'number',min:'0',step:'any',inputmode:'decimal','aria-label':l,value:E[k]==null?'':String(E[k]),disabled:edit?null:true});i.addEventListener('input',function(){E[k]=i.value===''?null:Math.max(0,+i.value||0)});return i}
    var am=fld('ยอดเงินงวด (บาท)',num('amt','ยอดเงินงวด')),ap=fld('% ของสัญญา',num('apc','% ของสัญญา'));
    function vis(){am.hidden=ap.hidden=ty.value==='int'}ty.addEventListener('change',function(){E.mst=ty.value;if(ty.value==='int')E.amt=E.apc=null;vis()});vis();
    mb.append(fld('ประเภทหมุดหมาย',ty),am,ap);
    if(x?x.ms:!(+d.dur)){into.appendChild(mb);return}
    if(!t||x.done||(+t.pct||0)>0)return;
    var LB={1:'พร้อม',na:'ไม่ต้องใช้',0:'ยังไม่พร้อม'};
    function draw(){rb.textContent='';var R=E.rdy=E.rdy||{};rb.append(el('div',{class:'qp-sec'},'ความพร้อมก่อนเริ่มงาน'),el('div',{class:'qx-rdy'},RDY.map(function(k){
      var hold=k[0]==='hold',v=hold?(P.heldBy(t)?0:1):R[k[0]]||0,b=el('button',{type:'button',class:'qa-btn sm'+(v===1?' ok':v==='na'?'':' no'),'data-rdy':k[0],disabled:hold||!edit?true:null,title:hold?'มาจากผลตรวจ':'แตะเพื่อเปลี่ยน: ยังไม่พร้อม → พร้อม → ไม่ต้องใช้'},k[1]+': '+LB[v]);
      b.addEventListener('click',function(){var n=v===0?1:v===1?'na':0;if(n)R[k[0]]=n;else delete R[k[0]];draw();var f=rb.querySelector('[data-rdy="'+k[0]+'"]');if(f)f.focus()});return b})))}
    draw();into.appendChild(rb)}

  /* ---------- look-ahead 1–4 weeks ---------- */
  function lkOf(D,st){var f=st.lk||{};return {w:f.w||D.conf.lw||2,z:f.z||'',c:f.c||'',r:f.r||''}}
  function lookTo(D,st){return dAdd(P.monday(today()),7*lkOf(D,st).w-1)}
  /* unfinished work inside the window (late work stays until it is done), after the filters */
  function lookTasks(D,st,nofilter){var f=lkOf(D,st),to=lookTo(D,st);return P.leafTs(D.ts,D.S).filter(function(t){var x=D.S.R[t.id];if(x.done||(+t.pct||0)>=100||x.es>to)return false;if(nofilter)return true;
      var i=P.taskInfo(t);return (!f.z||i.zone===f.z)&&(!f.c||i.cat===f.c)&&(!f.r||((t.det&&t.det.resp)||'')===f.r)})}
  function lookBar(D,st,redraw){var f=lkOf(D,st),all=lookTasks(D,st,true),bar=el('div',{class:'qp-bar qp-look',role:'group','aria-label':'ตัวกรองแผนล่วงหน้า'});
    function sel(k,lab,opts){var s=el('select',{'aria-label':lab,class:'qp-sel'});opts.forEach(function(o){s.appendChild(el('option',{value:o[0]},o[1]))});s.value=String(f[k]);
      s.addEventListener('change',function(){var o={w:f.w,z:f.z,c:f.c,r:f.r};o[k]=k==='w'?+s.value:s.value;st.lk=o;P.qpSave(st);redraw()});bar.appendChild(s)}
    function uniq(g,cur){var o={};all.forEach(function(t){var v=g(t);if(v)o[v]=1});if(cur)o[cur]=1;return Object.keys(o).sort(function(a,b){return a.localeCompare(b,'th',{numeric:true})}).map(function(v){return [v,v]})}
    sel('w','ดูล่วงหน้า',[1,2,3,4].map(function(n){return [n,'ล่วงหน้า '+n+' สัปดาห์']}));
    sel('z','ชั้น / โซน',[['','ทุกชั้น']].concat(uniq(function(t){return P.taskInfo(t).zone},f.z)));sel('c','หมวดงาน',[['','ทุกหมวด']].concat(uniq(function(t){return P.taskInfo(t).cat},f.c)));
    sel('r','ผู้รับผิดชอบ',[['','ทุกคน']].concat(uniq(function(t){return t.det&&t.det.resp},f.r)));
    var L=lookTasks(D,st),no=L.filter(function(t){return !(+t.pct)&&!D.S.R[t.id].ms&&ready(t).n<ready(t).of}).length;
    bar.appendChild(el('span',{class:'qp-hint','data-look':String(L.length)},L.length+' งาน'+(no?' · ยังไม่พร้อมเริ่ม '+no:'')));return bar}
  /* phones: one row per task, grouped by floor */
  function lookList(wrap,D){var st=P.qpState();wrap.textContent='';
    function redo(){A.reloadAll()}
    wrap.appendChild(lookBar(D,st,function(){lookList(wrap,D)}));
    var by={},sc=el('div',{class:'qa-scroll'}),list=el('div',{class:'qp-list',role:'list'});lookTasks(D,st).forEach(function(t){var z=P.taskInfo(t).zone||'ไม่ระบุชั้น/โซน';(by[z]=by[z]||[]).push(t)});
    Object.keys(by).sort(function(a,b){return a.localeCompare(b,'th',{numeric:true})}).forEach(function(z){list.appendChild(el('div',{class:'qp-cat-z'},QCU.ic('zone',14),z));
      by[z].forEach(function(t){var x=D.S.R[t.id],r=ready(t),h=P.heldBy(t),p=+t.pct||0,b=el('button',{type:'button',role:'listitem',class:'qp-li','data-id':t.id});
        b.append(el('div',{class:'qp-li-t'},el('span',{class:'qp-li-n'},t.name),el('b',{class:'qp-li-p'},Math.round(p)+'%')),el('div',{class:'qp-li-m'},shortD(x.es)+' – '+shortD(x.ef)+(t.det&&t.det.resp?' · '+t.det.resp:''),x.late||x.lateFinish?el('span',{class:'bad'},' · ช้ากว่ากำหนด'):null),
          p||x.ms?(h?el('div',{class:'qp-li-m bad'},'รอจุดหยุดตรวจ '+h.label):''):el('div',{class:'qp-li-m'+(r.no.length?' bad':'')},'พร้อม '+r.n+'/'+r.of+(r.no.length?' · ขาด '+r.no.join(', '):'')));
        b.addEventListener('click',function(){P.taskSheet(t,D,redo,{ro:true})});list.appendChild(b)})});
    if(!list.children.length)list.appendChild(el('p',{class:'qa-empty'},'ไม่มีงานในช่วงนี้'));sc.appendChild(list);wrap.appendChild(sc)}

  /* ---------- this week: hand out work, promises, PPC ---------- */
  function weekTab(pad,D){var wk=P.monday(),end=dAdd(wk,6),lv=P.leafTs(D.ts,D.S),R=D.S.R,mu='font-size:13px;color:var(--qa-mu)',cd='padding:10px 12px;display:flex;flex-direction:column;gap:6px';
    var cand=lv.filter(function(t){var x=R[t.id];return x.es<=end&&x.ef>=wk&&(+t.pct||0)<100});
    pad.appendChild(el('p',{style:'margin:0;color:var(--qa-mu)'},'สัปดาห์ '+fmtDate(wk)+' – '+fmtDate(end)+' · มอบงาน → คนรับปาก → รายงานเสร็จ/ติดอุปสรรค'));
    if(!A.ONLINE)pad.appendChild(el('div',{class:'qa-note info'},'การมอบงานและรับปากใช้ได้ในโหมดออนไลน์ · ในโหมดนี้ปรับ % ได้ที่แผนหลัก'));
    A.W.commitments(lv.map(function(t){return t.id})).then(function(cm){cm=cm||[];var H=C.ppc(cm).filter(function(w){return w.week<=wk}).slice(-6),now=H.filter(function(w){return w.week===wk})[0],by={};
      cm.forEach(function(c){if(String(c.week).slice(0,10)===wk)by[c.task_id]=c});
      if(H.length){var from=H[0].week,why=C.reasons(cm.filter(function(c){return String(c.week).slice(0,10)>=from}));
        pad.appendChild(el('div',{class:'qa-card',style:cd,'data-ppc':now&&now.ppc!=null?String(now.ppc):''},el('b',null,'ทำตามที่รับปาก (PPC) '+(now&&now.ppc!=null?now.ppc+'%':'– ยังไม่มีงานที่รับปาก')),el('span',{style:mu},'งานที่เสร็จ ÷ งานที่รับปาก'+(now?' · สัปดาห์นี้ '+now.done+'/'+now.promised+(now.open?' · รอรับปาก '+now.open:''):'')),
          H.length>1?table(['สัปดาห์','>รับปาก','>เสร็จ','>PPC'],H.map(function(w){return {cells:[shortD(w.week),w.promised,w.done,w.ppc==null?'–':w.ppc+'%']}})):null,
          why.length?el('span',{'data-why':'1'},'เหตุที่ไม่เสร็จ: '+why.map(function(r){return r.why+' '+r.n}).join(' · ')):null))}
      cand.forEach(function(t){var c=by[t.id],h=P.heldBy(t),x=R[t.id],r=ready(t);
        var card=el('div',{class:'qa-card',style:cd},el('b',null,t.name),el('span',{style:mu},fmtDate(x.es)+' – '+fmtDate(x.ef)+' · '+Math.round(+t.pct||0)+'%'+(c?' · '+A.W.nameOf(c.user_id)+': '+(P.CM_TH[c.state]||c.state):' · ยังไม่มอบ')));
        if(c&&c.blocker)card.appendChild(el('span',{class:'qa-pill qa-p-bad'},'อุปสรรค: '+c.blocker));
        if(h)card.appendChild(el('span',{class:'qa-pill qa-p-bad'},'รอจุดหยุดตรวจ '+h.label));
        else if(!(+t.pct)&&r.no.length)card.appendChild(el('span',{style:mu},r.text));
        if(A.ONLINE&&!c&&can('pl_assign'))card.appendChild(btn('มอบงานสัปดาห์นี้',function(){P.assignSheet(t,wk)},'sm'));
        if(A.ONLINE&&c&&c.user_id===A.myId())card.appendChild(P.answerRow(t,c));
        pad.appendChild(card)});
      if(!cand.length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีงานในแผนสัปดาห์นี้'));
    }).catch(function(e){pad.appendChild(el('p',{class:'qa-empty'},e.message))})}
  /* why work was not done: a kind (counted week by week) and a detail */
  function whySheet(name,act,send){sheet(act+' · '+name,function(box,close){
      var s=el('select',{'aria-label':'สาเหตุ'},C.WHY.map(function(w){return el('option',{value:w},w)})),d=el('input',{type:'text','aria-label':'รายละเอียด',placeholder:'เช่น เหล็ก DB16 มาวันพุธ'});
      box.append(el('label',{class:'qa-field'},el('span',null,'สาเหตุ'),s),el('label',{class:'qa-field'},el('span',null,'รายละเอียด (ไม่บังคับ)'),d),btn('บันทึก',function(e){e.currentTarget.disabled=true;send(s.value+(d.value.trim()?': '+d.value.trim():'')).then(close)},'pri big'))})}

  /* ---------- baselines ---------- */
  function baselineSheet(D,may,redraw){sheet('แผนฐาน',function(box,close){
      var n=D.bases.length?P.baseNo(D.bases[0],D.bases):-1,next=n==null?null:n+1,st=P.qpState();
      box.appendChild(el('p',{class:'qp-hint'},'แผนฐานคือแผนที่ล็อกไว้เทียบกับของจริง วันที่ในแผนฐานจะไม่เปลี่ยนอีก'));
      D.bases.forEach(function(b,i){var on=b===D.base;box.appendChild(el('div',{class:'qa-card qx-bl','data-base':String(b.id)},el('div',null,el('b',null,P.baseName(b,D.bases)+(i?'':' (ล่าสุด)')),
        el('span',{class:'qp-hint'},fullD(P.dIso(new Date(b.approved_at)))+' · '+(A.W.nameOf(b.approved_by)||'')+' · '+(b.reason||'ไม่ได้บันทึกเหตุผล')+(b.dates?'':' · ไม่ได้เก็บวันที่ไว้ คำนวณจากวันที่ล็อก'))),
        on?pill('ok','ใช้เทียบอยู่'):btn('ใช้เทียบ',function(){st.bl=i?String(b.id):'';P.qpSave(st);close();redraw()},'sm')))});
      if(!may)return;
      var w=el('input',{type:'text','aria-label':'เหตุผลที่ล็อกแผน',value:D.bases.length?'':'แผนตามสัญญา',placeholder:'เช่น ขยายเวลาตามหนังสือ … หรือเพิ่มงาน VO-02'});
      var b=btn('ล็อกแผนปัจจุบันเป็นแผนฐาน'+(next==null?'ใหม่':' ฉบับที่ '+next),function(){var why=w.value.trim();if(!why){flash('ใส่เหตุผลก่อนล็อกแผน');w.focus();return}b.disabled=true;
        A.W.approveBaseline(undefined,{why:why,dates:C.freeze(D.S,D.conf)}).then(function(r){st.bl='';P.qpSave(st);close();flash(r&&r.kept===false?'ล็อกแผนฐานแล้ว · เซิร์ฟเวอร์รุ่นนี้ยังไม่เก็บเลขฉบับและเหตุผล':'ล็อกแผนฐานแล้ว');redraw()},function(e){b.disabled=false;flash(e.message)})},'pri big');
      b.setAttribute('data-lock','1');box.append(el('label',{class:'qa-field'},el('span',null,'เหตุผล'),w),b)})}

  /* ---------- plan quality ---------- */
  var QL={nopred:['งานที่ไม่มีงานก่อนหน้า','ไม่รู้ว่าต้องรออะไร จึงเลื่อนตามแผนไม่ได้'],nosucc:['งานที่ไม่มีงานต่อ','ช้าแล้วไม่เห็นว่ากระทบใคร'],lead:['เริ่มเหลื่อมก่อนงานก่อนหน้าเสร็จ (lead)','ควรแตกงานแทนการเหลื่อม'],lag:['มีวันรอระหว่างงาน (lag)','ถ้าเป็นการรอจริง เช่น บ่มคอนกรีต ใช้ได้'],notfs:['ความสัมพันธ์ที่ไม่ใช่ เสร็จ→เริ่ม','ใช้เท่าที่จำเป็น'],hard:['งานที่บังคับวันตายตัว','แผนจะไม่ขยับตามจริง'],float:['เผื่อมากกว่า 44 วัน','มักเป็นเพราะยังไม่ได้ผูกงานต่อ'],neg:['เวลาเผื่อติดลบ','ทำตามแผนนี้แล้วไม่ทันกำหนด'],long:['งานยาวกว่า 44 วันทำงาน','ควรแตกเป็นงานย่อย'],dates:['วันจริงไม่ถูกต้อง','วันจริงอยู่ในอนาคต หรือเสร็จแล้วแต่ยังไม่ 100%'],resp:['ไม่มีผู้รับผิดชอบ',''],missed:['เสร็จไม่ทันแผนฐาน',''],bei:['BEI งานที่เสร็จ ÷ งานที่ควรเสร็จ',''],cpli:['CPLI โอกาสเสร็จทันแผนฐาน','']};
  function qualitySheet(D){sheet('ตรวจคุณภาพแผน',function(box){var Q=C.quality(D),bad=Q.filter(function(q){return !q.ok}).length;
      box.append(el('p',{style:'margin:0'},el('b',null,bad?'ควรแก้ '+bad+' จาก '+Q.length+' ข้อ':'ผ่านทั้ง '+Q.length+' ข้อ'),el('span',{class:'qp-hint'},'ตามแนว DCMA เฉพาะข้อที่แผนนี้มีข้อมูล เกณฑ์เป็นแนวทาง ไม่ใช่ข้อบังคับ')),
        el('div',{class:'qx-q'},Q.map(function(q){var L=QL[q.k],nm=(q.ids||[]).slice(0,4).map(function(id){var t=D.ts.filter(function(x){return x.id===id})[0];return t?D.S.R[id].out+' '+t.name:''}).join(' · ');
          return el('div',{class:'qx-qr','data-q':q.k,'data-ok':q.ok?'1':'0'},pill(q.ok?'ok':'late',q.ok?'ผ่าน':'ควรแก้'),el('div',null,el('b',null,L[0]+': '),q.min?q.val.toFixed(2)+' (ควร ≥ '+q.min+')':q.n+' จาก '+q.of+' ('+pc(q.pct)+' · ควรไม่เกิน '+q.max+'%)',
            !q.ok&&L[1]?el('span',{class:'qp-hint'},L[1]):null,!q.ok&&nm?el('span',{class:'qp-hint'},nm+(q.ids.length>4?' และอีก '+(q.ids.length-4):'')):null))})))})}

  /* ---------- A3 landscape: bar chart + S-Curve + months + instalments ---------- */
  function printSheet(D){var mode=P.planMode(),X=axis(D),M=boqModel(D,mode),L=milestones(D),open=P.qpState().boq||{},few=M.length+M.reduce(function(n,c){return n+c.floors.length},0)<=40,pj=(A.M.projects.filter(function(p){return p.id===A.M.project})[0]||{}).name||'',co=(A.M.company&&A.M.company.name)||'';
    var tb=el('tbody');function tr(cls,n,g){tb.appendChild(el('tr',{class:cls},el('td',null,n),cells(D,g).map(function(v,i){return el('td',{class:COLS[i+1][0]==='>'?'n':null},v)}),el('td',{class:'qx-t'},X.bar(g))))}
    M.forEach(function(c){tr('cat',c.name,c);if(open[c.key]==null?few:open[c.key])c.floors.forEach(function(f){tr('flr',f.name,f)})});
    var sv=P.scurve(D,mode),vo=P.voText(D,mode),sign=function(t){return el('div',null,'ลงชื่อ ....................................',el('br'),t)};
    var pg=el('div',{class:'qx-page'},el('header',null,el('div',null,el('h1',null,'แผนงานและความก้าวหน้า'),el('div',null,[pj,co].filter(Boolean).join(' · '))),el('div',{class:'r'},'ข้อมูลถึง '+fullD(D.td),el('br'),D.base?P.baseName(D.base,D.bases)+' อนุมัติ '+fullD(P.dIso(new Date(D.base.approved_at))):'ยังไม่ได้ล็อกแผนฐาน')),
      tiles(D,mode),el('table',{class:'qx qx-boq'},el('thead',null,el('tr',null,COLS.map(function(h){return el('th',{class:h[0]==='>'?'n':null},h.replace('>',''))}),el('th',{class:'qx-t'},X.head()))),tb),
      el('section',null,sv),vo?el('p',null,vo):null,el('section',null,el('h2',null,'รายเดือน (%)'),monthTable(D,mode)),L.length?el('section',null,el('h2',null,'หมุดหมายและงวดงาน'),msTable(D,L)):null,
      el('footer',null,sign('ผู้จัดทำ'),sign('ผู้จัดการโครงการ'),sign('ผู้ควบคุมงาน')));
    var css=el('style',null,'@page{size:A3 landscape;margin:10mm}'),ov=el('div',{id:'qa-plan-print',role:'dialog','aria-modal':'true','aria-label':'ตัวอย่างก่อนพิมพ์'});
    function close(){document.removeEventListener('keydown',key,true);css.remove();ov.remove()}function key(e){if(e.key==='Escape'){e.stopPropagation();close()}}
    ov.append(el('div',{class:'qx-pt'},btn('พิมพ์ / บันทึก PDF',function(){window.print()},'pri'),btn('ปิด',close),el('span',null,'กระดาษ A3 แนวนอน · ชั้นในตารางพิมพ์ตามที่กางไว้ในแผนหลัก')),pg);
    document.head.appendChild(css);document.addEventListener('keydown',key,true);document.body.appendChild(ov);ov.querySelector('button').focus()}

  return {TABS:{curve:curveTab,ms:msTab,week:weekTab},boqView:boqView,msAlert:msAlert,ready:ready,extForm:extForm,lookBar:lookBar,lookTasks:lookTasks,lookTo:lookTo,lookList:lookList,whySheet:whySheet,baselineSheet:baselineSheet,qualitySheet:qualitySheet,printSheet:printSheet,boqModel:boqModel};
};
