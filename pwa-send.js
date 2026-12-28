/* Send / receive inspection documents as a verified file (ZIP).
   Package "qc-send" v1:  manifest.json (+ docs.json + photos/*) with a SHA-256 for every file.
   Receiver checks everything BEFORE writing anything, then writes all rows in one transaction. */
(function(){
  'use strict';
  var U=window.QCU;  /* shared helpers: pwa-util.js */
  var ls=U.ls,lsSet=U.lsSet,clone=U.clone,jget=U.jget,S=U.S,sha256js=U.sha256js,sha256=U.sha256,sha256Blob=U.sha256Blob,sha256Text=U.sha256Text,hex=U.hex;
  var PKGS_K='qc-sent-pkgs',NAME_K='qc-sender-name',CODE_K='qc-code',SENT_K='qc-sent',RECV_K='qc-recv-log';


  /* ---------- canonical content of a document (what "the same document" means) ---------- */
  function ids(a){return (Array.isArray(a)?a:[]).filter(function(x){return typeof x==='string'&&x})}
  function planContent(p){
    if(!p||!Array.isArray(p.sheets)||!p.sheets.length)return null;
    var pins=p.pins||{};
    return [p.sheets.map(function(x){return [S(x.a),S(x.name)]}),Object.keys(pins).sort().map(function(k){return [k,(pins[k]||[]).map(function(q){return [+q.s,+q.x,+q.y]})]})];
  }
  function content(d){
    var m=d.meta||{},g=d.sign||{},pc=planContent(d.plan),/** @type {any} */o;
    o={
      meta:['project','docno','site','date','work','inspector','contractor','weather'].map(function(k){return S(m[k])}),
      sign:['inspector','supervisor','contractor'].map(function(k){var o=g[k]||{},a=[S(o.name),S(o.date)];if(o.img)a.push(S(o.img));if(o.lic||o.lt)a.push(S(o.lt)+'|'+S(o.lic));return a}),   /* a drawn signature is content (no img = same hash as before) */
      summary:S(d.summary),remarks:S(d.remarks),
      items:(d.items||[]).map(function(it){return [S(it.id),S(it.loc),S(it.chk),S(it.res),S(it.note),S(it.cat),S(it.ref),S(it.rres),S(it.rdate),S(it.rnote),ids(it.before),ids(it.after)].concat(it.ms?[S(JSON.stringify(it.ms))]:[])})
    };
    if(pc)o.plan=pc;    /* plan pins are content; documents without a plan hash exactly as before */
    return JSON.stringify(o);
  }
  function hashDoc(d){return sha256Text(content(d))}
  function titleOf(d){var m=d.meta||{},t=(m.work||m.project||'').trim(),no=(m.docno||'').trim();return (no&&t)?no+' · '+t:(no||t||'ฉบับยังไม่ตั้งชื่อ')}
  function photosOf(d){var o=[],seen={};(d.items||[]).forEach(function(it){ids(it.before).concat(ids(it.after)).forEach(function(x){if(!seen[x]){seen[x]=1;o.push(x)}})});
    ((d.plan&&d.plan.sheets)||[]).forEach(function(x){if(x&&x.a&&x.a.indexOf('data:')!==0&&!seen[x.a]){seen[x.a]=1;o.push(x.a)}});   /* drawings travel with the document */
    return o}
  function sniff(b){
    return b.slice(0,12).arrayBuffer().then(function(ab){
      var u=new Uint8Array(ab);
      if(u[0]===0xFF&&u[1]===0xD8)return 'image/jpeg';
      if(u[0]===0x89&&u[1]===0x50&&u[2]===0x4E&&u[3]===0x47)return 'image/png';
      if(u[0]===0x47&&u[1]===0x49&&u[2]===0x46)return 'image/gif';
      if(u[0]===0x52&&u[1]===0x49&&u[2]===0x46&&u[3]===0x46&&u[8]===0x57&&u[9]===0x45)return 'image/webp';
      return '';
    });
  }
  function extOf(t){return /png/.test(t)?'png':/webp/.test(t)?'webp':/gif/.test(t)?'gif':'jpg'}
  function fmtCode(h){h=h.slice(0,8).toUpperCase();return h.slice(0,4)+'-'+h.slice(4)}
  function pad(n){return String(n).padStart(2,'0')}
  function stamp(){var d=new Date();return d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'-'+pad(d.getHours())+pad(d.getMinutes())}
  function newId(){return 'i'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}

  /* unanswered items / items still awaiting re-inspection, so the sender notices before sending */
  function gaps(d){
    var items=(d&&d.items)||[],blank=0,pend=0;
    items.forEach(function(it){
      if(!it.res)blank++;
      else if((it.res==='fix'||it.res==='bad')&&it.rres!=='ok')pend++;
    });
    return {blank:blank,pend:pend};
  }

  /* ---------- build + verify a package ---------- */
  var ZIP_README='แพ็กเกจส่งงาน (qc-send v1)\nmanifest.json = รายการไฟล์พร้อมรหัสตรวจ SHA-256 และรหัสยืนยัน\ndocs.json = ข้อมูลเอกสาร\nphotos/ = รูปถ่ายต้นฉบับ\nนำเข้าที่แอปตรวจงานก่อสร้าง > คลังเอกสาร > นำเข้า ระบบจะตรวจความครบถ้วนก่อนนำเข้าทุกครั้ง ห้ามแก้ไขไฟล์ในนี้\n';
  function fail(msg,list){var e=/** @type {any} */(new Error(msg));e.list=list||[];e.user=true;return e}

  async function build(idList){
    await window.__qcForm.drain();
    var sender={name:(ls(NAME_K)||'').trim(),code:(ls(CODE_K)||'').trim()},docs=[],photoSet={},photoOrder=[],i,j;
    /* 'f:<id>' = a document from the form engine (pwa-forms.js); photos travel inside it as data URLs */
    var fids=idList.filter(function(x){return x.indexOf('f:')===0}).map(function(x){return x.slice(2)});
    idList=idList.filter(function(x){return x.indexOf('f:')!==0});
    var fdocs=[];
    if(fids.length){
      if(!window.__qcForms)throw fail('เครื่องนี้ยังไม่มีระบบรายงานแบบอื่น');
      fdocs=await window.__qcForms.getDocs(fids);
      if(fdocs.some(function(d){return !d}))throw fail('ไม่พบรายงานแบบอื่นที่เลือก (อาจถูกลบไปแล้ว)');
    }
    for(i=0;i<idList.length;i++){
      var d=window.__qcGetDoc(idList[i]);
      if(!d)throw fail('ไม่พบเอกสารที่เลือก (อาจถูกลบไปแล้ว)');
      var ph=photosOf(d),inline=[];
      (d.items||[]).forEach(function(it){ids(it.before).concat(ids(it.after)).forEach(function(x){if(x.indexOf('data:')===0)inline.push(x)})});
      if(inline.length)throw fail('เอกสาร “'+titleOf(d)+'” มีรูปที่ยังไม่ถูกเก็บในเครื่อง ส่งไม่ได้');
      d=Object.assign({},d);delete d.bin;delete d.cf;   /* the receiver gets the document, not its deleted items */
      docs.push({id:idList[i],data:d,title:titleOf(d),photos:ph});
      ph.forEach(function(x){if(!photoSet[x]){photoSet[x]=1;photoOrder.push(x)}});
    }
    var entries=[],files=[],missing=[],bad=[];
    for(j=0;j<photoOrder.length;j++){
      var pid=photoOrder[j],b=null;
      try{b=await window.__qcBlob(pid)}catch(e){}
      if(!b){missing.push(pid);continue}
      var t=await sniff(b);if(!t){bad.push(pid);continue}
      var name='photos/'+pid+'.'+extOf(t),blob=new Blob([b],{type:t});
      files.push({name:name,size:blob.size,sha256:await sha256Blob(blob)});entries.push({name:name,blob:blob});
    }
    if(missing.length||bad.length){
      var lst=[];docs.forEach(function(x){var m=x.photos.filter(function(p){return missing.indexOf(p)>=0||bad.indexOf(p)>=0}).length;if(m)lst.push('“'+x.title+'” มีรูปหาย/เสีย '+m+' รูป')});
      throw fail('พบรูปที่หายหรือเสียในเครื่อง จึงยังไม่สร้างไฟล์ส่ง (กันส่งงานไม่ครบ)',lst);
    }
    var docsOut=docs.map(function(x){return Object.assign({id:x.id},x.data)}),docsTxt=JSON.stringify(docsOut),docsBlob=new Blob([docsTxt],{type:'application/json'});
    files.unshift({name:'docs.json',size:docsBlob.size,sha256:await sha256Blob(docsBlob)});
    var mforms=[];
    if(fdocs.length){
      var fBlob=new Blob([JSON.stringify(fdocs)],{type:'application/json'});
      files.push({name:'forms.json',size:fBlob.size,sha256:await sha256Blob(fBlob)});entries.push({name:'forms.json',blob:fBlob});
      for(i=0;i<fdocs.length;i++)mforms.push({id:fdocs[i].id,title:window.__qcForms.titleOf(fdocs[i]),updatedAt:S(fdocs[i].updatedAt),hash:await sha256Text(JSON.stringify(fdocs[i]))});
    }
    var mdocs=[];
    for(i=0;i<docs.length;i++)mdocs.push({id:docs[i].id,docno:S((docs[i].data.meta||{}).docno),title:docs[i].title,rev:+docs[i].data.rev||0,updatedAt:S(docs[i].data.updatedAt),hash:await hashDoc(docs[i].data),photos:docs[i].photos.length});
    var mf={format:'qc-send',version:1,createdAt:new Date().toISOString(),sender:sender,docs:mdocs,files:files};
    if(mforms.length)mf.forms=mforms;
    mf.code=fmtCode(await codeOf(mf));
    entries.unshift({name:'docs.json',blob:docsBlob});
    entries.unshift({name:'manifest.json',blob:new Blob([JSON.stringify(mf)],{type:'application/json'})});
    entries.push({name:'README.txt',blob:new Blob([ZIP_README],{type:'text/plain'})});
    var zip=await QC.makeZip(entries);
    /* verify what we just built exactly as the receiver will */
    var an=await analyze(zip);
    if(!an.ok)throw fail('ตรวจไฟล์ที่สร้างแล้วไม่ผ่าน จึงไม่ปล่อยให้ส่ง ลองใหม่อีกครั้ง',an.errors);
    return {blob:zip,manifest:mf,docs:docs,forms:fdocs,size:zip.size,photos:photoOrder.length};
  }
  function codeOf(mf){var a=[mf.docs.map(function(d){return [d.id,d.hash]}),mf.files.map(function(f){return [f.name,f.sha256]})];if(mf.forms)a.push(mf.forms.map(function(d){return [d.id,d.hash]}));return sha256Text(JSON.stringify(a))}

  /* ---------- analyze (receiver side; also used to self-check the sender's file) ---------- */
  async function analyze(blob){
    var errs=[],out={ok:false,errors:errs};
    var z;
    try{z=await QC.readZip(blob)}catch(e){errs.push('อ่านไฟล์ ZIP ไม่ได้ หรือไฟล์ไม่ครบ (อาจถูกตัดตอนส่ง)');return out}
    async function rd(name){try{return await z.read(name)}catch(e){errs.push('ไฟล์ “'+name+'” เสียหาย ('+(/crc|size|trunc/.test(e.message)?'ข้อมูลไม่ตรงกับตอนส่ง':e.message)+')');return null}}
    var mfb=await rd('manifest.json');if(!mfb){if(!errs.length)errs.push('ไม่มี manifest.json');return out}
    var mf;try{mf=JSON.parse(await mfb.text())}catch(e){errs.push('manifest.json อ่านไม่ได้');return out}
    if(mf.format!=='qc-send'||mf.version!==1||!Array.isArray(mf.docs)||!Array.isArray(mf.files)){errs.push('ไม่ใช่ไฟล์ส่งงานของแอปนี้ หรือเป็นเวอร์ชันที่ไม่รองรับ');return out}
    var listed={},k;
    for(k=0;k<mf.files.length;k++){
      var f=mf.files[k];listed[f.name]=f;
      var fb=await rd(f.name);if(!fb){if(z.names.indexOf(f.name)<0)errs.push('ไฟล์หาย: '+f.name);continue}
      if(fb.size!==f.size)errs.push('ขนาดไม่ตรง: '+f.name);
      else if(await sha256Blob(fb)!==f.sha256)errs.push('เนื้อหาไม่ตรงกับตอนส่ง: '+f.name);
    }
    z.names.forEach(function(n){if(n!=='manifest.json'&&n!=='README.txt'&&!listed[n])errs.push('มีไฟล์ที่ไม่อยู่ในรายการ: '+n)});
    var docs=null,dj=await rd('docs.json');
    if(dj){try{docs=JSON.parse(await dj.text())}catch(e){errs.push('docs.json อ่านไม่ได้')}}
    var photos={};
    if(docs){
      if(!Array.isArray(docs)||docs.length!==mf.docs.length)errs.push('จำนวนเอกสารไม่ตรงกับรายการ');
      else for(k=0;k<docs.length;k++){
        var md=mf.docs[k],d=docs[k];
        if(!d||d.id!==md.id){errs.push('ลำดับ/รหัสเอกสารไม่ตรงรายการ (ฉบับที่ '+(k+1)+')');continue}
        if(await hashDoc(d)!==md.hash)errs.push('ข้อมูลเอกสาร “'+(md.title||md.id)+'” ถูกแก้หรือเสียหาย');
        photosOf(d).forEach(function(pid){
          var hit=Object.keys(listed).filter(function(n){return n.indexOf('photos/'+pid+'.')===0})[0];
          if(!hit)errs.push('เอกสาร “'+(md.title||md.id)+'” อ้างรูปที่ไม่มีในไฟล์ ('+pid.slice(0,8)+'…)');else photos[pid]=hit;
        });
      }
    }
    var pids=Object.keys(photos),pblobs={};
    for(k=0;k<pids.length;k++){
      var pb=await rd(photos[pids[k]]);if(!pb)continue;
      var ty=await sniff(pb);if(!ty){errs.push('ไฟล์รูปไม่ใช่รูปภาพ: '+photos[pids[k]]);continue}
      pblobs[pids[k]]={blob:new Blob([pb],{type:ty}),sha:listed[photos[pids[k]]].sha256};
    }
    var forms=[];
    if(mf.forms){
      if(!Array.isArray(mf.forms)||!listed['forms.json'])errs.push('รายการรายงานแบบอื่นไม่ครบ');
      else{
        var fj=await rd('forms.json');
        if(fj){try{forms=JSON.parse(await fj.text())}catch(e){errs.push('forms.json อ่านไม่ได้')}}
        if(!Array.isArray(forms)||forms.length!==mf.forms.length)errs.push('จำนวนรายงานแบบอื่นไม่ตรงกับรายการ');
        else for(k=0;k<forms.length;k++){
          if(!forms[k]||forms[k].id!==mf.forms[k].id){errs.push('ลำดับ/รหัสรายงานแบบอื่นไม่ตรงรายการ (ฉบับที่ '+(k+1)+')');continue}
          if(await sha256Text(JSON.stringify(forms[k]))!==mf.forms[k].hash)errs.push('ข้อมูลรายงาน “'+(mf.forms[k].title||mf.forms[k].id)+'” ถูกแก้หรือเสียหาย');
        }
      }
    }
    if(mf.code!==fmtCode(await codeOf(mf)))errs.push('รหัสยืนยันไม่ตรง (รายการไฟล์ถูกแก้ไข)');
    out.ok=!errs.length;out.manifest=mf;out.docs=docs;out.photos=pblobs;out.forms=forms;return out;
  }

  /* ---------- receive ---------- */
  async function planReceive(an){
    var local=window.__qcDocs(),mf=an.manifest,plan=[],k,warn=[];
    var errs=[];
    var pids=Object.keys(an.photos),newBlobs=[];
    for(k=0;k<pids.length;k++){
      var ex=await window.__qcBlob(pids[k]);
      if(ex){if(await sha256Blob(ex)!==an.photos[pids[k]].sha)errs.push('รหัสรูปชนกับรูปอื่นในเครื่อง ('+pids[k].slice(0,8)+'…) ไม่นำเข้าเพื่อกันรูปถูกเขียนทับ')}
      else newBlobs.push({id:pids[k],blob:an.photos[pids[k]].blob});
    }
    if(errs.length)return {errors:errs};
    var now=new Date().toISOString(),from=(mf.sender&&mf.sender.name)||'',cd=mf.code;
    for(k=0;k<an.docs.length;k++){
      var d=an.docs[k],md=mf.docs[k],pkgHash=md.hash,item={id:d.id,title:md.title||titleOf(d),docno:S((d.meta||{}).docno),kind:'',data:null};
      var already=null;
      for(var x=0;x<local.length;x++){var rxx=local[x].data.rx;if(rxx&&rxx.src&&rxx.src.id===d.id&&rxx.src.hash===pkgHash){already=local[x];break}}
      var loc=local.filter(function(y){return y.id===d.id})[0];
      var lh=loc?await hashDoc(loc.data):'';
      if(already||(loc&&lh===pkgHash)){item.kind='same'}
      else{
        var data=clone(d);data.folder='';data.deletedAt='';data.sub=null;data.by='import';
        data.createdAt=d.createdAt||now;data.updatedAt=now;data.rev=1;
        if(!loc){item.kind='new'}
        else if(loc.data.rx&&loc.data.rx.hash===lh){item.kind='update';data.rev=(+loc.data.rev||0)+1;data.folder=loc.data.folder||'';data.createdAt=loc.data.createdAt||data.createdAt}
        else{
          item.kind='conflict';data.id=undefined;
          var m=/** @type {any} */(data.meta=data.meta||{});
          if(m.docno)m.docno=m.docno+' (รับเข้า)';else if(m.work)m.work=m.work+' (รับเข้า)';else m.project=(m.project||'')+' (รับเข้า)';
          item.newId=newId();
        }
        delete data.id;
        data.rx={hash:await hashDoc(data),src:{id:d.id,hash:pkgHash},at:now,code:cd,from:from};
        item.data=data;item.targetId=item.kind==='conflict'?item.newId:d.id;
        item.docno=S((data.meta||{}).docno);
        if(item.docno.trim()){
          var dup=local.filter(function(y){return y.id!==item.targetId&&S((y.data.meta||{}).docno).trim().toLowerCase()===item.docno.trim().toLowerCase()})[0];
          if(dup)warn.push('เลขที่ “'+item.docno+'” ซ้ำกับอีกฉบับในเครื่อง (“'+titleOf(dup.data)+'”) ตรวจสอบเลขที่หลังนำเข้า');
        }
      }
      plan.push(item);
    }
    if((an.forms||[]).length){
      if(!window.__qcForms)return {errors:['เครื่องนี้ยังไม่มีระบบรายงานแบบอื่น จึงรับไฟล์นี้ไม่ได้ ให้อัปเดตแอปก่อน']};
      var lf=await window.__qcForms.listDocs(),lm={};lf.forEach(function(y){lm[y.id]=y});
      for(k=0;k<an.forms.length;k++){
        var fd=an.forms[k],mfd=mf.forms[k],fl=lm[fd.id],fit={form:true,id:fd.id,title:mfd.title||fd.id,kind:'',data:null};
        if(fl&&await sha256Text(JSON.stringify(fl))===mfd.hash)fit.kind='same';
        else if(!fl){fit.kind='new';fit.data=clone(fd)}
        else if(S(fl.updatedAt)<=S(fd.updatedAt)){fit.kind='update';fit.data=clone(fd)}
        else{fit.kind='conflict';fit.data=clone(fd);fit.data.id='f'+Math.random().toString(36).slice(2,10);fit.data.updatedAt=now}
        if(fit.data)fit.hash=await sha256Text(JSON.stringify(fit.data));
        plan.push(fit);
      }
    }
    return {errors:[],items:plan,blobs:newBlobs,warn:warn,from:from,code:cd,createdAt:mf.createdAt};
  }
  /* one file to import, checked before anything is written (J21-11): {ok, errors, kind: 'send' | 'backup', from, code, photos, n:
     {new, update, same, conflict}, warn, run(step)}. run() writes, reads back what it wrote and answers {added, replaced, photos, note} */
  function count(items){var n={new:0,update:0,same:0,conflict:0};items.forEach(function(x){n[x.kind]++});return n}
  function bad(errors){return {ok:false,errors:errors}}
  async function read(file){
    var z;
    try{z=await QC.readZip(file)}catch(e){return bad(['อ่านไฟล์ ZIP ไม่ได้ หรือไฟล์ไม่ครบ (อาจถูกตัดตอนส่ง)'])}
    return z.names.indexOf('manifest.json')>=0?readSend(file):readBackup(z);
  }
  async function readSend(file){
    var an;try{an=await analyze(file)}catch(e){return bad(['ตรวจไฟล์ไม่สำเร็จ: '+e.message])}
    if(!an.ok)return bad(an.errors);
    var pl;try{pl=await planReceive(an)}catch(e){return bad(['วางแผนนำเข้าไม่สำเร็จ: '+e.message])}
    if(pl.errors.length)return bad(pl.errors);
    var todo=pl.items.filter(function(x){return x.kind!=='same'}),mf=an.manifest,n=count(pl.items);
    return {ok:true,errors:[],kind:'send',from:pl.from,code:pl.code,photos:pl.blobs.length,n:n,items:pl.items,warn:pl.warn,
      /* receipt back to the sender, checked in the sender's app (not by reading digits aloud) */
      receipt:function(who){return receiptOf(mf.code,mf.files.map(function(f){return [f.name,f.sha256]}),who).then(function(rc){return {code:rc,text:receiptText(mf.code,rc,who,pl.items.length)}})},
      run:async function(){
        var tIns=todo.filter(function(x){return !x.form}),tFrm=todo.filter(function(x){return x.form}),lost=[],i;
        if(tIns.length||pl.blobs.length)await window.__qcCommit({docs:tIns.map(function(x){return {id:x.targetId,data:x.data}}),blobs:pl.blobs});
        if(tFrm.length)await window.__qcForms.putDocs(tFrm.map(function(x){return x.data}));
        /* read back everything we claim to have written */
        for(i=0;i<tIns.length;i++){var g=window.__qcGetDoc(tIns[i].targetId);if(!g||await hashDoc(g)!==tIns[i].data.rx.hash)lost.push(tIns[i].title)}
        if(tFrm.length){var back=await window.__qcForms.getDocs(tFrm.map(function(x){return x.data.id}));for(i=0;i<tFrm.length;i++)if(!back[i]||await sha256Text(JSON.stringify(back[i]))!==tFrm[i].hash)lost.push(tFrm[i].title)}
        for(i=0;i<pl.blobs.length;i++){var rb=await window.__qcBlob(pl.blobs[i].id);if(!rb||rb.size!==pl.blobs[i].blob.size)lost.push('รูป '+pl.blobs[i].id.slice(0,8))}
        if(lost.length)throw new Error('ตรวจย้อนหลังไม่ผ่าน: '+lost.join(', '));
        var log=jget(RECV_K,[]);log.unshift({at:new Date().toISOString(),code:pl.code,from:pl.from,n:todo.length});lsSet(RECV_K,JSON.stringify(log.slice(0,50)));
        return {added:n.new+n.conflict,replaced:n.update,photos:pl.blobs.length,note:''};
      }};
  }

  /* backup ZIPs (data.json): every photo and file is CRC-checked before anything is written */
  async function readBackup(z){
    var data;
    try{var b=await z.read('data.json');if(!b)throw new Error('no data');data=JSON.parse(await b.text())}
    catch(e){return bad(['ไฟล์ไม่ใช่ไฟล์สำรองของแอปนี้ หรือเสียหาย'])}
    var gone=[],cache={},all=(data.photos||[]).concat(Array.isArray(data.files)?data.files:[]),i;   /* gap 3: PDF / other files too */
    for(i=0;i<all.length;i++){
      try{var pb=await z.read(all[i].file,all[i].mime);if(!pb)gone.push(all[i].file);else cache[all[i].id]=pb}catch(e){gone.push(all[i].file)}
    }
    if(gone.length)return bad(['ไฟล์รูปเสียหายหรือหายในไฟล์สำรอง '+gone.length+' รูป เช่น '+gone[0]]);
    /* the trash counts too: what importData() would keep */
    var have={},lacks=0;(data.inspections||[]).forEach(function(r){var d=window.__qcGetDoc(r.id);if(d)have[r.id]=S(d.updatedAt)});
    for(i=0;i<all.length;i++)if(!await window.__qcBlob(all[i].id))lacks++;
    var forms=(data.formDocs||[]).length+(data.customForms||[]).length,lib=Object.keys(data.matlib||{}).length;
    /* the same rule as importData(): a report changed later on this device is kept */
    var items=(data.inspections||[]).map(function(r){return {id:r.id,title:r.docno||r.work||'',kind:!(r.id in have)?'new':have[r.id]<S(r.updatedAt)?'update':'same'}});
    return {ok:true,errors:[],kind:'backup',from:'',code:'',photos:lacks,n:count(items),items:items,warn:[],more:forms||lib,at:data.exportedAt||'',
      run:async function(step){
        var n=await window.__qc.importData(data,function(p){return Promise.resolve(cache[p.id]||null)},step),note=[],ml=0,fr=null;
        try{QC.restoreZones(data)}catch(e){}
        try{ml=QC.restoreMatlib?QC.restoreMatlib(data):0}catch(e){}
        try{fr=await QC.restoreForms(z,data)}catch(e){note.push('รายงานแบบอื่นในไฟล์สำรองนำเข้าไม่ได้ ('+e.message+')')}
        var listed={},seen={},miss=0;(data.photos||[]).forEach(function(p){listed[p.id]=1});
        (data.items||[]).forEach(function(it){(it.before||[]).concat(it.after||[]).forEach(function(x){if(x&&!listed[x]&&!seen[x]){seen[x]=1;miss++}})});
        if(fr&&(fr.docs||fr.forms))note.push('รายงานแบบอื่น '+fr.docs+' ฉบับ แบบฟอร์ม '+fr.forms+' แบบ');
        if(n.files)note.push('ไฟล์แนบใหม่ '+n.files);
        if(ml)note.push('คลังเอกสารวัสดุ '+ml+' รายการ');
        if(n.badPhotos)note.push('รูปที่ไฟล์เสีย '+n.badPhotos+' รูป');
        if(n.badFiles)note.push('ไฟล์ PDF เสีย '+n.badFiles);
        if(miss)note.push('ระวัง: ไฟล์สำรองนี้ไม่มีรูปอยู่แล้ว '+miss+' รูป (ขาดมาตั้งแต่ตอนสำรอง)');
        var c=count(items);return {added:c.new,replaced:c.update,photos:n.photos,note:note.join(' · ')};
      }};
  }

  function sentMap(){return jget(SENT_K,{})}
  function markSent(pkg,how){
    var m=sentMap(),at=new Date().toISOString();
    pkg.manifest.docs.forEach(function(d){m[d.id]={hash:d.hash,at:at,code:pkg.manifest.code,how:how}});
    lsSet(SENT_K,JSON.stringify(m));
    /* keep what is needed to check the receiver's receipt later (file hashes, not content) */
    var pk=jget(PKGS_K,{});pk[pkg.manifest.code]={at:at,files:pkg.manifest.files.map(function(f){return [f.name,f.sha256]}),n:pkg.manifest.docs.length+(pkg.manifest.forms||[]).length,ids:pkg.manifest.docs.map(function(d){return d.id})};
    var keys=Object.keys(pk).sort(function(a,b){return S(pk[b].at)<S(pk[a].at)?-1:1});keys.slice(100).forEach(function(k){delete pk[k]});
    lsSet(PKGS_K,JSON.stringify(pk));
  }
  /* ---------- receipt (2.1): proves inside the app that the receiver imported this exact file ----------
     receipt = hash of the package's file hashes + the receiver's name; someone who only heard the 8-digit
     code cannot produce it, and the sender checks it against what was sent */
  function receiptOf(code,files,name){return sha256Text(JSON.stringify(['qc-recv',code,files,S(name).trim()])).then(fmtCode)}
  function receiptText(code,rc,name,n){return 'ใบตอบรับไฟล์ส่งงาน '+code+'\nผู้รับ: '+S(name).trim()+'\nได้รับครบ '+n+' ฉบับ\nรหัสตอบรับ '+rc}
  async function verifyReceipt(text){
    var t=S(text),mc=/ไฟล์ส่งงาน\s+([0-9A-F]{4}-[0-9A-F]{4})/i.exec(t),mr=/รหัสตอบรับ\s+([0-9A-F]{4}-[0-9A-F]{4})/i.exec(t),mn=/ผู้รับ:\s*([^\n]+)/.exec(t);
    if(!mc||!mr||!mn)return {ok:false,msg:'อ่านใบตอบรับไม่ได้ ให้วางข้อความที่ผู้รับส่งกลับมาทั้งหมด'};
    var code=mc[1].toUpperCase(),pk=jget(PKGS_K,{})[code];
    if(!pk)return {ok:false,msg:'ไม่พบไฟล์ส่งงานรหัส '+code+' ที่ส่งจากเครื่องนี้'};
    var want=await receiptOf(code,pk.files,mn[1]);
    if(want!==mr[1].toUpperCase())return {ok:false,msg:'รหัสตอบรับไม่ตรง ผู้รับอาจได้ไฟล์ไม่ครบ หรือได้ไฟล์ฉบับอื่น ให้ส่งไฟล์ใหม่'};
    var at=new Date().toISOString(),all=jget(PKGS_K,{});all[code].ack={by:mn[1].trim(),at:at};lsSet(PKGS_K,JSON.stringify(all));
    var m=sentMap();Object.keys(m).forEach(function(id){if(m[id].code===code)m[id].ack={by:mn[1].trim(),at:at}});lsSet(SENT_K,JSON.stringify(m));
    return {ok:true,code:code,by:mn[1].trim(),n:pk.n,msg:'ยืนยันแล้ว: '+mn[1].trim()+' ได้รับไฟล์ '+code+' ครบ '+pk.n+' ฉบับ'};
  }
  /* the file to hand over: {file, name, type} */
  function fileOf(pkg,ext){var m=pkg.manifest,n=m.docs.length+(m.forms||[]).length,name=('ส่งงาน_'+(n===1?((m.docs[0]&&m.docs[0].docno)||'1ฉบับ'):n+'ฉบับ')+'_'+stamp()).replace(/[\\\/:*?"<>|\s]+/g,'_')+'.'+ext;
    return new File([pkg.blob],name,{type:ext==='zip'?'application/zip':'application/octet-stream'})}
  window.__qcSend={sha256:sha256,sha256js:sha256js,hashDoc:hashDoc,build:build,analyze:analyze,read:read,receiptOf:receiptOf,receiptText:receiptText,verifyReceipt:verifyReceipt,
    markSent:markSent,sent:sentMap,gaps:gaps,fileOf:fileOf,titleOf:titleOf};
})();
