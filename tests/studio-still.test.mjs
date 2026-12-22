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
