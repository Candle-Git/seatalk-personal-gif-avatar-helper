import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../tools/studio/'+name+'.js',import.meta.url),'utf8');
const art=vm.runInNewContext(['themes','ornaments','renderer'].map(read).join('\n')+'\nlocalStudio.AvatarArt',{localStudio:{}});
const editor=read('editor');
const bind=editor.slice(editor.indexOf("$('#zoom').oninput"),editor.indexOf('/*DECORATION_CONTROLS*/'));

function setup(side=200){
  const els=new Map(),captured=[];
  function $(key){
    if(!els.has(key))els.set(key,{dataset:{},setAttribute(k,v){this[k]=v;},toggleAttribute(){}});
    return els.get(key);
  }
  const frame=$('#frame'),draft={x:0,y:0,zoom:150,border:'plain',fx:'none',source:{bounds:[0,0,640,640]}};
  frame.getBoundingClientRect=()=>({width:side,height:side});
  frame.setPointerCapture=id=>captured.push(id);
  const c=vm.createContext({$,art,all:()=>[],frame,draft,canEdit:()=>true,border:'plain',effect:'none',
    drag:null,preview:{},renderJob:null,edits:0,scheduled:0,
    redraw(){
      c.edits++;c.preview=null;
      if(!c.drag)c.scheduled++;
    }});
  vm.runInContext(bind+'\n'+read('controls'),c);
  const point=(x,y,id=1,button=0)=>({clientX:x,clientY:y,pointerId:id,button});
  const key=(key,opts={})=>{
    const event={key,...opts,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;}};
    frame.onkeydown(event);
    return !!(event.prevented && event.stopped);
  };
  return {$,c,draft,frame,captured,point,key};
}

test('the whole preview pans the crop in image coordinates at any display size',()=>{
  for(const side of [120,200,244]){
    const {frame,point,captured,draft,c}=setup(side);
    frame.onpointerdown(point(10,80));
    frame.onpointermove(point(10+side/8,80-side/8));
    assert.deepEqual(captured,[1]);assert.deepEqual([draft.x,draft.y],[100,-100]);
    frame.onpointermove(point(10+side,80-side));
    assert.deepEqual([draft.x,draft.y],[200,-200]);
    assert.equal(c.scheduled,0);
    frame.onpointerup(point(180,47));
    frame.onlostpointercapture(point(180,47));
    assert.equal(c.scheduled,1);
  }
});

test('a second pointer or a secondary click cannot take over a drag',()=>{
  const {frame,point,draft,captured,c}=setup();
  frame.onpointerdown(point(87,12,4,2));assert.deepEqual(captured,[]);
  frame.onpointerdown(point(87,12,4));frame.onpointerdown(point(93,12,7));
  frame.onpointermove(point(100,35,7));frame.onpointerup(point(100,35,7));
  assert.deepEqual(captured,[4]);assert.equal(c.drag.id,4);assert.equal(c.edits,0);
  frame.onpointermove(point(88,10,4));assert.deepEqual([draft.x,draft.y],[4,-8]);
  frame.onpointercancel(point(88,10,4));frame.onpointermove(point(155,87,4));
  assert.deepEqual([draft.x,draft.y],[4,-8]);assert.equal(c.scheduled,1);
});

test('a click without a drag preserves a prepared export',()=>{
  const {frame,point,c}=setup();
  const before=c.preview;
  frame.onpointerdown(point(10,10));frame.onpointermove(point(10,10));frame.onpointerup(point(10,10));
  assert.equal(c.preview,before);assert.equal(c.edits,0);
});

test('arrows nudge the image, Shift accelerates, and other keys remain available',()=>{
  const {draft,key,c}=setup();
  assert(key('ArrowRight'));assert(key('ArrowDown',{shiftKey:true}));
  assert.deepEqual([draft.x,draft.y],[4,16]);
  for(const k of ['Delete','Backspace','-','=','+','Enter','Escape'])assert.equal(key(k),false);
  for(const mod of ['ctrlKey','metaKey','altKey'])assert.equal(key('ArrowUp',{[mod]:true}),false);
  assert.equal(c.edits,2);
});

test('zoom preserves crop ratios and resetting the crop does not change the chosen layers',()=>{
  const {$,draft,key}=setup();
  draft.border='sea';draft.fx='fortune';draft.frameMotion=true;
  key('ArrowLeft',{shiftKey:true});key('ArrowDown');
  $('#zoom').oninput({target:{value:'225'}});
  assert.deepEqual([draft.x,draft.y,draft.zoom],[-24,6,225]);
  $('#reset').onclick();
  assert.deepEqual([draft.x,draft.y,draft.zoom],[0,0,100]);
  assert.deepEqual([draft.border,draft.fx,draft.frameMotion],['sea','fortune',true]);
});

test('disabled or detached previews never acquire crop input',()=>{
  for(const side of [0,200]){
    const {frame,point,captured,c,key,$}=setup(side);
    if(side)c.canEdit=()=>false;
    frame.onpointerdown(point(10,10));assert.deepEqual(captured,[]);
    c.draft=null;assert.equal(key('ArrowRight'),false);
    $('#zoom').oninput({target:{value:'105'}});$('#reset').onclick();
    assert.equal(c.edits,0);
  }
});
