// Use exactly the same native controls for the launcher and for revalidation.
// The edit overlay itself is normally hidden until the avatar is hovered.
function studioGroupControls(){
  const area='.contact-chat-setting-drawer.ant-drawer-open:not(.hide)';
  const selector=area+' .chat-setting-group-wrapper .chat-setting-group-normal > .chat-setting-name-wrapper';
  const rows=[...document.querySelectorAll(selector)].filter(row=>{
    if(!row.isConnected || !row.getClientRects().length ||
       row.closest('[hidden],[inert],[aria-hidden="true"]') ||
       (row.checkVisibility && !row.checkVisibility({visibilityProperty:true})))return false;
    const box=row.getBoundingClientRect();
    return box.width>0 && box.height>0 && box.right>0 && box.bottom>0 &&
      box.top<innerHeight && box.left<innerWidth;
  });
  if(rows.length!==1)return null;
  const row=rows[0],drawer=row.closest(area);
  const only=(scope,query)=>{
    const nodes=scope?.querySelectorAll(query);
    return nodes?.length===1?nodes[0]:null;
  };
  const upload=only(row,':scope > .avatar-upload');
  const overlay=only(upload,'.avatar-overlay'),input=only(upload,'input[type=file]');
  const nameNode=only(row,'.chat-setting-name .username');
  const avatarElement=only(row,':scope > .common-avatar');
  const blocked='.ant-upload-disabled,[aria-disabled=true],[aria-hidden=true],[inert]';
  if(!overlay || overlay!==only(row,'.avatar-overlay') || !input || input.multiple ||
     input.matches(':disabled,[webkitdirectory],[directory]') || overlay.closest(blocked) ||
     input.closest(blocked) || upload.closest('[hidden]') || !avatarElement || !nameNode?.textContent?.trim())return null;
  return {row,drawer,upload,overlay,input,avatarElement,nameNode};
}

// React may reuse an unchanged subtree after a parent commits. Both upward
// links can then lead to the previous root. Resolve the committed child at each
// shared level, staying on the ancestry of this one visible editor.
function studioGroupProps(overlay,name){
  const key=Object.keys(overlay).find(k=>k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
  const leaf=key && overlay[key];
  if(!leaf)return null;
  const pathOf=first=>{
    const path=[];
    for(let n=first;n && path.length<160;n=n.return)path.push(n);
    return path;
  };
  const paths=[pathOf(leaf)];
  if(leaf.alternate)paths.push(pathOf(leaf.alternate));
  const normalize=s=>s.normalize('NFKC').replace(/\s+/g,' ').trim();
  const read=path=>{
    for(const node of path){
      const p=node.memoizedProps,info=p?.info;
      if(info?.type!=='group')continue;
      if(typeof p.actions?.actionChangeGroupInfo!=='function')continue;
      const icons=info.icons??[];
      if(!Number.isSafeInteger(info.id) || info.id<=0 || typeof info.name!=='string' ||
         !normalize(info.name) || normalize(info.name)!==normalize(name) ||
         !Array.isArray(icons) || icons.some(icon=>typeof icon!=='string'))return null;
      return {id:info.id,name:info.name,icons:[...icons],actions:p.actions,
        profile:Object.freeze({name:info.name,avatar:JSON.stringify(icons)})};
    }
    return null;
  };
  const rootOf=path=>path[path.length-1];
  const committed=paths.filter(path=>rootOf(path).stateNode?.current===rootOf(path));
  // A single unambiguous current chain is the common case.
  if(committed.length===1)return read(committed[0]);
  if(paths.length===1 && !rootOf(paths[0]).stateNode?.current)return read(paths[0]);
  for(const path of paths){
    const root=rootOf(path),current=root.stateNode?.current;
    if(!current || (current!==root && current!==root.alternate && current.alternate!==root))continue;
    let parent=current;
    const live=[parent];
    for(let i=path.length-2;i>=0;i--){
      const wanted=path[i];
      let child=parent.child,scanned=0;
      while(child && child!==wanted && child!==wanted.alternate && ++scanned<256)child=child.sibling;
      if(!child || (child!==wanted && child!==wanted.alternate))break;
      live.push(child);parent=child;
    }
    if(live.length===path.length)return read(live.reverse());
  }
  // Some renderers expose neither a usable root nor child lists. We still
  // have a live, editable control. Accept it only if both branches identify
  // the very same group and original icon. Never choose between two targets.
  if(paths.length!==2 || paths.some(path=>rootOf(path).stateNode?.current?.child))return null;
  const [a,b]=paths.map(read);
  if(!a || !b || a.id!==b.id || !studioSameProfile(a.profile,b.profile))return null;
  return a;
}
function studioGroupEditor(){
  const controls=studioGroupControls();
  if(!controls)return null;
  const group=studioGroupProps(controls.overlay,controls.nameNode.textContent);
  return group && {...controls,...group};
}
// The settings panel can render one full-size GIF while info.icons also
// contains a second image. Never choose by array position or fetch a DOM URL.
function studioGroupOriginal({icons,avatarElement}){
  if(!icons.length)throw Error('NO_ORIGINAL');
  const images=avatarElement.querySelectorAll('img');
  if(images.length>1)throw Error('GROUP_MOSAIC');
  if(!images.length && icons.length===1)return icons[0];
  const image=images[0];
  if(!image || image.parentElement!==avatarElement || avatarElement.childElementCount!==1 ||
     !image.complete || !image.naturalWidth || !image.naturalHeight ||
     (image.checkVisibility && !image.checkVisibility({visibilityProperty:true,opacityProperty:true})))throw Error('NO_ORIGINAL');
  const box=avatarElement.getBoundingClientRect(),rect=image.getBoundingClientRect();
  if(box.width<=0 || box.height<=0 ||
     ['top','left','right','bottom'].some(side=>Math.abs(rect[side]-box[side])>1))throw Error('NO_ORIGINAL');
  const resource=src=>{
    let url;
    try{url=new URL(src);}catch(_){return '';}
    if(url.origin!=='https://f.haiserve.com' || url.username || url.password || url.hash)return '';
    return /^\/download\/([A-Za-z0-9]{64})(?:_[1-9]\d{0,4})?$/.exec(url.pathname)?.[1] || '';
  };
  const id=resource(image.currentSrc||image.src);
  if(!id || !icons.includes(id) || (image.src && resource(image.src)!==id))throw Error('NO_ORIGINAL');
  return id;
}
function bindStudioGroup(){
  let live=studioGroupEditor();
  if(!live)return null;
  const {id,name,profile,drawer}=live;
  let invalid=false,submitted='',originalId='',closed=false,monitor;
  function read(){
    if(invalid || closed)return null;
    let next;
    try{
      next=studioGroupEditor();
      // Changing the displayed image need not change the array of IDs.
      if(next && originalId && !submitted && studioGroupOriginal(next)!==originalId)next=null;
    }catch(_){next=null;}
    // Replacing React nodes inside the same drawer is normal. A different
    // group with the same name, a different drawer, or a revoked edit is not.
    // After dispatch only observe the result, never issue another write.
    if(!next || next.id!==id || next.name!==name || next.drawer!==drawer ||
       (!submitted && !studioSameProfile(next.profile,profile))){
      invalid=true;return null;
    }
    live=next;return live;
  }
  function original(){
    const editor=read();
    if(!editor)throw Error('GROUP');
    originalId=studioGroupOriginal(editor);
    return originalId;
  }
  function listen(stop){
    monitor?.disconnect();
    monitor=new MutationObserver(changes=>{
      if(closed)return;
      for(const c of changes){
        if(c.type!=='attributes')continue;
        const node=c.target,attr=c.attributeName;
        const inUpload=node===live.input || node===live.upload || node===live.overlay ||
          (live.upload.contains(node) && (node.contains(live.input)||node.contains(live.overlay)));
        if(node===drawer && attr==='class'){
          const classes=(c.oldValue||'').split(/\s+/);
          if(!classes.includes('ant-drawer-open') || classes.includes('hide'))invalid=true;
        }
        if(node!==drawer && node!==live.row && !inUpload)continue;
        if((attr==='disabled' && node===live.input && c.oldValue!==null) ||
           ((attr==='aria-hidden'||attr==='aria-disabled') && c.oldValue==='true') ||
           ((attr==='inert'||attr==='hidden') && node!==live.input && c.oldValue!==null) ||
           (attr==='class' && inUpload && (c.oldValue||'').split(/\s+/).includes('ant-upload-disabled')))invalid=true;
      }
      if(!read())stop();
    });
    monitor.observe(drawer,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,
      attributeFilter:['class','disabled','aria-disabled','hidden','inert','aria-hidden','multiple','type','src','srcset']});
    if(drawer.parentElement)monitor.observe(drawer.parentElement,{childList:true});
  }
  function matchesStill(editor,key){
    // During a repaint, metadata and thumbnails need not settle at once.
    try{return studioGroupOriginal(editor)===key;}catch(_){return false;}
  }
  function applyStill(key,ctx,stage,still){
    if(!studioStillId(key))throw Error('IMAGE');
    return commit(key,ctx,stage,()=>still.current(),matchesStill,true);
  }
  function apply(sticker,ctx,services,stage){
    if(!studioSupported(sticker))throw Error('GROUP');
    return commit(sticker,ctx,stage,()=>studioHas(services,sticker),groupAvatarMatches,false);
  }
  async function commit(key,ctx,stage,allowed,matches,allowSame){
    requireStudioContext(ctx);
    if(submitted || !allowed())throw Error('GROUP');
    const editor=read();
    if(!editor || !studioSameProfile(editor.profile,profile))throw Error('GROUP');
    if(matches(editor,key)){
      if(allowSame)return true;
      throw Error('GROUP');
    }
    stage('submitting');
    requireStudioContext(ctx);
    const current=read();
    if(!current || !studioSameProfile(current.profile,profile) || !allowed())throw Error('GROUP');
    // The action may throw after sending. Latch before calling it.
    submitted=key;
    stage('request');
    let outcome;
    try{outcome=await current.actions.actionChangeGroupInfo({gid:id,info:{i:[key]}});}
    catch(error){
      if(ctx.active())stage('reply',error?.errorCode??error?.ErrorCode);
      throw error;
    }
    requireStudioContext(ctx);
    const code=outcome?.errorCode??outcome?.ErrorCode;
    stage('reply',code);
    if(outcome===false || outcome?.success===false || outcome?.error || (code!=null && Number(code)!==0))throw Error('UNCONFIRMED');
    stage('checking');
    for(let i=0;i<72;i++){
      requireStudioContext(ctx);
      const observed=read();
      if(!observed)throw Error('GROUP');
      if(matches(observed,key))return true;
      await new Promise(ok=>setTimeout(ok,240));
    }
    throw Error('UNCONFIRMED');
  }
  return Object.freeze({id,name,profile,drawer,listen,apply,original,applyStill,
    get row(){return live.row;},get overlay(){return live.overlay;},
    current:()=>!!read(),close:()=>{closed=true;monitor?.disconnect();}});
}
