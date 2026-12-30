import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const source = readFileSync(new URL('../SeaTalk-Personal-GIF-Avatar-Helper.user.js',import.meta.url),'utf8');
const calendar = source.slice(source.indexOf('function southernZone('),source.indexOf('function installHolidayScene('));
const season = source.slice(source.indexOf('function greetingSeason('),source.indexOf('function startHolidayEdition('));
const {scenePreference,resolveScene,southernZone,localSeason}=vm.runInNewContext(calendar+'\n({scenePreference,resolveScene,southernZone,localSeason})');

for(const [zone,instant] of [
  ['Asia/Shanghai','2026-12-31T16:00Z'],['Pacific/Kiritimati','2026-12-31T10:00Z'],
  ['America/Los_Angeles','2027-01-01T08:00Z'],['Asia/Kathmandu','2026-12-31T18:15Z'],
  ['Australia/Sydney','2026-12-31T13:00Z'],['America/Sao_Paulo','2027-01-01T03:00Z'],
]){
  test(zone+' greetings change at local New Year and do not end the season',()=>{
    const code=calendar+season+'\nconst midnight=Date.parse('+JSON.stringify(instant)+');'+
      'const auto=scenePreference(),before=resolveScene(auto,new Date(midnight-1)),after=resolveScene(auto,new Date(midnight));'+
      'if(before.scene!==after.scene || after.hat!=="off") throw Error("season was reset");'+
      'if(greetingSeason(new Date(2026,10,30).getTime())!=="" || greetingSeason(midnight-1)!=="christmas" || greetingSeason(midnight)!=="newyear" || '+
      'greetingSeason(new Date(2027,0,3,23,59,59,999).getTime())!=="newyear" || '+
      'greetingSeason(new Date(2027,0,4).getTime())!=="") throw Error("wrong greeting");';
    execFileSync(process.execPath,['-e',code],{env:{...process.env,TZ:zone}});
  });
}

test('automatic seasons follow the local month, never the UTC offset alone',()=>{
  for(const zone of ['Asia/Shanghai','Asia/Singapore','Europe/Berlin','America/New_York','Pacific/Honolulu','UTC','Etc/GMT+8','unknown','__proto__']){
    assert.equal(southernZone(zone),false,zone);
  }
  for(const zone of ['Australia/Perth','Australia/Sydney','Pacific/Auckland','America/Argentina/Buenos_Aires','America/Buenos_Aires','America/Santiago','America/Sao_Paulo','Africa/Johannesburg','Asia/Jakarta','Pacific/Fiji','Indian/Mauritius']){
    assert.equal(southernZone(zone),true,zone);
  }
  const north='winter winter spring spring spring summer summer summer autumn autumn autumn winter'.split(' ');
  for(let month=0;month<12;month++){
    const date=new Date(2028,month,1);
    assert.equal(localSeason(date,'Asia/Shanghai'),north[month]);
    assert.equal(localSeason(date,'Australia/Perth'),north[(month+6)%12]);
    assert.equal(localSeason(new Date(date-1),'Asia/Shanghai'),north[(month+11)%12]);
  }
  const defaultZone=vm.runInNewContext(calendar+'\nlocalSeason',{Intl:{DateTimeFormat(){throw Error('unavailable')}}});
  assert.equal(defaultZone(new Date(2028,1,29)),'winter');
});

test('manual and static preferences persist across months and hemispheres',()=>{
  for(const choice of ['spring','summer','autumn','winter','newyear','off']){
    for(const still of [true,false]){
      const pref=scenePreference((still?'still:':'')+choice);
      assert.deepEqual({...pref},{choice,still});
      for(const zone of ['Asia/Shanghai','Australia/Perth'])for(let m=0;m<12;m++){
        assert.equal(resolveScene(pref,new Date(2027,m,1),zone).scene,choice);
      }
    }
  }
  for(const key of [null,undefined,[],{},'snow','bad','still:bad','false','',42]){
    assert.deepEqual({...scenePreference(key)},{choice:'auto',still:false});
  }
  assert.deepEqual({...scenePreference('still')},{choice:'winter',still:true});
  assert.deepEqual({...scenePreference('snow-after-2026')},{choice:'winter',still:false});
  assert.equal(resolveScene(scenePreference('auto'),new Date(2026,11,20),'Asia/Shanghai').hat,'snow');
  assert.equal(resolveScene(scenePreference('auto'),new Date(2026,11,20),'Pacific/Auckland').hat,'off');
  assert.equal(resolveScene(scenePreference('still:auto'),new Date(2027,2,2),'Asia/Shanghai').scene,'spring');
});

test('The greeting and decorations are self-contained and independent of the chat and profile services', () => {
  const holiday = source.slice(source.indexOf('function southernZone('),source.indexOf('  function setHelperLocale(locale) {'));
  assert.ok(holiday.includes('spga:christmas:greeting-2026'));
  assert.ok(holiday.includes('spga:newyear:greeting-2027'));
  assert.match(holiday,/Happy 2027!/);
  assert.match(holiday,/2027，新年快乐！/);
  assert.match(holiday,/圣诞快乐！/);
  assert.match(holiday,/Merry Christmas!/);
  assert.doesNotMatch(holiday,/fetch\(|XMLHttpRequest|GM_xmlhttpRequest|\.send\(|sendBeacon|geolocation|unsafeWindow|localStorage|sessionStorage|innerText|setInterval\(|https?:\/\/(?!www\.w3\.org\/)/);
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
