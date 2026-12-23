import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const read = name => readFileSync(new URL('../tools/studio/'+name+'.js',import.meta.url),'utf8');
const art = vm.runInNewContext(read('ornaments')+'\n'+read('renderer')+'\nlocalStudio.AvatarArt',{localStudio:{}});
const {decor} = art;
const photo = {source:{bounds:[0,0,600,400]},border:'plain',fx:'none',x:0,y:0,zoom:100};

test('each catalog has one neutral option and unique keys, translations and drawing functions',()=>{
  for(const [rows,count,neutral,painter] of [
    [decor.frames,11,'plain',4],[decor.effects,7,'none',3],[decor.pins,3,'none',3]
  ]){
    assert.equal(rows.length,count+1);
    assert.equal(rows[0][0],neutral);
    assert.equal(rows[0][painter],undefined);
    for(const field of [0,1,2]){
      const labels=Array.from(rows,row=>row[field]);
      assert.equal(new Set(labels).size,rows.length);
      assert(labels.every(label=>typeof label==='string' && label.trim()));
    }
    for(const row of rows.slice(1))assert.equal(typeof row[painter],'function',row[0]);
  }
});

test('motion is independent for the frame, accessory, effect and original image',()=>{
  for(const [border] of decor.frames){
    for(const [id] of decor.pins){
      for(const frameMotion of [false,true])for(const moving of [false,true]){
        const pin=id==='none'?null:{id,moving};
        const s={...photo,border,pin,frameMotion};
        const active=(border!=='plain' && frameMotion) || (id!=='none' && moving);
        assert.equal(art.overlayMoves(s),active);
        assert.equal(art.isPng(s),!active);
        assert.equal(art.isPng({...s,source:{...s.source,motion:{}}}),false);
        for(const [fx] of decor.effects.slice(1))assert.equal(art.isPng({...s,fx}),false);
      }
    }
  }
});

test('turning on motion keeps the original crop, including transparent margins',()=>{
  for(const [border] of decor.frames){
    for(const hasTransparency of [false,true]){
      const s={...photo,source:{...photo.source,hasTransparency},border,x:190,y:-110,zoom:128};
      const still=art.geometry(s);
      assert.equal(still.frame,800-2*decor.trim(border));
      assert(still.frame>600 && still.frame<=800);
      assert(Math.abs(still.width/still.height-1.5)<1e-12);
      assert.deepEqual(art.geometry({...s,frameMotion:true}),still);
      assert.deepEqual(art.geometry({...s,pin:{id:'crown',moving:true},fx:'fireworks'}),still);
      const basis=hasTransparency?still.width:still.height;
      assert(Math.abs(basis-still.frame*1.28)<1e-8);
    }
  }
});

test('the accessory pivot reaches all edges and stays put through edits',()=>{
  for(const size of [1,18,40,49,80,110])for(const angle of [-7,0,45,90,145,180,270,353,360]){
    for(const moving of [false,true])for(const x of [-1,0,9,400,800,801])for(const y of [-1,0,5,400,800,801]){
      const p=decor.placePin({id:'hat',size,angle,x,y,moving});
      assert.equal(p.size,Math.max(18,Math.min(80,size)));
      assert.equal(p.angle,angle===-7?353:angle);
      assert.equal(p.x,Math.max(0,Math.min(800,x)));
      assert.equal(p.y,Math.max(0,Math.min(800,y)));
      assert.equal(p.flipX,false);
      assert.equal(p.flipY,false);
      const {width,height}=decor.pinBox(p);
      assert.equal(width,p.size*8);
      assert.equal(height,width*.58);
      assert.deepEqual(decor.placePin(p),p);
    }
  }
});

test('rotation wraps past the seam and keeps the slider endpoint at 360',()=>{
  for(let input=-720;input<=720;input++){
    const p=decor.placePin({id:'bow',size:24,x:5,y:797,angle:input});
    assert.equal(p.angle,input===360?360:((input%360)+360)%360);
    assert.equal(p.x,5);
    assert.equal(p.y,797);
    for(const axis of ['flipX','flipY'])assert.deepEqual(decor.flipPin(decor.flipPin(p,axis),axis),p);
  }
});

test('screen-axis flips mirror the moving artwork, preserve its pivot and restore the canvas',()=>{
  // Use an asymmetric probe in place of the drawing. Record its position
  // under the exact transforms used for exported frames and the preview.
  const probe=vm.runInNewContext(read('ornaments')+'\n'+read('renderer')+'\nlocalStudio.AvatarArt.decor',{localStudio:{}});
  const transforms=[];
  let point;
  const c={
    save(){assert.equal(transforms.length,0);},
    translate(x,y){transforms.push(([u,v])=>[u+x,v+y]);},
    rotate(a){transforms.push(([u,v])=>[u*Math.cos(a)-v*Math.sin(a),u*Math.sin(a)+v*Math.cos(a)]);},
    scale(x,y){transforms.push(([u,v])=>[u*x,v*y]);},
    restore(){transforms.length=0;}
  };
  probe.pins.find(row=>row[0]==='hat')[3]=()=>{point=transforms.reduceRight((xy,f)=>f(xy),[71,13]);};
  function draw(p,t){
    point=null;
    probe.drawPin(c,p,t);
    assert.equal(transforms.length,0);
    assert(point);
    return point;
  }
  for(const angle of [0,7,90,143,180,270,353,360])for(const moving of [true,false]){
    const p=probe.placePin({id:'hat',x:119,y:76,size:40,angle,moving});
    const h=probe.flipPin(p,'flipX'),v=probe.flipPin(p,'flipY'),both=probe.flipPin(h,'flipY');
    assert.deepEqual(both,probe.flipPin(v,'flipX'));
    for(const t of [0,.125,.35,.72,1]){
      const [x,y]=draw(p,t);
      for(const [q,x2,y2] of [[h,2*p.x-x,y],[v,x,2*p.y-y],[both,2*p.x-x,2*p.y-y]]){
        const [u,v]=draw(q,t);
        assert(Math.abs(u-x2)<1e-8 && Math.abs(v-y2)<1e-8);
        assert.equal(art.isPng({...photo,pin:q}),!moving);
        assert.deepEqual(art.geometry({...photo,pin:q}),art.geometry(photo));
      }
    }
  }
});

test('the complete frame stays over effects and accessories on every source frame',()=>{
  // Track the draw order across canvases, including the biscuit rim cache.
  let rimPaints=0;
  function surface(){
    const canvas={layers:[],getContext:()=>ctx};
    const ctx={
      canvas,save(){},restore(){},scale(){},translate(){},rotate(){},fillRect(){},
      beginPath(){},moveTo(){},bezierCurveTo(){},arc(){},fill(){},stroke(){},
      clearRect(){canvas.layers.length=0;},
      drawImage(src){
        if(src.photo)canvas.layers=[src.photo];
        else canvas.layers.push(...src.layers);
      },
      strokeRect(){
        if(!canvas.layers.includes('rim')){canvas.layers.push('rim');rimPaints++;}
      }
    };
    return canvas;
  }
  const studio=vm.runInNewContext(read('ornaments')+'\n'+read('renderer')+'\nlocalStudio.AvatarArt',
    {localStudio:{},document:{createElement:surface}});
  studio.decor.drawEffect=c=>c.canvas.layers.push('effect');
  studio.decor.drawPin=c=>c.canvas.layers.push('pin');
  let paints;
  studio.decor.drawFrame=(c,id,t)=>{paints++;c.canvas.layers.push([id,t]);};
  for(const [border] of studio.decor.frames)for(const moving of [false,true]){
    paints=0;
    const source={...photo.source,layer:{photo:'A'}};
    if(moving)source.motion={frames:[source.layer,{photo:'B'}]};
    const render=studio.scene({...photo,source,border,fx:'snow',pin:{id:'hat',moving},frameMotion:moving},512);
    for(const [i,t] of [[0,.1],[1,.75],[0,1.25]]){
      const out=studio.canvas(512);
      render(out.getContext('2d'),t,i);
      const expected=[moving && i?'B':'A','effect','pin'];
      if(border==='cookie')expected.push('rim');
      if(border!=='plain')expected.push([border,moving?t%1:.16]);
      assert.deepEqual(out.layers,expected,border);
    }
    assert.equal(paints,border==='plain'?0:moving?3:1,'only animated frames need repainting');
  }
  assert.equal(rimPaints,2,'cache the rim once per cookie scene');
});
