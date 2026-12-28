/* P2-13 (usability review 14 Dec): swipe a list card with one thumb — left and right each run one action.
   QCSwipe.attach(node, {left:{label, run}, right:{label, run}}) → a wrapper holding node, the action shown under it
   while it moves. Touch / pen only (a mouse keeps clicking and selecting text); the page still scrolls up and down
   (touch-action: pan-y). Past the threshold the action runs; otherwise the card slides back. A swipe is never a tap:
   the click that follows it is cancelled. The same actions must also exist as buttons (callers add them). */
(function(){
  'use strict';
  if(window.QCSwipe)return;
  var TH=0.32,MIN=72;   /* share of the card's width (at least MIN px) that commits */
  function attach(node,acts){
    acts=acts||{};if(!acts.left&&!acts.right)return node;
    var wrap=document.createElement('div');wrap.className='qs-wrap';
    var bg=document.createElement('div');bg.className='qs-bg';bg.setAttribute('aria-hidden','true');
    var lr=document.createElement('span');lr.className='qs-r';lr.textContent=acts.right?acts.right.label:'';   /* shown when moving right */
    var ll=document.createElement('span');ll.className='qs-l';ll.textContent=acts.left?acts.left.label:'';     /* shown when moving left */
    bg.append(lr,ll);wrap.append(bg,node);node.classList.add('qs-card');
    var x0=0,y0=0,dx=0,id=null,on=false,moved=false,lock='';
    function set(v){node.style.transform=v?'translateX('+v+'px)':'';wrap.classList.toggle('qs-goR',v>0);wrap.classList.toggle('qs-goL',v<0);
      var w=wrap.clientWidth||1,k=Math.min(1,Math.abs(v)/Math.max(MIN,w*TH));wrap.style.setProperty('--qs-k',String(k));wrap.classList.toggle('qs-arm',k>=1)}
    function end(commit){var w=wrap.clientWidth||1,lim=Math.max(MIN,w*TH),a=dx>=lim?acts.right:dx<=-lim?acts.left:null;
      on=false;id=null;node.classList.remove('qs-drag');set(0);wrap.classList.remove('qs-goR','qs-goL','qs-arm');
      if(commit&&a&&a.run){try{if(navigator.vibrate)navigator.vibrate(12)}catch(e){}a.run()}}
    node.addEventListener('pointerdown',function(e){if(e.pointerType==='mouse'||on)return;on=true;id=e.pointerId;x0=e.clientX;y0=e.clientY;dx=0;moved=false;lock=''});
    node.addEventListener('pointermove',function(e){if(!on||e.pointerId!==id)return;var mx=e.clientX-x0,my=e.clientY-y0;
      if(!lock){if(Math.abs(mx)<8&&Math.abs(my)<8)return;lock=Math.abs(mx)>Math.abs(my)?'x':'y';if(lock==='x'){moved=true;node.classList.add('qs-drag');try{node.setPointerCapture(id)}catch(x){}}}
      if(lock!=='x')return;
      if((mx>0&&!acts.right)||(mx<0&&!acts.left))mx=mx/4;   /* no action that way: resist */
      dx=mx;set(mx);e.preventDefault()});
    node.addEventListener('pointerup',function(e){if(!on||e.pointerId!==id)return;end(lock==='x')});
    node.addEventListener('pointercancel',function(e){if(!on||e.pointerId!==id)return;dx=0;end(false)});
    node.addEventListener('click',function(e){if(moved){e.preventDefault();e.stopPropagation();moved=false}},true);
    return wrap}
  window.QCSwipe={attach:attach};
})();
