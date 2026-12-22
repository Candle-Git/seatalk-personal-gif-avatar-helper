// Shared markup for the isolated userscript panel and both page-realm views.
function helperNavigation(current, locale) {
  const en = locale === 'en';
  const nav = document.createElement('nav');
  nav.className = 'workspace-tabs st-tabs';
  nav.setAttribute('aria-label', en ? 'Helper tools' : '助手功能');
  for (const [view, icon, zh, english] of [
    ['quick', 'send', '快选', 'Quick'],
    ['manage', 'grid', '我的表情', 'My stickers'],
    ['avatar', 'avatar', '头像工坊', 'Avatars'],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.view = view;
    if (view === 'manage') button.id = 'manage';
    if (view === 'avatar') button.id = 'backAvatar';
    const label = en ? english : zh;
    button.title = label;
    button.setAttribute('aria-label', label);
    if (current === view) button.setAttribute('aria-current', 'page');
    button.innerHTML = stickerIcon(icon);
    button.append(document.createTextNode(label));
    nav.append(button);
  }
  return nav;
}
function festiveBadge(image){
  const wrap=document.createElement('span');
  wrap.style.cssText='display:block;position:relative;flex:none;width:28px;height:28px;pointer-events:none';
  image.style.cssText='display:block;object-fit:contain;width:100%;height:100%;pointer-events:none';
  const hat=document.createElement('span');
  hat.setAttribute('aria-hidden','true');
  hat.style.cssText='position:absolute;inset:-18.75% 0 0;pointer-events:none;background:var(--spga-hat,none) center/contain no-repeat';
  wrap.append(image,hat);
  return wrap;
}
function addHelperSeal(bar) {
  const src = document.querySelector('#spga-quick-toggle img')?.getAttribute('src');
  if (!src?.startsWith('data:image/png;base64,')) return;
  const seal = document.createElement('img');
  seal.src = src;
  seal.alt = '';
  seal.draggable = false;
  const decorated = festiveBadge(seal);
  decorated.className = 'st-seal';
  bar.prepend(decorated);
}

// Same controls and status in both shadow roots and the standalone avatar window.
function helperHeader(bar,version,onSettings) {
  const controls=bar.querySelector('.st-controls');
  let settings=controls.querySelector('#settingsOpen');
  if (!settings) {
    settings=document.createElement('button');
    settings.type='button';
    settings.innerHTML=stickerIcon('settings');
  }
  controls.querySelector('.st-close').before(settings);
  settings.classList.add('st-settings');
  settings.onclick=()=>onSettings('general');
  const badge=document.createElement('button');
  badge.type='button';
  badge.className='st-version';
  badge.textContent='v'+version;
  badge.onclick=()=>onSettings('about');
  bar.querySelector('.st-brand').after(badge);
  return {badge,settings};
}
function paintHelperHeader(bar,locale) {
  const en=locale==='en', settings=bar.querySelector('.st-settings'), badge=bar.querySelector('.st-version');
  const update=document.getElementById('seatalk-personal-gif-avatar-panel')?.dataset.update;
  const text=update ? (en ? 'New version available' : '发现新版本')+' · v'+update : (en?'About and updates':'关于与更新');
  const label=(en?'Settings':'设置')+(update?' · '+text:'');
  settings.title=label;settings.setAttribute('aria-label',label);
  badge.title=text;badge.setAttribute('aria-label',badge.textContent+' · '+text);
  bar.toggleAttribute('data-update',Boolean(update));
}
