// All functions in this module run inside the existing private gallery closure.
// Work with the native favorites control only. A hidden but mounted control
// still belongs to the picker. A generic composer attachment never qualifies.
function nativeFavoriteInput() {
  const matches = document.querySelectorAll('.messages-stickers-panel .add-sticker-button-container .ant-upload input[type="file"][multiple]');
  if(matches.length!==1)return null;
  const input=matches[0],types=input.accept.toLowerCase().split(',').map(s=>s.trim());
  if(!input.isConnected || input.disabled || input.matches(':disabled') || !input.multiple ||
     input.closest('.ant-upload-disabled,[aria-disabled="true"]') || input.files?.length ||
     !types.includes('image/gif') || !types.includes('image/png') ||
     !(types.includes('image/jpeg')||types.includes('image/jpg')))return null;
  return input;
}
function addNativeFavorite(bytes,ctx,expectedInput,onIssue) {
  const input=nativeFavoriteInput();
  if(!ctx.active() || !input || input!==expectedInput)throw Error('PICKER');
  const transfer=new DataTransfer();
  transfer.items.add(new File([bytes],'Winter-Avatar.gif',{type:'image/gif'}));
  if(!ctx.active() || nativeFavoriteInput()!==input)throw Error('PICKER');
  input.files=transfer.files;
  if(input.files?.length!==1 || input.files[0]?.size!==bytes.length ||
     input.files[0].type!=='image/gif' || !input.isConnected || !ctx.active()){
    input.value='';throw Error('PICKER');
  }
  // React's upload widget owns and clears the file selection from here.
  onIssue();
  input.dispatchEvent(new Event('change',{bubbles:true}));
  return true;
}
// A collection is an inventory, not a list of upload candidates. Older
// stickers may have a different file type or only a native preview URL.
// Keep their stable IDs in the before/after comparison, but never treat a
// reconstructed or unsupported ID as a new GIF, a source, or a deletion.
function studioInventoryEntry(row){
  const bare=value=>typeof value==='string' && /^[a-zA-Z0-9]{32,128}$/.test(value);
  const raw=[row?.id,row?.url].filter(bare);
  const eligible=raw.filter(validMetadataId);
  let preview;
  if(typeof row?.url==='string' && row.url.startsWith('https://f.haiserve.com/')){
    try{
      const url=new URL(row.url);
      if(url.origin==='https://f.haiserve.com' && !url.username && !url.password && !url.hash){
        preview=/^\/download\/([a-zA-Z0-9]{32,128})(?:_[a-zA-Z0-9_-]+)?$/.exec(url.pathname)?.[1];
      }
    }catch(_){}
  }
  // A row may have a local record ID as well as its canonical file ID.
  // Two distinct canonical IDs in one row are ambiguous, never pick one.
  const canonical=preview && validMetadataId(preview)?[...eligible,preview]:eligible;
  const ids=canonical.length?canonical:preview?[...raw,preview]:raw;
  if(!ids.length)throw Error('LIST_ROW');
  if(ids.some(id=>id!==ids[0]))throw Error('LIST_CONFLICT');
  return {id:ids[0],readOnly:!eligible.length};
}
function studioList(services) {
  let {rows,verified}=currentQuickList(services);
  if(!verified || !rows?.length){
    // On the first visit there may be a + input but no sticker tile or
    // grid. Verify the mounted custom tab itself. A cold [] is not proof.
    const input=nativeFavoriteInput();
    if(input){
      try{
        const source=studioCleanupSource(input,input.closest('.messages-stickers-panel'));
        if(Array.isArray(source.list)){rows=source.list;verified=true;}
      }catch(_){}
    }
    if(!rows?.length){
      const stored=services.store.getState()?.messages?.customStickers;
      if(!Array.isArray(stored) || stored.length)throw Error('LIST');
    }
  }
  if(!verified || !Array.isArray(rows))throw Error('LIST');
  const readOnly=new Set();
  const ids=Array.from(rows,row=>{
    const item=studioInventoryEntry(row);
    if(item.readOnly)readOnly.add(item.id);
    return item.id;
  });
  if(new Set(ids).size!==ids.length)throw Error('LIST_DUPLICATE');
  return {ids,complete:true,readOnly};
}
function studioHas(services,id){
  const list=studioList(services);
  return !list.readOnly.has(id) && list.ids.includes(id);
}
function studioSupported(id) {
  return validMetadataId(id) && ['b0701','b0705'].includes(id.slice(33,38));
}
function requireStudioContext(ctx) {
  if(!ctx.active() || ctx.signal.aborted)throw Error('CONTEXT');
}
// The Favorites row and the downloadable file can become visible on
// different ticks. Only retry GETs for a freshly issued file, never writes.
async function studioReadPending(services,id,ctx,check,trace=()=>{},copy=false){
  for(const pause of [0,350,900,1800]){
    if(pause)await new Promise(ok=>setTimeout(ok,pause));
    requireStudioContext(ctx);
    check();
    if(pause)trace(copy?'COPY_RETRY':'ORIGINAL_RETRY');
    try{
      const bytes=await studioReadOriginal(services,id,ctx);
      requireStudioContext(ctx);
      check();
      return bytes;
    }catch(error){
      if(ctx.active() && !ctx.signal.aborted){
        if(error?.name==='TimeoutError')trace('READ_TIMEOUT');
        else if(error?.name==='TypeError')trace('READ_UNAVAILABLE');
        trace(copy?'COPY_FAILED':'ORIGINAL_FAILED',error?.httpStatus);
      }
      if(error?.message!=='MEDIA_PENDING')throw error;
      requireStudioContext(ctx);
    }
  }
  throw Error('MEDIA_PENDING');
}
async function waitStudioDelta(services,prior,ctx,original,cache,observe=()=>{},trace=()=>{}) {
  const before=new Set(prior),start=performance.now();
  let last=null,since=0,firstChange=0,incompleteSince;
  const warming=()=>{
    const now=performance.now();
    incompleteSince??=now;
    last=null;
    return now-incompleteSince<2100 && now-start<15000;
  };
  for(;;){
    requireStudioContext(ctx);
    let rows;
    try{rows=studioList(services);}
    catch(error){
      // A placeholder may not have an ID yet. Never treat it as a
      // favorite or use a thumbnail URL as an original.
      if(error?.message==='LIST_ROW' && warming()){
        await new Promise(ok=>setTimeout(ok,140));
        continue;
      }
      // After the *first* verified add, the + control is briefly busy and
      // the store can still be empty. Wait for that one upload only. This
      // is not an empty baseline or permission to repeat the file change.
      const stored=services.store.getState()?.messages?.customStickers;
      if(error?.message!=='LIST' || before.size || firstChange || !Array.isArray(stored) ||
         stored.length || performance.now()-start>15000)throw error;
      await new Promise(ok=>setTimeout(ok,140));
      continue;
    }
    const added=rows.ids.filter(id=>!before.has(id)).sort();
    const key=added.join(' ');
    observe(added,rows.ids.length===before.size+added.length);
    if(added.length>6 || rows.ids.length!==before.size+added.length)throw Error('CHANGED');
    if(added.some(id=>rows.readOnly.has(id))){
      if(!warming())throw Error('CHANGED');
      await new Promise(ok=>setTimeout(ok,140));
      continue;
    }
    if(key && !firstChange)firstChange=performance.now();
    if(key!==last){last=key;since=performance.now();}
    if(key && performance.now()-since>=420){
      // An unrelated addition may finish ahead of this GIF. Do not return
      // just because it appeared first. Never fetch a prior favorite here.
      let match=false;
      for(const id of added.filter(studioSupported)){
        requireStudioContext(ctx);
        if(!cache.has(id)){
          if(cache.size>=6)throw Error('CHANGED');
          trace('CHECK_ORIGINAL');
          const raw=await studioReadPending(services,id,ctx,()=>{
            if(!studioHas(services,id))throw Error('CHANGED');
          },trace);
          if(raw.length>=2000000)throw Error('UNEXPECTED_MEDIA');
          cache.set(id,raw);
        }
        if(sameStudioBytes(original,cache.get(id)))match=true;
      }
      requireStudioContext(ctx);
      const current=studioList(services);
      const stable=current.ids.length===rows.ids.length && !added.some(id=>current.readOnly.has(id)) &&
        current.ids.filter(id=>!before.has(id)).sort().join(' ')===key;
      if(stable && (match || performance.now()-firstChange>=5000))return current;
    }
    if(performance.now()-start>15000)throw Error('UNCONFIRMED');
    await new Promise(ok=>setTimeout(ok,140));
  }
}
function validatedStudioUrl(fileUrl,id,current=false){
  const formats=current ? ['b0301','b0302','b0305','b0701','b0702','b0705'] : ['b0301','b0305','b0701','b0705'];
  if(typeof id!=='string' || !/^[A-Za-z0-9]{64}$/.test(id) || !formats.includes(id.slice(33,38)))throw Error('MEDIA');
  const url=new URL(fileUrl(id));
  if(url.origin!=='https://f.haiserve.com' || url.username || url.password ||
     url.pathname!=='/download/'+id || url.hash)throw Error('MEDIA');
  return url;
}
async function studioReadOriginal(services,id,ctx,current=false){
  requireStudioContext(ctx);
  const url=validatedStudioUrl(services.fileUrl,id,current);
  const signal=AbortSignal.any([ctx.signal,AbortSignal.timeout(9000)]);
  const response=await fetch(url.href,{signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
  const limit=20*1024*1024;
  if(!response.ok || response.redirected || !response.body || Number(response.headers.get('Content-Length'))>limit){
    await response.body?.cancel().catch(()=>{});
    const fail=code=>Object.assign(Error(code),{httpStatus:response.status});
    if(!response.redirected){
      if([401,403].includes(response.status))throw fail('MEDIA_DENIED');
      if(response.status===429)throw fail('MEDIA_LIMITED');
      if([404,408,425,500,502,503,504].includes(response.status))throw fail('MEDIA_PENDING');
    }
    throw fail('MEDIA');
  }
  const reader=response.body.getReader(),parts=[];
  let size=0;
  try{
    for(;;){
      requireStudioContext(ctx);
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit)throw Error('MEDIA');
      parts.push(value);
    }
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  requireStudioContext(ctx);
  if(!size)throw Error('MEDIA');
  const out=new Uint8Array(size);
  let cursor=0;for(const part of parts){out.set(part,cursor);cursor+=part.byteLength;}
  return out;
}
// Resolve the same declared module and account as the installed profile flow.
// No account, token or media link leaves the page via UI events.
async function bindStudioClient(services,account,ctx){
  requireStudioContext(ctx);
  const candidates=getAvatarModuleCandidates();
  const chunkUrl=candidates.styles[0];
  if(!chunkUrl || candidates.styles.length!==1)throw Error('SERVICE');
  const module=await import(chunkUrl);
  requireStudioContext(ctx);
  const updater=findAvatarUpdater(module,candidates.declaredBuild);
  const api=await resolveAvatarResourceServices({chunkUrl,updater,module,urls:candidates.accounts,
    bundled:candidates.bundled,loadModule:url=>import(url)});
  requireStudioContext(ctx);
  const check=()=>{
    const plan=getAvatarModuleCandidates();
    return services.session===api.session && api.session.loggedIn===true && api.session.userId===account &&
      nativeWorkspaceAccountId(services)===account && api.fileUrl===services.fileUrl &&
      plan.styles[0]===chunkUrl && plan.accounts[0]===candidates.accounts[0] && plan.bundled===candidates.bundled;
  };
  if(!check())throw Error('ACCOUNT');
  return {updater,check};
}
async function fetchStudioProfile(client,account,ctx){
  requireStudioContext(ctx);
  if(!client.check())throw Error('ACCOUNT');
  const rows=await client.updater.forceFetchInfo(account);
  requireStudioContext(ctx);
  const matches=rows?.filter(row=>row.userid===account);
  const own=matches?.length===1 && matches[0].userInfo;
  if(!client.check() || typeof own?.name!=='string' || !own.name.trim() || typeof own.avatar!=='string')throw Error('PROFILE');
  return Object.freeze({name:own.name,avatar:own.avatar});
}
const studioSameProfile=(one,two)=>one?.name===two?.name && one?.avatar===two?.avatar;
const sameStudioBytes=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i]);
function studioMatchesName(card,actual){
  const normalize=s=>s.normalize('NFKC').replace(/\s*\((?:您|你|我|me|you)\)\s*$/i,'').replace(/\s+/g,' ').trim();
  return typeof card==='string' && typeof actual==='string' && !!normalize(card) && normalize(card)===normalize(actual);
}
async function applyStudioPersonal({services,client,profile,bytes,id,ctx,onStage,onVerified,resource={},checkFavorite,trace=()=>{}}){
  const account=ctx.account;
  let registration;
  const guard=()=>{
    requireStudioContext(ctx);
    if(!client.check() || !studioSupported(id) || !studioHas(services,id))throw Error('CONTEXT');
    checkFavorite?.();
  };
  const readProfile=async()=>{
    guard();
    const p=await fetchStudioProfile(client,account,ctx);
    if(!studioSameProfile(profile,p))throw Error('PROFILE_CHANGED');
    return p;
  };
  const result=await applyRegisteredAvatar(id,{
    active:()=>ctx.active() && client.check(),
    accountId:()=>nativeWorkspaceAccountId(services),
    profile:readProfile,
    report:code=>{
      if(code==='RESOURCE_REGISTERED')onStage('verifyCopy');
      if(code==='RESOURCE_CONTENT_VERIFIED')trace('COPY_MATCHED');
    },
    register:async gifId=>{
      guard();
      validatedStudioUrl(services.fileUrl,gifId);
      if(resource.id===gifId && resource.registration){trace('REGISTER_REUSED');return resource.registration;}
      trace('REGISTER_START');
      try{registration=await registerAvatarResource(services,gifId,ctx.signal);}
      catch(error){
        if(ctx.active()){
          if(error?.message==='INVALID_REPLY')trace('REGISTER_INVALID_REPLY',error.httpStatus);
          else trace(error?.name==='TimeoutError'?'REGISTER_TIMEOUT':'REGISTER_UNAVAILABLE');
        }
        throw error;
      }
      requireStudioContext(ctx);
      trace('REGISTER_REPLY',registration?.httpStatus,registration?.errorCode);
      return registration;
    },
    sameContent:async(originalId,avatarId)=>{
      guard();
      // applyRegisteredAvatar has already validated this registration.
      // Retain only this session's receipt so a late copy needs no new POST.
      if(registration){
        resource.id=id;
        resource.registration=Object.freeze({...registration});
      }
      try{
        const registered=await studioReadPending(services,avatarId,ctx,guard,trace,true);
        resource.failure=originalId===id && sameStudioBytes(bytes,registered)?'':'different';
        return !resource.failure;
      }catch(error){
        resource.failure=studioStopReason(error,'copy');
        throw error;
      }
    },
    update:async(userId,payload)=>{
      guard();
      if(userId!==account || payload.name!==profile.name)throw Error('ACCOUNT');
      onStage('submitting');
      let value;
      onStage('request');
      try{value=await Reflect.apply(client.updater.updateUserInfo,client.updater,[userId,payload]);}
      catch(error){
        if(ctx.active())trace('UPDATE_REPLY',null,error?.errorCode??error?.ErrorCode);
        throw error;
      }
      requireStudioContext(ctx);
      const code=value?.errorCode??value?.ErrorCode;
      trace('UPDATE_REPLY',null,code);
      if(value===false || value?.success===false || value?.error || (code!=null && Number(code)!==0))throw Error('UNCONFIRMED');
    }
  });
  // The native picker can drop a temporary row immediately after the write.
  // The independent avatar receipt is checked against the account, not the
  // continued presence of the old sticker. Cleanup rechecks the whole list.
  requireStudioContext(ctx);
  // A resolved write still needs a fresh same-account profile read.
  onStage('checking');
  for(let i=0;i<3;i++){
    if(i)await new Promise(ok=>setTimeout(ok,550*i));
    const p=await fetchStudioProfile(client,account,ctx);
    if(p.avatar===result.avatarId && p.name===profile.name){
      requireStudioContext(ctx);
      onVerified?.(result.avatarId);
      return true;
    }
    if(!studioSameProfile(p,profile))break;
  }
  throw Error('UNCONFIRMED');
}
