/* The new front end, PR 1.1 (canvas “QC App · หน้าบ้านใหม่ 5 งานหลัก”: J6-2, J6-3, J6-5, J7-1, JD-1, JD-2, J0-Rules):
   the frame only — top strip with the chat button, bottom bar, project rail and side menu. The pages inside are the
   same VIEWS as before; they get their new look in PRs 1.2–1.9.
   index.html loads this file only when the switch is on (localStorage 'qa-ui' = 'new', or ?ui=new for one page load);
   without it pwa-app.js draws the old frame. The shell hands it A, like the pwa-app-*.js modules. Its CSS: #qa.ui2 in pwa-app.css. */
window.QAui2=function(A){
  'use strict';
  var el=A.el,ic=A.ic,can=A.can,topEl=null;

  /* ---------- roles: PM · ผู้ตรวจ · โฟร์แมน ----------
     a foreman (role 'foreman') and an inspector (role 'qc') share the server's base role; what tells them apart is
     that a foreman asks for inspections and does not close them */
  function asks(){return A.ONLINE&&can('req_create')&&!can('ins_recheck')&&A.myHelpRole()!=='pm'}
  function role(){var r=A.myHelpRole();return r==='pm'?'pm':r==='ct'?'ct':asks()?'fm':'qc'}
  var ROLE_NAME={pm:'ผู้จัดการโครงการ',qc:'ผู้ตรวจ',fm:'โฟร์แมน'};
  function roleName(){return A.M.preview?'ดูในฐานะ '+A.M.preview.name:ROLE_NAME[role()]||A.roleLine()}
  function project(){return A.M.projects.filter(function(p){return p.id===A.M.project})[0]||null}
  function canMake(){return can('*')||!A.ONLINE||!!(A.M.me&&A.M.me.org_role==='admin')}

  /* ---------- counts: the same numbers the old frame shows ---------- */
  function chatCount(){return A.chatOn()?A.chatRooms().reduce(function(n,c){return n+A.unreadOf(c.id)},0):0}
  function notiCount(){var t=A.tasks();return t.fix.length+t.re.length+t.req.length}
  function onChat(){var r=A.route,c=r.name==='c'&&A.chById(r.args[0]);return r.name==='chat'||!!(c&&(c.kind==='topic'||c.kind==='announce'))}
  function notiLabel(){var n=notiCount();return 'แจ้งเตือน'+(n?' '+num(n):'')}
  function num(n){return n>99?'99+':String(n)}

  /* ---------- phone: the strip above every page's title ---------- */
  function topBar(){
    if(!topEl){topEl=el('div',{class:'u2-top'});A.root.insertBefore(topEl,A.root.firstChild)}
    topEl.textContent='';
    var r=A.route.name,me=role(),b=[];
    function link(h,label,n,aria){b.push(el('a',{class:'u2-tb',href:h,'aria-label':aria||null},label,n?el('span',{class:'u2-n'},num(n)):null))}
    if((r==='today'&&me==='qc')||(r==='home'&&me!=='fm'))link('#/search','ค้นหา');
    if(r==='today')link('#/noti',notiLabel());   /* for a foreman too: board J6-5 has no way to the notifications */
    if(A.chatOn()&&A.M.project&&!onChat()){var c=chatCount();link('#/chat','แชท',c,'แชททีม'+(c?' ใหม่ '+c:''));b[b.length-1].setAttribute('data-chat',String(c))}
    if((r==='today'&&me!=='fm')||onChat())link('#/help','? ช่วยเหลือ');
    b.forEach(function(x){topEl.appendChild(x)});
    topEl.hidden=!b.length;
  }

  /* ---------- phone: วันนี้ · โครงการ · + · ฉัน ---------- */
  function nav(){
    var box=A.navEl,cur=A.route.name,chat=onChat();box.textContent='';
    function item(h,key,label,icon,n){var on=!chat&&(cur===key||(key==='home'&&(cur==='c'||cur==='t')));
      return el('a',{href:h,'data-nav':key,'aria-current':on?'page':null},el('span',{style:'position:relative;display:flex'},ic(icon,24),n?el('span',{class:'qa-badge'},num(n)):null),label)}
    var ask=asks(),plus=null;
    if(ask||can('ins_create')){
      plus=el('button',{type:'button',class:'u2-plus','data-plus':ask?'request':'inspect'},ask?'+ ขอตรวจ':'+ ตรวจงาน');
      plus.addEventListener('click',function(){
        if(ask)A.go('#/tasks/ask');else if(A.ONLINE&&A.route.name!=='c')A.go('#/tasks/inspect');else A.newReport(A.route.name==='c'?A.route.args[0]:null)});
    }
    [item('#/today','today','วันนี้','cal',J.count()),item('#/','home','โครงการ','home'),plus,item('#/me','me','ฉัน','user')].forEach(function(x){if(x)box.appendChild(x)});
    box.style.gridTemplateColumns='repeat('+box.children.length+',minmax(0,1fr))';
  }

  /* ---------- computer: the project rail ---------- */
  function rail(){
    var box=A.railEl,M=A.M,r=A.route.name;box.textContent='';
    function link(h,label,on){return el('a',{class:'u2-rb'+(on?' on':''),href:h,'aria-current':on?'page':null},label)}
    box.append(el('span',{class:'u2-rt'},'แอปตรวจงานก่อสร้าง'),link('#/today','วันนี้',r==='today'),el('span',{class:'u2-rl','aria-hidden':'true'}),el('span',{class:'u2-rt'},'โครงการ'));
    M.projects.forEach(function(p){var on=p.id===M.project,b=el('button',{type:'button',class:'u2-rb'+(on?' cur':''),'data-project':p.id,'aria-current':on?'true':null},p.name);
      b.addEventListener('click',function(){if(on)A.go('#/');else A.switchTo(p.id)});box.appendChild(b)});
    if(canMake())box.appendChild(link('#/newproject','+ สร้างโครงการ',r==='newproject'));
    box.append(el('span',{style:'flex:1'}),link('#/me','ตั้งค่า',r==='me'));
  }

  /* phone: the other projects (on a computer they are in the rail) */
  function projectSheet(){
    A.sheet('เปลี่ยนโครงการ',function(box,close){
      A.M.projects.forEach(function(p){var on=p.id===A.M.project,b=el('button',{type:'button',class:'qa-btn big','data-project':p.id,'aria-current':on?'true':null},p.name+(on?' (เปิดอยู่)':''));
        b.addEventListener('click',function(){close();if(!on)A.switchTo(p.id)});box.appendChild(b)});
      if(canMake()){var n=el('button',{type:'button',class:'qa-btn pri big'},'+ สร้างโครงการ');n.addEventListener('click',function(){close();A.go('#/newproject')});box.appendChild(n)}
      var x=el('button',{type:'button',class:'qa-btn'},'ปิด');x.addEventListener('click',close);box.appendChild(x);
    });
  }
  function switchButton(){
    if(A.M.projects.length<2&&!canMake())return null;
    var b=el('button',{type:'button',class:'u2-switch'},'▾ เปลี่ยนโครงการ');b.addEventListener('click',projectSheet);return b;
  }

  /* ---------- the project menu: beside the page on a computer, the “โครงการ” tab on a phone ---------- */
  var ALL=null,drawn=null;   /* the project whose whole list is shown; the plan the list was drawn with */
  function side(){
    var box=A.sideEl,M=A.M,p=project(),r=A.route,old=box.querySelector('.qa-scroll'),keep=old?old.scrollTop:0;
    var zones=M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at});
    box.textContent='';
    var open=M.items.filter(function(x){return x.st.open}).length;
    var fm0=role()==='fm'?J.floors():'';
    if(!A.wide())box.appendChild(el('header',{class:'qa-hd'},el('div',{class:'qa-tt'},el('h1',null,p?p.name:'ยังไม่มีโครงการ'),
      p?el('div',{class:'qa-sub'},fm0?'ชั้นที่คุณดูแล: '+fm0:'โครงการ · จุดค้าง '+open):null,el('div',{class:'qa-sub',id:r.name==='home'?'qa-sync':null},A.syncLine())),switchButton()));
    var sc=el('div',{class:'qa-scroll'}),pad=el('div',{class:'u2-side'});sc.appendChild(pad);box.appendChild(sc);
    if(!p){
      pad.appendChild(el('p',{class:'qa-empty'},A.ONLINE?'ยังไม่มีโครงการ · ขอให้ PM หรือผู้ดูแลเพิ่มคุณเข้าโครงการ แล้วโครงการจะขึ้นที่นี่เอง':'ยังไม่มีโครงการ'));
      if(canMake())pad.appendChild(el('a',{class:'qa-btn pri',href:'#/newproject'},'สร้างโครงการ'));
      return;
    }
    if(A.wide()){
      if(A.chatOn()){
        var ch=el('section',{class:'u2-chat','aria-label':'แชททีม'},el('div',{class:'u2-h'},'แชททีม')),rooms=A.chatRooms();
        rooms.forEach(function(c){var n=A.unreadOf(c.id),on=r.name==='c'&&r.args[0]===c.id;
          ch.appendChild(el('a',{class:'u2-room'+(on?' on':''),href:'#/c/'+encodeURIComponent(c.id),'aria-current':on?'page':null},el('span',null,c.name),n?el('span',{class:'u2-pill blu','data-unread':String(n)},'ใหม่ '+num(n)):null))});
        if(!rooms.length)ch.appendChild(el('p',{class:'u2-mu'},'ยังไม่มีห้องแชท'));
        pad.appendChild(ch);
      }
      pad.appendChild(el('h1',{class:'u2-pj'},p.name));
    }
    var fm=role()==='fm'&&!A.wide();if(fm)J.fmFloors(pad);
    var cuts=el('div',{class:'u2-cuts'});
    [!A.wide()&&A.ONLINE&&role()==='qc'&&can('req_create')?['#/tasks/book','book','นัดตรวจ']:['#/overview','overview','ภาพรวม'],A.planOn()?['#/plan','plan','แผนงาน']:null,['#/drawings','drawings','แบบ']].forEach(function(c){
      if(c&&(c[1]==='book'||A.menuOn(c[0])))cuts.appendChild(el('a',{class:'u2-cut',href:c[0],'aria-current':r.name===c[1]?'page':null},c[2]))});
    var rep=el('button',{type:'button',class:'u2-cut','data-cut':'reports'},'รายงาน');rep.addEventListener('click',A.libOpen);cuts.appendChild(rep);
    if(!fm)pad.appendChild(cuts);
    if(A.wide())pad.appendChild(el('p',{class:'u2-mu'},'งานย่อย แยกตามหมวดงานและชั้น'));
    /* phone: the sub-items with something open, the rest behind a button (J7-1b) */
    var gs=QCU.ZCAT.groups(zones),hot=zones.filter(function(c){return J.zone(c).open}),few=fm?zones.length:!A.wide()&&hot.length&&hot.length<zones.length,cut=few&&ALL!==M.project;
    if(A.planOn()&&zones.length)J.plan().then(function(D){if(D&&D!==drawn){drawn=D;side()}});
    gs.forEach(function(g){if(cut)g={name:g.name,zones:g.zones.filter(function(c){return !fm&&hot.indexOf(c)>=0})};if(!g.zones.length)return;
      var s=el('section',{'data-group':g.name,'aria-label':g.name},el('h2',{class:'u2-h'},g.name));g.zones.forEach(function(c){s.appendChild(zoneRow(c))});pad.appendChild(s)});
    if((M.byChannel['__nozone']||[]).length)pad.appendChild(el('section',{'aria-label':'ทั่วไป'},el('h2',{class:'u2-h'},'ทั่วไป'),zoneRow(A.chById('__nozone'))));
    else if(!zones.length)pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีงานย่อยในโครงการนี้'+(can('ch_manage')?' · เพิ่มได้ในหน้าเดิม (ฉัน › กลับไปหน้าเดิม)':'')));
    if(few){var tg=el('button',{type:'button',class:'u2-b','data-all':cut?'0':'1'},cut?'แสดงทั้งหมด ('+zones.length+' งานย่อย · '+gs.length+' หมวด)':'ย่อรายการ'+(fm?'':' (แสดงเฉพาะงานที่มีจุดค้าง)'));tg.addEventListener('click',function(){ALL=cut?M.project:null;side()});pad.appendChild(tg)}
    sc.scrollTop=keep;
  }
  /* one sub-item: its name, its state in words, and what is left (with nothing open: how far it is in the plan) */
  function zoneRow(c){
    var z=J.zone(c),st=z.st,r=A.route,x=r.name==='t'?A.findItem(r.args[0],r.args[1]):null,on=((r.name==='c'||r.name==='cs')&&r.args[0]===c.id)||!!(x&&x.ch===c.id);
    return el('a',{class:'u2-zone'+(on?' on':''),href:'#/c/'+encodeURIComponent(c.id),'data-zone':c.id,'aria-current':on?'page':null},el('b',null,c.name),
      st||z.sub?el('span',{class:'u2-st'},st?el('span',{class:'u2-pill '+st[0]},st[1]):null,z.sub):null);
  }

  /* ---------- the title of the Today page (J6-2, J6-3, J6-5; on a computer JD-1, JD-2) ---------- */
  function todayHead(){
    var d=new Date(),p=project(),day=d.toLocaleDateString('th-TH',{weekday:'long'}).replace(/^วัน/,'')+' '+d.toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'});
    var who=((A.M.me&&A.M.me.name)||'ฉัน')+' ('+roleName()+(role()==='fm'&&J.floors()?' · '+J.floors():'')+')',pj=p?p.name+' · ':'';
    var hd=A.header(A.wide()?'วันนี้: '+who+' · '+day:'วันนี้ · '+day,A.wide()?pj+A.syncLine():pj+who,{});
    if(A.wide()){hd.querySelector('.qa-sub').id='qa-sync';   /* search and notifications are not on JD-1/JD-2, but the old side menu had them */
      [['#/search','ค้นหา'],['#/noti',notiLabel()]].forEach(function(x){hd.insertBefore(el('a',{class:'u2-tb',href:x[0]},x[1]),hd.querySelector('.qa-help-btn'))})}
    else{   /* a tab of its own: nothing to go back to, and help is in the strip above */
      hd.querySelectorAll('.qa-back,.qa-help-btn').forEach(function(x){x.remove()});
      hd.querySelector('.qa-tt').appendChild(el('div',{class:'qa-sub',id:'qa-sync'},A.syncLine()));
      if(role()==='pm'){var b=switchButton();if(b)hd.querySelector('.qa-tt').appendChild(b)}}
    return hd;
  }

  function frame(){A.root.classList.add('ui2');topBar();rail();side();nav();J.start()}
  /* the pages inside the frame (pwa-ui2-jobs.js) */
  var J=window.QAui2jobs(A,{top:function(){return topEl},role:role,projectName:function(){var p=project();return p?p.name:''}});
  return {role:role,frame:frame,side:side,todayHead:todayHead,draw:J.draw,today:J.today,checkNew:J.checkNew,editing:J.editing,firmsOn:J.firmsOn};
};
