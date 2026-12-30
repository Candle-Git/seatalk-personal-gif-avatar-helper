// Use the browser's local calendar. A time-zone city approximates a hemisphere,
// not a location. Fixed offsets and unknown zones use northern seasons.
function southernZone(zone){
  if(typeof zone!=='string')return false;
  const [area,city]=zone.split('/');
  if(area==='Australia' || area==='Antarctica')return true;
  const south={
    Africa:'Blantyre Brazzaville Bujumbura Dar_es_Salaam Gaborone Harare Johannesburg Kigali Kinshasa Luanda Lubumbashi Lusaka Maputo Maseru Mbabane Nairobi Windhoek',
    America:'Araguaina Argentina Asuncion Bahia Belem Buenos_Aires Campo_Grande Catamarca Cordoba Coyhaique Cuiaba Eirunepe Fortaleza Guayaquil Jujuy La_Paz Lima Maceio Manaus Mendoza Montevideo Noronha Porto_Acre Porto_Velho Punta_Arenas Recife Rio_Branco Rosario Santarem Santiago Sao_Paulo',
    Asia:'Dili Jakarta Jayapura Makassar Pontianak Ujung_Pandang',
    Atlantic:'South_Georgia St_Helena Stanley',
    Indian:'Antananarivo Chagos Christmas Cocos Comoro Kerguelen Mahe Mauritius Mayotte Reunion',
    Pacific:'Apia Auckland Bougainville Chatham Easter Efate Enderbury Fakaofo Fiji Funafuti Galapagos Gambier Guadalcanal Kanton Marquesas Nauru Niue Norfolk Noumea Pago_Pago Pitcairn Port_Moresby Rarotonga Samoa Tahiti Tongatapu Wallis',
    Brazil:'Acre DeNoronha East West', Chile:'Continental EasterIsland'
  };
  return area==='NZ' || area==='NZ-CHAT' ||
    (Object.hasOwn(south,area) && south[area].split(' ').includes(city));
}
function localSeason(date,zone){
  if(zone===undefined){
    try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone;}catch(_){}
  }
  const quarter=Math.floor((date.getMonth()+1)/3);
  return ['winter','spring','summer','autumn'][(quarter+(southernZone(zone)?2:0))%4];
}
function scenePreference(value){
  // Older versions stored a single Christmas mode. Keep intentional choices
  // without ever rewriting them when a window opens or the date changes.
  if(value==='still')return {choice:'winter',still:true};
  if(value==='snow-after-2026')return {choice:'winter',still:false};
  const item=typeof value==='string' && /^(still:)?(auto|spring|summer|autumn|winter|newyear|off)$/.exec(value);
  return {choice:item?item[2]:'auto',still:!!item?.[1]};
}
function resolveScene(preference,date=new Date(Date.now()),zone){
  const scene=preference.choice==='auto'?localSeason(date,zone):preference.choice;
  const christmas=scene==='winter' && date.getMonth()===11;
  return {scene,hat:scene==='newyear'?'newyear':christmas?(preference.still?'still':'snow'):'off'};
}

// A decorative, inert layer. No changes to native layout or chat contents.
function installHolidayScene({getMode,saveMode,container='#root .home-main-window',onMode}){
  const html=document.documentElement;
  const choices=['auto','spring','summer','autumn','winter','newyear','off'];
  let saved,active,observer,pending=0,stopped=false,clock=0,unsaved=false;
  try{saved=getMode?.();}catch(_){}
  const preferenceState=scenePreference(saved);
  let mode,hat;
  const style=document.createElement('style');
  style.textContent="%%WINTER_STYLE%%";
  document.head.append(style);
  const root=document.createElement('div');
  root.id='spga-winter';root.inert=true;root.setAttribute('aria-hidden','true');
  root.style.cssText='position:fixed;inset:0;z-index:750;isolation:isolate;pointer-events:none!important;user-select:none;overflow:hidden;contain:strict';
  const shade=root.attachShadow({mode:'open'});
  shade.innerHTML="%%SNOW_SCENE%%";
  const cap=shade.querySelector('.cap'),festoon=shade.querySelector('.festoon');
  const terrace=shade.querySelector('.terrace'),kite=shade.querySelector('.kite'),field=shade.querySelector('.field');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let particles='';
  function setCount(count){
    const key=mode+':'+count;
    if(key===particles)return;
    particles=key;
    const leaves=document.createDocumentFragment();
    let seed=13067;
    const next=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
    for(let i=0;i<count;i++){
      const flake=document.createElement('i');
      const left=100*((i+.45)*.61803398875%1);
      const near=i%7===0;
      const winter=mode==='winter',spring=mode==='spring',summer=mode==='summer';
      const r=winter?(near?9.5+next()*3:1.6+next()*2.05):
        summer?8+next()*17:spring?13+next()*11:10+next()*9;
      const duration=(winter?(near?14:22):summer?16:spring?17:19)+next()*11;
      const drift=winter?18+next()*39:summer?20+next()*28:spring?65+next()*75:38+next()*48;
      const opacity=winter?(near?.83:.36+next()*.42):.48+next()*.38;
      const sign=spring?1:i%2?-1:1;
      flake.style.cssText='left:'+left.toFixed(2)+'%;width:'+r.toFixed(1)+'px;height:'+r.toFixed(1)+'px;opacity:'+
        opacity.toFixed(2)+';--drift:'+(sign*drift).toFixed(1)+'px;animation-duration:'+duration.toFixed(2)+'s;animation-delay:-'+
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
    root.dataset.scene=mode;
    cap.toggleAttribute('hidden',mode!=='winter');
    festoon.toggleAttribute('hidden',mode!=='newyear');
    terrace.hidden=!['spring','summer','autumn'].includes(mode) || y<9;
    const rim=mode==='newyear'?festoon:mode==='winter'?cap:terrace;
    const top=rim===terrace?Math.min(44,y+2):capHeight;
    rim.style.cssText='left:'+x+'px;top:'+Math.max(0,y-top+(rim===terrace?2:5))+'px;width:'+width+'px;height:'+top+'px';
    // A kite only uses spare space outside the chat. A side panel can occupy
    // the right margin, so prefer free space to the left of the home window.
    const room=Math.max(0,Math.min(108,x-26));
    kite.toggleAttribute('hidden',mode!=='spring'||room<48);
    kite.style.cssText='width:'+room+'px;left:'+Math.round((x-room)/2)+'px;top:'+Math.round(Math.max(14,y+height*.08))+'px';
    // A feathered mask lets the margins carry the color. Keep text legible
    // even when the chat fills the entire viewport.
    const safe='radial-gradient(ellipse '+Math.round(width*.77)+'px '+Math.round(height*.84)+'px at '+
      Math.round(r.left+width/2)+'px '+Math.round(r.top+height/2)+'px,#0002 0%,#0003 49%,#0007 70%,#000 99%)';
    field.style.maskImage=safe;field.style.webkitMaskImage=safe;
    const motion=mode!=='newyear' && !preferenceState.still && !reduced.matches && !document.hidden && !document.fullscreenElement;
    root.hidden=!!document.fullscreenElement || document.hidden;
    root.toggleAttribute('data-still',!motion);
    const pixels=innerWidth*innerHeight;
    const count=mode==='winter'?Math.max(26,Math.min(116,Math.round(pixels/14700))):
      Math.max(10,Math.min(50,Math.round(pixels/(mode==='summer'?32000:42000))));
    setCount(motion?count:0);
    field.hidden=!motion;
  }
  function schedule(){if(!stopped && !pending && (mode!=='off' || refreshObservers))pending=requestAnimationFrame(update);}
  function publish(){
    html.dataset.spgaChristmas=hat;
    html.dataset.spgaScene=mode;
    html.dataset.spgaSceneMode=preferenceState.choice;
    html.toggleAttribute('data-spga-scene-still',preferenceState.still);
    html.toggleAttribute('data-spga-scene-unsaved',unsaved);
    if(mode==='off' || preferenceState.still || reduced.matches){
      field.hidden=true;setCount(0);root.setAttribute('data-still','');
    }
    if(mode==='off')root.remove();
    onMode?.(mode,preferenceState);
    window.dispatchEvent(new Event('spga:winter-state'));
    schedule();
  }
  function checkClock(force=false){
    if(stopped)return;
    clearTimeout(clock);
    const now=new Date(Date.now());
    const next=resolveScene(preferenceState,now);
    // A single bounded timer covers midnight, daylight saving and a time-zone
    // change in a foreground tab. Background tabs resume on visibilitychange.
    if(!document.hidden && ['auto','winter'].includes(preferenceState.choice)){
      const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
      clock=setTimeout(checkClock,Math.max(1,Math.min(3600000,midnight-now)));
    }
    if(force!==true && mode===next.scene && hat===next.hat)return;
    mode=next.scene;hat=next.hat;refreshObservers=true;
    publish();
  }
  function select(next){
    if(stopped)return;
    if(next==='motion'){
      if(mode==='off' || mode==='newyear' || reduced.matches)return;
      preferenceState.still=!preferenceState.still;
    }else{
      if(!choices.includes(next) || next===preferenceState.choice)return;
      preferenceState.choice=next;
    }
    try{
      saveMode?.((preferenceState.still?'still:':'')+preferenceState.choice);
      unsaved=false;
    }catch(_){unsaved=true;}
    checkClock(true);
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
    publish();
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
    delete html.dataset.spgaScene;
    delete html.dataset.spgaSceneMode;
    delete html.dataset.spgaSceneStill;
    delete html.dataset.spgaSceneUnsaved;
  };
  window.addEventListener('spga:legacy-conflict',dispose,{once:true});
  function pageLeaving(e){if(!e.persisted)dispose();}
  window.addEventListener('pagehide',pageLeaving);
  checkClock(true);
  return {select,dispose};
}
