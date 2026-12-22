import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAvatarReceipt } from '../tools/studio/receipt.js';

// A hand-built two-frame, black/white 1x1 GIF. No images or network required.
const frame = pixel => [0x21,0xf9,4,0,6,0,0,0, 0x2c,0,0,0,0,1,0,1,0,0, 2,2,pixel,1,0];
const gif = () => Uint8Array.from([...Buffer.from('GIF89a'),1,0,1,0,0x80,0,0,
  0,0,0,255,255,255,...frame(0x44),...frame(0x4c),0x3b]);
const id = (n, type = 'b0705') => String(n).repeat(33) + type + '0'.repeat(26);
const old = id(1), fresh = id(2), unrelated = id(3, 'b0701'), image = id(4, 'b0101');
const full = (...ids) => ({ complete: true, ids });
const meta = { verified: true, animated: true, format: 'gif', frameCount: 2 };
const next = () => new Promise(resolve => setImmediate(resolve));

function fixture(options) {
  const data = {
    account: 7, active: true, profile: { name: 'test', avatar: 'previous' },
    before: full(old), after: full(old, fresh), bytes: new Map([[fresh, gif()]]),
    input: { confirmed: true, account: 7, original: gif() },
    stages: [], calls: [], adds: [], updates: [], reads: []
  };
  const a = {
    accountId: () => data.account, active: () => data.active, detect: () => meta,
    onStage: value => data.stages.push(value),
    profile: async ctx => { data.calls.push('profile'); data.ctx = ctx; return data.profile; },
    favorites: async () => { data.calls.push('favorites'); return data.before; },
    addGif: async (bytes,ctx) => { data.adds.push(bytes); data.ctx = ctx; return true; },
    afterFavorites: async prior => { data.prior = prior; return data.after; },
    readOriginal: async key => { data.reads.push(key); return data.bytes.get(key); },
    applyAvatar: async (key,ctx) => {
      data.updates.push(key);
      data.beforeWrite = { active: ctx.active(), account: ctx.account, profile: ctx.profile };
      return true;
    }
  };
  const receipt = createAvatarReceipt(a, options);
  return Object.assign(data, { a, receipt, start: () => receipt.start(data.input) });
}

test('one explicit confirmation, stable copies, exact new match anywhere, then one avatar update', async () => {
  const f = fixture();
  const different = gif(); different[14] ^= 1;
  f.bytes.set(unrelated, different);
  f.after = full(image, old, fresh, unrelated);
  const outcome = f.start();
  f.input.original.fill(0);
  const r = await outcome;
  assert.deepEqual(r, { status: 'applied', stage: 'apply', id: fresh, addAttempted: true, applyAttempted: true });
  assert.deepEqual(f.calls, ['profile','favorites','profile']);
  assert.deepEqual(f.stages, ['validate','snapshot','add','wait','verify','recheck','apply']);
  assert.deepEqual(f.prior, [old]); assert.ok(Object.isFrozen(f.prior));
  assert.deepEqual(f.adds, [gif()]);
  assert.deepEqual(f.reads, [fresh, unrelated]);
  assert.deepEqual(f.updates, [fresh]);
  assert.deepEqual(f.beforeWrite, { active: true, account: 7, profile: f.profile });
  assert.ok(Object.isFrozen(f.beforeWrite.profile));
  assert.equal(f.ctx.active(), false);
  assert.equal((await f.start()).reason, 'expired');
  assert.equal(f.adds.length, 1);
});

test('accepts b0701 and compares the whole file, including interior bytes', async () => {
  const f = fixture();
  const other = gif(); other[Math.floor(other.length / 2)] ^= 1;
  f.after = full(fresh, unrelated, old);
  f.bytes.set(fresh, other); f.bytes.set(unrelated, gif());
  assert.equal((await f.start()).id, unrelated);
  assert.deepEqual(f.updates, [unrelated]);
});

test('unconfirmed calls, missing identity and invalid images cause no reads or writes', async () => {
  for (const [change, reason] of [
    [f => { f.input.confirmed = 1; }, 'unconfirmed'],
    [f => { f.input.account = 0; }, 'invalid-input'],
    [f => { f.active = 1; }, 'context-changed'],
    [f => { f.account = 8; }, 'context-changed'],
    [f => { f.a.accountId = () => { throw Error(); }; }, 'context-changed'],
    [f => { f.input.original = new Uint8Array(2000000); }, 'invalid-input'],
    [f => { f.input.original = new Uint8Array(13); }, 'invalid-input'],
    [f => { f.input.original[6] = 2; }, 'invalid-gif'],
    [f => { f.input.original[0] = 0; }, 'invalid-gif'],
    [f => { f.input.original = gif().slice(0,-1); }, 'invalid-gif'],
    ...[{verified:false}, {animated:false}, {frameCount:1}, {format:'webp'}].map(bad =>
      [f => { f.a.detect = () => ({ ...meta, ...bad }); }, 'invalid-gif'])
  ]) {
    const f = fixture(); change(f);
    assert.equal((await f.start()).reason, reason);
    assert.deepEqual([f.calls, f.adds, f.updates], [[],[],[]]);
  }
});

test('only complete, unique snapshots qualify and existing IDs never count as new', async () => {
  for (const [key,list,reason] of [
    ['before', null, 'incomplete'], ['before', { ids:[old] }, 'incomplete'],
    ['before', { complete: true, ids: Array(1) }, 'incomplete'],
    ['before', full(old,old), 'incomplete'], ['before', full(1), 'incomplete'],
    ['after', full(fresh), 'incomplete'], ['after', full(old,fresh,fresh), 'incomplete'],
    ['after', { complete:false, ids:[old,fresh] }, 'incomplete'],
    ['after', full(old), 'not-found'], ['after', full(old,image,fresh + '_600'), 'not-found']
  ]) {
    const f = fixture(); f[key] = list;
    const r = await f.start();
    assert.equal(r.reason, reason);
    assert.equal(f.adds.length, key === 'before' ? 0 : 1);
    assert.deepEqual([f.reads, f.updates], [[],[]]);
  }
});

test('changed, missing, ambiguous or partially unreadable new originals never update', async () => {
  for (const [change, reason] of [
    [f => { f.bytes.get(fresh)[26] ^= 1; }, 'not-found'],
    [f => { f.bytes.set(fresh, gif().subarray(1)); }, 'not-found'],
    [f => { f.bytes.delete(fresh); }, 'unverified'],
    [f => { f.after = full(old,fresh,unrelated); }, 'unverified'],
    [f => { f.after = full(old,fresh,unrelated); f.bytes.set(unrelated, gif()); }, 'ambiguous']
  ]) {
    const f = fixture(); change(f);
    assert.equal((await f.start()).reason, reason);
    assert.deepEqual(f.updates, []);
  }
});

test('missing profile and in-place edits to either name or avatar block the write', async () => {
  for (const field of ['name','avatar',null]) {
    const f = fixture();
    if (!field) f.profile = null;
    else f.a.readOriginal = async () => { f.profile[field] = 'changed'; return gif(); };
    const r = await f.start();
    assert.equal(r.reason, field ? 'profile-changed' : 'profile-unavailable');
    assert.equal(f.adds.length, field ? 1 : 0);
    assert.deepEqual(f.updates, []);
  }
});

test('account or preview changes invalidate every awaited step and every stage callback', async () => {
  for (const step of ['profile','favorites','addGif','afterFavorites','readOriginal','applyAvatar']) {
    const f = fixture(), orig = f.a[step];
    f.a[step] = async (...args) => { const value = await orig(...args); f.account++; return value; };
    const r = await f.start();
    assert.equal(r.reason, 'context-changed', step);
    assert.equal(r.applyAttempted, step === 'applyAvatar');
    assert.equal(f.adds.length, ['profile','favorites'].includes(step) ? 0 : 1);
    assert.equal(f.updates.length, step === 'applyAvatar' ? 1 : 0);
  }
  for (const stage of ['validate','snapshot','add','wait','verify','recheck','apply']) {
    const f = fixture();
    f.a.onStage = current => { if (current === stage) f.active = false; };
    assert.equal((await f.start()).reason, 'context-changed', stage);
    assert.deepEqual(f.updates, []);
  }
});

test('duplicate clicks invalidate the original operation, with no retry even after late completion', async () => {
  const f = fixture();
  const first = f.start(), second = f.start();
  assert.equal((await first).reason, 'duplicate');
  assert.equal((await second).reason, 'duplicate');
  await next();
  assert.equal((await f.start()).reason, 'expired');
  assert.deepEqual([f.adds, f.updates], [[],[]]);
});

test('cancel before start or during native work permanently invalidates the receipt', async () => {
  const early = fixture(); early.receipt.cancel();
  assert.equal((await early.start()).reason, 'expired');
  for (const step of ['addGif','afterFavorites','readOriginal','applyAvatar']) {
    const f = fixture(); let release;
    f.a[step] = () => new Promise(resolve => { release = resolve; });
    const pending = f.start();
    await next();
    f.receipt.cancel();
    const r = await pending;
    assert.equal(r.reason, 'cancelled');
    assert.ok(r.addAttempted && f.ctx.signal.aborted);
    assert.equal(r.applyAttempted, step === 'applyAvatar');
    release(step === 'afterFavorites' ? f.after : step === 'readOriginal' ? gif() : true);
    await next();
    assert.equal(f.ctx.active(), false);
    assert.deepEqual(f.updates, []);
  }
});

test('timeout resolves independently of an unresponsive adapter', async () => {
  const f = fixture({ timeoutMs: 35 });
  f.a.afterFavorites = () => new Promise(() => {});
  const r = await f.start();
  assert.deepEqual(r, { status:'stop', stage:'wait', reason:'timeout', addAttempted:true, applyAttempted:false });
  assert.equal(f.ctx.signal.reason, 'timeout');
  assert.deepEqual(f.updates, []);
});

test('unconfirmed or rejected writes are reported without retry, rollback or raw errors', async () => {
  for (const step of ['addGif','applyAvatar']) {
    for (const fail of [false,true]) {
      const f = fixture(); let attempts = 0;
      f.a[step] = async () => { attempts++; if (fail) throw Error('sensitive'); return undefined; };
      const r = await f.start();
      assert.equal(r.reason, step === 'addGif' ? 'add-unknown' : 'apply-unknown');
      assert.equal(r.applyAttempted, step === 'applyAvatar');
      assert.equal(JSON.stringify(r).includes('sensitive'), false);
      assert.equal((await f.start()).reason, 'expired');
      assert.equal(attempts, 1);
    }
  }
});

test('duplicate after one native action aborts the wait, with no second add or subsequent write', async () => {
  const f = fixture();
  let release;
  f.a.afterFavorites = () => new Promise(resolve => { release = resolve; });
  const pending = f.start();
  await next();
  assert.equal((await f.start()).reason, 'duplicate');
  assert.equal((await pending).reason, 'duplicate');
  release(f.after);
  await next();
  assert.equal(f.adds.length, 1);
  assert.ok(f.ctx.signal.aborted);
  assert.deepEqual([f.reads, f.updates], [[],[]]);
});

test('inactive epoch observed inside a delayed adapter cannot be revived by switching back', async () => {
  const f = fixture();
  f.a.afterFavorites = async (ids, ctx) => {
    f.account = 8;
    const allowed = ctx.active();
    f.account = 7;
    return allowed ? f.after : full(...ids);
  };
  assert.equal((await f.start()).reason, 'context-changed');
  await next();
  assert.equal(f.ctx.active(), false);
  assert.deepEqual(f.updates, []);
});
