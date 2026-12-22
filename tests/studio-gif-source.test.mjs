import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../tools/studio/gif-source.js',import.meta.url),'utf8');
function fixture({onDraw,now=()=>0}={}){
  const created=[];
  const document={createElement(tag){
    assert.equal(tag,'canvas');
    const canvas={getContext:()=>({
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData:surface=>{canvas.data=surface.data;},
      drawImage:(screen,x,y,w,h)=>{
        assert.deepEqual([x,y,w,h],[0,0,canvas.width,canvas.height]);
        if(w===screen.width && h===screen.height)canvas.data=screen.data.slice();
        onDraw?.();
      }
    })};
    created.push(canvas);
    return canvas;
  }};
  const decode=vm.runInNewContext(source+'\ndecodeStudioGif',{document,performance:{now},setTimeout,DOMException});
  return {decode,created};
}

// Small GIF fixtures, with one LZW clear before each literal.
const word=n=>[n&255,n>>8];
const red=[255,0,0],blue=[0,0,255],green=[0,255,0];
function raster(values){
  const data=[];
  let bits=0,n=0;
  for(const code of [...values.flatMap(v=>[4,v]),5]){
    bits|=code<<n;n+=3;
    if(n>=8){data.push(bits&255);bits>>>=8;n-=8;}
  }
  if(n)data.push(bits);
  return data;
}
const image=({w=1,h=1,x=0,y=0,delay=4,dispose=1,alpha=false,local=false,interlace=false,
  values=[0],bytes=raster(values),flags=0}={})=>[
    0x21,0xf9,4,dispose*4+Number(alpha),...word(delay),1,0,
    0x2c,...word(x),...word(y),...word(w),...word(h),flags+(local?128:0)+(interlace?64:0),
    ...(local?[...green,...blue]:[]),2,...bytes.flatMap(b=>[1,b]),0
  ];
const gif=(w,h,...blocks)=>Uint8Array.from([...Buffer.from('GIF89a'),...word(w),...word(h),128,0,0,
  ...red,...blue,...blocks.flat(),0x3b]);
const pixel=(frame,index)=>Array.from(frame.data.slice(index*4,index*4+4));
const R=[...red,255],B=[...blue,255],G=[...green,255],empty=[0,0,0,0];

test('GIF uses full-frame snapshots, local palettes, transparent indices and disposal 2/3',async()=>{
  const data=gif(3,1,
    image({w:3,values:[0,1,0],delay:0}),
    image({w:2,values:[0,1],alpha:true,local:true,dispose:3,delay:1}),
    image({x:1,w:2,values:[0,1],dispose:2,delay:2}),
    image({x:2,local:true,delay:19}));
  const {decode}=fixture();
  const {frames,delays,duration,width,height,hasTransparency}=await decode(Buffer.concat([Buffer.alloc(7),data]).subarray(7));
  assert.deepEqual([width,height,duration,hasTransparency],[3,1,410,true]);
  assert.deepEqual([...delays],[100,100,20,190]);
  assert.deepEqual(Array.from(frames,f=>[0,1,2].map(i=>pixel(f,i))),[
    [R,B,R],[G,B,R],[R,R,B],[R,empty,G]
  ]);
});

test('GIF restores interlaced rows, accepts GIF87a, comments, sub-block splits and LZW width growth',async()=>{
  const first=image({h:9,interlace:true,values:[1,1,0,0,0,1,1,1,1]});
  // Clear, 0, 6 (00), 7 (000), end. The final code needs four bits.
  const second=image({h:6,bytes:[0x84,0x5f]});
  const data=gif(1,9,[0x21,0xfe,3,1,2,3,0],first,second);
  data[4]=55;
  const {frames,hasTransparency}=await fixture().decode(data);
  assert.equal(hasTransparency,false);
  assert.deepEqual(Array.from({length:9},(_,i)=>pixel(frames[0],i)),[B,B,R,B,R,B,R,B,B]);
  assert.deepEqual(Array.from({length:9},(_,i)=>pixel(frames[1],i)),[R,R,R,R,R,R,R,B,B]);
});

test('GIF rejects malformed blocks and incomplete, extra or invalid LZW pixels without retaining canvases',async()=>{
  const first=image(),valid=gif(1,1,first,image({values:[1]}));
  const badTable=valid.slice();badTable[10]=0;
  for(const data of [null,'GIF',new Uint16Array(14),new Uint8Array(23),valid.slice(0,-1),badTable,
    gif(0,1,first,first),gif(1,1,first),gif(1,1,first,[0x21,0x01,0],first),
    gif(1,1,first,[0x21,0xfe,255,0],first),gif(1,1,first,[0x21,0xf9,4,0,0,0,0,0],first),
    ...[{x:1},{h:0},{w:2},{dispose:5},{flags:8},{bytes:[]},{bytes:[4]},{values:[]},{values:[0,1]},
      {values:[2]},{bytes:[0x7c,0x01]}].map(params=>gif(1,1,first,image(params)))]){
    const {decode,created}=fixture();
    await assert.rejects(decode(data),/GIF_INVALID/);
    assert.ok(created.every(canvas=>!canvas.width));
  }
});

test('GIF budgets are enforced before canvas allocation. All retained frames fit the output budget',async()=>{
  const block=image();
  for(const data of [new Uint8Array(20*1024*1024+1),gif(4097,1,block,block),
    gif(1,1,...Array(241).fill(block)),gif(4096,4096,...Array(8).fill(block))]){
    const {decode,created}=fixture();
    await assert.rejects(decode(data),/GIF_LIMIT/);
    assert.equal(created.length,0);
  }
  const {width,height,frames}=await fixture().decode(gif(1024,1024,...Array(72).fill(block)));
  assert.equal(frames.length,72);
  assert.ok(width===height && width>0 && width<=512 && width*height*frames.length<=16000000);
});

test('GIF abort before or during decoding never returns partial frames',async()=>{
  const controller=new AbortController();
  const {decode,created}=fixture({onDraw:()=>controller.abort()});
  const data=gif(1,1,image(),image());
  await assert.rejects(decode(data,controller.signal),{name:'AbortError'});
  assert.equal(created.length,2);
  assert.ok(created.every(canvas=>!canvas.width));
  await assert.rejects(decode(data,controller.signal),{name:'AbortError'});
  assert.equal(created.length,2);
});
