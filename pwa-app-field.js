/* Field work helpers of the app shell (add-ons doc 14 Dec A4, A7 · usability review 14 Dec P2-13):
   - A7: the side menu "ตามชั้น" (every sub-item of a floor, across work groups); whether this server stores the floor
   - A4: sort an old project's zones into work groups (one sheet: a suggested group and floor per zone, confirm, apply;
     ids stay, so reports and plan tasks stay bound)
   - P2-13: open-item cards that swipe (left = assign, right = passed, with undo); buttons for mouse / keyboard
   Same module contract as pwa-app-*.js: the shell hands a context A; the module returns what the shell uses. */
window.QAfield=function(A){
  'use strict';
  var el=A.el,ic=A.ic,can=A.can,flash=A.flash,FL=QCU.FLOOR,Z=QCU.ZCAT;

  /* ---------- A7: the floor ---------- */
  /* the floor can be stored: offline (channel meta on this device) or a server with channels.level (029) */
  function floorStore(){if(A.M.legacy)return false;if(!A.ONLINE)return true;var O=window.__qcOnline;return !!(O&&O.schema&&O.schema()>=29)}
  function zonesLive(){return A.M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at&&!c.virtual})}
  /** @type {Array<[RegExp,string]>} */
  var KW=[[/เสา|คาน|พื้น|ฐานราก|เสาเข็ม|ตอม่อ|โครงสร้าง|โครงหลังคา|บันได|ผนังรับแรง|กำแพงกันดิน/,'งานโครงสร้าง'],
    [/ไฟฟ้า|สุขาภิบาล|ประปา|ปรับอากาศ|แอร์|ดับเพลิง|ระบบ|สื่อสาร|ลิฟต์/,'งานระบบ'],
    [/ก่อ|ฉาบ|ฝ้า|สี|กระเบื้อง|มุงหลังคา|ประตู|หน้าต่าง|กันซึม|ส่งมอบ|สถาปัตย์|ตกแต่ง|ห้องน้ำ/,'งานสถาปัตย์']];
  var GRP_OF={'งานโครงสร้าง':'งานโครงสร้าง','งานสถาปัตย์':'งานสถาปัตย์','งานระบบ':'งานระบบ','ส่งมอบ':'งานสถาปัตย์'};
  /* the suggestion for one zone: its name first (a clear word), then what its check items and plan tasks are about;
     a floor zone with nothing in it ("ชั้น 2") → structure, where a floor starts */
  function suggest(c,tasks){
    var n={},tot=0,add=function(cat){var g=GRP_OF[QCU.WORK.group(cat)];if(g){n[g]=(n[g]||0)+1;tot++}};
    A.itemsIn(c.id).forEach(function(x){if(x.st.k!=='carried')add(x.it.cat)});
    (tasks||[]).forEach(function(t){if(t.cat)add(t.cat)});
    var named='';KW.some(function(k){if(k[0].test(c.name)){named=k[1];return true}return false});
    var best='';Object.keys(n).forEach(function(g){if(!best||n[g]>n[best])best=g});
    var why=Object.keys(n).sort(function(a,b){return n[b]-n[a]}).map(function(g){return g.replace(/^งาน/,'')+' '+n[g]}).join(' · ');
    var plainFloor=/^\s*(ชั้น\s*\d+|ฐานราก|หลังคา)\s*$/.test(c.name);
    var g=plainFloor?(best||'งานโครงสร้าง'):(named||best||'งานโครงสร้าง');
    return {g:g,mixed:Object.keys(n).length>1,why:(named&&!plainFloor?'จากชื่อ':(tot?'จากรายการ':'ข้อย่อยว่าง · ค่าเริ่มต้น'))+(why?' · '+why:''),counts:n}}
  function unsorted(){return zonesLive().filter(function(c){return Z.norm(c.category)===Z.none})}
  /* the bar that offers it (overview: full; side menu "ยังไม่จัดหมวด": compact) — PM / ch_manage only */
  function sortBanner(compact){
    if(!can('ch_manage')||A.M.legacy)return null;var u=unsorted();if(!u.length)return null;
    var b=el('button',{type:'button',class:'qa-btn sm'+(compact?' ghost qa-a4-side':' pri'),'data-a4':'1'},ic('building',18),compact?'จัดเข้าหมวดงาน…':'จัดตอนนี้');
    b.addEventListener('click',function(){sortSheet()});
    if(compact)return el('div',{class:'qa-a4-row'},b);
    return el('div',{class:'qa-note info qa-a4',role:'note'},el('span',{style:'flex:1;min-width:0'},el('b',null,'โครงการนี้ยังไม่จัดหมวดงาน'),el('br'),'ข้อย่อย '+u.length+' ข้อยังอยู่ “ยังไม่จัดหมวด” · แอปแนะนำหมวดและชั้นให้ ยืนยันในหน้าเดียว · รายงานและงานในแผนยังผูกอยู่'),b)}
  function sortSheet(){
    var zs=unsorted();if(!zs.length){flash('ทุกข้อย่อยจัดหมวดแล้ว');return}
    var store=floorStore();
    var run=function(tasksBy){
      A.sheet('จัดโครงการเดิมเข้าหมวดงาน',function(box,close){
        box.classList.add('qa-a4-sheet');
        box.appendChild(el('p',{class:'qa-a4-intro'},'ข้อย่อยเดิม '+zs.length+' ข้อ · ตรวจหมวดที่แนะนำ'+(store?'และชั้น':'')+' แล้วกด “จัดหมวด” · ข้อย่อยคงเดิม (ชื่อ รายงาน รูป งานในแผน ผูกอยู่ครบ) · ข้อที่เลือก “คงไว้” อยู่ที่ “ยังไม่จัดหมวด” ทำซ้ำได้ภายหลัง'));
        var groups=Z.main.slice();A.M.channels.forEach(function(c){var g=Z.norm(c.category);if(c.kind==='zone'&&groups.indexOf(g)<0&&g!==Z.none)groups.push(g)});
        var opt=function(sel,v,t){sel.appendChild(el('option',{value:v},t))};
        /* all rows at once */
        var bulk=el('select',{'aria-label':'ตั้งหมวดทุกแถว',id:'qa-a4-all'});opt(bulk,'','ตั้งทุกแถวเป็น…');groups.forEach(function(g){opt(bulk,g,g)});opt(bulk,Z.none,'คงไว้ ยังไม่จัดหมวด');
        box.appendChild(el('label',{class:'qa-field'},el('span',null,'เลือกทั้งหมดทีเดียว (ไม่บังคับ)'),bulk));
        var list=el('div',{class:'qa-a4-list'}),rows=[],maxLv=10;
        zs.forEach(function(c){var l=FL.of(c);if(l!=null&&l<FL.ROOF)maxLv=Math.max(maxLv,l)});
        zs.slice().sort(function(a,b){return FL.cmp(FL.of(a),FL.of(b))||(+a.position||0)-(+b.position||0)}).forEach(function(c){
          var s=suggest(c,tasksBy[c.id]),g=el('select',{'aria-label':'หมวดงานของ '+c.name,'data-zone':c.name,class:'qa-a4-g'});
          groups.forEach(function(x){opt(g,x,x)});opt(g,Z.none,'คงไว้ ยังไม่จัดหมวด');g.value=s.g;
          var lv=null,cur=FL.of(c);
          if(store){lv=el('select',{'aria-label':'ชั้นของ '+c.name,'data-zone':c.name,class:'qa-a4-l'});FL.choices(maxLv).forEach(function(o){opt(lv,o[0],o[1])});lv.value=cur==null?'':String(cur)}
          var r=el('div',{class:'qa-a4-r','data-zone':c.name},el('div',{class:'qa-a4-n'},el('b',null,c.name),el('span',null,s.why)),
            el('div',{class:'qa-a4-c'},g,lv));
          if(s.mixed)r.appendChild(el('p',{class:'qa-a4-mix'},'มีรายการหลายหมวด · ทั้งข้อย่อยจะอยู่หมวดที่เลือก · ถ้าจะแยก ให้เพิ่มข้อย่อยใหม่แล้วตรวจต่อที่นั่น'));
          rows.push({c:c,g:g,lv:lv,cur:cur});list.appendChild(r)});
        bulk.addEventListener('change',function(){if(!bulk.value)return;rows.forEach(function(r){r.g.value=bulk.value});upd()});
        box.appendChild(list);
        box.appendChild(el('p',{class:'qa-a4-note'},'แผนงานเดิมไม่เปลี่ยน · งานในแผนยังผูกกับข้อย่อยเดิม'));
        var go=el('button',{type:'button',class:'qa-btn pri big',id:'qa-a4-go'}),cn=el('button',{type:'button',class:'qa-btn big'},'ยกเลิก');
        var upd=function(){var n=rows.filter(function(r){return r.g.value!==Z.none}).length;go.textContent=n?'จัดหมวด '+n+' ข้อย่อย':'ยังไม่ได้เลือกหมวด';go.disabled=!n};
        rows.forEach(function(r){r.g.addEventListener('change',upd)});upd();
        cn.addEventListener('click',close);
        go.addEventListener('click',function(){go.disabled=true;go.textContent='กำลังจัด…';
          apply(rows).then(function(n){close();flash('จัดหมวดแล้ว '+n+' ข้อย่อย · รายงานและงานในแผนยังผูกอยู่');A.render()},
            function(e){go.disabled=false;upd();flash('จัดหมวดไม่สำเร็จ: '+((e&&e.message)||''))})});
        box.appendChild(el('div',{class:'qa-a4-acts'},go,cn));
      });
    };
    /* plan tasks bound to each zone help the suggestion (an old plan without a zone link simply adds nothing) */
    Promise.resolve(A.planOn()?A.planData().then(function(D){var by={};(D.ts||[]).forEach(function(t){if(!t.channel_id)return;var i=A.taskInfo(t);(by[t.channel_id]=by[t.channel_id]||[]).push({cat:i.cat})});return by},function(){return {}}):{})
      .then(run,function(){run({})});
  }
  /* each chosen zone: its group (category) and floor; at the end of its group, lower floors first. Same id → nothing else moves */
  function apply(rows){
    var pick=rows.filter(function(r){return r.g.value!==Z.none}),end=A.M.channels.reduce(function(m,c){return c.kind==='zone'?Math.max(m,+c.position||0):m},-1)+1;
    pick.forEach(function(r){r.lvNew=r.lv?(r.lv.value===''?null:+r.lv.value):undefined});
    pick.sort(function(a,b){return Z.cmp(a.g.value,b.g.value)||FL.cmp(a.lvNew!==undefined?a.lvNew:a.cur,b.lvNew!==undefined?b.lvNew:b.cur)||(+a.c.position||0)-(+b.c.position||0)});
    var p=Promise.resolve();
    pick.forEach(function(r,i){var c=r.c,row={id:c.id,project_id:c.project_id,name:c.name,category:Z.stored(r.g.value),kind:'zone',hold:c.hold||null,standard_ref:c.standard_ref||'',position:end+i};
      if(r.lvNew!==undefined)row.level=r.lvNew;
      p=p.then(function(){return A.saveCh(row,c.name)})});
    return p.then(function(){return A.reloadChannels()}).then(function(){A.syncZones();return pick.length})}

  /* ---------- floor filter (overview, defect map on a drawing) ----------
     The floor of an open item = the floor of its sub-item (QCU.FLOOR.of(channel): stored level, else read from the
     name); an item outside any sub-item, or a sub-item with no floor, counts as “ทั้งอาคาร / ไม่ระบุชั้น” ('w').
     One choice per project on this device (localStorage qa-floor:<project>), shared by both pages. */
  function floorKeyOfCh(c){var l=c?FL.of(c):null;return l===null||l===undefined?'w':String(l)}
  function floorKeyOf(x){return floorKeyOfCh(x&&x.ch&&x.ch!=='__nozone'?A.chById(x.ch):null)}
  function floorLabelOf(k){return k==='w'?'ทั้งอาคาร / ไม่ระบุชั้น':FL.label(+k)}
  function floorPick(){return String(A.lsJ('qa-floor:'+(A.M.project||''),'')||'')}
  function floorSet(k){A.lsSJ('qa-floor:'+(A.M.project||''),k||'')}
  /** floorBar(keys, onPick, note) → a chip row (ทั้งหมด + one chip per floor, lower floors first) or null when there is
   *  only one floor. A stored choice that is not among keys is dropped (shows everything). */
  function floorBar(keys,onPick,note){
    var ks=[],seen={};(keys||[]).forEach(function(k){if(!seen[k]){seen[k]=1;ks.push(k)}});
    ks.sort(function(a,b){return FL.cmp(a==='w'?null:+a,b==='w'?null:+b)});
    var cur=floorPick();if(cur&&ks.indexOf(cur)<0){floorSet('');cur=''}
    if(ks.length<2)return null;
    var bar=el('div',{class:'qa-chips qa-flbar',role:'group','aria-label':'กรองตามชั้น',style:'flex-wrap:wrap'});
    [''].concat(ks).forEach(function(k){var b=el('button',{type:'button',class:'qa-chip','data-floor':k||'all','aria-pressed':cur===k?'true':'false',style:'min-height:44px;font-size:14px'},k?floorLabelOf(k):'ทุกชั้น');
      b.addEventListener('click',function(){floorSet(k);onPick(k)});bar.appendChild(b)});
    return el('div',{class:'qa-flfilter'},bar,note?el('p',{class:'qa-flnote',style:'margin:2px 4px 0;font-size:13px;color:var(--qa-mu)'},note):null)}
  function floorMatch(x,k){return !k||floorKeyOf(x)===k}

  return {floorStore:floorStore,sortBanner:sortBanner,
    floorKeyOf:floorKeyOf,floorKeyOfCh:floorKeyOfCh,floorLabelOf:floorLabelOf,floorPick:floorPick,floorBar:floorBar,floorMatch:floorMatch};
};
