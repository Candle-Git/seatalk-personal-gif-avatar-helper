// One receipt per confirmed preview. No automatic start, retries or cleanup
// writes. The host must bind active() to this specific preview/account epoch,
// cancel on changes, and independently guard every delayed native/API write.
export function createAvatarReceipt(adapters, { timeoutMs = 30000 } = {}) {
  const required = ['accountId', 'active', 'detect', 'profile', 'favorites',
    'addGif', 'afterFavorites', 'readOriginal', 'applyAvatar'];
  if (required.some(key => typeof adapters?.[key] !== 'function') ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) {
    throw new TypeError('invalid-receipt-configuration');
  }
  const supported = id => /^[A-Za-z0-9]{64}$/.test(id) &&
    ['b0701', 'b0705'].includes(id.slice(33, 38));
  function snapshot(list) {
    if (list?.complete !== true || !Array.isArray(list.ids)) return null;
    // Copy first so sparse arrays, duplicate entries and live list mutations
    // cannot conceal an unknown candidate.
    const ids = [...list.ids];
    if (ids.some(id => typeof id !== 'string' || !id.trim()) || new Set(ids).size !== ids.length) return null;
    return Object.freeze(ids);
  }
  const validProfile = p => typeof p?.name === 'string' && typeof p.avatar === 'string';
  const now = () => globalThis.performance?.now?.() ?? Date.now();
  let state = 'idle', stage = 'validate', timer, deadline, account, settle, controller;
  let source = null, addAttempted = false, applyAttempted = false;

  function result(reason, id) {
    return Object.freeze({ stage, addAttempted, applyAttempted,
      ...(reason ? { status: 'stop', reason } : { status: 'applied', id }) });
  }
  function finish(reason, id) {
    if (state !== 'running') return;
    state = 'done';
    clearTimeout(timer);
    source?.fill(0);
    source = null;
    // A cancelled write may already have reached the platform. Preserve
    // attempted flags even when the adapter never settles or settles late.
    if (reason) controller.abort(reason);
    settle(result(reason, id));
    settle = null;
  }
  function active() {
    if (state !== 'running') return false;
    if (now() >= deadline) { finish('timeout'); return false; }
    try {
      if (adapters.active() === true && adapters.accountId() === account) return state === 'running';
    } catch { /* fail closed */ }
    finish('context-changed');
    return false;
  }
  function advance(next) {
    if (!active()) return false;
    stage = next;
    adapters.onStage?.(stage);
    return active();
  }
  function animated(bytes) {
    const signature = String.fromCharCode(...bytes.subarray(0, 6));
    const width = bytes[6] + 256 * bytes[7], height = bytes[8] + 256 * bytes[9];
    if (!['GIF87a', 'GIF89a'].includes(signature) || !width || width !== height ||
        bytes[bytes.length - 1] !== 0x3b) return false;
    // Use the same animation detector as the existing helper.
    const info = adapters.detect(Uint8Array.from(bytes));
    return info?.verified === true && info.animated === true && info.format === 'gif' &&
      Number.isSafeInteger(info.frameCount) && info.frameCount >= 2;
  }

  async function run(input) {
    if (input?.confirmed !== true) return finish('unconfirmed');
    account = input.account;
    if (!Number.isSafeInteger(account) || account <= 0 || !(input.original instanceof Uint8Array) ||
        input.original.length < 14 || input.original.length >= 2000000) return finish('invalid-input');
    source = Uint8Array.from(input.original);
    input = null;
    if (!advance('validate')) return;
    if (!animated(source)) return finish('invalid-gif');

    if (!advance('snapshot')) return;
    const base = Object.freeze({ account, active, signal: controller.signal });
    const first = await adapters.profile(base);
    if (!active()) return;
    if (!validProfile(first)) return finish('profile-unavailable');
    const profile = Object.freeze({ name: first.name, avatar: first.avatar });
    const ctx = Object.freeze({ ...base, profile });
    const beforeList = await adapters.favorites(ctx);
    if (!active()) return;
    const prior = snapshot(beforeList);
    if (!prior) return finish('incomplete');
    const existing = new Set(prior);

    // addGif must resolve to true only after issuing one native GIF selection.
    // A dispatch is not proof of a successful addition.
    if (!advance('add')) return;
    addAttempted = true;
    const issued = await adapters.addGif(source.slice(), ctx);
    if (!active()) return;
    if (issued !== true) return finish('add-unknown');

    if (!advance('wait')) return;
    const afterList = await adapters.afterFavorites(prior, ctx);
    if (!active()) return;
    const after = snapshot(afterList);
    if (!after) return finish('incomplete');
    const current = new Set(after);
    if (prior.some(id => !current.has(id))) return finish('incomplete');

    if (!advance('verify')) return;
    let matched = null;
    for (const id of current) {
      if (existing.has(id) || !supported(id)) continue;
      if (!active()) return;
      const raw = await adapters.readOriginal(id, ctx);
      if (!active()) return;
      if (!(raw instanceof Uint8Array) || !raw.length) return finish('unverified');
      if (source.length !== raw.length || !source.every((value, i) => value === raw[i])) continue;
      if (matched) return finish('ambiguous');
      // Full byte equality also establishes identity with the verified animation.
      matched = id;
    }
    if (!matched) return finish('not-found');

    if (!advance('recheck')) return;
    const latest = await adapters.profile(ctx);
    if (!active()) return;
    if (!validProfile(latest)) return finish('profile-unavailable');
    if (latest.name !== profile.name || latest.avatar !== profile.avatar) return finish('profile-changed');

    // The existing personal updater must still enforce ctx.active() and
    // ctx.profile immediately before its own writes. Never infer a receipt
    // from dispatch, a changed URL, or a UI timeout.
    if (!advance('apply')) return;
    applyAttempted = true;
    const applied = await adapters.applyAvatar(matched, ctx);
    if (!active()) return;
    if (applied !== true) return finish('apply-unknown');
    finish(null, matched);
  }

  function start(input) {
    if (state !== 'idle') {
      const reason = state === 'running' ? 'duplicate' : 'expired';
      finish(reason);
      return Promise.resolve(result(reason));
    }
    state = 'running';
    controller = new AbortController();
    deadline = now() + timeoutMs;
    const outcome = new Promise(resolve => { settle = resolve; });
    timer = setTimeout(() => finish('timeout'), timeoutMs);
    run(input).catch(() => {
      if (!active()) return;
      if (applyAttempted) finish('apply-unknown');
      else if (stage === 'add' && addAttempted) finish('add-unknown');
      else finish('unavailable');
    });
    return outcome;
  }
  function cancel() {
    if (state === 'idle') state = 'done';
    else finish('cancelled');
  }
  return Object.freeze({ start, cancel });
}
