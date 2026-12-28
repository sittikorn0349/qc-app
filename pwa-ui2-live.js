/* The pages that stand on the newer server rules (migrations 043–048): notifications kept by the server (J18-2), the foreman's
   progress round (J5-4-F, J5-5-F, J5-5s), the floors somebody looks after (J19-3f), plan and project settings (J19-2, J19-5p),
   plan, quota and read-only (J19-5b, J20-5, J20-5u, J20-6), the terms (J13-4, J13-4b, J13-5), leaving (J19-1x) and how long
   things are kept (docs/RETENTION.md). On an older server none of them is offered. The shell hands it A; parts: A.u. */
window.QAui2live=function(A){
  'use strict';
  var el=A.el,U=A.u,P=U.pages,M=A.M,can=A.can,V=A.VIEWS,dot=U.dot,mu=U.mu;
  function v(){return A.ONLINE&&A.W&&A.W.schema?A.W.schema()||0:0}
  function call(f,a){return A.W.call(f,a||{})}
  function read(t,f){return A.W.read(t,f)}
  function adm(){return !!(M.me&&M.me.org_role==='admin')}
  function day(at){var d=new Date(at);return isNaN(+d)?A.today():d.toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'})}
  function plus(iso,n){var d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
  function dow(iso){return new Date(iso+'T12:00:00Z').getUTCDay()||7}
  function monday(){return plus(A.today(),1-dow(A.today()))}
  /* a day that may be in another year */
  function fy(d){return A.fmtDate(d)+(String(d).slice(0,4)===A.today().slice(0,4)?'':' '+(+String(d).slice(0,4)+543))}
  function http(u){return /^https:\/\//.test(u||'')?u:''}
  function say(e){A.flash(QCU.humanize?QCU.humanize(e):String(e&&e.message||e))}
  function wait(p,pr,fn){var w=mu('กำลังโหลด…');p.add(w);return pr.then(function(r){if(!p.pad.isConnected)return;w.remove();return fn(r)},function(e){if(p.pad.isConnected)w.textContent='โหลดไม่สำเร็จ · ตรวจสัญญาณแล้วเปิดใหม่อีกครั้ง';try{console.warn('[live]',e)}catch(x){}})}
  function done(o){A.mainEl.textContent='';var p=U.page(o);return p}

  /* ---------- J18-2: notifications ---------- */
  var N={at:0,n:null,l:null};
  function loadNoti(force){
    if(v()<43||!force&&Date.now()-N.at<45000)return Promise.resolve(N.l);N.at=Date.now();
    return read('notifications',function(q){return q.select('id,kind,title,body,project_id,item_id,created_at,read_at').order('created_at',{ascending:false}).limit(100)}).then(function(l){
      var n=(l||[]).filter(function(x){return !x.read_at}).length,ch=N.n!==n;N.l=l||[];N.n=n;if(ch)A.ui2.counts();return N.l},function(){return N.l})}
  function unread(){if(v()<43)return null;loadNoti();return N.n}
  function hrefOf(n){
    var k=n.kind,i=String(n.item_id||''),t=/^([^.]+)\.(.+)$/.exec(i);
    if(k==='request')return i?'#/tasks/req/'+i:'#/today';
    if(k==='progress_due')return '#/tasks/week';if(k==='overdue')return '#/tasks/late';if(k==='escalate')return '#/today';
    if(k==='plan_blocked'||k==='hold_released'||k==='hold_back')return '#/plan/week';
    if(k==='retention')return '#/me/retention';if(k==='delete_request')return '#/me/leavers';
    return t?'#/t/'+encodeURIComponent(t[1])+'/'+encodeURIComponent(t[2]):'#/today'}
  var KIND={critical:['red2','วิกฤต'],assign:['ora','ต้องแก้'],rejected:['ora','ต้องแก้'],fixed:['pur','รอตรวจซ้ำ'],request:['blu','คำขอ'],overdue:['red2','เลยกำหนด'],escalate:['red2','ต้องติดตาม'],progress_due:['blu','อัปเดตงาน'],plan_blocked:['ora','ติดปัญหา'],
    hold_released:['grn','ทำต่อได้'],hold_back:['red','ห้ามทำต่อ'],retention:['gry','ระยะเก็บข้อมูล'],delete_request:['gry','คำขอลบบัญชี']},oldNoti=V.noti;
  function pjName(id){var p=M.projects.filter(function(x){return x.id===id})[0];return p?p.name:''}
  V.noti=function(){
    if(v()<43)return oldNoti();
    var td=A.today(),p=U.page({title:'แจ้งเตือน',sub:'ล่าสุดอยู่บน',back:['วันนี้','#/today']}),t=A.tasks(),now=[];
    if(t.late.length)now.push(U.line('#/tasks/late','เลยกำหนด '+t.late.length+' จุด',['red2','เลยกำหนด'],t.late.slice(0,3).map(U.name).join(' · ')+(t.late.length>3?' …':'')));
    if(A.chatOn())A.chatRooms().concat(M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at})).forEach(function(c){var n=A.unreadOf(c.id);if(n)now.push(U.line('#/c/'+encodeURIComponent(c.id),(c.kind==='zone'?'ข้อความในงาน: ':'แชท: ')+c.name,['blu','ใหม่ '+n]))});
    if(now.length){p.add(el('h3',{class:'u2-h'},'ตอนนี้'));p.add.apply(null,now)}
    wait(p,loadNoti(true),function(l){
      var last='';if(!l){p.add(mu('โหลดรายการแจ้งเตือนไม่ได้ · ต้องมีอินเทอร์เน็ต'));return}
      l.forEach(function(n){var d=day(n.created_at),k=KIND[n.kind];if(d!==last){last=d;p.add(el('h3',{class:'u2-h'},(d===td?'วันนี้ · ':'')+A.fmtDate(d)))}
        var other=n.project_id&&n.project_id!==M.project&&pjName(n.project_id),h=hrefOf(n),r=U.line(other?function(){location.hash=h;A.switchTo(n.project_id)}:h,n.title,[n.read_at?null:['blu','ใหม่'],k].filter(Boolean),dot(A.fmtTime(n.created_at),other,String(n.body||'').split('\n').filter(Boolean).slice(0,3).join(' · ').slice(0,180)));
        r.setAttribute('data-noti',n.kind);p.add(r)});
      if(!l.length&&!now.length)p.add(mu('ไม่มีอะไรใหม่ · งานที่มอบให้คุณ ผลตรวจซ้ำ และคำขอตรวจจะขึ้นที่นี่'));
      p.add(U.set('ตั้งค่า',[U.item('#/me/set','ตั้งค่าการแจ้งเตือนและ LINE','รับงานทาง LINE แม้ปิดแอป')]));
      if(can('mem_manage')&&M.project)call('notify_health',{p:M.project}).then(function(h){if(!p.pad.isConnected||!h)return;
        p.add(U.set('LINE ของโครงการนี้ (เฉพาะ PM)',[U.rows([['ส่งเดือนนี้',h.month+' ข้อความ'],['รอส่ง',h.waiting+' ข้อความ'],['ส่งไม่ถึงใน 7 วัน',h.failed+' ข้อความ']]),
          h.no_line.length?mu('ยังไม่เชื่อม LINE '+h.no_line.length+' คน: '+h.no_line.map(function(x){return x.name}).join(', ')+' · คนเหล่านี้เห็นแจ้งเตือนเฉพาะตอนเปิดแอป'):mu('ทุกคนในโครงการเชื่อม LINE แล้ว')]))},function(){});
      if(N.n)call('read_notifications',{}).then(function(){N.n=0;(N.l||[]).forEach(function(x){x.read_at=x.read_at||new Date().toISOString()});A.ui2.counts()},function(){})});
  };

  /* ---------- the company's and the project's own settings, read once in a while ---------- */
  var S={at:0,p:null,co:null,pj:null,me:null};
  function settings(force){
    if(v()<44||!M.project)return Promise.resolve(S);if(!force&&S.p===M.project&&Date.now()-S.at<120000)return Promise.resolve(S);
    var p=M.project;return Promise.all([read('company',function(q){return q.select('name,progress_every,look_weeks,retention_years,join_open').limit(1)}),read('projects',function(q){return q.select('*').eq('id',p)}),
      v()>=45?read('project_members',function(q){return q.select('user_id,floors').eq('project_id',p)}):[]]).then(function(r){
        S={at:Date.now(),p:p,co:(r[0]||[])[0]||{},pj:(r[1]||[])[0]||{},me:(r[2]||[]).filter(function(x){return x.user_id===A.myId()})[0]||null,mem:r[2]||[]};return S})}
  function every(s){return (s.pj&&s.pj.progress_every)||(s.co&&s.co.progress_every)||'week'}
  var EV={day:'ทุกวัน','3day':'ทุก 3 วัน',week:'ทุกสัปดาห์ (ครบรอบวันศุกร์)',off:'ปิด (ใช้ผลตรวจอย่างเดียว)'};
  /* the round that is open now: since when an answer counts, and by which day it is wanted */
  function round(ev){var t=A.today();return ev==='off'?null:ev==='day'?{from:t,to:t}:ev==='3day'?{from:plus(t,-2),to:t}:{from:monday(),to:plus(monday(),4)}}

  /* ---------- J5-4-F: the work of these weeks, floor by floor ---------- */
  function jobs(D,s,weeks){
    var end=plus(monday(),weeks*7-1),td=A.today(),fl=s.me&&s.me.floors,rd=round(every(s));
    return A.leafTs(D.ts,D.S).map(function(t){
      var x=D.S.R[t.id],c=t.channel_id&&A.chById(t.channel_id),f,pc=+t.pct||0,told;if(!x||x.ms||t.channel_id&&(!c||c.id!==t.channel_id))return null;
      f=c?A.floorKeyOfCh(c):'w';if(fl&&fl.length&&f!=='w'&&fl.indexOf(+f)<0)return null;
      told=t.progress_at&&rd&&day(t.progress_at)>=rd.from;
      if(pc>=100&&!told||pc<100&&x.es>end)return null;
      return {t:t,c:c,f:f,cat:c?c.category||'':'',es:x.es,ef:x.ef,pc:pc,told:!!told,due:!!rd&&!told&&pc<100&&(!!t.astart||pc>0||x.es<=td)}}).filter(Boolean)}
  function groups(l){var by={};l.forEach(function(j){var k=j.f+'~'+(j.cat||'');(by[k]=by[k]||{k:k,f:j.f,cat:j.cat,l:[]}).l.push(j)});
    return Object.keys(by).map(function(k){return by[k]}).sort(function(a,b){return (a.f==='w'?1:0)-(b.f==='w'?1:0)||(+b.f||0)-(+a.f||0)||String(a.cat).localeCompare(b.cat,'th')})}
  function gName(g){return dot(g.cat?QCU.ZCAT.norm(g.cat):'งานในแผน',g.f==='w'?'':A.floorLabelOf(g.f))}
  function weekData(){return Promise.all([A.planData(),settings()]).then(function(r){return {D:r[0],s:r[1]}})}
  function mayTell(){return can('pl_progress')||can('pl_edit')}
  function openReq(t){return (window.__qcOnline.requests&&window.__qcOnline.requests()||[]).filter(function(q){return q.task_id===t.id&&(q.status==='requested'||q.status==='accepted')})[0]}
  function openIn(c){return c?A.itemsIn(c.id).filter(function(x){return x.st.open}):[]}
  P['tasks/week']=function(n){
    var p=U.page({title:'งานช่วงนี้',sub:pjName(M.project),back:['โครงการ','#/']});if(v()<44||!A.ONLINE){p.add(mu('ใช้ได้ในโหมดออนไลน์'));return}
    wait(p,weekData(),function(o){
      var ev=every(o.s),lw=+n>=1&&+n<=4?+n:(o.s.co.look_weeks||2),l=jobs(o.D,o.s,lw),due=l.filter(function(j){return j.due}),rd=round(ev),end=plus(monday(),lw*7-1),fl=o.s.me&&o.s.me.floors;
      p.head.querySelector('h2').textContent=lw===1?'งานสัปดาห์นี้':'งาน '+lw+' สัปดาห์นี้ ('+A.fmtDate(monday())+' – '+A.fmtDate(end)+')';
      if(rd)p.add(el('p',{class:due.length?'u2-warn':'u2-ok inf'},due.length?el('b',null,'ต้องอัปเดต '+due.length+' งาน · ครบ '+A.fmtDate(rd.to)):'อัปเดตรอบนี้ครบแล้ว',' · '+EV[ev]));
      p.add(U.choice('ช่วงเวลา',[1,2,3,4].map(function(k){return [String(k),k+' สัปดาห์']}),String(lw),function(k){A.go('#/tasks/week/'+k)}));
      if(fl&&fl.length)p.add(mu('แสดงเฉพาะชั้นที่คุณดูแล: '+fl.map(function(f){return A.floorLabelOf(String(f))}).join(', ')));
      groups(l).forEach(function(g){
        var ops=[],seen={};g.l.forEach(function(j){if(j.c&&!seen[j.c.id]){seen[j.c.id]=1;ops=ops.concat(openIn(j.c))}});
        var d=g.l.filter(function(j){return j.due}).length,late=ops.some(function(x){return x.st.late});
        p.add(el('section',{class:'u2-card','data-group':g.k},el('b',null,gName(g)),el('div',null,U.pill(late?['red2','เลยกำหนด']:ops.length?['ora','มีจุดค้าง '+ops.length]:null),d?U.pill(['blu','รออัปเดต '+d]):null),
          el('ul',{class:'u2-ul'},g.l.map(function(j){var h=j.pc<100&&A.heldBy(j.t),q=openReq(j.t);return el('li',null,j.t.name+' · '+Math.round(j.pc)+'%'+(j.pc?'':' · เริ่ม '+A.fmtDate(j.es)),h?el('span',{class:'u2-mu'},' · หยุดรอตรวจ '+h.label):q?el('span',{class:'u2-mu'},' · นัดตรวจ '+A.fmtDate(day(q.scheduled_at))+' '+A.fmtTime(q.scheduled_at)):null)})),
          el('div',{class:'u2-2b'},mayTell()?U.link('อัปเดตงาน','#/tasks/update/'+encodeURIComponent(g.k)+'/'+lw,d?'pri':''):null,can('req_create')?U.link('ขอตรวจ','#/tasks/ask'):null)))});
      if(!l.length)p.add(mu('ไม่มีงานในแผนช่วงนี้'+(fl&&fl.length?' ของชั้นที่คุณดูแล':'')));
    })};

  /* ---------- J5-5-F, J5-5s: tap how far each task is ---------- */
  var STEP=[[25,'25%'],[50,'50%'],[75,'75%'],[100,'100%'],['done','เสร็จ']];
  P['tasks/update']=function(key,n){
    var p=U.page({title:'อัปเดตงาน',sub:(M.me||{}).name||'',back:['งานช่วงนี้','#/tasks/week'+(n?'/'+n:'')],edit:true});if(v()<44||!mayTell()){p.add(mu('ต้องมีสิทธิ์อัปเดตความคืบหน้า'));return}
    wait(p,weekData(),function(o){
      var g=groups(jobs(o.D,o.s,+n||o.s.co.look_weeks||2)).filter(function(x){return x.k===key})[0],rd=round(every(o.s)),set={};
      if(!g){p.add(mu('ไม่มีงานในกลุ่มนี้แล้ว'));p.foot(U.link('กลับ','#/tasks/week','pri'));return}
      p.head.querySelector('h2').textContent='อัปเดตงาน: '+gName(g);
      p.add(el('p',{class:'u2-ok inf'},dot('ค่าเดิมเลือกไว้ให้แล้ว',rd&&'ครบ '+A.fmtDate(rd.to)),el('br'),'100% = ทำครบแล้วแต่ยังไม่ขอตรวจ · เสร็จ = พร้อมให้ผู้ตรวจตรวจ'));
      g.l.forEach(function(j){
        var t=j.t,h=A.heldBy(t),q=openReq(t),s=set[t.id]={j:j,to:null,why:null},near=[0,25,50,75,100].filter(function(k){return k<=j.pc+12.4}).pop(),note=el('div'),why=el('input',{type:'text',maxlength:'300',placeholder:'เช่น รอเหล็ก DB16','aria-label':'ติดปัญหาอะไร'}),wf=U.field('ติดปัญหาอะไร · ผู้ตรวจและ PM เห็นหลังกดบันทึก',why);wf.hidden=true;
        function show(){note.textContent='';if(s.to==='done')note.append(U.pill(['ora','รอตรวจ']),' งานยังไม่ปิดจนผู้ตรวจให้ผ่าน ',q?U.link('ดูนัดตรวจ','#/tasks/req/'+q.id):can('req_create')?U.link('ขอตรวจ','#/tasks/ask/'+encodeURIComponent(t.id)):'')}
        why.addEventListener('input',function(){s.why=why.value});
        p.add(el('section',{class:'u2-card','data-task':t.id},el('b',null,t.name),mu(dot('ตอนนี้ '+Math.round(j.pc)+'%','ตามแผน '+A.fmtDate(j.es)+' – '+A.fmtDate(j.ef))),
          h?el('div',null,U.pill(['red','หยุดรอตรวจ']),mu('ต้องตรวจผ่านก่อนเริ่มงานนี้: '+h.label)):U.choice('ความคืบหน้า '+t.name,STEP,j.pc?near:null,function(k){s.to=k;show()}),note,
          U.sw('ติดปัญหา',null,false,function(on){wf.hidden=!on;s.why=on?why.value:null;if(on)why.focus()}),wf))});
      var sv=U.btn('บันทึก '+g.l.length+' งาน','pri',function(){
        var l=Object.keys(set).map(function(k){return set[k]}),no=l.filter(function(s){return s.why!==null&&!s.why.trim()})[0];if(no){A.flash('บอกว่า “'+no.j.t.name+'” ติดปัญหาอะไร');return}
        var out=[];
        U.busy(sv,l.reduce(function(c,s){return c.then(function(){var h=A.heldBy(s.j.t);if(h&&s.why===null)return;   /* nothing to say about work that may not start */
          return call('site_progress',{t:s.j.t.id,progress:s.to==='done'?100:s.to===null?s.j.pc:s.to,st:s.why!==null?'blocked':s.to==='done'?'done':'',why:s.why||''}).then(function(r){out.push([s,r])})})},Promise.resolve())).then(function(){sent(g,out)},function(){if(out.length)A.flash('บันทึกแล้ว '+out.length+' งาน · ที่เหลือลองอีกครั้ง')})});
      p.foot(U.link('ยกเลิก','#/tasks/week'+(n?'/'+n:'')),sv)})};
  function sent(g,out){
    var p=done({title:'ส่งแล้ว: อัปเดต '+out.length+' งาน',sub:dot(gName(g),(M.me||{}).name),back:['วันนี้','#/today']});
    p.add(U.rows([['เวลาส่ง',A.fmtDate(A.today())+' '+A.fmtTime(new Date().toISOString())]].concat(out.map(function(x){var s=x[0];return [s.j.t.name,x[1]==='held'?'ยังไม่บันทึก: หยุดรอตรวจ':dot(s.to==='done'?'เสร็จ · รอตรวจ':Math.round(s.to===null?s.j.pc:s.to)+'%',s.why&&'ติดปัญหา: '+s.why)]}))),
      mu('งานยังไม่ปิดจนผู้ตรวจให้ผ่าน · PM ยืนยัน % ก่อนออกรายงานงวด'));
    p.foot(U.link('ดูงานช่วงนี้','#/tasks/week'),U.link('กลับหน้าวันนี้','#/today','pri'))}
  /* the card on “วันนี้” of the person on site, and what the me page says */
  function roundCard(box){
    if(v()<44||!mayTell()||!M.project)return;weekData().then(function(o){if(!box.isConnected)return;var rd=round(every(o.s));if(!rd)return;var n=jobs(o.D,o.s,1).filter(function(j){return j.due}).length;
      if(n)box.appendChild(U.line('#/tasks/week/1','ถึงรอบอัปเดตงาน '+n+' งาน',['blu','อัปเดตงาน'],dot('ครบ '+A.fmtDate(rd.to),'แตะเลือก % ไม่ต้องพิมพ์')))},function(){})}
  function meCard(p){
    if(v()<44||!mayTell()||can('mem_manage')||!M.project)return;var box=el('div');p.add(box);
    weekData().then(function(o){if(!box.isConnected)return;var ev=every(o.s),rd=round(ev),fl=o.s.me&&o.s.me.floors;
      box.appendChild(U.set('การอัปเดตงาน',[U.rows([['ชั้นที่ดูแล',fl&&fl.length?fl.map(function(f){return A.floorLabelOf(String(f))}).join(', '):'ทุกชั้น'],['ความถี่',EV[ev]],rd&&['รอบนี้',dot('ครบ '+A.fmtDate(rd.to),'รออัปเดต '+jobs(o.D,o.s,1).filter(function(j){return j.due}).length+' งาน')]].filter(Boolean)),
        U.item('#/tasks/week','อัปเดตงานรอบนี้','แตะเลือก % ไม่ต้องพิมพ์')]))},function(){})}

  /* ---------- J19-3f: the floors a foreman looks after ---------- */
  P['me/floors']=function(uid){
    var p=U.page({title:'ชั้นที่ดูแล: '+A.W.nameOf(uid),sub:pjName(M.project),back:['คนและสิทธิ์','#/members'],edit:true});if(v()<45||!can('mem_manage')){p.add(mu('ต้องมีสิทธิ์จัดการคน'));return}
    wait(p,settings(true),function(s){
      var m=s.mem.filter(function(x){return x.user_id===uid})[0],on={},ks=M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at}).map(function(c){return A.floorKeyOfCh(c)}).filter(function(k,i,a){return k!=='w'&&a.indexOf(k)===i}).sort(function(a,b){return +a-+b});
      if(!m){p.add(mu('คนนี้ไม่ได้อยู่ในโครงการแล้ว'));return}(m.floors||[]).forEach(function(f){on[f]=1});
      p.add(el('b',null,'เลือกชั้นที่ดูแล (เลือกได้หลายชั้น)'));if(!ks.length)p.add(mu('โครงการนี้ยังไม่มีงานย่อยที่แยกตามชั้น'));
      ks.forEach(function(k){var i=el('input',{type:'checkbox',checked:on[k]?true:null,'data-f':k});i.addEventListener('change',function(){if(i.checked)on[k]=1;else delete on[k]});p.add(el('label',{class:'u2-ck'},i,A.floorLabelOf(k)))});
      p.add(mu('หน้า “งานช่วงนี้” และรอบอัปเดตงานแสดงเฉพาะชั้นที่เลือก · ไม่เลือกเลย = ทุกชั้น'));
      var b=U.btn('บันทึกชั้นที่ดูแล','pri',function(){U.busy(b,call('set_member_floors',{p:M.project,u:uid,f:Object.keys(on).map(Number)})).then(function(){S.at=0;p.pad.textContent='';A.flash('บันทึกแล้ว');A.go('#/members')},function(){})});
      p.foot(U.link('ยกเลิก','#/members'),b)})};

  /* ---------- J19-5p: how often the plan is updated, how far the list looks, holidays ---------- */
  P['me/planset']=function(){
    var p=U.page({title:'การอัปเดตแผนงาน',sub:(M.company||{}).name||'',back:['ตั้งค่าบริษัท','#/company'],edit:true});if(v()<44||!adm()){p.add(mu('ตั้งได้เฉพาะผู้ดูแลบริษัท'));return}
    wait(p,Promise.all([read('company',function(q){return q.select('progress_every,look_weeks').limit(1)}),read('public_holidays',function(q){return q.select('day,name,off').order('day')})]),function(r){
      var c=(r[0]||[])[0]||{},ev=c.progress_every||'week',lw=c.look_weeks||2,hol=(r[1]||[]).filter(function(h){return h.day>=A.today()}),hb=el('div');
      p.add(mu('ใช้กับทุกโครงการของบริษัท · แต่ละโครงการตั้งต่างไปได้'),U.set('โฟร์แมนอัปเดตความคืบหน้า',[U.choice('ความถี่',[['day','ทุกวัน'],['3day','ทุก 3 วัน'],['week','ทุกสัปดาห์'],['off','ปิด']],ev,function(k){ev=k}),mu('เตือน 16:00 ของวันครบรอบ · รายสัปดาห์ครบทุกวันศุกร์ · ปิด = ใช้ผลตรวจอย่างเดียว')]),
        U.set('ช่วงงานที่แสดง',[U.choice('ช่วงงาน',[1,2,3,4].map(function(k){return [k,k+' สัปดาห์']}),lw,function(k){lw=k})]),mu('ผลตรวจอัปเดตแผนให้อัตโนมัติทุกครั้ง ไม่ขึ้นกับค่านี้'),U.set('วันหยุดที่เพิ่มเอง',[mu('ปีที่แอปยังไม่มีประกาศวันหยุด หรือวันหยุดพิเศษ · มีผลกับแผนทุกโครงการ'),hb]));
      function draw(){hb.textContent='';hol.forEach(function(h){hb.appendChild(el('div',{class:'u2-it'},el('span',null,el('b',null,fy(h.day)),el('span',{class:'u2-mu'},h.off===false?'ไม่หยุด':h.name)),U.btn('เอาออก','',function(){A.W.write('public_holidays',function(q){return q.delete().eq('day',h.day)}).then(function(){hol.splice(hol.indexOf(h),1);draw()},say)})))});
        var d=el('input',{type:'date','aria-label':'วันหยุด',min:A.today()}),n=el('input',{type:'text','aria-label':'ชื่อวันหยุด',placeholder:'เช่น วันหยุดพิเศษ',maxlength:'60'});
        hb.append(el('div',{class:'u2-2'},U.field('วันที่',d),U.field('ชื่อ',n)),U.btn('+ เพิ่มวันหยุด','dash',function(){if(!d.value){A.flash('เลือกวันที่ก่อน');return}var h={day:d.value,name:n.value.trim()||'วันหยุด',off:true};
          A.W.write('public_holidays',function(q){return q.upsert(h,{onConflict:'day'})}).then(function(){hol=hol.filter(function(x){return x.day!==h.day}).concat([h]).sort(function(a,b){return a.day<b.day?-1:1});draw()},say)}))}
      draw();
      var b=U.btn('บันทึก','pri',function(){U.busy(b,A.W.updateCompany({progress_every:ev,look_weeks:lw})).then(function(){S.at=0;p.pad.textContent='';A.flash('บันทึกแล้ว');A.go('#/company')},function(){})});p.foot(b)})};

  /* ---------- J19-2: the project (drawn inside #/me/project) ---------- */
  function projectSettings(p){
    if(v()<44)return false;var pm=can('mem_manage'),box=el('div',{class:'u2-list'});p.add(box);
    settings(true).then(function(s){if(!box.isConnected)return;var j=s.pj,ch={},nm=el('input',{type:'text',value:j.name||'',maxlength:'120',disabled:pm?null:true}),dd=el('input',{type:'number',min:'0',max:'60',value:String(j.due_days==null?3:j.due_days),disabled:pm?null:true}),ho=el('input',{type:'date',value:j.handover_date||'',disabled:pm?null:true}),at=pm?null:{disabled:true};
      box.append(U.set('โครงการ',[U.field('ชื่อโครงการ',nm),U.field('วันครบกำหนดเริ่มต้นของจุดที่ต้องแก้ (วัน)',dd),U.field('วันส่งมอบงาน',ho),mu('วันที่เจ้าของงานลงนามรับมอบทั้งโครงการ · เก็บข้อมูลต่ออีก '+((s.co||{}).retention_years||10)+' ปีหลังวันนี้')]),
        U.set('กติกา',[U.rows([['งานหยุดรอตรวจ ต้องผ่านก่อนจึงทำต่อได้','เปิดเสมอ']]),U.sw('ต้องมีรูปหลังแก้ก่อนตรวจซ้ำ',null,j.photo_after,function(x){ch.photo_after=x},at),U.sw('อัปเดตแผนจากผลตรวจอัตโนมัติ','ตรวจผ่านแล้วงานในแผนเสร็จเอง',j.plan_auto!==false,function(x){ch.plan_auto=x},at)]),
        U.set('ความถี่อัปเดตของโฟร์แมน',[pm?U.choice('ความถี่ของโครงการนี้',[['','ตามบริษัท'],['day','ทุกวัน'],['3day','ทุก 3 วัน'],['week','ทุกสัปดาห์'],['off','ปิด']],j.progress_every||'',function(k){ch.progress_every=k||null}):null,mu('บริษัทตั้งไว้: '+EV[(s.co||{}).progress_every||'week'])].filter(Boolean)));
      if(!pm)return;
      var b=U.btn('บันทึก','pri',function(){var n=nm.value.trim(),k=Math.round(+dd.value);if(!n){A.flash('ใส่ชื่อโครงการก่อน');nm.focus();return}if(!(k>=0&&k<=60)){A.flash('วันครบกำหนดเริ่มต้นต้องอยู่ระหว่าง 0–60 วัน');dd.focus();return}
        if(n!==j.name)ch.name=n;if(k!==j.due_days)ch.due_days=k;if((ho.value||null)!==(j.handover_date||null))ch.handover_date=ho.value||null;if(!Object.keys(ch).length){A.flash('ไม่มีอะไรเปลี่ยน');return}
        U.busy(b,A.W.setProject(ch)).then(function(){S.at=0;p.pad.textContent='';A.flash('บันทึกแล้ว');if(ch.name)window.__qcOnline.sync();A.go('#/me')},function(){})});p.foot(b)},function(){box.textContent='โหลดการตั้งค่าไม่ได้ · ต้องมีอินเทอร์เน็ต'});
    return true}

  /* ---------- J19-5b, J20-5, J20-5u, J20-6: the company's plan ---------- */
  var B={at:0,s:null},PLAN={trial:'ทดลองใช้',team:'รายโครงการ',org:'แผนบริษัท',free:'เริ่มต้น'};
  function plan(force){if(v()<46)return Promise.resolve(null);if(!force&&Date.now()-B.at<300000)return Promise.resolve(B.s);
    return call('plan_state').then(function(s){var ch=JSON.stringify(s)!==JSON.stringify(B.s);B={at:Date.now(),s:s};if(ch&&s&&(s.readonly||s.grace)&&/^#\/(today)?$/.test(location.hash))A.render();return s})}
  function money(n){return Number(n).toLocaleString('th-TH')+' บาท/เดือน'}
  function sales(s,t){var u=http(s&&s.sales);return u?el('a',{class:'u2-b',href:u,target:'_blank',rel:'noopener'},t||'ติดต่อผู้ขาย (LINE)'):mu('ติดต่อผู้ขายแอปของคุณโดยตรง')}
  function ask(want,sure){return U.btn(sure,'pri',function(e){U.busy(e.currentTarget,call('request_plan',{p_want:want,p_note:''})).then(function(){B.at=0;plan(true).then(function(s){
      var p=done({title:'ส่งคำขอแล้ว',sub:s&&s.name||'',back:['ฉัน','#/me']});p.add(el('p',{class:'u2-ok'},'บันทึกคำขอถึงผู้ขายแล้ว '+A.fmtDate(A.today())+' '+A.fmtTime(new Date().toISOString())),U.set('คำขอของคุณ',[U.rows([['ขอ',WANT[want]],s&&s.quota!=null&&['ตอนนี้',PLAN[s.plan]+' · ใช้ '+s.used+' จาก '+s.quota+' โครงการ']].filter(Boolean))]),mu('ระหว่างรอ โครงการเดิมใช้งานได้ตามปกติ · ถ้ารีบ ส่งข้อความหาผู้ขายได้เลย'),sales(s));p.foot(U.link('กลับหน้าวันนี้','#/today','pri'))})},function(){})})}
  var WANT={renew:'ต่ออายุ',more:'เพิ่มโครงการ 1 โครงการ',org:'เปลี่ยนเป็นแผนบริษัท',quote:'ใบเสนอราคา'},oldBill=V.billing;
  V.billing=function(){
    if(v()<46)return oldBill();var p=U.page({title:'แผนและการชำระ',sub:(M.company||{}).name||'',back:['ตั้งค่าบริษัท','#/company']});
    wait(p,plan(true),function(s){if(!s)return;var a=s.admin;
      if(s.readonly)p.add(el('p',{class:'u2-warn stop'},el('b',null,'อ่านอย่างเดียว'),' · แผนหมดอายุ '+(s.until?fy(s.until):'')));else if(s.grace)p.add(el('p',{class:'u2-warn'},'เลยวันชำระแล้ว · ใช้ได้ต่ออีก 7 วันหลังวันหมดอายุ'));
      p.add(U.set('แผน',[U.rows([['แผน',PLAN[s.plan]||s.plan],s.used!=null&&['ใช้อยู่',s.used+(s.quota!=null?' จาก '+s.quota:'')+' โครงการ'],a&&s.price!=null&&['ราคา',money(s.price)],s.until&&['ใช้ได้ถึง',fy(s.until)],a&&s.asked&&['คำขอที่ส่งไว้',WANT[s.asked.want]+' · '+A.fmtDate(day(s.asked.at))]].filter(Boolean)),http(s.invoice)?el('a',{class:'u2-b',href:s.invoice,target:'_blank',rel:'noopener'},'ดาวน์โหลดใบแจ้งหนี้ล่าสุด'):null].filter(Boolean)));
      if(a&&s.projects)p.add(U.set('โครงการในแผน',[U.rows(s.projects.map(function(x){return [x.name,(x.closed?'ปิดแล้ว (ไม่นับโควตา)':'ใช้งาน')+' · '+x.people+' คน']}))]));
      p.add(el('p',{class:'u2-ok inf'},'ถ้าแผนหมดอายุ ข้อมูลไม่หาย: โครงการเป็นอ่านอย่างเดียว ดูและส่งออกได้เสมอ'));
      if(a||can('mem_manage')){p.add(sales(s));p.foot(ask('quote','ขอใบเสนอราคา / อัปเกรด'),s.readonly||s.grace||s.plan==='trial'?ask('renew','ขอต่ออายุ'):null)}})};
  P['me/quota']=function(){
    var p=U.page({title:'โควตาเต็ม',sub:'ตั้งโครงการใหม่ยังไม่ได้',back:['ฉัน','#/me']});
    wait(p,plan(true),function(s){if(!s)return;p.add(U.set(null,[U.rows([['บริษัท',s.name],['แผน',PLAN[s.plan]||s.plan],['ใช้อยู่',s.used+' จาก '+s.quota+' โครงการ']])]),mu('เพิ่มโครงการในแผน · หรือปิดโครงการที่เสร็จแล้วเพื่อคืนโควตา · หรือเปลี่ยนเป็นแผนบริษัท'),sales(s));p.foot(ask('org','ขอเปลี่ยนเป็นแผนบริษัท'),ask('more','ขอเพิ่ม 1 โครงการ'))})};
  var oldNew=V.newproject;
  V.newproject=function(){if(B.s&&B.s.quota!=null&&B.s.used>=B.s.quota&&!B.s.readonly){P['me/quota']();return}if(B.s&&B.s.readonly){P['me/readonly']();return}plan(true).then(function(s){if(s&&(s.readonly||s.quota!=null&&s.used>=s.quota)&&A.route.name==='newproject')A.render()},function(){});return oldNew.apply(null,arguments)};
  P['me/readonly']=function(){
    var pj=S.p===M.project&&S.pj&&S.pj.archived_at,p=U.page({title:'อ่านอย่างเดียว',sub:pjName(M.project),back:['โครงการ','#/']});
    wait(p,plan(true),function(s){
      p.add(el('p',{class:'u2-warn'},s&&s.readonly?'แผนของบริษัทหมดอายุ'+(s.until?' '+fy(s.until):'')+' · ทุกโครงการเป็นอ่านอย่างเดียว':'โครงการนี้ปิดแล้ว'),mu('ดูรายงาน แฟ้มหลักฐาน และแบบได้ตามปกติ · บันทึกใหม่ไม่ได้จนกว่าจะ'+(pj&&!(s&&s.readonly)?'เปิดโครงการอีกครั้ง':'ต่ออายุ')),
        U.set(null,[U.item('#/reports','คลังรายงาน','ดูและบันทึก PDF ได้'),can('mem_manage')?U.item('#/me/export','ส่งออกข้อมูลทั้งโครงการ','ทำได้เสมอ'):null].filter(Boolean)));
      if(s&&s.readonly){p.add(sales(s));if(adm()||can('mem_manage'))p.foot(ask('renew','ขอต่ออายุ / ใบแจ้งหนี้'))}})};
  /* one line on top of “วันนี้” and of the project, while nothing can be written */
  function warnLine(){var s=B.s;if(v()>=46)plan().catch(function(){});if(!s)return null;
    return s.readonly?U.line('#/me/readonly','อ่านอย่างเดียว · แผนหมดอายุแล้ว',['red2','อ่านอย่างเดียว'],'ดูและส่งออกได้ · บันทึกใหม่ไม่ได้'):s.grace&&(adm()||can('mem_manage'))?U.line('#/billing','ถึงกำหนดชำระแล้ว',['ora','ใกล้หมดอายุ'],'หลังวันหมดอายุ 7 วัน โครงการจะเป็นอ่านอย่างเดียว'):null}

  /* ---------- J13-4, J13-4b, J13-5: the terms and the privacy policy ----------
     A new version of either text = a new number here; everybody is asked once more. */
  var DOC={terms:'2',privacy:'2'},TEXT={
    terms:['ข้อตกลงการใช้งาน',[['บริการ','แอปบันทึกการตรวจคุณภาพงานก่อสร้าง นัดตรวจ แจ้งรายการแก้ ตรวจซ้ำ และออกรายงาน'],['บัญชี','เข้าสู่ระบบด้วยบัญชี Google · ผู้ใช้รับผิดชอบการกระทำในบัญชีของตัวเอง'],
      ['ความรับผิดชอบทางวิชาชีพ','แอปเป็นเครื่องมือบันทึก ไม่แทนดุลยพินิจของวิศวกร ผลตรวจและการลงนามเป็นความรับผิดชอบของผู้ลงนาม'],['ข้อมูลของลูกค้า','บริษัทเป็นเจ้าของข้อมูลโครงการ ส่งออกได้ตลอด แม้เลิกใช้'],
      ['ราคาและการชำระ','ตามที่ตกลงกับผู้ขาย · ไม่ชำระ ข้อมูลไม่หาย โครงการเป็นอ่านอย่างเดียว'],['เปลี่ยนข้อตกลง','ถ้าลดสิทธิของผู้ใช้ แจ้งในแอปล่วงหน้า 30 วันก่อนมีผล · ทุกครั้งขอให้ยอมรับใหม่'],
      ['ระยะเก็บข้อมูล','เก็บรายงานที่ลงนามแล้วและแฟ้มหลักฐาน 10 ปีหลังวันส่งมอบงาน (ค่าเริ่มต้น บริษัทปรับได้) ช่วงนี้ลบรายงานที่ลงนามแล้วไม่ได้ · ครบแล้วไม่ลบเอง ผู้ดูแลบริษัทต้องยืนยันก่อน'],
      ['รหัสยืนยันเอกสาร','รายงานที่ลงนามและแฟ้มหลักฐานมีรหัสและ QR · หน้าตรวจบอกว่ารหัสมีอยู่ในระบบและเป็นฉบับล่าสุดหรือไม่ แสดงเฉพาะชื่อโครงการ งาน วันเวลาตรวจและลงนาม ผู้ลงนามและเลขใบอนุญาต · ไม่ได้ตรวจว่าไฟล์ในมือถูกแก้หรือไม่']]],
    privacy:['นโยบายความเป็นส่วนตัว',[['ข้อมูลที่เก็บ','ชื่อ อีเมล และบัญชี Google ของผู้ใช้ · บัญชี LINE ถ้าคุณเชื่อมไว้ · ใบอนุญาตประกอบวิชาชีพ · ลายเซ็นที่เซ็นบนจอ · รูปและผลตรวจของโครงการ พร้อมเวลา'],
      ['ใช้ทำอะไร','ระบุตัวผู้ลงนาม ออกรายงาน ส่งแจ้งเตือน และตรวจว่ารหัสเอกสารมีอยู่ในระบบ · ไม่ขายหรือส่งข้อมูลให้โฆษณา'],['ใครเห็น','เฉพาะคนที่ PM เชิญเข้าโครงการ · ผู้รับเหมาและเจ้าของงานเห็นเฉพาะเอกสารที่ส่งให้'],
      ['เก็บนานเท่าไรและที่ไหน','10 ปีหลังวันส่งมอบงาน (ค่าเริ่มต้น บริษัทปรับได้) · ข้อมูลเก็บที่ศูนย์ข้อมูลประเทศญี่ปุ่นของผู้ให้บริการฐานข้อมูลบนคลาวด์ จึงเป็นการส่งข้อมูลไปต่างประเทศ · ถ้ามีคดีหรือข้อพิพาท บริษัทพักการลบไว้ได้'],
      ['สิทธิของคุณ','ขอดู ขอแก้ ขอสำเนา หรือขอลบข้อมูลส่วนตัวได้ที่ ฉัน › ตั้งค่าของฉัน › ขอลบบัญชีและข้อมูลส่วนตัว · ตอบภายใน 30 วัน'],['ติดต่อ','ผู้ดูแลบริษัทของคุณ ซึ่งเป็นผู้ควบคุมข้อมูลของโครงการ']]]};
  function docNode(k){var d=TEXT[k];return el('section',{class:'u2-set','data-doc':k},el('h3',null,d[0]+' · ฉบับที่ '+DOC[k]),el('ol',{class:'u2-ol'},d[1].map(function(x){return el('li',null,el('b',null,x[0]),' ',x[1])})))}
  function okKey(){return 'qc-consent:'+A.myId()}
  function consented(){return A.lsJ(okKey(),'')===DOC.terms+'/'+DOC.privacy}
  function mine(){return read('policy_consents',function(q){return q.select('doc,version,accepted_at').eq('user_id',A.myId())})}
  var gate=null,asked=false;
  function consent(){
    if(gate||asked||v()<48||consented()||!A.myId())return;asked=true;
    mine().then(function(l){function has(k){return (l||[]).some(function(x){return x.doc===k&&x.version===DOC[k]})}
      if(has('terms')&&has('privacy')){A.lsSJ(okKey(),DOC.terms+'/'+DOC.privacy);return}
      var again=!!(l||[]).length,a={},ok=U.btn(again?'ยอมรับทั้ง 2 ข้อและไปต่อ':'ยอมรับและเริ่มใช้งาน','pri',function(){U.busy(ok,call('accept_policies',{p_privacy:DOC.privacy,p_terms:DOC.terms})).then(function(){A.lsSJ(okKey(),DOC.terms+'/'+DOC.privacy);gate.remove();gate=null},function(){})});ok.disabled=true;
      function tick(k){var i=el('input',{type:'checkbox','data-ok':k});i.addEventListener('change',function(){a[k]=i.checked;ok.disabled=!(a.terms&&a.privacy)});var full=el('details',{class:'u2-more'},el('summary',null,'อ่าน'+TEXT[k][0]+'ฉบับเต็ม'),docNode(k));return el('div',{class:'u2-card'},el('label',{class:'u2-ck'},i,'ยอมรับ'+TEXT[k][0]+' ฉบับที่ '+DOC[k]),full)}
      gate=el('div',{class:'u2-gate',role:'dialog','aria-modal':'true','aria-label':'ยอมรับข้อตกลง'},el('div',{class:'u2-pg'},el('h2',null,again?'ข้อตกลงฉบับใหม่':'ก่อนเริ่มใช้งาน'),mu(dot((M.me||{}).name,again?'ถามครั้งเดียวต่อฉบับ':'โปรดอ่านและยอมรับ')),tick('terms'),tick('privacy'),mu('แอปบันทึกวันเวลาที่คุณกดยอมรับ ดูย้อนหลังได้ที่ ฉัน › ข้อตกลงที่ยอมรับ'),ok,
        U.btn('ออกจากระบบ','',function(){window.__qcOnline.signOut()})));
      A.root.appendChild(gate)},function(){asked=false})}
  P['me/terms']=function(){
    var p=U.page({title:'ข้อตกลงและนโยบาย',sub:'ฉบับที่ใช้อยู่',back:['ฉัน','#/me']}),b=el('div');p.add(b,docNode('terms'),docNode('privacy'));
    if(v()>=48)mine().then(function(l){if(b.isConnected)b.appendChild(U.set('ข้อตกลงที่ยอมรับ',[(l||[]).length?U.rows(l.sort(function(x,y){return x.accepted_at<y.accepted_at?1:-1}).map(function(x){return [TEXT[x.doc][0]+' ฉบับที่ '+x.version,'ยอมรับ '+A.fmtDate(day(x.accepted_at))+' '+A.fmtTime(x.accepted_at)+' · เวลาระบบ']})):mu('ยังไม่มีบันทึก')]))},function(){})};

  /* ---------- J19-1x, J19-1xs: asking to be deleted; the admin's side of it ---------- */
  P['me/leave']=function(){
    var p=U.page({title:'ขอลบบัญชีและข้อมูลส่วนตัว',sub:'ไม่ลบทันที · ผู้ดูแลยืนยันก่อน',back:['ตั้งค่าของฉัน','#/me/set'],edit:true});if(v()<47){p.add(mu('ใช้ได้ในโหมดออนไลน์'));return}
    wait(p,read('deletion_requests',function(q){return q.select('state,created_at,reason').eq('user_id',A.myId()).order('created_at',{ascending:false}).limit(1)}),function(l){
      var r=(l||[])[0];
      if(r&&r.state==='open'){p.head.querySelector('h2').textContent='ส่งคำขอลบแล้ว';p.add(U.rows([['ส่งเมื่อ',A.fmtDate(day(r.created_at))+' '+A.fmtTime(r.created_at)],['ถึง','ผู้ดูแลบริษัท'],['ขั้นต่อไป','ผู้ดูแลติดต่อกลับภายใน 3 วันทำการ · ดำเนินการภายใน 30 วัน'],['ระหว่างนี้','ใช้งานได้ตามปกติ']]));
        var u=U.btn('ยกเลิกคำขอ','',function(){U.busy(u,call('request_deletion',{why:'',back:true})).then(function(){A.flash('ยกเลิกคำขอแล้ว');A.render()},function(){})});p.foot(u,U.link('กลับตั้งค่าของฉัน','#/me/set','pri'));return}
      var why=el('textarea',{rows:'2',maxlength:'900'});
      p.add(U.rows([['บัญชี',(M.me||{}).name||''],['ส่งคำขอถึง','ผู้ดูแลบริษัท'],['ลบอะไร','ชื่อ อีเมล บัญชี LINE และการเข้าสู่ระบบ'],['เก็บไว้อะไร','รายงานที่ลงนามแล้วเป็นหลักฐานของโครงการ จึงยังอยู่พร้อมชื่อและเลขใบอนุญาตของผู้ลงนาม']]),U.field('เหตุผล (ไม่บังคับ)',why));
      var b=U.btn('ส่งคำขอลบ','red',function(){U.busy(b,call('request_deletion',{why:why.value.trim()})).then(function(){A.mainEl.textContent='';A.render()},function(){})});p.foot(b)})};
  var CANT={self:'ลบบัญชีของตัวเองไม่ได้ ให้ผู้ดูแลคนอื่นทำ',gone:'ไม่พบบัญชีนี้แล้ว',admin:'คนนี้เป็นผู้ดูแลบริษัท ต้องเอาสิทธิ์ผู้ดูแลออกก่อน',last_pm:'คนนี้เป็น PM คนเดียวของบางโครงการ ตั้ง PM คนใหม่ก่อน'};
  P['me/leavers']=function(){
    var p=U.page({title:'คำขอลบบัญชี',sub:'ทำให้เสร็จภายใน 30 วัน',back:['ตั้งค่าบริษัท','#/company']});if(v()<47||!adm()){p.add(mu('ดูได้เฉพาะผู้ดูแลบริษัท'));return}
    wait(p,Promise.all([read('deletion_requests',function(q){return q.select('user_id,state,created_at,reason,done_at').order('created_at',{ascending:false}).limit(100)}),A.W.people()]),function(r){
      var by={};(r[1]||[]).forEach(function(x){by[x.id]=x.name||x.email});if(!(r[0]||[]).length)p.add(mu('ไม่มีคำขอ'));
      (r[0]||[]).forEach(function(q){var c=U.card(el('b',null,by[q.user_id]||'ผู้ใช้'),mu(dot('ส่ง '+A.fmtDate(day(q.created_at)),q.state==='open'?'ครบ 30 วัน '+A.fmtDate(plus(day(q.created_at),30)):q.state==='done'?'ลบแล้ว '+A.fmtDate(day(q.done_at)):'ถอนคำขอแล้ว',q.reason)));
        if(q.state==='open'){var b=U.btn('ลบบัญชีและข้อมูลส่วนตัว','red',function(){QCU.ask({title:'ลบบัญชีของ '+(by[q.user_id]||'คนนี้')+' ใช่ไหม',text:'คนนี้จะเข้าแอปไม่ได้อีก ย้อนกลับไม่ได้ · รายงานที่ลงนามแล้วยังอยู่',ok:'ยืนยัน ลบ',cancel:'ยกเลิก'}).then(function(y){if(!y)return;
          U.busy(b,call('anonymize_user',{u:q.user_id})).then(function(t){if(t==='ok'){A.flash('ลบแล้ว');A.render()}else A.flash(CANT[t]||'ทำไม่สำเร็จ')},function(){})})});c.appendChild(b)}p.add(c)})})};

  /* ---------- how long a project is kept (docs/RETENTION.md): nothing goes by itself ---------- */
  P['me/retention']=function(){
    var p=U.page({title:'ระยะเก็บข้อมูล',sub:'ครบแล้วไม่ลบเอง ต้องยืนยันก่อน',back:['ตั้งค่าบริษัท','#/company']});if(v()<47||!adm()){p.add(mu('ดูได้เฉพาะผู้ดูแลบริษัท'));return}
    wait(p,Promise.all([call('retention_state'),read('company',function(q){return q.select('retention_years').limit(1)})]),function(r){
      var y=el('input',{type:'number',min:'1',max:'100',value:String(((r[1]||[])[0]||{}).retention_years||10)}),b=U.btn('บันทึก','',function(){var n=Math.round(+y.value);if(!(n>=1&&n<=100)){A.flash('ใส่ 1–100 ปี');return}U.busy(b,A.W.updateCompany({retention_years:n})).then(function(){A.flash('บันทึกแล้ว');A.render()},function(){})});
      p.add(U.set('ทั้งบริษัท',[U.field('เก็บกี่ปีหลังวันส่งมอบงาน',y),b]));
      (r[0]||[]).forEach(function(x){
        var c=U.card(el('b',null,x.name),U.rows([['ส่งมอบงาน',x.handover?fy(x.handover):'ยังไม่ส่งมอบ'],['เก็บถึง',x.until?fy(x.until):'ยังไม่เริ่มนับ'],x.hold&&['พักการลบ',x.hold],x.purge_after&&['จะลบถาวร',fy(x.purge_after)]].filter(Boolean)));
        function go(btn,pr,t){U.busy(btn,pr).then(function(){A.flash(t);A.render()},function(){})}
        var bs=el('div',{class:'u2-2b'}),h=U.btn(x.hold?'เลิกพักการลบ':'พักการลบ (มีคดีหรือข้อพิพาท)','',function(){if(x.hold){go(h,call('set_legal_hold',{p:x.id,why:''}),'เลิกพักการลบแล้ว');return}form('เหตุผล','พักการลบ',function(t,bt){if(!t){A.flash('ใส่เหตุผลก่อน');return}go(bt,call('set_legal_hold',{p:x.id,why:t}),'พักการลบแล้ว')})}),f=el('div');bs.appendChild(h);
        function form(l,ok,fn){f.textContent='';var i=el('input',{type:'text','aria-label':l}),bt=U.btn(ok,'red',function(){fn(i.value.trim(),bt)});f.append(U.field(l,i),bt);i.focus()}
        if(x.purge_after){var k=U.btn('ไม่ลบแล้ว เก็บไว้ต่อ','pri',function(){go(k,call('agree_purge',{p:x.id,p_name:'',p_yes:false}),'เก็บไว้ต่อแล้ว')});bs.appendChild(k)}
        else if(x.until&&x.until<=A.today()&&!x.hold)bs.appendChild(U.btn('ลบโครงการนี้ถาวร…','red',function(){form('ส่งออกข้อมูลก่อนลบ · พิมพ์ชื่อโครงการเพื่อยืนยัน','ยืนยัน ลบใน 30 วัน',function(t,bt){go(bt,call('agree_purge',{p:x.id,p_name:t,p_yes:true}),'บันทึกแล้ว · ลบถาวรใน 30 วัน เปลี่ยนใจได้ก่อนวันนั้น')})}));
        c.append(bs,f);p.add(c)})})};

  /* ---------- rows for the settings pages of pwa-ui2-set.js ---------- */
  function companyItems(){var a=[];if(!adm())return a;if(v()>=44)a.push(U.item('#/me/planset','การอัปเดตแผนงาน','ความถี่ของโฟร์แมน · ช่วงงาน · วันหยุด'));
    if(v()>=47)a.push(U.item('#/me/retention','ระยะเก็บข้อมูล','กี่ปีหลังส่งมอบ · พักการลบ'),U.item('#/me/leavers','คำขอลบบัญชี','ทำให้เสร็จภายใน 30 วัน'));return a}
  /* joining with the company code: closed unless the admin opens it */
  function joinSwitch(box){if(v()<46||!adm())return;read('company',function(q){return q.select('join_open').limit(1)}).then(function(r){if(!box.isConnected)return;var on=!!((r||[])[0]||{}).join_open;
    box.appendChild(U.sw('เข้าบริษัทด้วยรหัสได้','ปิดไว้ = เข้าได้ทางลิงก์เชิญของ PM เท่านั้น (แนะนำ)',on,function(x,b){U.busy(b,A.W.updateCompany({join_open:x})).then(function(){A.flash(x?'เปิดแล้ว':'ปิดแล้ว')},function(){A.render()})}))},function(){})}

  setTimeout(function tick(){if(A.ONLINE){loadNoti();plan().catch(function(){});consent()}setTimeout(tick,v()?60000:3000)},1500);
  window.addEventListener('qc-sync',function(){loadNoti()});
  return {unread:unread,settings:settings,roundCard:roundCard,meCard:meCard,projectSettings:projectSettings,warnLine:warnLine,companyItems:companyItems,joinSwitch:joinSwitch,terms:DOC,v:v};
};
