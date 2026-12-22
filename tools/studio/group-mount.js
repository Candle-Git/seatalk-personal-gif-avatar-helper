// The editable overlay itself appears only on hover. Keep the workshop
// beside the name row, outside the native file label and the rename target.
function watchGroupStudio(activate){
  const marker='data-spga-group-studio';
  let button,frame,stopped=false;
  const find=()=>studioGroupControls()?.row||null;
  const remove=()=>{button?.remove();button=null;};
  function update(){
    frame=0;
    if(stopped)return;
    const row=find();
    if(!row)return remove();
    if(button?.previousElementSibling!==row)remove();
    if(!button){
      if(row.nextElementSibling?.hasAttribute(marker))return;
      button=document.createElement('button');
      button.type='button';button.setAttribute(marker,'');button.setAttribute('aria-haspopup','dialog');
      button.style.cssText='box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:5px;min-height:28px;max-width:calc(100% - 52px);margin:0 0 0 52px;padding:3px 10px;border:1px solid #a6cff7;border-radius:7px;cursor:pointer;background:#e7f2ff;color:#145bb3;font:500 13px/20px -apple-system,system-ui,sans-serif';
      button.addEventListener('click',e=>{
        if(!e.isTrusted || e.currentTarget!==button || e.detail>1)return;
        e.preventDefault();e.stopPropagation();
        // React may replace a row in place, leaving our sibling button
        // mounted. Bind only when clicked and never reuse the old row.
        const current=find();
        if(!current || button.previousElementSibling!==current)return remove();
        if(state.requestPending || state.scanInProgress || avatarCheck.active || groupUI.pending || groupUI.dialog ||
           personalDialog || document.querySelector('#st-quick-stickers,#spga-avatar-workshop'))return;
        activate();
        openCollectionsWorkspace('group-workshop');
      });
      row.after(button);
    }
    const label=state.locale==='en'?'Group avatar workshop':'群头像工坊';
    if(button.title!==label){button.title=label;button.setAttribute('aria-label',label);}
    const text=state.locale==='en'?'✦ Avatar workshop':'✦ 头像工坊';
    if(button.textContent!==text)button.textContent=text;
  }
  const schedule=()=>{if(!stopped && !frame)frame=requestAnimationFrame(update);};
  const watch='.contact-chat-setting-drawer,.chat-setting-group-normal,.chat-setting-name-wrapper,.avatar-upload,.avatar-overlay,.chat-setting-name,.username';
  const observer=new MutationObserver(records=>{
    if(records.some(record=>{
      if(record.type==='attributes')return record.target.matches('.contact-chat-setting-drawer,.chat-setting-group-normal,.chat-setting-name-wrapper,.avatar-upload,.avatar-overlay,.avatar-upload *');
      if(record.target.nodeType===1 && record.target.closest('.chat-setting-name-wrapper'))return true;
      return [...record.addedNodes,...record.removedNodes].some(n=>n.nodeType===1 &&
        (n===button || n.matches(watch) || n.querySelector(watch)));
    }))schedule();
  });
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','disabled','aria-disabled','hidden','aria-hidden','inert','multiple','type']});
  const finished=e=>{if(e.target?.closest?.('.contact-chat-setting-drawer'))schedule();};
  // A drawer can restore its previous scroll position before the name
  // becomes visible. Avoid polling or scheduling work for chat scrolls.
  const onScroll=e=>{if(!button && !stopped)finished(e);};
  document.addEventListener('scroll',onScroll,{capture:true,passive:true});
  document.addEventListener('transitionend',finished,true);
  window.addEventListener('spga:locale-change',schedule);
  window.addEventListener('resize',schedule);
  window.addEventListener('pageshow',schedule);
  const stop=()=>{
    stopped=true;document.removeEventListener('transitionend',finished,true);
    document.removeEventListener('scroll',onScroll,true);
    window.removeEventListener('spga:locale-change',schedule);
    window.removeEventListener('resize',schedule);
    window.removeEventListener('pageshow',schedule);
    observer.disconnect();cancelAnimationFrame(frame);remove();
  };
  window.addEventListener('spga:legacy-conflict',stop,{once:true});
  window.addEventListener('pagehide',event=>{if(!event.persisted)stop();});
  schedule();
}
