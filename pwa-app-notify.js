/* My tasks, notifications, search
   Split out of pwa-app.js: the shell hands this module a context A (its helpers, and getters for shared state:
   M, W, mainEl, asideEl, ONLINE, route, root, liveFeed, sticky); the module returns what the shell uses from it. Loaded before pwa-app.js. */
window.QAnotify=function(A){
  'use strict';
  var VIEWS=A.VIEWS,chById=A.chById,docTitle=A.docTitle,el=A.el,fmtDay=A.fmtDay,fmtTime=A.fmtTime,myId=A.myId,planTasksMine=A.planTasksMine,taskCard=A.taskCard,tasks=A.tasks;
  /* ---------- view: my tasks (M5 / D-MyTasks) ---------- */
  var NONE={fix:'ไม่มีงานแก้ที่มอบให้คุณ',re:'ไม่มีจุดรอตรวจซ้ำ',mine:'ยังไม่ได้มอบงานแก้ให้ใคร',late:'ไม่มีงานเลยกำหนด',none:'ทุกจุดที่ต้องแก้มีผู้รับผิดชอบแล้ว',crit:'ไม่มีจุดวิกฤตที่ค้าง',all:'ไม่มีจุดค้างในโครงการนี้',req:'ไม่มีนัดหรือคำขอที่ค้าง',cube:'ไม่มีผลกดคอนกรีตที่รอ'};
  VIEWS.tasks=function(tab){
    var U=A.u,t=tasks();tab=tab||(t.fix.length?'fix':t.re.length?'re':t.req.length?'req':t.mine.length||!t.none.length?'mine':'none');
    var TABS=[['fix','ต้องแก้',t.fix],['re','รอตรวจซ้ำ',t.re],['req','นัดและคำขอ',t.req],['late','เลยกำหนด',t.late],['mine','ที่มอบไว้',t.mine],['none','ยังไม่มอบหมาย',t.none],['crit','วิกฤต',t.crit],['plan','งานในแผน',null],['cube','ผลกดคอนกรีต',t.cube||[]],['all','จุดค้างทั้งหมด',t.all]]
      .filter(function(x){return x[0]===tab||x[0]==='all'||(x[0]==='plan'?A.planOn():x[2].length)}),cur=TABS.filter(function(x){return x[0]===tab})[0]||TABS[0];
    var p=U.page({title:'งานของฉัน',sub:U.dot((A.M.me||{}).name,A.ui2.roleName()),back:['ฉัน','#/me']}),tl=el('div',{class:'u2-tabs',role:'tablist','aria-label':'ประเภทงาน'});
    TABS.forEach(function(x){tl.appendChild(el('a',{role:'tab',href:'#/tasks/'+x[0],'aria-selected':String(x===cur)},x[1]+(x[2]?' '+x[2].length:'')))});p.add(tl);
    if(tab==='plan'){planTasksMine(p.pad);return}
    if(tab==='cube')(t.cube||[]).forEach(function(x){var n=x.c.next,m=x.doc.data.meta||{},a=U.line(function(){A.openCube(x.doc.id)},
      'ผลกดคอนกรีต '+n.age+' วัน · '+(m.docno||''),n.late?['red2','เลยกำหนด']:['ora','รอผล'],U.dot(m.zone,'เท '+A.fmtDate(x.c.pour),'ครบ '+A.fmtDate(n.due)));a.setAttribute('data-cube',x.doc.id);p.add(a)});
    else if(tab==='req')t.req.forEach(function(r){p.add(U.line('#/tasks/req/'+r.id,r.title,r.status==='requested'?['ora','รอรับนัด']:['blu','รับนัดแล้ว'],U.dot(fmtDay(r.scheduled_at)+' '+fmtTime(r.scheduled_at),r.inspector_id===myId()?'ขอโดย '+A.W.nameOf(r.requested_by):'ผู้ตรวจ '+A.W.nameOf(r.inspector_id))))});
    else (cur[2]||[]).forEach(function(x){p.add(taskCard(x))});
    if(!(cur[2]||[]).length)p.add(U.mu(NONE[tab]||'ไม่มีรายการ'));
  };

  /* ---------- view: notifications (J18-2): the newest on top, a heading per day ---------- */
  VIEWS.noti=function(){
    var U=A.u,t=tasks(),td=A.today(),l=[],p=U.page({title:'แจ้งเตือน',sub:'ล่าสุดอยู่บน',back:['วันนี้','#/today']});
    function add(at,node){l.push([String(at||td),node])}
    function when(at){return at&&String(at).length>10?fmtTime(at):null}
    if(t.late.length)add(td+'T08:00',U.line('#/tasks/late','เลยกำหนด '+t.late.length+' จุด',['red2','เลยกำหนด'],t.late.slice(0,3).map(U.name).join(' · ')+(t.late.length>3?' …':'')));
    t.fix.forEach(function(x){var n=(x.doc.data.ntf||{})[x.it.id]||{},at=n.at||x.doc.data.updatedAt;add(at,U.line(href(x),'มอบให้คุณแก้: '+U.name(x),['ora','ต้องแก้'],U.dot(when(at),x.zone,x.it.due&&'ครบกำหนด '+A.fmtDate(x.it.due))))});
    t.re.forEach(function(x){var f=((x.doc.data.ntf||{})[x.it.id]||{}).fx||{},at=f.at||x.doc.data.updatedAt;add(at,U.line(href(x),(f.who||(x.it.asg?A.W.nameOf(x.it.asg):'ผู้รับเหมา'))+'แจ้งแก้ '+U.name(x)+' แล้ว',['pur','รอตรวจซ้ำ'],U.dot(when(at),x.zone)))});
    t.req.forEach(function(r){var ask=r.status==='requested',at=r.created_at||r.scheduled_at,miss=!ask&&new Date(r.scheduled_at)<new Date();add(miss?r.scheduled_at:at,U.line('#/tasks/req/'+r.id,(miss?'เลยนัด: ':ask?A.W.nameOf(r.requested_by)+'ขอตรวจ ':'นัดตรวจ ')+r.title,miss?['red2','เลยนัด']:ask?['ora','คำขอ']:['blu','นัดแล้ว'],U.dot(when(at),'นัด '+fmtDay(r.scheduled_at)+' '+fmtTime(r.scheduled_at))))});
    (t.cube||[]).filter(function(x){return x.c.next.due<=td}).forEach(function(x){var m=x.doc.data.meta||{},n=U.line('#/tasks/cube','ครบกำหนดผลกดคอนกรีต '+x.c.next.age+' วัน: '+(m.docno||''),['red2','ครบกำหนด'],U.dot(m.zone,A.fmtDate(x.c.next.due)));n.setAttribute('data-cube',x.doc.id);add(x.c.next.due,n)});
    if(A.chatOn())A.chatRooms().forEach(function(c){var n=A.unreadOf(c.id);if(n)add(td+'T23:59',U.line('#/c/'+encodeURIComponent(c.id),'แชท: '+c.name,['blu','ใหม่ '+n]))});
    A.M.channels.forEach(function(c){var n=c.kind==='zone'&&!c.archived_at?A.unreadOf(c.id):0;if(n)add(td+'T23:58',U.line('#/c/'+encodeURIComponent(c.id),'ข้อความในงาน: '+c.name,['blu','ใหม่ '+n]))});
    var last='';l.sort(function(a,b){return a[0]<b[0]?1:-1}).forEach(function(r){var d=r[0].length>10?day(r[0]):r[0];if(d>td)d=td;if(d!==last){last=d;p.add(el('h3',{class:'u2-h'},(d===td?'วันนี้ · ':'')+A.fmtDate(d)))}p.add(r[1])});
    if(!l.length)p.add(U.mu('ไม่มีอะไรใหม่ · งานที่มอบให้คุณ ผลตรวจซ้ำ และคำขอตรวจจะขึ้นที่นี่'));
    if(A.ONLINE)p.add(U.set('ตั้งค่า',[U.item('#/me/set','ตั้งค่าการแจ้งเตือนและ LINE','รับงานทาง LINE แม้ปิดแอป')]));
  };
  function href(x){return '#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(x.it.id)}
  function day(iso){var d=new Date(iso);return isNaN(+d)?A.today():d.toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'})}

  /* ---------- view: search across channels (M30 / D-Search) ---------- */
  /* item 24 contract — one search over reports, check items, plan tasks, requests and messages.
   *  Filters combine (AND) and work with or without words: status, severity, zone, contractor, report date range.
   *  Ticked items (or all shown) export to Excel; the result list and the export always show the same items. */
  VIEWS.search=function(q){
    q=q||'';var F=A.lsJ('qa-sf:'+A.M.project,{st:'',sev:'',zone:'',firm:'',from:'',to:''}),picked={};
    var U=A.u,p=U.page({title:'ค้นหาทั้งโครงการ',sub:(A.ui2.project()||{}).name||'',back:['วันนี้','#/today']});
    var inp=el('input',{type:'search',value:q,'aria-label':'ค้นหา',placeholder:'เลขจุด · เลขรายงาน · งานในแผน · ข้อความ'});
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
    var clr=el('button',{type:'button',class:'u2-b'},'ล้างตัวกรอง');clr.addEventListener('click',function(){F={st:'',sev:'',zone:'',firm:'',from:'',to:''};A.lsSJ('qa-sf:'+A.M.project,F);fl.querySelectorAll('select').forEach(function(s){s.value=''});from.value=to.value='';run()});
    fl.append(el('label',{class:'qa-sdate'},'ตรวจตั้งแต่ ',from,' ถึง ',to),clr);
    var pad=el('div',{class:'u2-list'});p.add(U.field('ค้นหา',inp),el('details',{class:'u2-more',open:anyFilter()?true:null},el('summary',null,'ตัวกรอง'),fl),pad);
    var shown=[];
    function stOk(x){var k=x.st.k;switch(F.st){case '':return true;case 'open':return !!x.st.open;case 'late':return !!(x.st.open&&x.st.late);case 're':return k==='re';case 'closed':return k==='closed';case 'ok':return k==='ok';default:return true}}
    function itemOk(x,v){var d=String((x.doc.data.meta||{}).date||'');
      if(!stOk(x))return false;if(F.sev&&x.it.sev!==F.sev)return false;if(F.zone&&x.zone!==F.zone)return false;if(F.firm&&x.it.ct!==F.firm)return false;
      if(F.from&&d<F.from)return false;if(F.to&&d>F.to)return false;
      return !v||[x.it.chk,x.it.loc,x.it.note,x.it.cat,docTitle(x.doc.data),(x.doc.data.meta||{}).docno].join(' ').toLowerCase().indexOf(v)>=0}
    function anyFilter(){return Object.keys(F).some(function(k){return F[k]})}
    function run(){
      var v=inp.value.trim().toLowerCase();pad.textContent='';picked={};
      if(!v&&!anyFilter()){pad.appendChild(el('p',{class:'u2-mu'},'พิมพ์คำค้น หรือเลือกตัวกรองด้านบน'));shown=[];return}
      /* reports */
      if(v){var docs=A.M.docs.filter(function(d){var m=d.data.meta||{};return [m.docno,m.work,m.project,m.site,docTitle(d.data)].join(' ').toLowerCase().indexOf(v)>=0}).slice(0,20);
        if(docs.length){pad.appendChild(el('div',{class:'u2-h'},el('span',null,'รายงาน ('+docs.length+')')));
          docs.forEach(function(d){var m=d.data.meta||{},a=U.line(function(){A.seeDoc(d.id)},docTitle(d.data),null,U.dot(m.docno,m.date&&A.fmtDate(m.date),(d.data.items||[]).length+' รายการ'));a.setAttribute('data-doc',d.id);pad.appendChild(a)})}}
      /* check items, with selection → Excel */
      shown=A.M.items.filter(function(x){return itemOk(x,v)});
      var hd=el('div',{class:'u2-h',style:'display:flex;gap:8px;align-items:center;flex-wrap:wrap'},el('span',{id:'qa-s-count'},'รายการตรวจ ('+shown.length+')'));
      if(shown.length){var all=el('button',{type:'button',class:'u2-b'},'เลือกทั้งหมด'),xb=el('button',{type:'button',class:'u2-b',id:'qa-s-xlsx'},'Excel ทั้งหมดที่แสดง');
        all.addEventListener('click',function(){var on=Object.keys(picked).length<shown.length;pad.querySelectorAll('input[data-pick]').forEach(function(c){c.checked=on;if(on)picked[c.getAttribute('data-pick')]=1;else delete picked[c.getAttribute('data-pick')]});upd()});
        xb.addEventListener('click',exportSel);hd.append(all,xb)}
      pad.appendChild(hd);
      shown.slice(0,200).forEach(function(x){var key=x.doc.id+'|'+x.it.id,cb=el('input',{type:'checkbox','aria-label':'เลือกรายการนี้','data-pick':key});
        cb.addEventListener('change',function(){if(cb.checked)picked[key]=1;else delete picked[key];upd()});
        pad.appendChild(el('div',{class:'qa-srow'},cb,taskCard(x,docTitle(x.doc.data))))});
      if(shown.length>200)pad.appendChild(el('p',{class:'u2-mu'},'แสดง 200 รายการแรก · ส่งออก Excel ได้ครบ '+shown.length+' รายการ'));
      function upd(){var n=Object.keys(picked).length,b=document.getElementById('qa-s-xlsx');if(b)b.textContent=n?'Excel ที่เลือก ('+n+')':'Excel ทั้งหมดที่แสดง'}
      if(!v)return;
      /* plan tasks and requests */
      if(A.planOn())A.planData().then(function(D){var ts=D.ts.filter(function(t){return (t.name||'').toLowerCase().indexOf(v)>=0}).slice(0,15);if(!ts.length||!pad.isConnected)return;
        pad.appendChild(el('div',{class:'u2-h'},el('span',null,'งานในแผน ('+ts.length+')')));ts.forEach(function(t){pad.appendChild(U.line('#/plan',t.name,null,(+t.pct||0)+'% · '+(+t.dur||0)+' วัน'))})}).catch(function(){});
      if(A.W.requests)Promise.resolve(A.W.requests()).then(function(rs){rs=(rs||[]).filter(function(r){return [r.title,r.loc,r.note].join(' ').toLowerCase().indexOf(v)>=0}).slice(0,15);if(!rs.length||!pad.isConnected)return;
        pad.appendChild(el('div',{class:'u2-h'},el('span',null,'นัดและคำขอตรวจ ('+rs.length+')')));rs.forEach(function(r){pad.appendChild(U.line('#/tasks/req/'+r.id,r.title||'',null,r.loc||''))})}).catch(function(){});
      A.W.search(v).then(function(ms){if(!ms||!ms.length||!pad.isConnected)return;pad.appendChild(el('div',{class:'u2-h'},el('span',null,'ข้อความ ('+ms.length+')')));
        ms.forEach(function(m){var c=chById(m.channel_id);pad.appendChild(U.line('#/c/'+encodeURIComponent(m.channel_id),'แชท: “'+(m.body||'').slice(0,120)+'”',null,U.dot(A.W.nameOf(m.author),c&&c.name)))})}).catch(function(){});
    }
    function exportSel(){
      var keys=Object.keys(picked),list=keys.length?shown.filter(function(x){return picked[x.doc.id+'|'+x.it.id]}):shown;
      var rows=[['เลขที่เอกสาร','วันที่ตรวจ','โซน','ตำแหน่ง','รายการตรวจ','ผล','สถานะ','ความรุนแรง','กำหนดแก้','ผู้แก้','หมายเหตุ']].concat(list.map(function(x){var m=x.doc.data.meta||{};
        return [m.docno||'',m.date||'',x.zone||'',x.it.loc||'',x.it.chk||'',{ok:'ผ่าน',fix:'ต้องแก้ไข',bad:'ไม่ผ่าน',na:'ไม่เกี่ยวข้อง'}[x.it.res]||'',x.st.label,{minor:'เล็กน้อย',major:'สำคัญ',critical:'วิกฤต'}[x.it.sev]||'',x.it.due||'',x.it.asg?A.W.nameOf(x.it.asg):'',x.it.note||'']}));
      var blob=window.QCU.xlsx(rows,'ผลค้นหา'),fn='ผลค้นหา_'+A.today()+'.xlsx';
      window.QCU.saveBlob(blob,fn);
      A.flash('ส่งออก '+list.length+' รายการแล้ว');
    }
    var tmr;inp.addEventListener('input',function(){clearTimeout(tmr);tmr=setTimeout(run,200)});setTimeout(function(){inp.focus();run()},0);
  };

  return {};
};
