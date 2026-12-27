/* “วันนี้” (Today) per role, the main menu per role, and the sample project — usability review 14 Dec, P3-14/15/16.
   A feature module like pwa-app-*.js: the shell hands it A (helpers, getters for M, W, mainEl, ONLINE...) and calls back
   through MODX (menuOn, landing, sampleBar, sampleButton). Loaded before pwa-app.js. */
window.QAtoday=function(A){
  'use strict';
  var VIEWS=A.VIEWS,el=A.el,ic=A.ic;

  VIEWS.today=function(){
    var M=A.M;if(!M.project){A.ui2.empty(A.mainEl);return}
    A.mainEl.appendChild(A.ui2.todayHead());
    var sc=A.scroller(),pad=el('div',{class:'qa-today','data-role':A.ui2.role()});sc.appendChild(pad);A.mainEl.appendChild(sc);
    A.ui2.today(pad);
    /* a new user with an empty project: try the sample first */
    if(!M.docs.length&&!isSample()){var sb=sampleButton();if(sb)pad.appendChild(el('div',{class:'u2-card'},el('b',null,'ยังไม่มีรายงานในโครงการนี้'),el('p',{class:'u2-mu'},'อยากเห็นก่อนว่าแอปทำงานอย่างไร ลองกับโครงการตัวอย่างได้ · ข้อมูลสมมติ ลบทิ้งได้'),sb))}
  };

  /* P3-15 contract — which shortcuts of the main menu (bottom bar, project shortcuts) a role sees.
   *  in: a menu href · out: true = show. Hidden pages are still reachable from “ฉัน” (#/me).
   *  rule: report button for ins_create only; PM sees everything; QC everything but สมาชิก (needs mem_manage);
   *        contractor: วันนี้, โครงการ, แชท/แจ้งเตือน, ฉัน (+ ใบขอตรวจ when allowed to request). */
  function menuOn(h){var r=A.myHelpRole();
    if(h==='#/new')return A.can('ins_create');
    if(r==='pm')return true;
    if(h==='#/members')return A.can('mem_manage');
    if(r==='qc'||r==='fm')return true;
    if(/^#\/plan/.test(h))return A.can('pl_progress');   /* rule 3.1: a contractor who reports progress keeps the plan */
    return h==='#/tasks/req'&&A.ONLINE&&A.can('req_create');
  }
  /* where opening the app lands: Today */
  function landing(){return '#/today'}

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

  return {menuOn:menuOn,landing:landing,sampleBar:sampleBar,sampleButton:sampleButton,isSample:function(p){return isSample(p)},markReal:markReal};
};
