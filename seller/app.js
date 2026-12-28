/* Seller's back office (หลังบ้านคนขาย). See seller/README.md. Everything shown comes from public.seller_* functions
   (seller/db/001_seller.sql), which only answer the owner after the second step. No secret is kept in this file:
   the key below is the public one. The sign-in lives in sessionStorage, so closing the tab signs out. */
(function(){
'use strict';
var CFG={url:'https://xungmwndmtvtnudivyta.supabase.co',key:'sb_publishable_47Ki6OdrhdAt-eSBVMabQg_CYmpKNAr',test:true};
var sb=supabase.createClient(CFG.url,CFG.key,{auth:{storageKey:'qc-seller',storage:window.sessionStorage,detectSessionInUrl:false}});
var S=null,KEYS={mgmt:false},yes=null,timer=0,checking=false;
function $(i){return document.getElementById(i)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
function B(n){return Math.round(n||0).toLocaleString('en-US')}
var MON=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
function day(d){var p=String(d).slice(0,10).split('-');return +p[2]+' '+MON[p[1]-1]+' '+(+p[0]+543)}
function when(t){if(!t)return 'ยังไม่เคย';var d=new Date(new Date(t).getTime()+7*36e5),iso=d.toISOString();
  return (iso.slice(0,10)===S.today?'วันนี้':day(iso))+' '+iso.slice(11,16)}
function size(b){b=+b||0;return b>=1e9?(b/1e9).toFixed(1)+' GB':b>=1e6?Math.round(b/1e6)+' MB':'ไม่ถึง 1 MB'}
var PLAN={trial:'ทดลองฟรี 30 วัน',project:'รายโครงการ',org:'บริษัท'};
function gbOf(c){return c.plan==='trial'?2:c.plan==='org'?200:20*c.quota}
function C(id){return S.customers.filter(function(c){return c.id===id})[0]}

/* ---------- talking to the server ---------- */
var SAY=[[/second step|^denied$/,'หมดเวลาเข้าใช้ กรุณาเข้าสู่ระบบใหม่'],[/not allowed/,'บัญชีนี้ไม่ใช่เจ้าของหลังบ้าน'],[/quota below use/,'ลูกค้าใช้อยู่มากกว่าจำนวนนี้ ให้ลูกค้าปิดโครงการก่อนจึงลดได้'],
  [/back to trial/,'ลูกค้าที่ซื้อแล้วกลับไปทดลองฟรีไม่ได้'],[/blocked project/,'เซิร์ฟเวอร์นี้คือแอปจริงที่ใช้อยู่ ยังไม่อนุญาตให้คุมจากหลังบ้านทดสอบ'],[/customers_ref_key|duplicate key/,'เซิร์ฟเวอร์นี้ผูกกับลูกค้ารายอื่นอยู่แล้ว'],
  [/customers_ref_check/,'รหัสเซิร์ฟเวอร์ต้องเป็นตัวอักษรเล็ก 20 ตัว'],[/customers_quota_check/,'จำนวนโครงการต้องอยู่ระหว่าง 1 ถึง 200'],[/newest payment/,'ยกเลิกได้เฉพาะรายการล่าสุดของลูกค้ารายนั้น'],
  [/nothing to pay/,'แพ็กเกจนี้ยังไม่มียอดต้องจ่าย ให้ตั้งราคาหรือเปลี่ยนแพ็กเกจก่อน'],[/Invalid login/i,'อีเมลหรือรหัสผ่านไม่ถูกต้อง'],[/not confirmed/i,'ยังไม่ได้กดลิงก์ยืนยันในอีเมล'],[/already registered/i,'อีเมลนี้มีบัญชีแล้ว ให้เข้าสู่ระบบ'],
  [/Password should|weak/i,'รหัสผ่านง่ายเกินไป ใช้อย่างน้อย 12 ตัว'],[/rate limit|security purposes/i,'ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่'],[/Invalid TOTP|invalid.*code/i,'รหัส 6 หลักไม่ถูกต้อง ดูรหัสล่าสุดในแอปแล้วลองใหม่'],
  [/IP address/i,'เครือข่ายเปลี่ยนระหว่างยืนยัน ลองกดอีกครั้ง หรือสลับไปใช้ Wi-Fi'],[/fetch|network|timeout/i,'ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่']];
function thai(e){var m=String((e&&(e.message||e.error_description))||e);for(var i=0;i<SAY.length;i++)if(SAY[i][0].test(m))return SAY[i][1];return 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง ถ้ายังไม่ได้ให้ส่งข้อความนี้ให้ IT: '+m.slice(0,140)}
function rpc(fn,a){return sb.rpc(fn,a||{}).then(function(r){if(r.error)throw r.error;return r.data})}
function ops(body){return sb.auth.getSession().then(function(r){var s=r.data.session;if(!s)throw new Error('second step');
  return fetch(CFG.url+'/functions/v1/seller-ops',{method:'POST',headers:{'Content-Type':'application/json',apikey:CFG.key,Authorization:'Bearer '+s.access_token},body:JSON.stringify(body)})})
  .then(function(r){return r.json().catch(function(){return {}}).then(function(j){if(!r.ok)throw new Error(j.error||'server '+r.status);return j})})}
function load(){return rpc('seller_state').then(function(d){S=d;draw()})}

/* ---------- getting in: email + password, then the authenticator app, then (first time) the one-time code ---------- */
function gate(html){$('app').hidden=true;$('gate').hidden=false;$('gate').innerHTML='<h1>หลังบ้านคนขาย</h1><p class="sub">'+(CFG.test?'ระบบทดสอบ · ':'')+'เข้าได้เฉพาะเจ้าของ</p><form class="card" id="gf">'+html+'<p class="err" id="gerr" role="alert"></p></form>'}
function onGate(fn){var f=$('gf');f.addEventListener('submit',function(e){e.preventDefault();$('gerr').textContent='';f.classList.add('busy');
  Promise.resolve().then(fn).catch(function(x){$('gerr').textContent=thai(x)}).then(function(){f.classList.remove('busy')})})}
function inp(id,l,t,x){return '<label class="f">'+l+'<input id="'+id+'" type="'+(t||'text')+'" '+(x||'')+'></label>'}
function signIn(note){gate((note?'<p>'+esc(note)+'</p>':'')+inp('ge','อีเมล','email','autocomplete="username" required')+inp('gp','รหัสผ่าน','password','autocomplete="current-password" required')+'<button class="btn p">เข้าสู่ระบบ</button><button type="button" class="link" id="gnew">ใช้ครั้งแรก ตั้งบัญชีเจ้าของ</button>');
  $('gnew').addEventListener('click',signUp);
  onGate(function(){return sb.auth.signInWithPassword({email:$('ge').value.trim(),password:$('gp').value}).then(function(r){if(r.error)throw r.error;return enter()})})}
function signUp(){gate('<p>ตั้งครั้งเดียว ขั้นสุดท้ายจะขอรหัสตั้งค่าที่ Claude ส่งให้คุณ</p>'+inp('ge','อีเมล','email','autocomplete="username" required')+inp('gp','ตั้งรหัสผ่าน อย่างน้อย 12 ตัว','password','autocomplete="new-password" minlength="12" required')+'<button class="btn p">สร้างบัญชี</button><button type="button" class="link" id="gback">มีบัญชีแล้ว เข้าสู่ระบบ</button>');
  $('gback').addEventListener('click',function(){signIn()});
  onGate(function(){return sb.auth.signUp({email:$('ge').value.trim(),password:$('gp').value}).then(function(r){if(r.error)throw r.error;
    return r.data.session?enter():signIn('ส่งอีเมลยืนยันแล้ว กดลิงก์ในอีเมล จากนั้นกลับมาหน้านี้แล้วเข้าสู่ระบบ ถ้าลิงก์พาไปหน้าที่เปิดไม่ขึ้น ไม่เป็นไร ถือว่ายืนยันแล้ว')})})}
function enter(){return rpc('seller_me').then(function(me){
  if(me.owner&&me.aal2)return start();
  if(me.aal2)return claim();
  return sb.auth.mfa.listFactors().then(function(r){if(r.error)throw r.error;var f=(r.data.totp||[]).filter(function(x){return x.status==='verified'})[0];
    if(f)return code(f.id);
    return Promise.all((r.data.all||[]).filter(function(x){return x.status!=='verified'}).map(function(x){return sb.auth.mfa.unenroll({factorId:x.id})})).then(enroll)})})}
var CODE='inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" required';
/* a phone network can change address between the two calls the check makes; the server then refuses, so ask again */
function verify(id,n){return sb.auth.mfa.challengeAndVerify({factorId:id,code:$('gc').value.replace(/\s/g,'')}).then(function(r){
  if(r.error){if(/IP address/i.test(r.error.message)&&(n||0)<4)return verify(id,(n||0)+1);throw r.error}return enter()})}
function code(id){gate(inp('gc','รหัส 6 หลักจากแอปยืนยันตัวตน','text',CODE)+'<button class="btn p">ยืนยัน</button><button type="button" class="link" id="gout">ใช้บัญชีอื่น</button>');$('gout').addEventListener('click',out);$('gc').focus();onGate(function(){return verify(id)})}
function enroll(){return sb.auth.mfa.enroll({factorType:'totp',friendlyName:'seller-'+Date.now(),issuer:'QC App หลังบ้าน'}).then(function(r){if(r.error)throw r.error;var t=r.data.totp;
  gate('<b>เพิ่มรหัสชั้นที่สอง</b><p>คนที่รู้รหัสผ่านอย่างเดียวจะเข้าหลังบ้านไม่ได้</p><ol style="padding-left:20px"><li>ลงแอป Google Authenticator ในมือถือ</li><li>กดเครื่องหมายบวก แล้วสแกนรูปนี้</li><li>พิมพ์เลข 6 หลักที่ขึ้นในแอป</li></ol><img alt="QR สำหรับแอปยืนยันตัวตน" id="gqr"><details><summary>เปิดหน้านี้ในมือถือเครื่องเดียวกัน สแกนไม่ได้</summary><p>ในแอปเลือก “ป้อนคีย์การตั้งค่า” แล้ววางรหัสนี้</p><code>'+esc(t.secret)+'</code></details>'+inp('gc','เลข 6 หลัก','text',CODE)+'<button class="btn p">ยืนยัน</button>');
  $('gqr').src=t.qr_code;onGate(function(){return verify(r.data.id)})})}
function claim(){gate('<p>ขั้นสุดท้าย ใส่รหัสตั้งค่าที่ Claude ส่งให้ ใช้ได้ครั้งเดียว</p>'+inp('gk','รหัสตั้งค่า','text','autocomplete="off" required')+'<button class="btn p">เปิดหลังบ้าน</button><button type="button" class="link" id="gout">ใช้บัญชีอื่น</button>');$('gout').addEventListener('click',out);
  onGate(function(){return rpc('seller_claim',{p_code:$('gk').value}).then(function(ok){if(!ok)throw new Error('claim');return start()}).catch(function(e){if(e.message==='claim'){$('gerr').textContent='รหัสตั้งค่าไม่ถูกต้อง หรือถูกใช้ไปแล้ว';return}throw e})})}
function out(){return sb.auth.signOut({scope:'local'}).then(function(){S=null;$('main').innerHTML='';signIn()})}
function start(){return load().then(function(){$('gate').hidden=true;$('gate').innerHTML='';$('app').hidden=false;
  ops({action:'keys'}).then(function(k){KEYS=k;draw()}).catch(function(){});checkAll(false)})}

/* ---------- what the numbers mean ---------- */
function st(c){return c.days<0?(c.plan==='trial'?['ทดลองครบแล้ว','red']:['เลยกำหนด '+-c.days+' วัน','red']):c.plan==='trial'?['ทดลอง เหลือ '+c.days+' วัน','warn']:c.days<=14?['หมดใน '+c.days+' วัน','warn']:['ใช้งานได้','ok']}
function sv(c){return !c.ref?['ยังไม่มีเซิร์ฟเวอร์','']:!c.check?['ยังไม่ได้ตรวจ','']:c.check.ok?['ปกติ','ok']:['เปิดไม่ได้','red']}
function bk(c){var b=c.backups[0];if(!c.reports)return ['ยังไม่ได้ตั้งสำรอง','warn'];if(!b)return ['รอรายงานแรก',''];if(!b.ok)return ['ไม่สำเร็จ','red'];return Date.now()-new Date(b.at)>36*36e5?['ขาดช่วง','red']:['ครบ','ok']}
function income(){return S.customers.reduce(function(a,c){return a+(c.days>=0?c.month:0)},0)}
function cost(){var n=S.customers.filter(function(c){return c.ref}).length;return n?S.prices.first_cost+(n-1)*S.prices.next_cost:0}
function todo(){var t=[];S.customers.forEach(function(c){var n=esc(c.name),u=c.usage&&(+c.usage.file_bytes)/1e9/gbOf(c);
  if(c.check&&!c.check.ok)t.push([0,'แอปของ '+n+' เปิดไม่ได้','ตรวจเมื่อ '+when(c.check.at),btn('check',c.id,'ตรวจอีกครั้ง','p')]);
  if(c.ref&&c.reports&&bk(c)[1]==='red')t.push([1,'สำรองข้อมูลของ '+n+' '+(bk(c)[0]==='ขาดช่วง'?'ขาดไปเกินหนึ่งวัน':'ไม่สำเร็จ'),'ข้อมูลในแอปยังอยู่ แต่ไม่มีสำเนาล่าสุด ส่งเรื่องให้ IT ดู',btn('it',c.id,'คัดลอกข้อความให้ IT','p')]);
  if(u>=.8)t.push([2,'พื้นที่ของ '+n+' ใกล้เต็ม','ใช้ไป '+Math.round(u*100)+'% ของแพ็กเกจ',lnk('customers-'+c.id,'ดูลูกค้า')]);
  if(c.days<=(c.plan==='trial'?7:14))t.push([3,n+(c.plan==='trial'?(c.days<0?' ทดลองครบแล้ว':' ทดลองครบในอีก '+c.days+' วัน'):(c.days<0?' เลยกำหนดจ่าย '+-c.days+' วัน':' ครบกำหนดจ่ายในอีก '+c.days+' วัน')),c.plan==='trial'?'ชวนซื้อต่อ ข้อมูลเดิมอยู่ครบ':'ยอด '+B(c.month)+' บาท',btn('tell',c.id,'เตรียมข้อความ','p')])});
  return t.sort(function(a,b){return a[0]-b[0]})}

/* ---------- pages ---------- */
var IC={home:'<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>',customers:'<path d="M4 21V5l9-3v19M13 9l7 2v10M2 21h20M8 8v0M8 12v0M8 16v0"/>',money:'<rect x="2" y="6" width="20" height="13" rx="2"/><circle cx="12" cy="12.500" r="3"/>',servers:'<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.500v0M7 17.500v0"/>',history:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>'};
var MENU=[['home','หน้าแรก'],['customers','ลูกค้า'],['money','การเงิน'],['servers','เซิร์ฟเวอร์'],['history','ทำไปแล้ว']];
function face(k){return '<svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="25" fill="currentColor"/>'+(k?'<path d="M15 27l8 8 15-17" fill="none" stroke="var(--okbg)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>':'<path d="M26 13v16M26 38v.1" fill="none" stroke="var(--warnbg)" stroke-width="6" stroke-linecap="round"/>')+'</svg>'}
function state(ok,h,p){return '<div class="state '+(ok?'good':'bad')+'">'+face(ok)+'<div><b>'+h+'</b>'+p+'</div></div>'}
function btn(a,v,t,c){return '<button type="button" class="btn '+(c||'')+'" data-a="'+a+'" data-v="'+esc(v)+'">'+t+'</button>'}
function lnk(h,t){return '<a class="btn p" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center" href="#'+h+'">'+t+'</a>'}
function kv(a,b){return '<div class="kv"><span>'+a+'</span><b>'+b+'</b></div>'}
function tag(x){return '<span class="tag '+x[1]+'">'+x[0]+'</span>'}
function row(a,b,t,h){var e=h?'a':'div';return '<'+e+(h?' href="#'+h+'"':'')+' class="row"><div><b>'+a+'</b><span>'+b+'</span></div>'+(t||'')+'</'+e+'>'}
function sum(a){return '<div class="card sum">'+a.map(function(x){return '<div><span>'+x[0]+'</span><b>'+x[1]+'</b></div>'}).join('')+'</div>'}
function rows(a,none){return '<div class="card">'+(a.join('')||'<p class="empty">'+none+'</p>')+'</div>'}
var V={
home:function(){var t=todo(),n=t.length,none=!S.customers.length;return '<h1>สวัสดีครับ คุณ Flok</h1><p class="sub">'+day(S.today)+'</p>'+
  (none?state(true,'หลังบ้านพร้อมใช้แล้ว','เริ่มจากเพิ่มลูกค้ารายแรก'):state(!n,n?'มี '+n+' เรื่องรอคุณ':'วันนี้ไม่มีเรื่องที่ต้องทำ',n?'กดปุ่มท้ายแต่ละเรื่องเพื่อจัดการ':'ถ้ามีเรื่องที่ต้องตัดสินใจ จะขึ้นที่หน้านี้'))+
  sum([['ลูกค้า',S.customers.length+' ราย'],['รายรับต่อเดือน',B(income())+' บาท'],['ค่าเซิร์ฟเวอร์ต่อเดือน',B(cost())+' บาท']])+
  (n?'<h2>เรื่องที่รอคุณ</h2><div class="card">'+t.map(function(x){return '<div class="row wrap"><div><b>'+x[1]+'</b><span>'+x[2]+'</span></div>'+x[3]+'</div>'}).join('')+'</div>':'')+
  '<div class="acts">'+btn('edit','','+ เพิ่มลูกค้า',n?'':'p')+btn('out','','ออกจากระบบ','onlyphone')+'</div>'},
customers:function(id){if(id&&C(id))return V.cust(C(id));return '<h1>ลูกค้า</h1><p class="sub">แต่ละบริษัทมีที่เก็บข้อมูลของตัวเอง ข้อมูลไม่ปนกัน</p><div class="head"><input id="q" type="search" placeholder="ค้นหาชื่อบริษัท" aria-label="ค้นหาชื่อบริษัท">'+btn('edit','','+ เพิ่มลูกค้า','p')+'</div><div id="list">'+V.list('')+'</div>'},
list:function(q){q=q.toLowerCase();return rows(S.customers.filter(function(c){return (c.name+c.contact).toLowerCase().indexOf(q)>=0}).map(function(c){return row(esc(c.name),PLAN[c.plan]+(c.usage?' · ใช้ '+c.usage.projects+' จาก '+c.quota+' โครงการ · ทำงานล่าสุด '+when(c.usage.last_work):''),tag(st(c)),'customers-'+c.id)}),S.customers.length?'ไม่พบ “'+esc(q)+'”':'ยังไม่มีลูกค้า')},
cust:function(c){var u=c.usage,p=u?Math.min(100,u.file_bytes/1e9/gbOf(c)*100):0,b=c.backups[0];return '<a class="back" href="#customers">‹ ลูกค้า</a><h1>'+esc(c.name)+'</h1><p class="sub">'+(esc([c.contact,c.phone].filter(Boolean).join(' · '))||'ยังไม่ได้ใส่ผู้ติดต่อ')+' &nbsp;'+tag(st(c))+'</p>'+
  '<div class="two"><section><h2 style="margin-top:0">แพ็กเกจและเงิน</h2><div class="card">'+kv('แพ็กเกจ',PLAN[c.plan]+(c.plan==='project'?' '+c.quota+' โครงการ':''))+kv('ราคา',c.month?B(c.month)+' บาทต่อเดือน':'ยังไม่เก็บเงิน')+kv(c.days<0?'หมดเมื่อ':'ใช้ได้ถึง',day(c.paid_until))+'</div><div class="acts">'+(c.plan==='trial'?btn('edit',c.id,'ลูกค้าซื้อแล้ว เลือกแพ็กเกจ','p'):btn('pay',c.id,'บันทึกรับเงิน','p'))+btn('tell',c.id,'เตรียมข้อความ')+btn('edit',c.id,'แก้ข้อมูล')+'</div></section>'+
  '<section><h2 style="margin-top:0">การใช้งาน</h2><div class="card">'+(u?kv('โครงการ',u.projects+' จาก '+c.quota)+kv('คนใช้งาน',B(u.people)+' คน')+kv('ใบตรวจ',B(u.inspections)+' ใบ')+kv('ทำงานล่าสุด',when(u.last_work))+'<div style="padding:12px 16px;border-top:1px solid var(--line)"><span class="note">พื้นที่เก็บรูปและไฟล์</span><div class="meter"><i style="width:'+p+'%"></i></div><b>'+size(u.file_bytes)+' จาก '+gbOf(c)+' GB</b></div>':'<p class="empty">'+(c.ref?'ยังอ่านการใช้งานของเซิร์ฟเวอร์นี้ไม่ได้':'ลูกค้ารายนี้ยังไม่มีเซิร์ฟเวอร์')+'</p>')+'</div><p class="note" style="margin-top:8px">คุณเห็นแค่จำนวน ไม่เห็นรูปหรือรายงานของลูกค้า</p></section></div>'+
  '<h2>เซิร์ฟเวอร์ของลูกค้ารายนี้</h2><div class="card">'+row('การทำงาน',c.check?'ตรวจเมื่อ '+when(c.check.at)+(c.check.ok?' · ตอบใน '+(c.check.ms/1000).toFixed(1)+' วินาที':''):'',tag(sv(c)))+row('สำเนาข้อมูล',b?'รายงานล่าสุด '+when(b.at):c.reports?'ยังไม่มีรายงานเข้ามา':'IT ต้องตั้งการสำรองให้ลูกค้ารายนี้ก่อน',tag(bk(c)))+'</div>'+
  (c.ref?'<div class="acts">'+btn('check',c.id,'ตรวจตอนนี้')+btn('restart',c.id,'แอปค้าง เริ่มใหม่')+btn('key',c.id,'ตั้งรายงานสำรองข้อมูล')+'</div>':'')},
money:function(){var i=income(),o=cost(),p=S.prices;return '<h1>การเงิน</h1><p class="sub">ประมาณการต่อเดือนจากลูกค้าที่ยังไม่หมดอายุ ยังไม่รวม VAT</p>'+sum([['รายรับ',B(i)+' บาท'],['ค่าเซิร์ฟเวอร์',B(o)+' บาท'],['เหลือ',B(i-o)+' บาท']])+
  '<h2>กำหนดจ่าย</h2>'+rows(S.customers.filter(function(c){return c.plan!=='trial'}).sort(function(a,b){return a.days-b.days}).map(function(c){return row(esc(c.name),B(c.month)+' บาท · '+day(c.paid_until),tag(st(c)),'customers-'+c.id)}),'ยังไม่มีลูกค้าที่จ่ายเงิน')+
  '<h2>รับเงินแล้ว</h2>'+rows(S.payments.map(function(y){return '<div class="row"><div><b class="'+(y.voided_at?'void':'')+'">'+esc(y.name)+'</b><span>'+B(y.amount)+' บาท · '+(y.period==='y'?'รายปี':'รายเดือน')+' · '+when(y.at)+(y.voided_at?' · ยกเลิกแล้ว':'')+'</span></div>'+(y.last&&!y.voided_at?btn('void',y.id,'ลงผิด ยกเลิก'):'')+'</div>'}),'ยังไม่มีรายการ')+
  '<h2>ราคาขาย</h2><div class="card">'+kv('รายโครงการ',B(p.proj_month)+' บาทต่อเดือน หรือ '+B(p.proj_year)+' บาทต่อปี')+kv('บริษัท',B(p.org_month)+' บาทต่อเดือน หรือ '+B(p.org_year)+' บาทต่อปี')+kv('ค่าเซิร์ฟเวอร์','รายแรก '+B(p.first_cost)+' บาท รายถัดไป '+B(p.next_cost)+' บาทต่อเดือน')+'</div><div class="acts">'+btn('prices','','แก้ราคา')+'</div>'},
servers:function(){var l=S.customers.filter(function(c){return c.ref}),bad=l.filter(function(c){return c.check&&!c.check.ok}).length,nb=l.filter(function(c){return bk(c)[1]!=='ok'}).length;return '<h1>เซิร์ฟเวอร์</h1><p class="sub">เครื่องที่เก็บข้อมูลและทำให้แอปทำงาน ระบบตรวจให้ทุกครั้งที่คุณเปิดหน้านี้</p>'+
  (l.length?state(!bad&&!nb,bad?'เปิดไม่ได้ '+bad+' ราย':'แอปเปิดได้ทุกรายที่ตรวจ',nb?'มี '+nb+' รายที่ยังไม่มีสำเนาข้อมูลล่าสุด':'มีสำเนาข้อมูลครบทุกราย')+'<h2>แต่ละราย</h2>':'')+rows(l.map(function(c){return row(esc(c.name),'สำเนาข้อมูล: '+bk(c)[0]+(c.usage?' · ไฟล์ '+size(c.usage.file_bytes)+' · ข้อมูล '+size(c.usage.db_bytes):''),tag(sv(c)),'customers-'+c.id)}),'ยังไม่มีเซิร์ฟเวอร์ของลูกค้า')+
  (l.length?'<div class="acts">'+btn('checkall','',checking?'กำลังตรวจ':'ตรวจทุกรายตอนนี้','p')+'</div>':'')+(KEYS.mgmt?'':'<p class="note" style="margin-top:12px">ปุ่มเริ่มเซิร์ฟเวอร์ใหม่ยังใช้ไม่ได้ เพราะยังไม่ได้ใส่กุญแจคุมเซิร์ฟเวอร์</p>')},
history:function(){return '<h1>สิ่งที่ทำไปแล้ว</h1><p class="sub">ระบบจดทุกการเปลี่ยนแปลงจากหลังบ้าน ลบหรือแก้ไม่ได้</p>'+rows(S.log.map(function(l){return row(esc(l.what),when(l.at))}),'ยังไม่มีรายการ')}};
function draw(top){if(!S)return;var h=(location.hash.slice(1)||'home'),i=h.indexOf('-'),k=i<0?h:h.slice(0,i),id=i<0?'':h.slice(i+1);if(!IC[k])k='home';
  var q=$('q')&&$('q').value;$('main').innerHTML=V[k](id);if(q&&$('q')){$('q').value=q;$('list').innerHTML=V.list(q)}
  $('nav').innerHTML='<p>หลังบ้านคนขาย<small>'+(CFG.test?'ระบบทดสอบ':'เห็นเฉพาะคุณ')+'</small></p>'+MENU.map(function(x){return '<a href="#'+x[0]+'"'+(x[0]===k?' aria-current="page"':'')+'><svg viewBox="0 0 24 24" aria-hidden="true">'+IC[x[0]]+'</svg>'+x[1]+'</a>'}).join('')+'<button type="button" class="foot" data-a="out">ออกจากระบบ</button>';
  if(top)window.scrollTo(0,0)}

/* ---------- doing things ---------- */
function toast(t){$('toast').innerHTML='<span>'+esc(t)+'</span><button type="button" data-a="hide">ปิด</button>';$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(function(){$('toast').hidden=true},7000)}
function ask(h,body,ok,fn,cls){yes=fn;$('dlg').innerHTML='<h2 id="dt">'+h+'</h2>'+body+'<p id="derr" class="err" role="alert"></p><div class="acts">'+(ok?btn('yes','',ok,cls||'p'):'')+btn('no','',ok?'ไม่ทำ':'ปิด')+'</div>';if(!$('dlg').open)$('dlg').showModal()}
function need(i,t){$(i).focus();throw {say:t}}
/* runs the dialog's action; the dialog stays open with a plain reason when the server says no */
function run(){var d=$('dlg');if(!yes||d.classList.contains('busy'))return;d.classList.add('busy');$('derr').textContent='';
  Promise.resolve().then(yes).then(function(keep){if(!keep)d.close()},function(e){$('derr').textContent=(e&&e.say)||thai(e)}).then(function(){d.classList.remove('busy')})}
function after(msg){return function(){return load().then(function(){toast(msg)})}}
function msgFor(c){var hi='สวัสดีครับ '+(c.contact||c.name)+' ';return c.plan==='trial'?hi+'ช่วงทดลองของ '+c.name+(c.days<0?' ครบแล้วเมื่อ ':' ครบวันที่ ')+day(c.paid_until)+' ใช้ต่อได้เลยโดยข้อมูลอยู่ครบ เริ่มต้น '+B(S.prices.proj_month)+' บาทต่อโครงการต่อเดือนครับ'
  :hi+'แพ็กเกจของ '+c.name+(c.days<0?' ครบกำหนดแล้วเมื่อ ':' ครบกำหนด ')+day(c.paid_until)+' ยอด '+B(c.month)+' บาท โอนแล้วส่งสลิปมาทางนี้ได้เลยครับ'}
function copyBox(h,p,text){ask(h,'<p>'+p+'</p><label class="f">ข้อความ<textarea id="fm" rows="6">'+esc(text)+'</textarea></label>','คัดลอก',function(){var t=$('fm');return navigator.clipboard.writeText(t.value).then(function(){toast('คัดลอกแล้ว วางใน LINE ได้เลย')},function(){t.select();throw {say:'คัดลอกเองไม่ได้ กดค้างที่ข้อความแล้วเลือกคัดลอก'}})})}
function check(id){return ops({action:'check',customer:id})}
function checkAll(force){if(checking||!S)return;var l=S.customers.filter(function(c){return c.ref&&(force||!c.check||Date.now()-new Date(c.check.at)>6e5)});if(!l.length)return;checking=true;draw();var bad=0;
  l.reduce(function(p,c){return p.then(function(){return check(c.id).catch(function(){bad++})})},Promise.resolve()).then(function(){checking=false;return load()}).then(function(){if(bad)toast('ตรวจไม่ได้ '+bad+' ราย ลองใหม่อีกครั้ง');else if(force)toast('ตรวจครบแล้ว')}).catch(function(e){checking=false;draw();toast(thai(e))})}
var A={hide:function(){$('toast').hidden=true},no:function(){$('dlg').close()},yes:run,out:out,checkall:function(){checkAll(true)},
  check:function(v){toast('กำลังตรวจ');check(v).then(function(r){return load().then(function(){toast(r.ok?'แอปเปิดได้ปกติ':'แอปเปิดไม่ได้ ลองกด “แอปค้าง เริ่มใหม่” หรือแจ้ง IT')})}).catch(function(e){toast(thai(e))})},
  edit:function(v){var c=v?C(v):null,x=c||{name:'',contact:'',phone:'',plan:'trial',quota:1,ref:''};
    ask(c?'แก้ข้อมูลลูกค้า':'เพิ่มลูกค้า',inp('fn','ชื่อบริษัท','text','maxlength="120" value="'+esc(x.name)+'"')+inp('fw','ชื่อผู้ติดต่อ','text','maxlength="120" value="'+esc(x.contact)+'"')+inp('ft','เบอร์โทรหรือ LINE','text','maxlength="60" value="'+esc(x.phone)+'"')+
      '<label class="f">แพ็กเกจ<select id="fp">'+Object.keys(PLAN).filter(function(k){return k!=='trial'||x.plan==='trial'}).map(function(k){return '<option value="'+k+'"'+(k===x.plan?' selected':'')+'>'+PLAN[k]+(k==='project'?' '+B(S.prices.proj_month)+' บาทต่อโครงการต่อเดือน':k==='org'?' '+B(S.prices.org_month)+' บาทต่อเดือน ถึง 8 โครงการ':'')+'</option>'}).join('')+'</select></label>'+
      '<div id="fqb">'+inp('fq','จำนวนโครงการที่ซื้อ','number','inputmode="numeric" min="1" max="200" value="'+x.quota+'"')+'</div><details><summary>ส่วนสำหรับ IT</summary>'+inp('fr','รหัสเซิร์ฟเวอร์ (project ref)','text','autocomplete="off" value="'+esc(x.ref||'')+'"')+inp('fk','กุญแจสาธารณะ (publishable key)'+(c?' เว้นว่างไว้ถ้าไม่เปลี่ยน':''),'text','autocomplete="off"')+'</details>','บันทึก',function(){
      var p={id:c?c.id:'',name:$('fn').value.trim(),contact:$('fw').value,phone:$('ft').value,plan:$('fp').value,ref:$('fr').value.trim()},q=+$('fq').value,k=$('fk').value.trim();
      if(!p.name)need('fn','ใส่ชื่อบริษัทก่อน');if(p.plan==='project'&&!(q>=1&&q<=200&&q%1===0))need('fq','ใส่จำนวนโครงการ 1 ถึง 200');p.quota=q||1;if(k)p.api_key=k;
      if(/^sb_secret_/.test(k))need('fk','นี่คือกุญแจลับ ห้ามใส่ที่นี่ ใช้กุญแจที่ขึ้นต้นด้วย sb_publishable_');
      return rpc('seller_customer_save',{p:p}).then(function(id){return load().then(function(){location.hash='customers-'+id;toast('บันทึกแล้ว');if(p.ref&&(!c||c.ref!==p.ref||k))checkAll(true)})})});
    var show=function(){$('fqb').hidden=$('fp').value!=='project'};show();$('fp').addEventListener('change',show)},
  pay:function(v){var c=C(v);ask('บันทึกรับเงิน','<p>'+esc(c.name)+' เปิดแอปธนาคารดูก่อนว่าเงินเข้าจริง</p><label class="f">ลูกค้าจ่ายแบบ<select id="fp"><option value="m">รายเดือน '+B(c.month)+' บาท</option><option value="y">รายปี '+B(c.year)+' บาท</option></select></label>','เงินเข้าแล้ว ต่ออายุ',function(){return rpc('seller_pay',{p_customer:c.id,p_period:$('fp').value}).then(function(d){return after('ต่ออายุถึง '+day(d)+' แล้ว')()})})},
  'void':function(v){var y=S.payments.filter(function(x){return String(x.id)===v})[0];ask('ยกเลิกรายการนี้?','<p>'+esc(y.name)+' '+B(y.amount)+' บาท วันหมดอายุจะกลับไปเป็น '+day(y.was_until)+' รายการยังแสดงว่ายกเลิกแล้ว</p>','ยกเลิกรายการ',function(){return rpc('seller_pay_void',{p_payment:y.id}).then(after('ยกเลิกรายการแล้ว'))},'d')},
  tell:function(v){var c=C(v);copyBox('ข้อความถึงลูกค้า','แก้ได้ก่อนคัดลอก แล้วส่งเองทาง LINE',msgFor(c))},
  it:function(v){var c=C(v),b=c.backups[0];copyBox('ข้อความให้ IT','ส่งข้อความนี้ให้ IT ได้เลย','สำรองข้อมูลของลูกค้าไม่สำเร็จ\nลูกค้า: '+c.name+'\nเซิร์ฟเวอร์: '+c.ref+'\nรายงานล่าสุด: '+(b?when(b.at)+(b.ok?' สำเร็จ':' ไม่สำเร็จ '+b.note):'ไม่มี'))},
  restart:function(v){var c=C(v);if(!KEYS.mgmt)return ask('ยังใช้ปุ่มนี้ไม่ได้','<p>ต้องใส่กุญแจคุมเซิร์ฟเวอร์ก่อน ขั้นตอนอยู่ในเอกสารสำหรับ IT (seller/README.md)</p>');
    ask('เริ่มเซิร์ฟเวอร์ใหม่?','<p>ใช้เมื่อ '+esc(c.name)+' บอกว่าแอปค้างหรือช้ามาก</p><ul><li>ลูกค้ารายนี้ใช้แอปไม่ได้ชั่วครู่</li><li>งานที่บันทึกแล้วไม่หาย</li><li>ลูกค้ารายอื่นไม่กระทบ</li></ul>','เริ่มใหม่',function(){return ops({action:'restart',customer:c.id}).then(after('สั่งเริ่มใหม่แล้ว รอสักครู่แล้วกดตรวจตอนนี้'))},'d')},
  key:function(v){var c=C(v);ask('ตั้งรายงานสำรองข้อมูล','<p>ออกกุญแจให้ IT ใส่ในงานสำรองข้อมูลทุกคืนของ '+esc(c.name)+' เพื่อให้ผลขึ้นที่นี่</p>'+(c.reports?'<p class="err">กุญแจเดิมจะใช้ไม่ได้ทันที</p>':''),'ออกกุญแจ',function(){return rpc('seller_report_key',{p_customer:c.id}).then(function(k){return load().then(function(){copyBox('กุญแจสำหรับ IT','แสดงครั้งเดียว คัดลอกส่งให้ IT ตอนนี้','SELLER_REPORT_URL='+CFG.url+'/rest/v1/rpc/seller_backup_report\nSELLER_REPORT_APIKEY='+CFG.key+'\nSELLER_REPORT_KEY='+k);return true})})})},
  prices:function(){var p=S.prices,F=[['proj_month','รายโครงการ ต่อเดือน'],['proj_year','รายโครงการ ต่อปี'],['org_month','บริษัท ต่อเดือน'],['org_year','บริษัท ต่อปี'],['first_cost','ค่าเซิร์ฟเวอร์รายแรก ต่อเดือน'],['next_cost','ค่าเซิร์ฟเวอร์รายถัดไป ต่อเดือน']];
    ask('แก้ราคา (บาท)','<p>ใช้กับการรับเงินครั้งถัดไป รายการที่รับแล้วไม่เปลี่ยน</p>'+F.map(function(f){return inp('p_'+f[0],f[1],'number','inputmode="numeric" min="0" max="1000000" value="'+p[f[0]]+'"')}).join(''),'บันทึก',function(){var o={};F.forEach(function(f){var s=$('p_'+f[0]).value,n=+s;if(s===''||!(n>=0&&n<=1e6&&n%1===0))need('p_'+f[0],'ใส่ตัวเลขเต็มบาท');o[f[0]]=n});return rpc('seller_prices_save',{p:o}).then(after('บันทึกราคาแล้ว'))})}};
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-a]');if(b&&A[b.dataset.a])A[b.dataset.a](b.dataset.v)});
document.addEventListener('input',function(e){if(e.target.id==='q')$('list').innerHTML=V.list(e.target.value.trim())});
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.closest('#dlg')){e.preventDefault();run()}});
window.addEventListener('hashchange',function(){draw(true)});
sb.auth.getSession().then(function(r){return r.data.session?enter():signIn()}).catch(function(e){signIn(thai(e))});
})();
