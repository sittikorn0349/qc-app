/* Item 20 — import a plan from Microsoft Project (XML), Excel (.xlsx) or CSV. Pure parsing, no app state:
   QCPlanImport.parse(file) → Promise<{rows, source, warnings}> where rows are plan task rows ready for savePlanTask
   (ids/positions are assigned by the caller). Kept separate so it can be tested in Node.

   Table layout (Excel / CSV), first row = headers, any order; Thai or English names:
     ชื่องาน|Name · ระดับ|Level (1 = top) · ระยะเวลา|Duration (working days) · เริ่ม|Start (YYYY-MM-DD or D/M/YYYY, พ.ศ. ok)
     งานก่อนหน้า|Predecessors (row numbers of the data rows, e.g. "3" or "3FS+2,5SS") · มูลค่า|Cost|Weight · %|Percent
   Without a level column, leading spaces in the name (2 per level) give the outline. */
(function(){
  'use strict';
  var TYPES={0:'FF',1:'FS',2:'SF',3:'SS'};
  function isoOf(v){
    if(v==null||v==='')return '';
    if(typeof v==='number'&&v>20000&&v<80000){var d=new Date(Date.UTC(1899,11,30)+v*864e5);return d.toISOString().slice(0,10)}   /* Excel serial date */
    var s=String(v).trim(),m=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
    if(m)return fix(+m[1],+m[2],+m[3]);
    m=/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s);
    if(m){var y=+m[3];if(y<100)y+=2000;return fix(y,+m[2],+m[1])}
    return '';
    function fix(y,mo,da){if(y>2400)y-=543;if(mo<1||mo>12||da<1||da>31)return '';return y+'-'+String(mo).padStart(2,'0')+'-'+String(da).padStart(2,'0')}
  }
  /* Microsoft Project XML (File → Save As → XML) */
  function fromMSP(text){
    var doc=new DOMParser().parseFromString(text,'application/xml');
    if(doc.getElementsByTagName('parsererror').length)throw new Error('ไฟล์ XML อ่านไม่ได้');
    var hpd=+(txt(doc.documentElement,'MinutesPerDay')||480)/60||8,rows=[],byUid={},warnings=[];
    var tasks=[].slice.call(doc.getElementsByTagName('Task'));
    if(!tasks.length)throw new Error('ไม่พบงานในไฟล์ (ต้องเป็น Microsoft Project XML)');
    tasks.forEach(function(t){
      var uid=txt(t,'UID'),lvl=+txt(t,'OutlineLevel')||0,name=txt(t,'Name');
      if(lvl<1||!name||txt(t,'IsNull')==='1')return;           /* UID 0 / level 0 = the project summary row */
      var dur=hours(txt(t,'Duration'))/hpd,ms=txt(t,'Milestone')==='1';
      var r={name:name,lvl:lvl-1,dur:ms?0:Math.max(0,Math.round(dur)),start:isoOf(txt(t,'Start')),pct:Math.max(0,Math.min(100,+txt(t,'PercentComplete')||0)),
        weight:+txt(t,'Cost')||0,_uid:uid,_preds:[]};
      [].slice.call(t.getElementsByTagName('PredecessorLink')).forEach(function(l){
        r._preds.push({ref:txt(l,'PredecessorUID'),type:TYPES[+txt(l,'Type')]||'FS',lag:Math.round((+txt(l,'LinkLag')||0)/(hpd*600))})});
      byUid[uid]=r;rows.push(r);
    });
    return link(rows,function(ref){return byUid[ref]},warnings);
    function txt(n,tag){var x=n.getElementsByTagName(tag)[0];return x&&x.parentNode===n?x.textContent.trim():(x&&tag==='MinutesPerDay'?x.textContent.trim():'')}
    function hours(d){var m=/PT(\d+)H(\d+)M/.exec(d||'');return m?(+m[1])+(+m[2])/60:0}
  }
  /* a table (array of arrays) from Excel or CSV */
  var COLS={name:/^(ชื่องาน|ชื่อ|งาน|name|task ?name)$/i,lvl:/^(ระดับ|level|outline ?level)$/i,dur:/^(ระยะเวลา|วัน|duration|days)/i,
    start:/^(เริ่ม|วันเริ่ม|start)/i,preds:/^(งานก่อนหน้า|ก่อนหน้า|predecessors?)$/i,weight:/^(มูลค่า|ค่างาน|cost|weight|boq)/i,pct:/^(%|ร้อยละ|ความคืบหน้า|percent|% ?complete)/i};
  function fromTable(tab){
    tab=(tab||[]).filter(function(r){return r&&r.some(function(v){return String(v==null?'':v).trim()})});
    if(tab.length<2)throw new Error('ตารางว่าง (ต้องมีหัวตาราง + อย่างน้อย 1 งาน)');
    var head=tab[0].map(function(h){return String(h==null?'':h).trim()}),col={};
    Object.keys(COLS).forEach(function(k){var i=head.findIndex(function(h){return COLS[k].test(h)});if(i>=0)col[k]=i});
    if(col.name==null)throw new Error('ไม่พบคอลัมน์ “ชื่องาน” (Name)');
    var rows=[],warnings=[];
    tab.slice(1).forEach(function(r,i){
      var raw=String(r[col.name]==null?'':r[col.name]),name=raw.trim();if(!name)return;
      var lvl=col.lvl!=null?Math.max(0,(parseInt(r[col.lvl],10)||1)-1):Math.floor((raw.length-raw.replace(/^\s+/,'').length)/2);
      var dur=col.dur!=null?parseFloat(String(r[col.dur]).replace(/[^\d.]/g,'')):1;
      rows.push({name:name,lvl:lvl,dur:isNaN(dur)?1:Math.max(0,Math.round(dur)),start:col.start!=null?isoOf(r[col.start]):'',
        weight:col.weight!=null?(parseFloat(String(r[col.weight]).replace(/[^\d.]/g,''))||0):0,pct:col.pct!=null?Math.max(0,Math.min(100,parseFloat(r[col.pct])||0)):0,
        _uid:String(i+1),_preds:col.preds!=null?predsOf(r[col.preds]):[]});
    });
    return link(rows,function(ref){return rows.filter(function(x){return x._uid===ref})[0]},warnings);
  }
  function predsOf(v){return String(v==null?'':v).split(/[,;]/).map(function(p){var m=/^\s*(\d+)\s*(FS|SS|FF|SF)?\s*([+-]\s*\d+)?/i.exec(p);
    return m?{ref:m[1],type:(m[2]||'FS').toUpperCase(),lag:m[3]?parseInt(m[3].replace(/\s/g,''),10):0}:null}).filter(Boolean)}
  /* outline sanity (one level at a time) and predecessor references → the caller gives the final ids */
  function link(rows,find,warnings){
    var prev=-1;rows.forEach(function(r){if(r.lvl>prev+1){r.lvl=prev+1;warnings.push('ปรับระดับของ “'+r.name+'” ให้ลึกขึ้นได้ทีละ 1 ระดับ')}prev=r.lvl});
    rows.forEach(function(r){r._preds=r._preds.map(function(p){var t=find(p.ref);if(!t){warnings.push('“'+r.name+'”: ไม่พบงานก่อนหน้า '+p.ref);return null}return {to:t,type:p.type,lag:p.lag}}).filter(Boolean)});
    return {rows:rows,warnings:warnings};
  }
  /* minimal .xlsx reader: zip (stored/deflate via DecompressionStream) → first sheet → array of arrays */
  function unzip(buf){
    var u=new Uint8Array(buf),dv=new DataView(buf),files={},eocd=-1;
    for(var i=u.length-22;i>=Math.max(0,u.length-70000);i--)if(dv.getUint32(i,true)===0x06054b50){eocd=i;break}
    if(eocd<0)return Promise.reject(new Error('ไม่ใช่ไฟล์ .xlsx'));
    var n=dv.getUint16(eocd+10,true),p=dv.getUint32(eocd+16,true),jobs=[];
    for(var k=0;k<n;k++){
      var meth=dv.getUint16(p+10,true),csz=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),off=dv.getUint32(p+42,true);
      var name=new TextDecoder().decode(u.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
      var lo=off+30+dv.getUint16(off+26,true)+dv.getUint16(off+28,true),data=u.subarray(lo,lo+csz);
      jobs.push(inflate(data,meth).then((function(nm){return function(b){files[nm]=new TextDecoder().decode(b)}})(name)));
    }
    return Promise.all(jobs).then(function(){return files});
    function inflate(d,m){if(m===0)return Promise.resolve(d);if(m!==8||typeof DecompressionStream==='undefined')return Promise.reject(new Error('เปิดไฟล์บีบอัดแบบนี้ไม่ได้ ลองบันทึกเป็น CSV'));
      return new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function(a){return new Uint8Array(a)})}
  }
  function readXlsx(buf){return unzip(buf).then(function(f){
    var P=new DOMParser(),ss=[],sh=f['xl/worksheets/sheet1.xml'];
    if(!sh){var k=Object.keys(f).filter(function(x){return /^xl\/worksheets\/sheet\d+\.xml$/.test(x)}).sort()[0];sh=k&&f[k]}
    if(!sh)throw new Error('ไม่พบแผ่นงานในไฟล์');
    if(f['xl/sharedStrings.xml'])[].slice.call(P.parseFromString(f['xl/sharedStrings.xml'],'application/xml').getElementsByTagName('si')).forEach(function(si){
      ss.push([].slice.call(si.getElementsByTagName('t')).map(function(t){return t.textContent}).join(''))});
    var out=[];[].slice.call(P.parseFromString(sh,'application/xml').getElementsByTagName('row')).forEach(function(r){var row=[];
      [].slice.call(r.getElementsByTagName('c')).forEach(function(c){var ref=c.getAttribute('r')||'',L=/^[A-Z]+/.exec(ref),ci=0;
        if(L)for(var i=0;i<L[0].length;i++)ci=ci*26+L[0].charCodeAt(i)-64;ci=ci?ci-1:row.length;
        var t=c.getAttribute('t'),v=c.getElementsByTagName('v')[0],is=c.getElementsByTagName('is')[0],val;
        if(t==='s')val=ss[+(v&&v.textContent)]||'';else if(t==='inlineStr')val=is?is.textContent:'';else if(t==='str'||t==='b')val=v?v.textContent:'';else val=v?(+v.textContent):'';
        row[ci]=val});out.push(row)});
    return out})}
  function csvRows(text){var rows=[],row=[],f='',q=false;text=text.replace(/^﻿/,'');
    for(var i=0;i<text.length;i++){var ch=text[i];
      if(q){if(ch==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=ch}
      else if(ch==='"')q=true;else if(ch===','||ch==='\t'){row.push(f);f=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}else f+=ch}
    if(f||row.length){row.push(f);rows.push(row)}return rows}
  function parse(file){
    var n=(file.name||'').toLowerCase();
    if(/\.xml$/.test(n))return file.text().then(function(t){var r=fromMSP(t);r.source='Microsoft Project';return r});
    if(/\.xlsx$/.test(n))return file.arrayBuffer().then(readXlsx).then(function(t){var r=fromTable(t);r.source='Excel';return r});
    if(/\.(csv|txt|tsv)$/.test(n))return file.text().then(function(t){var r=fromTable(csvRows(t));r.source='CSV';return r});
    return Promise.reject(new Error('รองรับไฟล์ .xml (MS Project), .xlsx และ .csv'));
  }
  window.QCPlanImport={parse:parse,fromMSP:fromMSP,fromTable:fromTable,readXlsx:readXlsx,csvRows:csvRows,isoOf:isoOf};
})();
