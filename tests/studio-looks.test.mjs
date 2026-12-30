import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../tools/studio/'+name+'.js',import.meta.url),'utf8');
const {art,looks}=vm.runInNewContext(
  ['themes','ornaments','renderer','looks'].map(read).join('\n')+
  '\n({art:localStudio.AvatarArt,looks:createStudioLooks(localStudio.AvatarArt.decor)})',
  {localStudio:{}}
);
const {pick,same,read:readLooks,limit,curated,shuffle}=looks;
const first={border:'sea',fx:'shoal',frameMotion:true};

test('every supported decoration can be saved and read, including both snow sizes',()=>{
  let count=0;
  for(const [border] of art.decor.frames)for(const [fx] of art.decor.effects)for(const frameMotion of [false,true]){
    const item={border,fx,frameMotion};
    if(border==='plain' && frameMotion){
      assert.equal(pick(item),null);
      continue;
    }
    assert.deepEqual({...pick(item)},item);
    assert(same(readLooks(JSON.stringify([item]))[0],item));
    count++;
  }
  assert.equal(count,319);
});

test('a saved look only carries decoration, never a photo, crop, or account',()=>{
  const item={...first,x:12,zoom:141,profile:'test'};
  Object.defineProperty(item,'source',{enumerable:true,get(){throw Error('Image accessed');}});
  assert.deepEqual({...pick(item)},first);
  for(const value of [null,undefined,false,3,'',[],{},Object.create(item),
    {...first,frameMotion:1},{...first,frameMotion:'false'},{...first,fx:'snow'},
    {...first,fx:['shoal']},{...first,border:'constructor'}])assert.equal(pick(value),null);
  assert.doesNotMatch(read('look-panel')+read('looks')+read('dialog'),
    /looks(?:Share|Import|Code|Post|Sheet|Copy|Card|Download)|drawStudioLookCard|邀请卡|分享同款/);
});

test('legacy local favorites are read as objects, with no code entry or export',()=>{
  const list=readLooks(JSON.stringify(['STLOOK1.sea.shoal.1',first,'STLOOK1.plain.none.1','STLOOK1.sea.shoal.0','STLOOK1.bogus.shoal.1']));
  assert.deepEqual(Array.from(list,x=>({...x})),[first,{...first,frameMotion:false}]);
  assert(!('encode' in looks || 'decode' in looks));
  assert.deepEqual(Object.keys(list[0]),Object.keys(first));
});

test('invalid and duplicate items are discarded and local favorites capped at 12',()=>{
  assert.equal(limit,12);
  for(const raw of [null,42,undefined,[],first,'{','null','{}','[[]]','["invalid"]',' '.repeat(4096)+JSON.stringify([first])]){
    assert.deepEqual(Array.from(readLooks(raw)),[]);
  }
  const styles=Array.from(art.decor.frames,([border])=>({border,fx:'bold',frameMotion:false}));
  const raw=JSON.stringify([first,null,{},first,'bad',styles[0],styles[0],...styles]);
  assert.deepEqual(Array.from(readLooks(raw),x=>({...x})),[first,...styles.slice(0,11)]);
});

test('a new batch is distinct, with two still and four moving suggestions',()=>{
  assert(same(curated[0],first));
  assert(curated.some(item=>item.border==='festival'));
  assert(curated.some(item=>item.border==='fleece'));
  function check(items){
    assert.equal(items.length,6);
    assert.equal(new Set(items.map(x=>x.border)).size,6);
    assert(items.every(item=>!['plain','sakura'].includes(item.border) && pick(item)));
    assert.equal(items.filter(item=>!art.overlayMoves(item)).length,2);
    assert.equal(new Set(items.filter(x=>x.fx!=='none').map(x=>x.fx)).size,4);
    assert.equal(items.filter(x=>x.frameMotion).length,2);
  }
  check(curated);
  let seed=7;
  const rng=()=>((seed=seed*16807%2147483647)/2147483647);
  for(const random of [()=>0,()=>.999999,()=>1,()=>NaN,rng]){
    let previous=curated;
    for(let i=0;i<50;i++){
      const before=JSON.stringify(previous);
      const next=shuffle(previous,random);
      check(next);
      assert.equal(JSON.stringify(previous),before);
      assert(!next.some(x=>previous.some(y=>x.border===y.border)));
      previous=next;
    }
  }
});
