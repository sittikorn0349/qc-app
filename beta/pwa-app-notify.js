/* My tasks, notifications, search
   Split out of pwa-app.js: the shell hands this module a context A (its helpers, and getters for shared state:
   M, W, mainEl, asideEl, ONLINE, route, root, liveFeed, sticky); the module returns what the shell uses from it. Loaded before pwa-app.js. */
window.QAnotify=function(A){
  'use strict';
  var VIEWS=A.VIEWS,avatar=A.avatar,chById=A.chById,docTitle=A.docTitle,el=A.el,fmtDay=A.fmtDay,fmtTime=A.fmtTime,header=A.header,ic=A.ic,myId=A.myId,planTasksMine=A.planTasksMine,roleLine=A.roleLine,scroller=A.scroller,stSet=A.stSet,taskCard=A.taskCard,tasks=A.tasks;
  /* ---------- view: my tasks (M5 / D-MyTasks) ---------- */
  VIEWS.tasks=function(tab){
    stSet('tasks');
    var t=tasks();tab=tab||(t.fix.length?'fix':t.re.length?'re':t.mine.length||!t.none.length?'mine':'none');
    var me=A.M.me||{};
    var hd=el('header',{class:'qa-hd qa-navy',style:'flex-direction:column;align-items:stretch;gap:10px;padding:14px 16px'});
    hd.append(el('div',{style:'display:flex;align-items:center;gap:10px'},avatar(me.id,me.name),el('div',{class:'qa-tt'},el('h2',null,'งานของฉัน'),el('div',{class:'qa-sub'},(me.name||'')+' · '+roleLine()))));
    var kp=el('div',{class:'qa-kpis'});
    [[t.late.length,'เลยกำหนด','#FF9C94','late'],[t.re.length,'รอฉันตรวจซ้ำ','#9CCBFF','re'],[t.fix.length,'ฉันต้องแก้','#FFD08A','fix']].concat(t.none.length?[[t.none.length,'ยังไม่มอบหมาย','#E0E7F0','none']]:[]).forEach(function(k){kp.appendChild(el('a',{href:'#/tasks/'+k[3],'aria-current':tab===k[3]?'true':null,class:'qa-kpi',style:'background:rgba(255,255,255,'+(tab===k[3]?'.22':'.1')+');border:0;color:#fff;text-decoration:none'},el('b',{style:'color:'+k[2]},String(k[0])),el('span',{style:'color:#C9D6E6'},k[1])))});
    hd.appendChild(kp);A.mainEl.appendChild(hd);
    var TABS=[['fix','ฉันต้องแก้',t.fix],['re','รอตรวจซ้ำ',t.re],['req','ใบขอตรวจ',t.req],['mine','ติดตามที่มอบ',t.mine],['late','เลยกำหนด',t.late],['none','ยังไม่มอบหมาย',t.none],['plan','งานในแผน',null]];
    var tl=el('div',{class:'qa-chips',role:'tablist','aria-label':'ประเภทงาน',style:'padding:10px 12px;background:var(--qa-card);border-bottom:1px solid var(--qa-bd)'});
    TABS.forEach(function(x){var a=el('a',{role:'tab',class:'qa-chip',href:'#/tasks/'+x[0],'aria-selected':tab===x[0]?'true':'false'},x[1]+(x[2]?' '+x[2].length:''));tl.appendChild(a)});
    A.mainEl.appendChild(tl);
    /* the chosen tab is always on screen (review #7) */
    requestAnimationFrame(function(){var on=tl.querySelector('[aria-selected="true"]');if(on&&on.scrollIntoView)on.scrollIntoView({inline:'center',block:'nearest'})});
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    pad.appendChild(el('h3',{style:'margin:0;font-size:15px'},(TABS.filter(function(x){return x[0]===tab})[0]||['',''])[1]));
    if(tab==='plan'){planTasksMine(pad);return}
    if(tab==='req'){
      if(!A.ONLINE){pad.appendChild(el('p',{class:'qa-empty'},'ใบขอตรวจใช้ได้ในโหมดออนไลน์ (โฟร์แมนขอ → QC รับนัด)'));return}
      var nb=el('button',{type:'button',class:'qa-btn pri'},ic('plus',18),'ขอตรวจงาน');nb.addEventListener('click',function(){window.__qcOnline.requestForm({})});pad.appendChild(nb);
      t.req.forEach(function(r){var c=r.status==='requested'?'var(--qa-ora)':'var(--qa-blu)';
        var a=el('button',{type:'button',class:'qa-task',style:'border-left-color:'+c},el('span',{class:'qa-pill '+(r.status==='requested'?'qa-p-fix':'qa-p-re')},r.status==='requested'?'รอรับนัด':'รับนัดแล้ว'),el('b',null,r.title),
          el('span',{class:'m'},el('span',null,r.inspector_id===myId()?'ขอโดย '+A.W.nameOf(r.requested_by):'ผู้ตรวจ '+A.W.nameOf(r.inspector_id)),el('span',null,fmtDay(r.scheduled_at)+' '+fmtTime(r.scheduled_at))));
        a.addEventListener('click',function(){window.__qcOnline.tasks('req')});pad.appendChild(a)});
      if(!t.req.length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีใบขอตรวจที่ค้าง'));return;
    }
    var list=/** @type {any[]} */((TABS.filter(function(x){return x[0]===tab})[0]||[])[2]||[]);
    list.forEach(function(x){pad.appendChild(taskCard(x))});
    if(!list.length)pad.appendChild(el('p',{class:'qa-empty'},{fix:'ไม่มีงานแก้ที่มอบให้คุณ',re:'ไม่มีรายการรอตรวจซ้ำ',mine:'ยังไม่ได้มอบงานแก้ให้ใคร',late:'ไม่มีงานเลยกำหนด',none:'ทุกรายการที่ต้องแก้มีผู้รับผิดชอบแล้ว'}[tab]||''));
  };

  /* ---------- view: notifications (M19) ---------- */
  VIEWS.noti=function(){
    A.mainEl.appendChild(header('แจ้งเตือน','เฉพาะสิ่งที่เกี่ยวกับคุณ',{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    var t=tasks(),rows=[];
    t.fix.forEach(function(x){rows.push([x,'มอบงานแก้ให้คุณ','var(--qa-ora)'])});
    t.re.forEach(function(x){rows.push([x,'แจ้งแก้แล้ว · รอคุณตรวจซ้ำ','#1F5FA8'])});
    t.late.forEach(function(x){rows.push([x,'เลยกำหนดแล้ว','var(--qa-red)'])});
    rows.forEach(function(r){pad.appendChild(taskCard(r[0],r[1]))});
    t.req.forEach(function(r){pad.appendChild(el('a',{class:'qa-task',href:'#/tasks/req',style:'border-left-color:#B26B00'},el('b',null,'ใบขอตรวจ: '+r.title),el('span',{class:'m'},el('span',null,A.W.nameOf(r.requested_by)),el('span',null,fmtDay(r.scheduled_at)))))});
    if(!pad.children.length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีอะไรใหม่ · งานที่มอบให้คุณ ผลตรวจซ้ำ และใบขอตรวจจะขึ้นที่นี่'));
    pad.appendChild(el('a',{class:'qa-row qa-card',href:'#/profile'},el('span',{class:'qa-ico'},ic('bell',20)),el('span',{class:'qa-rt'},el('b',null,'ตั้งค่าการแจ้งเตือนและ LINE'),el('span',null,'รับงานผ่าน LINE แม้ปิดแอป')),ic('chev',20)));
  };

  /* ---------- view: search across channels (M30 / D-Search) ---------- */
  VIEWS.search=function(q){
    q=q||'';
    A.mainEl.appendChild(header('ค้นหา','ทั้งโครงการ',{back:'#/'}));
    var inp=el('input',{type:'search',value:q,'aria-label':'ค้นหา',placeholder:'คำในรายการ ตำแหน่ง เลขที่ หรือข้อความ',style:'width:100%;min-height:52px;padding:0 14px;border-radius:8px;border:1px solid #C9D2DC;font-size:17px'});
    var box=el('div',{class:'qa-pad',style:'background:var(--qa-card);border-bottom:1px solid var(--qa-bd)'},inp);A.mainEl.appendChild(box);
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    function run(){
      var v=inp.value.trim().toLowerCase();pad.textContent='';if(!v){pad.appendChild(el('p',{class:'qa-empty'},'พิมพ์อย่างน้อย 1 คำ'));return}
      var hits=A.M.items.filter(function(x){return [x.it.chk,x.it.loc,x.it.note,docTitle(x.doc.data)].join(' ').toLowerCase().indexOf(v)>=0}).slice(0,60);
      pad.appendChild(el('div',{class:'qa-sec'},el('span',null,'รายการตรวจ ('+hits.length+')')));hits.forEach(function(x){pad.appendChild(taskCard(x,docTitle(x.doc.data)))});
      A.W.search(v).then(function(ms){if(!ms||!ms.length)return;pad.appendChild(el('div',{class:'qa-sec'},el('span',null,'ข้อความ ('+ms.length+')')));
        ms.forEach(function(m){var c=chById(m.channel_id);var a=el('a',{class:'qa-task',href:m.item_id?'#/c/'+encodeURIComponent(m.channel_id):'#/c/'+encodeURIComponent(m.channel_id),style:'border-left-color:#5B6B7F'},el('b',null,m.body),el('span',{class:'m'},el('span',null,(c?'#'+c.name:'')+' · '+A.W.nameOf(m.author)),el('span',null,fmtDay(m.created_at))));pad.appendChild(a)})});
    }
    var tmr;inp.addEventListener('input',function(){clearTimeout(tmr);tmr=setTimeout(run,200)});setTimeout(function(){inp.focus();if(q)run()},0);
  };

  return {};
};
