// Preview the same square composition while preparing an exact PNG or GIF.
// Each edit invalidates the previous preview, including an active Worker.
const MAX_BYTES=2000000, PERIOD=4320;
const sleep=()=>new Promise(resolve=>setTimeout(resolve,0));
async function validate(file) {
  if(!file||file.size>24*1024*1024)throw Error('请选择小于 24 MB 的图片。');
  const a=new Uint8Array(await file.slice(0,32).arrayBuffer());
  const type=String.fromCharCode(...a);
  const png=type.startsWith('\x89PNG\r\n\x1A\n');
  const jpg=a[0]===255&&a[1]===216&&a[2]===255;
  const webp=type.startsWith('RIFF')&&type.slice(8,12)==='WEBP';
  if(!jpg&&!png&&!webp)throw Error('请用 JPG、PNG 或 WebP 图片。');
  if(png&&a.length>=24){
    const h=new DataView(a.buffer);
    if(h.getUint32(16)*h.getUint32(20)>48000000)throw Error('图片太大，请先缩小到 4800 万像素以内。');
  }
  return file.slice(0,file.size,jpg?'image/jpeg':png?'image/png':'image/webp');
}
function snapshot(scene,side,t) {
  const canvas=art.canvas(side);
  scene(canvas.getContext('2d'),t);
  return canvas;
}
const check=signal=>{if(signal.aborted)throw signal.reason||new DOMException('Cancelled','AbortError');};
async function makeGif(s,signal,progress,plan) {
  const profiles=plan
    ? [512,448,384,320,256,208,160,128,96,80].filter(side=>side*side*plan.steps.length<=16777216)
      .map(side=>[side,plan.steps.length])
    : [[512,72],[448,54],[384,48],[320,36],[256,27],[208,24]];
  for(const [side,count] of profiles){
    check(signal);
    if(side!==profiles[0][0])progress(0,'compress');
    const render=art.scene(s,side);
    const surface=art.canvas(side);
    const c=surface.getContext('2d',{alpha:false,willReadFrequently:true});
    const frames=[];
    try{
      for(let k=0;k<count;k++){
        check(signal);
        const step=plan?.steps[k];
        render(c,step?.phase??k/count,step?.index);
        frames.push(c.getImageData(0,0,side,side).data);
        if(k%4===0){progress(.43*k/count);await sleep();}
      }
      const blob=await localStudio.encodeAvatarGif({width:side,height:side,frames,
        delay:plan?plan.steps.map(step=>step.delay):PERIOD/count,signal,maxBytes:MAX_BYTES,
        onProgress:p=>progress(.43+.57*p)});
      check(signal);
      if(blob.size>0&&blob.size<MAX_BYTES)return {blob,side,count};
    }catch(error){
      if(error.message!=='GIF_TOO_LARGE')throw error;
    }finally{surface.width=0;}
  }
  throw Error('GIF_TOO_LARGE');
}
async function makePng(s,signal,progress) {
  check(signal);
  progress(.3,'生成 PNG');
  const side=640;
  const canvas=snapshot(art.scene(s,side),side,0);
  const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
  check(signal);
  if(!blob||blob.type!=='image/png'||!blob.size||blob.size>=MAX_BYTES)throw Error('PNG 生成失败，请更换图片后重试。');
  return {blob,side};
}
const ctx=canvas.getContext('2d');
const thumb=all('.mini canvas');
function releaseDraft(){
  wardrobe.reset();
  if(draft){
    const source=draft.source;
    for(const layer of source.motion?.frames||[source.layer])layer.width=0;
  }
  draft=drag=null;
  swatchKey='';clearTimeout(swatchTimer);
  for(const thumb of all('.borders canvas'))thumb.width=thumb.width;
}
function redraw(){
  if(!canEdit() || !draft)return;
  cancelWork();releasePreview();
  if(prepared)notify();
  const k=serial;
  draft.border=border;
  draft.fx=['visible','bold'].includes(effect)?'snow':effect;
  draft.snowStyle=effect==='bold'?'bold':'visible';
  const geom=art.geometry(draft);
  draft.x=geom.x;draft.y=geom.y;
  const motion=draft.source.motion;
  const still=art.isPng(draft);
  syncTools();
  if(!swatchKey)renderBorderChoices();
  else{clearTimeout(swatchTimer);swatchTimer=setTimeout(renderBorderChoices,160);}
  const original=effect==='none' && border==='plain' && draft.zoom===100 && !draft.x && !draft.y;
  const unchanged=original && ['current','sticker'].includes(draft.origin);
  const reuse=original && motion && (unchanged || fromFavorite || draft.direct);
  note.textContent=details();
  button.textContent=action;
  for(const x of all('[data-border]'))x.setAttribute('aria-pressed',String(x.dataset.border===border));
  for(const x of all('[data-fx]'))x.setAttribute('aria-pressed',String(x.dataset.fx===effect));
  $('#zoom').min=draft.source.hasTransparency && !motion?'50':'100';$('#zoom').value=draft.zoom;
  $('#scale').textContent=draft.zoom+'%';
  $('#editing').hidden=false;
  wardrobe.sync();
  frame.tabIndex=0;frame.title=t('拖动或按方向键调整构图','Drag or use arrow keys to frame the photo');
  const plan=motion?studioMotionPlan(draft.source,art.overlayMoves(draft)?'animated':'none'):null;
  const scene=art.scene({...draft},canvas.width);
  let last=-100;
  const start=performance.now();
  function render(now){
    if(!guard(k) || preview)return;
    if(now-last>=(plan?16:49)){
      last=now;
      if(plan){
        let elapsed=(now-start)%plan.duration;
        const step=plan.steps.find(part=>(elapsed-=part.delay)<0)||plan.steps[0];
        scene(ctx,step.phase,step.index);
      }else scene(ctx,(now%PERIOD)/PERIOD);
      for(const c of thumb){
        const mini=c.getContext('2d');
        if(still)mini.clearRect(0,0,c.width,c.height);
        mini.imageSmoothingQuality='high';mini.drawImage(canvas,0,0,c.width,c.height);
      }
    }
    if(!still)raf=requestAnimationFrame(render);
  }
  render(start);
  info.textContent=t('正在准备预览…','Preparing preview…');
  progress.value=0;progress.hidden=false;
  if(drag)return;
  delay=setTimeout(async()=>{
    if(!guard(k))return;
    const job=renderJob=new AbortController();
    try{
      if(reuse){
        // Switching back to the original must not add a second sticker or
        // re-encode an unchanged GIF. A current avatar is preview-only.
        await display(draft.bytes,k,'image/gif',{direct:fromFavorite,unchanged});
        return;
      }
      const {blob}=await (still?makePng:makeGif)({...draft},job.signal,(v,stage)=>{
        if(!guard(k))return;
        progress.value=v;
        if(stage==='compress')info.textContent=t('正在压缩至 2 MB 以内…','Fitting the GIF under 2 MB…');
      },plan);
      if(!guard(k))return;
      const bytes=new Uint8Array(await blob.arrayBuffer());
      await display(bytes,k,still?'image/png':'image/gif',{edited:true,unchanged});
    }catch(error){
      if(job.signal.aborted || !guard(k))return;
      trace(error?.message==='GIF_TOO_LARGE'?'TOO_LARGE':'RENDER_FAILED');
      progress.hidden=true;info.textContent='';
      notify(error?.message==='GIF_TOO_LARGE'?
        t('动图仍超过 2 MB，请换一段更短的 GIF。','The result is still over 2 MB. Choose a shorter GIF.'):
        still?t('图片生成失败，请重新选择。','Could not create the PNG. Choose a photo again.'):
        t('动图生成失败，请调整特效或换张图片。','Could not render a GIF. Change the effect or photo.'),'warn');
    }finally{if(renderJob===job)renderJob=null;}
  },reuse?0:still?75:220);
}
function pickFile(){
  if(!canEdit() || fromFavorite)return;
  try{input.value='';input.click();}
  catch(_){show();notify(t('请点「本地选图」选择照片。','Choose an image from your device.'),'warn');}
}
function currentSourceWarning(error,received){
  if(error?.message==='GROUP_MOSAIC')return t(
    '群头像是多张图片的拼图。请点「本地选图」选择一张原图。',
    'This group avatar is a collage. Choose a single image from your device.');
  if(error?.message==='NO_ORIGINAL')return t(
    '暂时无法核对群头像。请等头像加载后重试，或点「本地选图」。',
    'Could not verify the group avatar. Wait for it to load and try again, or choose a file.');
  if(received)return t(
    '无法解析头像。请在「本地选图」中选择静态 JPG、PNG、WebP 或动态 GIF。',
    'Could not open this avatar. Choose a still JPG, PNG, WebP or an animated GIF.');
  return t('头像原图读取失败。请重试，或点「本地选图」。',
    'Could not load the original avatar. Try again or choose a file.');
}
async function loadSource(origin,value){
  if(!canEdit() || (fromFavorite && origin!=='favorite'))return;
  trace({file:'SOURCE_FILE',current:'SOURCE_CURRENT',sticker:'SOURCE_STICKER',favorite:'SOURCE_FAVORITE'}[origin]);
  cancelWork();releasePreview();releaseDraft();
  const job=renderJob=new AbortController(),k=serial;
  if(prepared)notify();
  sourceChoice(false);
  current.disabled=true;
  $('#editing').hidden=true;
  frame.removeAttribute('tabindex');frame.removeAttribute('title');
  info.textContent=t('正在读取原图…','Loading original…');
  for(const c of all('.preview canvas'))c.getContext('2d').clearRect(0,0,c.width,c.height);
  let url;
  try{
    if(origin==='current' || origin==='sticker'){
      await preparing;
      if(!guard(k) || !prepared)return;
      let timeout;
      try{
        value=await Promise.race([session.readArtwork(origin,job.signal),new Promise((_,reject)=>{
          timeout=setTimeout(()=>reject(Error('READ_TIMEOUT')),16000);
        })]);
      }finally{clearTimeout(timeout);}
    }
    if(!guard(k))return;
    const file=origin==='file'?value:new Blob([value]);
    if(!file?.size || file.size>24*1024*1024)throw Error('SIZE');
    const signature=String.fromCharCode(...new Uint8Array(await file.slice(0,6).arrayBuffer()));
    if(!guard(k))return;
    if(signature==='GIF89a' || signature==='GIF87a'){
      if(file.size>20*1024*1024)throw Error('GIF_LIMIT');
      const bytes=origin==='file'?new Uint8Array(await file.arrayBuffer()):value;
      if(!guard(k))return;
      const direct=bytes.length<MAX_BYTES && bytes[6]===bytes[8] && bytes[7]===bytes[9];
      let motion;
      try{
        motion=await decodeStudioGif(bytes,job.signal);
      }catch(error){
        // A long but compact ready-made GIF can still use its original bytes.
        // The legacy path validates the full file and native image decode.
        if(error.message!=='GIF_LIMIT' || !guard(k) || !direct ||
            !['file','favorite'].includes(origin) || bytes[6]+256*bytes[7]>1024)throw error;
        checkImage(bytes,false);
        sourceChoice(true);
        await display(bytes,k,'image/gif',{direct:fromFavorite});
        if(guard(k))notify(t('动图帧数较多，仅可原样使用。','Too many frames to edit. You can use the original GIF.'),'warn');
        return;
      }
      if(!guard(k)){for(const img of motion.frames)img.width=0;return;}
      draft={source:studioMotionSource(motion),origin,bytes,direct,density:6,zoom:100,x:0,y:0};
    }else{
      if(origin==='favorite' || origin==='sticker')throw Error('GIF_INVALID');
      const blob=await validate(file);
      if(!guard(k))return;
      if(blob.type!=='image/jpeg' && detectAnimationFromBytes(new Uint8Array(await blob.arrayBuffer())).animated)throw Error('FORMAT');
      if(!guard(k))return;
      const img=new Image();
      img.src=url=URL.createObjectURL(blob);
      await img.decode();
      if(!guard(k))return;
      const source=art.readImage(img);
      draft={source,origin,density:6,zoom:100,x:0,y:0};
    }
    // Every new selection starts clean. A previous photo's effect must
    // never turn a new local still into a GIF or add it to Favorites.
    effect='none';border='plain';draft.frameMotion=false;setTray('borders');
    sourceChoice(true);
    renderJob=null;
    redraw();
  }catch(error){
    if(job.signal.aborted || !guard(k))return;
    trace('SOURCE_FAILED',error?.httpStatus);
    sourceChoice(false);info.textContent='';
    notify(error?.message==='GIF_LIMIT'?
      t('这张 GIF 太大或帧数太多。请用更短、更小的动图。','This GIF is too large or has too many frames. Try a smaller, shorter one.'):
      origin==='current'?currentSourceWarning(error,!!value):
      origin==='favorite'?t('无法读取这张动态 GIF，请返回重选。','Could not read an animated GIF. Choose another sticker.'):
      origin==='sticker'?t('无法读取这张表情的 GIF 原图，请重新选择。','Could not load the original GIF. Choose a different sticker.'):
      t('请选择静态 JPG、PNG、WebP 或动态 GIF。','Choose a still JPG, PNG, WebP or an animated GIF.'),'warn');
  }finally{
    if(url)URL.revokeObjectURL(url);
    if(renderJob===job){renderJob=null;job.abort();}
    if(guard(k))current.disabled=!prepared;
  }
}
input.onchange=()=>{
  const file=input.files?.[0];input.value='';
  if(file && !fromFavorite)void loadSource('file',file);
};
choose.onclick=pickFile;
current.onclick=()=>{if(!current.disabled && !fromFavorite && draft?.origin!=='current')void loadSource('current');};
for(const x of all('[data-border]'))x.onclick=()=>{
  if(!canEdit() || !draft || border===x.dataset.border)return;
  const old=art.geometry(draft);
  border=x.dataset.border;
  if(border==='plain')draft.frameMotion=false;
  const next=art.geometry({...draft,border});
  draft.x*=next.width/old.width;draft.y*=next.height/old.height;
  redraw();
};
for(const x of all('[data-fx]'))x.onclick=()=>{
  if(!canEdit() || !draft || effect===x.dataset.fx)return;
  effect=x.dataset.fx;redraw();
};
$('#zoom').oninput=e=>{
  if(!canEdit() || !draft)return;
  const zoom=Number(e.target.value);
  draft.x*=zoom/draft.zoom;draft.y*=zoom/draft.zoom;draft.zoom=zoom;redraw();
};
$('#reset').onclick=()=>{
  if(!canEdit() || !draft)return;
  draft.x=draft.y=0;draft.zoom=100;redraw();
};
const move=(x,y)=>{
  if(!canEdit() || !draft)return;
  const g=art.geometry({...draft,x,y});
  if(draft.x===g.x && draft.y===g.y)return;
  draft.x=g.x;draft.y=g.y;redraw();
};
/*DECORATION_CONTROLS*/
const wardrobe=createStudioLookPanel({
  $,t,art,enabled:()=>canEdit() && !drag,
  current:()=>draft && ({source:draft.source,zoom:draft.zoom,x:draft.x,y:draft.y,border,fx:effect,frameMotion:!!draft.frameMotion}),
  apply(look){
    if(!canEdit() || !draft || drag)return;
    const old=art.geometry(draft);
    border=look.border;effect=look.fx;draft.frameMotion=look.frameMotion;
    const next=art.geometry({...draft,border});
    draft.x*=next.width/old.width;draft.y*=next.height/old.height;
    redraw();
  }
});
