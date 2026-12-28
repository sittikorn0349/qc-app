/* Offline-app extras: backup reminder, can this browser install the app, storage status. */
(function(){
  'use strict';
  var DAY=864e5,WARN=7;
  function lastBackup(){try{var v=+localStorage.getItem('qc-last-backup');return v>0?v:0}catch(e){return 0}}
  var isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent),standalone=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone;
  var deferred=null,persisted=null,fLocal=0;
  var bar=document.createElement('section');bar.className='card noprint';bar.id='qc-bar';bar.hidden=true;
  bar.setAttribute('aria-label','สถานะการสำรองข้อมูล');
  bar.style.cssText='display:flex;gap:8px 14px;flex-wrap:wrap;align-items:center;justify-content:space-between';
  var msg=document.createElement('span');msg.style.cssText='flex:1 1 18rem;min-width:0';
  var btn=document.createElement('button');btn.type='button';btn.className='btn sm primary';btn.textContent='สำรองตอนนี้';
  btn.addEventListener('click',function(){btn.disabled=true;window.__qcActions.backup().then(function(){},function(){}).then(function(){btn.disabled=false})});
  bar.appendChild(msg);bar.appendChild(btn);window.__qcBackupBar=bar;   /* shown by the page of the data on this device */
  var UA=navigator.userAgent,inApp=/Line\/|FBAN|FBAV|Instagram|MicroMessenger|; wv\)/i.test(UA);
  window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();deferred=e;render()});
  /* shared with the app shell (#/install): can this browser install with one tap, and do it */
  window.__qcInstall={standalone:function(){return !!standalone||!!(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)},
    ready:function(){return !!deferred},inApp:function(){return inApp},isIOS:function(){return isIOS},
    prompt:function(){if(!deferred)return Promise.resolve('none');var d=deferred;d.prompt();return d.userChoice.then(function(c){deferred=null;render();try{window.dispatchEvent(new Event('qc-install'))}catch(e){}return c&&c.outcome})}};
  window.addEventListener('appinstalled',function(){
    deferred=null;try{window.dispatchEvent(new Event('qc-install'))}catch(e){}
    try{
      if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();
    }catch(e){}
    render();
  });
  function ago(t){var d=Math.floor((Date.now()-t)/DAY);return d<=0?'วันนี้':d+' วันก่อน'}
  function render(){
    /* online: synced inspections do not need a file backup; what stays on this device (forms not yet synced) does */
    var n=(window.__ONLINE?0:(window.__qcStats?window.__qcStats().docs:0))+fLocal,lb=lastBackup();
    var stale=n>0&&(!lb||(Date.now()-lb)>WARN*DAY);
    bar.hidden=!stale;
    if(stale){
      msg.textContent=lb?('สำรองข้อมูลล่าสุด '+ago(lb)+' · ข้อมูล '+n+' ฉบับเก็บอยู่ในเบราว์เซอร์นี้เท่านั้น ควรสำรองเป็น ZIP'):('ยังไม่เคยสำรองข้อมูล · ข้อมูล '+n+' ฉบับเก็บอยู่ในเบราว์เซอร์นี้เท่านั้น ถ้าล้างข้อมูลเบราว์เซอร์จะหาย');
      if(persisted===false)msg.textContent+=' (เบราว์เซอร์ยังไม่รับรองการเก็บถาวร)';
    }
  }
  function mount(){
    try{if(navigator.storage&&navigator.storage.persisted)navigator.storage.persisted().then(function(v){persisted=v;render()})}catch(e){}
    var fc=function(){var F=window.__qcForms,sy=window.__ONLINE&&window.__qcSync?window.__qcSync().forms:null;if(!F)return;F.count().then(function(c){fLocal=(sy&&sy.ready)?0:c;render()})};
    window.addEventListener('qc-change',function(){render();fc()});window.addEventListener('qc-sync',fc);render();setTimeout(fc,800);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else setTimeout(mount,0);
})();
