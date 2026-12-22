// The quick picker may serve a nonempty store while the mounted tab is a
// commit ahead. Never infer ownership from that single snapshot: a delayed
// sync of an existing favorite can look just like a successful upload.
function studioCleanupIds(rows){
  if(!Array.isArray(rows))throw Error('LIST');
  return Array.from(rows,row=>{
    const keys=[row?.id,row?.url].filter(validMetadataId);
    if(!keys.length || keys.some(key=>key!==keys[0]))throw Error('LIST');
    return keys[0];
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
       input.closest('.messages-stickers-panel')!==panel || snapshot?.complete!==true ||
       !Array.isArray(snapshot.ids))return false;
    const before=new Set(snapshot.ids);
    if(before.size!==snapshot.ids.length || ![...before].every(validMetadataId))return false;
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
async function cleanupStudioSticker({services,id,avatarId,bytes,snapshot,issued,verifiedBefore,input,panel,ctx,verifyTarget}={}){
  let sent=false,stop,timer,unsubscribe;
  const unknown=()=>sent?'unconfirmed':'skipped';
  try{
    if(issued!==true || verifiedBefore!==true || !studioSupported(id) || typeof avatarId!=='string' ||
       !/^[A-Za-z0-9]{64}$/.test(avatarId) || avatarId===id ||
       avatarId.slice(33,38)!=='b03'+id.slice(36,38) ||
       !(bytes instanceof Uint8Array) || !bytes.length || bytes.length>=2000000 ||
       !input || !panel || typeof verifyTarget!=='function' ||
       snapshot?.complete!==true || !Array.isArray(snapshot.ids) || studioCleanupReceipts.has(snapshot))return 'skipped';
    const prior=new Set(snapshot.ids);
    if(prior.has(id) || prior.size!==snapshot.ids.length || ![...prior].every(validMetadataId))return 'skipped';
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
    const fromRows=rows=>presence(studioCleanupIds(rows));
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
      if(!(await Promise.all(files.map(exact))).every(Boolean))return false;
      check();
      const ok=await verifyTarget(scope);
      check();
      return ok===true;
    }
    async function run(){
      const first=observe();
      if(!first)return 'skipped';
      if(!first.present)return await intact() && observe()?.present===false?'absent':'skipped';
      if(typeof first.actions?.actionRemoveCustomStickers!=='function')return 'skipped';
      // Invalidate even transient departures while asynchronous reads run.
      unsubscribe=services.store.subscribe(()=>{
        try{if(!active() || (!sent && !stored()))stop.abort();}catch(_){stop.abort();}
      });
      if(!await intact(true))return 'skipped';
      const current=observe();
      if(!current?.present || typeof current.actions?.actionRemoveCustomStickers!=='function')return 'skipped';
      check();
      sent=true;
      const result=await current.actions.actionRemoveCustomStickers([id]);
      check();
      const code=result?.errorCode??result?.ErrorCode;
      if(result===false || result?.success===false || result?.error || (code!=null && Number(code)!==0))return 'unconfirmed';
      // Observe only. The store and mounted React view may commit on
      // different ticks. Neither a resolved dispatch nor an empty fallback
      // proves removal. Check the independent avatar again after disappearance.
      for(let i=0;i<32;i++){
        await new Promise(ok=>setTimeout(ok,150));
        check();
        if(observe()?.present===false){
          if(!await intact())return 'unconfirmed';
          return observe()?.present===false?'removed':'unconfirmed';
        }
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
