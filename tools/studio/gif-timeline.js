// All frames share one logical screen, including transparent padding.
// Trimming each frame independently would cancel motion and cause jitter.
function studioMotionSource(decoded) {
  const {width,height,frames,delays,duration,hasTransparency}=decoded;
  if(!Array.isArray(frames) || frames.length<2 || frames.length>240 ||
     !Array.isArray(delays) || delays.length!==frames.length ||
     ![width,height].every(n=>Number.isInteger(n) && n>0 && n<=4096))throw Error('GIF_SOURCE');
  let total=0;
  for(let i=0;i<frames.length;i++){
    const ms=delays[i];
    if(frames[i]?.width!==width || frames[i]?.height!==height ||
       !Number.isInteger(ms) || ms<20 || ms>655350 || ms%10)throw Error('GIF_SOURCE');
    total+=ms;
  }
  if(total!==duration)throw Error('GIF_SOURCE');
  return {layer:frames[0],bounds:[0,0,width,height],hasTransparency:!!hasTransparency,motion:decoded};
}

// Keep every original frame boundary. For moving effects, repeat a short
// animation a whole number of times and subdivide holds in centiseconds.
// Never round the source to a fixed frame rate or stretch its playback.
function studioMotionPlan(source,fx) {
  const {delays,duration:period}=source.motion;
  const active=fx!=='none';
  const budget=Math.max(96,delays.length);
  const loops=active?Math.min(Math.floor(budget/delays.length),Math.max(1,Math.round(4320/period))):1;
  const duration=period*loops;
  const parts=delays.map(()=>1);
  let count=delays.length;
  while(active && (count+1)*loops<=budget){
    // Give the next sample to the longest hold, aiming for ~60 ms.
    let next=-1,longest=0;
    for(let i=0;i<delays.length;i++){
      const hold=delays[i]/parts[i];
      if(hold>longest && parts[i]<Math.round(delays[i]/60)){next=i;longest=hold;}
    }
    if(next<0)break;
    ++parts[next];++count;
  }
  const cycles=Math.max(1,Math.min(Math.round(duration/4320),Math.floor(count*loops/32)));
  const steps=[];
  let elapsed=0;
  for(let loop=0;loop<loops;loop++){
    for(let index=0;index<delays.length;index++){
      const ticks=delays[index]/10,n=parts[index];
      for(let part=0;part<n;part++){
        const delay=10*(Math.round((part+1)*ticks/n)-Math.round(part*ticks/n));
        steps.push({index,phase:(elapsed*cycles%duration)/duration,delay});
        elapsed+=delay;
      }
    }
  }
  return {steps,duration};
}
