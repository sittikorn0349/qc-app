/* Optional features per project (W2, work order 24 Dec): everything outside the five core jobs is off until the
   project's PM turns it on. The switches live in the project calendar JSON (calConf().feat, like a3 and sample), so they
   reach the whole team with no database change. A feature module like pwa-app-*.js: the shell hands it A.
   Ask with A.featOn(key) / A.docOn(key); code outside the shell asks window.__qcApp.feat(key).
   Off hides the way in and stops the function that creates; nothing is deleted and old documents stay readable. */
window.QAfeat=function(A){
  'use strict';
  var el=A.el,flash=A.flash;
  var KEYS=['ctr_users','conditional','remote_sign','scores','rfi'];   /* rfi = questions on the drawing: key reserved, no code yet */
  var DOCS=['submittals','rfi','vo','claims','meetings','delays','transmittals','warranty','daily','concrete','incidents','permits'];
  var ROWS=/** @type {any[][]} */([['ctr_users','ผู้รับเหมาใช้แอปเอง','ผู้รับเหมาขอตรวจและแจ้งแก้แล้วได้เอง เห็นเฉพาะงานของตัวเอง',true],
    ['conditional','ผล “ผ่านโดยมีเงื่อนไข”','เพิ่มตัวเลือกนี้ในสรุปผลการตรวจ',false],
    ['remote_sign','ขอลายเซ็นทางลิงก์','ส่งลิงก์ให้คนนอกลงนามในรายงาน ไม่ต้องมีบัญชี',true],
    ['scores','คะแนนผู้รับเหมา','คิดจากงานแก้จริง: ทันกำหนด และผ่านรอบแรก',false]]);
  var EVERY=window.__qcFeatEvery||20000;   /* at most one look at the server in this time */

  /** Clean stored switches. out: undefined when the project has none yet (a project made before this), else only true/false values. */
  function featConf(f){
    if(!f||typeof f!=='object'||Array.isArray(f))return undefined;
    var o={},d=f.docs&&typeof f.docs==='object'?f.docs:{};
    KEYS.forEach(function(k){if(typeof f[k]==='boolean')o[k]=f[k]});
    o.docs={};DOCS.forEach(function(k){if(typeof d[k]==='boolean')o.docs[k]=d[k]});
    return o;
  }
  function allOff(docs){var o={docs:{}};KEYS.forEach(function(k){o[k]=false});DOCS.forEach(function(k){o.docs[k]=(docs||[]).indexOf(k)>=0});return o}
  /** What a new project starts with, by its template (pwa-app-admin.js TEMPLATES). */
  function tplFeat(tpl){return allOff(tpl==='bldg'?['daily','rfi','submittals','meetings','delays']:['daily'])}

  /* ---------- the open project's switches ----------
     ST[project] = {f: switches in force, stored: they come from the calendar (false = worked out below), at, busy}
     a copy on this device answers at once on the next start and without a signal */
  var ST={};
  function key(p){return 'qa-feat:'+p}
  function get(p){p=p||A.M.project;if(!p)return null;
    if(!ST[p]){var c=A.lsJ(key(p),null),f=c&&featConf(c.f);ST[p]={f:f||null,stored:!!(c&&c.stored),at:0,busy:null}}
    /* asked for the first time: look it up (offline the calendar is on this device; online the open project's) */
    if(!ST[p].at&&(!A.ONLINE||p===A.M.project)){ST[p].at=1;setTimeout(function(){featLoad(true,p)},0)}
    return ST[p]}
  function pidOf(name){name=String(name||'').trim();var x=name&&A.M.projects.filter(function(p){return p.name===name})[0];return x?x.id:A.M.project}
  /** Is an optional feature on? Not known yet (first start, no signal): off, except that a contractor who already works here is not locked out. */
  function featOn(k,name){var s=get(name?pidOf(name):null);if(!s)return false;if(!s.f)return k==='ctr_users';return s.f[k]===true}
  function docOn(k){var s=get();return !!(s&&s.f&&s.f.docs[k]===true)}
  function featKnown(){var s=get();return !!(s&&s.f)}

  function put(p,f,stored){var s=get(p),was=JSON.stringify(s.f);s.f=f;s.stored=stored;A.lsSJ(key(p),{f:f,stored:stored});
    if(JSON.stringify(f)===was)return;
    try{window.dispatchEvent(new Event('qc-feat'))}catch(e){}
    if(p===A.M.project)A.refresh()}

  /** A project made before the switches: on = daily reports, the document types that already have documents, and contractors
   *  as users when some are members — so nothing people use disappears. Nothing is written; the PM's first save stores it. */
  function workOut(){
    var on=['daily'],ctr=false,O=A.ONLINE&&window.__qcOnline&&window.__qcOnline.docs;
    if(!A.ONLINE)return Promise.resolve(allOff(on));
    var docs=!O||!O.available()?Promise.resolve():O.schema().then(function(v){
      if(v==null)throw new Error('ยังติดต่อเซิร์ฟเวอร์ไม่ได้');
      return Promise.all(A.docTypes().filter(function(m){return v>=m.min&&m.key!=='daily'}).map(function(m){
        return O.list(m.table,{order:false,cols:'id',limit:1}).then(function(r){if((r||[]).length)on.push(m.key)})}))});
    return Promise.all([docs,ctrMembers().then(function(n){ctr=n>0})]).then(function(){var f=allOff(on);f.ctr_users=ctr;return f});
  }
  function ctrMembers(){return Promise.all([A.W.projectPeople(),A.W.firms?A.W.firms().catch(function(){return null}):null]).then(function(r){
    var by={};(r[0]||[]).forEach(function(u){if(u.base==='headman')by[u.id]=1});Object.keys((r[1]&&r[1].member)||{}).forEach(function(u){by[u]=1});return Object.keys(by).length})}

  /** Read the open project's switches (at most every EVERY ms unless force). Never rejects; without a signal the last known stay. */
  function featLoad(force,pid){
    var p=pid||A.M.project,s=get(p);if(!s||!A.W.readCalendar)return Promise.resolve();
    if(s.busy)return s.busy;if(!force&&Date.now()-s.at<EVERY)return Promise.resolve();
    s.at=Date.now();
    s.busy=Promise.resolve(A.W.readCalendar(p)).then(function(c){
      var f=featConf(c&&c.feat),nw=A.lsJ('qa-feat-new',null);
      if(nw&&nw.id===p){   /* made on this device from a template: its starting switches are not on the server yet */
        if(!f)return A.W.updateCalendar(function(x){if(!featConf(x.feat))x.feat=nw.feat;return x},p).then(function(x){doneNew();put(p,featConf(x.feat),true)});
        doneNew()}
      if(f){put(p,f,true);return}
      if(s.f&&!s.stored&&s.done)return;   /* worked out once per start is enough */
      return workOut().then(function(g){s.done=true;put(p,g,false)});
    }).catch(function(){}).then(function(){s.busy=null});
    return s.busy;
  }
  function doneNew(){try{localStorage.removeItem('qa-feat-new')}catch(e){}}
  /* a new project (VIEWS.newproject): kept here until the project is open, then written once */
  function featNew(id,tpl){A.lsSJ('qa-feat-new',{id:id,feat:tplFeat(tpl)})}
  /** Resolves when the switches are known, or could not be read. */
  function featReady(){return featKnown()?Promise.resolve():featLoad(true)}
  /** Change some switches for the whole team. ch = {key:bool, docs:{key:bool}}: laid over what is stored now, so two people changing different switches both keep theirs. */
  function featSave(ch){
    var p=A.M.project,s=get(p);
    return Promise.resolve(A.W.updateCalendar(function(c){
      var f=Object.assign(allOff(),featConf(c.feat)||s.f);f.docs=Object.assign(allOff().docs,f.docs,ch.docs||{});
      KEYS.forEach(function(k){if(typeof ch[k]==='boolean')f[k]=ch[k]});c.feat=f;return c;
    },p)).then(function(c){put(p,featConf(c.feat),true)});
  }
  window.addEventListener('qc-sync',function(){featLoad()});

  /* ---------- settings sheet: ฉัน › ตั้งค่าโครงการ › ฟีเจอร์เสริม ---------- */
  function featSheet(){
    A.sheet('ฟีเจอร์เสริมของโครงการ',function(box,close){
      var wait=el('p',{class:'qa-empty'},'กำลังโหลด…');box.appendChild(wait);
      featLoad(true).then(function(){if(!box.isConnected)return;wait.remove();
        if(!featKnown()){box.appendChild(el('div',{class:'qa-note warn'},'ยังโหลดการตั้งค่าไม่ได้ · ตรวจสัญญาณแล้วเปิดใหม่อีกครั้ง'));return}
        draw(box,close)});
    });
  }
  function draw(box,close){
    var f=get().f,ch={docs:{}},edit=A.can('ch_manage')&&A.can('pl_edit'),O=A.ONLINE&&window.__qcOnline&&window.__qcOnline.docs;
    box.appendChild(el('p',{style:'margin:0;font-size:14px;color:var(--qa-mu)'},'เปิดเฉพาะที่โครงการนี้ใช้ · มีผลกับทุกคนในโครงการ · ปิดแล้วข้อมูลเดิมไม่หาย'));
    if(!edit)box.appendChild(el('div',{class:'qa-note warn'},'ดูได้อย่างเดียว · ต้องมีสิทธิ์จัดการโซนและสิทธิ์แก้แผนงาน'));
    function line(k,label,sub,on,set,warn){
      var note=el('span',{class:'qa-feat-warn',role:'status',style:'color:var(--qa-red)',hidden:true}),start=on;
      var b=el('button',{type:'button',role:'switch',class:'qa-sw','data-feat':k,'aria-checked':on?'true':'false','aria-label':label,disabled:edit?null:true});
      b.addEventListener('click',function(){on=!on;b.setAttribute('aria-checked',on?'true':'false');set(on===start?undefined:on);note.hidden=true;
        if(!on&&start&&warn)warn().then(function(t){if(!on&&t){note.textContent=t;note.hidden=false}},function(){})});
      return el('div',{class:'qa-perm'},el('div',null,el('b',null,label),el('span',null,sub),note),b)}
    function card(title,rows){if(!rows.length)return;var c=el('div',{class:'qa-card',style:'padding:4px 14px'},el('div',{class:'qa-sec',style:'padding-left:0'},el('span',null,title)));rows.forEach(function(r){c.appendChild(r)});box.appendChild(c)}
    card('การตรวจงาน',ROWS.filter(function(r){return A.ONLINE||!r[3]}).map(function(r){
      return line(r[0],r[1],r[2],f[r[0]]===true,function(v){if(v===undefined)delete ch[r[0]];else ch[r[0]]=v},
        r[0]==='ctr_users'?function(){return ctrMembers().then(function(n){return n?'มีผู้รับเหมา '+n+' คนในโครงการ จะขอตรวจและแจ้งแก้แล้วเองไม่ได้':''})}:null)}));
    if(O)[['site','เอกสารหน้างาน'],['doc','เอกสารโครงการ'],['safe','ความปลอดภัย']].forEach(function(g){
      card(g[1],A.docTypes().filter(function(m){return m.group===g[0]}).map(function(m){
        return line('docs.'+m.key,m.title,m.desc,f.docs[m.key]===true,function(v){if(v===undefined)delete ch.docs[m.key];else ch.docs[m.key]=v},
          function(){return O.list(m.table,{order:false,cols:'id',limit:1000}).then(function(r){var n=(r||[]).length;return n?'มี '+(n>=1000?'1,000+':n)+' ฉบับ ยังเปิดอ่านได้จากคลัง แต่สร้างใหม่ไม่ได้':''})})}))});
    var sv=el('button',{type:'button',class:'qa-btn pri big',id:'qa-feat-save'},'บันทึก'),cn=el('button',{type:'button',class:'qa-btn'},edit?'ยกเลิก':'ปิด');cn.addEventListener('click',close);
    sv.addEventListener('click',function(){if(Object.keys(ch).length===1&&!Object.keys(ch.docs).length){close();return}sv.disabled=true;
      featSave(ch).then(function(){close();flash('บันทึกฟีเจอร์เสริมแล้ว · ทีมเห็นเมื่อซิงก์')},function(e){sv.disabled=false;
        flash('บันทึกไม่สำเร็จ: '+(/permission|42501/i.test(String((e&&(e.message||e.code))||''))?'คุณไม่มีสิทธิ์แก้การตั้งค่านี้':((e&&e.message)||'ไม่มีสัญญาณ')))})});
    if(edit)box.appendChild(sv);box.appendChild(cn);
  }
  return {featConf:featConf,featOn:featOn,docOn:docOn,featKnown:featKnown,featLoad:featLoad,featReady:featReady,featNew:featNew,featSave:featSave,featSheet:featSheet,tplFeat:tplFeat};
};
