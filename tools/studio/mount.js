// The host calls refresh(panel) on profile, account and layout changes, and
// dispose() on close. No page-wide observer or implicit account detection.
const marker = 'data-spga-avatar-studio';

function only(parent, selector) {
  const matches = parent?.querySelectorAll(selector);
  return matches?.length === 1 ? matches[0] : null;
}

function findSlot(panel, isOwnProfile) {
  if (!panel?.isConnected || !panel.matches('.seatalk-profile-panel-container')) return null;
  // Require an affirmative synchronous answer. Unknown, stale and async
  // answers are never permission to mount.
  try { if (isOwnProfile(panel) !== true) return null; }
  catch { return null; }
  const top = only(panel, ':scope > .seatalk-profile-panel-top-container');
  if (!only(top, ':scope > .seatalk-profile-panel-avatar label > input[type="file"]')) return null;
  return only(top, ':scope > .seatalk-profile-panel-top-left-container > .seatalk-profile-panel-icons');
}

function buttonWidth(slot, button) {
  const view = slot.ownerDocument.defaultView;
  const style = view.getComputedStyle(slot);
  const px = value => parseFloat(value) || 0;
  const gap = Math.max(12, px(style.columnGap));
  let free = slot.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
  for (const child of slot.children) {
    if (child === button) continue;
    const width = child.getBoundingClientRect().width;
    if (!width) continue;
    const s = view.getComputedStyle(child);
    free -= width + gap + px(s.marginLeft) + px(s.marginRight);
  }
  return free >= 80 ? 80 : free >= 24 ? 24 : 0;
}

export function createAvatarStudioMount({ isOwnProfile, onOpen } = {}) {
  if (typeof isOwnProfile !== 'function' || typeof onOpen !== 'function') {
    throw new TypeError('isOwnProfile and onOpen are required');
  }
  let button = null;

  function dispose() {
    if (!button) return;
    button.removeEventListener('click', open);
    button.remove();
    button = null;
  }

  function open(event) {
    const current = event.currentTarget;
    if (!event.isTrusted || current !== button) return;
    event.stopPropagation();
    const panel = current.closest('.seatalk-profile-panel-container');
    const slot = findSlot(panel, isOwnProfile);
    if (!slot || slot !== current.parentElement || !buttonWidth(slot, current)) return dispose();
    onOpen();
  }

  function refresh(panel) {
    const slot = findSlot(panel, isOwnProfile);
    if (button?.parentElement !== slot) dispose();
    if (!slot || Array.from(slot.querySelectorAll('[' + marker + ']')).some(el => el !== button)) {
      dispose();
      return 'hidden';
    }
    const width = buttonWidth(slot, button);
    if (!width) {
      dispose();
      return 'hidden';
    }
    if (!button) {
      button = slot.ownerDocument.createElement('button');
      button.type = 'button';
      button.setAttribute(marker, '');
      button.setAttribute('aria-label', '头像工坊');
      button.title = '头像工坊 · 本机制作';
      button.style.cssText = 'box-sizing:border-box;flex:none;height:24px;padding:0;margin:0;border:0;' +
        'border-radius:6px;background:#e7f2ff;color:#145bb3;font:500 13px/24px sans-serif;' +
        'text-align:center;white-space:nowrap;cursor:pointer';
      button.addEventListener('click', open);
    }
    button.style.width = width + 'px';
    button.textContent = width === 80 ? '✦ 工坊' : '✦';
    if (button.parentElement !== slot) slot.prepend(button);
    return width === 80 ? 'full' : 'compact';
  }

  return { refresh, dispose };
}
