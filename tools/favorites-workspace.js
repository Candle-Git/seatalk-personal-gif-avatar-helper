/* Integrated favorites window. Signed URLs and all workspace state stay in page memory. */
function launchFavoritesGallery(presets = [], initialLocale = 'zh', entry = 'manage', studioProfile = '', studioIntent = null, diagnosticEnvironment = {}) {
  /* STICKER_ICONS */
  const helperStyle = /* HELPER_STYLE */;
  /* FAVORITES_I18N */
  const language = createFavoritesLocalizer(initialLocale);
  const { ui, tr } = language;
  const helperVersion = /* HELPER_BUILD_VERSION */ "dev";
  /* PERSONAL_CORE */
  /* SEND_CORE */
  /* SHARE_HELPERS */
  /* WORKSPACE_ACCOUNT */
  /* FAVORITES_ACCOUNT_MODULE */
  const existing = document.getElementById('st-favorites-curator');
  if (existing && existing.dataset.helperVersion !== helperVersion) return {conflict:true};
  const workshop = entry === 'workshop' || entry === 'group-workshop';
  if (existing) {
    existing.__setLocale?.(initialLocale);
    if (workshop) existing.__openStudio?.(studioProfile, entry === 'group-workshop', studioIntent);
    else if (entry === 'quick') existing.__openQuick?.();
    else existing.__open?.();
    return { reopened: true };
  }
  const pickerSelector = '.sealabs-stickers-panel .sealabs-sticker, .sealabs-stickers-panel .sticker-wrapper';
  function readSource(element, requireActions = true) {
    let fiber = element?.[Object.keys(element).find(key => key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$'))];
    // DOM pointers can retain the previous React branch after a commit.
    const isCurrent = node => {
      let top = node;
      while (top?.return) top = top.return;
      return top?.stateNode?.current === top;
    };
    if (fiber?.alternate && !isCurrent(fiber) && isCurrent(fiber.alternate)) fiber = fiber.alternate;
    let list, actions;
    for (let count = 0; fiber && count < 24; count++, fiber = fiber.return) {
      const props = fiber.memoizedProps;
      if (props?.isCustomTab === true && Array.isArray(props.stickers)) list = props.stickers;
      if (props?.actions?.actionRemoveCustomStickers) actions = props.actions;
    }
    if (!list || requireActions && !actions) throw Error(tr('请先打开 SeaTalk 爱心收藏面板，再重新操作。'));
    return { list, actions };
  }
  const liveSource = (requireActions = true) => {
    const first = document.querySelector(pickerSelector);
    if (first) return readSource(first, requireActions);
    // An empty favorites tab has no sticker node. Look for its mounted container.
    const panel = document.querySelector('.sealabs-stickers-panel');
    for (const node of panel ? [panel, ...Array.from(panel.querySelectorAll('*')).slice(0, 80)] : []) {
      try { return readSource(node, requireActions); } catch (_) { /* Try the next mounted container. */ }
    }
    throw Error(tr('请先打开 SeaTalk 爱心收藏面板，再重新操作。'));
  };
  let mountedAtOpen = null;
  try { mountedAtOpen = liveSource(false).list; } catch (_) { /* The picker may be closed. */ }
  const source = mountedAtOpen || [];
  let favoritesRead = Boolean(mountedAtOpen);
  let captureActive = false;
  function isFavoritePreviewUrl(url, id) {
    const path = '/download/' + id;
    // Native signed URLs may use a suffix; fileUrl(id) may return the exact ID path.
    return url.protocol === 'https:' && url.hostname === 'f.haiserve.com' &&
      (url.pathname === path || url.pathname.startsWith(path + '_'));
  }
  const known = new Map(presets.map(item => [item.gifId, item.label]));
  const items = [], seen = new Set();
  for (const item of source) {
    if (typeof item.id !== 'string' || !/^[a-zA-Z0-9]{32,}$/.test(item.id) || seen.has(item.id)) continue;
    let url;
    try { url = new URL(item.url); } catch (_) { continue; }
    if (!isFavoritePreviewUrl(url, item.id)) continue;
    seen.add(item.id);
    const number = items.length + 1, providedName = known.get(item.id) || item.name;
    const generatedName = providedName ? null : ui(`收藏 ${number}`, `Favorite ${number}`);
    items.push({ gifId: item.id, url: url.href, label: String(providedName || generatedName).slice(0, 80),
      originalLabel: String(providedName || generatedName).slice(0,80), number, generatedName, existing: known.has(item.id), selected: false, animation: 'unknown' });
  }
  let sendingBusy = false, sendPreparing = false, metadataSaving = false, zoomItem = null;
  let scanning = false, scanCancelled = false, deleting = false, stop = false, deleteNeedsReview = false;
  let workspaceAccountCheck = null, workspaceAccountState = 'pending', workspaceFailure = '';
  const assertWorkspaceAccount = () => { if (!workspaceAccountCheck) throw Error(tr('当前账号尚未核对，请稍后重新打开。')); return workspaceAccountCheck(); };
  let page = 0, pending = [], selectedView = null, geometryCustom = false;
  let activeGroup = '', selectionAnchor = null, rubberBand = null, organizationDraft = null;
  const size = 48, activeRequests = new Set();
  const host = document.createElement('section'); host.id = 'st-favorites-curator';
  host.dataset.helperVersion=helperVersion;
  host.dataset.open = host.dataset.managed = String(entry !== 'quick' && !workshop);
  if (entry === 'quick' || workshop) host.style.display = 'none';
  host.dataset.locale = language.locale; host.lang = language.locale;
  host.setAttribute('aria-label', tr('SeaTalk 表情助手 · 我的表情'));
  const miniId = 'st-favorites-minimized';
  document.getElementById(miniId)?.remove();
  const mini = document.createElement('button'); mini.id = miniId; mini.hidden = true;
  mini.style.cssText = 'position:fixed;right:24px;bottom:24px;z-index:2147483647;border:0;border-radius:22px;background:#0866c6;color:#fff;padding:12px 18px;box-shadow:0 6px 24px #17203330;font:600 14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;cursor:pointer';
  const visibilityId = 'spga-workspace-visibility';
  let visibilityStyle = document.getElementById(visibilityId);
  if (!visibilityStyle) { visibilityStyle = document.createElement('style'); visibilityStyle.id = visibilityId; document.head.append(visibilityStyle); }
  visibilityStyle.textContent = `body:has(#st-favorites-curator[data-managed="true"]) #seatalk-personal-gif-avatar-panel {display:none!important}
    body:has(#st-favorites-curator[data-managed="true"]) #seatalk-personal-gif-avatar-toggle {visibility:hidden!important}`;
  document.getElementById('seatalk-personal-gif-avatar-panel')?.classList.remove('spga-open');
  document.body.append(host, mini);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{position:fixed;right:24px;top:50%;transform:translateY(-50%);width:820px;max-width:calc(100vw - 32px);height:min(800px,80dvh);max-height:calc(100dvh - 32px);z-index:2147483647;border-radius:14px;background:#fff;box-shadow:0 16px 70px #17203340;font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#172033;isolation:isolate;container-type:inline-size}
    *{box-sizing:border-box}[hidden]{display:none!important}button,input,select,textarea{font:inherit}button{min-height:34px;padding:7px 12px;border:1px solid #d0d5dd;border-radius:8px;color:#344054;background:#fff;cursor:pointer;white-space:nowrap}button:hover{border-color:#0866c6;background:#f8fbff}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid #b9d8f4;outline-offset:1px}button:disabled{opacity:.45;cursor:default}button.primary{background:#0866c6;border-color:#0866c6;color:white}button.danger{color:#b42318;border-color:#f2b8b1}button.danger-fill{background:#c62828;border-color:#c62828;color:white}button.danger-fill:hover{background:#a91e1e}input,select,textarea{border:1px solid #d0d5dd;border-radius:8px;background:#fff;color:#344054;padding:8px 10px}input[type=checkbox]{accent-color:#0866c6;width:16px;height:16px;margin:0}p{color:#667085;line-height:1.6;margin:8px 0}.spacer{flex:1}.app{position:relative;height:100%;display:flex;flex-direction:column;border-radius:14px;overflow:hidden;background:#f8fafc}
    #dragHandle{display:flex;align-items:center;gap:12px;min-height:56px;padding:10px 16px;background:#edf2f7;cursor:grab;touch-action:none;user-select:none;flex-shrink:0}#dragHandle:active{cursor:grabbing}#dragHandle h1{min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:16px;margin:0;white-space:nowrap;flex:1}.grip{font-size:18px;color:#667085;letter-spacing:-3px}.window-controls{display:flex;align-items:center;gap:6px}.window-controls button{min-height:32px;padding:6px 10px}.window-controls .icon-button{padding:5px 9px;font-size:18px;line-height:18px}.workspace-tabs{display:flex;gap:4px;margin:12px 16px 0;padding:4px;background:#edf2f7;border-radius:12px;flex-shrink:0}.workspace-tabs button{flex:1;background:transparent;border:0;color:#59677b}.workspace-tabs [aria-selected=true]{background:#fff;color:#0866c6;box-shadow:0 1px 4px #152b4620;font-weight:600}
    header{flex-shrink:0;background:#fff;padding:10px 16px 12px;border-bottom:1px solid #e4e7ec}#summary{margin:0 0 10px;font-size:12px}.toolbar{display:flex;align-items:center;gap:8px}.toolbar input[type=search]{min-width:100px;flex:1}.toolbar select{max-width:155px}.toolbar button{padding:7px 10px}.status-row{display:flex;align-items:center;gap:8px;min-height:20px;margin-top:8px;font-size:12px;color:#667085;line-height:1.6;overflow-wrap:anywhere}.status-row p{margin:0}#scanStatus{flex:1}.empty{padding:36px 16px;text-align:center;color:#667085;line-height:1.8}.empty h2{font-size:17px;color:#344054}.empty button{margin-top:8px}
    main{flex:1;min-height:0;overflow:auto;padding:16px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(164px,1fr));gap:12px}.card{min-width:0;background:white;border:1px solid #e4e7ec;border-radius:12px;padding:10px}.card.chosen{border-color:#0866c6;box-shadow:0 0 0 1px #0866c6}.preview{width:100%;height:128px;padding:0;border:0;display:block;background:repeating-conic-gradient(#f2f4f7 0% 25%,white 0% 50%) 50%/16px 16px;overflow:hidden}.preview img{height:100%;width:100%;object-fit:contain}.card-title{display:flex;gap:5px;align-items:center;margin-top:9px}.card-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;font-size:13px}.edit-name{padding:0 4px;min-height:25px;border-color:transparent;font-size:12px;color:#667085}.name{min-width:0;width:100%;padding:5px 7px;font-size:13px}.card-bottom{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:8px}.badge{font-size:11px;color:#667085;background:#f2f4f7;padding:3px 6px;border-radius:5px}.badge[data-kind=animated]{color:#0866c6;background:#edf7ff}.badge[data-kind=failed]{color:#b54708;background:#fffaeb}.card-bottom label{display:flex;align-items:center;gap:5px;font-size:12px;color:#344054;cursor:pointer}
    footer{flex-shrink:0;background:#fff;border-top:1px solid #e4e7ec}.pagination{display:flex;align-items:center;justify-content:center;gap:6px;padding:9px 14px;border-bottom:1px solid #f2f4f7;font-size:12px}.pagination button{font-size:12px;padding:5px 9px;min-height:30px}.pagination label{display:flex;gap:5px;align-items:center;white-space:nowrap}.pagination input{width:54px;padding:5px;min-height:30px}.selection-bar{display:flex;align-items:center;gap:8px;padding:10px 16px 16px}.selection-bar button{font-size:12px;padding:6px 10px}#count{font-size:13px;font-weight:600;white-space:nowrap}.selection-message{flex:1;min-width:0}#selectionHint{font-size:11px;color:#667085;line-height:1.5}#resizeHandle{position:absolute;right:1px;bottom:1px;min-height:15px;width:15px;height:15px;border:0;padding:0;background:linear-gradient(135deg,transparent 52%,#98a2b3 52%,#98a2b3 60%,transparent 60%,transparent 72%,#98a2b3 72%,#98a2b3 80%,transparent 80%);cursor:nwse-resize;touch-action:none;border-radius:0 0 10px 0}
    dialog{width:min(680px,calc(100vw - 32px));max-height:calc(100dvh - 40px);padding:0;border:1px solid #e4e7ec;border-radius:14px;box-shadow:0 16px 70px #17203340;color:#172033;overflow:auto}dialog::backdrop{background:#17203366}.dialog-header{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid #e4e7ec;background:#fff}.dialog-header h2{font-size:18px;flex:1;margin:0}.dialog-header button{font-size:18px;padding:3px 9px;min-height:30px}.dialog-body{padding:16px 18px}.dialog-actions{position:sticky;bottom:0;display:flex;justify-content:space-between;gap:8px;padding:12px 18px;border-top:1px solid #e4e7ec;background:white}.dialog-actions .right-actions{display:flex;gap:8px}dialog textarea{width:100%;height:150px;resize:vertical;min-height:90px;font:12px/1.5 monospace;overflow-wrap:anywhere}.guide section{padding:0 0 14px;margin-bottom:14px;border-bottom:1px solid #f2f4f7}.guide h3{font-size:15px;margin:0 0 7px}.guide p{font-size:13px;margin:5px 0}.guide ol{font-size:13px;color:#667085;padding-left:20px;line-height:1.8}.guide section:last-child{border:0;margin-bottom:0;padding:0}.thumb-list{display:flex;flex-wrap:wrap;gap:8px;max-height:36dvh;overflow:auto}.thumb-list img{width:72px;height:72px;object-fit:contain}.zoom-image{display:block;max-width:100%;max-height:55dvh;margin:auto;object-fit:contain}.import-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;max-height:35dvh;overflow:auto;margin:12px 0}.import-card{border:1px solid #e4e7ec;border-radius:10px;padding:10px;min-width:0}.import-card img{display:block;width:90px;height:90px;object-fit:contain;margin:0 auto 8px}.import-card label{display:flex;align-items:center;gap:6px;font-size:12px;overflow-wrap:anywhere}.import-card p{font-size:12px}.inline-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.notice{padding:10px 12px;border-radius:8px;background:#f2f6fc;color:#42526b;font-size:12px;line-height:1.7}#hiddenTools{font-size:12px;margin-top:8px}.error{color:#b42318!important}
    #dockDivider{position:absolute;left:-8px;top:0;bottom:0;width:12px;border:0;background:transparent;border-radius:0;padding:0;cursor:col-resize;touch-action:none;z-index:3}#dockDivider:hover,#dockDivider:focus-visible{background:#0866c633}:host([data-docked=true]) #resizeHandle{display:none}:host([data-docked=true]) #dragHandle{cursor:default}:host([data-docked=true]) .grip{display:none}
    @container(max-width:650px){#dragHandle{padding:8px 10px;gap:6px}#dragHandle h1{font-size:14px}.grip{display:none}.window-controls{gap:3px}.window-controls button{font-size:12px;padding:5px 6px}.toolbar{flex-wrap:wrap}.toolbar input[type=search]{flex-basis:100%}.toolbar select{flex:1;max-width:none}.toolbar button{font-size:12px}.grid{grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:8px}.preview{height:105px}.pagination{flex-wrap:wrap;gap:4px;padding:7px}.pagination button{padding:5px 6px}.selection-bar{flex-wrap:wrap;padding:8px 10px 16px}.selection-message{min-width:100%;display:flex;align-items:center;gap:8px}.selection-bar>.spacer{display:none}}
    @media(max-width:1000px){:host{left:50%;right:auto;transform:translate(-50%,-50%)}}@media(max-width:650px){:host{width:calc(100vw - 24px);max-width:calc(100vw - 24px);height:calc(100dvh - 40px)}#dragHandle{padding:8px 10px;gap:8px}#dragHandle h1{font-size:14px}.grip{display:none}.window-controls{gap:4px}.window-controls button{font-size:12px;padding:5px 6px}.workspace-tabs{margin:8px 10px 0}header{padding:10px}.toolbar{flex-wrap:wrap}.toolbar input[type=search]{flex-basis:100%;}.toolbar select{flex:1;max-width:none}.toolbar button{font-size:12px}.grid{grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:8px}main{padding:10px}.preview{height:105px}.pagination{flex-wrap:wrap;gap:4px;padding:7px}.pagination button{padding:5px 6px}.selection-bar{flex-wrap:wrap;padding:8px 10px 16px}.selection-message{min-width:100%;display:flex;align-items:center;gap:8px}.selection-bar>.spacer{display:none}dialog .dialog-body{padding:12px}.card-title{gap:2px}}@media(max-height:560px){:host{height:calc(100dvh - 24px);max-height:calc(100dvh - 24px)}#summary{margin-bottom:6px}.workspace-tabs{margin-top:6px}.status-row{margin-top:4px}#dragHandle{min-height:44px;padding-top:6px;padding-bottom:6px}.selection-bar{padding-top:6px;padding-bottom:10px}.pagination{padding-top:5px;padding-bottom:5px}}
    .workspace-language{display:flex;gap:2px;padding:3px;border:1px solid #d0d5dd;border-radius:10px;background:#edf2f7}.workspace-language button{border:0;background:transparent;color:#59677b;font-size:12px;padding:5px 8px;min-height:28px}.workspace-language [aria-pressed=true]{background:#fff;color:#0866c6;font-weight:600;box-shadow:0 1px 4px #152b4620}@container(max-width:450px){#dragHandle{flex-wrap:wrap}#dragHandle h1{flex-basis:calc(100% - 30px)}.window-controls{width:100%;justify-content:flex-end;flex-wrap:wrap}}
    .filter-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.filter-toolbar label{display:flex;flex:1;min-width:115px;flex-direction:column;gap:4px;font-size:12px;color:#667085}.filter-toolbar select{width:100%;min-width:0;font-size:13px}.metadata-form label{display:flex;flex-direction:column;gap:6px;margin:0 0 14px;font-size:13px}.metadata-form textarea{height:75px;font:inherit}.metadata-choice{display:flex;align-items:center;gap:8px;margin:10px 0;font-size:12px}.file-label{font-size:12px}.file-label input{display:block;max-width:100%;margin-top:6px}.metadata-import-list{max-height:38dvh;overflow:auto;margin-top:12px}.metadata-import-row{padding:10px 0;border-top:1px solid #e4e7ec}.metadata-import-row label{display:flex;align-items:center;gap:8px}.metadata-import-row p{font-size:12px;overflow-wrap:anywhere}.metadata-import-row select{max-width:100%}.import-card select{width:100%;font-size:11px;padding:5px}.selection-bar{flex-wrap:wrap}.selection-message{min-width:100%;display:flex;align-items:center;gap:10px}.selection-bar>.spacer{display:none}
    .settings-section{padding:0 0 18px;margin:0 0 18px;border-bottom:1px solid #e4e7ec}.settings-section:last-child{border-bottom:0;margin-bottom:0;padding-bottom:0}.settings-section h3{margin:0 0 10px;font-size:14px;color:#172033}.settings-section .workspace-language{width:fit-content}.settings-section .inline-actions{flex-wrap:wrap}
    .workspace-tabs[hidden]{display:none}
    .helper-credit-row{display:flex;align-items:center;gap:8px;padding:4px 16px 8px;background:#fff;border-top:1px solid #edf2f7;font-size:11px;color:#7b8ba8;flex-wrap:wrap}.helper-version{border:1px solid #dce4f0;border-radius:999px;background:#f8fafc;padding:2px 6px;font-size:10px;white-space:nowrap}.helper-github{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin-left:auto;color:#667085;border-radius:6px}.helper-github:hover,.helper-github:focus-visible{color:#0866c6;background:#edf2f7}.helper-github:focus-visible{outline:2px solid #0866c6;outline-offset:2px}
    .helper-credit{font:inherit;color:inherit;min-height:24px;padding:0;border:0;background:transparent}.helper-credit:hover{color:#0866c6;background:transparent}.helper-credit.spga-credit-celebrating{animation:helper-credit-bounce .72s ease both}@keyframes helper-credit-bounce{40%{transform:translateY(-4px)}70%{transform:translateY(1px)}}@media(prefers-reduced-motion:reduce){.helper-credit.spga-credit-celebrating{animation:none}}
    #groupTabs{margin-top:6px}
    #toolsToggle[aria-expanded=true]{background:#eaf3ff;color:#0757a6;border-color:#a9c9ee}
    #activeFilters{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}
    #activeFilters button{display:inline-flex;align-items:center;gap:5px;min-height:26px;padding:2px 7px;background:#eef5ff;border-color:#c7dcf3;color:#18558d;font-size:12px}
    #activeFilters .st-icon{width:13px;height:13px}
    #toolsToggle:has(#toolsCount:not([hidden])){width:auto;padding:0 6px;gap:4px;color:#0757a6;background:#eaf3ff;border-color:#a9c9ee}
    #toolsCount{border-radius:9px;min-width:17px;padding:1px 4px;background:#0866c6;color:#fff;font:600 11px/15px system-ui}
    #toolsPanel{margin-top:8px;max-height:28dvh;overflow:auto;padding:0 2px}
    #toolsPanel #summary{margin:4px 0 0}
    .grid{grid-template-columns:repeat(auto-fill,minmax(min(112px,100%),1fr));gap:8px}
    main{position:relative;overscroll-behavior:contain}
    .card{padding:6px;cursor:pointer;user-select:none}
    .card.chosen,.card[aria-pressed=true]{background:#ecf4ff;border-color:#0866c6}
    .card .preview{height:86px;background:#f5f7fa;border-radius:7px;pointer-events:none}
    .card .card-name{display:block;text-align:center;margin:5px 0 0;font-weight:500}
    #rubberBand{position:absolute;pointer-events:none;z-index:1;background:#4088db24;border:1px solid #4088db}
    .selection-message #clear{margin-left:auto}
    #organizeError{color:#b42318}
    #personalFormatOptions{margin-bottom:12px}#personalFormatOptions summary{cursor:pointer;min-height:32px;color:#475467}
    #personalFormatOptions select{max-width:100%}.metadata-form #personalReviewField{flex-direction:row;align-items:center}
    /* FAVORITES_IMPACT_STYLE */
    .st-icon{display:block;flex:none;pointer-events:none}
    button[data-icon]{display:inline-flex;align-items:center;justify-content:center;gap:6px}
    button[data-icon-only]{position:relative;flex:none;width:34px;min-height:34px;padding:0}
    [data-icon-only] .control-label{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
    .search-field{display:flex;align-items:center;flex:1;min-width:0;position:relative}
    .search-field>.st-icon{position:absolute;left:11px;color:#667085}
    .toolbar .search-field input{width:100%;min-width:0;padding-left:36px}
    #dragHandle{flex-wrap:nowrap}#dragHandle h1{flex:1}.window-controls{width:auto;flex-wrap:nowrap}
    #viewSelected[aria-pressed=true]{color:#0757a6;border-color:#a9c9ee;background:#eaf3ff}
    .selection-bar{gap:6px;padding:8px 12px}.selection-message{min-width:0;flex:1 1 auto;flex-wrap:wrap;gap:6px}
    #selectionHint:empty{display:none}
    .selection-message #clear{margin-left:0}.selection-bar [data-icon]{min-height:34px}
    @container(max-width:650px){.selection-message{flex-basis:100%}.selection-message #clear{margin-left:auto}}
    @container(max-width:450px){.grid{grid-template-columns:repeat(auto-fill,minmax(min(90px,100%),1fr))}.card .preview{height:68px}}
    ${helperStyle}
    :host{box-shadow:var(--st-shadow);border:1px solid var(--st-line)}
    #dragHandle.st-topbar{background:var(--st-surface);padding:8px 12px;min-height:50px;gap:8px}
    #dragHandle h1.st-brand{flex:1;font-size:var(--st-brand-size)}
    @container(max-width:430px){
      .selection-bar{padding:6px 10px;gap:5px;justify-content:space-between}
      .selection-bar>button[data-icon]{width:32px;padding:0;min-height:32px}
      .selection-bar>button .control-label{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
      .pagination{padding:5px;gap:3px}
      .pagination button[data-icon]{width:25px;min-height:30px;padding:0}
      .pagination #jump{width:40px}
      #page {text-align:center;max-width:calc(100% - 186px)}
    }
    @media(max-height:520px){.helper-credit-row{display:none}#toolsPanel{max-height:18dvh}}
    @container(max-width:340px){
      #dragHandle h1.st-brand{white-space:normal;line-height:1.15;max-height:2.3em}
    }
    header{padding:10px 12px 6px}
    main{padding:10px 12px}
    .window-controls.st-controls button{padding:0;width:32px;min-width:32px;min-height:32px}
    @container(max-width:360px){#dragHandle.st-topbar{gap:5px;padding-inline:8px}}
    @container(max-width:340px){#dragHandle .st-seal{width:23px;height:23px}.window-controls.st-controls button{width:28px;min-width:28px}}
  /* WORKSPACE_STYLE */
  </style>
  <button id="dockDivider" role="separator" aria-orientation="vertical" aria-label="调整侧栏宽度" hidden></button><section class="app">
    <div id="dragHandle" class="st-topbar" title="拖动此栏移动窗口"><h1 class="st-brand">SeaTalk 表情助手</h1><div class="window-controls st-controls"><button id="guideOpen" data-icon="help" data-icon-only>使用指南</button><button id="settingsOpen" data-icon="settings" data-icon-only>设置</button><button id="minimize" data-icon="minimize" data-icon-only class="icon-button" aria-label="收起我的表情" title="收起，保留当前选择">−</button><button id="close" data-icon="x" data-icon-only class="danger-fill st-close" aria-label="关闭批量管理">关闭批量管理</button></div></div>
    <nav class="workspace-tabs"></nav>
    <header>
      <div class="toolbar"><label class="search-field">${stickerIcon('search')}<input id="search" type="search" placeholder="搜索名称或关键字" aria-label="搜索收藏"></label><button id="toolsToggle" data-icon="sliders" data-icon-only aria-expanded="false" aria-controls="toolsPanel">工具<span id="toolsCount" aria-hidden="true" hidden></span></button></div>
      <div id="groupTabs" role="group" aria-label="收藏分组"><button id="allGroups" type="button">${stickerIcon('groups')}<span></span></button><div id="groupStrip"></div></div>
      <div id="activeFilters" role="group" aria-label="生效的筛选条件" hidden></div>
      <div id="toolsPanel" class="st-flyout" hidden>
        <div class="inline-actions"><select id="filter" aria-label="显示范围"><option value="all">全部收藏</option><option value="selected">已选择</option></select><button id="syncFavorites">同步收藏</button><button id="scan">识别动图</button><button id="importOpen">导入口令</button><button id="selectPage">全选本页</button></div>
        <div class="filter-toolbar"><label>图片形式<select id="animation" aria-label="图片形式"><option value="all">全部形式</option><option value="animated">动图</option><option value="static">静态图</option><option value="unknown">未知</option></select></label><label>备注状态<select id="metadataFilter" aria-label="备注状态"><option value="all">全部备注</option><option value="annotated">已备注</option><option value="unannotated">未备注</option><option value="review">需复核</option></select></label><label>检测状态<select id="detectionFilter" aria-label="检测状态"><option value="all">全部检测状态</option><option value="unknown">未检测</option><option value="recognized">已识别</option><option value="failed">识别失败</option></select></label></div><div class="status-row"><span id="syncStatus" role="status"></span></div><div class="status-row"><span id="scanStatus" role="status"></span><button id="scanStop" hidden>停止识别</button></div><p id="summary"></p><p id="selectionDetails" hidden></p>
      </div><details id="hiddenTools" hidden><summary>开发工具</summary><button id="export">导出已选 JSON</button></details>
    </header>
    <main><div class="grid" role="group" aria-label="收藏表情"></div><div id="rubberBand" hidden></div><div id="emptyState" class="empty" hidden><h2 id="emptyTitle"></h2><p id="emptyMessage"></p><button id="emptyScan" hidden>识别动图</button><button id="emptyReset">查看全部收藏</button></div></main>
    <footer>
      <div class="pagination">
        <button id="first" data-icon="first" data-icon-only>首页</button><button id="prev" data-icon="prev" data-icon-only>上一页</button>
        <button id="page" type="button" aria-expanded="false" aria-controls="jumpPanel" title="跳转页码"></button>
        <div id="jumpPanel" class="st-flyout" hidden><input id="jump" type="number" min="1" step="1" value="1" aria-label="跳转页码"><button id="jumpGo" data-icon="enter" data-icon-only>跳转</button></div>
        <button id="next" data-icon="next" data-icon-only>下一页</button><button id="last" data-icon="last" data-icon-only>末页</button>
      </div>
      <div class="selection-bar" hidden>
        <div class="selection-message">
          <span class="st-sr" id="count" role="status">已选择 0 个</span>
          <button id="viewSelected" aria-pressed="false"><span class="control-label"></span>${stickerIcon('down')}</button>
          <button id="clear" data-icon="clear" data-icon-only>清空选择</button>
        </div>
        <button id="previewSelected" data-icon="zoom" data-icon-only>放大预览</button>
        <button id="avatarSelected" data-icon="avatar" aria-label="设为我的头像" title="设为我的头像" hidden>设为头像</button>
        <button id="editSelected" data-icon="edit" aria-label="编辑表情">编辑</button>
        <button id="organizeSelected" data-icon="organize">批量整理</button>
        <button id="shareOpen" data-icon="share" aria-label="生成分享口令">分享</button>
        <button id="moreActions" data-icon="more" data-icon-only aria-controls="selectionMenu" aria-expanded="false">更多操作</button>
        <div id="selectionMenu" class="st-flyout" hidden>
          <button id="selectPageMenu">全选本页</button>
          <button id="remove" data-icon="trash" class="danger">删除所选表情</button>
        </div>
        <button id="sendSelected" data-icon="send" class="primary" aria-label="发送所选表情">发送</button>
        <span id="selectionHint"></span>
      </div>
    </footer><button id="resizeHandle" aria-label="调整窗口大小" title="拖动调整大小，也可用方向键调整"></button>
  </section>
  <dialog id="organizeDialog" aria-labelledby="organizeTitle"><div class="dialog-header"><h2 id="organizeTitle">整理所选表情</h2><button data-close="organizeDialog" aria-label="关闭整理">×</button></div><div class="dialog-body metadata-form">
    <label>统一显示名称<input id="batchName" type="text" maxlength="80" placeholder="例如「奶龙」，留空保留原名称"></label>
    <label>移到分组<select id="organizeGroup"></select></label><label id="newGroupLabel" hidden>新分组名称<input id="newGroupName" maxlength="60"></label>
    <label>追加搜索关键字<input id="batchKeywords" maxlength="2000" placeholder="用逗号分隔，例如：工作，上班，打工人"></label><p id="organizeImpact" aria-live="polite" aria-atomic="true"></p><p id="organizeError" role="alert"></p></div>
    <div class="dialog-actions"><button data-close="organizeDialog">取消</button><button id="organizeApply" class="primary" disabled>保存整理</button></div></dialog>
  <dialog id="guideDialog" aria-labelledby="guideTitle"><div class="dialog-header"><h2 id="guideTitle">我的表情使用指南</h2><button data-close="guideDialog" aria-label="关闭使用指南">×</button></div><div class="dialog-body guide"><p>整理、搜索和分享你的 SeaTalk 收藏表情。</p>
    <details><summary>开始前</summary><p>点击聊天输入框工具栏的「表情快选」。点击表情可直接发送，点「我的表情」可整理收藏。若收藏尚未载入，先在 SeaTalk 原生表情面板打开一次爱心收藏。</p></details>
    <details><summary>头像工坊</summary><p>选择「我的头像」或「当前群头像」。用「当前头像」给原动图加框或加特效，也可以本地选图、从聊天获取或挑选示例。更换群头像时保持群设置打开，核对预览与群名后再确认。</p></details>
    <details><summary>从聊天收藏</summary><p>打开「表情快选 → 从聊天收藏」，拖过消息选表情。点工具栏的「预览」核对，可选分组或加关键字，再确认收藏。按 Esc 退出。</p></details>
    <details><summary>收藏同步</summary><p>助手打开时，每 1.5 秒读取 SeaTalk 当前账号的收藏状态，自动同步新增和移除；也可点击「同步收藏」。原生表情面板关闭后仍可同步。这只更新右侧列表，保留备注、筛选和仍在收藏中的勾选，不会刷新网页或重新请求服务器。发送、添加、删除、识别或弹窗打开期间暂停同步，结束后恢复。操作结果不确定时，仍需刷新网页核对服务器保存结果。</p></details>
    <details><summary>分组与批量整理</summary><p>管理页搜索当前分组。聊天工具栏的「表情快选」默认搜索全部收藏，切换分组后只搜索该组。两处都可以点最左侧的「全部」跨组搜索。</p><p>多选后点「批量整理」，可改名、选分组或追加搜索关键字。重复的关键字会合并。留空可保留原值，覆盖已有名称前会显示数量。</p></details>
    <details><summary>选择和查看表情</summary><p>单击选一张，Ctrl 或 ⌘ 加单击可增减选择，Shift 加单击可连续选择。从网格空白处拖动可框选，按住 Shift 拖动可追加。选中一张后可放大预览或编辑名称、搜索关键字和分组。在「工具」内可全选本页或筛选。</p><p>「图片形式」按生效的动图、静态图或未知筛选；「备注状态」筛选已备注、未备注或需复核；「检测状态」单独查看未检测、已识别或识别失败。可先识别动图，也可在「编辑表情」中手动指定图片形式；手动标注优先，选择「自动识别」可恢复检测结果。未检测或识别失败不影响备注、搜索或分享。</p></details>
    <details><summary>分享给朋友</summary><p>选择表情 → 点击「分享」→ 复制完整口令发给朋友。</p><p>每个口令最多分享 100 张表情。勾选「附带名称和搜索关键字」即可一起分享。</p></details>
    <details><summary>添加朋友分享的表情</summary><p>点击「工具 → 导入口令」→ 粘贴完整口令 → 点击「解析并预览」→ 选择表情 → 确认添加。</p><p>已收藏的表情不会重复添加，但可以导入备注。已有备注默认保留，并合并去重关键词；也可逐条选择使用朋友的备注。预览失败的新表情暂时不能添加。</p></details>
    <details><summary>删除不需要的收藏</summary><p>选择表情 → 点击「···」→ 删除所选表情 → 核对图片和数量 → 确认删除。</p><p>删除只影响你的收藏，不会删除聊天消息。本助手无法撤销删除，分享口令也不保证能恢复。筛选之外的已选表情也会包括在确认清单中。</p></details>
    <details><summary>收起、关闭和结果核对</summary><p>点击顶栏「−」保留页码、筛选和选择。下次通过「快选 → 我的表情」可以继续整理。宽屏时助手与聊天并排，拖动分隔线可调整宽度；在「设置 → 通用」可切换为浮窗。</p><p>操作结果不确定时，先刷新 SeaTalk 核对收藏，再决定是否重试。刷新会清空本次勾选。添加或删除进行中时，停止会等待当前表情的结果，再停止后续操作。</p></details>
<details><summary>备注、备份与发送</summary><p>名称和搜索关键字保存在当前账号的油猴本地存储。个人备份还包含分组、图片形式和复核状态。到「设置 → 数据备份」可以导出备份或预览导入。分享口令可按需附带名称和搜索关键字。发送前请核对目标会话。</p></details></div><div class="dialog-actions"><span></span><button id="guideClose" class="primary">知道了，返回管理</button></div></dialog>
  <dialog id="zoom" aria-labelledby="zoomTitle"><div class="dialog-header"><h2 id="zoomTitle">表情预览</h2><button data-close="zoom" aria-label="关闭预览">×</button></div><div class="dialog-body"><img class="zoom-image" alt="放大预览"><p></p></div><div class="dialog-actions"><button id="zoomClose">返回管理</button><button id="sendZoom" class="primary">发送到当前会话</button></div></dialog>
  <dialog id="sharing" aria-labelledby="shareTitle"><div class="dialog-header"><h2 id="shareTitle">分享所选表情</h2><button data-close="sharing" aria-label="关闭分享">×</button></div><div class="dialog-body"><p>复制完整口令发给朋友，对方可在「导入口令」中预览并添加。</p><label class="metadata-choice"><input id="shareIncludeMetadata" type="checkbox" checked> 附带名称和搜索关键字</label><div id="shareThumbs" class="thumb-list"></div><details id="shareText"><summary>查看完整口令</summary><textarea id="shareCode" readonly aria-label="分享口令"></textarea></details><p id="shareStatus" role="status"></p></div><div class="dialog-actions"><button id="shareClose">返回管理</button><button id="shareCopy" class="primary">复制分享口令</button></div></dialog>
  <dialog id="importing" aria-labelledby="importTitle"><div class="dialog-header"><h2 id="importTitle">导入口令</h2><button data-close="importing" aria-label="关闭导入">×</button></div><div class="dialog-body"><p>粘贴好友的完整口令，先预览并选择，再确认添加。</p><textarea id="importCode" aria-label="粘贴分享口令" maxlength="2097152" placeholder="STGIF3.…"></textarea><div class="inline-actions"><button id="importParse">解析并预览</button><button id="importSelect">全选可添加</button></div><label class="metadata-choice"><input id="shareImportMetadata" type="checkbox" checked> 同时导入名称和搜索关键字，默认保留已有名称</label><div id="importPreview" class="import-grid"></div><p id="importStatus" role="status"></p></div><div class="dialog-actions"><button id="importCancel">取消</button><div class="right-actions"><button id="importStop" hidden>停止后续添加</button><button id="importConfirm" class="primary" disabled>确认添加所选表情</button></div></div></dialog>
  <dialog id="deletion" aria-labelledby="deleteTitle"><div class="dialog-header"><h2 id="deleteTitle">从我的表情中移除</h2><button data-close="deletion" aria-label="关闭删除确认">×</button></div><div class="dialog-body"><p id="deleteSummary"></p><p>删除后无法在本助手撤销。口令不保证能恢复，请核对以下表情。</p><div id="deletePreview" class="thumb-list"></div><p id="deleteProgress" role="status"></p></div><div class="dialog-actions"><button id="deleteCancel">取消</button><div class="right-actions"><button id="deleteStop" hidden>停止后续删除</button><button id="deleteConfirm" class="danger-fill">确认删除</button></div></div></dialog>
  <dialog id="output" aria-labelledby="exportTitle"><div class="dialog-header"><h2 id="exportTitle">开发者导出</h2><button data-close="output" aria-label="关闭导出">×</button></div><div class="dialog-body"><textarea readonly aria-label="导出 JSON"></textarea><p id="message"></p></div><div class="dialog-actions"><button id="outputClose">返回管理</button><div class="right-actions"><button id="download">下载 JSON</button><button id="copy" class="primary">复制 JSON</button></div></div></dialog>
  /* PERSONAL_MARKUP */`;
  for (const button of root.querySelectorAll('button[data-icon]')) {
    const label = document.createElement('span');
    label.className = 'control-label';
    label.textContent = button.textContent;
    const action = button.getAttribute('aria-label') || label.textContent;
    button.setAttribute('aria-label', action);
    if (!button.title) button.title = action;
    button.firstChild.replaceWith(label);
    button.insertAdjacentHTML('afterbegin', stickerIcon(button.dataset.icon));
  }
  addHelperSeal(root.querySelector('#dragHandle'));
  const applyStaticLocale = language.bindStatic(root);
  applyStaticLocale();
  root.querySelector('.app').lang = language.locale;
  const $ = selector => root.querySelector(selector);
  let actionNotice = null, noticeTimer = null;
  function dismissActionNotice() {
    clearTimeout(noticeTimer);
    if (actionNotice?.matches(':popover-open')) actionNotice.hidePopover();
    actionNotice?.remove(); actionNotice = null;
  }
  function notifyAction(message, tone = 'success') {
    dismissActionNotice();
    const notice = document.createElement('div');
    notice.setAttribute('popover', 'manual');
    notice.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    notice.setAttribute('aria-live', tone === 'error' ? 'assertive' : 'polite');
    notice.style.cssText = 'position:fixed;inset:20px 20px auto auto;margin:0;max-width:min(460px,calc(100vw - 40px));padding:14px 16px;border-radius:10px;border:1px solid;box-shadow:0 8px 30px #17203330;z-index:2147483647;font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;display:flex;gap:12px;align-items:flex-start;overflow-wrap:anywhere';
    const colors = tone === 'error' ? ['#fff2f0','#b42318','#f2b8b1'] : tone === 'info' ? ['#eff6ff','#175398','#b9d8f4'] : ['#edf9f1','#21633c','#b7dfc5'];
    [notice.style.background,notice.style.color,notice.style.borderColor] = colors;
    const text = document.createElement('span'); text.textContent = message;
    const close = document.createElement('button'); close.textContent = '×'; close.setAttribute('aria-label', ui('关闭提示','Dismiss notification'));
    close.style.cssText = 'min-height:24px;padding:0 5px;border:0;background:transparent;color:inherit;font-size:20px'; close.onclick = dismissActionNotice;
    notice.append(text,close);
    (root.querySelector('dialog[open]') || (host.dataset.open === 'true' ? $('.app') : document.body)).append(notice); actionNotice = notice;
    try { notice.showPopover(); } catch (_) { /* Keep the visible inline fallback. */ }
    if (tone !== 'error') noticeTimer = setTimeout(dismissActionNotice, tone === 'success' ? 2600 : 5000);
  }
  const activeItems = () => items.filter(item => !item.deleted);
  const selection = () => items.filter(item => item.selected && !item.deleted);
  const matches = item => {
    if (item.deleted || (activeGroup !== null && personalGroupFor(item.gifId) !== activeGroup)) return false;
    const query = $('#search').value.trim().toLowerCase();
    return (!query || personalMetadataMatches({name:item.label,keywords:item.metadata?.keywords || [],visibleText:item.metadata?.visibleText || '',note:item.metadata?.note || ''},query)) &&
      ($('#filter').value !== 'selected' || item.selected) &&
      ($('#animation').value === 'all' || effectiveAnimation(item) === $('#animation').value) &&
      ($('#metadataFilter').value === 'all' || ($('#metadataFilter').value === 'review' ? item.metadata?.needsReview === true : $('#metadataFilter').value === 'annotated' ? !!item.metadata : !item.metadata)) &&
      ($('#detectionFilter').value === 'all' || ($('#detectionFilter').value === 'recognized' ? ['animated','static'].includes(item.animation) : item.animation === $('#detectionFilter').value));
  };
  const filtered = () => items.filter(matches);
  const effectiveAnimation = item => item.metadata?.animationOverride && item.metadata.animationOverride !== 'auto' ? item.metadata.animationOverride : ['animated','static'].includes(item.animation) ? item.animation : 'unknown';
  const detectionText = item => ({animated:tr('动图'),static:tr('静态图'),unknown:tr('未检测'),failed:tr('识别失败')})[item.animation];
  let studioView = null;
  const busy = () => !!studioView || captureActive || deleting || importingBusy || sendingBusy || sendPreparing || metadataSaving;
  const selectionOutside = () => selection().filter(item => !matches(item)).length;
  function updateSummary() {
    const list = activeItems(), classified = list.filter(item => ['animated', 'static'].includes(effectiveAnimation(item))).length;
    $('#summary').textContent = ui(`我的表情 ${list.length.toLocaleString()} 个`, `My stickers: ${list.length.toLocaleString(language.locale)}`) + (classified || list.some(item => item.animation === 'failed')
      ? ui(` · 动图 ${list.filter(item => effectiveAnimation(item) === 'animated').length.toLocaleString()} · 静态 ${list.filter(item => effectiveAnimation(item) === 'static').length.toLocaleString()}`, ` · Animated ${list.filter(item => effectiveAnimation(item) === 'animated').length.toLocaleString(language.locale)} · Still ${list.filter(item => effectiveAnimation(item) === 'static').length.toLocaleString(language.locale)}`) +
        (list.some(item => item.animation === 'unknown') ? ui(` · 未检测 ${list.filter(item => item.animation === 'unknown').length}`, ` · Not inspected ${list.filter(item => item.animation === 'unknown').length}`) : '') +
        (list.some(item => item.animation === 'failed') ? ui(` · 未能识别 ${list.filter(item => item.animation === 'failed').length}`, ` · Could not identify ${list.filter(item => item.animation === 'failed').length}`) : '') : '');
  }
  function count() {
    const selected = selection(), outside = selectionOutside(), locked = busy();
    $('#organizeSelected').hidden = selected.length === 1;
    $('#moreActions').disabled = locked;
    if (!selected.length && !$('#selectionMenu').hidden) closeFlyouts();
    for (const button of root.querySelectorAll('[data-workspace-locale]')) button.setAttribute('aria-pressed',String(button.dataset.workspaceLocale === language.locale));
    for (const card of root.querySelectorAll('.grid .card')) card.disabled = locked;
    $('.selection-bar').hidden = !selected.length && !selectedView;
    $('#editSelected').hidden = $('#previewSelected').hidden = selected.length !== 1;
    $('#editSelected').disabled = locked || !personalReady;
    $('#previewSelected').disabled = locked;
    $('#avatarSelected').hidden = selected.length !== 1 || !studioSupported(selected[0]?.gifId);
    $('#avatarSelected').disabled = locked || scanning || workspaceAccountState !== 'ready';
    $('#organizeSelected').disabled = locked || !personalReady || !selected.length;
    $('#toolsToggle').disabled = locked;
    for (const chip of $('#activeFilters').children) chip.disabled = locked;
    showSelectionDetails(selected);
    for (const tab of $('#groupTabs').querySelectorAll('button')) tab.disabled = locked;
    $('#count').textContent = ui(`已选择 ${selected.length} 个`, `${selected.length} selected`);
    $('#selectionHint').textContent = outside ? ui(`其中 ${outside} 个不在当前筛选中`, `${outside} outside the current filter`) : selected.length > 100 ? tr('每次最多分享 100 个，请分批选择。') : '';
    $('#shareOpen').disabled = locked || !selected.length || selected.length > 100 || selected.some(item => !item.label.trim());
    $('#shareOpen').title = selected.length > 100 ? tr('每次最多分享 100 个') : !selected.length ? tr('先选择表情') : tr('生成分享口令');
    let accountReady = workspaceAccountState === 'ready';
    if (accountReady) { try { assertWorkspaceAccount(); } catch (_) { accountReady = false; } }
    $('#remove').disabled = locked || scanning || deleteNeedsReview || !selected.length || !accountReady;
    $('#remove').title = deleteNeedsReview ? tr('请先刷新核对上次删除结果') : !selected.length ? tr('先选择表情') : tr('删除所有已选表情，下一步核对清单');
    $('#clear').disabled = locked || !selected.length;
    $('#viewSelected').disabled = locked || (!selected.length && !selectedView && $('#filter').value !== 'selected');
    const review = $('#viewSelected'), reviewAction = selectedView ? tr('返回筛选') : tr('查看已选');
    review.title=reviewAction;
    review.querySelector('.control-label').textContent=selectedView ? reviewAction : ui('已选 '+selected.length,selected.length+' selected');
    review.setAttribute('aria-label', reviewAction);
    review.setAttribute('aria-pressed', String(!!selectedView));
    $('#selectPageMenu').disabled = $('#selectPage').disabled = locked || !filtered().length;
    $('#scan').disabled = locked || scanning;
    $('#syncFavorites').disabled = locked || scanning || workspaceAccountState !== 'ready';
    $('#importOpen').disabled = locked || scanning || !accountReady || !personalReady;
    for (const selector of ['#search', '#filter', '#animation', '#metadataFilter', '#detectionFilter']) $(selector).disabled = locked;
    $('#settingsOpen').disabled = locked;
    for (const el of $('#organizeDialog').querySelectorAll('button,input,select,textarea')) {
      if (el.id !== 'organizeApply') el.disabled = metadataSaving;
    }
    $('#sendSelected').disabled = locked || scanning || sendUncertain || !selected.length || selected.length > 100 || !accountReady;
    $('#sendZoom').disabled = locked || sendUncertain || !zoomItem || !accountReady;
    $('#personalImportButton').disabled = $('#personalImportFile').disabled = $('#personalExport').disabled = metadataSaving || !personalReady || !accountReady;
    for (const selector of ['#personalSelectAll','#personalSelectSafe','#personalClearImport','#personalMergeKeywords','#personalName','#personalKeywords','#personalGroup','#personalNewGroupName','#personalReviewAccept','#personalAnimation']) $(selector).disabled = metadataSaving;
    for (const close of $('#personalEditor').querySelectorAll('[data-close]')) close.disabled = metadataSaving;
    for (const entry of personalDraft?.rows || []) { entry.check.disabled = metadataSaving; entry.mode.disabled = metadataSaving || !entry.hasConflict; }
    const task = sendingBusy ? ui(' · 正在发送',' · Sending') : scanning ? tr(' · 正在识别') : importingBusy ? tr(' · 正在添加') : deleting ? tr(' · 正在删除') : '';
    mini.textContent = tr('SeaTalk 表情助手') + ui(` · 收藏 · 已选 ${selected.length} 个`, ` · Favorites · ${selected.length} selected`) + task;
    mini.setAttribute('aria-label', ui('恢复 SeaTalk 表情助手，已选择 ' + selected.length + ' 个', 'Restore SeaTalk Sticker Helper, ' + selected.length + ' selected') + task);
  }
  function renderEmpty() {
    const empty = !filtered().length;
    $('#emptyState').hidden = !empty;
    if (!empty) return;
    $('#emptyReset').hidden = false;
    if (!favoritesRead && !items.length) {
      const waiting = workspaceAccountState === 'pending';
      $('#emptyTitle').textContent = waiting ? ui('正在读取收藏','Loading favorites') : ui('收藏尚未载入','Favorites have not loaded yet');
      $('#emptyMessage').textContent = waiting ? '' : workspaceAccountState === 'failed'
        ? favoritesServiceMessage(workspaceFailure)
        : ui('打开 SeaTalk 表情面板的爱心收藏，助手会自动同步。','Open the Favorites heart in SeaTalk’s sticker picker. The helper will sync your stickers.');
      $('#emptyScan').hidden = $('#emptyReset').hidden = true;
      return;
    }
    if (activeGroup === '' && !$('#search').value.trim() && activeItems().length && activeItems().every(item=>personalGroupFor(item.gifId))) {
      $('#emptyTitle').textContent = ui('所有收藏都已分组','All your favorites are grouped');
      $('#emptyMessage').textContent = ui('选择上方分组，或查看全部收藏。','Choose a group above or view all favorites.');
      $('#emptyScan').hidden = true;
      return;
    }
    const unknown = activeItems().some(item => effectiveAnimation(item) === 'unknown' && item.animation === 'unknown');
    const typeRequiresScan = ['animated', 'static'].includes($('#animation').value) && unknown;
    $('#emptyTitle').textContent = scanning ? tr('正在识别图片类型') : typeRequiresScan ? ui('先检测或手动标注图片形式','Inspect or manually label the image format') : $('#filter').value === 'selected' ? tr('当前没有符合条件的已选表情') : tr('没有找到符合条件的表情');
    $('#emptyMessage').textContent = scanning ? tr('识别完成后，这里会显示符合筛选条件的表情。') : typeRequiresScan ? ui('可点击「识别动图」，或切换到「全部形式」，编辑备注中的图片形式。备注、搜索和分享不依赖检测。','Choose Inspect animation, or switch to All formats and set a format in Edit sticker. Notes, search and sharing do not require inspection.') : tr('可以调整搜索或筛选条件。之前在其他页选择的表情仍会保留。');
    $('#emptyScan').hidden = scanning || !typeRequiresScan;
  }
  const focusReturn = new WeakMap();
  function openDialog(dialog) {
    if (root.querySelector('dialog[open]')) return false;
    closeFlyouts();
    focusReturn.set(dialog, root.activeElement);
    dialog.showModal(); return true;
  }
  for (const dialog of root.querySelectorAll('dialog')) dialog.addEventListener('close', () => {
    focusReturn.get(dialog)?.focus?.();
    if (dialog.id === 'zoom') $('#zoom img').removeAttribute('src');
  });
  function closeDialog(dialog) { dialog.close(); }
  root.querySelectorAll('[data-close]').forEach(button => button.onclick = () => {
    const id = button.dataset.close;
    if (id === 'organizeDialog' && metadataSaving) return;
    if (id === 'importing') return cancelImport();
    if (id === 'deletion' && deleting) { stop = true; $('#deleteProgress').textContent = tr('正在等待当前结果，随后停止。'); return; }
    closeDialog($('#' + id));
  });
  function render() {
    renderGroupTabs();
    renderActiveFilters();
    const list = filtered(); page = Math.max(0, Math.min(page, Math.ceil(list.length / size) - 1));
    $('.grid').replaceChildren();
    for (const item of list.slice(page * size, (page + 1) * size)) {
      const card = document.createElement('button'); card.type = 'button';
      card.className = 'card'; card.dataset.id = item.gifId;
      styleSelection(card, item.selected);
      card.setAttribute('aria-label', item.label);
      const preview = document.createElement('span'); preview.className = 'preview';
      const image = document.createElement('img'); image.src = item.url; image.alt = ''; image.draggable = false;
      image.loading = 'lazy'; image.referrerPolicy = 'no-referrer';
      image.onerror = () => { image.alt = tr('预览加载失败'); };
      const name = document.createElement('span'); name.className = 'card-name';
      name.textContent = name.title = item.label;
      card.title = item.label;
      preview.append(image); card.append(preview, name);
      card.addEventListener('click', event => chooseCard(item, event));
      $('.grid').append(card);
    }
    $('.pagination').hidden = list.length <= size;
    const pageSummary = ui(`${page + 1} / ${Math.max(1, Math.ceil(list.length / size))} 页 · ${list.length} 个`, `Page ${page + 1} / ${Math.max(1, Math.ceil(list.length / size))} · ${list.length} stickers`);
    const pageButton=$('#page');
    pageButton.setAttribute('aria-label',pageSummary+' · '+tr('跳转页码'));
    const pageTotal=Math.max(1,Math.ceil(list.length / size));
    pageButton.textContent=(page+1)+' / '+pageTotal;
    const resultCount=document.createElement('span');resultCount.className='st-sr';
    resultCount.textContent=ui(' · '+list.length+' 个',' · '+list.length+' stickers');
    pageButton.append(resultCount);pageButton.insertAdjacentHTML('beforeend',stickerIcon('down'));
    $('#jump').max = Math.max(1, Math.ceil(list.length / size)); $('#jump').value = page + 1;
    $('#first').disabled = $('#prev').disabled = page === 0;
    $('#last').disabled = $('#next').disabled = (page + 1) * size >= list.length;
    $('main').scrollTop = 0; updateSummary(); count(); renderEmpty();
  }
  $('#search').oninput = $('#filter').onchange = $('#animation').onchange = $('#metadataFilter').onchange = $('#detectionFilter').onchange = () => { selectionAnchor = null; page = 0; render(); };
  $('#first').onclick = () => { page = 0; render(); };
  $('#last').onclick = () => { page = Math.max(0, Math.ceil(filtered().length / size) - 1); render(); };
  $('#prev').onclick = () => { page--; render(); }; $('#next').onclick = () => { page++; render(); };
  function jumpToPage() {
    const value = Number($('#jump').value), max = Math.max(1, Math.ceil(filtered().length / size));
    if (!Number.isInteger(value) || value < 1 || value > max) {
      $('#scanStatus').textContent=ui(`请输入 1–${max} 的整数页码。`,`Enter a whole page number from 1 to ${max}.`);
      notifyAction($('#scanStatus').textContent,'error');
      $('#jump').focus();return;
    }
    closeFlyouts();page = value - 1; render(); $('#page').focus();
  }
  $('#jumpGo').onclick = jumpToPage;
  $('#jump').onkeydown = event => { if (event.key === 'Enter') jumpToPage(); };
  $('#selectPage').onclick = () => { if (busy()) return; filtered().slice(page * size, (page + 1) * size).forEach(item => item.selected = true); render(); };
  $('#clear').onclick = () => { if (busy()) return; selectionAnchor = null; items.forEach(item => item.selected = false); render(); };
  $('#viewSelected').onclick = () => {
    if (busy()) return;
    if (selectedView) {
      $('#search').value = selectedView.search; $('#animation').value = selectedView.animation; $('#metadataFilter').value = selectedView.metadata; $('#detectionFilter').value = selectedView.detection; $('#filter').value = selectedView.filter; page = selectedView.page; activeGroup = selectedView.group; selectedView = null;
    } else {
      selectedView = { search: $('#search').value, animation: $('#animation').value, metadata: $('#metadataFilter').value, detection: $('#detectionFilter').value, filter: $('#filter').value, group: activeGroup, page };
      activeGroup = null;
      $('#search').value = ''; $('#animation').value = $('#metadataFilter').value = $('#detectionFilter').value = 'all'; $('#filter').value = 'selected'; page = 0;
    }
    render();
  };
  $('#emptyReset').onclick = () => { $('#search').value = ''; $('#animation').value = $('#metadataFilter').value = $('#detectionFilter').value = $('#filter').value = 'all'; selectedView = null; activeGroup = null; selectionAnchor = null; page = 0; render(); };
  $('#emptyScan').onclick = () => $('#scan').click();
  function revealWorkspace() {
    host.dataset.open = host.dataset.managed = 'true'; host.style.display = ''; mini.hidden = true;
    document.getElementById('seatalk-personal-gif-avatar-panel')?.classList.remove('spga-open');
    if (geometryCustom) { const rect = host.getBoundingClientRect(); clampWindow(rect.left, rect.top); }
    if (workspaceAccountState === 'ready') { startFavoritesSync(); syncFavorites(); }
    else void ensureWorkspaceReady();
    count(); window.dispatchEvent(new CustomEvent('spga:layout-change'));
  }
  function setWorkspaceLocale(value) {
    const next = value === 'en' ? 'en' : 'zh';
    if (next === language.locale) return;
    language.setLocale(next); host.dataset.locale = next; host.lang = next; $('.app').lang = next;
    renderNavigation();quickView?.translate?.();syncChrome();
    applyStaticLocale(); host.setAttribute('aria-label', tr('SeaTalk 表情助手 · 我的表情'));
    for (const item of items) {
      if (item.generatedName && item.label === item.generatedName) {
        item.generatedName = ui(`收藏 ${item.number}`, `Favorite ${item.number}`); item.label = item.generatedName;
      }
    }
    for (const item of imported) item.check.setAttribute('aria-label', tr('添加 ') + item.label);
    for (const selector of ['#syncStatus', '#scanStatus', '#shareStatus', '#importStatus', '#deleteSummary', '#deleteProgress', '#message', '#personalEditorStatus', '#personalDetectionStatus', '#personalSettingsStatus', '#sendStatus', '#sendSummary']) {
      const node = $(selector); node.textContent = tr(node.textContent);
    }
    for (const node of root.querySelectorAll('.import-card p,.import-card select option,.metadata-import-row select option')) node.textContent = tr(node.textContent);
    personalDraft?.rows.forEach(entry=>entry.refreshCopy?.());
    if (personalDraft) updatePersonalImportCount();
    if (organizationDraft) { populateGroupChoices(true); refreshOrganizationImpact(); }
    if (editorItem && $('#personalEditor').open) {
      refreshPersonalGroupChoices();
      $('#personalDetectionStatus').textContent=ui('自动检测：','Automatic detection: ')+detectionText(editorItem);
    }
    const scroll = $('main').scrollTop; render(); $('main').scrollTop = scroll;
    window.dispatchEvent(new CustomEvent('spga:layout-change'));
  }
  for (const button of root.querySelectorAll('[data-workspace-locale]')) button.onclick=()=>{
    const locale=button.dataset.workspaceLocale;
    setWorkspaceLocale(locale);
    window.dispatchEvent(new CustomEvent('spga:locale-request',{detail:locale}));
  };
  host.__setLocale = setWorkspaceLocale;
  const localeChanged = event => setWorkspaceLocale(event.detail);
  window.addEventListener('spga:locale-change', localeChanged);
  host.__open = revealWorkspace;
  host.__close = hideWorkspace;
  function minimizeWorkspace() {
    if (root.querySelector('dialog[open]')) return;
    closeFlyouts(); dismissActionNotice(); stopFavoritesSync();
    host.dataset.open = host.dataset.managed = 'false'; host.style.display = 'none'; mini.hidden = true; count();
    window.dispatchEvent(new CustomEvent('spga:layout-change'));
    document.getElementById('spga-quick-toggle')?.focus();
  }
  mini.onclick = () => { if (!host.isConnected) { mini.remove(); return; } revealWorkspace(); $('#minimize').focus(); };
  function hideWorkspace(back = false) {
    if (busy()) {
      stop = importStopped = sendStopped = true; sendPrepareGeneration++; $('#scanStatus').textContent = tr('正在停止后续操作，请等待当前结果后关闭。'); return false;
    }
    scanCancelled = true; activeRequests.forEach(controller => controller.abort());
    for (const dialog of root.querySelectorAll('dialog[open]')) closeDialog(dialog);
    closeFlyouts(); dismissActionNotice(); stopFavoritesSync();
    host.dataset.open = host.dataset.managed = 'false'; host.style.display = 'none'; mini.hidden = true;
    window.dispatchEvent(new CustomEvent('spga:layout-change'));
    if (back) window.dispatchEvent(new CustomEvent('spga:collections-back'));
    return true;
  }
  $('#helperCredit').onclick = () => window.dispatchEvent(new CustomEvent('spga:credit-celebrate'));
  $('#minimize').onclick = minimizeWorkspace;
  $('#close').onclick = () => hideWorkspace();
  function renderNavigation() {
    const nav = helperNavigation('manage', language.locale);
    nav.querySelector('[data-view=quick]').onclick = () => {
      if (!busy() && host.dataset.open === 'true') openQuickPicker();
    };
    nav.querySelector('[data-view=avatar]').onclick = () => {
      if (!busy() && host.dataset.open === 'true') hideWorkspace(true);
    };
    $('.workspace-tabs').replaceWith(nav);
  }
  renderNavigation();
  // DOM events also work between Tampermonkey's isolated world and SeaTalk's page realm.
  // The sample is resolved locally for an existing preset. No URL is stored or broadcast.
  host.addEventListener('spga:preview-sample', event => {
    try {
      const {id, image} = event.detail;
      if (workspaceAccountState !== 'ready' || !presets.some(item => item.gifId === id) ||
          !(image instanceof HTMLImageElement) || image.isConnected) return;
      assertWorkspaceAccount();
      image.src = validPreviewUrl(favoritesSyncServices.fileUrl, id);
    } catch (_) { /* Leave an unavailable preview if the sample cannot be resolved. */ }
  });
  host.addEventListener('spga:verify-avatar-account', () => {
    if (workspaceAccountState !== 'ready') return;
    try { assertWorkspaceAccount(); } catch (_) { return; }
    host.dispatchEvent(new Event('spga:avatar-account-current'));
  });
  $('#zoomClose').onclick = () => closeDialog($('#zoom'));
  $('#guideOpen').onclick = () => { if (openDialog($('#guideDialog'))) $('#guideClose').focus(); };
  $('#guideClose').onclick = () => closeDialog($('#guideDialog'));
  $('#outputClose').onclick = () => closeDialog($('#output'));
  $('#export').onclick = () => {
    const selected = selection();
    if (selected.some(item => !item.label.trim())) { $('#scanStatus').textContent = tr('请先填写已选表情的分享名称。'); return; }
    $('#output textarea').value = JSON.stringify(selected.map(item => ({ label: item.label.trim(), gifId: item.gifId })), null, 2);
    $('#message').textContent = ui(`共 ${selected.length} 个，仅含名称与表情标识。`, `${selected.length} stickers; names and resource IDs only.`); openDialog($('#output'));
  };
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText($('#output textarea').value); $('#message').textContent = tr('已复制'); notifyAction($('#message').textContent); } catch (_) { $('#output textarea').select(); $('#message').textContent = tr('请按 ⌘C / Ctrl+C 复制'); notifyAction($('#message').textContent, 'info'); } };
  $('#download').onclick = () => {
    try {
      const text = $('#output textarea').value, total = JSON.parse(text).length;
      downloadMetadata(text, 'seatalk-selected-stickers.json');
      $('#message').textContent = ui(`已发起导出 ${total} 个表情：seatalk-selected-stickers.json。请查看浏览器下载。`, `Download requested for ${total} stickers: seatalk-selected-stickers.json. Check browser downloads.`);
      notifyAction($('#message').textContent);
    } catch (_) { $('#message').textContent = ui('导出失败，请重试。','Export failed. Try again.'); notifyAction($('#message').textContent, 'error'); }
  };
  /* WORKSPACE_CHROME */
  /* PERSONAL_UI */
  /* FAVORITES_ORGANIZATION */
  /* SEND_UI */
  /* QUICK_PICKER */
  /* CHAT_CAPTURE */
  /* WORKSPACE_TASKS */
  /* WORKSPACE_GEOMETRY */
  /* SHARE_UI */
  let favoritesSyncTimer = null, favoritesSyncServices = null;
  function stopFavoritesSync() {
    if (favoritesSyncTimer !== null) clearInterval(favoritesSyncTimer);
    favoritesSyncTimer = null;
  }
  function startFavoritesSync() {
    if (favoritesSyncTimer !== null) return;
    favoritesSyncTimer = setInterval(() => {
      if (!host.isConnected) { dismissActionNotice(); stopFavoritesSync(); return; }
      syncFavorites();
    }, 1500);
  }
  function syncFavorites(manual = false) {
    if (!host.isConnected || host.dataset.open !== 'true' || document.hidden) return;
    if (busy() || scanning || rubberBand || root.querySelector('dialog[open]') || workspaceAccountState !== 'ready') {
      if (manual) notifyAction(ui('暂不能同步：请等待当前操作完成、关闭弹窗，并确认账号已就绪。','Sync unavailable. Wait for the current operation, close dialogs and check account readiness.'), 'info');
      return;
    }
    try { assertWorkspaceAccount(); }
    catch (_) {
      workspaceFailure = 'ACCOUNT_CHANGED'; workspaceAccountState = 'failed'; stopFavoritesSync(); count();
      $('#syncStatus').textContent = ui('账号已变化，自动同步已停止。请刷新网页后重新打开。', 'Account changed. Sync stopped. Reload the page and reopen the helper.');
      if (!favoritesRead) renderEmpty();
      if (manual) notifyAction($('#syncStatus').textContent, 'error');
      return;
    }
    let latest;
    try {
      const stored = favoritesSyncServices?.store.getState()?.messages?.customStickers;
      if (Array.isArray(stored) && (stored.length || favoritesRead)) {
        latest = stored.map(entry => {
          const id = [entry.id, entry.url].find(value => validMetadataId(value));
          if (!id) throw Error('UNREADABLE_FAVORITE');
          return { id, name: entry.name, url: validPreviewUrl(favoritesSyncServices.fileUrl, id) };
        });
      } else latest = liveSource(false).list;
    }
    catch (_) {
      $('#syncStatus').textContent = ui('暂时无法读取收藏，已保留当前列表。可打开爱心收藏面板后点击同步收藏。', 'Favorites are temporarily unavailable. List kept; open SeaTalk’s Favorites tab and choose Sync favorites.');
      if (!favoritesRead) renderEmpty();
      if (manual) notifyAction($('#syncStatus').textContent, 'error');
      return;
    }
    const current = new Map(items.filter(item => !item.deleted).map(item => [item.gifId, item]));
    const next = [], ids = new Set();
    for (const entry of latest) {
      if (typeof entry.id !== 'string' || !/^[a-zA-Z0-9]{32,}$/.test(entry.id) || ids.has(entry.id)) continue;
      let url;
      try { url = new URL(entry.url); } catch (_) { continue; }
      if (!isFavoritePreviewUrl(url, entry.id)) continue;
      ids.add(entry.id);
      const number = next.length + 1, providedName = known.get(entry.id) || entry.name;
      let item = current.get(entry.id);
      if (!item) {
        const generatedName = providedName ? null : ui(`收藏 ${number}`, `Favorite ${number}`);
        item = { gifId: entry.id, url: url.href, label: String(providedName || generatedName).slice(0,80), originalLabel: String(providedName || generatedName).slice(0,80), number, generatedName, existing: known.has(entry.id), selected: false, animation: 'unknown' };
      }
      next.push({ item, url: url.href, number });
    }
    // Never replace the workspace with a partially validated native collection.
    if (ids.size !== new Set(latest.map(entry => entry.id)).size) {
      $('#syncStatus').textContent = ui('部分收藏数据暂不可读，已保留当前列表。稍后重试同步。', 'Some favorites are unreadable. Current list kept; sync will retry.');
      if (!favoritesRead) renderEmpty();
      if (manual) notifyAction($('#syncStatus').textContent, 'error');
      return;
    }
    const firstRead = !favoritesRead; favoritesRead = true;
    const active = activeItems();
    const changed = active.length !== next.length || next.some((row,index) => active[index] !== row.item || row.item.url !== row.url);
    if (changed) {
      const added = next.filter(row => !current.has(row.item.gifId)).length;
      const removed = active.filter(item => !ids.has(item.gifId)).length;
      for (const old of items) if (!ids.has(old.gifId)) { old.deleted = true; old.selected = false; }
      items.splice(0, items.length, ...next.map(({item,url,number}) => { item.url = url; item.number = number; return item; }));
      refreshPersonalLabels();
      $('#syncStatus').textContent = firstRead && !manual ? '' : ui(`收藏已同步：新增 ${added} 个，移除 ${removed} 个。`, `Favorites synced: ${added} added, ${removed} removed.`);
    } else if (manual) {
      $('#syncStatus').textContent = ui('收藏已同步，无新增或移除。', 'Favorites synced. No additions or removals.');
    } else if ($('#syncStatus').textContent && !$('#syncStatus').textContent.includes(ui('收藏已同步', 'Favorites synced'))) {
      $('#syncStatus').textContent = '';
    }
    if (firstRead && !changed) renderEmpty();
    if (manual) notifyAction($('#syncStatus').textContent);
  }
  $('#syncFavorites').onclick = () => syncFavorites(true);
  let workspaceReady = null;
  function ensureWorkspaceReady() {
    // Coalesce overlapping opens. Only an unbound workspace may retry discovery.
    if (workspaceReady) return workspaceReady;
    workspaceAccountState = 'pending';
    if (workspaceFailure) { workspaceFailure = ''; $('#scanStatus').textContent = ''; renderEmpty(); }
    workspaceReady = discoverShareServices().then(async services => {
      if (!host.isConnected) return;
      workspaceAccountCheck = createWorkspaceAccountGuard(services, mountedAtOpen,
        () => mountedAtOpen ? liveSource(false).list : null);
      favoritesSyncServices = services;
      await loadPersonalSettings(services);
      assertWorkspaceAccount();
      workspaceAccountState = 'ready';
      count();
      if (host.dataset.open === 'true') { startFavoritesSync(); syncFavorites(); }
    }).catch(error => {
      workspaceFailure = workspaceAccountCheck ? 'ACCOUNT_CHANGED' : error?.message;
      if (!workspaceAccountCheck) workspaceReady = null;
      workspaceAccountState = 'failed';
      $('#scanStatus').textContent = favoritesServiceMessage(workspaceFailure);
      count(); renderEmpty();
    });
    return workspaceReady;
  }
  /* AVATAR_WORKSHOP */
  syncChrome();
  render();
  if (workshop) openAvatarStudio(studioProfile, '', null, entry === 'group-workshop', studioIntent);
  else if (entry === 'quick') void openQuickPicker();
  else void ensureWorkspaceReady();
  window.dispatchEvent(new CustomEvent('spga:layout-change'));
  return { sourceCount: source.length, uniqueCount: items.length, existingCount: items.filter(item => item.existing).length };
}
