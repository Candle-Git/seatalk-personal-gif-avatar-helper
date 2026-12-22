import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const script=name=>fs.readFileSync(new URL('../tools/studio/'+name+'.js',import.meta.url),'utf8');
const session=script('session').split('function openAvatarStudio(')[0];
const native=script('native');
const groupSource=script('group');
const id=(n,tag='b0705')=>'a'.repeat(33)+tag+String(n).padStart(26,'0');
const url=key=>'https://f.haiserve.com/download/'+key;
const {validatedStudioUrl,studioSameProfile}=vm.runInNewContext(native+'\n({validatedStudioUrl,studioSameProfile})',{URL});

test('original avatar requests accept the exact resource only and never expand registration scope',()=>{
  for(const key of [id(1,'b0301'),id(1,'b0305'),id(1)]){
    assert.equal(validatedStudioUrl(url,key).href,url(key));
    for(const bad of [p=>url(p)+'_96',()=>url(id(5)),p=>url(p)+'#x',
      p=>url(p).replace('https:', 'http:'),p=>url(p).replace('f.', 'other.'),
      p=>url(p).replace('//','//user@')]){
      assert.throws(()=>validatedStudioUrl(bad,key,true),/MEDIA/);
    }
  }
  for(const key of [id(3,'b0302'),id(3,'b0702')]){
    assert.throws(()=>validatedStudioUrl(url,key),/MEDIA/);
    assert.equal(validatedStudioUrl(url,key,true).href,url(key));
  }
  for(const key of ['',null,undefined,id(1,'b0909'),id(4)+'x',url(id(1))]){
    assert.throws(()=>validatedStudioUrl(url,key,true),/MEDIA/);
  }
});

// Supply only the visible control and its synthetic render props. Resolve the
// actual group identity, displayed original and session binding in production code.
const box={left:10,top:20,right:50,bottom:60,width:40,height:40};
const picture=(src,props={})=>({src,currentSrc:src,complete:true,naturalWidth:448,naturalHeight:448,
  checkVisibility:()=>true,getBoundingClientRect:()=>box,...props});
function groupFixture(icons,images){
  const info={type:'group',id:7,name:'Group',icons};
  const actions={actionChangeGroupInfo(){assert.fail('Reading cannot update the group');}};
  const overlay={__reactFiber$test:{memoizedProps:{info,actions}}};
  const avatarElement={childElementCount:images.length,getBoundingClientRect:()=>box,
    querySelectorAll:selector=>selector==='img'?images:[]};
  for(const image of images)image.parentElement=avatarElement;
  const controls={drawer:{},overlay,avatarElement,nameNode:{textContent:info.name}};
  const env=vm.createContext({URL,studioSameProfile,MutationObserver:class{
    observe(){} disconnect(){}
  }});
  vm.runInContext(groupSource,env);
  env.studioGroupControls=()=>controls;
  const group=env.bindStudioGroup();
  assert.ok(group);
  return {group,info,controls,actions};
}

function target({icons=null,images=[],favoriteId='',stickerId=''}={}){
  const calls=[],profile={name:'Example',avatar:id(4,'b0305')};
  let account=5;
  const services={store:{subscribe:()=>()=>{}},fileUrl:url};
  const env={
    AbortController,AbortSignal,Uint8Array,URL,setTimeout,clearTimeout,performance,
    host:{isConnected:true},workspaceAccountState:'ready',favoritesSyncServices:services,
    bindStudioStill:()=>null,ensureWorkspaceReady:async()=>{},
    nativeWorkspaceAccountId:()=>account,assertWorkspaceAccount:()=>account,
    bindStudioClient:async()=>({check:()=>true}),fetchStudioProfile:async()=>({...profile}),
    studioMatchesName:(a,b)=>a===b,studioSameProfile,
    studioHas:()=>true,studioSupported:key=>key===id(1),studioList:()=>({ids:[id(1)]}),
    nativeFavoriteInput:()=>null,nativeFavoritesPlan:()=>false,
    requireStudioContext:ctx=>{if(ctx.signal.aborted||!ctx.active())throw Error('CONTEXT');},
    studioReadOriginal:async(s,key,ctx,current=false)=>{
      validatedStudioUrl(s.fileUrl,key,current);
      calls.push({key,current});return Uint8Array.of(1,2);
    }
  };
  const make=vm.runInNewContext(session+'\nmakeStudioSession',env);
  const panel=icons?groupFixture(icons,images):null;
  const view=make({group:panel?.group,favoriteId,stickerId,cardName:panel?'':'Example',isCurrent:()=>true,onInvalid(){}});
  return {calls,profile,view,panel,changeAccount(){account++;},revoke(){delete panel.actions.actionChangeGroupInfo;},
    read:(source='current',signal=new AbortController().signal)=>view.readArtwork(source,signal)};
}

test('current avatar is read only on request, with no dependency on the sticker remaining in favorites',async t=>{
  const f=target();t.after(()=>f.view.close());
  await f.view.prepare();assert.equal(f.calls.length,0);
  await f.read();assert.deepEqual(f.calls,[{key:f.profile.avatar,current:true}]);
  f.profile.avatar=id(6,'b0305');
  await assert.rejects(f.read(),/PROFILE_CHANGED/);assert.equal(f.calls.length,1);
});

test('group source is one verified icon, never a member of a mosaic',async t=>{
  for(const icons of [[],[id(1),id(2)],['unavailable'],[id(5)]]){
    const f=target({icons});t.after(()=>f.view.close());
    await f.view.prepare();assert.equal(f.calls.length,0);
    if(icons.length===1&&icons[0]===id(5)){
      await f.read();assert.deepEqual(f.calls,[{key:id(5),current:true}]);
      f.revoke();await assert.rejects(f.read(),/CONTEXT/);
    }else{
      await assert.rejects(f.read(),/NO_ORIGINAL|MEDIA/);assert.equal(f.calls.length,0);
    }
  }
});

const animated=id(6),other=id(9,'b0301');
const shown=url(animated)+'_80?variant=preview';

test('a full group image selects exactly the displayed resource, independent of icon order',async t=>{
  for(const icons of [[animated],[animated,other],[other,animated]]){
    const f=target({icons,images:[picture(shown)]});t.after(()=>f.view.close());
    await f.view.prepare();
    assert.equal(f.calls.length,0);
    assert.equal(f.panel.group.original(),animated);
    await f.read();
    assert.deepEqual(f.calls,[{key:animated,current:true}]);
  }
});

test('a provisional thumbnail can finish loading and be retried without a speculative read',async t=>{
  const img=picture(shown,{complete:false,naturalWidth:0,naturalHeight:0});
  const f=target({icons:[animated,other],images:[img]});t.after(()=>f.view.close());
  await f.view.prepare();
  await assert.rejects(f.read(),/NO_ORIGINAL/);
  assert.equal(f.calls.length,0);
  Object.assign(img,{complete:true,naturalWidth:448,naturalHeight:448});
  await f.read();
  assert.deepEqual(f.calls,[{key:animated,current:true}]);
});

test('mosaics, partially filled images and unmatched or unsafe URLs never request an original',async t=>{
  for(const images of [
    [picture(shown),picture(url(other))],
    [picture(shown,{getBoundingClientRect:()=>({...box,right:30,width:20})})],
    [picture(shown,{checkVisibility:()=>false})],
    [picture(shown,{currentSrc:url(other)})],
    [picture(url(id(12)))],
    [picture(shown.replace('f.haiserve.com','images.invalid'))],
    [picture(shown.replace('https:', 'http:'))],
    [picture(shown.replace('//','//user@'))],
    [picture(shown+'#fragment')],
    [picture(url(animated)+'_80x')],
    [picture(url(animated)+'_0')],
    [picture(url(animated)+'/another')]
  ]){
    const f=target({icons:[animated,other],images});t.after(()=>f.view.close());
    await f.view.prepare();
    await assert.rejects(f.read(),/GROUP_MOSAIC|NO_ORIGINAL/);
    assert.equal(f.calls.length,0);
  }
});

test('the original stays bound to this group, drawer, permission and displayed image',async t=>{
  for(const change of [
    ({panel})=>panel.info.id++,
    ({panel})=>{panel.controls.drawer={};},
    ({panel})=>{panel.info.icons=[animated];},
    f=>f.revoke(),
    f=>f.changeAccount(),
    (_,image)=>{image.currentSrc=image.src=url(other)+'_80';}
  ]){
    const image=picture(shown);
    const f=target({icons:[animated,other],images:[image]});t.after(()=>f.view.close());
    await f.view.prepare();await f.read();
    change(f,image);
    await assert.rejects(f.read(),/CONTEXT|GROUP/);
    assert.deepEqual(f.calls,[{key:animated,current:true}]);
  }
});

test('a selected sticker is the only source and a changed account or aborted render cannot read it',async t=>{
  const f=target({stickerId:id(1)});t.after(()=>f.view.close());
  await f.view.prepare();
  await assert.rejects(f.read('sticker',AbortSignal.abort()),/CONTEXT/);
  await f.read('sticker');f.changeAccount();
  await assert.rejects(f.read('sticker'),/CONTEXT/);
  assert.deepEqual(f.calls,[{key:id(1),current:false}]);
});

test('only edited favorites require a new upload and undo restores the direct path',async t=>{
  const f=target({favoriteId:id(1)});t.after(()=>f.view.close());
  await f.view.prepare();
  assert.equal(f.view.availability('image/gif',false),'ready');
  assert.equal(f.view.availability('image/gif',true),'picker');
  assert.equal(f.view.availability('image/gif',false),'ready');
  assert.deepEqual(f.calls,[{key:id(1),current:false}]);
});
