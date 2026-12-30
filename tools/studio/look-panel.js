// Save only the decoration settings that apply across different images.
function createStudioLookPanel({$,t,art,enabled,current,apply}){
  const model=createStudioLooks(art.decor);
  const storageKey='seatalk-studio-looks-v1';
  const langIndex=t(1,2);
  const editing=$('#editing');
  const el=id=>$('#looks'+id);
  const paths={
    sparkle:'M9 3q1 7 7 8-6 1-7 9-1-8-7-9 6-1 7-8Z M18 3v5m-2.5-2.5h5M18 15v5m-2.5-2.5h5',
    adjust:'M3 7h5m5 0h8M3 17h9m5 0h4M8 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m4 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
    heart:'M12 21C8 18 2 14 2 8.4A5.3 5.3 0 0 1 12 6a5.3 5.3 0 0 1 10 2.4C22 14 16 18 12 21Z',
    shuffle:'M19 9a8 8 0 0 0-14-2L3 10m0-6v6h6m-4 5a8 8 0 0 0 14 2l2-3m0 6v-6h-6',
    check:'m5 12 4 4L19 6',
    undo:'M3 5v6h6M4 10C10 0 22 6 20 14q-1 6-9 6',
  };
  const icon=name=>`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  const btn=(id,name,label,visible=true)=>`<button type="button" id="looks${id}" title="${label}" aria-label="${label}">${name?icon(name):''}${visible?'<span>'+label+'</span>':''}</button>`;
  const host=el('Host');
  host.innerHTML=`
    <div class="lookBar">
      <div class="lookTabs" role="group" aria-label="${t('搭配方式','Styling mode')}">
        ${btn('Open','sparkle',t('试衣间','Looks'))}
        ${btn('Back','adjust',t('自由搭配','Customize'))}
      </div>
      <div class="lookActions">
        ${btn('Star','heart',t('喜欢这套','Save look'))}
      </div>
    </div>
    <div id="looksGallery" hidden>
      <div class="lookStrip">
        ${btn('Picks','',t('推荐','For you'))}
        ${btn('Mine','',t('喜欢','Saved'))}
        ${btn('Undo','undo',t('上一个搭配','Previous look'),false)}
        ${btn('Next','shuffle',t('换一批','Shuffle'))}
      </div>
      <div id="looksGrid" role="group" aria-label="${t('搭配预览','Look previews')}"></div>
      <div id="looksEmpty" hidden>${icon('heart')}<b>${t('还没有喜欢的搭配','No saved looks yet')}</b>
        <span>${t('点爱心保存搭配，不存照片。','Tap the heart to save a look without the photo.')}</span>
        ${btn('Explore','',t('去挑一套','Explore looks'))}</div>
    </div>
    <div id="looksMessage" role="status" aria-live="polite" hidden></div>`;
  $('.preview').append(el('Message'));
  let page='edit',mine=false,picks=model.curated,saved=[],memoryOnly=false,previous=null;
  let messageTimer,paintTimer,previewKey='',inFlight=0;
  const pressed=(node,on)=>node.setAttribute('aria-pressed',String(on));
  const active=()=>enabled() && current() && !editing.hidden;
  const items=()=>mine?saved:picks;
  function readSaved(){
    if(memoryOnly)return;
    try{saved=model.read(localStorage.getItem(storageKey));}
    catch(_){memoryOnly=true;}
  }
  function message(value=''){
    clearTimeout(messageTimer);
    el('Message').textContent=value;
    el('Message').hidden=!value;
    if(value)messageTimer=setTimeout(()=>message(),3200);
  }
  const label=(rows,id)=>rows.find(row=>row[0]===id)[langIndex];
  const labels=look=>({frame:label(art.decor.frames,look.border),effect:label(art.decor.effects,look.fx)});
  const titles=[
    t('心 Sea 工作','Sea-rious Work'),t('新年暴富','Good Fortune'),t('小羊踏青','Lucky Lamb'),
    t('雏菊晴天','Sunny Daisy'),t('极光初雪','First Snow'),t('像素心动','Pixel Crush')
  ];
  function describe(look){
    const l=labels(look);
    return l.frame+' · '+l.effect+(look.frameMotion?' · '+t('动态边框','Animated frame'):'');
  }
  // The normalized crop follows trim changes just like manual frame selection.
  function sample(look,base){
    const s={source:base.source,x:base.x,y:base.y,zoom:base.zoom,density:6,...look};
    const old=art.geometry(base),next=art.geometry(s);
    s.x*=next.width/old.width;s.y*=next.height/old.height;
    s.snowStyle=s.fx==='bold'?'bold':'visible';
    if(s.fx==='bold'||s.fx==='visible')s.fx='snow';
    return s;
  }
  function paint(c,s,phase=.17){
    art.scene(s,c.width)(c.getContext('2d'),phase,0);
  }
  function stopHover(){
    cancelAnimationFrame(inFlight);inFlight=0;
  }
  function over(tile,item){
    stopHover();
    if(!active() || page!=='grid' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
    const s=sample(item,current());
    if(art.isPng(s))return;
    const canvas=tile.querySelector('canvas'),scene=art.scene(s,canvas.width),ctx=canvas.getContext('2d');
    const plan=s.source.motion?studioMotionPlan(s.source,art.overlayMoves(s)?'animated':'none'):null;
    let last=-100;
    const start=performance.now();
    const tick=now=>{
      if(!active() || page!=='grid' || !tile.isConnected || !tile.matches(':hover') || document.hidden)return;
      if(now-last>=66){
        last=now;
        let phase=.17+(now-start)/4320,index=0;
        if(plan){
          let elapsed=(now-start)%plan.duration;
          const step=plan.steps.find(a=>(elapsed-=a.delay)<0)||plan.steps[0];
          phase=step.phase;index=step.index;
        }
        scene(ctx,phase,index);
      }
      inFlight=requestAnimationFrame(tick);
    };
    inFlight=requestAnimationFrame(tick);
  }
  function paintGrid(){
    if(!active()||page!=='grid')return;
    const base=current();
    const key=[base.zoom,base.x,base.y,base.border].join('/');
    if(key===previewKey)return;
    previewKey=key;
    const list=items();
    for(const [i,tile] of Array.from(el('Grid').children).entries()){
      paint(tile.querySelector('canvas'),sample(list[i],base));
    }
  }
  function refresh(){
    if(!current())return;
    const selected=current(),liked=saved.some(x=>model.same(x,selected));
    pressed(el('Star'),liked);
    el('Star').querySelector('span').textContent=liked?t('已喜欢','Saved'):t('喜欢这套','Save look');
    el('Star').title=liked?t('取消喜欢','Remove from saved'):t('喜欢这套搭配','Save this look');
    el('Star').setAttribute('aria-label',el('Star').title);
    el('Mine').querySelector('span').textContent=t('喜欢','Saved')+(saved.length?' '+saved.length:'');
    el('Undo').disabled=!previous || model.same(previous,selected);
    const list=items();
    for(const [i,tile] of Array.from(el('Grid').children).entries()){
      pressed(tile,model.same(list[i],selected));
      tile.toggleAttribute('data-liked',saved.some(x=>model.same(x,list[i])));
    }
  }
  function buildGrid(){
    stopHover();
    previewKey='';
    const grid=el('Grid'),list=items();
    grid.replaceChildren();
    pressed(el('Mine'),mine);pressed(el('Picks'),!mine);
    el('Next').hidden=mine;
    el('Empty').hidden=!!list.length;
    grid.hidden=!list.length;
    grid.scrollTop=0;
    for(const item of list){
      const tile=document.createElement('button'),title=describe(item),l=labels(item);
      const name=titles[model.curated.findIndex(x=>model.same(x,item))]||(item.border==='plain'?(item.fx==='none'?t('原图','Original'):l.effect):l.frame);
      tile.type='button';tile.dataset.look=item.border;tile.title=title;
      tile.setAttribute('aria-label',name+' · '+title);
      tile.innerHTML=`<div class="lookShot"><canvas width="240" height="240" aria-hidden="true"></canvas>
        <i class="lookCheck">${icon('check')}</i><i class="lookLiked">${icon('heart')}</i></div><span></span>`;
      tile.querySelector('span').textContent=name;
      tile.onclick=()=>{if(active()&&page==='grid')tryOn(item);};
      tile.onpointerenter=e=>{if(e.pointerType==='mouse')over(tile,item);};
      tile.onpointerleave=()=>{
        stopHover();
        if(page==='grid'&&active()&&tile.isConnected)paint(tile.querySelector('canvas'),sample(item,current()));
      };
      grid.append(tile);
    }
    refresh();paintGrid();
  }
  function tryOn(look){
    if(!active()||!look)return;
    message();
    stopHover();
    const before=model.pick(current());
    if(!model.same(before,look)){
      previous=before;
      apply(look);
    }
    refresh();
  }
  function star(){
    if(!active())return;
    const selected=model.pick(current()),remove=el('Star').getAttribute('aria-pressed')==='true';
    if(!selected)return;
    // Keep the intent of this click if another tab changed the same look.
    readSaved();
    const other=saved.filter(x=>!model.same(x,selected));
    if(!remove && other.length>=model.limit){
      if(mine && page==='grid')buildGrid();else refresh();
      message(t('已喜欢 12 套，先取消一套再添加。','12 looks saved. Remove one first.'));return;
    }
    saved=remove?other:[selected,...other];
    if(!memoryOnly){
      try{localStorage.setItem(storageKey,JSON.stringify(saved));}
      catch(_){memoryOnly=true;}
    }
    if(mine && page==='grid')buildGrid();else refresh();
    message(memoryOnly?t('无法写入浏览器，这次调整仅在本次工坊生效。','Storage unavailable. Changes last for this session only.'):
      remove?t('已取消喜欢','Removed from saved'):
      t('搭配已保存在此浏览器，不含照片。','Saved in this browser without your photo.'));
  }
  function switchTo(next){
    if(!active())return;
    stopHover();message();
    page=next;
    const grid=page==='grid';
    editing.dataset.looks=page;
    el('Gallery').hidden=!grid;
    pressed(el('Back'),!grid);pressed(el('Open'),grid);
    readSaved();
    if(grid)buildGrid();
    else{el('Grid').replaceChildren();refresh();}
  }
  el('Star').onclick=star;
  el('Open').onclick=()=>{mine=false;switchTo('grid');};
  el('Back').onclick=()=>switchTo('edit');
  el('Next').onclick=()=>{
    if(!active()||page!=='grid'||mine)return;
    picks=model.shuffle(picks);buildGrid();message();
  };
  el('Mine').onclick=()=>{mine=true;switchTo('grid');};
  el('Picks').onclick=el('Explore').onclick=()=>{mine=false;switchTo('grid');};
  el('Undo').onclick=()=>tryOn(previous);
  function sync(){
    if(!active())return;
    if(!editing.dataset.looks)return switchTo('edit');
    refresh();stopHover();clearTimeout(paintTimer);
    if(page==='grid')paintTimer=setTimeout(paintGrid,115);
  }
  function reset(){
    clearTimeout(paintTimer);stopHover();message();
    page='edit';mine=false;picks=model.curated;previous=null;previewKey='';
    el('Grid').replaceChildren();el('Gallery').hidden=true;
    delete editing.dataset.looks;
  }
  return {sync,reset,open:()=>switchTo('grid')};
}
