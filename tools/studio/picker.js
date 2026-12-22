// Do not infer the target from icon order. The native UI renders its heart
// as a CSS data-image. Only recognize the exact observed icon (light/dark
// variants or future builds may fall back to the visible assisted flow).
function isFavoritesTab(node){
  const label=(node.getAttribute('aria-label')||node.getAttribute('title')||'').trim();
  if(label)return /^(收藏|我的收藏|收藏表情|favorites|favourites)$/i.test(label);
  const bg=getComputedStyle(node).backgroundImage;
  if(bg.length!==4013 || !bg.startsWith('url("data:image/png;base64,'))return false;
  let signature=2166136261;
  for(const ch of bg)signature=Math.imul(signature^ch.charCodeAt(0),16777619)>>>0;
  return signature===2181865610;
}
function findNativeSmile(){
  const seals=document.querySelectorAll('.messages-message-editor > .toolbar > .toolbar-left > #spga-quick-toggle');
  if(seals.length!==1 || !seals[0].getClientRects().length)return null;
  const outer=seals[0].previousElementSibling;
  if(!outer?.matches('span.icon-container') || outer.children.length!==1 || outer.querySelector('input,a,button'))return null;
  const inner=outer.firstElementChild;
  if(!inner.matches('div.common-icon') || !inner.getClientRects().length || inner.children.length!==1)return null;
  const svg=inner.firstElementChild;
  if(svg.localName!=='svg' || svg.getAttribute('viewBox')!=='0 0 32 32' || svg.children.length!==4 ||
     !svg.querySelector('circle[cx="16"][cy="16"][r="9"]') ||
     !svg.querySelector('rect[x="18"][y="13"][width="2"][height="2"]') ||
     !svg.querySelector('rect[x="12"][y="13"][width="2"][height="2"]'))return null;
  const mouth=svg.querySelector('path')?.getAttribute('d')||'';
  return mouth.length===77 && mouth.replace(/[^a-z]/gi,'')==='MCC' ? inner : null;
}
function nativeFavoritesPlan(){
  // Existing inputs that are ambiguous, busy or disabled are never replaced.
  if(document.querySelector('.messages-stickers-panel .add-sticker-button-container input'))return null;
  const panels=document.querySelectorAll('.messages-stickers-panel');
  const seal=document.getElementById('spga-quick-toggle');
  const view=seal?.closest('.message-list-container-for-drawer');
  if(!view || !seal.getClientRects().length)return null;
  if(!panels.length){
    const smile=findNativeSmile();
    return smile?{view,smile}:null;
  }
  if(panels.length!==1 || !view.contains(panels[0]))return null;
  const panel=panels[0],tabs=panel.querySelectorAll('.tabs .sticker-nav-content > .tab');
  const selected=[...tabs].filter(x=>x.classList.contains('selected'));
  const matches=[...tabs].filter(isFavoritesTab);
  if(selected.length!==1 || matches.length!==1 ||
     matches[0].matches('[aria-disabled="true"],[disabled]') ||
     matches[0].querySelector('a,button,input') || matches[0].parentElement!==selected[0].parentElement)return null;
  if(matches[0]===selected[0]){
    const grids=panel.querySelectorAll('.sealabs-stickers-panel .ReactVirtualized__Grid__innerScrollContainer');
    const grid=grids.length===1 && grids[0].parentElement;
    if(!grid || !grid.matches('.ReactVirtualized__Grid,[role="grid"]') || grid.scrollTop<=0)return null;
    return {view,panel,heart:matches[0],grid};
  }
  return {view,panel,heart:matches[0],previous:selected[0]};
}
// Only invoked from the trusted confirmation handler. Never touch another
// chat, the generic upload control, a sticker tile or the profile Edit input.
async function revealStudioFavorites(ctx,remember){
  let plan=nativeFavoritesPlan();
  if(!plan)return null;
  const view=plan.view;
  const live=()=>ctx.active() && !ctx.signal.aborted && view.isConnected && view.contains(document.getElementById('spga-quick-toggle'));
  const undo=[];
  remember(()=>{
    if(!live())return;
    for(const fn of undo.reverse()){try{if(live())fn();}catch(_){}}
  });
  const wait=async fn=>{
    for(let n=0;n<24 && live();n++){
      const value=fn();if(value)return value;
      await new Promise(ok=>setTimeout(ok,70));
    }
    return null;
  };
  if(plan.smile){
    const smile=plan.smile;
    if(!live() || smile!==findNativeSmile())return null;
    smile.click();
    const panel=await wait(()=>view.querySelector('.messages-stickers-panel'));
    if(!panel || !live())return null;
    undo.push(()=>{
      if(panel.isConnected && view.contains(panel) && findNativeSmile()===smile &&
        panel.parentElement?.matches('.messages-message-editor-helper-panel:not(.stickerPanelHidden)'))smile.click();
    });
    const active=nativeFavoriteInput();
    if(active && panel.contains(active))return active;
    plan=await wait(()=>{const p=nativeFavoritesPlan();return p?.panel===panel?p:null;});
  }
  if(!plan?.heart || !live() || plan.view!==view)return null;
  const {heart,previous,panel}=plan;
  if(!heart.isConnected || !panel.contains(heart) || !isFavoritesTab(heart))return null;
  if(plan.grid){
    const grid=plan.grid,oldTop=grid.scrollTop;
    if(!panel.contains(grid) || !heart.classList.contains('selected'))return null;
    grid.scrollTop=0;
    undo.push(()=>{
      if(grid.isConnected && view.contains(grid) && panel.contains(heart) && heart.classList.contains('selected') &&
          isFavoritesTab(heart) && Math.abs(grid.scrollTop)<1)grid.scrollTop=oldTop;
    });
    return wait(()=>{
      const input=nativeFavoriteInput();
      return input && grid.contains(input) && heart.classList.contains('selected')?input:null;
    });
  }
  heart.click();
  undo.push(()=>{
    if(!panel.isConnected || !view.contains(panel) || !panel.contains(previous) || !panel.contains(heart) ||
       previous.parentElement!==heart.parentElement || !previous.matches('.tab:not(.selected)') ||
       !heart.matches('.tab.selected') || !isFavoritesTab(heart) || previous.querySelector('a,button,input'))return;
    previous.click();
  });
  return wait(()=>{
    const found=nativeFavoriteInput();
    return found && panel.contains(found) && heart.classList.contains('selected')?found:null;
  });
}
