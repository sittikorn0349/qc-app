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
  var IP={
    home:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    list:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',back:'<path d="M15 5l-7 7 7 7"/>',chev:'<path d="M9 5l7 7-7 7"/>',
    search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',send:'<path d="M4 12l16-8-6 16-2-7z"/>',camera:'<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    doc:'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',cal:'<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',cloud:'<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.6 1.5A3.5 3.5 0 0 0 7 18z"/>',
    gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    people:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5c3 0 6 1.5 6 4.5"/>',
    shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',plan:'<path d="M4 6h10M4 12h16M4 18h7"/><path d="M18 4v4M14 16v4"/>',
    pin:'<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',share:'<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/>',
    building:'<path d="M4 21V5l8-2v18M12 9h8v12M8 8v.01M8 12v.01M8 16v.01M16 13v.01M16 17v.01"/>',out:'<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 .5c0 1.5-2.5 2-2.5 3.5M12 17v.01"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',check:'<path d="M5 12l5 5 9-10"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',
    warn:'<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',flag:'<path d="M5 21V4h11l-2 4 2 4H5"/>',drawing:'<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9h18M9 9v11"/>',
    trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',zip:'<path d="M7 3h10v18H7z"/><path d="M12 3v2M12 7v2M12 11v2"/><rect x="10.5" y="14" width="3" height="4"/>',
    chat:'<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    refresh:'<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 21v-5h-5"/>',
    key:'<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',card:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/>',hist:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>'
  };
  function ic(n,s){var w=s||22,d=document.createElement('span');d.style.display='inline-flex';
    d.innerHTML='<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(IP[n]||'')+'</svg>';return d.firstChild}

  /* ---------- small helpers ---------- */
  function txt(s){return document.createTextNode(s==null?'':String(s))}
  function today(){return QCU.today()}
  function ini(name){name=String(name||'?').replace(/^(คุณ|นาย|นาง|น\.ส\.)\s*/,'').trim();var p=name.split(/\s+/);return (p.length>1?p[0][0]+p[1][0]:name.slice(0,2)).toUpperCase()}
  var COLORS=['#2B6CB0','#2F7D6B','#8A5A00','#7A2E8E','#B42318','#1F5FA8','#4A2F86','#0E7C66'];
  function colorOf(s){var h=0;s=String(s||'');for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return COLORS[Math.abs(h)%COLORS.length]}
  function fmtTime(iso){var d=new Date(iso);if(isNaN(d))return '';return d.toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'})}
  function fmtDay(iso){var d=new Date(iso);if(isNaN(d))return '';var t=new Date();var y=new Date(Date.now()-864e5);
    if(d.toDateString()===t.toDateString())return 'วันนี้';if(d.toDateString()===y.toDateString())return 'เมื่อวาน';
    return d.toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'})}
  function fmtDate(iso){if(!iso)return '';var d=new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso)?iso+'T00:00:00':iso);return isNaN(d)?iso:d.toLocaleDateString('th-TH',{day:'numeric',month:'short'})}
  function lsJ(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
  function lsSJ(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}
  /* a write that must not be lost silently: a full storage says so instead of pretending it saved (stability) */
  function lsMust(k,v){if(!lsSJ(k,v))throw new Error('บันทึกในเครื่องไม่สำเร็จ: พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม · สำรองข้อมูลแล้วลบโครงการเก่าที่ไม่ใช้');return true}
  function uid(p){return (p||'')+Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
  function flash(msg){var t=$('#qa-flash');if(!t)return;t.textContent=msg;t.hidden=false;clearTimeout(flash.t);flash.t=setTimeout(function(){t.hidden=true},3500)}

  /* ---------- offline fallback: the same calls, answered from this device ---------- */
  var BUILTIN=[
    {id:'owner',name:'เจ้าของ',color:'#7A2E8E',position:100,base:'pm',perms:['*'],builtin:true},
    {id:'admin',name:'แอดมิน',color:'#B42318',position:90,base:'pm',perms:['*'],builtin:true},
    {id:'pm',name:'PM',color:'#1F5FA8',position:80,base:'pm',perms:['ins_view','ins_create','ins_edit_own','ins_recheck','ins_assign','ins_approve','ch_manage','ch_post','mem_manage','dw_upload','pl_edit','pl_baseline','pl_assign','req_create','req_answer'],builtin:true},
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
        z.forEach(function(x,i){var m=meta[x]||{};out.push({id:'L:'+n+'::'+x,project_id:p,name:x,category:m.category||'โซนงาน',kind:'zone',hold:m.hold||null,standard_ref:m.ref||'',position:i})});
        return Promise.resolve(out)},
      saveChannel:function(r){var n=nameOfPid(api.project()),z=zonesOf(n,api.docs()),meta=lsJ(P+'chmeta:'+n,{});
        var old=r.id&&r.id.indexOf('L:'+n+'::')===0?r.id.slice(('L:'+n+'::').length):'';
        if(old&&old!=='ann'&&r.name&&old!==r.name){renameAlias(n,old,r.name);var k=z.indexOf(old);if(k>=0)z.splice(k,1,r.name);if(meta[old]){meta[r.name]=meta[old];delete meta[old]}}
        if(r.name&&z.indexOf(r.name)<0)z.push(r.name);
        localStorage.setItem('qc-zones:'+n,JSON.stringify(z));
        meta[r.name]={category:r.category||'โซนงาน',hold:r.hold||null,ref:r.standard_ref||''};lsSJ(P+'chmeta:'+n,meta);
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
    M.docs=(W.docs()||[]).filter(function(d){return d&&d.data&&!d.data.deletedAt&&d.data.kind!=='folder'});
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
  function tasks(){
    var me=myId(),o={req:[],mine:[],re:[],late:[],none:[],fix:[]};
    M.items.forEach(function(x){
      if(!x.st.open)return;
      var own=isMine(x.doc);
      if(own&&x.st.k==='re')o.re.push(x);
      if(x.st.late&&(own||x.it.asg===me))o.late.push(x);
      if(own&&x.st.unassigned)o.none.push(x);
      if(own&&x.it.asg&&x.st.k!=='re')o.mine.push(x);
      if(x.it.asg===me&&x.st.k!=='re')o.fix.push(x);
    });
    if(ONLINE&&window.__qcOnline&&window.__qcOnline.requests)o.req=(window.__qcOnline.requests()||[]).filter(function(r){return ['done','passed','failed','cancelled'].indexOf(r.status)<0&&(r.inspector_id===me||r.requested_by===me)});
    return o;
  }

  /* ---------- layout ---------- */
  var root,railEl,sideEl,mainEl,asideEl,navEl,route={name:'home',args:[]},sticky={},addingCh=false;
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
  function syncLine(){
    if(!ONLINE)return 'เก็บในเครื่องนี้ · ใช้ได้แม้ไม่มีเน็ต';
    var s=window.__qcSync?window.__qcSync():null;if(!s)return '';
    var q=W.pendingMessages?W.pendingMessages():0,n=(s.pending||0)+q;
    var rt=window.__qcOnline&&window.__qcOnline.rt?window.__qcOnline.rt():'live';
    return s.state==='offline'?'ไม่มีสัญญาณ · รอส่ง '+n:rt==='down'&&s.state!=='auth'?'การอัปเดตสดหลุด · กำลังต่อใหม่ (แตะเพื่อต่อทันที)':s.state==='auth'?'ต้องเข้าสู่ระบบใหม่ · งานไม่หาย':s.state==='error'?'ส่งไม่สำเร็จ · จะลองใหม่เอง':n?'กำลังส่ง '+n+' รายการ':'ส่งให้ทีมแล้ว';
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
    var chips=el('div',{class:'qa-chips',style:'flex-wrap:wrap;overflow:visible'});   /* all shortcuts visible, none cut off (review #3) */
    [['ใบขอตรวจ','#/tasks/req'],['แบบล่าสุด','#/drawings'],planOn()?['แผนงาน','#/plan']:null,['สมาชิก','#/members'],['ภาพรวม','#/overview']].filter(Boolean).forEach(function(c){chips.appendChild(el('a',{class:'qa-chip',href:c[1]},c[0]))});
    pad.appendChild(chips);
    /* channels, grouped by category */
    var groups={},order=[];
    var rooms=chatOn()?chatRooms():[];
    M.channels.forEach(function(c){if(rooms.indexOf(c)>=0||c.kind==='topic')return;var g=c.kind==='announce'?'ทั่วไป':(c.category||'โซนงาน');if(!groups[g]){groups[g]=[];order.push(g)}groups[g].push(c)});
    if((M.byChannel['__nozone']||[]).length){if(!groups['ทั่วไป']){groups['ทั่วไป']=[];order.push('ทั่วไป')}groups['ทั่วไป'].push(chById('__nozone'))}
    order.sort(function(a,b){return (b==='ทั่วไป')-(a==='ทั่วไป')});
    if(!order.filter(function(g){return g!=='ทั่วไป'}).length&&can('ch_manage')){groups['โซนงาน']=[];order.push('โซนงาน')}
    var addG=order.filter(function(g){return g!=='ทั่วไป'})[0]||order[0];
    order.forEach(function(g,gi){
      var box=el('div',null);
      var sec=el('div',{class:'qa-sec'},el('span',null,g==='โซนงาน'?'โซนงาน · ส่งรายงาน':g));
      if(g===addG&&can('ch_manage')){
        var ab=el('button',{type:'button',class:'qa-ib','aria-label':'เพิ่มชั้นหรือโซน','aria-expanded':addingCh?'true':'false'},ic('plus'));
        ab.addEventListener('click',function(){addingCh=!addingCh;renderSide()});sec.appendChild(ab);
      }
      box.appendChild(sec);
      if(g===addG&&addingCh)box.appendChild(addChannelForm(g));
      groups[g].forEach(function(c){box.appendChild(chRow(c))});
      pad.appendChild(box);
    });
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
      c.kind==='topic'?el('span',{class:'h','aria-hidden':'true'},ic('chat',16)):el('span',{class:'h','aria-hidden':'true'},c.kind==='announce'?'!':'#'),el('span',{style:'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'},c.name));
    if(c.kind==='zone'){var zs=itemsIn(c.id),lt=zs.some(function(x){return x.st.late}),op=zs.some(function(x){return x.st.open}),dn=zs.some(function(x){return x.st.k==='ok'||x.st.k==='closed'});
      if(lt||op||dn)a.insertBefore(el('span',{class:'zdot '+(lt?'bad':op?'warn':'ok'),title:lt?'มีจุดเลยกำหนด':op?'มีจุดค้าง':'ผ่านครบ'}),a.lastChild)}
    if(c.hold)a.appendChild(el('span',{class:'qa-tag '+c.hold,title:c.hold==='H'?'จุดหยุดตรวจ':'จุดเชิญตรวจ'},c.hold));
    if(cnt&&!n)a.appendChild(el('span',{class:'qa-pill qa-p-fix','aria-label':'ค้าง '+cnt},String(cnt)));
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
  function addChannelForm(cat){
    var f=el('form',{class:'qa-card',style:'margin:0 4px 8px;padding:10px;display:flex;flex-direction:column;gap:8px'});
    var name=el('input',{placeholder:'เช่น ชั้น 4 หรือ ลานจอดรถ','aria-label':'ชื่อชั้นหรือโซน',style:'min-height:48px;padding:0 12px;border-radius:6px;border:1px solid #C9D2DC;font-size:16px'});
    var ok=el('button',{type:'submit',class:'qa-btn pri',style:'flex:1'},'เพิ่ม'),cn=el('button',{type:'button',class:'qa-btn'},'ยกเลิก');
    cn.addEventListener('click',function(){addingCh=false;renderSide()});
    f.addEventListener('submit',function(e){e.preventDefault();var v=name.value.trim();if(!v)return;
      ok.disabled=true;saveCh({name:v,category:cat==='ทั่วไป'?'โซนงาน':cat,kind:'zone',position:M.channels.length}).then(function(r){
        addingCh=false;syncZones(v);return reloadChannels().then(function(){var c=(r&&r[0])||M.channels.filter(function(x){return x.name===v})[0];if(c)go('#/c/'+encodeURIComponent(c.id));else render()})
      }).catch(function(e){ok.disabled=false;flash('เพิ่มไม่สำเร็จ: '+((e&&e.message)||''))})});
    f.append(name,el('div',{style:'display:flex;gap:8px'},ok,cn),el('span',{style:'font-size:12px;color:var(--qa-mu)'},'จะขึ้นเป็นตัวเลือกตอนกรอกตำแหน่งในรายงานด้วย'));
    setTimeout(function(){name.focus()},0);return f;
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
    var fab=el('button',{type:'button',class:'qa-fab','aria-label':'สร้างรายงาน'},ic('plus',26),el('span',null,'รายงาน'));
    fab.addEventListener('click',function(){newReport(route.name==='c'?route.args[0]:null)});
    var chatN=chatOn()?chatRooms().reduce(function(n,c){return n+unreadOf(c.id)},0):0;
    var onChat=cur==='chat'||(cur==='c'&&(function(){var c=chById(route.args[0]);return c&&c.kind!=='zone'})());
    var chatA=chatOn()?item('#/chat','chat','แชท','chat',chatN):null;if(chatA&&onChat)chatA.setAttribute('aria-current','page');
    var homeA=item('#/','home','โครงการ','home');if(onChat)homeA.removeAttribute('aria-current');
    navEl.append(homeA,item('#/tasks','tasks','งานของฉัน','list'),fab,
      chatA||item('#/noti','noti','แจ้งเตือน','bell',t.fix.length+t.re.length+t.req.length||0),item('#/me','me','ฉัน','user'));
  }

  /* ---------- router ---------- */
  var VIEWS={};
  /* what the screen is drawn from: background refreshes that change none of it do not redraw (stability) */
  var lastSig='';
  function modelSig(){try{return JSON.stringify([location.hash,M.project,M.preview&&M.preview.name,M.perms,M.channels.map(function(c){return [c.id,c.name,c.hold]}),M.unread,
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
      var px=el('button',{type:'button',class:'qa-btn sm'},'กลับเป็นตัวเอง');px.addEventListener('click',function(){M.preview=null;render()});pb.appendChild(px);mainEl.appendChild(pb)}
    try{v.apply(null,route.args)}catch(e){mainEl.appendChild(el('p',{class:'qa-empty'},'แสดงหน้านี้ไม่สำเร็จ: '+(e&&e.message)));try{console.error(e)}catch(x){}}
    if(sameView){mainEl.scrollTop=keep;putScroll(scrolls)}
    sticky={name:route.name,args:route.args.join('/')};
    startCard();
    try{tplPending()}catch(e){}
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
    if(can('ins_create'))steps.push(['report','ส่งรายงานตรวจฉบับแรก','แตะ “+ รายงาน” หรือเปิดโซนแล้วกด “ส่งรายงานในโซนนี้”',function(){newReport(null)}]);
    else steps.push(['tasks','ดูงานที่มอบให้คุณ','รายการที่ต้องแก้และนัดตรวจอยู่ใน “งานของฉัน”',function(){go('#/tasks')}]);
    if(ONLINE)steps.push(['thread','คุยกับทีมในจุดตรวจ','เปิดรายการในรายงาน แล้วพิมพ์คุยกับทีมที่จุดนั้น',function(){var it=M.items.filter(function(x){return x.st.open})[0]||M.items[0];if(it)go('#/t/'+encodeURIComponent(it.doc.id)+'/'+encodeURIComponent(it.it.id));else flash('ยังไม่มีรายการตรวจ · ส่งรายงานก่อน')}]);
    if(ONLINE&&can('mem_manage'))steps.push(['team','เชิญทีมเข้าโครงการ','เพิ่มคนด้วยอีเมล แล้วเลือกยศ',function(){go('#/members')}]);
    var done=function(k){if(k==='report')return !!stGet('report')||M.docs.length>0&&!ONLINE;if(k==='team')return !!stGet('team:'+M.project)||((W.members&&W.members())||[]).length>1;return !!stGet(k)};
    var left=steps.filter(function(x){return !done(x[0])});if(!left.length)return;
    var card=el('aside',{id:'qa-start',class:'qa-start','aria-label':'เริ่มใช้งาน'},el('div',{class:'qa-start-h'},el('b',null,'เริ่มใช้งาน · '+(steps.length-left.length)+'/'+steps.length),
      (function(){var x=el('button',{type:'button',class:'qa-ic','aria-label':'ซ่อนคำแนะนำเริ่มใช้งาน'},'×');x.addEventListener('click',function(){stSet('hide');card.remove()});return x})()));
    steps.forEach(function(x){var ok=done(x[0]),r=el('button',{type:'button',class:'qa-start-r'+(ok?' ok':''),disabled:ok?true:null},el('span',{class:'qa-start-c','aria-hidden':'true'},ok?'✓':''),el('span',null,el('b',null,x[1]),ok?null:el('span',null,x[2])));
      if(!ok)r.addEventListener('click',x[3]);card.appendChild(r)});
    /* phones: a small chip that opens the list, so it never sits on top of the page */
    if(window.innerWidth<900&&!startOpen){card.classList.add('min');var chip=el('button',{type:'button',class:'qa-start-chip','aria-label':'เริ่มใช้งาน เหลือ '+left.length+' ขั้น'},'เริ่มใช้งาน '+(steps.length-left.length)+'/'+steps.length);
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
    return hd;
  }
  function scroller(){var s=el('div',{class:'qa-scroll'});return s}

  /* ---------- engine hand-off: open / create reports ---------- */
  var pendingZone=null,pendingTask=null,lastFormId=null,backTo='#/';
  function openDoc(docId,itemId,opts){
    var A=window.__qcActions;if(!A)return;
    backTo=location.hash||'#/';
    var p=docId===((window.__qcForm&&window.__qcForm.cur&&window.__qcForm.cur())||'')?Promise.resolve(true):A.openRecord(docId);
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
  function newReportFor(t){var c=t.channel_id&&chById(t.channel_id);pendingTask=taskInfo(t);newReport(c?c.id:null);pendingTask=taskInfo(t)}
  function newReport(chId){
    stSet('report');
    var c=chId&&chById(chId);pendingZone=c&&c.kind==='zone'&&!c.virtual?c.name:null;backTo=location.hash||'#/';
    lastFormId=window.__qcForm&&window.__qcForm.cur&&window.__qcForm.cur();
    setBackLabel();
    if(window.__qcHome&&window.__qcHome.picker)window.__qcHome.picker();
  }
  /* after a new report opens from a channel: its first location starts with the channel's zone */
  function fillZone(){
    if(!pendingZone&&!pendingTask)return;
    var id=window.__qcForm&&window.__qcForm.cur&&window.__qcForm.cur();if(!id||id===lastFormId)return;
    var z=pendingZone,pt=pendingTask;pendingZone=null;pendingTask=null;
    setTimeout(function(){
      if(pt&&window.__qcForm&&window.__qcForm.setTask){window.__qcForm.setTask(pt);z=null}
      var proj=M.projects.filter(function(x){return x.id===M.project})[0],pf=document.getElementById('m-project');
      if(proj&&pf&&!pf.value){pf.value=proj.name;pf.dispatchEvent(new Event('input',{bubbles:true}))}
      var t=document.querySelector('#items .item textarea[aria-label="ตำแหน่ง"]');
      if(z&&t&&!t.value.trim()){t.value=z+' · ';t.dispatchEvent(new Event('input',{bubbles:true}))}
    },250);
  }
  var backBar=null;
  function setBackLabel(){
    if(!backBar)return;var h=backTo,lbl='กลับ';
    var m=/^#\/c\/(.+)$/.exec(h),c=m&&chById(decodeURIComponent(m[1]));
    if(c)lbl='กลับไป #'+c.name;else if(/^#\/t\//.test(h))lbl='กลับไปแชทจุดตรวจ';else if(/^#\/tasks/.test(h))lbl='กลับไปงานของฉัน';else lbl='กลับไปหน้าโครงการ';
    backBar.querySelector('button').lastChild.textContent=lbl;
  }

  /* ---------- views: project home (phone shows the sidebar) ---------- */
  VIEWS.home=function(){
    var first=M.channels.filter(function(c){return c.kind==='zone'})[0];
    /* big screen: the project overview first (review #10); the zones stay one click away in the sidebar */
    if(window.innerWidth>=900&&first){location.replace(VIEWS.overview?'#/overview':'#/c/'+encodeURIComponent(first.id));return}
    mainEl.appendChild(el('p',{class:'qa-empty'},'เลือกชั้นหรือโซนเพื่อดูรายงานและคุยกับทีม'));
  };

  /* ---------- view: channel feed (M2 / desktop Main) ---------- */
  function photoImg(id,alt){var u=W.photoUrl?W.photoUrl(id):'';var i=el('img',{src:u||'',alt:alt||'รูป',loading:'lazy'});return i}
  function avatar(uidv,name){return el('span',{class:'qa-av',style:'background:'+colorOf(uidv),'aria-hidden':'true'},ini(name))}
  function msgView(m){
    var me=m.author===myId()||m.author==='me',who=me?'คุณ':W.nameOf(m.author);
    var box=el('div',{class:'qa-msg'+(me?' me':'')});
    var b=el('div',{class:'qa-bub'},el('div',{class:'who'},el('b',null,who),txt(' · '+fmtTime(m.created_at))));
    if(m.body)b.appendChild(el('div',{class:'txt'},m.body));
    if((m.photos||[]).length){var ph=el('div',{class:'qa-photos'});m.photos.forEach(function(p){ph.appendChild(photoImg(p,'รูปในข้อความ'))});b.appendChild(ph)}
    if(m.pending||m.failed||m.local){
      var st=el('div',{class:'st'+(m.failed?' fail':'')},m.failed?'ส่งไม่สำเร็จ: '+m.failed:m.local?'บันทึกในเครื่องนี้':'รอส่ง · จะส่งเองเมื่อมีสัญญาณ');
      if(m.failed){var r=el('button',{type:'button',class:'qa-btn sm'},'ลองใหม่');r.addEventListener('click',function(){W.retry(m.client_id);refresh()});st.appendChild(r)}
      /* review 1.3: still waiting after 5 s → a button to send now, instead of reloading the page */
      else if(m.pending&&W.retry){var age=Date.now()-(Date.parse(m.created_at)||Date.now()),addR=function(){if(!st.isConnected||st.querySelector('.qa-retry'))return;
          var r2=el('button',{type:'button',class:'qa-btn sm qa-retry'},'ลองส่งอีกครั้ง');r2.addEventListener('click',function(){r2.disabled=true;r2.textContent='กำลังส่ง…';W.retry(m.client_id);if(window.__qcOnline&&window.__qcOnline.reconnect)window.__qcOnline.reconnect();setTimeout(function(){if(liveFeed)liveFeed();refresh()},1500)});st.appendChild(r2)};
        if(age>=5000)addR();else setTimeout(addR,5000-age)}
      b.appendChild(st);
    }else if(me)b.appendChild(el('div',{class:'st'},'✓ ถึงระบบ'));
    box.append(avatar(m.author,who),b);return box;
  }
  function repCard(d,chId){
    var data=d.data,R=repStats(d,chId),its=R.its,m=data.meta||{};
    var who=d.shared?W.nameOf(d.owner||data._owner):((M.me&&M.me.name)||'คุณ'),whoId=d.shared?(d.owner||data._owner):myId();
    var total=R.ok+R.fix+R.bad,state=R.open?(its.some(function(it){var st=statusOf(it);return st.open&&st.late})?'late':'open'):total?'done':'empty';
    var card=el('article',{class:'qa-rep zb-card '+state,'aria-label':docTitle(data)});
    /* photos of the report, or a calm band when there are none */
    var ph=el('div',{class:'zb-ph'+(R.photos.length?'':' none')});
    if(R.photos.length)R.photos.forEach(function(p){var i=photoImg(p,'');i.alt='';ph.appendChild(i)});else ph.appendChild(ic('doc',22));
    var badge=el('span',{class:'zb-badge '+state},state==='done'?'ปิดครบ':state==='late'?'เลยกำหนด':state==='open'?'ค้าง '+R.open:'ยังไม่ลงผล');ph.appendChild(badge);
    card.appendChild(ph);
    var body=el('div',{class:'zb-cb'});
    body.appendChild(el('div',{class:'zb-ct'},el('b',null,docTitle(data)),el('span',null,m.date?fmtDate(m.date):fmtDay(data.updatedAt||data.createdAt))));
    body.appendChild(el('div',{class:'zb-who'},avatar(whoId,who),el('span',null,who+(d.shared?'':' (คุณ)')),R.re?el('span',{class:'qa-pill qa-p-re'},'รอตรวจซ้ำ '+R.re):null));
    /* tally + how much is closed */
    var tl=el('div',{class:'zb-tally'});
    if(R.ok)tl.appendChild(el('span',{class:'t ok'},el('i'),'ผ่าน '+R.ok));
    if(R.fix)tl.appendChild(el('span',{class:'t fix'},el('i'),'ต้องแก้ '+R.fix));
    if(R.bad)tl.appendChild(el('span',{class:'t bad'},el('i'),'ไม่ผ่าน '+R.bad));
    if(!total)tl.appendChild(el('span',{class:'t'},'ยังไม่ลงผล '+its.length+' จุด'));
    body.appendChild(tl);
    var need=R.fix+R.bad;
    if(need){var pc=Math.round(R.closed/need*100);body.appendChild(el('div',{class:'zb-prog',role:'img','aria-label':'แก้แล้ว '+R.closed+' จาก '+need},el('span',{style:'width:'+pc+'%'}),el('em',null,'แก้แล้ว '+R.closed+'/'+need)))}
    /* the open points, each opens its thread */
    var openIts=its.filter(function(it){return statusOf(it).open}).slice(0,3);
    if(openIts.length){var list=el('div',{class:'its'});
      openIts.forEach(function(it){var st=statusOf(it);
        var b=el('button',{type:'button',class:'qa-it'},el('span',{class:'qa-pill '+st.cls},st.label),el('span',{class:'tx'},(function(){var t=itemTitle(it),r=locRest(it.loc,zoneOf(it.loc,M.zones));return t+(r&&r!==t?' · '+r:'')})()));
        b.addEventListener('click',function(){go('#/t/'+encodeURIComponent(d.id)+'/'+encodeURIComponent(it.id))});list.appendChild(b)});
      if(R.open>3)list.appendChild(el('span',{class:'zb-more'},'และอีก '+(R.open-3)+' จุดค้าง'));
      body.appendChild(list)}
    var act=el('div',{class:'zb-act'});
    var o=el('button',{type:'button',class:'qa-btn sm pri'},'เปิดรายงาน');o.addEventListener('click',function(){openDoc(d.id)});act.appendChild(o);
    var sh=el('button',{type:'button',class:'qa-btn sm ghost'},ic('share',16),ONLINE?'ส่งลิงก์ให้คนนอก':'ส่ง PDF / ZIP');sh.addEventListener('click',function(){shareSheet(d)});act.appendChild(sh);
    body.appendChild(act);card.appendChild(body);
    return card;
  }
  /* external share (D-Share): PDF of the report on a link that expires; the chooser picks 1 / 7 / 30 days */
  function loadDoc(id){var A=window.__qcActions,cur=window.__qcForm&&window.__qcForm.cur&&window.__qcForm.cur();return cur===id?Promise.resolve(true):Promise.resolve(A.openRecord(id))}
  function shareSheet(d){
    sheet('ส่ง '+docTitle(d.data)+' ให้คนนอก',function(box,close){
      if(!ONLINE){
        box.appendChild(el('p',{style:'margin:0'},'โหมดออฟไลน์: ส่งเป็นไฟล์ (PDF หรือ ZIP) ผ่าน LINE / อีเมล · ลิงก์หมดอายุใช้ได้ในโหมดออนไลน์'));
        var f=el('button',{type:'button',class:'qa-btn pri big'},'เลือกวิธีส่ง');f.addEventListener('click',function(){loadDoc(d.id).then(function(){close();window.__qcHome.send()})});box.appendChild(f);return}
      var days=7,tri=el('div',{class:'qa-tri',role:'radiogroup','aria-label':'อายุลิงก์'});
      [[1,'1 วัน'],[7,'7 วัน'],[30,'30 วัน']].forEach(function(x){var b=el('button',{type:'button',role:'radio','aria-checked':x[0]===days?'true':'false'},x[1]);b.addEventListener('click',function(){days=x[0];tri.querySelectorAll('button').forEach(function(y){y.setAttribute('aria-checked',y===b?'true':'false')})});tri.appendChild(b)});
      box.append(el('p',{style:'margin:0;font-size:13px;color:var(--qa-mu)'},'คนนอก (ผู้ว่าจ้าง ผู้ควบคุมงาน) เปิดดู PDF ได้โดยไม่ต้องมีบัญชี · คนในโครงการเห็นผ่านแอปอยู่แล้ว'),el('div',{class:'qa-field'},el('span',null,'อายุลิงก์'),tri));
      var out=el('div',{style:'display:flex;flex-direction:column;gap:8px'});
      var go_=el('button',{type:'button',class:'qa-btn pri big'},'สร้างลิงก์');
      go_.addEventListener('click',function(){go_.disabled=true;go_.textContent='กำลังทำ PDF…';
        loadDoc(d.id).then(function(){return window.__qcActions.pdfBlob('full')}).then(function(b){return W.share(d.id,b,days)}).then(function(url){
          go_.hidden=true;var inp=el('input',{value:url,readonly:true,'aria-label':'ลิงก์','style':'min-height:48px;padding:0 10px;border-radius:8px;border:1px solid #C9D2DC'});
          var cp=el('button',{type:'button',class:'qa-btn pri'},'คัดลอกลิงก์');cp.addEventListener('click',function(){(navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(function(){flash('คัดลอกแล้ว · หมดอายุใน '+days+' วัน')},function(){inp.select()})});
          out.append(inp,cp,el('span',{style:'font-size:12px;color:var(--qa-mu)'},'หมดอายุ '+fmtDate(new Date(Date.now()+days*864e5).toISOString())));
          if(navigator.share){var ns=el('button',{type:'button',class:'qa-btn'},'แชร์ผ่านแอปอื่น');ns.addEventListener('click',function(){navigator.share({title:docTitle(d.data),url:url}).catch(function(){})});out.appendChild(ns)}
        },function(e){go_.disabled=false;go_.textContent='สร้างลิงก์';flash('สร้างลิงก์ไม่สำเร็จ: '+((e&&e.message)||'ลองใหม่เมื่อมีสัญญาณ'))})});
      box.append(go_,out);
    });
  }
  function composer(opts){
    var wrap=el('div',null),files=[];
    var tray=el('div',{class:'qa-tray',hidden:true});
    var ta=el('textarea',{rows:'1','aria-label':opts.label||'พิมพ์ข้อความ',placeholder:opts.placeholder||'พิมพ์ข้อความ…'});
    var cam=el('label',{class:'qa-ib','aria-label':'แนบรูป',style:'cursor:pointer'},ic('camera',24));
    var fi=el('input',{type:'file',accept:'image/*',capture:'environment',hidden:true,multiple:true});cam.appendChild(fi);
    var send=el('button',{type:'button',class:'qa-send','aria-label':'ส่ง',disabled:true},ic('send',22));
    function upd(){send.disabled=!ta.value.trim()&&!files.length;ta.style.height='auto';ta.style.height=Math.min(140,ta.scrollHeight)+'px'}
    ta.addEventListener('input',upd);
    ta.addEventListener('keydown',function(e){if(e.key==='Enter'&&((!e.shiftKey&&window.innerWidth>=900)||e.ctrlKey||e.metaKey)){   /* Ctrl/Cmd+Enter sends at any width (tablet + keyboard) */
      e.preventDefault();if(!send.disabled)send.click()}});
    fi.addEventListener('change',function(){
      var fs=[].slice.call(fi.files||[]);fi.value='';
      window.claude.use('assets').then(function(A){
        return Promise.all(fs.map(function(f){return shrink(f).then(function(b){return A.upload(b)}).then(function(r){files.push(r.id);var i=photoImg(r.id,'รูปที่จะส่ง');tray.appendChild(i);tray.hidden=false})}));
      }).then(upd,function(){flash('เก็บรูปไม่สำเร็จ (พื้นที่ในเครื่องเต็ม?)')});
    });
    send.addEventListener('click',function(){
      var body=ta.value.trim();if(!body&&!files.length)return;
      try{W.post({channel_id:opts.channel,item_id:opts.item||null,inspection_id:opts.doc||null,body:body,files:files.slice()})}catch(e){flash(e.message);return}
      if(route.name==='t')stSet('thread');
      ta.value='';files=[];tray.textContent='';tray.hidden=true;upd();if(liveFeed)liveFeed();refresh();
    });
    var row=el('div',{class:'qa-comp'},cam,ta,send);
    wrap.append(tray,row);
    if(opts.note)wrap.insertBefore(el('div',{class:'qa-comp-note'},opts.note),row);
    return wrap;
  }
  function shrink(file){
    return new Promise(function(res){
      var img=new Image(),url=URL.createObjectURL(file);
      img.onload=function(){var m=1600,w=img.naturalWidth,h=img.naturalHeight,k=Math.min(1,m/Math.max(w,h));
        var c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        URL.revokeObjectURL(url);c.toBlob(function(b){res(b||file)},'image/jpeg',0.82)};
      img.onerror=function(){URL.revokeObjectURL(url);res(file)};img.src=url;
    });
  }
  function canPost(c){if(!c||c.virtual||c.legacy)return false;if(c.kind==='announce')return can('ch_manage');return can('ch_post')||can('ins_create')}
  VIEWS.c=function(chId){
    var c=chById(chId);if(!c){mainEl.appendChild(el('p',{class:'qa-empty'},'ไม่พบโซนนี้ หรือคุณไม่มีสิทธิ์เห็น'));return}
    if(c.id!==chId){location.replace('#/c/'+encodeURIComponent(c.id));return}
    if(c.kind==='zone'||c.virtual)zoneBoard(c,chId);else chatRoom(c,chId);
    if(M.unread[chId]){W.markRead(chId);M.unread[chId]=0}
  };
  /* ---------- a zone = where reports are sent (no chat here): progress at a glance + the reports ---------- */
  function zoneStats(chId){
    var its=itemsIn(chId).filter(function(x){return x.st.k!=='none'||x.it.chk||x.it.note}),open=0,late=0,re=0,done=0,checked=0;
    its.forEach(function(x){if(x.st.k==='carried')return;if(x.st.k!=='none')checked++;if(x.st.open){open++;if(x.st.late)late++;if(x.st.k==='re')re++}else if(x.st.k!=='none')done++});
    return {its:its,open:open,late:late,re:re,done:done,checked:checked,pct:checked?Math.round(done/checked*100):0};
  }
  function ring(pct,size,color){
    var NS='http://www.w3.org/2000/svg',r=(size-8)/2,C=2*Math.PI*r,svg=document.createElementNS(NS,'svg');
    svg.setAttribute('viewBox','0 0 '+size+' '+size);svg.setAttribute('width',size);svg.setAttribute('height',size);svg.setAttribute('aria-hidden','true');
    function c_(st,w,da,doff){var e=document.createElementNS(NS,'circle');e.setAttribute('cx',size/2);e.setAttribute('cy',size/2);e.setAttribute('r',r);e.setAttribute('fill','none');e.setAttribute('stroke',st);e.setAttribute('stroke-width',w);
      if(da){e.setAttribute('stroke-dasharray',da);e.setAttribute('stroke-dashoffset',doff);e.setAttribute('stroke-linecap','round');e.setAttribute('transform','rotate(-90 '+size/2+' '+size/2+')')}svg.appendChild(e)}
    c_('var(--qa-soft)',8);if(pct>0)c_(color,8,C+' '+C,C*(1-pct/100));return svg}
  function zoneBoard(c,chId){
    var docs=(M.byChannel[chId]||[]).slice().sort(function(a,b){return String(b.data.updatedAt||'').localeCompare(String(a.data.updatedAt||''))});
    var Z=zoneStats(chId),mayNew=can('ins_create')&&!c.virtual;
    var right=[];
    if(can('ch_manage')&&!c.virtual)right.push(el('a',{class:'qa-ib',href:'#/cs/'+encodeURIComponent(chId),'aria-label':'ตั้งค่าโซนนี้'},ic('gear')));
    var nb=el('button',{type:'button',class:'qa-btn pri sm qa-mainnew',style:'margin-left:4px'},ic('plus',18),'ส่งรายงาน');nb.addEventListener('click',function(){newReport(chId)});
    if(mayNew)right.push(nb);
    mainEl.appendChild(header('#'+c.name+(c.hold?' · '+c.hold:''),docs.length+' รายงาน · ค้าง '+Z.open+(c.standard_ref?' · '+c.standard_ref:''),{right:right}));
    var sc=scroller(),pad=el('div',{class:'zb'});sc.appendChild(pad);mainEl.appendChild(sc);
    /* hero: how far the zone is */
    var col=Z.late?'var(--qa-red)':Z.open?'var(--qa-ora)':'var(--qa-grn)';
    var rg=el('div',{class:'zb-ring',title:'ร้อยละของรายการที่ตรวจแล้วและผ่านหรือแก้เสร็จแล้ว (ไม่ใช่ความคืบหน้าของงาน)'},ring(Z.pct,92,col),el('div',{class:'zb-ring-t'},el('b',null,Z.checked?Z.pct+'%':'–'),el('span',null,Z.checked?'ตรวจผ่าน '+Z.done+'/'+Z.checked:'ยังไม่มีผลตรวจ')));
    function stat(n,label,cls,href){return el(href?'a':'div',{class:'zb-stat'+(cls?' '+cls:''),href:href||null},el('b',null,String(n)),el('span',null,label))}
    var last=docs[0]&&(docs[0].data.meta&&docs[0].data.meta.date||docs[0].data.updatedAt);
    var hero=el('section',{class:'zb-hero','aria-label':'สรุปโซน '+c.name},
      el('div',{class:'zb-hero-top'},rg,el('div',{class:'zb-hero-tx'},
        el('div',{class:'zb-kicker'},c.hold==='H'?'จุดหยุดตรวจ (Hold point)':c.hold==='W'?'จุดเชิญตรวจ (Witness point)':(c.category&&c.category!=='โซนงาน'?c.category:'พื้นที่ส่งรายงาน')),
        el('h3',null,c.name),
        el('div',{class:'zb-sub'},last?'ตรวจล่าสุด '+fmtDay(last):'ยังไม่มีการตรวจ'))),
      el('div',{class:'zb-stats'},stat(docs.length,'รายงาน'),stat(Z.checked,'จุดที่ตรวจ'),stat(Z.open,'ค้างแก้',Z.open?'warn':''),stat(Z.late,'เลยกำหนด',Z.late?'bad':''),stat(Z.re,'รอตรวจซ้ำ',Z.re?'info':'')));
    if(c.hold==='H'&&Z.open)hero.appendChild(el('div',{class:'zb-alert',role:'note'},ic('lock',16),el('span',null,'งานถัดไปในโซนนี้ยังเริ่มไม่ได้ จนกว่าจุดค้าง '+Z.open+' จุดจะผ่านการตรวจซ้ำ')));
    if(mayNew){var cta=el('button',{type:'button',class:'qa-btn pri big zb-cta'},ic('plus',20),'ส่งรายงานในโซนนี้');cta.addEventListener('click',function(){newReport(chId)});hero.appendChild(cta)}
    pad.appendChild(hero);
    /* filter */
    var f=sticky.zbCh===chId&&sticky.zb||'all';
    var withOpen=function(d){return repStats(d,chId).open>0};
    var F=[['all','ทั้งหมด',docs.length],['open','มีจุดค้าง',docs.filter(withOpen).length],['done','ปิดครบ',docs.filter(function(d){return !withOpen(d)}).length]];
    var seg=el('div',{class:'zb-seg',role:'tablist','aria-label':'กรองรายงาน'});
    F.forEach(function(x){var b=el('button',{type:'button',role:'tab','aria-selected':f===x[0]?'true':'false'},x[1],el('span',{class:'n'},String(x[2])));
      b.addEventListener('click',function(){sticky.zb=x[0];sticky.zbCh=chId;render()});seg.appendChild(b)});
    if(docs.length)pad.appendChild(el('div',{class:'zb-bar'},el('h4',null,'รายงานในโซนนี้'),seg));
    var shown=docs.filter(function(d){return f==='all'||(f==='open'?withOpen(d):!withOpen(d))});
    var grid=el('div',{class:'zb-grid'});shown.forEach(function(d){grid.appendChild(repCard(d,chId))});
    if(shown.length)pad.appendChild(grid);
    if(!docs.length)pad.appendChild(el('div',{class:'zb-empty'},emptyArt(),el('b',null,'ยังไม่มีรายงานในโซนนี้'),
      el('span',null,mayNew?'กด “ส่งรายงานในโซนนี้” เพื่อเริ่มตรวจ · รายงานทุกฉบับของโซนจะรวมอยู่ที่นี่':'เมื่อมีคนส่งรายงานในโซนนี้ จะขึ้นที่นี่')));
    else if(!shown.length)pad.appendChild(el('p',{class:'qa-empty'},f==='open'?'ไม่มีรายงานที่ยังค้าง':'ยังไม่มีรายงานที่ปิดครบ'));
    /* zones are for reports only (no chat). The plan tasks of this zone sit under the summary, with a report button each */
    if(!c.virtual)planData().then(function(D){if(route.name!=='c'||route.args[0]!==chId||!pad.isConnected)return;
      var tz=D.ts.filter(function(t){var x=D.S.R[t.id];return x&&!x.sum&&(t.channel_id===chId||t.hold_channel_id===chId)});if(!tz.length)return;
      var td=today(),box=el('section',{class:'zb-plan','aria-label':'งานตามแผนในโซนนี้'},el('div',{class:'zb-bar'},el('h4',null,'งานตามแผนในโซนนี้'),planOn()?el('a',{href:'#/plan',class:'qa-btn sm ghost'},'เปิดแผนงาน'):null));
      tz.sort(function(a,b){return D.S.R[a.id].es<D.S.R[b.id].es?-1:1}).forEach(function(t){var x=D.S.R[t.id],h=heldBy(t),pc=Math.round(+t.pct||0),late=pc<100&&x.ef<td,now=pc<100&&x.es<=td;
        var st=pc>=100?['qa-p-ok','เสร็จ']:h?['qa-p-bad','รอจุดหยุดตรวจ']:late?['qa-p-bad','เลยกำหนด']:now?['qa-p-fix','กำลังทำ']:['','ยังไม่ถึง'];
        var row=el('div',{class:'zb-task'},el('div',{class:'zb-task-t'},el('b',null,t.name),el('span',null,fmtDate(x.es)+' – '+fmtDate(x.ef)+' · '+pc+'%'+(t.det&&t.det.resp?' · '+t.det.resp:'')+' · รายงาน '+linkedReports(t.id).length+(h?' · '+h.label+' '+h.why:''))),
          el('div',{class:'zb-task-bar'},el('i',{style:'width:'+pc+'%'})),el('span',{class:'qa-pill '+st[0]},st[1]));
        if(mayNew&&pc<100){var b=el('button',{type:'button',class:'qa-btn sm'},'ส่งรายงานงานนี้');b.addEventListener('click',function(){newReportFor(t)});row.appendChild(b)}
        box.appendChild(row)});
      pad.insertBefore(box,hero.nextSibling);
      /* the other number: how far the work itself has got, from the plan (separate from the inspection pass rate in the ring) */
      var mode=planMode(),ac=actualPct(tz,D.S,mode),pl=D.BS?plannedPct(tz.filter(function(t){return D.BS.R[t.id]}),D.BS,mode,td):plannedPct(tz,D.S,mode,td);
      hero.appendChild(el('div',{class:'zb-planprog'},el('span',{class:'zb-planprog-l'},'ความคืบหน้าตามแผนงาน'),el('div',{class:'zb-task-bar'},el('i',{style:'width:'+Math.round(ac)+'%'})),
        el('span',null,el('b',null,ac.toFixed(0)+'%'),' · '+refName(D)+' ณ วันนี้ '+pl.toFixed(0)+'%')))}).catch(function(){});
    zonePanel(chId,null);
  }
  function emptyArt(){var d=document.createElement('div');d.className='zb-art';d.setAttribute('aria-hidden','true');
    d.innerHTML='<svg viewBox="0 0 120 96" width="120" height="96"><rect x="24" y="10" width="72" height="80" rx="8" fill="var(--qa-soft)"/><rect x="44" y="4" width="32" height="14" rx="4" fill="var(--qa-pri)"/><rect x="36" y="32" width="12" height="12" rx="3" fill="var(--qa-grn)" opacity=".85"/><rect x="54" y="35" width="30" height="6" rx="3" fill="var(--qa-bd)"/><rect x="36" y="52" width="12" height="12" rx="3" fill="var(--qa-ora)" opacity=".85"/><rect x="54" y="55" width="24" height="6" rx="3" fill="var(--qa-bd)"/><rect x="36" y="72" width="12" height="12" rx="3" fill="var(--qa-bd)"/><rect x="54" y="75" width="28" height="6" rx="3" fill="var(--qa-bd)"/></svg>';return d}
  function repStats(d,chId){var its=(d.data.items||[]).filter(function(it){if(blankRow(it))return false;var x=findItem(d.id,it.id);return !chId||!x||x.ch===chId});
    var o={its:its,ok:0,fix:0,bad:0,open:0,re:0,closed:0,photos:[]};
    its.forEach(function(it){var st=statusOf(it);if(it.res==='ok')o.ok++;else if(it.res==='fix')o.fix++;else if(it.res==='bad')o.bad++;
      if(st.k!=='carried'){if(st.open)o.open++;else if(it.res==='fix'||it.res==='bad')o.closed++}if(st.k==='re')o.re++;
      (it.before||[]).concat(it.after||[]).forEach(function(p){if(o.photos.length<3&&p)o.photos.push(p)})});
    return o}
  /* ---------- chat rooms: one project room by default, more if the team makes them ---------- */
  function chatRoom(c,chId){
    var right=[];
    if(can('ch_manage')&&!c.virtual&&c.kind==='topic')right.push(el('a',{class:'qa-ib',href:'#/cs/'+encodeURIComponent(chId),'aria-label':'ตั้งค่าห้องนี้'},ic('gear')));
    mainEl.appendChild(header((c.kind==='announce'?'':'#')+c.name,c.kind==='announce'?'ประกาศจาก PM / ผู้ดูแล':'ห้องแชทของโครงการ',{right:right}));
    var sc=scroller(),feed=el('div',{class:'qa-feed',id:'qa-feed'});sc.appendChild(feed);mainEl.appendChild(sc);
    var drawn=false;
    function draw(msgs){
      feed.textContent='';var lastDay='';
      if(!(msgs||[]).length)feed.appendChild(el('div',{class:'zb-empty'},el('b',null,c.kind==='announce'?'ยังไม่มีประกาศ':'ยังไม่มีข้อความ'),el('span',null,c.kind==='announce'?'ประกาศของโครงการจะขึ้นที่นี่':'เริ่มคุยกับทีมได้เลย · เรื่องของจุดตรวจแต่ละจุด คุยในหน้าจุดนั้นจะตามได้ง่ายกว่า')));
      (msgs||[]).slice().sort(function(a,b){return String(a.created_at).localeCompare(String(b.created_at))}).forEach(function(m){var day=fmtDay(m.created_at);if(day!==lastDay){feed.appendChild(el('div',{class:'qa-day'},day));lastDay=day}feed.appendChild(msgView(m))});
      if(!drawn||near){sc.scrollTop=sc.scrollHeight;drawn=true}
    }
    var near=true;sc.addEventListener('scroll',function(){near=sc.scrollHeight-sc.scrollTop-sc.clientHeight<80});
    draw([]);
    function load(){if(c.virtual)return;W.messages({channel:chId}).then(function(ms){if(route.name==='c'&&route.args[0]===chId&&feed.isConnected){var k=feedKey(ms);if(k!==load.k){load.k=k;draw(ms)}}}).catch(function(){})}
    load();liveFeed=load;
    if(c.legacy)mainEl.appendChild(el('div',{class:'qa-note info',style:'margin:8px'},'ยังพิมพ์คุยในโครงการนี้ไม่ได้ (ผู้ดูแลระบบยังไม่เปิดระบบแชท)'));
    if(canPost(c))mainEl.appendChild(composer({channel:chId,label:'ข้อความถึง #'+c.name,placeholder:'ข้อความถึง #'+c.name+'…',note:ONLINE?null:'โหมดออฟไลน์: ข้อความเก็บในเครื่องนี้เท่านั้น'}));
    else if(!c.virtual)mainEl.appendChild(el('div',{class:'qa-comp-note'},c.kind==='announce'?'เฉพาะ PM หรือผู้ดูแลที่ประกาศได้':'คุณดูได้ แต่ส่งข้อความในห้องนี้ไม่ได้'));
    if(c.kind==='announce'&&!M.channels.some(function(x){return x.kind==='topic'}))mainEl.insertBefore(el('div',{class:'qa-note info',style:'padding:10px 12px;border-radius:10px;background:var(--qa-n-info);border:1px solid var(--qa-n-info-bd);font-size:14px'},'ห้องแชทของทีมจะขึ้นเมื่อ PM หรือผู้ดูแลเปิดโครงการนี้'),sc);
    lsSJ('qa-lastroom:'+M.project,chId);
    asideEl.hidden=true;
  }
  /* the chat tab: the room used last, else the project room */
  VIEWS.chat=function(){var rooms=chatRooms(),last=lsJ('qa-lastroom:'+M.project,'');
    var r=rooms.filter(function(c){return c.id===last})[0]||rooms.filter(function(c){return c.kind==='topic'})[0]||rooms[0];
    if(r){location.replace('#/c/'+encodeURIComponent(r.id));return}
    mainEl.appendChild(header('แชท',null,{}));
    mainEl.appendChild(el('div',{class:'zb-empty',style:'margin:16px'},el('b',null,'ยังไม่มีห้องแชท'),el('span',null,can('ch_manage')?'กด + ที่หัวข้อ “แชท” ในหน้าโครงการเพื่อสร้างห้อง':'ให้ PM หรือผู้ดูแลสร้างห้องแชทของโครงการ')));
  };
  function chatRooms(){return M.channels.filter(function(c){return c.kind==='topic'||c.kind==='announce'})}
  /* ---------- zone panel (desktop right column, canvas Main): every check item in the zone ---------- */
  function sigOf(x){var it=x.it;return [it.res,it.rres,it.st,it.asg,it.due,(it.after||[]).length,it.fnote||''].join('|')}
  function seenMap(){return lsJ('qa-seen:'+(myId()||''),{})}
  function isUnread(x){if(isMine(x.doc))return false;return seenMap()[x.doc.id+'/'+x.it.id]!==sigOf(x)}
  function markSeen(list){var m=seenMap();[].concat(list).forEach(function(x){m[x.doc.id+'/'+x.it.id]=sigOf(x)});lsSJ('qa-seen:'+(myId()||''),m)}
  var REP={};
  function zonePanel(chId,selKey){
    var c=chById(chId);if(!c)return;
    var its=itemsIn(chId).filter(function(x){return x.st.k!=='none'||(x.it.chk||x.it.note)});
    var rank=function(x){return x.st.open?(x.st.late?0:x.st.k==='re'?2:1):3};
    its.sort(function(a,b){return rank(a)-rank(b)||String(b.doc.data.updatedAt||'').localeCompare(String(a.doc.data.updatedAt||''))});
    asideEl.hidden=false;
    var flt=sticky.zf&&sticky.zfCh===chId?sticky.zf:'all',q=sticky.zfCh===chId&&sticky.zq||'';
    /* header: zone, what it covers, create report */
    var hd=el('header',{class:'qa-zh'});
    var top=el('div',{class:'qa-zh-top'},el('span',{class:'h','aria-hidden':'true'},c.kind==='announce'?'!':'#'),
      el('div',{class:'qa-tt'},el('h2',null,c.name),el('div',{class:'qa-sub'},[c.category&&c.category!=='โซนงาน'?c.category:'',c.standard_ref||'',its.length+' จุด'].filter(Boolean).join(' · '))));
    if(can('ins_create')&&!c.virtual&&c.kind!=='announce'){var nb=el('button',{type:'button',class:'qa-btn pri sm','aria-haspopup':'dialog'},ic('plus',18),'สร้างรายงาน');nb.addEventListener('click',function(){newReport(chId)});top.appendChild(nb)}
    hd.appendChild(top);
    var sl=el('label',{class:'qa-zs'},ic('search',16));var si=el('input',{type:'search','aria-label':'ค้นหาในโซนนี้',placeholder:'ค้นหาในโซนนี้ · Ctrl+K',value:q});sl.appendChild(si);hd.appendChild(sl);
    var unread=its.filter(isUnread);
    if(unread.length){var ur=el('div',{class:'qa-zu',role:'status'},el('span',{class:'d','aria-hidden':'true'}),el('span',{style:'flex:1'},'ยังไม่อ่าน '+unread.length+' รายการ'));
      var ra=el('button',{type:'button'},'อ่านทั้งหมดแล้ว');ra.addEventListener('click',function(){markSeen(unread);if(M.unread[chId]){W.markRead(chId);M.unread[chId]=0}render()});ur.appendChild(ra);hd.appendChild(ur)}
    var cats={};its.forEach(function(x){var k=(x.it.cat||'').trim();if(k)cats[k]=(cats[k]||0)+1});
    var F=[['all','ทั้งหมด',its.length],['fix','ต้องแก้',its.filter(function(x){return x.st.open&&x.st.k!=='re'}).length],['re','รอตรวจซ้ำ',its.filter(function(x){return x.st.k==='re'}).length],['late','เลยกำหนด',its.filter(function(x){return x.st.late}).length]]
      .concat(Object.keys(cats).sort(function(a,b){return cats[b]-cats[a]}).slice(0,6).map(function(k){return ['cat:'+k,k,null]}));
    var fr=el('div',{class:'qa-chips qa-zf',role:'group','aria-label':'กรองรายการ'});
    F.forEach(function(f){var b=el('button',{type:'button',class:'qa-chip'+(f[0]==='fix'?' fix':''),'aria-pressed':flt===f[0]?'true':'false'},f[1]+(f[2]!=null?' '+f[2]:''));
      b.addEventListener('click',function(){sticky.zf=f[0];sticky.zfCh=chId;render()});fr.appendChild(b)});
    hd.appendChild(fr);asideEl.appendChild(hd);
    var list=el('div',{class:'qa-scroll qa-zl'});asideEl.appendChild(list);
    var shown=its.filter(function(x){return flt==='all'||(flt==='fix'&&x.st.open&&x.st.k!=='re')||(flt==='re'&&x.st.k==='re')||(flt==='late'&&x.st.late)||(flt.indexOf('cat:')===0&&(x.it.cat||'').trim()===flt.slice(4))});
    var cards=shown.map(function(x){var n=postCard(x,selKey===x.doc.id+'/'+x.it.id);list.appendChild(n);return {n:n,t:(itemTitle(x.it)+' '+(x.it.loc||'')+' '+(x.it.cat||'')+' '+(x.it.note||'')).toLowerCase()}});
    var empty=el('p',{class:'qa-empty',hidden:true},'ไม่มีรายการที่ตรงกัน');list.appendChild(empty);
    function filt(){var v=si.value.trim().toLowerCase();sticky.zq=si.value;sticky.zfCh=chId;var k=0;cards.forEach(function(c_){var on=!v||c_.t.indexOf(v)>=0;c_.n.hidden=!on;if(on)k++});empty.hidden=k>0}
    si.addEventListener('input',filt);filt();
    if(!shown.length){empty.hidden=false;empty.textContent=its.length?'ไม่มีรายการในกลุ่มนี้':'ยังไม่มีจุดตรวจในโซนนี้ · กด “+ รายงาน” เพื่อเริ่มตรวจ'}
    var sel=list.querySelector('.qa-post.sel');if(sel)setTimeout(function(){sel.scrollIntoView({block:'nearest'})},0);
    if(!c.virtual&&W.replies)W.replies(chId).then(function(n){REP[chId]=n||{};list.querySelectorAll('.qa-post').forEach(function(p_){var k=p_.getAttribute('data-sid'),r=(n||{})[k]||0;var e=p_.querySelector('.rp');if(e)e.lastChild.textContent=String(r);var sy=p_.querySelector('.sy');if(sy)sy.hidden=!(n||{})['~'+k]})}).catch(function(){});
  }
  function postCard(x,sel){
    var it=x.it,un=isUnread(x),sid=sidOf(x.doc.id,it.id),rest=locRest(it.loc,x.zone);
    var a=el('a',{class:'qa-post'+(sel?' sel':'')+(un?' un':''),href:'#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(it.id),'data-sid':sid,'aria-current':sel?'true':null,
      'aria-label':(un?'ยังไม่อ่าน · ':'')+x.st.label+' · '+itemTitle(it)+(rest?' · '+rest:'')});
    if(un)a.appendChild(el('span',{class:'qa-ud','aria-hidden':'true',title:'ยังไม่อ่าน'}));
    var th=el('div',{class:'qa-th'});var ph=(it.before||[])[0]||(it.after||[])[0];
    if(ph){var im=photoImg(ph,'');im.alt='';th.appendChild(im)}else th.appendChild(ic('camera',22));
    a.appendChild(th);
    var who=it.asg?W.nameOf(it.asg):(x.st.open?'ยังไม่มอบหมาย':(isMine(x.doc)?'คุณ':W.nameOf(x.doc.owner||x.doc.data._owner)));
    var due=it.due&&x.st.open?(x.st.late?'เลย '+fmtDate(it.due):'ครบ '+fmtDate(it.due)):'';
    var body=el('div',{class:'qa-pb'},
      el('div',{class:'l1'},el('span',{class:'qa-pill qa-p-'+stKey(x.st)},x.st.label),el('span',{class:'mu'},[it.cat||'',rest].filter(Boolean).join(' · ')||(x.doc.data.meta&&x.doc.data.meta.docno)||'')),
      el('b',null,itemTitle(it)),
      el('div',{class:'l3'},el('span',{class:'w'},(it.asg||!x.st.open)?el('span',{class:'qa-av xs',style:'background:'+colorOf(it.asg||x.doc.owner||myId()),'aria-hidden':'true'},ini(it.asg?who:(isMine(x.doc)?(M.me&&M.me.name):who))):null,txt(who)),
        due?el('span',{class:x.st.late?'late':''},due):null,
        el('span',{class:'rp','aria-label':'ข้อความ'},ic('chat',14),txt(String(((REP[x.ch]||{})[sid])||0))),
        el('span',{class:'sy',hidden:true},'รอส่ง')));
    a.appendChild(body);
    return a;
  }
  function stKey(st){return st.k==='ok'||st.k==='closed'?'ok':st.k==='re'?'re':(st.late||st.k==='bad'||st.k==='again')?'bad':st.k==='none'?'mu':'fix'}
  function stColor(st){return {ok:'var(--qa-grn)',re:'var(--qa-blu)',bad:'var(--qa-red)',fix:'var(--qa-ora)',mu:'var(--qa-mu)'}[stKey(st)]}
  function taskCard(x,extra){
    var c=stColor(x.st),b=el('a',{class:'qa-task',href:'#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(x.it.id),style:'border-left-color:'+c});
    b.append(el('span',{class:'qa-pill qa-p-'+stKey(x.st)},x.st.label),el('b',null,itemTitle(x.it)),
      el('span',{class:'m'},el('span',null,(x.zone?'#'+x.zone:'ไม่ระบุโซน')+(function(){var r=locRest(x.it.loc,x.zone),t=itemTitle(x.it);return r&&r!==t?' · '+r:''})()+' · '+(x.doc.data.meta&&x.doc.data.meta.docno||'')+(x.it.asg?' · '+W.nameOf(x.it.asg):'')+(extra?' · '+extra:'')),el('span',null,x.it.due?(x.st.late?'เลย '+fmtDate(x.it.due):'ครบ '+fmtDate(x.it.due)):'')));
    return b;
  }

  /* ---------- view: check-item thread (M3): the item, its history and the team's chat ---------- */
  function evRow(color,who,what,at,extra){
    var r=el('div',{class:'qa-ev'},el('span',{class:'dot',style:'background:'+color}),el('div',{style:'flex:1;min-width:0'},el('b',null,who),txt(' '+what),at?el('span',{style:'margin-left:6px;font-size:12px'},fmtDay(at)+' '+fmtTime(at)):null));
    if(extra)r.lastChild.appendChild(extra);return r;
  }
  function photoRow(ids,label){if(!(ids||[]).length)return null;var p=el('div',{class:'qa-photos'},el('span',{class:'lbl'},label));ids.forEach(function(id){p.appendChild(photoImg(id,label))});return p}
  VIEWS.t=function(docId,itemId){
    var x=findItem(docId,itemId);
    if(!x){mainEl.appendChild(header('จุดตรวจ','',{back:'#/'}));mainEl.appendChild(el('p',{class:'qa-empty'},'ไม่พบรายการนี้ (อาจถูกลบ หรือยังส่งมาไม่ถึงเครื่องนี้)'));return}
    var it=x.it,d=x.doc,data=d.data,st=x.st,ch=chById(x.ch),me=myId(),own=isMine(d);
    markSeen(x);zonePanel(x.ch,d.id+'/'+it.id);
    mainEl.appendChild(header(itemTitle(it),(x.zone?'#'+x.zone+' · ':'')+docTitle(data),{back:'#/c/'+encodeURIComponent(x.ch)}));
    var sc=scroller(),feed=el('div',{class:'qa-feed'});sc.appendChild(feed);mainEl.appendChild(sc);
    /* the item card */
    var card=el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:8px'});
    card.append(el('div',{style:'display:flex;gap:8px;align-items:center;flex-wrap:wrap'},el('span',{class:'qa-pill qa-p-'+stKey(st)},st.label),
      it.cat?el('span',{class:'qa-pill qa-p-mu'},it.cat):null,it.ref?el('span',{class:'qa-pill qa-p-pur'},'แบบ '+it.ref):null,
      (+it.rnd||1)>1?el('span',{class:'qa-pill qa-p-re'},'ตรวจรอบที่ '+it.rnd):null),
      el('b',{style:'font-size:17px'},itemTitle(it)),
      el('div',{style:'font-size:14px;color:var(--qa-mu)'},'ตำแหน่ง: '+(it.loc||'ไม่ระบุ')+(it.asg?' · ผู้แก้: '+W.nameOf(it.asg):'')+(it.due?' · ครบกำหนด '+fmtDate(it.due):'')));
    if(it.note)card.appendChild(el('div',{style:'white-space:pre-wrap'},it.note));
    /* where it is on the drawing (docs/PLAN-MARKING.md §6) */
    (function(){var P=data.plan,q=P&&(P.pins&&P.pins[it.id]||[]).filter(function(q){return P.sheets[q.s]})[0];if(!q)return;var sh=P.sheets[q.s];
      var box=el('button',{type:'button',class:'qa-mini','aria-label':'ดูตำแหน่งบนแบบ '+(sh.name||'')});
      var im=photoImg(sh.a,'แบบ '+(sh.name||''));var wrap=el('span',{class:'qa-mini-in',style:'aspect-ratio:'+(sh.w||4)+'/'+(sh.h||3)},im,el('span',{class:'qa-mini-pin st-'+stKey(st),style:'left:'+(q.x*100)+'%;top:'+(q.y*100)+'%'}));
      box.append(wrap,el('span',{class:'qa-mini-cap'},'ดูบนแบบ: '+(sh.name||'แบบแปลน')));
      box.addEventListener('click',function(){openDoc(d.id,it.id,{plan:true})});card.appendChild(box)})();
    var pb=photoRow(it.before,'รูปที่พบ'),pa=photoRow(it.after,'รูปหลังแก้');if(pb)card.appendChild(pb);if(pa)card.appendChild(pa);
    feed.appendChild(card);
    /* actions by role and state */
    var acts=el('div',{class:'qa-actions'});
    function btn(label,cls,fn){var b=el('button',{type:'button',class:'qa-btn '+(cls||'')},label);b.addEventListener('click',fn);acts.appendChild(b);return b}
    /* 007 rules: the fixer never closes their own fix; recheck needs ins_recheck on someone else's report;
       assigning in someone else's report needs ins_assign */
    var fixer=!!me&&it.asg===me;
    if(st.k==='carried'){var to=String(it.cto||''),nd=to.slice(0,to.indexOf('.')),ni=to.slice(to.indexOf('.')+1);
      feed.appendChild(el('div',{class:'qa-card',style:'padding:12px;background:var(--qa-p-re);color:var(--qa-blu)'},'จุดนี้ตามต่อในรายงานรอบถัดไป (รอบ '+((+it.rnd||1)+1)+') · ทำงานต่อในฉบับใหม่'));
      if(nd)btn('ไปที่ฉบับใหม่','pri big',function(){go('#/t/'+encodeURIComponent(nd)+'/'+encodeURIComponent(ni))})}
    if(ONLINE&&!own&&fixer&&st.open&&st.k!=='re'&&can('ins_fix'))btn('แจ้งแก้แล้ว','pri big',function(){fixSheet(x)});
    if(ONLINE&&!own&&st.k==='re'&&!fixer&&can('ins_recheck'))btn('ตรวจซ้ำ','pri big',function(){recheckSheet(x)});
    if(ONLINE&&!own&&st.open&&st.k!=='carried'&&can('ins_assign'))btn(it.asg?'เปลี่ยนผู้แก้':'มอบหมายผู้แก้','big',function(){assignSheet_(x)});
    if(own&&st.open)btn(st.k==='re'?(fixer?'รอผู้ตรวจคนอื่นตรวจซ้ำ':'ตรวจซ้ำในรายงาน'):it.asg?'แก้การมอบหมาย':'มอบหมายผู้แก้',st.k==='re'&&!fixer?'pri big':'big',function(){openDoc(d.id,it.id)});
    if(ONLINE&&st.k==='re'&&fixer)feed.appendChild(el('p',{style:'margin:0;font-size:13px;color:var(--qa-mu)'},'คุณเป็นผู้แก้จุดนี้ จึงปิดงานเองไม่ได้ ผู้ตรวจคนอื่นจะตรวจซ้ำ'));
    btn('เปิดในรายงาน','',function(){openDoc(d.id,it.id)});
    if(own)btn((data.plan&&data.plan.pins&&(data.plan.pins[it.id]||[]).length)?'แก้ตำแหน่งบนแบบ':'ระบุบนแบบแปลน','',function(){openDoc(d.id,it.id,{plan:true})});
    feed.appendChild(acts);
    /* history from the item itself (works offline) + server events + messages */
    var hist=el('div',{style:'display:flex;flex-direction:column;gap:6px'});feed.appendChild(el('h3',{style:'margin:8px 0 0;font-size:14px;color:var(--qa-mu)'},'ความเคลื่อนไหว'));feed.appendChild(hist);
    var owner=own?'คุณ':W.nameOf(d.owner||data._owner);
    var base=[];
    base.push({t:data.createdAt||'',n:evRow('#98A2B3',owner,'บันทึกในรายงาน '+docTitle(data),data.createdAt)});
    if(it.res)base.push({t:data.createdAt||'',n:evRow(stColor(statusOf({res:it.res})),owner,'ลงผล “'+(it.res==='ok'?'ผ่าน':it.res==='bad'?'ไม่ผ่าน':'ต้องแก้ไข')+'”',null)});
    if(it.asg)base.push({t:data.createdAt||'',n:evRow('var(--qa-ora)',owner,'มอบหมายให้ '+W.nameOf(it.asg)+(it.due?' ครบ '+fmtDate(it.due):''),null)});
    if(it.st==='fixed'||it.fnote)base.push({t:it.rat||'',n:evRow('#1F5FA8',it.asg?W.nameOf(it.asg):'ผู้แก้','แจ้งแก้แล้ว'+(it.fnote?': '+it.fnote:''),null)});
    if(it.rres)base.push({t:it.rdate||'',n:evRow(it.rres==='ok'?'var(--qa-grn)':'var(--qa-red)',owner,'ตรวจซ้ำ “'+(it.rres==='ok'?'ผ่าน':'ยังไม่ผ่าน')+'”'+(it.rnote?': '+it.rnote:''),it.rdate)});
    function drawHist(evs,msgs){
      hist.textContent='';
      var all=base.slice();
      (evs||[]).forEach(function(e){var k={assign:'มอบหมาย',status:'เปลี่ยนสถานะ',due:'กำหนดวัน',recheck:'ตรวจซ้ำ',recheck_conflict:'ตรวจซ้ำชนกัน',created:'สร้างรายการ',deleted:'ลบรายการ'}[e.kind]||e.kind;
        if(e.kind==='edited'){var FL={chk:'รายการตรวจ',loc:'ตำแหน่ง',res:'ผลตรวจ',note:'หมายเหตุ',cat:'หมวดงาน',ref:'อ้างอิงแบบ'},RL={ok:'ผ่าน',fix:'ต้องแก้ไข',bad:'ไม่ผ่าน'},vv=function(x){x=e.note==='res'?(RL[x]||'ว่าง'):(x||'ว่าง');return '“'+(x.length>60?x.slice(0,60)+'…':x)+'”'};
          all.push({t:e.created_at,n:evRow('#8A5A00',W.nameOf(e.actor),'แก้'+(FL[e.note]||e.note)+' '+vv(e.from_value)+' → '+vv(e.to_value),e.created_at)});return}
        all.push({t:e.created_at,n:evRow('#5B6B7F',W.nameOf(e.actor),k+(e.to_value?' → '+e.to_value:'')+(e.note?' · '+e.note:''),e.created_at)})});
      (msgs||[]).forEach(function(m){all.push({t:m.created_at,n:msgView(m)})});
      all.sort(function(a,b){return String(a.t).localeCompare(String(b.t))}).forEach(function(e){hist.appendChild(e.n)});
    }
    drawHist([],[]);
    var ev=[],ms=[];
    function loadT(){Promise.all([ONLINE?W.itemEvents([sidOf(d.id,it.id)]).catch(function(){return []}):Promise.resolve([]),W.messages({item:sidOf(d.id,it.id)}).catch(function(){return []})]).then(function(r){
      if(route.name!=='t'||route.args[1]!==itemId||!hist.isConnected)return;var k=feedKey(r[0])+feedKey(r[1]);if(k===loadT.k)return;loadT.k=k;
      var nb=!loadT.done||sc.scrollHeight-sc.scrollTop-sc.clientHeight<80;ev=r[0]||[];ms=r[1]||[];drawHist(ev,ms);if(nb)sc.scrollTop=sc.scrollHeight;loadT.done=true})}
    loadT();liveFeed=loadT;
    if(ch&&!ch.virtual&&!ch.legacy&&(can('ch_post')||it.asg===me||own))mainEl.appendChild(composer({channel:ch.id,item:sidOf(d.id,it.id),doc:d.id,label:'ข้อความในจุดตรวจนี้',placeholder:'คุยเรื่องจุดนี้…',note:ONLINE?null:'โหมดออฟไลน์: ข้อความเก็บในเครื่องนี้เท่านั้น'}));
  };
  function sidOf(docId,itemId){return docId+'.'+itemId}
  function sheet(title,build){
    var back=el('div',{class:'qa-sheet',role:'dialog','aria-modal':'true','aria-label':title}),box=el('div',{class:'qa-sb'});
    function close(){document.removeEventListener('keydown',key,true);back.remove()}
    function key(e){if(e.key==='Escape'){e.stopPropagation();close()}}
    box.appendChild(el('h2',null,title));build(box,close);back.appendChild(box);
    back.addEventListener('mousedown',function(e){if(e.target===back)close()});document.addEventListener('keydown',key,true);
    root.appendChild(back);var f=box.querySelector('input,textarea,button');if(f)f.focus();return close;
  }
  function photoPicker(box,list){
    var tray=el('div',{class:'qa-photos'});
    var lab=el('label',{class:'qa-btn',style:'cursor:pointer'},ic('camera',20),'ถ่าย / เลือกรูป');
    var fi=el('input',{type:'file',accept:'image/*',capture:'environment',hidden:true,multiple:true});lab.appendChild(fi);
    fi.addEventListener('change',function(){var fs=[].slice.call(fi.files||[]);fi.value='';
      window.claude.use('assets').then(function(A){return Promise.all(fs.map(function(f){return shrink(f).then(function(b){return A.upload(b)}).then(function(r){list.push(r.id);tray.appendChild(photoImg(r.id,'รูปหลังแก้'))})}))})});
    box.append(lab,tray);
  }
  function assignSheet_(x){
    sheet((x.it.asg?'เปลี่ยนผู้แก้ · ':'มอบหมายผู้แก้ · ')+itemTitle(x.it),function(box,close){
      var sel=el('select',{'aria-label':'มอบหมายให้'},el('option',{value:''},'— เลือกคน —'));
      var due=el('input',{type:'date','aria-label':'กำหนดแก้เสร็จ',value:x.it.due||''});
      W.projectPeople().then(function(ps){(ps||[]).filter(function(p){return p.base!=='viewer'}).forEach(function(p){sel.appendChild(el('option',{value:p.id},p.name||p.email))});sel.value=x.it.asg||''});
      var b=el('button',{type:'button',class:'qa-btn pri big'},'บันทึก');
      b.addEventListener('click',function(){if(!sel.value){flash('เลือกคนก่อน');return}b.disabled=true;
        Promise.resolve(window.__qcOnline.assign(x.doc.id,x.it.id,sel.value,due.value)).then(function(){close();flash('มอบหมายแล้ว'+(navigator.onLine?'':' · จะส่งเมื่อมีสัญญาณ'));refresh()},function(e){b.disabled=false;flash(e.message)})});
      box.append(el('label',{class:'qa-field'},el('span',null,'มอบหมายให้'),sel),el('label',{class:'qa-field'},el('span',null,'กำหนดแก้เสร็จ'),due),b);
    });
  }
  function fixSheet(x){
    sheet('แจ้งแก้แล้ว · '+itemTitle(x.it),function(box,close){
      var after=[],note=el('textarea',{'aria-label':'สิ่งที่แก้',placeholder:'แก้อะไรไป เช่น ต่อทาบเหล็กเพิ่มเป็น 40d'});
      box.appendChild(el('label',{class:'qa-field'},el('span',null,'สิ่งที่แก้'),note));
      photoPicker(box,after);
      var go_=el('button',{type:'button',class:'qa-btn pri big'},'ส่งให้ผู้ตรวจตรวจซ้ำ');
      go_.addEventListener('click',function(){
        if(!after.length&&!note.value.trim()){flash('ใส่รูปหลังแก้หรือบอกว่าแก้อะไร');return}
        go_.disabled=true;window.__qcOnline.reportFixed(x.doc.id,x.it.id,note.value.trim(),after).then(function(){close();flash('แจ้งแก้แล้ว · รอผู้ตรวจตรวจซ้ำ');refresh()},function(e){go_.disabled=false;flash((e&&e.message)||'แจ้งไม่สำเร็จ')});
      });
      box.appendChild(go_);
    });
  }
  function recheckSheet(x){
    sheet('ตรวจซ้ำ · '+itemTitle(x.it),function(box,close){
      var res='',after=[],note=el('textarea',{'aria-label':'หมายเหตุผลตรวจซ้ำ',placeholder:'หมายเหตุ (ต้องใส่เมื่อยังไม่ผ่าน)'});
      var tri=el('div',{class:'qa-actions',role:'radiogroup','aria-label':'ผลตรวจซ้ำ'});
      [['ok','ผ่าน'],['bad','ยังไม่ผ่าน']].forEach(function(r){var b=el('button',{type:'button',role:'radio','aria-checked':'false',class:'qa-btn big'},r[1]);
        b.addEventListener('click',function(){res=r[0];tri.querySelectorAll('button').forEach(function(y){y.setAttribute('aria-checked',y===b?'true':'false');y.classList.toggle('pri',y===b)})});tri.appendChild(b)});
      box.append(tri,el('label',{class:'qa-field'},el('span',null,'หมายเหตุ'),note));photoPicker(box,after);
      var go_=el('button',{type:'button',class:'qa-btn pri big'},'บันทึกผลตรวจซ้ำ');
      go_.addEventListener('click',function(){
        if(!res){flash('เลือกผลตรวจซ้ำก่อน');return}if(res==='bad'&&!note.value.trim()){flash('บอกเหตุผลที่ยังไม่ผ่าน');note.focus();return}
        go_.disabled=true;window.__qcOnline.recheck(x.doc.id,x.it.id,res,note.value.trim(),after).then(function(){close();flash(res==='ok'?'ปิดงานแล้ว':'ส่งกลับให้แก้อีกครั้ง');refresh()},function(e){go_.disabled=false;flash((e&&e.message)||'บันทึกไม่สำเร็จ')});
      });
      box.appendChild(go_);
    });
  }

  /* ---------- view: my tasks (M5 / D-MyTasks) ---------- */
  VIEWS.tasks=function(tab){
    stSet('tasks');
    var t=tasks();tab=tab||(t.fix.length?'fix':t.re.length?'re':t.mine.length||!t.none.length?'mine':'none');
    var me=M.me||{};
    var hd=el('header',{class:'qa-hd qa-navy',style:'flex-direction:column;align-items:stretch;gap:10px;padding:14px 16px'});
    hd.append(el('div',{style:'display:flex;align-items:center;gap:10px'},avatar(me.id,me.name),el('div',{class:'qa-tt'},el('h2',null,'งานของฉัน'),el('div',{class:'qa-sub'},(me.name||'')+' · '+roleLine()))));
    var kp=el('div',{class:'qa-kpis'});
    [[t.late.length,'เลยกำหนด','#FF9C94','late'],[t.re.length,'รอฉันตรวจซ้ำ','#9CCBFF','re'],[t.fix.length,'ฉันต้องแก้','#FFD08A','fix']].concat(t.none.length?[[t.none.length,'ยังไม่มอบหมาย','#E0E7F0','none']]:[]).forEach(function(k){kp.appendChild(el('a',{href:'#/tasks/'+k[3],'aria-current':tab===k[3]?'true':null,class:'qa-kpi',style:'background:rgba(255,255,255,'+(tab===k[3]?'.22':'.1')+');border:0;color:#fff;text-decoration:none'},el('b',{style:'color:'+k[2]},String(k[0])),el('span',{style:'color:#C9D6E6'},k[1])))});
    hd.appendChild(kp);mainEl.appendChild(hd);
    var TABS=[['fix','ฉันต้องแก้',t.fix],['re','รอตรวจซ้ำ',t.re],['req','ใบขอตรวจ',t.req],['mine','ติดตามที่มอบ',t.mine],['late','เลยกำหนด',t.late],['none','ยังไม่มอบหมาย',t.none],['plan','งานในแผน',null]];
    var tl=el('div',{class:'qa-chips',role:'tablist','aria-label':'ประเภทงาน',style:'padding:10px 12px;background:var(--qa-card);border-bottom:1px solid var(--qa-bd)'});
    TABS.forEach(function(x){var a=el('a',{role:'tab',class:'qa-chip',href:'#/tasks/'+x[0],'aria-selected':tab===x[0]?'true':'false'},x[1]+(x[2]?' '+x[2].length:''));tl.appendChild(a)});
    mainEl.appendChild(tl);
    /* the chosen tab is always on screen (review #7) */
    requestAnimationFrame(function(){var on=tl.querySelector('[aria-selected="true"]');if(on&&on.scrollIntoView)on.scrollIntoView({inline:'center',block:'nearest'})});
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    pad.appendChild(el('h3',{style:'margin:0;font-size:15px'},(TABS.filter(function(x){return x[0]===tab})[0]||['',''])[1]));
    if(tab==='plan'){planTasksMine(pad);return}
    if(tab==='req'){
      if(!ONLINE){pad.appendChild(el('p',{class:'qa-empty'},'ใบขอตรวจใช้ได้ในโหมดออนไลน์ (โฟร์แมนขอ → QC รับนัด)'));return}
      var nb=el('button',{type:'button',class:'qa-btn pri'},ic('plus',18),'ขอตรวจงาน');nb.addEventListener('click',function(){window.__qcOnline.requestForm({})});pad.appendChild(nb);
      t.req.forEach(function(r){var c=r.status==='requested'?'var(--qa-ora)':'var(--qa-blu)';
        var a=el('button',{type:'button',class:'qa-task',style:'border-left-color:'+c},el('span',{class:'qa-pill '+(r.status==='requested'?'qa-p-fix':'qa-p-re')},r.status==='requested'?'รอรับนัด':'รับนัดแล้ว'),el('b',null,r.title),
          el('span',{class:'m'},el('span',null,r.inspector_id===myId()?'ขอโดย '+W.nameOf(r.requested_by):'ผู้ตรวจ '+W.nameOf(r.inspector_id)),el('span',null,fmtDay(r.scheduled_at)+' '+fmtTime(r.scheduled_at))));
        a.addEventListener('click',function(){window.__qcOnline.tasks('req')});pad.appendChild(a)});
      if(!t.req.length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีใบขอตรวจที่ค้าง'));return;
    }
    var list=(TABS.filter(function(x){return x[0]===tab})[0]||[])[2]||[];
    list.forEach(function(x){pad.appendChild(taskCard(x))});
    if(!list.length)pad.appendChild(el('p',{class:'qa-empty'},{fix:'ไม่มีงานแก้ที่มอบให้คุณ',re:'ไม่มีรายการรอตรวจซ้ำ',mine:'ยังไม่ได้มอบงานแก้ให้ใคร',late:'ไม่มีงานเลยกำหนด',none:'ทุกรายการที่ต้องแก้มีผู้รับผิดชอบแล้ว'}[tab]||''));
  };

  /* ---------- view: notifications (M19) ---------- */
  VIEWS.noti=function(){
    mainEl.appendChild(header('แจ้งเตือน','เฉพาะสิ่งที่เกี่ยวกับคุณ',{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var t=tasks(),rows=[];
    t.fix.forEach(function(x){rows.push([x,'มอบงานแก้ให้คุณ','var(--qa-ora)'])});
    t.re.forEach(function(x){rows.push([x,'แจ้งแก้แล้ว · รอคุณตรวจซ้ำ','#1F5FA8'])});
    t.late.forEach(function(x){rows.push([x,'เลยกำหนดแล้ว','var(--qa-red)'])});
    rows.forEach(function(r){pad.appendChild(taskCard(r[0],r[1]))});
    t.req.forEach(function(r){pad.appendChild(el('a',{class:'qa-task',href:'#/tasks/req',style:'border-left-color:#B26B00'},el('b',null,'ใบขอตรวจ: '+r.title),el('span',{class:'m'},el('span',null,W.nameOf(r.requested_by)),el('span',null,fmtDay(r.scheduled_at)))))});
    if(!pad.children.length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีอะไรใหม่ · งานที่มอบให้คุณ ผลตรวจซ้ำ และใบขอตรวจจะขึ้นที่นี่'));
    pad.appendChild(el('a',{class:'qa-row qa-card',href:'#/profile'},el('span',{class:'qa-ico'},ic('bell',20)),el('span',{class:'qa-rt'},el('b',null,'ตั้งค่าการแจ้งเตือนและ LINE'),el('span',null,'รับงานผ่าน LINE แม้ปิดแอป')),ic('chev',20)));
  };

  /* ---------- view: search across channels (M30 / D-Search) ---------- */
  VIEWS.search=function(q){
    q=q||'';
    mainEl.appendChild(header('ค้นหา','ทั้งโครงการ',{back:'#/'}));
    var inp=el('input',{type:'search',value:q,'aria-label':'ค้นหา',placeholder:'คำในรายการ ตำแหน่ง เลขที่ หรือข้อความ',style:'width:100%;min-height:52px;padding:0 14px;border-radius:8px;border:1px solid #C9D2DC;font-size:17px'});
    var box=el('div',{class:'qa-pad',style:'background:var(--qa-card);border-bottom:1px solid var(--qa-bd)'},inp);mainEl.appendChild(box);
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    function run(){
      var v=inp.value.trim().toLowerCase();pad.textContent='';if(!v){pad.appendChild(el('p',{class:'qa-empty'},'พิมพ์อย่างน้อย 1 คำ'));return}
      var hits=M.items.filter(function(x){return [x.it.chk,x.it.loc,x.it.note,docTitle(x.doc.data)].join(' ').toLowerCase().indexOf(v)>=0}).slice(0,60);
      pad.appendChild(el('div',{class:'qa-sec'},el('span',null,'รายการตรวจ ('+hits.length+')')));hits.forEach(function(x){pad.appendChild(taskCard(x,docTitle(x.doc.data)))});
      W.search(v).then(function(ms){if(!ms||!ms.length)return;pad.appendChild(el('div',{class:'qa-sec'},el('span',null,'ข้อความ ('+ms.length+')')));
        ms.forEach(function(m){var c=chById(m.channel_id);var a=el('a',{class:'qa-task',href:m.item_id?'#/c/'+encodeURIComponent(m.channel_id):'#/c/'+encodeURIComponent(m.channel_id),style:'border-left-color:#5B6B7F'},el('b',null,m.body),el('span',{class:'m'},el('span',null,(c?'#'+c.name:'')+' · '+W.nameOf(m.author)),el('span',null,fmtDay(m.created_at))));pad.appendChild(a)})});
    }
    var tmr;inp.addEventListener('input',function(){clearTimeout(tmr);tmr=setTimeout(run,200)});setTimeout(function(){inp.focus();if(q)run()},0);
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
    pad.appendChild(group('งานและเอกสาร',[row(null,'doc','คลังเอกสาร','ทุกฉบับ · ค้นหา · เลือกหลายฉบับ · ส่งออก',function(){libOpen()}),row('#/cal','cal','ปฏิทินนัดตรวจ',ONLINE?'ใบขอตรวจและวันครบกำหนด':'วันครบกำหนดแก้งาน'),
      row('#/overview','chart','ภาพรวมโครงการ','ความคืบหน้า · จุดค้าง · จุดหยุดตรวจ'),planOn()?row('#/plan','plan','แผนงาน','แผนหลัก · 3 สัปดาห์ · สัปดาห์นี้'):null,row('#/drawings','drawing','แบบล่าสุด','แบบแปลนที่ใช้ในโครงการนี้'),
      row(null,'doc','รายงานแบบอื่น','แบบฟอร์มสำเร็จรูป / สร้างเอง',function(){if(window.__qcForms)window.__qcForms.library()}),
      row(null,'zip','รับไฟล์ ZIP','งานที่เพื่อนส่งมา',function(){if(window.__qcHome&&window.__qcHome.importZip)window.__qcHome.importZip()})]));
    var dev=[row('#/data','cloud','ข้อมูลในเครื่องและการส่งให้ทีม',ONLINE?'ข้อมูลอยู่ที่ไหน · สำรอง · ถังขยะ':'สำรองเป็นไฟล์ · ถังขยะ'),prefSwitch('qa-sun','โหมดกลางแดด','สีเข้มขึ้น อ่านง่ายกลางแจ้ง'),prefSwitch('qa-big','ตัวอักษรใหญ่','ทั้งแอป')];
    pad.appendChild(group('เครื่องนี้',dev));
    var acc=[row('#/profile','bell','การแจ้งเตือน · LINE · ตั้งค่า','ชื่อผู้ตรวจ ลายเซ็น และโหมดการใช้งาน'),row('#/company','building','บริษัทและรหัสเข้า',(M.company&&M.company.name)||''),
      row('#/members','people','สมาชิกโครงการ','เพิ่มคนและให้ยศ'),(can('*')||!ONLINE)?row('#/roles','shield','ยศและสิทธิ์','ใครทำอะไรได้บ้าง'):null,row('#/help','help','ช่วยเหลือและเริ่มใช้งาน','วิธีใช้ตามบทบาท · ติดตั้งแอป · อนุญาตกล้อง/แจ้งเตือน')];
    pad.appendChild(group('บัญชี',acc));
    pad.appendChild(el('p',{style:'text-align:center;font-size:12px;color:var(--qa-mu)'},'QC App · '+(ONLINE?'โหมดออนไลน์':'โหมดออฟไลน์ (เครื่องนี้)')));
  };
  function libOpen(){var A=window.__qcActions;if(A){A.openList();}}
  VIEWS.profile=function(){
    /* the existing settings sheet (name, signature, mode switch, LINE in online mode) */
    location.replace('#/me');setTimeout(function(){if(window.__qcHome&&window.__qcHome.settings)window.__qcHome.settings()},50);
  };

  /* ---------- view: data & sync (M37) ---------- */
  VIEWS.data=function(){
    mainEl.appendChild(header('ข้อมูลในเครื่องและการส่งให้ทีม',ONLINE?'ออนไลน์ · ทีมเห็นงานเดียวกัน':'ออฟไลน์ · เก็บในเครื่องนี้',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var s=ONLINE&&window.__qcSync?window.__qcSync():null;
    var stat=el('div',{class:'qa-card',style:'padding:12px 14px;display:flex;flex-direction:column;gap:8px'});
    stat.append(el('b',{style:'font-size:16px'},syncLine()),el('span',{style:'font-size:13px;color:var(--qa-mu)'},ONLINE?'ส่งให้ทีมเองทุกครั้งที่มีสัญญาณ · ไม่มีสัญญาณก็ทำงานต่อได้ งานจะขึ้นว่า “รอส่ง”':'ข้อมูลอยู่ในเครื่องนี้เท่านั้น · สำรองเป็นไฟล์อย่างสม่ำเสมอ หรือเปลี่ยนเป็นโหมดออนไลน์เพื่อให้ทีมเห็น'));
    if(ONLINE){var sy=el('button',{type:'button',class:'qa-btn'},ic('refresh',18),'ส่งตอนนี้');sy.addEventListener('click',function(){window.__qcOnline.sync();flash('กำลังส่ง…');setTimeout(refresh,1500)});stat.appendChild(sy)}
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
      row(null,'trash','ถังขยะ','เอกสารที่ลบ · กู้คืนได้ 30 วัน',function(){var A=window.__qcActions;if(A&&A.openTrash)A.openTrash()}),
      row(null,'doc','เปิดหน้าสำรอง/นำเข้าแบบเต็ม','ไฟล์ที่เพื่อนส่งมา · ความครบของข้อมูล',function(){if(window.__qcHome&&window.__qcHome.backup)window.__qcHome.backup()})]));
  };

  /* ---------- view: calendar (M38 / D-Calendar) ---------- */
  VIEWS.cal=function(dayArg){
    var base=new Date();base.setHours(0,0,0,0);var dow=(base.getDay()+6)%7;var mon=new Date(base.getTime()-dow*864e5);
    var sel=dayArg||QCU.today();
    mainEl.appendChild(header('ปฏิทินนัดตรวจ',mon.toLocaleDateString('th-TH',{month:'long',year:'numeric'}),{back:'#/me',right:[ONLINE?(function(){var b=el('button',{type:'button',class:'qa-ib','aria-label':'ขอตรวจ / นัดตรวจใหม่'},ic('plus'));b.addEventListener('click',function(){window.__qcOnline.requestForm({})});return b})():null]}));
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
        el('span',{style:'font-size:12px'},WD[i]),el('b',{style:'font-size:18px'},String(d.getDate())),el('span',{style:'width:6px;height:6px;border-radius:3px;background:'+(has?(on?'var(--qa-on-tx)':'var(--qa-blu)'):'transparent')}));
      strip.appendChild(b)})(i)}
    mainEl.appendChild(strip);
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var list=ev[sel]||[];
    pad.appendChild(el('h3',{style:'margin:0 4px;font-size:15px;color:var(--qa-mu)'},new Date(sel).toLocaleDateString('th-TH',{weekday:'long',day:'numeric',month:'short'})+' · '+list.length+' รายการ'));
    list.forEach(function(e){pad.appendChild(el('a',{class:'qa-task',href:e.href,style:'border-left-color:var(--qa-blu)'},el('span',{class:'qa-pill qa-p-re'},e.time+' · '+e.state),el('b',null,e.title),el('span',{class:'m'},el('span',null,e.sub),el('span',null,''))))});
    if(!list.length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีนัดตรวจหรือกำหนดส่งงานวันนี้'));
    pad.appendChild(el('p',{style:'font-size:12px;color:var(--qa-mu)'},'H = จุดหยุดตรวจ ขั้นต่อไปเริ่มไม่ได้จนกว่าจะผ่าน · W = จุดเชิญตรวจ ไม่มาตามนัดทำต่อได้'));
  };

  /* ---------- view: drawings (M13 / D-Drawings) ---------- */
  VIEWS.drawings=function(){
    mainEl.appendChild(header('แบบล่าสุด','แบบแปลนที่ใช้ระบุตำแหน่งในโครงการนี้',{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var by={};
    M.docs.forEach(function(d){var pl=d.data.plan;if(!pl||!pl.sheets)return;pl.sheets.forEach(function(sh,i){var k=sh.name||('แผ่น '+(i+1));
      var pins=0;Object.keys(pl.pins||{}).forEach(function(id){(pl.pins[id]||[]).forEach(function(p){if(p.s===i)pins++})});
      var cur=by[k];var t=d.data.updatedAt||'';if(!cur||t>cur.t)by[k]={t:t,sh:sh,doc:d,pins:(cur?cur.pins:0)+pins,uses:(cur?cur.uses:0)+1};else{cur.pins+=pins;cur.uses++}})});
    var ks=Object.keys(by).sort();
    ks.forEach(function(k){var x=by[k];var c=el('button',{type:'button',class:'qa-rep'},el('div',{class:'h'},ic('drawing',18),el('b',null,k),txt(' · ใช้ใน '+x.uses+' รายงาน · หมุด '+x.pins+' จุด')));
      var im=photoImg(x.sh.a,k);im.style.width='100%';im.style.maxHeight='220px';im.style.objectFit='contain';im.style.background='#fff';c.appendChild(im);
      c.addEventListener('click',function(){openDoc(x.doc.id,null,{plan:true})});pad.appendChild(c)});
    if(!ks.length)pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีแบบแปลน · เพิ่มได้จาก “ระบุบนแบบแปลน” ในรายการตรวจ (ไม่บังคับ)'));
  };

  /* ---------- view: company, join, billing (M11/M12/M14/M15, D-Members, D-Billing) ---------- */
  VIEWS.company=function(){
    var co=M.company||{};
    mainEl.appendChild(header(co.name||'บริษัท','คนในบริษัท รหัสเข้า และการตั้งค่า',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    if(!ONLINE){pad.appendChild(el('div',{class:'qa-note info'},'โหมดออฟไลน์ใช้คนเดียวในเครื่องนี้ · บริษัท รหัสเข้า และการเพิ่มคน ใช้ได้ในโหมดออนไลน์ (เปลี่ยนได้ที่ ฉัน › ตั้งค่า)'));}
    pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;text-align:center'},
      el('div',null,el('b',{style:'font-size:22px;display:block'},String(co.members||1)),el('span',{style:'font-size:12px;color:var(--qa-mu)'},'คนในบริษัท')),
      el('div',null,el('b',{style:'font-size:22px;display:block'},String(M.projects.length)),el('span',{style:'font-size:12px;color:var(--qa-mu)'},'โครงการที่คุณอยู่')),
      el('div',null,el('b',{style:'font-size:22px;display:block'},{free:'ฟรี',team:'ทีม',org:'องค์กร',local:'เครื่องนี้'}[co.plan]||co.plan||'—'),el('span',{style:'font-size:12px;color:var(--qa-mu)'},'แพ็กเกจ'))));
    if(ONLINE&&co.is_admin){
      var codeBox=el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:10px'},el('b',null,'รหัสเข้าบริษัท'),el('span',{style:'font-size:13px;color:var(--qa-mu)'},'คนที่ได้รหัสนี้เข้าบริษัทได้ (ยังไม่เห็นโครงการจนกว่า PM จะเพิ่ม) · ใช้ฟรีสำหรับผู้ถูกชวน'));
      var codeEl=el('div',{style:'font-size:28px;font-weight:700;letter-spacing:.12em'},'…');codeBox.appendChild(codeEl);
      var acts=el('div',{style:'display:flex;gap:8px;flex-wrap:wrap'});
      var cp=el('button',{type:'button',class:'qa-btn pri'},'คัดลอกข้อความชวน'),rt=el('button',{type:'button',class:'qa-btn'},'เปลี่ยนรหัส');
      acts.append(cp,rt);codeBox.appendChild(acts);pad.appendChild(codeBox);
      W.companyCode().then(function(c){codeEl.textContent=c||'—'});
      cp.addEventListener('click',function(){var t='เข้าบริษัท '+(co.name||'')+' ใน QC App: เปิด '+location.origin+location.pathname+'?mode=online แล้วใส่รหัส '+codeEl.textContent;
        (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){flash('คัดลอกแล้ว · วางใน LINE ได้เลย')},function(){prompt('คัดลอกข้อความนี้',t)})});
      QCU.arm(rt,{armed:'กดอีกครั้ง: รหัสเดิมจะใช้ไม่ได้',timeoutMs:4000,onConfirm:function(){W.rotateCode().then(function(c){codeEl.textContent=c;flash('เปลี่ยนรหัสแล้ว')},function(e){flash(e.message)})}});
      var nm=el('input',{value:co.name||'','aria-label':'ชื่อบริษัท'}),sv=el('button',{type:'button',class:'qa-btn'},'บันทึกชื่อ');
      sv.addEventListener('click',function(){W.updateCompany({name:nm.value.trim()}).then(function(){flash('บันทึกแล้ว');reloadAll()},function(e){flash(e.message)})});
      pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:8px'},el('label',{class:'qa-field'},el('span',null,'ชื่อบริษัท'),nm),sv));
    }
    pad.appendChild(group('ตั้งค่าบริษัท',[row('#/roles','shield','ยศและสิทธิ์','9 ยศสำเร็จรูป · แก้ชื่อ สี สิทธิ์ ลำดับ'),row('#/standards','flag','มาตรฐานตั้งต้น',(co.standards||[]).join(' → ')),
      ONLINE?row('#/people','people','คนในบริษัท','ทุกคนที่เข้ามาด้วยรหัส'):null,ONLINE&&co.is_admin?row('#/audit','hist','ประวัติการเปลี่ยนสิทธิ์','ใคร เปลี่ยนอะไร เมื่อไร'):null,row('#/billing','card','แพ็กเกจ','ฟรี / ทีม / องค์กร')]));
  };
  VIEWS.standards=function(){
    var co=M.company||{},list=(co.standards||['รายการประกอบแบบของโครงการ','มยผ.','วสท.']).slice();
    mainEl.appendChild(header('มาตรฐานตั้งต้น','ใช้ตามลำดับ · บนสุดมาก่อน',{back:'#/company'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    pad.appendChild(el('div',{class:'qa-note info'},'รายการประกอบแบบของโครงการเป็นเอกสารตามสัญญา จึงมาก่อน · ถ้าไม่ได้ระบุไว้ ใช้ มยผ. สำหรับงานโครงสร้างและสถาปัตย์ และ วสท. สำหรับงานไฟฟ้าและระบบ'));
    var box=el('div',{class:'qa-card'});pad.appendChild(box);
    function draw(){box.textContent='';list.forEach(function(s,i){var up=el('button',{type:'button',class:'qa-ib','aria-label':'เลื่อน '+s+' ขึ้น',disabled:i===0?true:null},'↑');
      up.addEventListener('click',function(){var t=list[i-1];list[i-1]=list[i];list[i]=t;draw()});box.appendChild(el('div',{class:'qa-row',style:'cursor:default'},el('b',{style:'width:24px'},String(i+1)),el('span',{class:'qa-rt'},el('b',null,s)),up))})}
    draw();
    var editable=!ONLINE||co.is_admin;
    if(editable){var sv=el('button',{type:'button',class:'qa-btn pri'},'บันทึกลำดับ');sv.addEventListener('click',function(){(ONLINE?W.updateCompany({standards:list}):Promise.resolve(lsSJ('qc-loc-std',list))).then(function(){flash('บันทึกแล้ว');reloadAll()},function(e){flash(e.message)})});pad.appendChild(sv)}
    else pad.appendChild(el('p',{style:'font-size:13px;color:var(--qa-mu)'},'แอดมินบริษัทเปลี่ยนลำดับได้'));
  };
  VIEWS.billing=function(){
    var co=M.company||{};
    mainEl.appendChild(header('แพ็กเกจ','เก็บเงินที่ระดับบริษัท · ผู้ถูกชวนใช้ฟรี',{back:'#/company'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    [['free','เริ่มต้น','ฟรี','ทีมเล็ก · ตรวจงานได้ครบ · ทำงานร่วมกันทั้งทีม'],['team','ทีม','1,490 ฿ / เดือน','หลายโครงการ · แผนงาน · ยศกำหนดเอง · LINE'],['org','องค์กร','ติดต่อ','หลายบริษัทในเครือ · รายงานผู้บริหาร · SSO']].forEach(function(p){
      var on=co.plan===p[0];pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:4px;'+(on?'border:2px solid var(--qa-pri)':'')},el('b',{style:'font-size:17px'},p[1]+(on?' · ใช้อยู่':'')),el('span',{style:'font-size:20px;font-weight:700'},p[2]),el('span',{style:'color:var(--qa-mu)'},p[3])))});
    pad.appendChild(el('div',{class:'qa-note warn'},'ยังไม่มีระบบชำระเงินในแอป · เปลี่ยนแพ็กเกจผ่านผู้ดูแลระบบ'));
  };
  VIEWS.people=function(){
    mainEl.appendChild(header('คนในบริษัท','',{back:'#/company'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    W.people().then(function(ps){(ps||[]).forEach(function(p){pad.appendChild(el('div',{class:'qa-row qa-card',style:'cursor:default'},avatar(p.id,p.name),el('span',{class:'qa-rt'},el('b',null,p.name||p.email),el('span',null,(p.email||'')+(p.joined?'':' · ยังไม่ได้ใส่รหัสเข้า'))),el('span',{class:'qa-pill qa-p-mu'},{admin:'แอดมิน',ceo:'ผู้บริหาร',staff:'พนักงาน'}[p.org_role]||'')))});
      if(!(ps||[]).length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีข้อมูล (เฉพาะแอดมินและ PM เห็นรายชื่อทั้งบริษัท)'))});
  };
  VIEWS.join=function(){
    mainEl.appendChild(header('เข้าบริษัท','',{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var co=M.company||{};
    if(co.joined){pad.append(el('div',{class:'qa-note ok'},'คุณอยู่ใน '+(co.name||'บริษัท')+' แล้ว'),el('p',{class:'qa-empty'},M.projects.length?'เลือกโครงการที่ต้องการตรวจได้เลย':'ยังไม่มีโครงการให้ตรวจ · ขอให้ PM หรือผู้ดูแลเพิ่มคุณเข้าโครงการ แล้วโครงการจะขึ้นเอง'));return}
    var inp=el('input',{'aria-label':'รหัสเข้าบริษัท',placeholder:'เช่น SCC-4K7',autocapitalize:'characters',style:'font-size:24px;letter-spacing:.12em;text-align:center'});
    var b=el('button',{type:'button',class:'qa-btn pri big'},'เข้าบริษัท');
    b.addEventListener('click',function(){var v=inp.value.trim();if(!v)return;b.disabled=true;W.join(v).then(function(ok){b.disabled=false;if(ok){flash('เข้าบริษัทแล้ว');reloadAll()}else flash('รหัสไม่ถูกต้อง · ขอรหัสจากแอดมินของบริษัท')},function(e){b.disabled=false;flash(e.message)})});
    pad.append(el('p',null,'ใส่รหัสเข้าบริษัทที่ได้จากแอดมิน · ใช้ฟรี'),el('label',{class:'qa-field'},el('span',null,'รหัสเข้า'),inp),b,el('p',{style:'font-size:13px;color:var(--qa-mu)'},'เข้าบริษัทแล้ว โครงการจะขึ้นเฉพาะเมื่อ PM เพิ่มคุณเข้าโครงการ'));
  };

  /* ---------- permissions catalogue (D-Roles) ---------- */
  var PERMS=[
    ['รายงานตรวจงาน',[['ins_view','ดูรายงานและรายการตรวจ','ทุกโซนที่เห็น'],['ins_create','สร้างรายงาน','ตรวจงานและออก PDF'],['ins_recheck','ตรวจซ้ำ','ลงผลผ่าน / ยังไม่ผ่าน'],
      ['ins_assign','มอบหมายงานแก้','เลือกผู้แก้และวันครบกำหนด'],['ins_fix','รับงานแก้','แจ้งแก้แล้วพร้อมรูปหลังแก้'],['ins_approve','อนุมัติและลงนาม','ใบขอเท แบบฟอร์มที่ต้องอนุมัติ']]],
    ['โซนและการคุย',[['ch_post','ส่งข้อความ','ในโซนที่เห็น'],['ch_manage','จัดการชั้น/โซน','เพิ่ม แก้ ตั้งว่าใครเห็น และประกาศ']]],
    ['คนและโครงการ',[['mem_manage','เพิ่มคนและให้ยศ','ได้เฉพาะยศที่ต่ำกว่าตัวเอง'],['dw_upload','อัปโหลดแบบ','แบบแปลนและรุ่นแบบ'],['req_create','ขอตรวจงาน','ใบขอตรวจ'],['req_answer','รับนัด / ตอบใบขอตรวจ','']]],
    ['แผนงาน',[['pl_edit','แก้แผนงาน','เลื่อนงาน ตั้งงานก่อน-หลัง'],['pl_baseline','อนุมัติแผนฐาน','ล็อกแผนเป็นเส้นฐานวัดความคืบหน้าและงวดงาน'],['pl_assign','มอบงานในแผน','ส่งงานประจำสัปดาห์ให้คน'],['pl_progress','รายงานความคืบหน้า','รับปาก / ติดอุปสรรค / %']]]];
  var BASE_TH={pm:'ผู้จัดการ (PM)',foreman:'ผู้ตรวจ / โฟร์แมน',headman:'ผู้แก้งาน',viewer:'ผู้ดู'};

  /* ---------- view: project members (D-ProjectMembers / M7) ---------- */
  VIEWS.members=function(){
    var p=M.projects.filter(function(x){return x.id===M.project})[0]||{};
    mainEl.appendChild(header('สมาชิกโครงการ',p.name||'',{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    if(!ONLINE){pad.appendChild(el('div',{class:'qa-note info'},'โหมดออฟไลน์ใช้คนเดียว · เพิ่มคนเข้าโครงการและให้ยศได้ในโหมดออนไลน์'));return}
    var mng=can('mem_manage');
    Promise.all([W.projectPeople(),W.roles()]).then(function(r){
      var people=r[0]||[],roles=(r[1]||[]).filter(function(x){return x.id!=='everyone'});
      people.forEach(function(u){
        var rr=(u.roles||[]).map(function(id){return roles.filter(function(x){return x.id===id})[0]}).filter(Boolean);
        var line=el('div',{class:'qa-card',style:'padding:10px 12px;display:flex;flex-direction:column;gap:8px'});
        line.appendChild(el('div',{style:'display:flex;align-items:center;gap:10px'},avatar(u.id,u.name),el('span',{class:'qa-rt',style:'flex:1;min-width:0;display:flex;flex-direction:column'},el('b',null,(u.id===myId()?'คุณ · ':'')+(u.name||u.email)),el('span',{style:'font-size:13px;color:var(--qa-mu)'},u.email||''))));
        var chips=el('div',{style:'display:flex;gap:6px;flex-wrap:wrap'});
        rr.forEach(function(x){chips.appendChild(el('span',{class:'qa-pill qa-p-mu',style:'display:inline-flex;align-items:center;gap:6px;color:var(--qa-tx)'},el('span',{class:'qa-dotc',style:'width:10px;height:10px;flex:0 0 10px;background:'+x.color}),txt(x.name)))});
        if(!rr.length)chips.appendChild(el('span',{class:'qa-pill qa-p-mu'},BASE_TH[u.base]||u.base));
        line.appendChild(chips);
        if(mng&&u.id!==myId()){var e=el('button',{type:'button',class:'qa-btn sm'},'แก้ยศ');e.addEventListener('click',function(){rolePicker(u,roles)});line.appendChild(e)}
        pad.appendChild(line);
      });
      if(mng){var add=el('button',{type:'button',class:'qa-btn pri'},ic('plus',18),'เพิ่มคนในบริษัทเข้าโครงการ');add.addEventListener('click',function(){addPeople(people,roles)});pad.insertBefore(add,pad.firstChild)}
    }).catch(function(e){pad.appendChild(el('p',{class:'qa-empty'},'โหลดรายชื่อไม่สำเร็จ: '+e.message))});
  };
  function rolePicker(u,roles){
    sheet('ยศของ '+(u.name||u.email),function(box,close){
      var sel={};(u.roles||[]).forEach(function(id){sel[id]=1});
      box.appendChild(el('p',{style:'margin:0;font-size:13px;color:var(--qa-mu)'},'มีได้หลายยศ · สิทธิ์รวมกัน · ให้ได้เฉพาะยศที่ต่ำกว่ายศของคุณ'));
      roles.forEach(function(r){var on=!!sel[r.id];var b=el('button',{type:'button',role:'checkbox','aria-checked':on?'true':'false',class:'qa-row qa-card'},el('span',{class:'qa-dotc',style:'background:'+r.color}),el('span',{class:'qa-rt'},el('b',null,r.name),el('span',null,BASE_TH[r.base])),ic(on?'check':'plus',20));
        b.addEventListener('click',function(){on=!on;if(on)sel[r.id]=1;else delete sel[r.id];b.setAttribute('aria-checked',on?'true':'false');b.lastChild.replaceWith(ic(on?'check':'plus',20))});box.appendChild(b)});
      var sv=el('button',{type:'button',class:'qa-btn pri big'},'บันทึกยศ'),rm=el('button',{type:'button',class:'qa-btn danger'},'นำออกจากโครงการ');
      sv.addEventListener('click',function(){var ids=Object.keys(sel);if(!ids.length){flash('เลือกอย่างน้อย 1 ยศ หรือกด “นำออกจากโครงการ”');return}
        sv.disabled=true;W.setMemberRoles(null,u.id,ids).then(function(){close();flash('บันทึกยศแล้ว');reloadAll()},function(e){sv.disabled=false;flash(e.message)})});
      QCU.arm(rm,{armed:'กดอีกครั้งเพื่อนำออก',onConfirm:function(){W.setMemberRoles(null,u.id,[]).then(function(){close();flash('นำออกแล้ว');reloadAll()},function(e){flash(e.message)})}});
      box.append(sv,rm);
    });
  }
  function addPeople(already,roles){
    sheet('เพิ่มคนเข้าโครงการ',function(box,close){
      var have={};already.forEach(function(u){have[u.id]=1});
      var q=el('input',{type:'search','aria-label':'ค้นหาคนในบริษัท',placeholder:'ชื่อหรืออีเมล',style:'min-height:48px;padding:0 12px;border-radius:8px;border:1px solid #C9D2DC'});
      var role=el('select',{'aria-label':'ยศในโครงการ',style:'min-height:48px;border-radius:8px;border:1px solid #C9D2DC;padding:0 10px'});
      roles.forEach(function(r){role.appendChild(el('option',{value:r.id},r.name))});role.value='qc';
      var list=el('div',{class:'qa-card'});box.append(q,el('label',{class:'qa-field'},el('span',null,'ยศที่จะให้'),role),list);
      var picked={};
      W.people().then(function(ps){
        function draw(){list.textContent='';var v=q.value.trim().toLowerCase();
          (ps||[]).filter(function(p){return !have[p.id]&&(!v||((p.name||'')+(p.email||'')).toLowerCase().indexOf(v)>=0)}).forEach(function(p){
            var on=!!picked[p.id],b=el('button',{type:'button',role:'checkbox','aria-checked':on?'true':'false',class:'qa-row'},avatar(p.id,p.name),el('span',{class:'qa-rt'},el('b',null,p.name||p.email),el('span',null,p.email||'')),ic(on?'check':'plus',20));
            b.addEventListener('click',function(){if(picked[p.id])delete picked[p.id];else picked[p.id]=1;draw()});list.appendChild(b)});
          if(!list.children.length)list.appendChild(el('p',{class:'qa-empty'},'ไม่พบ · คนนอกบริษัทต้องเข้าบริษัทด้วยรหัสก่อน'))}
        q.addEventListener('input',draw);draw();
      });
      var go_=el('button',{type:'button',class:'qa-btn pri big'},'เพิ่มเข้าโครงการ');
      go_.addEventListener('click',function(){var ids=Object.keys(picked);if(!ids.length)return;go_.disabled=true;
        Promise.all(ids.map(function(u){return W.setMemberRoles(null,u,[role.value])})).then(function(){close();flash('เพิ่ม '+ids.length+' คนแล้ว');reloadAll()},function(e){go_.disabled=false;flash(e.message)})});
      box.appendChild(go_);
    });
  }

  /* ---------- view: roles & permissions (D-Roles, Discord-style) ---------- */
  VIEWS.roles=function(sel){
    mainEl.appendChild(header('ยศและสิทธิ์','ใช้ทั้งบริษัท · ให้ยศรายโครงการได้',{back:'#/company'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var admin=!ONLINE||(!M.legacy&&M.company&&M.company.is_admin);
    W.roles().then(function(rs){
      rs=(rs&&rs.length?rs:BUILTIN).slice().sort(function(a,b){return b.position-a.position});
      if(M.legacy)pad.appendChild(el('div',{class:'qa-note warn'},'ตอนนี้ใช้สิทธิ์ตามบทบาท PM / โฟร์แมน / เฮดแมน · การแก้ยศเองยังไม่เปิดใช้ (แจ้งผู้ดูแลระบบ)'));
      if(!sel){
        pad.appendChild(el('div',{class:'qa-note info'},'ยศบนกว่า = อาวุโสกว่า · จัดการได้เฉพาะยศที่ต่ำกว่าตัวเอง · สิทธิ์ของคนที่มีหลายยศรวมกัน · ยศเจ้าของล็อกไว้เพื่อไม่ให้บริษัทถูกล็อกออก'));
        rs.forEach(function(r){var a=el('a',{class:'qa-row qa-card',href:'#/roles/'+encodeURIComponent(r.id)},el('span',{class:'qa-dotc',style:'background:'+r.color}),el('span',{class:'qa-rt'},el('b',null,r.name),el('span',null,BASE_TH[r.base]+' · '+(r.perms.indexOf('*')>=0?'ทุกสิทธิ์':r.perms.length+' สิทธิ์'))),ic('chev',20));pad.appendChild(a)});
        if(admin){var nb=el('button',{type:'button',class:'qa-btn pri'},ic('plus',18),'สร้างยศใหม่');nb.addEventListener('click',function(){W.saveRole({name:'ยศใหม่',color:'#5B6B7F',position:20,base:'viewer',perms:['ins_view']}).then(function(r){go('#/roles/'+encodeURIComponent(r[0].id))},function(e){flash(e.message)})});pad.insertBefore(nb,pad.children[1])}
        return;
      }
      var r=rs.filter(function(x){return x.id===sel})[0];if(!r){pad.appendChild(el('p',{class:'qa-empty'},'ไม่พบยศนี้'));return}
      var locked=r.id==='owner'||!admin,draft=JSON.parse(JSON.stringify(r));
      var nm=el('input',{value:r.name,'aria-label':'ชื่อยศ',disabled:locked||r.builtin&&r.id==='everyone'?true:null}),co=el('input',{type:'color',value:r.color,'aria-label':'สียศ',disabled:locked?true:null,style:'width:64px;padding:0'});
      var base=el('select',{'aria-label':'ระดับสิทธิ์หลัก',disabled:locked||r.builtin?true:null});Object.keys(BASE_TH).forEach(function(k){base.appendChild(el('option',{value:k},BASE_TH[k]))});base.value=r.base;
      var pos=el('input',{type:'number',value:String(r.position),min:'1',max:'95','aria-label':'ลำดับ (สูง = อาวุโส)',disabled:locked||r.builtin?true:null});
      pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:end'},el('label',{class:'qa-field'},el('span',null,'ชื่อยศ'),nm),el('label',{class:'qa-field'},el('span',null,'สี'),co),
        el('label',{class:'qa-field'},el('span',null,'ระดับสิทธิ์หลัก'),base),el('label',{class:'qa-field'},el('span',null,'ลำดับ'),pos)));
      if(locked&&r.id==='owner')pad.appendChild(el('div',{class:'qa-note warn'},'ยศเจ้าของล็อกไว้ทุกสิทธิ์ เพื่อไม่ให้บริษัทถูกล็อกออก'));
      var all=draft.perms.indexOf('*')>=0;
      PERMS.forEach(function(g){var box=el('div',{class:'qa-card',style:'padding:4px 14px'});box.appendChild(el('div',{class:'qa-sec',style:'padding-left:0'},el('span',null,g[0])));
        g[1].forEach(function(p){var on=all||draft.perms.indexOf(p[0])>=0;var sw=el('button',{type:'button',role:'switch',class:'qa-sw','aria-checked':on?'true':'false','aria-label':p[1],disabled:locked||all?true:null});
          sw.addEventListener('click',function(){var i=draft.perms.indexOf(p[0]);if(i>=0)draft.perms.splice(i,1);else draft.perms.push(p[0]);sw.setAttribute('aria-checked',i>=0?'false':'true')});
          box.appendChild(el('div',{class:'qa-perm'},el('div',null,el('b',null,p[1]),p[2]?el('span',null,p[2]):null),sw))});
        pad.appendChild(box)});
      var acts=el('div',{class:'qa-actions'});
      var pv=el('button',{type:'button',class:'qa-btn'},'ดูแอปในฐานะยศนี้');pv.addEventListener('click',function(){M.preview={name:draft.name,perms:draft.perms.slice()};flash('กำลังดูในฐานะ '+draft.name+' · กด “กลับเป็นตัวเอง” ด้านบนเพื่อเลิกดู');go('#/')});acts.appendChild(pv);
      if(!locked){var sv=el('button',{type:'button',class:'qa-btn pri'},'บันทึก');sv.addEventListener('click',function(){
          draft.name=nm.value.trim()||draft.name;draft.color=co.value;draft.base=base.value;draft.position=Math.max(1,Math.min(95,+pos.value||draft.position));
          W.saveRole({id:draft.id,name:draft.name,color:draft.color,position:draft.position,base:draft.base,perms:draft.perms,builtin:draft.builtin}).then(function(){flash('บันทึกยศแล้ว · บันทึกในประวัติแล้ว');go('#/roles')},function(e){flash(e.message)})});acts.appendChild(sv);
        if(!r.builtin){var dl=el('button',{type:'button',class:'qa-btn danger'},'ลบยศ');QCU.arm(dl,{armed:'กดอีกครั้งเพื่อลบ',onConfirm:function(){W.deleteRole(r.id).then(function(){go('#/roles')},function(e){flash(e.message)})}});acts.appendChild(dl)}}
      pad.appendChild(acts);
    });
  };
  VIEWS.audit=function(){
    mainEl.appendChild(header('ประวัติการเปลี่ยนสิทธิ์','ใคร เปลี่ยนอะไร เมื่อไร',{back:'#/company'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    if(!ONLINE||!W.audit){pad.appendChild(el('p',{class:'qa-empty'},'ใช้ได้ในโหมดออนไลน์'));return}
    var A={insert_role:'สร้างยศ',update_role:'แก้ยศ',delete_role:'ลบยศ',set_roles:'ให้ยศ',remove_member:'นำออกจากโครงการ',approve_baseline:'อนุมัติแผนฐาน'};
    W.audit().then(function(rows){(rows||[]).forEach(function(r){var d=r.detail||{};var what=A[r.action]||r.action;
      var det=r.action==='set_roles'?(d.roles||[]).join(', '):r.action==='update_role'&&d.after?(d.after.name||''):'';
      pad.appendChild(el('div',{class:'qa-ev'},el('span',{class:'dot'}),el('div',null,el('b',null,W.nameOf(r.actor)),txt(' '+what+' '+(r.action==='set_roles'||r.action==='remove_member'?W.nameOf(r.target):'')+(det?' · '+det:'')),el('span',{style:'margin-left:6px;font-size:12px'},fmtDay(r.at)+' '+fmtTime(r.at)))))});
      if(!(rows||[]).length)pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีการเปลี่ยนแปลง'))},function(e){pad.appendChild(el('p',{class:'qa-empty'},e.message))});
  };

  /* ---------- view: channel settings (D-ChannelSettings / M9) ---------- */
  VIEWS.cs=function(chId){
    var c=chById(chId);if(!c){mainEl.appendChild(el('p',{class:'qa-empty'},'ไม่พบโซนนี้'));return}
    mainEl.appendChild(header('ตั้งค่า #'+c.name,'ใครเห็น ใครโพสต์ได้',{back:'#/c/'+encodeURIComponent(chId)}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var nm=el('input',{value:c.name,'aria-label':'ชื่อชั้นหรือโซน'}),cat=el('input',{value:c.category||'','aria-label':'หมวด',list:'qa-cats'}),ref=el('input',{value:c.standard_ref||'','aria-label':'มาตรฐานอ้างอิง',placeholder:'เช่น มยผ. 1103'});
    var dl=el('datalist',{id:'qa-cats'});['โซนงาน','โครงสร้าง','สถาปัตย์','ไฟฟ้า','สุขาภิบาล','ป้องกันอัคคีภัย'].forEach(function(x){dl.appendChild(el('option',{value:x}))});
    var hold=c.hold||'';var tri=el('div',{class:'qa-tri',role:'radiogroup','aria-label':'ชนิดจุดตรวจ'});
    [['','ปกติ'],['W','W เชิญตรวจ'],['H','H หยุดตรวจ']].forEach(function(h){var b=el('button',{type:'button',role:'radio','aria-checked':hold===h[0]?'true':'false'},h[1]);b.addEventListener('click',function(){hold=h[0];tri.querySelectorAll('button').forEach(function(y){y.setAttribute('aria-checked',y===b?'true':'false')})});tri.appendChild(b)});
    pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:10px'},el('label',{class:'qa-field'},el('span',null,'ชื่อชั้นหรือโซน'),nm),el('label',{class:'qa-field'},el('span',null,'หมวด'),cat,dl),
      el('label',{class:'qa-field'},el('span',null,'มาตรฐานอ้างอิง'),ref),el('div',{class:'qa-field'},el('span',null,'จุดตรวจ'),tri),
      el('p',{style:'margin:0;font-size:12px;color:var(--qa-mu)'},'H = ห้ามทำขั้นต่อไปจนกว่าจะตรวจผ่าน (ผูกกับแผนงาน) · W = แจ้งผู้ตรวจ ถ้าไม่มาตามนัดทำต่อได้')));
    var rows=[];
    if(ONLINE&&!c.virtual){
      var acc=el('div',{class:'qa-card',style:'padding:6px 14px'});acc.appendChild(el('div',{class:'qa-sec',style:'padding-left:0'},el('span',null,'ใครเห็นและพิมพ์ในโซนนี้ได้ · อนุญาต / ตามยศ / ห้าม')));pad.appendChild(acc);
      Promise.all([W.roles(),W.access(chId)]).then(function(r){var rs=(r[0]||[]).filter(function(x){return x.id!=='owner'&&x.id!=='admin'}),cur={};(r[1]||[]).forEach(function(a){cur[a.role_id]=a});
        rs.forEach(function(role){var a=cur[role.id]||{see:'inherit',post:'inherit'},o={role_id:role.id,channel_id:chId,see:a.see,post:a.post};rows.push(o);
          function tri3(k,lbl){var t=el('div',{class:'qa-tri',role:'radiogroup','aria-label':lbl+' '+role.name});[['allow','อนุญาต'],['inherit','ตามยศ'],['deny','ห้าม']].forEach(function(v){var b=el('button',{type:'button',role:'radio','aria-checked':o[k]===v[0]?'true':'false'},v[1]);b.addEventListener('click',function(){o[k]=v[0];t.querySelectorAll('button').forEach(function(y){y.setAttribute('aria-checked',y===b?'true':'false')})});t.appendChild(b)});return t}
          acc.appendChild(el('div',{style:'padding:8px 0;border-top:1px solid var(--qa-bd);display:flex;flex-direction:column;gap:6px'},el('b',null,el('span',{class:'qa-dotc',style:'background:'+role.color+';margin-right:6px'}),txt(role.name)),
            el('div',{style:'display:flex;gap:8px;flex-wrap:wrap;align-items:center'},el('span',{style:'width:56px;font-size:13px'},'เห็น'),tri3('see','ใครเห็น')),el('div',{style:'display:flex;gap:8px;flex-wrap:wrap;align-items:center'},el('span',{style:'width:56px;font-size:13px'},'โพสต์'),tri3('post','ใครโพสต์'))))})});
    }
    var sv=el('button',{type:'button',class:'qa-btn pri big'},'บันทึก');
    sv.addEventListener('click',function(){sv.disabled=true;var rename=nm.value.trim()&&nm.value.trim()!==c.name;
      saveCh({id:M.legacy?undefined:c.id,project_id:c.project_id,name:nm.value.trim()||c.name,category:cat.value.trim()||'โซนงาน',kind:c.kind,hold:hold||null,standard_ref:ref.value.trim(),position:c.position||0},c.name)
        .then(function(r){return rows.length?W.setAccess(rows).then(function(){return r}):r}).then(function(r){
          flash('บันทึกแล้ว');var nm_=nm.value.trim()||c.name;
          var nid=ONLINE&&!M.legacy?chId:(M.legacy?'Z:'+nm_:(r&&r[0]&&r[0].id)||chId);
          return reloadChannels().then(function(){if(rename&&ONLINE)syncZones();return nid});
        }).then(function(nid){go('#/c/'+encodeURIComponent(nid))},function(e){sv.disabled=false;flash(e.message)})});
    pad.appendChild(sv);
  };

  /* ---------- view: new project (M6 / D-NewProject): channels from floors, forms by work category ---------- */
  /* review 3.3: ready-made starting points. Zones as before; the plan gets one group per zone with the usual
     sequence, categories and hold points (concrete waits for the rebar inspection of that zone). Durations are
     working days to adjust; the PM edits everything afterwards. */
  var TEMPLATES=[
    {id:'bldg',name:'อาคาร คสล. หลายชั้น',floors:5,base:true,roof:true,note:'ฐานราก · ต่อชั้น: เสา คาน-พื้น (รอตรวจเหล็กก่อนเท) ก่อฉาบ งานระบบ · หลังคา'},
    {id:'house',name:'บ้านพักอาศัย 1–2 ชั้น',floors:2,base:true,roof:true,note:'ฐานราก · โครงสร้างต่อชั้น · ก่อฉาบ · หลังคา · งานระบบและสถาปัตย์'},
    {id:'shed',name:'โรงงาน / โกดัง ชั้นเดียว',floors:1,base:true,roof:true,note:'ฐานราก · พื้นและเสา · โครงหลังคาเหล็ก · มุงหลังคาและผนัง · งานระบบ'},
    {id:'none',name:'ว่าง (สร้างแผนเอง)',floors:null,note:'มีแค่ชั้นและโซน ไม่สร้างแผนงานให้'}];
  function tplTasks(id,zones){var out=[];
    function g(zone,list){out.push({zone:zone,list:list})}
    zones.forEach(function(z){
      if(z==='ฐานราก')g(z,[['งานดิน / เสาเข็ม','งานดิน / ฐานราก',8],['ตรวจเหล็กฐานราก / คานคอดิน','เหล็กเสริม',2,'insp'],['เทคอนกรีตฐานราก / คานคอดิน','คอนกรีต',4,'hold']]);
      else if(z==='หลังคา')g(z,id==='shed'?[['โครงหลังคาเหล็ก','งานโครงสร้างเหล็ก',10],['ตรวจรอยเชื่อม / สลักเกลียว','งานโครงสร้างเหล็ก',2,'insp'],['มุงหลังคาและผนัง','งานหลังคา',8,'hold']]:
        [['โครงหลังคา','งานหลังคา',6],['ตรวจโครงหลังคา','งานหลังคา',1,'insp'],['มุงหลังคา','งานหลังคา',5,'hold']]);
      else if(id==='shed')g(z,[['เสาและผนังรับแรง','คอนกรีต',8],['ตรวจเหล็กพื้น','เหล็กเสริม',2,'insp'],['เทพื้นโรงงาน','คอนกรีต',5,'hold'],['งานระบบไฟฟ้า / ประปา','งานไฟฟ้า',10]]);
      else g(z,[['แบบหล่อและเหล็กเสา','เหล็กเสริม',3],['เทคอนกรีตเสา','คอนกรีต',1],['แบบหล่อ / นั่งร้าน คาน-พื้น','แบบหล่อ / นั่งร้าน',4],['ตรวจเหล็กคาน-พื้น','เหล็กเสริม',2,'insp'],
        ['เทคอนกรีตคาน-พื้น','คอนกรีต',1,'hold'],['ก่ออิฐ / ฉาบ','งานก่ออิฐ / ฉาบ',id==='house'?8:10],['งานระบบไฟฟ้า / สุขาภิบาล','งานไฟฟ้า',id==='house'?6:8]]);
    });
    if(id==='house')out.push({zone:null,group:'งานสถาปัตย์และส่งมอบ',list:[['ฝ้า / พื้น / สี','งานสถาปัตย์ / อื่นๆ',12],['ตรวจรับงานก่อนส่งมอบ','งานสถาปัตย์ / อื่นๆ',2,'insp']]});
    return out}
  /* turn a template into plan rows: one summary per zone, tasks linked finish-to-start, each zone after the previous one's structure */
  function tplRows(id,zones,chOf){var rows=[],pos=10,prevStruct=null,groups=tplTasks(id,zones);
    function nid(){return uid('pt_')}
    groups.forEach(function(gp){var c=gp.zone?chOf(gp.zone):null;rows.push({id:nid(),name:gp.group||gp.zone,lvl:0,dur:1,position:pos,preds:[],pct:0,weight:0,cons:{type:'ASAP'},channel_id:c?c.id:null});pos+=10;
      var prev=null,struct=null;
      gp.list.forEach(function(t){var r={id:nid(),name:t[0],lvl:1,dur:t[2],position:pos,pct:0,weight:0,cons:{type:'ASAP'},channel_id:c?c.id:null,hold_channel_id:t[3]==='hold'&&c?c.id:null,
          preds:[],det:{cat:t[1],auto:t[3]==='insp'?'insp':''}};pos+=10;
        var p=prev||(struct===null&&prevStruct?prevStruct:null);if(p)r.preds.push({id:p,type:'FS',lag:0});
        r.preds=r.preds.concat(detOf(r)?[{$d:detOf(r)}]:[]);delete r.det;
        if(/เท|มุง/.test(t[0])&&struct===null)struct=r.id;prev=r.id;rows.push(r)});
      if(struct)prevStruct=struct});
    return rows}
  /* after the project is created: when its zones exist, add the starter plan once (by someone who may edit the plan) */
  function tplPending(){var p=lsJ('qa-newproj-plan',null);if(!p||p.id!==M.project||M.chProject!==M.project||!can('pl_edit'))return;
    var zs=M.channels.filter(function(c){return c.kind==='zone'});if(!zs.length)return;
    try{localStorage.removeItem('qa-newproj-plan')}catch(e){}
    var chOf=function(n){return zs.filter(function(c){return c.name===n})[0]||null};
    W.plan().then(function(ex){if((ex||[]).filter(function(t){return String(t.id).indexOf('pcal_')!==0}).length)return;
      saveRows(tplRows(p.tpl,p.zones,chOf)).then(function(){flash('สร้างแผนงานเริ่มต้นจากแม่แบบแล้ว · ปรับวันและระยะเวลาได้ที่ “แผนงาน”');if(route.name==='plan'||route.name==='overview')render()},function(e){flash('สร้างแผนจากแม่แบบไม่สำเร็จ: '+e.message)})}).catch(function(){})}
  /* review 3.4: help by role — short, step by step, for PM / QC engineer / contractor; opens on the reader's own role */
  var HELP={
    pm:{name:'PM / ผู้จัดการโครงการ',steps:[
      ['ตั้งโครงการ','สร้างโครงการจากแม่แบบ แล้วตรวจชั้น/โซนและแผนงานเริ่มต้น ปรับวันและระยะเวลาให้ตรงงานจริง'],
      ['เชิญทีม','“ฉัน” → สมาชิกโครงการ → เพิ่มคนด้วยอีเมล เลือกยศ (วิศวกร QC, หัวหน้างาน, ผู้รับเหมา)'],
      ['ล็อกแผนฐาน','เมื่อแผนพร้อม กด “อนุมัติแผนฐาน” · กราฟ S-curve และ “เร็ว/ช้ากว่าแผน” จะวัดกับแผนที่ล็อกไว้'],
      ['ติดตามทุกเช้า','“ภาพรวมโครงการ” ดูจุดค้าง เลยกำหนด และความคืบหน้าเทียบแผนฐาน · แตะโซนเพื่อดูรายละเอียด'],
      ['จุดหยุดตรวจ','งานที่ต้องตรวจก่อนทำต่อ ตั้ง “ต้องรอจุดหยุดตรวจ” ในงานของแผน หรือให้ทีมส่งใบขอตรวจแบบ H ผูกกับงาน · ตรวจผ่านแล้วงานปลดล็อกเอง']]},
    qc:{name:'วิศวกร QC / ผู้ตรวจ',steps:[
      ['ส่งรายงานตรวจ','เปิดโซน → “ส่งรายงานในโซนนี้” หรือเลือก “งานจากแผนงาน” ที่หัวรายงาน · หมวดและโซนใส่ให้เอง'],
      ['บันทึกผล','แตะ ผ่าน / ต้องแก้ / ไม่ผ่าน · ใส่ค่าที่วัดและเกณฑ์ ระบบตัดสินผลให้ · ถ่ายรูปก่อนแก้'],
      ['มอบงานแก้','รายการที่ไม่ผ่าน มอบให้ผู้รับเหมาพร้อมกำหนดวัน · คุยกันในจุดตรวจนั้นได้เลย'],
      ['ตรวจซ้ำ','“งานของฉัน” → รอตรวจซ้ำ · ผู้แก้ปิดงานเองไม่ได้ ต้องให้ผู้ตรวจยืนยัน'],
      ['ลงนาม','ตั้งชื่อและเลขใบอนุญาตไว้ใน “ตั้งค่า” ครั้งเดียว ใส่ในช่องผู้ตรวจของทุกฉบับให้เอง']]},
    ct:{name:'ผู้รับเหมา / หัวหน้างาน',steps:[
      ['ดูงานที่ต้องแก้','“งานของฉัน” → ฉันต้องแก้ · แตะรายการเพื่อดูรูป ตำแหน่ง และกำหนดวัน'],
      ['แก้แล้วส่งตรวจ','ถ่ายรูปหลังแก้ แล้วกด “แจ้งแก้แล้ว” · ผู้ตรวจจะได้รับแจ้งให้ตรวจซ้ำ'],
      ['ขอตรวจก่อนทำต่อ','งานที่เป็นจุดหยุดตรวจ ส่ง “ใบขอตรวจ” นัดวันเวลา · ผ่านแล้วเริ่มงานถัดไปได้'],
      ['อัปเดตความคืบหน้า','ถ้ามีสิทธิ์ แตะงานในแผนเพื่อใส่ % เสร็จและวันจริงได้จากมือถือ'],
      ['ไม่มีสัญญาณ','บันทึกได้ตามปกติ แอปส่งให้เองเมื่อมีสัญญาณ · ดูสถานะที่แถบบนสุด']]}};
  function myHelpRole(){return can('mem_manage')||can('pl_baseline')?'pm':can('ins_create')||can('ins_recheck')?'qc':'ct'}
  VIEWS.help=function(r){
    r=HELP[r]?r:myHelpRole();
    mainEl.appendChild(header('ช่วยเหลือและเริ่มใช้งาน','วิธีใช้ตามบทบาท · อ่านจบใน 2 นาที',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var tl=el('div',{class:'qa-chips',role:'tablist','aria-label':'บทบาท',style:'flex-wrap:wrap;overflow:visible;margin-bottom:10px'});Object.keys(HELP).forEach(function(k){tl.appendChild(el('a',{role:'tab',class:'qa-chip',href:'#/help/'+k,'aria-selected':k===r?'true':'false'},HELP[k].name))});pad.appendChild(tl);
    var ol=el('ol',{class:'qa-help'});HELP[r].steps.forEach(function(x){ol.appendChild(el('li',null,el('b',null,x[0]),el('span',null,x[1])))});
    pad.appendChild(el('div',{class:'qa-card',style:'padding:12px 16px'},ol));
    pad.appendChild(el('div',{class:'qa-card',style:'padding:12px 16px;display:flex;flex-direction:column;gap:8px'},el('b',null,'ติดตั้งและอนุญาต'),
      el('span',{style:'font-size:14px;color:var(--qa-mu)'},'ติดตั้งแอปลงหน้าจอ อนุญาตกล้องและการแจ้งเตือน'),el('a',{href:'#/welcome',class:'qa-btn'},'เปิดหน้าตั้งค่าเริ่มต้น')));
    try{localStorage.removeItem(startKey('hide'))}catch(e){}
  };
  VIEWS.newproject=function(){
    mainEl.appendChild(header('สร้างโครงการ','ใส่จำนวนชั้น แล้วแอปแบ่งชั้นให้',{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    if(ONLINE&&!(M.me&&M.me.org_role==='admin')){pad.appendChild(el('div',{class:'qa-note info'},'สร้างโครงการได้เฉพาะแอดมินบริษัท · ขอให้แอดมินสร้าง แล้วเพิ่มคุณเป็น PM'));return}
    var name=el('input',{'aria-label':'ชื่อโครงการ',placeholder:'เช่น อาคารพักอาศัย 8 ชั้น'}),site=el('input',{'aria-label':'สถานที่',placeholder:'เช่น บางนา'});
    var floors=el('input',{type:'number',min:'0',max:'80',value:'5','aria-label':'จำนวนชั้น'}),base=el('input',{type:'checkbox',checked:true,id:'qa-np-b'}),roof=el('input',{type:'checkbox',checked:true,id:'qa-np-r'});
    var prev=el('div',{style:'display:flex;gap:6px;flex-wrap:wrap'});
    var tpl=el('select',{'aria-label':'แม่แบบแผนงาน'});TEMPLATES.forEach(function(t){tpl.appendChild(el('option',{value:t.id},t.name))});tpl.value='bldg';
    var tplHelp=el('span',{style:'font-size:13px;color:var(--qa-mu)'});function tplNote(){var t=TEMPLATES.filter(function(x){return x.id===tpl.value})[0];tplHelp.textContent=t.note}
    tpl.addEventListener('change',function(){var t=TEMPLATES.filter(function(x){return x.id===tpl.value})[0];if(t.floors!=null){floors.value=t.floors;base.checked=t.base;roof.checked=t.roof}tplNote();draw()});tplNote();
    function zones(){var z=[];if(base.checked)z.push('ฐานราก');for(var i=1;i<=Math.min(80,+floors.value||0);i++)z.push('ชั้น '+i);if(roof.checked)z.push('หลังคา');return z}
    function draw(){prev.textContent='';zones().forEach(function(z){prev.appendChild(el('span',{class:'qa-pill qa-p-mu'},'#'+z))});prev.appendChild(el('span',{class:'qa-pill qa-p-mu'},'! ประกาศ'))}
    [floors,base,roof].forEach(function(i){i.addEventListener('input',draw);i.addEventListener('change',draw)});draw();
    pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:10px'},el('label',{class:'qa-field'},el('span',null,'ชื่อโครงการ'),name),el('label',{class:'qa-field'},el('span',null,'สถานที่'),site),
      el('label',{class:'qa-field'},el('span',null,'จำนวนชั้น'),floors),el('label',{style:'display:flex;gap:8px;align-items:center;min-height:44px'},base,txt('มีฐานราก')),el('label',{style:'display:flex;gap:8px;align-items:center;min-height:44px'},roof,txt('มีหลังคา')),
      el('label',{class:'qa-field'},el('span',null,'เริ่มจากแม่แบบ'),tpl,tplHelp),
      el('div',{class:'qa-field'},el('span',null,'ชั้นและโซนที่จะมี'),prev)));
    pad.appendChild(el('p',{style:'font-size:13px;color:var(--qa-mu)'},'เพิ่มหรือแก้ชั้นและโซนภายหลังได้ · แบบฟอร์มตรวจงานทุกแบบใช้ได้ทุกโครงการ'));
    var go_=el('button',{type:'button',class:'qa-btn pri big'},'สร้างโครงการ');
    go_.addEventListener('click',function(){var n=name.value.trim();if(!n){name.focus();return}go_.disabled=true;var z=zones();
      try{localStorage.setItem('qc-zones:'+n,JSON.stringify(z))}catch(e){}
      W.createProject(n,site.value.trim()).then(function(r){
        if(tpl.value!=='none'&&r&&r.id)lsSJ('qa-newproj-plan',{id:r.id,tpl:tpl.value,zones:z});   /* starter plan is made once the project's zones exist */
        if(!ONLINE){W.switchProject(r.id);flash('สร้างโครงการแล้ว');go('#/');return}
        /* online: zones on the project, then the PM opens it (channels are made on first visit) */
        var api=window.__qcOnline;var pid=r&&r.id;
        flash('สร้างโครงการแล้ว · เพิ่มคนเข้าโครงการได้ที่ “สมาชิก”');
        lsSJ('qa-newproj-zones',{id:pid,zones:z});setTimeout(function(){W.switchProject(pid)},600);
      },function(e){go_.disabled=false;flash('สร้างไม่สำเร็จ: '+e.message)})});
    pad.appendChild(go_);
  };

  /* ---------- view: overview (M39 / D-Overview) ---------- */
  VIEWS.overview=function(){
    mainEl.appendChild(header('ภาพรวมโครงการ','อัปเดต '+fmtTime(new Date().toISOString()),{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var t=tasks(),openAll=M.items.filter(function(x){return x.st.open});
    var kp=el('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px'});
    [[openAll.length,'จุดค้างแก้ทั้งหมด','var(--qa-tx)','#/tasks/mine'],[t.late.length,'เลยกำหนด','var(--qa-red)','#/tasks/late'],[openAll.filter(function(x){return x.st.k==='re'}).length,'รอตรวจซ้ำ','var(--qa-blu)','#/tasks/re'],[M.docs.length,'รายงานทั้งหมด','var(--qa-tx)',null]].forEach(function(k){
      kp.appendChild(el(k[3]?'a':'div',{class:'qa-kpi',href:k[3]||null,style:'min-height:76px'},el('b',{style:'font-size:26px;color:'+k[2]},String(k[0])),el('span',null,k[1])))});
    pad.appendChild(kp);
    var held=M.channels.filter(function(c){return c.hold==='H'&&itemsIn(c.id).some(function(x){return x.st.open})});
    held.forEach(function(c){pad.appendChild(el('a',{class:'qa-note bad',href:'#/c/'+encodeURIComponent(c.id),style:'text-decoration:none;color:inherit;display:flex;gap:10px'},ic('lock',22),el('span',null,el('b',null,'จุดหยุดตรวจยังไม่ผ่าน: #'+c.name),el('br'),txt('ยังมี '+itemsIn(c.id).filter(function(x){return x.st.open}).length+' รายการต้องแก้ · งานในแผนที่ผูกไว้ยังเริ่มไม่ได้'))))});
    progressCard(pad);
    var zs=el('div',{class:'qa-card',style:'padding:10px 14px'});zs.appendChild(el('div',{class:'qa-sec',style:'padding-left:0'},el('span',null,'จุดค้างแก้ แยกตามชั้น/โซน')));
    var max=1,rowsZ=M.channels.filter(function(c){return c.kind==='zone'}).map(function(c){var o=itemsIn(c.id).filter(function(x){return x.st.open});max=Math.max(max,o.length);return [c,o.length,o.filter(function(x){return x.st.late}).length]});
    rowsZ.forEach(function(r){zs.appendChild(el('a',{href:'#/c/'+encodeURIComponent(r[0].id),style:'min-height:44px;display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit'},el('span',{style:'width:96px;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'},'#'+r[0].name),
      el('span',{style:'flex:1;height:10px;border-radius:5px;background:var(--qa-soft);overflow:hidden;display:flex'},el('span',{style:'height:100%;background:var(--qa-blu);width:'+((r[1]-r[2])/max*100)+'%'}),el('span',{style:'height:100%;background:#C2372E;width:'+(r[2]/max*100)+'%'})),el('b',{style:'width:28px;text-align:right'},String(r[1]))))});
    zs.appendChild(el('span',{style:'font-size:12px;color:var(--qa-mu)'},'แถบแดง = เลยกำหนด'));pad.appendChild(zs);
    /* who holds the open work: open / overdue / waiting for a recheck, per person, plus nobody yet (review 4) */
    var who={},none=0;openAll.forEach(function(x){var u=x.it.asg;if(!u){none++;return}var w=who[u]=who[u]||{n:0,late:0,re:0};w.n++;if(x.st.late)w.late++;if(x.st.k==='re')w.re++});
    var ids=Object.keys(who).sort(function(a,b){return who[b].late-who[a].late||who[b].n-who[a].n});
    if(ids.length||none){var pc=el('div',{class:'qa-card'});
      ids.forEach(function(u){var w=who[u];pc.appendChild(el('div',{class:'qa-row',style:'cursor:default'},avatar(u,W.nameOf(u)),el('span',{style:'flex:1;min-width:0'},el('b',null,W.nameOf(u)||'สมาชิก'),
        el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},'ค้าง '+w.n+(w.re?' · แจ้งแก้แล้วรอตรวจซ้ำ '+w.re:''))),
        w.late?el('span',{class:'qa-pill qa-p-bad'},'เลยกำหนด '+w.late):null))});
      if(none)pc.appendChild(el('a',{class:'qa-row',href:'#/tasks/none',style:'text-decoration:none;color:inherit'},el('span',{style:'flex:1'},el('b',null,'ยังไม่มอบหมาย'),el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},'จุดค้างที่ยังไม่มีคนแก้')),el('span',{class:'qa-pill qa-p-fix'},String(none))));
      pad.append(el('div',{class:'qa-sec'},el('span',null,'งานค้างแยกตามผู้รับผิดชอบ')),pc)}
  };

  /* ---------- plan (docs/PLAN-SCHEDULE.md): table + Gantt like Microsoft Project, on a working-day calendar ---------- */
  function dIso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  function dAdd(iso,n){var d=new Date(iso+'T00:00:00');d.setDate(d.getDate()+n);return dIso(d)}
  function dDiff(a,b){return Math.round((new Date(a+'T00:00:00')-new Date(b+'T00:00:00'))/864e5)}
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
    return Promise.all([W.plan(),W.baselines(),W.calendar?W.calendar():Promise.resolve(null)]).then(function(r){
      var ts=sortTs((r[0]||[]).map(function(x){return window.QCPlan?QCPlan.unpack(x):x})),bases=r[1]||[],base=bases[0]||null,conf=calConf(r[2]),S=sched(ts,conf);
      PLAN_ALL=ts;
      var BS=base&&base.snapshot&&base.snapshot.length?sched(sortTs(base.snapshot.map(QP.unpack)),conf):null;
      return {ts:ts,base:base,conf:conf,S:S,BS:BS};
    });
  }
  /* compatibility for the week view and the S-curve: R[id].es/ef/dur/float/crit */
  function cpm(ts,conf){var S=sched(sortTs(ts),conf);Object.keys(S.R).forEach(function(k){S.R[k].float=S.R[k].tf});return {R:S.R,end:S.finish,S:S}}
  function maxD(a,b){return a>b?a:b}
  /* a hold point on a task or on any summary task above it keeps the task from starting (review #13) */
  var PLAN_ALL=[];
  var PLAN_CATS=['เหล็กเสริม','แบบหล่อ / นั่งร้าน','คอนกรีต','งานก่ออิฐ / ฉาบ','งานไฟฟ้า','งานสุขาภิบาล','งานสถาปัตย์ / อื่นๆ','งานโครงสร้างเหล็ก','งานดิน / ฐานราก','งานหลังคา'];
  function linkedReports(id){return M.docs.filter(function(d){var m=d.data&&d.data.meta;return m&&m.task===id&&!d.data.deletedAt}).sort(function(a,b){return String(b.data.meta.date||'').localeCompare(String(a.data.meta.date||''))})}
  /* what a report needs to know about a task: name, its group (nearest summary task) and category, zone */
  function taskInfo(t){var an=PLAN_ALL.length?ancestorsOf(t):[],g=an[0]||null,c=t.channel_id&&chById(t.channel_id);
    var cat=(t.det&&t.det.cat)||an.map(function(a){return a.det&&a.det.cat}).filter(Boolean)[0]||'';
    return {id:t.id,name:t.name,wbs:t.wbs||'',group:g?g.name:'',cat:cat,zone:c&&c.kind==='zone'?c.name:'',zoneId:c?c.id:''}}
  function ancestorsOf(t){var ts=PLAN_ALL,i=ts.findIndex(function(x){return x.id===t.id}),lv=+t.lvl||0,out=[];
    for(var j=i-1;j>=0&&lv>0;j--){var l=+ts[j].lvl||0;if(l<lv){out.push(ts[j]);lv=l}}return out}
  /* a task waits for (1) a hold zone that still has open items, or (2) a hold-point inspection request linked to it
     that has not passed yet. Both clear by themselves: close the items / pass the request → the task can start. */
  function reqHolds(){var O=window.__qcOnline;if(!O||!O.requests)return [];var last={};   /* the latest request per task decides (a re-request after a fail replaces it) */
    (O.requests()||[]).forEach(function(r){if(!r.hold||!r.task_id||r.status==='cancelled')return;var c=last[r.task_id];if(!c||String(r.created_at||'9')>String(c.created_at||''))last[r.task_id]=r});
    return Object.keys(last).map(function(k){return last[k]}).filter(function(r){return r.status!=='passed'})}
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
  function refPct(D,mode,at){return D.BS?plannedPct(baseTs(D),D.BS,mode,at):plannedPct(D.ts,D.S,mode,at)}
  function refName(D){return D.BS?'แผนฐาน':'แผน'}
  function plannedPct(ts,S,mode,at){var W_=0,P=0;leafTs(ts,S).forEach(function(t){var w=weightOf(t,mode,S);W_+=w;P+=w*S.frac(t.id,at)});return W_?P/W_*100:0}
  function actualPct(ts,S,mode){var W_=0,P=0;leafTs(ts,S).forEach(function(t){var w=weightOf(t,mode,S);W_+=w;P+=w*(+t.pct||0)/100});return W_?P/W_*100:0}
  /* actual progress on a past date, from the actual start/finish and today's % (the app keeps no daily snapshots):
     a task counts 0 before its actual start, its % from its actual finish (or today), straight line in between */
  function actualPctAt(ts,S,mode,at){var W_=0,P=0,td=today();leafTs(ts,S).forEach(function(t){var w=weightOf(t,mode,S);W_+=w;var pc=(+t.pct||0)/100;if(!pc)return;
      var st=t.astart||(S.R[t.id]&&S.R[t.id].es)||td,fi=(pc>=1&&t.afinish)?t.afinish:td;if(fi<st)fi=st;
      if(at<st)return;if(at>=fi){P+=w*pc;return}var a=dDiff(at,st),b=Math.max(1,dDiff(fi,st));P+=w*pc*a/b});return W_?P/W_*100:0}
  function planMode(){var p=M.projects.filter(function(x){return x.id===M.project})[0]||{};return lsJ('qa-wt:'+M.project,p.weighting||'boq')}
  function scurve(D,mode){
    var ts=D.ts,S=D.S;if(!leafTs(ts,S).length)return null;
    var s=S.start,e=S.finish;if(D.BS){if(D.BS.start<s)s=D.BS.start;if(D.BS.finish>e)e=D.BS.finish}var n=Math.max(1,dDiff(e,s));
    var Wd=320,Hd=120,pts=[],bpts=[];
    for(var i=0;i<=24;i++){var at=dAdd(s,Math.round(n*i/24));pts.push([i/24*Wd,Hd-plannedPct(ts,S,mode,at)/100*Hd]);if(D.BS)bpts.push([i/24*Wd,Hd-plannedPct(baseTs(D),D.BS,mode,at)/100*Hd])}
    var tx=Math.max(0,Math.min(1,dDiff(today(),s)/n))*Wd,ty=Hd-actualPct(ts,S,mode)/100*Hd,apts=[];
    for(var j=0;j<=24;j++){var aj=dAdd(s,Math.round(n*j/24));if(aj>today())break;apts.push([j/24*Wd,Hd-actualPctAt(ts,S,mode,aj)/100*Hd])}
    if(apts.length&&tx>apts[apts.length-1][0])apts.push([tx,ty]);
    function path(a){return a.map(function(p,i){return (i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)}).join(' ')}
    var NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','-4 -4 '+(Wd+8)+' '+(Hd+8));svg.setAttribute('role','img');
    svg.setAttribute('aria-label','เส้นความคืบหน้า: '+refName(D)+' '+refPct(D,mode,today()).toFixed(1)+'% ทำได้ '+actualPct(ts,S,mode).toFixed(1)+'%');svg.style.cssText='width:100%;max-width:520px;height:auto';
    function add(tag,a){var x=document.createElementNS(NS,tag);Object.keys(a).forEach(function(k){x.setAttribute(k,a[k])});svg.appendChild(x);return x}
    add('rect',{x:0,y:0,width:Wd,height:Hd,fill:'none',stroke:'currentColor','stroke-opacity':'.15'});
    /* with a locked baseline: baseline = the solid blue reference; today's (editable) plan only a faint dotted line */
    if(bpts.length){add('path',{d:path(pts),fill:'none',stroke:'currentColor','stroke-opacity':'.4','stroke-dasharray':'2 3','stroke-width':'1.2'});add('path',{d:path(bpts),fill:'none',stroke:'#2F5D9A','stroke-width':'2'})}
    else add('path',{d:path(pts),fill:'none',stroke:'#2F5D9A','stroke-width':'2'});
    add('line',{x1:tx,y1:0,x2:tx,y2:Hd,stroke:'#C2372E','stroke-dasharray':'3 3'});
    if(apts.length>1)add('path',{d:path(apts),fill:'none',stroke:'#E8590C','stroke-width':'2'});
    add('circle',{cx:tx,cy:ty,r:4,fill:'#E8590C'});
    [[0,'100%'],[Hd/2,'50%'],[Hd,'0%']].forEach(function(g){add('line',{x1:0,y1:g[0],x2:Wd,y2:g[0],stroke:'currentColor','stroke-opacity':'.08'});var tt=add('text',{x:2,y:g[0]?g[0]-2:9,'font-size':'8',fill:'currentColor','fill-opacity':'.55'});tt.textContent=g[1]});
    var cap=el('div',{style:'display:flex;justify-content:space-between;font-size:11px;color:var(--qa-mu);max-width:520px'},el('span',null,fmtDate(s)),el('span',null,'เส้นแดง = วันนี้'),el('span',null,fmtDate(e)));
    return el('div',null,el('b',{style:'font-size:14px'},'S-curve: '+refName(D)+' เทียบ ทำได้จริง'),svg,cap,el('div',{style:'font-size:12px;color:var(--qa-mu)'},
      (bpts.length?'เส้นน้ำเงิน = แผนฐานที่ล็อกไว้'+(D.base&&D.base.created_at?' ('+fmtDate(D.base.created_at)+')':'')+' · เส้นจุด = แผนปัจจุบัน':'เส้นน้ำเงิน = แผนปัจจุบัน (ยังไม่ล็อกแผนฐาน เส้นนี้ขยับตามการแก้แผน)')+' · เส้นส้ม = ทำได้จริง (คิดจากวันเริ่ม/เสร็จจริงและ % ล่าสุด)'));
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
  function qpState(){return lsJ('qa-qp:'+M.project,{zoom:'week',cols:'',fold:{},sel:''})}
  function qpSave(st){lsSJ('qa-qp:'+M.project,st)}
  /* descendants of a row (by outline) */
  function blockOf(ts,i){var lv=+ts[i].lvl||0,j=i+1;while(j<ts.length&&(+ts[j].lvl||0)>lv)j++;return ts.slice(i,j)}
  /* save the rows whose order or level changed */
  function saveRows(rows){var p=Promise.resolve();rows.forEach(function(r){p=p.then(function(){return W.savePlanTask(r)})});return p}
  /* plan automation (whoever may edit the plan, when the app sees the change):
     - a report linked to a task → the task has started (actual start = first report date)
     - a task set “เสร็จเองเมื่อตรวจผ่าน” → 100% + actual finish when all its linked report items are passed/closed,
       or its latest hold-point request passed */
  var autoT=null,autoAt=0;
  function planAutoSoon(){if(!can('pl_edit'))return;clearTimeout(autoT);autoT=setTimeout(planAuto,Math.max(1500,5000-(Date.now()-autoAt)))}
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
      return saveRows(rows).then(function(){flash('อัปเดตแผนงานอัตโนมัติ: '+msg.slice(0,2).join(' · ')+(msg.length>2?' และอีก '+(msg.length-2):''));if(route.name==='plan'||route.name==='overview')render()},function(){});
    }).catch(function(e){try{console.warn('planAuto',e&&e.message)}catch(x){}})}
  function detOf(t){var d=t&&(t.det||((t.preds||[]).filter(function(p){return p&&p.$d})[0]||{}).$d);if(!d)return null;var o={};['cat','resp','unit','qty','note','auto'].forEach(function(k){if(d[k]!=null&&d[k]!=='')o[k]=d[k]});return Object.keys(o).length?o:null}
  function rowOf(t){return {id:t.id,name:t.name,wbs:t.wbs||'',start:t.start||null,dur:Math.max(0,Math.round(+t.dur||0)),weight:+t.weight||0,pct:+t.pct||0,preds:(t.preds||[]).filter(function(p){return p&&!p.$x&&!p.$d}).concat(detOf(t)?[{$d:detOf(t)}]:[]),
    channel_id:t.channel_id||null,hold_channel_id:t.hold_channel_id||null,position:t.position||0,lvl:+t.lvl||0,cons:t.cons||null,astart:t.astart||null,afinish:t.afinish||null}}
  function renumber(ts){return ts.map(function(t,i){var r=rowOf(t);r.position=(i+1)*10;return r})}

  VIEWS.plan=function(tab){
    if(!planOn()){mainEl.appendChild(el('div',{class:'qa-pad'},el('p',{class:'qa-empty'},'บัญชีนี้ไม่ได้ใช้แผนงาน · ถ้าต้องอัปเดตความคืบหน้า ขอให้ผู้ดูแลโครงการเพิ่มสิทธิ์ “อัปเดตความคืบหน้า”'),el('a',{href:'#/',class:'qa-btn'},'กลับหน้าแรก')));return}
    tab=tab||'master';
    var st=qpState();
    mainEl.appendChild(header('แผนงาน','ตาราง + แกนต์ · นับวันทำงาน',{back:'#/'}));
    var tl=el('div',{role:'tablist','aria-label':'มุมมองแผน',class:'qp-tabs'});
    [['master','แผนหลัก'],['3w','3 สัปดาห์'],['week','สัปดาห์นี้']].forEach(function(x){tl.appendChild(el('a',{role:'tab',href:'#/plan/'+x[0],'aria-selected':tab===x[0]?'true':'false',class:'qa-chip'+(tab===x[0]?' on':'')},x[1]))});
    mainEl.appendChild(tl);
    if(tab==='week'){var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
      planData().then(function(D){var C={R:D.S.R};Object.keys(C.R).forEach(function(k){C.R[k].float=C.R[k].tf});planWeek(pad,leafTs(D.ts,D.S),C)}).catch(function(e){pad.appendChild(el('p',{class:'qa-empty'},'โหลดแผนไม่สำเร็จ: '+e.message))});return}
    var wrap=el('div',{class:'qp-wrap'});mainEl.appendChild(wrap);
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
    tb('ปฏิทิน','cal',function(){calendarSheet(D,redraw)},{title:'วันทำงาน วันหยุด และวันเริ่มโครงการ'});
    var wt=el('select',{'aria-label':'ถ่วงน้ำหนักความคืบหน้า',class:'qp-sel'},el('option',{value:'boq'},'ถ่วงด้วย BOQ'),el('option',{value:'days'},'ถ่วงด้วยวันทำงาน'));
    wt.value=mode;wt.addEventListener('change',function(){lsSJ('qa-wt:'+M.project,wt.value);if(edit)W.setProject({weighting:wt.value}).catch(function(){});redraw()});if(edit||!phone)bar.appendChild(wt);
    if(can('pl_baseline')&&ts.length){var ap=tb('อนุมัติแผนฐาน','lock',function(){},{});
      QCU.arm(ap,{armed:'กดอีกครั้ง: ล็อกแผนนี้เป็นแผนฐาน',timeoutMs:4000,onConfirm:function(){W.approveBaseline().then(function(){flash('อนุมัติแผนฐานแล้ว');redraw()},function(e){flash(e.message)})}})}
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
    var LW=cols.reduce(function(m,c){return m+c[2]},0),RH=34;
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
    var NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg');svg.setAttribute('class','qp-links');svg.setAttribute('aria-hidden','true');
    svg.setAttribute('width',GW);svg.setAttribute('height',vis.length*RH);svg.style.left=LW+'px';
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
    sheet('ปฏิทินโครงการ',function(box,close){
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
        var sv=el('button',{type:'button',class:'qa-btn pri big'},'บันทึกปฏิทิน');
        sv.addEventListener('click',function(){if(!c.work.length){flash('เลือกวันทำงานอย่างน้อย 1 วัน');return}sv.disabled=true;
          Promise.resolve(W.setCalendar(c)).then(function(){close();flash('บันทึกปฏิทินแล้ว · วันในแผนคำนวณใหม่');done()},function(e){sv.disabled=false;flash(e.message)})});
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
        M.channels.filter(filter).forEach(function(c){s.appendChild(el('option',{value:c.id},'#'+c.name+(c.hold?' ('+c.hold+')':'')))});s.value=d[k]||'';s.addEventListener('change',function(){d[k]=s.value||null});return s}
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
        QCU.arm(dl,{armed:'กดอีกครั้งเพื่อลบ',onConfirm:function(){var p=Promise.resolve();blk.forEach(function(b){p=p.then(function(){return W.deletePlanTask(b.id)})});p.then(function(){close();flash('ลบแล้ว');done()},function(e){flash(e.message)})}});acts.appendChild(dl)}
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
    if(!ONLINE){pad.appendChild(el('div',{class:'qa-note info'},'การมอบงานและรับปากใช้ได้ในโหมดออนไลน์ · ในโหมดนี้ปรับ % ได้ที่แผนหลัก'))}
    W.commitments(cand.map(function(t){return t.id})).then(function(cm){cm=(cm||[]).filter(function(c){return c.week===wk});
      var by={};cm.forEach(function(c){by[c.task_id]=c});
      var ppc=cm.length?Math.round(cm.filter(function(c){return c.state==='done'}).length/cm.length*100):null;
      if(ppc!=null)pad.appendChild(el('div',{class:'qa-card',style:'padding:12px 14px'},el('b',null,'ทำตามที่รับปาก (PPC) '+ppc+'%'),el('span',{style:'display:block;font-size:12px;color:var(--qa-mu)'},'งานที่เสร็จ ÷ งานที่รับปากสัปดาห์นี้')));
      cand.forEach(function(t){var c=by[t.id],h=heldBy(t);
        var card=el('div',{class:'qa-card',style:'padding:10px 12px;display:flex;flex-direction:column;gap:6px'},el('b',null,t.name),
          el('span',{style:'font-size:13px;color:var(--qa-mu)'},fmtDate(C.R[t.id].es)+' – '+fmtDate(C.R[t.id].ef)+' · '+Math.round(+t.pct||0)+'%'+(c?' · '+W.nameOf(c.user_id)+': '+(CM_TH[c.state]||c.state):' · ยังไม่มอบ')));
        if(c&&c.blocker)card.appendChild(el('span',{class:'qa-pill qa-p-bad'},'อุปสรรค: '+c.blocker));
        if(h)card.appendChild(el('span',{class:'qa-pill qa-p-bad'},'รอจุดหยุดตรวจ '+h.label));
        if(ONLINE&&!c&&can('pl_assign')){var a=el('button',{type:'button',class:'qa-btn sm'},'มอบงานสัปดาห์นี้');a.addEventListener('click',function(){assignSheet(t,wk)});card.appendChild(a)}
        if(ONLINE&&c&&c.user_id===myId())card.appendChild(answerRow(t,c));
        pad.appendChild(card)});
      if(!cand.length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีงานในแผนสัปดาห์นี้'));
    }).catch(function(e){pad.appendChild(el('p',{class:'qa-empty'},e.message))});
  }
  function answerRow(t,c){
    var w=el('div',{class:'qa-actions'});
    [['promised','รับปาก'],['done','เสร็จ'],['blocked','ติดอุปสรรค'],['declined','ทำไม่ได้']].forEach(function(s){if(c.state===s[0])return;
      var b=el('button',{type:'button',class:'qa-btn sm'+(s[0]==='done'||s[0]==='promised'?' pri':'')},s[1]);
      b.addEventListener('click',function(){var why='';if(s[0]==='blocked'||s[0]==='declined'){why=prompt('เหตุผล (เช่น ของยังไม่มา ฝนตก)')||'';if(!why)return}
        W.answer(t.id,c.week,s[0],why,s[0]==='done'?100:null).then(function(st){flash(st==='held'?'ยังเริ่มไม่ได้: จุดหยุดตรวจยังไม่ผ่าน':'บันทึกแล้ว');reloadAll()},function(e){flash(e.message)})});w.appendChild(b)});
    return w;
  }
  function assignSheet(t,wk){
    sheet('มอบงาน · '+t.name,function(box,close){
      var s=el('select',{'aria-label':'มอบให้',style:'min-height:48px;border-radius:8px;border:1px solid #C9D2DC'});
      W.projectPeople().then(function(ps){(ps||[]).forEach(function(p){s.appendChild(el('option',{value:p.id},p.name||p.email))})});
      var b=el('button',{type:'button',class:'qa-btn pri big'},'มอบงาน');
      b.addEventListener('click',function(){if(!s.value)return;b.disabled=true;W.assign({task_id:t.id,week:wk,user_id:s.value}).then(function(){close();flash('มอบงานแล้ว · รอรับปาก');reloadAll()},function(e){b.disabled=false;flash(e.message)})});
      box.append(el('label',{class:'qa-field'},el('span',null,'มอบให้'),s),b);
    });
  }
  function planTasksMine(pad){
    if(!ONLINE){pad.appendChild(el('p',{class:'qa-empty'},'งานในแผนที่ถูกมอบให้คุณใช้ได้ในโหมดออนไลน์'));return}
    planData().then(function(D){var ts=D.ts,C={R:D.S.R},wk=monday();
      return W.commitments(ts.map(function(t){return t.id})).then(function(cm){
        var mine=(cm||[]).filter(function(c){return c.user_id===myId()&&c.week===wk});
        mine.forEach(function(c){var t=ts.filter(function(x){return x.id===c.task_id})[0];if(!t)return;
          var card=el('div',{class:'qa-card',style:'padding:10px 12px;display:flex;flex-direction:column;gap:6px'},el('b',null,t.name),el('span',{style:'font-size:13px;color:var(--qa-mu)'},(CM_TH[c.state]||c.state)+' · '+fmtDate(C.R[t.id].es)+' – '+fmtDate(C.R[t.id].ef)));
          card.appendChild(answerRow(t,c));pad.appendChild(card)});
        if(!mine.length)pad.appendChild(el('p',{class:'qa-empty'},'สัปดาห์นี้ยังไม่มีงานในแผนที่มอบให้คุณ'));
      })}).catch(function(e){pad.appendChild(el('p',{class:'qa-empty'},e.message))});
  }

  /* ---------- welcome / first run (M33) ---------- */
  VIEWS.welcome=function(){
    mainEl.appendChild(header('เริ่มใช้งาน','',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var steps=[['ติดตั้งแอปลงเครื่อง','เปิดเร็วขึ้น ใช้ได้แม้ไม่มีสัญญาณ · Android: เมนู ⋮ › ติดตั้งแอป · iPhone: แชร์ › เพิ่มไปยังหน้าจอโฮม'],
      ['อนุญาตกล้อง','ใช้ถ่ายรูปก่อน/หลังแก้ · กดอนุญาตเมื่อเบราว์เซอร์ถาม'],
      [ONLINE?'อนุญาตการแจ้งเตือน':'สำรองข้อมูลเป็นไฟล์',ONLINE?'รู้ทันทีเมื่อมีงานแก้ ใบขอตรวจ หรือข้อความถึงคุณ':'ข้อมูลอยู่ในเครื่องนี้ · สำรองเป็น ZIP อย่างน้อยสัปดาห์ละครั้ง'],
      ['ใช้แบบนี้','เลือกชั้นหรือโซนที่จะตรวจ · กด “+ รายงาน” เพื่อเริ่มตรวจ · แตะจุดที่ต้องแก้เพื่อคุยกับทีมและดูว่าแก้แล้วหรือยัง · “งานของฉัน” คือสิ่งที่คุณต้องทำต่อ']];
    steps.forEach(function(s,i){pad.appendChild(el('div',{class:'qa-card',style:'padding:12px 14px;display:flex;gap:12px'},el('b',{style:'width:28px;height:28px;border-radius:14px;background:var(--qa-pri);color:#fff;display:flex;align-items:center;justify-content:center'},String(i+1)),el('div',null,el('b',null,s[0]),el('p',{style:'margin:4px 0 0;color:var(--qa-mu)'},s[1]))))});
    if(ONLINE&&'Notification' in window&&Notification.permission==='default'){var nb=el('button',{type:'button',class:'qa-btn pri'},'อนุญาตการแจ้งเตือน');nb.addEventListener('click',function(){Notification.requestPermission().then(function(){render()})});pad.appendChild(nb)}
    var ok=el('button',{type:'button',class:'qa-btn pri big'},'เริ่มใช้งาน');ok.addEventListener('click',function(){lsSJ('qa-welcomed',1);go('#/')});pad.appendChild(ok);
  };

  /* ---------- Ctrl+K palette (desktop) ---------- */
  function palette(){
    if(document.querySelector('.qa-pal'))return;
    sheet('ไปที่…',function(box,close){
      box.parentNode.classList.add('qa-pal');
      var q=el('input',{type:'search',placeholder:'ชั้น/โซน จุดตรวจ หรือเมนู','aria-label':'ค้นหาเพื่อไปที่'}),list=el('div',{class:'qa-card',role:'listbox'});box.append(q,list);
      var pages=[['งานของฉัน','#/tasks'],['แจ้งเตือน','#/noti']].concat(planOn()?[['แผนงาน','#/plan']]:[]).concat([['ภาพรวม','#/overview'],['ปฏิทิน','#/cal'],['สมาชิก','#/members'],['ยศและสิทธิ์','#/roles'],['ข้อมูลและการส่งให้ทีม','#/data'],['บริษัท','#/company'],['แบบล่าสุด','#/drawings']]);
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
  document.addEventListener('click',function(e){var t=e.target&&e.target.closest&&e.target.closest('#qa-sync');var O=window.__qcOnline;if(t&&O&&O.rt&&O.rt()!=='live'&&O.reconnect){O.reconnect();flash('กำลังต่อการอัปเดตสดใหม่…')}});
  function feedKey(a){return (a||[]).map(function(m){return (m.id||m.client_id||'')+':'+(m.pending?'p':'')+(m.failed?'f':'')+(m.to_value||'')}).join('|')}
  function refresh(e){var soft=!!(e&&e.type);if(rT&&!soft)refresh.hard=true;clearTimeout(rT);rT=setTimeout(function(){rT=null;var sf=soft&&!refresh.hard;refresh.hard=false;if(!root||root.hidden)return;var a=document.activeElement;if(a&&root.contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)){if(liveFeed)try{liveFeed()}catch(x){}return};if(!ONLINE)reloadChannels(sf);else render(sf)},120)}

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
    root=el('div',{id:'qa'});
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
    new MutationObserver(function(){var on=document.body.classList.contains('qc-home-on');if(on===root.hidden)show(on)}).observe(document.body,{attributes:true,attributeFilter:['class']});
    show(document.body.classList.contains('qc-home-on'));
    reloadAll();
    window.addEventListener('hashchange',function(){if(!root.hidden)render();else if(location.hash&&location.hash!=='#'){window.__qcHome.go('home')}});
    window.addEventListener('qc-change',refresh);window.addEventListener('qc-sync',refresh);
    if(W.onMessages)W.onMessages(refresh);
    /* backup for networks that block the live connection (websocket): the open chat/thread re-reads every 15 s while the page is visible */
    if(ONLINE)setInterval(function(){if(liveFeed&&!document.hidden&&navigator.onLine&&root&&!root.hidden)try{liveFeed()}catch(e){}},15000);
    if(W.subscribe)try{W.subscribe(function(){M.unread=M.unread||{};Promise.resolve(W.unread(M.project)).then(function(u){M.unread={};(u||[]).forEach(function(x){M.unread[x.channel_id]=+x.n||0});refresh()}).catch(refresh)})}catch(e){}
    document.addEventListener('keydown',function(e){if(root.hidden)return;if((e.ctrlKey||e.metaKey)&&(e.key==='k'||e.key==='K')){e.preventDefault();palette()}});
    window.addEventListener('resize',function(){var w=window.innerWidth>=900;if(w!==refresh.w){refresh.w=w;refresh()}});refresh.w=window.innerWidth>=900;
    window.__qcApp={planTasks:function(){return planData().then(function(D){return D.ts.filter(function(t){var x=D.S.R[t.id];return x&&!x.sum}).map(function(t){var o=taskInfo(t),x=D.S.R[t.id];o.es=x.es;o.ef=x.ef;o.pct=+t.pct||0;return o})})},
      sig:function(){rebuild();return modelSig()},
      planAuto:function(){return planAuto()},
      previewAs:function(name,perms){M.preview=perms?{name:name,perms:perms}:null;render()},can:function(p){return can(p)},buildOn:function(){return buildOn()},render:render,go:go,reload:reloadAll,model:function(){return M},ws:function(){return W},open:openDoc,palette:palette,preview:function(p){M.preview=p||null;render()}};
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
