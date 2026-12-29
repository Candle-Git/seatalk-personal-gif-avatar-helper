// One preview, at most one native add and at most one avatar write. All
// identifiers and decoded bytes stay in the current workshop session.
let studioNeedsReview='';
// Only short, known failure categories cross the session/dialog boundary.
// Never display a native exception, file identifier, or request URL.
function studioStopReason(error,fallback){
  switch(error?.message){
    case 'LIST_ROW':case 'LIST':case 'UNCONFIRMED':return 'sync';
    case 'LIST_DUPLICATE':case 'LIST_CONFLICT':case 'AMBIGUOUS':return 'ambiguous';
    case 'CHANGED':return 'list-changed';
    case 'MEDIA_PENDING':case 'MEDIA':return fallback==='copy'?'copy':'original';
    case 'MEDIA_DENIED':return 'denied';
    case 'MEDIA_LIMITED':return 'limited';
    case 'PROFILE_CHANGED':case 'NOT_FAVORITE':case 'CONTEXT':case 'ACCOUNT':return 'target';
    case 'DIFFERENT':return 'different';
    case 'UNEXPECTED_MEDIA':return 'unsupported';
    default:return fallback;
  }
}
function makeStudioSession({favoriteId,cardName,group,stickerId,isCurrent,onInvalid,onRemoved,trace=()=>{}}){
  const controller=new AbortController();
  // Freeze the real avatar input synchronously, before any file chooser opens.
  const still=favoriteId?null:bindStudioStill({group,cardName});
  let services,account,client,profile,unsubscribe,receipt,consumed=false,invalid=false,disposed=false;
  let deadline,timer,undoPicker,manual=false;
  function restorePicker(){
    const undo=undoPicker;undoPicker=null;
    try{undo?.();}catch(_){}
  }
  const accountValid=()=>{
    try{
      return !disposed && !invalid && isCurrent() && host.isConnected && !controller.signal.aborted &&
        !!account && assertWorkspaceAccount()===account && nativeWorkspaceAccountId(services)===account &&
        (!client || client.check()) && (!group || group.current()) && (!deadline || performance.now()<deadline);
    }catch(_){return false;}
  };
  function close(){
    if(disposed)return;
    restorePicker();
    disposed=true;clearTimeout(timer);unsubscribe?.();controller.abort();receipt?.cancel();still?.close();group?.close();
  }
  function invalidate(){
    if(invalid || disposed)return;
    invalid=true;close();onInvalid();
  }
  const ctx=()=>Object.freeze({account,profile,active:accountValid,signal:controller.signal,trace});
  async function bounded(work,ms){
    let timeout;
    try{
      return await Promise.race([work(),new Promise((_,fail)=>{
        timeout=setTimeout(()=>{close();fail(Error('TIMEOUT'));},ms);
      })]);
    }finally{clearTimeout(timeout);}
  }
  const prepare=()=>bounded(readTarget,16000);
  async function readTarget(){
    if(group && !group.current())throw Error('GROUP');
    group?.listen(invalidate);
    await ensureWorkspaceReady();
    if(disposed || !isCurrent() || workspaceAccountState!=='ready' || !favoritesSyncServices)throw Error('SERVICE');
    if(group && !group.current())throw Error('GROUP');
    services=favoritesSyncServices;account=assertWorkspaceAccount();
    if(!accountValid())throw Error('ACCOUNT');
    unsubscribe=services.store.subscribe(()=>{if(!accountValid())invalidate();});
    if(group)profile=group.profile;
    else{
      client=await bindStudioClient(services,account,ctx());
      profile=await fetchStudioProfile(client,account,ctx());
      if(cardName && !studioMatchesName(cardName,profile.name))throw Error('ACCOUNT');
    }
    if(favoriteId && (!studioSupported(favoriteId) || !studioHas(services,favoriteId)))throw Error('NOT_FAVORITE');
    const bytes=favoriteId ? await studioReadOriginal(services,favoriteId,ctx()) : null;
    if(!accountValid())throw Error('ACCOUNT');
    return {name:profile.name,bytes};
  }
  // Only a deliberate choice reads the verified profile's original. A group
  // mosaic has no single original. Never guess a member's image or a URL.
  async function readArtwork(kind,signal){
    const context={...ctx(),signal:AbortSignal.any([controller.signal,signal])};
    requireStudioContext(context);
    let id;
    if(kind==='current'){
      if(!group){
        const current=await fetchStudioProfile(client,account,context);
        if(!studioSameProfile(profile,current)){invalidate();throw Error('PROFILE_CHANGED');}
        id=current.avatar;
      }else id=group.original();
    }else if(kind==='sticker' && studioSupported(stickerId))id=stickerId;
    else throw Error('NO_ORIGINAL');
    requireStudioContext(context);
    return studioReadOriginal(services,id,context,kind==='current');
  }
  function availability(type='image/gif',edited=false){
    const direct=favoriteId && !edited;
    if(!profile || !accountValid())return 'account';
    if(consumed)return 'done';
    if(studioNeedsReview && !((direct || type==='image/png') && studioNeedsReview==='add'))return 'review';
    if(type==='image/png'){
      if(favoriteId)return 'no-editor';
      if(studioStillBusy(services))return 'busy';
      if(group && !still?.current())return 'no-editor';
      if(services.uploadStudioPng)return 'ready';
      return still?.current()?'native':'no-editor';
    }
    if(type!=='image/gif')return 'no-editor';
    if(!direct && !nativeFavoriteInput())return !manual && nativeFavoritesPlan()?'automatic':'picker';
    try{
      const list=studioList(services);
      if(favoriteId && (list.readOnly?.has(favoriteId) || !list.ids.includes(favoriteId)))return 'missing';
    }catch(error){
      if(error?.message==='LIST_CONFLICT')return 'list-conflict';
      if(error?.message==='LIST_DUPLICATE')return 'list-duplicate';
      return error?.message==='LIST_ROW'?'list-row':'list';
    }
    return 'ready';
  }
  async function submit(source,onStage,type='image/gif',edited=false){
    const route=availability(type,edited);
    if(!['ready','automatic','native'].includes(route))return {status:'stop',reason:'context-changed'};
    const direct=favoriteId && !edited;
    let input=type==='image/png'||direct?null:nativeFavoriteInput();
    consumed=true;
    const bytes=source.slice();
    let issued=false,updating=false;
    const stages={opening:'OPEN_PICKER',snapshot:'SNAPSHOT',wait:'WAIT_SYNC',verify:'CHECK_BYTES',
      recheck:'CHECK_PROFILE',upload:'PNG_UPLOAD',verifyPng:'PNG_VERIFY',apply:'PREPARE_AVATAR',
      verifyCopy:'CHECK_COPY',checking:'VERIFY_AVATAR',cleanup:'CLEANUP_CHECK'};
    const stage=(value,errorCode)=>{
      // A progress label can be painted before the final guard. Count only
      // calls that actually reached the one-shot native action.
      if(value==='request'){updating=true;studioNeedsReview='update';trace('SUBMIT');return;}
      if(value==='reply'){trace('UPDATE_REPLY',null,errorCode);return;}
      if(stages[value])trace(stages[value]);
      onStage(value);
    };
    const sameProfile=async context=>{
      requireStudioContext(context);
      const current=group?group.profile:await fetchStudioProfile(client,account,context);
      if(!studioSameProfile(profile,current))throw Error('PROFILE_CHANGED');
      if(favoriteId && !studioHas(services,favoriteId))throw Error('NOT_FAVORITE');
      return current;
    };
    let snapshot,reviewId,avatarId,panel,verifiedBefore=false;
    let candidate,uncertain=false,failure='',recovering=false,expires;
    const resource={};
    // Remember a candidate even if its first download fails. Once the
    // inventory is ambiguous, a later sync cannot authorize removal.
    const observe=(added,intact)=>{
      if(!intact)verifiedBefore=false;
      if(added.length>1 || (candidate && added[0]!==candidate)){
        uncertain=true;verifiedBefore=false;
      }
      if(added.length===1 && !candidate){candidate=added[0];trace('FAVORITE_SEEN');}
    };
    const applyAvatar=async(id,context,checkFavorite)=>{
      if(group)return group.apply(id,context,services,stage);
      try{
        return await applyStudioPersonal({services,client,profile,bytes,id,ctx:context,resource,checkFavorite,trace,
          onStage:stage,onVerified:value=>{avatarId=value;}});
      }catch(error){
        if(!updating){
          if(error?.flowCode==='RESOURCE_REGISTER_ERROR')failure='registration';
          else if(error?.flowCode==='RESOURCE_INVALID')failure='unsupported';
          else if(error?.flowCode==='RESOURCE_CONTENT_ERROR')failure=resource.failure || 'copy';
          else failure=studioStopReason(error,'target');
        }
        throw error;
      }
    };
    async function finish(id){
      studioNeedsReview='';
      // A group points at the sticker itself. Only the independent,
      // verified personal avatar can authorize a one-shot cleanup.
      if(group)return {status:'applied',cleanup:'linked'};
      // A delayed sync or a manual re-add can produce the same ID and
      // bytes. Recovery verifies the picture but cannot prove ownership.
      if(recovering)return {status:'applied',cleanup:'kept'};
      if(!verifiedBefore){
        trace('CLEANUP_BASELINE_UNVERIFIED');
        return {status:'applied',cleanup:'skipped'};
      }
      let cleanup='skipped';
      try{
        stage('cleanup');
        cleanup=await cleanupStudioSticker({services,id,avatarId,bytes,snapshot,issued,verifiedBefore,input,panel,ctx:ctx(),trace,
          verifyTarget:async scope=>{
            const p=await fetchStudioProfile(client,account,scope);
            return p.avatar===avatarId && p.name===profile.name;
          }});
      }catch(_){cleanup='unconfirmed';}
      if((cleanup==='removed' || cleanup==='absent') && accountValid()){
        try{onRemoved?.(services,account,id,trace);}catch(_){}
      }
      return {status:'applied',cleanup};
    }
    const stopped=reason=>({status:'stop',reason,addAttempted:issued,applyAttempted:updating});
    // Reconciliation is read-only. The second, separate action repeats
    // every check and can only apply this exact GIF. It cannot add a file.
    function offer(reason,confirmedList=null){
      if(!issued || updating || group || !snapshot || !accountValid() || uncertain ||
         !['sync','original','registration','copy','list-changed','denied','limited','matched'].includes(reason))return stopped(reason);
      expires??=performance.now()+180000;
      const remaining=expires-performance.now();
      if(remaining<=0)return stopped('expired');
      recovering=true;
      let used=false;
      return {status:confirmedList?'matched':'recover',reason,remaining,
        async next(){
          if(used || !accountValid() || performance.now()>=expires)return stopped('expired');
          used=true;
          failure='';
          try{
            return await bounded(()=>resume(confirmedList),confirmedList?45000:20000);
          }catch(error){
            const cause=failure || studioStopReason(error,'target');
            return cause==='list-changed'?stopped(cause):offer(cause);
          }
        }};
    }
    async function resume(confirmedList){
      const context=ctx(),prior=new Set(snapshot.ids);
      const inspect=()=>{
        requireStudioContext(context);
        const rows=studioList(services);
        const added=rows.ids.filter(id=>!prior.has(id));
        const missing=prior.size+added.length-rows.ids.length;
        if(!added.length && !candidate && !missing)throw Error('UNCONFIRMED');
        observe(added,missing===0);
        if(uncertain || added.length!==1 || missing>1)throw Error('AMBIGUOUS');
        if(rows.readOnly.has(candidate))throw Error('UNCONFIRMED');
        if(!studioSupported(candidate))throw Error('UNEXPECTED_MEDIA');
        return rows.ids.slice().sort().join(' ');
      };
      stage('verify');
      const key=inspect();
      const check=()=>{if(inspect()!==key)throw Error('CHANGED');};
      if(confirmedList && key!==confirmedList)throw Error('CHANGED');
      await sameProfile(context);
      check();
      const matches=async(id,kind)=>{
        try{
          const raw=await studioReadPending(services,id,context,check,trace,kind==='copy');
          if(!sameStudioBytes(bytes,raw))throw Error('DIFFERENT');
        }catch(error){failure=studioStopReason(error,kind);throw error;}
      };
      await matches(candidate,'original');
      // If the original attempt already registered a copy, make sure it
      // can be verified now before offering a new confirmation.
      if(!confirmedList && resource.id===candidate && resource.registration){
        stage('verifyCopy');
        await matches(resource.registration.fileName,'copy');
      }
      await sameProfile(context);
      check();
      if(!confirmedList)return offer('matched',key);
      stage('apply');
      const ok=await applyAvatar(candidate,context,check);
      if(ok!==true || !accountValid())return stopped('unconfirmed');
      return finish(candidate);
    }
    const media=new Map();
    try{
      if(type==='image/png'){
        if(favoriteId || !validStudioStill(bytes))return {status:'stop',reason:'invalid-image'};
        stage('recheck');
        await bounded(()=>sameProfile(ctx()),11000);
        if(!accountValid() || studioStillBusy(services))throw Error('CONTEXT');
        if(route==='native'){
          // Only if chosen before the click. Never fall back after a write.
          return still.handoff(bytes)?{status:'handoff'}:{status:'stop',reason:'no-editor'};
        }
        const priorReview=studioNeedsReview;
        const applied=await bounded(()=>applyStudioStill({
          services,client,group,profile,bytes,ctx:ctx(),stage,still,sameProfile
        }),42000);
        if(applied===true)studioNeedsReview=priorReview;
        return {status:applied===true?'applied':'stop',applyAttempted:updating};
      }
      if(direct){
        deadline=performance.now()+35000;
        const context=ctx();
        stage('verify');
        const result=await Promise.race([
          (async()=>{
            await sameProfile(context);
            requireStudioContext(context);
            if(!studioHas(services,favoriteId))throw Error('NOT_FAVORITE');
            const raw=await studioReadOriginal(services,favoriteId,context);
            if(!sameStudioBytes(bytes,raw))throw Error('CHANGED');
            requireStudioContext(context);
            stage('apply');
            return applyAvatar(favoriteId,context);
          })(),
          new Promise((_,fail)=>{timer=setTimeout(()=>{controller.abort();fail(Error('TIMEOUT'));},35000);})
        ]);
        if(result===true)studioNeedsReview='';
        return {status:result===true?'applied':'stop',applyAttempted:updating};
      }
      if(!input){
        stage('opening');
        await bounded(()=>sameProfile(ctx()),11000);
        if(!accountValid())throw Error('ACCOUNT');
        input=nativeFavoriteInput() || await revealStudioFavorites(ctx(),undo=>{undoPicker=undo;});
        if(!accountValid())throw Error('ACCOUNT');
        if(!input){
          manual=true;consumed=false;
          return {status:'assist'};
        }
      }
      // Auto-opening the picker can reveal its input before its data.
      // No upload has been issued. Keep this exact draft for a new click.
      try{studioList(services);}
      catch(_){manual=true;consumed=false;return {status:'assist'};}
      receipt=createAvatarReceipt({
        accountId:()=>nativeWorkspaceAccountId(services),active:accountValid,
        detect:detectAnimationFromBytes,profile:sameProfile,
        favorites:()=>{
          snapshot=studioList(services);
          if(!group){
            panel=input?.closest('.messages-stickers-panel');
            verifiedBefore=studioCleanupBaseline(services,snapshot,input,panel);
          }
          return snapshot;
        },
        addGif:(data,context)=>{
          const check=studioList(services);
          if(snapshot.ids.length!==check.ids.length || snapshot.ids.some((id,i)=>check.ids[i]!==id))throw Error('LIST');
          if(group)panel=input?.closest('.messages-stickers-panel');
          if(!panel?.isConnected || input.closest('.messages-stickers-panel')!==panel)throw Error('PICKER');
          // A recheck can only revoke cleanup. Later sync cannot turn an
          // uncertain pre-upload snapshot into permission to remove anything.
          verifiedBefore=verifiedBefore && studioCleanupBaseline(services,snapshot,input,panel);
          issued=addNativeFavorite(data,context,input,()=>{studioNeedsReview='add';issued=true;trace('ADD_SENT');});
          return issued;
        },
        afterFavorites:async(before,context)=>{
          let after;
          try{after=await waitStudioDelta(services,before,context,bytes,media,observe,trace);}
          catch(error){failure=studioStopReason(error,candidate?'original':'sync');throw error;}
          const old=new Set(before);
          const changed=after.ids.filter(id=>!old.has(id));
          if(changed.length===1 && studioSupported(changed[0]))reviewId=changed[0];
          else{
            if(changed.length===1)failure='unsupported';
            verifiedBefore=false;
          }
          return after;
        },
        readOriginal:(id,context)=>media.get(id)||studioReadOriginal(services,id,context),
        applyAvatar,onStage:stage
      },{timeoutMs:40000});
      const result=await receipt.start({confirmed:true,account,original:bytes});
      if(result.status==='applied')return await finish(result.id);
      // A different file is never silently substituted. Only a separate
      // trusted action may open the one new favorite for a fresh preview.
      const review=result.reason==='not-found' && reviewId && accountValid() &&
        media.has(reviewId) && detectAnimationFromBytes(media.get(reviewId)).animated ?
        Object.freeze({id:reviewId,account,target:group?{id:group.id,drawer:group.drawer,profile}:null}) : null;
      if(review)return {...stopped('different'),review};
      if(result.stage==='wait' && result.reason==='timeout')failure=candidate?'original':'sync';
      if(result.stage==='recheck')failure='target';
      return offer(uncertain?'ambiguous':failure || result.reason);
    }catch(_){
      return stopped(failure || 'unconfirmed');
    }finally{
      media.clear();if(!recovering)restorePicker();clearTimeout(timer);deadline=0;
    }
  }
  const acknowledge=()=>{if(accountValid() && !consumed)studioNeedsReview='';};
  return {prepare,readArtwork,availability,submit,close,acknowledge};
}
// Keep the editor separate from the gallery layout so it also works before
// the user has ever opened the quick picker.
function openAvatarStudio(cardName='',favoriteId='',review=null,groupMode=false,intent=null){
  if(!navigator.userActivation?.isActive || !host.isConnected || busy() || scanning ||
     root.querySelector('dialog[open]') || quickView || document.querySelector('#spga-avatar-workshop'))return;
  if(favoriteId && !studioSupported(favoriteId))return;
  const group=groupMode?bindStudioGroup():null;
  if(groupMode && (!group || (intent && (intent.groupId!==group.id || intent.groupName!==group.name)) || (review && (!review.target || review.target.id!==group.id ||
      review.target.drawer!==group.drawer || !studioSameProfile(review.target.profile,group.profile))))){
    notifyAction(ui('无法确认原群或编辑权限。请重新打开目标群设置。','Could not verify group or permissions. Reopen group settings.'),'error');
    return;
  }
  if(review?.target && !group)return;
  if(review){
    try{
      if(review.id!==favoriteId || assertWorkspaceAccount()!==review.account ||
         !studioHas(favoritesSyncServices,review.id))throw Error('CONTEXT');
    }catch(_){
      notifyAction(ui('账号或收藏已变化，请重新选择。','Account or favorites changed. Choose again.'),'error');return;
    }
  }else if(favoriteId && (selection().length!==1 || selection()[0]?.gifId!==favoriteId))return;
  if(intent && (!['file','current','sticker'].includes(intent.kind) ||
    (intent.kind==='sticker' && !studioSupported(intent.id))))return;
  if(!favoriteId && !cardName && !group && !intent)return;
  stopStudioWatch?.();
  const current={};
  studioView=current;
  const release=(interrupted=false,cancelled=false)=>{
    if(studioView!==current)return;
    studioView=null;
    count();
    if(host.dataset.open==='true')syncFavorites();
    if(intent && cancelled && !interrupted && host.isConnected)window.dispatchEvent(new Event('spga:collections-back'));
    if(interrupted && studioNeedsReview)notifyAction(ui('已停止后续操作。上次请求可能已经生效，请先核对头像和收藏。','Stopped further actions. Check your avatar and Favorites before trying again.'),'error');
  };
  try{
    const diagnostics=createStudioDiagnostics(detail=>queueMicrotask(()=>{
      // Never run page listeners between a write guard and its action.
      try{window.dispatchEvent(new CustomEvent('spga:workshop-step',{detail}));}catch(_){}
    }));
    diagnostics.record(group?'OPEN_GROUP':'OPEN_PERSONAL');
    const session=makeStudioSession({favoriteId,cardName,group,stickerId:intent?.id,onRemoved:watchStudioRemoval,trace:diagnostics.record,
      isCurrent:()=>studioView===current && current.ui?.active()===true,onInvalid:()=>current.ui?.invalidate()});
    current.ui=createStudioDialog({session,fromFavorite:!!favoriteId,group:!!group,locale:language.locale,onClose:release,
      diagnostics,diagnosticEnvironment,
      reviewing:!!review,onReview:item=>openAvatarStudio('',item.id,item,!!group),
      onFavorites:()=>{if(host.isConnected && !busy())revealWorkspace();}});
    count();
    current.ui.start(intent?.kind);
  }catch(_){current.ui?.close();release();}
}
host.__openStudio=(name,groupMode=false,intent=null)=>openAvatarStudio(name,'',null,groupMode,intent);
$('#avatarSelected').onclick=event=>{
  if(!event.isTrusted || busy() || scanning)return;
  const selected=selection();
  if(selected.length===1 && studioSupported(selected[0].gifId))openAvatarStudio('',selected[0].gifId);
};
