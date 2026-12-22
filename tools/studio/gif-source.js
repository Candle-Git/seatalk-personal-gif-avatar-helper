// Decode the original logical screen in order. GIF image blocks may contain
// just the changed rectangle. Sampling a playing <img> loses frames and timing.
// GIF_INVALID rejects incomplete animations. GIF_LIMIT rejects sources above
// 20 MiB, 4096 px on either side, 240 frames or 128M logical screen pixels.
// Keep at most 16M pixels of composited output, with a 512 px longest side.
async function decodeStudioGif(bytes,signal){
  const invalid=()=>{throw Error('GIF_INVALID');};
  const limit=()=>{throw Error('GIF_LIMIT');};
  const check=()=>{if(signal?.aborted)throw signal.reason || new DOMException('Cancelled','AbortError');};
  check();
  if(!ArrayBuffer.isView(bytes) || bytes.BYTES_PER_ELEMENT!==1 || bytes.length<14)invalid();
  if(bytes.length>20*1024*1024)limit();
  const data=new Uint8Array(bytes);
  if(!['GIF87a','GIF89a'].includes(String.fromCharCode(...data.subarray(0,6))))invalid();
  let pos=6;
  function take(n){
    const start=pos;
    pos+=n;
    if(pos>data.length)invalid();
    return start;
  }
  const byte=()=>data[take(1)];
  const word=()=>byte()+256*byte();
  const screenW=word(),screenH=word(),area=screenW*screenH;
  if(!area)invalid();
  if(screenW>4096 || screenH>4096)limit();
  function colors(flags){
    if(!(flags&128))return null;
    const palette=new Uint32Array(2<<(flags&7));
    const rgba=new Uint8Array(palette.buffer);
    for(let i=0;i<rgba.length;i+=4){
      rgba[i]=byte();rgba[i+1]=byte();rgba[i+2]=byte();rgba[i+3]=255;
    }
    return palette;
  }
  function skipBlocks(){
    for(let size=byte();size;size=byte())take(size);
  }
  const flags=byte();take(2);
  const globalTable=colors(flags),images=[];
  let control;
  // Check every descriptor and the aggregate work budget before allocating
  // a canvas. A plain-text rendering block cannot safely stand in for a frame.
  for(;;){
    const marker=byte();
    if(marker===0x3b)break;
    if(marker===0x21){
      const kind=byte();
      if(kind===0xf9){
        if(control || byte()!==4)invalid();
        const options=byte(),ticks=word(),index=byte();
        const disposal=(options>>2)&7;
        if(byte()!==0 || disposal>3 || (options&0xe0))invalid();
        // GIF uses hundredths of a second. Browsers treat 0/1 as 100 ms.
        control={delay:ticks<2?100:ticks*10,transparent:options&1?index:-1,disposal};
      }else{
        if(kind===0x01)invalid();
        skipBlocks();
      }
      continue;
    }
    if(marker!==0x2c)invalid();
    if(images.length>=240 || area*(images.length+1)>128000000)limit();
    const left=word(),top=word(),w=word(),h=word(),packed=byte();
    if(!w || !h || left+w>screenW || top+h>screenH || (packed&0x18))invalid();
    const table=colors(packed)||globalTable;
    const depth=byte(),start=pos;
    if(!table || depth<2 || depth>8 || !data[start])invalid();
    skipBlocks();
    images.push({left,top,w,h,interlaced:!!(packed&64),table,depth,start,
      ...(control || {delay:100,transparent:-1,disposal:0})});
    control=null;
  }
  if(pos!==data.length || control || images.length<2)invalid();

  // A 12-bit GIF LZW dictionary. Reads stop at this image's sub-block
  // terminator. Both short rasters and surplus pixels invalidate the image.
  const scratch=new Uint8Array(Math.max(...images.map(i=>i.w*i.h)));
  const prefix=new Uint16Array(4096),suffix=new Uint8Array(4096),stack=new Uint8Array(4097);
  let lastYield=performance.now();
  async function pause(){
    await new Promise(resolve=>setTimeout(resolve,0));
    check();lastYield=performance.now();
  }
  async function unpack({start,depth,w,h}){
    const raster=scratch.subarray(0,w*h),clear=1<<depth,end=clear+1;
    let p=start,remaining=0,bits=0,available=0,written=0,budget=0;
    let width=depth+1,next=end+1,last=-1,first=0;
    for(;;){
      while(available<width){
        if(!remaining){
          remaining=data[p++];
          if(!remaining)invalid();
        }
        bits|=data[p++]<<available;
        remaining--;available+=8;
      }
      const code=bits&((1<<width)-1);
      bits>>>=width;available-=width;
      if(++budget>=131072){
        budget=0;
        if(performance.now()-lastYield>=12)await pause();
      }
      if(code===clear){
        width=depth+1;next=end+1;last=-1;
        continue;
      }
      if(code===end){
        if(written!==raster.length)invalid();
        return raster;
      }
      if(code>next || (code===next && last<0))invalid();
      let value=code,n=0;
      if(code===next){stack[n++]=first;value=last;}
      while(value>end){stack[n++]=suffix[value];value=prefix[value];}
      first=value;stack[n++]=first;
      if(written+n>raster.length)invalid();
      budget+=n;
      while(n)raster[written++]=stack[--n];
      if(last>=0 && next<4096){
        prefix[next]=last;suffix[next++]=first;
        if(next===(1<<width) && width<12)width++;
      }
      last=code;
    }
  }

  const scale=Math.min(1,512/Math.max(screenW,screenH),Math.sqrt(16000000/(area*images.length)));
  const width=Math.max(1,Math.floor(screenW*scale)),height=Math.max(1,Math.floor(screenH*scale));
  function canvas(w,h){
    const node=document.createElement('canvas');
    node.width=w;node.height=h;
    return node;
  }
  const screen=canvas(screenW,screenH),frames=[],delays=[];
  let opaque=0,hasTransparency=false,duration=0;
  try{
    const ctx=screen.getContext('2d',{willReadFrequently:true});
    if(!ctx)limit();
    const surface=ctx.createImageData(screenW,screenH);
    const pixels=new Uint32Array(surface.data.buffer);
    // Disposal 3 only needs the old pixels underneath the changed rectangle.
    const previous=new Uint32Array(Math.max(...images.map(i=>i.disposal===3?i.w*i.h:0)));
    for(const image of images){
      check();
      const indices=await unpack(image);
      check();
      const {left,top,w,h,interlaced,table,transparent,disposal,delay}=image;
      const previousCount=opaque;
      const passes=interlaced?[[0,8],[4,8],[2,4],[1,2]]:[[0,1]];
      let offset=0;
      for(const [start,step] of passes){
        for(let y=start;y<h;y+=step){
          let i=(top+y)*screenW+left;
          if(disposal===3)previous.set(pixels.subarray(i,i+w),y*w);
          for(let x=0;x<w;x++,i++){
            const index=indices[offset++];
            if(index===transparent)continue;
            if(index>=table.length)invalid();
            if(!pixels[i])opaque++;
            pixels[i]=table[index];
          }
        }
      }
      ctx.putImageData(surface,0,0);
      const frame=canvas(width,height),out=frame.getContext('2d');
      frames.push(frame);
      if(!out)limit();
      out.imageSmoothingQuality='high';
      out.drawImage(screen,0,0,width,height);
      delays.push(delay);duration+=delay;
      if(opaque<area)hasTransparency=true;
      // Apply disposal only after copying the displayed frame. Clearing leaves
      // transparent pixels, just like a browser rendering GIF over a web page.
      if(disposal===2){
        for(let y=top;y<top+h;y++){
          const start=y*screenW+left;
          for(let i=start;i<start+w;i++)if(pixels[i])opaque--;
          pixels.fill(0,start,start+w);
        }
      }else if(disposal===3){
        for(let y=0;y<h;y++)pixels.set(previous.subarray(y*w,(y+1)*w),(top+y)*screenW+left);
        opaque=previousCount;
      }
      if(performance.now()-lastYield>=12)await pause();
    }
    check();
    return {frames,delays,duration,width,height,hasTransparency};
  }catch(error){
    for(const frame of frames)frame.width=0;
    throw error;
  }finally{screen.width=0;}
}
