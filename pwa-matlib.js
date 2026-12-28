/* A5 คลังเอกสารวัสดุ (ใช้ซ้ำ) — docs/design/worktype-addons-A1-A7.md section A5.
   A per-project library of material documents (mill certificates, approvals, test reports, product data, delivery
   notes, shop drawings) that work-specific reports point at instead of uploading the file again.
   · Online: table material_docs (migration 027, qc_schema ≥ 27) through window.__qcOnline.docs; a copy of the list is
     kept on this device so the picker opens without signal. Files go up like photos (assets → inspection-photos).
   · Offline: the list lives in localStorage (qc-matlib:n:<project name>), files in the IndexedDB blob store (assets).
   · "บันทึกตรวจรับวัสดุ" (form documents of the material form) are listed as read-only library entries.
   A report keeps references only: meta.wfdocs.<doc>.lib = [{id, l (label when picked)}] — a document removed from
   the library is hidden from the library and the picker, but reports keep their label and can still open the file.
   Entry: {id, kind, mat, title, lot, maker, recv (YYYY-MM-DD), status ''|'ok'|'bad', note, files:[{a asset id, n name,
   t type, s bytes} | {d data URL}], by, at, upd, del, src ('mr' = material receiving record)}
   API (window.QCLIB): keyFor(projectName) · avail(key) · list(key) · cached(key) · add / update / remove · upload(file)
   · open(file) · label(entry) · usedIn(id) · matsFor(formId) · kindFor(docKey, label) · picker(o) · editor(o) · page(A, id) */
(function(){
  'use strict';
  if(window.QCLIB)return;
  var U=window.QCU,el=U.el;
  var KINDS=[['cert','ใบรับรองวัสดุ / ผลทดสอบจากผู้ผลิต'],['test','ผลทดสอบ (ห้องปฏิบัติการ)'],['approval','เอกสารอนุมัติวัสดุ'],['tds','ข้อมูลผลิตภัณฑ์'],
    ['ticket','ใบส่งของ'],['shop','แบบขยาย (Shop drawing)'],['other','อื่น ๆ']];
  var KN={};KINDS.forEach(function(k){KN[k[0]]=k[1]});
  var MATS=['เหล็กเสริม','คอนกรีต','เหล็กรูปพรรณ','เสาเข็ม','วัสดุมุงหลังคา','อิฐ / บล็อก','ปูนก่อ / ปูนฉาบ','กันซึม','กระเบื้อง','ฝ้าเพดาน','ประตู-หน้าต่าง','สี','ไฟฟ้า','สุขาภิบาล'];
  /* work form (pwa-workforms.js id) → the materials its documents are about: the picker lists these first */
  var FORM_MATS={'งานดิน / ฐานราก':['เสาเข็ม'],'เหล็กเสริม':['เหล็กเสริม'],'คอนกรีต':['คอนกรีต'],'งานโครงสร้างเหล็ก':['เหล็กรูปพรรณ'],
    'งานหลังคา':['วัสดุมุงหลังคา','เหล็กรูปพรรณ'],'งานก่ออิฐ':['อิฐ / บล็อก','ปูนก่อ / ปูนฉาบ'],'งานฉาบ':['ปูนก่อ / ปูนฉาบ'],'งานกันซึม':['กันซึม'],
    'งานพื้น / กระเบื้อง':['กระเบื้อง'],'งานฝ้าเพดาน':['ฝ้าเพดาน'],'งานประตู-หน้าต่าง':['ประตู-หน้าต่าง'],'งานสี':['สี'],'งานไฟฟ้า':['ไฟฟ้า'],'งานสุขาภิบาล':['สุขาภิบาล']};
  var ST={'':['รอพิจารณา','mu'],ok:['อนุมัติ','ok'],bad:['ไม่อนุมัติ','bad']};
  var MIN=27;

  function online(){return !!window.__ONLINE}
  function D(){return window.__qcOnline&&window.__qcOnline.docs}
  function now(){return new Date().toISOString()}
  function uid(){return 'ml'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
  function sp(s){return String(s==null?'':s).replace(/\s+/g,'')}
  function fmtD(s){if(!s)return '';var p=String(s).slice(0,10).split('-');return p.length===3?(+p[2])+'/'+(+p[1])+'/'+(+p[0]+543):s}
  function human(e){var m=(e&&(e.message||e.code))||String(e||'');
    if(e&&e.code==='too_large')return 'ไฟล์ใหญ่เกิน 20 MB';if(e&&e.code==='quota_or_state')return 'พื้นที่เก็บไฟล์ในเครื่องเต็ม';
    if(/only sm_review|approve or reject/i.test(m))return 'อนุมัติ / ไม่อนุมัติได้เฉพาะผู้มีสิทธิ์พิจารณาวัสดุ หรือผู้จัดการโครงการ';
    if(/42501|row-level|permission|not allowed/i.test(m))return 'คุณไม่มีสิทธิ์ทำขั้นนี้ในคลังเอกสารของโครงการ';
    if(/fetch|network|Failed to|timeout|Load failed/i.test(m))return 'ส่งไม่สำเร็จ ตรวจสัญญาณแล้วลองอีกครั้ง';
    if(/material_docs_named/i.test(m))return 'ใส่ชื่อเอกสาร ชนิดวัสดุ หรือล็อตอย่างน้อยหนึ่งช่อง';
    return U.humanize(m||'บันทึกไม่สำเร็จ')}

  /* ---------- project key ---------- */
  /** online: the open project's id · offline: the project name typed in the report / chosen in the app */
  function keyFor(name){
    if(online()){var O=window.__qcOnline,p=O&&O.project&&O.project();return p?'o:'+p:''}
    var n=String(name==null?'':name).trim();return n?'n:'+n:''}
  function isOnKey(key){return String(key).indexOf('o:')===0}
  /** {ok, why}: offline always (with a project); online needs migration 027 on the server */
  /** @typedef {{ok:boolean, why?:string, stale?:boolean, old?:boolean}} Avail */
  /** @param {string} key @returns {Promise<Avail>} */
  function avail(key){
    if(!key)return Promise.resolve({ok:false,why:'ใส่ชื่อโครงการในรายงานก่อน แล้วจึงใช้คลังเอกสาร'});
    if(!isOnKey(key))return Promise.resolve(/** @type {Avail} */({ok:true}));
    var d=D();if(!d||!d.available())return Promise.resolve({ok:false,why:'แอปรุ่นนี้ยังติดต่อคลังเอกสารของเซิร์ฟเวอร์ไม่ได้'});
    return Promise.resolve(d.schema()).then(function(v){
      if(v==null)return {ok:LIST[key]!=null||!!lsList(key).length,why:'ยังติดต่อเซิร์ฟเวอร์ไม่ได้ · แสดงรายการที่เก็บไว้ในเครื่อง',stale:true};
      return v>=MIN?{ok:true}:{ok:false,old:true,why:'เซิร์ฟเวอร์ของบริษัทยังไม่รองรับคลังเอกสารวัสดุ (ต้องอัปเดตฐานข้อมูลก่อน) · แนบไฟล์ในรายงานได้ตามปกติ'}},
      function(){return {ok:!!lsList(key).length,stale:true,why:'ยังติดต่อเซิร์ฟเวอร์ไม่ได้'}})}

  /* ---------- storage ---------- */
  var LIST={};   /* key → entries (own library, removed ones included) */
  function lsKey(key){return 'qc-matlib:'+key}
  function lsList(key){try{var a=JSON.parse(localStorage.getItem(lsKey(key))||'[]');return Array.isArray(a)?a:[]}catch(e){return []}}
  function lsSave(key,list){try{localStorage.setItem(lsKey(key),JSON.stringify(list));return true}catch(e){return false}}
  function notify(){try{window.dispatchEvent(new Event('qc-matlib'))}catch(e){}}
  /* asset id ↔ storage path (same rule as pwa-shell-online.js; SQL: asset_id_of) */
  function idToPath(id){var m=/^u([0-9a-f]{32})_([0-9a-f]+)$/.exec(id||'');if(!m)return id;var u=m[1];return u.slice(0,8)+'-'+u.slice(8,12)+'-'+u.slice(12,16)+'-'+u.slice(16,20)+'-'+u.slice(20)+'/'+m[2]}
  function pathToId(p){var m=/^([0-9a-f-]{36})\/([0-9a-f]+)$/.exec(p||'');return m?'u'+m[1].replace(/-/g,'')+'_'+m[2]:p}
  var S2R={'':'pending',ok:'approved',bad:'rejected'},R2S={pending:'',approved:'ok',rejected:'bad'};
  function fromRow(r){return {id:r.id,kind:r.kind||'other',mat:r.material||'',title:r.title||'',lot:r.lot||'',maker:r.maker||'',recv:r.received_on||'',status:R2S[r.status]||'',
    note:r.note||'',files:(Array.isArray(r.files)?r.files:[]).map(function(f){return {a:pathToId(f.p),n:f.n||'',t:f.t||'',s:f.s||0}}),by:r.created_by||'',at:r.created_at||'',upd:r.updated_at||'',del:r.deleted_at||''}}
  function toRow(e){var o={};
    if('kind' in e)o.kind=e.kind||'other';if('mat' in e)o.material=e.mat||'';if('title' in e)o.title=e.title||'';if('lot' in e)o.lot=e.lot||'';
    if('maker' in e)o.maker=e.maker||'';if('recv' in e)o.received_on=e.recv||null;if('status' in e)o.status=S2R[e.status||'']||'pending';if('note' in e)o.note=e.note||'';
    if('files' in e)o.files=(e.files||[]).filter(function(f){return f.a}).map(function(f){return {p:idToPath(f.a),n:f.n||'',t:f.t||'',s:f.s||0}});
    if('del' in e)o.deleted_at=e.del||null;return o}
  function meName(){try{return localStorage.getItem('qc-sender-name')||''}catch(e){return ''}}

  /* material receiving records (pwa-forms "บันทึกตรวจรับวัสดุ") of the project, as read-only entries */
  function mrEntries(key){
    var F=window.__qcForms;if(!F||!F.listDocs)return Promise.resolve([]);
    var on=isOnKey(key),pid=key.slice(2);
    return F.listDocs().then(function(ds){return (ds||[]).filter(function(d){return d&&d.formId==='material'&&!d.deletedAt&&d.form}).map(function(d){
      var head={},ws=d.form.widgets||[],ph=[],res='';
      ws.forEach(function(w){var v=d.values&&d.values[w.id];
        if(w.type==='fields')(w.fields||[]).forEach(function(f,i){head[f.label]=v&&v[i]!=null?String(v[i]):''});
        else if(w.type==='photos'&&Array.isArray(v))v.forEach(function(p){if(p&&p.d)ph.push({d:p.d,n:p.c||''})});
        else if(w.type==='choice'&&/ผล/.test(w.label||'')&&typeof v==='string')res=v});
      if(on?(d._project&&d._project!==pid):String(head['โครงการ']||'').trim()!==pid)return null;
      return {id:'mr:'+d.id,src:'mr',doc:d.id,kind:'ticket',mat:head['ชื่อวัสดุ']||'',title:'บันทึกตรวจรับวัสดุ'+(head['เลขที่เอกสาร']?' '+head['เลขที่เอกสาร']:''),
        lot:head['เลขที่ใบส่งของ']||'',maker:head['ผู้จำหน่าย']||'',recv:head['วันที่']||'',status:/^รับ$|รับบางส่วน/.test(res)?'ok':/ไม่รับ/.test(res)?'bad':'',
        note:'',files:ph,at:d.createdAt||'',upd:d.updatedAt||'',del:''}}).filter(Boolean)}).catch(function(){return []})}
  function sortL(a){return a.sort(function(x,y){return String(y.recv||y.at||'').localeCompare(String(x.recv||x.at||''))||String(y.at||'').localeCompare(String(x.at||''))})}
  /** every entry of the project (own library + material receiving records), newest received first; removed ones
   *  only with all=true. Online without signal: the copy kept on this device. */
  function list(key,all){
    if(!key)return Promise.resolve([]);
    var own;
    if(isOnKey(key)){var d=D();
      own=avail(key).then(function(a){if(!a.ok||a.stale)return LIST[key]||lsList(key);
        return d.list('material_docs',{order:'created_at'}).then(function(rows){var l=(rows||[]).map(fromRow);LIST[key]=l;lsSave(key,l);return l},
          function(){return LIST[key]||lsList(key)})});
    }else own=Promise.resolve(LIST[key]=lsList(key));
    return Promise.all([own,mrEntries(key)]).then(function(r){return sortL(r[0].filter(function(e){return all||!e.del}).concat(r[1]))})}
  /** the entry from what is already loaded (sync) */
  function cached(key,id){var l=LIST[key]||(LIST[key]=lsList(key));return l.filter(function(e){return e.id===id})[0]||null}
  function put(key,e){var l=LIST[key]||(LIST[key]=lsList(key)),i=-1;l.forEach(function(x,j){if(x.id===e.id)i=j});if(i<0)l.push(e);else l[i]=e;lsSave(key,l);notify();return e}
  /** add an entry; e.files already uploaded (upload()) */
  function add(key,e){
    e=Object.assign({kind:'cert',mat:'',title:'',lot:'',maker:'',recv:'',status:'',note:'',files:[]},e);
    if(!sp(e.title)&&!sp(e.mat)&&!sp(e.lot))return Promise.reject(new Error('ใส่ชื่อเอกสาร ชนิดวัสดุ หรือล็อตอย่างน้อยหนึ่งช่อง'));
    if(!isOnKey(key)){e.id=uid();e.by=meName();e.at=e.upd=now();e.del='';
      var l=lsList(key);l.push(e);if(!lsSave(key,l))return Promise.reject(new Error('บันทึกในเครื่องไม่สำเร็จ: พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม'));LIST[key]=l;notify();return Promise.resolve(e)}
    return D().insert('material_docs',toRow(e)).then(function(r){try{window.__qcOnline.sync()}catch(x){}return put(key,fromRow(r))})}
  function update(key,id,patch){
    var cur=cached(key,id);if(!cur)return Promise.reject(new Error('ไม่พบเอกสารนี้ในคลัง'));
    if(!isOnKey(key))return Promise.resolve(put(key,Object.assign({},cur,patch,{upd:now()})));
    return D().update('material_docs',id,toRow(patch)).then(function(r){try{window.__qcOnline.sync()}catch(x){}return put(key,r&&r.id?fromRow(r):Object.assign({},cur,patch))})}
  /* removed from the library = soft delete: reports keep pointing at it (label + file) */
  function remove(key,id){return update(key,id,{del:now()})}
  /** upload one file (PDF or picture) to the photo / file store → {a, n, t, s} */
  function upload(file){
    if(file.size>20*1024*1024)return Promise.reject({code:'too_large'});
    return Promise.resolve(window.claude&&window.claude.use('assets')).then(function(A){if(!A)throw new Error('ที่เก็บไฟล์ยังไม่พร้อม ลองอีกครั้ง');return A.upload(file)})
      .then(function(r){return {a:r.id,n:String(file.name||'ไฟล์').slice(0,120),t:file.type||'',s:file.size||0}})}
  /** open a stored file in a new tab (PDF viewer of the browser); a picture kept as a data URL works too */
  function open(f){
    var p=f.d?fetch(f.d).then(function(r){return r.blob()}):Promise.resolve(window.__qcBlob?window.__qcBlob(f.a):null);
    return p.then(function(b){if(!b)throw new Error('ไม่พบไฟล์ (ยังไม่ได้ดาวน์โหลดมาที่เครื่องนี้ ต่ออินเทอร์เน็ตแล้วลองใหม่)');
      return b.slice(0,4).text().then(function(h){return h==='%PDF'&&b.type!=='application/pdf'?new Blob([b],{type:'application/pdf'}):b},function(){return b})})
      .then(function(b){var url=URL.createObjectURL(b),w=null;try{w=window.open(url,'_blank','noopener')}catch(e){}
        if(!w){var a=el('a',{href:url,download:f.n||'เอกสาร'});document.body.appendChild(a);a.click();a.remove()}
        setTimeout(function(){URL.revokeObjectURL(url)},120000);window.__qclibOpened=(window.__qclibOpened||0)+1;return true})}
  /** one line: ชนิดเอกสาร · วัสดุ · ชื่อ · ล็อต · ผู้ผลิต · รับ dd/mm/yyyy */
  function label(e){if(!e)return '';return [KN[e.kind]||'',e.mat,e.title&&e.title!==e.mat?e.title:'',e.lot?'ล็อต '+e.lot:'',e.maker,e.recv?'รับ '+fmtD(e.recv):''].filter(Boolean).join(' · ')}
  /** reports that point at a library entry: [{id, title, date, shared}] — offline: the reports on this device; online:
   *  every report of the open project the user can see (own + the team's, as the online shell already holds them:
   *  window.__qcWS.docs(), no extra query) */
  function reportsSeen(){var W=online()&&window.__qcWS;if(W&&W.docs)try{return W.docs()||[]}catch(e){}return window.__qcDocs?window.__qcDocs():[]}
  function usedIn(id){var out=[];reportsSeen().forEach(function(r){var d=r.data,w=d&&d.meta&&d.meta.wfdocs;if(!w||d.deletedAt||typeof w!=='object')return;
    var hit=Object.keys(w).some(function(k){return ((w[k]||{}).lib||[]).some(function(x){return x&&x.id===id})});
    if(hit)out.push({id:r.id,title:[d.meta.docno,d.meta.zone||d.meta.work].filter(Boolean).join(' · ')||'รายงาน',date:d.meta.date||'',shared:!!r.shared})});return out}
  function matsFor(formId){return FORM_MATS[formId]||[]}
  function kindFor(k,l){var s=String(k||'')+' '+String(l||'');
    if(/tds|ข้อมูลผลิตภัณฑ์/i.test(s))return 'tds';if(/ticket|ใบส่ง/i.test(s))return 'ticket';
    if(/cert|ใบรับรอง/i.test(s))return 'cert';if(/test|cube|pressure|ผลทดสอบ|ผลตรวจ/i.test(s))return 'test';if(/pour|ขออนุญาต|อนุมัติ/i.test(s))return 'approval';return 'other'}

  /* ---------- UI: one modal used by the picker, the editor and the detail view ---------- */
  var css=false;
  function addCss(){if(css)return;css=true;document.head.appendChild(el('style',null,[
    '.qlb-back{position:fixed;inset:0;z-index:80;background:rgba(15,20,25,.5);display:flex;align-items:flex-end;justify-content:center}',
    '@media (min-width:700px){.qlb-back{align-items:center}}',
    '.qlb{--c:var(--qa-card,var(--surface,#fff));--t:var(--qa-tx,var(--fg,#101828));--m:var(--qa-mu,var(--muted,#475467));--l:var(--qa-bd,var(--line,#D0D5DD));--a:var(--qa-pri,var(--accent,#1F5FA8));--i:var(--qa-inbg,var(--surface,#fff));',
    'background:var(--c);color:var(--t);width:100%;max-width:560px;max-height:92vh;display:flex;flex-direction:column;border-radius:14px 14px 0 0;box-shadow:0 -4px 24px rgba(0,0,0,.25);font-size:15px;line-height:1.5}',
    '@media (min-width:700px){.qlb{border-radius:12px}}',
    '.qlb-h{display:flex;align-items:center;gap:8px;padding:10px 8px 10px 16px;border-bottom:1px solid var(--l)}.qlb-h h2{flex:1;margin:0;font-size:17px}',
    '.qlb-x{min-width:44px;min-height:44px;border:0;background:none;color:var(--t);border-radius:8px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}',
    '.qlb-b{overflow:auto;padding:12px 16px calc(16px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px;-webkit-overflow-scrolling:touch}',
    '.qlb label.qlb-f{display:flex;flex-direction:column;gap:4px;font-size:14px;color:var(--m)}',
    '.qlb input:not([type=checkbox]):not([type=file]),.qlb select,.qlb textarea{font:inherit;font-size:16px;color:var(--t);background:var(--i);border:1px solid var(--l);border-radius:8px;min-height:44px;padding:8px 10px;width:100%}',
    '.qlb textarea{min-height:72px}.qlb-g{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media (max-width:420px){.qlb-g{grid-template-columns:1fr}}',
    '.qlb-btn{font:inherit;font-size:15px;font-weight:600;min-height:44px;padding:0 14px;border-radius:8px;border:1px solid var(--l);background:var(--c);color:var(--t);display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}',
    '.qlb-btn.pri{background:var(--a);border-color:var(--a);color:var(--qa-on-tx,var(--accent-fg,#fff));min-height:48px}.qlb-btn.danger{color:var(--qa-red,var(--bad,#b0261f))}',
    '.qlb-btn[disabled]{opacity:.55;cursor:default}.qlb-acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}.qlb-acts .qlb-btn{flex:1 1 auto}',
    '.qlb-row{display:flex;align-items:flex-start;gap:10px;width:100%;text-align:left;min-height:56px;padding:10px 12px;border:1px solid var(--l);border-radius:10px;background:var(--c);color:var(--t);font:inherit;cursor:pointer}',
    '.qlb-row[aria-pressed=true]{border-color:var(--a);box-shadow:inset 3px 0 0 var(--a)}.qlb-row .qlb-rt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}',
    '.qlb-row b{font-size:15px;overflow-wrap:anywhere}.qlb-row small,.qlb-sm{font-size:13px;color:var(--m)}.qlb-sec{font-size:13px;font-weight:600;color:var(--m);margin:6px 0 0}',
    '.qlb-pill{display:inline-block;font-size:13px;font-weight:600;padding:1px 8px;border-radius:999px;background:var(--qa-p-mu,var(--bg,#eef1f4));color:var(--m);white-space:nowrap}',
    '.qlb-pill.ok{background:var(--qa-p-ok,var(--ok-bg,#dff1e5));color:var(--qa-grn,var(--ok,#1b7545))}.qlb-pill.bad{background:var(--qa-p-bad,var(--bad-bg,#f8dcd9));color:var(--qa-red,var(--bad,#b0261f))}',
    '.qlb-files{display:flex;flex-wrap:wrap;gap:6px}.qlb-file{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.qlb-msg{font-size:14px;padding:8px 10px;border-radius:8px;background:var(--qa-n-warn,var(--warn-bg,#faeac8));color:var(--t)}.qlb-msg:empty{display:none}',
    '.qlb-empty{color:var(--m);font-size:14px;margin:8px 0}'].join('')))}
  function host(){var q=document.getElementById('qa');return q&&q.offsetParent!==null&&getComputedStyle(q).display!=='none'?q:document.body}
  /** modal(title, build(body, close, msg)) → close */
  function modal(title,build,id){
    addCss();var prev=/** @type {HTMLElement} */(document.activeElement);
    var x=el('button',{type:'button',class:'qlb-x','aria-label':'ปิด'},U.ic('x',22)),body=el('div',{class:'qlb-b'}),msgEl=el('div',{class:'qlb-msg',role:'status','aria-live':'polite'});
    var box=el('div',{class:'qlb',role:'dialog','aria-modal':'true','aria-label':title,id:id||null},el('div',{class:'qlb-h'},el('h2',null,title),x),body);
    var back=el('div',{class:'qlb-back'},box);
    function close(){document.removeEventListener('keydown',key,true);back.remove();try{prev&&prev.focus&&prev.focus()}catch(e){}}
    function key(e){if(e.key==='Escape'&&!document.querySelector('.qc-ask')){e.preventDefault();e.stopPropagation();close()}}
    function msg(t){msgEl.textContent=t?U.humanize(t):''}
    x.addEventListener('click',close);back.addEventListener('click',function(e){if(e.target===back)close()});document.addEventListener('keydown',key,true);
    host().appendChild(back);body.appendChild(msgEl);build(body,close,msg);
    setTimeout(function(){var f=body.querySelector('input:not([type=file]),select,button');try{(f||x).focus()}catch(e){}},0);
    return close}
  function pill(st){var s=ST[st||'']||ST[''];return el('span',{class:'qlb-pill '+s[1]},s[0])}
  function fileBtn(f,i){var b=el('button',{type:'button',class:'qlb-btn qlb-file','data-open':String(i),'aria-label':'เปิดไฟล์ '+(f.n||('ที่ '+(i+1)))},U.ic('doc',18),f.n||('ไฟล์ '+(i+1)));
    b.addEventListener('click',function(){open(f).catch(function(e){window.__qclibErr=human(e);alertMsg(b,human(e))})});return b}
  function alertMsg(node,t){var m=node.closest('.qlb');m=m&&m.querySelector('.qlb-msg');if(m)m.textContent=t}

  /** editor: add a document (or edit one). o = {key, entry?, preset {kind, mat, title}, files [File] chosen already,
   *  attach true = called from a report ("แนบเฉพาะรายงานนี้" offered too), onSave(entry), onOnly([fileMeta]), flash} */
  function editor(o){
    var e=o.entry||{},pre=o.preset||{},picked=(o.files||[]).slice(),keep=(e.files||[]).slice();
    return modal(e.id?'แก้ไขเอกสารในคลัง':(o.attach?'แนบไฟล์ · เก็บเข้าคลังเอกสารวัสดุ':'เพิ่มเอกสารเข้าคลัง'),function(b,close,msg){
      function fld(l,inp){return el('label',{class:'qlb-f'},l,inp)}
      var kind=el('select',{'data-k':'kind'});KINDS.forEach(function(k){kind.appendChild(el('option',{value:k[0]},k[1]))});kind.value=e.kind||pre.kind||'cert';
      var dl=el('datalist',{id:'qlb-mats'});MATS.forEach(function(m){dl.appendChild(el('option',{value:m}))});
      var mat=el('input',{type:'text','data-k':'mat',list:'qlb-mats',autocomplete:'off',value:e.mat||pre.mat||'',placeholder:'เช่น เหล็กเสริม'});
      var title=el('input',{type:'text','data-k':'title',value:e.title||pre.title||'',placeholder:'เช่น ใบรับรองเหล็ก SD40 DB16'});
      var lot=el('input',{type:'text','data-k':'lot',value:e.lot||'',placeholder:'เช่น ล็อต 6612-A / ใบส่ง 00451'});
      var maker=el('input',{type:'text','data-k':'maker',value:e.maker||'',placeholder:'ผู้ผลิต / ผู้จำหน่าย'});
      var recv=el('input',{type:'date','data-k':'recv',value:e.recv||(e.id?'':U.today())});
      var st=el('select',{'data-k':'status'});[['','รอพิจารณา'],['ok','อนุมัติ'],['bad','ไม่อนุมัติ']].forEach(function(s){st.appendChild(el('option',{value:s[0]},s[1]))});st.value=e.status||'';
      var note=el('textarea',{'data-k':'note',placeholder:'หมายเหตุ (ถ้ามี)'});note.value=e.note||'';
      var fi=el('input',{type:'file',accept:'application/pdf,.pdf,image/*',multiple:true,hidden:true,'aria-label':'เลือกไฟล์'}),tray=el('div',{class:'qlb-files'});
      function drawF(){tray.textContent='';
        keep.forEach(function(f,i){var x=el('button',{type:'button',class:'qlb-btn qlb-file','aria-label':'เอา '+(f.n||'ไฟล์')+' ออก'},U.ic('doc',18),f.n||('ไฟล์ '+(i+1)),U.ic('x',16));x.addEventListener('click',function(){keep.splice(i,1);drawF()});tray.appendChild(x)});
        picked.forEach(function(f,i){var x=el('button',{type:'button',class:'qlb-btn qlb-file','aria-label':'เอา '+f.name+' ออก'},U.ic('doc',18),f.name,U.ic('x',16));x.addEventListener('click',function(){picked.splice(i,1);drawF()});tray.appendChild(x)});
        if(!keep.length&&!picked.length)tray.appendChild(el('span',{class:'qlb-sm'},'ยังไม่มีไฟล์ · PDF หรือรูป ไม่เกิน 20 MB ต่อไฟล์'))}
      fi.addEventListener('change',function(){[].slice.call(fi.files||[]).forEach(function(f){picked.push(f)});fi.value='';drawF()});
      var addF=el('button',{type:'button',class:'qlb-btn','data-k':'addfile'},U.ic('plus',18),'เลือกไฟล์');addF.addEventListener('click',function(){fi.click()});
      b.append(dl,el('div',{class:'qlb-g'},fld('ชนิดเอกสาร',kind),fld('ชนิดวัสดุ',mat)),fld('ชื่อเอกสาร / รายละเอียด',title),el('div',{class:'qlb-g'},fld('ล็อต / เลขใบส่งของ',lot),fld('ผู้ผลิต / ผู้จำหน่าย',maker)),
        el('div',{class:'qlb-g'},fld('วันรับเข้า',recv),fld('สถานะ',st)),fld('หมายเหตุ',note),el('div',{class:'qlb-f'},el('span',{class:'qlb-sm'},'ไฟล์ (ใบรับรอง / ผลทดสอบ)'),tray,addF,fi));
      drawF();
      var save=el('button',{type:'button',class:'qlb-btn pri','data-k':'save'},o.attach?'เก็บเข้าคลังและแนบ':'บันทึก'),acts=el('div',{class:'qlb-acts'});
      var only=o.attach?el('button',{type:'button',class:'qlb-btn','data-k':'only'},'แนบเฉพาะรายงานนี้'):null;
      if(only)acts.appendChild(only);acts.appendChild(save);b.appendChild(acts);
      if(o.attach)b.appendChild(el('p',{class:'qlb-sm',style:'margin:0'},'เก็บเข้าคลังแล้ว รายงานอื่นของโครงการเลือกใช้เอกสารนี้ได้โดยไม่ต้องแนบซ้ำ'));
      function busy(on){save.disabled=on;if(only)only.disabled=on;save.textContent=on?'กำลังบันทึก…':(o.attach?'เก็บเข้าคลังและแนบ':'บันทึก')}
      function up(){var out=[],ch=Promise.resolve();picked.forEach(function(f){ch=ch.then(function(){return upload(f)}).then(function(m){out.push(m)})});return ch.then(function(){return out})}
      if(only)only.addEventListener('click',function(){if(!picked.length){msg('เลือกไฟล์ก่อน');return}busy(true);
        up().then(function(fs){close();if(o.onOnly)o.onOnly(fs)},function(er){busy(false);msg(human(er));if(o.flash)o.flash(human(er))})});
      save.addEventListener('click',function(){
        var v={kind:kind.value,mat:mat.value.trim(),title:title.value.trim(),lot:lot.value.trim(),maker:maker.value.trim(),recv:recv.value||'',status:st.value,note:note.value.trim()};
        if(!sp(v.title)&&!sp(v.mat)&&!sp(v.lot)){msg('ใส่ชื่อเอกสาร ชนิดวัสดุ หรือล็อตอย่างน้อยหนึ่งช่อง');title.focus();return}
        if(!e.id&&!picked.length&&!keep.length){msg('เลือกไฟล์ของเอกสารก่อน (PDF หรือรูป)');return}
        busy(true);
        up().then(function(fs){v.files=keep.concat(fs);return e.id?update(o.key,e.id,v):add(o.key,v)})
          .then(function(saved){close();if(o.onSave)o.onSave(saved)},function(er){busy(false);msg(human(er));if(o.flash)o.flash(human(er))})});
    },'qlb-edit')}

  /** picker for a report's required attachment. o = {key, formId, docLabel, docKey, picked [ids], onPick(entry), onUnpick(id), flash, attachOnly} */
  function picker(o){
    var mats=matsFor(o.formId).map(sp),showAll=false;
    return modal('เลือกจากคลัง · '+(o.docLabel||'เอกสาร'),function(b,close,msg){
      var q=el('input',{type:'search','aria-label':'ค้นหาในคลัง',placeholder:'ค้นหา ชื่อ / ล็อต / ผู้ผลิต'}),box=el('div',{style:'display:flex;flex-direction:column;gap:8px'});
      var nb=el('button',{type:'button',class:'qlb-btn','data-k':'new'},U.ic('plus',18),'เพิ่มเอกสารใหม่เข้าคลัง');
      b.append(q,box,nb);box.appendChild(el('p',{class:'qlb-empty'},'กำลังโหลด…'));
      var rows=[],picked={};(o.picked||[]).forEach(function(id){picked[id]=1});
      function match(e){return mats.length&&mats.indexOf(sp(e.mat))>=0}
      function draw(){box.textContent='';var v=q.value.trim().toLowerCase();
        var shown=rows.filter(function(e){return !v||[label(e),e.note].join(' ').toLowerCase().indexOf(v)>=0});
        var a=shown.filter(match),rest=shown.filter(function(e){return !match(e)});
        function row(e){var on=!!picked[e.id],r=el('button',{type:'button',class:'qlb-row','data-lib':e.id,'aria-pressed':on?'true':'false'},
            el('span',{class:'qlb-rt'},el('b',null,e.title||KN[e.kind]||e.mat||'เอกสาร'),el('small',null,label(e)),el('small',null,(e.files||[]).length?(e.files.length+' ไฟล์'):'ไม่มีไฟล์')),
            el('span',{style:'display:flex;flex-direction:column;align-items:flex-end;gap:4px'},pill(e.status),el('small',null,on?'เลือกแล้ว':'เลือก')));
          r.addEventListener('click',function(){if(picked[e.id]){delete picked[e.id];if(o.onUnpick)o.onUnpick(e.id)}else{picked[e.id]=1;if(o.onPick)o.onPick(e)}draw()});return r}
        if(mats.length)box.appendChild(el('div',{class:'qlb-sec'},'ตรงกับแบบฟอร์มนี้ ('+matsFor(o.formId).join(', ')+')'));
        if(mats.length&&!a.length)box.appendChild(el('p',{class:'qlb-empty'},'ยังไม่มีเอกสารของวัสดุนี้ในคลัง'));
        a.forEach(function(e){box.appendChild(row(e))});
        if(rest.length){
          if(mats.length&&!showAll&&!v){var t=el('button',{type:'button',class:'qlb-btn','data-k':'all'},'แสดงเอกสารอื่นในคลัง ('+rest.length+')');t.addEventListener('click',function(){showAll=true;draw()});box.appendChild(t)}
          else{if(mats.length)box.appendChild(el('div',{class:'qlb-sec'},'เอกสารอื่นในคลัง'));rest.forEach(function(e){box.appendChild(row(e))})}}
        if(!rows.length)box.appendChild(el('p',{class:'qlb-empty'},'คลังของโครงการนี้ยังไม่มีเอกสาร · กด “เพิ่มเอกสารใหม่เข้าคลัง”'));
        var done=el('button',{type:'button',class:'qlb-btn pri','data-k':'done'},'เสร็จ');done.addEventListener('click',close);box.appendChild(done)}
      function load(){avail(o.key).then(function(a){if(!a.ok){box.textContent='';msg(a.why);nb.disabled=true;return}if(a.why)msg(a.why);
        return list(o.key).then(function(l){rows=l;draw()})}).catch(function(er){msg(human(er))})}
      var t;q.addEventListener('input',function(){clearTimeout(t);t=setTimeout(draw,120)});
      nb.addEventListener('click',function(){editor({key:o.key,preset:{kind:kindFor(o.docKey,o.docLabel),mat:matsFor(o.formId)[0]||'',title:o.docLabel||''},flash:o.flash,
        onSave:function(e){picked[e.id]=1;if(o.onPick)o.onPick(e);load()}})});
      load();
    },'qlb-pick')}

  /** read-only / edit view of one entry. o = {key, entry, canEdit, canReview, openReport(id), onChange, flash} */
  function detail(o){var e=o.entry;
    return modal(e.title||KN[e.kind]||'เอกสาร',function(b,close,msg){
      var kv=function(k,v){return v?el('div',{class:'qlb-sm'},el('b',{style:'color:var(--t)'},k+': '),v):null};
      b.append(el('div',null,pill(e.status)),kv('ชนิดเอกสาร',KN[e.kind]),kv('วัสดุ',e.mat),kv('ล็อต / เลขใบส่ง',e.lot),kv('ผู้ผลิต / ผู้จำหน่าย',e.maker),kv('วันรับเข้า',fmtD(e.recv)),kv('หมายเหตุ',e.note),
        e.src==='mr'?el('p',{class:'qlb-sm',style:'margin:0'},'จากบันทึกตรวจรับวัสดุ · แก้ไขที่ตัวบันทึก'):null);
      var fs=el('div',{class:'qlb-files'});(e.files||[]).forEach(function(f,i){fs.appendChild(fileBtn(f,i))});if(!(e.files||[]).length)fs.appendChild(el('span',{class:'qlb-sm'},'ไม่มีไฟล์'));
      b.append(el('div',{class:'qlb-sec'},'ไฟล์'),fs);
      var used=usedIn(e.id),ul=el('div',{style:'display:flex;flex-direction:column;gap:6px','data-k':'used'});
      b.append(el('div',{class:'qlb-sec'},'ใช้ในรายงาน ('+used.length+')'),ul);
      used.forEach(function(r){var x=el('button',{type:'button',class:'qlb-row','data-report':r.id},el('span',{class:'qlb-rt'},el('b',null,r.title),el('small',null,fmtD(r.date))));
        x.addEventListener('click',function(){close();if(o.openReport)o.openReport(r.id)});ul.appendChild(x)});
      if(!used.length)ul.appendChild(el('span',{class:'qlb-sm'},online()?'ยังไม่มีรายงานของทีมในโครงการนี้ (ที่คุณเห็นได้) ที่อ้างถึงเอกสารนี้':'ยังไม่มีรายงานในเครื่องนี้ที่อ้างถึงเอกสารนี้'));
      var acts=el('div',{class:'qlb-acts'});
      if(e.src==='mr'){var om=el('button',{type:'button',class:'qlb-btn pri'},'เปิดบันทึกตรวจรับวัสดุ');om.addEventListener('click',function(){close();var F=window.__qcForms;if(F&&F.openDoc)F.openDoc(e.doc)});acts.appendChild(om)}
      else{
        if(o.canEdit!==false){var del=el('button',{type:'button',class:'qlb-btn danger','data-k':'del'},U.ic('trash',18),'ลบออกจากคลัง');
          del.addEventListener('click',function(){U.ask({title:'ลบ “'+(e.title||KN[e.kind])+'” ออกจากคลัง?',text:used.length?'รายงานที่อ้างถึงแล้ว '+used.length+' ฉบับยังเก็บชื่อเอกสารและเปิดไฟล์ได้ แต่เลือกเอกสารนี้ใหม่ไม่ได้อีก':'เลือกเอกสารนี้ในรายงานไม่ได้อีก',ok:'ลบออกจากคลัง'}).then(function(y){if(!y)return;
            remove(o.key,e.id).then(function(){close();if(o.onChange)o.onChange('del')},function(er){msg(human(er))})})});acts.appendChild(del);
          var ed=el('button',{type:'button',class:'qlb-btn pri','data-k':'edit'},U.ic('pencil',18),'แก้ไข');
          ed.addEventListener('click',function(){close();editor({key:o.key,entry:e,flash:o.flash,onSave:function(){if(o.onChange)o.onChange('edit')}})});acts.appendChild(ed)}}
      b.appendChild(acts);
    },'qlb-detail')}

  /* ---------- #/docs/matlib page in the app shell (pwa-app-docs.js hands over) ---------- */
  var FILT={m:'',q:''};
  function page(A,openId){
    var M=A.M,pj=(M.projects||[]).filter(function(p){return p.id===M.project})[0],key=keyFor(pj&&pj.name);
    var addB=el('button',{type:'button',class:'qa-btn pri sm',id:'qlb-add'},A.ic('plus',18),'เพิ่มเอกสาร');
    A.mainEl.appendChild(A.header('คลังเอกสารวัสดุ','ใบรับรอง · ผลทดสอบ · อนุมัติวัสดุ · ใช้ซ้ำในหลายรายงาน',{back:'#/docs',right:[addB]}));
    var sc=A.scroller(),pad=el('div',{class:'qa-pad qlb-page'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    var info=el('div'),bar=el('div',{class:'qa-chips',role:'tablist','aria-label':'กรองตามวัสดุ',style:'flex-wrap:wrap'}),q=el('input',{type:'search',class:'qdc-q','aria-label':'ค้นหาในคลัง',placeholder:'ค้นหา ชื่อ / ล็อต / ผู้ผลิต',value:FILT.q,style:'min-height:44px;font-size:16px;width:100%'}),box=el('div',{class:'qdc-rows'});
    pad.append(info,q,bar,box);box.appendChild(el('p',{class:'qa-empty'},'กำลังโหลด…'));
    var rows=[],can=A.ONLINE?A.can('ins_create')||A.can('sm_submit'):true;
    if(!can)addB.hidden=true;
    function flash(t){A.flash(t)}
    function draw(){bar.textContent='';box.textContent='';
      var ms={};rows.forEach(function(e){if(e.mat)ms[e.mat]=(ms[e.mat]||0)+1});
      [['','ทั้งหมด '+rows.length]].concat(Object.keys(ms).sort().map(function(m){return [m,m+' '+ms[m]]})).forEach(function(c){
        var b=el('button',{type:'button',role:'tab',class:'qa-chip','aria-selected':FILT.m===c[0]?'true':'false','data-mat':c[0]||'all',style:'min-height:44px'},c[1]);b.addEventListener('click',function(){FILT.m=c[0];draw()});bar.appendChild(b)});
      var v=FILT.q.trim().toLowerCase(),shown=rows.filter(function(e){return (!FILT.m||e.mat===FILT.m)&&(!v||[label(e),e.note].join(' ').toLowerCase().indexOf(v)>=0)});
      shown.forEach(function(e){var n=usedIn(e.id).length,st=ST[e.status||'']||ST[''];
        var r=el('button',{type:'button',class:'qa-task qdc-row qlb-item','data-lib':e.id,style:'border-left-color:'+(st[1]==='ok'?'var(--qa-grn)':st[1]==='bad'?'var(--qa-red)':'var(--qa-bd)')},
          el('span',{class:'qdc-l1'},el('b',{class:'qdc-no'},e.title||KN[e.kind]||e.mat||'เอกสาร'),el('span',{class:'qa-pill qa-p-'+st[1]},st[0])),
          el('span',{class:'qdc-t'},label(e)),el('span',{class:'m'},[(e.files||[]).length+' ไฟล์',n?'ใช้ใน '+n+' รายงาน':'',e.src==='mr'?'จากบันทึกตรวจรับวัสดุ':''].filter(Boolean).join(' · ')));
        r.addEventListener('click',function(){show(e)});box.appendChild(r)});
      if(!shown.length)box.appendChild(el('p',{class:'qa-empty'},rows.length?'ไม่มีเอกสารที่ตรงกับตัวกรอง':'ยังไม่มีเอกสารในคลัง · กด “เพิ่มเอกสาร” ด้านบน หรือแนบไฟล์จากแบบฟอร์มตรวจเฉพาะงาน'))}
    function show(e){detail({key:key,entry:e,flash:flash,canEdit:!A.ONLINE||e.by===A.myId()||A.can('sm_review'),openReport:function(id){A.openDoc(id)},
      onChange:function(k){flash(k==='del'?'ลบออกจากคลังแล้ว · รายงานที่อ้างถึงยังเก็บชื่อเอกสารไว้':'บันทึกแล้ว');load()}})}
    function load(){avail(key).then(function(a){info.textContent='';
      if(!a.ok){box.textContent='';info.appendChild(el('div',{class:'qa-note warn',role:'status'},a.why));addB.hidden=true;return}
      if(a.why)info.appendChild(el('div',{class:'qa-note info',role:'status'},a.why));
      return list(key).then(function(l){if(!box.isConnected)return;rows=l;draw();
        if(openId){var x=rows.filter(function(e){return e.id===openId})[0];openId=null;if(x)show(x)}})}).catch(function(er){flash(human(er))})}
    var t;q.addEventListener('input',function(){FILT.q=q.value;clearTimeout(t);t=setTimeout(draw,150)});
    addB.addEventListener('click',function(){editor({key:key,flash:flash,onSave:function(){flash('เพิ่มเข้าคลังแล้ว');load()}})});
    load();
  }

  window.QCLIB={KINDS:KINDS,MATS:MATS,MIN:MIN,keyFor:keyFor,avail:avail,list:list,cached:cached,add:add,update:update,remove:remove,upload:upload,open:open,
    label:label,usedIn:usedIn,matsFor:matsFor,kindFor:kindFor,picker:picker,editor:editor,detail:detail,page:page,_pathToId:pathToId,_idToPath:idToPath};
})();
