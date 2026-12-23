import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const source = readFileSync(new URL('../SeaTalk-Personal-GIF-Avatar-Helper.user.js',import.meta.url),'utf8');
const calendar = source.slice(source.indexOf('function holidayTimeLeft()'),source.indexOf('function installHolidayScene('));
const season = source.slice(source.indexOf('function greetingSeason('),source.indexOf('function startHolidayEdition('));
const getMode = vm.runInNewContext(calendar+'\nholidayAppearance');

for (const [zone,instant] of [
  ['Asia/Shanghai','2026-12-31T16:00Z'],['Pacific/Kiritimati','2026-12-31T10:00Z'],
  ['America/Los_Angeles','2027-01-01T08:00Z'],['Asia/Kathmandu','2026-12-31T18:15Z'],
]) {
  test(zone+' uses local New Year, even when UTC is on a different date', () => {
    const run = calendar + season + '\nconst midnight=Date.parse('+JSON.stringify(instant)+');' +
      'for (const n of [-1,0,1]) {Date.now=()=>midnight+n;if(holidayTimeLeft()!==-n)throw Error("wrong cutoff");}' +
      'if(greetingSeason(midnight-1)!=="christmas" || greetingSeason(midnight)!=="newyear" || ' +
      'greetingSeason(new Date(2027,0,3,23,59,59,999).getTime())!=="newyear" || ' +
      'greetingSeason(new Date(2027,0,4).getTime())!=="")throw Error("wrong greeting");';
    execFileSync(process.execPath,['-e',run],{env:{...process.env,TZ:zone}});
  });
}

test('A previous Snowfall preference expires. Only a manual choice after the cutoff re-enables it', () => {
  for (const value of [undefined, null, false, '', 'snow', 'invalid', {mode:'snow'}]) {
    assert.equal(getMode(value,true),'snow');
    assert.equal(getMode(value,false),'off');
  }
  assert.equal(getMode('snow-after-2026',false),'snow');
  for (const value of ['still','newyear','off']) for (const active of [true,false]) assert.equal(getMode(value,active),value);
});

test('The greeting and decorations are self-contained and independent of the chat and profile services', () => {
  const holiday = source.slice(source.indexOf('function holidayTimeLeft()'),source.indexOf('  function setHelperLocale(locale) {'));
  assert.ok(holiday.includes('spga:christmas:greeting-2026'));
  assert.ok(holiday.includes('spga:newyear:greeting-2027'));
  assert.match(holiday,/Happy 2027!/);
  assert.match(holiday,/2027，新年快乐！/);
  assert.match(holiday,/圣诞快乐！/);
  assert.match(holiday,/Merry Christmas!/);
  assert.doesNotMatch(holiday,/fetch\(|XMLHttpRequest|GM_xmlhttpRequest|\.send\(|sendBeacon|unsafeWindow|localStorage|sessionStorage|innerText|setInterval\(|https?:\/\/(?!www\.w3\.org\/)/);
  assert.doesNotMatch(holiday,/%%[A-Z_]+%%|\bon(?:load|error|click)=/i);
  assert.equal(source.match(/new URL\("\/refresh\/"/g)?.length,1);
  assert.equal(source.match(/token: services\.session\.fileServerToken/g)?.length,1);
});

test('A registered resource must belong to the exact file server and requested object', () => {
  const helper = source.slice(source.indexOf('  function resourceUrl('),source.indexOf('  async function registerAvatarResource('));
  const check = vm.runInNewContext(helper+'\nresourceUrl',{URL});
  const base='https://f.haiserve.com/download/';
  assert.equal(check(()=>base+'abc','abc').href,base+'abc');
  for (const url of [base+'abcd',base+'abc#x','https://f.haiserve.com:444/download/abc','http://f.haiserve.com/download/abc','https://other.invalid/download/abc']) {
    assert.throws(()=>check(()=>url,'abc'),/RESOURCE_SERVICE_MISSING/);
  }
});
