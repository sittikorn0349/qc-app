/* Chat: channel feed, chat rooms, composer, check-item thread
   Split out of pwa-app.js: the shell hands this module a context A (its helpers, and getters for shared state:
   M, W, mainEl, asideEl, ONLINE, route, root, liveFeed, sticky); the module returns what the shell uses from it. Loaded before pwa-app.js. */
window.QAchat=function(A){
  'use strict';
  var VIEWS=A.VIEWS,can=A.can,chById=A.chById,colorOf=A.colorOf,docTitle=A.docTitle,el=A.el,feedKey=A.feedKey,findItem=A.findItem,flash=A.flash,fmtDate=A.fmtDate,fmtDay=A.fmtDay,fmtTime=A.fmtTime,go=A.go,header=A.header,ic=A.ic,ini=A.ini,isMine=A.isMine,itemTitle=A.itemTitle,locRest=A.locRest,lsJ=A.lsJ,lsSJ=A.lsSJ,markSeen=A.markSeen,myId=A.myId,openDoc=A.openDoc,refresh=A.refresh,repStats=A.repStats,scroller=A.scroller,stColor=A.stColor,stKey=A.stKey,stSet=A.stSet,statusOf=A.statusOf,txt=A.txt,zoneBoard=A.zoneBoard,zoneOf=A.zoneOf,zonePanel=A.zonePanel;
  /* ---------- view: channel feed (M2 / desktop Main) ---------- */
  function photoImg(id,alt){var u=A.W.photoUrl?A.W.photoUrl(id):'';var i=el('img',{src:u||'',alt:alt||'รูป',loading:'lazy'});return i}
  function avatar(uidv,name){return el('span',{class:'qa-av',style:'background:'+colorOf(uidv),'aria-hidden':'true'},ini(name))}
  function msgView(m){
    var me=m.author===myId()||m.author==='me',who=me?'คุณ':A.W.nameOf(m.author);
    var box=el('div',{class:'qa-msg'+(me?' me':''),'data-mid':m.id!=null?String(m.id):null});
    var b=el('div',{class:'qa-bub'},el('div',{class:'who'},el('b',null,who),txt(' · '+fmtTime(m.created_at))));
    if(m.body)b.appendChild(el('div',{class:'txt'},m.body));
    if((m.photos||[]).length){var ph=el('div',{class:'qa-photos'});m.photos.forEach(function(p){ph.appendChild(photoImg(p,'รูปในข้อความ'))});b.appendChild(ph)}
    if(m.pending||m.failed||m.local){
      var st=el('div',{class:'st'+(m.failed?' fail':'')},m.failed?'ส่งไม่สำเร็จ: '+m.failed:m.local?'บันทึกในเครื่องนี้':'รอส่ง · จะส่งเองเมื่อมีสัญญาณ');
      if(m.failed){var r=el('button',{type:'button',class:'qa-btn sm'},'ลองใหม่');r.addEventListener('click',function(){A.W.retry(m.client_id);refresh()});st.appendChild(r)}
      /* review 1.3: still waiting after 5 s → a button to send now, instead of reloading the page */
      else if(m.pending&&A.W.retry){var age=Date.now()-(Date.parse(m.created_at)||Date.now()),addR=function(){if(!st.isConnected||st.querySelector('.qa-retry'))return;
          var r2=el('button',{type:'button',class:'qa-btn sm qa-retry'},'ลองส่งอีกครั้ง');r2.addEventListener('click',function(){r2.disabled=true;r2.textContent='กำลังส่ง…';A.W.retry(m.client_id);if(window.__qcOnline&&window.__qcOnline.reconnect)window.__qcOnline.reconnect();setTimeout(function(){if(A.liveFeed)A.liveFeed();refresh()},1500)});st.appendChild(r2)};
        if(age>=5000)addR();else setTimeout(addR,5000-age)}
      b.appendChild(st);
    }else if(me)b.appendChild(el('div',{class:'st'},QCU.ic('check',12),' ถึงระบบ'));
    box.append(avatar(m.author,who),b);return box;
  }
  function repCard(d,chId){
    var data=d.data,R=repStats(d,chId),its=R.its,m=data.meta||{};
    var who=d.shared?A.W.nameOf(d.owner||data._owner):((A.M.me&&A.M.me.name)||'คุณ'),whoId=d.shared?(d.owner||data._owner):myId();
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
        var b=el('button',{type:'button',class:'qa-it'},el('span',{class:'qa-pill '+st.cls},st.label),el('span',{class:'tx'},(function(){var t=itemTitle(it),r=locRest(it.loc,zoneOf(it.loc,A.M.zones));return t+(r&&r!==t?' · '+r:'')})()));
        b.addEventListener('click',function(){go('#/t/'+encodeURIComponent(d.id)+'/'+encodeURIComponent(it.id))});list.appendChild(b)});
      if(R.open>3)list.appendChild(el('span',{class:'zb-more'},'และอีก '+(R.open-3)+' จุดค้าง'));
      body.appendChild(list)}
    var act=el('div',{class:'zb-act'});
    var o=el('button',{type:'button',class:'qa-btn sm pri'},'เปิดรายงาน');o.addEventListener('click',function(){openDoc(d.id)});act.appendChild(o);
    var sh=el('button',{type:'button',class:'qa-btn sm ghost'},ic('share',16),A.ONLINE?'ส่งลิงก์ให้คนนอก':'ส่ง PDF / ZIP');sh.addEventListener('click',function(){shareSheet(d)});act.appendChild(sh);
    body.appendChild(act);card.appendChild(body);
    return card;
  }
  /* external share (D-Share): PDF of the report on a link that expires; the chooser picks 1 / 7 / 30 days */
  function loadDoc(id){var A=window.__qcActions,cur=window.__qcForm&&window.__qcForm.cur&&window.__qcForm.cur();return cur===id?Promise.resolve(true):Promise.resolve(A.openRecord(id))}
  function shareSheet(d){
    sheet('ส่ง '+docTitle(d.data)+' ให้คนนอก',function(box,close){
      if(!A.ONLINE){
        box.appendChild(el('p',{style:'margin:0'},'โหมดออฟไลน์: ส่งเป็นไฟล์ (PDF หรือ ZIP) ผ่าน LINE / อีเมล · ลิงก์หมดอายุใช้ได้ในโหมดออนไลน์'));
        var f=el('button',{type:'button',class:'qa-btn pri big'},'เลือกวิธีส่ง');f.addEventListener('click',function(){loadDoc(d.id).then(function(){close();window.__qcHome.send()})});box.appendChild(f);return}
      var days=7,tri=el('div',{class:'qa-tri',role:'radiogroup','aria-label':'อายุลิงก์'});
      /** @type {Array<[number,string]>} */([[1,'1 วัน'],[7,'7 วัน'],[30,'30 วัน']]).forEach(function(x){var b=el('button',{type:'button',role:'radio','aria-checked':x[0]===days?'true':'false'},x[1]);b.addEventListener('click',function(){days=x[0];tri.querySelectorAll('button').forEach(function(y){y.setAttribute('aria-checked',y===b?'true':'false')})});tri.appendChild(b)});
      box.append(el('p',{style:'margin:0;font-size:13px;color:var(--qa-mu)'},'คนนอก (ผู้ว่าจ้าง ผู้ควบคุมงาน) เปิดดู PDF ได้โดยไม่ต้องมีบัญชี · คนในโครงการเห็นผ่านแอปอยู่แล้ว'),el('div',{class:'qa-field'},el('span',null,'อายุลิงก์'),tri));
      var out=el('div',{style:'display:flex;flex-direction:column;gap:8px'});
      /* existing, not-yet-revoked links for this doc: shown so a link can be killed even after
         the dialog that made it is long closed (security review 2026-12-07, HIGH finding) */
      var existing=el('div',{style:'display:flex;flex-direction:column;gap:6px'});
      function loadExisting(){
        existing.textContent='';
        (A.W.listShares?A.W.listShares(d.id):Promise.resolve([])).then(function(rows){
          if(!rows||!rows.length)return;
          existing.appendChild(el('span',{style:'font-size:13px;color:var(--qa-mu)'},'ลิงก์ที่ยังใช้งานได้อยู่'));
          rows.forEach(function(r){
            var row=el('div',{style:'display:flex;align-items:center;gap:8px'});
            row.appendChild(el('span',{style:'font-size:13px;color:var(--qa-mu);flex:1'},'สร้างเมื่อ '+fmtDate(r.created_at)+(r.expires_at?' · หมดอายุ '+fmtDate(r.expires_at):'')));
            var rv=el('button',{type:'button',class:'qa-btn sm'},'ยกเลิกลิงก์นี้');
            rv.addEventListener('click',function(){rv.disabled=true;rv.textContent='กำลังยกเลิก…';
              A.W.revokeShare(r).then(function(){flash('ยกเลิกลิงก์แล้ว');loadExisting()},function(e){rv.disabled=false;rv.textContent='ยกเลิกลิงก์นี้';flash('ยกเลิกไม่สำเร็จ: '+((e&&e.message)||'ลองใหม่'))})});
            row.appendChild(rv);existing.appendChild(row)});
        },function(){});
      }
      loadExisting();
      var go_=el('button',{type:'button',class:'qa-btn pri big'},'สร้างลิงก์');
      go_.addEventListener('click',function(){go_.disabled=true;go_.textContent='กำลังทำ PDF…';
        loadDoc(d.id).then(function(){return window.__qcActions.pdfBlob('full')}).then(function(b){return A.W.share(d.id,b,days)}).then(function(url){
          go_.hidden=true;var inp=el('input',{value:url,readonly:true,'aria-label':'ลิงก์','style':'min-height:48px;padding:0 10px;border-radius:8px;border:1px solid #C9D2DC'});
          var cp=el('button',{type:'button',class:'qa-btn pri'},'คัดลอกลิงก์');cp.addEventListener('click',function(){(navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(function(){flash('คัดลอกแล้ว · หมดอายุใน '+days+' วัน')},function(){inp.select()})});
          out.append(inp,cp,el('span',{style:'font-size:13px;color:var(--qa-mu)'},'หมดอายุ '+fmtDate(new Date(Date.now()+days*864e5).toISOString())));
          if(navigator.share){var ns=el('button',{type:'button',class:'qa-btn'},'แชร์ผ่านแอปอื่น');ns.addEventListener('click',function(){navigator.share({title:docTitle(d.data),url:url}).catch(function(){})});out.appendChild(ns)}
          loadExisting();
        },function(e){go_.disabled=false;go_.textContent='สร้างลิงก์';flash('สร้างลิงก์ไม่สำเร็จ: '+((e&&e.message)||'ลองใหม่เมื่อมีสัญญาณ'))})});
      box.append(existing,go_,out);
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
      try{A.W.post({channel_id:opts.channel,item_id:opts.item||null,inspection_id:opts.doc||null,body:body,files:files.slice()})}catch(e){flash(e.message);return}
      if(A.route.name==='t')stSet('thread');
      ta.value='';files=[];tray.textContent='';tray.hidden=true;upd();if(A.liveFeed)A.liveFeed();refresh();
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
    var c=chById(chId);if(!c){A.mainEl.appendChild(el('p',{class:'qa-empty'},'ไม่พบโซนนี้ หรือคุณไม่มีสิทธิ์เห็น'));return}
    if(c.id!==chId){location.replace('#/c/'+encodeURIComponent(c.id));return}
    if(c.kind==='zone'||c.virtual)zoneBoard(c,chId);else chatRoom(c,chId);
    if(A.M.unread[chId]){A.W.markRead(chId);A.M.unread[chId]=0}
  };
  /* ---------- chat rooms: one project room by default, more if the team makes them ---------- */
  function chatRoom(c,chId){
    var right=[];
    if(can('ch_manage')&&!c.virtual&&c.kind==='topic')right.push(el('a',{class:'qa-ib',href:'#/cs/'+encodeURIComponent(chId),'aria-label':'ตั้งค่าห้องนี้'},ic('gear')));
    A.mainEl.appendChild(header(c.name,c.kind==='announce'?'ประกาศจาก PM / ผู้ดูแล':'ห้องแชทของโครงการ',{right:right}));
    var sc=scroller(),feed=el('div',{class:'qa-feed',id:'qa-feed'});sc.appendChild(feed);A.mainEl.appendChild(sc);
    var drawn=false;
    function draw(msgs){
      feed.textContent='';var lastDay='';
      if(!(msgs||[]).length)feed.appendChild(el('div',{class:'zb-empty'},el('b',null,c.kind==='announce'?'ยังไม่มีประกาศ':'ยังไม่มีข้อความ'),el('span',null,c.kind==='announce'?'ประกาศของโครงการจะขึ้นที่นี่':'เริ่มคุยกับทีมได้เลย · เรื่องของจุดตรวจแต่ละจุด คุยในหน้าจุดนั้นจะตามได้ง่ายกว่า')));
      (msgs||[]).slice().sort(function(a,b){return String(a.created_at).localeCompare(String(b.created_at))}).forEach(function(m){var day=fmtDay(m.created_at);if(day!==lastDay){feed.appendChild(el('div',{class:'qa-day'},day));lastDay=day}feed.appendChild(msgView(m))});
      if(c.kind==='announce')ackBars(msgs||[]);
      if(!drawn||near){sc.scrollTop=sc.scrollHeight;drawn=true}
    }
    /* item 21: announcements — "รับทราบ" separate from opening; the poster / PM sees who read and who acknowledged */
    function ackBars(msgs){
      if(!A.W.acks)return;var ids=msgs.map(function(m){return m.id}).filter(function(x){return x!=null&&!isNaN(+x)});
      A.W.acks(ids).then(function(o){if(!o||!feed.isConnected)return;
        msgs.forEach(function(m){var x=o[m.id];if(!x)return;var host=feed.querySelector('[data-mid="'+m.id+'"]');if(!host||host.querySelector('.qa-ack'))return;
          var bar=el('div',{class:'qa-ack'}),mine=m.author===myId();
          if(!mine){var b=el('button',{type:'button',class:'qa-btn sm'+(x.mine?' done':''),disabled:x.mine?true:null,'data-ack':m.id},x.mine?QCU.ic('check',14):null,x.mine?'รับทราบแล้ว':'รับทราบ');
            b.addEventListener('click',function(){b.disabled=true;A.W.ack(m.id).then(function(){b.textContent='';b.append(QCU.ic('check',14),'รับทราบแล้ว');b.classList.add('done')},function(){b.disabled=false;flash('ส่งไม่สำเร็จ ลองใหม่')})});bar.appendChild(b)}
          if(mine||can('ch_manage')){var s2=el('button',{type:'button',class:'qa-btn sm ghost','data-ack-status':m.id},'รับทราบแล้ว '+x.n+' คน · ดูว่าใครอ่าน');
            s2.addEventListener('click',function(){ackSheet(m)});bar.appendChild(s2)}
          host.appendChild(bar)})}).catch(function(){});
    }
    function ackSheet(m){A.W.announceStatus(m.id).then(function(rows){sheet('ใครอ่าน / รับทราบประกาศนี้',function(box){
      var ackd=rows.filter(function(r){return r.ack_at}),read=rows.filter(function(r){return r.read_at&&!r.ack_at}),none=rows.filter(function(r){return !r.read_at&&!r.ack_at});
      [['รับทราบแล้ว',ackd],['เปิดอ่านแล้ว ยังไม่กดรับทราบ',read],['ยังไม่เปิดอ่าน',none]].forEach(function(g){
        box.appendChild(el('b',null,g[0]+' ('+g[1].length+')'));box.appendChild(el('div',{class:'qa-sm','data-ack-group':g[0]},g[1].map(function(r){return r.name}).join(', ')||'—'))});
    })},function(e){flash('ดูสถานะไม่ได้: '+((e&&e.message)||''))})}
    var near=true;sc.addEventListener('scroll',function(){near=sc.scrollHeight-sc.scrollTop-sc.clientHeight<80});
    draw([]);
    var pg=pager({channel:chId},function(ms,older){if(!feed.isConnected)return;var h=sc.scrollHeight,top=sc.scrollTop;if(older)near=false;draw(ms);var b=pg.button();if(b)feed.insertBefore(b,feed.firstChild);if(older)sc.scrollTop=top+sc.scrollHeight-h});
    var loadK='';function load(){if(c.virtual)return;A.W.messages({channel:chId}).then(function(ms){if(A.route.name==='c'&&A.route.args[0]===chId&&feed.isConnected){var k=feedKey(ms);if(k!==loadK){loadK=k;pg.set(ms)}}}).catch(function(){})}
    load();A.liveFeed=load;
    if(c.legacy)A.mainEl.appendChild(el('div',{class:'qa-note info',style:'margin:8px'},'ยังพิมพ์คุยในโครงการนี้ไม่ได้ (ผู้ดูแลระบบยังไม่เปิดระบบแชท)'));
    if(canPost(c))A.mainEl.appendChild(composer({channel:chId,label:'ข้อความถึง '+c.name,placeholder:'ข้อความถึง '+c.name+'…',note:A.ONLINE?null:'โหมดออฟไลน์: ข้อความเก็บในเครื่องนี้เท่านั้น'}));
    else if(!c.virtual)A.mainEl.appendChild(el('div',{class:'qa-comp-note'},c.kind==='announce'?'เฉพาะ PM หรือผู้ดูแลที่ประกาศได้':'คุณดูได้ แต่ส่งข้อความในห้องนี้ไม่ได้'));
    if(c.kind==='announce'&&!A.M.channels.some(function(x){return x.kind==='topic'}))A.mainEl.insertBefore(el('div',{class:'qa-note info',style:'padding:10px 12px;border-radius:10px;background:var(--qa-n-info);border:1px solid var(--qa-n-info-bd);font-size:14px'},'ห้องแชทของทีมจะขึ้นเมื่อ PM หรือผู้ดูแลเปิดโครงการนี้'),sc);
    lsSJ('qa-lastroom:'+A.M.project,chId);
    A.asideEl.hidden=true;
  }
  /* P0-10: a room shows its newest page; earlier pages are fetched with a button and stay on screen while it is open.
     f = {channel} or {item}; show(messages, older) draws; set(newest page) = what a load brought */
  function pager(f,show){
    var old=[],last=[],more=false,busy=false,size=A.W.MSG_PAGE||300;
    function all(){var seen={},out=[];old.concat(last).forEach(function(m){var k=m.client_id||m.id;if(k!=null&&seen[k])return;seen[k]=1;out.push(m)});return out}
    function sent(ms){return ms.filter(function(m){return !m.pending})}
    return {
      set:function(ms){var first=!last.length&&!old.length;ms=ms||[];
        /* newer messages pushed some off the page: keep those already on screen */
        if(!first){var t=(sent(ms)[0]||{}).created_at;old=old.concat(sent(last).filter(function(m){return t&&String(m.created_at)<String(t)}))}
        last=ms;if(first)more=!!A.ONLINE&&sent(ms).length>=size;show(all(),false)},
      button:function(){if(!more)return null;var b=el('button',{type:'button',class:'qa-btn sm','data-older':'1',style:'align-self:center;margin:4px auto'},'โหลดข้อความก่อนหน้า');
        b.addEventListener('click',function(){if(busy)return;busy=true;b.disabled=true;var a=sent(all());
          A.W.messages(Object.assign({before:(a[0]||{}).created_at},f)).then(function(r){busy=false;r=r||[];more=r.length>=size;old=r.concat(old);show(all(),true)},function(){busy=false;b.disabled=false;flash('โหลดข้อความก่อนหน้าไม่สำเร็จ ลองใหม่')})});
        return b}}
  }
  /* the chat tab: the room used last, else the project room */
  VIEWS.chat=function(){var rooms=chatRooms(),last=lsJ('qa-lastroom:'+A.M.project,'');
    var r=rooms.filter(function(c){return c.id===last})[0]||rooms.filter(function(c){return c.kind==='topic'})[0]||rooms[0];
    if(r){location.replace('#/c/'+encodeURIComponent(r.id));return}
    A.mainEl.appendChild(header('แชท',null,{}));
    A.mainEl.appendChild(el('div',{class:'zb-empty',style:'margin:16px'},el('b',null,'ยังไม่มีห้องแชท'),el('span',null,can('ch_manage')?'กด + ที่หัวข้อ “แชท” ในหน้าโครงการเพื่อสร้างห้อง':'ให้ PM หรือผู้ดูแลสร้างห้องแชทของโครงการ')));
  };
  function chatRooms(){return A.M.channels.filter(function(c){return c.kind==='topic'||c.kind==='announce'})}
  /* ---------- view: check-item thread (M3): the item, its history and the team's chat ---------- */
  function evRow(color,who,what,at,extra){
    var r=el('div',{class:'qa-ev'},el('span',{class:'dot',style:'background:'+color}),el('div',{style:'flex:1;min-width:0'},el('b',null,who),txt(' '+what),at?el('span',{style:'margin-left:6px;font-size:13px'},fmtDay(at)+' '+fmtTime(at)):null));
    if(extra)r.lastChild.appendChild(extra);return r;
  }
  function photoRow(ids,label){if(!(ids||[]).length)return null;var p=el('div',{class:'qa-photos'},el('span',{class:'lbl'},label));ids.forEach(function(id){p.appendChild(photoImg(id,label))});return p}
  VIEWS.t=function(docId,itemId){
    var x=findItem(docId,itemId);
    if(!x){A.mainEl.appendChild(header('จุดตรวจ','',{back:'#/'}));A.mainEl.appendChild(el('p',{class:'qa-empty'},'ไม่พบรายการนี้ (อาจถูกลบ หรือยังส่งมาไม่ถึงเครื่องนี้)'));return}
    var it=x.it,d=x.doc,data=d.data,st=x.st,ch=chById(x.ch),me=myId(),own=isMine(d);
    markSeen(x);zonePanel(x.ch,d.id+'/'+it.id);
    A.mainEl.appendChild(header(itemTitle(it),(x.zone?x.zone+' · ':'')+docTitle(data),{back:'#/c/'+encodeURIComponent(x.ch)}));
    var sc=scroller(),feed=el('div',{class:'qa-feed'});sc.appendChild(feed);A.mainEl.appendChild(sc);
    /* the item card */
    var card=el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:8px'});
    card.append(el('div',{style:'display:flex;gap:8px;align-items:center;flex-wrap:wrap'},el('span',{class:'qa-pill qa-p-'+stKey(st)},st.label),
      it.cat?el('span',{class:'qa-pill qa-p-mu'},it.cat):null,it.ref?el('span',{class:'qa-pill qa-p-pur'},'แบบ '+it.ref):null,
      (+it.rnd||1)>1?el('span',{class:'qa-pill qa-p-re'},'ตรวจรอบที่ '+it.rnd):null),
      el('b',{style:'font-size:17px'},itemTitle(it)),
      el('div',{style:'font-size:14px;color:var(--qa-mu)'},'ตำแหน่ง: '+(it.loc||'ไม่ระบุ')+(it.asg?' · ผู้แก้: '+A.W.nameOf(it.asg):'')+(it.due?' · ครบกำหนด '+fmtDate(it.due):'')));
    if(it.note)card.appendChild(el('div',{style:'white-space:pre-wrap'},it.note));
    /* delighter: fixed on time → a ready thank-you the PM can send (the app is not only for finding faults) */
    if(st.k==='closed'&&it.asg&&(!it.due||!it.rdate||it.rdate<=it.due)&&A.can('ins_assign')){
      var who=A.W.nameOf(it.asg)||'',msg='ขอบคุณ'+(who?'คุณ'+who:'')+'ที่แก้ไข “'+itemTitle(it)+'”'+(it.loc?' ('+it.loc+')':'')+' ได้เรียบร้อย'+(it.due?'ทันกำหนด':'')+' ครับ';   /* I9: no emoji in messages sent out */
      var tb=el('button',{type:'button',class:'qa-btn sm','data-thanks':'1'},'คัดลอกข้อความขอบคุณ');
      tb.addEventListener('click',function(){(navigator.clipboard?navigator.clipboard.writeText(msg):Promise.reject()).then(function(){A.flash('คัดลอกแล้ว · วางส่งในแชตหรือ LINE ได้เลย')},function(){A.flash(msg)})});
      card.appendChild(el('div',{class:'qa-note ok',style:'display:flex;gap:8px;align-items:center;flex-wrap:wrap'},el('span',null,'แก้เสร็จ'+(it.due?'ทันกำหนด':'')+' · '),tb));
    }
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
    if(A.ONLINE&&!own&&fixer&&st.open&&st.k!=='re'&&can('ins_fix'))btn('แจ้งแก้แล้ว','pri big',function(){fixSheet(x)});
    var steps=v35();
    if(A.ONLINE&&(!own||steps)&&(st.k==='re'||(steps&&st.open&&st.k!=='carried'))&&!fixer&&can('ins_recheck'))btn(st.k==='re'?'ตรวจซ้ำ':'ตรวจแล้วปิดจุดนี้',st.k==='re'?'pri big':'big',function(){recheckSheet(x)});
    if(A.ONLINE&&!own&&st.open&&st.k!=='carried'&&can('ins_assign'))btn(it.asg?'เปลี่ยนผู้แก้':'มอบหมายผู้แก้','big',function(){assignSheet_(x)});
    if(own&&st.open&&!(steps&&st.k==='re'&&!fixer))btn(st.k==='re'?(fixer?'รอผู้ตรวจคนอื่นตรวจซ้ำ':'ตรวจซ้ำในรายงาน'):it.asg?'แก้การมอบหมาย':'มอบหมายผู้แก้',st.k==='re'&&!fixer?'pri big':'big',function(){if(A.ui2&&st.k!=='re')go('#/tasks/assign/'+encodeURIComponent(d.id));else openDoc(d.id,it.id)});
    if(A.ONLINE&&st.k==='re'&&fixer)feed.appendChild(el('p',{style:'margin:0;font-size:13px;color:var(--qa-mu)'},'คุณเป็นผู้แก้จุดนี้ จึงปิดงานเองไม่ได้ ผู้ตรวจคนอื่นจะตรวจซ้ำ'));
    btn('เปิดในรายงาน','',function(){openDoc(d.id,it.id)});
    if(own)btn((data.plan&&data.plan.pins&&(data.plan.pins[it.id]||[]).length)?'แก้ตำแหน่งบนแบบ':'ระบุบนแบบแปลน','',function(){openDoc(d.id,it.id,{plan:true})});
    feed.appendChild(acts);
    /* history from the item itself (works offline) + server events + messages */
    var hist=el('div',{style:'display:flex;flex-direction:column;gap:6px'});feed.appendChild(el('h3',{style:'margin:8px 0 0;font-size:14px;color:var(--qa-mu)'},'ความเคลื่อนไหว'));feed.appendChild(hist);
    var owner=own?'คุณ':A.W.nameOf(d.owner||data._owner);
    var base=[];
    base.push({t:data.createdAt||'',n:evRow('#98A2B3',owner,'บันทึกในรายงาน '+docTitle(data),data.createdAt)});
    if(it.res)base.push({t:data.createdAt||'',n:evRow(stColor(statusOf({res:it.res})),owner,'ลงผล “'+(it.res==='ok'?'ผ่าน':it.res==='bad'?'ไม่ผ่าน':'ต้องแก้ไข')+'”',null)});
    if(it.asg)base.push({t:data.createdAt||'',n:evRow('var(--qa-ora)',owner,'มอบหมายให้ '+A.W.nameOf(it.asg)+(it.due?' ครบ '+fmtDate(it.due):''),null)});
    if(it.st==='fixed'||it.fnote)base.push({t:it.rat||'',n:evRow('#1F5FA8',it.asg?A.W.nameOf(it.asg):'ผู้แก้','แจ้งแก้แล้ว'+(it.fnote?': '+it.fnote:''),null)});
    if(it.rres)base.push({t:it.rdate||'',n:evRow(it.rres==='ok'?'var(--qa-grn)':'var(--qa-red)',owner,'ตรวจซ้ำ “'+(it.rres==='ok'?'ผ่าน':'ยังไม่ผ่าน')+'”'+(it.rnote?': '+it.rnote:''),it.rdate)});
    function drawHist(evs,msgs){
      hist.textContent='';
      var all=base.slice();
      (evs||[]).forEach(function(e){var k={assign:'มอบหมาย',status:'เปลี่ยนสถานะ',due:'กำหนดวัน',recheck:'ตรวจซ้ำ',recheck_conflict:'ตรวจซ้ำชนกัน',created:'สร้างรายการ',deleted:'ลบรายการ',notified:e.to_value?'ส่งใบแจ้งแก้ให้ผู้รับเหมา':'ทวงผู้รับเหมาทาง LINE',extend_req:'ขอเลื่อนวัน',extend_ok:'PM อนุมัติเลื่อนวัน',extend_no:'PM ไม่อนุมัติเลื่อนวัน',reopened:'เปิดงานอีกครั้ง',inspector_verified_without_fix:'ผู้ตรวจปิดงานโดยไม่มีการแจ้งแก้',recheck_noop:'ตรวจซ้ำ (ผลเดิม)'}[e.kind]||e.kind;
        if(e.kind==='edited'&&(e.note==='before'||e.note==='after')){var np=function(s){s=String(s||'').replace(/^\{|\}$/g,'');return s?s.split(',').length:0};
          all.push({t:e.created_at,n:evRow('#8A5A00',A.W.nameOf(e.actor),'แก้'+(e.note==='before'?'รูปที่พบ':'รูปหลังแก้')+' '+np(e.from_value)+' → '+np(e.to_value)+' รูป',e.created_at)});return}
        if(e.kind==='edited'){var FL={chk:'รายการตรวจ',loc:'ตำแหน่ง',res:'ผลตรวจ',note:'หมายเหตุ',cat:'หมวดงาน',ref:'อ้างอิงแบบ',severity:'ความรุนแรง'},RL={ok:'ผ่าน',fix:'ต้องแก้ไข',bad:'ไม่ผ่าน'},vv=function(x){x=e.note==='res'?(RL[x]||'ว่าง'):(x||'ว่าง');return '“'+(x.length>60?x.slice(0,60)+'…':x)+'”'};
          all.push({t:e.created_at,n:evRow('#8A5A00',A.W.nameOf(e.actor),'แก้'+(FL[e.note]||e.note)+' '+vv(e.from_value)+' → '+vv(e.to_value),e.created_at)});return}
        all.push({t:e.created_at,n:evRow('#5B6B7F',A.W.nameOf(e.actor),k+(e.to_value?' → '+e.to_value:'')+(e.note?' · '+e.note:''),e.created_at)})});
      (msgs||[]).forEach(function(m){all.push({t:m.created_at,n:msgView(m)})});
      all.sort(function(a,b){return String(a.t).localeCompare(String(b.t))}).forEach(function(e){hist.appendChild(e.n)});
    }
    drawHist([],[]);
    var ev=[],tp=pager({item:sidOf(d.id,it.id)},function(ms,older){var h=sc.scrollHeight,top=sc.scrollTop;drawHist(ev,ms);var b=tp.button();if(b)hist.insertBefore(b,hist.firstChild);if(older)sc.scrollTop=top+sc.scrollHeight-h});
    var tK='',tDone=false;function loadT(){Promise.all([A.ONLINE?A.W.itemEvents([sidOf(d.id,it.id)]).catch(function(){return []}):Promise.resolve([]),A.W.messages({item:sidOf(d.id,it.id)}).catch(function(){return []})]).then(function(r){
      if(A.route.name!=='t'||A.route.args[1]!==itemId||!hist.isConnected)return;var k=feedKey(r[0])+feedKey(r[1]);if(k===tK)return;tK=k;
      var nb=!tDone||sc.scrollHeight-sc.scrollTop-sc.clientHeight<80;ev=r[0]||[];tp.set(r[1]);if(nb)sc.scrollTop=sc.scrollHeight;tDone=true})}
    loadT();A.liveFeed=loadT;
    if(ch&&!ch.virtual&&!ch.legacy&&(can('ch_post')||it.asg===me||own))A.mainEl.appendChild(composer({channel:ch.id,item:sidOf(d.id,it.id),doc:d.id,label:'ข้อความในจุดตรวจนี้',placeholder:'คุยเรื่องจุดนี้…',note:A.ONLINE?null:'โหมดออฟไลน์: ข้อความเก็บในเครื่องนี้เท่านั้น'}));
  };
  function sidOf(docId,itemId){return docId+'.'+itemId}
  function sheet(title,build){
    var back=el('div',{class:'qa-sheet',role:'dialog','aria-modal':'true','aria-label':title}),box=el('div',{class:'qa-sb'});
    function close(){document.removeEventListener('keydown',key,true);back.remove()}
    function key(e){if(e.key==='Escape'){e.stopPropagation();close()}}
    box.appendChild(el('h2',null,title));build(box,close);back.appendChild(box);
    back.addEventListener('mousedown',function(e){if(e.target===back)close()});document.addEventListener('keydown',key,true);
    A.root.appendChild(back);var f=box.querySelector('input,textarea,button');if(f)f.focus();return close;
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
      A.W.projectPeople().then(function(ps){(ps||[]).filter(function(p){return p.base!=='viewer'}).forEach(function(p){sel.appendChild(el('option',{value:p.id},p.name||p.email))});sel.value=x.it.asg||''});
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
  function v35(){var O=window.__qcOnline;return !!(A.ONLINE&&O&&O.v&&O.v()>=35)}
  function recheckSheet(x,pre){
    sheet('ตรวจซ้ำ · '+itemTitle(x.it),function(box,close){
      var res='',after=[],early=v35()&&x.st.k!=='re',note=el('textarea',{'aria-label':'หมายเหตุผลตรวจซ้ำ',placeholder:early?'เหตุผลที่ปิดโดยยังไม่มีใครแจ้งแก้ เช่น แก้ต่อหน้าแล้ว':'หมายเหตุ (ต้องใส่เมื่อยังไม่ผ่าน)'});
      var tri=el('div',{class:'qa-actions',role:'radiogroup','aria-label':'ผลตรวจซ้ำ'});
      [['ok','ผ่าน'],['bad','ยังไม่ผ่าน']].forEach(function(r){var b=el('button',{type:'button',role:'radio','aria-checked':'false',class:'qa-btn big'},r[1]);
        b.addEventListener('click',function(){res=r[0];tri.querySelectorAll('button').forEach(function(y){y.setAttribute('aria-checked',y===b?'true':'false');y.classList.toggle('pri',y===b)})});tri.appendChild(b);if(pre===r[0])b.click()});
      box.append(tri,el('label',{class:'qa-field'},el('span',null,'หมายเหตุ'),note));photoPicker(box,after);
      var go_=el('button',{type:'button',class:'qa-btn pri big'},'บันทึกผลตรวจซ้ำ');
      go_.addEventListener('click',function(){
        if(!res){flash('เลือกผลตรวจซ้ำก่อน');return}if(res==='bad'&&!note.value.trim()){flash('บอกเหตุผลที่ยังไม่ผ่าน');note.focus();return}
        if(res==='ok'&&early&&!note.value.trim()){flash('ยังไม่มีใครแจ้งแก้จุดนี้ บอกเหตุผลที่ปิด');note.focus();return}
        go_.disabled=true;window.__qcOnline.recheck(x.doc.id,x.it.id,res,note.value.trim(),after).then(function(){close();flash(res==='ok'?'ปิดงานแล้ว':'ส่งกลับให้แก้อีกครั้ง');refresh()},function(e){go_.disabled=false;flash((e&&e.message)||'บันทึกไม่สำเร็จ')});
      });
      box.appendChild(go_);
    });
  }

  return {assignSheet_:assignSheet_,avatar:avatar,canPost:canPost,chatRoom:chatRoom,chatRooms:chatRooms,composer:composer,evRow:evRow,fixSheet:fixSheet,loadDoc:loadDoc,msgView:msgView,photoImg:photoImg,photoPicker:photoPicker,photoRow:photoRow,recheckSheet:recheckSheet,repCard:repCard,shareSheet:shareSheet,sheet:sheet,shrink:shrink,sidOf:sidOf};
};
