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
    var TABS=[['fix','ฉันต้องแก้',t.fix],['re','รอตรวจซ้ำ',t.re],['req','ใบขอตรวจ',t.req],['mine','ติดตามที่มอบ',t.mine],['late','เลยกำหนด',t.late],['none','ยังไม่มอบหมาย',t.none],['all','จุดค้างทั้งหมด',t.all]].concat(t.crit.length||tab==='crit'?[['crit','วิกฤต',t.crit]]:[]).concat([['plan','งานในแผน',null]]).concat(t.cube&&t.cube.length?[['cube','ผลกดคอนกรีต',t.cube]]:[]);   /* P3-14: วิกฤต opens from the Today page */
    var tl=el('div',{class:'qa-chips',role:'tablist','aria-label':'ประเภทงาน',style:'padding:10px 12px;background:var(--qa-card);border-bottom:1px solid var(--qa-bd)'});
    TABS.forEach(function(x){var a=el('a',{role:'tab',class:'qa-chip',href:'#/tasks/'+x[0],'aria-selected':tab===x[0]?'true':'false'},x[1]+(x[2]?' '+x[2].length:''));tl.appendChild(a)});
    A.mainEl.appendChild(tl);
    /* the chosen tab is always on screen (review #7) */
    requestAnimationFrame(function(){var on=tl.querySelector('[aria-selected="true"]');if(on&&on.scrollIntoView)on.scrollIntoView({inline:'center',block:'nearest'})});
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    pad.appendChild(el('h3',{style:'margin:0;font-size:15px'},(TABS.filter(function(x){return x[0]===tab})[0]||['',''])[1]));
    if(tab==='plan'){planTasksMine(pad);return}
    if(tab==='cube'){   /* A2: results to write in, due on the pour date + 7 / + 28 */
      (t.cube||[]).forEach(function(x){var n=x.c.next,late=n.late,a=el('button',{type:'button',class:'qa-task','data-cube':x.doc.id,style:'border-left-color:'+(late?'var(--qa-red)':'var(--qa-ora)')},
          el('span',{class:'qa-pill '+(late?'qa-p-bad':'qa-p-fix')},late?'เลยกำหนด':'รอผล '+n.age+' วัน'),el('b',null,'ผลกดคอนกรีต '+n.age+' วัน · '+((x.doc.data.meta||{}).docno||'')),
          el('span',{class:'m'},el('span',null,((x.doc.data.meta||{}).zone||'')+' · เท '+A.fmtDate(x.c.pour)),el('span',null,'ครบ '+A.fmtDate(n.due))));
        a.addEventListener('click',function(){Promise.resolve(A.openDoc(x.doc.id)).then(function(){setTimeout(function(){var e=document.getElementById('wf-cs');if(e)e.scrollIntoView({block:'center'})},400)})});pad.appendChild(a)});
      if(!(t.cube||[]).length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีผลกดคอนกรีตที่รอ'));return}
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
    /* P2-13: one hand — swipe left = assign, right = passed (undo for 5 s); the same as buttons for mouse / keyboard */
    var sw=list.map(function(x){return A.swipeCard(x,taskCard(x))});
    if(sw.some(function(n){return n.classList&&n.classList.contains('qs-item')}))pad.appendChild(el('p',{class:'qs-hint'},'ปัดซ้าย = มอบหมาย · ปัดขวา = ผ่าน (เลิกทำได้ 5 วินาที)'));
    sw.forEach(function(n){pad.appendChild(n)});
    if(!list.length){var em={fix:'ไม่มีงานแก้ที่มอบให้คุณ',re:'ไม่มีรายการรอตรวจซ้ำ',mine:'ยังไม่ได้มอบงานแก้ให้ใคร',late:'ไม่มีงานเลยกำหนด',none:'ทุกรายการที่ต้องแก้มีผู้รับผิดชอบแล้ว',crit:'ไม่มีจุดวิกฤตที่ค้าง'}[tab]||'';pad.appendChild(el('div',{class:'qa-happy',role:'status'},el('span',{class:'ic'+(/^ไม่มี/.test(em)?' ok':''),'aria-hidden':'true'},QCU.ic(/^ไม่มี/.test(em)?'check':'list',28)),el('b',null,em),/^ไม่มี/.test(em)?el('span',null,'เรียบร้อยดี · ไม่มีอะไรค้างในหมวดนี้'):null))}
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
    (t.cube||[]).filter(function(x){return x.c.next.due<=A.today()}).forEach(function(x){pad.appendChild(el('a',{class:'qa-task',href:'#/tasks/cube','data-cube':x.doc.id,style:'border-left-color:var(--qa-red)'},el('b',null,'ครบกำหนดผลกดคอนกรีต '+x.c.next.age+' วัน: '+((x.doc.data.meta||{}).docno||'')),el('span',{class:'m'},el('span',null,(x.doc.data.meta||{}).zone||''),el('span',null,'ครบ '+A.fmtDate(x.c.next.due)))))});
    t.req.forEach(function(r){pad.appendChild(el('a',{class:'qa-task',href:'#/tasks/req',style:'border-left-color:#B26B00'},el('b',null,'ใบขอตรวจ: '+r.title),el('span',{class:'m'},el('span',null,A.W.nameOf(r.requested_by)),el('span',null,fmtDay(r.scheduled_at)))))});
    if(!pad.children.length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีอะไรใหม่ · งานที่มอบให้คุณ ผลตรวจซ้ำ และใบขอตรวจจะขึ้นที่นี่'));
    pad.appendChild(el('a',{class:'qa-row qa-card',href:'#/profile'},el('span',{class:'qa-ico'},ic('bell',20)),el('span',{class:'qa-rt'},el('b',null,'ตั้งค่าการแจ้งเตือนและ LINE'),el('span',null,'รับงานผ่าน LINE แม้ปิดแอป')),ic('chev',20)));
  };

  /* ---------- view: search across channels (M30 / D-Search) ---------- */
  /* item 24 contract — one search over reports, check items, plan tasks, requests and messages.
   *  Filters combine (AND) and work with or without words: status, severity, zone, contractor, report date range.
   *  Ticked items (or all shown) export to Excel; the result list and the export always show the same items. */
  VIEWS.search=function(q){
    q=q||'';var F=A.lsJ('qa-sf:'+A.M.project,{st:'',sev:'',zone:'',firm:'',from:'',to:''}),picked={};
    A.mainEl.appendChild(header('ค้นหา','ทั้งโครงการ',{back:'#/'}));
    var inp=el('input',{type:'search',value:q,'aria-label':'ค้นหา',placeholder:'คำในรายการ ตำแหน่ง เลขที่ งานในแผน หรือข้อความ',style:'width:100%;min-height:52px;font-size:16px;padding:0 14px;border:1px solid var(--qa-bd);border-radius:12px'});
    function sel(key,label,opts){var s=el('select',{'aria-label':label,'data-f':key},el('option',{value:''},label+': ทั้งหมด'));opts.forEach(function(o){s.appendChild(el('option',{value:o[0]},o[1]))});s.value=F[key]||'';
      s.addEventListener('change',function(){F[key]=s.value;A.lsSJ('qa-sf:'+A.M.project,F);run()});return s}
    var zones=A.M.channels.filter(function(c){return c.kind==='zone'}).map(function(c){return [c.name,c.name]});
    var firms={};A.M.items.forEach(function(x){if(x.it.ct)firms[x.it.ct]=1});
    var fl=el('div',{class:'qa-sfilters'},
      sel('st','สถานะ',[['open','ค้างแก้'],['late','เลยกำหนด'],['re','รอตรวจซ้ำ'],['closed','ปิดงานแล้ว'],['ok','ผ่าน']]),
      sel('sev','ความรุนแรง',[['critical','วิกฤต'],['major','สำคัญ'],['minor','เล็กน้อย']]),
      zones.length?sel('zone','โซน',zones):null,
      Object.keys(firms).length?sel('firm','บริษัท',Object.keys(firms).map(function(f){return [f,(A.firmName&&A.firmName(f))||f]})):null);
    var from=el('input',{type:'date','aria-label':'ตั้งแต่วันที่ตรวจ','data-f':'from',value:F.from||''}),to=el('input',{type:'date','aria-label':'ถึงวันที่ตรวจ','data-f':'to',value:F.to||''});
    [from,to].forEach(function(d){d.addEventListener('change',function(){F[d.getAttribute('data-f')]=d.value;A.lsSJ('qa-sf:'+A.M.project,F);run()})});
    var clr=el('button',{type:'button',class:'qa-btn sm ghost'},'ล้างตัวกรอง');clr.addEventListener('click',function(){F={st:'',sev:'',zone:'',firm:'',from:'',to:''};A.lsSJ('qa-sf:'+A.M.project,F);fl.querySelectorAll('select').forEach(function(s){s.value=''});from.value=to.value='';run()});
    fl.append(el('label',{class:'qa-sdate'},'ตรวจตั้งแต่ ',from,' ถึง ',to),clr);
    var box=el('div',{class:'qa-pad',style:'background:var(--qa-card);border-bottom:1px solid var(--qa-bd);display:flex;flex-direction:column;gap:8px'},inp,fl);A.mainEl.appendChild(box);
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    var shown=[];
    function stOk(x){var k=x.st.k;switch(F.st){case '':return true;case 'open':return !!x.st.open;case 'late':return !!(x.st.open&&x.st.late);case 're':return k==='re';case 'closed':return k==='closed';case 'ok':return k==='ok';default:return true}}
    function itemOk(x,v){var d=String((x.doc.data.meta||{}).date||'');
      if(!stOk(x))return false;if(F.sev&&x.it.sev!==F.sev)return false;if(F.zone&&x.zone!==F.zone)return false;if(F.firm&&x.it.ct!==F.firm)return false;
      if(F.from&&d<F.from)return false;if(F.to&&d>F.to)return false;
      return !v||[x.it.chk,x.it.loc,x.it.note,x.it.cat,docTitle(x.doc.data),(x.doc.data.meta||{}).docno].join(' ').toLowerCase().indexOf(v)>=0}
    function anyFilter(){return Object.keys(F).some(function(k){return F[k]})}
    function run(){
      var v=inp.value.trim().toLowerCase();pad.textContent='';picked={};
      if(!v&&!anyFilter()){pad.appendChild(el('p',{class:'qa-empty'},'พิมพ์คำค้น หรือเลือกตัวกรองด้านบน'));shown=[];return}
      /* reports */
      if(v){var docs=A.M.docs.filter(function(d){var m=d.data.meta||{};return [m.docno,m.work,m.project,m.site,docTitle(d.data)].join(' ').toLowerCase().indexOf(v)>=0}).slice(0,20);
        if(docs.length){pad.appendChild(el('div',{class:'qa-sec'},el('span',null,'รายงาน ('+docs.length+')')));
          docs.forEach(function(d){var a=el('button',{type:'button',class:'qa-task','data-doc':d.id,style:'border-left-color:#2F5D9A;text-align:left'},el('b',null,docTitle(d.data)),el('span',{class:'m'},((d.data.meta||{}).date||'')+' · '+(d.data.items||[]).length+' รายการ'));
            a.addEventListener('click',function(){A.openDoc(d.id)});pad.appendChild(a)})}}
      /* check items, with selection → Excel */
      shown=A.M.items.filter(function(x){return itemOk(x,v)});
      var hd=el('div',{class:'qa-sec',style:'display:flex;gap:8px;align-items:center;flex-wrap:wrap'},el('span',{id:'qa-s-count'},'รายการตรวจ ('+shown.length+')'));
      if(shown.length){var all=el('button',{type:'button',class:'qa-btn sm ghost'},'เลือกทั้งหมด'),xb=el('button',{type:'button',class:'qa-btn sm',id:'qa-s-xlsx'},'Excel ทั้งหมดที่แสดง');
        all.addEventListener('click',function(){var on=Object.keys(picked).length<shown.length;pad.querySelectorAll('input[data-pick]').forEach(function(c){c.checked=on;if(on)picked[c.getAttribute('data-pick')]=1;else delete picked[c.getAttribute('data-pick')]});upd()});
        xb.addEventListener('click',exportSel);hd.append(all,xb)}
      pad.appendChild(hd);
      shown.slice(0,200).forEach(function(x){var key=x.doc.id+'|'+x.it.id,cb=el('input',{type:'checkbox','aria-label':'เลือกรายการนี้','data-pick':key});
        cb.addEventListener('change',function(){if(cb.checked)picked[key]=1;else delete picked[key];upd()});
        pad.appendChild(el('div',{class:'qa-srow'},cb,taskCard(x,docTitle(x.doc.data))))});
      if(shown.length>200)pad.appendChild(el('p',{class:'qa-empty'},'แสดง 200 รายการแรก · ส่งออก Excel ได้ครบ '+shown.length+' รายการ'));
      function upd(){var n=Object.keys(picked).length,b=document.getElementById('qa-s-xlsx');if(b)b.textContent=n?'Excel ที่เลือก ('+n+')':'Excel ทั้งหมดที่แสดง'}
      if(!v)return;
      /* plan tasks and requests */
      if(A.planOn())A.planData().then(function(D){var ts=D.ts.filter(function(t){return (t.name||'').toLowerCase().indexOf(v)>=0}).slice(0,15);if(!ts.length||!pad.isConnected)return;
        pad.appendChild(el('div',{class:'qa-sec'},el('span',null,'งานในแผน ('+ts.length+')')));ts.forEach(function(t){pad.appendChild(el('a',{class:'qa-task',href:'#/plan',style:'border-left-color:#7F56D9'},el('b',null,t.name),el('span',{class:'m'},(+t.pct||0)+'% · '+(+t.dur||0)+' วัน')))})}).catch(function(){});
      if(A.W.requests)Promise.resolve(A.W.requests()).then(function(rs){rs=(rs||[]).filter(function(r){return [r.title,r.loc,r.note].join(' ').toLowerCase().indexOf(v)>=0}).slice(0,15);if(!rs.length||!pad.isConnected)return;
        pad.appendChild(el('div',{class:'qa-sec'},el('span',null,'ใบขอตรวจ ('+rs.length+')')));rs.forEach(function(r){var b=el('button',{type:'button',class:'qa-task',style:'border-left-color:#DC6803;text-align:left'},el('b',null,r.title||''),el('span',{class:'m'},(r.loc||'')+' · '+(r.status||'')));
          b.addEventListener('click',function(){if(window.__qcOnline&&window.__qcOnline.tasks)window.__qcOnline.tasks('req')});pad.appendChild(b)})}).catch(function(){});
      A.W.search(v).then(function(ms){if(!ms||!ms.length||!pad.isConnected)return;pad.appendChild(el('div',{class:'qa-sec'},el('span',null,'ข้อความ ('+ms.length+')')));
        ms.forEach(function(m){var c=chById(m.channel_id);pad.appendChild(el('a',{class:'qa-task',href:'#/c/'+encodeURIComponent(m.channel_id),style:'border-left-color:#5B6B7F'},el('b',null,(c?'#'+c.name+' · ':'')+A.W.nameOf(m.author)),el('span',{class:'m'},(m.body||'').slice(0,120))))})}).catch(function(){});
    }
    function exportSel(){
      var keys=Object.keys(picked),list=keys.length?shown.filter(function(x){return picked[x.doc.id+'|'+x.it.id]}):shown;
      var rows=[['เลขที่เอกสาร','วันที่ตรวจ','โซน','ตำแหน่ง','รายการตรวจ','ผล','สถานะ','ความรุนแรง','กำหนดแก้','ผู้แก้','หมายเหตุ']].concat(list.map(function(x){var m=x.doc.data.meta||{};
        return [m.docno||'',m.date||'',x.zone||'',x.it.loc||'',x.it.chk||'',{ok:'ผ่าน',fix:'ต้องแก้ไข',bad:'ไม่ผ่าน',na:'ไม่เกี่ยวข้อง'}[x.it.res]||'',x.st.label,{minor:'เล็กน้อย',major:'สำคัญ',critical:'วิกฤต'}[x.it.sev]||'',x.it.due||'',x.it.asg?A.W.nameOf(x.it.asg):'',x.it.note||'']}));
      var blob=window.QCU.xlsx(rows,'ผลค้นหา'),dl=window.__qc&&window.__qc.downloads,fn='ผลค้นหา_'+A.today()+'.xlsx';
      if(dl&&dl.save)dl.save({filename:fn,data:blob});else{var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fn;a.click()}
      A.flash('ส่งออก '+list.length+' รายการแล้ว');
    }
    var tmr;inp.addEventListener('input',function(){clearTimeout(tmr);tmr=setTimeout(run,200)});setTimeout(function(){inp.focus();run()},0);
  };

  return {};
};
