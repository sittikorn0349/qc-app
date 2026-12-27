/* Admin and setup views: company, members, roles, channel settings, new project (templates), help by role, install
   Split out of pwa-app.js: the shell hands this module a context A (its helpers, and getters for shared state:
   W, M, mainEl, ONLINE, route); the module returns what the shell uses from it. Loaded before pwa-app.js. */
window.QAadmin=function(A){
  'use strict';
  var BUILTIN=A.BUILTIN,VIEWS=A.VIEWS,avatar=A.avatar,can=A.can,chById=A.chById,detOf=A.detOf,el=A.el,flash=A.flash,fmtDay=A.fmtDay,fmtTime=A.fmtTime,go=A.go,group=A.group,header=A.header,ic=A.ic,lsJ=A.lsJ,lsSJ=A.lsSJ,myId=A.myId,reloadAll=A.reloadAll,reloadChannels=A.reloadChannels,render=A.render,row=A.row,saveCh=A.saveCh,saveRows=A.saveRows,scroller=A.scroller,sheet=A.sheet,stSet=A.stSet,startKey=A.startKey,syncZones=A.syncZones,txt=A.txt,uid=A.uid;
  /* ---------- view: company, join, billing (M11/M12/M14/M15, D-Members, D-Billing) ---------- */
  VIEWS.company=function(){
    var co=A.M.company||{};
    A.mainEl.appendChild(header(co.name||'บริษัท','คนในบริษัท รหัสเข้า และการตั้งค่า',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    if(!A.ONLINE){pad.appendChild(el('div',{class:'qa-note info'},'โหมดออฟไลน์ใช้คนเดียวในเครื่องนี้ · บริษัท รหัสเข้า และการเพิ่มคน ใช้ได้ในโหมดออนไลน์ (เปลี่ยนได้ที่ ฉัน › ตั้งค่า)'));}
    pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;text-align:center'},
      el('div',null,el('b',{style:'font-size:22px;display:block'},String(co.members||1)),el('span',{style:'font-size:13px;color:var(--qa-mu)'},'คนในบริษัท')),
      el('div',null,el('b',{style:'font-size:22px;display:block'},String(A.M.projects.length)),el('span',{style:'font-size:13px;color:var(--qa-mu)'},'โครงการที่คุณอยู่')),
      el('div',null,el('b',{style:'font-size:22px;display:block'},{free:'ฟรี',team:'ทีม',org:'องค์กร',local:'เครื่องนี้'}[co.plan]||co.plan||'—'),el('span',{style:'font-size:13px;color:var(--qa-mu)'},'แพ็กเกจ'))));
    if(A.ONLINE&&co.is_admin){
      var codeBox=el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:10px'},el('b',null,'รหัสเข้าบริษัท'),el('span',{style:'font-size:13px;color:var(--qa-mu)'},'คนที่ได้รหัสนี้เข้าบริษัทได้ (ยังไม่เห็นโครงการจนกว่า PM จะเพิ่ม) · ใช้ฟรีสำหรับผู้ถูกชวน'));
      var codeEl=el('div',{style:'font-size:28px;font-weight:700;letter-spacing:.12em'},'…');codeBox.appendChild(codeEl);
      var acts=el('div',{style:'display:flex;gap:8px;flex-wrap:wrap'});
      var cp=el('button',{type:'button',class:'qa-btn pri'},'คัดลอกข้อความชวน'),rt=el('button',{type:'button',class:'qa-btn'},'เปลี่ยนรหัส');
      acts.append(cp,rt);codeBox.appendChild(acts);pad.appendChild(codeBox);
      A.W.companyCode().then(function(c){codeEl.textContent=c||'—'});
      cp.addEventListener('click',function(){var t='เข้าบริษัท '+(co.name||'')+' ใน QC App: เปิด '+location.origin+location.pathname+'?mode=online แล้วใส่รหัส '+codeEl.textContent;
        (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){flash('คัดลอกแล้ว · วางใน LINE ได้เลย')},function(){prompt('คัดลอกข้อความนี้',t)})});
      QCU.arm(rt,{armed:'กดอีกครั้ง: รหัสเดิมจะใช้ไม่ได้',timeoutMs:4000,onConfirm:function(){A.W.rotateCode().then(function(c){codeEl.textContent=c;flash('เปลี่ยนรหัสแล้ว')},function(e){flash(e.message)})}});
      var nm=el('input',{value:co.name||'','aria-label':'ชื่อบริษัท'}),sv=el('button',{type:'button',class:'qa-btn'},'บันทึกชื่อ');
      sv.addEventListener('click',function(){A.W.updateCompany({name:nm.value.trim()}).then(function(){flash('บันทึกแล้ว');reloadAll()},function(e){flash(e.message)})});
      pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:8px'},el('label',{class:'qa-field'},el('span',null,'ชื่อบริษัท'),nm),sv));
    }
    pad.appendChild(group('ตั้งค่าบริษัท',[row('#/roles','shield','ยศและสิทธิ์','9 ยศสำเร็จรูป · แก้ชื่อ สี สิทธิ์ ลำดับ'),row('#/standards','flag','มาตรฐานตั้งต้น',(co.standards||[]).join(' → ')),
      A.ONLINE?row('#/people','people','คนในบริษัท','ทุกคนที่เข้ามาด้วยรหัส'):null,A.ONLINE&&co.is_admin?row('#/audit','hist','ประวัติการเปลี่ยนสิทธิ์','ใคร เปลี่ยนอะไร เมื่อไร'):null,row('#/billing','card','แพ็กเกจ','ฟรี / ทีม / องค์กร')]));
  };
  VIEWS.standards=function(){
    var co=A.M.company||{},list=(co.standards||['รายการประกอบแบบของโครงการ','มยผ.','วสท.']).slice();
    A.mainEl.appendChild(header('มาตรฐานตั้งต้น','ใช้ตามลำดับ · บนสุดมาก่อน',{back:'#/company'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    pad.appendChild(el('div',{class:'qa-note info'},'รายการประกอบแบบของโครงการเป็นเอกสารตามสัญญา จึงมาก่อน · ถ้าไม่ได้ระบุไว้ ใช้ มยผ. สำหรับงานโครงสร้างและสถาปัตย์ และ วสท. สำหรับงานไฟฟ้าและระบบ'));
    var box=el('div',{class:'qa-card'});pad.appendChild(box);
    function draw(){box.textContent='';list.forEach(function(s,i){var up=el('button',{type:'button',class:'qa-ib','aria-label':'เลื่อน '+s+' ขึ้น',disabled:i===0?true:null},QCU.ic('arrow-up',16));
      up.addEventListener('click',function(){var t=list[i-1];list[i-1]=list[i];list[i]=t;draw()});box.appendChild(el('div',{class:'qa-row',style:'cursor:default'},el('b',{style:'width:24px'},String(i+1)),el('span',{class:'qa-rt'},el('b',null,s)),up))})}
    draw();
    var editable=!A.ONLINE||co.is_admin;
    if(editable){var sv=el('button',{type:'button',class:'qa-btn pri'},'บันทึกลำดับ');sv.addEventListener('click',function(){(A.ONLINE?A.W.updateCompany({standards:list}):Promise.resolve(lsSJ('qc-loc-std',list))).then(function(){flash('บันทึกแล้ว');reloadAll()},function(e){flash(e.message)})});pad.appendChild(sv)}
    else pad.appendChild(el('p',{style:'font-size:13px;color:var(--qa-mu)'},'แอดมินบริษัทเปลี่ยนลำดับได้'));
  };
  VIEWS.billing=function(){
    var co=A.M.company||{};
    A.mainEl.appendChild(header('แพ็กเกจ','เก็บเงินที่ระดับบริษัท · ผู้ถูกชวนใช้ฟรี',{back:'#/company'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    [['free','เริ่มต้น','ฟรี','ทีมเล็ก · ตรวจงานได้ครบ · ทำงานร่วมกันทั้งทีม'],['team','ทีม','1,490 ฿ / เดือน','หลายโครงการ · แผนงาน · ยศกำหนดเอง · LINE'],['org','องค์กร','ติดต่อ','หลายบริษัทในเครือ · รายงานผู้บริหาร · SSO']].forEach(function(p){
      var on=co.plan===p[0];pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:4px;'+(on?'border:2px solid var(--qa-pri)':'')},el('b',{style:'font-size:17px'},p[1]+(on?' · ใช้อยู่':'')),el('span',{style:'font-size:20px;font-weight:700'},p[2]),el('span',{style:'color:var(--qa-mu)'},p[3])))});
    pad.appendChild(el('div',{class:'qa-note warn'},'ยังไม่มีระบบชำระเงินในแอป · เปลี่ยนแพ็กเกจผ่านผู้ดูแลระบบ'));
  };
  VIEWS.people=function(){
    A.mainEl.appendChild(header('คนในบริษัท','',{back:'#/company'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    A.W.people().then(function(ps){(ps||[]).forEach(function(p){pad.appendChild(el('div',{class:'qa-row qa-card',style:'cursor:default'},avatar(p.id,p.name),el('span',{class:'qa-rt'},el('b',null,p.name||p.email),el('span',null,(p.email||'')+(p.joined?'':' · ยังไม่ได้ใส่รหัสเข้า'))),el('span',{class:'qa-pill qa-p-mu'},{admin:'แอดมิน',ceo:'ผู้บริหาร',staff:'พนักงาน'}[p.org_role]||'')))});
      if(!(ps||[]).length)pad.appendChild(el('p',{class:'qa-empty'},'ไม่มีข้อมูล (เฉพาะแอดมินและ PM เห็นรายชื่อทั้งบริษัท)'))});
  };
  VIEWS.join=function(){
    A.mainEl.appendChild(header('เข้าบริษัท','',{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    var co=A.M.company||{};
    if(co.joined){pad.append(el('div',{class:'qa-note ok'},'คุณอยู่ใน '+(co.name||'บริษัท')+' แล้ว'),el('p',{class:'qa-empty'},A.M.projects.length?'เลือกโครงการที่ต้องการตรวจได้เลย':'ยังไม่มีโครงการให้ตรวจ · ขอให้ PM หรือผู้ดูแลเพิ่มคุณเข้าโครงการ แล้วโครงการจะขึ้นเอง'));return}
    var inp=el('input',{'aria-label':'รหัสเข้าบริษัท',placeholder:'เช่น SCC-4K7',autocapitalize:'characters',style:'font-size:24px;letter-spacing:.12em;text-align:center'});
    var b=el('button',{type:'button',class:'qa-btn pri big'},'เข้าบริษัท');
    b.addEventListener('click',function(){var v=inp.value.trim();if(!v)return;b.disabled=true;A.W.join(v).then(function(ok){b.disabled=false;if(ok){flash('เข้าบริษัทแล้ว');reloadAll()}else flash('รหัสไม่ถูกต้อง · ขอรหัสจากแอดมินของบริษัท')},function(e){b.disabled=false;flash(e.message)})});
    pad.append(el('p',null,'ใส่รหัสเข้าบริษัทที่ได้จากแอดมิน · ใช้ฟรี'),el('label',{class:'qa-field'},el('span',null,'รหัสเข้า'),inp),b,el('p',{style:'font-size:13px;color:var(--qa-mu)'},'เข้าบริษัทแล้ว โครงการจะขึ้นเฉพาะเมื่อ PM เพิ่มคุณเข้าโครงการ'));
  };

  /* ---------- permissions catalogue (D-Roles) ---------- */
  var PERMS=[
    ['รายงานตรวจงาน',[['ins_view','ดูรายงานและรายการตรวจ','ทุกโซนที่เห็น'],['ins_create','สร้างรายงาน','ตรวจงานและออก PDF'],['ins_recheck','ตรวจซ้ำ','ลงผลผ่าน / ยังไม่ผ่าน'],['ins_critical','ตั้งความรุนแรง “วิกฤต · หยุดงาน”','แจ้ง PM ทันที · ค่าเริ่มต้นเฉพาะ PM'],
      ['ins_assign','มอบหมายงานแก้','เลือกผู้แก้และวันครบกำหนด'],['ins_fix','รับงานแก้','แจ้งแก้แล้วพร้อมรูปหลังแก้'],['ins_approve','อนุมัติและลงนาม','ใบขอเท แบบฟอร์มที่ต้องอนุมัติ']]],
    ['โซนและการคุย',[['ch_post','ส่งข้อความ','ในโซนที่เห็น'],['ch_manage','จัดการชั้น/โซน','เพิ่ม แก้ ตั้งว่าใครเห็น และประกาศ']]],
    ['คนและโครงการ',[['mem_manage','เพิ่มคนและให้ยศ','ได้เฉพาะยศที่ต่ำกว่าตัวเอง'],['dw_upload','อัปโหลดแบบ','แบบแปลนและรุ่นแบบ'],['req_create','ขอตรวจงาน','ใบขอตรวจ'],['req_answer','รับนัด / ตอบใบขอตรวจ','']]],
    ['แผนงาน',[['pl_edit','แก้แผนงาน','เลื่อนงาน ตั้งงานก่อน-หลัง'],['pl_baseline','อนุมัติแผนฐาน','ล็อกแผนเป็นเส้นฐานวัดความคืบหน้าและงวดงาน'],['pl_assign','มอบงานในแผน','ส่งงานประจำสัปดาห์ให้คน'],['pl_progress','รายงานความคืบหน้า','รับปาก / ติดอุปสรรค / %']]]];
  var BASE_TH={pm:'ผู้จัดการ (PM)',inspector:'ผู้ตรวจ',foreman:'ผู้ตรวจ / โฟร์แมน',headman:'ผู้แก้งาน',viewer:'ผู้ดู'};

  /* ---------- view: project members (D-ProjectMembers / M7) ---------- */
  VIEWS.members=function(){
    var p=A.M.projects.filter(function(x){return x.id===A.M.project})[0]||{};
    A.mainEl.appendChild(header('สมาชิกโครงการ',p.name||'',{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    if(!A.ONLINE){pad.appendChild(el('div',{class:'qa-note info'},'โหมดออฟไลน์ใช้คนเดียว · เพิ่มคนเข้าโครงการและให้ยศได้ในโหมดออนไลน์'));return}
    var mng=can('mem_manage');
    Promise.all([A.W.projectPeople(),A.W.roles(),A.W.firms?A.W.firms().catch(function(){return null}):null]).then(function(r){
      var people=r[0]||[],roles=(r[1]||[]).filter(function(x){return x.id!=='everyone'}),F=r[2];
      /* item 13: contractor firms. A member in a firm sees only that firm's work; the PM can preview that view. */
      if(F&&mng&&A.featOn('ctr_users')){
        var fl=el('div',{class:'qa-note info',style:'display:flex;flex-direction:column;gap:8px'},
          el('b',null,'บริษัทผู้รับเหมา'),el('span',null,'สมาชิกที่ระบุบริษัทจะเห็นเฉพาะงานที่มอบให้บริษัทตัวเองและรายงานของตัวเอง · คนที่ไม่ระบุบริษัท (PM, QC, ทีมหน้างาน) เห็นทั้งหมดเหมือนเดิม'));
        if(F.firms.length){
          var ps=el('select',{'aria-label':'ดูแอปแบบผู้รับเหมา',id:'qa-firm-preview'},el('option',{value:''},'ดูแอปแบบผู้รับเหมาบริษัท…'));
          F.firms.forEach(function(f){ps.appendChild(el('option',{value:f.id},f.name))});
          ps.addEventListener('change',function(){var f=F.firms.filter(function(x){return x.id===ps.value})[0];if(!f)return;
            var users=Object.keys(F.member).filter(function(u){return F.member[u]===f.id});
            var sub=(r[1]||[]).filter(function(x){return x.id==='sub'})[0];
            window.__qcApp.previewAs('ผู้รับเหมา '+f.name,(sub&&sub.perms)||['ins_view','ins_fix','ch_post'],{id:f.id,users:users});A.go('#/')});
          fl.appendChild(ps);
        }
        pad.appendChild(fl);
      }
      /* item 22: invite by link / QR. PM: any role (not PM), optionally into a firm; a contractor: their own crew only */
      var myFirm=F&&F.member[myId()],O=window.__qcOnline;
      if(O&&O.inviteLink&&(mng||myFirm&&A.featOn('ctr_users'))&&(A.W.schema?A.W.schema()>=17:true)){
        var ib=el('button',{type:'button',class:'qa-btn pri',id:'qa-invite'},mng?'เชิญด้วยลิงก์ / QR':'เชิญลูกทีมของบริษัทคุณ');
        ib.addEventListener('click',function(){sheet(mng?'เชิญเข้าโครงการ':'เชิญลูกทีม',function(box){
          var role=el('select',{'aria-label':'เข้าในฐานะ'},A.featOn('ctr_users')?el('option',{value:'headman'},'หัวหน้าช่าง / ผู้รับเหมา'):null,el('option',{value:'foreman'},A.W.schema&&A.W.schema()>=34?'โฟร์แมน (ผู้ตรวจ: เชิญแล้วให้ PM ตั้งยศ “วิศวกร QC”)':'ทีมควบคุมงาน (โฟร์แมน / QC)'),el('option',{value:'viewer'},'ผู้ดูอย่างเดียว (เจ้าของ / ที่ปรึกษา)'));
          var firm=el('select',{'aria-label':'บริษัทผู้รับเหมา'},el('option',{value:''},'ไม่ระบุบริษัท (เห็นทุกงาน)'));(F&&F.firms||[]).forEach(function(f){firm.appendChild(el('option',{value:f.id},'บริษัท '+f.name+' (เห็นเฉพาะงานบริษัทนี้)'))});
          var out=el('div'),go=el('button',{type:'button',class:'qa-btn pri big'},'สร้างลิงก์เชิญ');
          if(mng)box.append(el('label',{class:'qa-field'},el('span',null,'เข้าในฐานะ'),role),A.featOn('ctr_users')&&F&&F.firms.length?el('label',{class:'qa-field'},el('span',null,'บริษัท'),firm):el('span'));
          else box.appendChild(el('p',{style:'margin:0;font-size:13px'},'ลูกทีมที่เข้าทางลิงก์นี้จะอยู่ในบริษัทของคุณ และเห็นเฉพาะงานของบริษัทคุณ'));
          box.append(el('p',{style:'margin:0;font-size:13px;color:var(--qa-mu)'},'ลิงก์ใช้ได้ 14 วัน (สูงสุด 50 คน) · ผู้รับเปิดแล้วเห็นคำอธิบายแอป จากนั้นเข้าด้วยบัญชี Google'),go,out);
          go.addEventListener('click',function(){go.disabled=true;O.inviteLink(mng?role.value:'headman',mng?(firm.value||null):null,14).then(function(url){out.textContent='';out.appendChild(window.QCU.linkBox(url,'เชิญเข้าโครงการ'));go.textContent='สร้างลิงก์ใหม่';go.disabled=false},
            function(e){go.disabled=false;flash('สร้างลิงก์ไม่ได้: '+((e&&e.message)||''))})});
        })});
        pad.appendChild(ib);
      }
      var firmName=function(u){var id=F&&F.member[u];var f=id&&F.firms.filter(function(x){return x.id===id})[0];return f?f.name:''};
      people.forEach(function(u){
        var rr=(u.roles||[]).map(function(id){return roles.filter(function(x){return x.id===id})[0]}).filter(Boolean);
        var line=el('div',{class:'qa-card',style:'padding:10px 12px;display:flex;flex-direction:column;gap:8px'});
        line.appendChild(el('div',{style:'display:flex;align-items:center;gap:10px'},avatar(u.id,u.name),el('span',{class:'qa-rt',style:'flex:1;min-width:0;display:flex;flex-direction:column'},el('b',null,(u.id===myId()?'คุณ · ':'')+(u.name||u.email)),el('span',{style:'font-size:13px;color:var(--qa-mu)'},u.email||''))));
        var chips=el('div',{style:'display:flex;gap:6px;flex-wrap:wrap'});
        rr.forEach(function(x){chips.appendChild(el('span',{class:'qa-pill qa-p-mu',style:'display:inline-flex;align-items:center;gap:6px;color:var(--qa-tx)'},el('span',{class:'qa-dotc',style:'width:10px;height:10px;flex:0 0 10px;background:'+x.color}),txt(x.name)))});
        if(!rr.length)chips.appendChild(el('span',{class:'qa-pill qa-p-mu'},BASE_TH[u.base]||u.base));
        if(F&&firmName(u.id))chips.appendChild(el('span',{class:'qa-pill qa-p-fix','data-firm':firmName(u.id)},'บริษัท '+firmName(u.id)));
        line.appendChild(chips);
        if(mng&&u.id!==myId()){var e=el('button',{type:'button',class:'qa-btn sm'},'แก้ยศ');e.addEventListener('click',function(){rolePicker(u,roles)});
          var acts=el('div',{style:'display:flex;gap:6px;flex-wrap:wrap'},e);
          if(F&&A.featOn('ctr_users')){var fb=el('button',{type:'button',class:'qa-btn sm','data-firm-edit':u.id},firmName(u.id)?'เปลี่ยนบริษัท':'ระบุบริษัทผู้รับเหมา');fb.addEventListener('click',function(){firmSheet(u,F)});acts.appendChild(fb)}
          line.appendChild(acts)}
        line.setAttribute('data-uid',u.id);
        pad.appendChild(line);
      });
      if(mng)licRows(pad,people);
      if(mng){var add=el('button',{type:'button',class:'qa-btn pri'},ic('plus',18),'เพิ่มคนในบริษัทเข้าโครงการ');add.addEventListener('click',function(){addPeople(people,roles)});pad.insertBefore(add,pad.firstChild)}
    }).catch(function(e){pad.appendChild(el('p',{class:'qa-empty'},'โหลดรายชื่อไม่สำเร็จ: '+e.message))});
  };
  /* 036 (decision 8-16): a PM confirms each inspector's licence number and expiry; not checked with the engineers' council */
  function licRows(pad,people){
    var ins=people.filter(function(u){return u.base==='inspector'});if(!ins.length||!A.W.licenses)return;
    Promise.resolve(A.W.licenses(ins.map(function(u){return u.id}))).then(function(ls){(ls||[]).forEach(function(l){
      var line=pad.querySelector('[data-uid="'+l.id+'"]');if(!line)return;var has=!!(l.license_no&&l.license_expires),late=has&&l.license_expires<A.today();
      var row=el('div',{style:'display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px','data-lic':l.id},el('span',{class:'qa-pill '+(!has||late?'qa-p-bad':l.license_confirmed_at?'qa-p-ok':'qa-p-fix')},
        !has?'ยังไม่กรอกใบอนุญาตหรือวันหมดอายุ':[l.license_type,l.license_no,(late?'หมดอายุแล้ว ':'หมดอายุ ')+A.fmtDate(l.license_expires),l.license_confirmed_at?'PM ยืนยันแล้ว':'รอ PM ยืนยัน'].filter(Boolean).join(' · ')));
      if(has&&!late&&!l.license_confirmed_at&&l.id!==myId()){var b=el('button',{type:'button',class:'qa-btn sm'},'ยืนยันใบอนุญาต');
        QCU.arm(b,{armed:'ตรวจกับบัตรจริงแล้ว กดอีกครั้ง',onConfirm:function(){A.W.confirmLicense(l.id,true).then(function(){flash('ยืนยันใบอนุญาตแล้ว');A.render()},function(e){flash(e.message)})}});row.appendChild(b)}
      line.appendChild(row)})},function(){});
  }
  function firmSheet(u,F){
    sheet('บริษัทของ '+(u.name||u.email),function(box,close){
      var cur=F.member[u.id],curName=(F.firms.filter(function(x){return x.id===cur})[0]||{}).name||'';
      var dl=el('datalist',{id:'qa-firms'});F.firms.forEach(function(f){dl.appendChild(el('option',{value:f.name}))});
      var inp=el('input',{type:'text',list:'qa-firms','aria-label':'ชื่อบริษัทผู้รับเหมา',placeholder:'เช่น บริษัท ก ก่อสร้าง (เว้นว่าง = ไม่จำกัด)',class:'qa-in'});inp.value=curName;
      box.appendChild(el('p',{style:'margin:0;font-size:13px;color:var(--qa-mu)'},'ระบุแล้วคนนี้จะเห็นเฉพาะงานที่มอบให้บริษัทนี้ (และรายงานของตัวเอง) · งานที่มอบให้เขาอยู่แล้วจะผูกกับบริษัทให้อัตโนมัติ'));
      box.appendChild(inp);box.appendChild(dl);
      var sv=el('button',{type:'button',class:'qa-btn pri big'},'บันทึก');
      sv.addEventListener('click',function(){sv.disabled=true;
        Promise.resolve(A.W.setFirm(u.id,inp.value.trim())).then(function(){close();flash(inp.value.trim()?'ระบุบริษัทแล้ว':'ยกเลิกการจำกัดแล้ว');A.render()},function(e){sv.disabled=false;flash('บันทึกไม่สำเร็จ: '+((e&&e.message)||''))})});
      box.appendChild(sv);
    });
  }
  function rolePicker(u,roles){
    sheet('ยศของ '+(u.name||u.email),function(box,close){
      var sel={};(u.roles||[]).forEach(function(id){sel[id]=1});
      box.appendChild(el('p',{style:'margin:0;font-size:13px;color:var(--qa-mu)'},'มีได้หลายยศ · สิทธิ์รวมกัน · ให้ได้เฉพาะยศที่ต่ำกว่ายศของคุณ'));
      roles.filter(function(r){return sel[r.id]||r.base!=='headman'||A.featOn('ctr_users')}).forEach(function(r){var on=!!sel[r.id];var b=el('button',{type:'button',role:'checkbox','aria-checked':on?'true':'false',class:'qa-row qa-card'},el('span',{class:'qa-dotc',style:'background:'+r.color}),el('span',{class:'qa-rt'},el('b',null,r.name),el('span',null,BASE_TH[r.base])),ic(on?'check':'plus',20));
        b.addEventListener('click',function(){on=!on;if(on)sel[r.id]=1;else delete sel[r.id];b.setAttribute('aria-checked',on?'true':'false');b.lastChild.replaceWith(ic(on?'check':'plus',20))});box.appendChild(b)});
      var sv=el('button',{type:'button',class:'qa-btn pri big'},'บันทึกยศ'),rm=el('button',{type:'button',class:'qa-btn danger'},'นำออกจากโครงการ');
      sv.addEventListener('click',function(){var ids=Object.keys(sel);if(!ids.length){flash('เลือกอย่างน้อย 1 ยศ หรือกด “นำออกจากโครงการ”');return}
        sv.disabled=true;A.W.setMemberRoles(null,u.id,ids).then(function(){close();flash('บันทึกยศแล้ว');reloadAll()},function(e){sv.disabled=false;flash(e.message)})});
      QCU.arm(rm,{armed:'กดอีกครั้งเพื่อนำออก',onConfirm:function(){A.W.setMemberRoles(null,u.id,[]).then(function(){close();flash('นำออกแล้ว');reloadAll()},function(e){flash(e.message)})}});
      box.append(sv,rm);
    });
  }
  function addPeople(already,roles){
    sheet('เพิ่มคนเข้าโครงการ',function(box,close){
      var have={};already.forEach(function(u){have[u.id]=1});
      var q=el('input',{type:'search','aria-label':'ค้นหาคนในบริษัท',placeholder:'ชื่อหรืออีเมล',style:'min-height:48px;padding:0 12px;border-radius:8px;border:1px solid #C9D2DC'});
      var role=el('select',{'aria-label':'ยศในโครงการ',style:'min-height:48px;border-radius:8px;border:1px solid #C9D2DC;padding:0 10px'});
      roles.filter(function(r){return r.base!=='headman'||A.featOn('ctr_users')}).forEach(function(r){role.appendChild(el('option',{value:r.id},r.name))});role.value='qc';
      var list=el('div',{class:'qa-card'});box.append(q,el('label',{class:'qa-field'},el('span',null,'ยศที่จะให้'),role),list);
      var picked={};
      A.W.people().then(function(ps){
        function draw(){list.textContent='';var v=q.value.trim().toLowerCase();
          (ps||[]).filter(function(p){return !have[p.id]&&(!v||((p.name||'')+(p.email||'')).toLowerCase().indexOf(v)>=0)}).forEach(function(p){
            var on=!!picked[p.id],b=el('button',{type:'button',role:'checkbox','aria-checked':on?'true':'false',class:'qa-row'},avatar(p.id,p.name),el('span',{class:'qa-rt'},el('b',null,p.name||p.email),el('span',null,p.email||'')),ic(on?'check':'plus',20));
            b.addEventListener('click',function(){if(picked[p.id])delete picked[p.id];else picked[p.id]=1;draw()});list.appendChild(b)});
          if(!list.children.length)list.appendChild(el('p',{class:'qa-empty'},'ไม่พบ · คนนอกบริษัทต้องเข้าบริษัทด้วยรหัสก่อน'))}
        q.addEventListener('input',draw);draw();
      });
      var go_=el('button',{type:'button',class:'qa-btn pri big'},'เพิ่มเข้าโครงการ');
      go_.addEventListener('click',function(){var ids=Object.keys(picked);if(!ids.length)return;go_.disabled=true;
        Promise.all(ids.map(function(u){return A.W.setMemberRoles(null,u,[role.value])})).then(function(){close();flash('เพิ่ม '+ids.length+' คนแล้ว');reloadAll()},function(e){go_.disabled=false;flash(e.message)})});
      box.appendChild(go_);
    });
  }

  /* ---------- view: roles & permissions (D-Roles, Discord-style) ---------- */
  VIEWS.roles=function(sel){
    A.mainEl.appendChild(header('ยศและสิทธิ์','ใช้ทั้งบริษัท · ให้ยศรายโครงการได้',{back:'#/company'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    var admin=!A.ONLINE||(!A.M.legacy&&A.M.company&&A.M.company.is_admin);
    A.W.roles().then(function(rs){
      rs=(rs&&rs.length?rs:BUILTIN).slice().sort(function(a,b){return b.position-a.position});
      if(A.M.legacy)pad.appendChild(el('div',{class:'qa-note warn'},'ตอนนี้ใช้สิทธิ์ตามบทบาท PM / โฟร์แมน / เฮดแมน · การแก้ยศเองยังไม่เปิดใช้ (แจ้งผู้ดูแลระบบ)'));
      if(!sel){
        pad.appendChild(el('div',{class:'qa-note info'},'ยศบนกว่า = อาวุโสกว่า · จัดการได้เฉพาะยศที่ต่ำกว่าตัวเอง · สิทธิ์ของคนที่มีหลายยศรวมกัน · ยศเจ้าของล็อกไว้เพื่อไม่ให้บริษัทถูกล็อกออก'));
        rs.forEach(function(r){var a=el('a',{class:'qa-row qa-card',href:'#/roles/'+encodeURIComponent(r.id)},el('span',{class:'qa-dotc',style:'background:'+r.color}),el('span',{class:'qa-rt'},el('b',null,r.name),el('span',null,BASE_TH[r.base]+' · '+(r.perms.indexOf('*')>=0?'ทุกสิทธิ์':r.perms.length+' สิทธิ์'))),ic('chev',20));pad.appendChild(a)});
        if(admin){var nb=el('button',{type:'button',class:'qa-btn pri'},ic('plus',18),'สร้างยศใหม่');nb.addEventListener('click',function(){A.W.saveRole({name:'ยศใหม่',color:'#5B6B7F',position:20,base:'viewer',perms:['ins_view']}).then(function(r){go('#/roles/'+encodeURIComponent(r[0].id))},function(e){flash(e.message)})});pad.insertBefore(nb,pad.children[1])}
        return;
      }
      var r=rs.filter(function(x){return x.id===sel})[0];if(!r){pad.appendChild(el('p',{class:'qa-empty'},'ไม่พบยศนี้'));return}
      var locked=r.id==='owner'||!admin,draft=JSON.parse(JSON.stringify(r));
      var nm=el('input',{value:r.name,'aria-label':'ชื่อยศ',disabled:locked||r.builtin&&r.id==='everyone'?true:null}),co=el('input',{type:'color',value:r.color,'aria-label':'สียศ',disabled:locked?true:null,style:'width:64px;padding:0'});
      var base=el('select',{'aria-label':'ระดับสิทธิ์หลัก',disabled:locked||r.builtin?true:null});Object.keys(BASE_TH).forEach(function(k){base.appendChild(el('option',{value:k},BASE_TH[k]))});base.value=r.base;
      var pos=el('input',{type:'number',value:String(r.position),min:'1',max:'95','aria-label':'ลำดับ (สูง = อาวุโส)',disabled:locked||r.builtin?true:null});
      pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:end'},el('label',{class:'qa-field'},el('span',null,'ชื่อยศ'),nm),el('label',{class:'qa-field'},el('span',null,'สี'),co),
        el('label',{class:'qa-field'},el('span',null,'ระดับสิทธิ์หลัก'),base),el('label',{class:'qa-field'},el('span',null,'ลำดับ'),pos)));
      if(locked&&r.id==='owner')pad.appendChild(el('div',{class:'qa-note warn'},'ยศเจ้าของล็อกไว้ทุกสิทธิ์ เพื่อไม่ให้บริษัทถูกล็อกออก'));
      var all=draft.perms.indexOf('*')>=0;
      PERMS.forEach(function(/** @type {any} */g){var box=el('div',{class:'qa-card',style:'padding:4px 14px'});box.appendChild(el('div',{class:'qa-sec',style:'padding-left:0'},el('span',null,g[0])));
        g[1].forEach(function(p){var on=all||draft.perms.indexOf(p[0])>=0;var sw=el('button',{type:'button',role:'switch',class:'qa-sw','aria-checked':on?'true':'false','aria-label':p[1],disabled:locked||all?true:null});
          sw.addEventListener('click',function(){var i=draft.perms.indexOf(p[0]);if(i>=0)draft.perms.splice(i,1);else draft.perms.push(p[0]);sw.setAttribute('aria-checked',i>=0?'false':'true')});
          box.appendChild(el('div',{class:'qa-perm'},el('div',null,el('b',null,p[1]),p[2]?el('span',null,p[2]):null),sw))});
        pad.appendChild(box)});
      var acts=el('div',{class:'qa-actions'});
      var pv=el('button',{type:'button',class:'qa-btn'},'ดูแอปในฐานะยศนี้');pv.addEventListener('click',function(){A.M.preview={name:draft.name,perms:draft.perms.slice()};flash('กำลังดูในฐานะ '+draft.name+' · กด “กลับเป็นตัวเอง” ด้านบนเพื่อเลิกดู');go('#/')});acts.appendChild(pv);
      if(!locked){var sv=el('button',{type:'button',class:'qa-btn pri'},'บันทึก');sv.addEventListener('click',function(){
          draft.name=nm.value.trim()||draft.name;draft.color=co.value;draft.base=base.value;draft.position=Math.max(1,Math.min(95,+pos.value||draft.position));
          A.W.saveRole({id:draft.id,name:draft.name,color:draft.color,position:draft.position,base:draft.base,perms:draft.perms,builtin:draft.builtin}).then(function(){flash('บันทึกยศแล้ว · บันทึกในประวัติแล้ว');go('#/roles')},function(e){flash(e.message)})});acts.appendChild(sv);
        if(!r.builtin){var dl=el('button',{type:'button',class:'qa-btn danger'},'ลบยศ');QCU.arm(dl,{armed:'กดอีกครั้งเพื่อลบ',onConfirm:function(){A.W.deleteRole(r.id).then(function(){go('#/roles')},function(e){flash(e.message)})}});acts.appendChild(dl)}}
      pad.appendChild(acts);
    });
  };
  VIEWS.audit=function(){
    A.mainEl.appendChild(header('ประวัติการเปลี่ยนสิทธิ์','ใคร เปลี่ยนอะไร เมื่อไร',{back:'#/company'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    if(!A.ONLINE||!A.W.audit){pad.appendChild(el('p',{class:'qa-empty'},'ใช้ได้ในโหมดออนไลน์'));return}
    var A={insert_role:'สร้างยศ',update_role:'แก้ยศ',delete_role:'ลบยศ',set_roles:'ให้ยศ',remove_member:'นำออกจากโครงการ',approve_baseline:'อนุมัติแผนฐาน'};
    A.W.audit().then(function(rows){(rows||[]).forEach(function(r){var d=r.detail||{};var what=A[r.action]||r.action;
      var det=r.action==='set_roles'?(d.roles||[]).join(', '):r.action==='update_role'&&d.after?(d.after.name||''):'';
      pad.appendChild(el('div',{class:'qa-ev'},el('span',{class:'dot'}),el('div',null,el('b',null,A.W.nameOf(r.actor)),txt(' '+what+' '+(r.action==='set_roles'||r.action==='remove_member'?A.W.nameOf(r.target):'')+(det?' · '+det:'')),el('span',{style:'margin-left:6px;font-size:13px'},fmtDay(r.at)+' '+fmtTime(r.at)))))});
      if(!(rows||[]).length)pad.appendChild(el('p',{class:'qa-empty'},'ยังไม่มีการเปลี่ยนแปลง'))},function(e){pad.appendChild(el('p',{class:'qa-empty'},e.message))});
  };

  /* ---------- view: channel settings (D-ChannelSettings / M9) ---------- */
  /* zones in menu order (work group, then position); moving one renumbers the list so positions stay distinct */
  function zoneOrder(){return QCU.ZCAT.groups(A.M.channels.filter(function(z){return z.kind==='zone'&&!z.archived_at})).reduce(function(a,g){return a.concat(g.zones)},[])}
  function chRowSave(z,patch){return saveCh(Object.assign({id:z.id,project_id:z.project_id,name:z.name,category:z.category||'โซนงาน',kind:z.kind,hold:z.hold||null,standard_ref:z.standard_ref||'',position:+z.position||0},patch||{}),z.name)}
  function moveZone(c,dir){var all=zoneOrder(),i=all.map(function(z){return z.id}).indexOf(c.id),j=i+dir,Z=QCU.ZCAT;
    if(i<0||j<0||j>=all.length||Z.norm(all[j].category)!==Z.norm(c.category))return Promise.resolve(false);
    var t=all[i];all[i]=all[j];all[j]=t;var p=Promise.resolve();
    all.forEach(function(z,k){if(+z.position!==k)p=p.then(function(){return chRowSave(z,{position:k})})});
    return p.then(function(){return reloadChannels()}).then(function(){return true})}
  VIEWS.cs=function(chId){
    var c=chById(chId);if(!c){A.mainEl.appendChild(el('p',{class:'qa-empty'},'ไม่พบโซนนี้'));return}
    var isZone=c.kind==='zone'&&!c.virtual,Z=QCU.ZCAT,grouped=isZone&&!A.M.legacy;
    A.mainEl.appendChild(header('ตั้งค่า '+c.name,grouped?'หมวดงาน ลำดับ ใครเห็น ใครโพสต์ได้':'ใครเห็น ใครโพสต์ได้',{back:'#/c/'+encodeURIComponent(chId)}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    var nm=el('input',{value:c.name,'aria-label':'ชื่อชั้นหรือโซน'}),ref=el('input',{value:c.standard_ref||'','aria-label':'มาตรฐานอ้างอิง',placeholder:'เช่น มยผ. 1103'});
    /* item 2: the work group is picked from a list (3 main groups + the project's others + ยังไม่จัดหมวด + a new one),
       so a typo never makes a new group; the old free text maps onto its group (โครงสร้าง → งานโครงสร้าง) */
    var curG=Z.norm(c.category),cat=el('select',{'aria-label':'หมวดงาน',id:'qa-cs-cat'}),catNew=el('input',{'aria-label':'ชื่อหมวดงานใหม่',placeholder:'เช่น งานภายนอก',hidden:true});
    var others=[];A.M.channels.forEach(function(z){var g=Z.norm(z.category);if(z.kind==='zone'&&Z.main.indexOf(g)<0&&g!==Z.none&&others.indexOf(g)<0)others.push(g)});others.sort(Z.cmp);
    Z.main.concat(others,[Z.none]).forEach(function(g){cat.appendChild(el('option',{value:g},g))});cat.appendChild(el('option',{value:'__new'},'หมวดใหม่…'));
    cat.value=curG;cat.addEventListener('change',function(){catNew.hidden=cat.value!=='__new';if(!catNew.hidden)catNew.focus()});
    var hold=c.hold||'';var tri=el('div',{class:'qa-tri',role:'radiogroup','aria-label':'ชนิดจุดตรวจ'});
    [['','ปกติ'],['W','W เชิญตรวจ'],['H','H หยุดตรวจ']].forEach(function(h){var b=el('button',{type:'button',role:'radio','aria-checked':hold===h[0]?'true':'false'},h[1]);b.addEventListener('click',function(){hold=h[0];tri.querySelectorAll('button').forEach(function(y){y.setAttribute('aria-checked',y===b?'true':'false')})});tri.appendChild(b)});
    var card=el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:10px'},el('label',{class:'qa-field'},el('span',null,grouped?'ชื่อข้อย่อย (ระบุชั้นหรือขอบเขต)':'ชื่อชั้นหรือโซน'),nm));
    if(grouped){card.appendChild(el('label',{class:'qa-field'},el('span',null,'หมวดงาน'),cat,catNew));
      /* order inside the group: up / down at once (reports and plan tasks stay with the sub-item: they point at its id) */
      var all=zoneOrder(),k=all.map(function(z){return z.id}).indexOf(c.id),sameUp=k>0&&Z.norm(all[k-1].category)===curG,sameDn=k>=0&&k<all.length-1&&Z.norm(all[k+1].category)===curG;
      var up=el('button',{type:'button',class:'qa-btn',id:'qa-cs-up',disabled:sameUp?null:true},ic('arrow-up',18),'เลื่อนขึ้น'),dn=el('button',{type:'button',class:'qa-btn',id:'qa-cs-down',disabled:sameDn?null:true},ic('arrow-down',18),'เลื่อนลง');
      [[up,-1],[dn,1]].forEach(function(x){x[0].addEventListener('click',function(){x[0].disabled=true;moveZone(c,x[1]).then(function(){flash('ย้ายลำดับแล้ว');render()},function(e){x[0].disabled=false;flash('ย้ายไม่สำเร็จ: '+((e&&e.message)||''))})})});
      card.appendChild(el('div',{class:'qa-field'},el('span',null,'ลำดับในหมวด '+curG+(k>=0?' · ข้อที่ '+(all.filter(function(z){return Z.norm(z.category)===curG}).indexOf(all[k])+1):'')),el('div',{style:'display:flex;gap:8px;flex-wrap:wrap'},up,dn)))}
    /* A7: the floor is data of its own (sorting, the by-floor menu, "data from the previous floor"); a rename keeps it */
    var lvSel=null;
    if(isZone){var Fl=QCU.FLOOR,curLv=Fl.of(c),lvHint=el('span',{class:'qa-cs-lvh',id:'qa-cs-lvh'}),
        maxLv=A.M.channels.reduce(function(m,z){var l=z.kind==='zone'?Fl.of(z):null;return l!=null&&l<Fl.ROOF?Math.max(m,l):m},0);
      var lvHintUpd=function(){var p=Fl.parse(nm.value);lvHint.className='qa-cs-lvh'+(p===null?' warn':'');
        lvHint.textContent=p===null?'อ่านชั้นจากชื่อนี้ไม่ได้ · ถือเป็นทั้งอาคาร'+(lvSel?' หรือเลือกชั้นเอง':' · ใส่ชั้นในชื่อ เช่น “ชั้น 2”'):'ชั้นที่อ่านจากชื่อ: '+Fl.label(p)};
      if(A.floorStore()){lvSel=el('select',{'aria-label':'ชั้น',id:'qa-cs-level'});Fl.choices(Math.max(maxLv,curLv!=null&&curLv<Fl.ROOF?curLv:0)).forEach(function(o){lvSel.appendChild(el('option',{value:o[0]},o[1]))});
        lvSel.value=curLv==null?'':String(curLv);
        card.appendChild(el('label',{class:'qa-field'},el('span',null,'ชั้น (ใช้เรียงลำดับและหา “ชั้นก่อนหน้า” · เปลี่ยนชื่อแล้วชั้นไม่เปลี่ยน)'),lvSel,lvHint))}
      else card.appendChild(el('div',{class:'qa-field'},el('span',null,'ชั้น'),el('b',{id:'qa-cs-level-ro'},Fl.label(curLv)),lvHint));
      nm.addEventListener('input',lvHintUpd);lvHintUpd()}
    card.append(el('label',{class:'qa-field'},el('span',null,'มาตรฐานอ้างอิง'),ref),el('div',{class:'qa-field'},el('span',null,'จุดตรวจ'),tri),
      el('p',{style:'margin:0;font-size:13px;color:var(--qa-mu)'},'H = ห้ามทำขั้นต่อไปจนกว่าจะตรวจผ่าน (ผูกกับแผนงาน) · W = แจ้งผู้ตรวจ ถ้าไม่มาตามนัดทำต่อได้'));
    pad.appendChild(card);
    var rows=[];
    if(A.ONLINE&&!c.virtual){
      var acc=el('div',{class:'qa-card',style:'padding:6px 14px'});acc.appendChild(el('div',{class:'qa-sec',style:'padding-left:0'},el('span',null,'ใครเห็นและพิมพ์ในข้อย่อยนี้ได้ · อนุญาต / ตามยศ / ห้าม')));pad.appendChild(acc);
      Promise.all([A.W.roles(),A.W.access(chId)]).then(function(r){var rs=(r[0]||[]).filter(function(x){return x.id!=='owner'&&x.id!=='admin'}),cur={};(r[1]||[]).forEach(function(a){cur[a.role_id]=a});
        rs.forEach(function(role){var a=cur[role.id]||{see:'inherit',post:'inherit'},o={role_id:role.id,channel_id:chId,see:a.see,post:a.post};rows.push(o);
          function tri3(k,lbl){var t=el('div',{class:'qa-tri',role:'radiogroup','aria-label':lbl+' '+role.name});[['allow','อนุญาต'],['inherit','ตามยศ'],['deny','ห้าม']].forEach(function(v){var b=el('button',{type:'button',role:'radio','aria-checked':o[k]===v[0]?'true':'false'},v[1]);b.addEventListener('click',function(){o[k]=v[0];t.querySelectorAll('button').forEach(function(y){y.setAttribute('aria-checked',y===b?'true':'false')})});t.appendChild(b)});return t}
          acc.appendChild(el('div',{style:'padding:8px 0;border-top:1px solid var(--qa-bd);display:flex;flex-direction:column;gap:6px'},el('b',null,el('span',{class:'qa-dotc',style:'background:'+role.color+';margin-right:6px'}),txt(role.name)),
            el('div',{style:'display:flex;gap:8px;flex-wrap:wrap;align-items:center'},el('span',{style:'width:56px;font-size:13px'},'เห็น'),tri3('see','ใครเห็น')),el('div',{style:'display:flex;gap:8px;flex-wrap:wrap;align-items:center'},el('span',{style:'width:56px;font-size:13px'},'โพสต์'),tri3('post','ใครโพสต์'))))})});
    }
    var sv=el('button',{type:'button',class:'qa-btn pri big'},'บันทึก');
    sv.addEventListener('click',function(){var nv=nm.value.trim()||c.name,rename=nv!==c.name;
      if(rename&&isZone&&A.M.channels.some(function(z){return z.kind==='zone'&&z.id!==c.id&&!z.archived_at&&z.name===nv})){flash('มีข้อย่อยชื่อ “'+nv+'” แล้ว · ตั้งชื่อให้ต่างกัน');nm.focus();return}
      var g=!grouped?null:cat.value==='__new'?Z.norm(catNew.value):cat.value;if(grouped&&cat.value==='__new'&&!catNew.value.trim()){catNew.focus();return}
      var category=!grouped?(c.category||'โซนงาน'):(g===curG?(c.category||'โซนงาน'):Z.stored(g)),pos=+c.position||0;
      if(grouped&&g!==curG)pos=A.M.channels.reduce(function(m,z){return z.kind==='zone'?Math.max(m,+z.position||0):m},-1)+1;   /* moved: at the end of its new group */
      sv.disabled=true;
      var row={id:A.M.legacy?undefined:c.id,project_id:c.project_id,name:nv,category:category,kind:c.kind,hold:hold||null,standard_ref:ref.value.trim(),position:pos};
      if(lvSel)row.level=lvSel.value===''?null:+lvSel.value;
      saveCh(row,c.name)
        .then(function(r){return rows.length?A.W.setAccess(rows).then(function(){return r}):r}).then(function(r){
          flash(grouped&&g!==curG?'ย้ายไปหมวด '+g+' แล้ว · รายงานและงานในแผนยังผูกอยู่':'บันทึกแล้ว');
          var nid=A.ONLINE&&!A.M.legacy?chId:(A.M.legacy?'Z:'+nv:(r&&r[0]&&r[0].id)||chId);
          return reloadChannels().then(function(){if(rename&&A.ONLINE)syncZones();return nid});
        }).then(function(nid){go('#/c/'+encodeURIComponent(nid))},function(e){sv.disabled=false;flash(e.message)})});
    pad.appendChild(sv);
  };

  /* ---------- view: new project (M6 / D-NewProject): templates build work groups, sub-items and a 3-level plan ----------
     Design doc 14 Dec 2569 (r3) items 1 and 3.1–3.5. A template gives
       subs  [{name, cat, hold}]: the sub-items (zone channels) in menu order; cat = the work group (channels.category);
             hold = 'H' when a task waits for this sub-item's inspection
       tasks [{k, sub, name, cat, dur, insp, hold, preds:[{k, lag}]}]: hold = the sub-item whose open items block the task
             (its own or another one: "ฉาบ ชั้น 2" waits for "ก่ออิฐ ชั้น 2"); preds are finish-to-start links (3.4)
     Durations and the prop-removal wait are starting values to adjust; the PM edits everything afterwards. */
  var TEMPLATES=[
    {id:'bldg',name:'อาคาร คสล. หลายชั้น',floors:5,base:true,roof:true,lag:true,note:'งานโครงสร้าง งานสถาปัตย์ งานระบบ แยกข้อย่อยต่อชั้น · ฝ้า / พื้น / สี และตรวจรับก่อนส่งมอบแยกต่อชั้น · แผนงานพร้อมลำดับงานและจุดหยุดตรวจ'},
    {id:'house',name:'บ้านพักอาศัย',floors:2,base:true,roof:true,lag:true,note:'งานโครงสร้าง งานสถาปัตย์ งานระบบ แยกข้อย่อยต่อชั้น · แผนงานพร้อมลำดับงานและจุดหยุดตรวจ'},
    {id:'shed',name:'โรงงาน / โกดัง ชั้นเดียว',floors:1,base:true,roof:true,note:'ฐานราก · เสาและพื้นโรงงาน · โครงหลังคาเหล็ก · มุงหลังคาและผนัง · ไฟฟ้า-ประปา'},
    {id:'none',name:'ว่าง (สร้างแผนเอง)',floors:null,note:'มีแค่ชั้นและโซน ไม่สร้างแผนงานให้'}];
  var GS='งานโครงสร้าง',GA='งานสถาปัตย์',GM='งานระบบ';
  function tplModel(id,o){
    var n=Math.max(0,Math.min(80,Math.round(+o.floors||0))),lag=o.lag==null||o.lag===''?7:Math.max(0,Math.round(+o.lag||0)),subs=[],tasks=[],byK={},H=id==='house',fl=[];
    for(var i=1;i<=n;i++)fl.push(i);
    if(id==='none'){if(o.base)subs.push({name:'ฐานราก',cat:'',level:0});fl.forEach(function(i){subs.push({name:'ชั้น '+i,cat:'',level:i})});if(o.roof)subs.push({name:'หลังคา',cat:'',level:QCU.FLOOR.ROOF});return {subs:subs,tasks:[]}}
    function sub(cat,name,list){subs.push({name:name,cat:cat});var prev=null;
      list.forEach(function(/** @type {any[]} */t){var r={k:name+' › '+t[0],sub:name,name:t[0],cat:t[1],dur:t[2],insp:t[3]==='insp',hold:t[3]==='self'?name:(t[3]&&t[3]!=='insp'?t[3]:null),preds:prev?[{k:prev,lag:0}]:[]};
        tasks.push(r);byK[r.k]=r;prev=r.k})}
    function has(s){return subs.some(function(x){return x.name===s})}
    function first(s){return tasks.filter(function(t){return t.sub===s})[0]}
    function last(s){var l=tasks.filter(function(t){return t.sub===s});return l[l.length-1]}
    function link(to,from,lg){if(to&&from)to.preds.push({k:from.k,lag:lg||0})}
    function tk(s,nm){return byK[s+' › '+nm]}
    var base=[['งานดิน / เสาเข็ม','งานดิน / ฐานราก',8],['ตรวจเหล็กฐานราก / คานคอดิน','เหล็กเสริม',2,'insp'],['เทคอนกรีตฐานราก / คานคอดิน','คอนกรีต',4,'self']];
    if(id==='shed'){
      if(o.base)sub(GS,'ฐานราก',base);
      sub(GS,'เสาและพื้นโรงงาน',[['เสาและผนังรับแรง','คอนกรีต',8],['ตรวจเหล็กพื้น','เหล็กเสริม',2,'insp'],['เทพื้นโรงงาน','คอนกรีต',5,'self']]);
      if(o.roof){sub(GS,'โครงหลังคาเหล็ก',[['โครงหลังคาเหล็ก','งานโครงสร้างเหล็ก',10],['ตรวจรอยเชื่อม / สลักเกลียว','งานโครงสร้างเหล็ก',2,'insp']]);
        sub(GA,'มุงหลังคาและผนัง',[['มุงหลังคาและผนัง','งานหลังคา',8,'โครงหลังคาเหล็ก'],['ตรวจมุงหลังคา / ทดสอบน้ำรั่ว','งานหลังคา',1,'insp']])}
      sub(GM,'ไฟฟ้า-ประปา',[['งานระบบไฟฟ้า','งานไฟฟ้า',8],['งานระบบประปา / สุขาภิบาล','งานสุขาภิบาล',6]]);
      var st=subs.filter(function(s){return s.cat===GS}).map(function(s){return s.name});
      for(var a=1;a<st.length;a++)link(first(st[a]),last(st[a-1]));
      link(first('มุงหลังคาและผนัง'),tk('โครงหลังคาเหล็ก','ตรวจรอยเชื่อม / สลักเกลียว'));
      link(first('ไฟฟ้า-ประปา'),tk('เสาและพื้นโรงงาน','เทพื้นโรงงาน'));
    }else{
      if(o.base)sub(GS,'ฐานราก',base);
      fl.forEach(function(i){sub(GS,'เสา-คาน-พื้น ชั้น '+i,[['แบบหล่อและเหล็กเสา','เหล็กเสริม',3],['เทคอนกรีตเสา','คอนกรีต',1],['แบบหล่อ / นั่งร้าน คาน-พื้น','แบบหล่อ / นั่งร้าน',4],['ตรวจเหล็กคาน-พื้น','เหล็กเสริม',2,'insp'],['เทคอนกรีตคาน-พื้น','คอนกรีต',1,'self']])});
      if(o.roof)sub(GS,'โครงหลังคา',[['โครงหลังคา','งานหลังคา',6],['ตรวจโครงหลังคา','งานหลังคา',1,'insp']]);
      fl.forEach(function(i){sub(GA,'ก่ออิฐ ชั้น '+i,[['ก่ออิฐ','งานก่ออิฐ',H?4:5],['ตรวจแนวผนัง ช่องเปิด เสาเอ็น-ทับหลัง','งานก่ออิฐ',1,'insp']])});
      fl.forEach(function(i){sub(GA,'ฉาบ ชั้น '+i,[['ฉาบ','งานฉาบ',H?4:5,'ก่ออิฐ ชั้น '+i],['ตรวจงานฉาบ','งานฉาบ',1,'insp']])});
      if(o.roof)sub(GA,'มุงหลังคา',[['มุงหลังคา','งานหลังคา',5,'โครงหลังคา']]);
      var fin=function(s){sub(GA,'ฝ้า / พื้น / สี'+s,[['กันซึมและทดสอบขังน้ำ','งานกันซึม',2,'insp'],['ฝ้า / พื้น / สี','งานสถาปัตย์ / อื่นๆ',10,'self']])},
        hand=function(s){sub(GA,'ตรวจรับก่อนส่งมอบ'+s,[['ตรวจรับงานก่อนส่งมอบ','ตรวจรับก่อนส่งมอบ',2,'insp']])};
      if(H){fin('');hand('')}else{fl.forEach(function(i){fin(' ชั้น '+i)});fl.forEach(function(i){hand(' ชั้น '+i)})}
      fl.forEach(function(i){sub(GM,'ไฟฟ้า-สุขาภิบาล ชั้น '+i,[['เดินท่อร้อยสาย / ท่อน้ำในผนัง','งานไฟฟ้า',H?3:4],['ตรวจท่อและทดสอบแรงดันก่อนปิดผนัง','งานสุขาภิบาล',1,'insp'],['เดินสายและติดตั้งอุปกรณ์','งานไฟฟ้า',H?3:4]])});
      /* 3.4: (1) structure one after another */
      var ss=subs.filter(function(s){return s.cat===GS}).map(function(s){return s.name});
      for(var b=1;b<ss.length;b++)link(first(ss[b]),last(ss[b-1]));
      fl.forEach(function(i){var F=' ชั้น '+i;
        link(first('ก่ออิฐ'+F),tk('เสา-คาน-พื้น'+F,'เทคอนกรีตคาน-พื้น'),lag);                        /* (2) + prop-removal wait */
        link(first('ไฟฟ้า-สุขาภิบาล'+F),tk('ก่ออิฐ'+F,'ก่ออิฐ'));                                    /* (3) */
        link(tk('ฉาบ'+F,'ฉาบ'),tk('ก่ออิฐ'+F,'ตรวจแนวผนัง ช่องเปิด เสาเอ็น-ทับหลัง'));                  /* (4) */
        link(tk('ฉาบ'+F,'ฉาบ'),tk('ไฟฟ้า-สุขาภิบาล'+F,'ตรวจท่อและทดสอบแรงดันก่อนปิดผนัง'));
        if(!H){link(first('ฝ้า / พื้น / สี'+F),tk('ฉาบ'+F,'ตรวจงานฉาบ'));link(first('ตรวจรับก่อนส่งมอบ'+F),last('ฝ้า / พื้น / สี'+F))}});   /* (5)(7) building: same floor */
      if(H){fl.forEach(function(i){link(first('ฝ้า / พื้น / สี'),tk('ฉาบ ชั้น '+i,'ตรวจงานฉาบ'))});   /* (5) house: every floor + roofing */
        if(has('มุงหลังคา'))link(first('ฝ้า / พื้น / สี'),tk('มุงหลังคา','มุงหลังคา'));
        link(first('ตรวจรับก่อนส่งมอบ'),last('ฝ้า / พื้น / สี'))}                                      /* (7) */
      link(first('มุงหลังคา'),tk('โครงหลังคา','ตรวจโครงหลังคา'));                                     /* (6) */
    }
    tasks.forEach(function(t){if(t.hold)subs.forEach(function(s){if(s.name===t.hold)s.hold='H'})});
    subs.forEach(function(s){s.level=QCU.FLOOR.parse(s.name)});   /* A7: each sub-item's floor (names follow the one pattern) */
    return {subs:subs,tasks:tasks}}
  /* a template → plan rows in 3 levels: work group (summary, no zone) › sub-item (summary, its zone) › tasks */
  function tplRows(md,chOf){var rows=[],pos=10,ids={};
    md.tasks.forEach(function(t){ids[t.k]=uid('pt_')});
    var groups=[];md.subs.forEach(function(s){if(groups.indexOf(s.cat)<0)groups.push(s.cat)});groups.sort(QCU.ZCAT.cmp);
    function base(name,lvl,ch){var r={id:uid('pt_'),name:name,lvl:lvl,dur:1,position:pos,preds:[],pct:0,weight:0,cons:{type:'ASAP'},channel_id:ch?ch.id:null};pos+=10;return r}
    groups.forEach(function(g){rows.push(base(g,0,null));
      md.subs.filter(function(s){return s.cat===g}).forEach(function(s){var c=chOf(s.name);rows.push(base(s.name,1,c));
        md.tasks.filter(function(t){return t.sub===s.name}).forEach(function(t){var hc=t.hold?chOf(t.hold):null;
          var r={id:ids[t.k],name:t.name,lvl:2,dur:t.dur,position:pos,pct:0,weight:0,cons:{type:'ASAP'},channel_id:c?c.id:null,hold_channel_id:hc?hc.id:null,
            preds:t.preds.filter(function(p){return ids[p.k]}).map(function(p){return {id:ids[p.k],type:'FS',lag:p.lag||0}}),det:{cat:t.cat,auto:t.insp?'insp':''}};pos+=10;
          r.preds=r.preds.concat(detOf(r)?[{$d:detOf(r)}]:[]);delete r.det;rows.push(r)})})});
    return rows}
  /* 3.5 — after the project is created, once its zones exist: set each sub-item's work group and order (saveChannel)
     first, then make the plan once (by someone who may edit the plan). Anything that fails (no signal) stays pending
     and is tried again later; the zones work meanwhile, under "ยังไม่จัดหมวด". */
  var tplBusy=false,tplAt=0,tplWarned=false;
  function tplPending(){var p=lsJ('qa-newproj-plan',null);if(!p||p.id!==A.M.project||A.M.chProject!==A.M.project||!can('pl_edit')||tplBusy)return;
    if(!p.subs&&!p.opts){try{localStorage.removeItem('qa-newproj-plan')}catch(e){}return}   /* a job of an older version: nothing to finish */
    if(Date.now()-tplAt<15000)return;   /* after a failure: try again a little later */
    var md=tplModel(p.tpl,p.opts||{}),Z=QCU.ZCAT;
    var zs=function(){return A.M.channels.filter(function(c){return c.kind==='zone'&&!c.archived_at})};
    if(!A.ONLINE&&!zs().length)return;
    tplBusy=true;
    var chOf=function(n){return zs().filter(function(c){return c.name===n})[0]||null};
    var step=/** @type {Promise<any>} */(Promise.resolve()),manage=can('ch_manage')||!A.ONLINE;
    if(manage&&!A.M.legacy)md.subs.forEach(function(s,i){step=step.then(function(){var c=chOf(s.name),hold=s.hold||(c&&c.hold)||null,
        lvSame=!c||c.level===undefined||(c.level==null?null:+c.level)===s.level;   /* A7: the template sets the floor */
      if(c&&Z.norm(c.category)===Z.norm(s.cat)&&+c.position===i&&(c.hold||null)===hold&&lvSame)return;
      return saveCh(c?{id:c.id,project_id:c.project_id,name:c.name,category:s.cat||'โซนงาน',kind:'zone',hold:hold,standard_ref:c.standard_ref||'',position:i,level:s.level}
        :{project_id:A.M.project,name:s.name,category:s.cat||'โซนงาน',kind:'zone',hold:hold,position:i,level:s.level})})});
    /* online, a new project's channels were made before its zone list arrived: an empty stray zone goes away */
    if(manage&&A.ONLINE&&!A.M.legacy)step=step.then(function(){return Promise.all(zs().filter(function(c){return !md.subs.some(function(s){return s.name===c.name})&&!A.itemsIn(c.id).length&&(!c.category||c.category==='โซนงาน')&&c.name==='ทั่วไป'})
      .map(function(c){return saveCh({id:c.id,project_id:c.project_id,name:c.name,category:c.category,kind:'zone',position:c.position||0,archived_at:new Date().toISOString()}).catch(function(){})}))});
    step.then(function(){return reloadChannels()}).then(function(){
      var miss=md.subs.filter(function(s){return !chOf(s.name)});if(miss.length)throw new Error('ยังไม่มีข้อย่อย '+miss[0].name);
      syncZones();
      if(!md.tasks.length)return false;
      return A.W.plan().then(function(ex){if((ex||[]).filter(function(t){return String(t.id).indexOf('pcal_')!==0}).length)return false;
        return saveRows(tplRows(md,chOf)).then(function(){return true})})
    }).then(function(made){try{localStorage.removeItem('qa-newproj-plan')}catch(e){}tplBusy=false;
      if(made){flash('สร้างแผนงานเริ่มต้นจากแม่แบบแล้ว · ปรับวันและระยะเวลาได้ที่ “แผนงาน”');A.catPlanLoad(function(){A.renderSide()},true);if(A.route.name==='plan'||A.route.name==='overview')render()}
    },function(e){tplBusy=false;tplAt=Date.now();if(!tplWarned){tplWarned=true;flash('จัดหมวดงานและสร้างแผนจากแม่แบบยังไม่เสร็จ · จะลองใหม่เอง ('+((e&&e.message)||'ไม่มีสัญญาณ')+')')}})}
  /* review 3.4: help by role — short, step by step, for PM / QC engineer / contractor; opens on the reader's own role */
  var HELP={
    pm:{name:'PM / ผู้จัดการโครงการ',steps:[
      ['ตั้งโครงการ','สร้างโครงการจากแม่แบบ แล้วตรวจชั้น/โซนและแผนงานเริ่มต้น ปรับวันและระยะเวลาให้ตรงงานจริง'],
      ['เชิญทีม','“ฉัน” → สมาชิกโครงการ → เพิ่มคนด้วยอีเมล เลือกยศ (วิศวกร QC, หัวหน้างาน, ผู้รับเหมา)'],
      ['ล็อกแผนฐาน','เมื่อแผนพร้อม กด “อนุมัติแผนฐาน” · กราฟ S-curve และ “เร็ว/ช้ากว่าแผน” จะวัดกับแผนที่ล็อกไว้'],
      ['ติดตามทุกเช้า','“ภาพรวมโครงการ” ดูจุดค้าง เลยกำหนด และความคืบหน้าเทียบแผนฐาน · แตะโซนเพื่อดูรายละเอียด'],
      ['จุดหยุดตรวจ','งานที่ต้องตรวจก่อนทำต่อ ตั้ง “ต้องรอจุดหยุดตรวจ” ในงานของแผน หรือให้ทีมส่งใบขอตรวจแบบ H ผูกกับงาน · ตรวจผ่านแล้วงานปลดล็อกเอง']]},
    qc:{name:'วิศวกร QC / ผู้ตรวจ',steps:[
      ['ส่งรายงานตรวจ','เปิดโซน → “ส่งรายงานในโซนนี้” หรือเลือก “งานจากแผนงาน” ที่หัวรายงาน · หมวดและโซนใส่ให้เอง'],
      ['บันทึกผล','แตะ ผ่าน / ต้องแก้ / ไม่ผ่าน · ใส่ค่าที่วัดและเกณฑ์ ระบบตัดสินผลให้ · ถ่ายรูปก่อนแก้'],
      ['มอบงานแก้','รายการที่ไม่ผ่าน มอบให้ผู้รับเหมาพร้อมกำหนดวัน · คุยกันในจุดตรวจนั้นได้เลย'],
      ['ตรวจซ้ำ','“งานของฉัน” → รอตรวจซ้ำ · ผู้แก้ปิดงานเองไม่ได้ ต้องให้ผู้ตรวจยืนยัน'],
      ['ลงนาม','ตั้งชื่อและเลขใบอนุญาตไว้ใน “ตั้งค่า” ครั้งเดียว ใส่ในช่องผู้ตรวจของทุกฉบับให้เอง']]},
    ct:{name:'ผู้รับเหมา / หัวหน้างาน',steps:[
      ['ดูงานที่ต้องแก้','“งานของฉัน” → ฉันต้องแก้ · แตะรายการเพื่อดูรูป ตำแหน่ง และกำหนดวัน'],
      ['แก้แล้วส่งตรวจ','ถ่ายรูปหลังแก้ แล้วกด “แจ้งแก้แล้ว” · ผู้ตรวจจะได้รับแจ้งให้ตรวจซ้ำ'],
      ['ขอตรวจก่อนทำต่อ','งานที่เป็นจุดหยุดตรวจ ส่ง “ใบขอตรวจ” นัดวันเวลา · ผ่านแล้วเริ่มงานถัดไปได้'],
      ['อัปเดตความคืบหน้า','ถ้ามีสิทธิ์ แตะงานในแผนเพื่อใส่ % เสร็จและวันจริงได้จากมือถือ'],
      ['ไม่มีสัญญาณ','บันทึกได้ตามปกติ แอปส่งให้เองเมื่อมีสัญญาณ · ดูสถานะที่แถบบนสุด']]}};
  HELP.fm=Object.assign({},HELP.ct,{name:'โฟร์แมน'});   /* 034: a foreman reports fixes, asks for inspections and updates progress */
  function myHelpRole(){return can('mem_manage')||can('pl_baseline')?'pm':can('ins_create')||can('ins_recheck')?'qc':A.ONLINE&&A.W.schema&&A.W.schema()>=34&&can('req_create')?'fm':'ct'}
  /* install as an app (phone, tablet, Windows, Mac, Linux): one tap where the browser allows, otherwise the steps for this device */
  function platform(){var u=navigator.userAgent||'',p=navigator.platform||'';
    if(/iphone|ipad|ipod/i.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1))return 'ios';if(/android/i.test(u))return 'android';
    if(/Mac/i.test(p)||/Macintosh/.test(u))return 'mac';if(/Win/i.test(p))return 'win';return 'other'}
  var INSTALL={
    android:['Android (Chrome)',['เปิดลิงก์นี้ใน Chrome','แตะเมนู ⋮ มุมขวาบน → “ติดตั้งแอป” (หรือ “เพิ่มลงในหน้าจอหลัก”)','ไอคอนจะอยู่บนหน้าจอ เปิดได้เหมือนแอปทั่วไป']],
    ios:['iPhone / iPad (Safari)',['เปิดลิงก์นี้ใน Safari (ไม่ใช่ในแอป LINE)','แตะปุ่มแชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น)','เลือก “เพิ่มไปยังหน้าจอโฮม” แล้วแตะ “เพิ่ม”']],
    mac:['Mac',['Safari (macOS 14 ขึ้นไป): เมนู ไฟล์ → “เพิ่มไปยัง Dock”','Chrome / Edge: กดไอคอนติดตั้ง (จอมีลูกศร) ท้ายช่องที่อยู่ หรือเมนู ⋮ → “ติดตั้ง…”','แอปจะอยู่ใน Dock และ Launchpad']],
    win:['Windows (Chrome / Edge)',['กดไอคอนติดตั้ง (จอมีลูกศร) ท้ายช่องที่อยู่','หรือเมนู ⋮ / … → “แอป” → “ติดตั้งไซต์นี้เป็นแอป”','แอปจะอยู่ในเมนู Start และปักไว้ที่แถบงานได้']],
    other:['คอมพิวเตอร์อื่น (Chrome / Edge)',['กดไอคอนติดตั้งท้ายช่องที่อยู่ หรือเมนู → “ติดตั้ง…”']]};
  /* item 18 contract — contractor score from the work itself (no extra data entry).
   *  in: M.items (fix/bad items with an assignee). Grouped by firm when firms exist (online 015), else by person.
   *  out per group: assigned, closed, onTime% (closed with recheck date ≤ due, of closed items that had a due date),
   *  firstPass% (closed on the first recheck round, of closed items), late (open and past due), score = mean of the two %.
   *  The PM sees the numbers; a contractor sees only their own summary badge (on their own page), never the list. */
  function scoreRows(F){
    var by={},nm=function(u){return (A.W.nameOf&&A.W.nameOf(u))||'ไม่ทราบชื่อ'};
    A.M.items.forEach(function(x){var it=x.it;if(!(it.res==='fix'||it.res==='bad')||!it.asg||x.st.k==='carried')return;
      var fid=(F&&(it.ct||F.member[it.asg]))||'',key=fid?'f:'+fid:'u:'+it.asg;
      var g=by[key]||(by[key]={key:key,name:fid?(((F.firms.filter(function(f){return f.id===fid})[0])||{}).name||'บริษัท'):nm(it.asg),firm:!!fid,users:{},n:0,closed:0,dueClosed:0,onTime:0,first:0,late:0});
      g.users[it.asg]=1;g.n++;
      if(x.st.k==='closed'){g.closed++;if((+it.rnd||1)<=1)g.first++;if(it.due){g.dueClosed++;if(it.rdate&&it.rdate<=it.due)g.onTime++}}
      else if(x.st.open&&x.st.late)g.late++;
    });
    return Object.keys(by).map(function(k){var g=by[k];g.onTimeP=g.dueClosed?Math.round(g.onTime/g.dueClosed*100):null;g.firstP=g.closed?Math.round(g.first/g.closed*100):null;
      var ps=[g.onTimeP,g.firstP].filter(function(v){return v!=null});g.score=ps.length?Math.round(ps.reduce(function(a,b){return a+b},0)/ps.length):null;
      g.grade=g.score==null?'–':g.score>=85?'A':g.score>=70?'B':g.score>=50?'C':'D';return g})
      .sort(function(a,b){return (b.score==null?-1:b.score)-(a.score==null?-1:a.score)||b.n-a.n});
  }
  VIEWS.scores=function(){
    A.mainEl.appendChild(header('คะแนนผู้รับเหมา','จากงานแก้จริงในโครงการนี้'));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    if(!(can('ins_assign')||can('mem_manage'))){pad.appendChild(el('div',{class:'qa-note info'},'หน้านี้สำหรับ PM · คุณดูสรุปของตัวเองได้ที่หน้า “ฉัน”'));return}
    if(!A.featOn('scores')){pad.appendChild(el('div',{class:'qa-note info'},'โครงการนี้ปิดคะแนนผู้รับเหมาไว้ · PM เปิดได้ที่ ฉัน › ตั้งค่าโครงการ › ฟีเจอร์เสริม'));return}
    Promise.resolve(A.W.firms?A.W.firms().catch(function(){return null}):null).then(function(F){
      var rows=scoreRows(F);
      pad.appendChild(el('div',{class:'qa-note info'},'ทันกำหนด = แก้แล้วตรวจซ้ำผ่านภายในวันครบกำหนด · ผ่านรอบแรก = ตรวจซ้ำครั้งแรกก็ผ่าน · คะแนน = ค่าเฉลี่ยของสองค่านี้ · ผู้รับเหมาเห็นเฉพาะสรุปของตัวเอง ไม่เห็นรายการนี้'));
      if(!rows.length){pad.appendChild(el('div',{class:'zb-empty'},el('b',null,'ยังไม่มีงานที่มอบหมาย'),el('span',null,'คะแนนจะคำนวณเมื่อมอบหมายจุดแก้ให้ผู้รับเหมา')));return}
      var tb=el('table',{class:'qa-score',id:'qa-scores'},el('thead',null,el('tr',null,['ผู้รับเหมา','มอบหมาย','ปิดแล้ว','ทันกำหนด','ผ่านรอบแรก','เลยกำหนดค้าง','คะแนน'].map(function(h){return el('th',null,h)}))));
      var bd=el('tbody');rows.forEach(function(g){bd.appendChild(el('tr',{'data-score':g.name},el('td',null,g.name+(g.firm?'':' (บุคคล)')),el('td',null,String(g.n)),el('td',null,String(g.closed)),
        el('td',null,g.onTimeP==null?'–':g.onTimeP+'%'),el('td',null,g.firstP==null?'–':g.firstP+'%'),el('td',{class:g.late?'bad':''},String(g.late)),el('td',null,el('b',{class:'qa-grade g'+g.grade},g.grade),g.score==null?'':' '+g.score)))});
      tb.appendChild(bd);pad.appendChild(el('div',{style:'overflow-x:auto'},tb));
      var xb=el('button',{type:'button',class:'qa-btn sm'},'ส่งออก Excel');xb.addEventListener('click',function(){
        var blob=window.QCU.xlsx([['ผู้รับเหมา','มอบหมาย','ปิดแล้ว','ทันกำหนด %','ผ่านรอบแรก %','เลยกำหนดค้าง','คะแนน','เกรด']].concat(rows.map(function(g){return [g.name,g.n,g.closed,g.onTimeP==null?'':g.onTimeP,g.firstP==null?'':g.firstP,g.late,g.score==null?'':g.score,g.grade]})),'คะแนนผู้รับเหมา');
        window.QCU.saveBlob(blob,'คะแนนผู้รับเหมา.xlsx')});
      pad.appendChild(xb);
    });
  };
  /* item 17 contract — weekly summary for executives who do not open the app. The page is the preview the PM checks
   *  before it goes out (print → PDF, share, or copy text for LINE / e-mail); it carries the company's name, not the app's.
   *  in: the last 7 days of M.items (report date / recheck date), plan numbers (planData), requests (if online).
   *  out: progress vs plan, new / closed defects, critical and overdue open items (top 10), request results, delayed tasks. */
  VIEWS.weekly=function(){
    var M=A.M,td=A.today(),from=A.dAdd(td,-6),inWk=function(d){d=String(d||'').slice(0,10);return d>=from&&d<=td};
    var co=(M.company&&M.company.name)||'',pj=(M.projects.filter(function(p){return p.id===M.project})[0]||{}).name||'';
    A.mainEl.appendChild(header('สรุปประจำสัปดาห์',fmtDay(from)+' – '+fmtDay(td)));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    if(!(can('ins_assign')||can('mem_manage')||can('pl_edit'))){pad.appendChild(el('div',{class:'qa-note info'},'หน้านี้สำหรับ PM'));return}
    var doc=el('article',{class:'qa-weekly',id:'qa-weekly'});
    doc.appendChild(el('header',{class:'wk-hd'},el('div',{class:'wk-co'},co||'บริษัท'),el('h2',null,'สรุปงานประจำสัปดาห์ · '+pj),el('div',{class:'wk-per'},fmtDay(from)+' – '+fmtDay(td))));
    var its=M.items,isFail=function(x){return x.it.res==='fix'||x.it.res==='bad'};
    var nNew=its.filter(function(x){return isFail(x)&&inWk((x.doc.data.meta||{}).date)}).length,
        nClosed=its.filter(function(x){return x.st.k==='closed'&&inWk(x.it.rdate)}).length,
        open=its.filter(function(x){return x.st.open}),crit=open.filter(function(x){return x.it.sev==='critical'}),late=open.filter(function(x){return x.st.late});
    var kpi=el('div',{class:'wk-kpi'});
    function k(n,l,cls){kpi.appendChild(el('div',{class:'wk-k '+(cls||'')},el('b',null,String(n)),el('span',null,l)))}
    k(nNew,'จุดบกพร่องใหม่');k(nClosed,'ปิดงานแล้ว');k(open.length,'ค้างแก้ทั้งหมด');k(late.length,'เลยกำหนด',late.length?'bad':'');k(crit.length,'วิกฤต · หยุดงาน',crit.length?'bad':'');
    doc.appendChild(kpi);
    var prog=el('section',null,el('h3',null,'ความคืบหน้า'),el('p',{class:'wk-mu'},'กำลังคำนวณ…'));doc.appendChild(prog);
    var top=crit.concat(late.filter(function(x){return crit.indexOf(x)<0})).slice(0,10);
    var sec=el('section',null,el('h3',null,'จุดค้างสำคัญ'+(top.length?' ('+top.length+')':'')));
    if(!top.length)sec.appendChild(el('p',{class:'wk-mu'},'ไม่มีจุดวิกฤตหรือเลยกำหนด'));
    else{var ul=el('ul',{class:'wk-list'});top.forEach(function(x){ul.appendChild(el('li',null,(x.it.sev==='critical'?'[วิกฤต] ':'')+(x.it.loc||'')+' · '+(x.it.chk||x.it.note||'')+(x.it.due?' · กำหนด '+fmtDay(x.it.due):'')+(x.it.asg&&A.W.nameOf?' · '+A.W.nameOf(x.it.asg):'')))});sec.appendChild(ul)}
    doc.appendChild(sec);
    var req=el('section',null,el('h3',null,'ใบขอตรวจ (H/W)'),el('p',{class:'wk-mu'},'–'));doc.appendChild(req);
    var dl=el('section',null,el('h3',null,'งานที่ล่าช้ากว่าแผน'),el('p',{class:'wk-mu'},'–'));doc.appendChild(dl);
    doc.appendChild(el('footer',{class:'wk-ft'},'จัดทำโดย '+(co||'บริษัท')+' · '+fmtDay(td)));
    pad.appendChild(el('div',{class:'qa-note info noprint'},'ตรวจข้อมูลในหน้านี้ก่อนส่ง แล้วเลือก “พิมพ์ / บันทึก PDF” หรือ “คัดลอกข้อความ” เพื่อส่งทาง LINE / อีเมล · ทุกเช้าวันจันทร์ PM จะได้รับแจ้งทาง LINE ว่าสรุปพร้อมแล้ว'));
    var acts=el('div',{class:'noprint',style:'display:flex;gap:8px;flex-wrap:wrap'});
    var pr=el('button',{type:'button',class:'qa-btn pri'},'พิมพ์ / บันทึก PDF');pr.addEventListener('click',function(){document.body.classList.add('qa-printing-weekly');window.print();setTimeout(function(){document.body.classList.remove('qa-printing-weekly')},500)});
    var cp=el('button',{type:'button',class:'qa-btn',id:'qa-weekly-copy'},'คัดลอกข้อความ');cp.addEventListener('click',function(){var t=doc.innerText;(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){flash('คัดลอกแล้ว')},function(){flash('คัดลอกไม่ได้ ลองพิมพ์แทน')})});
    acts.append(pr,cp);if(navigator.share){var sh=el('button',{type:'button',class:'qa-btn'},'แชร์');sh.addEventListener('click',function(){navigator.share({title:'สรุปงานประจำสัปดาห์ · '+pj,text:doc.innerText}).catch(function(){})});acts.appendChild(sh)}
    pad.append(acts,doc);
    A.planData().then(function(D){if(!D.ts.length){prog.lastChild.textContent='ยังไม่มีแผนงาน';return}
      var mode=A.planMode(),E=window.QCPlanCalc.earned(D,mode),pl=E.plan,ac=E.act,g=E.gap;
      prog.lastChild.textContent=A.refName(D)+' '+pl.toFixed(1)+'% · ทำได้จริง '+ac.toFixed(1)+'% · '+(g>=0?'เร็วกว่า':'ช้ากว่า')+'แผน '+Math.abs(g).toFixed(1)+'% · คาดว่าเสร็จ '+fmtDay(D.F.finish);
      var behind=D.ts.filter(function(t){var r=D.S.R&&D.S.R[t.id];return r&&r.ef&&r.ef<td&&(+t.pct||0)<100}).slice(0,8);
      dl.lastChild.textContent=behind.length?behind.map(function(t){return t.name+' ('+(+t.pct||0)+'%)'}).join(' · '):'ไม่มีงานที่เลยวันเสร็จตามแผน';
    }).catch(function(){prog.lastChild.textContent='–'});
    if(A.W.requests)Promise.resolve(A.W.requests()).then(function(rs){rs=(rs||[]).filter(function(r){return inWk(r.answered_at||r.updated_at||r.at)});
      var p=rs.filter(function(r){return r.status==='passed'}).length,f=rs.filter(function(r){return r.status==='failed'}).length;
      req.lastChild.textContent=rs.length?'ตรวจแล้ว '+(p+f)+' ใบ · ผ่าน '+p+' · ไม่ผ่าน '+f:'ไม่มีการตรวจในสัปดาห์นี้'}).catch(function(){});
  };
  /* the contractor's own summary (badge only) */
  function myScoreBadge(){
    if(!A.featOn('scores'))return null;
    var me=myId();var rows=scoreRows(null).filter(function(g){return g.users[me]});if(!rows.length||rows[0].score==null)return null;var g=rows[0];
    return el('div',{class:'qa-note info',id:'qa-myscore'},el('b',{class:'qa-grade g'+g.grade},g.grade),' ผลงานแก้ของคุณ: ทันกำหนด '+(g.onTimeP==null?'–':g.onTimeP+'%')+' · ผ่านรอบแรก '+(g.firstP==null?'–':g.firstP+'%'));
  }
  VIEWS.install=function(){
    stSet('install');
    var I=window.__qcInstall,beta=/\/beta\//.test(location.pathname);
    A.mainEl.appendChild(header('ติดตั้งเป็นแอป'+(beta?' (รุ่นทดสอบ)':''),'ใช้ได้ทั้งมือถือ แท็บเล็ต Windows และ Mac · เปิดเร็ว ใช้ออฟไลน์ได้',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    if(I&&I.standalone()){pad.appendChild(el('div',{class:'qa-note ok'},'เครื่องนี้ติดตั้งแอปแล้ว และกำลังเปิดในแอป'));}
    else if(I&&I.inApp()){pad.appendChild(el('div',{class:'qa-note warn'},'เปิดอยู่ในแอป LINE/Facebook ซึ่งติดตั้งไม่ได้ · คัดลอกลิงก์แล้วเปิดใน Safari หรือ Chrome'));}
    else if(I&&I.ready()){var b=el('button',{type:'button',class:'qa-btn pri big'},'ติดตั้งแอปบนเครื่องนี้');b.addEventListener('click',function(){I.prompt().then(function(r){if(r==='accepted')flash('ติดตั้งแล้ว · เปิดได้จากไอคอนบนหน้าจอ');render()})});pad.appendChild(b)}
    if(beta)pad.appendChild(el('p',{style:'font-size:13px;color:var(--qa-mu)'},'รุ่นทดสอบติดตั้งแยกจากแอปหลัก (ไอคอนมีป้าย “ทดสอบ”) · ติดตั้งทั้งสองแบบพร้อมกันได้'));
    var me=platform(),order=[me].concat(Object.keys(INSTALL).filter(function(k){return k!==me&&k!=='other'}));
    order.forEach(function(k,i){var x=INSTALL[k],ol=el('ol',{class:'qa-help'});x[1].forEach(function(t){ol.appendChild(el('li',null,el('span',{style:'color:var(--qa-tx)'},t)))});
      var c=el('details',{class:'qa-card',style:'padding:12px 16px',open:i===0?true:null},el('summary',{style:'min-height:40px;display:flex;align-items:center;font-weight:600;cursor:pointer'},x[0]+(i===0?' · เครื่องนี้':'')),ol);pad.appendChild(c)});
    var u=location.href.split('#')[0],cp=el('button',{type:'button',class:'qa-btn'},'คัดลอกลิงก์ไปเปิดในเครื่องอื่น');
    cp.addEventListener('click',function(){(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(u):Promise.reject()).then(function(){flash('คัดลอกลิงก์แล้ว')},function(){window.prompt('คัดลอกลิงก์นี้',u)})});
    pad.appendChild(el('div',{style:'display:flex;gap:8px;flex-wrap:wrap'},cp,navigator.share?(function(){var sh=el('button',{type:'button',class:'qa-btn'},'แชร์ลิงก์');sh.addEventListener('click',function(){navigator.share({title:document.title,url:u}).catch(function(){})});return sh})():null));
  };
  window.addEventListener('qc-install',function(){if(A.route&&A.route.name==='install')render()});
  VIEWS.help=function(r){
    r=HELP[r]?r:myHelpRole();
    A.mainEl.appendChild(header('ช่วยเหลือและเริ่มใช้งาน','วิธีใช้ตามบทบาท · อ่านจบใน 2 นาที',{back:'#/me'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    var tl=el('div',{class:'qa-chips',role:'tablist','aria-label':'บทบาท',style:'flex-wrap:wrap;overflow:visible;margin-bottom:10px'});Object.keys(HELP).forEach(function(k){tl.appendChild(el('a',{role:'tab',class:'qa-chip',href:'#/help/'+k,'aria-selected':k===r?'true':'false'},HELP[k].name))});pad.appendChild(tl);
    var ol=el('ol',{class:'qa-help'});HELP[r].steps.forEach(function(x){ol.appendChild(el('li',null,el('b',null,x[0]),el('span',null,x[1])))});
    pad.appendChild(el('div',{class:'qa-card',style:'padding:12px 16px'},ol));
    pad.appendChild(el('div',{class:'qa-card',style:'padding:12px 16px;display:flex;flex-direction:column;gap:8px'},el('b',null,'ติดตั้งและอนุญาต'),
      el('span',{style:'font-size:14px;color:var(--qa-mu)'},'ติดตั้งแอปลงหน้าจอ อนุญาตกล้องและการแจ้งเตือน'),el('a',{href:'#/welcome',class:'qa-btn'},'เปิดหน้าตั้งค่าเริ่มต้น')));
    var SH=window.__qcStatusHelp||{},leg=el('div',{class:'qa-card',id:'qa-status-help',style:'padding:12px 16px;display:flex;flex-direction:column;gap:6px'},el('b',null,'ความหมายสถานะ (สีเดียวกันทุกหน้า)'));
    ['fix','asg','late','re','again','bad','closed','ok','carried'].forEach(function(k){if(SH[k])leg.appendChild(el('div',{class:'qa-sh-row'},el('span',{class:'qa-pill qa-p-'+({fix:'fix',asg:'fix',late:'bad',re:'re',again:'bad',bad:'bad',closed:'ok',ok:'ok',carried:'mu'}[k])},SH[k][0]),el('span',null,SH[k][1])))});
    pad.appendChild(leg);
    try{localStorage.removeItem(startKey('hide'))}catch(e){}
  };
  VIEWS.newproject=function(){
    A.mainEl.appendChild(header('สร้างโครงการ','ใส่จำนวนชั้น แล้วแอปแบ่งหมวดงานและข้อย่อยให้',{back:'#/'}));
    var sc=scroller(),pad=el('div',{class:'qa-pad'});sc.appendChild(pad);A.mainEl.appendChild(sc);
    if(A.ONLINE&&!(A.M.me&&A.M.me.org_role==='admin')){pad.appendChild(el('div',{class:'qa-note info'},'สร้างโครงการได้เฉพาะแอดมินบริษัท · ขอให้แอดมินสร้าง แล้วเพิ่มคุณเป็น PM'));return}
    var name=el('input',{'aria-label':'ชื่อโครงการ',placeholder:'เช่น อาคารพักอาศัย 8 ชั้น'}),site=el('input',{'aria-label':'สถานที่',placeholder:'เช่น บางนา'});
    var floors=el('input',{type:'number',min:'0',max:'80',value:'5','aria-label':'จำนวนชั้น'}),base=el('input',{type:'checkbox',checked:true,id:'qa-np-b'}),roof=el('input',{type:'checkbox',checked:true,id:'qa-np-r'});
    /* 3.5: the wait for props to come out before brickwork; a starting value, remembered on this device for the next project */
    var lag=el('input',{type:'number',min:'0',max:'90',value:String(lsJ('qa-prop-lag',7)),'aria-label':'ระยะรอถอดค้ำยันก่อนก่ออิฐ (วัน)',id:'qa-np-lag',inputmode:'numeric'});
    var lagBox=el('label',{class:'qa-field'},el('span',null,'ระยะรอถอดค้ำยันก่อนก่ออิฐ (วัน)'),lag,el('span',{style:'font-size:13px;color:var(--qa-mu)'},'ค่าเริ่มต้น ปรับตามรายการประกอบแบบ แก้ทีละชั้นได้ในแผนงาน'));
    var prev=el('div',{class:'qa-np-prev',id:'qa-np-prev'});
    var tpl=el('select',{'aria-label':'แม่แบบแผนงาน'});TEMPLATES.forEach(function(t){tpl.appendChild(el('option',{value:t.id},t.name))});tpl.value='bldg';
    var tplHelp=el('span',{style:'font-size:13px;color:var(--qa-mu)'});
    function T(){return TEMPLATES.filter(function(x){return x.id===tpl.value})[0]}
    function tplNote(){tplHelp.textContent=T().note;lagBox.hidden=!T().lag}
    tpl.addEventListener('change',function(){var t=T();if(t.floors!=null){floors.value=t.floors;base.checked=t.base;roof.checked=t.roof}tplNote();draw()});tplNote();
    function opts(){return {floors:+floors.value||0,base:base.checked,roof:roof.checked,lag:T().lag?Math.max(0,Math.round(+lag.value||0)):null}}
    function model(){return tplModel(tpl.value,opts())}
    /* preview: the sub-items in their work groups, as the menu will show them */
    function draw(){prev.textContent='';var md=model();
      QCU.ZCAT.groups(md.subs.map(function(s,i){return {name:s.name,category:s.cat,position:i}})).forEach(function(g){
        var w=el('div',{class:'qa-np-g','data-group':g.name},el('b',null,g.name+' · '+g.zones.length+' ข้อย่อย'));
        var pills=el('div',{style:'display:flex;gap:6px;flex-wrap:wrap'});g.zones.forEach(function(z){pills.appendChild(el('span',{class:'qa-pill qa-p-mu'},z.name))});w.appendChild(pills);prev.appendChild(w)});
      prev.appendChild(el('div',{class:'qa-np-g'},el('b',null,'ทั่วไป'),el('div',null,el('span',{class:'qa-pill qa-p-mu'},'ประกาศ'))))}
    [floors,base,roof].forEach(function(i){i.addEventListener('input',draw);i.addEventListener('change',draw)});draw();
    pad.appendChild(el('div',{class:'qa-card',style:'padding:14px;display:flex;flex-direction:column;gap:10px'},el('label',{class:'qa-field'},el('span',null,'ชื่อโครงการ'),name),el('label',{class:'qa-field'},el('span',null,'สถานที่'),site),
      el('label',{class:'qa-field'},el('span',null,'เริ่มจากแม่แบบ'),tpl,tplHelp),
      el('label',{class:'qa-field'},el('span',null,'จำนวนชั้น'),floors),el('label',{style:'display:flex;gap:8px;align-items:center;min-height:44px'},base,txt('มีฐานราก')),el('label',{style:'display:flex;gap:8px;align-items:center;min-height:44px'},roof,txt('มีหลังคา')),
      lagBox,
      el('div',{class:'qa-field'},el('span',null,'หมวดงานและข้อย่อยที่จะมี'),prev)));
    pad.appendChild(el('p',{style:'font-size:13px;color:var(--qa-mu)'},'เพิ่ม ย้าย หรือแก้ข้อย่อยภายหลังได้ · แบบฟอร์มตรวจงานทุกแบบใช้ได้ทุกโครงการ'));
    var go_=el('button',{type:'button',class:'qa-btn pri big'},'สร้างโครงการ');
    go_.addEventListener('click',function(){var n=name.value.trim();if(!n){name.focus();return}go_.disabled=true;var o=opts(),md=model(),z=md.subs.map(function(s){return s.name});
      if(o.lag!=null)lsSJ('qa-prop-lag',o.lag);
      try{localStorage.setItem('qc-zones:'+n,JSON.stringify(z))}catch(e){}
      A.W.createProject(n,site.value.trim()).then(function(r){
        /* work groups, order and the starter plan are set once the project's zones exist (tplPending) */
        if(r&&r.id)lsSJ('qa-newproj-plan',{id:r.id,tpl:tpl.value,opts:o});
        if(r&&r.id)A.featNew(r.id,tpl.value);
        if(r&&r.id)A.markReal(r.id,n);   /* gap 5: a real project, even when its name starts like the sample's */
        if(!A.ONLINE){A.W.switchProject(r.id);flash('สร้างโครงการแล้ว');go('#/');return}
        var pid=r&&r.id;
        flash('สร้างโครงการแล้ว · เพิ่มคนเข้าโครงการได้ที่ “สมาชิก”');
        setTimeout(function(){A.W.switchProject(pid)},600);
      },function(e){go_.disabled=false;flash('สร้างไม่สำเร็จ: '+e.message)})});
    pad.appendChild(go_);
  };

  return {myScoreBadge:myScoreBadge,addPeople:addPeople,myHelpRole:myHelpRole,platform:platform,rolePicker:rolePicker,tplPending:tplPending,tplRows:tplRows,tplModel:tplModel};
};
