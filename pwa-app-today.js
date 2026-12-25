/* “วันนี้” (Today) per role, the main menu per role, and the sample project — usability review 14 Dec, P3-14/15/16.
   A feature module like pwa-app-*.js: the shell hands it A (helpers, getters for M, W, mainEl, ONLINE...) and calls back
   through MODX (todayCount, menuOn, landing, sampleBar, sampleButton). Loaded before pwa-app.js. */
window.QAtoday=function(A){
  'use strict';
  var VIEWS=A.VIEWS,el=A.el,ic=A.ic;
  var CAP=30;   /* rows per section on this page; the section count and “ดูทั้งหมด” still show the whole list */

  /* the role comes from the permissions (the same split as the help page, pwa-app-admin.js myHelpRole):
     'pm' (mem_manage / pl_baseline) · 'qc' (ins_create / ins_recheck) · 'ct' contractor (everyone else).
     “ดูในฐานะผู้รับเหมา” changes can(), so a PM sees exactly what the contractor sees. */
  function role(){return A.myHelpRole()}
  var ROLE_NAME={pm:'ผู้จัดการโครงการ',fm:'โฟร์แมน',qc:'ผู้ตรวจ / QC',ct:'ผู้รับเหมา'};
  function dayOf(iso){var d=new Date(iso);if(isNaN(+d))return '';try{return d.toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'})}catch(e){return String(iso).slice(0,10)}}
  function byDue(a,b){var x=a.it.due||'9999-99-99',y=b.it.due||'9999-99-99';return x<y?-1:x>y?1:0}

  /* P3-14 contract — the sections of the Today page for the current role.
   *  out: [{key, title, list, kind: 'item'|'req'|'hold', more: href of the full list, empty: text}]
   *  rule: every list is one of tasks() (the lists “งานของฉัน” shows) or heldZones() (the overview's hold points),
   *        only sorted or narrowed to today, so a count here always equals the list it opens (finding 36). */
  function sections(){
    var M=A.M;if(!M.project)return [];
    var t=A.tasks(),r=role(),td=A.today(),out=[];
    var reqToday=(t.req||[]).filter(function(q){return dayOf(q.scheduled_at)===td}).sort(function(a,b){return String(a.scheduled_at).localeCompare(String(b.scheduled_at))});
    function sec(key,title,list,kind,more,empty){out.push({key:key,title:title,list:list,kind:kind,more:more,empty:empty})}
    var fix=function(){sec('fix','งานที่ต้องแก้ (เรียงตามวันครบกำหนด)',t.fix.slice().sort(byDue),'item','#/tasks/fix','ไม่มีงานแก้ที่มอบให้คุณ')};
    var req=function(){if(A.ONLINE)sec('req','นัดตรวจวันนี้',reqToday,'req','#/tasks/req','วันนี้ไม่มีนัดตรวจ')};
    var re=function(){sec('re','รอตรวจซ้ำ',t.re,'item','#/tasks/re','ไม่มีรายการรอตรวจซ้ำ')};
    if(r==='ct'||r==='fm'){fix();req()}
    else if(r==='qc'){req();re();if(t.fix.length)fix()}
    else{
      sec('late','เลยกำหนด',t.late,'item','#/tasks/late','ไม่มีงานเลยกำหนด');
      sec('crit','ความรุนแรงวิกฤต',t.crit,'item','#/tasks/crit','ไม่มีจุดวิกฤตที่ค้าง');
      sec('hold','จุดหยุดตรวจ (H) ที่ยังไม่ผ่าน',A.heldZones(),'hold','#/overview','ไม่มีจุดหยุดตรวจค้าง');
      if(!A.ONLINE)re();             /* offline: one person does everything, rechecks included */
      else if(reqToday.length)req();
    }
    return out;
  }
  /* the badge on “วันนี้”: distinct things on the page (an item both late and critical counts once) */
  function todayCount(){var seen={};sections().forEach(function(s){s.list.forEach(function(x){seen[s.kind==='item'?'i'+x.doc.id+'/'+x.it.id:s.kind+(x.id||'')]=1})});return Object.keys(seen).length}

  /* open a request: my report for it if I started one, else start one (I inspect), else the request list */
  function openReq(q){
    var mine=A.M.docs.filter(function(d){return (d.data.meta||{}).req===q.id})[0];
    if(mine){A.openDoc(mine.id);return}
    if(q.inspector_id===A.myId()&&(q.status==='requested'||q.status==='accepted')){A.reportForRequest(q);return}
    if(window.__qcOnline&&window.__qcOnline.tasks)window.__qcOnline.tasks('req');
  }
  function reqRow(q){
    var at=A.fmtTime(q.scheduled_at),b=el('button',{type:'button',class:'qa-task','data-req':q.id,style:'border-left-color:'+(q.status==='requested'?'var(--qa-ora)':'var(--qa-blu)')},
      el('span',{class:'qa-pill '+(q.status==='requested'?'qa-p-fix':'qa-p-re')},A.ui2?(q.status==='requested'?'รอรับ':'นัดแล้ว')+(q.hold?' · หยุดรอตรวจ':''):(q.status==='requested'?'รอรับนัด':'รับนัดแล้ว')+(q.hold?' · H':'')),
      el('b',null,q.title+(q.loc?' · '+q.loc:'')),
      el('span',{class:'m'},el('span',null,q.inspector_id===A.myId()?'ขอโดย '+A.W.nameOf(q.requested_by):'ผู้ตรวจ '+A.W.nameOf(q.inspector_id)),el('span',null,at?'เวลา '+at+' น.':'')));
    b.addEventListener('click',function(){openReq(q)});return b;
  }
  function holdRow(c){var n=A.itemsIn(c.id).filter(function(x){return x.st.open}).length;
    return el('a',{class:'qa-task',href:'#/c/'+encodeURIComponent(c.id),'data-hold':c.id,style:'border-left-color:var(--qa-red)'},
      el('span',{class:'qa-pill qa-p-bad'},'H · ยังไม่ผ่าน'),el('b',null,c.name),el('span',{class:'m'},el('span',null,'ยังมี '+n+' รายการต้องแก้ · งานถัดไปยังเริ่มไม่ได้'),el('span',null,'')))}

  VIEWS.today=function(){
    var M=A.M,r=role(),d=new Date();
    A.mainEl.appendChild(A.ui2?A.ui2.todayHead():A.header('วันนี้',d.toLocaleDateString('th-TH',{weekday:'long',day:'numeric',month:'long'})+(M.preview?' · ดูในฐานะ '+M.preview.name:M.project?' · '+ROLE_NAME[r]:''),{back:'#/'}));
    var sc=A.scroller(),pad=el('div',{class:'qa-pad qa-today','data-role':r});sc.appendChild(pad);A.mainEl.appendChild(sc);
    if(!M.project){
      pad.appendChild(el('p',{class:'qa-empty'},A.ONLINE?'ยังไม่มีโครงการ · ขอให้ PM หรือผู้ดูแลเพิ่มคุณเข้าโครงการ แล้วงานของคุณจะขึ้นที่นี่':'ยังไม่มีโครงการ · สร้างโครงการ หรือลองกับโครงการตัวอย่างก่อน'));
      var sb0=sampleButton();if(sb0)pad.appendChild(sb0);return;
    }
    /* the action of the role, first and big */
    if(r==='ct'&&A.ONLINE&&A.can('req_create')&&window.__qcOnline&&window.__qcOnline.requestForm){
      var rq=el('button',{type:'button',class:'qa-btn pri big',id:'qa-today-req'},ic('plus',20),'ขอตรวจงาน');rq.addEventListener('click',function(){window.__qcOnline.requestForm({})});pad.appendChild(rq)}
    if(!(A.ui2&&A.ui2.today(pad))){
    sections().forEach(function(s){
      var n=s.list.length,box=el('section',{class:'qa-today-sec','data-today':s.key,'aria-label':s.title+' '+n+' รายการ'});
      var h=el('div',{class:'qa-today-h'},el('h3',null,s.title),el('b',{class:'qa-today-n'+(n&&(s.key==='late'||s.key==='crit'||s.key==='hold')?' bad':''),'data-n':String(n)},String(n)));
      if(s.more&&n)h.appendChild(el('a',{class:'qa-btn sm ghost',href:s.more,'data-more':s.key},'ดูทั้งหมด'));
      box.appendChild(h);
      s.list.slice(0,CAP).forEach(function(x){box.appendChild(s.kind==='item'?A.taskCard(x):s.kind==='req'?reqRow(x):holdRow(x))});
      if(n>CAP)box.appendChild(el('a',{class:'qa-sm',href:s.more},'และอีก '+(n-CAP)+' รายการ · ดูทั้งหมด'));
      if(!n)box.appendChild(el('p',{class:'qa-today-none'},ic('check',18),s.empty));
      pad.appendChild(box);
    });
    pad.appendChild(el('a',{class:'qa-row qa-card',href:'#/tasks',style:'text-decoration:none'},el('span',{class:'qa-ico'},ic('list',20)),el('span',{class:'qa-rt'},el('b',null,'งานของฉันทั้งหมด'),el('span',null,'ทุกรายการที่เกี่ยวกับคุณ แยกตามประเภท')),ic('chev',20)));
    }
    /* a new user with an empty project: try the sample first (P3-16) */
    if(!M.docs.length&&!isSample()){var sb=sampleButton();if(sb)pad.appendChild(el('div',{class:'qa-note info',style:'display:flex;flex-direction:column;gap:8px'},el('span',null,'ยังไม่มีรายงานในโครงการนี้ · อยากเห็นก่อนว่าแอปทำงานอย่างไร ลองกับโครงการตัวอย่างได้ (ข้อมูลสมมติ ลบทิ้งได้)'),sb))}
  };

  /* P3-15 contract — which shortcuts of the main menu (bottom bar, project shortcuts) a role sees.
   *  in: a menu href · out: true = show. Hidden pages are still reachable from “ฉัน” (#/me).
   *  rule: report button for ins_create only; PM sees everything; QC everything but สมาชิก (needs mem_manage);
   *        contractor: วันนี้, โครงการ, แชท/แจ้งเตือน, ฉัน (+ ใบขอตรวจ when allowed to request). */
  function menuOn(h){var r=role();
    if(h==='#/new')return A.can('ins_create');
    if(r==='pm')return true;
    if(h==='#/members')return A.can('mem_manage');
    if(r==='qc'||r==='fm')return true;
    if(/^#\/plan/.test(h))return A.can('pl_progress');   /* rule 3.1: a contractor who reports progress keeps the plan */
    return h==='#/tasks/req'&&A.ONLINE&&A.can('req_create');
  }
  /* where opening the app lands: Today online (the team's work); offline the project page as before */
  function landing(){return A.ONLINE?'#/today':'#/'}

  /* ---------- P3-16 sample project ----------
     Made only when the user presses the button: offline on this device, online as a normal project of their company
     through the existing calls (createProject, saveChannel, the report store) — no server change. The name says what
     it is, a band on every page says “ตัวอย่าง”, and its delete button removes the reports and the project. */
  var SAMPLE_NAME='โครงการตัวอย่าง · อาคาร 8 ชั้น (ลบได้)',SAMPLE_RE=/^โครงการตัวอย่าง/,SEED='qa-sample-seed',MARK='qa-sample-ids';
  function curProject(){var M=A.M;return M.projects.filter(function(p){return p.id===M.project})[0]||null}
  /* gap 5: the sample project is marked when it is made, not told by its name.
     · offline: the project's id in a list on this device (qa-sample-ids)
     · online: sample:true in the project's calendar JSON (synced for the whole team, kept by calConf like a3);
       a copy of the ids in the same list on this device, so the band draws at once
     A project made before this change has no mark: only then the name decides (the prefix the old code gave it). */
  function marks(){var a=A.lsJ(MARK,[]);return Array.isArray(a)?a:[]}
  function mark(id,on){var a=marks().filter(function(x){return x!==id});if(on)a.push(id);A.lsSJ(MARK,a)}
  /* the stored answer for a project: true / false, or undefined = made before this change (the name decides) */
  var CAL={};
  function told(p){if(marks().indexOf(p.id)>=0)return true;if(A.lsJ('qa-sample-v2:'+p.id,false))return false;
    if(A.ONLINE&&typeof CAL[p.id]==='boolean')return CAL[p.id];return undefined}
  function isSample(p){p=p||curProject();if(!p)return false;var t=told(p);return t===undefined?SAMPLE_RE.test(String(p.name||'')):t}
  /* online: read the open project's calendar once per session; a mark found there (true or false) is used from then on */
  function readMark(){var p=curProject();if(!A.ONLINE||!p||p.id in CAL||!A.W.calendar)return;CAL[p.id]=null;
    Promise.resolve(A.W.calendar(p.id)).then(function(c){var v=c&&typeof c.sample==='boolean'?c.sample:null,was=isSample(p);CAL[p.id]=v;
      if(v===true)mark(p.id,true);if(isSample(p)!==was&&A.M.project===p.id)A.render()},function(){})}
  /* a real project whose name starts like the sample's: say so where it is stored (admin “สร้างโครงการ”) */
  function markReal(id,name){A.lsSJ('qa-sample-v2:'+id,true);
    if(A.ONLINE&&SAMPLE_RE.test(String(name||''))&&A.W.setCalendar)return Promise.resolve(A.W.setCalendar({sample:false},id)).catch(function(){});return Promise.resolve()}
  function sampleOf(){return A.M.projects.filter(function(p){return isSample(p)})[0]||null}
  function canMake(){var M=A.M;return !A.ONLINE||A.can('*')||!!(M.me&&M.me.org_role==='admin')}
  function sampleButton(){
    var ex=sampleOf();if(!ex&&!canMake())return null;
    var b=el('button',{type:'button',class:'qa-btn big',id:'qa-sample-try'},ic('building',20),ex?'เปิดโครงการตัวอย่าง':'ลองกับโครงการตัวอย่าง');
    b.addEventListener('click',function(){
      if(ex){if(ex.id===A.M.project)A.go('#/today');else A.switchTo(ex.id);return}
      b.disabled=true;b.lastChild.textContent='กำลังสร้างโครงการตัวอย่าง…';
      Promise.resolve(A.W.createProject(SAMPLE_NAME,'ตัวอย่าง')).then(function(p){
        if(!p||!p.id)throw new Error('สร้างโครงการตัวอย่างไม่สำเร็จ');
        mark(p.id,true);
        /* online: the mark goes with the project (its calendar) so every member's app sees it; offline the list is enough */
        return (A.ONLINE&&A.W.setCalendar?Promise.resolve(A.W.setCalendar({sample:true},p.id)).catch(function(){}):Promise.resolve()).then(function(){return p});
      }).then(function(p){
        A.lsSJ(SEED,p.id);A.switchTo(p.id);   /* online this reloads the page; the band below fills the project when it opens */
        if(!A.ONLINE)setTimeout(function(){A.render()},0);
      }).catch(function(e){b.disabled=false;b.lastChild.textContent='ลองกับโครงการตัวอย่าง';A.flash('สร้างโครงการตัวอย่างไม่สำเร็จ: '+((e&&e.message)||''))});
    });
    return b;
  }
  /* fill the new sample project once it is open and its channels are loaded: zones, then the reports */
  var seeding=false;
  function seed(){
    var M=A.M,pid=M.project;if(seeding)return;seeding=true;try{localStorage.removeItem(SEED)}catch(e){}
    var Z=QCU.SAMPLE_ZONES||[],have=M.channels.map(function(c){return c.name});
    var chain=Promise.resolve();
    Z.forEach(function(z,i){if(have.indexOf(z.name)>=0)return;chain=chain.then(function(){return A.W.saveChannel({name:z.name,category:'โซนงาน',kind:'zone',hold:z.hold,position:i})})});
    chain.then(function(){A.syncZones();return A.reloadChannels()}).then(function(){return window.claude.use('db')}).then(function(db){
      var uid=A.ONLINE&&window.__qcOnline?window.__qcOnline.uid():'local',p=curProject();
      var rows=QCU.sampleReports((p&&p.name)||SAMPLE_NAME,function(){return 'smp'+QCU.randHex(8)});
      return rows.reduce(function(c,r){return c.then(function(){return db.collection('data/users/'+uid).doc(r.id).set(r.data)})},Promise.resolve());
    }).then(function(){seeding=false;if(A.M.project===pid){A.flash('สร้างโครงการตัวอย่างแล้ว · ลองแตะรายการดู แล้วลบทิ้งได้จากแถบ “ตัวอย่าง” ด้านบน');A.go('#/today')}},
      function(e){seeding=false;A.flash('เติมข้อมูลตัวอย่างไม่ครบ: '+((e&&e.message)||''))});
  }
  function removeSample(btn){
    var M=A.M,p=curProject();if(!p||!isSample(p))return;
    QCU.ask({title:'ลบโครงการตัวอย่าง',text:'รายงานตัวอย่าง โซน และโครงการ “'+p.name+'” จะถูกลบ · งานจริงในโครงการอื่นไม่เปลี่ยน',ok:'ลบโครงการตัวอย่าง'}).then(function(y){
      if(!y)return;btn.disabled=true;
      var mine=(window.__qcDocs?window.__qcDocs():[]).filter(function(d){return A.ONLINE?true:String((d.data.meta||{}).project||'').trim()===p.name});
      var uid=A.ONLINE&&window.__qcOnline?window.__qcOnline.uid():'local',other=M.projects.filter(function(x){return x.id!==p.id})[0];
      return window.claude.use('db').then(function(db){return mine.reduce(function(c,d){return c.then(function(){return db.collection('data/users/'+uid).doc(d.id).delete()})},Promise.resolve())}).then(function(){
        if(!A.ONLINE){
          var ls=A.lsJ('qc-loc-projects',[]).filter(function(n){return n!==p.name});A.lsSJ('qc-loc-projects',ls);
          mark(p.id,false);
          ['qc-zones:'+p.name,'qc-loc-chmeta:'+p.name,'qc-zone-alias:'+p.name,'qc-loc-plan:'+p.id,'qc-loc-bl:'+p.id,'qc-loc-cal:'+p.id,'qc-loc-proj:'+p.id,'qa-feat:'+p.id].forEach(function(k){try{localStorage.removeItem(k)}catch(e){}});
          if(other)A.lsSJ('qc-loc-cur',other.id);else try{localStorage.removeItem('qc-loc-cur')}catch(e){}
          A.flash('ลบโครงการตัวอย่างแล้ว');A.reloadAll();A.go(other?'#/':'#/today');return;
        }
        /* online: the deletes go to the server first, then the project is archived (it leaves everyone's list) */
        var O=window.__qcOnline;if(O&&O.sync)O.sync();
        var t0=Date.now();return new Promise(function(res){(function wait(){var s=window.__qcSync&&window.__qcSync();if(!s||!s.pending||Date.now()-t0>8000)res();else setTimeout(wait,300)})()})
          .then(function(){return A.W.setProject({archived_at:new Date().toISOString()})}).then(function(){
            try{if(other)localStorage.setItem('qc-online-project',other.id);else localStorage.removeItem('qc-online-project')}catch(e){}
            location.hash='#/today';location.reload()});
      }).catch(function(e){btn.disabled=false;A.flash('ลบโครงการตัวอย่างไม่สำเร็จ: '+((e&&e.message)||''))});
    });
  }
  /* every render: the “ตัวอย่าง” band on top of the page (and on the report form's back bar), and the first fill */
  function sampleBar(){
    var M=A.M;readMark();var on=isSample();
    document.body.classList.toggle('qa-sample-on',on);
    var flag=A.lsJ(SEED,null);
    if(flag&&flag===M.project&&M.chProject===M.project&&(!A.ONLINE||(M.perms&&M.perms.length)))setTimeout(seed,0);
    if(!on)return;
    var del=el('button',{type:'button',class:'qa-btn sm',id:'qa-sample-del'},ic('trash',16),'ลบโครงการตัวอย่าง');
    del.addEventListener('click',function(){removeSample(del)});
    A.mainEl.appendChild(el('div',{class:'qa-sample-bar',id:'qa-sample-bar',role:'note'},el('b',null,'ตัวอย่าง'),el('span',null,'ข้อมูลสมมติสำหรับลองใช้ ไม่ใช่งานจริง'),del));
  }

  return {todayCount:todayCount,menuOn:menuOn,landing:landing,sampleBar:sampleBar,sampleButton:sampleButton,todaySections:sections,isSample:function(p){return isSample(p)},markReal:markReal};
};
