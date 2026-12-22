// The workshop decodes the preview separately. Accept only the static RGB(A)
// PNG layout produced by its canvas, never a renamed GIF, APNG or trailer.
function validStudioStill(bytes){
  try{
    if(!(bytes instanceof Uint8Array) || bytes.length<57 || bytes.length>=2000000 ||
       ![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return false;
    const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const crc=new Uint32Array(256);
    for(let n=0;n<256;n++){
      let v=n;
      for(let k=0;k<8;k++)v=(v>>>1)^((v&1)?0xedb88320:0);
      crc[n]=v;
    }
    let size=0,chunks=0,minData=0;
    const seen=new Set();
    for(let i=8;i+12<=bytes.length;){
      const length=data.getUint32(i),start=i+8,end=start+length;
      if(++chunks>4096 || end+4>bytes.length)return false;
      const tag=String.fromCharCode(...bytes.subarray(i+4,start));
      let check=0xffffffff;
      for(let j=i+4;j<end;j++)check=(check>>>8)^crc[(bytes[j]^check)&255];
      if((~check>>>0)!==data.getUint32(end))return false;
      if(i===8){
        if(tag!=='IHDR' || length!==13)return false;
        const side=data.getUint32(start);
        if(![512,640].includes(side) || side!==data.getUint32(start+4) ||
           bytes[start+8]!==8 || ![2,6].includes(bytes[start+9]) ||
           bytes[start+10] || bytes[start+11] || bytes[start+12])return false;
        // Every scanline has one filter byte. Even a maximum-length DEFLATE
        // copy (258 bytes) needs at least one length bit and one distance bit.
        const raw=side*(1+side*(bytes[start+9]===2?3:4));
        minData=6+Math.ceil(raw/(258*4));
      }else if(tag==='IDAT'){
        if(!size){
          const header=data.getUint16(start);
          if(length<3 || (bytes[start]&15)!==8 || (bytes[start]>>>4)>7 ||
             header%31 || (header&32) || (bytes[start+2]&6)===6)return false;
        }
        size+=length;
      }else if(tag==='IEND'){
        return size>=minData && length===0 && end+4===bytes.length;
      }else{
        // Chromium and WebKit can include different color/profile chunks.
        // An allowlist also excludes all three animation chunk types.
        if(size || seen.has(tag) || !['sRGB','eXIf','gAMA','cHRM','iCCP','pHYs','cICP'].includes(tag))return false;
        seen.add(tag);
      }
      i=end+4;
    }
  }catch(_){}
  return false;
}

// Bind at the trusted click. Hand off to the native editor once. A rebuilt
// group control can be rebound within the same verified drawer before handoff.
function bindStudioStill({group,cardName}={}){
  const only=(parent,selector)=>{
    const matches=parent?.querySelectorAll(selector);
    return matches?.length===1?matches[0]:null;
  };
  const visible=node=>{
    if(!node?.isConnected || !node.getClientRects().length ||
       (node.checkVisibility && !node.checkVisibility({opacityProperty:true,visibilityProperty:true})))return false;
    const r=node.getBoundingClientRect();
    return r.width>0 && r.height>0 && r.bottom>0 && r.right>0 && r.top<innerHeight && r.left<innerWidth;
  };
  const forbidden='.messages-message-editor,.messages-message-item,.messages-stickers-panel,.sealabs-stickers-panel,'+
    '.add-sticker-button-container,.ant-upload-disabled,[aria-disabled=true],[aria-hidden=true],[inert]';
  function identify(initial){
    let root,owner,label,badge,name;
    if(group){
      if(group.current()!==true || !Number.isSafeInteger(group.id) || group.id<=0)return null;
      root=group.row;
      if(!visible(root) || !root.matches('.contact-chat-setting-drawer.ant-drawer-open:not(.hide) '+
         '.chat-setting-group-wrapper .chat-setting-group-normal > .chat-setting-name-wrapper'))return null;
      owner=only(root,':scope > .avatar-upload');
      label=only(owner,'.avatar-overlay');
      name=only(root,'.chat-setting-name .username');
      if(!label || label!==group.overlay || !name || label.closest(forbidden))return null;
    }else{
      if(typeof cardName!=='string' || !cardName.trim())return null;
      const cards=[...document.querySelectorAll('.seatalk-profile-panel-container')].filter(visible);
      const badges=[...document.querySelectorAll('.seatalk-popover-wrapped-children .avatar-box img.avatar-badge')].filter(node=>{
        if(!visible(node) || node.closest(forbidden+',.seatalk-profile-panel-container'))return false;
        const r=node.getBoundingClientRect();
        return r.width>=32 && r.width<=96 && r.height>=32 && r.height<=96 && r.top<innerHeight*.35 && r.left<innerWidth*.35;
      });
      if(cards.length!==1 || badges.length!==1)return null;
      root=cards[0];badge=badges[0];
      const top=only(root,':scope > .seatalk-profile-panel-top-container');
      const slot=only(top,':scope > .seatalk-profile-panel-top-left-container > .seatalk-profile-panel-icons');
      // The opener may be unmounted when the modal receives its first click.
      if(!slot || (initial && !only(slot,':scope > button[data-spga-avatar-studio]')))return null;
      owner=only(top,':scope > .seatalk-profile-panel-avatar');
      label=only(owner,'label');
      name=only(root,'.seatalk-profile-panel-name');
      if(!label || !name || name.textContent.trim()!==cardName.trim())return null;
    }
    const input=only(owner,group?'input[type=file]':'label > input[type=file]');
    if(!input || input!==only(root,'input[type=file]') || input.ownerDocument!==document || !input.isConnected ||
       input.multiple || input.disabled || input.matches(':disabled,[webkitdirectory],[directory]') ||
       input.closest(forbidden) || input.parentElement.closest('[hidden]') || input.form)return null;
    const types=input.accept.trim().toLowerCase().split(',').map(t=>t.trim()).sort().join(',');
    const png=types==='' || types.split(',').some(type=>type==='.png'||type==='image/png'||type==='image/*');
    if(group?!png:types!=='.jpeg,.jpg,.png')return null;
    // The group binding checks the current displayed name, ID, icon and
    // edit action on every read. A name-only repaint must not retire the
    // still-valid upload control. Personal cards retain the exact name node.
    return {input,root,owner,name:group?undefined:name,label,badge};
  }

  let bound,observer,closed=false;
  const watched=new Set();
  function close(){closed=true;observer?.disconnect();watched.clear();}
  // Ant Upload can remount the whole control. An isolated file-input
  // replacement, detached drawer or a changed group never qualifies.
  function rebind(){
    if(!group || closed || !bound || bound.label.isConnected || bound.input.isConnected)return false;
    const next=identify(false);
    if(!next || next.label===bound.label || next.input===bound.input || next.input.files?.length!==0)return false;
    observe(next);return true;
  }
  function inspect(changes){
    if(closed)return;
    if(group && changes.length && !bound.label.isConnected){
      try{if(rebind())return;}catch(_){}
      close();return;
    }
    for(const change of changes){
      if(change.type!=='childList' || change.target===bound.name ||
         [...change.removedNodes].some(node=>watched.has(node))){close();break;}
    }
  }
  function matches(file){
    if(closed || !bound)return false;
    try{
      inspect(observer.takeRecords());
      if(closed)return false;
      const live=identify(false);
      if(live && Object.keys(bound).every(key=>live[key]===bound[key])){
        const list=live.input.files;
        if(list && (file?list.length===1 && list[0]===file:list.length===0))return true;
      }
    }catch(_){}
    close();return false;
  }
  function observe(next){
      observer?.disconnect();watched.clear();bound=next;
      observer=new MutationObserver(inspect);
      // Watch direct parents only, so even detach/reinsert in one turn
      // invalidates this preview without observing the chat subtree.
      for(const part of Object.values(bound)){
        for(let node=part;node && !watched.has(node);node=node.parentElement){
          watched.add(node);
          observer.observe(node,{childList:true,attributes:true,
            attributeFilter:['accept','type','multiple','disabled','hidden','inert','aria-hidden','aria-disabled','webkitdirectory']});
        }
      }
      if(bound.name)observer.observe(bound.name,{subtree:true,childList:true,characterData:true});
  }
  try{
    const first=identify(true);
    if(first && first.input.files?.length===0)observe(first);
    else close();
  }catch(_){close();}
  function handoff(bytes){
    if(!matches() || !validStudioStill(bytes))return false;
    const input=bound.input;
    let file,dispatched=false;
    try{
      const transfer=new DataTransfer();
      file=new File([bytes],'Workshop-Avatar.png',{type:'image/png'});
      transfer.items.add(file);
      if(!matches())return false;
      input.files=transfer.files;
      if(!matches(file))return false;
      // Latch before dispatch. A native handler may clear the input, open
      // the cropper, or reenter synchronously. No additional action follows.
      close();
      dispatched=true;
      input.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    }catch(_){return false;}
    finally{
      close();
      try{if(!dispatched && file && input.files?.[0]===file)input.value='';}catch(_){}
    }
  }
  return Object.freeze({current:()=>matches(),handoff,close});
}
