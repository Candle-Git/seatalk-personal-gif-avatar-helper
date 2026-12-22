import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../tools/studio/'+name,import.meta.url),'utf8');
const cleanup=read('cleanup.js');
const key=(n,type='b0705')=>String(n).repeat(33)+type+'0'.repeat(26);
const old=key(1,'b0702'),added=key(2),other=key(3),avatar=key(4,'b0305');
const media=()=>Uint8Array.from([71,73,70,56,57,97,1,0,1,0,0,0,0,8,9,59]);
const rows=(...ids)=>ids.map(id=>({id}));
const next=()=>new Promise(ok=>setImmediate(ok));

// No browser, network, user data or real writes. The native view can lag
// behind the store, and the file input can remount inside its original tab.
function fixture(){
  const own=new AbortController(),listeners=new Set();
  const panel={isConnected:true,closest:()=>panel,querySelector:()=>null};
  const makeInput=()=>({isConnected:true,closest:()=>panel});
  const f={
    input:makeInput(),panel,makeInput,own,listeners,account:7,workspace:7,active:true,
    store:rows(old,added),view:rows(added,old),reads:[],checks:0,writes:[],polls:0,
    files:new Map([[added,media()],[avatar,media()]]),
    notify(){for(const fn of listeners)fn();},
    verify(){return true;},
    read(id){return f.files.get(id);},
    remove(ids){f.store=f.store.filter(r=>!ids.includes(r.id));f.view=f.view.filter(r=>!ids.includes(r.id));f.notify();}
  };
  f.actions={actionRemoveCustomStickers(ids){
    if(this!==f.actions)throw Error('unbound');
    f.writes.push(Array.from(ids));
    return f.remove(ids);
  }};
  const store={
    getState:()=>({messages:{customStickers:f.store}}),
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);}
  };
  f.params={
    services:{store},snapshot:{complete:true,ids:[old]},id:added,avatarId:avatar,bytes:media(),
    issued:true,verifiedBefore:true,input:f.input,panel,ctx:{account:7,active:()=>f.active,signal:own.signal},
    verifyTarget:scope=>{f.checks++;return f.verify(scope);}
  };
  const validMetadataId=id=>typeof id==='string' && /^[a-z0-9]{64}$/i.test(id) &&
    ['b0701','b0702','b0705'].includes(id.slice(33,38));
  const env={
    Uint8Array,AbortSignal,AbortController,performance,
    setTimeout(cb,ms){
      if(ms>1000){f.expire=cb;return setTimeout(cb,2000);}
      f.polls++;f.onPoll?.();queueMicrotask(cb);
    },clearTimeout,validMetadataId,
    studioSupported:id=>validMetadataId(id) && ['b0701','b0705'].includes(id.slice(33,38)),
    nativeWorkspaceAccountId:()=>f.account,assertWorkspaceAccount:()=>f.workspace,
    requireStudioContext:scope=>{if(!scope.active() || scope.signal.aborted)throw Error('inactive');},
    studioList:()=>f.quick || {complete:true,ids:f.store.map(row=>row.id||row.url)},
    nativeFavoriteInput:()=>f.input,
    readSource(node){
      if(node!==(f.node||f.input))throw Error('no tab');
      return {actions:f.actions,list:f.view};
    },
    sameStudioBytes:(a,b)=>a.length===b.length && a.every((v,i)=>b[i]===v),
    studioReadOriginal:async(_,id,scope)=>{f.reads.push(id);return f.read(id,scope);}
  };
  const {cleanupStudioSticker,studioCleanupBaseline}=vm.runInNewContext(
    cleanup+'\n({cleanupStudioSticker,studioCleanupBaseline})',env);
  f.env=env;
  f.before=()=>studioCleanupBaseline(f.params.services,f.params.snapshot,f.input,panel);
  f.start=()=>cleanupStudioSticker(f.params);
  return f;
}

test('one verified removal, two profile checks and an independent avatar read after disappearance',async()=>{
  const f=fixture();
  assert.equal(await f.start(),'removed');
  assert.deepEqual(f.writes,[[added]]);
  assert.deepEqual(f.reads,[added,avatar,avatar]);assert.equal(f.checks,2);
  assert.deepEqual(f.store,rows(old));assert.deepEqual(f.view,rows(old));
  assert.equal(f.listeners.size,0);assert.equal(f.own.signal.aborted,false);
  assert.equal(await f.start(),'skipped');assert.equal(f.writes.length,1);
});

test('b0701 and an initially empty tab allow a verified return to zero favorites',async()=>{
  const f=fixture(),id=key(2,'b0701'),avatarId=key(9,'b0301');
  Object.assign(f.params,{id,avatarId,snapshot:{complete:true,ids:[]}});
  f.store=rows(id);f.view=[{url:id}];f.files=new Map([[id,media()],[avatarId,media()]]);
  f.remove=()=>{f.store=[];f.view=[];f.notify();};
  assert.equal(await f.start(),'removed');assert.deepEqual(f.writes,[[id]]);
});

test('old or ambiguous IDs, invalid registration, incomplete lists and missing actions cause zero writes',async()=>{
  for(const change of [
    f=>f.params.issued=1,f=>delete f.params.verifiedBefore,f=>f.params.verifiedBefore=1,f=>f.params.id=old,f=>f.params.avatarId=added,
    f=>f.params.avatarId=key(3,'b0301'),f=>f.params.avatarId=avatar+'_small',
    f=>f.params.snapshot.ids.push(added),f=>f.params.snapshot.ids.push(old),
    f=>f.params.snapshot.complete=false,f=>f.params.snapshot.ids=Array(1),
    f=>f.params.snapshot=null,f=>f.params.bytes=new Uint8Array(0),
    f=>f.params.verifyTarget=null,f=>f.params.input=null,f=>f.panel.isConnected=false,
    f=>f.input=null,f=>f.actions=null,f=>f.view=null,f=>f.store={},
    f=>{f.input.isConnected=false;f.input.closest=()=>({});f.input=f.makeInput();},
    f=>f.view.push({id:added}),f=>f.store.push({id:added}),f=>f.view[0].url=old,
    f=>{f.store=rows(old,added,other);f.view=rows(other,old,added);},
    f=>{f.store=rows(added);f.view=rows(added);},
    f=>f.view=rows(old),f=>f.store=rows(old),f=>f.quick={complete:false,ids:[added,old]},
    f=>f.account=8,f=>f.workspace=8,f=>f.active=false,f=>f.own.abort()
  ]){
    const f=fixture();change(f);
    assert.equal(await f.start(),'skipped',String(change));
    assert.deepEqual(f.writes,[]);assert.equal(f.listeners.size,0);
  }
});

test('already absent needs native and store agreement and a surviving independent avatar',async()=>{
  const f=fixture();f.store=rows(old);f.view=rows(old);
  assert.equal(await f.start(),'absent');assert.deepEqual(f.reads,[avatar]);assert.deepEqual(f.writes,[]);
  const missing=fixture();missing.view=rows(old);missing.store=rows(old);missing.files.delete(avatar);
  assert.equal(await missing.start(),'skipped');assert.deepEqual(missing.writes,[]);
});

test('input may remount, but only inside the original live picker with the original input detached',async()=>{
  const f=fixture();f.input.isConnected=false;f.input=f.makeInput();
  f.node={closest:()=>f.panel,querySelector:()=>null};f.panel.querySelector=()=>f.node;
  assert.equal(await f.start(),'removed');assert.deepEqual(f.writes,[[added]]);
  for(const detach of [true,false]){
    const bad=fixture();bad.input.isConnected=!detach;bad.input=bad.makeInput();
    if(detach)bad.input.closest=()=>({isConnected:true});
    assert.equal(await bad.start(),'skipped');assert.deepEqual(bad.writes,[]);
  }
});

test('loss of identity, byte mismatch or intervening changes invalidate even a verified profile',async()=>{
  for(const change of [
    f=>f.files.get(avatar)[5]^=1,f=>f.files.get(added)[12]^=1,f=>f.files.delete(added),
    f=>f.verify=()=>1,f=>f.verify=()=>{throw Error('profile unavailable');},
    f=>f.verify=()=>{f.active=false;return true;},
    f=>f.verify=()=>{f.account++;return true;},
    f=>f.verify=()=>{f.workspace++;return true;},
    f=>f.verify=()=>{f.panel.isConnected=false;return true;},
    f=>f.verify=()=>{f.view.push({id:other});return true;},
    f=>f.verify=()=>{f.actions=undefined;return true;},
    f=>f.verify=()=>{f.store.pop();f.notify();f.store.push({id:added});f.notify();return true;},
    f=>f.verify=()=>{f.account++;f.notify();f.account--;f.notify();return true;}
  ]){
    const f=fixture();change(f);
    assert.equal(await f.start(),'skipped',String(change));assert.deepEqual(f.writes,[]);
    assert.equal(f.listeners.size,0);
  }
});

test('one store commit can precede the native view without a second dispatch',async()=>{
  const f=fixture();
  f.remove=()=>{f.store=rows(old);f.notify();};
  f.onPoll=()=>{if(f.polls===3)f.view=rows(old);};
  assert.equal(await f.start(),'removed');assert.equal(f.polls,3);assert.deepEqual(f.writes,[[added]]);
});

test('rejected, stale or unobserved writes and failed postchecks never trigger retries',async()=>{
  for(const change of [
    f=>f.remove=()=>false,f=>f.remove=()=>({errorCode:41}),f=>f.remove=()=>{throw Error('rejected');},
    f=>f.remove=()=>{f.view=rows(old);f.store=rows(old);return {ErrorCode:41};},
    f=>f.remove=()=>{},f=>f.remove=()=>{f.store=rows(old);},
    f=>f.remove=()=>{f.account++;f.notify();},
    f=>f.remove=()=>{f.view=rows(old);f.store=rows(old);f.files.delete(avatar);},
    f=>f.remove=()=>{f.view=rows(old);f.store=rows(old);f.files.get(avatar)[10]^=1;},
    f=>f.verify=()=>f.checks===1,
    f=>f.verify=()=>{if(f.checks===2){f.view=rows(old,added);f.store=rows(old,added);}return true;}
  ]){
    const f=fixture();change(f);
    assert.equal(await f.start(),'unconfirmed',String(change));
    assert.equal(await f.start(),'skipped');assert.deepEqual(f.writes,[[added]]);
    assert.equal(f.listeners.size,0);
  }
});

test('cancel, deadline and duplicate invocation cannot cause a late write or repeat an uncertain one',async()=>{
  for(const step of ['read','verify','remove'])for(const timeout of [true,false]){
    const f=fixture();let release;
    f[step]=()=>new Promise(resolve=>{release=resolve;});
    const pending=f.start();await next();
    assert.equal(typeof release,'function');assert.equal(await f.start(),'skipped');
    if(timeout)f.expire();else f.own.abort();
    assert.equal(await pending,step==='remove'?'unconfirmed':'skipped');
    release(step==='read'?media():true);await next();
    assert.deepEqual(f.writes,step==='remove'?[[added]]:[]);assert.equal(f.listeners.size,0);
  }
});

test('pre-upload store and tab must both match the exact snapshot, including an empty list',()=>{
  const f=fixture();
  f.store=rows(old,added);f.view=rows(old,added);f.params.snapshot.ids=[old,added];
  assert.equal(f.before(),true);
  f.view=[{url:added},{id:old}];
  assert.equal(f.before(),true,'reordering and equivalent ID fields are fine');
  for(const invalid of [rows(old,other),rows(added,added),rows(old),rows(old,added,other),
    [{id:old,url:other},{id:added}],Array(2),null,undefined]){
    f.view=invalid;
    assert.equal(f.before(),false,'invalid tab');
    f.view=rows(old,added);f.store=invalid;
    assert.equal(f.before(),false,'invalid store');
    f.store=rows(old,added);
  }
  f.params.snapshot.ids=[];f.store=[];f.view=[];
  assert.equal(f.before(),true);
  f.view=rows(old);assert.equal(f.before(),false);
  f.view=[];f.store=rows(old);assert.equal(f.before(),false);
  f.store=[];f.node={};assert.equal(f.before(),false,'missing native tab');
});

// Exercise the actual session and receipt together. The native picker can
// deduplicate an existing upload while the store catches up with its tab.
const sessionSource=read('session.js').split('function openAvatarStudio(')[0];
const receiptSource=read('receipt.js').replace('export function createAvatarReceipt','function createAvatarReceipt');
async function upload({staleAt=0,concurrent=false,group=false}={}){
  const f=fixture();
  f.store=rows(old);
  const profile={name:'Example',avatar:'initial'};
  const stages=[];
  let uploads=0,personalUpdates=0,groupUpdates=0,tabReads=0;
  const env={
    ...f.env,host:{isConnected:true},workspaceAccountState:'ready',favoritesSyncServices:f.params.services,
    ensureWorkspaceReady:async()=>{},bindStudioStill:()=>null,bindStudioClient:async()=>({check:()=>true}),
    fetchStudioProfile:async()=>({...profile}),studioMatchesName:(a,b)=>a===b,
    studioSameProfile:(a,b)=>a.name===b.name && a.avatar===b.avatar,
    detectAnimationFromBytes:()=>({verified:true,animated:true,format:'gif',frameCount:2}),
    readSource(node,required){
      if(!uploads){
        tabReads++;
        f.view=staleAt===tabReads?rows(old,added):rows(old);
      }
      return f.env.readSource(node,required);
    },
    addNativeFavorite(data,ctx,input,issued){
      uploads++;issued();
      f.view=rows(old,added);f.store=rows(old,added);
      return true;
    },
    waitStudioDelta:async()=>({complete:true,ids:concurrent?[old,added,other]:[old,added]}),
    applyStudioPersonal:async({onVerified})=>{
      personalUpdates++;profile.avatar=avatar;onVerified(avatar);return true;
    }
  };
  f.files.set(other,new Uint8Array([1]));
  const make=vm.runInNewContext([cleanup,receiptSource,sessionSource,'makeStudioSession'].join('\n'),env);
  const target=group?{profile,current:()=>true,listen(){},close(){},apply:async()=>{groupUpdates++;return true;}}:null;
  const session=make({cardName:profile.name,group:target,isCurrent:()=>true,onInvalid:()=>assert.fail('unexpected switch')});
  try{
    await session.prepare();
    const result=await session.submit(media(),stage=>stages.push(stage));
    assert.equal(result.status,'applied');
    assert.deepEqual([uploads,personalUpdates,groupUpdates],group?[1,0,1]:[1,1,0]);
    return {f,stages,result,tabReads};
  }finally{
    session.close();
    assert.equal(f.listeners.size,0);
  }
}

test('lagging store cannot claim a preexisting sticker when the later lists agree',async()=>{
  for(const opts of [{staleAt:1},{staleAt:2},{concurrent:true}]){
    const {f,stages,result}=await upload(opts);
    assert.equal(result.cleanup,'skipped');
    assert.equal(stages.includes('cleanup'),false);
    assert.deepEqual(f.writes,[]);
    assert.deepEqual(f.store,rows(old,added));
  }
});

test('one verified personal addition is removed, group stickers never enter cleanup',async()=>{
  const personal=await upload();
  assert.equal(personal.result.cleanup,'removed');
  assert.equal(personal.tabReads,2);
  assert.deepEqual(personal.f.writes,[[added]]);
  assert.deepEqual(personal.f.store,rows(old));
  const group=await upload({group:true});
  assert.equal(group.result.cleanup,'linked');
  assert.equal(group.tabReads,0);
  assert.deepEqual(group.f.writes,[]);
  assert.deepEqual(group.f.store,rows(old,added));
});
