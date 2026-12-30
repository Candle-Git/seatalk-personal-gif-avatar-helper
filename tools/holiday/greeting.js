// The card owns no account state. It uses a different key than the update
// hint so an upgrade to a later patch cannot replay this year's greeting.
function greetingSeason(now=Date.now()){
  if(now<new Date(2026,11,1).getTime())return '';
  if(now<new Date(2027,0,1).getTime())return 'christmas';
  return now<new Date(2027,0,4).getTime()?'newyear':'';
}
function startHolidayEdition(getLocale) {
  const setting = 'spga:scenes:appearance-v1';
  installHolidayScene({
    getMode: () => GM_getValue(setting, GM_getValue('spga:christmas:appearance-v1', '')),
    saveMode: mode => GM_setValue(setting, mode),
  });
  const season=greetingSeason(),year=season==='newyear';
  const seen=year?'spga:newyear:greeting-2027':'spga:christmas:greeting-2026';
  if (!season || window.top !== window.self || GM_getValue(seen, false) !== false) return;
  if(document.documentElement.dataset.spgaScene==='off')return;
  const id = 'spga-holiday-greeting';
  let done = false, waiting = false, host, dialog, releaseLock, expiry;
  function finish() {
    if (done) return;
    done = true;clearTimeout(expiry);
    window.removeEventListener('spga:winter-state', checkSeason);
    document.removeEventListener('visibilitychange', checkSeason);
    window.removeEventListener('spga:legacy-conflict', finish);
    window.removeEventListener('pagehide', onLeave);
    document.removeEventListener('keydown', onInput, true);
    document.removeEventListener('pointerdown', onInput, true);
    if (dialog?.open) dialog.close();
    host?.remove();
    host = dialog = null;
    releaseLock?.();
    window.dispatchEvent(new Event('spga:greeting-closed'));
  }
  function checkSeason() {
    if (greetingSeason()!==season || document.documentElement.dataset.spgaScene==='off')return finish();
    if(!done){
      clearTimeout(expiry);
      expiry=setTimeout(checkSeason,Math.min(3600000,Math.max(1,new Date(2027,0,year?4:1).getTime()-Date.now())));
    }
  }
  function onLeave(event) {
    if (!event.persisted || host) finish();
  }
  // Never steal the next keystroke from someone who has begun using the app.
  function onInput(event) {
    if (!host && event.isTrusted && event.target?.closest?.('#root .home-main-window')) finish();
  }
  function present(home) {
    if (done) return;
    if (document.hidden || document.fullscreenElement || !home.isConnected ||
        !home.getClientRects().length || !home.matches('#root .home-main-window')) {
      waiting = false;
      return;
    }
    const busy = [...document.querySelectorAll('dialog[open], [aria-modal="true"]')].some(node =>
      node.getClientRects().length && !node.closest('[hidden],[aria-hidden="true"]') &&
      (!node.checkVisibility || node.checkVisibility({visibilityProperty:true,opacityProperty:true})));
    if (busy || greetingSeason()!==season || GM_getValue(seen, false) !== false ||
        document.querySelector('#'+id+', #spga-avatar-workshop, #st-quick-stickers, #spga-install-help')) {
      finish();
      return;
    }
    host = document.createElement('div');
    host.id = id;
    const root = host.attachShadow({mode:'open'});
    // Static illustration and styles only. No remote images or page strings.
    root.innerHTML = "%%GREETING_CARD%%";
    dialog = root.querySelector('dialog');
    const en = getLocale() === 'en';
    dialog.lang = en ? 'en' : 'zh-CN';
    if(year)dialog.classList.add('newyear');
    if (document.documentElement.hasAttribute('data-spga-scene-still') || (!year && document.documentElement.dataset.spgaChristmas !== 'snow')) dialog.classList.add('still');
    const accept = root.querySelector('.accept'), close = root.querySelector('.close');
    root.querySelector('h2').textContent = year ? (en?'Happy 2027!':'2027，新年快乐！') : en ? 'Merry Christmas!' : '圣诞快乐！';
    root.querySelector('p').textContent = year
      ? (en?'May your days be bright and your group chats quiet.':'愿新的一年，好消息多一点，\n工作群安静一点。')
      : en
      ? 'A little star for you. May your chats be full of good news.'
      : '送你一颗小星星，愿你总能收到好消息。';
    root.querySelector('.signature').textContent =
      (en ? 'SeaTalk Sticker Helper' : 'SeaTalk 表情助手') + '  ·  v' + SCRIPT_VERSION;
    accept.querySelector('span').textContent = en ? 'Thank you!' : '收下祝福';
    close.setAttribute('aria-label', en ? 'Close' : '关闭');
    const sky = root.querySelector('.flurries');
    for (let i = 0; i < 26; i++) {
      const flake = document.createElement('i');
      flake.style.cssText = 'left:' + ((i * 37 + 7) % 100) + '%;--r:' + (2 + i % 4) +
        'px;animation-duration:' + (3.7 + (i % 8) * .51) + 's;animation-delay:-' + (.29 * i) + 's';
      sky.append(flake);
    }
    const dismiss = event => {
      event.stopPropagation();
      event.preventDefault();
      finish();
    };
    for (const button of [accept, close]) button.addEventListener('click', dismiss);
    dialog.addEventListener('cancel', dismiss);
    dialog.addEventListener('close', finish);
    dialog.addEventListener('click', event => {
      event.stopPropagation();
      if (event.target === dialog) dismiss(event);
    });
    dialog.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Escape') dismiss(event);
    });
    document.body.append(host);
    dialog.showModal();
    accept.focus({preventScroll:true});
    // Count an actual display, not just script startup or a hidden login tab.
    if (dialog.open && host.isConnected) {
      try { GM_setValue(seen, true); } catch (_) { /* Once in this document. */ }
    }
  }
  function offer(home) {
    if (done) return false;
    if (host && (!host.isConnected || (!home && !document.hidden))) finish();
    if (done || waiting || !home || document.hidden || document.fullscreenElement) return !done && waiting;
    waiting = true;
    try {
      // Hold the lock until dismissal. A second tab must not queue a second card.
      if (navigator.locks?.request) {
        void navigator.locks.request(seen, {ifAvailable:true}, lock => {
          if (!lock) return finish();
          present(home);
          if (host && !done) return new Promise(resolve => { releaseLock = resolve; });
        }).catch(finish);
      } else present(home);
    } catch (_) { finish(); }
    return !done && waiting;
  }
  window.addEventListener('spga:winter-state', checkSeason);
  document.addEventListener('visibilitychange', checkSeason);
  checkSeason();
  window.addEventListener('spga:legacy-conflict', finish);
  window.addEventListener('pagehide', onLeave);
  document.addEventListener('keydown', onInput, true);
  document.addEventListener('pointerdown', onInput, true);
  return {offer, pending: () => !done};
}
