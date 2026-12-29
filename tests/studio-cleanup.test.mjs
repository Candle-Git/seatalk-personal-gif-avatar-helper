import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../tools/studio/'+name,import.meta.url),'utf8');
const native=read('native.js');
const inventory=native.slice(native.indexOf('function studioInventoryEntry('),native.indexOf('function studioList('));
const cleanup=inventory+'\n'+read('cleanup.js');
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
    Uint8Array,AbortSignal,AbortController,performance,URL,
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
    f=>f.params.snapshot.readOnly=new Set([added]),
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
  assert.equal(await f.start(),'removed');assert.equal(f.polls,3+14);assert.deepEqual(f.writes,[[added]]);
});

const preview=id=>({url:'https://f.haiserve.com/download/'+id+'_96?variant=small'});
function mixedFavorites(){
  const f=fixture(),legacy=key(6,'b0703'),short='987a'.repeat(8);
  const readOnly=new Set([legacy,short,other]);
  f.params.snapshot={complete:true,ids:[old,legacy,short,other],readOnly};
  f.store=[...rows(old,legacy,short),preview(other)];
  f.view=f.store.slice().reverse();
  f.env.studioList=()=>({complete:true,ids:f.store.map(row=>row.id||other),readOnly});
  return f;
}

test('legacy IDs and preview URLs count as existing inventory without authorizing their removal',async()=>{
  const f=mixedFavorites();
  assert.equal(f.before(),true);
  const store=f.store.slice(),view=f.view.slice();
  f.store.push({id:added});f.view.unshift({id:added});
  assert.equal(await f.start(),'removed');
  assert.deepEqual(f.writes,[[added]]);assert.deepEqual(f.reads,[added,avatar,avatar]);
  assert.deepEqual(f.store,store);assert.deepEqual(f.view,view);assert.equal(f.listeners.size,0);
});

test('legacy inventory must match in both views and cannot hide a missing or ambiguous row',async()=>{
  for(const change of [
    f=>f.view.pop(),f=>f.store.shift(),f=>f.view.shift(),f=>f.store.pop(),
    f=>f.store[3]={url:'https://example.org/download/'+other},
    f=>f.view[0]={id:old,...preview(other)},f=>delete f.store[2],
    f=>f.view[1]={id:key(5,'b0703')},f=>f.params.snapshot.readOnly.clear()
  ]){
    const f=mixedFavorites();change(f);
    assert.equal(f.before(),false,String(change));
    f.store.push({id:added});f.view.push({id:added});
    assert.equal(await f.start(),'skipped',String(change));assert.deepEqual(f.writes,[]);
    assert.equal(f.listeners.size,0);
  }
});

test('an inferred or contradictory target in any source prevents a write even after byte checks',async()=>{
  for(const change of [
    f=>f.view[0]=preview(added),f=>f.store[1]=preview(added),
    f=>f.store[1]={id:added,...preview(other)},
    f=>f.quick={complete:true,ids:[old,added],readOnly:new Set([added])}
  ])for(const late of [false,true]){
    const f=fixture();
    if(late)f.verify=()=>{change(f);return true;};else change(f);
    assert.equal(await f.start(),'skipped',String(change));assert.deepEqual(f.writes,[]);
    assert.equal(f.listeners.size,0);
  }
});

test('a rollback before the next paint or during the final observation is reported without retry',async()=>{
  for(const tick of [0,5,13,15]){
    const f=fixture();
    const restore=()=>{f.store=rows(old,added);f.view=rows(old,added);f.notify();};
    if(tick)f.onPoll=()=>{if(f.polls===tick)restore();};
    else {
      const remove=f.remove;
      f.remove=ids=>{remove(ids);restore();remove(ids);};
    }
    assert.equal(await f.start(),'returned');assert.equal(await f.start(),'skipped');
    assert.deepEqual(f.writes,[[added]]);assert.equal(f.listeners.size,0);
  }
});

test('an already absent sticker must stay absent, without a removal attempt',async()=>{
  const f=fixture();f.store=rows(old);f.view=rows(old);
  f.onPoll=()=>{if(f.polls===12){f.store.push({id:added});f.notify();}};
  assert.equal(await f.start(),'returned');assert.deepEqual(f.writes,[]);assert.equal(f.listeners.size,0);
});

test('a silent return during the final avatar check invalidates the earlier absence',async()=>{
  const f=fixture();
  f.verify=()=>{if(f.checks===2){f.view=rows(old,added);f.store=rows(old,added);}return true;};
  assert.equal(await f.start(),'returned');assert.deepEqual(f.writes,[[added]]);
  assert.equal(f.listeners.size,0);
});

test('losing one view or the account while settling never reports removal',async()=>{
  for(const change of [
    f=>f.panel.isConnected=false,f=>f.store=[],f=>f.workspace++,f=>f.own.abort(),
    f=>f.view.push({id:added}),f=>f.store.push({id:other}),f=>f.expire()
  ]){
    const f=fixture();f.onPoll=()=>{if(f.polls===9)change(f);};
    assert.equal(await f.start(),'unconfirmed',String(change));assert.deepEqual(f.writes,[[added]]);
    assert.equal(f.listeners.size,0);
  }
});

test('rejected, stale or unobserved writes and failed postchecks never trigger retries',async()=>{
  for(const change of [
    f=>f.remove=()=>false,f=>f.remove=()=>({errorCode:41}),f=>f.remove=()=>{throw Error('rejected');},
    f=>f.remove=()=>{f.view=rows(old);f.store=rows(old);return {ErrorCode:41};},
    f=>f.remove=()=>{},f=>f.remove=()=>{f.store=rows(old);},
    f=>f.remove=()=>{f.account++;f.notify();},
    f=>f.remove=()=>{f.view=rows(old);f.store=rows(old);f.files.delete(avatar);},
    f=>f.remove=()=>{f.view=rows(old);f.store=rows(old);f.files.get(avatar)[10]^=1;},
    f=>f.verify=()=>f.checks===1
  ]){
    const f=fixture();change(f);
    assert.equal(await f.start(),'unconfirmed',String(change));
    assert.equal(await f.start(),'skipped');assert.deepEqual(f.writes,[[added]]);
    assert.equal(f.listeners.size,0);
  }
});

function watchFixture(){
  const f=fixture(),services=f.params.services;
  f.store=rows(old);f.notices=[];f.elapsed=0;
  const env={...f.env,window:new EventTarget(),host:{isConnected:true},studioView:null,
    workspaceAccountState:'ready',favoritesSyncServices:services,ui:zh=>zh,
    notifyAction:(msg,tone)=>f.notices.push({msg,tone}),
    performance:{now:()=>f.elapsed},
    setTimeout:(fn,ms)=>{f.stop=fn;f.duration=ms;return fn;},
    clearTimeout:fn=>{if(f.stop===fn)f.stop=null;}};
  const watch=vm.runInNewContext(cleanup+'\nwatchStudioRemoval',env);
  f.watch=id=>watch(services,7,id);
  f.watchEnv=env;
  f.watch(added);
  return f;
}

test('late sync only changes the visible result or issues one notice, with no further writes',()=>{
  for(const inDialog of [true,false]){
    const f=watchFixture();
    let reports=0;
    if(inDialog)f.watchEnv.studioView={ui:{reportReturn:()=>{reports++;return true;}}};
    assert.equal(f.duration,30000);
    f.elapsed=12000;f.store.push({id:other});f.notify();
    assert.equal(f.listeners.size,1);assert.equal(f.notices.length,0);
    f.store.push(inDialog?{id:added}:preview(added));f.notify();f.notify();
    assert.equal(reports,Number(inDialog));assert.equal(f.notices.length,Number(!inDialog));
    if(!inDialog){assert.match(f.notices[0].msg,/又出现/);assert(!f.notices[0].msg.includes(added));}
    assert.equal(f.listeners.size,0);assert.equal(f.stop,null);
    assert.deepEqual(f.writes,[]);assert.deepEqual(f.reads,[]);
  }
});

test('late observation is limited to one session and expires on account, page or service changes',()=>{
  for(const change of [
    f=>f.stop(),f=>f.elapsed=30000,f=>f.account++,f=>f.workspace++,
    f=>f.watchEnv.window.dispatchEvent(new Event('pagehide')),
    f=>f.watchEnv.host.isConnected=false,f=>f.watchEnv.workspaceAccountState='pending',
    f=>f.watchEnv.favoritesSyncServices={},f=>f.store=null
  ]){
    const f=watchFixture();change(f);f.notify();
    f.account=f.workspace=7;f.store=rows(old,added);f.notify();
    assert.equal(f.listeners.size,0,String(change));assert.equal(f.stop,null);
    assert.deepEqual(f.notices,[]);assert.deepEqual(f.writes,[]);assert.deepEqual(f.reads,[]);
  }
  const f=watchFixture();f.watch(other);
  assert.equal(f.listeners.size,1);f.store.push({id:added});f.notify();
  assert.deepEqual(f.notices,[]);f.stop();assert.equal(f.listeners.size,0);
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
async function upload({staleAt=0,concurrent=false,group=false,legacy=false,reject=false}={}){
  const f=fixture();
  const prior=legacy?[old,key(6,'b0703')]:[old],watched=[];
  f.store=rows(...prior);
  if(reject)f.remove=()=>({errorCode:41});
  const profile={name:'Example',avatar:'initial'};
  const stages=[];
  let uploads=0,personalUpdates=0,groupUpdates=0,tabReads=0;
  const env={
    ...f.env,host:{isConnected:true},workspaceAccountState:'ready',favoritesSyncServices:f.params.services,
    ensureWorkspaceReady:async()=>{},bindStudioStill:()=>null,bindStudioClient:async()=>({check:()=>true}),
    fetchStudioProfile:async()=>({...profile}),studioMatchesName:(a,b)=>a===b,
    studioSameProfile:(a,b)=>a.name===b.name && a.avatar===b.avatar,
    detectAnimationFromBytes:()=>({verified:true,animated:true,format:'gif',frameCount:2}),
    studioList:()=>({...f.env.studioList(),readOnly:new Set(prior.slice(1))}),
    readSource(node,required){
      if(!uploads){
        tabReads++;
        f.view=staleAt===tabReads?rows(...prior,added):rows(...prior);
      }
      return f.env.readSource(node,required);
    },
    addNativeFavorite(data,ctx,input,issued){
      uploads++;issued();
      f.view=rows(...prior,added);f.store=rows(...prior,added);
      return true;
    },
    waitStudioDelta:async()=>({complete:true,ids:concurrent?[...prior,added,other]:[...prior,added]}),
    applyStudioPersonal:async({onVerified})=>{
      personalUpdates++;profile.avatar=avatar;onVerified(avatar);return true;
    }
  };
  f.files.set(other,new Uint8Array([1]));
  const make=vm.runInNewContext([cleanup,receiptSource,sessionSource,'makeStudioSession'].join('\n'),env);
  const target=group?{profile,current:()=>true,listen(){},close(){},apply:async()=>{groupUpdates++;return true;}}:null;
  const session=make({cardName:profile.name,group:target,isCurrent:()=>true,onInvalid:()=>assert.fail('unexpected switch'),
    onRemoved:(services,account,id)=>watched.push([services===f.params.services,account,id])});
  try{
    await session.prepare();
    const result=await session.submit(media(),stage=>stages.push(stage));
    assert.equal(result.status,'applied');
    assert.deepEqual([uploads,personalUpdates,groupUpdates],group?[1,0,1]:[1,1,0]);
    assert.deepEqual(watched,result.cleanup==='removed'?[[true,7,added]]:[]);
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

test('the session passes both baseline checks with legacy items, and watches only successful cleanup',async()=>{
  for(const reject of [false,true]){
    const {f,stages,result,tabReads}=await upload({legacy:true,reject});
    assert.equal(tabReads,2);
    assert.equal(stages.at(-1),'cleanup');
    assert.equal(result.cleanup,reject?'unconfirmed':'removed');
    assert.deepEqual(f.writes,[[added]]);
    assert.deepEqual(f.store,rows(old,key(6,'b0703'),...(reject?[added]:[])));
  }
});

// Run the actual receipt, personal updater and session. The first attempt
// requests one favorite and never reaches the personal avatar write.
const updaterSource=read('../avatar-resource-updater.js');
const personalSource=native.slice(native.indexOf('async function applyStudioPersonal('));
const pendingSource=native.slice(native.indexOf('async function studioReadPending('),native.indexOf('async function waitStudioDelta('));
async function interrupted(mode='registration'){
  const f=fixture(),services=f.params.services;
  f.time=0;f.adds=0;f.registrations=0;f.updates=0;f.block=true;
  f.store=rows(old);f.view=rows(old);f.profile={name:'Demo',avatar:'before'};
  const client={check:()=>true,updater:{async updateUserInfo(uid,value){
    assert.equal(uid,7);assert.equal(value.avatar,avatar);f.updates++;
    if(f.rejectUpdate)return {errorCode:41};
    f.profile={...value};
  }}};
  const env={...f.env,host:{isConnected:true},workspaceAccountState:'ready',favoritesSyncServices:services,
    performance:{now:()=>f.time},ensureWorkspaceReady:async()=>{},bindStudioStill:()=>null,bindStudioClient:async()=>client,
    fetchStudioProfile:async()=>({...f.profile}),studioMatchesName:(a,b)=>a===b,
    studioSameProfile:(a,b)=>a.name===b.name && a.avatar===b.avatar,
    studioHas:(_,id)=>f.store.some(row=>row.id===id),studioList:()=>({...f.env.studioList(),readOnly:new Set()}),
    detectAnimationFromBytes:()=>({verified:true,animated:true,format:'gif',frameCount:2}),
    validatedStudioUrl:(_,id)=>assert.equal(id,added),
    addNativeFavorite(data,ctx,input,issued){
      f.adds++;issued();
      if(mode==='sync')return true;
      f.store=rows(old,added);f.view=rows(old,added);return true;
    },
    waitStudioDelta:async(_,before,ctx,bytes,cache,observe)=>{
      if(mode==='sync')throw Error('UNCONFIRMED');
      observe([added],true);
      if(mode==='read')throw Error('MEDIA_PENDING');
      return {complete:true,ids:[old,added]};
    },
    registerAvatarResource:async(_,id)=>{
      f.registrations++;assert.equal(id,added);
      if(mode==='registration' && f.block)return {httpStatus:200,errorCode:41};
      return {httpStatus:200,errorCode:0,fileName:avatar};
    }
  };
  f.read=id=>{
    if(mode==='copy' && id===avatar && f.block)throw Error('MEDIA');
    return f.files.get(id);
  };
  const make=vm.runInNewContext([cleanup,receiptSource,pendingSource,updaterSource,personalSource,sessionSource,'makeStudioSession'].join('\n'),env);
  f.session=make({cardName:f.profile.name,isCurrent:()=>f.active,onInvalid:()=>{f.invalid=true}});
  f.counts=()=>[f.adds,f.registrations,f.updates,f.writes.length];
  await f.session.prepare();
  f.stages=[];
  f.offer=await f.session.submit(media(),stage=>f.stages.push(stage));
  assert.equal(f.offer.status,'recover');
  assert.deepEqual(f.counts(),[1,Number(mode==='registration' || mode==='copy'),0,0]);
  return f;
}
async function confirmRecoveredFavorite(f){
  const matched=await f.offer.next();
  assert.equal(matched.status,'matched');
  assert.deepEqual(f.counts(),[1,0,0,0]);
  const result=await matched.next();
  assert.equal(result.status,'applied');
  assert.deepEqual(f.writes,[]);
  assert.equal(result.cleanup,'kept');
  assert.equal(f.stages.includes('cleanup'),false);
  assert.deepEqual(f.counts(),[1,1,1,0]);
  assert.deepEqual(f.store,rows(old,added));
  assert.deepEqual(f.view,rows(old,added));
}
test('recovery keeps an identical favorite first seen after the original sync timed out',async()=>{
  const f=await interrupted('sync');
  try{
    assert.equal(f.offer.reason,'sync');
    assert.deepEqual(f.store,rows(old));
    f.time=120000;
    f.store=rows(old,added);f.view=rows(old,added);f.notify();
    await confirmRecoveredFavorite(f);
  }finally{f.session.close();}
});
test('recovery keeps an observed favorite removed and restored under the same ID',async()=>{
  const f=await interrupted('read');
  try{
    assert.deepEqual(f.store,rows(old,added));
    f.store=rows(old);f.view=rows(old);f.notify();
    f.time=120000;
    f.store=rows(old,added);f.view=rows(old,added);f.notify();
    await confirmRecoveredFavorite(f);
  }finally{f.session.close();}
});
test('rechecking is read-only, explicit confirmation is one-shot and reuses a verified registration',async()=>{
  for(const mode of ['read','registration','copy']){
    const f=await interrupted(mode),before=f.counts();
    try{
      if(mode==='copy'){
        const pending=await f.offer.next();
        assert.equal(pending.reason,'copy');
        assert.equal(pending.status,'recover');
        assert.deepEqual(f.counts(),before);
        f.offer=pending;
      }
      f.block=false;
      const [ready,stale]=await Promise.all([f.offer.next(),f.offer.next()]);
      assert.equal(ready.status,'matched');assert.equal(stale.status,'stop');
      assert.deepEqual(f.counts(),before);
      assert.equal((await f.session.submit(media(),()=>{})).status,'stop');
      const [final,second]=await Promise.all([ready.next(),ready.next()]);
      assert.equal(final.status,'applied');assert.equal(final.cleanup,'kept');assert.equal(second.status,'stop');
      assert.deepEqual(f.counts(),[1,mode==='registration'?2:1,1,0]);
      assert.deepEqual(f.store,rows(old,added));assert.deepEqual(f.writes,[]);
      assert(!f.reads.includes(old));
    }finally{f.session.close();}
  }
});
test('recovery is bound to the account, profile, original bytes, single new ID and three-minute window',async()=>{
  for(const change of ['account','profile','bytes','id','extra','expired','closed']){
    const f=await interrupted('read');
    try{
      const ready=await f.offer.next();
      assert.equal(ready.status,'matched');
      if(change==='account'){f.account=77;f.notify();f.account=7;f.notify();assert(f.invalid);}
      if(change==='profile')f.profile.name='Changed';
      if(change==='bytes')f.files.get(added)[13]^=1;
      if(change==='id'){f.files.set(other,media());f.store=rows(old,other);}
      if(change==='extra')f.store.push({id:other});
      if(change==='expired')f.time=180001;
      if(change==='closed')f.session.close();
      const result=await ready.next();
      assert.equal(result.status,'stop',change);
      assert.equal(result.next,undefined);
      assert.deepEqual(f.counts(),[1,0,0,0],change);
      assert(!f.reads.includes(other));
    }finally{f.session.close();}
  }
});
test('an avatar write with an unconfirmed outcome cannot offer another action or remove the sticker',async()=>{
  const f=await interrupted('read');
  try{
    const matched=await f.offer.next();f.rejectUpdate=true;
    const result=await matched.next();
    assert.equal(result.status,'stop');assert.equal(result.applyAttempted,true);
    assert.equal(result.next,undefined);assert.deepEqual(f.counts(),[1,1,1,0]);
    assert.deepEqual(f.store,rows(old,added));
  }finally{f.session.close();}
});
test('losing an old favorite permits an explicit exact match but never grants deletion',async()=>{
  const f=await interrupted('read');
  try{
    f.store=rows(added);
    const matched=await f.offer.next();assert.equal(matched.status,'matched');
    const result=await matched.next();
    assert.equal(result.status,'applied');assert.equal(result.cleanup,'kept');
    assert.deepEqual(f.counts(),[1,1,1,0]);
  }finally{f.session.close();}
});
