/* pwa-util.js — helpers shared by every pwa-*.js module (load first). Window global: QCU. */
(function(){
  'use strict';
  function $(s,r){return (r||document).querySelector(s)}
  function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
  function ls(k){try{return localStorage.getItem(k)}catch(e){return null}}
  function lsSet(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}}
  function lsDel(k){try{localStorage.removeItem(k)}catch(e){}}
  function jget(k,def){try{return JSON.parse(ls(k)||'')||def}catch(e){return def}}
  function clone(o){return o==null?o:JSON.parse(JSON.stringify(o))}
  function uid(p){return (p||'')+Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
  function S(x){return typeof x==='string'?x:(x==null?'':String(x))}
  /* el(tag, attrs, ...children): class, style (css text), text, on<event> (listener), true -> empty attribute;
     null/false attrs and children are skipped; children may be nodes, strings or arrays of them */
  function el(tag,attrs){
    var e=document.createElement(tag),a=attrs||{},k,v,i;
    for(k in a){
      v=a[k];if(v==null||v===false)continue;
      if(k==='class')e.className=v;else if(k==='style')e.style.cssText=v;else if(k==='text')e.textContent=v;
      else if(k.slice(0,2)==='on'&&typeof v==='function')e.addEventListener(k.slice(2),v);
      else e.setAttribute(k,v===true?'':v);
    }
    function add(c){if(c==null||c===false)return;if(Array.isArray(c)){c.forEach(add);return}e.appendChild(c.nodeType?c:document.createTextNode(String(c)))}
    for(i=2;i<arguments.length;i++)add(arguments[i]);
    return e;
  }
  /* ---------- SHA-256 (WebCrypto when present, pure JS otherwise: results are identical) ---------- */
  var K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  function ror(x,n){return (x>>>n)|(x<<(32-n))}
  function sha256js(data){
    var h=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    var l=data.length,padLen=(l+9+63)&~63,buf=new Uint8Array(padLen);buf.set(data);buf[l]=0x80;
    var dv=new DataView(buf.buffer);dv.setUint32(padLen-8,Math.floor(l*8/4294967296));dv.setUint32(padLen-4,(l*8)>>>0);
    var w=new Uint32Array(64),i,off;
    for(off=0;off<padLen;off+=64){
      for(i=0;i<16;i++)w[i]=dv.getUint32(off+i*4);
      for(i=16;i<64;i++){var s0=ror(w[i-15],7)^ror(w[i-15],18)^(w[i-15]>>>3),s1=ror(w[i-2],17)^ror(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)|0}
      var a=h[0],b=h[1],c=h[2],d=h[3],e=h[4],f=h[5],g=h[6],hh=h[7];
      for(i=0;i<64;i++){
        var S1=ror(e,6)^ror(e,11)^ror(e,25),ch=(e&f)^(~e&g),t1=(hh+S1+ch+K[i]+w[i])|0,S0=ror(a,2)^ror(a,13)^ror(a,22),mj=(a&b)^(a&c)^(b&c),t2=(S0+mj)|0;
        hh=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;
      }
      h[0]=(h[0]+a)|0;h[1]=(h[1]+b)|0;h[2]=(h[2]+c)|0;h[3]=(h[3]+d)|0;h[4]=(h[4]+e)|0;h[5]=(h[5]+f)|0;h[6]=(h[6]+g)|0;h[7]=(h[7]+hh)|0;
    }
    return Array.prototype.map.call(h,function(x){return ('00000000'+(x>>>0).toString(16)).slice(-8)}).join('');
  }
  function hex(ab){return Array.prototype.map.call(new Uint8Array(ab),function(b){return ('0'+b.toString(16)).slice(-2)}).join('')}
  function sha256(u8){
    if(window.__qcForceJsSha||!(window.crypto&&crypto.subtle&&crypto.subtle.digest))return Promise.resolve(sha256js(u8));
    return crypto.subtle.digest('SHA-256',u8).then(hex,function(){return sha256js(u8)});
  }
  function sha256Blob(b){return b.arrayBuffer().then(function(ab){return sha256(new Uint8Array(ab))})}
  function sha256Text(t){return sha256(new TextEncoder().encode(t))}

  /* ---------- one way to confirm a risky action, used everywhere (no native browser dialogs) ----------
     arm(btn,{armed,onConfirm,timeoutMs,need}): first press turns the button red (.armed) and changes its text,
       a second press within the time runs onConfirm; need() false -> runs at once (nothing risky to confirm).
     ask({title,text,ok,cancel,danger}): small in-app sheet, resolves true/false; the OK button is red when danger. */
  function armReset(btn){clearTimeout(btn._armT);btn.classList.remove('armed');if(btn._armLabel!=null){setText(btn,btn._armLabel);btn._armLabel=null}}
  function setText(btn,t){var n=btn.lastChild;if(n&&n.nodeType===3&&btn.childNodes.length>1)n.textContent=t;else btn.textContent=t}   /* keep a leading icon */
  function arm(btn,o){
    o=o||{};
    btn.addEventListener('click',function(e){
      if(o.need&&!o.need()){armReset(btn);o.onConfirm(e);return}
      if(btn.classList.contains('armed')){armReset(btn);o.onConfirm(e);return}
      btn._armLabel=btn.lastChild&&btn.lastChild.nodeType===3?btn.lastChild.textContent:btn.textContent;
      btn.classList.add('armed');setText(btn,o.armed||'กดอีกครั้งเพื่อยืนยัน');
      if(o.onArm)o.onArm();
      btn._armT=setTimeout(function(){armReset(btn);if(o.onDisarm)o.onDisarm()},o.timeoutMs||3500);
    });
    return {reset:function(){armReset(btn)},armed:function(){return btn.classList.contains('armed')}};
  }
  var askCss=false;
  function ask(o){
    o=o||{};
    if(!askCss){askCss=true;document.head.appendChild(el('style',null,
      '.qc-ask{position:fixed;inset:0;z-index:90;background:rgba(15,20,25,.5);display:flex;align-items:flex-end;justify-content:center}'+
      '.qc-ask-b{background:var(--card,#fff);color:var(--ink,#111);width:100%;max-width:520px;border-radius:6px 14px 0 0;padding:18px 16px calc(16px + env(safe-area-inset-bottom));box-shadow:0 -4px 24px rgba(0,0,0,.2)}'+
      '@media (min-width:700px){.qc-ask{align-items:center}.qc-ask-b{border-radius:6px}}'+
      '.qc-ask h2{margin:0 0 6px;font-size:1.05rem}.qc-ask p{margin:0 0 14px;line-height:1.5}'+
      '.qc-ask-a{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}.qc-ask-a button{min-height:48px;min-width:96px}'+
      '.qc-ask .btn.danger{background:var(--bad,#b42318);border-color:var(--bad,#b42318);color:#fff}'));}
    return new Promise(function(resolve){
      var prev=/** @type {HTMLElement} */(document.activeElement);
      var okB=el('button',{type:'button',class:'btn '+(o.danger===false?'primary':'danger'),id:'qc-ask-ok'},o.ok||'ยืนยัน');
      var noB=el('button',{type:'button',class:'btn',id:'qc-ask-no'},o.cancel||'ยกเลิก');
      var box=el('div',{class:'qc-ask-b',role:'alertdialog','aria-modal':'true','aria-labelledby':'qc-ask-t','aria-describedby':'qc-ask-p'},
        el('h2',{id:'qc-ask-t'},o.title||'ยืนยัน'),o.text?el('p',{id:'qc-ask-p'},o.text):null,el('div',{class:'qc-ask-a'},noB,okB));
      var back=el('div',{class:'qc-ask qc-sheet-confirm'},box);
      function done(v){document.removeEventListener('keydown',key,true);back.remove();try{prev&&prev.focus&&prev.focus()}catch(e){}resolve(v)}
      function key(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();done(false)}}
      okB.addEventListener('click',function(){done(true)});noB.addEventListener('click',function(){done(false)});
      back.addEventListener('click',function(e){if(e.target===back)done(false)});
      document.addEventListener('keydown',key,true);
      document.body.appendChild(back);noB.focus();
    });
  }

  /* dates and ids used by several modules (P2-5: one copy only) */
  function pad2(n){return String(n).padStart(2,'0')}
  /* the date in Thailand (UTC+7), whatever zone the phone's clock is set to, YYYY-MM-DD */
  function today(){try{return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'})}catch(e){var d=new Date();return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate())}}
  function thDate(iso){if(!iso)return '';var p=String(iso).split('-');if(p.length!==3)return iso;return (+p[2])+'/'+(+p[1])+'/'+(+p[0]+543)}
  function randHex(n){return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(n)),function(b){return ('0'+b.toString(16)).slice(-2)}).join('')}

  /* names used in the confirm-pattern guideline: QC.armConfirm(btn,onConfirm,{armedLabel,timeoutMs}) and
     QC.confirmSheet(message,{okLabel,cancelLabel,title}) -> Promise<boolean>; same code as arm()/ask() above */
  window.QC=window.QC||{};
  QC.armConfirm=function(btn,onConfirm,o){o=o||{};return arm(btn,{armed:o.armedLabel,timeoutMs:o.timeoutMs,need:o.need,onConfirm:onConfirm})};
  /* undo right after a delete: one toast at a time; undo runs only once; the deleted thing is never gone
     because of the toast (the bin keeps it), the toast is only the quick way back */
  var toastEl=null,toastT=null,toastCss=false;
  QC.showUndoToast=function(message,onUndo,timeoutMs){
    if(!toastCss){toastCss=true;document.head.appendChild(el('style',null,
      '.qc-toast{position:fixed;left:50%;bottom:calc(88px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:95;display:flex;align-items:center;gap:12px;max-width:calc(100vw - 24px);padding:8px 8px 8px 16px;border-radius:6px;background:#1f2328;color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.25);font-size:.95rem}'+
      '.qc-toast button{min-height:44px;min-width:88px;border:0;border-radius:6px;background:transparent;color:#8cc8ff;font:inherit;font-weight:700;cursor:pointer}.qc-toast button:focus-visible{outline:2px solid #8cc8ff}'));}
    if(toastEl){toastEl.remove();clearTimeout(toastT)}
    var used=false,b=el('button',{type:'button',class:'qc-toast-undo'},'ย้อนกลับ');
    var t=el('div',{class:'qc-toast',role:'status','aria-live':'polite'},el('span',null,message),b);
    function gone(){if(toastEl===t)toastEl=null;t.remove()}
    b.addEventListener('click',function(){if(used)return;used=true;clearTimeout(toastT);gone();onUndo()});
    document.body.appendChild(t);toastEl=t;
    toastT=setTimeout(gone,timeoutMs||6000);
    return {close:gone};
  };
  QC.confirmSheet=function(message,o){o=o||{};return ask({title:o.title||'ยืนยัน',text:message,ok:o.okLabel,cancel:o.cancelLabel,danger:o.danger})};

  /* errors nobody caught: kept (last 30) so a problem can be reported, and the person is told something went wrong
     instead of a button that silently does nothing (stability) */
  var lastNote=0;
  function logErr(msg,src){
    try{var a=JSON.parse(localStorage.getItem('qa-errlog')||'[]');a.push({t:new Date().toISOString(),m:String(msg||'').slice(0,300),s:String(src||'').slice(0,200),v:(/** @type {HTMLMetaElement} */(document.querySelector('meta[name=qc-ver]'))||{content:''}).content||''});localStorage.setItem('qa-errlog',JSON.stringify(a.slice(-30)))}catch(e){}
    if(Date.now()-lastNote<15000||!document.body)return;lastNote=Date.now();
    try{var n=document.createElement('div');n.setAttribute('role','status');n.className='qc-errnote';n.textContent='มีบางอย่างทำงานไม่สำเร็จ ลองอีกครั้ง · ถ้ายังเป็นอยู่ ส่ง “บันทึกปัญหา” ในหน้า ข้อมูลและสำรอง';
      document.body.appendChild(n);setTimeout(function(){n.remove()},6000)}catch(e){}
  }
  window.addEventListener('error',function(e){if(!e||!e.message||/ResizeObserver|Script error/.test(e.message))return;logErr(e.message,(e.filename||'')+':'+(e.lineno||''))});
  window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;var m=r&&(r.message||r.code)||String(r||'');if(!m||/AbortError|Failed to fetch|NetworkError|Load failed/i.test(m))return;logErr(m,'promise')});
  function errLog(){try{return JSON.parse(localStorage.getItem('qa-errlog')||'[]')}catch(e){return []}}
  /* item 32: a real .xlsx (one sheet, inline strings, numbers as numbers, bold header, frozen first row) with no library:
     a stored (uncompressed) zip of the five XML parts Excel needs. rows: array of arrays of string|number. */
  var CRC=null;
  function crc32(b){if(!CRC){CRC=new Int32Array(256);for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CRC[n]=c}}
    var x=-1;for(var i=0;i<b.length;i++)x=CRC[(x^b[i])&255]^(x>>>8);return (x^-1)>>>0}
  function zipStore(files){
    var enc=new TextEncoder(),parts=[],cd=[],off=0;
    files.forEach(function(f){
      var name=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc32(data);
      var h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);
      h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,name.length,true);
      parts.push(new Uint8Array(h.buffer),name,data);
      var c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);
      c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,name.length,true);c.setUint32(42,off,true);
      cd.push(new Uint8Array(c.buffer),name);off+=30+name.length+data.length;
    });
    var cdl=cd.reduce(function(a,x){return a+x.length},0),e=new DataView(new ArrayBuffer(22));
    e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cdl,true);e.setUint32(16,off,true);
    return new Blob(parts.concat(cd,[new Uint8Array(e.buffer)]),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  function xesc(v){return String(v).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]}).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')}
  function colName(i){var s='';i++;while(i>0){var m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s}
  function xlsx(rows,sheetName){
    var widths=[];rows.forEach(function(r){r.forEach(function(v,j){var l=String(v==null?'':v).length;widths[j]=Math.min(60,Math.max(widths[j]||8,l+2))})});
    var data=rows.map(function(r,i){return '<row r="'+(i+1)+'">'+r.map(function(v,j){var ref=colName(j)+(i+1),st=i===0?' s="1"':'';
      if(typeof v==='number'&&isFinite(v))return '<c r="'+ref+'"'+st+'><v>'+v+'</v></c>';
      if(v==null||v==='')return '';
      return '<c r="'+ref+'" t="inlineStr"'+st+'><is><t xml:space="preserve">'+xesc(v)+'</t></is></c>'}).join('')+'</row>'}).join('');
    var X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return zipStore([
      {name:'[Content_Types].xml',data:X+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'},
      {name:'_rels/.rels',data:X+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
      {name:'xl/workbook.xml',data:X+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="'+xesc(String(sheetName||'Sheet1').replace(/[\\\/?*\[\]:]/g,' ').slice(0,31))+'" sheetId="1" r:id="rId1"/></sheets></workbook>'},
      {name:'xl/_rels/workbook.xml.rels',data:X+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'},
      {name:'xl/styles.xml',data:X+'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Tahoma"/></font><font><b/><sz val="11"/><name val="Tahoma"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'},
      {name:'xl/worksheets/sheet1.xml',data:X+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+widths.map(function(w,j){return '<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>'}).join('')+'</cols><sheetData>'+data+'</sheetData></worksheet>'}
    ]);
  }
  /* item 22: a QR code as an <img> (SVG data URL), loading libs/qrcode.js (MIT, Kazuhiko Arase) on first use */
  var qrP=null;
  function qr(text){
    qrP=qrP||new Promise(function(res,rej){if(window.qrcode)return res(window.qrcode);var s=document.createElement('script');s.src='./libs/qrcode.js';s.onload=function(){res(window.qrcode)};s.onerror=function(){qrP=null;rej(new Error('โหลดตัวสร้าง QR ไม่ได้'))};document.head.appendChild(s)});
    return qrP.then(function(Q){var q=Q(0,'M');q.addData(text);q.make();var img=document.createElement('img');img.src=q.createDataURL(6,8);img.alt='QR code';img.className='qcu-qr';img.width=img.height=q.getModuleCount()*6+16;return img});
  }
  function code(c){return String(c||'').replace(/(.{4})(?=.)/g,'$1-')}
  function verifyUrl(c){return location.origin+location.pathname.replace(/[^/]*$/,'')+'verify.html?c='+c}
  /* a sheet-like box with a link: QR + copy + share (used for invites and signature links) */
  function linkBox(url,title){
    var box=document.createElement('div');box.className='qcu-link';
    var inp=document.createElement('input');inp.readOnly=true;inp.value=url;inp.setAttribute('aria-label','ลิงก์');inp.className='qcu-link-url';
    var cp=document.createElement('button');cp.type='button';cp.className='btn';cp.textContent='คัดลอกลิงก์';
    cp.addEventListener('click',function(){(navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(function(){cp.textContent='คัดลอกแล้ว'},function(){inp.select()})});
    box.append(inp,cp);
    if(navigator.share){var sh=document.createElement('button');sh.type='button';sh.className='btn';sh.textContent='แชร์ (LINE ฯลฯ)';sh.addEventListener('click',function(){navigator.share({title:title||'QC App',url:url}).catch(function(){})});box.appendChild(sh)}
    qr(url).then(function(img){box.insertBefore(img,box.firstChild)},function(){});
    return box;
  }
    /* the app's one icon set (24-unit grid, round caps). Icons I4–I12 (IT doc 13 Dec 2569); several follow Lucide (ISC licence) */
  var IP={
    home:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    list:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    plus:'<path d="M5 12h14M12 5v14"/>',bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',back:'<path d="m15 18-6-6 6-6"/>',chev:'<path d="m9 18 6-6-6-6"/>',
    search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',send:'<path d="M14.5 20.7a.5.5 0 0 0 .9 0l5.6-16.4a.5.5 0 0 0-.6-.6L4 9.3a.5.5 0 0 0 0 .9l6.8 2.7a2 2 0 0 1 1 1z"/><path d="m20.8 3.2-9.9 9.9"/>',camera:'<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    doc:'<path d="M15 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/><path d="M14 3v4a1 1 0 0 0 1 1h4"/>',cal:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',cloud:'<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.6 1.5A3.5 3.5 0 0 0 7 18z"/>',
    gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    people:'<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><circle cx="16.5" cy="9" r="2.3"/><path d="M16 14.6c2.6 0 4.5 1.6 4.5 4.4"/>',
    shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',plan:'<path d="M4 4v14a2 2 0 0 0 2 2h14"/><path d="M8 7h7M11 12h7M9 16h5"/>',
    pin:'<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',share:'<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/>',
    building:'<path d="M4 21V5l8-2v18M12 9h8v12M8 8v.01M8 12v.01M8 16v.01M16 13v.01M16 17v.01"/>',out:'<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    download:'<path d="M12 4v11M7 10l5 5 5-5M4 19h16"/>',    help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 .5c0 1.5-2.5 2-2.5 3.5M12 17v.01"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',check:'<path d="M20 6 9 17l-5-5"/>',x:'<path d="M18 6 6 18M6 6l12 12"/>',
    warn:'<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',flag:'<path d="M5 21V3"/><path d="M5 4h13v9H5"/>',drawing:'<path d="M14.1 5.6a2 2 0 0 0 1.8 0l3.1-1.6a1 1 0 0 1 1.5.9v11.8a1 1 0 0 1-.6.9l-4 2a2 2 0 0 1-1.8 0l-4.2-2.1a2 2 0 0 0-1.8 0L5 19.1a1 1 0 0 1-1.5-.9V6.4a1 1 0 0 1 .6-.9l4-2a2 2 0 0 1 1.8 0z"/><path d="M15 5.8v14M9 3.4v14"/>',
    trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',zip:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M10 6h1M10 9h1M10 12h1"/><rect x="9" y="14" width="3" height="4" rx="1"/>',
    chat:'<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    refresh:'<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 21v-5h-5"/>',
    key:'<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',card:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/>',hist:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    'zone':'<path d="M12 3 3 7.5l9 4.5 9-4.5z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',
    'megaphone':'<path d="m3 11 16-6v14L3 13z"/><path d="M11 15.5a3 3 0 1 1-5.6-1.8"/>',
    'clock':'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    'chev-down':'<path d="m6 9 6 6 6-6"/>',
    'chev-up':'<path d="m18 15-6-6-6 6"/>',
    'arrow-up':'<path d="m5 12 7-7 7 7M12 19V5"/>',
    'arrow-down':'<path d="M12 5v14m7-7-7 7-7-7"/>',
    'arrow-left':'<path d="m12 19-7-7 7-7M19 12H5"/>',
    'arrow-right':'<path d="M5 12h14m-7-7 7 7-7 7"/>',
    'undo':'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    'redo':'<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    'rotate':'<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    'pencil':'<path d="M17 3.5a2.1 2.1 0 0 1 3 3L7 19.5 3 21l1.5-4z"/><path d="m15 5.5 3 3"/>',
    'square':'<rect x="4" y="4" width="16" height="16" rx="2"/>',
    'square-check':'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    'diamond':'<path d="M3.4 10.6a2 2 0 0 0 0 2.8l7.2 7.2a2 2 0 0 0 2.8 0l7.2-7.2a2 2 0 0 0 0-2.8l-7.2-7.2a2 2 0 0 0-2.8 0z"/>',
    'circle':'<circle cx="12" cy="12" r="8"/>',
    'type':'<path d="M5 6V5h14v1M12 5v14M9 19h6"/>',
    'more':'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    'clipboard-check':'<rect x="8" y="2.5" width="8" height="4" rx="1"/><path d="M16 4.5h2a2 2 0 0 1 2 2V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    'hard-hat':'<path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path d="M14 6a6 6 0 0 1 6 6v3M4 15v-3a6 6 0 0 1 6-6"/><rect x="2" y="15" width="20" height="4" rx="1"/>',
    'calendar-days':'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>',
    'truck':'<path d="M14 17V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h2M15 17H9M19 17h2a1 1 0 0 0 1-1v-3.6a1 1 0 0 0-.2-.6l-3.5-4.4A1 1 0 0 0 17.5 7H14"/><circle cx="17" cy="17.5" r="2"/><circle cx="7" cy="17.5" r="2"/>',
    'package':'<path d="M11 21.7a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7z"/><path d="M12 22V12M3.3 7l8.7 5 8.7-5"/>',
    'droplet':'<path d="M12 21.5a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 10.6 5 12.5 5 14.5a7 7 0 0 0 7 7z"/>',
    'construction':'<rect x="2" y="6" width="20" height="8" rx="1"/><path d="M17 14v7M7 14v7M17 3v3M7 3v3M10 14 2.3 6.3M14 6l7.7 7.7M8 6l8 8"/>',
    'gauge':'<path d="m12 14 4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
    'zap':'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    'door-open':'<path d="M11 20H3M21 20h-3M11 4.5v16.2a1 1 0 0 0 1.2 1L19 20V5.6a2 2 0 0 0-1.5-1.9l-4-1A2 2 0 0 0 11 4.5z"/><path d="M11 4H8a2 2 0 0 0-2 2v14M14 12h.01"/>'
  };
  /* I5: thinner lines (2 at ≤16 px, 1.75 above) · cls 'mu' for secondary icons (muted colour) */
  function ic(n,s,cls){var w=s||22,d=document.createElement('span');d.style.display='inline-flex';
    d.innerHTML='<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(w<=16?2:1.75)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"'+(cls?' class="'+cls+'"':'')+'>'+(IP[n]||'')+'</svg>';return d.firstChild}
  
  /* One list of work categories for the plan, the report form, filters and checklists (design doc 13 Dec 2569,
     "หมวดงาน × พื้นที่"). Grouped like a BOQ: S structure · A architecture · M building services · X handover.
     The names are the ones reports already carry, so old reports keep their category; other spellings map onto them. */
  var WORK=(function(){
    var G=[
      {code:'S',name:'งานโครงสร้าง',cats:[['S1','งานเสาเข็ม'],['S2','งานดิน / ฐานราก'],['S3','แบบหล่อ / นั่งร้าน'],['S4','เหล็กเสริม'],['S5','คอนกรีต'],['S6','งานโครงสร้างเหล็ก']]},
      {code:'A',name:'งานสถาปัตย์',cats:[['A1','งานก่ออิฐ'],['A2','งานฉาบ'],['A1/A2','งานก่ออิฐ / ฉาบ',1],['A3','งานกันซึม'],['A4','งานพื้น / กระเบื้อง'],['A5','งานฝ้าเพดาน'],['A6','งานประตู-หน้าต่าง'],['A7','งานสี'],['A8','งานหลังคา'],['A','งานสถาปัตย์ / อื่นๆ']]},
      {code:'M',name:'งานระบบ',cats:[['M1','งานไฟฟ้า'],['M2','งานสุขาภิบาล']]},
      {code:'X',name:'ส่งมอบ',cats:[['X1','ตรวจรับก่อนส่งมอบ']]}];
    /* a third element 1 = kept for old reports only: valid, shown on old items, not offered for new ones
       (design doc 14 Dec 3.1.1: งานก่ออิฐ / ฉาบ became งานก่ออิฐ A1 + งานฉาบ A2) */
    var cats=[],all=[],codeOf={},groupOf={};
    G.forEach(function(g){g.cats.forEach(function(c){all.push(c[1]);if(!c[2])cats.push(c[1]);codeOf[c[1]]=c[0];groupOf[c[1]]=g.name})});
    var ALIAS={'งานดิน / เสาเข็ม':'งานดิน / ฐานราก','งานดิน':'งานดิน / ฐานราก','ฐานราก':'งานดิน / ฐานราก','เสาเข็ม':'งานเสาเข็ม',
      'แบบหล่อ':'แบบหล่อ / นั่งร้าน','นั่งร้าน':'แบบหล่อ / นั่งร้าน','งานคอนกรีต':'คอนกรีต','งานเหล็กเสริม':'เหล็กเสริม',
      'โครงสร้างเหล็ก':'งานโครงสร้างเหล็ก','ก่ออิฐ':'งานก่ออิฐ','งานก่อผนัง':'งานก่ออิฐ','ฉาบ':'งานฉาบ','ฉาบปูน':'งานฉาบ','งานฉาบปูน':'งานฉาบ',
      'กันซึม':'งานกันซึม','กระเบื้อง':'งานพื้น / กระเบื้อง','งานพื้น':'งานพื้น / กระเบื้อง','ฝ้าเพดาน':'งานฝ้าเพดาน','งานฝ้า':'งานฝ้าเพดาน',
      'ประตู-หน้าต่าง':'งานประตู-หน้าต่าง','งานประตูหน้าต่าง':'งานประตู-หน้าต่าง','สี':'งานสี','งานทาสี':'งานสี','หลังคา':'งานหลังคา','มุงหลังคา':'งานหลังคา',
      'ไฟฟ้า':'งานไฟฟ้า','งานระบบไฟฟ้า':'งานไฟฟ้า','สุขาภิบาล':'งานสุขาภิบาล','ประปา':'งานสุขาภิบาล','งานประปา':'งานสุขาภิบาล','งานประปา / สุขาภิบาล':'งานสุขาภิบาล',
      'ส่งมอบ':'ตรวจรับก่อนส่งมอบ','ตรวจรับงานก่อนส่งมอบ':'ตรวจรับก่อนส่งมอบ','งานสถาปัตย์':'งานสถาปัตย์ / อื่นๆ'};
    /* text → a category of the list; unknown text is kept as it is (nothing is dropped silently) */
    function norm(c){c=String(c||'').trim();if(!c||all.indexOf(c)>=0)return c;if(ALIAS[c])return ALIAS[c];
      var k=c.replace(/\s+/g,'');for(var i=0;i<all.length;i++)if(all[i].replace(/\s+/g,'')===k)return all[i];return c}
    /* fill a <select> with the list in its groups (+ any extra values not in the list, e.g. an old report's own text) */
    function options(sel,extra){G.forEach(function(g){var og=document.createElement('optgroup');og.label=g.code+' · '+g.name;
        g.cats.forEach(function(c){if(c[2]&&(extra||[]).indexOf(c[1])<0)return;var o=document.createElement('option');o.value=String(c[1]);o.textContent=String(c[1]);og.appendChild(o)});sel.appendChild(og)});
      (extra||[]).forEach(function(x){x=String(x||'');if(x&&all.indexOf(x)<0){var o=document.createElement('option');o.value=x;o.textContent=x;sel.appendChild(o)}})}
    return {groups:G,cats:cats,all:all,norm:norm,options:options,code:function(c){return codeOf[norm(c)]||''},group:function(c){return groupOf[norm(c)]||''}};
  })();
  
  /* P0-4: server / browser error text → Thai that says what happened and what to do. Used by every on-screen
     message (flash / status), so a raw "new row violates row-level security…" never reaches the person.
     The original text goes to the error log (หน้า "ข้อมูลในเครื่อง") for support. */
  /** @type {Array<[RegExp,string]>} */
  var ERR_TH=[
    [/row-level security|permission denied|42501|not allowed|only [a-z_]+|without the right|no permission|ไม่มีสิทธิ์/i,'ไม่มีสิทธิ์ทำรายการนี้ · ขอให้ PM เพิ่มสิทธิ์ในยศของคุณ'],
    [/JWT|token.*expired|not authenticated|invalid claim|refresh token/i,'การเข้าสู่ระบบหมดอายุ · ออกจากระบบแล้วเข้าใหม่ ข้อมูลในเครื่องยังอยู่'],
    [/Failed to fetch|NetworkError|network|timeout|timed out|ERR_|offline|Load failed/i,'สัญญาณไม่พอ · บันทึกไว้ในเครื่องแล้ว จะส่งเองเมื่อมีสัญญาณ'],
    [/duplicate key|23505|already exists/i,'มีรายการนี้อยู่แล้ว · ตรวจชื่อหรือเลขที่ซ้ำ'],
    [/foreign key|23503|not found|gone|does not exist/i,'รายการที่อ้างถึงถูกลบหรือย้ายไปแล้ว · โหลดหน้าใหม่แล้วลองอีกครั้ง'],
    [/check constraint|23514|invalid input|22P02|violates/i,'ข้อมูลบางช่องไม่ถูกต้อง · ตรวจช่องที่กรอกแล้วลองใหม่'],
    [/quota|storage.*full|QuotaExceeded/i,'พื้นที่ในเครื่องเต็ม · สำรองข้อมูลแล้วลบฉบับเก่าในถังขยะ'],
    [/too large|payload|413/i,'ไฟล์ใหญ่เกินไป · ลองรูปที่เล็กลง'],
    [/a (comment|reason) is required|required/i,'ต้องกรอกเหตุผล / หมายเหตุก่อน'],
    [/self|own (document|request)|cannot approve/i,'อนุมัติเอกสารของตัวเองไม่ได้ · ให้ผู้มีสิทธิ์คนอื่นอนุมัติ']];
  /* refusals of the server functions 034–038, in the words people use */
  /** @type {Array<[RegExp,string]>} */
  var REFUSED=[
    [/only an inspector records results|only the inspector records/,'บันทึกผลตรวจได้เฉพาะผู้ตรวจของโครงการ'],
    [/only an inspector signs/,'ช่องผู้ตรวจลงนามได้เฉพาะผู้ตรวจของโครงการ'],
    [/only the owner of the report collects/,'เจ้าของรายงานเท่านั้นที่เก็บลายเซ็นได้'],
    [/licence expired/,'ใบอนุญาตของคุณหมดอายุแล้ว แก้วันหมดอายุในหน้าตั้งค่าก่อนลงนาม'],
    [/every check needs a result/,'ลงผลให้ครบทุกข้อก่อนลงนาม'],
    [/name required/,'กรอกชื่อผู้ลงนามก่อน'],
    [/contractors do not sign/,'ระบบไม่เก็บลายเซ็นผู้รับเหมาแล้ว'],
    [/issue a revision/,'ลงนามแล้ว แก้เนื้อหาไม่ได้ ให้ออกฉบับแก้ไข (Rev.)'],
    [/has been handed over/,'จุดนี้มีคนรับไปแก้แล้ว ให้ตรวจซ้ำแทนการเปลี่ยนผล'],
    [/reason required/,'ยังไม่มีใครแจ้งแก้จุดนี้ ต้องบอกเหตุผลที่ปิด'],
    [/signatures are made with/,'ต้องเซ็นในแอปรุ่นล่าสุด ปิดแล้วเปิดแอปใหม่'],
    [/not an inspector of this project|inspector must be/,'คนที่เลือกไม่ใช่ผู้ตรวจของโครงการ'],
    [/step before is still held/,'ขั้นก่อนหน้ายังไม่ผ่านจุดหยุดรอตรวจ'],
    [/is held/,'จุดหยุดรอตรวจยังไม่ผ่าน'],
    [/say why the result/,'ต้องบอกเหตุผลที่กลับผลตรวจ'],
    [/may mark an item critical/,'ยศของคุณตั้งระดับ “วิกฤต” ไม่ได้'],
    [/at least one PM/,'โครงการต้องมี PM อย่างน้อย 1 คน'],
    [/has not joined/,'คนนี้ยังไม่ได้เข้าบริษัท ให้เข้าด้วยรหัสบริษัทก่อน'],
    [/roles below your own/,'จัดการได้เฉพาะยศที่ต่ำกว่ายศของคุณ'],
    /* 041–048 */
    [/^plan_limit_projects/,'ใช้โครงการครบโควตาของแผนแล้ว · ดูที่ ตั้งค่าบริษัท › แผนและการชำระ'],
    [/readonly: the project is closed/,'โครงการนี้ปิดแล้ว ดูและส่งออกได้ แต่แก้ไม่ได้'],
    [/readonly:/,'แผนของบริษัทหมดอายุ · โครงการเป็นอ่านอย่างเดียวจนกว่าจะต่ออายุ'],
    [/join_closed/,'บริษัทนี้ปิดการเข้าด้วยรหัส ขอลิงก์เชิญจาก PM'],
    [/too many tries/,'ลองหลายครั้งเกินไป รอ 1 ชั่วโมงแล้วลองใหม่'],
    [/legal_hold/,'โครงการนี้ถูกพักการลบไว้ (มีคดีหรือข้อพิพาท)'],
    [/ask the PM for more time/,'แจ้งวันนี้กับผู้รับเหมาไปแล้ว จะเลื่อนต้องขอ PM'],
    [/due date has already passed/,'วันครบกำหนดต้องไม่ใช่วันที่ผ่านมาแล้ว'],
    [/time of the inspection has already passed/,'เวลานัดผ่านไปแล้ว เลือกเวลาใหม่'],
    [/fix waits for a recheck/,'จุดนี้แจ้งแก้แล้ว ตรวจซ้ำก่อนแล้วค่อยมอบให้คนอื่น'],
    [/cannot report fixes/,'คนนี้แจ้งแก้ในแอปไม่ได้ ให้เลือกโฟร์แมน'],
    [/already has a signed revision/,'ฉบับนี้มีฉบับแก้ไขที่ลงนามแล้ว ให้แก้จากฉบับล่าสุด'],
    [/every report in the file has to be signed/,'ต้องลงนามรายงานให้ครบทุกฉบับก่อนออกแฟ้มหลักฐาน'],
    [/adds up its own tasks/,'หมวดงานคิด % จากงานข้างในเอง ให้อัปเดตที่งานย่อย'],
    [/say why/,'บอกสาเหตุก่อน'],
    [/has to be kept until/,'ยังไม่ครบระยะเก็บข้อมูล ลบไม่ได้'],
    [/type the name of the project/,'พิมพ์ชื่อโครงการให้ตรงก่อนยืนยัน'],
    [/account was deleted/,'บัญชีนี้ถูกลบแล้ว'],
    [/only the person can change their licence/,'เจ้าของบัญชีเท่านั้นที่แก้ใบอนุญาตได้'],
    [/you were removed/,'คุณถูกนำออกจากโครงการนี้แล้ว ขอคำเชิญใหม่จาก PM']];
  function refusal(m){m=String(m||'');for(var i=0;i<REFUSED.length;i++)if(REFUSED[i][0].test(m))return REFUSED[i][1];return ''}
  function errText(e){var m=typeof e==='string'?e:(e&&(e.message||e.error_description||e.hint||e.code))||'';m=String(m);var rf=refusal(m);if(rf)return rf;
    for(var i=0;i<ERR_TH.length;i++)if(ERR_TH[i][0].test(m))return ERR_TH[i][1];
    return 'ทำไม่สำเร็จ · ข้อมูลในเครื่องยังอยู่ ลองอีกครั้ง'}
  /* a message for the screen: Thai parts stay; a technical (Latin-letter) tail after ":" or the whole text is replaced */
  function humanize(msg){var s=String(msg==null?'':msg);if(!/[A-Za-z]{4,}/.test(s))return s;
    var th=/[฀-๿]/.test(s),k=s.search(/:\s*[^฀-๿]*[A-Za-z]{4,}/);
    if(th&&k<0)return s;   /* Thai with a code word (e.g. "LINE", "PDF", "Excel") */
    try{var a=JSON.parse(localStorage.getItem('qa-errlog')||'[]');a.push({t:new Date().toISOString(),m:s.slice(0,300),s:'ui'});localStorage.setItem('qa-errlog',JSON.stringify(a.slice(-50)))}catch(e){}   /* quiet: the message itself is the note */
    if(th&&k>0)return s.slice(0,k).trim()+' · '+errText(s.slice(k+1));
    return errText(s)}
  /* Work groups of the project menu (design doc 14 Dec 2.1): a zone channel's category is its group. The three main
     groups first, then other names alphabetically, then "ยังไม่จัดหมวด" (old projects: category 'โซนงาน' or empty).
     Old free-text categories show under the matching group without changing the data. */
  var ZCAT=(function(){
    var MAIN=['งานโครงสร้าง','งานสถาปัตย์','งานระบบ'],NONE='ยังไม่จัดหมวด',
      MAP={'โครงสร้าง':'งานโครงสร้าง','สถาปัตย์':'งานสถาปัตย์','สถาปัตยกรรม':'งานสถาปัตย์','งานสถาปัตยกรรม':'งานสถาปัตย์','ระบบ':'งานระบบ',
        'ไฟฟ้า':'งานระบบ','สุขาภิบาล':'งานระบบ','ป้องกันอัคคีภัย':'งานระบบ','งานไฟฟ้า':'งานระบบ','งานสุขาภิบาล':'งานระบบ'};
    function norm(c){c=String(c||'').trim();if(!c||c==='โซนงาน'||c===NONE)return NONE;return MAP[c]||c}
    function rank(g){var i=MAIN.indexOf(g);return i>=0?i:g===NONE?9:5}
    function cmp(a,b){return rank(a)-rank(b)||(rank(a)===5?a.localeCompare(b,'th'):0)}
    /* zone channels → [{name, zones:[channel…]}] in menu order; zones inside a group by position */
    function groups(chs){var by={},out=[];(chs||[]).forEach(function(c){var g=norm(c.category);(by[g]=by[g]||[]).push(c)});
      Object.keys(by).sort(cmp).forEach(function(g){out.push({name:g,zones:by[g].slice().sort(function(a,b){return (+a.position||0)-(+b.position||0)})})});return out}
    return {main:MAIN,none:NONE,norm:norm,cmp:cmp,groups:groups,stored:function(g){return g===NONE?'โซนงาน':g}};
  })();
  /* A7 (add-ons doc 14 Dec): the floor of a sub-item as data of its own, not only part of its name.
     level: integer · null = whole building (ทั้งอาคาร) · 0 = foundation · 1..98 = floor N · 99 = roof · -1.. = basement.
     Stored on the channel (channels.level, migration 029; offline: the project's channel meta). Read from the name only
     while nothing is stored (one pattern: "ชั้น <n>", ฐานราก, หลังคา / โครงหลังคา / มุงหลังคา). */
  var FLOOR=(function(){
    var ROOF=99;
    /* name → level; null = whole building (nothing to read) */
    function parse(name){var s=String(name||''),m=/ชั้น\s*(\d{1,2})(?!\d)/.exec(s);if(m)return Math.min(98,+m[1]);
      var b=/(?:ใต้ดิน)\s*(\d{1,2})(?!\d)|(?:^|\s)B(\d{1,2})(?!\d)/.exec(s);if(b)return -Math.max(1,+(b[1]||b[2]));
      if(/ฐานราก|เสาเข็ม|ตอม่อ|คานคอดิน/.test(s))return 0;
      if(/หลังคา|ดาดฟ้า/.test(s))return ROOF;
      return null}
    /* true when the name says which floor it is (the settings page warns when it does not) */
    function readable(name){return parse(name)!==null}
    function label(l){if(l===null||l===undefined||l==='')return 'ทั้งอาคาร';l=+l;if(l===0)return 'ฐานราก';if(l===ROOF)return 'หลังคา';if(l<0)return 'ชั้นใต้ดิน '+(-l);return 'ชั้น '+l}
    /* a channel's level: the stored value when there is one (null stored = whole building), else read from the name */
    function of(ch){if(!ch)return null;if(ch.level!==undefined&&ch.level!=='')return ch.level===null?null:+ch.level;return parse(ch.name)}
    /* lower floors first; whole building last */
    function cmp(a,b){var x=a===null||a===undefined?1e3:+a,y=b===null||b===undefined?1e3:+b;return x-y}
    /* the choices of the settings page: whole building, basements, foundation, floors, roof */
    function choices(max){var o=[['','ทั้งอาคาร (ไม่ระบุชั้น)']];for(var i=3;i>=1;i--)o.push([String(-i),label(-i)]);o.push(['0',label(0)]);
      for(var j=1;j<=Math.max(10,Math.min(98,max||0));j++)o.push([String(j),label(j)]);o.push([String(ROOF),label(ROOF)]);return o}
    return {ROOF:ROOF,parse:parse,readable:readable,label:label,of:of,cmp:cmp,choices:choices};
  })();

  /* save a file the user asked for: the shell's downloads.save when there is one (it also records a backup), else a
     link that is put in the page before the click (some browsers ignore a click on a link that is not in the page)
     and taken out after; the object URL is freed a minute later, once the download has started. */
  function saveBlob(blob,name){
    var dl=window.__qc&&window.__qc.downloads;if(dl&&dl.save)return Promise.resolve(dl.save({filename:name,data:blob}));
    var url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.style.display='none';
    document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},60000);
    return Promise.resolve({status:'saved'});
  }

  /* what the inspector changed in a check at the site: meta.adj = {itemId: {add:1} | {was: the words of the list}}. In the
     header on purpose: it is part of what is signed. Checks marked “not applicable” leave the list for
     meta.na = [{i: the item, why, at: its place}] — the server knows no such result, and signs only answered checks. */
  /* measured values: Thai digits, 1,5 = 1.5 and 1,500 = 1500, a unit behind the number; anything else is no number */
  var LEN={'มม':1,mm:1,'ซม':10,cm:10,'ม':1000,m:1000};
  function meas(x){x=String(x==null?'':x).replace(/[๐-๙]/g,function(c){return String(c.charCodeAt(0)-3664)}).trim();
    var m=/^([+-]?[\d.,]+)\s*([^\d\s±+-][^\d]*)?$/.exec(x);if(!m)return null;var n=m[1];
    n=/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(n)?n.replace(/,/g,''):n.replace(',','.');return n===''||isNaN(+n)?null:{n:+n,u:(m[2]||'').replace(/\.|\s/g,'').toLowerCase()}}
  /* v in the unit of the limits (mm, cm and m only); null = cannot be compared */
  function measIn(x,u){var m=meas(x);if(!m)return null;u=String(u||'').replace(/\.|\s/g,'').toLowerCase();if(!m.u||!u||m.u===u)return m.n;return LEN[m.u]&&LEN[u]?+(m.n*LEN[m.u]/LEN[u]).toFixed(6):null}
  /* '' | 'ok' | 'bad' against the limits; limits the wrong way round compare with nothing */
  function measVerdict(m){if(!m)return '';var v=measIn(m.v,m.u),lo=measIn(m.lo,m.u),hi=measIn(m.hi,m.u);if(v==null||(lo==null&&hi==null)||measSwap(m))return '';return (lo==null||v>=lo)&&(hi==null||v<=hi)?'ok':'bad'}
  function measSwap(m){var lo=m&&measIn(m.lo,m.u),hi=m&&measIn(m.hi,m.u);return lo!=null&&hi!=null&&lo>hi}
  /* '40±5' or '35-45' typed as one limit → [lo, hi] */
  function measRange(x){var p=String(x||'').split(/\s*(±|\+\/-|–|-)\s*/),a=p.length===3&&meas(p[0]),b=a&&meas(p[2]);if(!a||!b)return null;
    return /[–-]$/.test(p[1])&&p[1]!=='+/-'?[a.n,b.n]:[+(a.n-b.n).toFixed(6),+(a.n+b.n).toFixed(6)]}
  /* a new measured value sets the result, until the inspector has picked one that differs. old = the verdict before */
  function measRes(res,old,now){var A={ok:'ok',bad:'fix'};return now&&(!res||res===A[old])?A[now]:res}
  /* the result says something else than the number, and no reason is written */
  function measWhy(it){var v=it&&it.res?measVerdict(it.ms):'';return !!v&&(v==='ok')!==(it.res==='ok')&&it.res!=='na'&&!String(it.note||'').trim()}
  function adjNote(meta,it){var a=((meta||{}).adj||{})[it.id];return !a?'':a.add?'เพิ่มที่หน้างาน':a.was?'แก้คำที่หน้างาน · ข้อความเดิม: '+a.was:''}

  window.QCU={measVerdict:measVerdict,measSwap:measSwap,measRange:measRange,measRes:measRes,measWhy:measWhy,adjNote:adjNote,saveBlob:saveBlob,refusal:refusal,FLOOR:FLOOR,errText:errText,humanize:humanize,WORK:WORK,ZCAT:ZCAT,IP:IP,ic:ic,qr:qr,code:code,verifyUrl:verifyUrl,linkBox:linkBox,xlsx:xlsx,zipStore:zipStore,errLog:errLog,logErr:logErr,today:today,thDate:thDate,randHex:randHex,pad2:pad2,$:$,$$:$$,ls:ls,lsSet:lsSet,lsDel:lsDel,jget:jget,clone:clone,uid:uid,S:S,el:el,sha256js:sha256js,sha256:sha256,sha256Blob:sha256Blob,sha256Text:sha256Text,hex:hex,arm:arm,ask:ask};

  /* sample data, one copy: demo mode (?mode=demo, item 29) and the sample project (review P3-16) both use it.
     sampleReports(project, idOf) → [{id, data}] reports dated around today (one item late, one critical, one waiting
     for a result); idOf(k) names each report ('demo1', 'demo2' in demo mode). SAMPLE_ZONES: the zones they use
     (ชั้น 3 is a hold point, so the PM's “Hold ที่ค้าง” has something to show). */
  var SAMPLE_ZONES=[{name:'ชั้น 2',hold:null},{name:'ชั้น 3',hold:'H'}];
  function sampleReports(project,idOf){
    var d=new Date(),iso=function(k){var x=new Date(d);x.setDate(x.getDate()+k);return x.toISOString().slice(0,10)},now=d.toISOString();
    var it=function(id,loc,chk,res,note,cat,extra){return Object.assign({id:id,loc:loc,chk:chk,res:res,note:note||'',cat:cat,ref:'',before:[],after:[],rres:'',rdate:'',rnote:''},extra||{})};
    var mk=function(no,date,work,items){return {v:2,meta:{project:project,site:'ตัวอย่าง',docno:no,date:date,work:work},sign:{},summary:'',remarks:'ข้อมูลสมมติสำหรับสาธิต',items:items,createdAt:now,updatedAt:now,rev:1}};
    return [
      {id:idOf(1),data:mk('DEMO-001',iso(-6),'โครงสร้างชั้น 3',[it('a1','ชั้น 3 · เสา C-3','ระยะหุ้มคอนกรีต (ลูกปูน) เพียงพอ','fix','ลูกปูนหลุด 2 จุด','เหล็กเสริม',{sev:'major',due:iso(-2)}),it('a2','ชั้น 3 · คาน B-2','ระยะต่อทาบและระยะฝังตรงตามมาตรฐาน','ok','','เหล็กเสริม'),it('a3','ชั้น 3 · พื้น S-2','ภายในแบบหล่อสะอาดก่อนเท','bad','มีเศษไม้และลวด','แบบหล่อ / นั่งร้าน',{sev:'minor',due:iso(3)}),it('a4','ชั้น 3 · นั่งร้านด้านทิศเหนือ','นั่งร้านมั่นคง มีราวกันตกและตาข่ายกันของตก','bad','ไม่มีราวกันตกช่วงบันได','แบบหล่อ / นั่งร้าน',{sev:'critical',due:iso(1)})])},
      {id:idOf(2),data:mk('DEMO-002',iso(-1),'งานระบบชั้น 2',[it('b1','ชั้น 2 · ห้อง 201','ขนาดสายไฟและท่อร้อยสายตรงตามแบบ','ok','','งานไฟฟ้า'),it('b2','ชั้น 2 · ห้องน้ำรวม','ความลาดเอียงท่อน้ำทิ้งตามกำหนด','fix','ลาดเอียงไม่พอ','งานสุขาภิบาล',{sev:'major',due:iso(2)}),it('b3','ชั้น 2 · ทางเดิน','ระดับพื้นและความลาดเอียงถูกต้อง','','','งานสถาปัตย์ / อื่นๆ')])}
    ];
  }
  window.QCU.sampleReports=sampleReports;window.QCU.SAMPLE_ZONES=SAMPLE_ZONES;
})();
