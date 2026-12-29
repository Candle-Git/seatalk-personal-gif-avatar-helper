import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import { manualDocument } from './helpers/manual-dom.mjs';
const source = fs.readFileSync(new URL('../SeaTalk-Personal-GIF-Avatar-Helper.user.js', import.meta.url), 'utf8');
function fixture(attributes = {}) {
  const context = vm.createContext({
    __SPGA_TEST_MODE__: true,
    navigator: { language: 'en', userAgent: 'Mozilla Chrome/140.0.0.0 Safari/537.36', clipboard: {} },
    document: Object.assign(manualDocument(), { documentElement: { getAttribute: key => attributes[key] } }),
    location: { href: 'https://seatalkweb.com/' },
    GM_info: { scriptHandler: 'Tampermonkey', version: '5.4.0', privateField: 'do-not-export' },
    URL, Uint8Array, ArrayBuffer, DataView, Map,
  });
  vm.runInContext(source, context);
  return { api: context.__SPGA_TEST_API__, context };
}
test('environment reads actual version/build and safely handles missing values', () => {
  const { api } = fixture({ 'data-web-semantic-version': '3.70.1', 'data-release-hash': 'cf31f10f2' });
  const e = api.getDiagnosticEnvironment();
  assert.equal(e.seatalk, '3.70.1');
  assert.equal(e.release, 'cf31f10f2');
  assert.equal(e.manager, 'Tampermonkey');
  assert.equal(fixture().api.getDiagnosticEnvironment().seatalk, 'unknown');
  assert.equal(fixture({ 'data-release-hash': 'https://private.test/?token=secret' }).api.getDiagnosticEnvironment().release, 'unknown');
});
test('report excludes raw messages and all selected-resource/user fields', () => {
  const { api } = fixture();
  api.state.selected = { gifId: 'private-gif-identifier', url: 'https://private.test/?token=secret' };
  api.addDiagnostic('user@example.com 123456789 https://private.test/?token=secret', 'error', 'API_ERROR');
  api.addDiagnostic('unstructured-secret-message', 'error');
  const report = api.buildDiagnosticReport();
  for (const forbidden of ['user@example.com', '123456789', 'private.test', 'secret', 'private-gif', 'unstructured']) assert.equal(report.includes(forbidden), false);
  const data = JSON.parse(report);
  assert.equal(data.events.length, 1);
  assert.equal(data.events[0].code, 'API_ERROR');
  assert.equal(data.events[0].stage, 'submit');
  assert.equal(data.events[0].message, 'API returned an error; check Console before retrying');
});
test('stage history retains ordering, bounded size, attempts and nonnegative timing', () => {
  const { api } = fixture();
  for (let i = 0; i < 70; i++) { api.state.diagnosticAttempt = i; api.addDiagnostic('', 'info', 'APPLY_START'); }
  assert.equal(api.state.diagnosticEvents.length, 60);
  const data = JSON.parse(api.buildDiagnosticReport());
  assert.equal(data.events[0].attempt, 10);
  assert.equal(data.events.at(-1).attempt, 69);
  assert.ok(data.events.every(e => e.elapsedMs >= 0));
  api.addDiagnostic('', 'info', 'APPLY_START');
  assert.equal(api.state.diagnosticEvents.length, 60);
});
test('clipboard success copies only report; denial exposes selectable manual fallback', async () => {
  const { api, context } = fixture();
  let copied;
  context.navigator.clipboard.writeText = async value => { copied = value; };
  const button = {};
  await api.copyDiagnosticReport(button);
  assert.equal(JSON.parse(copied).schema, 2);
  assert.deepEqual(JSON.parse(copied).workshop, []);
  assert.equal(context.document.getElementById('seatalk-personal-gif-avatar-report'), null);
  context.navigator.clipboard.writeText = async () => { throw Error('denied'); };
  await api.copyDiagnosticReport(button);
  const dialog = context.document.getElementById('seatalk-personal-gif-avatar-report');
  const output = dialog.querySelector('textarea');
  assert.equal(dialog.open, true);
  assert.equal(context.document.activeElement, output);
  assert.equal(output.selectionEnd, copied.length);
  assert.equal(output.value, copied);
  assert.equal(api.state.manualDiagnosticReport, copied);
  dialog.close();
  assert.equal(api.state.manualDiagnosticReport, '');
  assert.equal(context.document.getElementById('seatalk-personal-gif-avatar-report'), null);
});

test('numeric API error codes survive export; arbitrary error text does not', () => {
  const { api } = fixture();
  api.addDiagnostic('', 'error', 'API_ERROR', 93);
  assert.equal(JSON.parse(api.buildDiagnosticReport()).events[0].errorCode, '93');
  api.state.diagnosticAttempt++;
  api.addDiagnostic('', 'error', 'API_ERROR', 'token=secret');
  assert.equal(JSON.parse(api.buildDiagnosticReport()).events.at(-1).errorCode, null);
});

test('a delayed old clipboard failure cannot overwrite a newer report', async () => {
  const { api, context } = fixture();
  let rejectOld;
  context.navigator.clipboard.writeText = () => new Promise((_resolve, reject) => { rejectOld = reject; });
  const oldCopy = api.copyDiagnosticReport({});
  api.addDiagnostic('', 'error', 'API_ERROR', 93);
  context.navigator.clipboard.writeText = async () => { throw Error('denied'); };
  await api.copyDiagnosticReport({});
  const current = api.state.manualDiagnosticReport;
  rejectOld(Error('late denial'));
  await oldCopy;
  assert.equal(api.state.manualDiagnosticReport, current);
  assert.equal(context.document.getElementById('seatalk-personal-gif-avatar-report').querySelector('textarea').value, current);
});

const diagnosticSource = fs.readFileSync(new URL('../tools/studio/diagnostics.js',import.meta.url),'utf8');
function recorder(){
  let tick=1000;
  const create=vm.runInNewContext(diagnosticSource+'\ncreateStudioDiagnostics',{performance:{now:()=>tick}});
  const core=create(),sent=[];
  const local=create(line=>{sent.push(line);core.receive(line)});
  return {core,local,sent,advance:ms=>{tick+=ms;}};
}
test('environment uses OS families and recognizes Edge without returning a raw UA or untrusted version text',()=>{
  const {api,context}=fixture({'data-web-semantic-version':'account-with-private-value','data-release-hash':'private-reference'});
  context.navigator.userAgent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/152.0.0.0 Edg/152.0.1.2 PrivateMarker';
  const report=JSON.parse(api.buildDiagnosticReport());
  assert.equal(report.schema,2);
  assert.equal(report.environment.browser,'Edg/152.0.1.2');
  assert.equal(report.environment.os,'Windows');
  assert.equal(report.environment.seatalk,'unknown');
  assert.equal(report.environment.release,'unknown');
  assert.doesNotMatch(JSON.stringify(report),/PrivateMarker|Win64|account-with-private|private-reference/);
  context.navigator.userAgent='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.4 Safari/605.1.15';
  assert.equal(api.getDiagnosticEnvironment().os,'macOS');
  assert.equal(api.getDiagnosticEnvironment().browser,'Safari/18.4');
  context.navigator.userAgent='unknown-platform';
  assert.equal(api.getDiagnosticEnvironment().os,'unknown');
});
test('workshop and settings distinguish upload, failed preparation, recheck, submission and cleanup',()=>{
  const {core,local,advance}=recorder(),log=local.record;
  log('OPEN_PERSONAL');log('SOURCE_FILE');log('GIF_READY');advance(840);
  log('CONFIRM_GIF');log('ADD_SENT');advance(350);log('FAVORITE_SEEN');
  log('ORIGINAL_FAILED',404);log('ORIGINAL_RETRY');log('REGISTER_START');log('REGISTER_REPLY',200,41);log('REGISTER_FAILED');
  const [before]=core.snapshots();
  assert.equal(before.target,'personal');assert.equal(before.source,'file');assert.equal(before.format,'gif');
  assert.equal(before.requests.favorite,1);assert.equal(before.requests.avatar,0);assert.equal(before.requests.registration,1);
  assert.equal(before.favorite,'observed');assert.equal(before.avatar,'not_submitted');assert.equal(before.cleanup,'not_started');
  assert.equal(before.retries.original,1);assert.equal(before.events.at(-1).sinceConfirmMs,350);
  assert.equal(before.events.at(-2).httpStatus,200);assert.equal(before.events.at(-2).errorCode,41);
  assert.match(before.summary,/before submission/);assert.match(core.description(true),/未提交/);
  log('RECHECK');log('MATCHED');assert.equal(core.snapshots()[0].avatar,'not_submitted');
  log('CONFIRM_AGAIN');log('REGISTER_START');log('REGISTER_REPLY',200,0);log('COPY_MATCHED');log('SUBMIT');log('VERIFY_AVATAR');
  log('UPDATED');log('KEPT');
  const [recovered]=core.snapshots();
  assert.equal(recovered.favorite,'observed');assert.equal(recovered.cleanup,'kept');
  assert.equal(recovered.avatar,'updated');assert.equal(recovered.requests.removal,0);
  assert.match(recovered.summary,/Favorite kept/);
  assert.deepEqual(core.snapshots(),local.snapshots());
  log('OPEN_PERSONAL');log('SOURCE_FILE');log('CONFIRM_GIF');log('ADD_SENT');log('FAVORITE_SEEN');
  log('REGISTER_START');log('COPY_MATCHED');log('SUBMIT');log('VERIFY_AVATAR');
  log('CLEANUP_CHECK');log('CLEANUP_SENT');log('CLEANUP_REPLY',null,93);log('UPDATED');log('REMOVE_UNKNOWN');
  const done=core.snapshots().at(-1);
  assert.deepEqual(JSON.parse(JSON.stringify(done.requests)),{favorite:1,registration:1,avatar:1,removal:1});
  assert.equal(before.requests.avatar,0);
  assert.equal(done.avatar,'updated');assert.equal(done.cleanup,'remove_unknown');
  assert.match(done.summary,/Removal not confirmed/);assert.equal(done.events.at(-3).errorCode,93);
  assert.equal(before.avatar,'not_submitted');assert.equal(before.events.at(-1).code,'REGISTER_FAILED');
  assert.deepEqual(done,local.snapshots().at(-1));
  log('RETURNED');assert.match(core.description(true),/又出现/);
});
test('only allowlisted stage names and numeric codes cross the workshop bridge',()=>{
  const {local,core,sent}=recorder();
  const secret='demo@example.invalid /Users/Private/Portrait.png https://example.invalid/a?token=secret';
  local.record('OPEN_GROUP');local.record(secret);local.record('SOURCE_CURRENT');local.record('GIF_READY');
  local.record('REGISTER_REPLY',secret,{code:secret});local.record('ORIGINAL_FAILED',700,12345678);
  local.record('UPDATE_REPLY',200,'token=private');local.record('CLEANUP_REPLY',null,'435672345');
  local.record('SOURCE_FILE',401,18);
  for(const data of [null,{},secret,JSON.stringify(['__proto__',1,2]),'["constructor",0,0]',
    JSON.stringify(['OPEN_PERSONAL',0,0,secret]),JSON.stringify(['OPEN_PERSONAL',secret,secret])])core.receive(data);
  assert.equal(core.snapshots().length,1);
  assert.equal(core.snapshots()[0].target,'group');
  assert.equal(sent.length,8);
  const result=JSON.stringify([core.snapshots(),local.snapshots(),sent]);
  assert.doesNotMatch(result,/private|token|example|Portrait|Users|secret|__proto__|constructor|httpStatus|errorCode|435672345/i);
  assert.deepEqual(core.snapshots(),local.snapshots());
});
test('history is bounded per tab, can be cleared, and cancellation cannot misreport an uncertain write',()=>{
  const {core,local}=recorder();
  for(let i=0;i<5;i++){local.record('OPEN_PERSONAL');local.record('SOURCE_CURRENT');}
  assert.equal(core.snapshots().length,3);assert.equal(core.snapshots()[0].attempt,3);
  assert.equal(local.snapshots().length,1);
  for(let i=0;i<95;i++)local.record('RECHECK');
  local.record('SUBMIT');local.record('CANCELLED');
  const last=core.snapshots().at(-1);
  assert.equal(last.events.length,60);assert.equal(last.truncated,true);
  assert.match(last.summary,/unconfirmed/);assert.doesNotMatch(last.summary,/No avatar/);
  core.clear();assert.equal(core.snapshots().length,0);assert.equal(core.description(true),'');
  core.receive('["RETURNED",null,null]');assert.equal(core.snapshots().length,0);
});
test('PNG handoff, linked group stickers and retained existing favorites are distinguishable',()=>{
  const {local,core}=recorder();
  local.record('OPEN_PERSONAL');local.record('SOURCE_FILE');local.record('CONFIRM_PNG');local.record('NATIVE_EDITOR');
  local.record('OPEN_GROUP');local.record('CONFIRM_GIF');local.record('UPDATED');local.record('LINKED');
  local.record('OPEN_PERSONAL');local.record('SOURCE_FAVORITE');local.record('CONFIRM_GIF');local.record('UPDATED');local.record('KEPT');
  const [png,group,direct]=core.snapshots();
  assert.equal(png.format,'png');assert.equal(png.avatar,'native_editor');assert.equal(png.favorite,'not_requested');
  assert.equal(group.target,'group');assert.equal(group.cleanup,'linked');assert.equal(direct.favorite,'existing');
});

test('early blockers give an actionable diagnosis without claiming any write',()=>{
  const {local,core}=recorder();
  local.record('OPEN_PERSONAL');local.record('SOURCE_FILE');local.record('GIF_READY');
  for(const [gate,match] of [
    ['INVENTORY_LOADING',/等待/],['INVENTORY_DUPLICATE',/重复/],['INVENTORY_ROW',/识别/],
    ['INVENTORY_CONFLICT',/不一致/],['EDITOR_UNAVAILABLE',/入口/],['FAVORITE_MISSING',/已不在/],
  ]){
    local.record(gate);
    const [report]=core.snapshots(true);
    assert.match(report.summary,match);
    assert.deepEqual(Object.values(report.requests),[0,0,0,0]);
  }
  local.record('READY');
  assert.doesNotMatch(core.description(true),/重复|冲突|等待/);
  local.record('SOURCE_CURRENT');local.record('SOURCE_FAILED',403);
  assert.equal(core.snapshots()[0].format,'unknown');
  local.record('SOURCE_FILE');local.record('PNG_READY');local.record('CONFIRM_PNG');
  local.record('PNG_VERIFY_FAILED',503);local.record('STOPPED');
  assert.match(core.description(true),/核对已上传的 PNG/);
  assert.equal(core.snapshots()[0].events.at(-2).httpStatus,503);
});

test('malformed registration responses retain only the numeric HTTP status',async()=>{
  const src=fs.readFileSync(new URL('../tools/avatar-resource-register.js',import.meta.url),'utf8');
  const {core,local}=recorder();
  const id='a'.repeat(64);
  for(const value of [null,[],42,'Name private',undefined]){
    const register=vm.runInNewContext(src+'\nregisterAvatarResource',{
      fetch:async()=>({status:502,async json(){if(value===undefined)throw SyntaxError('private error');return value;}}),
      crypto,Uint32Array,URL,AbortSignal,URLSearchParams
    });
    local.record('OPEN_PERSONAL');
    await assert.rejects(register({session:{userId:7,fileServerToken:'private'},fileUrl:k=>'https://f.haiserve.com/download/'+k},id),error=>{
      assert.equal(error.message,'INVALID_REPLY');assert.equal(error.httpStatus,502);
      local.record('REGISTER_INVALID_REPLY',error.httpStatus);
      return true;
    });
    const report=core.snapshots().at(-1);
    assert.equal(report.events.at(-1).httpStatus,502);
    assert.doesNotMatch(JSON.stringify(report),/private|haiserve|https?:|Name/i);
  }
});
