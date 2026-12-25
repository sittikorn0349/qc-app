/* New UX shell — canvas "QC App · UX ใหม่ (แบบ Discord)".
   company › projects (rail) › channels (sidebar) › feed / check-item thread (main) › reports (aside).
   It sits over the existing form engine (index.html + pwa-home.js): opening a report hands over to the
   engine; coming back shows the shell again. Data: window.__qcWS (online, Supabase 006) or the local
   fallback below (offline mode: this device only, no server). */
(function(){
  'use strict';
  if(window.__qcApp)return;
  try{if(localStorage.getItem('qa-shell')==='off')return}catch(e){}   /* “ใช้หน้าแรกแบบเดิม” in settings */
  var U=window.QCU,$=U.$,el=U.el;
  var ONLINE=!!window.__ONLINE;

  /* ---------- icons (stroke, aria-hidden) ---------- */
  var IP=QCU.IP;   /* the one icon set (pwa-util.js), shared with the report form and the home page (I13) */
  function ic(n,s){return QCU.ic(n,s)}

  /* ---------- small helpers ---------- */
  function txt(s){return document.createTextNode(s==null?'':String(s))}
  function today(){return QCU.today()}
  /* I3: Thai names → the first consonant only (skipping a leading vowel เ แ โ ใ ไ), never a vowel or tone mark on its own */
  function ini(name){name=String(name||'').replace(/^(คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/,'').trim();if(!name)return '?';
    if(/^[\u0E00-\u0E7F]/.test(name)){var m=/[\u0E01-\u0E2E]/.exec(name);return m?m[0]:'?'}
    var p=name.split(/\s+/);return (p.length>1?p[0][0]+p[1][0]:name.slice(0,2)).toUpperCase()}
  var COLORS=['#2B6CB0','#2F7D6B','#8A5A00','#7A2E8E','#B42318','#1F5FA8','#4A2F86','#0E7C66'];
  function colorOf(s){var h=0;s=String(s||'');for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return COLORS[Math.abs(h)%COLORS.length]}
  function fmtTime(iso){var d=new Date(iso);if(isNaN(+d))return '';return d.toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'})}
  function fmtDay(iso){var d=new Date(iso);if(isNaN(+d))return '';var t=new Date();var y=new Date(Date.now()-864e5);
    if(d.toDateString()===t.toDateString())return 'วันนี้';if(d.toDateString()===y.toDateString())return 'เมื่อวาน';
    return d.toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'})}
  function fmtDate(iso){if(!iso)return '';var d=new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso)?iso+'T00:00:00':iso);return isNaN(+d)?iso:d.toLocaleDateString('th-TH',{day:'numeric',month:'short'})}
  function lsJ(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
  function lsSJ(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}
  /* a write that must not be lost silently: a full storage says so instead of pretending it saved (stability) */
  function lsMust(k,v){if(!lsSJ(k,v))throw new Error('บันทึกในเครื่องไม่สำเร็จ: พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม · สำรองข้อมูลแล้วลบโครงการเก่าที่ไม่ใช้');return true}
  function uid(p){return (p||'')+Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
  var flashT=0;
  function flash(msg){var t=$('#qa-flash');if(!t)return;t.textContent=QCU.humanize(msg);t.hidden=false;clearTimeout(flashT);flashT=setTimeout(function(){t.hidden=true},3500)}

  /* ---------- offline fallback: the same calls, answered from this device ---------- */
  var BUILTIN=[
    {id:'owner',name:'เจ้าของ',color:'#7A2E8E',position:100,base:'pm',perms:['*'],builtin:true},
    {id:'admin',name:'แอดมิน',color:'#B42318',position:90,base:'pm',perms:['*'],builtin:true},
    {id:'pm',name:'PM',color:'#1F5FA8',position:80,base:'pm',perms:['ins_view','ins_create','ins_edit_own','ins_recheck','ins_critical','ins_assign','ins_approve','ch_manage','ch_post','mem_manage','dw_upload','pl_edit','pl_baseline','pl_assign','req_create','req_answer'],builtin:true},
    {id:'qc',name:'วิศวกร QC',color:'#0E7C66',position:70,base:'foreman',perms:['ins_view','ins_create','ins_edit_own','ins_recheck','ins_assign','ch_post','dw_upload','req_answer'],builtin:true},
    {id:'foreman',name:'โฟร์แมน',color:'#B26B00',position:60,base:'foreman',perms:['ins_view','ins_create','ins_edit_own','ch_post','req_create','pl_progress'],builtin:true},
    {id:'headman',name:'เฮดแมน / ช่าง',color:'#8A5A00',position:50,base:'headman',perms:['ins_view','ins_fix','ch_post','pl_progress'],builtin:true},
    {id:'sub',name:'ผู้รับเหมาช่วง',color:'#5A6B7F',position:40,base:'headman',perms:['ins_view','ins_fix','ch_post'],builtin:true},
    {id:'owner_rep',name:'ผู้แทนเจ้าของงาน',color:'#4A2F86',position:30,base:'viewer',perms:['ins_view','ins_approve','ch_post'],builtin:true},
    {id:'everyone',name:'@ทุกคน',color:'#98A2B3',position:0,base:'viewer',perms:['ins_view'],builtin:true}];
  /* a renamed zone keeps its earlier name as an alias, so reports keep their text and their items stay in the zone (finding #4) */
  function aliasOf(name){return lsJ('qc-zone-alias:'+name,{})}
  function renameAlias(name,old,nw){var a=aliasOf(name);Object.keys(a).forEach(function(k){if(a[k]===old)a[k]=nw});if(old!==nw)a[old]=nw;delete a[nw];lsSJ('qc-zone-alias:'+name,a)}
  function zonesOf(name,docs){
    var z=lsJ('qc-zones:'+name,null);if(Array.isArray(z)&&z.length)return z.slice();
    var seen={};(docs||[]).forEach(function(d){(d.data.items||[]).forEach(function(it){var m=/^(.+?) · /.exec(it.loc||'');if(m)seen[m[1].trim()]=1})});
    return Object.keys(seen).sort(function(a,b){return a.localeCompare(b,'th',{numeric:true})});
  }
  function LocalWS(){
    var P='qc-loc-',ls_=[];
    function all(){return window.__qcDocs?window.__qcDocs():[]}
    function pname(d){return (((d||{}).meta||{}).project||'').trim()||'ไม่ระบุโครงการ'}
    function pid(n){return 'L:'+n}
    function nameOfPid(p){return String(p||'').slice(2)}
    var api={
      local:true,available:function(){return false},
      me:function(){return {id:'me',name:localStorage.getItem('qc-inspector')||'ฉัน',email:'',org_role:'admin'}},
      projects:function(){var n={};all().forEach(function(d){n[pname(d.data)]=1});lsJ(P+'projects',[]).forEach(function(x){n[x]=1});
        var docs=all();return Object.keys(n).sort().map(function(x){return {id:pid(x),name:x,site:'',role:'pm',zones:zonesOf(x,docs.filter(function(d){return pname(d.data)===x}))}})},
      project:function(){var c=lsJ(P+'cur',null),ps=api.projects();return (ps.filter(function(x){return x.id===c})[0]||ps[0]||{}).id||null},
      switchProject:function(id){lsSJ(P+'cur',id);reloadAll()},
      docs:function(){var c=api.project();return all().filter(function(d){return pid(pname(d.data))===c})},
      company:function(){return Promise.resolve({name:'เครื่องนี้',plan:'local',seats:1,members:1,joined:true,is_admin:true,standards:lsJ(P+'std',['รายการประกอบแบบของโครงการ','มยผ.','วสท.'])})},
      companyCode:function(){return Promise.resolve(null)},
      people:function(){return Promise.resolve([])},projectPeople:function(){return Promise.resolve([])},
      perms:function(){return Promise.resolve({perms:['*'],roles:['owner'],top:1000})},
      roles:function(){return Promise.resolve(lsJ(P+'roles',BUILTIN))},
      saveRole:function(r){var rs=lsJ(P+'roles',BUILTIN).filter(function(x){return x.id!==r.id});r.id=r.id||uid('rl_');rs.push(r);rs.sort(function(a,b){return b.position-a.position});lsSJ(P+'roles',rs);return Promise.resolve([r])},
      deleteRole:function(id){lsSJ(P+'roles',lsJ(P+'roles',BUILTIN).filter(function(x){return x.id!==id||x.builtin}));return Promise.resolve()},
      channels:function(p){var n=nameOfPid(p||api.project()),z=zonesOf(n,api.docs()),meta=lsJ(P+'chmeta:'+n,{});
        var out=[{id:'L:'+n+'::ann',project_id:p,name:'ประกาศ',category:'ทั่วไป',kind:'announce',position:-1}];
        z.forEach(function(x,i){var m=meta[x]||{},r={id:'L:'+n+'::'+x,project_id:p,name:x,category:m.category||'โซนงาน',kind:'zone',hold:m.hold||null,standard_ref:m.ref||'',position:m.pos!=null?+m.pos:i};
          if('lv' in m)r.level=m.lv;out.push(r)});   /* A7: the floor once set (null = whole building); not set → read from the name */
        return Promise.resolve(out)},
      saveChannel:function(r){var n=nameOfPid(api.project()),z=zonesOf(n,api.docs()),meta=lsJ(P+'chmeta:'+n,{});
        var old=r.id&&r.id.indexOf('L:'+n+'::')===0?r.id.slice(('L:'+n+'::').length):'';
        if(old&&old!=='ann'&&r.name&&old!==r.name){renameAlias(n,old,r.name);var k=z.indexOf(old);if(k>=0)z.splice(k,1,r.name);if(meta[old]){meta[r.name]=meta[old];delete meta[old]}}
        if(r.name&&z.indexOf(r.name)<0)z.push(r.name);
        localStorage.setItem('qc-zones:'+n,JSON.stringify(z));
        var om=meta[r.name]||{},nm={category:r.category||'โซนงาน',hold:r.hold||null,ref:r.standard_ref||'',pos:r.position!=null?+r.position:om.pos};
        if(r.level!==undefined)nm.lv=r.level===null||r.level===''?null:+r.level;else if('lv' in om)nm.lv=om.lv;
        meta[r.name]=nm;lsSJ(P+'chmeta:'+n,meta);
        return Promise.resolve([Object.assign({id:'L:'+n+'::'+r.name},r)])},
      access:function(){return Promise.resolve([])},setAccess:function(){return Promise.resolve()},
      unread:function(){return Promise.resolve([])},markRead:function(){return Promise.resolve()},
      messages:function(f){return Promise.resolve(lsJ(P+'msgs',[]).filter(function(m){return f.item?m.item_id===f.item:(m.channel_id===f.channel&&!m.item_id)}))},
      post:function(m){var row={client_id:uid('lm_'),author:'me',channel_id:m.channel_id,item_id:m.item_id||null,inspection_id:m.inspection_id||null,body:m.body||'',photos:m.files||[],created_at:new Date().toISOString(),local:true};
        var a=lsJ(P+'msgs',[]);a.push(row);lsMust(P+'msgs',a.slice(-2000));ls_.forEach(function(f){f()});return row},
      retry:function(){},drop:function(){},pendingMessages:function(){return 0},onMessages:function(f){ls_.push(f)},
      search:function(t){return Promise.resolve(lsJ(P+'msgs',[]).filter(function(m){return (m.body||'').indexOf(t)>=0}).slice(0,50))},
      replies:function(ch){var n={};lsJ(P+'msgs',[]).forEach(function(m){if(m.item_id&&m.channel_id===ch)n[m.item_id]=(n[m.item_id]||0)+1});return Promise.resolve(n)},
      itemEvents:function(){return Promise.resolve([])},
      plan:function(p){return Promise.resolve(lsJ(P+'plan:'+(p||api.project()),[]))},
      savePlanTask:function(r){var k=P+'plan:'+api.project(),a=lsJ(k,[]);r=Object.assign({id:uid('pt_'),pct:0,dur:1,weight:0,preds:[],position:a.length},r);
        a=a.filter(function(x){return x.id!==r.id});a.push(r);a.sort(function(x,y){return x.position-y.position});try{lsMust(k,a)}catch(e){return Promise.reject(e)}return Promise.resolve([r])},
      deletePlanTask:function(id){var k=P+'plan:'+api.project();lsMust(k,lsJ(k,[]).filter(function(x){return x.id!==id}));return Promise.resolve()},
      baselines:function(p){return Promise.resolve(lsJ(P+'bl:'+(p||api.project()),[]))},
      approveBaseline:function(){var p=api.project(),a=lsJ(P+'bl:'+p,[]);a.unshift({id:a.length+1,approved_by:'me',approved_at:new Date().toISOString(),snapshot:lsJ(P+'plan:'+p,[])});try{lsMust(P+'bl:'+p,a.slice(0,5))}catch(e){return Promise.reject(e)}return Promise.resolve(a[0].id)},
      commitments:function(){return Promise.resolve([])},assign:function(){return Promise.reject(new Error('การมอบงานในแผนใช้ได้ในโหมดออนไลน์'))},
      answer:function(){return Promise.reject(new Error('ใช้ได้ในโหมดออนไลน์'))},
      calendar:function(p){return Promise.resolve(lsJ(P+'cal:'+(p||api.project()),null))},setCalendar:function(c){try{lsMust(P+'cal:'+api.project(),c)}catch(e){return Promise.reject(e)}return Promise.resolve()},
      setProject:function(patch){var p=api.project();var o=lsJ(P+'proj:'+p,{});lsSJ(P+'proj:'+p,Object.assign(o,patch));return Promise.resolve()},
      projectSettings:function(){return lsJ(P+'proj:'+api.project(),{})},
      share:function(){return Promise.reject(new Error('ลิงก์ให้คนนอกใช้ได้ในโหมดออนไลน์ · ใช้ “ไฟล์ ZIP” หรือ “บันทึก PDF” แทน'))},
      photoUrl:function(id){return window.__qcUrl?window.__qcUrl(id):''},
      subscribe:function(){return function(){}},
      nameOf:function(u){return u==='me'?'คุณ':'สมาชิก'},members:function(){return []},
      createProject:function(name){var a=lsJ(P+'projects',[]);if(a.indexOf(name)<0)a.push(name);lsSJ(P+'projects',a);return Promise.resolve({id:pid(name)})},
      addMember:function(){return Promise.reject(new Error('เพิ่มคนเข้าโครงการได้ในโหมดออนไลน์'))}
    };
    return api;
  }
  var W=null;

  /* ---------- model: items, zones, status ---------- */
  var TODAY=today();
  /** Where a check item stands, for lists, counts and colours.
   *  in:  it = item {res, rres, due, cto|st, ...} (res: ''|'ok'|'fix'|'bad'; rres: recheck result)
   *  out: {k, label, cls, open}; k: 'carried' (moved to a newer report) | 'ok' | 'none' (no result yet) |
   *       'closed' (rechecked ok) | open states ('late', 'recheck', 'fix'...) with open=true
   *  rule: only fix/bad items can be open; an open item closes only by a recheck = ok (the fixer cannot close it)
   *  pure (reads TODAY for 'late') */
  /* item 26: what each status means and what happens next, the same words everywhere (pill tooltips + help page) */
  var STATUS_HELP={late:['เลยกำหนด','เลยวันครบกำหนดแก้แล้ว · ผู้แก้ควรแก้และกด “แจ้งแก้แล้ว” · PM ได้รับแจ้งเมื่อเลยเกิน 3 วัน'],
    asg:['ค้างแก้','มอบให้ผู้แก้แล้ว · รอแก้และถ่ายรูปหลังแก้'],fix:['ต้องแก้ไข','ยังไม่ได้มอบหมาย · PM / ผู้ตรวจ มอบให้ผู้แก้และตั้งวันครบกำหนด'],
    bad:['ไม่ผ่าน','ผิดมาตรฐาน · ต้องมอบหมายแก้เหมือน “ต้องแก้ไข”'],re:['รอตรวจซ้ำ','ผู้แก้แจ้งว่าแก้แล้ว · ผู้ตรวจต้องตรวจซ้ำ (ผู้แก้ปิดงานเองไม่ได้)'],
    again:['ตรวจซ้ำไม่ผ่าน','ตรวจซ้ำแล้วยังไม่ผ่าน · กลับไปแก้อีกรอบ'],closed:['ปิดงาน','ตรวจซ้ำผ่านแล้ว · จบ'],ok:['ผ่าน','ผ่านตั้งแต่ตรวจครั้งแรก'],
    none:['ยังไม่ลงผล','ยังไม่ได้เลือก ผ่าน / ต้องแก้ / ไม่ผ่าน'],carried:['ตามต่อในฉบับใหม่','ย้ายไปติดตามในรายงานฉบับใหม่แล้ว']};
  window.__qcStatusHelp=STATUS_HELP;
  function statusOf(it){
    var res=it.res||'';
    if(it.cto||it.st==='carried')return {k:'carried',label:'ตามต่อในฉบับใหม่',cls:'qa-p-mu',open:false};
    if(res==='ok')return {k:'ok',label:'ผ่าน',cls:'qa-p-ok',open:false};
    if(res!=='fix'&&res!=='bad')return {k:'none',label:'ยังไม่ลงผล',cls:'qa-p-mu',open:false};
    if(it.rres==='ok')return {k:'closed',label:'ปิดงาน',cls:'qa-p-ok',open:false};
    var late=!!(it.due&&it.due<TODAY);
    if(it.st==='fixed'||(!ONLINE&&(it.after||[]).length&&!it.rres))return {k:'re',label:'รอตรวจซ้ำ',cls:'qa-p-re',open:true,late:false};
    if(it.rres==='bad')return {k:'again',label:'ตรวจซ้ำไม่ผ่าน',cls:'qa-p-bad',open:true,late:late};
    if(late)return {k:'late',label:'เลยกำหนด',cls:'qa-p-bad',open:true,late:true};
    if(it.asg)return {k:'asg',label:'ค้างแก้',cls:'qa-p-fix',open:true};
    return {k:res,label:res==='bad'?'ไม่ผ่าน':'ต้องแก้ไข',cls:res==='bad'?'qa-p-bad':'qa-p-fix',open:true,unassigned:true};
  }
  function zoneOf(loc,zones){
    loc=String(loc||'').trim();var best='';
    zones.forEach(function(z){if((loc===z||loc.indexOf(z+' · ')===0||loc.indexOf(z+' ')===0)&&z.length>best.length)best=z});
    return best;
  }
  function locRest(loc,zone){loc=String(loc||'');return zone&&loc.indexOf(zone)===0?loc.slice(zone.length).replace(/^\s*·\s*/,'').trim():loc}
  function docTitle(d){var m=d.meta||{};return [m.docno,m.work].filter(Boolean).join(' · ')||'รายงานตรวจงาน'}
  function itemTitle(it){return (it.chk||'').trim().split('\n')[0]||(it.note||'').trim().split('\n')[0]||locRest(it.loc,zoneOf(it.loc,M.zones||[]))||'(ยังไม่มีข้อความ)'}
  function isMine(d){return !d.shared}
  /* everything the shell shows comes from here, recomputed on change */
  var M={docs:[],items:[],byChannel:{},channels:[],zones:[],unread:{},perms:[],roles:[],people:[],company:null,plan:[],me:null,project:null,projects:[]};
  function can(p){var P=M.preview?M.preview.perms:M.perms;return P.indexOf('*')>=0||P.indexOf(p)>=0}
  /* review 3.1: show each person only what their role uses. The plan is for people who plan or report progress;
     building forms is for people who run the project. Others never see those menus (the zone still lists its tasks). */
  function planOn(){return can('pl_edit')||can('pl_progress')||can('pl_assign')||can('pl_baseline')}
  function buildOn(){return can('pl_edit')||can('ch_manage')}
  function rebuild(){
    M.me=W.me();M.projects=W.projects();M.project=W.project();
    M.docs=(W.docs()||[]).filter(function(d){return d&&d.data&&!d.data.deletedAt&&d.data.kind!=='folder'&&(!M.preview||!M.preview.firm||(d.data.items||[]).some(function(it){return inFirm(it,d)}))});
    var zoneCh=M.channels.filter(function(c){return c.kind==='zone'}),zones=zoneCh.map(function(c){return c.name});M.zones=zones;
    var byName={};zoneCh.forEach(function(c){byName[c.name]=c.id});
    var pj=M.projects.filter(function(x){return x.id===M.project})[0],alias=pj?aliasOf(pj.name):{},aliasNames=Object.keys(alias),byId={};zoneCh.forEach(function(c){byId[c.id]=c});
    M.items=[];M.byChannel={};
    M.docs.forEach(function(d){
      var chs={};
      (d.data.items||[]).forEach(function(it){
        if(blankRow(it))return;   /* blank row of a new form */
        var z,ch;
        if(it.zid&&byId[it.zid]){ch=it.zid;z=byId[it.zid].name}            /* 007: the server knows the zone by id */
        else{z=zoneOf(it.loc,zones.concat(aliasNames));if(alias[z])z=alias[z];ch=byName[z]||'__nozone'}
        if(M.preview&&M.preview.firm&&!inFirm(it,d))return;   /* item 13: "view as contractor" shows only that firm's work */
        chs[ch]=1;
        M.items.push({doc:d,it:it,zone:z,ch:ch,st:statusOf(it)});
      });
      if(!Object.keys(chs).length&&!(d.data.items||[]).some(function(it){return it.res||String(it.loc||'').trim()}))chs[zoneOfDoc(d)||'__nozone']=1;
      Object.keys(chs).forEach(function(c){(M.byChannel[c]=M.byChannel[c]||[]).push(d)});
    });
  }
  function zoneOfDoc(d){var z=String((d.data.meta||{}).zone||'').trim(),c=z&&M.channels.filter(function(c){return c.kind==='zone'&&c.name===z})[0];return c?c.id:null}
  function itemsIn(ch){return M.items.filter(function(x){return x.ch===ch})}
  function findItem(docId,itemId){return M.items.filter(function(x){return x.doc.id===docId&&x.it.id===itemId})[0]||null}
  function blankRow(it){return !it.res&&!String(it.loc||'').trim()&&!String(it.chk||'').trim()&&!String(it.note||'').trim()&&!(it.before||[]).length}
  function chById(id){var c=M.channels.filter(function(c){return c.id===id})[0];if(c)return c;
    if(id==='__nozone')return {id:'__nozone',name:'ไม่ระบุโซน',kind:'zone',virtual:true};
    /* an offline zone renamed since this link was made (review #1): follow its earlier names */
    var m=/^L:(.*)::(.*)$/.exec(id||'');if(!m)return null;
    var a=aliasOf(m[1]),n=m[2],g=0;while(a[n]&&g++<20)n=a[n];
    return n!==m[2]?M.channels.filter(function(c){return c.name===n})[0]||null:null}
  function myId(){return M.me&&M.me.id}
  /* item 13 contract — preview as a contractor firm (PM demo, no account needed): the same rule as the server's
   *  item_visible() for a scoped member: items stamped with the firm, or assigned to one of its people. */
  function inFirm(it,d){var f=M.preview&&M.preview.firm;if(!f)return true;return it.ct===f.id||f.users.indexOf(it.asg)>=0}
  function tasks(){
    /* finding 36: the counts on the overview and these lists come from the same items. "ยังไม่มอบหมาย" holds every
       unassigned open item for someone who may assign (not only items in their own reports); "all" = every open item */
    var me=myId(),asgAll=can('ins_assign'),o={req:[],mine:[],re:[],late:[],none:[],fix:[],all:[],crit:[]};
    M.items.forEach(function(x){
      if(!x.st.open)return;
      var own=isMine(x.doc);o.all.push(x);
      if(own&&x.st.k==='re')o.re.push(x);
      if(x.st.late&&(own||x.it.asg===me))o.late.push(x);
      if((own||asgAll)&&x.st.unassigned)o.none.push(x);
      if(own&&x.it.asg&&x.st.k!=='re')o.mine.push(x);
      if(x.it.asg===me&&x.st.k!=='re')o.fix.push(x);
      if(x.it.sev==='critical')o.crit.push(x);   /* P3-14: “วิกฤต” on the Today page and #/tasks/crit (every open critical item) */
    });
    /* A2: compressive tests due on my concrete reports (pour + 7 / + 28 days), soonest first */
    o.cube=[];if(window.QCWF&&window.QCWF.cubes)M.docs.forEach(function(d){if(!isMine(d)||d.data.deletedAt)return;var c=window.QCWF.cubes(d.data,TODAY);if(c&&c.open&&c.next)o.cube.push({doc:d,c:c})});
    o.cube.sort(function(a,b){return a.c.next.due<b.c.next.due?-1:1});
    if(ONLINE&&window.__qcOnline&&window.__qcOnline.requests)o.req=(window.__qcOnline.requests()||[]).filter(function(r){return ['done','passed','failed','cancelled'].indexOf(r.status)<0&&(r.inspector_id===me||r.requested_by===me)});
    return o;
  }

  /* hold points (H) that still have open items: the overview and the Today page list the same zones (P3-14) */
  function heldZones(){return M.channels.filter(function(c){return c.hold==='H'&&itemsIn(c.id).some(function(x){return x.st.open})})}

  /* ---------- layout ---------- */
  var root,railEl,sideEl,mainEl,asideEl,navEl,route={name:'home',args:[]},sticky={},addingCh=/** @type {string|boolean} */(false);
  function go(h){if(location.hash===h)render();else location.hash=h}
  function parse(){
    var h=(location.hash||'').replace(/^#\/?/,''),p=h.split('/').map(decodeURIComponent);
    return {name:p[0]||'home',args:p.slice(1)};
  }
  function pjColor(p){return colorOf(p.id)}
  function pjIni(p){var n=String(p.name||'?').trim();var m=/[A-Za-z0-9]/.test(n[0])?n.replace(/[^A-Za-z0-9 ]/g,'').split(/\s+/).map(function(w){return w[0]}).join('').slice(0,2):n.slice(0,2);return (m||'P').toUpperCase()}
  function unreadOf(ch){return M.unread[ch]||0}
  function badge(n){return n?el('span',{class:'qa-badge','aria-hidden':'true'},String(n>99?'99+':n)):null}

  function renderRail(){
    railEl.textContent='';
    var co=el('button',{type:'button',class:'qa-co','aria-label':'บริษัท '+((M.company&&M.company.name)||'')},ini((M.company&&M.company.name)||'QC'));
    co.addEventListener('click',function(){go('#/company')});
    railEl.append(co,el('div',{class:'qa-sep'}));
    M.projects.forEach(function(p){
      var on=p.id===M.project,b=el('button',{type:'button',class:'qa-pj'+(on?' on':''),style:'background:'+pjColor(p),'aria-label':'โครงการ '+p.name+(on?' (เปิดอยู่)':''),'aria-current':on?'true':null,title:p.name},pjIni(p));
      b.addEventListener('click',function(){if(!on){W.switchProject(p.id)}else go('#/')});
      railEl.appendChild(b);
    });
    if(can('*')||!ONLINE||(M.me&&M.me.org_role==='admin')){
      var add=el('button',{type:'button',class:'qa-add','aria-label':'สร้างโครงการใหม่'},ic('plus'));
      add.addEventListener('click',function(){go('#/newproject')});railEl.appendChild(add);
    }
  }
  /* delighter: theme by choice — เริ่มต้น (as before), มืด, สว่าง, ตามระบบ; also sets the report form's theme */
  var THEMES=[['','เริ่มต้น'],['dark','มืด (กลางคืน / ที่แสงน้อย)'],['light','สว่าง'],['auto','ตามระบบของเครื่อง']];
  function applyTheme(){var v=lsJ('qa-theme','');if(!root)return;root.classList.remove('th-dark','th-light','th-auto');
    var dk=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;
    if(v==='dark')root.classList.add('th-dark');else if(v==='light')root.classList.add('th-light');else if(v==='auto'){root.classList.add('th-auto');if(!dk)root.classList.add('th-light')}
    var r=document.documentElement;if(v==='dark'||v==='light')r.setAttribute('data-theme',v);else r.removeAttribute('data-theme')}
  function syncLine(){
    if(!ONLINE)return 'เก็บในเครื่องนี้ · ใช้ได้แม้ไม่มีเน็ต';
    var s=window.__qcSync?window.__qcSync():null;if(!s)return '';
    var q=W.pendingMessages?W.pendingMessages():0,n=(s.pending||0)+q;
    var rt=window.__qcOnline&&window.__qcOnline.rt?window.__qcOnline.rt():'live';
    /* delighter: when everything is in, say how fresh it is in plain words (no system wording) */
    if(s.state==='ok'&&rt==='live'&&s.lastOk){var ag=Math.round((Date.now()-s.lastOk)/60000);return 'ข้อมูลล่าสุด · อัปเดต'+(ag<1?'เมื่อครู่':' '+(ag<60?ag+' นาที':Math.round(ag/60)+' ชม.')+'ที่แล้ว')}
    return s.state==='offline'?'ไม่มีสัญญาณ · รอส่ง '+n:rt==='weak'?'สัญญาณอ่อน · รอส่ง '+n+' · ส่งให้เองเมื่อสัญญาณดีขึ้น':rt==='down'&&s.state!=='auth'?'การอัปเดตสดหลุด · กำลังต่อใหม่ (แตะเพื่อต่อทันที)':s.state==='auth'?'ต้องเข้าสู่ระบบใหม่ · งานไม่หาย':s.state==='error'?'ส่งไม่สำเร็จ · จะลองใหม่เอง':n?'กำลังส่ง '+n+' รายการ':'ส่งให้ทีมแล้ว';
  }
  function renderSide(){
    sideEl.textContent='';
    var p=M.projects.filter(function(x){return x.id===M.project})[0];
    var hd=el('header',{class:'qa-hd'});
    var tt=el('div',{class:'qa-tt'},el('h1',null,p?p.name:'ยังไม่มีโครงการ'),el('div',{class:'qa-sub',id:'qa-sync'},(ONLINE&&M.company&&M.company.name?M.company.name+' · ':'')+syncLine()));
    var sr=el('a',{class:'qa-ib',href:'#/search','aria-label':'ค้นหาในโครงการนี้'},ic('search'));
    var tn=tasks(),nn=tn.fix.length+tn.re.length+tn.req.length;
    var bl=el('a',{class:'qa-ib qa-bell',href:'#/noti','aria-label':'แจ้งเตือน'+(nn?' '+nn+' รายการ':'')},ic('bell'),nn?el('span',{class:'qa-badge'},String(nn)):null);
    hd.append(tt,bl,sr);sideEl.appendChild(hd);
    var sc=el('div',{class:'qa-scroll'}),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);sideEl.appendChild(sc);
    if(!p){
      pad.appendChild(el('p',{class:'qa-empty'},ONLINE?'ยังไม่มีโครงการให้ตรวจ · ขอให้ PM หรือผู้ดูแลเพิ่มคุณเข้าโครงการ แล้วโครงการจะขึ้นที่นี่เอง':'ยังไม่มีโครงการ · กด “สร้างโครงการ” เพื่อเริ่ม'));
      if(!ONLINE)pad.appendChild(el('a',{class:'qa-btn pri',href:'#/newproject'},'สร้างโครงการ'));
      return;
    }
    var t=tasks(),mine=t.fix.length+t.re.length+t.req.length+t.none.length;   /* unassigned defects in my reports are mine to assign (review #6) */
    var kp=el('div',{class:'qa-kpis'});
    [['งานของฉัน',mine,'var(--qa-tx)','#/tasks'],['รอตรวจซ้ำ',t.re.length,'var(--qa-blu)','#/tasks/re'],['เลยกำหนด',t.late.length,'var(--qa-red)','#/tasks/late']].forEach(function(k){
      kp.appendChild(el('a',{class:'qa-kpi',href:k[3]},el('b',{style:'color:'+k[2]},String(k[1])),el('span',null,k[0])));
    });
    pad.appendChild(kp);
    var chips=el('div',{class:'qa-chips',style:'flex-wrap:wrap;overflow:visible'});   /* all shortcuts visible, none cut off (review #3); P3-15: menuOn() leaves out the ones the role does not use (all stay under “ฉัน”) */
    [['ใบขอตรวจ','#/tasks/req'],['แบบล่าสุด','#/drawings'],planOn()?['แผนงาน','#/plan']:null,['สมาชิก','#/members'],['ภาพรวม','#/overview']].filter(function(c){return c&&MODX.menuOn(c[1])}).forEach(function(c){chips.appendChild(el('a',{class:'qa-chip',href:c[1]},c[0]))});
    pad.appendChild(chips);
    /* design doc 14 Dec item 2: the general group (announcements, reports without a zone), then the zones grouped by
       work group in the order of QCU.ZCAT (งานโครงสร้าง › งานสถาปัตย์ › งานระบบ › others › ยังไม่จัดหมวด). Each group:
       count of sub-items, open items, its own + (ch_manage), folds open/closed (remembered on this device). The list can
       also be read by checklist category (#/cat/<name>, design doc 13 Dec screen 2). */
    var rooms=chatOn()?chatRooms():[];
    var gen=M.channels.filter(function(c){return c.kind==='announce'});
    if((M.byChannel['__nozone']||[]).length)gen.push(chById('__nozone'));
    var zch=M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at&&rooms.indexOf(c)<0});
    var mng=can('ch_manage'),nb0=lsJ('qa-nav-by','zone'),navBy=zch.length&&(nb0==='cat'||nb0==='floor')?nb0:'zone';
    if(gen.length){var gb=el('div',null,el('div',{class:'qa-sec'},el('span',null,'ทั่วไป')));gen.forEach(function(c){gb.appendChild(chRow(c))});pad.appendChild(gb)}
    if(zch.length){var seg=el('div',{class:'qa-navby',role:'group','aria-label':'แสดงรายการ'});
      [['zone','ตามหมวดงาน (ปกติ)'],['cat','ตามหมวดรายการตรวจ'],['floor','ตามชั้น']].forEach(function(o){var b=el('button',{type:'button','data-by':o[0],'aria-pressed':navBy===o[0]?'true':'false'},o[1]);
        b.addEventListener('click',function(){lsSJ('qa-nav-by',o[0]);renderSide()});seg.appendChild(b)});pad.appendChild(seg)}
    if(navBy==='cat')pad.appendChild(MODX.catNav());
    else if(navBy==='floor')pad.appendChild(MODX.floorNav(zch));   /* A7: every sub-item of a floor, across work groups */
    else if(M.legacy){   /* a server without zone channels: one list as before, no work groups (item 4) */
      var lb=el('div',null),ls_=el('div',{class:'qa-sec'},el('span',null,'โซนงาน · ส่งรายงาน'));
      if(mng){var lab=el('button',{type:'button',class:'qa-ib','aria-label':'เพิ่มชั้นหรือโซน','aria-expanded':addingCh?'true':'false'},ic('plus'));lab.addEventListener('click',function(){addingCh=addingCh?false:'โซนงาน';renderSide()});ls_.appendChild(lab)}
      lb.appendChild(ls_);if(addingCh)lb.appendChild(addChannelForm('โซนงาน'));zch.forEach(function(c){lb.appendChild(chRow(c))});pad.appendChild(lb)}
    else{
      var G=QCU.ZCAT.groups(zch),busy=MODX.zoneBusy(),st=lsJ('qa-grp:'+M.project,{});
      if(!G.length&&mng)G=QCU.ZCAT.main.map(function(n){return {name:n,zones:[]}});   /* a project with no zones yet: start in the main groups */
      if(G.length)MODX.catPlanLoad(function(){renderSide()});
      var act=function(g){return g.zones.some(function(c){return busy[c.id]||itemsIn(c.id).some(function(x){return x.st.open})})},anyAct=G.some(act);
      G.forEach(function(g){pad.appendChild(groupBox(g,st[g.name]!=null?!!st[g.name]:(!anyAct||act(g)),mng))});
      if(mng&&addingCh&&!G.some(function(g){return g.name===addingCh})&&addingCh!=='__new')pad.appendChild(addChannelForm(addingCh));
      if(mng){if(addingCh==='__new')pad.appendChild(addGroupForm());
        else{var ng=el('button',{type:'button',class:'qa-btn sm qa-grp-new'},ic('plus',16),'หมวดใหม่');ng.addEventListener('click',function(){addingCh='__new';renderSide()});pad.appendChild(ng)}}
    }
    /* chat lives in rooms of its own (one project room by default); zones are where reports go */
    if(chatOn()){
      var cs=el('div',{class:'qa-sec'},el('span',null,'แชท'));
      if(can('ch_manage')){var rb=el('button',{type:'button',class:'qa-ib','aria-label':'สร้างห้องแชท','aria-expanded':addingRoom?'true':'false'},ic('plus'));rb.addEventListener('click',function(){addingRoom=!addingRoom;renderSide()});cs.appendChild(rb)}
      var cbox=el('div',null,cs);if(addingRoom)cbox.appendChild(addRoomForm());
      rooms.forEach(function(c){cbox.appendChild(chRow(c))});
      if(!rooms.length)cbox.appendChild(el('p',{class:'qa-empty',style:'margin:0;padding:4px 12px;text-align:left'},'ยังไม่มีห้องแชท'));
      pad.appendChild(cbox);
    }
    if(!M.channels.length&&!(M.byChannel['__nozone']||[]).length)pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่ได้แบ่งชั้นหรือโซน · กด + เพื่อเพิ่ม เช่น ชั้น 1, ชั้น 2'));
    var me=M.me||{};
    var foot=el('a',{class:'qa-row',href:'#/me',style:'border-top:1px solid var(--qa-bd);background:var(--qa-side)'},el('span',{class:'qa-av',style:'background:'+colorOf(me.id)},ini(me.name)),
      el('span',{class:'qa-rt'},el('b',null,me.name||'ฉัน'),el('span',null,roleLine())),ic('gear',20));
    sideEl.appendChild(foot);
  }
  function roleLine(){if(M.preview)return 'กำลังดูในฐานะ '+M.preview.name;   /* review #8 */
    var r=(M.myRoles||[]).map(function(id){var x=M.roles.filter(function(y){return y.id===id})[0];return x&&x.name}).filter(Boolean);return r.length?r.join(' · '):(ONLINE?'สมาชิก':'ใช้คนเดียวในเครื่องนี้')}
  function chRow(c){
    var n=unreadOf(c.id),on=(route.name==='c'&&route.args[0]===c.id)||(route.name==='cs'&&route.args[0]===c.id)||(route.name==='t'&&(function(){var x=findItem(route.args[0],route.args[1]);return x&&x.ch===c.id})()),cnt=itemsIn(c.id).filter(function(x){return x.st.open}).length;
    var a=el('a',{class:'qa-ch'+(n?' unread':'')+(on?' on':''),href:'#/c/'+encodeURIComponent(c.id),'aria-current':on?'page':null},
      el('span',{class:'h','aria-hidden':'true'},ic(c.kind==='topic'?'chat':c.kind==='announce'?'megaphone':'zone',16)),   /* I8: icons, not # and ! */el('span',{style:'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap',title:c.name},c.name));
    /* I12: one sign per zone row — the count, red when something is overdue (no extra colour dot) */
    var lt=c.kind==='zone'&&itemsIn(c.id).some(function(x){return x.st.open&&x.st.late});
    if(c.hold)a.appendChild(el('span',{class:'qa-tag '+c.hold,title:c.hold==='H'?'จุดหยุดตรวจ':'จุดเชิญตรวจ'},c.hold));
    if(cnt&&!n)a.appendChild(el('span',{class:'qa-pill '+(lt?'qa-p-bad':'qa-p-mu'),'aria-label':'ค้าง '+cnt+(lt?' มีเลยกำหนด':''),title:lt?'มีจุดเลยกำหนด':'จุดค้าง'},String(cnt)));
    if(n)a.appendChild(el('span',{class:'qa-badge','aria-label':'ยังไม่อ่าน '+n},String(n)));
    return a;
  }
  var addingRoom=false;
  function chatOn(){return ONLINE&&!M.legacy}
  function addRoomForm(){
    var f=el('form',{class:'qa-card',style:'margin:0 4px 8px;padding:10px;display:flex;flex-direction:column;gap:8px'});
    var name=el('input',{placeholder:'เช่น ทีมไฟฟ้า หรือ ผู้รับเหมาช่วง','aria-label':'ชื่อห้องแชท',class:'qa-in'});
    var ok=el('button',{type:'submit',class:'qa-btn pri',style:'flex:1'},'สร้างห้อง'),cn=el('button',{type:'button',class:'qa-btn'},'ยกเลิก');
    cn.addEventListener('click',function(){addingRoom=false;renderSide()});
    f.addEventListener('submit',function(e){e.preventDefault();var v=name.value.trim();if(!v)return;ok.disabled=true;
      W.saveChannel({name:v,category:'แชท',kind:'topic',position:100+chatRooms().length}).then(function(r){addingRoom=false;return reloadChannels().then(function(){var c=(r&&r[0])||M.channels.filter(function(x){return x.name===v&&x.kind==='topic'})[0];if(c)go('#/c/'+encodeURIComponent(c.id));else render()})})
        .catch(function(e){ok.disabled=false;flash('สร้างห้องไม่สำเร็จ: '+((e&&e.message)||''))})});
    f.append(name,el('div',{style:'display:flex;gap:8px'},ok,cn));setTimeout(function(){name.focus()},0);return f;
  }
  /* every project gets one chat room; made once by someone who may manage channels */
  var roomMade={};
  function ensureRoom(){if(!chatOn()||!can('ch_manage')||roomMade[M.project])return;roomMade[M.project]=1;
    if(M.channels.some(function(c){return c.kind==='topic'}))return;
    W.saveChannel({name:'ห้องรวม',category:'แชท',kind:'topic',position:100}).then(function(){return reloadChannels()}).catch(function(){roomMade[M.project]=0})}
  /* one work group of the side menu: header (fold, name, sub-items, open items, +) and its sub-items */
  function groupBox(g,open,mng){
    var o=0,late=false;g.zones.forEach(function(c){itemsIn(c.id).forEach(function(x){if(x.st.open){o++;if(x.st.late)late=true}})});
    var box=el('div',{class:'qa-grp','data-group':g.name}),bid='qa-grp-'+encodeURIComponent(g.name).replace(/%/g,'');
    var tg=el('button',{type:'button',class:'qa-grp-t','aria-expanded':open?'true':'false','aria-controls':bid,'aria-label':g.name+' · '+g.zones.length+' ข้อย่อย'+(o?' · ค้าง '+o:'')+(open?' · แตะเพื่อพับ':' · แตะเพื่อขยาย')},
      ic(open?'chev-down':'chev',16),el('span',{class:'qa-grp-n'},g.name),el('span',{class:'qa-grp-c'},String(g.zones.length)),o?el('span',{class:'qa-pill '+(late?'qa-p-bad':'qa-p-mu'),title:late?'มีจุดเลยกำหนด':'จุดค้าง'},String(o)):null);
    tg.addEventListener('click',function(){var s=lsJ('qa-grp:'+M.project,{});s[g.name]=!open;lsSJ('qa-grp:'+M.project,s);renderSide()});
    var hd=el('div',{class:'qa-sec qa-grp-h'},tg);
    if(mng){var ab=el('button',{type:'button',class:'qa-ib','aria-label':'เพิ่มข้อย่อยใน '+g.name,'aria-expanded':addingCh===g.name?'true':'false','data-add':g.name},ic('plus'));
      ab.addEventListener('click',function(){addingCh=addingCh===g.name?false:g.name;if(addingCh){var s=lsJ('qa-grp:'+M.project,{});s[g.name]=true;lsSJ('qa-grp:'+M.project,s)}renderSide()});hd.appendChild(ab)}
    box.appendChild(hd);
    var body=el('div',{id:bid,hidden:open?null:true});
    if(mng&&g.name===QCU.ZCAT.none&&g.zones.length){var sb=MODX.sortBanner(true);if(sb)body.appendChild(sb)}   /* A4 */
    if(addingCh===g.name)body.appendChild(addChannelForm(g.name));
    g.zones.forEach(function(c){body.appendChild(chRow(c))});
    box.appendChild(body);return box}
  var EX_SUB={'งานโครงสร้าง':'เช่น เสา-คาน-พื้น ชั้น 3','งานสถาปัตย์':'เช่น ก่ออิฐ ชั้น 3','งานระบบ':'เช่น ไฟฟ้า-สุขาภิบาล ชั้น 3'};
  function zoneTaken(v){v=String(v||'').trim().replace(/\s+/g,' ');return M.channels.some(function(c){return c.kind==='zone'&&!c.archived_at&&String(c.name).trim().replace(/\s+/g,' ')===v})}
  function endPos(){return M.channels.reduce(function(m,c){return c.kind==='zone'?Math.max(m,+c.position||0):m},-1)+1}
  /* a new sub-item at the end of its work group; a name already in the project is refused with a warning */
  function addSub(v,grp,ok,warn){
    if(zoneTaken(v)){warn.textContent='มีข้อย่อยชื่อ “'+v+'” ในโครงการแล้ว · ตั้งชื่อให้ต่างกัน เช่น ระบุชั้นหรือขอบเขต';warn.hidden=false;flash('ชื่อข้อย่อยซ้ำ');return}
    ok.disabled=true;saveCh({name:v,category:QCU.ZCAT.stored(grp),kind:'zone',position:endPos()}).then(function(r){
      addingCh=false;syncZones(v);return reloadChannels().then(function(){var c=(r&&r[0]&&r[0].id&&chById(r[0].id))||M.channels.filter(function(x){return x.name===v&&x.kind==='zone'})[0];if(c)go('#/c/'+encodeURIComponent(c.id));else render()})
    }).catch(function(e){ok.disabled=false;flash('เพิ่มไม่สำเร็จ: '+((e&&e.message)||''))})}
  function addChannelForm(cat){
    var f=el('form',{class:'qa-card qa-addsub',style:'margin:0 4px 8px;padding:10px;display:flex;flex-direction:column;gap:8px'});
    var name=el('input',{placeholder:EX_SUB[cat]||'เช่น ชั้น 4 หรือ ลานจอดรถ','aria-label':'ชื่อชั้นหรือโซน',class:'qa-in',style:'min-height:48px;padding:0 12px;border-radius:6px;border:1px solid var(--qa-bd);font-size:16px'});
    var ok=el('button',{type:'submit',class:'qa-btn pri',style:'flex:1'},'เพิ่ม'),cn=el('button',{type:'button',class:'qa-btn'},'ยกเลิก');
    var warn=el('span',{class:'qa-warn',role:'alert',hidden:true});
    cn.addEventListener('click',function(){addingCh=false;renderSide()});
    name.addEventListener('input',function(){warn.hidden=true});
    f.addEventListener('submit',function(e){e.preventDefault();var v=name.value.trim();if(!v)return;addSub(v,cat==='ทั่วไป'?'โซนงาน':cat,ok,warn)});
    f.append(name,warn,el('div',{style:'display:flex;gap:8px'},ok,cn),el('span',{style:'font-size:13px;color:var(--qa-mu)'},'ชื่อระบุชั้นหรือขอบเขต · เพิ่มต่อท้าย'+(cat&&cat!=='โซนงาน'?'หมวด '+cat:'รายการ')+' · เป็นตัวเลือกตอนส่งรายงานด้วย'));
    setTimeout(function(){name.focus()},0);return f;
  }
  /* "+ หมวดใหม่": a work group comes into being with its first sub-item */
  function addGroupForm(){
    var f=el('form',{class:'qa-card qa-addsub',style:'margin:4px;padding:10px;display:flex;flex-direction:column;gap:8px'});
    var dl=el('datalist',{id:'qa-grp-names'});QCU.ZCAT.main.forEach(function(x){dl.appendChild(el('option',{value:x}))});
    var gn=el('input',{list:'qa-grp-names','aria-label':'ชื่อหมวดงาน',placeholder:'เช่น งานภายนอก',class:'qa-in'}),name=el('input',{'aria-label':'ชื่อข้อย่อยแรก',placeholder:'เช่น ถนนและที่จอดรถ',class:'qa-in'});
    var ok=el('button',{type:'submit',class:'qa-btn pri',style:'flex:1'},'เพิ่มหมวด'),cn=el('button',{type:'button',class:'qa-btn'},'ยกเลิก'),warn=el('span',{class:'qa-warn',role:'alert',hidden:true});
    cn.addEventListener('click',function(){addingCh=false;renderSide()});
    f.addEventListener('submit',function(e){e.preventDefault();var g=QCU.ZCAT.norm(gn.value),v=name.value.trim();if(!gn.value.trim()){gn.focus();return}if(!v){name.focus();return}addSub(v,g,ok,warn)});
    f.append(el('label',{class:'qa-field'},el('span',null,'ชื่อหมวดงาน'),gn,dl),el('label',{class:'qa-field'},el('span',null,'ข้อย่อยแรก'),name),warn,el('div',{style:'display:flex;gap:8px'},ok,cn));
    setTimeout(function(){gn.focus()},0);return f;
  }
  /* channel names are the project's zones: keep the location picker of the form in step */
  /* the report form picks locations from 'qc-zones:<project>': keep it in step with the zone channels
     (online, zones live as channels; the form used to show none — found in the live test) */
  function zonesToForm(){var p=M.projects.filter(function(x){return x.id===M.project})[0];if(!p)return;
    var z=M.channels.filter(function(c){return c.kind==='zone'}).map(function(c){return c.name});if(!z.length)return;
    var cur=lsJ('qc-zones:'+p.name,[]);z.forEach(function(n){if(cur.indexOf(n)<0)cur.push(n)});lsSJ('qc-zones:'+p.name,cur)}
  function syncZones(add){
    var p=M.projects.filter(function(x){return x.id===M.project})[0];if(!p)return;
    var z=M.channels.filter(function(c){return c.kind==='zone'}).map(function(c){return c.name});if(add&&z.indexOf(add)<0)z.push(add);
    try{localStorage.setItem('qc-zones:'+p.name,JSON.stringify(z))}catch(e){}
    if(ONLINE&&window.__qcOnline&&window.__qcOnline.saveZones&&can('ch_manage'))window.__qcOnline.saveZones(p.name,z).catch(function(){});
  }
  function renderNav(){
    navEl.textContent='';
    var t=tasks(),cur=route.name;
    function item(h,key,label,icon,n){var on=cur===key||(key==='home'&&(cur==='c'||cur==='t'));
      var a=el('a',{href:h,'aria-current':on?'page':null},el('span',{style:'position:relative;display:flex'},ic(icon,26),n?el('span',{class:'qa-badge'},String(n)):null),label);return a}
    var fab=el('button',{type:'button',class:'qa-fab','aria-label':'สร้าง: ตรวจงาน หรือ บันทึก'},ic('plus',26),el('span',null,'สร้าง'));   /* P1-8: the one entry for every form */
    fab.addEventListener('click',function(){newReport(route.name==='c'?route.args[0]:null)});
    var chatN=chatOn()?chatRooms().reduce(function(n,c){return n+unreadOf(c.id)},0):0;
    var onChat=cur==='chat'||(cur==='c'&&(function(){var c=chById(route.args[0]);return c&&c.kind!=='zone'})());
    var chatA=chatOn()?item('#/chat','chat','แชท','chat',chatN):null;if(chatA&&onChat)chatA.setAttribute('aria-current','page');
    var homeA=item('#/','home','โครงการ','home');if(onChat)homeA.removeAttribute('aria-current');
    /* P3-14/15: “วันนี้” takes the place of “งานของฉัน” (its lists are one tap away from there, and under “ฉัน”);
       the report button only for people who write reports (a contractor sees 4 tabs) */
    navEl.append.apply(navEl,[item('#/today','today','วันนี้','cal',MODX.todayCount()||0),homeA,MODX.menuOn('#/new')?fab:null,
      chatA||item('#/noti','noti','แจ้งเตือน','bell',t.fix.length+t.re.length+t.req.length||0),item('#/me','me','ฉัน','user')].filter(Boolean));
  }

  /* ---------- router ---------- */
  var VIEWS={};
  /* what the screen is drawn from: background refreshes that change none of it do not redraw (stability) */
  var lastSig='';
  function modelSig(){try{return JSON.stringify([location.hash,M.project,M.preview&&M.preview.name,M.perms,M.channels.map(function(c){return [c.id,c.name,c.hold,c.category,c.position,c.level]}),M.unread,
    M.docs.map(function(d){return [d.id,d.data.updatedAt||'',d.data.status||'',(d.data.items||[]).length]}),
    M.items.map(function(x){return [x.doc.id,x.it.id,x.st.k,x.it.asg||'',x.it.due||'',x.it.rres||'',x.ch]}),
    (window.__qcOnline&&window.__qcOnline.requests?(window.__qcOnline.requests()||[]).map(function(r){return r.id+r.status}):0),window.__qcOnline&&window.__qcOnline.rt?window.__qcOnline.rt():''])}catch(e){return String(Math.random())}}
  /* scroll positions inside the view survive a redraw of the same page (async views get them back when they fill) */
  function keepScroll(){var out=[];mainEl.querySelectorAll('.qa-scroll,.qp').forEach(function(n,i){out.push([i,n.scrollTop,n.scrollLeft])});return out}
  function putScroll(list){if(!list.length)return;var tries=0;
    (function again(){var ns=mainEl.querySelectorAll('.qa-scroll,.qp'),done=true;
      list.forEach(function(x){var n=ns[x[0]];if(!n){done=false;return}if(n.scrollHeight<x[1]+n.clientHeight-2&&x[1]>0)done=false;n.scrollTop=x[1];n.scrollLeft=x[2]});
      if(!done&&tries++<8)setTimeout(again,120)})()}
  function render(soft){
    if(!root||root.hidden)return;
    route=parse();
    try{rebuild()}catch(e){try{console.error(e)}catch(x){}}
    var sig=modelSig();
    if(soft&&sig===lastSig&&mainEl.children.length){return}
    lastSig=sig;planAutoSoon();
    var sameView=route.name===sticky.name&&route.args.join('/')===sticky.args,scrolls=sameView?keepScroll():[];
    if(M.project!==M._chFor){M._chFor=M.project;reloadAll();}
    root.classList.toggle('qa-home',route.name==='home');
    renderRail();renderSide();renderNav();
    var v=VIEWS[route.name]||VIEWS.home;
    var keep=mainEl.scrollTop;
    mainEl.textContent='';asideEl.textContent='';asideEl.hidden=true;liveFeed=null;
    if(M.preview){var pb=el('div',{class:'qa-note warn',style:'margin:8px;display:flex;gap:8px;align-items:center'},el('span',{style:'flex:1'},'กำลังดูแอปในฐานะยศ “'+M.preview.name+'”'+(ONLINE?'':' · โหมดออฟไลน์: ทุกรายงานเป็นของคุณ ปุ่มของเจ้าของรายงานจึงยังเห็น')));
      var px=el('button',{type:'button',class:'qa-btn sm'},'กลับเป็นตัวเอง');px.addEventListener('click',function(){var hadFirm=M.preview&&M.preview.firm;M.preview=null;if(hadFirm)rebuild();render()});pb.appendChild(px);mainEl.appendChild(pb)}
    try{MODX.sampleBar()}catch(e){}   /* P3-16: a sample project wears a “ตัวอย่าง” band with its delete button on every page */
    try{v.apply(null,route.args)}catch(e){mainEl.appendChild(el('p',{class:'qa-empty'},'แสดงหน้านี้ไม่สำเร็จ: '+(e&&e.message)));try{console.error(e)}catch(x){}}
    mountQuick();
    if(sameView){mainEl.scrollTop=keep;putScroll(scrolls)}
    sticky={name:route.name,args:route.args.join('/')};
    startCard();
    try{tplPending()}catch(e){}
    if(route.name==='home'||route.name==='overview')offlineCard();
  }
  /* P2-12: the floating camera of a sub-item (pwa-quick.js): photo → result + note → that day's draft report of the sub-item */
  function mountQuick(){
    if(!window.QCQuick||route.name!=='c'||!can('ins_create'))return;
    var c=chById(route.args[0]),p=M.projects.filter(function(x){return x.id===M.project})[0];if(!c||c.kind!=='zone'||c.virtual||!p)return;
    window.QCQuick.mount(mainEl,{zone:c.name,zid:ONLINE&&!M.legacy?c.id:'',project:p.name,
      open:function(id,iid){openDoc(id,iid)},flash:flash})}
  /* item 6: reports made in offline mode on this device → offer to copy them into this project (once per report) */
  var offShown='';
  function offlineCard(){
    var O=window.__qcOnline;if(!ONLINE||!O||!O.offlineDrafts||!M.project||!(O.role&&(O.role()==='pm'||O.role()==='foreman')))return;
    var at=mainEl;O.offlineDrafts().then(function(list){
      if(!list.length||mainEl!==at||!(route.name==='home'||route.name==='overview')||document.getElementById('qa-offcard'))return;
      var card=el('div',{class:'qa-note',id:'qa-offcard',role:'region','aria-label':'รายงานจากโหมดออฟไลน์',style:'margin:8px;display:flex;flex-direction:column;gap:8px'});
      card.appendChild(el('b',null,'มีรายงานที่ทำไว้ในโหมดออฟไลน์ของเครื่องนี้ '+list.length+' ฉบับ'));
      card.appendChild(el('span',null,list.slice(0,4).map(function(x){return x.title+(x.date?' ('+x.date+')':'')+' · '+x.n+' รายการ'}).join(' / ')+(list.length>4?' …':'')));
      card.appendChild(el('span',{class:'qa-sm'},'คัดลอกเข้าโครงการนี้แล้วจะส่งขึ้นเซิร์ฟเวอร์พร้อมรูป · ฉบับในโหมดออฟไลน์ยังอยู่เหมือนเดิม'));
      var go=el('button',{type:'button',class:'qa-btn pri',id:'qa-adopt'},'คัดลอกเข้าโครงการ “'+((M.projects.filter(function(p){return p.id===M.project})[0]||{}).name||'')+'”');
      go.addEventListener('click',function(){go.disabled=true;go.textContent='กำลังคัดลอก…';
        O.adoptOffline().then(function(n){card.remove();flash('คัดลอกรายงานจากโหมดออฟไลน์ '+n+' ฉบับเข้าโครงการแล้ว');refresh()},function(e){go.disabled=false;go.textContent='ลองอีกครั้ง';flash((e&&e.message)||'คัดลอกไม่สำเร็จ')})});
      card.appendChild(go);
      if(offShown!==M.project)offShown=M.project;
      mainEl.insertBefore(card,mainEl.firstChild);
    },function(){});
  }
  /* review 3.2: first steps, by role. A small card in the corner until each step is done or it is hidden.
     Steps are remembered on this device per account (and per project for the team step). */
  function startKey(k){return 'qa-start:'+((M.me&&M.me.id)||'me')+':'+k}
  function stGet(k){try{return localStorage.getItem(startKey(k))}catch(e){return null}}
  function stSet(k){try{localStorage.setItem(startKey(k),'1')}catch(e){}}
  function startCard(){
    var old=document.getElementById('qa-start');if(old)old.remove();
    if(stGet('hide')||!M.project||route.name==='welcome'||route.name==='newproject'||M.preview)return;
    var steps=[];
    if(can('ins_create'))steps.push(['report','ส่งรายงานตรวจฉบับแรก','แตะ “+ สร้าง” หรือเปิดโซนแล้วกด “ส่งรายงานในโซนนี้”',function(){newReport(null)}]);
    else steps.push(['tasks','ดูงานที่มอบให้คุณ','รายการที่ต้องแก้และนัดตรวจอยู่ใน “งานของฉัน”',function(){go('#/tasks')}]);
    if(ONLINE)steps.push(['thread','คุยกับทีมในจุดตรวจ','เปิดรายการในรายงาน แล้วพิมพ์คุยกับทีมที่จุดนั้น',function(){var it=M.items.filter(function(x){return x.st.open})[0]||M.items[0];if(it)go('#/t/'+encodeURIComponent(it.doc.id)+'/'+encodeURIComponent(it.it.id));else flash('ยังไม่มีรายการตรวจ · ส่งรายงานก่อน')}]);
    steps.push(['install','ติดตั้งเป็นแอปบนเครื่องนี้','เปิดเร็วจากไอคอน ใช้ได้ทั้งมือถือและคอมพิวเตอร์',function(){go('#/install')}]);
    if(ONLINE&&can('mem_manage'))steps.push(['team','เชิญทีมเข้าโครงการ','เพิ่มคนด้วยอีเมล แล้วเลือกยศ',function(){go('#/members')}]);
    var done=function(k){if(k==='report')return !!stGet('report')||M.docs.length>0&&!ONLINE;if(k==='team')return !!stGet('team:'+M.project)||((W.members&&W.members())||[]).length>1;if(k==='install')return !!stGet('install')||!!(window.__qcInstall&&window.__qcInstall.standalone());return !!stGet(k)};
    var left=steps.filter(function(x){return !done(x[0])});if(!left.length)return;
    var card=el('aside',{id:'qa-start',class:'qa-start','aria-label':'เริ่มใช้งาน'},el('div',{class:'qa-start-h'},el('b',null,'เริ่มใช้งาน · '+(steps.length-left.length)+'/'+steps.length),
      (function(){var x=el('button',{type:'button',class:'qa-ic','aria-label':'ซ่อนคำแนะนำเริ่มใช้งาน'},'×');x.addEventListener('click',function(){stSet('hide');card.remove()});return x})()));
    steps.forEach(function(x){var ok=done(x[0]),r=el('button',{type:'button',class:'qa-start-r'+(ok?' ok':''),disabled:ok?true:null},el('span',{class:'qa-start-c','aria-hidden':'true'},ok?ic('check',14):''),el('span',null,el('b',null,x[1]),ok?null:el('span',null,x[2])));
      if(!ok)r.addEventListener('click',x[3]);card.appendChild(r)});
    /* phones: a small chip that opens the list, so it never sits on top of the page */
    if(route.name==='plan'&&window.innerWidth<700&&!startOpen)return;
    if((window.innerWidth<900||route.name==='plan'||route.name==='overview'||route.name==='matrix')&&!startOpen){card.classList.add('min');var chip=el('button',{type:'button',class:'qa-start-chip','aria-label':'เริ่มใช้งาน เหลือ '+left.length+' ขั้น'},'เริ่มใช้งาน '+(steps.length-left.length)+'/'+steps.length);
      chip.addEventListener('click',function(){startOpen=true;startCard()});card.textContent='';card.appendChild(chip)}
    root.appendChild(card);
  }
  var startOpen=false;
  function header(title,sub,opts){
    opts=opts||{};
    var hd=el('header',{class:'qa-hd'+(opts.navy?' qa-navy':'')});
    var back=el('a',{class:'qa-ib qa-back',href:opts.back||'#/','aria-label':'กลับ'},ic('back',24));
    if(opts.navy)back.style.color='#fff';
    hd.append(back,el('div',{class:'qa-tt'},el('h2',null,title),sub?el('div',{class:'qa-sub'},sub):null));
    (opts.right||[]).forEach(function(r){if(r)hd.appendChild(r)});
    if(route.name!=='help')hd.appendChild(el('a',{class:'qa-ib qa-help-btn',href:'#/help','aria-label':'ช่วยเหลือ',title:'ช่วยเหลือ · ความหมายสถานะ'},'?'));   /* item 26 */
    return hd;
  }
  function scroller(){var s=el('div',{class:'qa-scroll'});return s}

  /* ---------- engine hand-off: open / create reports ---------- */
  var pendingZone=null,pendingTask=null,pendingReq=null,pendingStep=null,pendingNew=false,lastFormId=null,backTo='#/';
  function openDoc(docId,itemId,opts){
    var A=window.__qcActions;if(!A)return;
    backTo=location.hash||'#/';
    var p=docId===((window.__qcForm&&window.__qcForm.cur&&window.__qcForm.cur())||'')?Promise.resolve(window.__qcForm.refreshZones()):A.openRecord(docId);
    return Promise.resolve(p).then(function(){
      setBackLabel();window.__qcHome.go('form');
      setTimeout(function(){
        var n=itemId&&document.querySelector('#items .item[data-id="'+itemId+'"]');
        if(n){n.scrollIntoView({block:'center'});n.classList.add('qa-hl');setTimeout(function(){n.classList.remove('qa-hl')},2500)}
        if(opts&&opts.plan&&window.__qcPlan)window.__qcPlan.open(itemId||null);
      },350);
    });
  }
  /* a report for a plan task: zone, work name and category come from the task (report header shows the link) */
  /* step (optional, P1-7): {wf, stage} — the work form opens straight away at that stage (no form picker) */
  function newReportFor(t,step){var c=t.channel_id&&chById(t.channel_id),ti=taskInfo(t),f=window.QCWF&&(step&&step.wf?window.QCWF.get(step.wf):window.QCWF.get(ti.cat,ti.name));
    pendingTask=ti;newReport(c?c.id:null,false,f?{wf:f.id,stage:step&&step.stage||''}:null);pendingTask=ti;pendingStep=f?{wf:f.id,stage:step&&step.stage||''}:null}
  /* item 7 / A1: "เริ่มตรวจ" on an inspection request → a new report linked to it (and to its plan task / zone when known);
     a request whose work category has a work form opens that form at the request's stage, without the picker */
  function reportForRequest(r){
    var f=window.QCWF&&window.QCWF.get(r.cat,r.title);
    var go=function(t){var tf=!f&&t&&window.QCWF?window.QCWF.get(taskInfo(t).cat,taskInfo(t).name):null,wf=f||tf,step=wf?{wf:wf.id,stage:window.QCWF.stageFor(wf,r.title||'')||''}:null;
      pendingReq=r;if(t)newReportFor(t,step);else{var z=chByZoneName(r.loc);newReport(z?z.id:null,false,step)}pendingReq=r};
    if(r.task_id&&planOn())planData().then(function(D){go(D.ts.filter(function(t){return t.id===r.task_id})[0]||null)},function(){go(null)});
    else go(null);
  }
  function chByZoneName(loc){loc=(loc||'').trim();if(!loc)return null;
    return (M.channels||[]).filter(function(c){return c.kind==='zone'&&!c.virtual&&(loc===c.name||loc.indexOf(c.name+' ')===0||loc.indexOf(c.name+'·')===0)})[0]||null}
  function newReport(chId,quick,step){
    stSet('report');
    var c=chId&&chById(chId);pendingZone=c&&c.kind==='zone'&&!c.virtual?c.name:null;pendingNew=true;backTo=location.hash||'#/';
    lastFormId=window.__qcForm&&window.__qcForm.cur&&window.__qcForm.cur();
    setBackLabel();
    pendingStep=step&&step.wf?step:null;
    if(pendingStep&&window.__qcHome&&window.__qcHome.start&&window.__qcHome.start('wf:'+pendingStep.wf))return;
    if(quick&&window.__qcHome&&window.__qcHome.quick&&window.__qcHome.quick())return;
    if(window.__qcHome&&window.__qcHome.picker)window.__qcHome.picker();
  }
  /* the home-screen shortcut “รายงานใหม่” (manifest) lands here: the last form, straight away */
  VIEWS['new']=function(){try{history.replaceState(null,'','#/')}catch(e){}route={name:'home',args:[]};VIEWS.home();setTimeout(function(){newReport(null,true)},0)};
  /* after a new report opens from a channel: its first location starts with the channel's zone */
  function fillZone(){
    if(!pendingZone&&!pendingTask&&!pendingReq&&!pendingNew)return;
    var id=window.__qcForm&&window.__qcForm.cur&&window.__qcForm.cur();if(!id||id===lastFormId)return;
    var z=pendingZone,pt=pendingTask,rq=pendingReq,ps=pendingStep,pendingStage=ps&&ps.stage;pendingZone=null;pendingTask=null;pendingReq=null;pendingStep=null;pendingNew=false;
    setTimeout(function(){
      /* every new report started in a project belongs to it (a plain "+ รายงาน" too, not only one opened from a zone or task):
         the project first, so the zones, checklist criteria and plan of that project apply to what follows */
      var proj=M.projects.filter(function(x){return x.id===M.project})[0],pf=/** @type {HTMLInputElement} */(document.getElementById('m-project'));
      if(proj&&pf&&!pf.value){pf.value=proj.name;pf.dispatchEvent(new Event('input',{bubbles:true}))}
      if(rq&&window.__qcForm&&window.__qcForm.setReq){window.__qcForm.setReq(rq,pt||null);if(rq.loc||pt)z=null}   /* A1: request + its task in one step */
      else if(pt&&window.__qcForm&&window.__qcForm.setTask){window.__qcForm.setTask(pt,ps&&window.QCWF?{wf:window.QCWF.get(ps.wf),stage:pendingStage||''}:null);z=null}
      else if(ps&&window.__qcForm&&window.__qcForm.setForm){window.__qcForm.setForm(ps.wf,pendingStage||'',z||'');z=null}   /* P1-7: a step of the sub-item page */
      var t=/** @type {HTMLTextAreaElement} */(document.querySelector('#items .item textarea[aria-label="ตำแหน่ง"]'));
      if(z&&t&&!t.value.trim()){t.value=z+' · ';t.dispatchEvent(new Event('input',{bubbles:true}))}
    },250);
  }
  var backBar=null;
  function setBackLabel(){
    if(!backBar)return;var h=backTo,lbl='กลับ';
    var m=/^#\/c\/(.+)$/.exec(h),c=m&&chById(decodeURIComponent(m[1]));
    if(c)lbl='กลับไป '+c.name;else if(/^#\/t\//.test(h))lbl='กลับไปแชทจุดตรวจ';else if(/^#\/tasks/.test(h))lbl='กลับไปงานของฉัน';else lbl='กลับไปหน้าโครงการ';
    backBar.querySelector('button').lastChild.textContent=lbl;
  }

  /* ---------- views: project home (phone shows the sidebar) ---------- */
  /* delighter: greet by name with today's short list instead of a bare menu */
  function greeting(){var h=new Date().getHours(),t=tasks(),me=(M.me&&M.me.name)||'';
    var nm=me.split(/\s+/)[0],part=h<12?'สวัสดีตอนเช้า':h<17?'สวัสดีตอนบ่าย':'สวัสดีตอนเย็น';
    var today_=(t.req||[]).filter(function(r){return String(r.at||r.scheduled_at||'').slice(0,10)===today()}).length,my=(t.mine||[]).length,late=(t.late||[]).length;
    var parts=[];if(today_)parts.push('วันนี้มีนัดตรวจ '+today_+' จุด');if(my)parts.push('งานค้างของคุณ '+my+' รายการ');if(late)parts.push('เลยกำหนด '+late);
    return el('div',{class:'qa-greet',id:'qa-greet'},el('b',null,part+(nm?' คุณ'+nm:'')),el('span',null,parts.length?parts.join(' · '):'วันนี้ไม่มีงานค้าง · พร้อมเริ่มงานได้เลย'))}
  VIEWS.home=function(){
    var first=M.channels.filter(function(c){return c.kind==='zone'})[0];
    /* big screen: the project overview first (review #10); the zones stay one click away in the sidebar */
    if(window.innerWidth>=900&&first){location.replace(VIEWS.overview?'#/overview':'#/c/'+encodeURIComponent(first.id));return}
    mainEl.appendChild(greeting());
    mainEl.appendChild(el('p',{class:'qa-empty'},'เลือกชั้นหรือโซนเพื่อดูรายงานและคุยกับทีม'));
  };

  /* ---------- view: me hub (M34) ---------- */
  function row(href,icon,label,detail,onclick){
    var a=el(href?'a':'button',href?{class:'qa-row',href:href}:{class:'qa-row',type:'button'},el('span',{class:'qa-ico'},ic(icon,20)),el('span',{class:'qa-rt'},el('b',null,label),detail?el('span',null,detail):null),ic('chev',20));
    if(onclick)a.addEventListener('click',onclick);return a;
  }
  function group(title,rows){var w=el('div',null);w.appendChild(el('div',{class:'qa-sec'},el('span',null,title)));var c=el('div',{class:'qa-card'});rows.forEach(function(r){if(r)c.appendChild(r)});w.appendChild(c);return w}
  function prefSwitch(key,label,sub){
    var on=localStorage.getItem(key)==='1';
    var b=el('button',{type:'button',role:'switch',class:'qa-sw','aria-checked':on?'true':'false','aria-label':label});
    b.addEventListener('click',function(){on=!on;localStorage.setItem(key,on?'1':'0');b.setAttribute('aria-checked',on?'true':'false');applyPrefs()});
    return el('div',{class:'qa-row',style:'cursor:default'},el('span',{class:'qa-ico'},ic(key==='qa-sun'?'sun':'doc',20)),el('span',{class:'qa-rt'},el('b',null,label),el('span',null,sub)),b);
  }
  function applyPrefs(){if(!root)return;root.classList.toggle('sun',localStorage.getItem('qa-sun')==='1');root.classList.toggle('big',localStorage.getItem('qa-big')==='1')}
  VIEWS.me=function(){
    var me=M.me||{};
    var hd=el('header',{class:'qa-hd qa-navy',style:'flex-direction:column;align-items:stretch;gap:12px;padding:16px'});
    hd.append(el('div',{style:'display:flex;align-items:center;gap:12px'},el('span',{class:'qa-av',style:'width:56px;height:56px;border-radius:28px;font-size:20px;background:'+colorOf(me.id)},ini(me.name)),
      el('div',{class:'qa-tt'},el('h2',{style:'font-size:20px'},me.name||'ฉัน'),el('div',{class:'qa-sub'},roleLine()+' · '+((M.company&&M.company.name)||'')))));
    var sl=el('a',{href:'#/data',style:'min-height:48px;padding:0 12px;border-radius:8px;background:rgba(255,255,255,.1);color:#fff;text-decoration:none;display:flex;align-items:center;gap:10px'},el('span',{style:'width:10px;height:10px;border-radius:5px;background:#7BE0B0'}),el('span',{style:'flex:1;font-size:14px'},syncLine()),ic('chev',18));
    hd.appendChild(sl);mainEl.appendChild(hd);
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    if(!(can('ins_assign')||can('mem_manage'))){var msb=MODX.myScoreBadge&&MODX.myScoreBadge();if(msb)pad.appendChild(msb)}
    /* delighter: my own week, in numbers, without comparing with anyone */
    (function(){var td=today(),from=(function(){var x=new Date(td+'T00:00:00');x.setDate(x.getDate()-6);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')})(),mine=M.items.filter(function(x){var d=String((x.doc.data.meta||{}).date||'');return isMine(x.doc)&&d>=from&&d<=td&&x.it.res});
      var closed=M.items.filter(function(x){return isMine(x.doc)&&x.st.k==='closed'&&String(x.it.rdate||'')>=from});
      if(!mine.length&&!closed.length)return;
      pad.appendChild(el('div',{class:'qa-note info',id:'qa-myweek'},el('b',null,'สัปดาห์นี้ของคุณ: '),'ตรวจ '+mine.length+' จุด · ผ่านตั้งแต่รอบแรก '+mine.filter(function(x){return x.it.res==='ok'}).length+' จุด · ปิดงานหลังตรวจซ้ำ '+closed.length+' จุด'))})();
    var thv=lsJ('qa-theme',''),thb=el('button',{type:'button',class:'qa-btn sm',id:'qa-theme'},'ธีม: '+(THEMES.filter(function(t){return t[0]===thv})[0]||THEMES[0])[1]);
    thb.addEventListener('click',function(){var i=THEMES.findIndex(function(t){return t[0]===lsJ('qa-theme','')});var n=THEMES[(i+1)%THEMES.length];lsSJ('qa-theme',n[0]);applyTheme();thb.textContent='ธีม: '+n[1]});
    var snd=el('label',{class:'qa-sm',style:'display:flex;gap:6px;align-items:center'},el('input',{type:'checkbox',id:'qa-sound',checked:(function(){try{return localStorage.getItem('qc-sound')==='on'}catch(e){return false}})()?true:null}),'เสียงสั้นๆ เมื่อรายงานผ่านครบทุกรายการ');
    snd.querySelector('input').addEventListener('change',function(e){try{localStorage.setItem('qc-sound',e.target.checked?'on':'off')}catch(x){}});
    pad.appendChild(el('div',{class:'qa-card',style:'padding:10px 14px;display:flex;gap:12px;flex-wrap:wrap;align-items:center'},thb,snd));
    /* item 26: features people miss — one card, each a link, hidden once dismissed */
    if(!lsJ('qa-discover-off',false)){var dz=el('div',{class:'qa-card',id:'qa-discover',style:'padding:12px 16px;display:flex;flex-direction:column;gap:6px'},el('b',null,'ฟีเจอร์ที่อาจยังไม่รู้'));
      [['#/search','ค้นหา + ตัวกรองหลายแบบ แล้วส่งออก Excel เฉพาะที่เลือก'],['#/drawings','แผนผังจุดค้างบนแบบ (รวมทุกรายงาน)'],planOn()&&can('pl_edit')?['#/plan','นำเข้าแผนจาก MS Project / Excel (ปุ่ม “นำเข้า”)']:null,
        (can('ins_assign')||can('mem_manage'))?['#/weekly','สรุปประจำสัปดาห์สำหรับผู้บริหาร']:null,can('mem_manage')?['#/members','เชิญด้วยลิงก์ / QR · ดูแอปแบบผู้รับเหมา']:null,['#/help','ความหมายสถานะและวิธีใช้ตามบทบาท']]
        .forEach(function(x){if(x)dz.appendChild(el('a',{href:x[0],class:'qa-sm',style:'color:var(--qa-link,#2F5D9A);display:inline-flex;align-items:center;gap:4px'},ic('chev',14),x[1]))});
      var hx=el('button',{type:'button',class:'qa-btn sm ghost',style:'align-self:flex-start'},'ซ่อนการ์ดนี้');hx.addEventListener('click',function(){lsSJ('qa-discover-off',true);dz.remove()});dz.appendChild(hx);pad.appendChild(dz)}
    /* P3-15: every page the main menu hides for a role is still here */
    pad.appendChild(group('งานของฉัน',[row('#/today','cal','วันนี้','สิ่งที่ต้องทำวันนี้ตามบทบาท'),row('#/tasks','list','งานของฉัน','ต้องแก้ · รอตรวจซ้ำ · เลยกำหนด · ยังไม่มอบหมาย'),
      ONLINE?row('#/tasks/req','clipboard-check','ใบขอตรวจ','ขอตรวจ / นัดตรวจ H และ W'):null]));
    pad.appendChild(group('งานและเอกสาร',[row(null,'doc','คลังเอกสาร','ทุกฉบับ · ค้นหา · เลือกหลายฉบับ · ส่งออก',function(){libOpen()}),row('#/cal','cal','นัดตรวจงาน',ONLINE?'ใบขอตรวจ (H/W) และวันครบกำหนดแก้ · ไม่ใช่กำหนดการของแผนงาน':'วันครบกำหนดแก้งาน'),
      row('#/matrix','zone','ตารางสถานะ QC','ชั้น/โซน × หมวดงาน · เห็นทั้งโครงการในหน้าเดียว'),row('#/overview','chart','ภาพรวมโครงการ','ความคืบหน้า · จุดค้าง · จุดหยุดตรวจ'),planOn()?row('#/plan','plan','แผนงาน','แผนหลัก · 3 สัปดาห์ · สัปดาห์นี้'):null,row('#/drawings','drawing','แบบล่าสุด','แบบแปลนที่ใช้ในโครงการนี้'),
      row(null,'doc','รายงานแบบอื่น','แบบฟอร์มสำเร็จรูป / สร้างเอง',function(){if(window.__qcForms)window.__qcForms.library()}),
      row(null,'zip','รับไฟล์ ZIP','งานที่เพื่อนส่งมา',function(){if(window.__qcHome&&window.__qcHome.importZip)window.__qcHome.importZip()})]));
    pad.appendChild(group('เอกสารก่อสร้าง',[row('#/docs','clipboard-check','เอกสารก่อสร้าง','ขออนุมัติวัสดุ · RFI · รายงานประจำวัน · คอนกรีต · ความปลอดภัย · หนังสือ')]));
    var dev=[row('#/data','cloud','ข้อมูลในเครื่องและการส่งให้ทีม',ONLINE?'ข้อมูลอยู่ที่ไหน · สำรอง · ถังขยะ':'สำรองเป็นไฟล์ · ถังขยะ'),prefSwitch('qa-sun','โหมดกลางแดด','สีเข้มขึ้น อ่านง่ายกลางแจ้ง'),prefSwitch('qa-big','ตัวอักษรใหญ่','ทั้งแอป')];
    pad.appendChild(group('เครื่องนี้',dev));
    var acc=[row('#/profile','bell','การแจ้งเตือน · LINE · ตั้งค่า','ชื่อผู้ตรวจ ลายเซ็น และโหมดการใช้งาน'),row('#/company','building','บริษัทและรหัสเข้า',(M.company&&M.company.name)||''),
      row('#/members','people','สมาชิกโครงการ','เพิ่มคนและให้ยศ'),(can('ins_assign')||can('mem_manage'))?row('#/scores','chart','คะแนนผู้รับเหมา','ทันกำหนด · ผ่านรอบแรก · เลยกำหนดค้าง'):null,(can('ins_assign')||can('mem_manage')||can('pl_edit'))?row('#/weekly','doc','สรุปประจำสัปดาห์','สำหรับผู้บริหาร · ตรวจก่อนส่ง · พิมพ์ PDF'):null,(can('*')||!ONLINE)?row('#/roles','shield','ยศและสิทธิ์','ใครทำอะไรได้บ้าง'):null,row('#/install','download','ติดตั้งเป็นแอป','มือถือ แท็บเล็ต Windows Mac'),row('#/help','help','ช่วยเหลือและเริ่มใช้งาน','วิธีใช้ตามบทบาท · อนุญาตกล้อง/แจ้งเตือน')];
    pad.appendChild(group('บัญชี',acc));
    /* P1-9: the rest of the old status-pill menu (online), so nothing is left only there */
    var O=ONLINE&&window.__qcOnline;
    if(O&&O.line){var dueSt=O.dueOn?O.dueOn():'unsupported';
      pad.appendChild(group('ออนไลน์',[row(null,'chat','เชื่อม LINE รับแจ้งเตือน','รับงานที่มอบให้และผลตรวจทาง LINE แม้ปิดแอป',function(){O.line()}),
        dueSt==='unsupported'?null:row(null,'bell','แจ้งเตือนกำหนดแก้ในเครื่องนี้',dueSt==='granted'?'เปิดอยู่ · เตือนวันละครั้ง':dueSt==='denied'?'เครื่องนี้ปิดไว้ · เปิดได้ที่การตั้งค่าเบราว์เซอร์':'ยังไม่เปิด · แตะเพื่อเปิด',
          function(){O.askDue().then(function(p){flash(p==='granted'?'เปิดแจ้งเตือนกำหนดแก้ในเครื่องนี้แล้ว (วันละครั้ง)':p==='denied'?'เครื่องนี้ปิดการแจ้งเตือนไว้ เปิดได้ที่การตั้งค่าเบราว์เซอร์':'ยังไม่ได้เปิดแจ้งเตือน');render()})}),
        row(null,'cloud','สลับไปโหมดออฟไลน์','ใช้คนเดียวในเครื่องนี้ · งานที่รอส่งยังเก็บไว้ในบัญชีนี้',function(){O.toOffline()})]))}
    if(ONLINE&&window.__qcOnline&&window.__qcOnline.signOut){   /* finding 35 */
      var so=el('button',{type:'button',class:'qa-btn ghost',style:'align-self:center;color:var(--qa-bad,#B42318)'},'ออกจากระบบ');
      so.addEventListener('click',function(){window.__qcOnline.signOut()});pad.appendChild(so)}
    pad.appendChild(el('p',{style:'text-align:center;font-size:13px;color:var(--qa-mu)'},'QC App · '+(ONLINE?'โหมดออนไลน์':'โหมดออฟไลน์ (เครื่องนี้)')+(function(){var m=/** @type {HTMLMetaElement} */(document.querySelector('meta[name="qc-build"]'));return m&&m.content&&m.content!=='dev'?' · รุ่น '+m.content:''})()));   /* P0-5: which version this phone runs */
    if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration){var chk=el('button',{type:'button',class:'qa-btn ghost',style:'align-self:center'},'ตรวจหาแอปรุ่นใหม่');
      chk.addEventListener('click',function(){chk.disabled=true;navigator.serviceWorker.getRegistration().then(function(r){return r&&r.update().then(function(){return r})}).then(function(r){chk.disabled=false;flash(r&&(r.installing||r.waiting)?'กำลังโหลดรุ่นใหม่ · จะมีแถบให้แตะเมื่อพร้อม':'ใช้รุ่นล่าสุดอยู่แล้ว')},function(){chk.disabled=false;flash('ตรวจไม่ได้ตอนนี้ · ลองเมื่อมีสัญญาณ')})});pad.appendChild(chk)}
  };
  function libOpen(){var A=window.__qcActions;if(A){A.openList();}}
  VIEWS.profile=function(){
    /* the existing settings sheet (name, signature, mode switch, LINE in online mode) */
    location.replace('#/me');setTimeout(function(){if(window.__qcHome&&window.__qcHome.settings)window.__qcHome.settings()},50);
  };

  /* ---------- view: data & sync (M37) ---------- */
  /* W11 (work order "bluebeam gap", 23 Dec): every checked item of the open project to one Excel sheet — data the customer
   *  can always take away. Items carried to a newer report are left out (their newer copy is listed). ผู้รับเหมา =
   *  the firm (015) of the item or of its assignee, else the assignee's name — the same rule as the contractor scores. */
  function exportProjectItems(){
    var RES={ok:'ผ่าน',fix:'ต้องแก้ไข',bad:'ไม่ผ่าน',na:'ไม่เกี่ยวข้อง'},SEV={minor:'เล็กน้อย',major:'สำคัญ',critical:'วิกฤต'};
    var list=M.items.filter(function(x){return x.st.k!=='carried'&&x.st.k!=='none'});
    if(!list.length){flash('ยังไม่มีจุดตรวจในโครงการนี้');return}
    Promise.resolve(ONLINE&&W.firms?W.firms().catch(function(){return null}):null).then(function(F){
      var fn={},mem=(F&&F.member)||{};((F&&F.firms)||[]).forEach(function(f){fn[f.id]=f.name});
      function who(it){return fn[it.ct]||fn[mem[it.asg]]||(it.asg?(ONLINE?W.nameOf(it.asg):it.asg==='me'?'คุณ':it.asg):'')}
      var rows=[['เลขที่เอกสาร','วันที่ตรวจ','งาน','โซน','ตำแหน่ง','รายการตรวจ','ผล','สถานะ','ความรุนแรง','ผู้รับเหมา','กำหนดแก้','ผลตรวจซ้ำ','วันที่ตรวจซ้ำ','ผู้ตรวจ','หมายเหตุ']]
        .concat(list.map(function(x){var m=x.doc.data.meta||{},it=x.it;
          return [m.docno||'',m.date||'',m.work||'',x.zone||'',it.loc||'',it.chk||'',RES[it.res]||'',x.st.label||'',SEV[it.sev]||'',who(it),it.due||'',RES[it.rres]||'',it.rdate||'',m.inspector||'',it.note||'']}));
      var pj=M.projects.filter(function(p){return p.id===M.project})[0],name=((pj&&pj.name)||'โครงการ').replace(/[^\p{L}\p{M}\p{N} _.-]+/gu,'').trim()||'โครงการ';
      var blob=QCU.xlsx(rows,'จุดตรวจ'),file=name+'_จุดตรวจ_'+today()+'.xlsx';
      QCU.saveBlob(blob,file);
      flash('ส่งออก '+list.length+' จุดแล้ว');
    });
  }
  VIEWS.data=function(){
    mainEl.appendChild(header('ข้อมูลในเครื่องและการส่งให้ทีม',ONLINE?'ออนไลน์ · ทีมเห็นงานเดียวกัน':'ออฟไลน์ · เก็บในเครื่องนี้',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var s=ONLINE&&window.__qcSync?window.__qcSync():null;
    var stat=el('div',{class:'qa-card',style:'padding:12px 14px;display:flex;flex-direction:column;gap:8px'});
    stat.append(el('b',{style:'font-size:16px'},syncLine()),el('span',{style:'font-size:13px;color:var(--qa-mu)'},ONLINE?'ส่งให้ทีมเองทุกครั้งที่มีสัญญาณ · ไม่มีสัญญาณก็ทำงานต่อได้ งานจะขึ้นว่า “รอส่ง”':'ข้อมูลอยู่ในเครื่องนี้เท่านั้น · สำรองเป็นไฟล์อย่างสม่ำเสมอ หรือเปลี่ยนเป็นโหมดออนไลน์เพื่อให้ทีมเห็น'));
    if(ONLINE){var sy=el('button',{type:'button',class:'qa-btn'},ic('refresh',18),'ส่งตอนนี้');sy.addEventListener('click',function(){window.__qcOnline.sync();flash('กำลังส่ง…');setTimeout(refresh,1500)});stat.appendChild(sy)}
    /* P1-9: from the old status-pill menu — sign in again when the session ran out; recheck conflicts */
    if(ONLINE&&s&&s.state==='auth'&&window.__qcOnline.relogin){var rl=el('button',{type:'button',class:'qa-btn pri',id:'qa-relogin'},'เข้าสู่ระบบใหม่');rl.addEventListener('click',function(){window.__qcOnline.relogin()});
      stat.append(el('span',{style:'font-size:14px;color:var(--qa-bad,#B42318)'},'การเข้าสู่ระบบหมดอายุ · งานที่ทำไว้ยังอยู่ในเครื่องครบ '+(s.pending||0)+' รายการ และจะส่งหลังเข้าสู่ระบบใหม่'),rl)}
    if(ONLINE&&s&&s.conflicts)stat.appendChild(el('span',{style:'font-size:14px'},'ผลตรวจซ้ำชนกับคนอื่น '+s.conflicts+' รายการ: ระบบใช้ผลที่ถึงก่อน ผลของคุณเก็บไว้ในประวัติ'));
    pad.appendChild(stat);
    /* problem log: copy and send to whoever looks after the app */
    var log=window.QCU&&QCU.errLog?QCU.errLog():[];
    var lg=el('div',{class:'qa-card',style:'padding:12px 14px;display:flex;flex-direction:column;gap:6px'},el('b',null,'บันทึกปัญหา'),
      el('span',{style:'font-size:13px;color:var(--qa-mu)'},log.length?'มีข้อผิดพลาด '+log.length+' ครั้ง ล่าสุด '+fmtDate(log[log.length-1].t)+' · คัดลอกแล้วส่งให้ผู้ดูแลแอป':'ยังไม่มีข้อผิดพลาด'));
    if(log.length){var cp=el('button',{type:'button',class:'qa-btn sm'},'คัดลอกบันทึกปัญหา');cp.addEventListener('click',function(){var t=JSON.stringify({ua:navigator.userAgent,at:new Date().toISOString(),log:log},null,1);
      (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){flash('คัดลอกแล้ว')},function(){flash('คัดลอกไม่ได้')})});lg.appendChild(cp)}
    pad.appendChild(lg);
    /* where each kind of data lives */
    var nDocs=M.docs.filter(isMine).length,nPh=0,nBin=0;M.docs.filter(isMine).forEach(function(d){(d.data.items||[]).forEach(function(it){nPh+=(it.before||[]).length+(it.after||[]).length});nBin+=(d.data.bin||[]).length});
    var q=W.pendingMessages?W.pendingMessages():0,pend=s?s.pending:0;
    var rowsD=[['รายงานตรวจงานของคุณ',nDocs+' ฉบับ',ONLINE?(pend?'รอส่ง '+pend:'บนระบบ'):'ในเครื่องนี้',ONLINE&&!pend],
      ['รูปถ่าย',nPh+' รูป',ONLINE?'บนระบบ':'ในเครื่องนี้',ONLINE],
      ['ข้อความคุยกับทีม',q?'รอส่ง '+q:'—',ONLINE?(q?'รอส่ง':'บนระบบ'):'ในเครื่องนี้',ONLINE&&!q],
      ['รายงานแบบอื่น',ONLINE&&s&&s.forms?(s.forms.ready?'ส่งให้ทีมได้':'ยังอยู่ในเครื่องนี้'):'—',ONLINE&&s&&s.forms&&s.forms.ready?'บนระบบ':'ในเครื่องนี้',ONLINE&&s&&s.forms&&s.forms.ready],
      ['รายการที่ถูกลบ (กู้คืนได้ 30 วัน)',nBin+' รายการ',ONLINE?'บนระบบ':'ในเครื่องนี้',ONLINE]];
    var tb=el('div',{class:'qa-card'});
    rowsD.forEach(function(r){tb.appendChild(el('div',{class:'qa-row',style:'cursor:default'},el('span',{class:'qa-rt'},el('b',{style:'font-size:15px'},r[0]),el('span',null,r[1])),el('span',{class:'qa-pill '+(r[3]?'qa-p-ok':'qa-p-fix')},r[2])))});
    pad.append(el('div',{class:'qa-sec'},el('span',null,'ข้อมูลของคุณเก็บไว้ที่ไหน')),tb);
    pad.appendChild(group('ไฟล์และถังขยะ',[row(null,'zip','สำรองข้อมูลเป็นไฟล์ (ZIP)','รายงาน รูป แบบฟอร์ม และโซน',function(){var A=window.__qcActions;if(A&&A.exportBackup)A.exportBackup()}),
      can('mem_manage')?row(null,'doc','ส่งออกจุดตรวจทั้งโครงการ (Excel)','ทุกจุดที่ลงผลแล้ว ทุกสถานะ · เปิดใน Excel ได้',exportProjectItems):null,
      row(null,'trash','ถังขยะ','เอกสารที่ลบ · กู้คืนได้ 30 วัน',function(){var A=window.__qcActions;if(A&&A.openTrash)A.openTrash()}),
      row(null,'doc','เปิดหน้าสำรอง/นำเข้าแบบเต็ม','ไฟล์ที่เพื่อนส่งมา · ความครบของข้อมูล',function(){if(window.__qcHome&&window.__qcHome.backup)window.__qcHome.backup()})]));
  };

  /* ---------- view: calendar (M38 / D-Calendar) ---------- */
  VIEWS.cal=function(dayArg){
    var base=new Date();base.setHours(0,0,0,0);var dow=(base.getDay()+6)%7;var mon=new Date(base.getTime()-dow*864e5);
    var sel=dayArg||QCU.today();
    mainEl.appendChild(header('นัดตรวจงาน',mon.toLocaleDateString('th-TH',{month:'long',year:'numeric'}),{back:'#/me',right:[ONLINE?(function(){var b=el('button',{type:'button',class:'qa-ib','aria-label':'ขอตรวจ / นัดตรวจใหม่'},ic('plus'));b.addEventListener('click',function(){window.__qcOnline.requestForm({})});return b})():null]}));
    var ev={};
    function add(day,o){(ev[day]=ev[day]||[]).push(o)}
    if(ONLINE&&window.__qcOnline.requests)(window.__qcOnline.requests()||[]).forEach(function(r){if(r.status==='cancelled')return;var d=QCU.today.call?String(r.scheduled_at).slice(0,10):'';
      var dl=new Date(r.scheduled_at);d=dl.getFullYear()+'-'+String(dl.getMonth()+1).padStart(2,'0')+'-'+String(dl.getDate()).padStart(2,'0');
      add(d,{time:fmtTime(r.scheduled_at),title:r.title,sub:'ขอโดย '+W.nameOf(r.requested_by)+' · ผู้ตรวจ '+W.nameOf(r.inspector_id),tag:r.hold||'',state:r.status==='requested'?'รอรับนัด':r.status==='accepted'?'รับนัดแล้ว':r.status==='passed'?'ผ่าน':'ไม่ผ่าน',href:'#/tasks/req'})});
    M.items.forEach(function(x){if(x.st.open&&x.it.due)add(x.it.due,{time:'ครบกำหนด',title:itemTitle(x.it),sub:(x.zone?'#'+x.zone:'')+(x.it.asg?' · '+W.nameOf(x.it.asg):''),state:x.st.label,href:'#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(x.it.id)})});
    var strip=el('div',{role:'tablist','aria-label':'วันในสัปดาห์',style:'padding:10px 8px;background:var(--qa-card);border-bottom:1px solid var(--qa-bd);display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px'});
    var WD=['จ','อ','พ','พฤ','ศ','ส','อา'];
    for(var i=0;i<7;i++){(function(i){var d=new Date(mon.getTime()+i*864e5),k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),on=k===sel,has=!!ev[k];
      var b=el('a',{role:'tab',href:'#/cal/'+k,'aria-selected':on?'true':'false','aria-label':d.toLocaleDateString('th-TH',{weekday:'long',day:'numeric',month:'short'})+(has?' มี '+ev[k].length+' รายการ':''),
        style:'min-height:64px;border-radius:8px;text-decoration:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;'+(on?'background:var(--qa-on-bg);color:var(--qa-on-tx)':'color:var(--qa-tx)')},
        el('span',{style:'font-size:13px'},WD[i]),el('b',{style:'font-size:18px'},String(d.getDate())),el('span',{style:'width:6px;height:6px;border-radius:3px;background:'+(has?(on?'var(--qa-on-tx)':'var(--qa-blu)'):'transparent')}));
      strip.appendChild(b)})(i)}
    mainEl.appendChild(strip);
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var list=ev[sel]||[];
    pad.appendChild(el('h3',{style:'margin:0 4px;font-size:15px;color:var(--qa-mu)'},new Date(sel).toLocaleDateString('th-TH',{weekday:'long',day:'numeric',month:'short'})+' · '+list.length+' รายการ'));
    list.forEach(function(e){pad.appendChild(el('a',{class:'qa-task',href:e.href,style:'border-left-color:var(--qa-blu)'},el('span',{class:'qa-pill qa-p-re'},e.time+' · '+e.state),el('b',null,e.title),el('span',{class:'m'},el('span',null,e.sub),el('span',null,''))))});
    if(!list.length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีนัดตรวจหรือกำหนดส่งงานวันนี้'));
    pad.appendChild(el('p',{style:'font-size:13px;color:var(--qa-mu)'},'H = จุดหยุดตรวจ ขั้นต่อไปเริ่มไม่ได้จนกว่าจะผ่าน · W = จุดเชิญตรวจ ไม่มาตามนัดทำต่อได้'));
  };

  /* ---------- view: drawings (M13 / D-Drawings) ---------- */
  /* the full drawing set (pwa-drawset.js, loaded on first use): import a whole PDF set, sorted by discipline › floor
   *  after a person confirms; kept on this device. Sheets from the set are added to a report from its plan editor. */
  function drawsetLib(){return window.QCDrawset?Promise.resolve(window.QCDrawset):new Promise(function(ok,no){var s=document.createElement('script');s.src='./pwa-drawset.js';
    s.onload=function(){window.QCDrawset?ok(window.QCDrawset):no(new Error('drawset'))};s.onerror=function(){no(new Error('โหลดตัวอ่านแบบไม่ได้ · ต้องมีสัญญาณครั้งแรก'))};document.head.appendChild(s)})}
  function drawsetKey(){var O=window.__qcOnline,pj=M.projects.filter(function(p){return p.id===M.project})[0];var id=O&&O.project&&O.project();if(id)return String(id);
    return drawsetKeyOf((pj&&pj.name)||M.project)}
  /* offline a set imported before the project had a name is under 'default': the first (only) project takes it over and keeps it */
  function drawsetKeyOf(name){var k=String(name||'').trim()||'default';
    try{if(localStorage.getItem('qc-drawset-alias:'+k))return 'default';
      if(k!=='default'&&M.projects.length===1&&!localStorage.getItem('qc-drawset-has:'+k)&&localStorage.getItem('qc-drawset-has:default')){localStorage.setItem('qc-drawset-alias:'+k,'1');return 'default'}}catch(e){/* none */}return k}
  function drawsetCount(){try{return +localStorage.getItem('qc-drawset-has:'+drawsetKey())||0}catch(e){return 0}}
  /* the project's sheet picker. ctx: {work: category or list, level: QCU.FLOOR level, title, multi}; each sheet shows its open items */
  function drawsetPick(ctx){ctx=ctx||{};var key=drawsetKey();return drawsetLib().then(function(D){return D.pick({project:key,work:ctx.work,floor:D.floorKey(ctx.level),title:ctx.title,multi:ctx.multi,
    info:function(s){var n=defectsOn(D.label(s).slice(0,60)).filter(function(p){return p.x.st.open}).length;return n?'จุดค้าง '+n:''}}).then(function(l){return {lib:D,key:key,sheets:l||[]}})})}
  /* look at drawings: pick, then open */
  function drawsetView(ctx){return drawsetPick(ctx).then(function(r){if(r.sheets[0])r.lib.view(r.key,r.sheets[0])}).catch(function(e){flash((e&&e.message)||'เปิดชุดแบบไม่สำเร็จ')})}
  /* chosen sheets as image files, for attachments */
  function drawsetFiles(ctx){return drawsetPick(ctx).then(function(r){return r.sheets.reduce(function(p,s){return p.then(function(a){return r.lib.renderSheet(r.key,s,2600).then(function(b){return a.concat(b)})})},Promise.resolve([]))})}
  function drawsetCard(){var box=el('div',{class:'qa-ds',style:'margin-bottom:12px;display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--qa-bd);border-radius:12px;background:var(--qa-card)'});
    var n=drawsetCount();
    box.appendChild(el('b',null,'ชุดแบบทั้งเล่ม'+(n?' · '+n+' แผ่น':'')));
    var sub=el('span',{class:'qa-sm'},n?'คัดแยกตามหมวด › ชั้นแล้ว · เก็บในเครื่องนี้':'ใส่ไฟล์ PDF แบบทั้งเล่ม ระบบอ่านเลขแบบและคัดแยกตามหมวดงานให้ · เก็บในเครื่องนี้');box.appendChild(sub);
    var row=el('div',{style:'display:flex;gap:8px;flex-wrap:wrap'});box.appendChild(row);
    function btn(t,pri,fn){var b=el('button',{type:'button',class:'qa-btn'+(pri?' pri':'')},t);b.addEventListener('click',function(){b.disabled=true;drawsetLib().then(fn).then(function(){b.disabled=false},function(e){b.disabled=false;flash((e&&e.message)||'ทำไม่สำเร็จ')})});row.appendChild(b)}
    if(n){btn('ดูแบบในชุด',true,function(){return drawsetView({title:'ดูแบบในชุด'})});
      btn('ตรวจการคัดแยก',false,function(D){return D.review(drawsetKey()).then(function(s){if(s)render()})});
      btn('นำเข้าฉบับใหม่ทั้งเล่ม',false,function(D){return D.importFlow(drawsetKey()).then(function(s){if(s)render()})})}
    else btn('นำเข้าแบบเต็มเล่ม',true,function(D){return D.importFlow(drawsetKey()).then(function(s){if(s)render()})});
    return box}
  VIEWS.drawings=function(){
    mainEl.appendChild(header('แบบล่าสุด','แบบแปลนที่ใช้ระบุตำแหน่งในโครงการนี้',{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    pad.appendChild(drawsetCard());
    var by={};
    M.docs.forEach(function(d){var pl=d.data.plan;if(!pl||!pl.sheets)return;pl.sheets.forEach(function(sh,i){var k=sh.name||('แผ่น '+(i+1));
      var pins=0;Object.keys(pl.pins||{}).forEach(function(id){(pl.pins[id]||[]).forEach(function(p){if(p.s===i)pins++})});
      var cur=by[k];var t=d.data.updatedAt||'';if(!cur||t>cur.t)by[k]={t:t,sh:sh,doc:d,pins:(cur?cur.pins:0)+pins,uses:(cur?cur.uses:0)+1};else{cur.pins+=pins;cur.uses++}})});
    var ks=Object.keys(by).sort();
    ks.forEach(function(k){var x=by[k];var c=el('button',{type:'button',class:'qa-rep'},el('div',{class:'h'},ic('drawing',18),el('b',null,k),txt(' · ใช้ใน '+x.uses+' รายงาน · หมุด '+x.pins+' จุด')));
      var im=photoImg(x.sh.a,k);im.style.width='100%';im.style.maxHeight='220px';im.style.objectFit='contain';im.style.background='#fff';c.appendChild(im);
      c.addEventListener('click',function(){openDoc(x.doc.id,null,{plan:true})});
      var nOpen=defectsOn(k).filter(function(p){return p.x.st.open}).length;
      var mb=el('a',{class:'qa-btn sm','data-dmap':k,href:'#/dmap/'+encodeURIComponent(k)},'แผนผังจุดค้างบนแบบนี้'+(nOpen?' ('+nOpen+')':''));
      pad.appendChild(el('div',{style:'display:flex;flex-direction:column;gap:6px;margin-bottom:12px'},c,mb))});
    if(!ks.length)pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีแบบแปลน · เพิ่มได้จาก “ระบุบนแบบแปลน” ในรายการตรวจ (ไม่บังคับ)'));
  };

  /* item 31 contract — the defect map of one drawing: every pinned item of every report in this project placed on the
   *  sheet with that name, coloured by status (late red, open orange, waiting for recheck blue, closed green). Items moved
   *  to a newer report are left out (their newer copy carries the pin). in: sheet name · out: [{x: item entry, px, py}] */
  function defectsOn(name){var out=[];
    M.docs.forEach(function(d){var pl=d.data.plan;if(!pl||!pl.sheets)return;
      pl.sheets.forEach(function(sh,i){if((sh.name||('แผ่น '+(i+1)))!==name)return;
        Object.keys(pl.pins||{}).forEach(function(id){var x=M.items.filter(function(e){return e.doc.id===d.id&&e.it.id===id})[0];if(!x||x.st.k==='carried'||x.st.k==='none')return;
          (pl.pins[id]||[]).forEach(function(p){if(p.s===i)out.push({x:x,px:+p.x,py:+p.y,sh:sh})})})})});
    return out}
  VIEWS.dmap=function(name){
    name=decodeURIComponent(name||'');var every=defectsOn(name),only=lsJ('qa-dmap-open',true);
    mainEl.appendChild(header('แผนผังจุดบนแบบ',name,{back:'#/drawings'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    if(!every.length){pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีจุดที่ปักบนแบบนี้'));return}
    /* gap 1: floor filter (the floor of each pinned item's sub-item), same choice as the overview */
    var fb=M.legacy?null:MODX.floorBar(every.map(function(p){return MODX.floorKeyOf(p.x)}),function(){render()}),fk=fb?MODX.floorPick():'';
    if(fb)pad.appendChild(fb);
    var all=every.filter(function(p){return MODX.floorMatch(p.x,fk)});
    var col=function(st){return st.k==='closed'||st.k==='ok'?'#12B76A':st.k==='re'?'#2E90FA':st.late?'#D92D20':'#F79009'};
    var cnt={late:0,open:0,re:0,closed:0};all.forEach(function(p){var s=p.x.st;if(s.k==='re')cnt.re++;else if(s.open&&s.late)cnt.late++;else if(s.open)cnt.open++;else cnt.closed++});
    var tg=el('label',{class:'qa-sm',style:'display:flex;gap:6px;align-items:center'},el('input',{type:'checkbox',id:'qa-dmap-only',checked:only?true:null}),'แสดงเฉพาะที่ยังค้าง');
    pad.appendChild(el('div',{class:'qa-dmap-legend'},el('span',null,el('i',{style:'background:#D92D20'}),'เลยกำหนด '+cnt.late),el('span',null,el('i',{style:'background:#F79009'}),'ค้างแก้ '+cnt.open),
      el('span',null,el('i',{style:'background:#2E90FA'}),'รอตรวจซ้ำ '+cnt.re),el('span',null,el('i',{style:'background:#12B76A'}),'ปิด/ผ่าน '+cnt.closed),tg));
    var wrap=el('div',{class:'qa-dmap',id:'qa-dmap'}),im=photoImg(every[0].sh.a,name);wrap.appendChild(im);pad.appendChild(wrap);
    function draw(){wrap.querySelectorAll('.qa-dot').forEach(function(n){n.remove()});
      all.forEach(function(p){if(only&&!p.x.st.open)return;var it=p.x.it;
        var a=el('a',{class:'qa-dot',href:'#/t/'+encodeURIComponent(p.x.doc.id)+'/'+encodeURIComponent(it.id),title:(it.loc||'')+' · '+(it.chk||'')+' · '+p.x.st.label,'aria-label':p.x.st.label+': '+(it.loc||'')+' '+(it.chk||''),
          style:'left:'+(p.px*100)+'%;top:'+(p.py*100)+'%;background:'+col(p.x.st)+(it.sev==='critical'?';box-shadow:0 0 0 3px #fff,0 0 0 5px #D92D20':'')});wrap.appendChild(a)})}
    tg.querySelector('input').addEventListener('change',function(e){only=e.target.checked;lsSJ('qa-dmap-open',only);draw()});draw();
  };
  /* ---------- view: overview (M39 / D-Overview) ---------- */
  VIEWS.overview=function(){
    mainEl.appendChild(header('ภาพรวมโครงการ','อัปเดต '+fmtTime(new Date().toISOString()),{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    pad.appendChild(greeting());
    /* gap 1: one floor at a time (the floor of each item's sub-item); the plan progress card stays project-wide */
    var zl=M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at});
    var fkeys=zl.map(function(c){return MODX.floorKeyOfCh(c)});if(M.items.some(function(x){return x.st.open&&MODX.floorKeyOf(x)==='w'}))fkeys.push('w');
    var fb=M.legacy?null:MODX.floorBar(fkeys,function(){render()},'ตัวกรองชั้นใช้กับจุดค้าง รายงาน และจุดหยุดตรวจ · ความคืบหน้าตามแผนแสดงทั้งโครงการ'),fk=fb?MODX.floorPick():'';
    if(fb)pad.appendChild(fb);
    var inF=function(x){return MODX.floorMatch(x,fk)},zInF=function(c){return !fk||MODX.floorKeyOfCh(c)===fk};
    var t0=tasks(),t={late:t0.late.filter(inF),none:t0.none.filter(inF)},openAll=M.items.filter(function(x){return x.st.open&&inF(x)});
    var nDocs=fk?(function(){var o={};zl.forEach(function(c){if(zInF(c))(M.byChannel[c.id]||[]).forEach(function(d){o[d.id]=1})});M.items.forEach(function(x){if(inF(x))o[x.doc.id]=1});return Object.keys(o).length})():M.docs.length;
    var kp=el('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px'});
    [[openAll.length,'จุดค้างแก้ทั้งหมด','var(--qa-tx)','#/tasks/all'],[t.late.length,'เลยกำหนด','var(--qa-red)','#/tasks/late'],[openAll.filter(function(x){return x.st.k==='re'}).length,'รอตรวจซ้ำ','var(--qa-blu)','#/tasks/re'],[nDocs,fk?'รายงานของชั้นนี้':'รายงานทั้งหมด','var(--qa-tx)',null]].forEach(function(k){
      kp.appendChild(el(k[3]?'a':'div',{class:'qa-kpi',href:k[3]||null,style:'min-height:76px'},el('b',{style:'font-size:26px;color:'+k[2]},String(k[0])),el('span',null,k[1])))});
    pad.appendChild(kp);
    var held=heldZones().filter(zInF);
    held.forEach(function(c){pad.appendChild(el('a',{class:'qa-note bad',href:'#/c/'+encodeURIComponent(c.id),style:'text-decoration:none;color:inherit;display:flex;gap:10px'},ic('lock',22),el('span',null,el('b',null,'จุดหยุดตรวจยังไม่ผ่าน: #'+c.name),el('br'),txt('ยังมี '+itemsIn(c.id).filter(function(x){return x.st.open}).length+' รายการต้องแก้ · งานในแผนที่ผูกไว้ยังเริ่มไม่ได้'))))});
    var a4=MODX.sortBanner(false);if(a4)pad.appendChild(a4);   /* A4: an old project not yet sorted into work groups */
    progressCard(pad);
    pad.appendChild(el('a',{class:'qa-row qa-card',href:'#/matrix',style:'text-decoration:none;color:inherit'},ic('zone',20),el('span',{style:'flex:1'},el('b',null,'ตารางสถานะ QC'),el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},'ชั้น/โซน × หมวดงาน · จุดค้าง · รอตรวจ · ผ่าน')),ic('chev',18)));
    /* design doc 14 Dec item 2: open items by work group › sub-item (a server without zone channels: one list as before) */
    var zs=el('div',{class:'qa-card qa-ov-grp',style:'padding:10px 14px'});zs.appendChild(el('div',{class:'qa-sec',style:'padding-left:0'},el('span',null,M.legacy?'จุดค้างแก้ แยกตามชั้น/โซน':'จุดค้างแก้ แยกตามหมวดงาน')));
    var zlF=zl.filter(zInF),OG=M.legacy?[{name:'',zones:zlF}]:QCU.ZCAT.groups(zlF);
    var max=1,cnt=function(c){var o=itemsIn(c.id).filter(function(x){return x.st.open});return [o.length,o.filter(function(x){return x.st.late}).length]};
    zlF.forEach(function(c){max=Math.max(max,cnt(c)[0])});
    if(fk&&!zlF.length)zs.appendChild(el('p',{class:'qa-empty',style:'margin:4px 0'},'ไม่มีข้อย่อยของ'+MODX.floorLabelOf(fk)));
    OG.forEach(function(g){var tot=g.zones.reduce(function(s,c){return s+cnt(c)[0]},0);
      if(g.name)zs.appendChild(el('div',{class:'qa-ov-gh','data-group':g.name},el('b',null,g.name),el('span',null,tot?'ค้าง '+tot:'ไม่มีจุดค้าง')));
      g.zones.forEach(function(c){var r=cnt(c);zs.appendChild(el('a',{href:'#/c/'+encodeURIComponent(c.id),class:'qa-ov-z','data-zone':c.name,'aria-label':(g.name?g.name+' › ':'')+c.name+' · ค้าง '+r[0]+(r[1]?' เลยกำหนด '+r[1]:''),style:'min-height:44px;display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit'},
        el('span',{style:'width:42%;max-width:220px;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap',title:(g.name?g.name+' › ':'')+c.name},c.name),
        el('span',{style:'flex:1;height:10px;border-radius:5px;background:var(--qa-soft);overflow:hidden;display:flex'},el('span',{style:'height:100%;background:var(--qa-blu);width:'+((r[0]-r[1])/max*100)+'%'}),el('span',{style:'height:100%;background:#C2372E;width:'+(r[1]/max*100)+'%'})),el('b',{style:'width:28px;text-align:right'},String(r[0]))))})});
    zs.appendChild(el('span',{style:'font-size:13px;color:var(--qa-mu)'},'แถบแดง = เลยกำหนด'));pad.appendChild(zs);
    /* who holds the open work: open / overdue / waiting for a recheck, per person, plus nobody yet (review 4) */
    var who={},none=0;openAll.forEach(function(x){var u=x.it.asg;if(!u){none++;return}var w=who[u]=who[u]||{n:0,late:0,re:0};w.n++;if(x.st.late)w.late++;if(x.st.k==='re')w.re++});
    var ids=Object.keys(who).sort(function(a,b){return who[b].late-who[a].late||who[b].n-who[a].n});
    if(ids.length||none){var pc=el('div',{class:'qa-card'});
      ids.forEach(function(u){var w=who[u];pc.appendChild(el('div',{class:'qa-row',style:'cursor:default'},avatar(u,W.nameOf(u)),el('span',{style:'flex:1;min-width:0'},el('b',null,W.nameOf(u)||'สมาชิก'),
        el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},'ค้าง '+w.n+(w.re?' · แจ้งแก้แล้วรอตรวจซ้ำ '+w.re:''))),
        w.late?el('span',{class:'qa-pill qa-p-bad'},'เลยกำหนด '+w.late):null))});
      none=t.none.length;   /* the same list #/tasks/none opens (finding 36) */
      if(none)pc.appendChild(el('a',{class:'qa-row',href:'#/tasks/none',style:'text-decoration:none;color:inherit'},el('span',{style:'flex:1'},el('b',null,'ยังไม่มอบหมาย'),el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},'จุดค้างที่ยังไม่มีคนแก้')),el('span',{class:'qa-pill qa-p-fix'},String(none))));
      pad.append(el('div',{class:'qa-sec'},el('span',null,'งานค้างแยกตามผู้รับผิดชอบ')),pc)}
  };

  /* Plan module: table + Gantt like Microsoft Project, task details, plan ↔ zone ↔ report automation, S-curve: in pwa-app-plan.js */
  /* context handed to the feature modules (pwa-app-*.js): helpers by reference, shared state through getters */
  var MODS=['QAchat','QAzones','QAnotify','QAplan','QAadmin','QAdocs','QAtoday','QAfield'];
  var A={chRow:chRow,el:el,today:today,flash:flash,fmtDate:fmtDate,can:can,ic:ic,reloadAll:reloadAll,planOn:planOn,myId:myId,lsSJ:lsSJ,lsJ:lsJ,chById:chById,statusOf:statusOf,scroller:scroller,render:render,openDoc:openDoc,newReportFor:newReportFor,itemsIn:itemsIn,header:header,blankRow:blankRow,VIEWS:VIEWS,BUILTIN:BUILTIN,fmtDay:fmtDay,fmtTime:fmtTime,go:go,group:group,reloadChannels:reloadChannels,row:row,saveCh:saveCh,stSet:stSet,startKey:startKey,syncZones:syncZones,txt:txt,uid:uid,colorOf:colorOf,docTitle:docTitle,feedKey:feedKey,findItem:findItem,ini:ini,isMine:isMine,itemTitle:itemTitle,locRest:locRest,newReport:newReport,refresh:refresh,roleLine:roleLine,tasks:tasks,zoneOf:zoneOf,heldZones:heldZones,reportForRequest:reportForRequest,switchTo:function(id){W.switchProject(id)},renderSide:function(){renderSide()},drawsetCount:drawsetCount,drawsetView:drawsetView,drawsetFiles:drawsetFiles};
  Object.defineProperties(A,{W:{get:function(){return W}},M:{get:function(){return M}},mainEl:{get:function(){return mainEl}},asideEl:{get:function(){return asideEl}},ONLINE:{get:function(){return ONLINE}},route:{get:function(){return route}},root:{get:function(){return root}},sticky:{get:function(){return sticky}},liveFeed:{get:function(){return liveFeed},set:function(v){liveFeed=v}}});
  if(MODS.some(function(m){return !window[m]})){try{console.error('app modules missing: '+MODS.filter(function(m){return !window[m]}).join(', '))}catch(e){}return}
  /* feature modules (pwa-app-*.js): each gets A and returns its functions. Calls between modules go through
     forwarders, so the order the modules start in does not matter. */
  var MODX={};function fw(n){return function(){return MODX[n].apply(this,arguments)}}
["actualPct", "actualPctAt", "catModel", "catNav", "catPlanLoad", "zoneBusy", "addPeople", "ancestorsOf", "answerRow", "assignSheet", "assignSheet_", "avatar", "baseTs", "blockOf", "calConf", "calOf", "calendarSheet", "canPost", "chatRoom", "chatRooms", "composer", "cpm", "dAdd", "dDiff", "dIso", "dObj", "detOf", "drawPlan", "emptyArt", "evRow", "fixSheet", "heldBy", "isUnread", "leafTs", "linkedReports", "loadDoc", "markSeen", "maxD", "monday", "msgView", "myHelpRole", "photoImg", "photoPicker", "photoRow", "planAuto", "planAutoSoon", "planData", "planMode", "planSummary", "planTasksMine", "planWeek", "plannedPct", "platform", "postCard", "progressCard", "qpSave", "qpState", "recheckSheet", "refName", "refPct", "renumber", "repCard", "repStats", "reqHolds", "ring", "rolePicker", "rowOf", "saveRows", "sched", "scurve", "seenMap", "shareSheet", "sheet", "shortD", "shrink", "sidOf", "sigOf", "sortTs", "stColor", "stKey", "taskCard", "taskInfo", "taskSheet", "tplModel", "tplPending", "tplRows", "weightOf", "zoneBoard", "zonePanel", "zoneStats", "landing", "menuOn", "sampleBar", "sampleButton", "todayCount", "tplTasks", "floorStore", "floorNav", "sortBanner", "sortSheet", "swipeCard", "floorKeyOf", "floorKeyOfCh", "floorLabelOf", "floorPick", "floorBar", "floorMatch", "isSample", "markReal"].forEach(function(n){if(typeof A[n]!=='function')A[n]=fw(n)});
  MODS.forEach(function(m){var x=window[m](A);Object.keys(x).forEach(function(k){MODX[k]=x[k]})});
  var avatar=MODX.avatar,chatRooms=MODX.chatRooms,composer=MODX.composer,photoImg=MODX.photoImg,planAuto=MODX.planAuto,planAutoSoon=MODX.planAutoSoon,planData=MODX.planData,progressCard=MODX.progressCard,sheet=MODX.sheet,taskInfo=MODX.taskInfo,tplPending=MODX.tplPending;
  /* ---------- welcome / first run (M33) ---------- */
  VIEWS.welcome=function(){
    mainEl.appendChild(header('เริ่มใช้งาน','',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var steps=[['ติดตั้งแอปลงเครื่อง','เปิดเร็วขึ้น ใช้ได้แม้ไม่มีสัญญาณ · Android: เมนู ⋮ › ติดตั้งแอป · iPhone: แชร์ › เพิ่มไปยังหน้าจอโฮม'],
      ['อนุญาตกล้อง','ใช้ถ่ายรูปก่อน/หลังแก้ · กดอนุญาตเมื่อเบราว์เซอร์ถาม'],
      [ONLINE?'อนุญาตการแจ้งเตือน':'สำรองข้อมูลเป็นไฟล์',ONLINE?'รู้ทันทีเมื่อมีงานแก้ ใบขอตรวจ หรือข้อความถึงคุณ':'ข้อมูลอยู่ในเครื่องนี้ · สำรองเป็น ZIP อย่างน้อยสัปดาห์ละครั้ง'],
      ['ใช้แบบนี้','เลือกชั้นหรือโซนที่จะตรวจ · กด “+ สร้าง” เพื่อเริ่มตรวจ · แตะจุดที่ต้องแก้เพื่อคุยกับทีมและดูว่าแก้แล้วหรือยัง · “งานของฉัน” คือสิ่งที่คุณต้องทำต่อ']];
    steps.forEach(function(s,i){pad.appendChild(el('div',{class:'qa-card',style:'padding:12px 14px;display:flex;gap:12px'},el('b',{style:'width:28px;height:28px;border-radius:14px;background:var(--qa-pri);color:#fff;display:flex;align-items:center;justify-content:center'},String(i+1)),el('div',null,el('b',null,s[0]),el('p',{style:'margin:4px 0 0;color:var(--qa-mu)'},s[1]))))});
    if(ONLINE&&'Notification' in window&&Notification.permission==='default'){var nb=el('button',{type:'button',class:'qa-btn pri'},'อนุญาตการแจ้งเตือน');nb.addEventListener('click',function(){Notification.requestPermission().then(function(){render()})});pad.appendChild(nb)}
    var ok=el('button',{type:'button',class:'qa-btn pri big'},'เริ่มใช้งาน');ok.addEventListener('click',function(){lsSJ('qa-welcomed',1);go(MODX.landing())});pad.appendChild(ok);
    var sb=MODX.sampleButton();if(sb){sb.addEventListener('click',function(){lsSJ('qa-welcomed',1)},true);pad.appendChild(sb)}   /* P3-16 */
  };

  /* ---------- Ctrl+K palette (desktop) ---------- */
  function palette(){
    if(document.querySelector('.qa-pal'))return;
    sheet('ไปที่…',function(box,close){
      box.parentNode.classList.add('qa-pal');
      var q=el('input',{type:'search',placeholder:'ชั้น/โซน จุดตรวจ หรือเมนู','aria-label':'ค้นหาเพื่อไปที่'}),list=el('div',{class:'qa-card',role:'listbox'});box.append(q,list);
      var pages=[['งานของฉัน','#/tasks'],['แจ้งเตือน','#/noti']].concat(planOn()?[['แผนงาน','#/plan']]:[]).concat([['ภาพรวม','#/overview'],['นัดตรวจงาน','#/cal'],['สมาชิก','#/members'],['ยศและสิทธิ์','#/roles'],['ข้อมูลและการส่งให้ทีม','#/data'],['บริษัท','#/company'],['แบบล่าสุด','#/drawings']]);
      var sel=0,opts=[];
      function draw(){list.textContent='';var v=q.value.trim().toLowerCase();opts=[];
        M.channels.forEach(function(c){if(!v||c.name.toLowerCase().indexOf(v)>=0)opts.push(['#'+c.name,'#/c/'+encodeURIComponent(c.id)])});
        pages.forEach(function(p){if(!v||p[0].indexOf(v)>=0)opts.push(p)});
        if(v)M.items.filter(function(x){return (itemTitle(x.it)+' '+(x.it.loc||'')).toLowerCase().indexOf(v)>=0}).slice(0,8).forEach(function(x){opts.push([itemTitle(x.it)+' · '+(x.zone||''),'#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(x.it.id)])});
        if(v)opts.push(['ค้นหาข้อความ “'+q.value.trim()+'”','#/search/'+encodeURIComponent(q.value.trim())]);
        sel=Math.min(sel,Math.max(0,opts.length-1));
        opts.slice(0,14).forEach(function(o,i){var a=el('a',{class:'qa-row',role:'option',href:o[1],'aria-selected':i===sel?'true':'false'},el('span',{class:'qa-rt'},el('b',null,o[0])));a.addEventListener('click',close);list.appendChild(a)})}
      q.addEventListener('input',function(){sel=0;draw()});
      q.addEventListener('keydown',function(e){if(e.key==='ArrowDown'){sel=Math.min(sel+1,Math.min(13,opts.length-1));draw();e.preventDefault()}else if(e.key==='ArrowUp'){sel=Math.max(0,sel-1);draw();e.preventDefault()}else if(e.key==='Enter'&&opts[sel]){close();location.hash=opts[sel][1]}});
      draw();setTimeout(function(){q.focus()},0);
    });
  }

  /* ---------- data loading ---------- */
  /* online server without migration 006: channels come from the project's zones (005), chat waits for the upgrade */
  function legacyMode(){return ONLINE&&W.available&&!W.available()}
  function legacyChannels(){
    var p=M.projects.filter(function(x){return x.id===M.project})[0];if(!p)return [];
    var z=lsJ('qc-zones:'+p.name,null);if(!Array.isArray(z)||!z.length)z=(p.zones&&p.zones.length)?p.zones:zonesOf(p.name,M.docs);
    return z.map(function(n,i){return {id:'Z:'+n,project_id:p.id,name:n,category:'โซนงาน',kind:'zone',position:i,legacy:true}});
  }
  function saveCh(r,old){
    if(!M.legacy)return W.saveChannel(r);
    if(old&&old!==r.name){var pj=M.projects.filter(function(x){return x.id===M.project})[0];if(pj)renameAlias(pj.name,old,r.name);
      M.channels=M.channels.map(function(c){return c.name===old?Object.assign({},c,{name:r.name}):c});}
    syncZones(r.name);return Promise.resolve([{id:'Z:'+r.name,name:r.name,kind:'zone'}]);
  }
  function reloadChannels(soft){
    if(legacyMode()){M.legacy=true;M.channels=legacyChannels();render(soft);return Promise.resolve()}
    var forP=M.project;return Promise.resolve(M.project?W.channels(M.project):[]).then(function(cs){M.chProject=forP;M.channels=(cs||[]).slice().sort(function(a,b){return (a.kind==='announce'?-1:0)-(b.kind==='announce'?-1:0)||(a.position||0)-(b.position||0)});if(ONLINE)zonesToForm();render(soft);if(M.perms&&M.perms.length)ensureRoom()}).catch(function(){});
  }
  function reloadAll(){
    return Promise.all([
      Promise.resolve(W.company()).then(function(c){M.company=c||M.company||{name:'',joined:true}}).catch(function(){}),
      M.project?Promise.resolve(W.perms(M.project)).then(function(p){p=p||{};M.perms=p.perms||(ONLINE?[]:['*']);M.myRoles=p.roles||[];
        if(ONLINE&&!(W.available&&W.available())){M.perms=legacyPerms()}}).catch(function(){M.perms=ONLINE?legacyPerms():['*']}):Promise.resolve(),
      Promise.resolve(W.roles()).then(function(r){M.roles=r||BUILTIN}).catch(function(){M.roles=BUILTIN}),
      M.project?Promise.resolve(W.unread(M.project)).then(function(u){M.unread={};(u||[]).forEach(function(x){M.unread[x.channel_id]=+x.n||0})}).catch(function(){}):Promise.resolve()
    ]).then(reloadChannels);
  }
  /* server without 006 yet: map the 005 project role to permissions so the shell still works */
  function legacyPerms(){
    var r=window.__qcOnline&&window.__qcOnline.role&&window.__qcOnline.role();
    return r==='pm'?['*']:r==='foreman'?['ins_view','ins_create','ins_recheck','ins_assign','ch_post','req_answer','req_create','pl_progress']:r==='headman'?['ins_view','ins_fix','ch_post','req_create','pl_progress']:['ins_view'];
  }
  var rT=null;
  /* events (qc-change, qc-sync: saves and background syncs) redraw only when the data on screen differ;
     a direct refresh() (a message sent, realtime news) always redraws */
  /* the open message feed can update on its own while the composer has focus (review 2.2: a full redraw is held back
     while typing, so new and just-sent messages stayed on “รอส่ง” until reload) */
  var liveFeed=null;
  document.addEventListener('click',function(e){var tg=/** @type {Element} */(e.target),t=tg&&tg.closest&&tg.closest('#qa-sync');var O=window.__qcOnline;if(t&&O&&O.rt&&O.rt()!=='live'&&O.reconnect){O.reconnect();flash('กำลังต่อการอัปเดตสดใหม่…')}});
  function feedKey(a){return (a||[]).map(function(m){return (m.id||m.client_id||'')+':'+(m.pending?'p':'')+(m.failed?'f':'')+(m.to_value||'')}).join('|')}
  var rHard=false,rWide=false;
  function refresh(e){var soft=!!(e&&e.type);if(rT&&!soft)rHard=true;clearTimeout(rT);rT=setTimeout(function(){rT=null;var sf=soft&&!rHard;rHard=false;if(!root||root.hidden)return;var a=document.activeElement;if(a&&root.contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)){if(liveFeed)try{liveFeed()}catch(x){}return};if(!ONLINE)reloadChannels(sf);else render(sf)},120)}

  /* ---------- boot ---------- */
  function show(on){
    if(!root)return;
    root.hidden=!on;document.body.classList.toggle('qa-on',true);
    if(on){render()}else{fillZone()}
  }
  function boot(){
    if(!window.__qcHome||!window.__qcActions||!document.body){setTimeout(boot,60);return}
    if(ONLINE&&!window.__qcWS){setTimeout(boot,60);return}
    W=(ONLINE&&window.__qcWS)?window.__qcWS:LocalWS();
    root=el('div',{id:'qa'});applyTheme();
    var body=el('div',{class:'qa-body'});
    railEl=el('nav',{class:'qa-rail','aria-label':'บริษัทและโครงการ'});
    sideEl=el('aside',{class:'qa-side','aria-label':'ชั้นและโซนในโครงการ'});
    mainEl=el('main',{class:'qa-main',id:'qa-main'});
    asideEl=el('aside',{class:'qa-aside','aria-label':'รายการตรวจในโซนนี้',hidden:true});
    body.append(railEl,sideEl,mainEl,asideEl);
    navEl=el('nav',{class:'qa-nav','aria-label':'เมนูหลัก'});
    var fl=el('div',{id:'qa-flash',role:'status','aria-live':'polite',hidden:true});
    root.append(body,navEl,fl);
    document.body.appendChild(root);
    applyPrefs();
    /* back bar on top of the form engine */
    backBar=el('div',{id:'qa-back-bar'});
    var bb=el('button',{type:'button'},ic('back',18),txt('กลับไปหน้าโครงการ'));
    bb.addEventListener('click',function(){var h=backTo||'#/';if(location.hash!==h)location.hash=h;window.__qcHome.go('home')});
    backBar.append(bb,el('span',null,'แก้รายงานได้ตามปกติ · บันทึกเองอัตโนมัติ'));
    document.body.insertBefore(backBar,document.body.firstChild);
    M.channels=[];
    try{rebuild()}catch(e){}
    if(!lsJ('qa-welcomed',0)&&!location.hash)location.hash='#/welcome';
    else if(!location.hash||location.hash==='#')location.replace(MODX.landing());   /* P3-14: opening the app lands on “วันนี้” (online) */
    new MutationObserver(function(){var on=document.body.classList.contains('qc-home-on');if(on===root.hidden)show(on)}).observe(document.body,{attributes:true,attributeFilter:['class']});
    show(document.body.classList.contains('qc-home-on'));
    reloadAll();
    window.addEventListener('hashchange',function(){if(!root.hidden)render();else if(location.hash&&location.hash!=='#'){window.__qcHome.go('home')}});
    window.addEventListener('qc-change',refresh);window.addEventListener('qc-sync',refresh);
    /* a new report started while the form is already on screen (no switch of view): link it like any other */
    document.addEventListener('qc-action',function(e){var dt=/** @type {CustomEvent} */(e).detail;if(dt&&dt.type==='new'&&root.hidden)fillZone()});
    if(W.onMessages)W.onMessages(refresh);
    /* backup for networks that block the live connection (websocket): the open chat/thread re-reads every 15 s while the page is visible */
    if(ONLINE)setInterval(function(){if(liveFeed&&!document.hidden&&navigator.onLine&&root&&!root.hidden)try{liveFeed()}catch(e){}},15000);
    if(W.subscribe)try{W.subscribe(function(){M.unread=M.unread||{};Promise.resolve(W.unread(M.project)).then(function(u){M.unread={};(u||[]).forEach(function(x){M.unread[x.channel_id]=+x.n||0});refresh()}).catch(refresh)})}catch(e){}
    document.addEventListener('keydown',function(e){if(root.hidden)return;if((e.ctrlKey||e.metaKey)&&(e.key==='k'||e.key==='K')){e.preventDefault();palette()}});
    window.addEventListener('resize',function(){var w=window.innerWidth>=900;if(w!==rWide){rWide=w;refresh()}});rWide=window.innerWidth>=900;
    window.__qcApp={planTasks:function(){return planData().then(function(D){return D.ts.filter(function(t){var x=D.S.R[t.id];return x&&!x.sum}).map(function(t){var o=taskInfo(t),x=D.S.R[t.id];o.es=x.es;o.ef=x.ef;o.pct=+t.pct||0;return o})})},
      sig:function(){rebuild();return modelSig()},drawsetKeyOf:drawsetKeyOf,isSample:function(p){return MODX.isSample(p)},calConf:function(c){return MODX.calConf(c)},
      /* A7: the floor of a sub-item by name (undefined = no such sub-item in the open project) */
      floorOf:function(n){n=String(n||'').trim();var c=M.channels.filter(function(z){return z.kind==='zone'&&!z.archived_at&&z.name===n})[0];return c?QCU.FLOOR.of(c):undefined},
      planAuto:function(){return planAuto()},
      previewAs:function(name,perms,firm){M.preview=perms?{name:name,perms:perms,firm:firm||null}:null;rebuild();render()},can:function(p){return can(p)},buildOn:function(){return buildOn()},render:render,go:go,reload:reloadAll,model:function(){return M},ws:function(){return W},open:openDoc,palette:palette,preview:function(p){M.preview=p||null;render()},reportForRequest:reportForRequest,ini:ini,
      /* finding 34: the report form's zone lists come from the project's zone channels (the same list as the sidebar),
         not from a separate per-device list keyed by the typed project name */
      zones:function(name){var p=M.projects.filter(function(x){return x.id===M.project})[0];if(!p||(name&&String(name).trim()!==p.name))return null;
        /* design doc 14 Dec item 3: each zone with its work group, in the side menu's order, for grouped pickers */
        var zl=M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at}),G=M.legacy?null:QCU.ZCAT.groups(zl),ord=G?G.reduce(function(a,g){return a.concat(g.zones)},[]):zl;
        return {project:p.name,names:ord.map(function(c){return c.name}),zones:ord.map(function(c){return {id:c.id,name:c.name,category:G?QCU.ZCAT.norm(c.category):''}}),
          groups:G?G.map(function(g){return {name:g.name,names:g.zones.map(function(c){return c.name})}}):null,canAdd:can('ch_manage')}},
      addZone:function(name){name=String(name||'').trim();if(!name)return Promise.resolve(false);if(!can('ch_manage'))return Promise.resolve('denied');
        if(M.channels.some(function(c){return c.kind==='zone'&&c.name===name}))return Promise.resolve(true);
        return Promise.resolve(saveCh({project_id:M.project,name:name,category:'โซนงาน',kind:'zone',position:endPos()})).then(function(){return reloadAll()}).then(function(){return true})}};
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
