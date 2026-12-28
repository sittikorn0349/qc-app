var V='qc-v69',FONTS='qc-fonts-v1';
var SHELL=['./','./index.html','./manifest.webmanifest','./pwa-util.js','./pwa-workforms.js','./pwa-matlib.js','./pwa-drawset.js','./pwa-app-feat.js','./pwa-app-today.js','./pwa-app-field.js','./pwa-ui2.js','./pwa-ui2-jobs.js','./pwa-ui2-set.js','./pwa-ui2-reports.js','./pwa-ui2-forms.js','./pwa-ui2-files.js','./pwa-ui2-live.js','./pwa-ui2-export.js','./pwa-ui2-rep.js','./pwa-shell.js','./pwa-shell-online.js','./libs/supabase.min.js','./pwa-extras.js','./pwa-send.js','./pwa-home.js','./pwa-forms.js','./pwa-plan.js','./pwa-plan-calc.js','./pwa-plan-pro.js','./pwa-plan-import.js','./pwa-app-chat.js','./pwa-app-zones.js','./pwa-app-notify.js','./pwa-app-plan.js','./pwa-app-admin.js','./pwa-app-docs.js','./pwa-app.js','./pwa-app.css','./share-test.html','./libs/jspdf.umd.min.js','./libs/html2canvas.min.js','./libs/pdfjs/pdf.min.js','./libs/pdfjs/pdf.worker.min.js','./icons/icon-192.png','./icons/favicon-32.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png'];
/* main (qc-vN) and test (qc-beta-vN) share one origin: each worker removes only its own older caches,
   so opening the test version never wipes the main app's offline copy (or the other way round) */
/* one version = one coherent set of files: fetched past the browser's HTTP cache, so a new version never
   picks up an old copy of some file (mixed versions were a source of odd behaviour after updates) */
self.addEventListener('install',function(e){e.waitUntil(caches.open(V).then(function(c){return c.addAll(SHELL.map(function(u){return new Request(u,{cache:'reload'})}))}).then(function(){return self.skipWaiting()}))});
/* clears the app files that older versions left on the device (never documents or photos: those are in IndexedDB).
   A version from before the new front end (its cache has no pwa-ui2.js) cannot reload itself at once, so its open pages are
   reopened here: the old screens are gone right after the update. Only the app page, not a page someone is signing on, and
   not while a report is being written (saved in the last 10 minutes, or not known): that page reloads itself when put away */
function busy(){
  if(!indexedDB.databases)return Promise.resolve(true);
  return indexedDB.databases().then(function(ds){return Promise.all(ds.filter(function(d){return /^qc-(offline|forms|online-)/.test(d.name)}).map(function(d){return new Promise(function(res,rej){
    var q=indexedDB.open(d.name);q.onerror=function(){rej(q.error)};
    q.onsuccess=function(){var b=q.result;if(!b.objectStoreNames.contains('docs')){b.close();return res(false)}
      var g=b.transaction('docs').objectStore('docs').getAll();g.onerror=function(){b.close();rej(g.error)};
      g.onsuccess=function(){b.close();var m=JSON.stringify(g.result).match(/"updatedAt":"[^"]+"/g)||[];res(m.some(function(x){return Date.now()-Date.parse(x.slice(13,-1))<6e5}))}}
  })}))}).then(function(a){return a.some(Boolean)}).catch(function(){return true});
}
self.addEventListener('activate',function(e){
  var P=V.replace(/\d+$/,''),old=false;
  e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==V&&k.indexOf(P)===0&&/^\d+$/.test(k.slice(P.length))}).map(function(k){
    return caches.open(k).then(function(c){return c.match('./pwa-ui2.js')}).then(function(hit){if(!hit)old=true;return caches.delete(k)})}))
  }).then(function(){return self.clients.claim()}).then(function(){return old&&busy().then(function(b){return b?[]:self.clients.matchAll({type:'window'})})}).then(function(cs){
    var home=new URL('./',self.location.href).pathname;
    (cs||[]).forEach(function(c){var p=new URL(c.url).pathname;if((p===home||p===home+'index.html')&&c.navigate)c.navigate(c.url).catch(function(){})})}));
});
function idb(){return new Promise(function(res,rej){var r=indexedDB.open('qc-offline',1);
  r.onupgradeneeded=function(){var d=r.result;if(!d.objectStoreNames.contains('docs'))d.createObjectStore('docs',{keyPath:'path'});if(!d.objectStoreNames.contains('blobs'))d.createObjectStore('blobs')};
  r.onsuccess=function(){res(r.result)};r.onerror=function(){rej(r.error)}})}
function blobOf(id){return idb().then(function(d){return new Promise(function(res,rej){var q=d.transaction('blobs','readonly').objectStore('blobs').get(id);q.onsuccess=function(){res(q.result)};q.onerror=function(){rej(q.error)}})})}
self.addEventListener('fetch',function(e){
  var req=e.request;if(req.method!=='GET')return;
  var u=new URL(req.url),m=u.pathname.match(/\/_blob\/([^\/]+)$/);
  if(m&&u.origin===location.origin){
    e.respondWith(blobOf(decodeURIComponent(m[1])).then(function(b){return b?new Response(b,{headers:{'Content-Type':b.type||'image/jpeg','Cache-Control':'no-store'}}):new Response('',{status:404})},function(){return new Response('',{status:500})}));
    return;
  }
  if(u.origin===location.origin){
    e.respondWith(caches.open(V).then(function(c){return c.match(req,{ignoreSearch:true})}).then(function(hit){
      var net=hit?null:fetch(req).then(function(r){if(r&&r.ok&&r.type==='basic'){var c=r.clone();caches.open(V).then(function(ca){ca.put(req,c)})}return r});
      /* app files come from this version's cache, all together; a new version arrives as a new service worker
         (the page then offers to reload). Files not in the cache come from the network. */
      if(hit)return hit;
      return net.catch(function(){return req.mode==='navigate'?caches.match('./index.html'):Response.error()});
    }));
    return;
  }
  if(/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){
    e.respondWith(caches.open(FONTS).then(function(c){return c.match(req).then(function(hit){
      var net=fetch(req).then(function(r){c.put(req,r.clone());return r}).catch(function(){return hit||Response.error()});
      return hit||net;
    })}));
  }
});
/* due-date reminder (8.5): tapping the notification opens / focuses the app */
self.addEventListener('notificationclick',function(e){
  e.notification.close();
  var url=(e.notification.data&&e.notification.data.url)||'./';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(cs){
    for(var i=0;i<cs.length;i++){if(cs[i].focus)return cs[i].focus()}
    return self.clients.openWindow?self.clients.openWindow(url):null;
  }));
});
