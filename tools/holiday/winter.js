// The Date constructor takes calendar fields in the browser's current time zone.
// Recompute it after sleep, navigation and time-zone changes. A preference for
// snow saved before New Year must not silently opt a user in after New Year.
function holidayTimeLeft() {
  return new Date(2027, 0, 1).getTime() - Date.now();
}
function holidayAppearance(saved, inSeason) {
  if (saved === 'off' || saved === 'still' || saved === 'newyear') return saved;
  return inSeason || saved === 'snow-after-2026' ? 'snow' : 'off';
}

// A decorative, inert layer. No changes to native layout or chat contents.
function installHolidayScene({getMode,saveMode,container='#root .home-main-window',onMode}){
  const html=document.documentElement;
  const choices=['snow','still','newyear','off'];
  let saved,active,observer,pending=0,stopped=false,clock=0;
  try{saved=getMode?.();}catch(_){}
  let inSeason=holidayTimeLeft()>0;
  let mode=holidayAppearance(saved,inSeason);
  const style=document.createElement('style');
  style.textContent="%%WINTER_STYLE%%";
  document.head.append(style);
  const root=document.createElement('div');
  root.id='spga-winter';root.inert=true;root.setAttribute('aria-hidden','true');
  root.style.cssText='position:fixed;inset:0;z-index:750;isolation:isolate;pointer-events:none!important;user-select:none;overflow:hidden;contain:strict';
  const shade=root.attachShadow({mode:'open'});
  shade.innerHTML="%%SNOW_SCENE%%";
  const cap=shade.querySelector('.cap'),festoon=shade.querySelector('.festoon'),field=shade.querySelector('.field');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let flakes=0;
  function setCount(count){
    if(count===flakes)return;
    flakes=count;
    const leaves=document.createDocumentFragment();
    let seed=13067;
    const next=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
    for(let i=0;i<count;i++){
      const flake=document.createElement('i');
      const near=i%7===0;
      // Distinct six-point crystals on a light editor, with finer flakes behind.
      const r=near?9.5+next()*3:1.6+next()*2.05;
      const duration=(near?14:22)+next()*11;
      const left=100*((i+.45)*.61803398875%1),drift=(i%2?-1:1)*(18+next()*39);
      flake.style.cssText='left:'+left.toFixed(2)+'%;width:'+r.toFixed(1)+'px;height:'+r.toFixed(1)+'px;opacity:'+
        (near?.83:.36+next()*.42).toFixed(2)+';--drift:'+drift.toFixed(1)+'px;animation-duration:'+duration.toFixed(2)+'s;animation-delay:-'+
        (next()*duration).toFixed(2)+'s';
      leaves.append(flake);
    }
    field.replaceChildren(leaves);
  }
  const size=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
  function update(){
    pending=0;if(stopped)return;
    const home=mode==='off' ? null : document.querySelector(container);
    if(active!==home || refreshObservers){
      active=home;observeFrame(home);
    }
    const r=home?.getBoundingClientRect();
    if(!home || mode==='off' || !r || r.width<250 || r.height<170 || r.bottom<=0 || r.right<=0 || r.top>=innerHeight || r.left>=innerWidth ||
       (home.checkVisibility && !home.checkVisibility({visibilityProperty:true,opacityProperty:true}))){
      root.remove();setCount(0);return;
    }
    if(!root.isConnected)document.body.append(root);
    const x=Math.round(r.left),y=Math.round(r.top);
    const width=Math.round(r.width),height=Math.round(r.height);
    // Most of the cap sits above the frame. At maximum zoom the top edge
    // becomes a 5px dusting so it cannot cover any native header action.
    const capHeight=Math.round(Math.min(30,Math.max(6,y+5),Math.max(15,width*.03)));
    cap.toggleAttribute('hidden',mode==='newyear');
    festoon.toggleAttribute('hidden',mode!=='newyear');
    const rim=mode==='newyear'?festoon:cap;
    rim.style.cssText='left:'+x+'px;top:'+Math.max(0,y-capHeight+5)+'px;width:'+width+'px;height:'+capHeight+'px';
    // This single mask dims interior flakes, leaving the margins lively.
    const safe='radial-gradient(ellipse '+Math.round(width*.77)+'px '+Math.round(height*.84)+'px at '+
      Math.round(r.left+width/2)+'px '+Math.round(r.top+height/2)+'px,#0004 0%,#0005 52%,#0009 72%,#000 100%)';
    field.style.maskImage=safe;field.style.webkitMaskImage=safe;
    const motion=mode==='snow' && !reduced.matches && !document.hidden && !document.fullscreenElement;
    root.hidden=!!document.fullscreenElement || document.hidden;
    setCount(motion?Math.max(26,Math.min(116,Math.round(innerWidth*innerHeight/14700))):0);
    field.hidden=!motion;
  }
  function schedule(){if(!stopped && !pending && (mode!=='off' || refreshObservers))pending=requestAnimationFrame(update);}
  const publish=()=>{
    html.dataset.spgaChristmas=mode;
    onMode?.(mode);
    window.dispatchEvent(new Event('spga:winter-state'));
    schedule();
  };
  function checkClock(){
    if(stopped)return;
    clearTimeout(clock);
    const left=holidayTimeLeft();
    // A single bounded timeout avoids the browser's 32-bit delay limit.
    // A visible tab can also change time zones without being reloaded.
    if(left>0)clock=setTimeout(checkClock,Math.min(left,3600000));
    if(inSeason===(left>0))return;
    inSeason=left>0;
    mode=holidayAppearance(saved,inSeason);
    if(mode!=='snow'){setCount(0);field.hidden=true;}
    if(mode==='off')root.remove();
    refreshObservers=true;
    publish();
  }
  function select(next){
    if(stopped || !choices.includes(next))return;
    checkClock();
    if(next===mode)return;
    saved=next==='snow' && !inSeason?'snow-after-2026':next;
    mode=next;refreshObservers=true;
    try{saveMode?.(saved);}catch(_){}
    publish();
  }
  function preference(e){
    if(!e.isTrusted)return;
    const path=e.composedPath();
    const button=path.find(n=>n?.matches?.('button[data-spga-winter-mode]'));
    if(!button || button.disabled || !button.closest('dialog[open] [data-pane=general]:not([hidden])') ||
       button.getRootNode().host!==document.getElementById('st-favorites-curator'))return;
    select(button.dataset.spgaWinterMode);
  }
  const events=['resize','pageshow','spga:layout-change','scroll'];
  const docEvents=['visibilitychange','fullscreenchange'];
  for(const key of events)window.addEventListener(key,schedule,{passive:true});
  function visibility(){
    checkClock();
    // A background tab can suspend requestAnimationFrame before the next
    // callback. Stop the CSS animation while this event is still executing.
    if(document.hidden || document.fullscreenElement){
      root.hidden=true;field.hidden=true;setCount(0);
    }else schedule();
  }
  for(const key of docEvents)document.addEventListener(key,visibility);
  document.addEventListener('click',preference,true);
  window.addEventListener('focus',checkClock);
  window.addEventListener('pageshow',checkClock);
  function motionChanged(){
    window.dispatchEvent(new Event('spga:winter-state'));
    schedule();
  }
  reduced.addEventListener('change',motionChanged);
  window.visualViewport?.addEventListener('resize',schedule);
  // Once mounted, watch only the window and its ancestors. No mutation
  // records are allocated for messages, the composer or animated stickers.
  let refreshObservers=true;
  function observeFrame(home){
    refreshObservers=false;observer.disconnect();size?.disconnect();
    if(mode==='off')return;
    if(!home){
      observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','id']});
      return;
    }
    size?.observe(home);if(home.parentElement)size?.observe(home.parentElement);
    for(let node=home;node;node=node.parentElement){
      observer.observe(node,{childList:node!==home,attributes:true,
        attributeFilter:['style','class','hidden','id','data-spga-dock-kind']});
    }
  }
  observer=new MutationObserver(records=>{
    if(stopped || mode==='off')return;
    if(active){
      if(records.some(record=>record.type==='childList'))refreshObservers=true;
      schedule();return;
    }
    // Perform discovery only for nodes that could introduce the frame.
    for(const record of records){
      const nodes=record.type==='attributes'?[record.target]:record.addedNodes;
      for(const node of nodes){
        if(node.nodeType===1 && (node.matches(container) || node.querySelector(container))){
          schedule();return;
        }
      }
    }
  });
  const dispose=()=>{
    if(stopped)return;
    stopped=true;cancelAnimationFrame(pending);clearTimeout(clock);
    window.removeEventListener('focus',checkClock);
    window.removeEventListener('pageshow',checkClock);
    root.remove();style.remove();size?.disconnect();observer.disconnect();
    reduced.removeEventListener('change',motionChanged);
    for(const key of events)window.removeEventListener(key,schedule);
    for(const key of docEvents)document.removeEventListener(key,visibility);
    window.visualViewport?.removeEventListener('resize',schedule);
    document.removeEventListener('click',preference,true);
    window.removeEventListener('spga:legacy-conflict',dispose);
    window.removeEventListener('pagehide',pageLeaving);
    delete html.dataset.spgaChristmas;
  };
  window.addEventListener('spga:legacy-conflict',dispose,{once:true});
  function pageLeaving(e){if(!e.persisted)dispose();}
  window.addEventListener('pagehide',pageLeaving);
  publish();
  checkClock();
  return {select,dispose};
}
