/* Everything of one project in one ZIP, made on this device (canvas J19-6x, J19-6xs; PM only): the signed reports as PDF, checks,
   appointments, plan, contractors and people as Excel, the photos, the drawings that are on this device, and data.json with the
   rows of the database for moving to another system. What was made stays while the app is open, so a lost connection
   goes on where it stopped; photos that were fetched are kept on the device. Works while the company's plan is read-only. */
window.QAui2export=function(A){
  'use strict';
  var el=A.el,U=A.u,M=A.M,J=null,PART=900*1048576;
  /* the tables of a project; invitations, share links and signing links are left out: they open doors */
  var TB=['channels','concrete_samples','contractors','daily_logs','delay_events','doc_events','equipment','form_docs','form_templates','hold_events','inspection_events','inspection_items','inspection_requests','inspections','item_events',
    'material_docs','meeting_items','meetings','messages','pay_claims','plan_baselines','plan_tasks','pour_permits','rfis','safety_incidents','submittals','toolbox_talks','transmittals','variations','warranty_defects','work_permits'],
    TB1=['evidence_seals','plan_progress_daily','project_criteria','project_members'];
  function safe(s,n){return String(s||'').replace(/[\\/:*?"<>|\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim().replace(/^\.+/,'').slice(0,n||80)||'ไม่มีชื่อ'}
  function mb(n){return n>1073741824?(n/1073741824).toFixed(1)+' GB':Math.max(1,Math.round(n/1048576))+' MB'}
  function each(l,fn,from){return l.slice(from||0).reduce(function(p,x){return p.then(function(){return fn(x)})},Promise.resolve())}
  function rowsOf(t,key){
    var out=[];function page(last){return A.W.read(t,function(q){q=q.select('*').eq(key||'project_id',J.id);if(last!=null)q=q.gt('id',last);return q.order('id').limit(1000)}).then(function(r){out=out.concat(r||[]);return r&&r.length===1000?page(r[999].id):out})}
    return page(null)}
  function xl(name,rows,sheet){J.add('Excel/'+name+'.xlsx',QCU.xlsx(rows,sheet||name))}
  function when(t){return t?A.fmtDate(new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'}))+' '+A.fmtTime(t):''}

  function steps(){
    var docs=M.docs.filter(function(d){return !d.data.deletedAt&&d.data.kind!=='folder'}),signed=docs.filter(function(d){return window.__qcRep.signed(d.data)}),open=docs.filter(function(d){return signed.indexOf(d)<0});
    return [
      {t:'ผลตรวจที่ลงนาม '+signed.length+' ฉบับ (PDF) · ฉบับร่าง '+open.length,n:docs.length,run:function(s){return each(signed.concat(open),function(d){return window.__qcRep.file('full',d.data,d.id).then(function(b){var m=d.data.meta||{};
          J.add((signed.indexOf(d)>=0?'รายงาน/':'รายงาน/ร่าง/')+safe(m.docno||d.id,40)+' '+safe(m.work||'',50)+'.pdf',b);s.i++;J.show()})},s.i)}},
      {t:'จุดตรวจ · นัดตรวจ · แผนงาน · คน (Excel)',n:4,run:function(s){return tables().then(function(D){
          var C={};D.contractors.forEach(function(c){C[c.id]=c.name});var P={};D.inspections.forEach(function(d){P[d.id]=d});
          var RES={ok:'ผ่าน',fix:'ต้องแก้',bad:'ไม่ผ่าน',na:'ไม่เกี่ยวข้อง'},ST={open:'ยังไม่ระบุผู้แก้',assigned:'รอแก้',fixed:'รอตรวจซ้ำ',approved:'ปิดแล้ว',rejected:'ตรวจซ้ำยังไม่ผ่าน',carried:'ตามต่อในฉบับใหม่'},first={};
          D.inspection_items.forEach(function(i){var k=i.defect_id||i.id,d=(P[i.inspection_id]||{}).insp_date||'';if(d&&(!first[k]||d<first[k]))first[k]=d});
          xl('จุดตรวจ',[['รหัสจุด','รอบ','เลขที่เอกสาร','วันที่ตรวจ','พบครั้งแรก','งาน','ตำแหน่ง','รายการตรวจ','ผล','สถานะ','ความรุนแรง','ผู้รับเหมา','ผู้แก้ในแอป','ครบกำหนด','ครบกำหนดเดิม','ผลตรวจซ้ำ','วันที่ตรวจซ้ำ','หมายเหตุ']].concat(D.inspection_items.filter(function(i){return i.res}).map(function(i){var d=P[i.inspection_id]||{};
            return [i.defect_id||i.id,i.round||1,d.docno||'',d.insp_date||'',first[i.defect_id||i.id]||'',d.work||'',i.loc||'',i.chk||'',RES[i.res]||'',ST[i.status]||i.status||'',i.severity||'',C[i.contractor_id]||'',i.assignee_id?A.W.nameOf(i.assignee_id):'',i.due_date||'',i.original_due||'',RES[i.rres]||'',i.rdate||'',i.note||'']})));s.i++;
          var RS={requested:'รอรับนัด',accepted:'รับนัดแล้ว',passed:'ผ่าน',failed:'ไม่ผ่าน',cancelled:'ยกเลิก',done:'ตรวจแล้ว'};
          xl('นัดตรวจ',[['เรื่อง','ตำแหน่ง','วันเวลานัด','สถานะ','ผู้ขอ','ผู้ตรวจ','ผู้รับเหมา','หมายเหตุ']].concat(D.inspection_requests.map(function(r){return [r.title||'',r.loc||'',when(r.scheduled_at),RS[r.status]||r.status,A.W.nameOf(r.requested_by),A.W.nameOf(r.inspector_id),C[r.contractor_id]||'',r.note||'']})));s.i++;
          return A.planData().then(function(G){xl('แผนงาน',[['ลำดับ','ระดับ','ชื่องาน','เริ่มตามแผน','เสร็จตามแผน','วันทำงาน','%','เริ่มจริง','เสร็จจริง','มูลค่า','ผู้รับผิดชอบ']].concat(G.ts.map(function(t){var x=G.S.R[t.id]||{};return [x.out||'',(+t.lvl||0)+1,t.name,x.es||'',x.ef||'',x.dur==null?'':x.dur,Math.round(x.sum?0:+t.pct||0),t.astart||'',t.afinish||'',+t.weight||0,(t.det&&t.det.resp)||'']})));s.i++;
            return A.W.projectPeople()}).then(function(l){
            xl('ผู้รับเหมาและสมาชิก',[['ประเภท','ชื่อ','ติดต่อ','โทร / อีเมล','งานหรือบทบาท']].concat(D.contractors.map(function(c){return ['ผู้รับเหมา',c.name,c.contact||'',c.phone||'',(c.trades||[]).join(', ')]}),(l||[]).map(function(p){return ['สมาชิก',p.name||'','',p.email||'',(p.roles||[]).map(function(id){return (M.roles.filter(function(r){return r.id===id})[0]||{}).name||id}).join(', ')]})));s.i=4;J.show()})})}},
      {t:'รูปก่อนแก้และหลังแก้',run:function(s){
          if(!s.l){var seen={};s.l=[];docs.forEach(function(d){(d.data.items||[]).forEach(function(it,i){['before','after'].forEach(function(k){(it[k]||[]).forEach(function(p,j){[p.a,p.o].forEach(function(a,z){if(!a||seen[a])return;seen[a]=1;s.l.push([a,safe((d.data.meta||{}).docno||d.id,40)+'/ข้อ '+(i+1)+(k==='before'?' ก่อนแก้ ':' หลังแก้ ')+(j+1)+(z?' (ต้นฉบับ)':'')])})})})})});
            s.pre=A.live.v()>=45?paths().then(function(l){l.forEach(function(x){var a=window.__qcOnline.assetId(x);if(!seen[a]){seen[a]=1;s.l.push([a,'อื่น ๆ/'+safe(x.split('/').pop().replace(/\.\w+$/,''),60)])}})}):Promise.resolve()}
          return s.pre.then(function(){s.n=s.l.length;return each(s.l,function(x){return window.__qcBlob(x[0]).then(function(b){if(!b&&!navigator.onLine)throw new Error('network');if(b)J.add('รูป/'+x[1]+(/png/.test(b.type)?'.png':/pdf/.test(b.type)?'.pdf':'.jpg'),b);else J.miss.push(x[1]);s.i++;J.show()})},s.i)},function(e){s.l=null;throw e})}},
      {t:'แบบที่อยู่ในเครื่องนี้',run:function(s){return A.drawsetAll().then(function(r){
          var fs=(r.set&&r.set.files||[]).filter(function(f){return f.blob});s.n=(r.set&&r.set.sheets||[]).length;s.i=s.n;fs.forEach(function(f,i){J.add('แบบ/'+(i+1)+' '+safe(f.name,80).replace(/(\.pdf)?$/i,'.pdf'),f.blob)});
          if(s.n)xl('รายการแบบ',[['เลขที่แบบ','ชื่อแผ่น','หมวด','ชั้น','ไฟล์','หน้า','ฉบับ']].concat(r.set.sheets.map(function(x){return [x.sheetNo||'',x.name||'',x.discipline||'',x.floor==null?'':String(x.floor),(fs.filter(function(f){return f.id===x.file})[0]||{}).name||'',x.page||'',x.rev||'']})));else s.note='ไม่มีชุดแบบในเครื่องนี้'},function(){s.note='เปิดชุดแบบในเครื่องนี้ไม่ได้'})}},
      {t:'ข้อมูลดิบสำหรับย้ายระบบ (data.json)',n:1,run:function(s){return tables().then(function(D){J.add('data.json',new Blob([JSON.stringify({format:'qc-app-export',version:1,schema:A.live.v(),made_at:new Date().toISOString(),project:J.pj,tables:D},null,1)],{type:'application/json'}));s.i=1})}}]}
  /* every photo the server knows for this project (records and forms included) */
  function paths(){var out=[];function page(last){return A.W.read('assets',function(q){q=q.select('path').eq('project_id',J.id);if(last)q=q.gt('path',last);return q.order('path').limit(1000)}).then(function(r){out=out.concat((r||[]).map(function(x){return x.path}));return r&&r.length===1000?page(r[999].path):out})}return page('')}
  function tables(){
    if(J.D)return Promise.resolve(J.D);var D=J.part;
    return each(TB.filter(function(t){return !D[t]}),function(t){return rowsOf(t).then(function(r){D[t]=r})}).then(function(){return each(TB1.filter(function(t){return !D[t]}),function(t){return A.W.read(t,function(q){return q.select('*').eq('project_id',J.id)}).then(function(r){D[t]=r||[]})})})
      .then(function(){var ids=D.inspections.map(function(d){return d.id}),l=[];for(var i=0;i<ids.length;i+=80)l.push(ids.slice(i,i+80));D.inspection_signatures=[];
        return each(l,function(c){return A.W.read('inspection_signatures',function(q){return q.select('*').in('inspection_id',c)}).then(function(r){D.inspection_signatures=D.inspection_signatures.concat(r||[])})})})
      .then(function(){return A.W.read('projects',function(q){return q.select('*').eq('id',J.id)})}).then(function(r){J.pj=(r||[])[0]||{};return A.W.commitments(D.plan_tasks.map(function(t){return t.id}))}).then(function(c){D.plan_commitments=c||[];J.D=D;return D})}
  function start(){
    var name=(A.ui2.project()||{}).name||'โครงการ',used={};
    J=/** @type {any} */({id:M.project,name:safe(name,60)+'_ส่งออก_'+A.today(),files:[],size:0,miss:[],part:{},D:null,pj:null,run:false,err:'',ok:false,show:function(){if(this.draw)this.draw();if(this.stop)throw new Error('stopped')},
      add:function(n,b){var k=n,i=2;while(used[k.toLowerCase()])k=n.replace(/(\.\w+)?$/,' ('+(i++)+')$1');used[k.toLowerCase()]=1;J.files.push({name:k,blob:b});J.size+=b.size}});
    J.s=steps();J.s.forEach(function(s){s.i=0})}
  /* what the team sent last has to be on this device first */
  function fresh(){if(J.synced)return Promise.resolve();window.__qcOnline.sync();var t=Date.now(),me=J;return new Promise(function(ok,no){(function look(){var s=window.__qcSync();if(me.stop||!navigator.onLine)return no(new Error('network'));
      if(s.state==='ok'&&!s.pending&&Date.now()-t>800){me.synced=true;var l=steps();l.forEach(function(x){x.i=0});me.s=l;return ok()}if(Date.now()-t>90000)return no(new Error('ยังส่งข้อมูลในเครื่องนี้ไม่ครบ ดูที่หน้า “ข้อมูลในเครื่อง” ก่อน'));setTimeout(look,400)})()})}
  function go(){
    var me=J;me.run=true;me.err='';me.show();
    fresh().then(function(){return each(me.s,function(s){if(s.done)return;s.on=true;me.show();return s.run(s).then(function(){s.on=false;s.done=true;me.show()},function(e){s.on=false;throw e})})}).then(function(){me.run=false;me.ok=true;me.show()},function(e){me.run=false;if(me.stop){if(J===me)J=null;return}
      me.err=!navigator.onLine||/network|fetch|Load failed/i.test(e&&e.message||'')?'อินเทอร์เน็ตหลุด · กดทำต่อได้ ไม่เริ่มใหม่':'ทำไม่สำเร็จ: '+(QCU.humanize?QCU.humanize(e):e.message);me.show();try{console.warn('[export]',e)}catch(x){}})}
  function save(){
    var parts=[[]],n=0;J.files.concat(J.miss.length?[{name:'ไฟล์ที่หาไม่พบ.txt',blob:new Blob([J.miss.join('\n')],{type:'text/plain'})}]:[]).forEach(function(f){if(n+f.blob.size>PART&&parts[parts.length-1].length){parts.push([]);n=0}n+=f.blob.size;parts[parts.length-1].push(f)});
    return each(parts.map(function(l,i){return [l,i]}),function(x){return window.QC.zip(x[0]).then(function(b){QCU.saveBlob(b,J.name+(parts.length>1?'_ส่วนที่ '+(x[1]+1):'')+'.zip');return new Promise(function(r){setTimeout(r,400)})})}).then(function(){return parts.length})}

  U.pages['me/export']=function(){
    var p=U.page({title:'ส่งออกข้อมูลทั้งโครงการ',sub:U.dot((A.ui2.project()||{}).name,'เฉพาะ PM'),back:['ตั้งค่าโครงการ','#/me/project']});
    if(!A.ONLINE||!A.can('mem_manage')){p.add(U.mu(A.ONLINE?'ทำได้เฉพาะ PM ของโครงการ':'โหมดออฟไลน์ใช้ไฟล์สำรองในหน้า “ข้อมูลในเครื่อง”'));return}
    if(J&&J.id!==M.project&&!J.run)J=null;if(J&&J.id!==M.project){p.add(U.mu('กำลังส่งออกอีกโครงการอยู่ · รอให้เสร็จก่อน'));return}
    if(!J)start();var box=el('div',{class:'u2-list'}),ft=el('div',{class:'u2-ct'});p.add(U.mu('ไฟล์เดียว (zip) ได้ทุกอย่างของโครงการ · ถ้าเลิกใช้ ข้อมูลก็ไม่ติดอยู่ในแอป'),box);p.foot(ft);
    J.draw=function(){if(!box.isConnected)return;box.textContent='';ft.textContent='';
      var frac=J.s.reduce(function(a,s){return a+(s.done?1:s.n?Math.min(1,s.i/s.n):0)},0)/J.s.length;
      if(J.run||J.err)box.appendChild(el('div',{class:'u2-card'},el('b',null,'กำลังเตรียม '+Math.round(frac*100)+'%'),el('progress',{max:'100',value:String(Math.round(frac*100)),style:'width:100%'}),U.mu('อย่าปิดแอประหว่างทำ · เปิดหน้าอื่นในแอปได้')));
      if(J.err)box.appendChild(el('p',{class:'u2-warn',role:'alert'},J.err));if(J.ok)box.appendChild(el('p',{class:'u2-ok'},el('b',null,'ไฟล์พร้อมแล้ว'),' · '+mb(J.size)+(J.miss.length?' · รูปที่หาไม่พบ '+J.miss.length+' รูป (มีรายชื่อในไฟล์)':'')));
      box.appendChild(el('ul',{class:'u2-ul',style:'list-style:none;padding:0'},J.s.map(function(s){return el('li',{'data-done':s.done?'1':'0'},(s.done?'✓ ':s.on?'… ':'○ ')+s.t+(s.n&&!s.done&&s.on?' ('+s.i+'/'+s.n+')':'')+(s.note?' · '+s.note:''))})));
      box.appendChild(U.mu('ชื่อไฟล์: '+J.name+'.zip'));
      if(J.run)ft.appendChild(U.btn('หยุด','',function(){J.stop=true;A.go('#/me/project')}));
      else if(J.ok){var b=U.btn('ดาวน์โหลด ('+mb(J.size)+')','pri',function(){U.busy(b,save()).then(function(n){A.flash(n>1?'เริ่มดาวน์โหลด '+n+' ไฟล์แล้ว':'เริ่มดาวน์โหลดแล้ว · เก็บในไฟล์ของเครื่อง')},function(){})});ft.append(U.btn('เตรียมใหม่','',function(){J=null;A.render()}),b)}
      else ft.appendChild(U.btn(J.err?'ทำต่อ':'เริ่มเตรียมไฟล์','pri',go))};
    J.draw()};
};
