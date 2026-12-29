// The quick picker may serve a nonempty store while the mounted tab is a
// commit ahead. Never infer ownership from that single snapshot: a delayed
// sync of an existing favorite can look just like a successful upload.
// Old formats are only inventory markers. Count each one in every view,
// but an inferred ID (including one parsed from a URL) cannot be removed.
function studioCleanupPrior(snapshot){
  if(snapshot?.complete!==true || !Array.isArray(snapshot.ids))throw Error('LIST');
  const prior=new Set(snapshot.ids);
  if(prior.size!==snapshot.ids.length)throw Error('LIST');
  for(const id of prior){
    if(!validMetadataId(id) && !(snapshot.readOnly?.has(id) &&
       typeof id==='string' && /^[a-zA-Z0-9]{32,128}$/.test(id)))throw Error('LIST');
  }
  return prior;
}
function studioCleanupIds(rows,temporaryId){
  if(!Array.isArray(rows))throw Error('LIST');
  return Array.from(rows,row=>{
    const {id,readOnly}=studioInventoryEntry(row);
    if(temporaryId===id && readOnly)throw Error('READ_ONLY');
    return id;
  });
}
function studioCleanupSource(input,panel){
  const grid=panel.querySelector('.sealabs-stickers-panel');
  let source;
  for(const node of [input,grid?.querySelector('.sealabs-sticker,.sticker-wrapper'),grid,panel]){
    if(!node || node.closest('.messages-stickers-panel')!==panel)continue;
    try{source=readSource(node,false);if(source.actions?.actionRemoveCustomStickers)break;}catch(_){}
  }
  if(!source)throw Error('PICKER');
  return source;
}
function studioCleanupBaseline(services,snapshot,input,panel){
  try{
    if(!panel?.isConnected || !input || nativeFavoriteInput()!==input ||
       input.closest('.messages-stickers-panel')!==panel)return false;
    const before=studioCleanupPrior(snapshot);
    const matches=rows=>{
      const ids=studioCleanupIds(rows);
      return ids.length===before.size && new Set(ids).size===before.size && ids.every(id=>before.has(id));
    };
    return matches(services.store.getState().messages.customStickers) &&
      matches(studioCleanupSource(input,panel).list);
  }catch(_){return false;}
}
// Only an exact-match upload receipt may supply this session-local snapshot.
// Consume it at most once, including when a native operation times out.
const studioCleanupReceipts=new WeakSet();
async function cleanupStudioSticker({services,id,avatarId,bytes,snapshot,issued,verifiedBefore,input,panel,ctx,verifyTarget,trace=()=>{}}={}){
  let sent=false,returned=false,stop,timer,unsubscribe;
  const unknown=()=>returned?'returned':sent?'unconfirmed':'skipped';
  try{
    if(issued!==true || verifiedBefore!==true || !studioSupported(id) || typeof avatarId!=='string' ||
       !/^[A-Za-z0-9]{64}$/.test(avatarId) || avatarId===id ||
       avatarId.slice(33,38)!=='b03'+id.slice(36,38) ||
       !(bytes instanceof Uint8Array) || !bytes.length || bytes.length>=2000000 ||
       !input || !panel || typeof verifyTarget!=='function' ||
       snapshot?.complete!==true || !Array.isArray(snapshot.ids) || studioCleanupReceipts.has(snapshot))return 'skipped';
    const prior=studioCleanupPrior(snapshot);
    if(prior.has(id) || snapshot.readOnly?.has(id))return 'skipped';
    studioCleanupReceipts.add(snapshot);
    const expected=Uint8Array.from(bytes),account=ctx.account;
    if(!Number.isSafeInteger(account) || account<=0 || ctx.signal.aborted)return 'skipped';

    stop=new AbortController();
    const signal=AbortSignal.any([ctx.signal,stop.signal]);
    const limit=12000,deadline=performance.now()+limit;
    const active=()=>!signal.aborted && performance.now()<deadline && ctx.active()===true &&
      nativeWorkspaceAccountId(services)===account && assertWorkspaceAccount()===account;
    const scope=Object.freeze({...ctx,account,active,signal});
    const check=()=>requireStudioContext(scope);
    // A second upload, a missing old item, or a duplicate ID invalidates
    // ownership. A reordered list is fine. Never search for a substitute.
    const presence=ids=>{
      const seen=new Set(ids),present=seen.has(id);
      if(seen.size!==ids.length || seen.size!==prior.size+Number(present) ||
         [...prior].some(key=>!seen.has(key)))throw Error('CHANGED');
      return present;
    };
    const fromRows=rows=>presence(studioCleanupIds(rows,id));
    const stored=()=>fromRows(services.store.getState().messages.customStickers);
    function observe(){
      check();
      const current=nativeFavoriteInput(),origin=input.closest('.messages-stickers-panel');
      // React can replace the input after upload, but the owning panel must
      // remain mounted. Never fall back to another picker or a global action.
      if(!current || !panel.isConnected || current.closest('.messages-stickers-panel')!==panel ||
         (origin && origin!==panel) || (input!==current && input.isConnected))throw Error('PICKER');
      const source=studioCleanupSource(current,panel);
      const present=fromRows(source.list);
      // Empty stores are meaningful only when the same mounted native tab
      // independently reports the complete empty list.
      if(present!==stored())return null;
      if(present || prior.size){
        const list=studioList(services);
        if(list.readOnly?.has(id))throw Error('READ_ONLY');
        if(list.complete!==true || presence(list.ids)!==present)return null;
      }
      check();
      return {present,actions:source.actions};
    }
    const exact=async key=>{
      check();
      const raw=await studioReadOriginal(services,key,scope);
      check();
      return raw instanceof Uint8Array && sameStudioBytes(expected,raw);
    };
    async function intact(checkSticker=false){
      const files=checkSticker?[id,avatarId]:[avatarId];
      if(!(await Promise.all(files.map(exact))).every(Boolean)){trace('CLEANUP_CONTENT_CHANGED');return false;}
      check();
      const ok=await verifyTarget(scope);
      check();
      if(ok!==true)trace('CLEANUP_TARGET_CHANGED');
      return ok===true;
    }
    async function run(){
      const first=observe();
      if(!first){trace('CLEANUP_LIST_CHANGED');return 'skipped';}
      if(first.present && typeof first.actions?.actionRemoveCustomStickers!=='function'){
        trace('CLEANUP_NO_ACTION');return 'skipped';
      }
      // The store can optimistically drop the sticker and restore it before
      // the next paint. Latch that rollback, even between two observations.
      let gone=!first.present;
      unsubscribe=services.store.subscribe(()=>{
        try{
          if(!active())return stop.abort();
          const present=stored();
          if(!sent && first.present){
            if(!present)stop.abort();
          }else if(!present)gone=true;
          else if(gone){returned=true;stop.abort();}
        }catch(_){stop.abort();}
      });
      if(first.present){
        if(!await intact(true))return 'skipped';
        const current=observe();
        if(!current?.present || typeof current.actions?.actionRemoveCustomStickers!=='function')return 'skipped';
        check();
        sent=true;
        trace('CLEANUP_SENT');
        let result;
        try{result=await current.actions.actionRemoveCustomStickers([id]);}
        catch(error){
          if(active())trace('CLEANUP_REPLY',null,error?.errorCode??error?.ErrorCode);
          throw error;
        }
        check();
        const code=result?.errorCode??result?.ErrorCode;
        trace('CLEANUP_REPLY',null,code);
        if(result===false || result?.success===false || result?.error || (code!=null && Number(code)!==0))return 'unconfirmed';
      }
      // Allow 4.8 s for both views to catch up, then require another 2.1 s
      // of continuous absence. Only read after the one native dispatch.
      const maxWait=32,steadyTicks=14;
      let absent=0;
      for(let i=0;i<maxWait+steadyTicks;i++){
        await new Promise(ok=>setTimeout(ok,150));
        check();
        const state=observe();
        if(state?.present!==false){
          if(gone && state?.present)return 'returned';
          if(absent || i+1>=maxWait)return 'unconfirmed';
          continue;
        }
        gone=true;
        if(++absent<=steadyTicks)continue;
        if(!await intact())return unknown();
        const last=observe();
        if(last?.present)return 'returned';
        if(last?.present!==false)return unknown();
        return sent?'removed':'absent';
      }
      return 'unconfirmed';
    }
    const cancelled=new Promise(resolve=>{
      signal.addEventListener('abort',()=>resolve(unknown()),{once:true});
      timer=setTimeout(()=>stop.abort(),limit);
    });
    return await Promise.race([run(),cancelled]);
  }catch(_){return unknown();}
  finally{
    clearTimeout(timer);
    stop?.abort();
    try{unsubscribe?.();}catch(_){}
  }
}

// A late sync can restore a sticker after the workshop closes. Keep only the
// last verified account and file ID in memory, never a retry or a file copy.
let stopStudioWatch=null;
function watchStudioRemoval(services,account,id,trace=()=>{}){
  stopStudioWatch?.();
  const duration=30000,until=performance.now()+duration;
  let unsubscribe,timer;
  function stop(){
    if(stopStudioWatch!==stop)return;
    stopStudioWatch=null;
    clearTimeout(timer);
    window.removeEventListener('pagehide',stop);
    try{unsubscribe?.();}catch(_){}
  }
  function inspect(){
    if(stopStudioWatch!==stop)return;
    try{
      if(performance.now()>=until || !host.isConnected || favoritesSyncServices!==services ||
         workspaceAccountState!=='ready' || nativeWorkspaceAccountId(services)!==account ||
         assertWorkspaceAccount()!==account)return stop();
      const rows=services.store.getState()?.messages?.customStickers;
      if(!Array.isArray(rows))return stop();
      if(!rows.some(row=>(row?.id===id || typeof row?.url==='string' && row.url.includes(id)) &&
          studioInventoryEntry(row).id===id))return;
      stop();
      trace('RETURNED');
      if(!studioView?.ui?.reportReturn())notifyAction(ui(
        '刚才的头像表情又出现在收藏中。助手不会再次移除，请核对收藏。',
        'The avatar sticker reappeared in Favorites. Check your list. The helper won’t remove it again.'),'info');
    }catch(_){stop();}
  }
  stopStudioWatch=stop;
  try{
    window.addEventListener('pagehide',stop,{once:true});
    timer=setTimeout(stop,duration);
    unsubscribe=services.store.subscribe(inspect);
    if(stopStudioWatch!==stop)unsubscribe?.();
  }catch(_){stop();}
}
