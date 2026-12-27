/* The bar on the report form (send, ⋯ menu) and the form picker. It drives the form only through its existing
   buttons, so documents, hashes and the send/receive format are untouched. */
(function(){
  'use strict';
  var U=window.QCU;  /* shared helpers: pwa-util.js */
  var $=U.$,ls=U.ls,lsSet=U.lsSet,el=U.el;
  var FORMS=[{id:'qc-inspection',name:'แบบฟอร์มตรวจงานก่อสร้าง',sub:'งาน QC ตามมาตรฐาน'},{id:'safety',name:'แบบตรวจความปลอดภัย',sub:'นั่งร้าน · ราวกันตก · ประชุมก่อนเริ่มงาน'}];
  var FORM_K='qc-form',CODE_K='qc-code',NAME_K='qc-sender-name';
  var P={
    plus:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9 14h6"/>',
    folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    send:'<path d="M21 3 10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>',
    recheck:'<path d="M21 12a9 9 0 0 1-15.5 6.2"/><path d="M3 12A9 9 0 0 1 18.5 5.8"/><path d="M18 2v4h-4"/><path d="M6 22v-4h4"/><path d="m9 12 2 2 4-4"/>',
    copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    inbox:'<path d="M12 3v11"/><path d="m8 10 4 4 4-4"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    db:'<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/><path d="M4 11.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    trash:'<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/>',
    gear:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    back:'<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
    more:'<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    chev:'<path d="m6 9 6 6 6-6"/>',
    pin:'<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    print:'<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>'
  };
  function icon(n){var s=document.createElement('span');s.className='qh-ic';s.setAttribute('aria-hidden','true');
    s.innerHTML='<svg viewBox="0 0 24 24" focusable="false">'+(P[n]||(window.QCU&&QCU.IP[n])||P.plus)+'</svg>';return s}
  /* I11: each form its own icon (custom forms: f.icon, chosen in the builder; default = document) */
  var FICON={'qc-inspection':'clipboard-check',safety:'hard-hat',daily:'calendar-days',pour:'truck',material:'package',waterproof:'droplet',scaffold:'construction',pressure:'gauge',elec:'zap',handover:'door-open'};
  function formIcon(f){return (f&&(f.icon||FICON[f.id]))||'doc'}

  var CSS=[
    '.qh-lbl{font-size:.78rem;color:var(--muted);letter-spacing:.02em;margin-bottom:4px;display:block}',
    '.qh-ic svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;display:block}',
    'body.qc-home-on{overflow:hidden}',
    '.qh-grp{display:flex;flex-direction:column;gap:2px;margin:10px 0 0;padding:10px 12px;border-radius:6px;background:var(--surface);border:1px solid var(--line);border-left:5px solid var(--accent)}',
    '.qh-grp[data-grp=record]{border-left-color:var(--muted)}.qh-grp b{font-size:16px}.qh-grp span{font-size:13px;color:var(--muted);line-height:1.4}',
    /* form page bar */
    '#qc-formbar{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:8px;background:var(--bg);padding:8px 0;border-bottom:1px solid var(--line)}',
    '#qc-formbar .qf-t{flex:1;min-width:0;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#qc-formbar #qf-send{margin-left:auto}@media (max-width:560px){#qc-formbar .qf-t{display:none}}',
    '#qc-formbar .btn{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}',
    '#qc-formbar .qh-ic svg{width:18px;height:18px}',
    '.qf-menu{position:absolute;right:0;top:100%;margin-top:4px;min-width:220px;padding:6px;background:var(--surface);border:1px solid var(--line);border-radius:6px;z-index:25;box-shadow:0 8px 24px rgba(0,0,0,.18);display:flex;flex-direction:column;gap:4px}',
    '.qf-menu button{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;border:0;border-radius:6px;background:transparent;color:var(--fg);font:inherit;text-align:left;cursor:pointer}',
    '.qf-menu button:hover{background:var(--bg)}.qf-menu button.danger{color:var(--bad)}.qf-menu button.armed{background:var(--bad-bg);font-weight:600}',
    'body.qc-hub .rb-top .rb-actions{display:none!important}',
    /* sheet */
    '#qh-sheet{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center;padding:0}',
    '#qh-sheet .qh-card{width:100%;max-width:520px;max-height:90vh;overflow:auto;background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:0;padding:0 max(16px,env(safe-area-inset-left,0px)) max(18px,env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:12px}',
    '@media (min-width:700px){#qh-sheet{align-items:center}#qh-sheet .qh-card{border-radius:6px}}',
    '#qh-sheet h2{position:sticky;top:0;z-index:1;margin:0 -16px;padding:14px 16px;background:#0B1F3A;color:#fff;font-size:1.25rem;font-weight:600}',
    '.qh-big{display:flex;align-items:center;gap:12px;min-height:56px;padding:0 14px;border:1px solid var(--line);background:var(--bg);color:var(--fg);border-radius:6px;font:inherit;text-align:left;cursor:pointer}',
    '.qh-big small{display:block;color:var(--muted);font-size:.78rem}',
    '.qh-kv{font-size:.85rem;color:var(--muted);overflow-wrap:anywhere}',
    '.qh-record-only{font-size:.85rem;font-weight:600;color:#93370d;background:#fffaeb;border:1px solid #fedf89;border-radius:6px;padding:8px 10px}'
  ].join('');

  var view='home',libFromHome=false,wrap,formbar,notes=[],sheet,menuEl,armT;

  function click(sel){var b=$(sel);if(b)b.click();return !!b}
  function curId(){return window.__qcForm&&window.__qcForm.cur&&window.__qcForm.cur()}
  /* actions go through index.html's __qcActions (no hidden-button clicks, no timer window);
     the library list is the only place where the user picks later, so it is tracked by open/close, not by time */
  function A(){return window.__qcActions}
  function run(name,arg){
    var a=A();if(!a)return Promise.resolve(false);
    return a[name](arg).then(function(ok){if(ok){closeSheet();goForm();if(name==='newRecord'){var f=$('#m-docno');if(f&&!(window.matchMedia&&matchMedia('(pointer:coarse)').matches))f.focus({preventScroll:true})}   /* I1 */}return ok});
  }
  function openList(){libFromHome=true;var a=A();if(a)a.openList();else click('#btn-list')}

  /* ---------- navigation ---------- */
  function applyHome(){
    view='home';document.body.classList.add('qc-home-on');
    if(wrap){wrap.inert=true;wrap.setAttribute('aria-hidden','true')}
    closeMenu();
  }
  function applyForm(){
    view='form';document.body.classList.remove('qc-home-on');
    if(wrap){wrap.inert=false;wrap.removeAttribute('aria-hidden')}
    window.scrollTo(0,0);
  }
  function goForm(){
    if(view==='form')return;
    if(popWait){afterPop=function(){try{history.pushState({qc:'form'},'')}catch(e){}};applyForm();return}   /* a closed sheet is still stepping back */
    try{history.pushState({qc:'form'},'')}catch(e){}
    applyForm();
  }
  function goHome(){
    if(view==='home')return;
    if(popWait){afterPop=goHome;return}
    var st=null;try{st=history.state}catch(e){}
    if(st&&st.qc==='form'){try{history.back();return}catch(e){}}
    applyHome();
  }
  window.addEventListener('popstate',function(e){
    if(popWait){popWait=false;var f=afterPop;afterPop=null;if(f)f();return}      /* our own step back after closing a sheet */
    if(sheet){dropSheet();sheetPushed=false;return}                               /* phone back button closes the open sheet, nothing else */
    var s=e.state;if(s&&s.qc==='form')applyForm();else applyHome();
  });

  /* ---------- home content ---------- */


  function openFile(){closeSheet();openList();var f=$('#bk-file');if(f)f.click()}

  function build(){
    var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
    wrap=$('.wrap');
    document.body.classList.add('qc-hub');
    /* form bar */
    var title=el('div',{class:'qf-t',id:'qf-title'},'');
    var send=el('button',{type:'button',class:'btn primary',id:'qf-send'},icon('send'),window.__ONLINE?'ส่งคนนอก':'ส่งเอกสาร');
    send.addEventListener('click',function(){click('#btn-send')});
    var more=el('button',{type:'button',class:'btn',id:'qf-more','aria-haspopup':'menu','aria-expanded':'false','aria-label':'เมนูเพิ่มเติม'},icon('more'));
    more.addEventListener('click',function(e){e.stopPropagation();menuEl?closeMenu():openMenu(more)});
    formbar=el('div',{id:'qc-formbar',class:'noprint'},title,send,more);
    if(wrap)wrap.insertBefore(formbar,wrap.firstChild);
    document.addEventListener('click',function(e){if(menuEl&&!menuEl.contains(e.target))closeMenu()});
    document.addEventListener('keydown',function(e){
      if(e.key!=='Escape')return;
      if(sheet){closeSheet();return}
      if(menuEl)closeMenu();
    });

    /* mirror status text; a document opened/created from the library list (opened from home) moves to the form */
    var NAVT={open:1,'new':1,dup:1,followup:1},navSeen=false;
    document.addEventListener('qc-action',function(e){
      var d=(e&&/** @type {CustomEvent} */(e).detail)||{};
      if(d.type==='list-close'){setTimeout(function(){libFromHome=false},0);return}   /* open/new fire right after the list closes */
      if(view==='home'&&libFromHome&&NAVT[d.type]){libFromHome=false;navSeen=true;closeSheet();goForm()}
    });
    var ct=$('#curtitle');
    function syncTitle(){var t=((ct&&ct.textContent)||'').replace(/\s*\(ยังไม่ได้บันทึก\)\s*$/,'');title.textContent=t||'ฉบับยังไม่ตั้งชื่อ'}
    if(ct)new MutationObserver(syncTitle).observe(ct,{childList:true,characterData:true,subtree:true});
    syncTitle();

    /* the install card and backup reminder belong on the data page, not on top of a report */
    var tries=0,iv=setInterval(function(){
      ['#qc-installcard','#qc-bar'].forEach(function(q){var n=$(q);if(n&&notes.indexOf(n)<0){notes.push(n);n.remove()}});
      if(notes.length>1||++tries>40)clearInterval(iv);
    },100);
    try{history.replaceState({qc:'home'},'')}catch(e){}
    applyHome();
  }

  /* ---------- form-page menu ---------- */
  function openMenu(anchor){
    closeMenu();
    var lib=el('button',{type:'button',role:'menuitem'},icon('folder'),'ไปที่คลังเอกสาร');
    lib.addEventListener('click',function(){closeMenu();openList()});
    var del=el('button',{type:'button',role:'menuitem',class:'danger'},icon('trash'),'ย้ายไปถังขยะ');
    QCU.arm(del,{armed:'กดอีกครั้งเพื่อยืนยัน',onConfirm:function(){
      closeMenu();
      var a=A();if(a)a.trashCurrent().then(function(ok){if(ok){goHome()}});
    }});
    /* 8.1, optional: kept in this menu so the main flow stays the same */
    var Pl=window.__qcPlan,pm=Pl?el('button',{type:'button',role:'menuitem',id:'qf-plan'},icon('pin'),'ระบุตำแหน่งบนแบบแปลน (ไม่บังคับ)'):null;
    if(pm)pm.addEventListener('click',function(){closeMenu();Pl.open()});
    var pp=Pl?el('button',{type:'button',role:'menuitem',id:'qf-planprint'},icon('print'),'พิมพ์แผ่นแผนผังสำหรับช่าง (A3)'):null;
    if(pp)pp.addEventListener('click',function(){closeMenu();Pl.print(false)});
    /* every action on this document in one place (P3-9) */
    function mi(id,ic,label,fn){var b=el('button',{type:'button',role:'menuitem',id:id},icon(ic),label);b.addEventListener('click',function(){closeMenu();fn()});return b}
    var dup=mi('qf-dup','copy','ทำสำเนาเป็นฉบับใหม่',function(){run('dupRecord')});
    var fu=mi('qf-follow','recheck','ตรวจรอบใหม่จากรายการค้าง',function(){run('followUp')});
    var snd=$('#btn-send')?mi('qf-sendm','send',window.__ONLINE?'ส่งให้คนนอกโครงการ':'ส่งเอกสาร (ZIP)',function(){click('#btn-send')}):null;
    var B=window.__qcBin,bn=B?mi('qf-bin','trash','รายการที่ถูกลบ ('+B.count()+')',function(){B.open()}):null;   /* deleted items/photos of this document */
    menuEl=el('div',{class:'qf-menu',role:'menu'},dup,fu,snd,pm,pp,bn,lib,del);
    formbar.appendChild(menuEl);anchor.setAttribute('aria-expanded','true');
  }
  function closeMenu(){
    if(menuEl){menuEl.remove();menuEl=null}clearTimeout(armT);
    var m=$('#qf-more');if(m)m.setAttribute('aria-expanded','false');
  }

  /* ---------- "สร้างรายงาน": pick a form ---------- */
  /* opts.formsFirst: from the "รายงานแบบอื่น" tile — straight to the ready-made forms (creating is the usual
     reason on site), with the saved ones one tap away (review 9.2: 2 taps before typing instead of 3) */
  function openPicker(opts){
    opts=opts||{};
    var F=window.__qcForms,nodes=[];
    function grp(t){return el('div',{class:'qh-lbl',style:'margin:4px 0 -4px'},t)}
    function original(f){
      return big(formIcon(f),f.name,f.sub||'',function(){lsSet(FORM_K,f.id);closeSheet();run('newRecord')});
    }
    if(F&&opts.formsFirst){
      var lib=el('button',{type:'button',class:'btn',id:'qh-forms-lib',style:'min-height:48px'},'ดูรายงานแบบอื่นที่ทำไว้'+(opts.count?' ('+opts.count+' ฉบับ)':''));
      lib.addEventListener('click',function(){closeSheet();F.library()});nodes.push(lib);
    }
    var WFS=window.QCWF;
    /* P1-8: one "+ สร้าง", two plain groups — inspections someone has to fix, and records kept as evidence */
    function bigGroup(k,t,sub){return el('div',{class:'qh-grp','data-grp':k,role:'heading','aria-level':'3'},el('b',null,t),el('span',null,sub))}
    if(!opts.formsFirst)nodes.push(bigGroup('inspect','ตรวจงาน · มีคนตามแก้','ข้อที่ไม่ผ่านมอบหมายผู้แก้ ตามแก้ ตรวจซ้ำ ลงนาม และปลดจุดหยุดตรวจในแผนงาน'));
    if(!opts.formsFirst&&WFS){
      /* design r3 10.4: work-specific forms first, by work group (each is the main form: assign, fix, recheck, sign) */
      nodes.push(el('div',{class:'qh-lbl qh-wfh',style:'margin:4px 0 -4px;font-weight:700;font-size:14px'},'ตรวจงานตามหมวด'));
      WFS.groups.forEach(function(g){var fs=WFS.forms.filter(function(f){return f.g===g[0]});if(!fs.length)return;
        nodes.push(el('div',{class:'qh-lbl','data-wfgroup':g[0],style:'margin:2px 0 -6px;font-size:13px'},g[1]));
        fs.forEach(function(f){var b=big(f.icon,f.title.replace(/^แบบฟอร์ม/,''),f.st.map(function(s){return s.l.split(':')[0]+' ('+s.pt+')'}).join(' · '),function(){lsSet(FORM_K,'wf:'+f.id);closeSheet();run('newRecord')});
          b.setAttribute('data-form','wf:'+f.id);nodes.push(b)})});
    }
    if(!opts.formsFirst){nodes.push(grp(WFS?'แบบฟอร์มหลัก (ทั่วไป · ตรวจงานพร้อมตรวจซ้ำ)':'แบบฟอร์มหลัก (ตรวจงานพร้อมตรวจซ้ำ)'));
    FORMS.forEach(function(f){var b=original(f);if(WFS&&f.id==='qc-inspection')b.querySelector('span:not(.qh-ic)').firstChild.textContent=f.name+' (ทั่วไป)';b.setAttribute('data-form',f.id);nodes.push(b)});}
    /* the record-only forms that a work form now covers move to the end (old documents still open from the library) */
    var OLD=WFS?{waterproof:1,pressure:1,elec:1,handover:1}:{};
    if(F){
      nodes.push(bigGroup('record','บันทึก · เก็บเป็นหลักฐาน','บันทึกและพิมพ์ PDF · ไม่มีการมอบหมายหรือตรวจซ้ำ (แบบฟอร์มที่สร้างเองอยู่ในกลุ่มนี้)'));
      nodes.push(grp('แบบฟอร์มสำเร็จรูป'));
      nodes.push(el('div',{class:'qh-record-only',role:'note'},'บันทึกอย่างเดียว · ไม่ส่งมอบหมายงาน ไม่มีตรวจซ้ำ (ถ้าต้องตามแก้ ใช้ “ตรวจงานก่อสร้าง” หรือส่งข้อที่ไม่ผ่านไปที่นั่น)'));
      nodes.push(el('div',{class:'qh-kv',style:'font-size:13px'},'ใช้บันทึกและพิมพ์ PDF · ข้อที่ไม่ผ่านส่งต่อไป “ตรวจงาน” เพื่อมอบหมายผู้แก้และตรวจซ้ำได้'));
      F.builtins.forEach(function(f){if(OLD[f.id])return;var b=big(formIcon(f),f.name,f.sub,function(){closeSheet();F.newDoc(f.id)});b.setAttribute('data-form',f.id);nodes.push(b)});
      var cs=F.customs();
      nodes.push(grp('แบบฟอร์มที่สร้างเอง'));
      if(!cs.length)nodes.push(el('div',{class:'qh-kv'},mayBuild()?'ยังไม่มี · สร้างจากวิเจ็ตสำเร็จรูป แล้วออกเป็น PDF ได้เหมือนแบบฟอร์มหลัก':'ยังไม่มี · ผู้ดูแลโครงการสร้างให้ได้'));
      cs.forEach(function(f){
        var b=big(formIcon(f),f.name,(f.sub||'')+' · '+f.widgets.length+' ส่วน',function(){closeSheet();F.newDoc(f.id)});b.setAttribute('data-form',f.id);b.style.flex='1';
        var ed=mayBuild()?el('button',{type:'button',class:'btn','aria-label':'แก้แบบฟอร์ม '+f.name},'แก้'):null;if(ed)ed.addEventListener('click',function(){closeSheet();F.builder(f.id)});
        nodes.push(el('div',{style:'display:flex;gap:8px;align-items:stretch'},b,ed));
      });
      if(mayBuild()){var mk=el('button',{type:'button',class:'btn primary',id:'qh-build'},'+ สร้างแบบฟอร์มเอง');
      mk.addEventListener('click',function(){closeSheet();F.builder(null)});
      nodes.push(mk)}
      var olds=F.builtins.filter(function(f){return OLD[f.id]});
      if(olds.length){nodes.push(grp('แบบฟอร์มเดิม (บันทึกอย่างเดียว)'));
        nodes.push(el('div',{class:'qh-kv',style:'font-size:13px'},'มีแบบฟอร์มตรวจตามหมวดแทนแล้ว (ด้านบน) · ใช้ต่อได้ถ้าต้องการบันทึกแบบเดิม'));
        olds.forEach(function(f){var b=big(formIcon(f),f.name,f.sub,function(){closeSheet();F.newDoc(f.id)});b.setAttribute('data-form',f.id);b.setAttribute('data-old','1');nodes.push(b)})}
    }
    openSheet(opts.formsFirst?'รายงานแบบอื่น · เลือกแบบฟอร์ม':'สร้าง · เลือกแบบฟอร์ม',nodes);
    var first=sheet&&sheet.querySelector('.qh-big');if(first)first.focus();
  }

  /* ---------- sheets ---------- */
  /* review (PLAN-MODAL-BACK): an open sheet has its own history step, so the phone's back button closes it */
  var sheetPushed=false,popWait=false,afterPop=null;
  function dropSheet(){if(sheet){sheet.remove();sheet=null}}
  /* review 3.1: building/editing forms only for people who run the project (offline: the phone's owner) */
  function mayBuild(){var A=window.__qcApp;return !A||!A.buildOn||A.buildOn()}
  function openSheet(title,nodes){
    dropSheet();
    if(!sheetPushed&&!popWait){try{history.pushState(Object.assign({},history.state||{},{qcSheet:1}),'');sheetPushed=true}catch(e){}}
    var card=el('div',{class:'qh-card',role:'dialog','aria-modal':'true','aria-label':title},el('h2',null,title));
    nodes.forEach(function(n){if(n)card.appendChild(n)});
    var close=el('button',{type:'button',class:'btn'},'ปิด');close.addEventListener('click',closeSheet);card.appendChild(close);
    sheet=el('div',{id:'qh-sheet'},card);
    sheet.addEventListener('mousedown',function(e){if(e.target===sheet)closeSheet()});
    document.body.appendChild(sheet);close.focus();
  }
  function closeSheet(){dropSheet();if(sheetPushed){sheetPushed=false;popWait=true;try{history.back()}catch(e){popWait=false}}}
  function big(ic,t,sub,fn){
    var b=el('button',{type:'button',class:'qh-big'},icon(ic),el('span',null,t,el('small',null,sub||'')));
    b.addEventListener('click',fn);return b;
  }
  /* ---------- 8.4 dashboard: inspection -> corrective action, from the documents on this device ---------- */
  /* where each kind of data lives (the review's main point: users must see what is and is not backed up / synced) */
  function coverage(){
    var ON=!!window.__ONLINE,sy=ON&&window.__qcSync?window.__qcSync():null,lb=+(ls('qc-last-backup')||0),lbIso=lb?new Date(lb).toISOString():'';
    var docs=window.__qcDocs?window.__qcDocs():[],changed=docs.filter(function(d){return !lb||(d.data.updatedAt||'')>lbIso}).length;
    var F=window.__qcForms,zn=window.QC&&QC.zonesAll?Object.keys(QC.zonesAll()).length:0;
    return Promise.all([F?F.listDocs():[],F?F.customs():[]]).then(function(r){
      var fd=r[0]||[],cf=r[1]||[],fch=fd.filter(function(d){return !lb||(d.updatedAt||'')>lbIso}).length,fs=sy&&sy.forms;
      var BK='อยู่ในไฟล์สำรอง และส่งเอกสารได้';
      var rows=[
        ['ฉบับตรวจงาน รูป ลายเซ็น หมุดบนแบบ',docs.length,ON?('ซิงก์ขึ้นเซิร์ฟเวอร์'+(sy&&sy.pending?' · รอส่ง '+sy.pending+' รายการ':' ครบแล้ว')):'ในเครื่องนี้ · '+BK,ON?!(sy&&sy.pending):true],
        ['รายงานแบบอื่น (ประจำวัน ใบขอเท ฯลฯ)',fd.length,ON?(fs&&fs.ready?('ซิงก์ขึ้นเซิร์ฟเวอร์'+(fs.pending?' · รอส่ง '+fs.pending:' ครบแล้ว')):'ในเครื่องนี้เท่านั้น ยังไม่ซิงก์ ('+((fs&&fs.why)||'เซิร์ฟเวอร์ยังไม่เปิดส่วนนี้')+') · สำรองด้วยไฟล์'):'ในเครื่องนี้ · '+BK,ON?!!(fs&&fs.ready&&!fs.pending):true],
        ['แบบฟอร์มที่สร้างเอง',cf.length,ON&&fs&&fs.ready?'แชร์ให้ทีมในโครงการผ่านเซิร์ฟเวอร์':'ในเครื่องนี้ · อยู่ในไฟล์สำรอง · แชร์ให้ทีมด้วยไฟล์แบบฟอร์ม',true],
        ['รายชื่อโซน / ชั้นของโครงการ',zn,'ในเครื่องนี้ · อยู่ในไฟล์สำรอง',true],
        ['การตั้งค่าเครื่อง (ชื่อผู้ส่ง รหัสเลขที่ กรอกเร็ว)','','ในเครื่องนี้เท่านั้น ไม่ต้องสำรอง',true]
      ];
      return {rows:rows,lb:lb,changed:changed+fch,online:ON};
    });
  }
  /* offline -> online from inside the app (installed apps have no address bar to add ?mode=online) */
  /* item 29: demo mode entry / exit */

  function boot(){
    if(!$('.wrap')||!$('#status')){setTimeout(boot,50);return}
    build();
    /* item 25: start a report with the form used last, skipping the picker (one tap) */
    window.__qcHome={lastForm:function(){var id=ls(FORM_K)||'',w=id.indexOf('wf:')===0&&window.QCWF?window.QCWF.get(id.slice(3)):null;if(w)return {id:id,name:w.title};return FORMS.filter(function(f){return f.id===id})[0]||null},quick:function(){if(!ls(FORM_K))return false;run('newRecord');return true},start:function(id){if(!id)return false;lsSet(FORM_K,id);run('newRecord');return true},go:function(v){v==='form'?goForm():goHome()},view:function(){return view},picker:openPicker,coverage:coverage,notes:notes,importZip:openFile,send:function(){click('#btn-send')}};
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
