import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const read=name=>fs.readFileSync(new URL('../tools/studio/'+name+'.js',import.meta.url),'utf8');
const {source,plan,art}=vm.runInNewContext(read('gif-timeline')+'\n'+read('themes')+'\n'+read('ornaments')+'\n'+read('renderer')+
  '\n({source:studioMotionSource,plan:studioMotionPlan,art:localStudio.AvatarArt})',{localStudio:{}});
const fixture=(delays,width=120,height=120)=>({
  width,height,frames:delays.map(()=>({width,height})),delays,
  duration:delays.reduce((sum,n)=>sum+n,0),hasTransparency:true
});

test('one logical screen keeps moving subjects aligned inside square frames',()=>{
  const gif=fixture([50,140]);
  const input=source(gif);
  assert.equal(input.motion.frames,gif.frames);
  assert.deepEqual(Array.from(input.bounds),[0,0,120,120]);
  const geometry=(source,border,zoom=100)=>art.geometry({source,zoom,x:0,y:0,border});
  for(const [frame,size] of [['plain',800],['candy',696],['cookie',674]]){
    const square=geometry(input,frame);
    assert.deepEqual([square.width,square.height,square.anchor],[size,size,0]);
    const wide=geometry(source(fixture([20,30],240,120)),frame);
    assert.deepEqual([wide.width,wide.height,wide.anchor],[size,size/2,0]);
    assert.equal(geometry(input,frame,200).maxX,size/2);
  }
  for(const bad of [fixture([20]),fixture([20,15]),fixture(Array(241).fill(60)),
    {...gif,duration:200},{...gif,width:90},{...gif,delays:[190]}]){
    assert.throws(()=>source(bad),/GIF_SOURCE/);
  }
});

test('a static border keeps all original GIF frames, even slow or uneven ones',()=>{
  const delays=[110,220,330,340,655350];
  const {steps,duration}=plan(source(fixture(delays)),'none');
  assert.equal(duration,656350);
  assert.deepEqual(Array.from(steps,s=>s.index),[0,1,2,3,4]);
  assert.deepEqual(Array.from(steps,s=>s.delay),delays);
});

test('moving overlays use whole loops and preserve every source transition in centiseconds',()=>{
  for(const delays of [[20,20],[110,220,330,340],[100,4200],[655350,655350],
    ...[3,13,32,52,95,96,97,239,240].map(n=>Array.from({length:n},(_,i)=>20+i%17*10))]){
    const gif=fixture(delays);
    const {steps,duration}=plan(source(gif),'snow');
    assert.equal(duration%gif.duration,0);
    assert.ok(steps.length<=Math.max(96,delays.length));
    let elapsed=0,index=0,boundary=delays[0];
    for(const step of steps){
      assert.ok(step.phase>=0 && step.phase<1 && step.delay>=20 && step.delay%10===0);
      assert.equal(step.index,index);
      elapsed+=step.delay;
      assert.ok(elapsed<=boundary);
      if(elapsed===boundary){
        index=(index+1)%delays.length;
        boundary+=delays[index];
      }
    }
    assert.equal(elapsed,duration);
    assert.equal(index,0);
    if(gif.duration===1000)assert.equal(duration,4000);
    if(gif.duration===4300)assert.ok(steps.length>=60);
  }
});

// Run the packaged, self-contained worker in memory without a browser.
class Worker {
  constructor(blob){this.blob=blob;}
  async postMessage(data){
    const self={postMessage:data=>this.onmessage({data})};
    try{vm.runInNewContext(await this.blob.text(),{self});self.onmessage({data});}
    catch(error){this.onerror(error);}
  }
  terminate(){}
}
const encode=vm.runInNewContext(read('encoder')+'\nlocalStudio.encodeAvatarGif',{
  localStudio:{},Blob,Worker,Uint8ClampedArray,URL:{createObjectURL:b=>b,revokeObjectURL(){}}
});
const color=r=>new Uint8ClampedArray([r,0,0,255]);
const render=(delay,maxBytes)=>encode({width:1,height:1,frames:[color(30),color(31),color(31)],delay,maxBytes});
test('encoder writes each delay, including identical frames, and enforces the exclusive byte budget',async()=>{
  for(const delay of [[120,350,20],70]){
    const blob=await render(delay);
    const bytes=Buffer.from(await blob.arrayBuffer()),ticks=[];
    assert.equal(bytes.toString('ascii',0,6),'GIF89a');
    assert.equal(bytes.at(-1),0x3b);
    for(let i=0;i<bytes.length-7;i++){
      if(bytes[i]===33 && bytes[i+1]===249 && bytes[i+2]===4)ticks.push(bytes.readUInt16LE(i+4));
    }
    assert.deepEqual(ticks,delay===70?[7,7,7]:[12,35,2]);
    await assert.rejects(render(delay,blob.size),/GIF_TOO_LARGE/);
    assert.equal((await render(delay,blob.size+1)).size,blob.size);
  }
  for(const delay of [[10,20],[20,,40],[20,-1,30],[20,30,655360]]){
    await assert.rejects(render(delay),/delay/);
  }
});
