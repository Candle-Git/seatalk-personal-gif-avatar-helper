import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const script=name=>fs.readFileSync(new URL('../tools/studio/'+name+'.js',import.meta.url),'utf8');
const session=script('session').split('function openAvatarStudio(')[0];
const native=script('native');
const id=(n,tag='b0705')=>'a'.repeat(33)+tag+String(n).padStart(26,'0');
const url=key=>'https://f.haiserve.com/download/'+key;
const {validatedStudioUrl}=vm.runInNewContext(native+'\n({validatedStudioUrl})',{URL});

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

function target({icons=null,favoriteId='',stickerId=''}={}){
  const calls=[],profile={name:'Example',avatar:id(4,'b0305')};
  let account=5,valid=true;
  const services={store:{subscribe:()=>()=>{}},fileUrl:url};
  const env={
    AbortController,AbortSignal,Uint8Array,URL,setTimeout,clearTimeout,performance,
    host:{isConnected:true},workspaceAccountState:'ready',favoritesSyncServices:services,
    bindStudioStill:()=>null,ensureWorkspaceReady:async()=>{},
    nativeWorkspaceAccountId:()=>account,assertWorkspaceAccount:()=>account,
    bindStudioClient:async()=>({check:()=>true}),fetchStudioProfile:async()=>({...profile}),
    studioMatchesName:(a,b)=>a===b,studioSameProfile:(a,b)=>a.avatar===b.avatar&&a.name===b.name,
    studioHas:()=>true,studioSupported:key=>key===id(1),studioList:()=>({ids:[id(1)]}),
    nativeFavoriteInput:()=>null,nativeFavoritesPlan:()=>false,
    requireStudioContext:ctx=>{if(ctx.signal.aborted||!ctx.active())throw Error('CONTEXT');},
    studioReadOriginal:async(s,key,ctx,current=false)=>{
      validatedStudioUrl(s.fileUrl,key,current);
      calls.push({key,current});return Uint8Array.of(1,2);
    }
  };
  const make=vm.runInNewContext(session+'\nmakeStudioSession',env);
  const group=icons?{current:()=>valid,listen(){},close(){},profile:{name:'Group',avatar:JSON.stringify(icons)}}:null;
  const view=make({group,favoriteId,stickerId,cardName:group?'':'Example',isCurrent:()=>true,onInvalid:()=>{valid=false;}});
  return {calls,profile,view,changeAccount(){account++;},revoke(){valid=false;},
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
