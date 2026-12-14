/* P2-12 (usability review 14 Dec): quick capture from a photo, on any page that knows its sub-item.
   QCQuick.mount(container, ctx) puts a floating camera button in container (it goes when the page is redrawn);
   ctx = {zone: sub-item name, zid: its channel id online ('' offline), project: project name,
          open(docId, itemId): open the report at the item, flash(msg): a message}.
   Tap → the camera (the phone's own) → one sheet: the photo, a note (the keyboard's microphone types speech) and
   three result buttons: one tap saves the item into that day's draft report of the sub-item (one per day per sub-item,
   made when missing — window.__qcForm.quickAdd in index.html). Checklist and signatures follow later in the report.
   From opening the app: sub-item (1) → camera (2) → shutter (3) → ไม่ผ่าน (4). */
(function(){
  'use strict';
  if(window.QCQuick)return;
  var RES=[['ok','ผ่าน','check'],['fix','ต้องแก้','warn'],['bad','ไม่ผ่าน','x']];
  function E(tag,attrs,kids){var n=document.createElement(tag);Object.keys(attrs||{}).forEach(function(k){var v=attrs[k];if(v==null||v===false)return;if(k==='class')n.className=v;else n.setAttribute(k,v===true?'':v)});
    (kids||[]).forEach(function(c){if(c!=null)n.appendChild(typeof c==='string'?document.createTextNode(c):c)});return n}
  function icon(n,s){return window.QCU&&QCU.ic?QCU.ic(n,s||22):document.createTextNode('')}
  function say(ctx,m){if(ctx&&ctx.flash)ctx.flash(m);else if(window.QCU&&QCU.snack)QCU.snack(m,{})}
  function picker(onFile){var fi=E('input',{type:'file',accept:'image/*',capture:'environment',hidden:true,class:'qq-file','aria-hidden':'true',tabindex:'-1'});
    fi.addEventListener('change',function(){var f=fi.files&&fi.files[0];fi.value='';if(f)onFile(f)});return fi}
  function mount(container,ctx){
    if(!container||!ctx||!ctx.zone)return null;
    var old=container.querySelector(':scope > .qq-fab-box');if(old)old.remove();
    var fi=picker(function(f){sheet(ctx,f)});
    var b=E('button',{type:'button',class:'qq-fab','aria-label':'ถ่ายรูปบันทึกด่วน · '+ctx.zone,title:'บันทึกด่วนจากรูป · '+ctx.zone},[icon('camera',26)]);
    b.addEventListener('click',function(){fi.click()});
    var box=E('div',{class:'qq-fab-box'},[b,fi]);container.appendChild(box);return box}
  function sheet(ctx,file){
    var host=document.getElementById('qa')||document.body,url='';try{url=URL.createObjectURL(file)}catch(e){}
    var back=E('div',{class:'qq-sheet',role:'dialog','aria-modal':'true','aria-label':'บันทึกด่วน · '+ctx.zone});
    var note=E('textarea',{'aria-label':'หมายเหตุ',class:'qq-note',rows:'2',placeholder:'หมายเหตุ (ไม่บังคับ) · กดไมค์บนแป้นพิมพ์เพื่อพูดแทนพิมพ์'});
    var err=E('p',{class:'qq-err',role:'alert',hidden:true});
    var again=E('button',{type:'button',class:'qq-btn'},[icon('camera',18),'ถ่ายใหม่']),cancel=E('button',{type:'button',class:'qq-btn'},['ยกเลิก']);
    var fi=picker(function(f){file=f;try{if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);img.src=url}catch(e){}});
    var img=E('img',{class:'qq-img',src:url,alt:'รูปที่ถ่าย'});
    var rb=E('div',{class:'qq-res',role:'group','aria-label':'ผลตรวจ · แตะเพื่อบันทึก'});
    var btns=RES.map(function(r){var x=E('button',{type:'button',class:'qq-r qq-'+r[0],'data-res':r[0]},[icon(r[2],22),r[1]]);x.addEventListener('click',function(){go(r)});rb.appendChild(x);return x});
    var box=E('div',{class:'qq-sb'},[E('h2',null,['บันทึกด่วน · ',E('span',{class:'qq-z'},[ctx.zone])]),img,note,rb,
      E('p',{class:'qq-help'},['แตะผลเพื่อบันทึกลงรายงานร่างของวันนี้ในข้อย่อยนี้ · เติมเช็กลิสต์และลงนามทีหลังในรายงาน']),err,E('div',{class:'qq-row'},[again,cancel,fi])]);
    back.appendChild(box);
    function key(e){if(e.key==='Escape'){e.stopPropagation();close()}}
    function close(){document.removeEventListener('keydown',key,true);back.remove();try{if(url)URL.revokeObjectURL(url)}catch(e){}}
    again.addEventListener('click',function(){fi.click()});cancel.addEventListener('click',close);
    back.addEventListener('mousedown',function(e){if(e.target===back)close()});document.addEventListener('keydown',key,true);
    function go(r){
      var F=window.__qcForm;if(!F||!F.quickAdd){err.textContent='ยังบันทึกไม่ได้ · รอแอปโหลดเสร็จแล้วลองใหม่';err.hidden=false;return}
      btns.forEach(function(x){x.disabled=true});err.hidden=true;var lbl=r[1];
      F.quickAdd({project:ctx.project,zone:ctx.zone,zid:ctx.zid||'',res:r[0],note:note.value,file:file}).then(function(o){close();
        var s=(o.made?'เริ่มรายงานร่างวันนี้':'เพิ่มในรายงานร่างวันนี้')+(o.docno?' '+o.docno:'')+' · '+lbl;
        if(window.QCU&&QCU.snack)QCU.snack(s,{action:'เปิดรายงาน',ms:6000,onAction:function(){if(ctx.open)ctx.open(o.id,o.item)}});else say(ctx,s)},
      function(e){btns.forEach(function(x){x.disabled=false});var m=(e&&e.message)||'บันทึกไม่สำเร็จ';err.textContent=(window.QCU&&QCU.humanize?QCU.humanize(m):m)+' · รูปยังอยู่ ลองอีกครั้ง';err.hidden=false})}
    host.appendChild(back);setTimeout(function(){btns[2].focus()},0);   /* the usual case first: ไม่ผ่าน is where the focus starts */
    return back}
  window.QCQuick={mount:mount,sheet:sheet};
})();
