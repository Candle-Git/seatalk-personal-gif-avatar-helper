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

test('accessories fit at each edge through the complete rotation and float cycle',()=>{
  for(const size of [1,18,41,49,65,80,110])for(let angle=-45;angle<=45;angle++){
    for(const moving of [false,true])for(const x of [-1,801])for(const y of [-1,801]){
      const p=decor.placePin({id:'hat',size,angle,x,y,moving});
      assert(p.size>=18 && p.size<=80 && Math.abs(p.angle)<=40);
      const {width,height,rx,ry}=decor.pinBox(p);
      assert(p.x>=rx && p.x<=800-rx && p.y>=ry && p.y<=800-ry);
      for(let k=-10;k<=10;k++){
        const swing=moving?k/10:0;
        const a=(p.angle+swing*3.5)*Math.PI/180;
        const halfW=(width*Math.cos(a)+height*Math.abs(Math.sin(a)))/2;
        const halfH=(height*Math.cos(a)+width*Math.abs(Math.sin(a)))/2;
        const cy=p.y-swing*p.size*.34;
        assert(p.x-halfW>=0 && p.x+halfW<=800 && cy-halfH>=0 && cy+halfH<=800);
      }
    }
  }
});
