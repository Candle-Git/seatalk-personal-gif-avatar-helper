// The editor renders a local preview before allowing any upload.
// The session interface deliberately offers no chat or message operations.
function createStudioDialog({session,fromFavorite=false,group=false,locale='zh',onClose,reviewing=false,onReview,onFavorites,diagnostics,diagnosticEnvironment}){
  const t=(zh,en)=>locale==='en'?en:zh;
  const trace=diagnostics.record;
  const layer=document.createElement('section');
  layer.id='spga-avatar-workshop';
  const dom=layer.attachShadow({mode:'closed'});
  const label=group?(reviewing?t('核对群头像','Review group avatar'):t('群头像工坊','Group avatar workshop')):reviewing?t('核对新收藏','Review new favorite'):t('头像工坊','Avatar workshop');
  const action=group?t('更换群头像','Change group avatar'):t('确认更换','Confirm change');
  const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" width="23" height="23"><path d="M10 4c.7 6 2 7.5 8 8-6 .8-7.2 2.4-8 8-.9-5.7-2.1-7.2-8-8 5.8-.5 7.1-2.1 8-8Z"/><path d="M19 2v6m-3-3h6m-2 12v4m-2-2h4"/></svg>';
  const art=localStudio.AvatarArt;
  const buttons=(items,kind)=>items.map(([key,zh,en])=>{
    const name=t(zh,en);
    const swatch='<canvas width="112" height="112" aria-hidden="true"></canvas>';
    return '<button type="button" data-'+kind+'="'+key+'" aria-pressed="false" title="'+name+'">'+
      swatch+'<span>'+name+'</span></button>';
  }).join('');
  const borders=buttons(art.decor.frames,'border'), effects=buttons(art.decor.effects,'fx');
  const sizes=[32,40,45,48];
  const small=sizes.map(n=>'<div><span class="mini" style="width:'+n+'px;height:'+n+'px"><canvas width="'+(n*2)+'" height="'+(n*2)+'"></canvas><img hidden alt=""></span>'+n+' px</div>').join('');
  const closeText=t('关闭','Close');
  // WebKit may reuse stale viewport units across separate shadow roots.
  // Include the layout size so reopening after resize gets a fresh sheet.
  dom.innerHTML=`<style>/* region ${innerWidth} ${innerHeight} *//*STUDIO_CSS*/</style>
    <dialog aria-labelledby="heading" aria-describedby="account note" lang="${locale==='en'?'en':'zh-CN'}" data-target="${group?'group':'personal'}">
      <header><span class="mark">${icon}</span><div><h2 id="heading">${label}</h2><span id="account"></span></div>
        <button type="button" class="close" id="close" aria-label="${closeText}">×</button></header>
      <main>
        <div class="workbench" data-tray="borders"><div class="photo">
        <div id="sources" role="group" aria-label="${t('图片来源','Image source')}">
          <button id="current" type="button" disabled>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M5.5 18a7 6 0 0 1 13 0"/></svg>
            <strong>${t('当前头像','Current avatar')}</strong>
            <small>${t('给原来的动图加特效','Keep the original motion')}</small>
          </button>
          <button id="again" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 3 3 4-5 5 6"/></svg>
            <strong>${t('本地选图','Choose file')}</strong>
            <small>JPG · PNG · WebP · GIF</small>
          </button>
        </div>
        <section class="preview" hidden>
          <div id="frame" role="group" aria-label="${t('方形头像预览','Square avatar preview')}">
            <canvas width="512" height="512"></canvas><img hidden alt="${t('生成效果','Avatar preview')}">
          </div>
          <div class="sizes">${small}</div>
        </section>
        <div class="adjust">
          <div class="row">
            <label for="zoom">${t('缩放','Zoom')}</label>
            <input id="zoom" type="range" min="100" max="260" value="100" step="1">
            <span id="scale">100%</span><button id="reset" aria-label="${t('重置构图','Reset crop')}" title="${t('重置构图','Reset crop')}">↺</button>
          </div>
        </div>
        </div>
        <section id="editing" hidden>
          <div id="looksHost"></div>
          <div class="traynav" role="group" aria-label="${t('编辑工具','Editing tools')}">
            <button type="button" aria-pressed="true" data-tool="borders">${t('边框','Frames')}</button>
            <button type="button" aria-pressed="false" data-tool="motion">${t('特效','Effects')}</button>
          </div>
          <div class="tray">
            <div class="key"><strong>${t('边框','Frames')}</strong><button type="button" role="switch" id="frameMotion" aria-checked="false" disabled>${t('动态边框','Animate frame')}<i aria-hidden="true"></i></button></div>
            <div class="choice borders" role="group" aria-label="${t('边框','Frames')}">${borders}</div>
          </div>
          <div class="tray">
            <div class="key"><strong>${t('特效','Effects')}</strong></div>
            <div class="choice motion" role="group" aria-label="${t('特效','Effects')}">${effects}</div>
          </div>
        </section>
        </div>
        <div class="links">
          <span id="format"></span>
          <a id="save" hidden download="Winter-Avatar.gif">${t('保存 GIF','Save GIF')}</a>
          <span id="info"></span></div>
        <progress hidden max="1" value="0" aria-label="${t('生成进度','Rendering')}"></progress>
        <div id="status" role="status" aria-live="polite" hidden></div>
        <section id="diagnosticTools" hidden aria-label="${t('本次工坊诊断','Workshop diagnostics')}">
          <div class="diagnosticRow">
            <span>${t('仅本次 · 不含账号或图片','This attempt only · No account or images')}</span>
            <button type="button" id="copyLog">${t('复制诊断','Copy report')}</button>
            <button type="button" id="saveLog">${t('导出日志','Export JSON')}</button>
          </div>
          <div id="logFeedback" role="status"></div>
          <textarea id="manualLog" readonly hidden aria-label="${t('脱敏诊断','Sanitized report')}"></textarea>
        </section>
      </main>
      <footer hidden><div class="guidance"><span id="note"></span>
        <button id="myStickers" type="button" hidden>${t('打开我的表情','Open My stickers')}</button>
      </div><button id="apply" type="button" disabled>${action}</button></footer>
    </dialog>
    <aside class="dock" hidden>
      <img id="dockImg" alt=""><div><p>${t('作品保留 3 分钟。打开 SeaTalk 表情栏的 ♥ 收藏并滑到顶部，核对好后自动返回。','Draft kept for 3 minutes. Open ♥ Favorites in SeaTalk and scroll to the top. The preview will return when ready.')}</p>
      <button id="resume">${t('返回预览','Back to preview')}</button></div>
      <button class="close" id="discard" aria-label="${t('放弃草稿','Discard draft')}">×</button>
    </aside>`;
  const $=q=>dom.querySelector(q), all=q=>Array.from(dom.querySelectorAll(q));
  const dlg=$('dialog'),frame=$('#frame'),canvas=$('#frame canvas'),result=$('#frame img'),button=$('#apply');
  const note=$('#note'),info=$('#info'),save=$('#save'),account=$('#account'),progress=$('progress'),status=$('#status');
  const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp,image/gif';
  input.hidden=true;dom.append(input);
  document.body.append(layer);
  const checkImage=(bytes,direct)=>{
    const d=detectAnimationFromBytes(bytes);
    const w=bytes[6]+256*bytes[7],h=bytes[8]+256*bytes[9];
    if(!w || !h || w*h>16777216 || !d.verified || !d.animated || d.format!=='gif' ||
       bytes[bytes.length-1]!==0x3b || (!direct && (w!==h || bytes.length>=2000000)))throw Error('IMAGE');
  };
  let serial=0,delay,renderJob,raf,watcher,parked=false,returnTimer,deadline,disposed=false,terminal=false;
  let draft,preview,prepared=false,preparing,submitting=false,drag,effect='none',border='plain',readyMode='';
  let nextStep,unlockTimer,showFavorites=false;
  const canEdit=()=>!disposed && !terminal && !reviewing && !submitting && !nextStep;
  const sources=$('#sources'),current=$('#current'),choose=$('#again'),footer=$('footer');
  const sourceChoice=hasImage=>{
    sources.hidden=fromFavorite;
    sources.classList.toggle('compact',hasImage);
    $('.preview').hidden=footer.hidden=!hasImage;
    current.disabled=!prepared || submitting || terminal;
    choose.disabled=submitting || terminal;
    current.setAttribute('aria-pressed',String(draft?.origin==='current'));
    choose.setAttribute('aria-pressed',String(draft?.origin==='file'));
  };
  const guard=k=>k===serial && !disposed && !terminal;
  const tools=$('#diagnosticTools'),feedback=$('#logFeedback'),manualLog=$('#manualLog');
  let logRequest=0;
  async function exportLog(event){
    if(!event.isTrusted || event.detail>1 || tools.hidden || disposed || !dlg.open || !layer.isConnected)return;
    const request=++logRequest;
    const report=JSON.stringify({schema:2,environment:diagnosticEnvironment,workshop:diagnostics.snapshots(locale!=='en')},null,2);
    const download=event.currentTarget===$('#saveLog');
    const active=()=>request===logRequest && !disposed && dlg.open && !tools.hidden;
    manualLog.hidden=true;manualLog.value='';feedback.textContent='';
    try{
      if(download)downloadDiagnosticReport(report);
      else await navigator.clipboard.writeText(report);
      if(active())feedback.textContent=download?t('已请求下载 JSON','Download requested'):t('已复制诊断','Report copied');
    }catch(_){
      if(!active())return;
      feedback.textContent=t('请手动复制下方诊断。','Copy the report below manually.');
      manualLog.hidden=false;manualLog.value=report;manualLog.focus();manualLog.select();
    }
  }
  $('#copyLog').onclick=$('#saveLog').onclick=exportLog;
  const notify=(msg='',tone='',code='')=>{
    status.hidden=!msg;status.textContent=msg;status.dataset.tone=tone;
    if(code)status.dataset.code=code;else delete status.dataset.code;
    ++logRequest;tools.hidden=tone!=='warn';feedback.textContent='';
    manualLog.hidden=true;manualLog.value='';
  };
  const details=()=>{
    if(preview?.unchanged)return !draft?.source.motion?t('试试边框或特效。','Try a frame or effect.'):t('可加边框或特效，原动画会保留。','Add a frame or effect and keep the original motion.');
    if(preview?.type==='image/png' || (!preview && draft && art.isPng(draft)))return group?
      t('PNG 不加入收藏。群成员可能收到通知。','No sticker added. Members may be notified.'):
      t('直接使用这张 PNG，不加入收藏。','Applies this PNG without adding a sticker.');
    if(group){
      return reviewing?
        t('动图与原文件不同。确认后群成员可见，表情会保留。','Different GIF. Visible to group members after confirmation. The sticker stays in Favorites.'):
        t('群成员可见，可能有群通知。群头像引用这张表情，收藏会保留。','Visible to members. SeaTalk may notify the group. The linked sticker stays in Favorites.');
    }
    if(reviewing)return t('动图与原文件不同，确认后保留此收藏。','Different GIF. This sticker stays in Favorites.');
    if(fromFavorite && !preview?.edited)return t('只更换个人头像，保留原收藏。','Your existing favorite will be kept.');
    return t('临时加入收藏，核对成功才移除。不发消息。','Adds to Favorites. Removes the sticker only after verification. No messages.');
  };
  note.textContent=details();
  sourceChoice(false);
  function cancelWork(){
    ++serial;clearTimeout(delay);renderJob?.abort();renderJob=null;
    cancelAnimationFrame(raf);raf=0;progress.hidden=true;
  }
  function releasePreview(){
    for(const el of [...all('.preview img'),$('#dockImg')]){el.hidden=true;el.removeAttribute('src');}
    for(const el of all('.preview canvas'))el.hidden=false;
    save.hidden=true;save.removeAttribute('href');
    if(preview)URL.revokeObjectURL(preview.url);
    preview=null;readyMode='';button.disabled=true;info.textContent='';$('#format').textContent='';
  }
  function close(){
    if(disposed)return;
    if(submitting && !terminal)trace('CANCELLED');
    nextStep=null;clearTimeout(unlockTimer);
    disposed=true;cancelWork();clearInterval(watcher);clearTimeout(returnTimer);clearTimeout(deadline);
    session.close();releasePreview();releaseDraft();
    window.removeEventListener('pagehide',close);
    if(dlg.open)dlg.close();layer.remove();onClose(submitting,!terminal);
  }
  function invalidate(){
    if(disposed || terminal)return;
    trace('TARGET_CHANGED');
    if(!layer.isConnected)return close();
    const writing=submitting;
    nextStep=null;clearTimeout(unlockTimer);
    $('#myStickers').hidden=true;
    submitting=false;terminal=true;cancelWork();releasePreview();clearInterval(watcher);clearTimeout(returnTimer);
    if(parked)resume();
    if(!dlg.open && layer.isConnected)dlg.showModal();
    session.close();account.textContent='';account.removeAttribute('title');releaseDraft();
    for(const c of all('canvas'))c.width=c.width;
    note.textContent='';$('#editing').hidden=sources.hidden=$('.preview').hidden=true;footer.hidden=false;
    notify(group?t('群、权限或账号已变化，已停止。请核对群头像和收藏。','Group, permissions or account changed. Check the group avatar and Favorites.'):writing?t('账号状态变化，已停止后续操作。请核对收藏和当前头像。','Account changed. Check Favorites and your avatar.'):
      t('账号状态变化，请重新打开工坊。','Account changed. Reopen the workshop.'),'warn');
    button.disabled=false;button.textContent=closeText;
  }
  function show(){
    if(disposed || !layer.isConnected || parked)return;
    if(!dlg.open)dlg.showModal();
  }
  function park(){
    if(disposed || submitting || terminal || !preview || !prepared)return;
    parked=true;dlg.close();$('.dock').hidden=false;
    $('#dockImg').src=preview.url;$('#dockImg').hidden=false;
    returnTimer=setTimeout(close,180000);
  }
  function resume(){
    if(!parked || disposed)return;
    clearTimeout(returnTimer);parked=false;readyMode='';$('.dock').hidden=true;
    $('#dockImg').removeAttribute('src');show();sync();
  }
  // Record blocked states on transition, never at every polling tick. A user
  // who cannot reach Confirm still has a useful report to export.
  const gateCodes={
    'no-editor':'EDITOR_UNAVAILABLE',busy:'PROFILE_BUSY',missing:'FAVORITE_MISSING',
    list:'INVENTORY_LOADING','list-row':'INVENTORY_ROW','list-conflict':'INVENTORY_CONFLICT',
    'list-duplicate':'INVENTORY_DUPLICATE',picker:'PICKER_REQUIRED',review:'REVIEW_REQUIRED'
  };
  let lastGate='';
  function sync(){
    if(terminal || disposed || submitting || nextStep)return;
    if(!prepared || !preview){button.disabled=true;return;}
    if(preview.unchanged){
      note.textContent=details();button.disabled=true;return;
    }
    const ready=session.availability(preview.type,preview.edited);
    if(parked && !['ready','account','missing'].includes(ready))return;
    if(readyMode===ready && !parked)return;
    const gate=gateCodes[ready]||'';
    if(gate!==lastGate || (gate && !readyMode)){
      if(gate)trace(gate);
      else if(['ready','automatic','native'].includes(ready))trace('READY');
      lastGate=gate;
    }
    if(ready==='no-editor' || ready.startsWith('list'))notify('','warn');
    readyMode=ready;
    button.disabled=true;button.textContent=action;note.textContent=details();
    if(ready==='account')return invalidate();
    if(ready==='review'){
      note.textContent=t('上次结果未确认。请先核对头像和收藏，避免重复提交。','Check your avatar and Favorites for the previous attempt first.');
      button.textContent=t('我已核对','Reviewed');button.disabled=false;return;
    }
    if(ready==='busy'){
      note.textContent=t('SeaTalk 正在更新资料，请稍候。','SeaTalk is updating your profile. Please wait.');
      return;
    }
    if(ready==='native'){
      note.textContent=group?t('将 PNG 交给 SeaTalk，群成员可能收到通知。','Send the PNG to SeaTalk. Members may be notified.'):
        t('在 SeaTalk 中完成裁剪并保存，不加入收藏。','Finish cropping and save in SeaTalk. No sticker is added.');
      button.textContent=group?action:t('去裁剪','Crop in SeaTalk');button.disabled=false;
      return;
    }
    if(ready==='no-editor'){
      note.textContent=t('暂时无法核对上传入口。可先保存 PNG，未上传。','Upload unavailable. You can still save the PNG. Nothing was uploaded.');
      return;
    }
    if(ready==='missing'){
      notify(t('表情已不在收藏中，请重新选择。','This sticker is no longer in Favorites.'),'warn');return;
    }
    if(ready.startsWith('list')){
      note.textContent=ready==='list-conflict'?
        t('有一条收藏的标识不一致。可先保存 GIF，再核对收藏。','A favorite has conflicting IDs. Save the GIF and check Favorites.'):
        ready==='list-duplicate'?t('收藏里有重复记录。可先保存 GIF，再核对收藏。','Duplicate favorites found. Save the GIF and check Favorites.'):
        ready==='list-row'?t('有收藏暂时无法识别。可先保存 GIF，再核对收藏。','A favorite could not be identified. Save the GIF and check Favorites.'):
        t('收藏尚未加载。打开 ♥ 收藏后会自动返回，作品会保留。','Favorites not loaded. Open ♥ Favorites to return with your draft.');
      button.textContent=t('去核对收藏','Check Favorites');button.disabled=false;return;
    }
    if(ready==='picker'){
      note.textContent=t('首次使用需打开一次 ♥ 收藏，作品会保留。','Open ♥ Favorites once. Your draft will be kept.');
      button.textContent=t('去打开收藏','Show how');button.disabled=false;return;
    }
    if(!['ready','automatic'].includes(ready))return;
    if(prepared)notify();
    if(ready==='automatic' && !group)note.textContent=t('将切到 ♥ 收藏，核对头像成功后自动移除临时 GIF。不发消息。','Opens Favorites and removes the temporary GIF after verification. No messages.');
    if(parked){readyMode='';resume();return;}
    button.disabled=false;
  }
  async function prepare(){
    account.textContent=group?t('正在核对目标群…','Checking the group…'):t('正在核对个人资料…','Checking your profile…');
    try{
      const data=await session.prepare();
      if(disposed || terminal)return;
      trace('TARGET_READY');
      account.textContent=(group?t('目标群 · ','Group · '):t('我的头像 · ','My avatar · '))+data.name;
      account.title=account.textContent;prepared=true;
      current.disabled=false;
      if(fromFavorite){
        if(reviewing){trace('SOURCE_FAVORITE');sourceChoice(true);await display(data.bytes,serial,'image/gif',{direct:true});}
        else await loadSource('favorite',data.bytes);
      }
      sync();
    }catch(error){
      if(disposed || terminal)return;
      trace('TARGET_FAILED',error?.httpStatus);
      account.textContent=t('暂时无法应用','Cannot apply yet');
      if(group && ['SERVICE','TIMEOUT'].includes(error?.message)){
        notify(t('SeaTalk 尚未就绪。可先保存图片，刷新后再打开群设置。','SeaTalk is not ready. Save the image, reload, and reopen group settings.'),'warn');
        return;
      }
      if(group && error?.message==='ACCOUNT'){
        notify(t('无法核对登录账号。请确认登录后重新打开群设置。','Check your sign-in and reopen group settings.'),'warn');
        return;
      }
      if(group){
        if(fromFavorite)$('.preview').hidden=true;
        notify(t('无法核对原群或编辑权限，请从群设置重新打开。','Could not verify the group or edit access. Reopen from group settings.'),'warn');
      }else if(fromFavorite){
        $('.preview').hidden=true;
        notify(t('无法确认这是收藏中的动态 GIF，请返回重选。','Cannot verify this favorite as an animated GIF. Choose another.'),'warn');
      }else{
        notify(t('当前个人资料无法核对。仍可保存图片，未上传。','Could not verify your profile. You can still save the image. Nothing was uploaded.'),'warn');
      }
    }
  }
  function startSession(){
    show();
    if(!preparing)preparing=prepare();
    if(!watcher)watcher=setInterval(()=>{
      if(!layer.isConnected || (!dlg.open && !parked))return close();
      if(prepared && !submitting && !terminal && preview)sync();
    },450);
  }
  async function display(bytes,k,type='image/gif',{direct=false,unchanged=false,edited=false}={}){
    if(!guard(k))return;
    if(type==='image/png'){
      if(fromFavorite || !draft || !art.isPng(draft) || !validStudioStill(bytes))throw Error('IMAGE');
    }else if(type==='image/gif')checkImage(bytes,direct || unchanged);
    else throw Error('IMAGE');
    const url=URL.createObjectURL(new Blob([bytes],{type}));
    const loaded=new Image();
    try{
      loaded.src=url;await loaded.decode();
      if(!guard(k)){URL.revokeObjectURL(url);return;}
      if(!loaded.complete || !loaded.naturalWidth || !loaded.naturalHeight)throw Error('IMAGE');
      for(const img of all('.preview img'))img.src=url;
      await result.decode();
      if(!guard(k)){URL.revokeObjectURL(url);return;}
      if(!result.complete || result.naturalWidth!==loaded.naturalWidth || result.naturalHeight!==loaded.naturalHeight)throw Error('IMAGE');
      cancelAnimationFrame(raf);raf=0;
      for(const el of all('.preview canvas'))el.hidden=true;
      for(const img of all('.preview img'))img.hidden=false;
      preview={bytes,url,k,type,edited,unchanged};
      trace(type==='image/png'?'PNG_READY':'GIF_READY');
      $('#format').textContent=type==='image/png'?'PNG':t('动态 GIF','Animated GIF');
      info.textContent=loaded.naturalWidth+' × '+loaded.naturalHeight+' · '+Math.ceil(bytes.length/1000)+' KB';
      progress.hidden=true;
      if(edited && draft && !unchanged){
        const format=type==='image/png'?'PNG':'GIF';
        save.href=url;save.download='Winter-Avatar.'+format.toLowerCase();
        save.textContent=t('保存 ','Save ')+format;save.hidden=false;
      }
      if(prepared)notify();
      sync();
    }catch(e){URL.revokeObjectURL(url);throw e;}
  }
  /*EDITOR*/
  let reviewOffer=null;
  const previewVisible=()=>!!preview && !preview.unchanged && dlg.open && !parked && preview.k===serial &&
    result.complete && result.naturalWidth>0 && result.src===preview.url && !result.hidden && layer.isConnected;
  function explain(reason){
    const messages={
      sync:t('收藏尚未同步，头像未更换。','Favorites have not synced yet. Your avatar is unchanged.'),
      original:t('已看到新收藏，暂时读不到原图。头像未更换。','The new favorite is visible, but its GIF could not be read. Your avatar is unchanged.'),
      registration:t('动图已收藏，SeaTalk 未能准备头像。','The GIF is in Favorites. SeaTalk could not prepare the avatar.'),
      copy:t('动图已收藏，暂时读不到头像副本。头像未更换。','The GIF is in Favorites, but the avatar copy could not be read. Your avatar is unchanged.'),
      denied:t('SeaTalk 拒绝了图片读取请求，头像未更换。','SeaTalk denied access to the image. Your avatar is unchanged.'),
      limited:t('图片读取过于频繁，请稍后再核对。头像未更换。','Image requests are limited. Check again later. Your avatar is unchanged.'),
      'list-changed':t('收藏列表有变化，头像未更换。','Favorites changed. Your avatar is unchanged.'),
      ambiguous:t('无法确定哪张是刚加入的动图，头像未更换。','Could not identify a single new GIF. Your avatar is unchanged.'),
      different:t('读取到的图片与预览不同，头像未更换。','The image differs from the preview. Your avatar is unchanged.'),
      unsupported:t('无法验证动图格式，头像未更换。','Could not verify the file format. Your avatar is unchanged.'),
      target:t('无法核对原账号、头像或收藏，已停止。','Could not verify the original profile or favorite. Stopped.'),
      expired:t('核对已超时，头像未更换。','The check expired. Your avatar is unchanged.')
    };
    if(Object.hasOwn(messages,reason))notify(messages[reason],'warn',reason);
    else notify(t('未提交头像更换，请核对收藏。','No avatar change submitted. Check Favorites.'),'warn','unverified');
  }
  function offerNext(outcome){
    nextStep=outcome.next;
    const matched=outcome.status==='matched';
    $('#myStickers').hidden=matched || !onFavorites;
    if(matched){
      notify(t('已核对，收藏中的动图与预览完全一致。','The GIF in Favorites matches your preview.'),'ok','matched');
      note.textContent=t('确认后只更换头像，保留这张收藏。','Confirm to change your avatar and keep this favorite.');
    }else{
      explain(outcome.reason);
      note.textContent=t('核对时不会重复收藏，也不会换头像。','Checking will not add a sticker or change your avatar.');
    }
    button.textContent=matched?action:t('重新核对收藏','Recheck Favorites');
    // Ignore the second half of a double-click even if a fast read has
    // already turned the check button into a confirmation button.
    unlockTimer=setTimeout(()=>{if(nextStep===outcome.next)button.disabled=false;},matched?650:260);
    returnTimer=setTimeout(()=>{
      if(nextStep!==outcome.next || disposed || terminal)return;
      nextStep=null;terminal=true;clearInterval(watcher);session.close();$('#myStickers').hidden=true;
      trace('EXPIRED');
      explain('expired');note.textContent='';button.textContent=t('完成','Done');button.disabled=false;
    },outcome.remaining);
  }
  function reportReturn(){
    if(disposed || !terminal || !dlg.open || !layer.isConnected)return false;
    clearTimeout(deadline);
    notify(t('个人头像已更换。临时表情又出现在收藏中，助手不会再次移除。','Avatar updated. The temporary sticker reappeared in Favorites. The helper won’t remove it again.'),'warn');
    return true;
  }
  async function confirm(event){
    if(!event.isTrusted || event.detail>1 || button.disabled || disposed || submitting)return;
    if(terminal){
      const selected=reviewOffer;reviewOffer=null;
      close();
      if(selected)onReview?.(selected);
      else if(showFavorites)onFavorites?.();
      return;
    }
    if(!prepared || !previewVisible())return;
    const step=nextStep;
    if(step){
      trace(status.dataset.code==='matched'?'CONFIRM_AGAIN':'RECHECK');
      nextStep=null;clearTimeout(returnTimer);clearTimeout(unlockTimer);
    }else{
      const state=session.availability(preview.type,preview.edited);
      if(state==='review' && state===readyMode){
        session.acknowledge();button.disabled=true;
        deadline=setTimeout(()=>{if(!disposed && !terminal)sync();},650);return;
      }
      if(state!==readyMode)return sync();
      if(state==='picker' || state.startsWith('list'))return park();
      if(!['ready','automatic','native'].includes(state))return sync();
      trace(preview.type==='image/png'?'CONFIRM_PNG':'CONFIRM_GIF');
    }
    submitting=true;button.disabled=true;button.textContent=t('处理中…','Working…');note.textContent='';$('#myStickers').hidden=true;
    frame.removeAttribute('tabindex');drag=null;
    $('#editing').hidden=sources.hidden=true;
    const mode=preview.type;
    const labels={
      opening:t('正在打开收藏…','Opening Favorites…'),
      validate:t('检查动图…','Checking animation…'),snapshot:t('核对账号和收藏…','Checking account and favorites…'),
      add:t('正在加入收藏…','Adding to Favorites…'),wait:t('等待收藏同步…','Waiting for Favorites…'),
      verify:t('正在核对原图…','Verifying the GIF…'),recheck:t('正在核对头像…','Checking your profile…'),
      upload:t('正在上传 PNG…','Uploading PNG…'),verifyPng:t('正在核对上传的图片…','Verifying the uploaded PNG…'),
      apply:t('正在准备头像…','Preparing avatar…'),submitting:t('正在更换头像…','Updating avatar…'),
      verifyCopy:t('正在核对头像副本…','Checking the avatar copy…'),
      checking:t('核对更换结果…','Checking the result…'),
      cleanup:t('头像已更换，正在核对临时表情，请稍候…','Avatar updated. Checking the temporary sticker in Favorites…')
    };
    let outcome;
    try{
      outcome=step?await step():await session.submit(preview.bytes,stage=>{if(!disposed && !terminal)notify(labels[stage]);},mode,preview.edited);
    }catch(_){outcome={status:'stop',applyAttempted:true};}
    if(disposed || terminal)return;
    if(outcome.status==='applied'){
      trace(mode==='image/png' && !outcome.applyAttempted?'UNCHANGED':'UPDATED');
      const cleanup={returned:'RETURNED',skipped:'SKIPPED',unconfirmed:'REMOVE_UNKNOWN',removed:'REMOVED',absent:'ABSENT',linked:'LINKED',kept:'KEPT'};
      if(cleanup[outcome.cleanup])trace(cleanup[outcome.cleanup]);
      else if(mode==='image/gif' && fromFavorite)trace('KEPT');
    }else if(outcome.status==='handoff')trace('NATIVE_EDITOR');
    else if(outcome.status==='assist')trace('ASSIST');
    else if(outcome.status==='matched')trace('MATCHED');
    else if(outcome.applyAttempted)trace('UPDATE_UNKNOWN');
    else{
      const stopped={sync:'SYNC_DELAYED',original:'ORIGINAL_FAILED',registration:'REGISTER_FAILED',copy:'COPY_FAILED',
        'list-changed':'LIST_CHANGED',ambiguous:'AMBIGUOUS',different:'DIFFERENT',unsupported:'UNSUPPORTED',
        target:'TARGET_CHANGED',expired:'EXPIRED',denied:'READ_DENIED',limited:'RATE_LIMITED'};
      trace(stopped[outcome.reason]||'STOPPED');
    }
    if(outcome.status==='handoff' && mode==='image/png'){
      submitting=false;close();return;
    }
    if(outcome.status==='assist'){
      submitting=false;$('#editing').hidden=!draft;sources.hidden=fromFavorite;
      if(draft){frame.tabIndex=0;syncTools();}
      readyMode='';notify();sync();park();return;
    }
    if(outcome.next && (outcome.status==='recover' || outcome.status==='matched')){
      submitting=false;
      return offerNext(outcome);
    }
    submitting=false;terminal=true;clearInterval(watcher);session.close();note.textContent='';
    button.textContent=t('完成','Done');button.disabled=false;
    if(mode==='image/png'){
      if(outcome.status==='applied'){
        notify(!outcome.applyAttempted?t('当前头像已是这张图，无需再次更换。','This picture is already in use.'):
          group?t('群头像已更换。','Group avatar updated.'):t('个人头像已更换。','Avatar updated.'),'ok');
        deadline=setTimeout(close,2100);
      }else if(outcome.applyAttempted){
        notify(group?t('更换结果未确认。请核对群头像，没有自动重试。','Update unconfirmed. Check the group avatar. No automatic retry.'):
          t('更换结果未确认。请核对个人头像，没有自动重试。','Update unconfirmed. Check your avatar. No automatic retry.'),'warn');
      }else notify(t('未能核对图片或目标，未提交头像更换。可先保存 PNG。','Could not verify the image or target. No change submitted. You can still save the PNG.'),'warn');
      return;
    }
    if(outcome.status==='applied'){
      if(outcome.cleanup==='returned'){
        reportReturn();
        return;
      }
      if(outcome.cleanup==='unconfirmed' || outcome.cleanup==='skipped'){
        notify(outcome.cleanup==='skipped'?
          t('个人头像已更换。未能安全核对临时表情，未自动移除。','Avatar updated. The helper could not verify that removal was safe, so it skipped this step.'):
          t('头像已更换，临时表情移除结果未确认。请核对收藏，无需再次更换。','Avatar updated. Removal unconfirmed. Check Favorites without resubmitting.'),'warn');
        return;
      }
      notify(group?
        t('已看到新群头像。群头像仍在使用这张表情，已保留在收藏中。','New group avatar observed. Its sticker stays in Favorites because the group uses it.'):
        outcome.cleanup==='removed'?t('个人头像已更换。已核对当前收藏，临时表情已移除。','Avatar updated. Temporary sticker removed from the current Favorites list.'):
        outcome.cleanup==='absent'?t('个人头像已更换。临时表情已不在当前收藏中。','Avatar updated. The temporary sticker is no longer in the current Favorites list.'):
        t('个人头像已更换，这张收藏已保留。','Avatar updated. The sticker stays in Favorites.'),'ok');
      deadline=setTimeout(close,2100);
    }
    else if(outcome.review && onReview){
      reviewOffer=outcome.review;
      button.textContent=t('查看新收藏','Review sticker');
      notify(t('有一张新收藏与原文件不同。头像未更换。','One new favorite differs from the original. Your avatar was not changed.'),'warn');
    }
    else if(group)notify(outcome.applyAttempted?
      t('群头像更换结果未确认，请核对目标群。没有自动重试。','Group update unconfirmed. Check the group before trying again.'):
      t('未提交群头像更换。请核对群设置和收藏。','No group update submitted. Check group settings and Favorites.'),'warn');
    else if(outcome.applyAttempted)notify(t('更换结果未确认，请先核对当前头像。没有自动重试。','Update unconfirmed. Check your avatar before retrying.'),'warn');
    else if(outcome.addAttempted){
      explain(outcome.reason);
      if(onFavorites && outcome.reason!=='target'){
        showFavorites=true;
        note.textContent=t('选中动图后点「设为头像」。','Select the GIF and choose Set as avatar.');
        button.textContent=t('打开我的表情','Open My stickers');
      }
    }
    else if(fromFavorite && ['registration','copy','denied','limited','different','unsupported'].includes(outcome.reason))explain(outcome.reason);
    else notify(t('当前资料或收藏无法核对，已停止，未提交头像。','Could not verify the profile or sticker. No avatar change submitted.'),'warn');
  }
  button.onclick=confirm;
  $('#myStickers').onclick=event=>{
    if(!event.isTrusted || event.detail>1 || !nextStep || submitting || disposed || terminal ||
       $('#myStickers').hidden || !previewVisible())return;
    terminal=true;close();onFavorites?.();
  };
  button.onkeydown=event=>{if(event.repeat && (event.key==='Enter' || event.key===' '))event.preventDefault();};
  $('#close').onclick=$('#discard').onclick=close;
  $('#resume').onclick=resume;
  dlg.addEventListener('cancel',e=>{e.preventDefault();close();});
  dlg.addEventListener('close',()=>{if(!parked && !dlg.open)close();});
  window.addEventListener('pagehide',close,{once:true});
  const active=()=>layer.isConnected && (dlg.open || parked && !submitting) && (!(submitting || nextStep) || previewVisible());
  return {start:kind=>{
    startSession();
    if(!fromFavorite && kind){
      if(kind==='file')pickFile();
      else void loadSource(kind);
    }
  },close,invalidate,active,reportReturn};
}
