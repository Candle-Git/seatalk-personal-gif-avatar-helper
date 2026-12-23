// Only the userscript realm can write the check timestamp or request the fixed metadata URL.
const UPDATE_CHECK_KEY = 'spga:588931:version-check:1';
const UPDATE_SKIP_KEY = 'spga:588931:skip';
const UPDATE_PERIOD = 24 * 60 * 60 * 1000;
const UPDATE_META = 'https://update.greasyfork.org/scripts/588931/SeaTalk%20Sticker%20Helper.meta.js';
const stableVersion = value => typeof value === 'string' && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(value);
function newerStableRelease(remote, installed) {
  if (!stableVersion(remote) || !/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i.test(installed)) return false;
  const a = remote.split('.').map(Number), b = installed.split('-')[0].split('.').map(Number);
  for (let n = 0; n < 3; n++) if (a[n] !== b[n]) return a[n] > b[n];
  return installed.includes('-');
}
function readReleaseMetadata(text) {
  if (typeof text !== 'string' || text.length > 16384 || !text.startsWith('// ==UserScript==') ||
      !text.trimEnd().endsWith('// ==/UserScript==')) return '';
  function field(key) {
    const lines = [...text.matchAll(new RegExp('^//[ \\t]+@'+key+'[ \\t]+([^\\r\\n]+)', 'gm'))];
    return lines.length === 1 ? lines[0][1].trim() : '';
  }
  const version = field('version');
  return field('name') === 'SeaTalk 表情助手' && field('namespace') === 'https://seatalkweb.com/' && stableVersion(version) ? version : '';
}
function readCheck() {
  const value = GM_getValue(UPDATE_CHECK_KEY, null);
  return Number.isSafeInteger(value?.at) && value.at > 0 ? value : null;
}
async function refreshRelease() {
  const run = async () => {
    const now = Date.now(), previous = readCheck();
    if (previous && previous.at <= now && now - previous.at < UPDATE_PERIOD) return;
    // Reserve the window before networking. A timeout, crash or another tab must not cause retries.
    const entry = {at:now, version:'', failed:true};
    GM_setValue(UPDATE_CHECK_KEY, entry);
    if (readCheck()?.at !== now) return;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(UPDATE_META, {cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer',
        redirect:'error', signal:controller.signal});
      if (!response.ok || Number(response.headers.get('content-length')) > 16384) return;
      const version = readReleaseMetadata(await response.text());
      if (version) GM_setValue(UPDATE_CHECK_KEY, {at:now,version,failed:false});
    } finally { clearTimeout(timer); }
  };
  // Requests from independent SeaTalk tabs share this origin-scoped lock.
  if (navigator.locks?.request) await navigator.locks.request(UPDATE_CHECK_KEY, run);
}
function publishVersionState() {
  const panel = document.getElementById(PANEL_ID);
  if (!panel) return;
  try {
    const entry = readCheck();
    // After an upgrade the shared daily entry may still describe the old
    // installation. A lower response can also come from a lagging mirror.
    // Neither proves which version is public now. Keep the daily limit.
    const age = entry ? Date.now()-entry.at : -1;
    const fresh = age>=0 && age<UPDATE_PERIOD;
    const version = fresh && !entry.failed && stableVersion(entry.version) ? entry.version : '';
    const release = newerStableRelease(version,SCRIPT_VERSION) ? version : '';
    panel.dataset.update = release && GM_getValue(UPDATE_SKIP_KEY,'') !== release ? release : '';
    panel.dataset.checked = release ? 'newer' : version===SCRIPT_VERSION ? 'current' :
      fresh && entry.failed ? 'failed' : SCRIPT_VERSION.includes('-') ? 'preview' :
      version ? 'pending' : 'unknown';
    panel.dataset.available = release;
    panel.dataset.publicVersion = release || (version===SCRIPT_VERSION ? version : '');
    const anchor=document.getElementById('spga-quick-toggle');
    if (anchor) anchor.toggleAttribute('data-update', Boolean(panel.dataset.update));
    window.dispatchEvent(new Event('spga:version-status'));
  } catch (_) { /* Settings and the manual link remain usable without persistent storage. */ }
}
function startVersionNotice() {
  publishVersionState();
  // Never stall first paint, and never periodically poll an idle chat.
  if (location.protocol === 'https:' && window.top === window.self)
    void refreshRelease().catch(()=>{}).finally(publishVersionState);
}
function offerInstallHelp(conflict = false) {
  const id='spga-install-help';
  if (document.getElementById(id)) return;
  const bar=document.createElement('aside');
  bar.id=id; bar.setAttribute('role','status');
  bar.style.cssText='position:fixed;right:16px;top:16px;z-index:2147483647;border:1px solid #d0deea;max-width:min(360px,90vw);box-sizing:border-box;padding:14px 16px;background:white;color:#18324c;font:14px/1.5 system-ui;border-radius:12px;box-shadow:0 8px 32px #19305230';
  const title=document.createElement('strong'), message=document.createElement('p'), link=document.createElement('a'), close=document.createElement('button');
  title.textContent=conflict?groupText('检测到多个助手版本','Multiple helpers detected'):groupText('SeaTalk 表情助手','SeaTalk Sticker Helper')+' · v'+SCRIPT_VERSION;
  message.textContent=conflict?groupText('请在油猴中仅启用最新版，保存草稿后刷新。删除旧副本前请先备份备注和分组。','Keep only the latest copy enabled in Tampermonkey. Save drafts and reload. Back up your notes and groups before removing older copies.')
    :groupText('在聊天输入框旁找小海豹。更新后请保存草稿并刷新页面。','Look for the seal beside the chat input. Save your drafts and reload after updating.');
  link.href=groupText('https://greasyfork.org/zh-CN/scripts/588931','https://greasyfork.org/en/scripts/588931');
  link.target='_blank'; link.rel='noopener noreferrer'; link.textContent=groupText('前往原脚本页面','Open original listing');
  close.type='button'; close.textContent=groupText('关闭','Close'); close.style.cssText='float:right;color:white;background:#c62828;padding:3px 10px;border:0;border-radius:6px;cursor:pointer';
  close.onclick=()=>bar.remove();
  bar.append(title,message,link,close);document.body.append(bar);
}
function claimHelperPage() {
  const previous = document.getElementById(PANEL_ID);
  if (previous || document.querySelector('#spga-quick-toggle,#st-favorites-curator,#seatalk-personal-gif-avatar-toggle')) {
    offerInstallHelp(true); return false;
  }
  if (typeof GM_registerMenuCommand === 'function') {
    try {
      GM_registerMenuCommand(groupText('表情助手 · 版本与更新','Sticker Helper · Version and updates')+' v'+SCRIPT_VERSION,
        () => offerInstallHelp(document.querySelectorAll('#spga-quick-toggle').length > 1));
    } catch (_) { /* Menu support is optional; the toolbar remains available. */ }
  }
  return true;
}
