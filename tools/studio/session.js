// One preview and one confirmed action per session. All identifiers and
// decoded bytes are closure-local. The dialog only renders the person's name.
let studioNeedsReview='';
function makeStudioSession({favoriteId,cardName,group,stickerId,isCurrent,onInvalid,onRemoved}){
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
  const ctx=()=>Object.freeze({account,profile,active:accountValid,signal:controller.signal});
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
    const stage=value=>{if(value==='submitting'){updating=true;studioNeedsReview='update';}onStage(value);};
    const sameProfile=async context=>{
      requireStudioContext(context);
      const current=group?group.profile:await fetchStudioProfile(client,account,context);
      if(!studioSameProfile(profile,current))throw Error('PROFILE_CHANGED');
      if(favoriteId && !studioHas(services,favoriteId))throw Error('NOT_FAVORITE');
      return current;
    };
    let snapshot,reviewId,avatarId,panel,verifiedBefore=false;
    const applyAvatar=(id,context)=>group?group.apply(id,context,services,stage):
      applyStudioPersonal({services,client,profile,bytes,id,ctx:context,onStage:stage,onVerified:value=>{avatarId=value;}});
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
          issued=addNativeFavorite(data,context,input,()=>{studioNeedsReview='add';issued=true;});
          return issued;
        },
        afterFavorites:async(before,context)=>{
          const after=await waitStudioDelta(services,before,context,bytes,media);
          const old=new Set(before);
          const changed=after.ids.filter(id=>!old.has(id));
          if(changed.length===1 && studioSupported(changed[0]))reviewId=changed[0];
          else verifiedBefore=false;
          return after;
        },
        readOriginal:(id,context)=>media.get(id)||studioReadOriginal(services,id,context),
        applyAvatar,onStage:stage
      },{timeoutMs:40000});
      const result=await receipt.start({confirmed:true,account,original:bytes});
      if(result.status==='applied'){
        studioNeedsReview='';
        // A group points at the sticker itself, so there is no independent
        // copy to prove safe removal. An existing favorite never gets here.
        if(group)return {status:'applied',cleanup:'linked'};
        if(!verifiedBefore)return {status:'applied',cleanup:'skipped'};
        let cleanup='skipped';
        try{
          stage('cleanup');
          cleanup=await cleanupStudioSticker({services,id:result.id,avatarId,bytes,snapshot,issued,verifiedBefore,input,panel,ctx:ctx(),
            verifyTarget:async scope=>{
              const p=await fetchStudioProfile(client,account,scope);
              return p.avatar===avatarId && p.name===profile.name;
            }});
        }catch(_){cleanup='unconfirmed';}
        if((cleanup==='removed' || cleanup==='absent') && accountValid()){
          try{onRemoved?.(services,account,result.id);}catch(_){}
        }
        return {status:'applied',cleanup};
      }
      // A different file is never silently substituted. Only a separate
      // trusted action may open the one new favorite for a fresh preview.
      const review=result.reason==='not-found' && reviewId && accountValid() &&
        media.has(reviewId) && detectAnimationFromBytes(media.get(reviewId)).animated ?
        Object.freeze({id:reviewId,account,target:group?{id:group.id,drawer:group.drawer,profile}:null}) : null;
      return {status:result.status,reason:result.reason,addAttempted:issued,applyAttempted:updating,review};
    }catch(_){
      return {status:'stop',reason:'unconfirmed',addAttempted:issued,applyAttempted:updating};
    }finally{
      media.clear();restorePicker();clearTimeout(timer);deadline=0;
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
    const session=makeStudioSession({favoriteId,cardName,group,stickerId:intent?.id,onRemoved:watchStudioRemoval,
      isCurrent:()=>studioView===current && current.ui?.active()===true,onInvalid:()=>current.ui?.invalidate()});
    current.ui=createStudioDialog({session,fromFavorite:!!favoriteId,group:!!group,locale:language.locale,onClose:release,
      reviewing:!!review,onReview:item=>openAvatarStudio('',item.id,item,!!group)});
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
