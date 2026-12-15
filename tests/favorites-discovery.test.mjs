import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Exercise the shipped discovery path, without the UI fixture's ready-made services.
const script = fs.readFileSync(new URL('../SeaTalk-Personal-GIF-Avatar-Helper.user.js', import.meta.url), 'utf8');
function part(start, end, from = 0) {
  const a = script.indexOf(start, from), b = script.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'Missing generated section ' + start);
  return script.slice(a, b).replaceAll('import(', '__import(');
}
const workspace = script.indexOf('function launchFavoritesGallery(');
const adapter = part('const SEATALK_CHUNK =', '  const existing = document.getElementById', workspace) +
  part('  function favoritesServiceMessage(', "  $('#shareOpen').onclick", workspace) +
  part('async function discoverPersonalSettingsAccount()', 'function installPersonalSettingsBridge()', workspace);
const cdn = 'https://static.cdn.haiserve.com/seatalk/fe/static/js/';
const main = cdn + 'chunk-styles-test.js';
const db = cdn + 'chunk-db-pure-test.js';
const legacy = cdn + 'chunk-src-legacy.js';
const viewer = cdn + 'chunk-src-DcOtnrHP.js';
const ignored = [viewer, cdn + 'entry-main-fixture.js', cdn + 'chunk-types-other.js',
  main + '?stale=1', main + '#other', main.replace('https:', 'http:'),
  main.replace('haiserve.com', 'haiserve.com.example.org')];

function fixture({ version = '3.73.0', declarations = [main], afterImport, fail = false } = {}) {
  const imports = [], dispatched = [];
  const session = {loggedIn:true, userId:12};
  const unrelated = {get userId() { throw Error('unrelated export read'); }};
  function fileUrl(id, {maxWidth, gfsToken} = {}) { return id || 'blob:'; }
  fileUrl.toString = () => { throw Error('custom conversion called'); };
  function sender({session, customSticker}) {
    const {MESSAGE_CUSTOM_STICKER} = tags;
    const sendMessage = data => dispatched.push(data);
    sendMessage({recipientId:session.id, senderId:12, tag:MESSAGE_CUSTOM_STICKER, customSticker});
  }
  const actions = {actionAddCustomStickerFromMessage() { throw Error('unexpected add'); }};
  const tags = {MESSAGE_CUSTOM_STICKER:'sticker.c'};
  const store = {dispatch() { throw Error('unexpected dispatch'); }, getState() { return {}; }, subscribe() {}};
  const services = {fileUrl, sender, store, actions, unrelated, duplicate:store, alias:sender};
  const modules = new Map([[main,services]]);
  if (declarations.includes(db)) {
    modules.set(db, {tags});
    if (version.startsWith('3.71.')) modules.set(legacy, {session});
    else modules.get(db).session = session;
  } else Object.assign(services, {tags, session});
  const document = {
    documentElement: { getAttribute: key => key === 'data-web-semantic-version' ? version : null },
    head: { querySelectorAll(selector) {
      if (!version.startsWith('3.71.')) assert.equal(selector, 'link[rel~="modulepreload"][href]');
      return declarations.map(href => ({href}));
    } },
  };
  const api = vm.runInNewContext(adapter + '\n({ discoverShareServices, discoverPersonalSettingsAccount })', {
    document, __import:async url => {
      imports.push(url);
      if (fail || !modules.has(url)) throw Error('sensitive error detail');
      afterImport?.();
      return modules.get(url);
    },
  });
  return { ...api, imports, dispatched, session, services };
}

for (const [version, files, accountFile] of [
  ['3.71.1', [main,db,legacy], legacy],
  ['3.72.0', [main,db], db],
  ['3.72.1', [main,db], db],
  ['3.73.0', [main], main],
  ['3.73.1', [main], main],
]) {
  test(version + ' resolves account, tags, store and sender with exactly one import per dependency', async () => {
    const f = fixture({version, declarations:[...files, ...ignored, ...files]});
    const services = await f.discoverShareServices();
    assert.deepEqual(f.imports, files);
    assert.equal(services.accountId(),12);
    assert.equal(services.session,f.session);
    assert.equal(services.store,f.services.store);
    assert.equal(services.actions,f.services.actions);
    assert.equal(services.fileUrl,f.services.fileUrl);
    assert.equal(services.tag,'sticker.c');
    assert.equal(services.sendSticker,f.services.sender);
    assert.deepEqual(f.dispatched,[]);
    assert.equal(await f.discoverPersonalSettingsAccount(),12);
    assert.deepEqual(f.imports,[...files,accountFile]);
  });
}

test('the live session is rechecked after logout, replacement and conflicting exports',async()=>{
  const f=fixture();
  const svc=await f.discoverShareServices();
  f.session.loggedIn=false;
  assert.equal(svc.accountId(),0);
  await assert.rejects(f.discoverPersonalSettingsAccount(),/METADATA_ACCOUNT_CHANGED/);
  f.services.session={loggedIn:true,userId:22};
  assert.equal(svc.accountId(),22);
  f.services.aliasSession=f.services.session;
  assert.equal(svc.accountId(),22);
  f.services.conflictingSession={...f.services.session};
  assert.equal(svc.accountId(),0);
  await assert.rejects(f.discoverPersonalSettingsAccount(),/METADATA_ACCOUNT_CHANGED/);
  await assert.rejects(f.discoverShareServices(),/METADATA_ACCOUNT_CHANGED/);
  assert.deepEqual(f.dispatched,[]);
});

test('missing, ambiguous and off-site dependencies stop before loading anything',async()=>{
  for(const declarations of [ignored,[main,cdn+'chunk-styles-old.js'],[main,db,cdn+'chunk-db-pure-old.js']]){
    const f=fixture({declarations});
    await assert.rejects(f.discoverShareServices(),/^Error: FAVORITES_MODULES$/);
    await assert.rejects(f.discoverPersonalSettingsAccount(),/^Error: METADATA_ACCOUNT_CHANGED$/);
    assert.deepEqual(f.imports,[]);
  }
});

test('a build switch during loading invalidates both the workspace and the separate storage bridge',async()=>{
  for(const fn of ['discoverShareServices','discoverPersonalSettingsAccount']){
    const declarations=[main];
    const f=fixture({declarations,afterImport(){declarations[0]=cdn+'chunk-styles-replacement.js';}});
    await assert.rejects(f[fn](),/FAVORITES_MODULES|METADATA_ACCOUNT_CHANGED/);
    assert.deepEqual(f.imports,[main]);
  }
});

test('failed imports are sanitized, with no fallback to an unrelated chunk',async()=>{
  const f=fixture({declarations:[main,legacy,...ignored],fail:true});
  await assert.rejects(f.discoverShareServices(),/^Error: FAVORITES_MODULES$/);
  assert.deepEqual(f.imports,[main]);
});

test('an ambiguous sender cannot issue a message and an ambiguous store blocks discovery',async()=>{
  const f=fixture();
  f.services.extraSender=function customSticker(MESSAGE_CUSTOM_STICKER,senderId,recipientId,sendMessage){throw Error('unexpected');};
  assert.equal((await f.discoverShareServices()).sendSticker,null);
  f.services.extraStore={...f.services.store};
  await assert.rejects(f.discoverShareServices(),/FAVORITES_INCOMPATIBLE/);
  assert.deepEqual(f.dispatched,[]);
});
