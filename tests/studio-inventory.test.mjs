import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=f=>fs.readFileSync(new URL('../tools/'+f+'.js',import.meta.url),'utf8');
const native=read('studio/native'),core=read('personal-settings-core');
const id=(n,kind='b0705')=>'a'.repeat(33)+kind+String(n).padStart(26,'0');
const older=id(7,'b0703'),one=id(1),two=id(2),newId=id(3);
const rec=raw=>({id:raw});
function setup(data,owner=null){
  const f={data,owner,active:true,elapsed:0,reads:[]};
  const services={store:{getState:()=>({messages:{customStickers:f.data}})}};
  const env={URL,performance:{now:()=>f.elapsed},setTimeout:(fn,ms)=>{f.elapsed+=ms;f.tick?.();fn()},
    currentQuickList:()=>({rows:f.data||[],verified:!!f.data?.length}),
    studioCleanupSource:()=>({list:f.owner}),
    studioReadOriginal:async(_,key)=>{f.reads.push(key);f.read?.(key);return new Uint8Array([3])},sameStudioBytes:()=>true};
  const start=core.indexOf('function validMetadataId('),end=core.indexOf('\n',start);
  const body=native.slice(native.indexOf('function studioInventoryEntry('),native.indexOf('function validatedStudioUrl('));
  const api=vm.runInNewContext([core.slice(start,end),body,'({studioList,studioHas,waitStudioDelta,studioSupported})'].join('\n'),
    {...env,nativeFavoriteInput:()=>f.owner?{closest:()=>({})}:null});
  f.list=()=>api.studioList(services);
  f.has=key=>api.studioHas(services,key);
  f.wait=ids=>api.waitStudioDelta(services,ids,{active:()=>f.active,signal:{aborted:false}},new Uint8Array([3]),new Map());
  f.supported=api.studioSupported;
  return f;
}
test('an empty store needs a verified mounted Favorites tab, including one with only the + control',()=>{
  const f=setup([]);
  assert.throws(f.list,/LIST/);
  f.owner=[];assert.deepEqual([...f.list().ids],[]);
  f.data=undefined;assert.throws(f.list,/LIST/);
  f.data=[];f.owner=[rec(one)];assert.deepEqual([...f.list().ids],[one]);
});
test('unrelated legacy IDs and native preview URLs count, but never become editable GIFs',async()=>{
  const old='e9'.repeat(16),url='https://f.haiserve.com/download/'+two+'_96?variant=small';
  const f=setup([rec(one),rec(older),{url:old},{url}]);
  const base=f.list();
  assert.deepEqual([...base.ids],[one,older,old,two]);
  assert.deepEqual([...base.readOnly],[older,old,two]);
  assert.equal(f.has(one),true);
  assert.equal(f.has(two),false);
  assert.equal(f.supported(older),false);
  assert.equal(JSON.stringify(base).includes('variant'),false);
  f.data.push(rec(newId));
  assert.deepEqual([...(await f.wait(base.ids)).ids],[one,older,old,two,newId]);
  assert.deepEqual(f.reads,[newId]);
});
test('a cold store, ambiguous IDs, repeated records, missing entries and off-site URLs cannot establish a baseline',()=>{
  for(const [rows,msg] of [
    [[rec(one),rec(one)],/LIST_DUPLICATE/],[[{id:one,url:two}],/LIST_CONFLICT/],
    [[{id:one,url:'https://f.haiserve.com/download/'+two+'_small'}],/LIST_CONFLICT/],
    [[{}],/LIST_ROW/],[Array(1),/LIST_ROW/],[[null],/LIST_ROW/],
    [[{url:'https://example.org/download/'+one}],/LIST_ROW/],
    [[{url:'https://f.haiserve.com/download/../else/'+one}],/LIST_ROW/]
  ])assert.throws(setup(rows).list,msg);
});
test('first upload tolerates a transiently busy file input without assuming a successful add',async()=>{
  const f=setup([],[]),before=f.list();
  f.owner=null;
  f.tick=()=>{if(f.elapsed===420)f.data.push(rec(newId))};
  assert.deepEqual([...(await f.wait(before.ids)).ids],[newId]);
  assert.deepEqual(f.reads,[newId]);
  const busy=setup([]);
  await assert.rejects(busy.wait([]),/LIST/);
  assert.deepEqual(busy.reads,[]);
  assert(busy.elapsed>=15000 && busy.elapsed<15500);
  const cancelled=setup([]);cancelled.tick=()=>{cancelled.active=false};
  await assert.rejects(cancelled.wait([]),/CONTEXT/);assert.deepEqual(cancelled.reads,[]);
});
test('an unknown addition or lost favorite cannot authorize a read or a change',async()=>{
  for(const rows of [[rec(one),rec(older)],[rec(newId)],[rec(one),{url:'https://f.haiserve.com/download/'+two}]]){
    const f=setup(rows);await assert.rejects(f.wait([one]),/CHANGED/);
    assert.deepEqual(f.reads,[]);
  }
});
test('a placeholder or thumbnail must become a complete row before the original is read',async()=>{
  for(const pending of [{},{url:'https://f.haiserve.com/download/'+newId+'_96'}]){
    const f=setup([rec(one),pending]);
    f.tick=()=>{if(f.elapsed===700)f.data[1]=rec(newId)};
    f.read=()=>assert(f.elapsed>=1120);
    assert.deepEqual([...(await f.wait([one])).ids],[one,newId]);
    assert.deepEqual(f.reads,[newId]);
  }
  const f=setup([rec(one),{}]);
  await assert.rejects(f.wait([one]),/LIST_ROW/);
  assert(f.elapsed>=2100 && f.elapsed<2300);
  assert.deepEqual(f.reads,[]);
});
test('read retries are bounded to the same new file and stop on cancellation, removal or denial',async()=>{
  for(const mode of ['ready','busy','cancelled','swapped','denied']){
    const f=setup([rec(one),rec(newId)]);
    f.read=()=>{
      if(mode==='ready' && f.reads.length===2)return;
      if(mode==='cancelled')f.active=false;
      if(mode==='swapped')f.data[1]=rec(two);
      throw Error(mode==='denied'?'MEDIA_DENIED':'MEDIA_PENDING');
    };
    if(mode==='ready')await f.wait([one]);
    else await assert.rejects(f.wait([one]),{busy:/MEDIA_PENDING/,cancelled:/CONTEXT/,swapped:/CHANGED/,denied:/MEDIA_DENIED/}[mode]);
    assert.deepEqual(f.reads,Array(mode==='busy'?4:mode==='ready'?2:1).fill(newId));
  }
});
test('only transient HTTP failures can trigger the bounded GET retry',async()=>{
  for(const code of [404,408,425,500,502,503,504,401,403,409,413,429,400,301]){
    const requests=[];
    const api=vm.runInNewContext(native+'\n studioReadPending',{URL,AbortSignal,Uint8Array,
      setTimeout:fn=>fn(),fetch:async(url,options)=>{
        requests.push(url);
        assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
        assert.equal(options.method??'GET','GET');
        return new Response('',{status:code});
      }});
    const url='https://f.haiserve.com/download/'+newId;
    const ctx={active:()=>true,signal:new AbortController().signal};
    await assert.rejects(api({fileUrl:()=>url},newId,ctx,()=>{}),/MEDIA/);
    assert.deepEqual(requests,Array([404,408,425,500,502,503,504].includes(code)?4:1).fill(url));
  }
});
