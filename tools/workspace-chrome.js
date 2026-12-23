  // One settings dialog. Quick and Avatars can open it without revealing the management grid.
  const chromeBar = $('#dragHandle');
  helperHeader(chromeBar,helperVersion,openSettings);
  function selectSettingsPane(section) {
    for (const btn of root.querySelectorAll('[data-section]')) btn.setAttribute('aria-pressed',String(btn.dataset.section===section));
    for (const pane of root.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane!==section;
    $('#personalImportConfirm').hidden=section!=='data' || $('#personalImportPanel').hidden;
    $('#personalSettings .dialog-body').scrollTop=0;
  }
  for(const btn of root.querySelectorAll('[data-section]')) btn.onclick=()=>selectSettingsPane(btn.dataset.section);
  function syncWinterSettings() {
    const selected = document.documentElement.dataset.spgaChristmas || 'off';
    for (const button of root.querySelectorAll('[data-spga-winter-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.spgaWinterMode === selected));
    }
    $('#winterHint').textContent = selected === 'newyear'
      ? ui('小海豹戴上皇冠，聊天窗口挂上彩灯。没有飘雪。','A crown for the seal and lights above the chat. No snow.')
      : selected === 'snow' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? ui('已跟随系统减少动态效果，暂停飘雪。', 'Snowfall paused to respect Reduce Motion.')
      : Date.now() < new Date(2027, 0, 1).getTime()
        ? ui('元旦零点自动停雪。只影响此浏览器。', 'Snowfall stops at local midnight on Jan 1. Only this browser changes.')
        : ui('仅影响此浏览器，不改变聊天或头像。', 'Only this browser changes. Chats and avatars are unaffected.');
  }
  window.addEventListener('spga:winter-state', syncWinterSettings);
  function syncChrome() {
    syncWinterSettings();
    paintHelperHeader(chromeBar,language.locale);
    quickView?.updateBar?.();
    const data=document.getElementById('seatalk-personal-gif-avatar-panel')?.dataset || {};
    const latest = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(data.available) ? data.available : '';
    let status=ui('查看公开版本','View public version');
    if (latest) status=(data.update===latest ? ui('发现新版本','New version') : ui('已忽略','Skipped'))+' v'+latest;
    else if (data.checked==='failed') status=ui('暂时无法检查，可手动查看。','Check unavailable. Open the listing to verify.');
    else if (data.checked==='current' && data.publicVersion===helperVersion) status=ui('已是最新版本','Up to date');
    else if (data.checked==='preview') status=ui('本地预览版','Preview build');
    else if (data.checked==='pending' || data.checked==='current') status=ui('已安装，等待下次检查','Installed · Next check pending');
    $('#versionStatus').textContent='v'+helperVersion+' · '+status;
    $('#updateListing').classList.toggle('st-available',!!data.update);
    $('#skipVersion').hidden=!latest || data.update!==latest;
    $('#updateListing').href=ui('https://greasyfork.org/zh-CN/scripts/588931','https://greasyfork.org/en/scripts/588931');
    for(const chip of root.querySelectorAll('[data-section=about]')) chip.toggleAttribute('data-update',!!data.update);
  }
  $('#skipVersion').onclick=()=>{
    window.dispatchEvent(new Event('spga:skip-release'));
    syncChrome();
  };
  window.addEventListener('spga:version-status',syncChrome);
  host.addEventListener('spga:settings',e=>openSettings(e.detail==='about'?'about':'general'));
  host.addEventListener('spga:upgrade-tip',()=>{
    if (!quickView) return;
    const node=document.createElement('span');
    node.setAttribute('role','status');node.className='st-upgrade-tip';
    node.textContent=ui('设置在右上角','Settings at top right');
    const picker=quickView.grid.getRootNode();
    picker.querySelector('#collect').before(node);
    picker.querySelector('.st-settings').classList.add('st-new-settings');
    setTimeout(()=>{node.remove();picker.querySelector('.st-settings').classList.remove('st-new-settings');},3000);
  });
  let openDiagnostics=false;
  $('#diagnosticsOpen').onclick=()=>{openDiagnostics=true;closeDialog($('#personalSettings'));};
  $('#personalSettings').addEventListener('close',()=>{
    if ($('#personalSettings').open) return;
    if(host.dataset.overlay) {
      delete host.dataset.overlay;
      if(host.dataset.open!=='true')host.style.display='none';
    }
    if(openDiagnostics) {
      openDiagnostics=false;
      if (busy()) return;
      if (quickView) closeQuickPicker();
      if (host.dataset.open==='true' && !hideWorkspace()) return;
      window.dispatchEvent(new Event('spga:avatar-diagnostics'));
    } else if (quickView) quickView.grid.getRootNode().querySelector('.st-settings')?.focus({preventScroll:true});
    else if(host.dataset.open!=='true')document.querySelector('.spga-open .st-settings')?.focus({preventScroll:true});
  });
  window.addEventListener('spga:legacy-conflict',()=>{
    studioView?.ui?.close();
    if (quickView) closeQuickPicker();
    if(host.dataset.open==='true') hideWorkspace();
  });
  // Keep fly-outs in the workspace so the browser's top layer is reserved for confirmations.
  const flyouts = [['#toolsToggle','#toolsPanel'],['#page','#jumpPanel'],['#moreActions','#selectionMenu']];
  function closeFlyouts(restore=false) {
    for(const [trigger,body] of flyouts) {
      if($(body).hidden) continue;
      $(body).hidden=true;$(trigger).setAttribute('aria-expanded','false');
      if (restore) $(trigger).focus({preventScroll:true});
    }
  }
  for (const [trigger,body] of flyouts) {
    const button=$(trigger), popup=$(body);
    button.onclick=()=>{
      const opening=popup.hidden;
      closeFlyouts();
      if (!opening) return;
      popup.hidden=false;button.setAttribute('aria-expanded','true');
      if (body==='#jumpPanel') { $('#jump').focus(); $('#jump').select(); }
      else popup.querySelector('select,button')?.focus({preventScroll:true});
    };
  }
  function closeOnOutside(event) {
    if(host.dataset.open!=='true')return;
    const path=event.composedPath();
    if(!flyouts.some(([trigger,body])=>path.includes($(trigger))||path.includes($(body))))closeFlyouts();
  }
  document.addEventListener('pointerdown',closeOnOutside,true);
  host.addEventListener('keydown',event=>{
    if (event.key!=='Escape'||!flyouts.some(([,body])=>!$(body).hidden)) return;
    event.stopImmediatePropagation();event.preventDefault();closeFlyouts(true);
  },true);
  $('#selectPageMenu').onclick=()=>{closeFlyouts();$('#selectPage').click();};
  $('#selectionMenu').addEventListener('click',()=>closeFlyouts());
  $('#toolsPanel').addEventListener('click',e=>{if (e.target.closest('#selectPage,#importOpen'))closeFlyouts();});
