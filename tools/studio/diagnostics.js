// Shared by the userscript and the isolated workshop. Accept codes and short
// numeric statuses only. Never accept a URL, an error object, a profile,
// arbitrary event text or a file as a log entry.
function createStudioDiagnostics(publish){
  const phases={
    setup:'OPEN_PERSONAL OPEN_GROUP TARGET_READY TARGET_FAILED TARGET_CHANGED',
    preview:'SOURCE_CURRENT SOURCE_FILE SOURCE_FAVORITE SOURCE_STICKER SOURCE_FAILED GIF_READY PNG_READY RENDER_FAILED TOO_LARGE',
    readiness:'EDITOR_UNAVAILABLE PROFILE_BUSY FAVORITE_MISSING INVENTORY_LOADING INVENTORY_ROW INVENTORY_CONFLICT INVENTORY_DUPLICATE PICKER_REQUIRED REVIEW_REQUIRED READY',
    confirmation:'CONFIRM_GIF CONFIRM_PNG RECHECK MATCHED CONFIRM_AGAIN EXPIRED CANCELLED',
    favorites:'OPEN_PICKER SNAPSHOT ADD_SENT WAIT_SYNC FAVORITE_SEEN SYNC_DELAYED LIST_CHANGED AMBIGUOUS ASSIST',
    original:'CHECK_ORIGINAL CHECK_BYTES ORIGINAL_FAILED ORIGINAL_RETRY UNSUPPORTED DIFFERENT',
    transport:'READ_TIMEOUT READ_UNAVAILABLE REGISTER_TIMEOUT REGISTER_UNAVAILABLE',
    registration:'PREPARE_AVATAR REGISTER_START REGISTER_REPLY REGISTER_INVALID_REPLY REGISTER_REUSED REGISTER_FAILED',
    copy:'CHECK_COPY COPY_FAILED COPY_RETRY COPY_MATCHED',
    png:'PNG_UPLOAD PNG_VERIFY PNG_UPLOAD_FAILED PNG_VERIFY_FAILED NATIVE_EDITOR',
    submit:'CHECK_PROFILE SUBMIT UPDATE_REPLY READ_DENIED RATE_LIMITED STOPPED',
    verification:'VERIFY_AVATAR UPDATED UNCHANGED UPDATE_UNKNOWN',
    cleanup:'CLEANUP_CHECK CLEANUP_BASELINE_UNVERIFIED CLEANUP_LIST_CHANGED CLEANUP_NO_ACTION CLEANUP_CONTENT_CHANGED CLEANUP_TARGET_CHANGED CLEANUP_SENT CLEANUP_REPLY REMOVED ABSENT SKIPPED REMOVE_UNKNOWN RETURNED LINKED KEPT'
  };
  const allowed=new Map();
  for(const [stage,codes] of Object.entries(phases))for(const code of codes.split(' '))allowed.set(code,stage);
  const history=[];
  let sequence=0,started=0,confirmedAt=null;
  const number=(value,pattern)=>(typeof value==='number'||typeof value==='string') && pattern.test(String(value))?Number(value):null;
  const now=()=>globalThis.performance?.now?.()??Date.now();
  const record=(code,httpStatus=null,errorCode=null)=>{
    try{
      if(!allowed.has(code))return;
      const ts=now();
      if(code==='OPEN_PERSONAL' || code==='OPEN_GROUP'){
        started=ts;confirmedAt=null;
        history.push({attempt:++sequence,target:code==='OPEN_GROUP'?'group':'personal',source:'unknown',format:'unknown',
          favorite:'not_requested',avatar:'not_submitted',cleanup:'not_started',retries:{original:0,copy:0},
          requests:{favorite:0,registration:0,avatar:0,removal:0},events:[]});
        if(history.length>(publish?1:3))history.shift();
      }
      const current=history.at(-1);
      if(!current)return;
      const status=['ORIGINAL_FAILED','COPY_FAILED','REGISTER_REPLY','REGISTER_INVALID_REPLY','SOURCE_FAILED','TARGET_FAILED','PNG_VERIFY_FAILED'].includes(code)?
        number(httpStatus,/^[1-5]\d\d$/):null;
      const error=['REGISTER_REPLY','UPDATE_REPLY','CLEANUP_REPLY'].includes(code)?number(errorCode,/^-?\d{1,6}$/):null;
      if(current.events.at(-1)?.code===code && ['ORIGINAL_FAILED','COPY_FAILED','GIF_READY','PNG_READY'].includes(code) &&
         status===null && error===null)return;
      const elapsedMs=Math.max(0,Math.round(ts-started));
      if(code==='CONFIRM_GIF' || code==='CONFIRM_PNG')confirmedAt??=elapsedMs;
      const event={elapsedMs,stage:allowed.get(code),code};
      if(confirmedAt!==null)event.sinceConfirmMs=Math.max(0,elapsedMs-confirmedAt);
      if(status!==null)event.httpStatus=status;
      if(error!==null)event.errorCode=error;
      if(code.startsWith('SOURCE_') && code!=='SOURCE_FAILED'){
        current.source=code.slice(7).toLowerCase();
        current.format='unknown';
      }
      if(code==='RENDER_FAILED')current.format='unknown';
      if(code==='GIF_READY' || code==='CONFIRM_GIF' || code==='TOO_LARGE')current.format='gif';
      if(code==='PNG_READY' || code==='CONFIRM_PNG')current.format='png';
      if(code==='ADD_SENT'){current.favorite='requested';current.requests.favorite++;}
      if(code==='REGISTER_START')current.requests.registration++;
      if(code==='CLEANUP_SENT')current.requests.removal++;
      if(code==='FAVORITE_SEEN' || code==='MATCHED')current.favorite='observed';
      if(code==='CONFIRM_GIF' && current.source==='favorite' && !current.requests.favorite)current.favorite='existing';
      if(code==='KEPT' && !current.requests.favorite)current.favorite='existing';
      if(code==='ORIGINAL_RETRY')event.retry=++current.retries.original;
      if(code==='COPY_RETRY')event.retry=++current.retries.copy;
      if(code==='SUBMIT'){current.avatar='submitted';current.requests.avatar++;}
      if(code==='UPDATE_UNKNOWN' || code==='UPDATED' || code==='UNCHANGED' || code==='NATIVE_EDITOR')current.avatar=code.toLowerCase();
      if(code==='CLEANUP_CHECK')current.avatar='updated';
      if(event.stage==='cleanup')current.cleanup=code.toLowerCase();
      if((code==='CANCELLED'||code==='TARGET_CHANGED') && current.avatar==='updated')current.cleanup='remove_unknown';
      current.events.push(event);
      if(current.events.length>60){current.events.shift();current.truncated=true;}
      // One-way, bounded data. The receiver cannot invoke clipboard, download,
      // network, avatar, or sticker operations through this channel.
      publish?.(JSON.stringify([code,status,error]));
    }catch(_){/* Diagnostics cannot interrupt a user action. */}
  };
  function receive(data){
    if(typeof data!=='string' || data.length>96)return;
    try{
      const entry=JSON.parse(data);
      if(Array.isArray(entry) && entry.length===3)record(entry[0],entry[1],entry[2]);
    }catch(_){}
  }
  function summary(item,zh){
    const t=(a,b)=>zh?a:b;
    const last=item.events.at(-1)?.code;
    const code=last==='STOPPED'?item.events.at(-2)?.code:last;
    if(item.avatar==='updated'){
      if(item.cleanup==='removed')return t('头像已更换，临时表情已移除。','Avatar updated. Temporary sticker removed.');
      if(item.cleanup==='absent')return t('头像已更换，收藏里已没有临时表情。','Avatar updated. Temporary sticker already absent.');
      if(item.cleanup==='skipped')return t('头像已更换，未自动移除临时表情。','Avatar updated. Automatic removal skipped.');
      if(item.cleanup==='remove_unknown')return t('头像已更换，临时表情移除结果未确认。','Avatar updated. Removal not confirmed.');
      if(item.cleanup==='returned')return t('头像已更换，临时表情又出现在收藏。','Avatar updated. The sticker reappeared.');
      if(item.cleanup==='linked' || item.cleanup==='kept')return t('头像已更换，这张收藏已保留。','Avatar updated. Favorite kept.');
      if(item.cleanup.startsWith('cleanup_'))return t('头像已更换，正在核对临时表情。','Avatar updated. Checking temporary sticker.');
      return t('头像已更换。','Avatar updated.');
    }
    if(item.avatar==='submitted'||item.avatar==='update_unknown')return t('头像更换结果未确认，请先核对，避免重复提交。','Update unconfirmed. Check your avatar before retrying.');
    if(item.avatar==='native_editor')return t('已交给原生编辑器，需在 SeaTalk 确认。','Continue in the SeaTalk editor.');
    if(item.avatar==='unchanged')return t('已是当前头像，无需提交。','Already in use. No update needed.');
    if(code==='MATCHED')return t('已核对原图，等待再次确认。','GIF matched. Awaiting confirmation.');
    if(code==='TARGET_CHANGED')return t('目标发生变化，操作已停止。','Target changed. Stopped.');
    if(code==='TARGET_FAILED')return t('无法核对账号或目标，头像未提交。','Could not verify the target. Avatar not submitted.');
    if(code==='EDITOR_UNAVAILABLE')return t('无法核对上传入口，未提交头像。','Upload control unavailable. Avatar not submitted.');
    if(code==='PROFILE_BUSY')return t('SeaTalk 正在更新资料，本次未提交。','Profile update in progress. No new submission.');
    if(code==='INVENTORY_LOADING'||code==='PICKER_REQUIRED')return t('等待打开或加载收藏，头像未提交。','Waiting for Favorites. Avatar not submitted.');
    if(code==='INVENTORY_ROW')return t('有收藏暂时无法识别，头像未提交。','Unrecognized favorite. Avatar not submitted.');
    if(code==='INVENTORY_CONFLICT')return t('收藏标识不一致，头像未提交。','Conflicting favorite IDs. Avatar not submitted.');
    if(code==='INVENTORY_DUPLICATE')return t('收藏里有重复记录，头像未提交。','Duplicate favorites. Avatar not submitted.');
    if(code==='FAVORITE_MISSING')return t('原表情已不在收藏中，头像未提交。','Sticker no longer in Favorites. Avatar not submitted.');
    if(code==='REVIEW_REQUIRED')return t('上次结果待核对，本次未提交。','Check the previous result. No new submission.');
    if(code==='PNG_UPLOAD_FAILED')return t('PNG 上传未完成，头像未提交。','PNG upload incomplete. Avatar not submitted.');
    if(code==='PNG_VERIFY_FAILED')return t('无法核对已上传的 PNG，头像未提交。','Uploaded PNG not verified. Avatar not submitted.');
    if(code==='UNSUPPORTED')return t('无法确认图片格式，头像未提交。','File format not verified. Avatar not submitted.');
    if(code==='CANCELLED')return t('用户已关闭工坊，后续操作已停止。','Workshop closed. Further actions stopped.');
    if(code==='EXPIRED')return t('核对已超时，头像未提交。','Check expired. Avatar not submitted.');
    if(code==='DIFFERENT')return t('图片与预览不一致，头像未提交。','Image does not match preview. Avatar not submitted.');
    if(code==='AMBIGUOUS'||code==='LIST_CHANGED')return t('收藏发生变化，头像未提交。','Favorites changed. Avatar not submitted.');
    if(code==='READ_DENIED')return t('图片读取被拒绝，头像未提交。','Image access denied. Avatar not submitted.');
    if(code==='RATE_LIMITED')return t('图片读取次数受限，头像未提交。','Image rate limited. Avatar not submitted.');
    if(code==='REGISTER_FAILED')return t('动图已收藏，头像准备失败，未提交。','GIF in Favorites. Preparation failed before submission.');
    if(code==='COPY_FAILED')return t('动图已收藏，头像副本未能核对，未提交。','GIF in Favorites. Avatar copy not verified. No submission.');
    if(code==='ORIGINAL_FAILED')return t('新收藏原图读取失败，头像未提交。','Favorite could not be read. Avatar not submitted.');
    if(code==='SOURCE_FAILED'||code==='RENDER_FAILED'||code==='TOO_LARGE')return t('图片读取或生成失败，头像未提交。','Image preparation failed. Avatar not submitted.');
    if(item.favorite==='observed')return t('已看到新收藏，头像未提交。','New favorite observed. Avatar not submitted.');
    if(item.favorite==='requested')return t('已请求收藏，尚未核对成功。头像未提交。','Favorite requested, not verified. Avatar not submitted.');
    return t('尚未提交头像更换。','No avatar change submitted.');
  }
  const snapshots=(zh=false)=>history.map(item=>({summary:summary(item,zh),...item,
    retries:{...item.retries},requests:{...item.requests},events:item.events.map(e=>({...e}))}));
  return {record,receive,snapshots,description:zh=>history.length?summary(history.at(-1),zh):'',
    clear(){history.length=0;sequence=0;confirmedAt=null;}};
}

// Call only from a trusted button handler. Fixed filename and local blob,
// with no server or userscript-manager download permission.
function downloadDiagnosticReport(report){
  const url=URL.createObjectURL(new Blob([report],{type:'application/json;charset=utf-8'}));
  const link=document.createElement('a');
  try{
    link.download='SeaTalk-Diagnostics.json';link.href=url;link.hidden=true;
    document.body.append(link);link.click();
  }finally{
    link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
}
