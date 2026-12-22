// This adapter lives in the userscript sandbox. Only a click on the personal
// badge enables the observer. It never changes the native Edit label or input.
function watchOwnProfile(activate) {
  const card = '.seatalk-profile-panel-container';
  const badgeSelector = '.seatalk-popover-wrapped-children .avatar-box img.avatar-badge';
  let source, current, observer, resize, opening, scheduled, expiry;
  const visible = node => {
    if (!node?.isConnected || !node.getClientRects().length) return false;
    if (node.checkVisibility && !node.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false;
    const r=node.getBoundingClientRect();
    return r.bottom>0 && r.right>0 && r.top<innerHeight && r.left<innerWidth;
  };
  function ownBadge() {
    const badges=[...document.querySelectorAll(badgeSelector)].filter(node=>{
      if (!visible(node) || node.closest('.messages-message-editor,.messages-message-item,.seatalk-profile-panel-container')) return false;
      const r=node.getBoundingClientRect();
      return r.width>=32 && r.width<=96 && r.height>=32 && r.height<=96 && r.top<innerHeight*.35 && r.left<innerWidth*.35;
    });
    return badges.length===1 ? badges[0] : null;
  }
  const profileName = panel => panel?.querySelector('.seatalk-profile-panel-name')?.textContent?.trim() || '';
  function own(panel) {
    if(!source || !visible(panel) || source!==ownBadge() || !profileName(panel)) return false;
    const input=panel.querySelector('.seatalk-profile-panel-avatar label > input[type=file]');
    const types=(input?.getAttribute('accept')||'').toLowerCase().split(',').map(s=>s.trim());
    return !!input && !input.disabled && !input.multiple && types.includes('.png') &&
      (types.includes('.jpg')||types.includes('.jpeg')) && !types.includes('.gif');
  }
  const mount=createAvatarStudioMount({
    isOwnProfile:own,
    onOpen:()=>{
      if (!current || !own(current)) return;
      const name=profileName(current);
      if (state.requestPending || state.scanInProgress || avatarCheck.active || groupUI.pending ||
          groupUI.dialog || personalDialog || document.getElementById('st-quick-stickers')) return;
      activate();
      openCollectionsWorkspace('workshop',name);
    }
  });
  function disconnect() {
    if(scheduled)cancelAnimationFrame(scheduled);
    scheduled=0;
    clearTimeout(expiry);observer?.disconnect();resize?.disconnect();mount.dispose();
    window.removeEventListener('resize',schedule);
    source=current=observer=resize=null;
  }
  function update(){
    scheduled=0;
    if(!source || source!==ownBadge())return disconnect();
    const cards=[...document.querySelectorAll(card)].filter(visible);
    if(cards.length!==1 || !own(cards[0])){
      if(current || cards.length>1)return disconnect();
      if(performance.now()-opening<700) schedule();
      return;
    }
    if(current && current!==cards[0])return disconnect();
    if(!current){
      current=cards[0];clearTimeout(expiry);
      if(typeof ResizeObserver==='function'){
        resize=new ResizeObserver(schedule);
        resize.observe(current);
        const slot=current.querySelector('.seatalk-profile-panel-icons');
        if(slot)resize.observe(slot);
      }
    }
    const layout=mount.refresh(current);
    const button=current.querySelector('[data-spga-avatar-studio]');
    if(button && state.locale==='en'){
      button.title='Avatar workshop · Made locally';
      button.setAttribute('aria-label','Avatar workshop');
      button.textContent=layout==='full'?'✦ Studio':'✦';
    }
  }
  function schedule(){if(!scheduled && source)scheduled=requestAnimationFrame(update)}
  function watchClick(event){
    if(!event.isTrusted)return;
    if(current?.contains(event.target))return;
    const clicked=event.target?.closest?.('.seatalk-popover-wrapped-children');
    if(source)disconnect();
    if(!clicked)return;
    const badge=ownBadge();
    if(!badge || !clicked.contains(badge))return;
    source=badge;opening=performance.now();
    observer=new MutationObserver(changes=>{
      if(current && !current.isConnected)return disconnect();
      if(changes.some(change=>{
        if(change.target?.closest?.('[data-spga-avatar-studio]'))return false;
        if(current && (current===change.target || current.contains(change.target)))return true;
        return [...change.addedNodes,...change.removedNodes].some(n=>n.nodeType===1 && (n.matches(card)||n.querySelector(card)));
      }))schedule();
    });
    observer.observe(document.body,{childList:true,subtree:true});
    expiry=setTimeout(disconnect,3500);
    window.addEventListener('resize',schedule);schedule();
  }
  document.addEventListener('click',watchClick,true);
  window.addEventListener('spga:locale-change',schedule);
  window.addEventListener('spga:legacy-conflict',()=>{
    disconnect();
    document.removeEventListener('click',watchClick,true);
    window.removeEventListener('spga:locale-change',schedule);
    window.removeEventListener('pagehide',disconnect);
  },{once:true});
  window.addEventListener('pagehide',disconnect);
}
