// Run: python3 -m http.server 8911 (repo root) & npm i playwright; node tests/online-mode.e2e.js
// Online mode end-to-end with an in-browser fake of the Supabase API (window.__qcOnlineApi).
// Exercises the real form + pwa-shell-online.js: create, photo upload, sync, other people's
// rechecks surviving owner edits, recheck conflict, offline queue, shared documents, reload.
const { chromium } = require('playwright');
const fs = require('fs');

const FAKE = `
(function(){
  var ME='11111111-2222-3333-4444-555555555555', OTHER='99999999-8888-7777-6666-555555555555', HM='77777777-6666-5555-4444-333333333333';
  var S0=null;try{S0=JSON.parse(sessionStorage.getItem('fakeS')||'null')}catch(e){}
  var S=S0||{insp:{},items:{},folders:{},blobs:{},events:[],calls:[]};S.rt=[];
  function save(){var x=Object.assign({},S);delete x.rt;var b={};Object.keys(S.blobs).forEach(function(k){b[k]=true});x.blobs=b;sessionStorage.setItem('fakeS',JSON.stringify(x))}
  setInterval(save,100);
  function now(){return new Date(Date.now()+(S.skew=(S.skew||0)+1)).toISOString()}
  function c(o){return JSON.parse(JSON.stringify(o))}
  function today(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'})}
  function status(it,keepFixed){
    if(it.res!=='fix'&&it.res!=='bad')return null;
    if(it.status==='carried')return 'carried';
    if(keepFixed&&it.status==='fixed')return 'fixed';
    return it.rres==='ok'?'approved':it.rres==='bad'?'rejected':it.assignee_id?'assigned':'open';
  }
  function log(n,a){S.calls.push(n)}
  window.__fake={S:S,ME:ME,OTHER:OTHER,HM:HM,
    addRequest:function(r){S.reqs=S.reqs||{};S.reqs[r.id]=Object.assign({status:'requested',result_note:'',result_photos:[],hold:true,loc:'',cat:'',next_step:'',note:'',inspection_id:null,created_at:now()},r)},
    fixedBy:function(sid,note){var it=S.items[sid];it.status='fixed';it.rres='';it.fixed_note=note||''},
    fire:function(){S.rt.forEach(function(cb){cb({})})},
    otherRecheck:function(sid,res,note){var it=S.items[sid];it.rres=res;it.rnote=note;it.rdate=today();it.rchk_at=now();it.status=status(it)},
    addShared:function(id,docno,asg){S.insp[id]={id:id,project_id:'p1',owner_id:OTHER,docno:docno,insp_date:null,site:'',work:'งานของ PM',weather:'',meta:{project:'Tower A',docno:docno,work:'งานของ PM'},sign:{},summary:'',remarks:'',rev:0,created_at:now(),updated_at:now(),deleted_at:null,folder_id:null,extra:{v:2}};
      S.items[id+'.x1']={id:id+'.x1',inspection_id:id,project_id:'p1',ord:0,loc:'คาน B1',chk:'ระดับ',res:'fix',note:'',cat:'',ref:'',before:[],after:[],rres:'',rdate:'',rnote:'',rchk_at:null,assignee_id:asg||null,due_date:null,fixed_note:'',status:asg?'assigned':'open'}}
  };
  window.__qcOnlineApi={
    session:function(){return Promise.resolve({user:{id:ME,email:'foreman@example.com',user_metadata:{full_name:'Foreman Test'}}})},
    signIn:function(){return Promise.resolve()},signOut:function(){return Promise.resolve()},
    myProjects:function(){return Promise.resolve([{id:'p1',name:'Tower A',site:'Bangna',categories:[],role:'foreman',zones:S.zones||[]}].concat((S.newProjects||[]).filter(function(p){return (S.members||{})[p.id]})))},
    myProfile:function(){return Promise.resolve({org_role:'staff'})},
    inspections:function(f){log('inspections');return Promise.resolve(Object.values(S.insp).filter(function(h){
      return (!f.id||h.id===f.id)&&(!f.project||h.project_id===f.project)&&(!f.owner||h.owner_id===f.owner)&&(!f.notOwner||h.owner_id!==f.notOwner)}).map(c))},
    items:function(ids){return Promise.resolve(Object.values(S.items).filter(function(i){return ids.indexOf(i.inspection_id)>=0}).map(c))},
    insertHeader:function(row){log('insertHeader');if(row.owner_id!==ME)return Promise.reject(new Error('rls'));var r=c(row);r.rev=0;r.updated_at=now();S.insp[r.id]=r;return Promise.resolve(null)},
    updateHeader:function(id,p){log('updateHeader');var h=S.insp[id];if(!h||h.owner_id!==ME)return Promise.resolve([]);Object.assign(h,c(p));h.rev++;h.updated_at=now();return Promise.resolve([{id:id}])},
    deleteHeader:function(id){var h=S.insp[id];if(h&&h.owner_id===ME){delete S.insp[id];Object.keys(S.items).forEach(function(k){if(S.items[k].inspection_id===id)delete S.items[k]})}return Promise.resolve(null)},
    insertItems:function(rows){log('insertItems');rows.forEach(function(r){var h=S.insp[r.inspection_id];if(!h||h.owner_id!==ME)throw new Error('rls');var it=c(r);it.project_id=h.project_id;it.rchk_at=(it.rres==='ok'||it.rres==='bad')?now():null;it.status=status(it);
      /* 007: carry the same defect into the follow-up */
      it.defect_id=it.defect_id||it.id;it.round=1;var src=it.carried_from&&S.items[it.carried_from];
      if(src&&src.status!=='carried'&&src.status!=='approved'){it.defect_id=src.defect_id||src.id;it.round=(src.round||1)+1;src.status='carried';src.carried_to=it.id}else it.carried_from=null;
      S.items[it.id]=it});return Promise.resolve(null)},
    assignItem:function(id,user,due){log('assignItem');var it=S.items[id];if(!it)return Promise.resolve('gone');if(S.noAssign)return Promise.reject(new Error('no permission to assign'));
      it.assignee_id=user;it.due_date=due||null;it.status=status(it);return Promise.resolve('ok')},
    updateItem:function(id,p){log('updateItem:'+Object.keys(p).join('+'));var it=S.items[id];if(!it||S.insp[it.inspection_id].owner_id!==ME)return Promise.resolve([]);
      if(it.status==='carried'){['rres','rnote','rdate','assignee_id','due_date'].forEach(function(k){delete p[k]})}
      var before=it.rres;Object.assign(it,c(p));if('rres' in p&&p.rres!==before&&(p.rres==='ok'||p.rres==='bad'))it.rchk_at=now();it.status=status(it,!('rres' in p));return Promise.resolve([{id:id}])},
    deleteItems:function(ids){ids.forEach(function(id){delete S.items[id]});return Promise.resolve(null)},
    recheck:function(id,res,note,after,seen){log('recheck');var it=S.items[id];if(!it)return Promise.resolve('gone');
      if(it.status==='carried')return Promise.resolve('carried');
      if(it.assignee_id===ME)return Promise.reject(Object.assign(new Error('the person who fixed an item cannot close it'),{code:'P0001'}));
      if((it.rchk_at||null)!==(seen||null)){S.events.push({kind:'recheck_conflict',item:id,res:res,note:note});return Promise.resolve('conflict')}
      it.rres=res;it.rnote=note||'';it.rdate=today();it.after=it.after.concat(after||[]);it.rchk_at=now();it.status=status(it);S.events.push({kind:'recheck',item:id,res:res});return Promise.resolve('ok')},
    reportFixed:function(id,after,note){log('reportFixed');var it=S.items[id];if(!it)return Promise.resolve('gone');
      if(it.assignee_id!==ME)return Promise.reject(Object.assign(new Error('item not assigned to you'),{code:'P0001'}));
      if(it.status==='fixed')return Promise.resolve('already_fixed');
      it.status='fixed';it.rres='';it.after=it.after.concat(after||[]);it.fixed_note=note||'';return Promise.resolve('ok')},
    folders:function(){return Promise.resolve(Object.values(S.folders).map(c))},
    upsertFolder:function(r){S.folders[r.id]=c(r);return Promise.resolve(null)},
    deleteFolder:function(id){delete S.folders[id];return Promise.resolve(null)},
    upload:function(path,blob){log('upload');S.blobs[path]=blob;return Promise.resolve({path:path})},
    download:function(path){return Promise.resolve(S.blobs[path]?(S.blobs[path] instanceof Blob?S.blobs[path]:new Blob([new Uint8Array([137,80,78,71])],{type:'image/png'})):null)},
    remove:function(path){delete S.blobs[path];return Promise.resolve(null)},
    profiles:function(ids){var pp=S.w&&S.w.people||[];return Promise.resolve(ids.map(function(id){var x=pp.filter(function(q){return q.id===id})[0];return {id:id,display_name:x?x.name:id===OTHER?'PM สมชาย':id===HM?'เฮดแมน สมศักดิ์':'Foreman Test',email:''}}))},
    profileByEmail:function(){return Promise.resolve(null)},members:function(){return Promise.resolve([{user_id:ME,role:'foreman'},{user_id:OTHER,role:'pm'},{user_id:HM,role:'headman'}])},
    addMember:function(p,u,role){S.members=S.members||{};S.members[p]=role;return Promise.resolve(null)},removeMember:function(){return Promise.resolve(null)},
    createProject:function(name,site){S.newProjects=S.newProjects||[];var p={id:'pn'+S.newProjects.length,name:name,site:site||'',categories:[],role:'pm',zones:[]};S.newProjects.push(p);return Promise.resolve({id:p.id})},
    /* 005: form documents / templates / zones; sessionStorage fk-no005=1 simulates a server without the migration */
    formDocs:function(p){if(sessionStorage.getItem('fk-no005')==='1')return Promise.reject({code:'PGRST205',message:"Could not find the table 'public.form_docs' in the schema cache"});log('formDocs');return Promise.resolve(Object.values(S.fdocs||{}).filter(function(r){return r.project_id===p}).map(c))},
    putFormDoc:function(r){if(sessionStorage.getItem('fk-no005')==='1')return Promise.reject({code:'PGRST205',message:'form_docs'});log('putFormDoc');S.fdocs=S.fdocs||{};var ex=S.fdocs[r.id];if(ex&&ex.owner_id!==ME)return Promise.resolve([]);var x=c(r);x.owner_id=ME;S.fdocs[r.id]=x;return Promise.resolve([{id:r.id}])},
    formTemplates:function(p){if(sessionStorage.getItem('fk-no005')==='1')return Promise.reject({code:'PGRST205',message:'form_templates'});return Promise.resolve(Object.values(S.ftpl||{}).filter(function(r){return r.project_id===p}).map(c))},
    putFormTemplate:function(r){log('putFormTemplate');S.ftpl=S.ftpl||{};var x=c(r);x.owner_id=x.owner_id||ME;S.ftpl[r.id]=x;return Promise.resolve([{id:r.id}])},
    setZones:function(p,z){if(sessionStorage.getItem('fk-no005')==='1')return Promise.reject({code:'PGRST202',message:'set_project_zones'});S.zones=z;return Promise.resolve(z)},
    requests:function(){return Promise.resolve(Object.values(S.reqs||{}).map(c))},
    reqTaskOk:function(){return new Promise(function(ok){setTimeout(function(){ok(sessionStorage.getItem('fk-no011')!=='1')},+(sessionStorage.getItem('fk-late011')||0))})},
    schema:function(){return Promise.resolve(+(sessionStorage.getItem('fk-schema')||0))},
    insertRequest:function(row){log('insertRequest');S.reqs=S.reqs||{};if(S.reqs[row.id])return Promise.reject(Object.assign(new Error('duplicate key'),{code:'23505'}));
      if(row.inspector_id===ME&&+(sessionStorage.getItem('fk-schema')||0)<32)return Promise.reject(Object.assign(new Error('choose someone else to inspect'),{code:'P0001'}));
      var r=c(row);r.status=row.inspector_id===ME?'accepted':'requested';r.result_note='';r.result_photos=[];r.created_at=now();S.reqs[r.id]=r;return Promise.resolve(null)},
    itemNote:function(id,kind,to,note){log('itemNote:'+kind);var i=S.items[id];if(!i)return Promise.resolve('gone');
      if(kind==='notified'&&to&&S.insp[i.inspection_id].owner_id!==ME){var x=S.insp[i.inspection_id].extra=S.insp[i.inspection_id].extra||{};x.ntf=x.ntf||{};x.ntf[id.slice(i.inspection_id.length+1)]={at:now(),by:ME,ct:i.contractor_id||'',n:to}}
      S.events=S.events||[];var rq=S.events.filter(function(e){return e.item===id&&/^extend_/.test(e.kind)}).pop();
      if(kind==='extend_req'&&rq&&rq.kind==='extend_req')return Promise.resolve('waiting');
      if(kind==='extend_ok'||kind==='extend_no'){if(!rq||rq.kind!=='extend_req')return Promise.resolve('none');to=kind==='extend_ok'&&to||rq.to;if(kind==='extend_ok')i.due_date=to}
      S.events.push({item:id,kind:kind,to:to,note:note,by:ME});return Promise.resolve('ok')},
    recheckSign:function(id,k,v){log('recheckSign');var d=S.insp[S.items[id].inspection_id];d.sign=d.sign||{};d.sign.rx=d.sign.rx||{};d.sign.rx[k]=v;return Promise.resolve('ok')},
    requestTold:function(id){log('requestTold');S.reqs[id].contractor_told_at=now();return Promise.resolve('ok')},
    answerRequest:function(id,action,note,photos,at){log('answerRequest:'+action);var r=(S.reqs||{})[id];if(!r)return Promise.resolve('gone');
      if(r.status!=='requested'&&r.status!=='accepted')return Promise.resolve('closed');
      if(action==='accept')r.status='accepted';else if(action==='pass'||action==='fail'){r.status=action==='pass'?'passed':'failed';r.result_note=note||'';r.result_by=ME;r.result_at=now()}
      else if(action==='cancel')r.status='cancelled';else if(action==='reschedule'){r.scheduled_at=at;if(note)r.note=note;r.status=r.inspector_id===r.requested_by?'accepted':'requested';r.contractor_told_at=null}
      return Promise.resolve('ok')},
    lineStatus:function(){return Promise.resolve({linked:!!S.linked,oa:'@qcapp'})},lineLinkStart:function(){return Promise.resolve({code:'123456',oa:'@qcapp',linked:false})},lineUnlink:function(){S.linked=false;return Promise.resolve(null)},
    subscribe:function(p,cb){S.rt.push(cb);return function(){}},
    /* 006 workspace; sessionStorage fk-no006=1 simulates a server without it */
    ws:sessionStorage.getItem('fk-no006')==='1'?undefined:(function(){
      function W(){S.w=S.w||{chs:{},msgs:[],roles:null,reads:{},plan:{},bl:[],cm:{},audit:[],code:'SCC-4K7',joined:true,co:{name:'บริษัท ทดสอบ',plan:'team',standards:['รายการประกอบแบบของโครงการ','มยผ.','วสท.']},my:{p1:['qc']},access:{}};
        if(!S.w.roles)S.w.roles=[{id:'owner',name:'เจ้าของ',color:'#B42318',position:100,base:'pm',perms:['*'],builtin:true},{id:'pm',name:'ผู้จัดการโครงการ',color:'#4A2F86',position:80,base:'pm',perms:['*'],builtin:true},
          {id:'qc',name:'QC',color:'#1F5FA8',position:60,base:'foreman',perms:['ins_view','ins_create','ins_recheck','ins_assign','ins_fix','ch_post','req_answer','req_create','pl_progress'],builtin:true},
          {id:'headman',name:'หัวหน้าช่าง',color:'#B26B00',position:40,base:'headman',perms:['ins_view','ins_fix','ch_post','req_create','pl_progress'],builtin:true},{id:'everyone',name:'ทุกคน',color:'#5B6B7F',position:0,base:'viewer',perms:['ins_view'],builtin:true}];
        return S.w}
      function perms(p){var w=W(),ids=w.my[p]||[],o=[];ids.forEach(function(id){var r=w.roles.filter(function(x){return x.id===id})[0];if(r)o=o.concat(r.perms)});return o}
      return {
        company:function(){var w=W();return Promise.resolve(Object.assign({id:1,members:3,seats:10,joined:w.joined,is_admin:false},w.co))},
        companyCode:function(){return Promise.resolve(null)},rotateCode:function(){return Promise.reject(new Error('not admin'))},
        join:function(code){var w=W();if(code===w.code){w.joined=true;return Promise.resolve(true)}return Promise.resolve(false)},
        updateCompany:function(){return Promise.reject(new Error('not admin'))},
        people:function(){return Promise.resolve([{id:ME,name:'Foreman Test',email:'foreman@example.com',org_role:'staff',joined:true},{id:OTHER,name:'PM สมชาย',email:'pm@example.com',org_role:'staff',joined:true},{id:HM,name:'เฮดแมน สมศักดิ์',email:'hm@example.com',org_role:'staff',joined:true}])},
        firms:function(p){var w=W();return Promise.resolve({firms:(w.firms||[]).slice(),member:Object.assign({},w.fmem||{})})},
        setFirm:function(p,u,n){var w=W();w.firms=w.firms||[];w.fmem=w.fmem||{};n=(n||'').trim();if(!n){delete w.fmem[u];return Promise.resolve(null)}
          var f=w.firms.filter(function(x){return x.name===n})[0];if(!f){f={id:'ct_'+w.firms.length,name:n};w.firms.push(f)}w.fmem[u]=f.id;return Promise.resolve(f.id)},
        saveFirm:function(p,f){log('saveFirm');var w=W(),x=c(f);w.firms=w.firms||[];if(perms(p).indexOf('ins_assign')<0&&perms(p).indexOf('*')<0)return Promise.reject(new Error('not allowed'));
          if(x.id)w.firms=w.firms.map(function(y){return y.id===x.id?Object.assign(y,x):y});else{x.id='ct_n'+w.firms.length;w.firms.push(x)}return Promise.resolve(x.id)},
        projectPeople:function(p){var w=W();if(w.people)return Promise.resolve(c(w.people));return Promise.resolve([{id:ME,name:'Foreman Test',email:'foreman@example.com',base:'foreman',roles:w.my[p]||[]},{id:OTHER,name:'PM สมชาย',email:'pm@example.com',base:'pm',roles:['pm']},{id:HM,name:'เฮดแมน สมศักดิ์',email:'hm@example.com',base:'headman',roles:['headman']}])},
        perms:function(p){var w=W();return Promise.resolve({perms:perms(p),roles:w.my[p]||[],top:60})},
        roles:function(){return Promise.resolve(c(W().roles))},
        saveRole:function(r){var w=W();if(perms('p1').indexOf('*')<0)return Promise.reject(new Error('ไม่มีสิทธิ์จัดการยศ'));r=c(r);r.id=r.id||('rl_'+Math.random().toString(36).slice(2,8));w.roles=w.roles.filter(function(x){return x.id!==r.id}).concat([r]);return Promise.resolve([r])},
        deleteRole:function(){return Promise.reject(new Error('no'))},
        setMemberRoles:function(p,u,ids){var w=W();if(perms(p).indexOf('mem_manage')<0&&perms(p).indexOf('*')<0)return Promise.reject(new Error('ไม่มีสิทธิ์ให้ยศ'));w.my[p]=ids;return Promise.resolve(null)},
        audit:function(){return Promise.resolve(c(W().audit))},
        ensureChannels:function(p){var w=W();(S.zones||[]).forEach(function(z,i){var id='ch_'+z;if(!w.chs[id])w.chs[id]={id:id,project_id:p,name:z,category:'โซนงาน',kind:'zone',hold:null,standard_ref:'',position:i}});
          if(!w.chs.ch_ann)w.chs.ch_ann={id:'ch_ann',project_id:p,name:'ประกาศ',category:'ทั่วไป',kind:'announce',position:-1};
          if(!w.chs.ch_room)w.chs.ch_room={id:'ch_room',project_id:p,name:'ห้องรวม',category:'แชท',kind:'topic',position:100};return Promise.resolve(null)},
        channels:function(p){return Promise.resolve(Object.values(W().chs).filter(function(x){return x.project_id===p&&!x.archived_at}).map(c))},
        saveChannel:function(r){var w=W();var p=perms(r.project_id||'p1');if(p.indexOf('ch_manage')<0&&p.indexOf('*')<0)return Promise.reject(new Error('ไม่มีสิทธิ์จัดการช่อง'));r=c(r);r.id=r.id||('ch_'+r.name);w.chs[r.id]=Object.assign(w.chs[r.id]||{},r);return Promise.resolve([c(w.chs[r.id])])},
        access:function(ch){return Promise.resolve(c(W().access[ch]||[]))},setAccess:function(rows){var w=W();rows.forEach(function(r){w.access[r.channel_id]=(w.access[r.channel_id]||[]).filter(function(x){return x.role_id!==r.role_id}).concat([c(r)])});return Promise.resolve(null)},
        unread:function(p){var w=W(),n={};w.msgs.forEach(function(m){if(m.author!==ME&&!m.item_id&&(!w.reads[m.channel_id]||m.created_at>w.reads[m.channel_id]))n[m.channel_id]=(n[m.channel_id]||0)+1});return Promise.resolve(Object.keys(n).map(function(k){return {channel_id:k,n:n[k]}}))},
        markRead:function(ch){W().reads[ch]=now();return Promise.resolve(null)},
        messages:function(f){return Promise.resolve(W().msgs.filter(function(m){return f.item?m.item_id===f.item:f.project?!!m.item_id:(m.channel_id===f.channel&&(f.all||!m.item_id))}).map(c))},
        search:function(p,t){return Promise.resolve(W().msgs.filter(function(m){return (m.body||'').indexOf(t)>=0}).map(c))},
        post:function(row){log('post');if(window.__fakeHang){window.__fakeHang--;return new Promise(function(){})}var w=W();var ch=w.chs[row.channel_id];var p=perms('p1');
          if(ch&&ch.kind==='announce'&&p.indexOf('ch_manage')<0&&p.indexOf('*')<0)return Promise.reject(Object.assign(new Error('ช่องประกาศโพสต์ได้เฉพาะผู้จัดการช่อง'),{code:'42501'}));
          if(w.msgs.some(function(m){return m.client_id===row.client_id}))return Promise.resolve([]);
          var m=c(row);m.id=w.msgs.length+1;m.author=ME;m.created_at=now();w.msgs.push(m);return Promise.resolve([m])},
        editMessage:function(){return Promise.resolve(null)},
        replies:function(ch){return Promise.resolve(W().msgs.filter(function(m){return m.channel_id===ch&&m.item_id}).map(function(m){return {item_id:m.item_id}}))},
        itemEvents:function(ids){return Promise.resolve(S.events.filter(function(e){return ids.indexOf(e.item)>=0}).map(function(e){return {item_id:e.item,kind:e.kind,actor:e.by||ME,to_value:e.to||'',note:e.note||'',from_value:e.from||'',detail:{res:e.res},created_at:e.at||(e.at=now())}}))},
        /* 008 project calendar, only for tests that set S.cals ({p1:{feat:{…}}}); without it the app falls back to the pcal_ plan row */
        projectCalendar:function(p){return S.cals?Promise.resolve(c(S.cals[p]||null)):Promise.reject({code:'PGRST202',message:'function project_calendar not found'})},
        setProjectCalendar:function(p,x){if(!S.cals)return Promise.reject({code:'PGRST202',message:'function set_project_calendar not found'});
          if(perms(p).indexOf('pl_edit')<0&&perms(p).indexOf('*')<0)return Promise.reject(new Error('no permission to edit the plan'));log('setProjectCalendar');S.cals[p]=c(x);return Promise.resolve(null)},
        progress:function(p){return Promise.resolve((W().progress||[]).slice())},
        createInvite:function(p,role,firm,days){var w=W();w.invites=w.invites||[];var t=Array(65).join('c').slice(0,60)+('000'+w.invites.length).slice(-4);w.invites.push({t:t,role:role,firm:firm});return Promise.resolve(t)},
        inviteInfo:function(t){return Promise.resolve({project:'โครงการทดสอบ',company:'บริษัท ทดสอบ',role:'headman',firm:null,invited_by:'PM สมชาย',valid:true})},
        acceptInvite:function(t){return Promise.resolve('p1')},
        askSign:function(row){var w=W();w.signReqs=w.signReqs||[];var t='d'.repeat(60)+('000'+w.signReqs.length).slice(-4);w.signReqs.push(Object.assign({token:t},row));return Promise.resolve(t)},
        signedReqs:function(){var w=W();return Promise.resolve((w.signedBack||[]).filter(function(r){return !r.applied}).map(c))},
        markApplied:function(t){var w=W();(w.signedBack||[]).forEach(function(r){if(r.token===t)r.applied=true});return Promise.resolve([])},
        acks:function(ids){var w=W();return Promise.resolve((w.acks||[]).filter(function(a){return ids.indexOf(a.message_id)>=0}).map(c))},
        ack:function(mid){var w=W();w.acks=w.acks||[];w.acks.push({message_id:mid,user_id:ME});return Promise.resolve([])},
        announceStatus:function(mid){var w=W();return Promise.resolve([{user_id:ME,name:'ฉัน',read_at:new Date().toISOString(),ack_at:(w.acks||[]).some(function(a){return a.message_id===mid&&a.user_id===ME})?new Date().toISOString():null},{user_id:OTHER,name:'PM สมชาย',read_at:null,ack_at:null}])},
        plan:function(p){return Promise.resolve(Object.values(W().plan).filter(function(t){return t.project_id===p}).map(c))},
        savePlanTask:function(r){var w=W();r=c(r);r.id=r.id||('pt_'+Math.random().toString(36).slice(2,8));w.plan[r.id]=Object.assign(w.plan[r.id]||{pct:0,preds:[],weight:0,position:0},r);return Promise.resolve([c(w.plan[r.id])])},
        deletePlanTask:function(id){delete W().plan[id];return Promise.resolve(null)},
        baselines:function(){return Promise.resolve(c(W().bl))},
        approveBaseline:function(p){var w=W();if(perms(p).indexOf('pl_baseline')<0&&perms(p).indexOf('*')<0)return Promise.reject(new Error('ไม่มีสิทธิ์อนุมัติแผนฐาน'));
          w.bl.unshift({id:w.bl.length+1,approved_by:ME,approved_at:now(),snapshot:Object.values(w.plan).map(c)});return Promise.resolve(w.bl[0].id)},
        commitments:function(ids){var w=W();return Promise.resolve(Object.values(w.cm).filter(function(x){return ids.indexOf(x.task_id)>=0}).map(c))},
        assign:function(row){var w=W();w.cm[row.task_id+'|'+row.week]=Object.assign({state:'assigned',blocker:'',note:''},c(row));return Promise.resolve(null)},
        answer:function(t,wk,st,why,pct){var w=W(),x=w.cm[t+'|'+wk];if(!x)return Promise.resolve('gone');var task=w.plan[t];
          if(task&&task.hold_channel_id&&(st==='promised'||st==='done')&&Object.values(S.items).some(function(i){return (i.loc||'').indexOf((w.chs[task.hold_channel_id]||{}).name+' · ')===0&&(i.status==='open'||i.status==='assigned'||i.status==='fixed'||i.status==='rejected')}))return Promise.resolve('held');
          x.state=st;x.blocker=st==='blocked'?why:'';if(pct!=null&&task)task.pct=pct;return Promise.resolve('ok')},
        setProject:function(){return Promise.resolve(null)},
        share:function(path,blob,days,row){var w=W();S.blobs['share/'+path]=blob;w.shares=w.shares||[];w.shares.push(Object.assign({id:w.shares.length+1,created_at:now(),revoked_at:null},c(row)));return Promise.resolve('https://example.test/s/'+encodeURIComponent(path)+'?d='+days)},
        myShares:function(d){return Promise.resolve((W().shares||[]).filter(function(x){return x.doc_id===d&&!x.revoked_at}).map(c).reverse())},
        revokeShare:function(r){if(window.__fakeRevokeFail)return Promise.reject(new Error('Failed to fetch'));(W().shares||[]).forEach(function(x){if(x.id===r.id){x.revoked_at=now();delete S.blobs['share/'+x.path]}});return Promise.resolve(true)},
        subscribe:function(p,cb){S.rt.push(cb);(window.__wsSubP=window.__wsSubP||[]).push(p);return function(){}}
      };
    })()
    /* Part B construction documents (019–023): in-memory tables and state functions with the main server rules
       (numbering per series, start status forced, transitions, comments required, nobody approves their own work).
       S.pbPerms = the permissions the server applies to me (default all) */
    ,pb:(function(){
      function B(){S.pb=S.pb||{t:{},ev:[],cnt:{},evn:0};return S.pb}
      function has(x){var p=S.pbPerms||['*'];return p.indexOf('*')>=0||p.indexOf(x)>=0}
      function E(m,code){return Promise.reject(Object.assign(new Error(m),{code:code||'P0001'}))}
      function T(t){var b=B();return b.t[t]=b.t[t]||{}}
      function no(s){var b=B();b.cnt[s]=(b.cnt[s]||0)+1;return s+'-'+('000'+b.cnt[s]).slice(-4)}
      function ev(type,id,rev,a,f,to,note,files,data){var b=B();b.ev.push({id:++b.evn,project_id:'p1',doc_type:type,doc_id:id,rev:rev||0,action:a,from_status:f||null,to_status:to||null,note:note||'',files:files||[],data:data||{},actor:ME,at:now()})}
      function rid(px){return px+Math.random().toString(36).slice(2,12)}
      function blank(s){return !String(s||'').trim()}
      var NOPERM='not allowed';
      var INS={
        submittals:function(r){if(!has('sm_submit'))return NOPERM;r.status=r.status==='submitted'?'submitted':'draft';r.rev=0;r.decided_by=null;r.decided_at=null;r.decision_note='';r.submitted_by=ME;r.submitted_at=r.status==='submitted'?now():null;r.doc_no=no('SUB');r.attachments=r.attachments||[];ev('submittal',r.id,0,'created',null,r.status,r.note,r.attachments)},
        rfis:function(r){if(!has('rfi_ask'))return NOPERM;r.status=r.assignee_id?'assigned':'open';r.answer='';r.answer_files=[];r.cost_impact=false;r.time_impact=false;r.asked_by=ME;r.doc_no=no('RFI');r.attachments=r.attachments||[];ev('rfi',r.id,0,'created',null,r.status,'',r.attachments)},
        variations:function(r){if(!has('vo_request'))return NOPERM;r.status='requested';r.amount=null;r.days=null;r.requested_by=ME;r.doc_no=no('VO');r.attachments=r.attachments||[];r.task_ids=r.task_ids||[];ev('vo',r.id,0,'created',null,r.status,r.description,r.attachments)},
        daily_logs:function(r){if(!has('dr_edit'))return NOPERM;if(Object.values(T('daily_logs')).some(function(x){return x.day===r.day}))return 'duplicate key value violates unique constraint';
          var m=r.manpower||[];if(m.some(function(x){return !/^[0-9]{1,5}$/.test(String(x.count==null?'0':x.count))}))return 'manpower rows need a whole-number count';
          r.manpower=m;r.manpower_total=m.reduce(function(a,x){return a+(+x.count||0)},0);r.status='draft';r.created_by=ME;r.photos=r.photos||[];r.equipment=r.equipment||[];r.rain_hours=r.rain_hours||0},
        pour_permits:function(r){if(!has('cc_pour'))return NOPERM;r.status='requested';r.requested_by=ME;r.doc_no=no('POUR');r.attachments=r.attachments||[];r.fc_unit=r.fc_unit||'ksc';ev('pour',r.id,0,'created',null,'requested',r.note,r.attachments)},
        safety_incidents:function(r){if(!has('sf_report'))return NOPERM;r.status='open';r.reported_by=ME;r.doc_no=no('INC');r.photos=r.photos||[];r.persons=r.persons||[];r.lost_days=r.lost_days||0;r.corrective_action=r.corrective_action||'';ev('incident',r.id,0,'created',null,'open',r.description,r.photos)},
        work_permits:function(r){if(!has('sf_report'))return NOPERM;var a=new Date(r.valid_from),z=new Date(r.valid_to);if(!(z>a)||z-a>7*864e5)return 'new row violates check constraint "work_permits_check"';
          r.status='requested';r.requested_by=ME;r.doc_no=no('PTW');r.attachments=r.attachments||[];r.workers=r.workers||[];r.checklist=r.checklist||{};ev('permit',r.id,0,'created',null,'requested',r.description,r.attachments)},
        transmittals:function(r){if(!has('tr_send'))return NOPERM;r.status='draft';r.doc_no='';r.created_by=ME;r.items=r.items||[];r.attachments=r.attachments||[];r.ack_name='';r.void_note=''},
        meetings:function(r){if(!has('mt_manage'))return NOPERM;var ms=Object.values(T('meetings')).filter(function(x){return x.series===r.series});r.series=r.series||'site';
          r.meeting_no=ms.reduce(function(a,x){return Math.max(a,x.meeting_no)},0)+1;r.status='draft';r.created_by=ME;r.attendees=r.attendees||[];
          var prev=ms.sort(function(a,b){return b.meeting_no-a.meeting_no})[0];
          if(prev){var k=0;Object.values(T('meeting_items')).filter(function(i){return i.meeting_id===prev.id&&i.kind==='action'&&i.status==='open'}).forEach(function(i){i.status='carried';var n=c(i);n.id=rid('mi_');n.meeting_id=r.id;n.ord=-1000+(++k);n.status='open';n.origin_id=i.origin_id||i.id;n.carried_from=i.id;T('meeting_items')[n.id]=n})}},
        meeting_items:function(r){var m=T('meetings')[r.meeting_id];if(!m||m.status!=='draft'||!has('mt_manage'))return NOPERM;if(blank(r.body))return 'body required';r.kind=r.kind||'action';r.status=r.kind==='action'?'open':null;r.origin_id=null;r.carried_from=null;r.done_note=''},
        delay_events:function(r){if(!has('dl_record'))return NOPERM;if(['rain','material','design_change','owner_instruction','other'].indexOf(r.cause)<0)return 'check constraint cause';r.status='recorded';r.granted_days=null;r.recorded_by=ME;r.doc_no=no('DLY');r.attachments=r.attachments||[];r.task_ids=r.task_ids||[];r.days=r.days||0;ev('delay',r.id,0,'created',null,'recorded',r.description,r.attachments)},
        warranty_defects:function(r){if(!has('wt_manage'))return NOPERM;r.status='new';r.doc_no=no('WTY');r.photos=r.photos||[];r.photo_data=[];r.response_note=''},
        /* 027 material library: ins_create or sm_submit adds; status starts pending unless sm_review */
        material_docs:function(r){if(!has('ins_create')&&!has('sm_submit'))return NOPERM;r.created_by=ME;r.status=r.status&&r.status!=='pending'&&has('sm_review')?r.status:'pending';r.files=r.files||[];r.deleted_at=null},
        warranty_links:function(r){if(!has('wt_manage'))return NOPERM;r.token=Array(65).join('a').slice(0,56)+('0000000'+Object.keys(T('warranty_links')).length).slice(-8);r.expires_at=new Date(Date.now()+365*864e5).toISOString();r.revoked_at=null;r.created_by=ME}
      };
      function mine(r){return r.submitted_by===ME||r.asked_by===ME||r.requested_by===ME||r.reported_by===ME||r.recorded_by===ME||r.created_by===ME}
      var UPD={
        submittals:function(r){return r.submitted_by===ME&&r.status==='draft'},rfis:function(r){return r.asked_by===ME&&(r.status==='open'||r.status==='assigned')},
        variations:function(r){return r.requested_by===ME&&r.status==='requested'},daily_logs:function(r){return r.status==='draft'&&has('dr_edit')},
        pour_permits:function(r){return r.requested_by===ME&&r.status==='requested'},safety_incidents:function(r){return (r.reported_by===ME&&r.status==='open')||(r.status!=='closed'&&has('sf_manage'))},
        work_permits:function(r){return r.requested_by===ME&&r.status==='requested'},transmittals:function(r){return r.status==='draft'&&has('tr_send')},
        meetings:function(r){return r.status==='draft'&&has('mt_manage')},meeting_items:function(r){var m=T('meetings')[r.meeting_id];return m&&m.status==='draft'&&has('mt_manage')&&r.status!=='carried'},
        delay_events:function(r){return r.status==='recorded'&&has('dl_record')},concrete_samples:function(){return has('cc_test')},
        pay_claims:function(r){return r.status==='draft'&&has('pay_claim')},pay_claim_lines:function(r){var cl=T('pay_claims')[r.claim_id];return cl&&cl.status==='draft'&&has('pay_claim')},
        warranty_links:function(){return has('wt_manage')},material_docs:function(r){return r.created_by===ME||has('sm_review')}
      };
      function match(r,m){return Object.keys(m||{}).every(function(k){return r[k]===m[k]})}
      function recalc(id){var cl=T('pay_claims')[id];cl.gross=Object.values(T('pay_claim_lines')).filter(function(l){return l.claim_id===id}).reduce(function(a,l){return a+l.amount},0)}
      function sample(s,old){var p=T('pour_permits')[s.permit_id],fc=+p.fc;if(s.target==null)s.target=s.age_days>=28?fc:s.age_days>=7?Math.round(fc*0.65*10)/10:null;
        if(s.strengths&&s.strengths.length){if(s.strengths.some(function(x){return x==null||x<0}))return 'strengths must be numbers';var sum=s.strengths.reduce(function(a,x){return a+(+x)},0);
          s.avg_strength=Math.round(sum/s.strengths.length*10)/10;s.min_strength=Math.min.apply(null,s.strengths);s.pass=s.target==null?null:s.avg_strength>=s.target;s.tested_on=s.tested_on||today();s.tested_by=ME;
          if(!old||JSON.stringify(old.strengths)!==JSON.stringify(s.strengths)){ev('pour',s.permit_id,0,'test',null,null,'',[],{sample:s.id,age:s.age_days,avg:s.avg_strength,pass:s.pass});if(s.pass===false)(S.notes=S.notes||[]).push('concrete_fail')}}}
      function row(t,id){var r=T(t)[id];return r}
      function done(t,r){return Promise.resolve(r.status)}
      var F={
        submittal_act:function(a){var s=row('submittals',a.p_id);if(!s)return E('submittal not found');var rv=has('sm_review'),mn=s.submitted_by===ME,was=s.status,x=a.p_action,note=a.p_note||'';
          if(x==='submit'){if(!mn)return E(NOPERM,'42501');if(s.status!=='draft')return E('only a draft can be submitted');s.status='submitted';s.submitted_at=now();if(a.p_files)s.attachments=a.p_files}
          else if(x==='assign'){if(!rv)return E(NOPERM,'42501');if(['draft','submitted'].indexOf(s.status)<0)return E('already decided');s.reviewer_id=a.p_reviewer}
          else if(['approve','approve_noted','revise','reject'].indexOf(x)>=0){if(!rv)return E('only a reviewer (sm_review) may decide','42501');if(mn)return E('cannot review your own submittal','42501');if(s.status!=='submitted')return E('not waiting for a decision');
            if(x!=='approve'&&blank(note))return E('a comment is required');s.status={approve:'approved',approve_noted:'approved_as_noted',revise:'revise_resubmit',reject:'rejected'}[x];s.decided_by=ME;s.decided_at=now();s.decision_note=note}
          else if(x==='resubmit'){if(!mn)return E(NOPERM,'42501');if(['revise_resubmit','rejected'].indexOf(s.status)<0)return E('nothing to resubmit');s.status='submitted';s.rev++;if(a.p_files)s.attachments=a.p_files;s.decided_by=null;s.decided_at=null;s.decision_note=''}
          else if(x==='withdraw'){if(!(mn||rv))return E(NOPERM,'42501');if(['draft','submitted','revise_resubmit','rejected'].indexOf(s.status)<0)return E('already decided');s.status='withdrawn'}
          else return E('unknown action');ev('submittal',s.id,s.rev,x,was,s.status,note,a.p_files||[],a.p_reviewer?{reviewer:a.p_reviewer}:{});return done('submittals',s)},
        rfi_act:function(a){var r=row('rfis',a.p_id);if(!r)return E('RFI not found');var boss=has('rfi_answer'),was=r.status,x=a.p_action,t=a.p_text||'',open=r.status==='open'||r.status==='assigned';
          if(x==='assign'){if(!boss)return E(NOPERM,'42501');if(!open)return E('RFI is '+r.status);if(!a.p_assignee)return E('choose who answers');r.assignee_id=a.p_assignee;r.status='assigned';if(a.p_due)r.due_date=a.p_due}
          else if(x==='answer'){if(!(boss||r.assignee_id===ME))return E('only the assignee or rfi_answer may answer','42501');if(!open)return E('RFI is '+r.status);if(blank(t))return E('answer required');
            r.status='answered';r.answer=t;r.answer_files=a.p_files||[];r.answered_by=ME;r.answered_at=now();r.cost_impact=!!a.p_cost;r.time_impact=!!a.p_time}
          else if(x==='reopen'){if(!(boss||r.asked_by===ME))return E(NOPERM,'42501');if(r.status!=='answered')return E('only an answered RFI can be reopened');r.status=r.assignee_id?'assigned':'open'}
          else if(x==='close'){if(!(boss||r.asked_by===ME))return E(NOPERM,'42501');if(r.status!=='answered')return E('only an answered RFI can be closed');r.status='closed';r.closed_at=now()}
          else if(x==='cancel'){if(!(boss||r.asked_by===ME))return E(NOPERM,'42501');if(!open)return E('RFI is '+r.status);r.status='cancelled'}
          else return E('unknown action');ev('rfi',r.id,0,x,was,r.status,t,a.p_files||[],a.p_assignee?{assignee:a.p_assignee}:{});return done('rfis',r)},
        vo_act:function(a){var v=row('variations',a.p_id);if(!v)return E('variation not found');var mn=v.requested_by===ME,was=v.status,x=a.p_action,note=a.p_note||'',open=v.status==='requested'||v.status==='priced';
          if(x==='price'){if(!(mn||has('vo_price')))return E(NOPERM,'42501');if(!open)return E('variation is '+v.status);if(a.p_amount==null)return E('amount required');v.status='priced';v.amount=a.p_amount;v.days=a.p_days||0;v.priced_by=ME;v.attachments=v.attachments.concat(a.p_files||[])}
          else if(x==='approve'||x==='reject'){if(!has('vo_approve'))return E('only vo_approve may decide','42501');if(mn)return E('cannot decide your own request','42501');if(x==='approve'&&v.status!=='priced')return E('price it first');if(!open)return E('variation is '+v.status);
            if(x==='reject'&&blank(note))return E('a reason is required');v.status=x==='approve'?'approved':'rejected';v.decided_by=ME;v.decided_at=now();v.decision_note=note}
          else if(x==='withdraw'){if(!(mn||has('vo_price')))return E(NOPERM,'42501');if(!open)return E('variation is '+v.status);v.status='withdrawn'}else return E('unknown action');
          ev('vo',v.id,0,x,was,v.status,note,a.p_files||[],x==='price'?{amount:v.amount,days:v.days}:{});return done('variations',v)},
        daily_log_act:function(a){var d=row('daily_logs',a.p_id);if(!d)return E('daily log not found');if(!has('dr_approve'))return E('only dr_approve','42501');var was=d.status;
          d.status=a.p_action==='approve'?'approved':'draft';d.approved_by=a.p_action==='approve'?ME:null;d.approved_at=a.p_action==='approve'?now():null;ev('daily',d.id,0,a.p_action,was,d.status);return done('daily_logs',d)},
        pour_act:function(a){var r=row('pour_permits',a.p_id);if(!r)return E('pour permit not found');var boss=has('cc_approve'),mn=r.requested_by===ME,was=r.status,x=a.p_action,note=a.p_note||'';
          if(x==='approve'||x==='reject'){if(!boss)return E('only cc_approve may decide','42501');if(mn)return E('cannot approve your own pour','42501');if(r.status!=='requested')return E('pour is '+r.status);
            if(x==='approve'&&r.request_id){var q=(S.reqs||{})[r.request_id];if(!q||q.status!=='passed')return E('the hold-point inspection has not passed ('+(q?q.status:'missing')+')')}
            if(x==='reject'&&blank(note))return E('a reason is required');r.status=x==='approve'?'approved':'rejected';r.approved_by=ME;r.approved_at=now();r.decision_note=note}
          else if(x==='poured'){if(!(boss||mn||has('cc_pour')))return E(NOPERM,'42501');if(r.status!=='approved')return E('pour is '+r.status);r.status='poured';r.poured_at=now();r.actual_volume_m3=a.p_volume!=null?a.p_volume:r.volume_m3}
          else if(x==='cancel'){if(!(boss||mn))return E(NOPERM,'42501');if(['requested','approved'].indexOf(r.status)<0)return E('pour is '+r.status);r.status='cancelled'}else return E('unknown action');
          ev('pour',r.id,0,x,was,r.status,note,[],x==='poured'?{volume:r.actual_volume_m3}:{});return done('pour_permits',r)},
        cast_cylinders:function(a){var p=row('pour_permits',a.p_permit);if(!p)return E('pour permit not found');if(!has('cc_test'))return E(NOPERM,'42501');if(['approved','poured'].indexOf(p.status)<0)return E('pour is '+p.status);
          (a.p_ages||[7,28]).forEach(function(age){var s={id:rid('cs_'),permit_id:p.id,project_id:'p1',set_label:a.p_label||'',cast_on:a.p_cast,age_days:age,specimens:a.p_specimens||3,target:null,tested_on:null,strengths:null,avg_strength:null,min_strength:null,pass:null,lab:'',created_at:now()};
            var d=new Date(a.p_cast+'T00:00:00');d.setDate(d.getDate()+age);s.due_on=d.toLocaleDateString('sv-SE');sample(s);T('concrete_samples')[s.id]=s});return Promise.resolve((a.p_ages||[7,28]).length)},
        incident_act:function(a){var r=row('safety_incidents',a.p_id);if(!r)return E('incident not found');if(!has('sf_manage'))return E('only sf_manage','42501');var was=r.status,x=a.p_action;
          if(x==='investigate'&&r.status==='open')r.status='investigating';else if(x==='close'&&r.status!=='closed'){if(blank(r.corrective_action))return E('record the corrective action first');r.status='closed';r.closed_at=now()}
          else if(x==='reopen'&&r.status==='closed')r.status='investigating';else return E('cannot '+x+' an incident that is '+r.status);ev('incident',r.id,0,x,was,r.status,a.p_note);return done('safety_incidents',r)},
        permit_act:function(a){var r=row('work_permits',a.p_id);if(!r)return E('permit not found');var boss=has('sf_manage'),mn=r.requested_by===ME,was=r.status,x=a.p_action,note=a.p_note||'';
          if(x==='approve'||x==='reject'){if(!boss)return E('only sf_manage may approve','42501');if(mn)return E('cannot approve your own permit','42501');if(r.status!=='requested')return E('permit is '+r.status);
            if(x==='approve'&&new Date(r.valid_to)<=new Date())return E('the permit period is already over');if(x==='reject'&&blank(note))return E('a reason is required');r.status=x==='approve'?'approved':'rejected';r.approved_by=ME;r.approved_at=now();r.decision_note=note}
          else if(x==='close'){if(!(boss||mn))return E(NOPERM,'42501');if(r.status!=='approved')return E('permit is '+r.status);r.status='closed';r.closed_at=now();r.close_note=note}
          else if(x==='cancel'){if(!(boss||mn))return E(NOPERM,'42501');if(r.status!=='requested')return E('permit is '+r.status);r.status='cancelled'}else return E('unknown action');
          ev('permit',r.id,0,x,was,r.status,note);return done('work_permits',r)},
        transmittal_act:function(a){var t=row('transmittals',a.p_id);if(!t)return E('document not found');var x=a.p_action,note=a.p_note||'',was=t.status;
          if(!has('tr_send')&&!(x==='acknowledge'&&t.to_user===ME))return E('only tr_send','42501');
          if(x==='issue'){if(t.status!=='draft')return E('document is '+t.status);t.status='issued';t.issued_by=ME;t.issued_at=now();t.doc_no=no({transmittal:'TR',letter_out:'LT',letter_in:'IN'}[t.kind]||'MEMO')}
          else if(x==='acknowledge'){if(t.status!=='issued')return E('document is '+t.status);t.status='acknowledged';t.ack_at=now();t.ack_name=blank(note)?'Foreman Test':note}
          else if(x==='void'){if(['issued','acknowledged'].indexOf(t.status)<0)return E('document is '+t.status);if(blank(note))return E('a reason is required');t.status='void';t.void_note=note}else return E('unknown action');
          ev('transmittal',t.id,0,x,was,t.status,note,[],{doc_no:t.doc_no});return Promise.resolve(t.doc_no)},
        meeting_issue:function(a){var m=row('meetings',a.m);if(!m)return E('meeting not found');if(!has('mt_manage'))return E(NOPERM,'42501');if(m.status==='issued')return Promise.resolve('already');
          m.status='issued';m.issued_by=ME;m.issued_at=now();ev('meeting',m.id,0,'issue','draft','issued');return Promise.resolve('issued')},
        action_update:function(a){var i=row('meeting_items',a.p_item);if(!i)return E('action not found');if(i.kind!=='action')return E('not an action item');if(i.owner_id!==ME&&!has('mt_manage'))return E('only the owner or mt_manage','42501');
          if(i.status==='carried')return E('carried to a later meeting: update it there');i.status=a.p_status;i.done_note=a.p_note||'';i.done_at=a.p_status==='open'?null:now();return Promise.resolve(a.p_status)},
        delay_act:function(a){var d=row('delay_events',a.p_id);if(!d)return E('delay not found');var x=a.p_action,note=a.p_note||'',was=d.status;
          if(x==='claim'||x==='unclaim'){if(!has('dl_record'))return E(NOPERM,'42501');if(x==='claim'&&d.status!=='recorded'||x==='unclaim'&&d.status!=='claimed')return E('delay is '+d.status);d.status=x==='claim'?'claimed':'recorded'}
          else if(x==='grant'||x==='reject'){if(!has('dl_approve'))return E('only dl_approve may decide','42501');if(d.recorded_by===ME)return E('cannot decide your own record','42501');if(d.status!=='claimed')return E('delay is '+d.status);
            if(x==='reject'&&blank(note))return E('a reason is required');d.status=x==='grant'?'granted':'rejected';d.granted_days=x==='grant'?(a.p_days!=null?a.p_days:d.days):0;d.decided_by=ME;d.decided_at=now();d.decision_note=note}else return E('unknown action');
          ev('delay',d.id,0,x,was,d.status,note,[],x==='grant'?{days:d.granted_days}:{});return done('delay_events',d)},
        delay_summary:function(){var o={};Object.values(T('delay_events')).forEach(function(d){var s=o[d.cause]=o[d.cause]||{cause:d.cause,events:0,days:0,claimed:0,granted:0};s.events++;s.days+=+d.days;if(d.status!=='recorded')s.claimed+=+d.days;if(d.status==='granted')s.granted+=+d.granted_days});
          return Promise.resolve(Object.values(o))},
        warranty_act:function(a){var d=row('warranty_defects',a.p_id);if(!d)return E('report not found');var b=has('wt_manage'),x=a.p_action,note=a.p_note||'',was=d.status;
          if(!b&&!(x==='fixed'&&d.assignee_id===ME))return E('only wt_manage','42501');
          if(x==='reopen'){if(['fixed','closed','rejected'].indexOf(d.status)<0)return E('report is '+d.status)}else if(d.status==='closed'||d.status==='rejected')return E('report is '+d.status);
          if(x==='reject'&&blank(note))return E('a reason is required');if(x==='schedule'&&!a.p_date)return E('date required');if(x==='assign'&&!a.p_assignee)return E('choose who fixes it');
          d.status={acknowledge:'acknowledged',assign:d.status==='new'?'acknowledged':d.status,schedule:'scheduled',fixed:'fixed',close:'closed',reject:'rejected',reopen:'acknowledged'}[x];
          if(x==='assign')d.assignee_id=a.p_assignee;if(x==='schedule')d.scheduled_on=a.p_date;if(!blank(note))d.response_note=note;ev('warranty',d.id,0,x,was,d.status,note);return done('warranty_defects',d)},
        claim_snapshot:function(a){if(!has('pay_claim'))return E(NOPERM,'42501');var cs=Object.values(T('pay_claims'));if(cs.some(function(x){return x.status==='submitted'}))return E('the previous claim is still waiting for certification');
          var last=cs.filter(function(x){return x.status==='certified'}).sort(function(x,y){return y.claim_no-x.claim_no})[0];if(last&&last.period_end>=a.period_end)return E('period must end after the last certified claim');
          var cl=cs.filter(function(x){return x.status==='draft'})[0];
          if(!cl){cl={id:rid('pc_'),project_id:'p1',claim_no:cs.length+1,status:'draft',retention_pct:0,note:'',gross:0,previous:cs.filter(function(x){return x.status==='certified'}).reduce(function(s,x){return s+(+x.certified_amount)},0),certified_amount:null,created_at:now()};T('pay_claims')[cl.id]=cl}
          cl.period_end=a.period_end;Object.keys(T('pay_claim_lines')).forEach(function(k){if(T('pay_claim_lines')[k].claim_id===cl.id)delete T('pay_claim_lines')[k]});
          Object.values((S.w&&S.w.plan)||{}).filter(function(t){return +t.weight}).forEach(function(t,i){var pl=last&&T('pay_claim_lines')[last.id+'|'+t.id];
            T('pay_claim_lines')[cl.id+'|'+t.id]={claim_id:cl.id,task_id:t.id,position:i,wbs:t.wbs||'',name:t.name,value:+t.weight,pct:+t.pct||0,prev_pct:pl?pl.pct:0,amount:Math.round(+t.weight*(+t.pct||0))/100}});
          recalc(cl.id);ev('claim',cl.id,0,'snapshot','draft','draft','',[],{period_end:a.period_end});return Promise.resolve(cl.id)},
        claim_act:function(a){var cl=row('pay_claims',a.p_id);if(!cl)return E('claim not found');var x=a.p_action,note=a.p_note||'',was=cl.status;
          if(x==='submit'){if(!has('pay_claim'))return E(NOPERM,'42501');if(cl.status!=='draft')return E('claim is '+cl.status);cl.status='submitted';cl.submitted_by=ME;cl.submitted_at=now()}
          else{if(!has('pay_certify'))return E('only pay_certify may certify','42501');if(cl.submitted_by===ME)return E('cannot certify your own claim','42501');if(cl.status!=='submitted')return E('claim is '+cl.status);
            if(x==='certify'){cl.status='certified';cl.certified_by=ME;cl.certified_at=now();cl.cert_note=note;cl.certified_amount=a.p_amount!=null?a.p_amount:cl.gross-cl.previous}
            else{if(blank(note))return E('a reason is required');cl.status='draft';cl.cert_note=note}}
          ev('claim',cl.id,0,x,was,cl.status,note,[],x==='certify'?{amount:cl.certified_amount}:{});return done('pay_claims',cl)}
      };
      return {
        list:function(t,f){f=f||{};var rows=t==='doc_events'?B().ev:Object.values(T(t));
          rows=rows.filter(function(r){return match(r,f.eq)&&(!f.inn||f.inn[1].indexOf(r[f.inn[0]])>=0)});
          var o=f.order||'created_at';if(f.order!==false)rows=rows.slice().sort(function(a,b){var x=a[o],y=b[o];x=x==null?'':x;y=y==null?'':y;var s=x<y?-1:x>y?1:0;return f.asc?s:-s});
          return Promise.resolve(rows.map(c))},
        insert:function(t,row){var r=c(row);r.id=r.id||rid(t.slice(0,3)+'_');r.created_at=now();r.updated_at=r.created_at;var er=INS[t]?INS[t](r):NOPERM;
          if(er)return E(er,er===NOPERM?'42501':/duplicate/.test(er)?'23505':'P0001');T(t)[t==='warranty_links'?r.token:r.id]=r;if(t==='warranty_links')r.id=r.token;return Promise.resolve(c(r))},
        update:function(t,m,patch){var rows=Object.values(T(t)).filter(function(r){return match(r,m)&&UPD[t]&&UPD[t](r)});if(!rows.length)return E(NOPERM,'42501');
          var r=rows[0],old=c(r);if(t==='material_docs'&&patch.status&&patch.status!==r.status&&!has('sm_review'))return E('only sm_review may approve or reject library documents','42501');Object.assign(r,c(patch));
          if(t==='daily_logs'){if((r.manpower||[]).some(function(x){return !/^[0-9]{1,5}$/.test(String(x.count==null?'0':x.count))})){Object.assign(r,old);return E('manpower rows need a whole-number count')}r.manpower_total=r.manpower.reduce(function(a,x){return a+(+x.count||0)},0)}
          if(t==='concrete_samples'){var er=sample(r,old);if(er){Object.assign(r,old);return E(er)}}
          if(t==='pay_claim_lines'){r.amount=Math.round(r.value*r.pct)/100;recalc(r.claim_id)}
          r.updated_at=now();return Promise.resolve(c(r))},
        remove:function(t,m){var tb=T(t);Object.keys(tb).forEach(function(k){var r=tb[k];if(!match(r,m))return;
          if((t==='submittals'&&r.submitted_by===ME&&r.status==='draft')||(t==='transmittals'&&r.created_by===ME&&r.status==='draft')||(t==='meeting_items'&&UPD.meeting_items(r)&&!r.carried_from))delete tb[k]});return Promise.resolve(null)},
        rpc:function(fn,args){if(!F[fn])return E('unknown function '+fn);(S.pbCalls=S.pbCalls||[]).push(fn+':'+(args.p_action||''));return F[fn](args||{})},
        _mine:mine
      };
    })()
  };
})();`;

module.exports = { FAKE };
if (require.main === module) (async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.addInitScript(() => { try { localStorage.setItem('qa-shell', 'off'); } catch (e) {} });   // these suites drive the classic home
  await ctx.addInitScript(FAKE);
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  page.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
  const S = (expr, arg) => page.evaluate(expr, arg);
  async function until(fn, arg, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(150); } return false; }

  await page.goto('http://localhost:8911/' + (process.argv[2] || '') + 'index.html?mode=online', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  ok(await S(() => !!window.__ONLINE && localStorage.getItem('qc-mode') === 'online'), 'online shell loaded and mode remembered');
  ok(await S(() => !!document.querySelector('.qo-pill')), 'status pill shown (single project auto-selected)');
  ok(/Tower A/.test(await page.textContent('.qo-pill')), 'pill shows project name');

  console.log('\n[create + photo + sync]');
  await page.click('button.qh-tile.primary'); await page.click('#qh-sheet [data-form="qc-inspection"]'); await page.waitForTimeout(600);
  await page.fill('#m-project', 'Tower A'); await page.fill('#m-docno', 'QC-ON-001');
  const r0 = page.locator('.item').nth(0), r1 = page.locator('.item').nth(1);
  await r0.locator('textarea[aria-label="ตำแหน่ง"]').fill('เสา C-3');
  await r0.locator('textarea[aria-label="รายการตรวจ"]').fill('ระยะหุ้มเหล็ก');
  await r0.locator('button[data-k="fix"]').first().click();
  await r1.locator('textarea[aria-label="ตำแหน่ง"]').fill('คาน B-2');
  await r1.locator('button[data-k="bad"]').first().click();
  const png = '/tmp/qc-app-review/test.png';
  if (!fs.existsSync(png)) fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
  await r0.getByLabel('+ เพิ่มรูป').setInputFiles(png);
  await page.waitForTimeout(400);
  await page.locator('.dlg-back button:has-text("ใช้รูปนี้")').click();
  const synced = await until(() => { const S = window.__fake.S; const h = Object.values(S.insp).find(x => x.docno === 'QC-ON-001'); if (!h) return false; const its = Object.values(S.items).filter(i => i.inspection_id === h.id); return its.some(i => i.res === 'fix' && i.before.length === 1) && Object.keys(S.blobs).length === 1; }, undefined, 12000);
  ok(synced, 'document, items and photo reached the server');
  const docId = await S(() => Object.values(window.__fake.S.insp).find(x => x.docno === 'QC-ON-001').id);
  const sidA = await S((id) => Object.values(window.__fake.S.items).find(i => i.inspection_id === id && i.res === 'fix').id, docId);
  const sidB = await S((id) => Object.values(window.__fake.S.items).find(i => i.inspection_id === id && i.res === 'bad').id, docId);
  ok(await S((id) => window.__fake.S.insp[id].owner_id === window.__fake.ME && window.__fake.S.insp[id].project_id === 'p1', docId), 'owner and project set on server');
  const bpath = await S((s) => window.__fake.S.items[s].before[0], sidA);
  ok(/^11111111-2222-3333-4444-555555555555\/[0-9a-f]+$/.test(bpath), 'photo stored under uploader folder: ' + bpath);
  ok(await until(() => /ออนไลน์ · ซิงก์แล้ว/.test(document.querySelector('#badge').textContent)), 'badge shows online + synced');
  const far = await S(async () => { const F = window.__fake, p = '99999999-2222-3333-4444-555555555555/abc123'; F.S.blobs[p] = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const b = await window.__qcOnline.docs.file(p); return b instanceof Blob ? b.type + ':' + b.size : String(b); });
  ok(far === 'image/png:4', 'a photo taken on another device is fetched from the server: ' + far);

  console.log('\n[someone else rechecks; owner edits the same item without seeing it yet]');
  await S((s) => window.__fake.otherRecheck(s, 'ok', 'ผ่านแล้ว (PM)'), sidA);   // no realtime event fired
  await r0.locator('textarea[aria-label="ตำแหน่ง"]').fill('เสา C-3 ชั้น 2');
  ok(await until((s) => window.__fake.S.items[s].loc === 'เสา C-3 ชั้น 2', sidA), 'owner edit reached server');
  const a = await S((s) => window.__fake.S.items[s], sidA);
  ok(a.rres === 'ok' && a.rnote === 'ผ่านแล้ว (PM)', 'other person\'s recheck NOT overwritten by owner save');
  ok(await until((s) => { const d = window.__qcGetDoc(window.__qcForm.cur()); return d && d.items.some(i => i.rres === 'ok' && i.rnote === 'ผ่านแล้ว (PM)'); }), 'recheck pulled into the local copy');
  await r0.locator('textarea[aria-label="ตำแหน่ง"]').fill('เสา C-3 ชั้น 2 (แก้ต่อ)');   // still typing: form copy is outdated
  ok(await until((s) => window.__fake.S.items[s].loc === 'เสา C-3 ชั้น 2 (แก้ต่อ)', sidA), 'second edit from the outdated form copy reached server');
  const a2 = await S((s) => window.__fake.S.items[s], sidA);
  ok(a2.rres === 'ok' && a2.rnote === 'ผ่านแล้ว (PM)', 'outdated form copy did NOT wipe the recheck (3-way merge)');
  await page.keyboard.press('Tab'); await page.mouse.click(5, 5);
  ok(await until(() => [...document.querySelectorAll('.item')].some(n => n.dataset.res === 'ok')), 'form shows the recheck result once the user leaves the field');
  ok(await S(() => [...document.querySelectorAll('textarea[aria-label="ตำแหน่ง"]')].some(t => t.value === 'เสา C-3 ชั้น 2 (แก้ต่อ)')), 'user\'s own typing kept after the merge');

  console.log('\n[recheck conflict: two people recheck the same item]');
  await S((s) => window.__fake.otherRecheck(s, 'bad', 'PM: ยังไม่ผ่าน'), sidB);   // server first, owner hasn't seen it
  await r1.locator('.re-toggle').click().catch(() => {});
  const okBtn = r1.locator('.re .seg button[data-k="ok"]');
  if (await okBtn.count() === 0) await r1.locator('.re-toggle').click();
  await r1.locator('.re .seg button[data-k="ok"]').click();
  ok(await until(() => window.__fake.S.events.some(e => e.kind === 'recheck_conflict')), 'owner\'s late recheck reported as conflict (kept in history)');
  const b = await S((s) => window.__fake.S.items[s], sidB);
  ok(b.rres === 'bad' && b.rnote === 'PM: ยังไม่ผ่าน', 'first recheck to reach server stays');
  ok(await until((s) => { const d = window.__qcGetDoc(window.__qcForm.cur()); return d.items.some(i => i.rres === 'bad' && i.rnote === 'PM: ยังไม่ผ่าน'); }), 'local copy corrected to the server result');
  ok(await S(() => window.__qcSync().conflicts === 1), 'conflict counted for the status menu');

  console.log('\n[offline queue]');
  await ctx.setOffline(true);
  await page.waitForTimeout(300);
  await r0.locator('textarea[aria-label="รายการตรวจ"]').fill('ระยะหุ้มเหล็ก (แก้ตอนออฟไลน์)');
  ok(await until(() => /ออฟไลน์ · รอส่ง [1-9]/.test(document.querySelector('#badge').textContent)), 'badge shows offline + pending');
  ok(await S((s) => window.__fake.S.items[s].chk === 'ระยะหุ้มเหล็ก', sidA), 'server untouched while offline');
  await ctx.setOffline(false);
  ok(await until((s) => window.__fake.S.items[s].chk === 'ระยะหุ้มเหล็ก (แก้ตอนออฟไลน์)', sidA, 12000), 'queued edit sent when back online');
  ok(await until(() => /ซิงก์แล้ว/.test(document.querySelector('#badge').textContent)), 'badge back to synced');

  console.log('\n[shared documents from others]');
  await S(() => { window.__fake.addShared('ipm1', 'PM-007'); window.__fake.fire(); });
  ok(await until(() => !!window.__qcGetDoc('ipm1')), 'other person\'s document pulled via realtime');
  await page.evaluate(() => document.querySelector('#btn-list').click());
  await page.waitForTimeout(400);
  const tab = page.locator('button:has-text("ของคนอื่นในโครงการ")');
  ok(await tab.count() > 0, 'library shows "others in project" tab');
  if (await tab.count()) { await tab.first().click(); await page.waitForTimeout(300); ok(/PM-007/.test(await page.textContent('#reclist')), 'shared document listed'); }

  console.log('\n[reload: data persists and nothing re-sent]');
  const before = await S(() => window.__fake.S.calls.length);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500);
  ok(await S((id) => !!window.__qcGetDoc(id), docId), 'own document available after reload');
  const writes = await S((n) => window.__fake.S.calls.slice(n).filter(c => /insert|update|recheck|upload/.test(c)), before);
  ok(writes.length === 0, 'no redundant writes after reload ' + JSON.stringify(writes));

  console.log('\n--- page errors ---'); console.log(errs.length ? errs.join('\n') : '(none)');
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
