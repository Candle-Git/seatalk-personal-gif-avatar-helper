// Preview buttons render local pixels only. They never start workers, animate
// independently, or duplicate decoded GIFs. Cache the gallery between edits.
const frameMotion=$('#frameMotion');
let swatchKey='',swatchTimer;
function renderBorderChoices(){
  clearTimeout(swatchTimer);
  if(!draft || !canEdit())return;
  const {source,zoom,x,y}=draft;
  const thumbKey=[zoom,x,y].join('/');
  if(swatchKey===thumbKey)return;
  swatchKey=thumbKey;
  const old=art.geometry(draft);
  for(const b of all('[data-border]')){
    const thumb=b.querySelector('canvas');
    const s={source,border:b.dataset.border,fx:'none',frameMotion:false,x,y,zoom};
    const geo=art.geometry(s);
    s.x*=geo.width/old.width;s.y*=geo.height/old.height;
    const render=art.scene(s,thumb.width);
    render(thumb.getContext('2d'),.16,0);
  }
}
for(const b of all('[data-fx]')){
  const thumb=b.querySelector('canvas');
  art.decor.effectIcon(thumb.getContext('2d'),b.dataset.fx);
}
function setTray(name){
  $('.workbench').dataset.tray=name;
  for(const b of all('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===name));
}
for(const b of all('[data-tool]'))b.onclick=()=>setTray(b.dataset.tool);
function syncTools(){
  $('[data-tool=borders]').toggleAttribute('data-active',border!=='plain');
  $('[data-tool=motion]').toggleAttribute('data-active',effect!=='none');
  frameMotion.disabled=border==='plain';
  frameMotion.setAttribute('aria-checked',String(!frameMotion.disabled && !!draft.frameMotion));
}
frameMotion.onclick=()=>{
  if(!canEdit() || !draft || border==='plain')return;
  draft.frameMotion=!draft.frameMotion;redraw();
};

// The entire preview is one crop target. Keep the drag in logical image units.
frame.onpointerdown=e=>{
  if(e.button!==0 || drag || !canEdit() || !draft)return;
  const {width,height}=frame.getBoundingClientRect();
  if(!width || !height)return;
  frame.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:draft.x,top:draft.y,width,height};
};
frame.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  move(drag.left+(e.clientX-drag.x)*800/drag.width,
       drag.top+(e.clientY-drag.y)*800/drag.height);
};
frame.onpointercancel=frame.onlostpointercapture=frame.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return;
  drag=null;
  if(draft && canEdit() && !preview && !renderJob)redraw();
};
frame.onkeydown=e=>{
  if(!canEdit() || !draft || drag || e.altKey || e.ctrlKey || e.metaKey)return;
  const step=e.shiftKey?16:4;
  const delta={ArrowUp:[0,-step],ArrowDown:[0,step],ArrowLeft:[-step,0],ArrowRight:[step,0]}[e.key];
  if(!delta)return;
  e.preventDefault();e.stopPropagation();
  move(draft.x+delta[0],draft.y+delta[1]);
};
