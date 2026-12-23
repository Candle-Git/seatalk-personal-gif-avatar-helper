// Preview buttons render local pixels only. They never start workers, animate
// independently, or duplicate decoded GIFs. Cache the gallery between edits.
const pinHit=$('#pinHit'),pinPanel=$('#pinPanel'),pinMotion=$('#pinMotion'),frameMotion=$('#frameMotion');
const pinHandle=$('#pinHandle'),pinRotate=$('#pinRotate');
const flipX=$('#pinFlipX'),flipY=$('#pinFlipY');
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
function renderTools(){
  for(const b of all('[data-pin]')){
    const thumb=b.querySelector('canvas');
    if(!thumb)continue;
    const c=thumb.getContext('2d');
    c.save();c.scale(thumb.width/800,thumb.width/800);
    art.decor.drawPin(c,{id:b.dataset.pin,size:96,x:400,y:400,angle:0,moving:false},0);c.restore();
  }
  for(const b of all('[data-fx]')){
    const thumb=b.querySelector('canvas');
    art.decor.effectIcon(thumb.getContext('2d'),b.dataset.fx);
  }
}
renderTools();
function newPin(id,moving=!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
  return art.decor.placePin({id,x:400,y:162,size:id==='hat'?49:41,angle:id==='hat'?-7:0,moving});
}
function setTray(name){
  $('.workbench').dataset.tray=name;
  for(const b of all('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===name));
}
for(const b of all('[data-tool]'))b.onclick=()=>setTray(b.dataset.tool);
function positionGrips(){
  const p=draft?.pin;
  if(!p || pinHit.hidden || drag?.pin)return;
  // Prefer opposite corners. If a corner is cropped, keep the controls
  // inside the preview and leave room in the middle to drag the pin back.
  const side=frame.clientWidth,box=art.decor.pinBox(p),a=p.angle*Math.PI/180;
  const corners=[];
  for(const [u,v] of [[1,1],[-1,-1],[-1,1],[1,-1]]){
    const dx=u*box.width/2,dy=v*box.height/2;
    const x=(p.x+dx*Math.cos(a)-dy*Math.sin(a))*side/800;
    const y=(p.y+dy*Math.cos(a)+dx*Math.sin(a))*side/800;
    if(Math.min(x,y,side-x,side-y)>=12 && Math.hypot(dx,dy)*side/800>=23)corners.push({u,v,x,y});
  }
  const resize=corners[0],rotate=resize && corners.find(q=>Math.hypot(q.x-resize.x,q.y-resize.y)>=26);
  for(const [grip,q] of [[pinHandle,resize],[pinRotate,rotate]]){
    grip.hidden=!q;
    if(!q)continue;
    grip.style.left=q.u>0?'100%':'0';
    grip.style.top=q.v>0?'100%':'0';
    grip.style.transform='translate(-50%,-50%) rotate('+(grip===pinRotate?-p.angle:q.u===q.v?0:90)+'deg)';
  }
}
// Moving the grips may affect layout. Keep those writes out of the
// ResizeObserver callback when switching between a bare photo and a pin.
let gripRaf=0;
const gripObserver=window.ResizeObserver?new ResizeObserver(()=>{
  if(!gripRaf && draft?.pin)gripRaf=requestAnimationFrame(()=>{
    gripRaf=0;positionGrips();
  });
}):null;
gripObserver?.observe(frame);
function syncAdornment(){
  const pin=draft.pin;
  $('[data-tool=borders]').toggleAttribute('data-active',border!=='plain');
  $('[data-tool=motion]').toggleAttribute('data-active',effect!=='none');
  $('[data-tool=pins]').toggleAttribute('data-active',!!pin);
  pinMotion.disabled=pinPanel.hidden=pinHit.hidden=!pin;
  frameMotion.disabled=border==='plain';
  frameMotion.setAttribute('aria-checked',String(!frameMotion.disabled && !!draft.frameMotion));
  pinMotion.setAttribute('aria-checked',String(!!pin?.moving));
  for(const b of all('[data-pin]'))b.setAttribute('aria-pressed',String(b.dataset.pin===(pin?.id||'none')));
  if(!pin)return;
  const box=art.decor.pinBox(pin);
  pinHit.style.cssText='left:'+pin.x/8+'%;top:'+pin.y/8+'%;width:'+box.width/8+'%;height:'+box.height/8+
    '%;transform:translate(-50%,-50%) rotate('+pin.angle+'deg)';
  $('#pinSize').value=pin.size;$('#pinAngle').value=pin.angle;
  $('#pinPercent').value=pin.size+'%';$('#pinDegrees').value=pin.angle+'°';
  flipX.setAttribute('aria-pressed',String(pin.flipX));
  flipY.setAttribute('aria-pressed',String(pin.flipY));
  positionGrips();
}
function adjustPin(change){
  if(!canEdit() || !draft?.pin)return;
  const next=art.decor.placePin({...draft.pin,...change});
  if(['x','y','angle','size','moving','flipX','flipY'].every(key=>next[key]===draft.pin[key]))return;
  draft.pin=next;redraw();
}
frameMotion.onclick=()=>{
  if(!canEdit() || !draft || border==='plain')return;
  draft.frameMotion=!draft.frameMotion;redraw();
};
pinMotion.onclick=()=>adjustPin({moving:!draft?.pin?.moving});
$('#pinSize').oninput=e=>adjustPin({size:Number(e.target.value)});
$('#pinAngle').oninput=e=>adjustPin({angle:Number(e.target.value)});
flipX.onclick=()=>{if(draft?.pin)adjustPin(art.decor.flipPin(draft.pin,'flipX'));};
flipY.onclick=()=>{if(draft?.pin)adjustPin(art.decor.flipPin(draft.pin,'flipY'));};
$('#pinTurn').onclick=()=>{if(draft?.pin)adjustPin({angle:(draft.pin.angle+90)%360});};
$('#pinReset').onclick=()=>{
  if(draft?.pin)adjustPin(newPin(draft.pin.id,draft.pin.moving));
};
function choosePin(id){
  if(!canEdit() || !draft || id===(draft.pin?.id||'none'))return;
  draft.pin=id==='none'?null:draft.pin?{...draft.pin,id}:newPin(id);
  drag=null;
  delete pinHit.dataset.drag;
  redraw();
}
for(const b of all('[data-pin]'))b.onclick=()=>choosePin(b.dataset.pin);
function pointerPosition(e){
  const r=frame.getBoundingClientRect();
  return {x:(e.clientX-r.left)*800/r.width,y:(e.clientY-r.top)*800/r.height};
}
frame.onpointerdown=e=>{
  if(e.button!==0 || drag || !canEdit() || !draft)return;
  const pin=draft.pin && pinHit.contains(e.target)?draft.pin:null;
  const mode=pinRotate.contains(e.target)?'rotate':pinHandle.contains(e.target)?'resize':'move';
  const point=pointerPosition(e);
  frame.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,...point,left:draft.x,top:draft.y,pin,mode};
  if(pin){
    e.preventDefault();pinHit.focus({preventScroll:true});
    pinHit.dataset.drag=mode;
  }
};
frame.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const {pin,mode}=drag,point=pointerPosition(e);
  const dx=point.x-drag.x,dy=point.y-drag.y;
  if(!pin)return move(drag.left+dx,drag.top+dy);
  if(mode==='rotate'){
    if(Math.hypot(point.x-pin.x,point.y-pin.y)<8)return;
    const delta=Math.atan2(point.y-pin.y,point.x-pin.x)-Math.atan2(drag.y-pin.y,drag.x-pin.x);
    adjustPin({angle:Math.round(pin.angle+delta*180/Math.PI)});
  }else if(mode==='resize'){
    const delta=Math.hypot(point.x-pin.x,point.y-pin.y)-Math.hypot(drag.x-pin.x,drag.y-pin.y);
    adjustPin({size:Math.round(pin.size+delta/(4*Math.hypot(1,.58)))});
  }else adjustPin({x:pin.x+dx,y:pin.y+dy});
};
frame.onpointercancel=frame.onlostpointercapture=frame.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return;
  drag=null;delete pinHit.dataset.drag;
  positionGrips();
  if(draft && canEdit() && !preview && !renderJob)redraw();
};
frame.onkeydown=e=>{
  if(!canEdit() || !draft)return;
  const step=e.shiftKey?16:4;
  const key={ArrowUp:[0,-step],ArrowDown:[0,step],ArrowLeft:[-step,0],ArrowRight:[step,0]}[e.key];
  const p=e.target===pinHit?draft.pin:null;
  if(key){
    e.preventDefault();e.stopPropagation();
    if(p)adjustPin({x:p.x+key[0],y:p.y+key[1]});
    else move(draft.x+key[0],draft.y+key[1]);
  }else if(p && ['-','=','+','Delete','Backspace'].includes(e.key)){
    e.preventDefault();e.stopPropagation();
    if(e.key.length>1){choosePin('none');frame.focus({preventScroll:true});}
    else adjustPin({size:p.size+(e.key==='-'?-1:1)*(e.shiftKey?5:1)});
  }
};
