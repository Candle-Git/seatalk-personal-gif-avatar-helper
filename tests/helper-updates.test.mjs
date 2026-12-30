import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../tools/helper-updates.js',import.meta.url),'utf8');
const metadata = version => [
  '// ==UserScript==',
  '// @name         SeaTalk 表情助手',
  '// @name:en      SeaTalk Sticker Helper · v'+version,
  '// @namespace    https://seatalkweb.com/',
  '// @version      '+version,
  '// ==/UserScript==',
].join('\n');
const day = 86400000;
function createHarness() {
  const store = new Map(), requests = [], panel = {dataset:{}}, anchor = {toggleAttribute(k,v){this[k]=v;}};
  let now = 10000000, lock = Promise.resolve();
  const sandbox = {
    SCRIPT_VERSION:'5.4.1', PANEL_ID:'panel', Date:{now:()=>now}, AbortController, setTimeout,clearTimeout,
    Event:class {},window:{dispatchEvent(){}},document:{getElementById:id=>id==='panel'?panel:anchor},
    GM_getValue:(k,def)=>store.get(k)??def, GM_setValue:(k,v)=>store.set(k,v),
    navigator:{locks:{request:(_,fn)=>{const wait=lock.then(fn);lock=wait.catch(()=>{});return wait;}}},
    fetch:async(url,opts)=>{
      requests.push({url,opts});
      return {ok:true,headers:{get:()=>null},text:async()=>metadata('5.10.0')};
    },
  };
  const tab = () => vm.runInNewContext(source+'\n({newerStableRelease,readReleaseMetadata,refreshRelease,publishVersionState,UPDATE_CHECK_KEY,UPDATE_SKIP_KEY})',{...sandbox});
  return {sandbox,tab,requests,panel,anchor,store,tick:ms=>now+=ms};
}
test('only a newer, stable numeric release supersedes installed or preview versions',()=>{
  const {newerStableRelease:newer}=createHarness().tab();
  assert.ok(newer('5.10.0','5.9.9'));
  assert.ok(newer('5.4.1','5.4.1-beta.1'));
  assert.ok(newer('5.8.0','5.7.0'));
  assert.ok(newer('5.8.0','5.8.0-beta.1'));
  assert.equal(newer('5.8.0','5.8.0'),false);
  for(const value of ['5.3.10','5.4.1','5.4.2-rc.1','5.5','6.0.0\nextra',null])
    assert.equal(newer(value,'5.4.1'),false);
});
test('reject ambiguous, foreign, oversized or non-metadata responses',()=>{
  const {readReleaseMetadata:parse}=createHarness().tab(), text=metadata('5.10.0');
  assert.equal(parse(text.replaceAll('\n','\r\n')+'\r\n'),'5.10.0');
  for (const value of [text+text,text+'\nalert(0)',text.replace('表情助手','other'),
      text.replace('seatalkweb.com','example.com'),text.replace('@version','@version 1.0.0\n// @version'),
      text.replace('@version','@version'+' '.repeat(16384)), metadata('5.4.1-beta.1'),null])
    assert.equal(parse(value),'');
});
test('two tabs share one 24-hour window and only fetch the original metadata without credentials',async()=>{
  const {tab,requests,tick,panel,anchor,store,sandbox}=createHarness(), a=tab(), b=tab();
  await Promise.all([a.refreshRelease(),b.refreshRelease()]);
  tick(day-1); await b.refreshRelease(); assert.equal(requests.length,1);
  const {url,opts}=requests[0];
  assert.equal(url,'https://update.greasyfork.org/scripts/588931/SeaTalk%20Sticker%20Helper.meta.js');
  assert.equal(opts.credentials,'omit'); assert.equal(opts.referrerPolicy,'no-referrer'); assert.equal(opts.redirect,'error');
  assert.equal(opts.body,undefined);assert.ok(opts.signal);
  a.publishVersionState();
  assert.equal(panel.dataset.update,'5.10.0'); assert.equal(anchor['data-update'],true);
  store.set(a.UPDATE_SKIP_KEY,'5.10.0'); b.publishVersionState();
  assert.equal(panel.dataset.update,''); assert.equal(panel.dataset.available,'5.10.0'); assert.equal(anchor['data-update'],false);
  tick(1); await a.refreshRelease(); assert.equal(requests.length,2);
  store.set(a.UPDATE_CHECK_KEY,{at:sandbox.Date.now(),version:'5.10.1',failed:false});
  a.publishVersionState(); assert.equal(panel.dataset.update,'5.10.1');
});
test('network failures, invalid metadata and excessive content length also consume the 24-hour window',async()=>{
  for(const mode of ['offline','invalid','oversize','error']) {
    const {tab,sandbox,tick,panel}=createHarness();
    let calls=0;
    sandbox.fetch=async()=>{
      calls++;
      if(mode==='offline') throw Error('offline');
      return {ok:mode!=='error',headers:{get:()=>mode==='oversize'?'262144':null},
        text:async()=>mode==='invalid'?'<html>':metadata('6.0.0')};
    };
    const a=tab();
    await a.refreshRelease().catch(e=>assert.equal(e.message,'offline'));
    tick(day-1);await tab().refreshRelease();
    a.publishVersionState();
    assert.equal(calls,1); assert.equal(panel.dataset.checked,'failed'); assert.equal(panel.dataset.update,'');
  }
});
test('no network without tab lock or a persisted check timestamp',async()=>{
  const {tab,sandbox,requests}=createHarness();
  sandbox.GM_setValue=()=>{};
  await tab().refreshRelease();
  sandbox.navigator={};sandbox.GM_setValue=()=>assert.fail('write without lock');
  await tab().refreshRelease();assert.equal(requests.length,0);
});

test('an upgrade cannot mislabel a cached lower version as the current public release',async()=>{
  const {sandbox,requests,tab,panel,store,tick}=createHarness();
  sandbox.SCRIPT_VERSION='5.5.1';
  const api=tab();
  store.set(api.UPDATE_CHECK_KEY,{at:sandbox.Date.now(),version:'5.4.1',failed:false});
  api.publishVersionState();
  assert.equal(panel.dataset.checked,'pending');
  for(const name of ['available','publicVersion','update'])assert.equal(panel.dataset[name],'');
  await api.refreshRelease();assert.equal(requests.length,0);
  tick(day);
  api.publishVersionState();assert.equal(panel.dataset.checked,'unknown');
  await api.refreshRelease();
  assert.equal(requests.length,1);assert.equal(requests[0].opts.cache,'no-store');
  api.publishVersionState();assert.equal(panel.dataset.publicVersion,'5.10.0');
  assert.equal(panel.dataset.update,'5.10.0');
});

test('compare only verified fresh metadata, including an equal release and a local beta',async()=>{
  const {sandbox,tab,panel,store}=createHarness();
  const assertState=(installed,remote,expected,visible='',failed=false)=>{
    sandbox.SCRIPT_VERSION=installed;
    const api=tab();
    store.set(api.UPDATE_CHECK_KEY,{at:sandbox.Date.now(),version:remote,failed});
    api.publishVersionState();
    assert.equal(panel.dataset.checked,expected);assert.equal(panel.dataset.publicVersion,visible);
    assert.equal(panel.dataset.available,expected==='newer'?remote:'');
  };
  assertState('5.5.1','5.5.1','current','5.5.1');
  assertState('5.5.1','5.4.1','pending');
  assertState('5.5.1','invalid','unknown');
  assertState('5.5.1','5.10.0','failed','',true);
  assertState('5.6.0-beta.1','5.5.1','preview');
  assertState('5.6.0-beta.1','5.6.0','newer','5.6.0');
  assertState('5.6.0','5.6.1','newer','5.6.1');
  assertState('5.6.1-beta.2','5.6.1','newer','5.6.1');
  assertState('5.6.1','5.6.2','newer','5.6.2');
  assertState('5.6.2-beta.1','5.6.2','newer','5.6.2');
  assertState('5.6.2','5.7.0','newer','5.7.0');
  assertState('5.7.0-beta.5','5.7.0','newer','5.7.0');
});
