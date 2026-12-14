/* Zones as report boards: progress ring, report cards, zone panel, plan tasks of the zone
   Split out of pwa-app.js: the shell hands this module a context A (its helpers, and getters for shared state:
   M, W, mainEl, asideEl, ONLINE, route, root, liveFeed, sticky); the module returns what the shell uses from it. Loaded before pwa-app.js. */
window.QAzones=function(A){
  'use strict';
  var actualPct=A.actualPct,blankRow=A.blankRow,can=A.can,chById=A.chById,colorOf=A.colorOf,el=A.el,findItem=A.findItem,fmtDate=A.fmtDate,fmtDay=A.fmtDay,header=A.header,heldBy=A.heldBy,ic=A.ic,ini=A.ini,isMine=A.isMine,itemTitle=A.itemTitle,itemsIn=A.itemsIn,linkedReports=A.linkedReports,locRest=A.locRest,lsJ=A.lsJ,lsSJ=A.lsSJ,myId=A.myId,newReport=A.newReport,newReportFor=A.newReportFor,photoImg=A.photoImg,planData=A.planData,planMode=A.planMode,planOn=A.planOn,plannedPct=A.plannedPct,refName=A.refName,render=A.render,repCard=A.repCard,scroller=A.scroller,sidOf=A.sidOf,statusOf=A.statusOf,today=A.today,txt=A.txt;
  /* ---------- a zone = where reports are sent (no chat here): progress at a glance + the reports ---------- */
  function zoneStats(chId){
    var its=itemsIn(chId).filter(function(x){return x.st.k!=='none'||x.it.chk||x.it.note}),open=0,late=0,re=0,done=0,checked=0;
    its.forEach(function(x){if(x.st.k==='carried')return;if(x.st.k!=='none')checked++;if(x.st.open){open++;if(x.st.late)late++;if(x.st.k==='re')re++}else if(x.st.k!=='none')done++});
    return {its:its,open:open,late:late,re:re,done:done,checked:checked,pct:checked?Math.round(done/checked*100):0};
  }
  function ring(pct,size,color){
    var NS='http://www.w3.org/2000/svg',r=(size-8)/2,C=2*Math.PI*r,svg=document.createElementNS(NS,'svg');
    svg.setAttribute('viewBox','0 0 '+size+' '+size);svg.setAttribute('width',size);svg.setAttribute('height',size);svg.setAttribute('aria-hidden','true');
    function c_(st,w,da,doff){var e=document.createElementNS(NS,'circle');e.setAttribute('cx',String(size/2));e.setAttribute('cy',String(size/2));e.setAttribute('r',String(r));e.setAttribute('fill','none');e.setAttribute('stroke',st);e.setAttribute('stroke-width',w);
      if(da){e.setAttribute('stroke-dasharray',da);e.setAttribute('stroke-dashoffset',doff);e.setAttribute('stroke-linecap','round');e.setAttribute('transform','rotate(-90 '+size/2+' '+size/2+')')}svg.appendChild(e)}
    c_('var(--qa-soft)',8);if(pct>0)c_(color,8,C+' '+C,C*(1-pct/100));return svg}
  function zoneBoard(c,chId){
    var docs=(A.M.byChannel[chId]||[]).slice().sort(function(a,b){return String(b.data.updatedAt||'').localeCompare(String(a.data.updatedAt||''))});
    var Z=zoneStats(chId),mayNew=can('ins_create')&&!c.virtual;
    var right=[];
    if(can('ch_manage')&&!c.virtual)right.push(el('a',{class:'qa-ib',href:'#/cs/'+encodeURIComponent(chId),'aria-label':'ตั้งค่าโซนนี้'},ic('gear')));
    var nb=el('button',{type:'button',class:'qa-btn pri sm qa-mainnew',style:'margin-left:4px'},ic('plus',18),'ส่งรายงาน');nb.addEventListener('click',function(){newReport(chId)});
    if(mayNew)right.push(nb);
    A.mainEl.appendChild(header(c.name+(c.hold?' · '+c.hold:''),docs.length+' รายงาน · ค้าง '+Z.open+(c.standard_ref?' · '+c.standard_ref:''),{right:right}));
    var sc=scroller(),pad=el('div',{class:'zb'});sc.appendChild(pad);A.mainEl.appendChild(sc);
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
    if(mayNew){var lf=window.__qcHome&&window.__qcHome.lastForm&&window.__qcHome.lastForm();
      /* item 25: with a form used before, one tap starts it in this zone; the picker is one link away */
      var cta=el('button',{type:'button',class:'qa-btn pri big zb-cta','data-quick':lf?lf.id:null},ic('plus',20),lf?'ส่งรายงานในโซนนี้ · '+lf.name.replace(/^แบบ(ฟอร์ม)?/,''):'ส่งรายงานในโซนนี้');
      cta.addEventListener('click',function(){newReport(chId,!!lf)});hero.appendChild(cta);
      if(lf){var other=el('button',{type:'button',class:'qa-btn sm ghost zb-other'},'ใช้แบบฟอร์มอื่น…');other.addEventListener('click',function(){newReport(chId)});hero.appendChild(other)}}
    pad.appendChild(hero);
    /* filter */
    var f=A.sticky.zbCh===chId&&A.sticky.zb||'all';
    var withOpen=function(d){return repStats(d,chId).open>0};
    var F=[['all','ทั้งหมด',docs.length],['open','มีจุดค้าง',docs.filter(withOpen).length],['done','ปิดครบ',docs.filter(function(d){return !withOpen(d)}).length]];
    var seg=el('div',{class:'zb-seg',role:'tablist','aria-label':'กรองรายงาน'});
    F.forEach(function(x){var b=el('button',{type:'button',role:'tab','aria-selected':f===x[0]?'true':'false'},x[1],el('span',{class:'n'},String(x[2])));
      b.addEventListener('click',function(){A.sticky.zb=x[0];A.sticky.zbCh=chId;render()});seg.appendChild(b)});
    if(docs.length)pad.appendChild(el('div',{class:'zb-bar'},el('h4',null,'รายงานในโซนนี้'),seg));
    var shown=docs.filter(function(d){return f==='all'||(f==='open'?withOpen(d):!withOpen(d))});
    var grid=el('div',{class:'zb-grid'});shown.forEach(function(d){grid.appendChild(repCard(d,chId))});
    if(shown.length)pad.appendChild(grid);
    if(!docs.length)pad.appendChild(el('div',{class:'zb-empty'},emptyArt(),el('b',null,'ยังไม่มีรายงานในโซนนี้'),
      el('span',null,mayNew?'กด “ส่งรายงานในโซนนี้” เพื่อเริ่มตรวจ · รายงานทุกฉบับของโซนจะรวมอยู่ที่นี่':'เมื่อมีคนส่งรายงานในโซนนี้ จะขึ้นที่นี่')));
    else if(!shown.length)pad.appendChild(el('p',{class:'qa-empty'},f==='open'?'ไม่มีรายงานที่ยังค้าง':'ยังไม่มีรายงานที่ปิดครบ'));
    /* zones are for reports only (no chat). The plan tasks of this zone sit under the summary, with a report button each */
    if(!c.virtual)planData().then(function(D){if(A.route.name!=='c'||A.route.args[0]!==chId||!pad.isConnected)return;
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
    A.asideEl.hidden=false;
    var flt=A.sticky.zf&&A.sticky.zfCh===chId?A.sticky.zf:'all',q=A.sticky.zfCh===chId&&A.sticky.zq||'';
    /* header: zone, what it covers, create report */
    var hd=el('header',{class:'qa-zh'});
    var top=el('div',{class:'qa-zh-top'},el('span',{class:'h','aria-hidden':'true'},ic(c.kind==='announce'?'megaphone':'zone',18)),
      el('div',{class:'qa-tt'},el('h2',null,c.name),el('div',{class:'qa-sub'},[c.category&&c.category!=='โซนงาน'?c.category:'',c.standard_ref||'',its.length+' จุด'].filter(Boolean).join(' · '))));
    if(can('ins_create')&&!c.virtual&&c.kind!=='announce'){var nb=el('button',{type:'button',class:'qa-btn pri sm','aria-haspopup':'dialog'},ic('plus',18),'สร้างรายงาน');nb.addEventListener('click',function(){newReport(chId)});top.appendChild(nb)}
    hd.appendChild(top);
    var sl=el('label',{class:'qa-zs'},ic('search',16));var si=el('input',{type:'search','aria-label':'ค้นหาในโซนนี้',placeholder:'ค้นหาในโซนนี้ · Ctrl+K',value:q});sl.appendChild(si);hd.appendChild(sl);
    var unread=its.filter(isUnread);
    if(unread.length){var ur=el('div',{class:'qa-zu',role:'status'},el('span',{class:'d','aria-hidden':'true'}),el('span',{style:'flex:1'},'ยังไม่อ่าน '+unread.length+' รายการ'));
      var ra=el('button',{type:'button'},'อ่านทั้งหมดแล้ว');ra.addEventListener('click',function(){markSeen(unread);if(A.M.unread[chId]){A.W.markRead(chId);A.M.unread[chId]=0}render()});ur.appendChild(ra);hd.appendChild(ur)}
    var cats={};its.forEach(function(x){var k=(x.it.cat||'').trim();if(k)cats[k]=(cats[k]||0)+1});
    var F=[['all','ทั้งหมด',its.length],['fix','ต้องแก้',its.filter(function(x){return x.st.open&&x.st.k!=='re'}).length],['re','รอตรวจซ้ำ',its.filter(function(x){return x.st.k==='re'}).length],['late','เลยกำหนด',its.filter(function(x){return x.st.late}).length]]
      .concat(Object.keys(cats).sort(function(a,b){return cats[b]-cats[a]}).slice(0,6).map(function(k){return ['cat:'+k,k,null]}));
    var fr=el('div',{class:'qa-chips qa-zf',role:'group','aria-label':'กรองรายการ'});
    F.forEach(function(f){var b=el('button',{type:'button',class:'qa-chip'+(f[0]==='fix'?' fix':''),'aria-pressed':flt===f[0]?'true':'false'},f[1]+(f[2]!=null?' '+f[2]:''));
      b.addEventListener('click',function(){A.sticky.zf=f[0];A.sticky.zfCh=chId;render()});fr.appendChild(b)});
    hd.appendChild(fr);A.asideEl.appendChild(hd);
    var list=el('div',{class:'qa-scroll qa-zl'});A.asideEl.appendChild(list);
    var shown=its.filter(function(x){return flt==='all'||(flt==='fix'&&x.st.open&&x.st.k!=='re')||(flt==='re'&&x.st.k==='re')||(flt==='late'&&x.st.late)||(flt.indexOf('cat:')===0&&(x.it.cat||'').trim()===flt.slice(4))});
    var cards=shown.map(function(x){var n=postCard(x,selKey===x.doc.id+'/'+x.it.id);list.appendChild(n);return {n:n,t:(itemTitle(x.it)+' '+(x.it.loc||'')+' '+(x.it.cat||'')+' '+(x.it.note||'')).toLowerCase()}});
    var empty=el('p',{class:'qa-empty',hidden:true},'ไม่มีรายการที่ตรงกัน');list.appendChild(empty);
    function filt(){var v=si.value.trim().toLowerCase();A.sticky.zq=si.value;A.sticky.zfCh=chId;var k=0;cards.forEach(function(c_){var on=!v||c_.t.indexOf(v)>=0;c_.n.hidden=!on;if(on)k++});empty.hidden=k>0}
    si.addEventListener('input',filt);filt();
    if(!shown.length){empty.hidden=false;empty.textContent=its.length?'ไม่มีรายการในกลุ่มนี้':'ยังไม่มีจุดตรวจในโซนนี้ · กด “+ รายงาน” เพื่อเริ่มตรวจ'}
    var sel=list.querySelector('.qa-post.sel');if(sel)setTimeout(function(){sel.scrollIntoView({block:'nearest'})},0);
    if(!c.virtual&&A.W.replies)A.W.replies(chId).then(function(n){REP[chId]=n||{};list.querySelectorAll('.qa-post').forEach(function(p_){var k=p_.getAttribute('data-sid'),r=(n||{})[k]||0;var e=p_.querySelector('.rp');if(e)e.lastChild.textContent=String(r);var sy=p_.querySelector('.sy');if(sy)sy.hidden=!(n||{})['~'+k]})}).catch(function(){});
  }
  function postCard(x,sel){
    var it=x.it,un=isUnread(x),sid=sidOf(x.doc.id,it.id),rest=locRest(it.loc,x.zone);
    var a=el('a',{class:'qa-post'+(sel?' sel':'')+(un?' un':''),href:'#/t/'+encodeURIComponent(x.doc.id)+'/'+encodeURIComponent(it.id),'data-sid':sid,'aria-current':sel?'true':null,
      'aria-label':(un?'ยังไม่อ่าน · ':'')+x.st.label+' · '+itemTitle(it)+(rest?' · '+rest:'')});
    if(un)a.appendChild(el('span',{class:'qa-ud','aria-hidden':'true',title:'ยังไม่อ่าน'}));
    var th=el('div',{class:'qa-th'});var ph=(it.before||[])[0]||(it.after||[])[0];
    if(ph){var im=photoImg(ph,'');im.alt='';th.appendChild(im)}else th.appendChild(ic('camera',22));
    a.appendChild(th);
    var who=it.asg?A.W.nameOf(it.asg):(x.st.open?'ยังไม่มอบหมาย':(isMine(x.doc)?'คุณ':A.W.nameOf(x.doc.owner||x.doc.data._owner)));
    var due=it.due&&x.st.open?(x.st.late?'เลย '+fmtDate(it.due):'ครบ '+fmtDate(it.due)):'';
    var body=el('div',{class:'qa-pb'},
      el('div',{class:'l1'},el('span',{class:'qa-pill qa-p-'+stKey(x.st)},x.st.label),el('span',{class:'mu'},[it.cat||'',rest].filter(Boolean).join(' · ')||(x.doc.data.meta&&x.doc.data.meta.docno)||'')),
      el('b',null,itemTitle(it)),
      el('div',{class:'l3'},el('span',{class:'w'},(it.asg||!x.st.open)?el('span',{class:'qa-av xs',style:'background:'+colorOf(it.asg||x.doc.owner||myId()),'aria-hidden':'true'},ini(it.asg?who:(isMine(x.doc)?(A.M.me&&A.M.me.name):who))):null,txt(who)),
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
    var sh=window.__qcStatusHelp&&window.__qcStatusHelp[x.st.k];
    b.append(el('span',{class:'qa-pill qa-p-'+stKey(x.st),title:sh?sh[1]:null},x.st.label),el('b',null,itemTitle(x.it)),
      el('span',{class:'m'},el('span',null,(x.zone||'ไม่ระบุโซน')+(function(){var r=locRest(x.it.loc,x.zone),t=itemTitle(x.it);return r&&r!==t?' · '+r:''})()+' · '+(x.doc.data.meta&&x.doc.data.meta.docno||'')+(x.it.asg?' · '+A.W.nameOf(x.it.asg):'')+(extra?' · '+extra:'')),el('span',null,x.it.due?(x.st.late?'เลย '+fmtDate(x.it.due):'ครบ '+fmtDate(x.it.due)):'')));
    return b;
  }

  /* ---------- work categories across floors (design doc 13 Dec 2569 “หมวดงาน × พื้นที่”, screens 2–3) ----------
     catModel(): the categories that have report items or plan tasks in the open project, in the shared list's groups
     (S / A / M / X; text outside the list under “อื่นๆ”), each {cat, code, items, tasks, open, late}.
     Plan tasks come from a per-project cache (catPlanLoad), so the side menu draws at once and fills in when it arrives. */
  var CATP={pj:null,rows:[],sig:'',at:0,busy:false},CAT_IC={S:'construction',A:'building',M:'zap',X:'clipboard-check'};
  function catPlanLoad(done,force){var pj=A.M.project;
    if(!planOn()){CATP={pj:pj,rows:[],sig:'',at:Date.now(),busy:false};return Promise.resolve(null)}
    if(CATP.busy||(!force&&CATP.pj===pj&&Date.now()-CATP.at<5000))return Promise.resolve(null);
    CATP.busy=true;
    return planData().then(function(D){var rows=[];
      D.ts.forEach(function(t){var x=D.S.R[t.id];if(!x||x.sum)return;var i=A.taskInfo(t);if(i.cat)rows.push({t:t,x:x,cat:QCU.WORK.norm(i.cat),zone:i.zone,pct:+t.pct||0})});
      var sig=JSON.stringify(rows.map(function(r){return [r.t.id,r.cat,r.zone,r.pct]})),changed=CATP.pj!==pj||sig!==CATP.sig;
      CATP={pj:pj,rows:rows,sig:sig,at:Date.now(),busy:false};if(changed&&done)done();return D},
      function(){CATP.busy=false;return null})}
  /* zones with plan work under way (0 < % < 100), from the same cache: the side menu opens their work groups */
  function zoneBusy(){var o={};if(CATP.pj!==A.M.project)return o;CATP.rows.forEach(function(r){if(r.pct>0&&r.pct<100&&r.t.channel_id)o[r.t.channel_id]=1});return o}
  function catModel(){var W=QCU.WORK,M=A.M,by={},rows=CATP.pj===M.project?CATP.rows:[];
    function get(c){return by[c]=by[c]||{cat:c,code:W.code(c),items:[],tasks:[],open:0,late:0}}
    M.items.forEach(function(x){var c=W.norm(x.it.cat);if(!c||x.st.k==='carried'||x.st.k==='none')return;var o=get(c);o.items.push(x);if(x.st.open){o.open++;if(x.st.late)o.late++}});
    rows.forEach(function(r){get(r.cat).tasks.push(r)});
    var out=W.groups.map(function(g){return {code:g.code,name:g.name,cats:g.cats.map(function(c){return by[c[1]]}).filter(Boolean)}}),
      other=Object.keys(by).filter(function(c){return W.all.indexOf(c)<0}).sort(function(a,b){return a.localeCompare(b,'th')}).map(function(c){return by[c]});
    if(other.length)out.push({code:'',name:'อื่นๆ',cats:other});
    return out.filter(function(g){return g.cats.length})}
  /* side menu, “ตามหมวดงาน”: one row per category (icon of its group, code + name, open count — red when late) */
  function catNav(){var box=el('div',{class:'qa-catnav'}),G=catModel(),cur=A.route.name==='cat'?A.route.args[0]:null;
    catPlanLoad(function(){A.renderSide()});
    if(!G.length){box.appendChild(el('p',{class:'qa-empty',style:'margin:0;padding:4px 12px;text-align:left'},'ยังไม่มีรายการตรวจหรืองานในแผนที่ระบุหมวดงาน'));return box}
    G.forEach(function(g){box.appendChild(el('div',{class:'qa-catg'},(g.code?g.code+' · ':'')+g.name));
      g.cats.forEach(function(c){var on=cur===c.cat;
        var a=el('a',{class:'qa-ch'+(on?' on':''),href:'#/cat/'+encodeURIComponent(c.cat),'data-cat':c.cat,'aria-current':on?'page':null},
          el('span',{class:'h','aria-hidden':'true'},ic(CAT_IC[g.code]||'list',16)),
          el('span',{style:'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'},c.code?el('span',{class:'qa-catcode'},c.code):null,c.cat));
        if(c.open)a.appendChild(el('span',{class:'qa-pill '+(c.late?'qa-p-bad':'qa-p-mu'),'aria-label':'ค้าง '+c.open+(c.late?' มีเลยกำหนด':''),title:c.late?'มีจุดเลยกำหนด':'จุดค้าง'},String(c.open)));
        box.appendChild(a)})});
    return box}
  /* #/cat/<name>: one category across all floors — its items per floor (each opens the item's thread) and its plan tasks */
  A.VIEWS.cat=function(name){var W=QCU.WORK;name=W.norm(name||'');
    var g=W.group(name),code=W.code(name);
    var hd=header(name||'หมวดงาน',(code?code+' · ':'')+(g||'หมวดงาน')+' · ทุกชั้น/โซน',{back:'#/'});A.mainEl.appendChild(hd);
    var sc=scroller(),pad=el('div',{class:'qa-pad qa-catv'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    function draw(){pad.textContent='';
      var c=catModel().reduce(function(f,gr){return f.concat(gr.cats)},[]).filter(function(x){return x.cat===name})[0];
      if(!c){pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีรายการตรวจหรืองานในแผนของหมวดนี้'));return}
      var re=c.items.filter(function(x){return x.st.open&&x.st.k==='re'}).length;
      pad.appendChild(el('div',{class:'zb-stats qa-cat-stats'},
        el('div',{class:'zb-stat'},el('b',null,String(c.items.length)),el('span',null,'รายการตรวจ')),
        el('div',{class:'zb-stat'+(c.open?' warn':'')},el('b',null,String(c.open)),el('span',null,'ค้างแก้')),
        el('div',{class:'zb-stat'+(c.late?' bad':'')},el('b',null,String(c.late)),el('span',null,'เลยกำหนด')),
        el('div',{class:'zb-stat'+(re?' info':'')},el('b',null,String(re)),el('span',null,'รอตรวจซ้ำ')),
        el('div',{class:'zb-stat'},el('b',null,String(c.tasks.length)),el('span',null,'งานในแผน'))));
      /* floors in the project's order; items / tasks without a floor last */
      var zs=A.M.channels.filter(function(z){return z.kind==='zone'}).map(function(z){return z.name}),fl={};
      function F(z){z=z||'';return fl[z]=fl[z]||{items:[],tasks:[]}}
      c.items.forEach(function(x){F(x.ch==='__nozone'?'':x.zone).items.push(x)});
      c.tasks.forEach(function(r){F(r.zone).tasks.push(r)});
      var keys=Object.keys(fl).sort(function(a,b){var i=a?zs.indexOf(a):999,j=b?zs.indexOf(b):999;if(i<0)i=998;if(j<0)j=998;return i-j||a.localeCompare(b,'th')});
      keys.forEach(function(z){var f=fl[z],open=f.items.filter(function(x){return x.st.open}),late=open.some(function(x){return x.st.late});
        var sec=el('section',{class:'qa-catfl','data-zone':z||'-','aria-label':(z||'ไม่ระบุชั้น/โซน')+' · '+name});
        sec.appendChild(el('div',{class:'qa-sec'},el('span',null,z||'ไม่ระบุชั้น/โซน'),open.length?el('span',{class:'qa-pill '+(late?'qa-p-bad':'qa-p-mu')},'ค้าง '+open.length):null));
        f.items.slice().sort(function(a,b){return (+b.st.open)-(+a.st.open)||(+!!b.st.late)-(+!!a.st.late)}).forEach(function(x){sec.appendChild(taskCard(x))});
        f.tasks.forEach(function(r){var held=A.heldBy(r.t),b=el('button',{type:'button',class:'qa-row qa-cattask','data-task':r.t.id},ic('plan',18),
            el('span',{style:'flex:1;min-width:0'},el('b',null,r.t.name),el('span',{style:'display:block;font-size:13px;color:var(--qa-mu)'},'งานในแผน · '+fmtDate(r.x.es)+' – '+fmtDate(r.x.ef)+(held?' · รอตรวจ':''))),
            el('span',{class:'qa-pill '+(r.pct>=100?'qa-p-ok':'qa-p-mu')},Math.round(r.pct)+'%'));
          if(D)b.addEventListener('click',function(){A.taskSheet(r.t,D,function(){catPlanLoad(null,true).then(function(D2){if(D2)D=D2;draw()})},{ro:true})});
          else b.disabled=true;
          sec.appendChild(b)});
        pad.appendChild(sec)});
    }
    var D=null;draw();
    catPlanLoad(null,true).then(function(D2){if(D2){D=D2;draw()}});
  };

  return {zoneBusy:zoneBusy,catModel:catModel,catNav:catNav,catPlanLoad:catPlanLoad,emptyArt:emptyArt,isUnread:isUnread,markSeen:markSeen,postCard:postCard,repStats:repStats,ring:ring,seenMap:seenMap,sigOf:sigOf,stColor:stColor,stKey:stKey,taskCard:taskCard,zoneBoard:zoneBoard,zonePanel:zonePanel,zoneStats:zoneStats};
};
