import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../tools/studio/'+name+'.js',import.meta.url),'utf8');
const art=vm.runInNewContext(['themes','ornaments','renderer'].map(read).join('\n')+'\nlocalStudio.AvatarArt',{localStudio:{}});
const d=art.decor;
const source={bounds:[0,0,640,360]};
const frames=['sea','festival','fleece'],effects=['shoal','fortune','meadow'];

test('new frames and effects are separate bilingual options',()=>{
  for(const [rows,keys,count] of [[d.frames,frames,15],[d.effects,effects,11]]){
    assert.equal(rows.length,count);
    for(let i=0;i<3;i++)assert.equal(new Set(rows.map(row=>row[i]).filter(Boolean)).size,count);
    for(const key of keys)assert(rows.some(row=>row[0]===key));
  }
  for(const id of frames)assert(d.trim(id)>0);
  assert.doesNotMatch(read('dialog'),/data-theme|themeMotion/);
  assert(!d.themeLayers && !d.selectedTheme);
});

test('the Sea frame keeps its id and has matching names in both locales',()=>{
  const frame=d.frames.find(([key])=>key==='sea');
  assert.deepEqual(Array.from(frame.slice(0,3)),['sea','心 Sea 工作','Sea-rious Work']);
  const notice=readFileSync(new URL('../tools/build-userscript.py',import.meta.url),'utf8');
  for(const [label,readme,listing] of [
    [frame[1],'README.md','zh-CN'],
    [frame[2],'README.en.md','en'],
  ]){
    assert(notice.includes(label),label);
    for(const file of [readme,'docs/greasyfork-description.'+listing+'.md']){
      assert(readFileSync(new URL('../'+file,import.meta.url),'utf8').includes(label),file);
    }
  }
});

test('no accessory is mounted, drawn or offered in the workshop',()=>{
  const markup=read('dialog');
  assert.deepEqual(Array.from(markup.matchAll(/data-tool="([^"]+)"/g),m=>m[1]),['borders','motion']);
  assert.equal((markup.match(/class="tray"/g)||[]).length,2);
  assert.equal((markup.match(/type="range"/g)||[]).length,1);
  assert.equal((markup.match(/role="switch"/g)||[]).length,1);
  const css=readFileSync(new URL('../tools/studio/dialog.css',import.meta.url),'utf8');
  for(const text of [markup,css,...['editor','controls','renderer','ornaments'].map(read)]){
    assert.doesNotMatch(text,/data-pin|[.#]pin[A-Z]|\bpin\b|\bpins\b|pinMotion|gripObserver|drawPin|choosePin|placePin|flipPin|贴饰|配饰|[Aa]ccessor(?:y|ies)/);
  }
});

// Exercise the workshop's actual click handlers. Skip drawing the canvas
// swatches in the VM, which has no DOM.
function controls(){
  const els=new Map();
  const $=key=>{
    if(!els.has(key))els.set(key,{style:{},dataset:{},toggleAttribute(k,v){this[k]=v;},setAttribute(k,v){this[k]=v;}});
    return els.get(key);
  };
  const list=(kind,rows)=>rows.map(([id])=>Object.assign($(kind+'/'+id),{dataset:{[kind]:id}}));
  const buttons={'[data-border]':list('border',d.frames),'[data-fx]':list('fx',d.effects)};
  const draft={source,border:'plain',fx:'none',frameMotion:false,x:187,y:-67,zoom:153};
  const context=vm.createContext({art,$,all:()=>[],
    frame:$('#frame'),draft,canEdit:()=>true,drag:null,border:'plain',effect:'none',count:0});
  const ui=vm.runInContext(read('controls')+'\n({syncTools})',context);
  const editor=read('editor');
  context.all=q=>buttons[q]||[];
  vm.runInContext(editor.slice(editor.indexOf("for(const x of all('[data-border]'))x.onclick"),editor.indexOf("$('#zoom').oninput")),context);
  context.redraw=()=>{
    context.count++;
    draft.border=context.border;draft.fx=context.effect;
    ui.syncTools();
  };
  ui.syncTools();
  return {$,draft,context,frame:id=>$('border/'+id).onclick(),fx:id=>$('fx/'+id).onclick()};
}

test('frame and effect selections, including each none button, commute and restore the same crop',()=>{
  for(const reverse of [true,false]){
    const {draft,frame,fx}=controls();
    const before=art.geometry(draft);
    for(const border of frames)for(const effect of effects){
      if(reverse){fx(effect);frame(border);}else{frame(border);fx(effect);}
      assert.deepEqual([draft.border,draft.fx,draft.frameMotion],[border,effect,false]);
      const g=art.geometry(draft);
      assert.equal(draft.zoom,153);
      assert(Math.abs(g.x/g.width-before.x/before.width)<1e-12);
      assert(Math.abs(g.y/g.height-before.y/before.height)<1e-12);
      if(reverse){
        frame('plain');assert.equal(draft.fx,effect);assert.equal(art.isPng(draft),false);fx('none');
      }else{
        fx('none');assert.equal(draft.border,border);assert.equal(art.isPng(draft),true);frame('plain');
      }
      assert.equal(art.isPng(draft),true);
    }
  }
});

test('frame animation is opt-in and resets only when clearing the frame',()=>{
  const {$,draft,frame,fx}=controls();
  const motion=$('#frameMotion');
  motion.onclick();assert.equal(motion.disabled,true);
  frame('sea');assert.equal(motion['aria-checked'],'false');
  motion.onclick();assert.equal(art.isPng(draft),false);
  fx('fortune');frame('fleece');fx('none');
  assert.equal(motion['aria-checked'],'true');
  assert.equal(art.isPng(draft),false);
  fx('meadow');frame('plain');
  assert.equal(motion.disabled,true);assert.equal(draft.fx,'meadow');
  frame('festival');assert.equal(draft.frameMotion,false);
  fx('none');assert.equal(art.isPng(draft),true);
});

test('compact tool indicators track each selection and clear independently',()=>{
  const {$,frame,fx}=controls();
  const active=()=>['borders','motion'].map(key=>$('[data-tool='+key+']')['data-active']);
  assert.deepEqual(active(),[false,false]);
  fx('fortune');assert.deepEqual(active(),[false,true]);
  frame('fleece');assert.deepEqual(active(),[true,true]);
  fx('none');assert.deepEqual(active(),[true,false]);
  frame('plain');assert.deepEqual(active(),[false,false]);
});

test('locked and redundant choices do not invalidate a prepared export',()=>{
  const {context,frame,fx,draft}=controls();
  context.canEdit=()=>false;frame('sea');fx('fortune');
  context.canEdit=()=>true;frame('plain');fx('none');
  assert.equal(context.count,0);
  frame('sea');frame('sea');fx('shoal');fx('shoal');
  assert.equal(context.count,2);
  assert.deepEqual([draft.border,draft.fx],['sea','shoal']);
});
