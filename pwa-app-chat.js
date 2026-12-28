/* Chat: channel feed, chat rooms, composer, check-item thread
   Split out of pwa-app.js: the shell hands this module a context A (its helpers, and getters for shared state:
   M, W, mainEl, asideEl, ONLINE, route, root, liveFeed, sticky); the module returns what the shell uses from it. Loaded before pwa-app.js. */
window.QAchat=function(A){
  'use strict';
  var VIEWS=A.VIEWS,can=A.can,chById=A.chById,colorOf=A.colorOf,docTitle=A.docTitle,el=A.el,flash=A.flash,fmtDate=A.fmtDate,fmtTime=A.fmtTime,header=A.header,ic=A.ic,ini=A.ini,itemTitle=A.itemTitle,lsJ=A.lsJ,myId=A.myId,refresh=A.refresh,txt=A.txt,zoneBoard=A.zoneBoard;
  /* ---------- view: channel feed (M2 / desktop Main) ---------- */
  function photoImg(id,alt){var u=A.W.photoUrl?A.W.photoUrl(id):'';var i=el('img',{src:u||'',alt:alt||'รูป',loading:'lazy'});return i}
  /* a photo that opens large when pressed; orig = the photo as taken, when this one has drawing on it */
  function photoBig(id,alt,orig){var i=photoImg(id,alt);i.className='u2-big';i.tabIndex=0;i.setAttribute('role','button');
    function open(e){e.preventDefault();e.stopPropagation();viewPhoto(id,alt,orig,i)}
    i.addEventListener('click',open);i.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' ')open(e)});return i}
  /* the photo at full width. A 2:1 photo (as 360° cameras save them) is turned around by dragging sideways. */
  function viewPhoto(id,alt,orig,from){
    sheet(alt||'รูป',function(box,close){
      var stage=el('div',{class:'u2-list'}),src=function(a){return A.W.photoUrl?A.W.photoUrl(a):''};
      function show(a){var im=el('img',{class:'u2-view',src:src(a),alt:alt||'รูป'});stage.textContent='';stage.appendChild(im);
        im.addEventListener('load',function(){var r=im.naturalWidth/im.naturalHeight;if(!(r>=1.9&&r<=2.1)||!im.isConnected)return;
          var x=0,at=null,v=el('div',{class:'u2-360',role:'img','aria-label':'ภาพ 360 องศา',tabindex:'0'}),put=function(d){x+=d;v.style.backgroundPosition=x+'px 50%'};v.style.backgroundImage='url("'+im.src+'")';
          v.addEventListener('pointerdown',function(e){at=e.clientX;try{v.setPointerCapture(e.pointerId)}catch(z){}});v.addEventListener('pointermove',function(e){if(at!==null){put(e.clientX-at);at=e.clientX}});
          ['pointerup','pointercancel'].forEach(function(t){v.addEventListener(t,function(){at=null})});v.addEventListener('keydown',function(e){if(e.key==='ArrowLeft'||e.key==='ArrowRight')put(e.key==='ArrowLeft'?40:-40)});
          stage.textContent='';stage.append(v,el('p',{class:'u2-mu'},'ภาพ 360 องศา · ลากเพื่อหมุนดู'))})}
      function btn(t,f){var b=el('button',{type:'button',class:'qa-btn'},t);b.addEventListener('click',f);return b}
      box.appendChild(stage);show(id);
      if(orig&&orig!==id){var on=false,b=btn('ดูรูปต้นฉบับ',function(){on=!on;show(on?orig:id);b.textContent=on?'ดูรูปที่วาดแล้ว':'ดูรูปต้นฉบับ'});box.appendChild(b)}
      var g=from&&from.closest('.u2-ph,.qa-photos'),l=/** @type {HTMLElement[]} */(g?[].slice.call(g.querySelectorAll('.u2-big')):[]),k=l.indexOf(from);
      if(l.length>1)box.appendChild(btn('รูปถัดไป ('+(k+1)+' จาก '+l.length+')',function(){close();l[(k+1)%l.length].click()}));
      box.appendChild(btn('ปิด',close));
    });
  }
  function avatar(uidv,name){return el('span',{class:'qa-av',style:'background:'+colorOf(uidv),'aria-hidden':'true'},ini(name))}
  function msgView(m){
    var me=m.author===myId()||m.author==='me',who=me?'คุณ':A.W.nameOf(m.author);
    var box=el('div',{class:'qa-msg'+(me?' me':''),'data-mid':m.id!=null?String(m.id):null});
    var b=el('div',{class:'qa-bub'},el('div',{class:'who'},el('b',null,who),txt(' · '+fmtTime(m.created_at))));
    if(m.body)b.appendChild(el('div',{class:'txt'},m.body));
    if((m.photos||[]).length){var ph=el('div',{class:'qa-photos'});m.photos.forEach(function(p){ph.appendChild(photoBig(p,'รูปในข้อความ'))});b.appendChild(ph)}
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
  /* external share (D-Share): PDF of the report on a link that expires; the chooser picks 1 / 7 / 30 days */
  function shareSheet(d){
    sheet('ส่ง '+docTitle(d.data)+' ให้คนนอก',function(box,close){
      if(!A.ONLINE){
        box.appendChild(el('p',{style:'margin:0'},'โหมดออฟไลน์: ส่งเป็นไฟล์ (PDF หรือ ZIP) ผ่าน LINE / อีเมล · ลิงก์หมดอายุใช้ได้ในโหมดออนไลน์'));
        var f=el('button',{type:'button',class:'qa-btn pri big'},'เลือกวิธีส่ง');f.addEventListener('click',function(){close();A.go('#/reports/send/'+encodeURIComponent(d.id))});box.appendChild(f);return}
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
        window.__qcRep.file('full',d.data,d.id).then(function(b){return A.W.share(d.id,b,days)}).then(function(url){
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
  /* item 21: announcements — "รับทราบ" separate from opening; the poster / PM sees who read and who acknowledged */
  function ackBars(feed,msgs){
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
  /* a sub-item's steps and reports (its timeline and the chat rooms: pwa-ui2-jobs.js) */
  VIEWS.c=function(chId){
    var c=chById(chId);if(!c){A.mainEl.appendChild(header('ไม่พบหน้านี้','',{back:'#/'}));A.mainEl.appendChild(el('p',{class:'qa-empty'},'ไม่พบงานย่อยนี้ หรือคุณไม่มีสิทธิ์เห็น'));return}
    if(c.id!==chId){location.replace('#/c/'+encodeURIComponent(c.id));return}
    zoneBoard(c,chId)};
  /* the chat tab: the room used last, else the project room */
  VIEWS.chat=function(){var rooms=chatRooms(),last=lsJ('qa-lastroom:'+A.M.project,''),r=rooms.filter(function(c){return c.id===last})[0]||rooms.filter(function(c){return c.kind==='topic'})[0]||rooms[0];
    if(r){location.replace('#/c/'+encodeURIComponent(r.id));return}
    var p=A.u.page({title:'แชท',back:['วันนี้','#/today']});p.add(A.u.mu('ยังไม่มีห้องแชท'),)};
  /* one room for the project in this version; rooms a team already made stay, the announcement room only when something was said there */
  function chatRooms(){return A.M.channels.filter(function(c){if(c.kind==='topic')return true;if(c.kind!=='announce')return false;
    var k='qa-ann:'+c.id;if(A.M.unread[c.id])A.lsSJ(k,1);return !!A.lsJ(k,0)})}
  function sidOf(docId,itemId){return docId+'.'+itemId}
  function sheet(title,build,shut){
    var back=el('div',{class:'qa-sheet',role:'dialog','aria-modal':'true','aria-label':title}),box=el('div',{class:'qa-sb'});
    function close(){document.removeEventListener('keydown',key,true);back.remove();if(shut)shut()}
    function key(e){if(e.key==='Escape'){e.stopPropagation();close()}}
    box.appendChild(el('h2',null,title));build(box,close);back.appendChild(box);
    back.addEventListener('mousedown',function(e){if(e.target===back)close()});document.addEventListener('keydown',key,true);
    A.root.appendChild(back);var f=box.querySelector('input,textarea,button');if(f)f.focus();return close;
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

  return {assignSheet_:assignSheet_,avatar:avatar,canPost:canPost,ackBars:ackBars,chatRooms:chatRooms,composer:composer,msgView:msgView,photoBig:photoBig,photoImg:photoImg,viewPhoto:viewPhoto,shareSheet:shareSheet,sheet:sheet,shrink:shrink,sidOf:sidOf};
};
