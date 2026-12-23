import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../tools/studio/'+name+'.js',import.meta.url),'utf8');
const art=vm.runInNewContext(read('ornaments')+'\n'+read('renderer')+'\nlocalStudio.AvatarArt',{localStudio:{}});

function editor(browser={}){
  const elements=new Map();
  function $(key){
    if(!elements.has(key))elements.set(key,{
      dataset:{},style:{},focus(){},toggleAttribute(){},
      contains(node){return node===this;},
      setAttribute(name,value){this[name]=value;}
    });
    return elements.get(key);
  }
  const frame=$('#frame'),hit=$('#pinHit'),draft={x:17,y:-9};
  frame.clientWidth=200;
  frame.getBoundingClientRect=()=>({left:60,top:35,width:200,height:200});
  frame.setPointerCapture=()=>{};
  hit.contains=node=>[hit,$('#pinHandle'),$('#pinRotate')].includes(node);
  const ctx={$,art,draft,frame,all:()=>[],window:browser,...browser,drag:null,preview:null,renderJob:null,
    border:'plain',effect:'none',canEdit:()=>true,move:()=>assert.fail('moved the photo')};
  const controls=vm.runInNewContext(read('controls')+'\n({choosePin,syncAdornment})',ctx);
  ctx.redraw=controls.syncAdornment;
  controls.choosePin('hat');
  const pointer=(target,x,y,id=1)=>({target:$(target),clientX:60+x/4,clientY:35+y/4,
    pointerId:id,button:0,preventDefault(){}});
  return {$,draft,frame,pointer,choose:controls.choosePin};
}

test('rapid resizes reposition the handles once after layout, even when a pin is removed',()=>{
  let resize;
  const jobs=[];
  const {$,frame,choose}=editor({
    ResizeObserver:class{constructor(fn){resize=fn;}observe(){}},
    requestAnimationFrame(fn){return jobs.push(fn);}
  });
  assert(!$('#pinHandle').hidden);
  frame.clientWidth=65;
  resize();resize();
  assert.equal(jobs.length,1);
  assert(!$('#pinHandle').hidden,'no writes in the resize observer');
  jobs.shift()();
  assert($('#pinHandle').hidden);
  frame.clientWidth=200;
  resize();
  choose('none');
  jobs.shift()();
  assert($('#pinHit').hidden);
  assert($('#pinHandle').hidden);
});

test('accessory gestures rotate around the pivot and leave the photo alone',()=>{
  const {$,draft,frame,pointer}=editor();
  assert.equal($('#pinDegrees').value,'353°');
  $('#pinAngle').oninput({target:{value:'360'}});
  assert.equal($('#pinDegrees').value,'360°');
  frame.onpointerdown(pointer('#pinRotate',204,48));
  frame.onpointermove(pointer('#frame',514,-34,2));
  assert.equal(draft.pin.angle,360);
  for(const [x,y,angle] of [[514,-34,90],[596,276,180],[400,162,180],[286,358,270],[204,48,360]]){
    frame.onpointermove(pointer('#frame',x,y));
    assert.equal(draft.pin.angle,angle);
  }
  frame.onlostpointercapture(pointer('#frame',204,48));
  frame.onpointermove(pointer('#frame',596,276));
  assert.equal(draft.pin.angle,360);
  assert.equal($('#pinHit').dataset.drag,undefined);
  assert.deepEqual([draft.x,draft.y,draft.pin.x,draft.pin.y,draft.pin.size],[17,-9,400,162,49]);
});

test('edge edits, reset and removal keep the controls in sync with the selected accessory',()=>{
  const {$,draft,frame,pointer,choose}=editor();
  frame.onpointerdown(pointer('#pinHit',400,162));
  frame.onpointermove(pointer('#frame',-15,-12));
  frame.onpointerup(pointer('#frame',-15,-12));
  $('#pinMotion').onclick();
  $('#pinSize').oninput({target:{value:'18'}});
  $('#pinTurn').onclick();
  assert.equal(draft.pin.angle,83);
  $('#pinFlipX').onclick();
  assert.equal(draft.pin.angle,277);
  $('#pinFlipY').onclick();
  assert.deepEqual([draft.pin.x,draft.pin.y,draft.pin.angle,draft.pin.moving],[0,0,83,false]);
  assert($('#pinHandle').hidden && $('#pinRotate').hidden && !$('#pinPanel').hidden);
  for(const k of ['X','Y'])assert.equal($('#pinFlip'+k)['aria-pressed'],'true');
  $('#pinReset').onclick();
  assert.deepEqual([draft.pin.x,draft.pin.y,draft.pin.angle,draft.pin.size,draft.pin.moving],[400,162,353,49,false]);
  for(const k of ['X','Y'])assert.equal($('#pinFlip'+k)['aria-pressed'],'false');
  assert(!$('#pinHandle').hidden && !$('#pinRotate').hidden);
  $('#pinFlipY').onclick();
  choose('none');
  assert($('#pinPanel').hidden && $('#pinHit').hidden);
  choose('crown');
  assert.equal(draft.pin.angle,0);
  assert.equal(draft.pin.flipY,false);
});
