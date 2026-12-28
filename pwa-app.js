/* New UX shell — canvas "QC App · UX ใหม่ (แบบ Discord)".
   company › projects (rail) › channels (sidebar) › feed / check-item thread (main) › reports (aside).
   It sits over the existing form engine (index.html + pwa-home.js): opening a report hands over to the
   engine; coming back shows the shell again. Data: window.__qcWS (online, Supabase 006) or the local
   fallback below (offline mode: this device only, no server). */
(function(){
  'use strict';
  if(window.__qcApp)return;
  if(window.__qcNoApp)return;   /* set only by tests of the report form on its own */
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
    {id:'qc',name:'วิศวกร QC',color:'#0E7C66',position:70,base:'inspector',perms:['ins_view','ins_create','ins_edit_own','ins_recheck','ins_assign','ins_critical','ch_post','dw_upload','req_create','req_answer'],builtin:true},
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
      messages:function(f){return Promise.resolve(lsJ(P+'msgs',[]).filter(function(m){return f.item?m.item_id===f.item:f.project?!!m.item_id:(m.channel_id===f.channel&&(f.all||!m.item_id))}))},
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
      approveBaseline:function(q,o){var p=api.project(),a=lsJ(P+'bl:'+p,[]),n=a.length?(a[0].no!=null?a[0].no:a.length-1)+1:0;a.unshift({id:n+1,no:n,reason:(o&&o.why)||'',dates:(o&&o.dates)||null,approved_by:'me',approved_at:new Date().toISOString(),snapshot:lsJ(P+'plan:'+p,[])});try{lsMust(P+'bl:'+p,a.filter(function(b,i){return i<4||i===a.length-1}))}catch(e){return Promise.reject(e)}return Promise.resolve({kept:true})},
      commitments:function(){return Promise.resolve([])},assign:function(){return Promise.reject(new Error('การมอบงานในแผนใช้ได้ในโหมดออนไลน์'))},
      answer:function(){return Promise.reject(new Error('ใช้ได้ในโหมดออนไลน์'))},
      calendar:function(p){return Promise.resolve(lsJ(P+'cal:'+(p||api.project()),null))},setCalendar:function(c,p){try{lsMust(P+'cal:'+(p||api.project()),c)}catch(e){return Promise.reject(e)}return Promise.resolve()},
      readCalendar:function(p){return api.calendar(p)},updateCalendar:function(fn,p){var c=fn(Object.assign({},lsJ(P+'cal:'+(p||api.project()),null)||{}));return api.setCalendar(c,p).then(function(){return c})},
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
  /* the contractor told the inspector it is fixed (contractors have no account: kept in the report beside the notice) */
  function said(d,it){var f=((d.data.ntf||{})[it.id]||{}).fx;return !!f&&it.rres!=='ok'&&!(it.rat>f.at)}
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
  function can(p){var P=M.preview?M.preview.perms:M.perms;
    if((p==='req_create'||p==='ins_fix')&&isCtr()&&!MODX.featOn('ctr_users'))return false;   /* W2: contractors as users is a switch of the project */
    return P.indexOf('*')>=0||P.indexOf(p)>=0}
  /* a contractor: the server's base role headman (our own foreman is base foreman), or the view as one */
  function isCtr(){if(!ONLINE)return false;var p=M.preview;
    if(p)return !!p.firm||!p.perms.some(function(x){return x==='*'||x==='ins_create'||x==='ins_recheck'})&&(p.perms.indexOf('ins_fix')>=0||p.perms.indexOf('req_create')>=0);
    return !!(window.__qcOnline&&window.__qcOnline.role&&window.__qcOnline.role()==='headman')}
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
    var own2=ONLINE&&zones.length>0&&UI2.role()==='fm',me2=myId();
    M.docs=M.docs.filter(function(d){
      var chs={},hid=0;
      (d.data.items||[]).forEach(function(it){
        if(blankRow(it))return;   /* blank row of a new form */
        var z,ch;
        if(it.zid&&byId[it.zid]){ch=it.zid;z=byId[it.zid].name}            /* 007: the server knows the zone by id */
        else{z=zoneOf(it.loc,zones.concat(aliasNames));if(alias[z])z=alias[z];ch=byName[z]||'__nozone'}
        if(M.preview&&M.preview.firm&&!inFirm(it,d))return;   /* item 13: "view as contractor" shows only that firm's work */
        if(own2&&ch==='__nozone'&&String(it.loc||'').trim()&&it.asg!==me2&&!isMine(d)){hid=1;return}   /* a foreman sees the floors opened for them only */
        chs[ch]=1;
        M.items.push({doc:d,it:it,zone:z,ch:ch,st:statusOf(said(d,it)?Object.assign({},it,{st:'fixed'}):it)});
      });
      if(!Object.keys(chs).length&&!(d.data.items||[]).some(function(it){return it.res||String(it.loc||'').trim()}))chs[zoneOfDoc(d)||'__nozone']=1;
      Object.keys(chs).forEach(function(c){(M.byChannel[c]=M.byChannel[c]||[]).push(d)});
      return !hid||Object.keys(chs).length>0});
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
  var root,railEl,sideEl,mainEl,asideEl,navEl,route={name:'home',args:[]},sticky={};
  function go(h){if(location.hash===h)render();else location.hash=h}
  /* the frame (top strip, bottom bar, rail, side menu) and the pages inside it: pwa-ui2.js, pwa-ui2-jobs.js */
  var UI2;
  /* wide enough for the side menu beside the page: the CSS breakpoints */
  function wide(){return window.innerWidth>=1024}
  function parse(){
    var h=(location.hash||'').replace(/^#\/?/,''),p=h.split('/').map(decodeURIComponent);
    return {name:p[0]||'home',args:p.slice(1)};
  }
  function unreadOf(ch){return M.unread[ch]||0}
  /* delighter: theme by choice — เริ่มต้น (as before), มืด, สว่าง, ตามระบบ; also sets the report form's theme */
  function syncLine(){
    if(!ONLINE)return 'เก็บในเครื่องนี้ · ใช้ได้แม้ไม่มีเน็ต';
    var s=window.__qcSync?window.__qcSync():null;if(!s)return '';
    var q=W.pendingMessages?W.pendingMessages():0,n=(s.pending||0)+q;
    var rt=window.__qcOnline&&window.__qcOnline.rt?window.__qcOnline.rt():'live';
    /* delighter: when everything is in, say how fresh it is in plain words (no system wording) */
    if(s.state==='ok'&&rt==='live'&&s.lastOk){var ag=Math.round((Date.now()-s.lastOk)/60000);return 'ข้อมูลล่าสุด · อัปเดต'+(ag<1?'เมื่อครู่':' '+(ag<60?ag+' นาที':Math.round(ag/60)+' ชม.')+'ที่แล้ว')}
    return s.state==='offline'?'ไม่มีสัญญาณ · รอส่ง '+n:rt==='weak'?'สัญญาณอ่อน · รอส่ง '+n+' · ส่งให้เองเมื่อสัญญาณดีขึ้น':rt==='down'&&s.state!=='auth'?'การอัปเดตสดหลุด · กำลังต่อใหม่ (แตะเพื่อต่อทันที)':s.state==='auth'?'ต้องเข้าสู่ระบบใหม่ · งานไม่หาย':s.state==='error'?'ส่งไม่สำเร็จ · จะลองใหม่เอง':n?'กำลังส่ง '+n+' รายการ':'ส่งให้ทีมแล้ว';
  }
  function renderSide(){UI2.side()}
  function roleLine(){if(M.preview)return 'กำลังดูในฐานะ '+M.preview.name;   /* review #8 */
    var r=(M.myRoles||[]).map(function(id){var x=M.roles.filter(function(y){return y.id===id})[0];return x&&x.name}).filter(Boolean);return r.length?r.join(' · '):(ONLINE?'สมาชิก':'ใช้คนเดียวในเครื่องนี้')}
  function chatOn(){return ONLINE&&!M.legacy}
  /* every project gets one chat room; made once by someone who may manage channels */
  var roomMade={};
  function ensureRoom(){if(!chatOn()||!can('ch_manage')||roomMade[M.project])return;roomMade[M.project]=1;
    if(M.channels.some(function(c){return c.kind==='topic'}))return;
    W.saveChannel({name:'ห้องรวม',category:'แชท',kind:'topic',position:100}).then(function(){return reloadChannels()}).catch(function(){roomMade[M.project]=0})}
  function zoneTaken(v){v=String(v||'').trim().replace(/\s+/g,' ');return M.channels.some(function(c){return c.kind==='zone'&&!c.archived_at&&String(c.name).trim().replace(/\s+/g,' ')===v})}
  function endPos(){return M.channels.reduce(function(m,c){return c.kind==='zone'?Math.max(m,+c.position||0):m},-1)+1}
  /* a new sub-item at the end of its work group (the page “เพิ่มงานย่อย”) */
  function addSub(v,grp){
    if(zoneTaken(v))return Promise.reject(new Error('มีงานย่อยชื่อ “'+v+'” ในโครงการแล้ว · ตั้งชื่อให้ต่างกัน เช่น ระบุชั้นหรือขอบเขต'));
    return Promise.resolve(saveCh({name:v,category:QCU.ZCAT.stored(grp),kind:'zone',position:endPos()})).then(function(r){syncZones(v);return madeCh(r,v,'zone')})}
  function addRoom(v){return Promise.resolve(W.saveChannel({name:v,category:'แชท',kind:'topic',position:100+chatRooms().length})).then(function(r){return madeCh(r,v,'topic')})}
  function madeCh(r,v,kind){return reloadChannels().then(function(){return r&&r[0]&&r[0].id&&chById(r[0].id)||M.channels.filter(function(x){return x.name===v&&x.kind===kind})[0]||null})}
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
  /* ---------- router ---------- */
  var VIEWS={};
  /* what the screen is drawn from: background refreshes that change none of it do not redraw (stability) */
  var lastSig='';
  function modelSig(){try{return JSON.stringify([location.hash,M.project,M.preview&&M.preview.name,M.perms,M.channels.map(function(c){return [c.id,c.name,c.hold,c.category,c.position,c.level]}),M.unread,
    M.docs.map(function(d){return [d.id,d.data.updatedAt||'',d.data.status||'',(d.data.items||[]).length]}),
    M.items.map(function(x){return [x.doc.id,x.it.id,x.st.k,x.it.asg||'',x.it.due||'',x.it.rres||'',x.ch]}),
    (window.__qcOnline&&window.__qcOnline.requests?(window.__qcOnline.requests()||[]).map(function(r){return r.id+r.status+r.scheduled_at+(r.note||'').length}):0),window.__qcOnline&&window.__qcOnline.rt?window.__qcOnline.rt():''])}catch(e){return String(Math.random())}}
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
    if(sameView&&UI2.editing())return;   /* a page being filled in is not redrawn under the fingers */
    if(M.project!==M._chFor){M._chFor=M.project;reloadAll();}
    root.classList.toggle('qa-home',route.name==='home');
    UI2.frame();
    var v=VIEWS[route.name]||VIEWS.home;
    var keep=mainEl.scrollTop;
    mainEl.textContent='';asideEl.textContent='';asideEl.hidden=true;liveFeed=null;
    if(M.preview){var pb=el('div',{class:'qa-note warn',style:'margin:8px;display:flex;gap:8px;align-items:center'},el('span',{style:'flex:1'},'กำลังดูแอปในฐานะยศ “'+M.preview.name+'”'+(ONLINE?'':' · โหมดออฟไลน์: ทุกรายงานเป็นของคุณ ปุ่มของเจ้าของรายงานจึงยังเห็น')));
      var px=el('button',{type:'button',class:'qa-btn sm'},'กลับเป็นตัวเอง');px.addEventListener('click',function(){var hadFirm=M.preview&&M.preview.firm;M.preview=null;if(hadFirm)rebuild();render()});pb.appendChild(px);mainEl.appendChild(pb)}
    try{MODX.sampleBar()}catch(e){}   /* P3-16: a sample project wears a “ตัวอย่าง” band with its delete button on every page */
    var own=false;try{own=UI2.draw(route);if(!own)v.apply(null,route.args)}catch(e){mainEl.appendChild(el('p',{class:'qa-empty'},'แสดงหน้านี้ไม่สำเร็จ: '+(e&&e.message)));try{console.error(e)}catch(x){}}
    if(sameView){mainEl.scrollTop=keep;putScroll(scrolls)}
    sticky={name:route.name,args:route.args.join('/')};
    try{MODX.featLoad();tplPending()}catch(e){}
    if(route.name==='home'||route.name==='overview')offlineCard();
  }
  /* item 6: reports made in offline mode on this device → offer to copy them into this project (once per report) */
  var offShown='';
  function offlineCard(){
    var O=window.__qcOnline;if(!ONLINE||!O||!O.offlineDrafts||!M.project||!(O.role&&(O.canCreate?O.canCreate():O.role()==='pm')))return;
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
  function startKey(k){return 'qa-start:'+((M.me&&M.me.id)||'me')+':'+k}
  /* title block of a page. opts: back (href), right (buttons) */
  function header(title,sub,opts){opts=opts||{};return UI2.head({title:title,sub:sub,back:opts.back||'#/',right:opts.right})}
  function scroller(){var s=el('div',{class:'qa-scroll'});return s}

  /* ---------- engine hand-off: open / create reports ---------- */
  var pendingZone=null,pendingTask=null,pendingReq=null,pendingStep=null,pendingNew=false,lastFormId=null,backTo='#/';
  function openDoc(docId,itemId,opts){
    var A=window.__qcActions;if(!A)return;
    backTo=location.hash||'#/';
    var p=docId===((window.__qcForm&&window.__qcForm.cur&&window.__qcForm.cur())||'')?Promise.resolve(window.__qcForm.refreshZones()):window.__qcForm&&window.__qcForm.openDoc?window.__qcForm.openDoc(docId):A.openRecord(docId);   /* openDoc also opens a colleague's report (read-only) */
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
      UI2.checkNew(id);
      var t=/** @type {HTMLTextAreaElement} */(document.querySelector('#items .item textarea[aria-label="ตำแหน่ง"]'));
      if(z&&t&&!t.value.trim()){t.value=z+' · ';t.dispatchEvent(new Event('input',{bubbles:true}))}
    },250);
  }
  var backBar=null;
  function setBackLabel(){
    if(!backBar)return;var h=backTo,lbl='กลับ';
    var m=/^#\/c\/([^/]+)/.exec(h),c=m&&chById(decodeURIComponent(m[1]));
    if(c)lbl='กลับไป '+c.name;else if(/^#\/t\//.test(h))lbl='กลับไปแชทจุดตรวจ';else if(/^#\/tasks/.test(h))lbl='กลับไปงานของฉัน';else lbl='กลับไปหน้าโครงการ';
    backBar.querySelector('button').lastChild.textContent=lbl;
  }

  /* ---------- the project (a phone shows the project menu, see .qa-home) ---------- */
  VIEWS.home=function(){
    var first=M.channels.filter(function(c){return c.kind==='zone'})[0];
    if(wide()&&first)location.replace('#/overview');else UI2.empty(mainEl);
  };

  /* ---------- view: me hub (M34) ---------- */
  function row(href,icon,label,detail,onclick){
    var a=el(href?'a':'button',href?{class:'qa-row',href:href}:{class:'qa-row',type:'button'},el('span',{class:'qa-ico'},ic(icon,20)),el('span',{class:'qa-rt'},el('b',null,label),detail?el('span',null,detail):null),ic('chev',20));
    if(onclick)a.addEventListener('click',onclick);return a;
  }
  function group(title,rows){var w=el('div',null);w.appendChild(el('div',{class:'qa-sec'},el('span',null,title)));var c=el('div',{class:'qa-card'});rows.forEach(function(r){if(r)c.appendChild(r)});w.appendChild(c);return w}
  function applyPrefs(){if(!root)return;root.classList.toggle('sun',localStorage.getItem('qa-sun')==='1');root.classList.toggle('big',localStorage.getItem('qa-big')==='1')}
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
  /* ---------- view: calendar (M38 / D-Calendar) ---------- */
  VIEWS.cal=function(dayArg){
    var base=new Date();base.setHours(0,0,0,0);var dow=(base.getDay()+6)%7;var mon=new Date(base.getTime()-dow*864e5);
    var sel=dayArg||QCU.today();
    mainEl.appendChild(header('นัดตรวจงาน',mon.toLocaleDateString('th-TH',{month:'long',year:'numeric'}),{back:'#/me',right:[ONLINE&&can('req_create')?el('a',{class:'u2-tb',href:UI2.role()==='fm'?'#/tasks/ask':'#/tasks/book'},UI2.role()==='fm'?'+ ขอตรวจ':'+ นัดตรวจ'):null]}));
    var ev={};
    function add(day,o){(ev[day]=ev[day]||[]).push(o)}
    if(ONLINE&&window.__qcOnline.requests)(window.__qcOnline.requests()||[]).forEach(function(r){if(r.status==='cancelled')return;var d=QCU.today.call?String(r.scheduled_at).slice(0,10):'';
      var dl=new Date(r.scheduled_at);d=dl.getFullYear()+'-'+String(dl.getMonth()+1).padStart(2,'0')+'-'+String(dl.getDate()).padStart(2,'0');
      add(d,{time:fmtTime(r.scheduled_at),title:r.title,sub:'ขอโดย '+W.nameOf(r.requested_by)+' · ผู้ตรวจ '+W.nameOf(r.inspector_id),tag:r.hold||'',state:r.status==='requested'?'รอรับนัด':r.status==='accepted'?'รับนัดแล้ว':r.status==='passed'?'ผ่าน':'ไม่ผ่าน',href:'#/tasks/req/'+r.id})});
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
    list.forEach(function(e){pad.appendChild(A.u.line(e.href,e.time+' · '+e.title,['blu',e.state],e.sub))});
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
  /* J5-1, JD-18: how far, what is open and with whom, what may not go on, floor × work group */
  VIEWS.overview=function(){
    var U=A.u,open=M.items.filter(function(x){return x.st.open}),late=open.filter(U.over),n={plan:el('b',null,'–'),act:el('b',null,'–')};
    var p=U.page({title:'ภาพรวม: '+UI2.project().name,sub:U.dot((M.me||{}).name,'ถึงวันนี้ '+new Date().toLocaleDateString('th-TH',{weekday:'long',day:'numeric',month:'short',year:'numeric'})),back:['วันนี้','#/today']});
    var bar=el('p',{class:'u2-mu'}),kp=el('div',{class:'u2-kpi'});
    (planOn()?[[n.plan,'ตามแผนถึงวันนี้','#/plan'],[n.act,'ทำได้จริง','#/plan']]:[]).concat([[el('b',null,String(open.length)),'จุดค้าง','#/tasks/all'],[el('b',{class:late.length?'bad':''},String(late.length)),'เลยกำหนด','#/tasks/late']]).forEach(function(k){kp.appendChild(el('a',{href:k[2]},k[0],el('span',null,k[1])))});
    var sb=MODX.sortBanner(false),by=el('section'),held=el('section'),mx=el('section');p.add(sb,kp,bar,by,held,mx);
    function head(box,t){box.textContent='';box.appendChild(el('h3',{class:'u2-h'},t));return box}
    /* open checks per contractor, or per person where no contractor is named */
    function who(){head(by,'จุดค้างแยกตามผู้รับเหมา ('+open.length+')');var g={};
      open.forEach(function(x){var f=x.it.ct&&U.firm(x.it.ct),k=f?f.name:x.it.asg?W.nameOf(x.it.asg):'';(g[k]=g[k]||[]).push(x)});
      Object.keys(g).sort(function(a,b){return !a?1:!b?-1:g[b].length-g[a].length}).forEach(function(k){var l=g[k],lt=l.filter(U.over),no=l.filter(function(x){return U.state(x)[1]==='ยังไม่แจ้งผู้รับเหมา'});
        by.appendChild(U.line(!k?'#/tasks/none':UI2.firmsOn()&&l[0].it.ct?'#/me/contractors/'+l[0].it.ct:'#/tasks/all',k||'ยังไม่มอบหมาย',lt.length?['red2','เลยกำหนด']:no.length?['ora','ยังไม่แจ้งผู้รับเหมา']:null,U.dot(l.length+' จุด',lt.length&&'เลยกำหนด '+lt.length+' ('+lt.slice(0,3).map(U.name).join(', ')+')')))});
      if(!open.length)by.appendChild(U.mu('ไม่มีจุดค้าง'))}
    who();U.firms().then(function(){if(by.isConnected)who()});
    function stop(l){head(held,'งานที่ยังห้ามทำต่อ');l.forEach(function(x){held.appendChild(x)});if(!l.length)held.appendChild(U.mu('ไม่มีงานที่หยุดรอตรวจ'))}
    function floorsMx(D){
      var zs=M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at}),gs=QCU.ZCAT.groups(zs),fl={};if(!zs.length){mx.textContent='';return}
      head(mx,'ชั้น × หมวดงาน');zs.forEach(function(c){fl[MODX.floorKeyOfCh(c)]=1});
      var tb=el('table',{class:'u2-mx'},el('thead',null,el('tr',null,[el('th',null,'ชั้น')].concat(gs.map(function(g){return el('th',{scope:'col'},g.name.replace(/^งาน/,''))})))));var bd=el('tbody');tb.appendChild(bd);
      Object.keys(fl).sort(function(a,b){return a==='w'?1:b==='w'?-1:+a-+b}).forEach(function(k){bd.appendChild(el('tr',null,[el('th',{scope:'row'},MODX.floorLabelOf(k))].concat(gs.map(function(g){
        var cs=g.zones.filter(function(c){return MODX.floorKeyOfCh(c)===k});if(!cs.length)return el('td',null,'–');
        var ids=cs.map(function(c){return c.id}),w=0,d=0,o=open.filter(function(x){return ids.indexOf(x.ch)>=0}).length,h=cs.some(function(c){return c.hold==='H'})&&o;
        if(D)D.ts.forEach(function(t){var r=D.S.R[t.id];if(r&&!r.sum&&ids.indexOf(t.channel_id)>=0){var q=+t.dur||1;w+=q;d+=q*(+t.pct||0)}});
        var pc=w?Math.round(d/w):null,st=h?'hold':o?'open':pc>=100?'ok':pc?'go':'';
        return el('td',{'data-st':st},el('a',{href:cs.length===1?'#/c/'+encodeURIComponent(cs[0].id):'#/matrix','aria-label':U.dot(MODX.floorLabelOf(k),g.name,pc==null?null:pc+'%',o?'ค้าง '+o:null)},pc==null?(o?'ค้าง '+o:'–'):pc+'%'))}))))});
      mx.append(el('div',{class:'u2-mxw'},tb),el('p',{class:'u2-mu u2-lg'},[['','ยังไม่เริ่ม'],['go','กำลังทำ'],['hold','หยุดรอตรวจ'],['open','มีจุดค้าง'],['ok','ผ่าน']].map(function(x){return el('span',null,el('i',{'data-st':x[0]}),x[1])})),U.link('ดูแยกทุกงานย่อย','#/matrix'))}
    stop(heldZones().map(function(c){return U.line('#/c/'+encodeURIComponent(c.id),c.name,['red','ยังห้ามทำต่อ'],'ค้าง '+itemsIn(c.id).filter(function(x){return x.st.open}).length+' จุด')}));floorsMx(null);
    if(planOn())planData().then(function(D){if(!D||!D.ts.length||!kp.isConnected)return;
      var E=window.QCPlanCalc.earned(D,MODX.planMode());n.plan.textContent=E.plan.toFixed(1)+'%';n.act.textContent=E.act.toFixed(1)+'%';
      bar.textContent='ตามแผน '+E.plan.toFixed(1)+'% · ทำได้จริง '+E.act.toFixed(1)+'%'+(Math.abs(E.gap)>=0.05?' ('+(E.gap<0?'ช้ากว่า':'เร็วกว่า')+'แผน '+Math.abs(E.gap).toFixed(1)+'%)':'');floorsMx(D);
      var l=D.ts.filter(function(t){var r=D.S.R[t.id];return r&&!r.sum&&(+t.pct||0)<100&&MODX.heldBy(t)}).sort(function(a,b){return D.S.R[a.id].es<D.S.R[b.id].es?-1:1}).slice(0,6);
      if(l.length)stop(l.map(function(t){var h=MODX.heldBy(t);return U.line(h.ch&&h.ch.id?'#/c/'+encodeURIComponent(h.ch.id):'#/plan',t.name,['red',/^เท/.test(t.name)?'ยังห้ามเท':'ยังห้ามทำต่อ'],U.dot('ตามแผน '+fmtDate(D.S.R[t.id].es),h.why||h.label))}));
      p.add(U.set('แผนงาน',[U.item('#/plan','แผนงานและ S-Curve','แผนหลัก · หมุดหมาย · งานสัปดาห์นี้')]))}).catch(function(){});
  };

  /* Plan module: table + Gantt like Microsoft Project, task details, plan ↔ zone ↔ report automation, S-curve: in pwa-app-plan.js */
  /* context handed to the feature modules (pwa-app-*.js): helpers by reference, shared state through getters */
  var MODS=['QAfeat','QAchat','QAzones','QAnotify','QAplan','QAadmin','QAdocs','QAtoday','QAfield','QAui2set','QAui2reports'];
  var A={applyPrefs:applyPrefs,exportItems:exportProjectItems,addSub:addSub,addRoom:addRoom,el:el,today:today,flash:flash,fmtDate:fmtDate,can:can,ic:ic,reloadAll:reloadAll,planOn:planOn,myId:myId,lsSJ:lsSJ,lsJ:lsJ,chById:chById,chByZoneName:chByZoneName,statusOf:statusOf,scroller:scroller,render:render,openDoc:openDoc,newReportFor:newReportFor,itemsIn:itemsIn,header:header,blankRow:blankRow,VIEWS:VIEWS,BUILTIN:BUILTIN,fmtDay:fmtDay,fmtTime:fmtTime,go:go,group:group,reloadChannels:reloadChannels,row:row,saveCh:saveCh,startKey:startKey,syncZones:syncZones,txt:txt,uid:uid,colorOf:colorOf,docTitle:docTitle,feedKey:feedKey,findItem:findItem,ini:ini,isMine:isMine,itemTitle:itemTitle,locRest:locRest,newReport:newReport,refresh:refresh,roleLine:roleLine,tasks:tasks,zoneOf:zoneOf,heldZones:heldZones,reportForRequest:reportForRequest,switchTo:function(id){W.switchProject(id)},renderSide:function(){renderSide()},chatOn:chatOn,syncLine:syncLine,unreadOf:unreadOf,libOpen:function(){go('#/reports')},wide:wide,drawsetCount:drawsetCount,drawsetView:drawsetView,drawsetFiles:drawsetFiles};
  Object.defineProperties(A,{ui2:{get:function(){return UI2}},railEl:{get:function(){return railEl}},sideEl:{get:function(){return sideEl}},navEl:{get:function(){return navEl}},W:{get:function(){return W}},M:{get:function(){return M}},mainEl:{get:function(){return mainEl}},asideEl:{get:function(){return asideEl}},ONLINE:{get:function(){return ONLINE}},route:{get:function(){return route}},root:{get:function(){return root}},sticky:{get:function(){return sticky}},liveFeed:{get:function(){return liveFeed},set:function(v){liveFeed=v}}});
  if(MODS.some(function(m){return !window[m]})){try{console.error('app modules missing: '+MODS.filter(function(m){return !window[m]}).join(', '))}catch(e){}return}
  /* feature modules (pwa-app-*.js): each gets A and returns its functions. Calls between modules go through
     forwarders, so the order the modules start in does not matter. */
  var MODX={};function fw(n){return function(){return MODX[n].apply(this,arguments)}}
["ackBars", "actualPct", "assignSheet_", "avatar", "calConf", "canPost", "chatRooms", "composer", "dAdd", "detOf", "heldBy", "loadDoc", "msgView", "myHelpRole", "photoImg", "planAuto", "planAutoSoon", "planData", "planMode", "planTasksMine", "refName", "refPct", "repStats", "saveRows", "shareSheet", "sheet", "shrink", "sidOf", "taskCard", "taskInfo", "tplPending", "timelineOf", "zoneBoard", "zonePanel", "landing", "menuOn", "sampleBar", "sampleButton", "floorStore", "sortBanner", "floorKeyOf", "floorKeyOfCh", "floorLabelOf", "floorPick", "floorBar", "floorMatch", "isSample", "markReal", "featConf", "featOn", "docOn", "featKnown", "featLoad", "featReady", "featNew", "docLine", "seeDoc", "openCube", "featPage", "helpText", "myScoreBadge", "docTypes"].forEach(function(n){if(typeof A[n]!=='function')A[n]=fw(n)});
  MODS.forEach(function(m){var x=window[m](A);Object.keys(x).forEach(function(k){MODX[k]=x[k]})});
  UI2=window.QAui2(A);
  var avatar=MODX.avatar,chatRooms=MODX.chatRooms,composer=MODX.composer,photoImg=MODX.photoImg,planAuto=MODX.planAuto,planAutoSoon=MODX.planAutoSoon,planData=MODX.planData,progressCard=MODX.progressCard,sheet=MODX.sheet,taskInfo=MODX.taskInfo,tplPending=MODX.tplPending;
  /* ---------- welcome / first run (M33) ---------- */
  VIEWS.welcome=function(){
    mainEl.appendChild(header('เริ่มใช้งาน','',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);mainEl.appendChild(sc);
    var steps=[['ติดตั้งแอปลงเครื่อง','เปิดเร็วขึ้น ใช้ได้แม้ไม่มีสัญญาณ · Android: เมนู ⋮ › ติดตั้งแอป · iPhone: แชร์ › เพิ่มไปยังหน้าจอโฮม'],
      ['อนุญาตกล้อง','ใช้ถ่ายรูปก่อน/หลังแก้ · กดอนุญาตเมื่อเบราว์เซอร์ถาม'],
      [ONLINE?'อนุญาตการแจ้งเตือน':'สำรองข้อมูลเป็นไฟล์',ONLINE?'รู้ทันทีเมื่อมีงานแก้ ใบขอตรวจ หรือข้อความถึงคุณ':'ข้อมูลอยู่ในเครื่องนี้ · สำรองเป็น ZIP อย่างน้อยสัปดาห์ละครั้ง'],
      ['ใช้แบบนี้','เลือกชั้นหรือโซนที่จะตรวจ · กด “+ ตรวจงาน” เพื่อเริ่มตรวจ · แตะจุดที่ต้องแก้เพื่อคุยกับทีมและดูว่าแก้แล้วหรือยัง · “งานของฉัน” คือสิ่งที่คุณต้องทำต่อ']];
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
    return r==='inspector'?['ins_view','ins_create','ins_edit_own','ins_recheck','ins_assign','ins_critical','ch_post','req_answer','req_create']:r==='pm'?['*']:r==='foreman'?['ins_view','ins_create','ins_recheck','ins_assign','ch_post','req_answer','req_create','pl_progress']:r==='headman'?['ins_view','ins_fix','ch_post','req_create','pl_progress']:['ins_view'];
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
    window.addEventListener('resize',function(){var w=wide();if(w!==rWide){rWide=w;refresh()}});rWide=wide();
    window.__qcApp={planTasks:function(){return planData().then(function(D){return D.ts.filter(function(t){var x=D.S.R[t.id];return x&&!x.sum}).map(function(t){var o=taskInfo(t),x=D.S.R[t.id];o.es=x.es;o.ef=x.ef;o.pct=+t.pct||0;return o})})},
      sig:function(){rebuild();return modelSig()},drawsetKeyOf:drawsetKeyOf,isSample:function(p){return MODX.isSample(p)},calConf:function(c){return MODX.calConf(c)},feat:function(k,name){return MODX.featOn(k,name)},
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
