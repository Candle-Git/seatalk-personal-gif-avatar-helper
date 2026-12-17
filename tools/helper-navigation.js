// Shared markup for the isolated userscript panel and both page-realm views.
function helperNavigation(current, locale) {
  const en = locale === 'en';
  const nav = document.createElement('nav');
  nav.className = 'workspace-tabs st-tabs';
  nav.setAttribute('aria-label', en ? 'Helper tools' : '助手功能');
  for (const [view, icon, zh, english] of [
    ['quick', 'send', '快选', 'Quick'],
    ['manage', 'grid', '我的表情', 'My stickers'],
    ['avatar', 'avatar', 'GIF 头像', 'GIF avatars'],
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
function addHelperSeal(bar) {
  const src = document.querySelector('#spga-quick-toggle img')?.getAttribute('src');
  if (!src?.startsWith('data:image/png;base64,')) return;
  const seal = document.createElement('img');
  seal.src = src;
  seal.alt = '';
  seal.draggable = false;
  seal.className = 'st-seal';
  bar.prepend(seal);
}
