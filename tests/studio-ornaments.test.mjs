import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const read = name => readFileSync(new URL('../tools/studio/'+name+'.js',import.meta.url),'utf8');
const workshop = ['themes','ornaments','renderer'].map(read).join('\n')+'\nlocalStudio.AvatarArt';
const art = vm.runInNewContext(workshop,{localStudio:{}});
const {decor} = art;
const photo = {source:{bounds:[0,0,600,400]},border:'plain',fx:'none',x:0,y:0,zoom:100};

test('each catalog has one neutral option and unique keys, translations and drawing functions',()=>{
  for(const [rows,count,neutral,painter] of [
    [decor.frames,14,'plain',4],[decor.effects,10,'none',3]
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

test('image format follows the source, the active frame and the chosen effect',()=>{
  for(const [border] of decor.frames)for(const [fx] of decor.effects){
    for(const frameMotion of [false,true]){
      const s={...photo,border,fx,frameMotion};
      const active=(border!=='plain' && frameMotion) || fx!=='none';
      assert.equal(art.overlayMoves(s),active);
      assert.equal(art.isPng(s),!active);
      assert.equal(art.isPng({...s,source:{...s.source,motion:{}}}),false);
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
      assert.deepEqual(art.geometry({...s,fx:'fireworks'}),still);
      const basis=hasTransparency?still.width:still.height;
      assert(Math.abs(basis-still.frame*1.28)<1e-8);
    }
  }
});

test('the renderer exposes only the frame and effect catalogs',()=>{
  assert.deepEqual(Object.keys(decor).sort(),['drawEffect','drawFrame','effectIcon','effects','frames','trim']);
});

test('an obsolete layer cannot turn an undecorated photo into an animated upload',()=>{
  const old={...photo,pin:{id:'hat',moving:true}};
  assert.equal(art.isPng(old),true);
  assert.equal(art.overlayMoves(old),false);
  assert.deepEqual(art.geometry(old),art.geometry(photo));
});

test('the complete frame stays over effects on every source frame',()=>{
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
  const studio=vm.runInNewContext(workshop,
    {localStudio:{},document:{createElement:surface}});
  studio.decor.drawEffect=c=>c.canvas.layers.push('effect');
  let paints;
  studio.decor.drawFrame=(c,id,t)=>{paints++;c.canvas.layers.push([id,t]);};
  for(const [border] of studio.decor.frames)for(const moving of [false,true]){
    paints=0;
    const source={...photo.source,layer:{photo:'A'}};
    if(moving)source.motion={frames:[source.layer,{photo:'B'}]};
    const render=studio.scene({...photo,source,border,fx:'snow',frameMotion:moving},512);
    for(const [i,t] of [[0,.1],[1,.75],[0,1.25]]){
      const out=studio.canvas(512);
      render(out.getContext('2d'),t,i);
      const expected=[moving && i?'B':'A','effect'];
      if(border==='cookie')expected.push('rim');
      if(border!=='plain')expected.push([border,moving?t%1:.16]);
      assert.deepEqual(out.layers,expected,border);
    }
    assert.equal(paints,border==='plain'?0:moving?3:1,'only animated frames need repainting');
  }
  assert.equal(rimPaints,2,'cache the rim once per cookie scene');
});
