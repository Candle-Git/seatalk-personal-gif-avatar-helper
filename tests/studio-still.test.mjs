import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import {deflateSync,crc32} from 'node:zlib';
const source=fs.readFileSync(new URL('../tools/studio/still.js',import.meta.url),'utf8');
const valid=vm.runInNewContext(source+'\nvalidStudioStill',{Uint8Array});

const signature=Buffer.from([137,80,78,71,13,10,26,10]);
const u32=n=>{const data=Buffer.alloc(4);data.writeUInt32BE(n);return data;};
const chunk=(type,data=Buffer.alloc(0))=>{
  const contents=Buffer.concat([Buffer.from(type),data]);
  return Buffer.concat([u32(data.length),contents,u32(crc32(contents))]);
};
const header=(w=512,h=w,fields=[8,2,0,0,0])=>chunk('IHDR',Buffer.concat([u32(w),u32(h),Buffer.from(fields)]));
const pixels=(n=512,channels=3)=>deflateSync(Buffer.alloc(n*(1+n*channels)));
const body=chunk('IDAT',pixels()),end=chunk('IEND');
const png=(...chunks)=>Buffer.concat([signature,...chunks]);

test('accepts only the static canvas format, including multiple IDAT chunks and offset byte views',()=>{
  const compressed=pixels(640,4);
  const one=png(header(),body,end);
  const two=png(header(640,640,[8,6,0,0,0]),chunk('sRGB',Buffer.from([0])),
    chunk('IDAT',compressed.subarray(0,32)),chunk('IDAT',compressed.subarray(32)),end);
  assert.equal(valid(one),true);assert.equal(valid(two),true);
  assert.equal(valid(Buffer.concat([Buffer.alloc(7),one]).subarray(7)),true);
  for(const input of [null,undefined,'PNG',new Uint8Array(),new Uint16Array(15),Buffer.from('GIF89a'),
    png(header(512,640),body,end),png(header(639),body,end),png(header(641),body,end),
    png(header(512,512,[8,6,0,0,1]),body,end),png(header(512,512,[8,9,0,0,0]),body,end),
    png(header(),header(),body,end),png(body,end),png(header(),body),png(header(),end),
    png(header(),chunk('IDAT',Buffer.alloc(10)),end),png(header(),body,end,end),
    png(header(),chunk('IDAT',deflateSync(Buffer.alloc(0))),end),
    png(header(),body,chunk('sRGB',Buffer.from([0])),body,end),png(header(),chunk('unknown'),body,end),
    ...['acTL','fcTL','fdAT'].flatMap(tag=>[png(header(),chunk(tag),body,end),png(header(),body,chunk(tag),end)])]){
    assert.equal(valid(input),false);
  }
  for(const index of [0,8,11,16,31,40,one.length-1]){
    const bad=Buffer.from(one);bad[index]^=1;
    assert.equal(valid(bad),false);
  }
  const padded=n=>png(header(),chunk('eXIf',Buffer.alloc(n-one.length-12)),body,end);
  assert.equal(valid(padded(1999999)),true);assert.equal(valid(padded(2000000)),false);
});

const key=(n,kind='b0302')=>'a'.repeat(33)+kind+String(n).padStart(26,'0');
const good=png(header(),body,end);
const discovery=vm.runInNewContext(source+'\nfindStudioPngUploader');
test('resolve only a unique image-only uploader, without executing a candidate or reading custom getters',()=>{
  let calls=0;
  async function photo(input){
    calls++;
    if(!/image\/\w+/.test(input.type))return;
    const {filename:result}=await new Images().upload(input,{
      recipient:0,from:origin(null,format(input.type)),type:0,filename:void 0
    });
    return result;
  }
  const decoy=()=>{};
  Object.defineProperty(decoy,'length',{get(){assert.fail('length getter');}});
  decoy.toString=()=>assert.fail('custom toString');
  const text=Function.prototype.toString.call(photo);
  const another=code=>vm.runInNewContext('('+code+')');
  const other=[null,decoy,{},another(text.replace('recipient:0','recipient:1')),
    another(text.replace('origin(null','origin(user')),another(text.replace('image','other')),
    another(text.replace('type:0','type:2')),another(text.replace('filename:void 0','filename:name'))];
  assert.equal(discovery(other),null);
  assert.equal(discovery([...other,photo]),photo);
  assert.equal(discovery([photo,another(text)]),null);
  assert.equal(calls,0);
});

function fixture(options={}){
  const calls=[],stages=[],traces=[],controller=new AbortController();
  const ctx={account:17,signal:controller.signal,active:()=>!controller.signal.aborted,trace:(...event)=>traces.push(event)};
  const profile={avatar:options.same?key(2):key(1),name:'Example'};
  let current={...profile},open=true,permitted=true,blob=null;
  const services={
    store:{getState:()=>({contact:{updatingUserInfo:!!options.busy}})},
    async uploadStudioPng(url){
      assert.equal(url,'blob:local-only');
      assert.equal(blob.type,'image/png');
      assert.deepEqual(Buffer.from(await blob.arrayBuffer()),good);
      calls.push('upload');
      if(options.upload==='cancel')controller.abort();
      if(options.upload==='revoke')permitted=false;
      if(options.upload==='error')throw Error('offline');
      return options.id??key(2);
    }
  };
  const client={updater:{async updateUserInfo(account,patch){
    assert.equal(this,client.updater);assert.equal(account,17);
    assert.deepEqual(Object.keys(patch),['avatar']);assert.equal(patch.avatar,key(2));
    calls.push('write');
    if(options.write==='throw')throw Object.assign(Error('private text'),{errorCode:41});
    if(options.write==='error')return {errorCode:41};
    if(options.write==='cancel')controller.abort();
    current.avatar=options.write==='other'?key(3):patch.avatar;
  }}};
  const group=options.group?{applyStill(id,scope){
    assert.equal(id,key(2));assert.equal(scope,ctx);calls.push('group');return true;
  }}:null;
  const env={Uint8Array,Blob,
    URL:{createObjectURL(data){blob=data;return 'blob:local-only';},revokeObjectURL(){blob=null;}},
    requireStudioContext(context){if(!context.active() || context.signal.aborted)throw Error('CONTEXT');},
    studioReadOriginal:async(api,id,scope,allowStill)=>{
      calls.push('verify');assert.equal(api,services);assert.equal(scope,ctx);assert.equal(allowStill,true);
      assert.equal(id,key(2));
      if(options.verify==='cancel')controller.abort();
      if(options.verify==='changed')open=false;
      return options.verify==='mismatch'?good.subarray(1):good;
    },
    fetchStudioProfile:async()=>{calls.push('read');return current;},
    sameStudioBytes:(a,b)=>Buffer.from(a).equals(b)
  };
  const apply=vm.runInNewContext(source+'\napplyStudioStill',env);
  return {calls,stages,traces,released:()=>blob===null,submit:()=>apply({
    services,client,group,profile,bytes:options.bytes??good,ctx,
    stage:value=>{
      stages.push(value);
      if(value==='submitting' && options.write==='late-cancel')controller.abort();
    },still:{current:()=>permitted},
    sameProfile:async()=>{calls.push('target');if(!open)throw Error('PROFILE_CHANGED');}
  })};
}

test('a plain PNG is verified before the avatar-only write and same-account readback',async()=>{
  const f=fixture();
  assert.equal(await f.submit(),true);
  assert.deepEqual(f.calls,['upload','verify','target','write','read']);
  assert.deepEqual(f.stages,['upload','verifyPng','submitting','request','checking']);
  assert.ok(f.released());
});

test('a verified PNG is applied only to the bound group, and an identical profile needs no update',async()=>{
  const g=fixture({group:true}),p=fixture({same:true});
  assert.equal(await g.submit(),true);
  assert.deepEqual(g.calls,['upload','verify','target','group']);
  assert.equal(await p.submit(),true);
  assert.deepEqual(p.calls,['upload','verify','target']);
});

test('invalid PNG, unverified resource, target change or interrupted upload cannot update either avatar',async()=>{
  for(const group of [false,true]){
    for(const options of [
      {bytes:new Uint8Array(12)},{busy:true},{upload:'error'},{upload:'cancel'},
      {id:''},{id:key(3,'b0702')},{id:key(3,'b0305')},{id:key(2)+'_80'},
      {id:'https://example.invalid/'},{verify:'cancel'},{verify:'mismatch'},{verify:'changed'},
      ...(group?[{upload:'revoke'}]:[])
    ]){
      const f=fixture({...options,group});
      await assert.rejects(f.submit());
      assert.ok(!f.calls.includes('write')&&!f.calls.includes('group'));
      assert.ok(f.released());
      if(options.bytes||options.busy)assert.deepEqual(f.calls,[]);
      if('id' in options)assert.deepEqual(f.calls,['upload']);
    }
  }
});

test('a rejected or unconfirmed PNG update has no retry or fallback',async()=>{
  for(const write of ['error','cancel','other']){
    const f=fixture({write});await assert.rejects(f.submit(),/UNCONFIRMED|CONTEXT/);
    assert.equal(f.calls.filter(x=>x==='upload').length,1);
    assert.equal(f.calls.filter(x=>x==='write').length,1);
    assert.ok(f.released());
  }
});

test('PNG diagnostics separate upload errors, verification, final guard and dispatched updates',async()=>{
  for(const [options,code,dispatched] of [
    [{upload:'error'},'PNG_UPLOAD_FAILED',false],[{verify:'mismatch'},'PNG_VERIFY_FAILED',false],
    [{write:'late-cancel'},undefined,false],[{write:'throw'},'UPDATE_REPLY',true],
  ]){
    const f=fixture(options);
    await assert.rejects(f.submit());
    assert.equal(f.calls.includes('write'),dispatched);
    assert.equal(f.stages.includes('request'),dispatched);
    assert.equal(f.traces.at(-1)?.[0],code);
    if(dispatched)assert.deepEqual(f.traces,[['UPDATE_REPLY',null,41]]);
    assert.doesNotMatch(JSON.stringify(f.traces),/private|offline|example/i);
  }
});
