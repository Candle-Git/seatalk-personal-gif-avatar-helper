// A look describes decoration only. Use the picker IDs (visible / bold for
// snow) so it can be applied to a different image, crop, size and locale.
function createStudioLooks(decor){
  const limit=12;
  const ids=rows=>new Set(rows.map(([id])=>id));
  const borders=ids(decor.frames),effects=ids(decor.effects);
  const look=(border,fx,frameMotion=false)=>({border,fx,frameMotion});
  function pick(value){
    if(!value || typeof value!=='object' || Array.isArray(value) ||
       !['border','fx','frameMotion'].every(key=>Object.hasOwn(value,key)))return null;
    const {border,fx,frameMotion}=value;
    if(!borders.has(border) || !effects.has(fx) || typeof frameMotion!=='boolean' ||
       (border==='plain' && frameMotion))return null;
    return look(border,fx,frameMotion);
  }
  const same=(a,b)=>!!a && !!b && a.border===b.border && a.fx===b.fx && a.frameMotion===b.frameMotion;
  function read(raw){
    if(typeof raw!=='string' || raw.length>4096)return [];
    let values;
    try{values=JSON.parse(raw);}catch(_){return [];}
    if(!Array.isArray(values))return [];
    const saved=[];
    for(const entry of values){
      // Read favorites stored by the first local preview. All new writes
      // are plain decoration objects, with no image or crop information.
      let value=entry;
      if(typeof entry==='string'){
        const old=/^STLOOK1\.([a-z]+)\.([a-z]+)\.([01])$/.exec(entry);
        if(!old)continue;
        value=look(old[1],old[2],old[3]==='1');
      }
      const item=pick(value);
      if(item && !saved.some(a=>same(a,item)))saved.push(item);
      if(saved.length===limit)break;
    }
    return saved;
  }
  const curated=[
    look('sea','shoal',true),look('festival','fortune'),look('fleece','meadow'),
    look('daisy','none'),look('aurora','visible',true),look('pixel','none')
  ];
  function shuffle(previous=curated,random=Math.random){
    const batch=Array.isArray(previous)?previous.slice(0,curated.length):curated;
    const seen=new Set(batch.map(item=>item?.border));
    const frames=Array.from(borders).filter(id=>id!=='plain' && id!=='sakura' && !seen.has(id));
    const overlays=Array.from(effects).filter(id=>id!=='none');
    // Draw without replacement. Each row includes a still option and two
    // animated options. Never retry random draws in search of a new frame.
    function draw(list){
      const index=Math.floor(random()*list.length);
      return list.splice(index>=0 && index<list.length?index:0,1)[0];
    }
    const result=[];
    for(let row=0;row<2;row++){
      const styles=[['none',false],[draw(overlays),false],[draw(overlays),true]];
      while(styles.length)result.push(look(draw(frames),...draw(styles)));
    }
    return result;
  }
  return {pick,same,curated,shuffle,read,limit};
}
