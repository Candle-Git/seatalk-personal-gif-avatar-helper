// ==UserScript==
// @name         SeaTalk 表情助手
// @name:zh-CN   SeaTalk 表情助手 · v5.8.0
// @name:en      SeaTalk Sticker Helper · v5.8.0
// @namespace    https://seatalkweb.com/
// @version      5.8.0
// @description  快选发送、分组整理和分享表情，用头像工坊为自己或群组制作方形头像和循环 GIF。
// @description:en Send, organize and share stickers. Create square photos or looping GIF avatars for your profile or a group you can edit.
// @author       Yixin.Zhong × Codex
// @match        https://seatalkweb.com/*
// @match        https://*.seatalkweb.com/*
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @connect      f.haiserve.com
// @run-at       document-idle
// @downloadURL  https://update.greasyfork.org/scripts/588931/SeaTalk%20Sticker%20Helper.user.js
// @updateURL    https://update.greasyfork.org/scripts/588931/SeaTalk%20Sticker%20Helper.meta.js
// ==/UserScript==

(function () {
  "use strict";

  /*
   * 从聊天输入框工具栏打开表情快选。
   * 在管理页中选择、分组和备注。批量发送会列出会话与所选表情供核对。
   */

  // 沿用语言和窗口设置。头像候选仅在本次页面会话中保留。
  const STORAGE_KEY = "seatalk-personal-gif-avatar-helper-v1";
  const PANEL_ID = "seatalk-personal-gif-avatar-panel";
  const TOGGLE_ID = "seatalk-personal-gif-avatar-toggle";
  const STYLE_ID = "seatalk-personal-gif-avatar-style";
  const SUCCESS_MODAL_ID = "seatalk-personal-gif-avatar-success-modal";
  const DIAGNOSTIC_REPORT_ID = "seatalk-personal-gif-avatar-report";
  const UPDATE_MODAL_ID = "seatalk-personal-gif-avatar-update-modal";
  const EASTER_EGG_LAYER_ID = "seatalk-personal-gif-avatar-easter-egg";
  // 界面显示已安装的脚本版本，更新提示单独记录已读状态。
  const SCRIPT_VERSION = "5.8.0";
  const UPDATE_NOTICE_VERSION = SCRIPT_VERSION;

  // 动图验证只读取 SeaTalk 图片域名中的候选文件，不会上传、保存或打印带签名参数的地址。
  // 20 MB 上限和 8 秒超时用于避免异常大文件或失效链接让页面一直等待。
  const MAX_ANIMATION_FILE_BYTES = 20 * 1024 * 1024;
  const ANIMATION_REQUEST_TIMEOUT_MS = 8000;
  const ANIMATION_RESULT_CACHE = new Map();

  // Tampermonkey 脚本运行在隔离环境里，不能直接改网页自己的 webpack 模块。
  // 通过 unsafeWindow 的页面 Function 创建 Hook，再使用 CustomEvent 通信。
  // 不插入内联 script；执行仍须符合页面 CSP（当前允许 unsafe-eval）。
  const HOOK_EVENTS = {
    configEvent: "seatalk-personal-gif-avatar:set-config",
    statusEvent: "seatalk-personal-gif-avatar:hook-status",
  };

  // 当前文件夹 gif头像 目录里的预置 GIF。浏览器脚本不能直接读取本地目录，
  // 所以把文件名里的展示名和 GIF ID 预先写进脚本，作为抓取失败时的兜底选择。
  const LOCAL_GIF_PRESETS = [
    {
      label: "中指537",
      gifId: "7d255324fce9d57231273fbc6ec186a90b070500000a0fd21780963208011057",
    },
    {
      label: "像素悲伤蛙",
      gifId: "38e2095c07ccc5a036f50a56b4ed0c2b0b07050000000c6b0000000002020085",
    },
    {
      label: "全力研读小八",
      gifId: "baa2f40fca89613a479ddc196efaaad40b0705000003f1891780358408011068",
    },
    {
      label: "哽咽狗狗",
      gifId: "3c1c250fa86e5b54383043ad69d3ef3e0b0705000008074e000000000202002d",
    },
    {
      label: "大笑汤姆",
      gifId: "82adaf3c4081c12d888337832d2b1ec60b070500000af66716749504040200bc",
    },
    {
      label: "嬉皮笑脸药水哥",
      gifId: "1320eb6cf7a56857986a5284aa819a900b070500000369661675209604020021",
    },
    {
      label: "害羞猫猫",
      gifId: "5d4fee95e1f3055f206519f7f1a58f910b070500000af1d200000000020200cb",
    },
    {
      label: "旋转537",
      gifId: "8fdbb01ee79801bdf320b22f458389d70b0705000001fa04178035840801100d",
    },
    {
      label: "月薪猫",
      gifId: "6e661d2983e5205a9d914155b72396da0b070500001274a617800128080110a5",
    },
    {
      label: "猥琐小八",
      gifId: "501fe0b896d2670bdd2241ef5e2f31cd0b070500000053dd1780963208011065",
    },
    {
      label: "王八拳537",
      gifId: "32edd09ee593d5b46dfb1b0d39bae96f0b070500000d5b301780358408011078",
    },
    {
      label: "玲娜贝儿Yes",
      gifId: "9fb05cdb73e1c57cd5d9715d9a8d3e7c0b0705000012b96a0000000002010016",
    },
    {
      label: "私密马赛自嘲熊",
      gifId: "49284519c7994204bddae4f0eadbec980b0705000003c0dc1772064008011014",
    },
    {
      label: "美少女jiyi",
      gifId: "b85fdeb54f129ea6ee22258515ed0b820b0705000002a37e1780358408011036",
    },
    {
      label: "让我保护你药水哥",
      gifId: "22362c7fc7f296442ea07a92710df0e80b070500000d7d29167520960402000a",
    },
    {
      label: "跳舞猴",
      gifId: "df8a6df4dea01a63a3365079f741f0c50b070500000eda131677456004020053",
    },
    {
      label: "蹦迪自嘲熊",
      gifId: "bb6a3e1277454df270d7b3671c0145d00b0705000002d0bd17720640080110fc",
    },
    {
      label: "马猴烧酒jiyi",
      gifId: "d1c1fb1d3e551ac5f2068d1dffda0ef40b070500000c7d8f178096320801100f",
    },
  ].map((preset) => ({
    ...preset,
    key: `local-${preset.gifId.slice(0, 12)}`,
    previewUrl: buildPreviewUrl(preset.gifId),
    source: "local",
  }));

  const I18N = {
    zh: {
      title: "SeaTalk 表情助手",
      scanCheckingAnimation: "正在读取候选图片并确认是否真的会动，请稍候...",
      scanSuccessVerified: "找到 {animated} 张动图，已展示最近 {shown} 张。",
      scanEmptyVerified: "未找到可用的动态表情。请在聊天中发送 GIF 表情后重试。",
      scanSuccess: "已从当前聊天找到 {count} 个 GIF，并选中最新一个。",
      scanEmpty: "当前聊天没有找到 GIF。请先发送一个 GIF，并关闭表情面板后重试。",
      scanSuccessFiltered: "找到 {count} 个可用 GIF 表情，已忽略 {skipped} 个普通 GIF 图片文件。",
      scanEmptyFiltered: "发现 {skipped} 个普通 GIF 图片文件，但头像只支持 SeaTalk 表情。请用表情按钮发送 GIF 后重试。",
      unsupportedGif: "这个资源不是 SeaTalk GIF 表情，不能用于动态头像。",
      waitingForSeaTalk: "正在等待 SeaTalk 加载，请勿重复点击...",
      compatibilityAlert: "SeaTalk 还没准备好。请刷新页面，或点击下方按钮重新检查。",
      retryDirect: "重新检查并应用",
      selectedTitle: "头像预览",
      selectedFromChat: "当前聊天里的 GIF",
      selectedSample: "示例 GIF",
      selectedSaved: "上次选择的 GIF",
      noSelection: "还没有选择 GIF",
      noSelectionHelp: "从当前聊天找一张动态表情，或试试随机示例。",
      selectedReady: "已准备好，点击下方按钮即可更换。",
      selectedChecking: "已选好，点击应用时会检查头像服务。",
      selectedApplying: "正在提交头像更新。",
      apply: "更换我的头像…",
      applyLoading: "正在应用 GIF 头像...",
      applyDisabled: "请先选择一个 GIF",
      candidatesSummary: "当前聊天找到的 GIF",
      candidatesEmpty: "还没有抓取当前聊天。",
      candidateLatest: "刚刚找到",
      candidateEarlier: "更早的结果 {number}",
      choose: "选用",
      examplesSummary: "更多示例 GIF",
      examplesDescription: "没有合适的 GIF 时，也可以从示例库手动挑选。",
      examplePlaceholder: "选择一个示例 GIF",
      exampleLabel: "示例 GIF {number}",
      diagnosticsSummary: "运行状态与调试信息",
      diagnosticsEmpty: "当前页面还没有诊断记录。",
      statusReady: "运行正常，可以直接更换头像。",
      statusChecking: "点击应用时会检查头像服务。",
      statusApplying: "正在更新头像。",
      requestStillPending: "上一请求仍在等待接口返回，请勿重复提交。",
      statusError: "遇到问题，请展开调试信息查看详情。",
      verificationConfirmed: "SeaTalk 已确认更新成功。页面头像显示可能有短暂缓存。",
      verificationObserved: "页面头像已同步更新。",
      successTitle: "GIF 成功！",
      successMessage: "快去给你的同事炫耀吧",
      successSubtitle: "你的动态头像已经成功上线。",
      successClose: "好耶！",
      nativeViewUnavailable: "头像已保存，SeaTalk 主界面暂未显示。刷新页面即可继续。",
      reloadSeaTalk: "刷新 SeaTalk",
      updateBadge: "NEW",
      updateVersion: "版本 {version}",
      updateTitle: "四季场景与头像试衣间",
      updateSubtitle: "聊天窗口随季节变化，头像也能一次试六套。",
      updateHighlightOne: "在头像工坊选图，打开「试衣间」试试「心 Sea 工作」",
      updateHighlightTwo: "点爱心在当前浏览器保存搭配，最多 12 套",
      updateHighlightThree: "在「设置 → 通用」跟随当地季节、手选场景或关闭",
      updateHighlightFour: "试穿只更新预览，确认后才更换头像",
      updateClose: "知道了，去试试！",
      toggleLabel: "语言",
      helperToggle: "SeaTalk 表情助手",
      dragHint: "可拖动到不挡操作的位置",
      credit: "Yixin.Zhong × Codex 制作",
      creditEasterEggMessage: "今天也要开心呀！",
      diagnosticSuccessGeneric: "技术检查通过。",
      hookStartFailed: "页面 Hook 启动失败（{code}）。请确认已授权新版脚本并刷新 SeaTalk；若仍失败，请提供此错误码和 Console 中的 CSP 报错。",
      diagnosticErrorGeneric: "检测到技术问题，请重试或把匿名化截图发给维护者。",
      diagnosticInfoGeneric: "已记录一条运行信息。",
      diagnosticApiConfirmed: "SeaTalk 接口已确认头像更新成功。",
      diagnosticVisualPending: "页面没有返回可识别的新头像地址，但不会影响已成功的更新。",
    },
    en: {
      title: "SeaTalk Sticker Helper",
      scanCheckingAnimation: "Reading candidate images and checking whether they really animate...",
      scanSuccessVerified: "Found {animated} animated stickers. Showing the latest {shown}.",
      scanEmptyVerified: "No animated stickers found. Send a GIF sticker in the chat and try again.",
      scanSuccess: "Found {count} GIFs in this chat and selected the latest one.",
      scanEmpty: "No GIF was found in this chat. Send one, close the emoji panel, and try again.",
      scanSuccessFiltered: "Found {count} usable GIF stickers and ignored {skipped} regular GIF image files.",
      scanEmptyFiltered: "Found {skipped} regular GIF image files, but only SeaTalk stickers can be used. Send a GIF with the sticker button and try again.",
      unsupportedGif: "This item is not a SeaTalk GIF sticker and cannot be used as an animated avatar.",
      waitingForSeaTalk: "Waiting for SeaTalk to load. No need to click again...",
      compatibilityAlert: "SeaTalk is not ready yet. Refresh the page or try the check again below.",
      retryDirect: "Check again and apply",
      selectedTitle: "Avatar preview",
      selectedFromChat: "GIF from this chat",
      selectedSample: "Sample GIF",
      selectedSaved: "Previously selected GIF",
      noSelection: "No GIF selected yet",
      noSelectionHelp: "Get an animated sticker from the chat or try a sample.",
      selectedReady: "Ready. Use the button below to update your avatar.",
      selectedChecking: "Selected. The avatar service is checked when you apply.",
      selectedApplying: "Submitting the avatar update.",
      apply: "Change my avatar…",
      applyLoading: "Applying GIF avatar...",
      applyDisabled: "Select a GIF first",
      candidatesSummary: "GIFs found in this chat",
      candidatesEmpty: "This chat has not been scanned yet.",
      candidateLatest: "Latest result",
      candidateEarlier: "Earlier result {number}",
      choose: "Use",
      examplesSummary: "More sample GIFs",
      examplesDescription: "You can also manually choose a sample when you do not have a GIF ready.",
      examplePlaceholder: "Choose a sample GIF",
      exampleLabel: "Sample GIF {number}",
      diagnosticsSummary: "Status and diagnostics",
      diagnosticsEmpty: "No diagnostics on this page yet.",
      statusReady: "Everything is ready. You can update your avatar now.",
      statusChecking: "The avatar service is checked when you apply.",
      statusApplying: "Updating your avatar.",
      requestStillPending: "The previous request is still pending. Please wait before submitting again.",
      statusError: "Something went wrong. Expand diagnostics for details.",
      verificationConfirmed: "SeaTalk confirmed the update. The visible avatar may be briefly cached.",
      verificationObserved: "The avatar is now updated on the page.",
      successTitle: "GIF applied!",
      successMessage: "Go show it off to your teammates",
      successSubtitle: "Your animated avatar is now live.",
      successClose: "Love it!",
      nativeViewUnavailable: "Your avatar was saved. Refresh SeaTalk to restore the main view.",
      reloadSeaTalk: "Refresh SeaTalk",
      updateBadge: "NEW",
      updateVersion: "Version {version}",
      updateTitle: "Seasonal scenes and avatar looks",
      updateSubtitle: "Seasonal chat effects and six looks to try on your avatar.",
      updateHighlightOne: "Pick an image in the workshop, then try Sea-rious Work in Looks.",
      updateHighlightTwo: "Tap the heart to save up to 12 looks in this browser.",
      updateHighlightThree: "Use Settings → General to follow local seasons, choose a scene or turn it off.",
      updateHighlightFour: "Trying a look only updates the preview. Confirm to change your avatar.",
      updateClose: "Got it — let me try!",
      toggleLabel: "Language",
      helperToggle: "SeaTalk Sticker Helper",
      dragHint: "Drag this button anywhere convenient",
      credit: "Made by Yixin.Zhong × Codex",
      creditEasterEggMessage: "Have a lovely day!",
      diagnosticSuccessGeneric: "Technical check passed.",
      hookStartFailed: "Page hook failed to start ({code}). Approve the updated userscript permissions and reload SeaTalk. If it persists, share this code and the Console CSP error.",
      diagnosticErrorGeneric: "A technical issue was detected. Retry or share an anonymized screenshot with the maintainer.",
      diagnosticInfoGeneric: "A runtime event was recorded.",
      diagnosticApiConfirmed: "SeaTalk confirmed the avatar update.",
      diagnosticVisualPending: "The page did not expose a recognizable new avatar URL, but the confirmed update is unaffected.",
    },
  };

  function getDefaultLocale() {
    return /^zh\b/i.test(String(navigator.language || "")) ? "zh" : "en";
  }

  function t(key, variables = {}) {
    const dictionary = I18N[state.locale] || I18N.zh;
    let value = dictionary[key] ?? I18N.zh[key] ?? key;
    for (const [name, replacement] of Object.entries(variables)) {
      value = value.replaceAll(`{${name}}`, String(replacement));
    }
    return value;
  }

  const groupUI = { mode: "personal", context: null, pending: null, sequence: 0, message: "", dialog: null };
  const avatarCheck = { sequence: 0, active: 0, checkpoint: "", restored: false };
  const CHECK_STORAGE_KEY = STORAGE_KEY + ":check:" + SCRIPT_VERSION;
  const CHECK_MESSAGES = {
    CHECK_MODULES: ["正在查找头像模块并观察主界面", "Checking avatar modules and observing the main view"],
    CHECK_PROFILE: ["正在读取当前个人资料并观察主界面", "Reading your profile and observing the main view"],
    CHECK_OK: ["两步检查均完成，观察期间主界面持续可见", "Both checks completed and the main view stayed visible"],
    CHECK_NO_VIEW: ["检查开始时未找到可见的 SeaTalk 主界面", "The SeaTalk main view was unavailable before the check"],
    CHECK_MODULES_VIEW_LOST: ["查找模块期间，SeaTalk 主界面消失", "The main view disappeared during the module check"],
    CHECK_PROFILE_VIEW_LOST: ["读取资料期间，SeaTalk 主界面消失", "The main view disappeared during the profile check"],
    CHECK_MODULES_FAILED: ["头像模块检查失败", "The avatar module check failed"],
    CHECK_PROFILE_FAILED: ["当前账号的资料读取检查失败", "The profile check for the current account failed"],
    CHECK_MODULES_TIMEOUT: ["等待头像模块超时", "The module check timed out"],
    CHECK_PROFILE_TIMEOUT: ["等待读取资料超时", "The profile check timed out"],
    CHECK_HOOK_FAILED: ["页面未响应检查请求", "The page did not acknowledge the check"],
    CHECK_BUSY: ["另一项头像操作正在进行，检查未开始", "Another avatar operation is active"],
  };
  const state = {
    avatarPanelReady: false,
    selected: null,
    recentCandidates: [],
    enabled: false,
    hookStatus: "页面脚本尚未就绪。",
    pendingTimer: null,
    verificationTimer: null,
    directUpdaterReady: false,
    chunkName: "",
    diagnosticEvents: [],
    pageHookReady: false,
    diagnosticStartedAt: Date.now(),
    diagnosticAttempt: 0,
    diagnosticAttemptAt: 0,
    activeOperation: null,
    requestPending: false,
    requestSlow: false,
    manualDiagnosticReport: "",
    diagnosticCopyRequest: 0,
    successModalShownForGifId: "",
    locale: getDefaultLocale(),
    candidatesOpen: false,
    examplesOpen: false,
    diagnosticsOpen: false,
    showDelayedLoading: false,
    loadingTimer: null,
    apiConfirmedGifId: "",
    activeAction: "",
    filteredImageCount: 0,
    staticImageCount: 0,
    unverifiedImageCount: 0,
    checkedCandidateCount: 0,
    animatedCandidateCount: 0,
    scanInProgress: false,
    directUpdaterFailed: false,
    togglePosition: null,
    lastSeenUpdateNoticeVersion: "",
  };

// Shared by the userscript and the isolated workshop. Accept codes and short
// numeric statuses only. Never accept a URL, an error object, a profile,
// arbitrary event text or a file as a log entry.
function createStudioDiagnostics(publish){
  const phases={
    setup:'OPEN_PERSONAL OPEN_GROUP TARGET_READY TARGET_FAILED TARGET_CHANGED',
    preview:'SOURCE_CURRENT SOURCE_FILE SOURCE_FAVORITE SOURCE_STICKER SOURCE_FAILED GIF_READY PNG_READY RENDER_FAILED TOO_LARGE',
    readiness:'EDITOR_UNAVAILABLE PROFILE_BUSY FAVORITE_MISSING INVENTORY_LOADING INVENTORY_ROW INVENTORY_CONFLICT INVENTORY_DUPLICATE PICKER_REQUIRED REVIEW_REQUIRED READY',
    confirmation:'CONFIRM_GIF CONFIRM_PNG RECHECK MATCHED CONFIRM_AGAIN EXPIRED CANCELLED',
    favorites:'OPEN_PICKER SNAPSHOT ADD_SENT WAIT_SYNC FAVORITE_SEEN SYNC_DELAYED LIST_CHANGED AMBIGUOUS ASSIST',
    original:'CHECK_ORIGINAL CHECK_BYTES ORIGINAL_FAILED ORIGINAL_RETRY UNSUPPORTED DIFFERENT',
    transport:'READ_TIMEOUT READ_UNAVAILABLE REGISTER_TIMEOUT REGISTER_UNAVAILABLE',
    registration:'PREPARE_AVATAR REGISTER_START REGISTER_REPLY REGISTER_INVALID_REPLY REGISTER_REUSED REGISTER_FAILED',
    copy:'CHECK_COPY COPY_FAILED COPY_RETRY COPY_MATCHED',
    png:'PNG_UPLOAD PNG_VERIFY PNG_UPLOAD_FAILED PNG_VERIFY_FAILED NATIVE_EDITOR',
    submit:'CHECK_PROFILE SUBMIT UPDATE_REPLY READ_DENIED RATE_LIMITED STOPPED',
    verification:'VERIFY_AVATAR UPDATED UNCHANGED UPDATE_UNKNOWN',
    cleanup:'CLEANUP_CHECK CLEANUP_BASELINE_UNVERIFIED CLEANUP_LIST_CHANGED CLEANUP_NO_ACTION CLEANUP_CONTENT_CHANGED CLEANUP_TARGET_CHANGED CLEANUP_SENT CLEANUP_REPLY REMOVED ABSENT SKIPPED REMOVE_UNKNOWN RETURNED LINKED KEPT'
  };
  const allowed=new Map();
  for(const [stage,codes] of Object.entries(phases))for(const code of codes.split(' '))allowed.set(code,stage);
  const history=[];
  let sequence=0,started=0,confirmedAt=null;
  const number=(value,pattern)=>(typeof value==='number'||typeof value==='string') && pattern.test(String(value))?Number(value):null;
  const now=()=>globalThis.performance?.now?.()??Date.now();
  const record=(code,httpStatus=null,errorCode=null)=>{
    try{
      if(!allowed.has(code))return;
      const ts=now();
      if(code==='OPEN_PERSONAL' || code==='OPEN_GROUP'){
        started=ts;confirmedAt=null;
        history.push({attempt:++sequence,target:code==='OPEN_GROUP'?'group':'personal',source:'unknown',format:'unknown',
          favorite:'not_requested',avatar:'not_submitted',cleanup:'not_started',retries:{original:0,copy:0},
          requests:{favorite:0,registration:0,avatar:0,removal:0},events:[]});
        if(history.length>(publish?1:3))history.shift();
      }
      const current=history.at(-1);
      if(!current)return;
      const status=['ORIGINAL_FAILED','COPY_FAILED','REGISTER_REPLY','REGISTER_INVALID_REPLY','SOURCE_FAILED','TARGET_FAILED','PNG_VERIFY_FAILED'].includes(code)?
        number(httpStatus,/^[1-5]\d\d$/):null;
      const error=['REGISTER_REPLY','UPDATE_REPLY','CLEANUP_REPLY'].includes(code)?number(errorCode,/^-?\d{1,6}$/):null;
      if(current.events.at(-1)?.code===code && ['ORIGINAL_FAILED','COPY_FAILED','GIF_READY','PNG_READY'].includes(code) &&
         status===null && error===null)return;
      const elapsedMs=Math.max(0,Math.round(ts-started));
      if(code==='CONFIRM_GIF' || code==='CONFIRM_PNG')confirmedAt??=elapsedMs;
      const event={elapsedMs,stage:allowed.get(code),code};
      if(confirmedAt!==null)event.sinceConfirmMs=Math.max(0,elapsedMs-confirmedAt);
      if(status!==null)event.httpStatus=status;
      if(error!==null)event.errorCode=error;
      if(code.startsWith('SOURCE_') && code!=='SOURCE_FAILED'){
        current.source=code.slice(7).toLowerCase();
        current.format='unknown';
      }
      if(code==='RENDER_FAILED')current.format='unknown';
      if(code==='GIF_READY' || code==='CONFIRM_GIF' || code==='TOO_LARGE')current.format='gif';
      if(code==='PNG_READY' || code==='CONFIRM_PNG')current.format='png';
      if(code==='ADD_SENT'){current.favorite='requested';current.requests.favorite++;}
      if(code==='REGISTER_START')current.requests.registration++;
      if(code==='CLEANUP_SENT')current.requests.removal++;
      if(code==='FAVORITE_SEEN' || code==='MATCHED')current.favorite='observed';
      if(code==='CONFIRM_GIF' && current.source==='favorite' && !current.requests.favorite)current.favorite='existing';
      if(code==='KEPT' && !current.requests.favorite)current.favorite='existing';
      if(code==='ORIGINAL_RETRY')event.retry=++current.retries.original;
      if(code==='COPY_RETRY')event.retry=++current.retries.copy;
      if(code==='SUBMIT'){current.avatar='submitted';current.requests.avatar++;}
      if(code==='UPDATE_UNKNOWN' || code==='UPDATED' || code==='UNCHANGED' || code==='NATIVE_EDITOR')current.avatar=code.toLowerCase();
      if(code==='CLEANUP_CHECK')current.avatar='updated';
      if(event.stage==='cleanup')current.cleanup=code.toLowerCase();
      if((code==='CANCELLED'||code==='TARGET_CHANGED') && current.avatar==='updated')current.cleanup='remove_unknown';
      current.events.push(event);
      if(current.events.length>60){current.events.shift();current.truncated=true;}
      // One-way, bounded data. The receiver cannot invoke clipboard, download,
      // network, avatar, or sticker operations through this channel.
      publish?.(JSON.stringify([code,status,error]));
    }catch(_){/* Diagnostics cannot interrupt a user action. */}
  };
  function receive(data){
    if(typeof data!=='string' || data.length>96)return;
    try{
      const entry=JSON.parse(data);
      if(Array.isArray(entry) && entry.length===3)record(entry[0],entry[1],entry[2]);
    }catch(_){}
  }
  function summary(item,zh){
    const t=(a,b)=>zh?a:b;
    const last=item.events.at(-1)?.code;
    const code=last==='STOPPED'?item.events.at(-2)?.code:last;
    if(item.avatar==='updated'){
      if(item.cleanup==='removed')return t('头像已更换，临时表情已移除。','Avatar updated. Temporary sticker removed.');
      if(item.cleanup==='absent')return t('头像已更换，收藏里已没有临时表情。','Avatar updated. Temporary sticker already absent.');
      if(item.cleanup==='skipped')return t('头像已更换，未自动移除临时表情。','Avatar updated. Automatic removal skipped.');
      if(item.cleanup==='remove_unknown')return t('头像已更换，临时表情移除结果未确认。','Avatar updated. Removal not confirmed.');
      if(item.cleanup==='returned')return t('头像已更换，临时表情又出现在收藏。','Avatar updated. The sticker reappeared.');
      if(item.cleanup==='linked' || item.cleanup==='kept')return t('头像已更换，这张收藏已保留。','Avatar updated. Favorite kept.');
      if(item.cleanup.startsWith('cleanup_'))return t('头像已更换，正在核对临时表情。','Avatar updated. Checking temporary sticker.');
      return t('头像已更换。','Avatar updated.');
    }
    if(item.avatar==='submitted'||item.avatar==='update_unknown')return t('头像更换结果未确认，请先核对，避免重复提交。','Update unconfirmed. Check your avatar before retrying.');
    if(item.avatar==='native_editor')return t('已交给原生编辑器，需在 SeaTalk 确认。','Continue in the SeaTalk editor.');
    if(item.avatar==='unchanged')return t('已是当前头像，无需提交。','Already in use. No update needed.');
    if(code==='MATCHED')return t('已核对原图，等待再次确认。','GIF matched. Awaiting confirmation.');
    if(code==='TARGET_CHANGED')return t('目标发生变化，操作已停止。','Target changed. Stopped.');
    if(code==='TARGET_FAILED')return t('无法核对账号或目标，头像未提交。','Could not verify the target. Avatar not submitted.');
    if(code==='EDITOR_UNAVAILABLE')return t('无法核对上传入口，未提交头像。','Upload control unavailable. Avatar not submitted.');
    if(code==='PROFILE_BUSY')return t('SeaTalk 正在更新资料，本次未提交。','Profile update in progress. No new submission.');
    if(code==='INVENTORY_LOADING'||code==='PICKER_REQUIRED')return t('等待打开或加载收藏，头像未提交。','Waiting for Favorites. Avatar not submitted.');
    if(code==='INVENTORY_ROW')return t('有收藏暂时无法识别，头像未提交。','Unrecognized favorite. Avatar not submitted.');
    if(code==='INVENTORY_CONFLICT')return t('收藏标识不一致，头像未提交。','Conflicting favorite IDs. Avatar not submitted.');
    if(code==='INVENTORY_DUPLICATE')return t('收藏里有重复记录，头像未提交。','Duplicate favorites. Avatar not submitted.');
    if(code==='FAVORITE_MISSING')return t('原表情已不在收藏中，头像未提交。','Sticker no longer in Favorites. Avatar not submitted.');
    if(code==='REVIEW_REQUIRED')return t('上次结果待核对，本次未提交。','Check the previous result. No new submission.');
    if(code==='PNG_UPLOAD_FAILED')return t('PNG 上传未完成，头像未提交。','PNG upload incomplete. Avatar not submitted.');
    if(code==='PNG_VERIFY_FAILED')return t('无法核对已上传的 PNG，头像未提交。','Uploaded PNG not verified. Avatar not submitted.');
    if(code==='UNSUPPORTED')return t('无法确认图片格式，头像未提交。','File format not verified. Avatar not submitted.');
    if(code==='CANCELLED')return t('用户已关闭工坊，后续操作已停止。','Workshop closed. Further actions stopped.');
    if(code==='EXPIRED')return t('核对已超时，头像未提交。','Check expired. Avatar not submitted.');
    if(code==='DIFFERENT')return t('图片与预览不一致，头像未提交。','Image does not match preview. Avatar not submitted.');
    if(code==='AMBIGUOUS'||code==='LIST_CHANGED')return t('收藏发生变化，头像未提交。','Favorites changed. Avatar not submitted.');
    if(code==='READ_DENIED')return t('图片读取被拒绝，头像未提交。','Image access denied. Avatar not submitted.');
    if(code==='RATE_LIMITED')return t('图片读取次数受限，头像未提交。','Image rate limited. Avatar not submitted.');
    if(code==='REGISTER_FAILED')return t('动图已收藏，头像准备失败，未提交。','GIF in Favorites. Preparation failed before submission.');
    if(code==='COPY_FAILED')return t('动图已收藏，头像副本未能核对，未提交。','GIF in Favorites. Avatar copy not verified. No submission.');
    if(code==='ORIGINAL_FAILED')return t('新收藏原图读取失败，头像未提交。','Favorite could not be read. Avatar not submitted.');
    if(code==='SOURCE_FAILED'||code==='RENDER_FAILED'||code==='TOO_LARGE')return t('图片读取或生成失败，头像未提交。','Image preparation failed. Avatar not submitted.');
    if(item.favorite==='observed')return t('已看到新收藏，头像未提交。','New favorite observed. Avatar not submitted.');
    if(item.favorite==='requested')return t('已请求收藏，尚未核对成功。头像未提交。','Favorite requested, not verified. Avatar not submitted.');
    return t('尚未提交头像更换。','No avatar change submitted.');
  }
  const snapshots=(zh=false)=>history.map(item=>({summary:summary(item,zh),...item,
    retries:{...item.retries},requests:{...item.requests},events:item.events.map(e=>({...e}))}));
  return {record,receive,snapshots,description:zh=>history.length?summary(history.at(-1),zh):'',
    clear(){history.length=0;sequence=0;confirmedAt=null;}};
}

// Call only from a trusted button handler. Fixed filename and local blob,
// with no server or userscript-manager download permission.
function downloadDiagnosticReport(report){
  const url=URL.createObjectURL(new Blob([report],{type:'application/json;charset=utf-8'}));
  const link=document.createElement('a');
  try{
    link.download='SeaTalk-Diagnostics.json';link.href=url;link.hidden=true;
    document.body.append(link);link.click();
  }finally{
    link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
}

  const workshopDiagnostics = createStudioDiagnostics();
  const DIAGNOSTIC_CODES = {
    GROUP_CONTEXT_MISSING: ["discovery", "未识别到可编辑群：请打开群设置并保持打开", "Open and keep the editable target group settings visible"],
    GROUP_CONTEXT_READY: ["discovery", "已识别可编辑群，请核对界面群名", "Editable group detected; verify the displayed group name"],
    GROUP_APPLY_START: ["submit", "已确认目标，正在提交群头像", "Confirmed group avatar submission started"],
    GROUP_OBSERVED: ["verification", "页面已观察到目标群头像", "Target group avatar observed on page"],
    GROUP_PENDING: ["verification", "群头像结果未确认，保持提交锁定", "Group result unconfirmed; submissions remain locked"],
    GROUP_TARGET_CHANGED: ["submit", "群目标或权限已变化，未提交", "Group target or permission changed; not submitted"],
    HOOK_READY: ["hook", "页面连接已启动", "Page hook started"],
    PAGE_CONTEXT_UNAVAILABLE: ["hook", "无法访问页面上下文，请检查新增权限", "Page context unavailable; check userscript permissions"],
    PAGE_CONTEXT_EXECUTION_BLOCKED: ["hook", "页面执行被阻止，请检查 Console", "Page execution blocked; check Console"],
    HOOK_NO_ACK: ["hook", "未收到页面连接启动确认", "No page hook acknowledgement"],
    HOOK_START_FAILED: ["hook", "页面连接启动失败，请检查脚本权限和 Console", "Page hook failed; check userscript permissions and Console"],
    APPLY_START: ["submit", "开始本次头像更新", "Avatar update started"],
    MODULE_WAIT: ["discovery", "正在等待用户资料模块", "Waiting for profile module"],
    MODULE_MISSING: ["discovery", "未找到用户资料模块", "Profile module not found"],
    MODULE_IMPORT_FAILED: ["discovery", "用户资料模块导入失败", "Profile module import failed"],
    SERVICE_MISSING: ["discovery", "模块中未找到更新服务", "Update service not found in module"],
    SERVICE_READY: ["discovery", "头像更新服务已就绪", "Avatar update service ready"],
    ACCOUNT_MISSING: ["submit", "无法确认当前账号", "Current account could not be identified"],
    REQUEST_STILL_PENDING: ["submit", "接口仍在等待回报，暂不能重复提交；可复制诊断信息", "Request is still pending; another submission is blocked. You can copy diagnostics"],
    REQUEST_BUSY: ["submit", "上一请求尚未完成，本次提交未发送", "Previous request is still pending; this submission was not sent"],
    RESOURCE_REGISTER_START: ["submit", "正在将所选 GIF 登记为头像用途", "Registering the selected GIF for avatar use"],
    RESOURCE_REGISTERED: ["submit", "已取得头像用途资源，正在核对文件内容", "Avatar resource obtained; checking file content"],
    RESOURCE_CONTENT_VERIFIED: ["submit", "头像资源与原 GIF 内容一致", "Avatar resource content matches the original GIF"],
    RESOURCE_REGISTER_ERROR: ["submit", "头像资源登记失败，未提交头像更新", "Avatar registration failed; no avatar update submitted"],
    RESOURCE_INVALID: ["submit", "未取得有效的头像用途资源，未提交更新", "Valid avatar resource unavailable; no update submitted"],
    RESOURCE_CONTENT_ERROR: ["submit", "资源内容核对失败，未提交头像更新", "Resource content check failed; no avatar update submitted"],
    RESOURCE_PROFILE_MISSING: ["submit", "无法核对当前个人资料，未提交头像更新", "Current profile unavailable; no avatar update submitted"],
    RESOURCE_PROFILE_CHANGED: ["submit", "个人资料已变化，已停止本次更新", "Profile changed; this update was stopped"],
    RESOURCE_ACCOUNT_CHANGED: ["submit", "登录账号已变化，已停止本次更新", "Account changed; this update was stopped"],
    RESOURCE_OPERATION_CHANGED: ["submit", "操作已失效，已停止本次更新", "Operation is no longer active; update stopped"],
    RESOURCE_SERVICE_MISSING: ["submit", "头像资源服务不兼容，未提交头像更新", "Avatar resource service incompatible; no update submitted"],
    RESOURCE_FILE_URL_MISSING: ["discovery", "未找到图片地址服务", "Image URL service not found"],
    RESOURCE_FILE_URL_AMBIGUOUS: ["discovery", "图片地址服务匹配不唯一", "Multiple image URL services matched"],
    RESOURCE_PROFILE_SERVICE_MISSING: ["discovery", "未找到个人资料读取服务", "Profile read service not found"],
    RESOURCE_MODULE_DECLARATIONS_INVALID: ["discovery", "无法唯一确认当前版本的头像模块", "Could not identify the current build’s avatar modules unambiguously"],
    RESOURCE_ACCOUNT_MODULE_MISSING: ["discovery", "已加载资源中未找到兼容的账号模块", "No compatible account module found in loaded resources"],
    RESOURCE_ACCOUNT_MODULE_IMPORT_FAILED: ["discovery", "账号模块加载失败", "Account module import failed"],
    ACCOUNT_AMBIGUOUS: ["discovery", "登录账号匹配不唯一，已停止更新", "Multiple signed-in accounts matched; update stopped"],
    API_PENDING: ["submit", "正在提交头像更新", "Submitting avatar update"],
    API_SUCCESS: ["submit", "接口已确认更新成功", "API confirmed the update"],
    API_ERROR: ["submit", "接口返回错误，请检查 Console 后重试", "API returned an error; check Console before retrying"],
    VISUAL_SUCCESS: ["verification", "已观察到页面头像变化", "Avatar change observed on page"],
    NATIVE_VIEW_UNAVAILABLE: ["verification", "头像已保存，但 SeaTalk 主界面暂未显示", "Avatar saved, but the SeaTalk main view is unavailable"],
    VISUAL_PENDING: ["verification", "提交成功，页面显示待确认", "Update submitted; visual confirmation pending"],
    RESULT_TIMEOUT: ["verification", "未收到接口成功回报，也未观察到头像变化", "No API success or avatar change observed"],
  };

  function sanitizeDiagnosticText(value) {
    return String(value || "")
      .replace(/https?:\/\/[^\s<>"']+/gi, "[URL]")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL]")
      .replace(/\b[a-z0-9]{32,}\b/gi, "[RESOURCE]")
      .replace(/\b\d{5,}\b/g, "[ID]")
      .slice(0, 500);
  }

  function getDiagnosticEnvironment() {
    const safeVersion = value => typeof value === "string" && /^\d{1,6}(?:\.\d{1,6}){1,4}(?:-(?:alpha|beta|rc)\.?\d{1,4})?$/i.test(value) ? value : "unknown";
    const root = document.documentElement;
    const release = root?.getAttribute("data-release-hash");
    const ua = navigator.userAgent || "";
    const browser = ua.match(/(Edg|Firefox|FxiOS|CriOS|OPR)\/([0-9.]+)/) || ua.match(/(Chrome|Version)\/([0-9.]+)/);
    const os = /Windows NT/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" :
      /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Macintosh|Mac OS X/.test(ua) ? "macOS" :
      /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "unknown";
    const manager = typeof GM_info === "object" ? GM_info : {};
    return {
      script: SCRIPT_VERSION,
      seatalk: safeVersion(root?.getAttribute("data-web-semantic-version")),
      release: typeof release === "string" && /^[a-f0-9]{7,40}$/i.test(release) ? release : "unknown",
      os,
      browser: browser ? `${browser[1] === "Version" ? "Safari" : browser[1]}/${safeVersion(browser[2])}` : "unknown",
      manager: ["Tampermonkey", "Violentmonkey", "Greasemonkey"].includes(manager?.scriptHandler) ? manager.scriptHandler : "unknown",
      managerVersion: safeVersion(manager?.version),
    };
  }

  function addDiagnostic(message, level = "info", code = "", errorCode = null) {
    const now = Date.now();
    const entry = {
      time: new Date(now).toLocaleTimeString("en-GB", { hour12: false }),
      level: ["info", "success", "error"].includes(level) ? level : "info",
      // Free-form hook text may contain a name, URL or request identifier.
      // Keep only the level of uncoded events for legacy status indicators.
      message: "",
      code: typeof code === "string" && Object.hasOwn(DIAGNOSTIC_CODES, code) ? code : "",
      elapsedMs: Math.max(0, now - (state.diagnosticAttemptAt || state.diagnosticStartedAt)),
      attempt: state.diagnosticAttempt,
      errorCode: /^-?\d{1,6}$/.test(String(errorCode ?? "")) ? String(errorCode) : null,
    };
    const last = state.diagnosticEvents[0];
    if (last?.level === entry.level && last.code === entry.code && last.attempt === entry.attempt && last.errorCode === entry.errorCode) return;
    state.diagnosticEvents.unshift(entry);
    state.diagnosticEvents = state.diagnosticEvents.slice(0, 60);
  }

  function buildDiagnosticReport() {
    // Export only explicitly allowlisted fields and fixed messages. Never export
    // raw exception text, account IDs, selected GIFs, chat DOM, URLs or storage.
    return JSON.stringify({
      schema: 2,
      environment: getDiagnosticEnvironment(),
      workshop: workshopDiagnostics.snapshots(state.locale==="zh"),
      hookReady: state.pageHookReady,
      serviceReady: state.directUpdaterReady,
      ...(Object.hasOwn(CHECK_MESSAGES, avatarCheck.checkpoint) ? { avatarCheck: avatarCheck.checkpoint } : {}),
      attempt: state.diagnosticAttempt,
      events: state.diagnosticEvents.filter(e => Object.hasOwn(DIAGNOSTIC_CODES, e.code)).slice().reverse().map(e => ({
        attempt: e.attempt, elapsedMs: e.elapsedMs, level: e.level,
        stage: DIAGNOSTIC_CODES[e.code][0], code: e.code, errorCode: e.errorCode,
        message: DIAGNOSTIC_CODES[e.code][2],
      })),
    }, null, 2);
  }

  function showManualDiagnosticReport(report) {
    state.manualDiagnosticReport = report;
    let dialog = document.getElementById(DIAGNOSTIC_REPORT_ID);
    if (!dialog) {
      dialog = createElement("dialog", { attributes: { id: DIAGNOSTIC_REPORT_ID, "aria-label": "Sanitized diagnostic report" } });
      dialog.style.cssText = "width:min(640px,85vw);border:1px solid #bbb;border-radius:12px;padding:20px;color:#18243a;background:#fff";
      const help = createElement("p", { textContent: state.locale === "zh"
        ? "剪贴板不可用，请手动复制下方报告。内容已固定，后台状态更新不会改动它。"
        : "Clipboard unavailable. Copy the report below manually. This snapshot stays unchanged during background updates." });
      const output = createElement("textarea", { attributes: { readonly: "", "aria-label": "Sanitized diagnostic report" } });
      output.style.cssText = "width:100%;height:45vh;box-sizing:border-box;font:13px monospace";
      const close = createElement("button", { textContent: state.locale === "zh" ? "关闭" : "Close", attributes: { type: "button" } });
      close.addEventListener("click", () => dialog.close());
      dialog.addEventListener("close", () => {
        state.manualDiagnosticReport = "";
        dialog.remove();
      });
      dialog.append(help, output, close);
      // Outside PANEL_ID: renderPanel must never detach this node or selection.
      document.body.append(dialog);
    }
    const output = dialog.querySelector("textarea");
    output.value = state.manualDiagnosticReport;
    if (!dialog.open) dialog.showModal();
    output.focus();
    output.select();
  }

  async function copyDiagnosticReport(button) {
    const report = buildDiagnosticReport();
    const request = ++state.diagnosticCopyRequest;
    try {
      await navigator.clipboard.writeText(report);
      if (request !== state.diagnosticCopyRequest) return;
      button.textContent = state.locale === "zh" ? "已复制脱敏诊断" : "Diagnostics copied";
    } catch (_error) {
      if (request !== state.diagnosticCopyRequest) return;
      // The originating button may already have been replaced by renderPanel.
      // Open a stable, independent dialog using the original report snapshot.
      showManualDiagnosticReport(report);
      button.textContent = state.locale === "zh" ? "请手动复制报告" : "Copy the report manually";
    }
  }

  function readSavedState() {
    try {
      const saved = GM_getValue(STORAGE_KEY, {});
      if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
        return;
      }

      // 替换开关是一次性的，不跨刷新保留，避免以后正常换头像时被误改。
      state.enabled = false;

      if (saved.locale === "zh" || saved.locale === "en") {
        state.locale = saved.locale;
      }

      state.lastSeenUpdateNoticeVersion = String(saved.lastSeenUpdateNoticeVersion || "");

      // An avatar choice belongs only to this document. Never restore a previous account's GIF.
      if (
        saved.togglePosition &&
        Number.isFinite(saved.togglePosition.right) &&
        Number.isFinite(saved.togglePosition.bottom)
      ) {
        state.togglePosition = {
          right: saved.togglePosition.right,
          bottom: saved.togglePosition.bottom,
        };
      }
    } catch (error) {
      console.warn("[SeaTalk Sticker Helper] 读取本地设置失败：", error);
    }
  }

  function saveState() {
    try {
      GM_setValue(STORAGE_KEY, {
        enabled: state.enabled,
        locale: state.locale,
        togglePosition: state.togglePosition,
        lastSeenUpdateNoticeVersion: state.lastSeenUpdateNoticeVersion,
      });
    } catch (error) {
      console.warn("[SeaTalk Sticker Helper] 保存本地设置失败：", error);
    }
  }

  function isValidGifId(value) {
    return /^[a-zA-Z0-9]{32,}$/.test(String(value || ""));
  }

  // SeaTalk 资源 ID 的第 34 位之后包含资源类型。
  // SeaTalk 当前存在两种可用于动态头像的 GIF 表情资源编号。
  // 两类候选都必须继续通过后面的真实文件帧数验证，静态图片不会因此被放行。
  // 普通聊天图片通常是 b0101，仍然必须拒绝，否则头像接口可能返回 SERVER_ERROR。
  function isCustomGifStickerId(value) {
    const gifId = String(value || "");
    const resourceType = gifId.slice(33, 38).toLowerCase();
    return isValidGifId(gifId) && (resourceType === "b0701" || resourceType === "b0705");
  }

  function buildPreviewUrl(gifId) {
    return `https://f.haiserve.com/download/${gifId}_600`;
  }

  /**
   * 安全地读取 4 字节无符号整数。图片格式里的长度字段可能是大端或小端。
   * @param {Uint8Array} bytes 图片字节
   * @param {number} offset 起始位置
   * @param {boolean} littleEndian 是否按小端顺序读取
   * @returns {number} 读取到的整数
   */
  function readUint32(bytes, offset, littleEndian = false) {
    if (offset < 0 || offset + 4 > bytes.length) {
      return -1;
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4);
    return view.getUint32(0, littleEndian);
  }

  function readAscii(bytes, offset, length) {
    if (offset < 0 || offset + length > bytes.length) {
      return "";
    }
    return String.fromCharCode(...bytes.subarray(offset, offset + length));
  }

  /**
   * 跳过 GIF 中由多个“小数据块”组成的内容。
   * 每段开头的 1 字节表示该段长度，长度为 0 表示结束。
   * @returns {number} 下一段结构的位置；-1 表示文件不完整
   */
  function skipGifSubBlocks(bytes, startOffset) {
    let offset = startOffset;
    while (offset < bytes.length) {
      const blockLength = bytes[offset];
      offset += 1;
      if (blockLength === 0) {
        return offset;
      }
      if (offset + blockLength > bytes.length) {
        return -1;
      }
      offset += blockLength;
    }
    return -1;
  }

  /**
   * 严格解析 GIF 结构并统计真正的图像帧。
   * 不能简单搜索 0x2C，因为压缩数据里也可能碰巧出现同一个字节。
   */
  function countGifFrames(bytes) {
    const signature = readAscii(bytes, 0, 6);
    if (signature !== "GIF87a" && signature !== "GIF89a") {
      return -1;
    }
    if (bytes.length < 13) {
      return -1;
    }

    const logicalScreenPacked = bytes[10];
    let offset = 13;
    if (logicalScreenPacked & 0x80) {
      const globalColorTableLength = 3 * (2 ** ((logicalScreenPacked & 0x07) + 1));
      offset += globalColorTableLength;
    }

    let frameCount = 0;
    while (offset < bytes.length) {
      const marker = bytes[offset];
      offset += 1;

      if (marker === 0x3b) {
        return frameCount;
      }

      if (marker === 0x21) {
        // 扩展块：跳过扩展标签，再跳过后续所有子块。
        if (offset >= bytes.length) {
          return -1;
        }
        offset += 1;
        offset = skipGifSubBlocks(bytes, offset);
        if (offset < 0) {
          return -1;
        }
        continue;
      }

      if (marker === 0x2c) {
        // 图像描述符固定占 9 字节，随后可能有局部颜色表和 LZW 数据。
        if (offset + 9 > bytes.length) {
          return -1;
        }
        const imagePacked = bytes[offset + 8];
        offset += 9;
        if (imagePacked & 0x80) {
          const localColorTableLength = 3 * (2 ** ((imagePacked & 0x07) + 1));
          offset += localColorTableLength;
        }
        if (offset >= bytes.length) {
          return -1;
        }

        // 跳过 LZW 最小码长字节，再跳过压缩图像子块。
        offset += 1;
        offset = skipGifSubBlocks(bytes, offset);
        if (offset < 0) {
          return -1;
        }

        frameCount += 1;
        if (frameCount >= 2) {
          return frameCount;
        }
        continue;
      }

      // 出现 GIF 规范之外的结构时不猜测，按“无法确认”处理。
      return -1;
    }

    return -1;
  }

  function countAnimatedWebpFrames(bytes) {
    if (readAscii(bytes, 0, 4) !== "RIFF" || readAscii(bytes, 8, 4) !== "WEBP") {
      return -1;
    }

    let offset = 12;
    let frameCount = 0;
    while (offset + 8 <= bytes.length) {
      const chunkType = readAscii(bytes, offset, 4);
      const chunkLength = readUint32(bytes, offset + 4, true);
      if (chunkLength < 0) {
        return -1;
      }

      const dataStart = offset + 8;
      const nextOffset = dataStart + chunkLength + (chunkLength % 2);
      if (nextOffset > bytes.length) {
        return -1;
      }

      if (chunkType === "ANMF") {
        frameCount += 1;
        if (frameCount >= 2) {
          return frameCount;
        }
      }
      offset = nextOffset;
    }

    return frameCount;
  }

  function countAnimatedPngFrames(bytes) {
    const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (bytes.length < pngSignature.length || !pngSignature.every((value, index) => bytes[index] === value)) {
      return -1;
    }

    let offset = 8;
    while (offset + 12 <= bytes.length) {
      const chunkLength = readUint32(bytes, offset, false);
      const chunkType = readAscii(bytes, offset + 4, 4);
      if (chunkLength < 0 || offset + 12 + chunkLength > bytes.length) {
        return -1;
      }

      if (chunkType === "acTL") {
        if (chunkLength < 8) {
          return -1;
        }
        return readUint32(bytes, offset + 8, false);
      }
      if (chunkType === "IEND") {
        return 0;
      }
      offset += 12 + chunkLength;
    }

    return -1;
  }

  /**
   * 根据文件真实内容识别格式并数帧，而不是相信网址后缀或服务器文件名。
   * @returns {{ verified: boolean, animated: boolean, format: string, frameCount: number }}
   */
  function detectAnimationFromBytes(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || 0);
    let format = "unknown";
    let frameCount = -1;

    const gifSignature = readAscii(bytes, 0, 6);
    if (gifSignature === "GIF87a" || gifSignature === "GIF89a") {
      format = "gif";
      frameCount = countGifFrames(bytes);
    } else if (readAscii(bytes, 0, 4) === "RIFF" && readAscii(bytes, 8, 4) === "WEBP") {
      format = "webp";
      frameCount = countAnimatedWebpFrames(bytes);
    } else {
      const pngFrameCount = countAnimatedPngFrames(bytes);
      if (pngFrameCount >= 0) {
        format = "png";
        frameCount = pngFrameCount;
      }
    }

    return {
      verified: frameCount >= 0,
      animated: frameCount >= 2,
      format,
      frameCount,
    };
  }

  function getSafeAnimationCheckUrl(candidate) {
    try {
      const url = new URL(String(candidate?.previewUrl || ""), location.href);
      if (url.protocol !== "https:" || url.hostname !== "f.haiserve.com" || !url.pathname.startsWith("/download/")) {
        return "";
      }
      return url.href;
    } catch (_error) {
      return "";
    }
  }

  /**
   * 通过油猴的跨域读取能力取得图片字节。
   * Content-Disposition 即使写着“下载”，这里也只会把数据交给脚本，不会弹出保存窗口。
   */
  function requestAnimationBytes(candidate) {
    return new Promise((resolve, reject) => {
      const url = getSafeAnimationCheckUrl(candidate);
      if (!url || typeof GM_xmlhttpRequest !== "function") {
        reject(new Error("animation-check-unavailable"));
        return;
      }

      let settled = false;
      let request = null;
      const finish = (callback, value) => {
        if (settled) {
          return;
        }
        settled = true;
        callback(value);
      };

      request = GM_xmlhttpRequest({
        method: "GET",
        url,
        responseType: "arraybuffer",
        // 不使用 anonymous 模式：部分 SeaTalk 图片需要沿用浏览器现有会话，
        // 否则服务器可能返回只有一帧的静态预览，而不是完整 GIF。
        headers: {
          Accept: "image/gif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
        timeout: ANIMATION_REQUEST_TIMEOUT_MS,
        onprogress(event) {
          if (Number(event.loaded) > MAX_ANIMATION_FILE_BYTES) {
            request?.abort();
            finish(reject, new Error("animation-file-too-large"));
          }
        },
        onload(response) {
          const status = Number(response.status || 0);
          const buffer = response.response;
          if (status < 200 || status >= 300 || !(buffer instanceof ArrayBuffer)) {
            finish(reject, new Error("animation-request-failed"));
            return;
          }
          if (buffer.byteLength <= 0 || buffer.byteLength > MAX_ANIMATION_FILE_BYTES) {
            finish(reject, new Error("animation-file-size-invalid"));
            return;
          }
          finish(resolve, buffer);
        },
        ontimeout() {
          finish(reject, new Error("animation-request-timeout"));
        },
        onerror() {
          finish(reject, new Error("animation-request-error"));
        },
        onabort() {
          finish(reject, new Error("animation-request-aborted"));
        },
      });
    });
  }

  async function verifyCandidateAnimation(candidate) {
    const cacheKey = String(candidate?.gifId || "");
    if (ANIMATION_RESULT_CACHE.has(cacheKey)) {
      return ANIMATION_RESULT_CACHE.get(cacheKey);
    }

    try {
      const bytes = await requestAnimationBytes(candidate);
      const result = detectAnimationFromBytes(bytes);
      // 只有成功识别了文件结构才缓存；网络失败或文件不完整时允许下次重试。
      if (result.verified) {
        ANIMATION_RESULT_CACHE.set(cacheKey, result);
      }
      return result;
    } catch (_error) {
      return { verified: false, animated: false, format: "unknown", frameCount: -1 };
    }
  }

  async function keepVerifiedAnimatedCandidates(candidates) {
    const checks = await Promise.all(candidates.map(async (candidate) => ({
      candidate,
      result: await verifyCandidateAnimation(candidate),
    })));

    state.checkedCandidateCount = checks.length;
    state.staticImageCount = checks.filter(({ result }) => result.verified && !result.animated).length;
    state.unverifiedImageCount = checks.filter(({ result }) => !result.verified).length;

    const animatedCandidates = checks
      .filter(({ result }) => result.verified && result.animated)
      .map(({ candidate }) => candidate);
    state.animatedCandidateCount = animatedCandidates.length;
    return animatedCandidates.slice(0, 3);
  }

  function normalizeUrl(value) {
    try {
      return new URL(value, location.href).href;
    } catch (_error) {
      return String(value || "");
    }
  }

  function extractGifId(raw) {
    const value = String(raw || "").trim();
    if (!value) {
      return "";
    }

    const directIdMatch = value.match(/^[a-zA-Z0-9]{32,}$/);
    if (directIdMatch) {
      return directIdMatch[0];
    }

    // 支持：
    // https://f.haiserve.com/download/xxxx_600?...
    // https://f.haiserve.com/download/xxxx?...
    // https://f.haiserve.com/download/xxxx
    const downloadMatch = value.match(/\/download\/([a-zA-Z0-9]{32,})(?:[_?/#.]|$)/i);
    if (downloadMatch) {
      return downloadMatch[1];
    }

    return "";
  }

  function getNodeCandidateUrls(node) {
    const urls = [];

    if (!(node instanceof Element)) {
      return urls;
    }

    const attributes = ["src", "href", "data-src", "data-url", "data-original", "poster"];
    for (const attribute of attributes) {
      const value = node.getAttribute(attribute);
      if (value) {
        urls.push(normalizeUrl(value));
      }
    }

    if (node instanceof HTMLImageElement && node.currentSrc) {
      urls.push(normalizeUrl(node.currentSrc));
    }

    const styleValue = node.getAttribute("style") || "";
    const styleMatches = styleValue.matchAll(/url\(["']?(.+?)["']?\)/gi);
    for (const match of styleMatches) {
      urls.push(normalizeUrl(match[1]));
    }

    return urls;
  }

  function isVisibleCandidateNode(node) {
    if (!(node instanceof Element)) {
      return false;
    }

    if (node.closest(`#${PANEL_ID}, #${TOGGLE_ID}`)) {
      return false;
    }

    const rect = node.getBoundingClientRect();
    if (rect.width < 16 || rect.height < 16) {
      return false;
    }

    // 元素必须真的落在当前视口里。SeaTalk 有些表情会留在 DOM 中，
    // 但已经被滚动或弹层收起，不应该当成“最近发送的表情”。
    if (rect.right <= 0 || rect.bottom <= 0 || rect.left >= window.innerWidth || rect.top >= window.innerHeight) {
      return false;
    }

    const style = window.getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      return false;
    }

    return true;
  }

  function getVisibleRectArea(rect) {
    const left = Math.max(0, rect.left);
    const right = Math.min(window.innerWidth, rect.right);
    const top = Math.max(0, rect.top);
    const bottom = Math.min(window.innerHeight, rect.bottom);
    return Math.max(0, right - left) * Math.max(0, bottom - top);
  }

  function getAncestorText(node, maxDepth = 10) {
    const parts = [];
    let current = node;

    // SeaTalk 的群聊分支和个人私聊使用不同深度的消息 DOM。
    // 个人私聊中的图片内容包装层更深，只检查 5 层会看不到外层 message-list-item。
    for (let depth = 0; current && depth < maxDepth; depth += 1) {
      if (current instanceof Element) {
        parts.push(current.className || "", current.id || "", current.getAttribute("aria-label") || "");
      }
      current = current.parentElement;
    }

    return parts.join(" ").toLowerCase();
  }

  function isStickerPickerContextText(text) {
    // “reaction”单独出现时，通常只是正常消息下面已有的表态统计（例如“❓ 1”），
    // 不能因此把整条 GIF 消息排除。真正的表态选择界面一般还会带 picker、popover、
    // menu 或 selector 等标记，下面这些更具体的特征仍会继续阻止误抓弹窗内容。
    return /picker|popover|sticker-panel|stickers-panel|sticker-nav|emoji-panel|emoticon-panel|reaction-menu|reaction-selector|favorite-panel|收藏面板/.test(
      String(text || "").toLowerCase()
    );
  }

  function isLikelyStickerPickerNode(node) {
    return isStickerPickerContextText(getAncestorText(node));
  }

  function isChatStickerMessageNode(node) {
    const text = getAncestorText(node);

    // 已确认过的 SeaTalk GIF 表情消息结构。
    const isKnownStickerContent = (
      text.includes("messages-message-list-item-sticker-content") ||
      text.includes("content-component-wrapper sticker.c") ||
      text.includes("navigation-message-list-item sticker_c")
    );
    if (isKnownStickerContent) {
      return true;
    }

    // 部分 b0701 GIF 在群聊分支中使用 sticker-content，
    // 但在个人私聊中会使用 image-content 或更通用的消息内容包装层。
    // 资源类型仍由 isCustomGifStickerId 严格限制为 b0701/b0705，
    // 因此这里只扩大“聊天消息容器”识别，不会放行 b0101 普通图片。
    const isKnownImageContent = (
      text.includes("messages-message-list-item-image-content") ||
      text.includes("content-component-wrapper image.c") ||
      text.includes("navigation-message-list-item image_c")
    );
    if (isKnownImageContent) {
      return true;
    }

    // 为 SeaTalk 后续的小版本类名变化保留一个受限兜底：
    // 必须同时位于消息列表项和媒体内容层，并明确排除侧边栏会话列表。
    const isMessageListItem = text.includes("message-list-item");
    const isMediaContent = /sticker|image-content|gif-content|content-component-wrapper/.test(text);
    const isSidebarItem = /conversation-list|chat-list-item|sidebar/.test(text);
    return isMessageListItem && isMediaContent && !isSidebarItem;
  }

  /**
   * 在 SeaTalk 改变消息类名时，用可见尺寸判断是否像聊天区里的大型 GIF。
   * 这是受限兜底，不会单独决定资源是否可用：外层仍会要求 ID 类型为 b0701/b0705。
   *
   * @param {Element} node 待判断的图片或媒体节点
   * @returns {boolean} 是否像聊天正文中的大型媒体
   */
  function isLikelyLargeChatMediaNode(node) {
    if (!(node instanceof Element)) {
      return false;
    }

    // 不能把助手面板里刚渲染出来的候选预览再次当成聊天消息。
    const helperPanel = document.getElementById(PANEL_ID);
    if (helperPanel?.contains(node)) {
      return false;
    }

    const nearbyText = getAncestorText(node, 6);
    if (/conversation-list|chat-list-item|contact-list|sidebar|avatar|profile-photo/.test(nearbyText)) {
      return false;
    }

    const rect = node.getBoundingClientRect();
    // 聊天 GIF 通常明显大于 40px 左右的头像和列表缩略图。
    // 64px 是保守下限，既能覆盖截图中的 GIF，也能避开绝大多数头像。
    return rect.width >= 64 && rect.height >= 64;
  }

  function getNearbyHaiserveImageCount(node) {
    const rect = node.getBoundingClientRect();
    const centerY = rect.top + rect.height / 2;
    const images = Array.from(document.querySelectorAll("img[src*='haiserve.com/download'], img"));
    let count = 0;

    for (const image of images) {
      if (!(image instanceof Element) || image === node || !isVisibleCandidateNode(image)) {
        continue;
      }

      const urls = getNodeCandidateUrls(image);
      if (!urls.some((url) => url.includes("haiserve.com/download"))) {
        continue;
      }

      const otherRect = image.getBoundingClientRect();
      const otherCenterY = otherRect.top + otherRect.height / 2;
      if (Math.abs(otherCenterY - centerY) < 130) {
        count += 1;
      }
    }

    return count;
  }

  function scoreCandidateNode(node, index) {
    const rect = node.getBoundingClientRect();
    const area = getVisibleRectArea(rect);
    const minSide = Math.min(rect.width, rect.height);
    const maxSide = Math.max(rect.width, rect.height);
    const nearbyCount = getNearbyHaiserveImageCount(node);

    let score = area;

    // 聊天消息里的 GIF 通常比表情栏小图标大很多。这个权重会让截图里的猫图
    // 排在表情面板图标前面。
    if (minSide >= 72 && maxSide >= 72) {
      score += 20000;
    } else if (minSide >= 48 && maxSide >= 48) {
      score += 3500;
    } else {
      score -= 4000;
    }

    // 越靠近当前聊天窗口底部，越可能是刚发送的消息。
    score += rect.bottom * 3;

    // 用户自己发送的消息一般在右侧，给右侧内容一点优先级。
    score += rect.right;

    // 表情选择器/反应栏里通常一排有很多表情，降低优先级。
    if (nearbyCount >= 3) {
      score -= nearbyCount * 3000;
    }

    if (isLikelyStickerPickerNode(node)) {
      score -= 6000;
    }

    // 分数相同时，保留 DOM 更靠后的元素优先级。
    score += index / 1000;

    return score;
  }

  function sortRecentCandidates(candidates) {
    return [...candidates].sort(
      (a, b) => b.bottom - a.bottom || b.index - a.index || b.score - a.score
    );
  }

  function collectRecentGifCandidates() {
    const selector = [
      "img",
      "a[href*='haiserve.com/download']",
      "video",
      "source",
      "[style*='haiserve.com/download']",
    ].join(",");

    const nodes = Array.from(document.querySelectorAll(selector));
    const candidatesById = new Map();
    const filteredImageIds = new Set();

    nodes.forEach((node, index) => {
      if (!isVisibleCandidateNode(node)) {
        return;
      }

      const urls = getNodeCandidateUrls(node);
      for (const url of urls) {
        if (!url.includes("haiserve.com/download")) {
          continue;
        }

        const gifId = extractGifId(url);
        if (!gifId) {
          continue;
        }

        // 只接受聊天消息中的“自定义 GIF 表情”。普通 GIF 图片也使用 haiserve 地址，
        // 但资源类型和消息容器不同，误用它会让 ContactUpdateUserInfo 返回 SERVER_ERROR。
        const isSupportedGif = isCustomGifStickerId(gifId);
        const isChatMedia = isChatStickerMessageNode(node) || isLikelyLargeChatMediaNode(node);
        if (!isSupportedGif || !isChatMedia || isLikelyStickerPickerNode(node)) {
          if (!isSupportedGif && getAncestorText(node).includes("message-list-item")) {
            filteredImageIds.add(gifId);
          }
          continue;
        }

        const rect = node.getBoundingClientRect();
        const score = scoreCandidateNode(node, index);
        const nextCandidate = {
          key: `recent-${gifId}`,
          source: "recent",
          label: `当前页面表情 ${candidatesById.size + 1}`,
          gifId,
          previewUrl: url,
          index,
          bottom: rect.bottom,
          right: rect.right,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          score,
        };

        const existing = candidatesById.get(gifId);
        // 同一张 GIF 在页面中可能出现多次。保留屏幕位置更靠下、DOM 更靠后的那次，
        // 因为它更接近当前聊天中最近发送的记录；图片尺寸只用于排除头像，不再决定新旧。
        const isMoreRecentOccurrence = !existing || (
          nextCandidate.bottom > existing.bottom ||
          (Math.abs(nextCandidate.bottom - existing.bottom) < 1 && nextCandidate.index > existing.index)
        );
        if (isMoreRecentOccurrence) {
          candidatesById.set(gifId, nextCandidate);
        }
      }
    });

    state.filteredImageCount = filteredImageIds.size;

    // “最近”必须由聊天位置和 DOM 先后决定，不能让尺寸更大的旧图片挤掉新图片。
    // 最多验证前 8 个，既保留足够的最近候选，也避免一次读取太多图片。
    return sortRecentCandidates(Array.from(candidatesById.values())).slice(0, 8);
  }

  function selectCandidate(candidate) {
    if (!candidate || !isCustomGifStickerId(candidate.gifId)) {
      setStatus(t("unsupportedGif"));
      addDiagnostic(t("unsupportedGif"), "error");
      state.diagnosticsOpen = true;
      renderPanel();
      return;
    }

    state.selected = {
      source: candidate.source,
      label: candidate.label,
      gifId: candidate.gifId,
      previewUrl: candidate.previewUrl || buildPreviewUrl(candidate.gifId),
    };

    renderPanel();
  }

  function setStatus(text) {
    const panel = document.getElementById(PANEL_ID);
    const status = panel?.querySelector("[data-role='status']");
    if (status) {
      status.textContent = text;
    }
  }

  function getDefaultTogglePosition() {
    return window.innerWidth <= 520
      ? { right: 12, bottom: 82 }
      : { right: 18, bottom: 88 };
  }

  function clampTogglePosition(position) {
    const toggle = document.getElementById(TOGGLE_ID);
    const width = toggle?.offsetWidth || 128;
    const height = toggle?.offsetHeight || 42;
    const margin = 10;
    return {
      right: Math.min(
        Math.max(margin, Number(position?.right) || margin),
        Math.max(margin, window.innerWidth - width - margin)
      ),
      bottom: Math.min(
        Math.max(margin, Number(position?.bottom) || margin),
        Math.max(margin, window.innerHeight - height - margin)
      ),
    };
  }

  let panelPosition = null;
  function panelViewport() {
    const viewport = window.visualViewport;
    return { width: viewport?.width || window.innerWidth, height: viewport?.height || window.innerHeight,
      left: viewport?.offsetLeft || 0, top: viewport?.offsetTop || 0 };
  }
  function bindPanelDrag(header, panel) {
    let drag = null;
    header.title = groupText("拖动标题栏移动助手", "Drag the header to move the helper");
    header.addEventListener("pointerdown", event => {
      if (panel.dataset?.docked === "true" || event.button !== 0 || event.target.closest("button, a, input, select")) return;
      const rect = panel.getBoundingClientRect();
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
      header.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    header.addEventListener("pointermove", event => {
      if (!drag || event.pointerId !== drag.id) return;
      panelPosition = { left: drag.left + event.clientX - drag.x, top: drag.top + event.clientY - drag.y };
      positionPanelNearToggle();
    });
    const end = () => { drag = null; };
    header.addEventListener("pointerup", end);
    header.addEventListener("pointercancel", end);
    header.addEventListener("lostpointercapture", end);
  }
  function positionPanelNearToggle() {
    const toggle = document.getElementById('spga-quick-toggle') || document.getElementById(TOGGLE_ID);
    const panel = document.getElementById(PANEL_ID);
    if (!toggle || !panel || !panel.classList.contains("spga-open")) {
      return;
    }

    const margin = 10;
    const gap = 10;
    const toggleRect = toggle.getBoundingClientRect();
    const viewport = panelViewport();
    const panelWidth = Math.max(1, Math.min(390, viewport.width - margin * 2));
    const availableHeight = Math.max(1, viewport.height - margin * 2);

    panel.style.width = `${panelWidth}px`;
    panel.style.maxHeight = `${availableHeight}px`;
    panel.style.right = "auto";
    panel.style.bottom = "auto";

    const panelHeight = Math.min(panel.scrollHeight || 720, availableHeight);
    const left = Math.min(
      Math.max(margin, toggleRect.right - panelWidth),
      window.innerWidth - panelWidth - margin
    );
    const spaceAbove = toggleRect.top - margin - gap;
    const preferredTop = spaceAbove >= Math.min(panelHeight, 320)
      ? toggleRect.top - panelHeight - gap
      : toggleRect.bottom + gap;
    const top = Math.min(
      Math.max(margin, preferredTop),
      Math.max(margin, window.innerHeight - panelHeight - margin)
    );

    panel.style.left = `${Math.max(viewport.left + margin, Math.min(panelPosition?.left ?? left, viewport.left + viewport.width - panelWidth - margin))}px`;
    panel.style.top = `${Math.max(viewport.top + margin, Math.min(panelPosition?.top ?? top, viewport.top + viewport.height - panelHeight - margin))}px`;
  }

  function applyFloatingPosition({ persist = false } = {}) {
    const toggle = document.getElementById(TOGGLE_ID);
    if (!toggle) {
      return;
    }

    const position = clampTogglePosition(state.togglePosition || getDefaultTogglePosition());
    state.togglePosition = position;
    toggle.style.left = "auto";
    toggle.style.top = "auto";
    toggle.style.right = `${position.right}px`;
    toggle.style.bottom = `${position.bottom}px`;
    positionPanelNearToggle();

    if (persist) {
      saveState();
    }
  }

  function bindToggleDrag(toggle) {
    let helperActivated = false;
    let dragState = null;
    let suppressClick = false;

    toggle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) {
        return;
      }
      const rect = toggle.getBoundingClientRect();
      dragState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        left: rect.left,
        top: rect.top,
        moved: false,
      };
      toggle.classList.add("spga-dragging");
      toggle.setPointerCapture?.(event.pointerId);
    });

    toggle.addEventListener("pointermove", (event) => {
      if (!dragState || dragState.pointerId !== event.pointerId) {
        return;
      }
      const deltaX = event.clientX - dragState.startX;
      const deltaY = event.clientY - dragState.startY;
      if (!dragState.moved && Math.hypot(deltaX, deltaY) < 5) {
        return;
      }

      dragState.moved = true;
      suppressClick = true;
      const margin = 10;
      const left = Math.min(
        Math.max(margin, dragState.left + deltaX),
        window.innerWidth - toggle.offsetWidth - margin
      );
      const top = Math.min(
        Math.max(margin, dragState.top + deltaY),
        window.innerHeight - toggle.offsetHeight - margin
      );
      toggle.style.right = "auto";
      toggle.style.bottom = "auto";
      toggle.style.left = `${left}px`;
      toggle.style.top = `${top}px`;
      positionPanelNearToggle();
      event.preventDefault();
    });

    const finishDrag = (event) => {
      if (!dragState || dragState.pointerId !== event.pointerId) {
        return;
      }
      const moved = dragState.moved;
      dragState = null;
      toggle.releasePointerCapture?.(event.pointerId);
      toggle.classList.remove("spga-dragging");

      if (moved) {
        const rect = toggle.getBoundingClientRect();
        state.togglePosition = clampTogglePosition({
          right: window.innerWidth - rect.right,
          bottom: window.innerHeight - rect.bottom,
        });
        applyFloatingPosition({ persist: true });
        window.setTimeout(() => {
          suppressClick = false;
        }, 0);
      }
    };

    toggle.addEventListener("pointerup", finishDrag);
    toggle.addEventListener("pointercancel", finishDrag);
    toggle.addEventListener("click", (event) => {
      if (suppressClick) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const panel = document.getElementById(PANEL_ID);
      if (panel?.classList.toggle("spga-open")) {
        if (!helperActivated) {
          helperActivated = true;
          activateHelperPanel(panel);
        } else if (state.avatarPanelReady) {
          renderPanel();
        }
        if (!state.avatarPanelReady) openCollectionsWorkspace();
      }
      positionPanelNearToggle();
    });
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) {
      return;
    }

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      /* SeaTalk's toolbar owns button spacing and compact sizing. */
      button:where(#spga-quick-toggle) {
        appearance: none;
        background: transparent;
        border: 0;
        padding: 0;
        margin: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        flex: none;
        cursor: pointer;
      }
      #spga-quick-toggle[data-update] { position:relative }
      #spga-quick-toggle[data-update]::after { content:"";position:absolute;top:1px;right:0;width:7px;height:7px;background:#d12d39;border-radius:50%;border:1px solid white }
      #spga-quick-toggle > img {
        width: 87.5%;
        height: 87.5%;
      }
      #${TOGGLE_ID} {
        position: fixed;
        right: 18px;
        bottom: 88px;
        z-index: 2147483646;
        height: 42px;
        padding: 0 14px;
        border: 0;
        border-radius: 21px;
        background: #0b5cab;
        color: #fff;
        font-size: 14px;
        font-weight: 700;
        box-shadow: 0 12px 30px rgba(15, 23, 42, 0.28);
        cursor: pointer;
        touch-action: none;
        user-select: none;
      }

      #${TOGGLE_ID}:active,
      #${TOGGLE_ID}.spga-dragging {
        cursor: grabbing;
      }

      #${PANEL_ID} {
        position: fixed;
        right: 18px;
        bottom: 140px;
        z-index: 2147483646;
        width: min(390px, calc(100vw - 36px));
        max-height: min(720px, calc(100vh - 96px));
        overflow: auto;
        box-sizing: border-box;
        display: none;
        padding: 16px;
        border: 1px solid rgba(148, 163, 184, 0.45);
        border-radius: 8px;
        background: #fff;
        color: #172033;
        box-shadow: 0 18px 50px rgba(15, 23, 42, 0.25);
        font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif;
      }

      #${PANEL_ID}.spga-open {
        display: block;
      }

      #${PANEL_ID} * {
        box-sizing: border-box;
      }

      #${PANEL_ID} .spga-title {
        margin: 0 0 4px;
        font-size: 16px;
        line-height: 22px;
        font-weight: 800;
      }

      #${PANEL_ID} .spga-subtitle {
        margin: 0 0 12px;
        color: #667085;
        font-size: 12px;
        line-height: 18px;
      }

      #${PANEL_ID} .spga-actions {
        display: grid;
        grid-template-columns: 1fr;
        gap: 8px;
        margin: 12px 0;
      }

      #${PANEL_ID} .spga-button {
        min-height: 36px;
        border: 1px solid #d0d5dd;
        border-radius: 6px;
        background: #fff;
        color: #344054;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }

      #${PANEL_ID} .spga-button-primary {
        border-color: #0b5cab;
        background: #0b5cab;
        color: #fff;
      }

      #${PANEL_ID} .spga-button-danger {
        border-color: #d92d20;
        color: #b42318;
      }

      #${PANEL_ID} .spga-button:hover {
        filter: brightness(0.96);
      }

      #${PANEL_ID} .spga-section-title {
        margin: 14px 0 8px;
        color: #344054;
        font-size: 13px;
        font-weight: 800;
      }

      #${PANEL_ID} .spga-selected {
        display: grid;
        grid-template-columns: 62px 1fr;
        gap: 10px;
        align-items: center;
        min-height: 78px;
        padding: 10px;
        border: 1px solid #d0d5dd;
        border-radius: 8px;
        background: #f8fafc;
      }

      #${PANEL_ID} .spga-selected img,
      #${PANEL_ID} .spga-card img {
        width: 56px;
        height: 56px;
        border-radius: 6px;
        object-fit: cover;
        background: #e4e7ec;
      }

      #${PANEL_ID} .spga-selected-name {
        font-size: 13px;
        line-height: 18px;
        font-weight: 800;
      }

      #${PANEL_ID} .spga-id {
        margin-top: 3px;
        color: #667085;
        font-size: 11px;
        line-height: 16px;
        word-break: break-all;
      }

      #${PANEL_ID} .spga-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 8px;
      }

      #${PANEL_ID} .spga-card {
        display: grid;
        grid-template-columns: 62px 1fr auto;
        gap: 10px;
        align-items: center;
        padding: 8px;
        border: 1px solid #eaecf0;
        border-radius: 8px;
        background: #fff;
      }

      #${PANEL_ID} .spga-card-title {
        font-size: 13px;
        line-height: 18px;
        font-weight: 750;
      }

      #${PANEL_ID} .spga-select {
        width: 100%;
        min-height: 36px;
        border: 1px solid #d0d5dd;
        border-radius: 6px;
        padding: 7px 9px;
        color: #172033;
        font-size: 13px;
      }

      #${PANEL_ID} .spga-status {
        margin-top: 12px;
        padding: 9px 10px;
        border-radius: 6px;
        background: #f2f4f7;
        color: #475467;
        font-size: 12px;
        line-height: 18px;
      }

      #${PANEL_ID} .spga-note {
        margin-top: 8px;
        color: #667085;
        font-size: 12px;
        line-height: 18px;
      }

      #${PANEL_ID} .spga-compatibility-alert {
        margin: 0;
        padding: 12px 14px;
        border: 1px solid #fdba74;
        border-radius: 8px;
        background: #fff7ed;
        color: #9a3412;
        font-size: 13px;
        font-weight: 700;
        line-height: 1.55;
      }

      #${PANEL_ID} .spga-diagnostics {
        display: grid;
        gap: 5px;
        padding: 9px 10px;
        border: 1px solid #eaecf0;
        border-radius: 6px;
        background: #fcfcfd;
        color: #475467;
        font-size: 11px;
        line-height: 16px;
      }

      #${PANEL_ID} .spga-diagnostic-error {
        color: #b42318;
      }

      #${PANEL_ID} .spga-diagnostic-success {
        color: #067647;
      }

      /* 3.0 面板：重要操作留在首屏，低频信息折叠收纳。 */
      #${PANEL_ID} {
        width: min(420px, calc(100vw - 28px));
        max-height: min(800px, calc(100vh - 92px));
        padding: 0;
        overflow: hidden;
        border-radius: 14px;
        background: #f8fafc;
      }

      #${PANEL_ID}.spga-open {
        display: flex;
        flex-direction: column;
      }

      #${PANEL_ID} .spga-header {
        display: flex;
        flex: 0 0 auto;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 17px 18px 14px;
        border-bottom: 1px solid #e4e7ec;
        background: #fff;
      }

      #${PANEL_ID} .spga-header { cursor: grab; touch-action: none; user-select: none; }
      #${PANEL_ID} .spga-header:active { cursor: grabbing; }
      #${PANEL_ID} .spga-heading {
        min-width: 0;
      }

      #${PANEL_ID} .spga-title {
        margin: 0 0 3px;
        font-size: 17px;
        line-height: 24px;
      }

      #${PANEL_ID} .spga-subtitle {
        margin: 0;
        max-width: 255px;
        font-size: 11px;
        line-height: 16px;
      }

      #${PANEL_ID} .spga-language {
        display: inline-flex;
        flex: 0 0 auto;
        gap: 2px;
        padding: 3px;
        border: 1px solid #d0d5dd;
        border-radius: 9px;
        background: #f2f4f7;
      }

      #${PANEL_ID} .spga-language-button {
        min-height: 27px;
        padding: 0 8px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: #667085;
        font-size: 11px;
      }

      #${PANEL_ID} .spga-language-active {
        background: #fff;
        color: #0b5cab;
        box-shadow: 0 1px 4px rgba(15, 23, 42, 0.12);
      }

      #${PANEL_ID} .spga-body {
        display: grid;
        flex: 1 1 auto;
        gap: 10px;
        min-height: 0;
        padding: 12px 14px 16px;
        overflow-y: auto;
        overflow-x: hidden;
        grid-auto-rows: max-content;
        scrollbar-gutter: stable;
        overscroll-behavior: contain;
      }

      body:has(#${PANEL_ID}.spga-open) #${TOGGLE_ID} { visibility: hidden; }
      #${PANEL_ID} .spga-target-summary { margin: 12px 0 0; padding: 10px 12px; border-radius: 8px; background: #f2f6fc; color: #42526b; font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }
      #${PANEL_ID} .spga-picker { padding: 4px 2px; }
      #${PANEL_ID} .spga-picker-actions { display: flex; gap: 8px; margin: 12px 0 8px; }
      #${PANEL_ID} .spga-picker-actions button { flex: 1; width: 0; }
      #${PANEL_ID} .spga-target-tabs { display: flex; gap: 4px; padding: 4px; background: #edf2f7; border-radius: 12px; }
      #${PANEL_ID} .spga-target-tabs .spga-target-tab { flex: 1; width: 0; margin: 0; border: 0; background: transparent; color: #59677b; border-radius: 9px; }
      #${PANEL_ID} .spga-target-tabs .spga-target-tab[aria-selected="true"] { background: #fff; color: #0866c6; box-shadow: 0 1px 4px #152b4620; }
      #${PANEL_ID} .spga-path-card {
        padding: 13px;
        border: 1px solid #e4e7ec;
        border-radius: 12px;
        background: #fff;
      }

      #${PANEL_ID} .spga-path-card-quick {
        border-color: #b9d8f4;
        background: linear-gradient(135deg, #edf7ff 0%, #f8fbff 100%);
      }

      #${PANEL_ID} .spga-eyebrow,
      #${PANEL_ID} .spga-selected-eyebrow {
        color: #0b5cab;
        font-size: 10px;
        line-height: 14px;
        font-weight: 850;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }

      #${PANEL_ID} .spga-path-title {
        margin: 2px 0 3px;
        color: #172033;
        font-size: 15px;
        line-height: 21px;
        font-weight: 800;
      }

      #${PANEL_ID} .spga-path-description {
        margin: 0 0 10px;
        color: #667085;
        font-size: 11px;
        line-height: 17px;
      }

      #${PANEL_ID} .spga-steps {
        display: grid;
        gap: 5px;
        margin: -1px 0 10px;
        color: #475467;
        font-size: 11px;
        line-height: 16px;
      }

      #${PANEL_ID} .spga-button {
        min-height: 40px;
        padding: 0 12px;
        border-radius: 9px;
      }

      #${PANEL_ID} .spga-path-card .spga-button {
        width: 100%;
      }

      #${PANEL_ID} .spga-button-soft {
        border-color: #a9cfee;
        background: #fff;
        color: #0b5cab;
      }

      #${PANEL_ID} .spga-button:disabled {
        cursor: not-allowed;
        filter: none;
        opacity: 0.52;
      }

      #${PANEL_ID} .spga-selected {
        grid-template-columns: 58px 1fr;
        gap: 11px;
        min-height: 80px;
        padding: 10px 12px;
        border-color: #cbd5e1;
        border-radius: 12px;
        background: #fff;
      }

      #${PANEL_ID} .spga-selected img,
      #${PANEL_ID} .spga-empty-preview {
        width: 52px;
        height: 52px;
        border-radius: 9px;
      }

      #${PANEL_ID} .spga-empty-preview {
        display: grid;
        place-items: center;
        border: 1px dashed #98a2b3;
        background: #f2f4f7;
        color: #98a2b3;
        font-size: 12px;
        font-weight: 800;
      }

      #${PANEL_ID} .spga-selected-copy {
        min-width: 0;
      }

      #${PANEL_ID} .spga-selected-name {
        margin-top: 2px;
        overflow: hidden;
        color: #172033;
        font-size: 13px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      #${PANEL_ID} .spga-selected-status {
        margin-top: 3px;
        color: #667085;
        font-size: 10px;
        line-height: 15px;
      }

      #${PANEL_ID} .spga-disclosure {
        border: 1px solid #e4e7ec;
        border-radius: 10px;
        background: #fff;
      }

      #${PANEL_ID} .spga-disclosure > summary {
        position: relative;
        min-height: 42px;
        padding: 12px 38px 10px 12px;
        color: #344054;
        font-size: 12px;
        line-height: 18px;
        font-weight: 750;
        cursor: pointer;
        list-style: none;
      }

      #${PANEL_ID} .spga-disclosure > summary::-webkit-details-marker {
        display: none;
      }

      #${PANEL_ID} .spga-disclosure > summary::after {
        position: absolute;
        top: 9px;
        right: 12px;
        content: "+";
        color: #667085;
        font-size: 19px;
        line-height: 22px;
        font-weight: 500;
      }

      #${PANEL_ID} .spga-disclosure[open] > summary::after {
        content: "−";
      }

      #${PANEL_ID} .spga-disclosure[open] > summary {
        border-bottom: 1px solid #eaecf0;
      }

      #${PANEL_ID} .spga-disclosure > :not(summary) {
        margin: 0;
        padding: 10px 12px 12px;
      }

      #${PANEL_ID} .spga-grid {
        gap: 7px;
      }

      #${PANEL_ID} .spga-card {
        grid-template-columns: 46px 1fr auto;
        gap: 9px;
        padding: 7px;
      }

      #${PANEL_ID} .spga-card img {
        width: 42px;
        height: 42px;
      }

      #${PANEL_ID} .spga-button-compact {
        min-height: 32px;
        padding: 0 10px;
        font-size: 11px;
      }

      #${PANEL_ID} .spga-preset-wrapper .spga-note {
        padding: 0;
      }

      #${PANEL_ID} .spga-select {
        min-height: 40px;
        margin-top: 8px;
        border-radius: 8px;
      }

      #${PANEL_ID} .spga-diagnostics {
        max-height: 190px;
        overflow: auto;
        border: 0;
        background: #fcfcfd;
      }

      #${PANEL_ID} .spga-github-link {
        display: inline-flex; align-items: center; justify-content: center;
        width: 32px; height: 32px; flex: 0 0 32px; margin-left: auto;
        color: #667085; border-radius: 6px; text-decoration: none;
      }
      #${PANEL_ID} .spga-github-link:hover,
      #${PANEL_ID} .spga-github-link:focus-visible { color: #0b5cab; background: #eaf2fc; }
      #${PANEL_ID} .spga-github-link:focus-visible { outline: 2px solid #0b5cab; outline-offset: 2px; }
      #${PANEL_ID} .spga-credit-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-height: 21px;
        padding-top: 5px;
      }

      #${PANEL_ID} .spga-credit {
        display: inline-flex;
        width: auto;
        padding: 1px 2px;
        border: 0;
        background: transparent;
        color: #98a2b3;
        font-family: inherit;
        font-size: 10px;
        line-height: 15px;
        text-align: center;
        cursor: pointer;
        transition: color 160ms ease, transform 160ms ease;
      }

      #${PANEL_ID} .spga-credit:hover,
      #${PANEL_ID} .spga-credit:focus-visible {
        color: #0b5cab;
      }

      #${PANEL_ID} .spga-credit:focus-visible {
        border-radius: 6px;
        outline: 2px solid rgba(11, 92, 171, 0.35);
        outline-offset: 2px;
      }

      #${PANEL_ID} .spga-credit.spga-credit-celebrating {
        color: #0b5cab;
        animation: spga-credit-bounce 720ms cubic-bezier(0.2, 0.9, 0.2, 1.2) both;
      }

      #${PANEL_ID} .spga-version-badge {
        display: inline-flex;
        align-items: center;
        min-height: 17px;
        padding: 0 6px;
        border: 1px solid #e4e7ec;
        border-radius: 999px;
        background: #f9fafb;
        color: #667085;
        font-size: 9px;
        font-weight: 700;
        line-height: 15px;
        letter-spacing: 0.02em;
        user-select: text;
      }

      #${EASTER_EGG_LAYER_ID} {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        overflow: hidden;
        pointer-events: none;
      }

      #${EASTER_EGG_LAYER_ID} .spga-easter-message {
        position: fixed;
        max-width: min(360px, calc(100vw - 32px));
        padding: 10px 14px;
        border: 1px solid rgba(255, 255, 255, 0.7);
        border-radius: 999px;
        background: linear-gradient(135deg, #0b5cab, #7c3aed 55%, #ec4899);
        box-shadow: 0 14px 38px rgba(49, 46, 129, 0.32);
        color: #fff;
        font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif;
        font-size: 12px;
        line-height: 18px;
        font-weight: 800;
        text-align: center;
        white-space: normal;
        animation: spga-easter-message 1500ms ease-out both;
      }

      #${EASTER_EGG_LAYER_ID} .spga-easter-particle {
        position: fixed;
        width: var(--spga-size);
        height: 5px;
        border-radius: 999px;
        background: var(--spga-color);
        box-shadow: 0 0 10px color-mix(in srgb, var(--spga-color) 65%, transparent);
        animation: spga-easter-particle 1300ms cubic-bezier(0.15, 0.7, 0.2, 1) both;
      }

      #${EASTER_EGG_LAYER_ID} .spga-easter-particle.spga-easter-star {
        width: auto;
        height: auto;
        background: transparent;
        box-shadow: none;
        color: var(--spga-color);
        font-size: calc(var(--spga-size) * 1.6);
        line-height: 1;
        text-shadow: 0 0 12px currentColor;
      }

      @keyframes spga-credit-bounce {
        0%, 100% { transform: translateY(0) scale(1); }
        35% { transform: translateY(-4px) scale(1.06); }
        65% { transform: translateY(1px) scale(0.98); }
      }

      @keyframes spga-easter-message {
        0% { opacity: 0; transform: translate(-50%, -75%) scale(0.72); }
        16% { opacity: 1; transform: translate(-50%, -115%) scale(1.04); }
        72% { opacity: 1; transform: translate(-50%, -120%) scale(1); }
        100% { opacity: 0; transform: translate(-50%, -145%) scale(0.94); }
      }

      @keyframes spga-easter-particle {
        0% {
          opacity: 0;
          transform: translate(-50%, -50%) rotate(0deg) scale(0.35);
        }
        12% { opacity: 1; }
        100% {
          opacity: 0;
          transform:
            translate(
              calc(-50% + var(--spga-dx)),
              calc(-50% + var(--spga-dy))
            )
            rotate(var(--spga-rotate))
            scale(1);
        }
      }

      #${PANEL_ID} .spga-sticky-footer {
        flex: 0 0 auto;
        padding: 10px 14px 14px;
        border-top: 1px solid #e4e7ec;
        background: #fff;
        box-shadow: 0 -8px 18px rgba(15, 23, 42, 0.05);
      }

      #${PANEL_ID} .spga-footer-status {
        min-height: 15px;
        margin: 0 2px 7px;
        color: #667085;
        font-size: 10px;
        line-height: 15px;
      }

      #${PANEL_ID} .spga-apply-button {
        width: 100%;
        min-height: 44px;
        font-size: 14px;
      }

      @media (max-width: 520px) {
        #${TOGGLE_ID} {
          right: 12px;
          bottom: 82px;
        }

        #${PANEL_ID} {
          right: 10px;
          bottom: 134px;
          width: calc(100vw - 20px);
          max-height: calc(100vh - 76px);
        }

        #${PANEL_ID} .spga-header {
          padding: 14px;
        }

        #${PANEL_ID} .spga-subtitle {
          max-width: 210px;
        }
      }

      #${SUCCESS_MODAL_ID} {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        display: grid;
        place-items: center;
        padding: 24px;
        background: rgba(15, 23, 42, 0.62);
        backdrop-filter: blur(5px);
        animation: spga-success-backdrop-in 180ms ease-out both;
      }

      #${SUCCESS_MODAL_ID} .spga-success-card {
        position: relative;
        width: min(440px, calc(100vw - 40px));
        overflow: hidden;
        padding: 34px 30px 28px;
        border: 1px solid rgba(16, 185, 129, 0.28);
        border-radius: 18px;
        background:
          radial-gradient(circle at 10% 0%, rgba(52, 211, 153, 0.2), transparent 38%),
          linear-gradient(145deg, #ffffff 0%, #f0fdf9 100%);
        box-shadow: 0 28px 80px rgba(2, 44, 34, 0.38);
        color: #12372c;
        text-align: center;
        font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif;
        animation: spga-success-card-in 420ms cubic-bezier(0.2, 0.9, 0.2, 1.15) both;
      }

      #${SUCCESS_MODAL_ID} .spga-success-badge {
        display: grid;
        place-items: center;
        width: 82px;
        height: 82px;
        margin: 0 auto 18px;
        border: 5px solid #a7f3d0;
        border-radius: 50%;
        background: #047857;
        color: #fff;
        font-size: 22px;
        font-weight: 900;
        letter-spacing: 1px;
        box-shadow: 0 12px 30px rgba(4, 120, 87, 0.28);
      }

      #${SUCCESS_MODAL_ID} .spga-success-title {
        margin: 0;
        color: #064e3b;
        font-size: 30px;
        line-height: 1.2;
        font-weight: 900;
      }

      #${SUCCESS_MODAL_ID} .spga-success-message {
        margin: 12px 0 0;
        color: #246b58;
        font-size: 17px;
        line-height: 1.6;
        font-weight: 700;
      }

      #${SUCCESS_MODAL_ID} .spga-success-subtitle {
        margin: 5px 0 22px;
        color: #5b7f73;
        font-size: 13px;
        line-height: 1.5;
      }

      #${SUCCESS_MODAL_ID} .spga-success-close {
        width: 100%;
        min-height: 46px;
        border: 0;
        border-radius: 10px;
        background: #047857;
        color: #fff;
        font-size: 16px;
        font-weight: 800;
        cursor: pointer;
        box-shadow: 0 10px 24px rgba(4, 120, 87, 0.24);
      }

      #${SUCCESS_MODAL_ID} .spga-success-close:hover {
        background: #065f46;
      }

      #${SUCCESS_MODAL_ID} .spga-success-recovery { margin: 10px 0; font-size: 13px; }
      #${SUCCESS_MODAL_ID} .spga-success-recovery p { margin: 0 0 6px; }

      #${SUCCESS_MODAL_ID} .spga-success-spark {
        position: absolute;
        width: 9px;
        height: 22px;
        border-radius: 999px;
        background: #f59e0b;
        transform: rotate(var(--spga-rotate));
        animation: spga-success-spark 900ms ease-out both;
      }

      #${SUCCESS_MODAL_ID} .spga-success-spark:nth-child(1) { top: 22px; left: 28px; --spga-rotate: -28deg; }
      #${SUCCESS_MODAL_ID} .spga-success-spark:nth-child(2) { top: 56px; left: 62px; --spga-rotate: 56deg; background: #0ea5e9; }
      #${SUCCESS_MODAL_ID} .spga-success-spark:nth-child(3) { top: 24px; right: 34px; --spga-rotate: 32deg; background: #ec4899; }
      #${SUCCESS_MODAL_ID} .spga-success-spark:nth-child(4) { top: 72px; right: 60px; --spga-rotate: -60deg; background: #8b5cf6; }

      #${UPDATE_MODAL_ID} {
        position: fixed;
        inset: 0;
        z-index: 2147483646;
        display: grid;
        place-items: center;
        padding: 24px;
        background: rgba(15, 23, 42, 0.64);
        backdrop-filter: blur(6px);
        animation: spga-success-backdrop-in 180ms ease-out both;
      }

      #${UPDATE_MODAL_ID} .spga-update-card {
        position: relative;
        width: min(500px, calc(100vw - 40px));
        overflow: hidden;
        padding: 30px;
        border: 1px solid rgba(37, 99, 235, 0.25);
        border-radius: 20px;
        background:
          radial-gradient(circle at 100% 0%, rgba(139, 92, 246, 0.2), transparent 38%),
          radial-gradient(circle at 0% 100%, rgba(14, 165, 233, 0.16), transparent 38%),
          #ffffff;
        box-shadow: 0 30px 90px rgba(15, 23, 42, 0.42);
        color: #172033;
        font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif;
        animation: spga-success-card-in 420ms cubic-bezier(0.2, 0.9, 0.2, 1.15) both;
      }

      #${UPDATE_MODAL_ID} .spga-update-topline {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 14px;
      }

      #${UPDATE_MODAL_ID} .spga-update-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 48px;
        height: 26px;
        padding: 0 10px;
        border-radius: 999px;
        background: linear-gradient(135deg, #2563eb, #7c3aed);
        color: #fff;
        font-size: 11px;
        font-weight: 900;
        letter-spacing: 1px;
        box-shadow: 0 7px 18px rgba(79, 70, 229, 0.24);
      }

      #${UPDATE_MODAL_ID} .spga-update-version {
        color: #64748b;
        font-size: 12px;
        font-weight: 700;
      }

      #${UPDATE_MODAL_ID} .spga-update-title {
        margin: 0;
        color: #172033;
        font-size: 28px;
        line-height: 1.25;
        font-weight: 900;
      }

      #${UPDATE_MODAL_ID} .spga-update-subtitle {
        margin: 10px 0 16px;
        color: #526079;
        font-size: 14px;
        line-height: 1.6;
      }

      #${UPDATE_MODAL_ID} .spga-update-list {
        display: grid;
        gap: 10px;
        margin: 0 0 22px;
        padding: 0;
        list-style: none;
      }

      #${UPDATE_MODAL_ID} .spga-update-item {
        position: relative;
        padding: 11px 13px 11px 38px;
        border: 1px solid #dbe7ff;
        border-radius: 12px;
        background: rgba(239, 246, 255, 0.78);
        color: #334155;
        font-size: 13px;
        line-height: 1.55;
        font-weight: 650;
      }

      #${UPDATE_MODAL_ID} .spga-update-item::before {
        content: "✓";
        position: absolute;
        top: 10px;
        left: 13px;
        display: grid;
        place-items: center;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #2563eb;
        color: #fff;
        font-size: 11px;
        font-weight: 900;
      }

      #${UPDATE_MODAL_ID} .spga-update-close {
        width: 100%;
        min-height: 46px;
        border: 0;
        border-radius: 11px;
        background: linear-gradient(135deg, #1769c2, #2563eb);
        color: #fff;
        font-size: 15px;
        font-weight: 850;
        cursor: pointer;
        box-shadow: 0 11px 25px rgba(37, 99, 235, 0.25);
      }

      #${UPDATE_MODAL_ID} .spga-update-close:hover {
        filter: brightness(1.06);
      }

      @keyframes spga-success-backdrop-in {
        from { opacity: 0; }
        to { opacity: 1; }
      }

      @keyframes spga-success-card-in {
        from { opacity: 0; transform: translateY(20px) scale(0.9); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      @keyframes spga-success-spark {
        from { opacity: 0; transform: translateY(12px) rotate(var(--spga-rotate)) scale(0.5); }
        to { opacity: 1; transform: translateY(0) rotate(var(--spga-rotate)) scale(1); }
      }

      @media (prefers-reduced-motion: reduce) {
        #${PANEL_ID} .spga-credit.spga-credit-celebrating,
        #${EASTER_EGG_LAYER_ID} .spga-easter-message,
        #${EASTER_EGG_LAYER_ID} .spga-easter-particle,
        #${SUCCESS_MODAL_ID},
        #${SUCCESS_MODAL_ID} .spga-success-card,
        #${SUCCESS_MODAL_ID} .spga-success-spark,
        #${UPDATE_MODAL_ID},
        #${UPDATE_MODAL_ID} .spga-update-card {
          animation: none;
        }
      }

      /* Brand accent: deeper pink keeps white button text legible. */
      #${PANEL_ID}, #${TOGGLE_ID}, #${SUCCESS_MODAL_ID}, #${UPDATE_MODAL_ID} {
        --spga-brand: linear-gradient(110deg, #1954ad 0%, #7035c9 55%, #b42b89 100%);
        --spga-accent: #0b5cab;
      }
      #${TOGGLE_ID}, #${PANEL_ID} .spga-button-primary,
      #${SUCCESS_MODAL_ID} .spga-success-close, #${UPDATE_MODAL_ID} .spga-update-close { background: #0b5cab; color: #fff; border-color: transparent; }
      #${PANEL_ID} .spga-button-primary:disabled { background: #e4e7ec; color: #667085; opacity: 1; }
      #${PANEL_ID} .spga-target-tabs .spga-target-tab[aria-selected="true"],
      #${PANEL_ID} .spga-language-active { color: var(--spga-accent); box-shadow: 0 1px 5px #1954ad20; }
      #${PANEL_ID} .spga-target-tabs { background: #edf2f7; }
      #${PANEL_ID} .spga-target-summary { background: #f2f6fc; }
      #${PANEL_ID} .spga-github-link:hover, #${PANEL_ID} .spga-github-link:focus-visible { color: var(--spga-accent); background: #edf2f7; }
      #${PANEL_ID} button:focus-visible, #${PANEL_ID} a:focus-visible { outline: 2px solid var(--spga-accent); outline-offset: 2px; }
      #${SUCCESS_MODAL_ID} .spga-success-card {
        background: #fff; border-color: #e3daf3; color: #172033;
        box-shadow: 0 24px 70px #34205240;
      }
      #${SUCCESS_MODAL_ID} .spga-success-card::before, #${UPDATE_MODAL_ID} .spga-update-card::before {
        content: ""; position: absolute; inset: 0 0 auto; height: 6px; background: var(--spga-brand);
      }
      #${SUCCESS_MODAL_ID} .spga-success-title { color: #172033; }
      #${SUCCESS_MODAL_ID} .spga-success-message { color: #344054; }
      #${SUCCESS_MODAL_ID} .spga-success-subtitle { color: #667085; }
      #${SUCCESS_MODAL_ID} .spga-success-close { box-shadow: 0 8px 20px #7035c924; }
      #${SUCCESS_MODAL_ID} .spga-success-close:hover, #${UPDATE_MODAL_ID} .spga-update-close:hover { background: #094e93; }
      #${UPDATE_MODAL_ID} .spga-update-card { background: #fff; border-color: #dce3ec; }
      #${UPDATE_MODAL_ID} .spga-update-badge { background: var(--spga-brand); }
      #${SUCCESS_MODAL_ID} .spga-success-close { box-shadow: 0 8px 20px #1954ad20; }
      /* Reused inside both shadow roots and the namespaced avatar panel. */
#${PANEL_ID} {
  --st-brand-size:15px; --st-ink:#18324c; --st-muted:#52677d; --st-blue:#0965bd; --st-mint:#116d60;
  --st-tint:#ecf5ff; --st-line:#dce6ee; --st-surface:#f4f8fc;
  --st-shadow:0 12px 40px #17324d24, 0 2px 6px #17324d0d;
  --st-danger:#c62828; --st-danger-hover:#a72230; --st-radius:14px; --st-control:9px;
  --st-backdrop:rgb(12 30 51 / .32);
  color-scheme:light;box-sizing:border-box;
  font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  color:var(--st-ink);
  container-type:inline-size;
}
#${PANEL_ID} .st-topbar {
  display:flex;align-items:center;flex:none;gap:8px;min-height:50px;
  padding:8px 12px;background:var(--st-surface);border:0;color:var(--st-ink);
}
#${PANEL_ID} .st-topbar .st-brand {
  font:650 var(--st-brand-size)/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  color:var(--st-ink);margin:0;overflow:hidden;text-overflow:ellipsis;min-width:0;white-space:nowrap;
}
#${PANEL_ID} .st-seal {display:block;width:28px;height:28px;object-fit:contain;flex:none;pointer-events:none}
#${PANEL_ID} .st-controls {display:flex;gap:5px;align-items:center;margin-left:auto;flex:none}
#${PANEL_ID} .st-controls button {
  display:inline-flex;align-items:center;justify-content:center;min-width:32px;
  width:32px;height:32px;min-height:32px;margin:0;padding:0;border:1px solid transparent;
  border-radius:var(--st-control);background:transparent;color:var(--st-muted);box-shadow:none;
}
#${PANEL_ID} .st-controls button:hover {background:#e3edf8;color:var(--st-blue)}
#${PANEL_ID} .st-controls .st-close {font:400 14px/1.4 system-ui;background:var(--st-danger);border-color:var(--st-danger);color:white}
#${PANEL_ID} .st-controls .st-close:hover {background:var(--st-danger-hover);border-color:var(--st-danger-hover);color:white}
#${PANEL_ID} .st-icon {display:block;flex:none;pointer-events:none}
#${PANEL_ID} .st-tabs {
  flex:none;display:grid;grid-template-columns:.85fr 1.1fr 1.1fr;
  background:white;padding:0 10px;margin:0;gap:4px;border-radius:0;
  box-shadow:inset 0 -1px var(--st-line);
}
#${PANEL_ID} .st-tabs button {
  display:flex;position:relative;justify-content:center;align-items:center;gap:5px;
  min-width:0;min-height:40px;margin:0;padding:4px 0;
  color:var(--st-muted);background:transparent;font:600 13px/1.25 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  border:0;border-radius:0;box-shadow:none;white-space:nowrap;cursor:pointer;
}
#${PANEL_ID} .st-tabs button:hover {color:var(--st-blue);background:var(--st-tint)}
#${PANEL_ID} .st-tabs button[aria-current=page] {color:var(--st-blue);cursor:default;background:transparent}
#${PANEL_ID} .st-tabs button[aria-current=page]::after {
  content:"";position:absolute;inset:auto 6px 0;height:3px;border-radius:3px 3px 0 0;background:currentColor;
}
#${PANEL_ID} .st-tabs button .st-icon {width:16px;height:16px}
#${PANEL_ID} :is(button,input,summary,select):focus-visible {outline:2px solid var(--st-blue);outline-offset:-2px}
@container (max-width:360px) {
  #${PANEL_ID} .st-topbar {gap:5px;padding-inline:8px}
  #${PANEL_ID} .st-topbar .st-brand {--st-brand-size:14px}
  #${PANEL_ID} .st-controls {gap:2px}
  #${PANEL_ID} .st-tabs {padding-inline:4px;gap:2px}
  #${PANEL_ID} .st-tabs button {font-size:12px;gap:3px}
}
@container (max-width:315px) {
  #${PANEL_ID} .st-tabs button .st-icon {display:none}
  #${PANEL_ID} .st-topbar .st-brand {--st-brand-size:13px}
}
#${PANEL_ID} .st-topbar .st-version {
  display:inline-flex;flex:none;align-items:center;justify-content:center;
  min-height:24px;padding:2px 6px;color:var(--st-muted);background:#fff;
  font:500 11px/1.25 system-ui;border-radius:10px;border:1px solid var(--st-line);
  cursor:pointer;white-space:nowrap;position:relative
}
#${PANEL_ID} .st-topbar .st-version:hover {color:var(--st-blue);border-color:#a9c9ee}
#${PANEL_ID} .st-topbar .st-settings {position:relative;color:var(--st-muted);border:none;background:transparent}
#${PANEL_ID} .st-topbar[data-update] .st-version::after {
  content:'';width:8px;height:8px;border-radius:50%;background:#d12d39;
  border:1px solid white;position:absolute;inset:-3px -3px auto auto
}
@container(max-width:430px) {
  #${PANEL_ID} .st-topbar .st-version {display:none}
  #${PANEL_ID} .st-topbar[data-update] .st-settings::after {content:'';width:8px;height:8px;border-radius:50%;background:#d12d39;position:absolute;top:1px;right:1px}
}
#${PANEL_ID} {background:#fff;box-shadow:var(--st-shadow);border:1px solid var(--st-line);box-sizing:border-box}
#${PANEL_ID} .st-topbar {justify-content:flex-start}
#${PANEL_ID}[data-docked=true] .st-topbar {cursor:default}
#${PANEL_ID} .st-brand {flex:1}
#${PANEL_ID} .st-controls {margin-left:0}
#${PANEL_ID} .st-topbar .st-close {font:400 14px/1.4 system-ui}
#${PANEL_ID} .spga-language {padding:2px;background:#e5eef6;border:0}
#${PANEL_ID} .spga-language-button {padding:0 7px;min-height:26px;font-size:12px}
#${PANEL_ID} .spga-body {padding:14px;gap:12px;align-content:start;scrollbar-gutter:auto;grid-template-columns:minmax(0,1fr)}
#${PANEL_ID} .spga-target-tabs {margin:0;background:var(--st-surface);border:1px solid var(--st-line)}
#${PANEL_ID} .spga-target-tabs .spga-target-tab {min-height:32px;padding:0 5px}
#${PANEL_ID} .spga-target-tabs .spga-target-tab[aria-selected=true] {color:var(--st-mint);box-shadow:0 1px 4px #12293e22}
#${PANEL_ID} .spga-target-summary {margin-top:8px;background:#edf8f4;color:#155e56}
#${PANEL_ID} .spga-picker {padding:0}
#${PANEL_ID} .spga-selected {grid-template-columns:88px minmax(0,1fr);padding:16px;gap:16px;background:var(--st-surface);border:1px solid var(--st-line)}
#${PANEL_ID} .spga-selected :is(img,.spga-empty-preview) {width:88px;height:88px;border-radius:6px;background:white;object-fit:cover;box-sizing:border-box;box-shadow:0 0 0 3px #fff,0 0 0 4px #cde0ee;color:var(--st-blue)}
#${PANEL_ID} .spga-selected-eyebrow {color:var(--st-mint);font-size:12px;letter-spacing:0;font-weight:600;text-transform:none}
#${PANEL_ID} .spga-selected-name {font-size:16px;color:var(--st-ink);line-height:1.4;overflow-wrap:anywhere}
#${PANEL_ID} .spga-selected-status {font-size:12px;line-height:1.45;color:var(--st-muted)}
#${PANEL_ID} .spga-picker-actions {margin:10px 0 0}
#${PANEL_ID} .spga-picker-actions button {display:flex;align-items:center;justify-content:center;gap:6px;min-height:36px;border:1px solid var(--st-line);background:#fff;color:var(--st-blue);padding:0 5px;font-weight:600}
#${PANEL_ID} .spga-picker-actions button:hover {background:var(--st-tint);filter:none}
#${PANEL_ID} .spga-disclosure {border:1px solid var(--st-line);border-radius:11px;min-width:0}
#${PANEL_ID} .spga-disclosure>summary {padding:12px;color:var(--st-ink);font-size:13px;font-weight:600}
#${PANEL_ID} .spga-card:has([aria-pressed=true]) {background:var(--st-tint);border-color:var(--st-blue)}
#${PANEL_ID} .spga-sticky-footer {border-color:var(--st-line);box-shadow:none;padding:10px 14px 6px}
#${PANEL_ID} .spga-footer-status {font-size:12px;color:var(--st-muted);line-height:1.4;max-height:4.2em;overflow:auto}
#${PANEL_ID} .spga-footer-status:empty,#${PANEL_ID} #spga-collections-hint:empty {display:none}
#${PANEL_ID} .spga-apply-button:not(:disabled) {background:var(--st-blue);color:#fff}
#${PANEL_ID} .spga-credit-row {margin-top:6px}
@container(max-width:345px) {
  #${PANEL_ID} .spga-selected {grid-template-columns:66px minmax(0,1fr);padding:12px}
  #${PANEL_ID} .spga-selected :is(img,.spga-empty-preview) {width:66px;height:66px}
  #${PANEL_ID} .spga-language-button {padding:0 5px;font-size:11px}
  #${PANEL_ID} .spga-picker-actions button {font-size:12px}
}
@media(max-height:480px) {
  #${PANEL_ID} .spga-credit-row {display:none}
  #${PANEL_ID} .spga-body {gap:8px;padding:10px}
}
dialog.spga-avatar-review {
  width:min(350px,calc(100vw - 32px));max-height:calc(100dvh - 32px);box-sizing:border-box;
  margin:auto;padding:20px;border:1px solid #dce6ee;border-radius:16px;box-shadow:0 20px 80px #11293f30;
  color:#18324c;background:#fff;text-align:center;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  overflow:auto;overflow-wrap:anywhere;color-scheme:light;
}
dialog.spga-avatar-review::backdrop {background:#152e495c}
dialog.spga-avatar-review h3 {font-size:17px;color:inherit;margin:0 0 18px}
dialog.spga-avatar-review :is(img,.spga-empty-preview) {display:grid;place-items:center;width:96px;height:96px;border-radius:6px;margin:auto;object-fit:cover;background:#ecf5ff;box-shadow:0 0 0 3px #fff,0 0 0 4px #cde0ee;color:#0965bd}
dialog.spga-avatar-review .spga-caption {margin:10px 0 12px;font-size:12px;color:#52677d}
dialog.spga-avatar-review p {margin:5px 0 18px;color:#52677d;font-size:13px}
dialog.spga-avatar-review .spga-confirm-actions {display:flex;gap:8px}
dialog.spga-avatar-review button {flex:1;border:1px solid #dce6ee;border-radius:9px;background:white;color:#18324c;font:inherit;font-weight:600;min-height:38px;cursor:pointer}
dialog.spga-avatar-review button:last-child {background:#0965bd;color:#fff;border-color:#0965bd}
dialog.spga-avatar-review button:focus-visible {outline:2px solid #0965bd;outline-offset:2px}
#${PANEL_ID} .st-topbar .st-brand { flex:0 1 auto }
#${PANEL_ID} .st-controls {margin-left:auto}
#${PANEL_ID} .spga-sticky-footer {padding-block:12px}
#${PANEL_ID} .spga-target-summary[data-missing] {background:#eff6ff;color:#24567f}
#${PANEL_ID} .spga-picker-actions {gap:0}
#${PANEL_ID} .spga-picker-actions [data-action="scan-recent"] {margin-right:8px;flex:1.23}
#${PANEL_ID} .spga-picker-actions [data-action="random-apply"] {border-radius:9px 0 0 9px}
#${PANEL_ID} .spga-picker-actions .spga-examples {border-radius:0 9px 9px 0;border-left:0;flex:0 0 34px}
#${PANEL_ID} .spga-examples[aria-expanded=true] {background:var(--st-tint)}
#${PANEL_ID} [hidden] {display:none!important}
#${PANEL_ID} .spga-disclosure-status:not([open]) {display:none}
dialog.spga-avatar-review button:disabled {background:#dfe6ef;color:#59677b;cursor:not-allowed}

@container(min-width:376px) {
  #${PANEL_ID} .st-topbar .st-version {display:inline-flex}
  #${PANEL_ID} .st-topbar[data-update] .st-settings::after {display:none}
}

@container(min-width:376px) and (max-width:400px) {
  #${PANEL_ID} .st-topbar {gap:5px;padding-inline:9px}
}
#${PANEL_ID} .spga-art-sources {display:grid;grid-template-columns:1fr 1fr;gap:8px}
#${PANEL_ID} .spga-art-sources button {display:flex;flex-direction:column;justify-content:center;align-items:center;gap:5px;padding:14px 2px;min-width:0;background:#f6faff;color:#194e79;border:1px solid var(--st-line);border-radius:12px}
#${PANEL_ID} .spga-art-sources .st-icon {width:25px;height:25px;color:var(--st-blue)}
#${PANEL_ID} .spga-art-sources small {font:400 11px/1.4 system-ui;color:var(--st-muted);white-space:normal}
#${PANEL_ID} .spga-picker:has(.spga-selected) .spga-art-sources button {flex-direction:row;min-height:36px;padding:5px 2px;font-size:13px}
#${PANEL_ID} .spga-picker:has(.spga-selected) .spga-art-sources .st-icon {width:17px;height:17px}
#${PANEL_ID} .spga-selected {margin-top:12px}
#${PANEL_ID} [data-action="studio-sticker"] {display:inline-flex;gap:4px;align-items:center;justify-content:center;min-height:30px;margin-top:7px;padding:2px 10px;background:white;border:1px solid #cfe1f4;color:var(--st-blue);font-size:13px}
#${PANEL_ID} :is(.spga-art-sources button,[data-action="studio-sticker"]):not(:disabled):hover {background:#edf6ff;border-color:#91c7ff;filter:none}
#${PANEL_ID} .spga-sticky-footer:has(.spga-apply-button[hidden]):has(.spga-footer-status:empty):not(:has(.spga-credit-row)) {display:none}
@container(max-width:340px) {
  #${PANEL_ID} .spga-art-sources small {font-size:10px;letter-spacing:-.15px}
  #${PANEL_ID} .spga-picker:has(.spga-selected) .spga-art-sources button {font-size:12px}
}

#${PANEL_ID} .spga-disclosure-status[open] {max-height:min(44vh,360px);overflow:auto}
#${PANEL_ID} .spga-disclosure-status .spga-diagnostics {max-height:none;overflow:visible;grid-template-columns:minmax(0,1fr);gap:8px;padding:0 12px 12px;background:#fff;overflow-wrap:anywhere}
#${PANEL_ID} .spga-diag-summary {display:grid;gap:4px;padding:10px 12px;border-radius:9px;background:var(--st-surface);color:var(--st-muted)}
#${PANEL_ID} .spga-diag-summary strong {font-size:13px;color:var(--st-ink);line-height:1.45}
#${PANEL_ID} .spga-diag-actions {display:flex;gap:6px;flex-wrap:wrap}
#${PANEL_ID} .spga-diag-actions .spga-button {flex:auto;min-height:34px;padding:5px 8px;border:1px solid var(--st-line);border-radius:8px;color:var(--st-blue);background:#fff;font-size:12px}
#${PANEL_ID} .spga-diag-actions .spga-button:first-child {background:var(--st-blue);color:white}
#${PANEL_ID} .spga-diag-actions .spga-button:last-child {color:var(--st-muted)}
#${PANEL_ID} .spga-diag-steps {font:11px/1.6 ui-monospace,monospace}
#${PANEL_ID} .spga-diag-steps summary {cursor:pointer;font:600 12px/1.5 system-ui;color:var(--st-blue)}

    `;

    document.head.appendChild(style);
  }

  function createElement(tagName, options = {}) {
    const element = document.createElement(tagName);

    if (options.className) {
      element.className = options.className;
    }

    if (options.textContent !== undefined) {
      element.textContent = options.textContent;
    }

    if (options.attributes) {
      Object.entries(options.attributes).forEach(([name, value]) => {
        element.setAttribute(name, value);
      });
    }

    return element;
  }

  // Only fixed artwork from this table is inserted into either panel.
const stickerIconPaths = {
  down: '<path d="m6 9 6 6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
  avatar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M5.5 18a7 6 0 0 1 13 0"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 3 3 4-5 5 6"/>',
  effects: '<path d="M10 4c.7 6 2 7.5 8 8-6 .8-7.2 2.4-8 8-.9-5.7-2.1-7.2-8-8 5.8-.5 7.1-2.1 8-8Z"/><path d="M19 2v6m-3-3h6m-2 12v4m-2-2h4"/>',
  shuffle: '<path d="M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c1.7 0 3-1 4.5-3M14 9c1.7-2 3-3 5-3h2m-3-3 3 3-3 3"/>',
  groups: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18m6-18v18M3 9h18M3 15h18"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  'sort-desc': '<path d="M7 4v16m-4-4 4 4 4-4M13 6h8m-8 5h6m-6 5h4"/>',
  'sort-asc': '<path d="M7 20V4M3 8l4-4 4 4m2 10h8m-8-5h6m-6-5h4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  collect: '<path d="M14 4H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2v3l4-3h5a2 2 0 0 0 2-2v-4m0-10v7m-3.5-3.5h7"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  minimize: '<path d="M5 12h14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.2 1.8c-.9.7-1.7 1.2-1.7 2.7m0 3h.01"/>',
  settings: '<path d="m9.2 4 .5-2h4.6l.5 2 1.6.9 2-.6 2.3 4-1.5 1.5v2.4l1.5 1.5-2.3 4-2-.6-1.6.9-.5 2H9.7l-.5-2-1.6-.9-2 .6-2.3-4 1.5-1.5V9.8L3.3 8.3l2.3-4 2 .6z"/><circle cx="12" cy="11" r="3"/>',
  sliders: '<path d="M3 7h4m5 0h9M3 17h10m5 0h3"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  first: '<path d="M5 5v14m12-14-7 7 7 7"/>',
  prev: '<path d="m15 5-7 7 7 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  last: '<path d="M19 5v14M7 5l7 7-7 7"/>',
  enter: '<path d="M20 5v9H4m5-5-5 5 5 5"/>',
  clear: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
  organize: '<path d="M3 7V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M8 12h8m-8 4h5"/>',
  edit: '<path d="M13 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6m-1-10 3 3L11 16l-4 1 1-4z"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M7.5 10.5h6m-3-3v6"/>',
  selected: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  send: '<path d="m21 3-6 18-4-8-8-4 18-6Zm0 0L11 13"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/>',
  openFile: '<path d="M3 18V5h6l2 2h9v3M3 19l3-8h16l-3 8Z"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4M6 10H4v10h16V10h-2"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
};
function stickerIcon(name) {
  return '<svg class="st-icon" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + stickerIconPaths[name] + '</svg>';
}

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


  let avatarWorkspace = null;
  function avatarAccountMatches(workspace) {
    if (!workspace) return !avatarWorkspace;
    if (!workspace.isConnected || workspace !== document.getElementById("st-favorites-curator") ||
        (avatarWorkspace && workspace !== avatarWorkspace)) return false;
    let verified = false;
    const acknowledge = () => { verified = true; };
    workspace.addEventListener("spga:avatar-account-current", acknowledge);
    try { workspace.dispatchEvent(new Event("spga:verify-avatar-account")); }
    finally { workspace.removeEventListener("spga:avatar-account-current", acknowledge); }
    return verified;
  }
  function discardAvatarChoice() {
    state.selected = null;
    state.recentCandidates = [];
    state.candidatesOpen = false;
    groupUI.context = null;
    renderPanel();
    setStatus(groupText("无法核对当前账号，请刷新网页后重新选图。", "Could not verify the account. Reload and choose a GIF again."));
  }
  function openAvatarPanel() {
    const panel = document.getElementById(PANEL_ID);
    const workspace = document.getElementById("st-favorites-curator");
    if (!panel || !workspace || workspace.dataset.open === "true" || document.getElementById("st-quick-stickers")) return;
    const staleChoice = (state.selected || state.recentCandidates.length) && !avatarAccountMatches(workspace);
    avatarWorkspace = workspace;
    if (!state.avatarPanelReady) {
      state.avatarPanelReady = true;
      bindHookStatusEvents();
      bindGroupStatus();
      new MutationObserver(syncGroupWatch).observe(panel, { attributes: true, attributeFilter: ["class"] });
    }
    panel.classList.add("spga-open");
    if (staleChoice) discardAvatarChoice();
    else renderPanel();
    positionPanelNearToggle();
    window.dispatchEvent(new CustomEvent("spga:layout-change"));
  }

  /**
   * 点击底部制作署名后播放一个完全本地的轻量彩蛋。
   * 特效只创建短暂的 DOM 粒子，不加载图片、字体或第三方库，也不会发送网络请求。
   *
   * @param {HTMLElement} trigger 被点击的制作署名按钮
   */
  function showCreditEasterEgg(trigger) {
    if (!(trigger instanceof HTMLElement)) {
      return;
    }

    document.getElementById(EASTER_EGG_LAYER_ID)?.remove();

    const rect = trigger.getBoundingClientRect();
    const originX = Math.min(Math.max(24, rect.left + rect.width / 2), window.innerWidth - 24);
    const originY = Math.min(Math.max(24, rect.top + rect.height / 2), window.innerHeight - 24);
    const layer = createElement("div", {
      attributes: {
        id: EASTER_EGG_LAYER_ID,
        "aria-hidden": "true",
      },
    });
    const message = createElement("div", {
      className: "spga-easter-message",
      textContent: t("creditEasterEggMessage"),
    });
    message.style.left = `${originX}px`;
    message.style.top = `${originY}px`;
    layer.append(message);

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const colors = ["#0ea5e9", "#2563eb", "#7c3aed", "#ec4899", "#f59e0b", "#10b981"];
    const particleCount = reduceMotion ? 0 : 34;

    for (let index = 0; index < particleCount; index += 1) {
      // 从署名位置向上方半圆散开，避免粒子挡住底部操作按钮太久。
      const progress = particleCount === 1 ? 0.5 : index / (particleCount - 1);
      const angle = Math.PI + Math.PI * progress + (Math.random() - 0.5) * 0.26;
      const distance = 72 + Math.random() * 118;
      const particle = createElement("span", {
        className: `spga-easter-particle ${index % 6 === 0 ? "spga-easter-star" : ""}`.trim(),
        textContent: index % 6 === 0 ? "✦" : "",
      });
      particle.style.left = `${originX}px`;
      particle.style.top = `${originY}px`;
      particle.style.setProperty("--spga-dx", `${Math.cos(angle) * distance}px`);
      particle.style.setProperty("--spga-dy", `${Math.sin(angle) * distance - Math.random() * 32}px`);
      particle.style.setProperty("--spga-rotate", `${Math.round((Math.random() - 0.5) * 760)}deg`);
      particle.style.setProperty("--spga-size", `${6 + Math.random() * 7}px`);
      particle.style.setProperty("--spga-color", colors[index % colors.length]);
      particle.style.animationDelay = `${Math.random() * 90}ms`;
      layer.append(particle);
    }

    document.body.append(layer);
    if(trigger.closest('dialog[open]') && layer.showPopover) {
      layer.setAttribute('popover','manual');
      layer.style.cssText='margin:0;border:none;padding:0;width:100%;height:100%;background:transparent';
      layer.showPopover();
    }
    trigger.classList.add("spga-credit-celebrating");
    window.setTimeout(() => trigger.classList.remove("spga-credit-celebrating"), 760);
    window.setTimeout(() => layer.remove(), 1700);
  }

  let dismissSuccessNotice;
  function showSuccessCelebration(gifId, groupName = "") {
    const normalizedGifId = String(gifId || state.selected?.gifId || "");
    if (state.successModalShownForGifId === normalizedGifId) {
      return;
    }
    state.successModalShownForGifId = normalizedGifId;
    // Do not steal focus/selection from a report the user is copying.
    if (state.manualDiagnosticReport) return;

    dismissSuccessNotice?.();
    const previousFocus = document.activeElement;

    const overlay = createElement("div", {
      attributes: {
        id: SUCCESS_MODAL_ID,
        "aria-labelledby": `${SUCCESS_MODAL_ID}-title`,
        role: "dialog",
        "aria-modal": "true",
      },
    });
    const card = createElement("div", { className: "spga-success-card" });

    for (let index = 0; index < 4; index += 1) {
      card.append(createElement("span", { className: "spga-success-spark", attributes: { "aria-hidden": "true" } }));
    }
    card.append(createElement("div", { className: "spga-success-badge", textContent: "✓", attributes: { "aria-hidden": "true" } }));

    const title = createElement("h2", {
      className: "spga-success-title",
      textContent: t("successTitle"),
      attributes: {
        id: `${SUCCESS_MODAL_ID}-title`,
      },
    });
    const message = createElement("p", {
      className: "spga-success-message",
      textContent: groupName ? groupText("已看到「" + groupName + "」的群头像更新", "Avatar update observed for “" + groupName + "”") : t("successMessage"),
    });
    const closeButton = createElement("button", {
      className: "spga-success-close",
      textContent: t("successClose"),
      attributes: {
        type: "button",
      },
    });

    const closeModal = () => {
      document.removeEventListener("keydown", handleKeyDown);
      const restoreFocus = overlay.contains(document.activeElement);
      overlay.remove();
      dismissSuccessNotice = null;
      if (restoreFocus && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeModal();
      }
    };

    closeButton.addEventListener("click", closeModal);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });
    document.addEventListener("keydown", handleKeyDown);
    dismissSuccessNotice = closeModal;

    card.append(title, message);
    card.append(createElement("p", { className: "spga-success-subtitle",
      textContent: groupName ? groupText("可以继续选择 GIF 并更换，无需刷新。", "You can choose another GIF without refreshing.") : t("successSubtitle") }));
    if (!groupName) {
      const recovery = createElement("div", { className: "spga-success-recovery", attributes: { hidden: "" } });
      const reload = createElement("button", { textContent: t("reloadSeaTalk"), attributes: { type: "button" } });
      reload.addEventListener("click", () => location.reload());
      recovery.append(createElement("p", { textContent: t("nativeViewUnavailable") }), reload);
      card.append(recovery);
    }
    card.append(closeButton);
    overlay.append(card);
    document.body.append(overlay);
    closeButton.focus({ preventScroll: true });
  }

  function shouldShowUpdateNotice(lastSeenVersion) {
    return String(lastSeenVersion || "") !== UPDATE_NOTICE_VERSION;
  }

  function showUpdateNotice() {
    if (!shouldShowUpdateNotice(state.lastSeenUpdateNoticeVersion)) {
      return;
    }

    document.getElementById(UPDATE_MODAL_ID)?.remove();

    const overlay = createElement("div", {
      attributes: {
        id: UPDATE_MODAL_ID,
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": `${UPDATE_MODAL_ID}-title`,
      },
    });
    const card = createElement("div", { className: "spga-update-card" });
    const topLine = createElement("div", { className: "spga-update-topline" });
    topLine.append(
      createElement("span", { className: "spga-update-badge", textContent: t("updateBadge") }),
      createElement("span", {
        className: "spga-update-version",
        textContent: t("updateVersion", { version: SCRIPT_VERSION }),
      })
    );

    const title = createElement("h2", {
      className: "spga-update-title",
      textContent: t("updateTitle"),
      attributes: { id: `${UPDATE_MODAL_ID}-title` },
    });
    const subtitle = createElement("p", {
      className: "spga-update-subtitle",
      textContent: t("updateSubtitle"),
    });
    const highlightList = createElement("ul", { className: "spga-update-list" });
    [
      "updateHighlightOne",
      "updateHighlightTwo",
      "updateHighlightThree",
      "updateHighlightFour",
    ].forEach((key) => {
      highlightList.append(
        createElement("li", { className: "spga-update-item", textContent: t(key) })
      );
    });

    const closeButton = createElement("button", {
      className: "spga-update-close",
      textContent: t("updateClose"),
      attributes: { type: "button" },
    });

    // 只有用户真正关闭弹窗后才记录“已读”。如果页面提前刷新，下次仍会再次展示。
    const closeModal = () => {
      state.lastSeenUpdateNoticeVersion = UPDATE_NOTICE_VERSION;
      saveState();
      document.removeEventListener("keydown", handleKeyDown);
      overlay.remove();
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeModal();
      }
    };

    closeButton.addEventListener("click", closeModal);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });
    document.addEventListener("keydown", handleKeyDown);

    card.append(topLine, title, subtitle, highlightList, closeButton);
    overlay.append(card);
    document.body.append(overlay);
    closeButton.focus();
  }

  function showUpdateNoticeIfNeeded() {
    if (!shouldShowUpdateNotice(state.lastSeenUpdateNoticeVersion)) return;
    const host = document.getElementById('st-favorites-curator');
    if (!host || !document.getElementById('st-quick-stickers')) return;
    state.lastSeenUpdateNoticeVersion = SCRIPT_VERSION;
    saveState();
    host.dispatchEvent(new Event('spga:upgrade-tip'));
  }

  function createButton(text, action, className = "") {
    return createElement("button", {
      className: `spga-button ${className}`.trim(),
      textContent: text,
      attributes: {
        type: "button",
        "data-action": action,
      },
    });
  }

  function getSelectedDisplayName() {
    if (!state.selected) {
      return t("noSelection");
    }

    if (state.selected.source === "local") {
      const presetIndex = LOCAL_GIF_PRESETS.findIndex((item) => item.gifId === state.selected.gifId);
      if (state.locale === "en" && presetIndex >= 0) {
        return t("exampleLabel", { number: presetIndex + 1 });
      }
      return state.selected.label || t("selectedSample");
    }

    if (state.selected.source === "recent") {
      return t("selectedFromChat");
    }

    return t("selectedSaved");
  }

  /**
   * 创建一个不会请求外部图片的 GIF 占位卡片。
   *
   * 内置示例保存的是 SeaTalk 的图片 ID，而不是可长期公开访问的图片 URL。
   * 如果直接把 ID 拼成下载地址，资源过期或服务端策略变化时浏览器会显示破图图标。
   * 因此，内置示例统一使用这个占位卡片；真正从当前聊天抓到的 GIF 仍然显示原图预览。
   */
  function createGifPreviewPlaceholder() {
    return createElement("div", {
      className: "spga-empty-preview spga-unavailable-preview",
      textContent: "GIF",
      attributes: { "aria-hidden": "true" },
    });
  }

  /**
   * 为聊天 GIF 创建预览，并在聊天资源地址失效时自动移除破图。
   *
   * @param {{ source?: string, previewUrl?: string, gifId?: string }} candidate GIF 候选项
   * @param {string} alt 图片替代文字
   * @returns {HTMLElement} GIF 图片或稳定的占位卡片
   */
  function createGifPreview(candidate, alt) {
    if (!candidate) return createGifPreviewPlaceholder();
    const image = createElement("img", { attributes: { alt, referrerpolicy: "no-referrer" } });
    if (candidate.source === "local") {
      const host = document.getElementById("st-favorites-curator");
      host?.dispatchEvent(new CustomEvent("spga:preview-sample", {detail:{id:candidate.gifId, image}}));
      if (!image.hasAttribute("src")) return createGifPreviewPlaceholder();
    } else {
      image.src = getSafeAnimationCheckUrl(candidate) || buildPreviewUrl(candidate.gifId);
    }

    // 聊天消息的临时图片链接可能在页面刷新后失效；失败时以占位卡片替换图片，
    // 不让浏览器把破图图标和 alt 文字直接暴露在界面中。
    image.addEventListener("error", () => {
      image.replaceWith(createGifPreviewPlaceholder());
    }, { once: true });

    return image;
  }

  function createSelectedView() {
    const wrapper = createElement("div", {
      className: `spga-selected${state.selected ? "" : " spga-selected-empty"}`,
    });
    const preview = state.selected
      ? createGifPreview(state.selected, getSelectedDisplayName())
      : createGifPreviewPlaceholder();
    const info = createElement("div", { className: "spga-selected-copy" });
    const eyebrow = createElement("div", {
      className: "spga-selected-eyebrow",
      textContent: groupUI.mode==="group" ? groupText("群头像预览","Group avatar preview") : t("selectedTitle"),
    });
    const name = createElement("div", {
      className: "spga-selected-name",
      textContent: state.selected ? getSelectedDisplayName() : groupText("选择一张 GIF","Choose a GIF"),
    });
    const statusText = state.enabled ? t("selectedApplying") : "";
    const status = createElement("div", {
      className: "spga-selected-status",
      textContent: statusText,
    });

    if (state.selected) {
      const unavailable = () => { status.textContent = groupText("预览不可用，可重新选图。", "Preview unavailable. Try another GIF."); };
      if (preview instanceof HTMLImageElement) preview.addEventListener("error", unavailable, {once:true});
      else unavailable();
    }
    info.append(eyebrow, name, status);
    wrapper.append(preview, info);
    return wrapper;
  }

  function createRecentCandidatesView() {
    const grid = createElement("div", { className: "spga-grid" });

    if (!state.recentCandidates.length) {
      grid.append(createElement("div", { className: "spga-note", textContent: t("candidatesEmpty") }));
      return grid;
    }

    state.recentCandidates.forEach((candidate, index) => {
      const card = createElement("div", { className: "spga-card" });
      const image = createGifPreview(
        candidate,
        index === 0 ? t("candidateLatest") : t("candidateEarlier", { number: index + 1 })
      );
      const title = createElement("div", {
        className: "spga-card-title",
        textContent: index === 0 ? t("candidateLatest") : t("candidateEarlier", { number: index + 1 }),
      });
      const choose = createButton(t("choose"), "choose-recent", "spga-button-compact");
      choose.dataset.index = String(index);
      choose.setAttribute("aria-pressed", String(candidate.gifId === state.selected?.gifId));
      choose.disabled = state.requestPending || !!groupUI.pending || !!avatarCheck.active || state.scanInProgress;

      card.append(image, title, choose);
      grid.append(card);
    });

    return grid;
  }

  function createLocalPresetView() {
    const wrapper = createElement("div", { className: "spga-preset-wrapper" });
    const description = createElement("p", {
      className: "spga-note",
      textContent: t("examplesDescription"),
    });
    const select = createElement("select", {
      className: "spga-select",
      attributes: {
        "data-role": "local-select",
        "aria-label": t("examplePlaceholder"),
      },
    });

    select.append(
      createElement("option", {
        textContent: t("examplePlaceholder"),
        attributes: { value: "" },
      })
    );

    LOCAL_GIF_PRESETS.forEach((preset, index) => {
      const option = createElement("option", {
        textContent: state.locale === "zh" ? preset.label : t("exampleLabel", { number: index + 1 }),
        attributes: { value: preset.key },
      });
      if (state.selected?.gifId === preset.gifId) {
        option.selected = true;
      }
      select.append(option);
    });

    wrapper.append(description, select);
    return wrapper;
  }

  function getEnableButtonText() {
    if (state.requestPending && state.requestSlow) return t("requestStillPending");
    if (!state.selected) {
      return t("applyDisabled");
    }
    if (state.enabled && !state.directUpdaterReady && !state.directUpdaterFailed) {
      return t("waitingForSeaTalk");
    }
    if (state.enabled && state.showDelayedLoading) {
      return t("applyLoading");
    }
    if (state.directUpdaterFailed) {
      return t("retryDirect");
    }
    return t("apply");
  }

  function localizeDiagnosticMessage(item) {
    if (Object.hasOwn(DIAGNOSTIC_CODES, item.code)) {
      return DIAGNOSTIC_CODES[item.code][state.locale === "zh" ? 1 : 2];
    }
    if (state.locale === "zh") {
      return item.message;
    }
    if ([I18N.zh.diagnosticApiConfirmed, I18N.en.diagnosticApiConfirmed].includes(item.message)) {
      return t("diagnosticApiConfirmed");
    }
    if ([I18N.zh.diagnosticVisualPending, I18N.en.diagnosticVisualPending].includes(item.message)) {
      return t("diagnosticVisualPending");
    }
    const message = String(item.message || "");
    if (/启动自检通过/.test(message)) {
      const chunk = message.match(/chunk-styles-[a-zA-Z0-9_-]+\.js/);
      return "Startup check passed: avatar update service found" + (chunk ? ` (${chunk[0]})` : "");
    }
    if (/开始直接提交 GIF/.test(message)) return "Starting GIF avatar update.";
    if (/正在提交 ContactUpdateUserInfo/.test(message)) return "Account identified; submitting ContactUpdateUserInfo.";
    if (/等待.*加载|正在等待/.test(message)) return "Waiting for SeaTalk modules to load.";
    if (!/[\u3400-\u9fff]/.test(message)) return message;
    if (item.level === "error") {
      return t("diagnosticErrorGeneric");
    }
    if (item.level === "success") {
      return t("diagnosticSuccessGeneric");
    }
    return t("diagnosticInfoGeneric");
  }

  function createDiagnosticsView() {
    const wrapper = createElement("div", { className: "spga-diagnostics" });
    const env = getDiagnosticEnvironment();
    const zh = state.locale === "zh";
    const last = workshopDiagnostics.snapshots().at(-1);
    if (last) {
      const summary = createElement("div", { className: "spga-diag-summary", attributes: { "data-role": "workshop-summary" } });
      summary.append(createElement("strong", { textContent: workshopDiagnostics.description(zh) }));
      const location = last.target === "group" ? (zh ? "群头像" : "Group") : (zh ? "个人头像" : "Personal");
      const event = last.events.at(-1);
      const retry = last.retries.original + last.retries.copy;
      const timing = ((event.sinceConfirmMs ?? event.elapsedMs) / 1000).toFixed(1) + "s";
      const info=[location,event.code,timing];
      if(retry)info.push(zh ? "重读 " + retry + " 次" : retry + (retry===1?" retry":" retries"));
      summary.append(createElement("div", { textContent: info.join(" · ") }));
      wrapper.append(summary);
    }
    const actions = createElement("div", {className:"spga-diag-actions"});
    const copyButton = createButton(zh ? "复制诊断" : "Copy report","copy-diagnostics");
    const download = createButton(zh ? "导出日志" : "Export JSON","download-diagnostics");
    const clear = createButton(zh ? "清空记录" : "Clear log","clear-diagnostics");
    copyButton.addEventListener("click", event => {
      if (event.isTrusted && event.detail<=1) void copyDiagnosticReport(copyButton);
    });
    download.addEventListener("click", event => {
      if (!event.isTrusted || event.detail>1) return;
      const report=buildDiagnosticReport();
      try { downloadDiagnosticReport(report); download.textContent=zh?"已请求下载":"Download requested"; }
      catch (_) { showManualDiagnosticReport(report); }
    });
    clear.addEventListener("click", event => {
      if (!event.isTrusted || event.detail>1) return;
      workshopDiagnostics.clear();
      state.diagnosticCopyRequest++;
      state.diagnosticEvents=[];
      if(!avatarCheck.active){
        avatarCheck.checkpoint="";
        try{sessionStorage.removeItem(CHECK_STORAGE_KEY);}catch(_){}
      }
      renderPanel();
    });
    actions.append(copyButton,download,clear);
    wrapper.append(actions);
    wrapper.append(createElement("div", { textContent: zh
      ? "最近 3 次工坊记录，刷新即清空。日志不含账号、聊天或图片。"
      : "Last 3 workshops, cleared on reload. No accounts, chats or images." }));
    const versions=[`Helper ${env.script}`];
    if(env.seatalk!=="unknown")versions.push("SeaTalk "+env.seatalk);
    if(env.release!=="unknown")versions.push(env.release);
    const client=[env.os,env.browser].filter(part=>part!=="unknown");
    if(env.manager!=="unknown")client.push(env.manager+(env.managerVersion==="unknown"?"":" "+env.managerVersion));
    wrapper.append(createElement("div", {textContent:versions.join(" · ")}));
    if(client.length)wrapper.append(createElement("div", {textContent:client.join(" · ")}));
    if (last) {
      const details=createElement("details",{className:"spga-diag-steps"});
      details.append(createElement("summary",{textContent:zh?"最近一次工坊流程":"Latest workshop steps"}));
      for(const event of last.events){
        const text=["+"+(event.elapsedMs/1000).toFixed(1)+"s",event.code];
        if(event.httpStatus!=null)text.push("HTTP "+event.httpStatus);
        if(event.errorCode!=null)text.push("("+event.errorCode+")");
        if(event.retry)text.push("#"+event.retry);
        details.append(createElement("div",{textContent:text.join(" ")}));
      }
      wrapper.append(details);
    }
    if (groupUI.mode === "personal") {
      if (!avatarCheck.restored) {
        avatarCheck.restored = true;
        try {
          const saved = sessionStorage.getItem(CHECK_STORAGE_KEY);
          if (Object.hasOwn(CHECK_MESSAGES, saved)) avatarCheck.checkpoint = saved;
        } catch (_) { /* Storage may be disabled. */ }
      }
      const check = createButton(groupText("只检查，不更换头像", "Check without changing avatar"), "check-avatar");
      check.disabled = Boolean(avatarCheck.active || state.requestPending || groupUI.pending || state.scanInProgress);
      wrapper.append(check, createElement("div", { textContent: avatarCheckText(),
        attributes: { "data-role": "avatar-check-result", role: "status" } }));
    }
    const events = state.diagnosticEvents.filter(item=>Object.hasOwn(DIAGNOSTIC_CODES,item.code));
    if (!events.length && !last) wrapper.append(createElement("div",{textContent:t("diagnosticsEmpty")}));
    for (const item of events) {
      const row = createElement("div", {
        className:
          item.level === "error"
            ? "spga-diagnostic-error"
            : item.level === "success"
              ? "spga-diagnostic-success"
              : "",
        textContent: `[${item.time}]${item.code ? ` #${item.attempt} +${(item.elapsedMs / 1000).toFixed(1)}s ${item.code}${item.errorCode !== null && item.errorCode !== undefined ? ` (${item.errorCode})` : ""}` : ""} ${localizeDiagnosticMessage(item)}`,
      });
      wrapper.append(row);
    }

    return wrapper;
  }

  function createDisclosure(summaryText, content, stateKey, className = "") {
    const details = createElement("details", {
      className: `spga-disclosure ${className}`.trim(),
    });
    details.open = Boolean(state[stateKey]);
    const summary = createElement("summary", { textContent: summaryText });
    details.addEventListener("toggle", () => {
      state[stateKey] = details.open;
      if (details.isConnected) requestAnimationFrame(positionPanelNearToggle);
    });
    details.append(summary, content);
    return details;
  }

  function createLanguageToggle() {
    const group = createElement("div", {
      className: "spga-language",
      attributes: { role: "group", "aria-label": t("toggleLabel") },
    });

    for (const [locale, label] of [["zh", "中文"], ["en", "EN"]]) {
      const button = createButton(label, "set-locale", "spga-language-button");
      button.dataset.locale = locale;
      button.classList.toggle("spga-language-active", state.locale === locale);
      button.setAttribute("aria-pressed", String(state.locale === locale));
      group.append(button);
    }

    return group;
  }

  function createCreditRow() {
    const creditButton = createElement("button", {
      className: "spga-credit",
      textContent: t("credit"),
      attributes: {
        type: "button",
        "aria-label": t("credit"),
        "data-action": "credit-easter-egg",
      },
    });
    const versionBadge = createElement("span", {
      className: "spga-version-badge",
      textContent: `v${SCRIPT_VERSION}`,
      attributes: {
        title: `SeaTalk Sticker Helper v${SCRIPT_VERSION}`,
        "aria-label": `SeaTalk Sticker Helper version ${SCRIPT_VERSION}`,
      },
    });
    const creditRow = createElement("div", { className: "spga-credit-row" });
    const githubLabel = groupText("查看 GitHub 项目", "View GitHub project");
    const githubLink = createElement("a", {
      className: "spga-github-link",
      attributes: {
        href: "https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper",
        target: "_blank", rel: "noopener noreferrer", title: githubLabel, "aria-label": githubLabel,
      },
    });
    const githubIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    for (const [key, value] of Object.entries({ viewBox: "0 0 16 16", width: "16", height: "16", fill: "currentColor", "aria-hidden": "true", focusable: "false" })) githubIcon.setAttribute(key, value);
    const githubPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    githubPath.setAttribute("d", "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z");
    githubIcon.append(githubPath);
    githubLink.append(githubIcon);
    creditRow.append(creditButton, versionBadge, githubLink);
    return creditRow;
  }

  function renderPanel() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) {
      return;
    }

    panel.textContent = "";
    const toggle = document.getElementById(TOGGLE_ID);
    if (toggle) {
      toggle.textContent = t("helperToggle");
      toggle.title = t("dragHint");
      toggle.setAttribute("aria-label", `${t("helperToggle")}，${t("dragHint")}`);
    }

    panel.lang = state.locale;
    const header = createElement("header", { className: "spga-header st-topbar" });
    addHelperSeal(header);
    header.append(createElement("h2", { className: "spga-title st-brand", textContent: t("title") }));
    bindPanelDrag(header, panel);
    const controls = createElement("div", {className: "st-controls"});
    const close = createButton("", "close-panel", "st-close");
    close.innerHTML = stickerIcon("x");
    close.title = groupText("关闭助手", "Close helper");
    close.setAttribute("aria-label", close.title);
    close.addEventListener("click", () => {
      panel.classList.remove("spga-open");
      document.getElementById("spga-quick-toggle")?.focus({preventScroll:true});
    });
    controls.append(close);
    const workspace=document.getElementById('st-favorites-curator');
    header.append(controls);
    if (workspace) {
      const chrome=helperHeader(header,SCRIPT_VERSION,section=>workspace.dispatchEvent(new CustomEvent('spga:settings',{detail:section})));
      chrome.settings.disabled=chrome.badge.disabled=Boolean(state.scanInProgress || state.requestPending || groupUI.pending || avatarCheck.active);
      paintHelperHeader(header,state.locale);
    } else {
      controls.before(createLanguageToggle());
    }

    const randomButton = createButton(groupText("随机示例", "Random GIF"), "random-apply");
    const scanButton = createButton(state.scanInProgress ? groupText("正在查找…", "Finding…") :
      groupText("从聊天获取", "Get from chat"), "scan-recent");
    scanButton.insertAdjacentHTML("afterbegin", stickerIcon("collect"));
    randomButton.insertAdjacentHTML("afterbegin", stickerIcon("shuffle"));
    const busy = state.scanInProgress || state.enabled || !!groupUI.pending || state.requestPending || !!avatarCheck.active;
    randomButton.disabled = scanButton.disabled = busy;

    const body = createElement("div", { className: "spga-body" });
    if (state.directUpdaterFailed) {
      body.append(
        createElement("div", {
          className: "spga-compatibility-alert",
          textContent: t("compatibilityAlert"),
          attributes: { role: "alert" },
        })
      );
    }
    const picker = createElement("section", { className: "spga-picker" });
    const sources = createElement('div', {className:'spga-art-sources',attributes:{
      role:'group', 'aria-label':groupText('图片来源','Image source')
    }});
    const studioAction = (kind,icon,zh,en,tipZh,tipEn) => {
      const button=createButton('', 'studio-'+kind);
      const label=groupText(zh,en);
      button.title=groupText(tipZh,tipEn);
      button.setAttribute('aria-haspopup','dialog');
      button.disabled=busy || (groupUI.mode==='group' && !groupUI.context);
      button.innerHTML=stickerIcon(icon);
      button.append(createElement('strong',{textContent:label}));
      if(kind!=='sticker' && !state.selected)button.append(createElement('small',{textContent:button.title}));
      return button;
    };
    sources.append(
      studioAction('current','avatar','当前头像','Current avatar','给原来的动图加特效','Keep the original motion'),
      studioAction('file','photo','本地选图','Choose file','JPG · PNG · WebP · GIF','JPG · PNG · WebP · GIF')
    );
    const actions = createElement("div", { className: "spga-picker-actions" });
    const samples = createLocalPresetView();
    samples.hidden=!state.examplesOpen;
    samples.id='spga-more-samples';
    const more=createButton('', 'more-examples', 'spga-examples');
    more.innerHTML=stickerIcon('down');
    more.title=t('examplesSummary');
    more.setAttribute('aria-label',more.title);
    more.setAttribute('aria-controls',samples.id);
    more.setAttribute('aria-expanded',String(state.examplesOpen));
    more.disabled=busy;
    more.onclick=()=>{
      state.examplesOpen=!state.examplesOpen;
      samples.hidden=!state.examplesOpen;
      more.setAttribute('aria-expanded',String(state.examplesOpen));
      if(state.examplesOpen) samples.querySelector('select').focus({preventScroll:true});
    };
    actions.append(scanButton, randomButton, more);
    picker.append(sources,actions);
    if(state.selected){
      const selected=createSelectedView();
      selected.querySelector('.spga-selected-copy').append(
        studioAction('sticker','effects','加特效','Add effects','保留原动画，添加边框或特效','Keep the motion and add a frame or effect'));
      picker.append(selected);
    }
    body.append(createTargetSelector(), picker, samples);

    if (state.recentCandidates.length) {
      body.append(
        createDisclosure(
          `${t("candidatesSummary")} (${state.recentCandidates.length})`,
          createRecentCandidatesView(),
          "candidatesOpen"
        )
      );
    }
    body.append(
      createDisclosure(t("diagnosticsSummary"), createDiagnosticsView(), "diagnosticsOpen", "spga-disclosure-status")
    );

    const footer = createElement("footer", { className: "spga-sticky-footer" });
    const status = createElement("div", {
      className: "spga-footer-status",
      textContent: buildStatusText(),
      attributes: { "data-role": "status", "aria-live": "polite" },
    });
    const applyButton = createButton(getEnableButtonText(), "enable", "spga-button-primary spga-apply-button");
    applyButton.disabled = personalApplyDisabled();
    if (groupUI.mode === "group") {
      status.textContent = groupUI.message || "";
      applyButton.textContent = groupText("预览并确认", "Review group avatar");
      if (groupUI.pending) applyButton.textContent = groupText("正在确认结果…", "Checking result…");
      applyButton.disabled = !state.selected || !groupUI.context || !!groupUI.pending || state.requestPending;
    } else if (groupUI.pending) applyButton.disabled = true;
    if (avatarCheck.active || state.scanInProgress) applyButton.disabled = true;
    applyButton.hidden=!state.selected;
    footer.append(status, applyButton);
    if (!workspace) footer.append(createCreditRow());

    footer.style.flexShrink = "0";
    const featureTabs = helperNavigation("avatar", state.locale);
    for (const tab of featureTabs.querySelectorAll("button")) {
      tab.removeAttribute("id");
      if (tab.dataset.view === "avatar") continue;
      tab.disabled = busy;
      tab.addEventListener("click", () => {
        if (!panel.classList.contains("spga-open") || state.requestPending || groupUI.pending || avatarCheck.active || state.scanInProgress) return;
        if (tab.dataset.view === "quick" && !document.getElementById("spga-quick-toggle")?.getClientRects().length) {
          setStatus(groupText("请先打开一个聊天。", "Open a chat first."));
          return;
        }
        openCollectionsWorkspace(tab.dataset.view);
      });
    }
    const collectionsHint = createElement('p', { attributes: { id: 'spga-collections-hint', role: 'status' } });
    collectionsHint.style.cssText = 'font-size:13px;line-height:1.5;margin:0 14px;color:#526276;';
    panel.append(header, featureTabs, collectionsHint, body, footer);
    window.requestAnimationFrame(positionPanelNearToggle);
  }

  function buildStatusText() {
    if (!state.requestPending && state.diagnosticEvents[0]?.level === "error") return state.hookStatus || t("statusError");
    if (state.requestPending && state.requestSlow) return t("requestStillPending");
    if (state.enabled) {
      return t("statusApplying");
    }
    if (state.diagnosticEvents[0]?.level === "error" && !state.directUpdaterReady) {
      return t("statusError");
    }
    return "";
  }

  function isFileInputForAvatarUpload(input) {
    if (!(input instanceof HTMLInputElement) || input.type !== "file") {
      return false;
    }

    const accept = (input.getAttribute("accept") || "").toLowerCase();
    return accept.includes(".jpg") || accept.includes(".jpeg") || accept.includes(".png");
  }

  function getVisibleElementScore(element) {
    if (!(element instanceof Element)) {
      return 0;
    }

    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      rect.right <= 0 ||
      rect.bottom <= 0 ||
      rect.left >= window.innerWidth ||
      rect.top >= window.innerHeight ||
      style.display === "none" ||
      style.visibility === "hidden" ||
      Number(style.opacity) === 0
    ) {
      return 0;
    }

    return Math.min(rect.width * rect.height, 20000) + rect.top + rect.left;
  }

  function clickElementLikeUser(element) {
    if (!(element instanceof Element)) {
      return false;
    }

    const rect = element.getBoundingClientRect();
    const clientX = rect.left + rect.width / 2;
    const clientY = rect.top + rect.height / 2;
    const hitElement = document.elementFromPoint(clientX, clientY);
    const target = hitElement instanceof Element ? hitElement : element;

    try {
      if (target instanceof HTMLElement) {
        target.focus?.();
      }

      // SeaTalk 有些入口不只听 click，也会听 pointer/mouse 事件。
      // 这里按真人点击顺序补齐事件，让“打开个人资料卡”更稳。
      if (typeof PointerEvent === "function") {
        target.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            cancelable: true,
            composed: true,
            view: window,
            clientX,
            clientY,
            button: 0,
            buttons: 1,
            pointerId: 1,
            pointerType: "mouse",
            isPrimary: true,
          })
        );
      }

      target.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          clientX,
          clientY,
          button: 0,
          buttons: 1,
        })
      );

      if (typeof PointerEvent === "function") {
        target.dispatchEvent(
          new PointerEvent("pointerup", {
            bubbles: true,
            cancelable: true,
            composed: true,
            view: window,
            clientX,
            clientY,
            button: 0,
            buttons: 0,
            pointerId: 1,
            pointerType: "mouse",
            isPrimary: true,
          })
        );
      }

      target.dispatchEvent(
        new MouseEvent("mouseup", {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          clientX,
          clientY,
          button: 0,
          buttons: 0,
        })
      );

      target.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          clientX,
          clientY,
          button: 0,
          buttons: 0,
        })
      );

      return true;
    } catch (_error) {
      try {
        element.click();
        return true;
      } catch (__error) {
        return false;
      }
    }
  }

  function findAvatarEditFileInput(options = {}) {
    const visibleOnly = Boolean(options.visibleOnly);
    const inputs = Array.from(document.querySelectorAll("input[type='file']"))
      .filter(isFileInputForAvatarUpload);

    let best = null;

    for (const input of inputs) {
      const label = input.closest("label");
      const trigger = label || input;
      const triggerText = (trigger.textContent || "").trim().toLowerCase();
      const accept = (input.getAttribute("accept") || "").toLowerCase();
      const labelScore = getVisibleElementScore(label);
      const inputScore = getVisibleElementScore(input);
      const triggerScore = Math.max(labelScore, inputScore);

      // 资料卡关闭时，头像上传框可能仍留在页面里，但此时直接点击不会弹出文件窗口。
      // 需要打开文件窗口时，只使用当前真正显示出来的“编辑”入口。
      if (visibleOnly && triggerScore <= 0) {
        continue;
      }

      let score = triggerScore;
      if (triggerText.includes("edit") || triggerText.includes("编辑")) {
        score += 50000;
      }
      if (accept.includes(".jpg") && accept.includes(".png")) {
        score += 10000;
      }
      if (label) {
        score += 5000;
      }

      if (!best || score > best.score) {
        best = {
          input,
          trigger,
          score,
        };
      }
    }

    if (!best) {
      return null;
    }

    return best;
  }

  function findPersonalAvatarTrigger() {
    // SeaTalk 左上角个人头像当前带有 avatar-badge 类名。
    // 同时限制尺寸和可见性，避免误点聊天列表里的普通头像。
    const badges = Array.from(document.querySelectorAll(".avatar-badge"))
      .filter((element) => {
        if (element.closest(`#${PANEL_ID}, #${TOGGLE_ID}`)) {
          return false;
        }

        if (getVisibleElementScore(element) <= 0) {
          return false;
        }

        const rect = element.getBoundingClientRect();
        return (
          rect.width >= 32 &&
          rect.width <= 96 &&
          rect.height >= 32 &&
          rect.height <= 96 &&
          rect.left <= window.innerWidth * 0.35 &&
          rect.top <= window.innerHeight * 0.35
        );
      })
      .sort((left, right) => {
        const leftRect = left.getBoundingClientRect();
        const rightRect = right.getBoundingClientRect();
        return leftRect.top - rightRect.top || leftRect.left - rightRect.left;
      });

    if (!badges.length) {
      return null;
    }

    const badge = badges[0];
    return badge.closest("button, [role='button'], a, [tabindex]") || badge.parentElement || badge;
  }

  function getCurrentPersonalAvatarUrls() {
    return Array.from(document.querySelectorAll(".avatar-badge"))
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width >= 32 && rect.height >= 32 && rect.left <= window.innerWidth * 0.4;
      })
      .map((element) => {
        if (element instanceof HTMLImageElement) {
          return element.currentSrc || element.src || "";
        }
        const image = element.querySelector("img");
        return image?.currentSrc || image?.src || "";
      })
      .filter(Boolean);
  }

  function clearVerificationTimer() {
    if (state.verificationTimer) {
      window.clearInterval(state.verificationTimer);
      state.verificationTimer = null;
    }
  }

  function isNativeMainViewVisible() {
    const view = document.querySelector("#root .home-main-window");
    return Boolean(view?.getClientRects().length);
  }

  function markRequestStillPending() {
    if (!state.requestPending) return;
    state.requestSlow = true;
    state.hookStatus = t("requestStillPending");
    addDiagnostic("", "info", "REQUEST_STILL_PENDING");
    state.diagnosticsOpen = true;
    clearDelayedLoading();
    renderPanel();
  }

  function startAvatarVerification(operation, targetGifId = operation.gifId) {
    clearVerificationTimer();
    const startedAt = Date.now();
    let missingViewChecks = 0;
    state.verificationTimer = window.setInterval(() => {
      // Even an already-queued timer must not mutate a later attempt.
      if (state.activeOperation !== operation) return;
      if (!state.requestPending && state.apiConfirmedGifId === operation.gifId &&
          operation.nativeViewWasVisible && !isNativeMainViewVisible()) {
        // Give the native view time to remount before treating it as unavailable.
        if (++missingViewChecks < 2) return;
        clearVerificationTimer();
        state.hookStatus = t("nativeViewUnavailable");
        addDiagnostic("", "info", "NATIVE_VIEW_UNAVAILABLE");
        document.getElementById(SUCCESS_MODAL_ID)?.querySelector(".spga-success-recovery")?.removeAttribute("hidden");
        renderPanel();
        return;
      }
      missingViewChecks = 0;
      const currentUrls = getCurrentPersonalAvatarUrls();
      const containsGifId = currentUrls.some((url) => url.includes(targetGifId));
      // An arbitrary URL change can belong to an old request or cache refresh.
      // Only the captured target ID counts as visual confirmation.
      if (containsGifId) {
        clearVerificationTimer();
        addDiagnostic(t("verificationObserved"), "success", "VISUAL_SUCCESS");
        if (!state.requestPending && state.apiConfirmedGifId === operation.gifId) {
          state.hookStatus = t("verificationObserved");
        }
        // Visual success never unlocks an unresolved API request.
        renderPanel();
        return;
      }
      if (Date.now() - startedAt >= 20000) {
        clearVerificationTimer();
        if (state.requestPending) {
          markRequestStillPending();
        } else if (state.apiConfirmedGifId === operation.gifId) {
          state.hookStatus = t("verificationConfirmed");
          addDiagnostic(t("diagnosticVisualPending"), "info", "VISUAL_PENDING");
          renderPanel();
        }
      }
    }, 800);
  }

  function clearPendingTimeout() {
    if (state.pendingTimer) {
      window.clearTimeout(state.pendingTimer);
      state.pendingTimer = null;
    }
  }

  function clearDelayedLoading() {
    if (state.loadingTimer) {
      window.clearTimeout(state.loadingTimer);
      state.loadingTimer = null;
    }
    state.showDelayedLoading = false;
  }

  function startDelayedLoading() {
    clearDelayedLoading();
    state.loadingTimer = window.setTimeout(() => {
      state.loadingTimer = null;
      if (!state.enabled) {
        return;
      }
      state.showDelayedLoading = true;
      renderPanel();
    }, 450);
  }

  function startPendingTimeout(operation = state.activeOperation) {
    clearPendingTimeout();
    state.pendingTimer = window.setTimeout(() => {
      if (state.activeOperation !== operation || !state.requestPending) return;
      markRequestStillPending();
    }, 30000);
  }

  function openAvatarEditFileDialog(editInput) {
    if (!editInput) {
      return false;
    }

    // 优先点击 SeaTalk 自己显示出来的“编辑”标签，确保 React 当前实例能收到 change 事件。
    // 只有标签点击失败时，才退回直接点击隐藏 input。
    try {
      if (editInput.trigger !== editInput.input && getVisibleElementScore(editInput.trigger) > 0) {
        return clickElementLikeUser(editInput.trigger);
      }
    } catch (_error) {
      // 标签点击失败时继续尝试 input。
    }

    try {
      editInput.input.click();
      return true;
    } catch (_error) {
      // 继续走到统一失败返回。
    }

    return false;
  }

  function openPersonalProfileAndAvatarEditor() {
    // 如果资料卡已经打开，立即点击可见的“编辑”，保留当前这次真实用户点击权限。
    const currentEditInput = findAvatarEditFileInput({ visibleOnly: true });
    if (currentEditInput) {
      return openAvatarEditFileDialog(currentEditInput);
    }

    const profileTrigger = findPersonalAvatarTrigger();
    if (!profileTrigger) {
      return false;
    }

    const opened = clickElementLikeUser(profileTrigger);
    if (!opened) {
      return false;
    }

    state.hookStatus = "已尝试打开左上角个人资料卡。资料卡出现后，请再点一次蓝色按钮打开上传窗口。";
    saveState();
    sendHookConfig();

    window.setTimeout(() => {
      if (!state.enabled) {
        return;
      }

      const editInput = findAvatarEditFileInput({ visibleOnly: true });
      state.hookStatus = editInput
        ? "个人资料卡已打开。现在蓝色按钮已经变成上传入口，再点一次就会呼出上传窗口。"
        : "已尝试点击左上角头像，但还没看到资料卡。请手动点头像后，再点一次蓝色按钮。";
      saveState();
      sendHookConfig();
      renderPanel();
      setStatus(buildStatusText());
    }, 500);

    return true;
  }

  function startAvatarApply(actionSource = "selected") {
    if (!state.avatarPanelReady || groupUI.pending || avatarCheck.active || state.scanInProgress || groupUI.dialog || personalDialog) return;
    if (state.requestPending) {
      markRequestStillPending();
      return;
    }
    if (!state.selected || !isCustomGifStickerId(state.selected.gifId)) {
      setStatus(state.selected ? t("unsupportedGif") : t("applyDisabled"));
      if (state.selected) {
        addDiagnostic(t("unsupportedGif"), "error");
        state.diagnosticsOpen = true;
        renderPanel();
      }
      return;
    }

    if (state.enabled && !state.directUpdaterFailed) return;
    state.diagnosticAttempt += 1;
    state.diagnosticAttemptAt = Date.now();
    addDiagnostic("", "info", "APPLY_START");

    if (!state.pageHookReady && !injectPageHook()) {
      return;
    }

    if (state.enabled && !state.directUpdaterFailed) {
      return;
    }

    // 失败后的再次点击只重新检查自动入口，不再要求用户上传普通 PNG 图片。
    if (state.directUpdaterFailed) {
      state.directUpdaterFailed = false;
      state.diagnosticsOpen = false;
      addDiagnostic("用户已重新检查自动更新入口。", "info");
    }

    const operation = Object.freeze({ id: state.diagnosticAttempt, gifId: state.selected.gifId,
      nativeViewWasVisible: isNativeMainViewVisible() });
    state.activeOperation = operation;
    state.requestPending = true;
    state.requestSlow = false;
    state.enabled = true;
    state.activeAction = actionSource;
    state.apiConfirmedGifId = "";
    state.successModalShownForGifId = "";
    state.hookStatus = state.directUpdaterReady
      ? "正在通过自动发现的 SeaTalk 更新入口提交 GIF 头像。"
      : "SeaTalk 页面模块仍在加载，正在自动等待更新入口。";
    addDiagnostic(
      state.directUpdaterReady
        ? "开始直接提交 GIF 头像。"
        : "更新入口尚未就绪，正在等待页面模块加载。"
    );
    saveState();
    startPendingTimeout(operation);
    startDelayedLoading();

    startAvatarVerification(operation);
    sendHookConfig("apply-direct", { attemptId: operation.id, gifId: operation.gifId });

    renderPanel();
  }


  function groupText(zh, en) { return state.locale === "en" ? en : zh; }

  function syncGroupWatch() {
    if (!state.avatarPanelReady) return;
    const watching = groupUI.mode === "group" && document.getElementById(PANEL_ID)?.classList.contains("spga-open");
    if (watching && !state.pageHookReady && !injectPageHook()) return;
    if (state.pageHookReady) sendHookConfig(watching ? "watch-group" : "unwatch-group");
  }

  function createTargetSelector() {
    const box = createElement("div", { className: "spga-target" });
    const row = createElement("div", { className: "spga-target-tabs", attributes: { role: "tablist", "aria-label": groupText("头像目标", "Avatar target") } });
    for (const [mode, zh, en] of [["personal", "我的头像", "My avatar"], ["group", "当前群头像", "Group avatar"]]) {
      const button = createElement("button", { textContent: groupText(zh, en), attributes: { type: "button", role: "tab", "aria-selected": String(groupUI.mode === mode) } });
      button.className = "spga-button spga-target-tab";
      button.disabled = !!groupUI.pending || state.requestPending || Boolean(avatarCheck.active) || state.scanInProgress;
      button.addEventListener("click", () => {
        groupUI.mode = mode; groupUI.message = "";
        syncGroupWatch();
        if (mode === "group") addDiagnostic("", "info", groupUI.context ? "GROUP_CONTEXT_READY" : "GROUP_CONTEXT_MISSING");
        renderPanel();
      });
      row.append(button);
    }
    box.append(row);
    if (groupUI.mode === "group") box.append(createElement("p", { className: "spga-target-summary",
      attributes:groupUI.pending || groupUI.context ? {} : {"data-missing":""},textContent: (groupUI.pending || groupUI.context)
      ? groupText("目标群：", "Target group: ") + (groupUI.pending || groupUI.context).name
      : groupText("点聊天右上角「···」打开可编辑的群设置，并保持打开。", "Open editable group settings from … and keep them open.") }));
    return box;
  }

  let personalDialog = null;
  function closeGroupConfirmation() {
    if (groupUI.dialog) { groupUI.dialog.close(); groupUI.dialog.remove(); groupUI.dialog = null; }
  }

  function reviewAvatarChange(operation, onConfirm) {
    const group = operation.mode === "group";
    const workspace = document.getElementById("st-favorites-curator");
    const dialog = createElement("dialog", {className:"spga-avatar-review"});
    const title = group ? groupText("更换群头像？", "Change group avatar?") : groupText("更换我的头像？", "Change my avatar?");
    dialog.setAttribute("aria-label", title);
    const heading = createElement("h3", {textContent:title});
    const preview = createGifPreview(state.selected, getSelectedDisplayName());
    const name = createElement("strong", {textContent:group
      ? groupText("目标群：", "Group: ") + operation.name : groupText("我的个人头像", "My personal avatar")});
    const note = createElement("p", {textContent:group
      ? groupText("群成员将看到新头像，群内可能出现修改通知。", "Group members will see the change and may receive a notification.")
      : groupText("确认后，联系人将看到你的新头像。", "Your contacts will see the new avatar.")});
    const caption = createElement("div", {className:"spga-caption",textContent:getSelectedDisplayName()});
    const actions = createElement("div", {className:"spga-confirm-actions"});
    const cancel = createButton(groupText("取消", "Cancel"), "cancel-avatar");
    const confirm = createButton(groupText("确认更换", "Confirm change"), "confirm-avatar");
    confirm.disabled=true;
    let loaded=false;
    const unavailable=()=>{
      loaded=false;
      confirm.disabled=true;
      caption.textContent=groupText("预览失败，请取消后重新选图。","Preview unavailable. Cancel and choose another GIF.");
    };
    if(preview instanceof HTMLImageElement) {
      preview.addEventListener("error", unavailable, {once:true});
      preview.addEventListener("load",()=>{
        if(!preview.naturalWidth || !preview.naturalHeight) return unavailable();
        loaded=true;confirm.disabled=false;
      }, {once:true});
    } else unavailable();
    function dismiss() {
      if (group) { if (groupUI.dialog === dialog) closeGroupConfirmation(); }
      else if (personalDialog === dialog) { personalDialog = null; dialog.close(); dialog.remove(); }
    }
    cancel.addEventListener("click", dismiss);
    dialog.addEventListener("cancel", event => { event.preventDefault(); dismiss(); });
    dialog.addEventListener("close", dismiss, {once:true});
    confirm.addEventListener("click", () => {
      if (!loaded || !preview.isConnected || !preview.complete || !preview.naturalWidth || !preview.naturalHeight) return;
      if (!dialog.open || !dialog.isConnected || (group ? groupUI.dialog : personalDialog) !== dialog) return;
      confirm.disabled = true;
      dismiss();
      if (state.selected?.gifId !== operation.gifId || groupUI.mode !== operation.mode || state.requestPending ||
          groupUI.pending || avatarCheck.active || state.scanInProgress || !document.getElementById(PANEL_ID)?.classList.contains("spga-open")) return;
      if (!avatarAccountMatches(workspace)) {
        discardAvatarChoice();
        return;
      }
      onConfirm();
    });
    actions.append(cancel, confirm);
    dialog.append(heading, preview, caption, name, note, actions);
    document.body.append(dialog);
    if (group) groupUI.dialog = dialog;
    else personalDialog = dialog;
    dialog.showModal();
    cancel.focus();
  }

  function confirmPersonalAvatar() {
    if (!state.avatarPanelReady || groupUI.mode !== "personal" || personalDialog || groupUI.dialog ||
        state.scanInProgress || personalApplyDisabled() || !isCustomGifStickerId(state.selected?.gifId)) return;
    const operation = Object.freeze({mode:"personal", gifId:state.selected.gifId});
    reviewAvatarChange(operation, () => startAvatarApply("selected"));
  }

  function confirmGroupAvatar() {
    if (!state.avatarPanelReady || groupUI.mode !== "group" || personalDialog || groupUI.dialog || groupUI.pending ||
        state.requestPending || state.scanInProgress || avatarCheck.active || !groupUI.context || !isCustomGifStickerId(state.selected?.gifId)) return;
    const operation = Object.freeze({ ...groupUI.context, mode:"group", gifId:state.selected.gifId, requestId:++groupUI.sequence });
    reviewAvatarChange(operation, () => {
      if (!groupUI.context || operation.id !== groupUI.context.id || operation.revision !== groupUI.context.revision) return;
      state.diagnosticAttempt += 1;
      state.diagnosticAttemptAt = Date.now();
      addDiagnostic("", "info", "GROUP_APPLY_START");
      groupUI.pending = operation;
      groupUI.message = groupText("正在更新群头像…", "Updating group avatar…");
      renderPanel();
      sendHookConfig("apply-group", operation);
    });
  }

  function bindGroupStatus() {
    window.addEventListener(HOOK_EVENTS.statusEvent, ({ detail: d }) => {
      if (d?.type === "group-context") {
        const previous = groupUI.context;
        groupUI.context = d.context;
        if (groupUI.mode === "group") {
          if (!groupUI.pending) groupUI.message = "";
          addDiagnostic("", "info", d.context ? "GROUP_CONTEXT_READY" : "GROUP_CONTEXT_MISSING");
        }
        if (groupUI.dialog && (!d.context || previous?.revision !== d.context.revision || previous?.id !== d.context.id)) {
          closeGroupConfirmation(); groupUI.message = groupText("目标已变化，请重新确认。", "Target changed. Please confirm again.");
        }
        renderPanel();
      }
      if (d?.type !== "group-result" || !groupUI.pending || d.requestId !== groupUI.pending.requestId) return;
      addDiagnostic("", d.code === "GROUP_OBSERVED" ? "success" : "error", d.code);
      groupUI.message = d.code === "GROUP_OBSERVED"
        ? groupText("已观察到群头像更新，可以继续更换。", "Group avatar update observed. Ready for another update.")
        : d.code === "GROUP_PENDING"
          ? groupText("尚未确认结果，仍在检查；请保持目标群设置打开。", "Still checking. Keep the target group settings open.")
          : groupText("更新未提交：目标或权限已变化，请重新打开群设置。", "Not submitted: target or permission changed. Reopen group settings.");
      if (d.code === "GROUP_OBSERVED") {
        state.successModalShownForGifId = "";
        showSuccessCelebration(groupUI.pending.gifId, groupUI.pending.name);
      }
      if (d.code !== "GROUP_PENDING") groupUI.pending = null;
      renderPanel();
    });
  }

  function bindPanelEvents() {
    const panel = document.getElementById(PANEL_ID);
    window.addEventListener("spga:credit-celebrate", () => {
      const workspace = document.getElementById("st-favorites-curator");
      if (workspace?.dataset.open === "true" || workspace?.dataset.overlay) showCreditEasterEgg(workspace.shadowRoot?.getElementById("helperCredit"));
    });
    panel.addEventListener("click", async (event) => {
      const target = event.target.closest?.('[data-action]');
      if (!(target instanceof HTMLElement)) return;
      const action = target.getAttribute("data-action");
      if (!action) {
        return;
      }
      if (action === "credit-easter-egg") {
        showCreditEasterEgg(target);
        return;
      }
      if (action === "check-avatar") {
        startAvatarCheck();
        return;
      }

      if (action === "set-locale") {
        const locale = target.dataset.locale;
        if (locale === "zh" || locale === "en") {
          setHelperLocale(locale);
        }
        return;
      }

      if (!state.avatarPanelReady) return;
      if ((state.scanInProgress || state.requestPending || groupUI.pending || avatarCheck.active || groupUI.dialog || personalDialog) &&
          ["random-apply", "scan-recent", "choose-recent", "enable"].includes(action)) return;
      if (['studio-current','studio-file','studio-sticker'].includes(action)) {
        if (!event.isTrusted || event.detail>1 || !panel.classList.contains('spga-open') || !panel.contains(target) ||
            target.disabled || state.scanInProgress || state.requestPending || state.enabled || avatarCheck.active ||
            groupUI.dialog || groupUI.pending || personalDialog || document.getElementById('spga-avatar-workshop')) return;
        const isGroup=groupUI.mode==='group', kind=action.slice(7);
        if (isGroup && !groupUI.context) return;
        if (kind==='sticker' && (!isCustomGifStickerId(state.selected?.gifId) ||
            !avatarAccountMatches(document.getElementById('st-favorites-curator')))) return discardAvatarChoice();
        openCollectionsWorkspace(isGroup?'group-workshop':'workshop','', {
          kind, groupId:isGroup?groupUI.context.id:null, groupName:isGroup?groupUI.context.name:'',
          id:kind==='sticker'?state.selected.gifId:''
        });
        return;
      }
      if (action === "random-apply") {
        if (groupUI.pending || state.enabled || state.requestPending || !LOCAL_GIF_PRESETS.length) {
          return;
        }
        const alternatives = LOCAL_GIF_PRESETS.filter((item) => item.gifId !== state.selected?.gifId);
        const pool = alternatives.length ? alternatives : LOCAL_GIF_PRESETS;
        const preset = pool[Math.floor(Math.random() * pool.length)];
        selectCandidate(preset);
        // Both modes preview first; the primary button submits.
        return;
      }

      if (action === "scan-recent") {
        if (state.scanInProgress) {
          return;
        }

        state.scanInProgress = true;
        state.staticImageCount = 0;
        state.unverifiedImageCount = 0;
        state.checkedCandidateCount = 0;
        state.animatedCandidateCount = 0;
        renderPanel();
        setStatus(t("scanCheckingAnimation"));

        const rawCandidates = collectRecentGifCandidates();
        const scanWorkspace = avatarWorkspace;
        const verifiedCandidates = await keepVerifiedAnimatedCandidates(rawCandidates);
        state.scanInProgress = false;
        if (!avatarAccountMatches(scanWorkspace)) {
          discardAvatarChoice();
          return;
        }
        state.recentCandidates = verifiedCandidates;

        if (state.recentCandidates.length) {
          state.candidatesOpen = true;
          selectCandidate(state.recentCandidates[0]);
          setStatus(t("scanSuccessVerified", {
            checked: state.checkedCandidateCount,
            animated: state.animatedCandidateCount,
            shown: state.recentCandidates.length,
            static: state.staticImageCount,
            unverified: state.unverifiedImageCount,
            unsupported: state.filteredImageCount,
          }));
        } else {
          renderPanel();
          setStatus(t("scanEmptyVerified", {
            checked: state.checkedCandidateCount,
            static: state.staticImageCount,
            unverified: state.unverifiedImageCount,
            unsupported: state.filteredImageCount,
          }));
        }
        return;
      }

      if (action === "choose-recent") {
        const index = Number(target.dataset.index);
        const candidate = state.recentCandidates[index];
        state.candidatesOpen = false;
        selectCandidate(candidate);
        return;
      }

      if (action === "enable") {
        if (groupUI.mode === "group") confirmGroupAvatar();
        else confirmPersonalAvatar();
        return;
      }
    });

    panel.addEventListener("change", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLSelectElement)) {
        return;
      }

      if (!state.avatarPanelReady || state.requestPending || groupUI.pending || state.scanInProgress || avatarCheck.active ||
          groupUI.dialog || personalDialog || target.getAttribute("data-role") !== "local-select") {
        return;
      }

      const preset = LOCAL_GIF_PRESETS.find((item) => item.key === target.value);
      if (preset) {
        state.examplesOpen = false;
        selectCandidate(preset);
      }
    }, true);
  }

  function activateHelperPanel(panel) {
    installPersonalSettingsBridge();
    startHelperLayout();
    bindPanelEvents();
    renderPanel();
    showUpdateNoticeIfNeeded();
  }

  function createPanel({ renderContents = true } = {}) {
    if (!document.getElementById(PANEL_ID)) {
      const panel = createElement("section", {
        attributes: {
          id: PANEL_ID,
        },
      });
      document.body.appendChild(panel);
    }

    if (renderContents) renderPanel();
  }

  function sendHookConfig(command = "", extra = {}) {
    window.dispatchEvent(
      new CustomEvent(HOOK_EVENTS.configEvent, {
        detail: {
          enabled: state.enabled,
          gifId: state.selected?.gifId || "",
          command,
          ...extra,
        },
      })
    );
  }

  function personalApplyDisabled() {
    return Boolean(!state.selected || state.scanInProgress || state.requestPending || groupUI.pending || avatarCheck.active ||
      (state.enabled && !state.directUpdaterFailed));
  }

  function avatarCheckText() {
    if (!Object.hasOwn(CHECK_MESSAGES, avatarCheck.checkpoint)) return "";
    const message = CHECK_MESSAGES[avatarCheck.checkpoint][state.locale === "zh" ? 0 : 1];
    return groupText("最近检查记录", "Last check") + " · " + avatarCheck.checkpoint + " · " + message;
  }

  function showAvatarCheck(code) {
    if (!Object.hasOwn(CHECK_MESSAGES, code)) return;
    avatarCheck.checkpoint = code;
    avatarCheck.restored = true;
    try { sessionStorage.setItem(CHECK_STORAGE_KEY, code); } catch (_) { /* In-memory result is still available. */ }
    // Updating the read-only check must not remount GIF previews or initiate image loads.
    const panel = document.getElementById?.(PANEL_ID);
    if (!panel) return;
    const result = panel.querySelector('[data-role="avatar-check-result"]');
    if (result) result.textContent = avatarCheckText();
    const check = panel.querySelector('[data-action="check-avatar"]');
    if (check) check.disabled = Boolean(avatarCheck.active || state.requestPending || groupUI.pending);
    const apply = panel.querySelector('[data-action="enable"]');
    if (apply && groupUI.mode === "personal") apply.disabled = personalApplyDisabled();
    for (const tab of panel.querySelectorAll('[role="tab"]')) {
      tab.disabled = Boolean(avatarCheck.active || state.requestPending || groupUI.pending);
    }
    for (const control of panel.querySelectorAll('.st-tabs button:not([aria-current]),[data-action^="studio-"],[data-action="scan-recent"],[data-action="random-apply"],[data-action="choose-recent"],[data-role="local-select"]')) {
      control.disabled = Boolean(avatarCheck.active || state.requestPending || groupUI.pending || state.scanInProgress || state.enabled);
    }
    if (groupUI.mode === "personal") setStatus(buildStatusText());
  }

  function startAvatarCheck() {
    if (!state.avatarPanelReady || avatarCheck.active || state.requestPending || groupUI.pending || groupUI.dialog || personalDialog || state.scanInProgress || groupUI.mode !== "personal") return;
    const checkId = ++avatarCheck.sequence;
    avatarCheck.active = checkId;
    if (!state.pageHookReady && !injectPageHook()) {
      avatarCheck.active = 0;
      showAvatarCheck("CHECK_HOOK_FAILED");
      return;
    }
    let acknowledged = false;
    const onCheck = ({ detail }) => {
      if (detail?.type === "avatar-check" && detail.checkId === checkId) acknowledged = true;
    };
    window.addEventListener(HOOK_EVENTS.statusEvent, onCheck);
    try {
      window.dispatchEvent(new CustomEvent(HOOK_EVENTS.configEvent, { detail: { command: "check-avatar", checkId } }));
    } finally {
      window.removeEventListener(HOOK_EVENTS.statusEvent, onCheck);
      if (!acknowledged) {
        avatarCheck.active = 0;
        showAvatarCheck("CHECK_HOOK_FAILED");
      }
    }
  }

  function bindHookStatusEvents() {
    window.addEventListener(HOOK_EVENTS.statusEvent, (event) => {
      const detail = event.detail || {};
      if (detail.type === "avatar-check") {
        if (!avatarCheck.active || detail.checkId !== avatarCheck.active || !Object.hasOwn(CHECK_MESSAGES, detail.code)) return;
        if (!["CHECK_MODULES", "CHECK_PROFILE"].includes(detail.code)) avatarCheck.active = 0;
        showAvatarCheck(detail.code);
        return;
      }
      if (detail.type?.startsWith("group-")) return;
      if (detail.attemptId !== undefined) {
        if (detail.attemptId !== state.activeOperation?.id || detail.gifId !== state.activeOperation?.gifId) return;
        if (!state.requestPending) return;
      } else if (state.requestPending && ["error", "compatibility-error", "patched", "direct-submitted", "stage"].includes(detail.type)) {
        return;
      }
      if (detail.code) addDiagnostic("", detail.level || (detail.type === "error" || detail.type === "compatibility-error" ? "error" : "info"), detail.code, detail.errorCode);
      if (detail.type === "hook-started") {
        state.pageHookReady = true;
        addDiagnostic("", "success", "HOOK_READY");
      }

      if (detail.type === "ready") {
        if (detail.mode === "esm-direct") {
          const wasReady = state.directUpdaterReady;
          state.directUpdaterReady = true;
          state.directUpdaterFailed = false;
          if (!avatarCheck.active) state.diagnosticsOpen = false;
          state.chunkName = detail.chunkName || "";
          state.hookStatus = `直接更新入口已就绪${state.chunkName ? `：${state.chunkName}` : ""}。`;
          if (!wasReady) {
            addDiagnostic("", "success", "SERVICE_READY");
            addDiagnostic(`启动自检通过：已找到直接更新入口${state.chunkName ? `（${state.chunkName}）` : ""}。`, "success");
          }
        } else if (!state.directUpdaterReady) {
          state.hookStatus = `已找到旧版更新入口（${detail.count || 0} 个）。`;
        }
      } else if (detail.type === "patched") {
        if (detail.autoDisabled === false) {
          // upload 响应被改写只是第一步，SeaTalk 还要把该 ID 交给个人资料更新流程。
          // 此时不能提前关闭，否则后续 Worker / ContactUpdateUserInfo 就抓不到了。
          state.hookStatus = `已把上传结果改为 GIF ID，正在等待 SeaTalk 提交头像更新。`;
          addDiagnostic(`已改写上传返回字段：${detail.label || "未知入口"}。`, "success");
        } else {
          state.hookStatus = `已替换 avatar 为 ${detail.gifId}，可刷新确认头像。`;
          addDiagnostic(`已替换头像提交参数：${detail.label || "未知入口"}。`, "success");
          showSuccessCelebration(detail.gifId);
          state.enabled = false;
          clearPendingTimeout();
          clearDelayedLoading();
          state.activeAction = "";
          saveState();
        }
      } else if (detail.type === "stage") {
        state.hookStatus = detail.message || "更新流程正在进行。";
        addDiagnostic(state.hookStatus, detail.level === "error" ? "error" : "info");
      } else if (detail.type === "request-busy") {
        // Defensive rejection if the page still has a request unknown to this UI.
        // This is not a queued retry: no new avatar was submitted.
        state.requestPending = false;
        state.enabled = false;
        state.activeAction = "";
        clearPendingTimeout();
        clearVerificationTimer();
        clearDelayedLoading();
        state.hookStatus = t("requestStillPending");
        state.diagnosticsOpen = true;
      } else if (detail.type === "direct-submitted") {
        // 接口已经成功返回时，实际更新任务就完成了，立即恢复按钮。
        // 页面头像变化验证继续在后台运行，只负责补充最终确认，不再锁住操作按钮。
        state.enabled = false;
        state.requestPending = false;
        state.requestSlow = false;
        state.apiConfirmedGifId = detail.gifId;
        startAvatarVerification(state.activeOperation, detail.avatarResourceId || detail.gifId);
        clearPendingTimeout();
        clearDelayedLoading();
        state.activeAction = "";
        saveState();
        state.hookStatus = t("verificationConfirmed");
        addDiagnostic(t("diagnosticApiConfirmed"), "success", "API_SUCCESS");
        showSuccessCelebration(detail.gifId);
      } else if (detail.type === "compatibility-error") {
        state.directUpdaterReady = false;
        state.directUpdaterFailed = true;
        state.enabled = false;
        clearPendingTimeout();
        clearVerificationTimer();
        clearDelayedLoading();
        state.activeAction = "";
        state.chunkName = detail.chunkName || state.chunkName;
        state.hookStatus = detail.message || "没有找到可用的直接更新入口。";
        addDiagnostic(state.hookStatus, "error");
        state.diagnosticsOpen = true;
      } else if (detail.type === "waiting") {
        state.hookStatus = detail.message || "正在查找更新入口。";
      } else if (detail.type === "disabled") {
        // 这是内部一次性任务结束通知，不再展示成“替换已关闭”，避免让用户误以为操作失败。
      } else if (detail.type === "error") {
        state.requestPending = false;
        state.requestSlow = false;
        state.hookStatus = detail.message || "Hook 出错。";
        addDiagnostic(state.hookStatus, "error");
        if (detail.fallbackAvailable) {
          state.directUpdaterReady = false;
          state.directUpdaterFailed = true;
          addDiagnostic("自动入口确认不可用；可刷新页面或点击主按钮重新检查。", "info");
        }
        state.enabled = false;
        clearPendingTimeout();
        clearVerificationTimer();
        clearDelayedLoading();
        state.activeAction = "";
        state.diagnosticsOpen = true;
        saveState();
      }

      if (!avatarCheck.active) renderPanel();
    });
  }

  function injectPageHook() {
    if (!state.avatarPanelReady) return false;
    let acknowledged = false;
    const onStarted = (event) => {
      if (event.detail?.type === "hook-started") acknowledged = true;
    };
    window.addEventListener(HOOK_EVENTS.statusEvent, onStarted);
    let failureCode = "HOOK_NO_ACK";
    try {
      if (typeof unsafeWindow === "undefined" || typeof unsafeWindow.Function !== "function") {
        failureCode = "PAGE_CONTEXT_UNAVAILABLE";
      } else {
        // Only our own bundled function and fixed event names are evaluated.
        // The page's Function gives import() and native hooks the page realm.
        // No DOM script insertion, CSP rewriting, or remote code evaluation.
        const start = unsafeWindow.Function(
          `"use strict"; ${resourceUrl.toString()}\n${registerAvatarResource.toString()}\n(${pageHook.toString()})(${JSON.stringify(HOOK_EVENTS)});`
        );
        start();
      }
    } catch (_error) {
      // Do not expose arbitrary exception text that might contain private URLs.
      acknowledged = false;
      failureCode = "PAGE_CONTEXT_EXECUTION_BLOCKED";
    } finally {
      window.removeEventListener(HOOK_EVENTS.statusEvent, onStarted);
    }
    state.pageHookReady = acknowledged;
    if (!acknowledged) {
      window.dispatchEvent(new CustomEvent(HOOK_EVENTS.statusEvent, {
        detail: {
          type: "compatibility-error",
          message: t("hookStartFailed", { code: failureCode }),
          code: failureCode,
        },
      }));
    }
    return acknowledged;
  }

  function pageHook(events) {
    "use strict";

    if (window.__seatalkPersonalGifAvatarHookInstalled) {
      window.dispatchEvent(
        new CustomEvent(events.statusEvent, {
          detail: {
            type: window.__seatalkPersonalGifAvatarHookReady ? "hook-started" : "waiting",
            message: "页面 Hook 已安装，正在复用现有实例。",
          },
        })
      );
      return;
    }

    window.__seatalkPersonalGifAvatarHookInstalled = true;

/* Register the selected sticker for avatar use before updating personal info. */
async function applyRegisteredAvatar(gifId, adapters) {
  const fail = (code, errorCode = null) => {
    const error = new Error(code); error.flowCode = code; error.errorCode = errorCode; throw error;
  };
  const check = () => {
    if (!adapters.active()) fail('RESOURCE_OPERATION_CHANGED');
  };
  if (!/^[A-Za-z0-9]{64}$/.test(gifId) || !['b0701', 'b0705'].includes(gifId.slice(33, 38))) {
    fail('RESOURCE_INVALID');
  }
  const userId = adapters.accountId();
  if (!Number.isSafeInteger(userId) || userId <= 0) fail('ACCOUNT_MISSING');
  const accountCheck = () => { check(); if (adapters.accountId() !== userId) fail('RESOURCE_ACCOUNT_CHANGED'); };
  accountCheck();
  const profile = await adapters.profile(userId);
  accountCheck();
  if (!profile || typeof profile.name !== 'string' || typeof profile.avatar !== 'string') fail('RESOURCE_PROFILE_MISSING');
  adapters.report('RESOURCE_REGISTER_START');
  let registration;
  try { registration = await adapters.register(gifId); }
  catch (_) { fail('RESOURCE_REGISTER_ERROR'); }
  accountCheck();
  const code = registration?.errorCode;
  if (!registration || !Number.isInteger(registration.httpStatus) ||
      registration.httpStatus < 200 || registration.httpStatus >= 300 ||
      (code !== null && code !== undefined && Number(code) !== 0)) fail('RESOURCE_REGISTER_ERROR', code);
  const avatarId = registration.fileName;
  const expectedType = 'b03' + gifId.slice(33, 38).slice(3);
  if (typeof avatarId !== 'string' || !/^[A-Za-z0-9]{64}$/.test(avatarId) ||
      avatarId.slice(33, 38) !== expectedType) fail('RESOURCE_INVALID');
  adapters.report('RESOURCE_REGISTERED');
  let matches = false;
  try { matches = await adapters.sameContent(gifId, avatarId); }
  catch (_) { fail('RESOURCE_CONTENT_ERROR'); }
  accountCheck();
  if (!matches) fail('RESOURCE_CONTENT_ERROR');
  adapters.report('RESOURCE_CONTENT_VERIFIED');
  const latest = await adapters.profile(userId);
  accountCheck();
  if (latest?.name !== profile.name || latest?.avatar !== profile.avatar) fail('RESOURCE_PROFILE_CHANGED');
  adapters.report('API_PENDING');
  await adapters.update(userId, { name: profile.name, avatar: avatarId });
  accountCheck();
  return { avatarId };
}

// Read only main-page dependencies, never evaluate an entry point or a viewer.
// 3.71 split the session and tags, 3.72 shared db-pure, 3.73 bundles both in styles.
const SEATALK_CHUNK = /^https:\/\/static\.cdn\.haiserve\.com\/seatalk\/fe\/static\/js\/chunk-(styles|src|db-pure)-[A-Za-z0-9_-]+\.js$/;
const SEATALK_VIEWER = 'https://static.cdn.haiserve.com/seatalk/fe/static/js/chunk-src-DcOtnrHP.js';
function readSeaTalkDeclarations() {
  const version = document.documentElement?.getAttribute('data-web-semantic-version') || '';
  const minor = Number(/^3\.(\d+)\./.exec(version)?.[1]);
  const modern = minor >= 72;
  const selector = modern ? 'link[rel~="modulepreload"][href]'
    : 'link[rel~="modulepreload"][href],script[type="module"][src]';
  const styles = new Set(), db = new Set(), src = new Set();
  let viewer = false;
  for (const tag of document.head.querySelectorAll(selector)) {
    const url = tag.href || tag.src;
    const family = typeof url === 'string' && SEATALK_CHUNK.exec(url)?.[1];
    if (family === 'styles') styles.add(url);
    if (family === 'db-pure') db.add(url);
    if (url === SEATALK_VIEWER) viewer = true;
    else if (family === 'src' && !modern) src.add(url);
  }
  const bundled = minor >= 73 && db.size === 0;
  return { styles, db, src, viewer, legacy: minor === 71, modern, bundled };
}
function uniqueSeaTalkModule(urls) {
  if (urls.size !== 1) throw Error('METADATA_ACCOUNT_CHANGED');
  return [...urls][0];
}
function getFavoritesAccountModuleUrl(layout = readSeaTalkDeclarations()) {
  if (layout.bundled) return uniqueSeaTalkModule(layout.styles);
  if (layout.legacy) return uniqueSeaTalkModule(layout.src);
  return uniqueSeaTalkModule(layout.db);
}
function getFavoritesSession(namespace) {
  const sessions = new Set();
  for (const value of Object.values(namespace)) {
    if (value && typeof value === 'object' && 'loggedIn' in value && 'userId' in value &&
        value.loggedIn === true && Number.isSafeInteger(value.userId) && value.userId > 0) sessions.add(value);
  }
  if (sessions.size !== 1) throw Error('METADATA_ACCOUNT_CHANGED');
  return [...sessions][0];
}

/* Discover only observed SeaTalk modules; never guess a build hash or an account. */
const AVATAR_RESOURCE_DISCOVERY_CODES = [
  'RESOURCE_FILE_URL_MISSING', 'RESOURCE_FILE_URL_AMBIGUOUS',
  'RESOURCE_PROFILE_SERVICE_MISSING', 'RESOURCE_MODULE_DECLARATIONS_INVALID', 'RESOURCE_ACCOUNT_MODULE_MISSING',
  'RESOURCE_ACCOUNT_MODULE_IMPORT_FAILED', 'ACCOUNT_MISSING', 'ACCOUNT_AMBIGUOUS',
];

function getAvatarModuleCandidates() {
  const layout = readSeaTalkDeclarations();
  const { styles, modern: declaredBuild, viewer: viewerDeclared } = layout;
  const accounts = layout.bundled ? new Set(styles) : new Set([...layout.db, ...layout.src]);
  if ((declaredBuild && styles.size !== 1) || styles.size > 1 ||
      (!accounts.size && (declaredBuild || viewerDeclared))) throw Error('RESOURCE_MODULE_DECLARATIONS_INVALID');
  if (styles.size && !accounts.size && typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
    // On other builds, accept only an actual script dependency from the narrow
    // db-pure family. Fetch, preload and historical chunk-src entries are not
    // evidence that the main app evaluated them.
    for (const entry of performance.getEntriesByType('resource')) {
      if (entry.initiatorType === 'script' && SEATALK_CHUNK.exec(entry.name)?.[1] === 'db-pure') accounts.add(entry.name);
    }
  }
  if (styles.size && !accounts.size) throw Error('RESOURCE_ACCOUNT_MODULE_MISSING');
  if (accounts.size > 1) throw Error('RESOURCE_MODULE_DECLARATIONS_INVALID');
  return { styles: [...styles], accounts: [...accounts], declaredBuild, bundled: layout.bundled };
}

function findAvatarUpdater(module, declaredBuild) {
  return Object.values(module).find(value => {
    if (!value || (typeof value !== 'object' && typeof value !== 'function')) return false;
    // In this build ContactService stores its dispatcher as an own data field.
    // Looking up arbitrary method names first can touch unrelated lazy exports.
    if (declaredBuild && !Object.getOwnPropertyDescriptor(value, 'onUserInfoChanged')?.value) return false;
    return typeof value.updateUserInfo === 'function' && (value.onUserInfoChanged || value.onUserInfosChanged);
  });
}

async function resolveAvatarResourceServices({ chunkUrl, updater, module, urls, loadModule, bundled = false }) {
  const fileUrls = [...new Set(Object.values(module))].filter(value => {
    if (typeof value !== 'function') return false;
    const source = Function.prototype.toString.call(value);
    return source.includes('maxWidth') && source.includes('gfsToken') && source.includes('blob:');
  });
  if (!fileUrls.length) throw Error('RESOURCE_FILE_URL_MISSING');
  if (fileUrls.length !== 1) throw Error('RESOURCE_FILE_URL_AMBIGUOUS');
  if (typeof updater?.forceFetchInfo !== 'function') throw Error('RESOURCE_PROFILE_SERVICE_MISSING');

  if (SEATALK_CHUNK.exec(chunkUrl)?.[1] !== 'styles') throw Error('RESOURCE_MODULE_DECLARATIONS_INVALID');
  const sessions = new Set();
  let accountModule;
  if (bundled) {
    if (urls.length !== 1 || urls[0] !== chunkUrl) throw Error('RESOURCE_MODULE_DECLARATIONS_INVALID');
    accountModule = module;
  } else {
    const candidates = new Set(urls.filter(url => url !== SEATALK_VIEWER &&
      ['src', 'db-pure'].includes(SEATALK_CHUNK.exec(url)?.[1])));
    if (!candidates.size) throw Error('RESOURCE_ACCOUNT_MODULE_MISSING');
    if (candidates.size !== 1) throw Error('RESOURCE_MODULE_DECLARATIONS_INVALID');
    try { accountModule = await loadModule([...candidates][0]); }
    catch (_) { throw Error('RESOURCE_ACCOUNT_MODULE_IMPORT_FAILED'); }
  }
  for (const value of Object.values(accountModule)) {
    if (value && typeof value === 'object' && value.loggedIn === true &&
        Number.isSafeInteger(value.userId) && value.userId > 0 &&
        typeof value.fileServerToken === 'string' && value.fileServerToken.length > 0) {
      sessions.add(value);
    }
  }
  if (!sessions.size) throw Error('ACCOUNT_MISSING');
  if (sessions.size !== 1) throw Error('ACCOUNT_AMBIGUOUS');
  return { session: [...sessions][0], fileUrl: fileUrls[0] };
}

    const runtime = {
      enabled: false,
      esmUpdater: null,
      esmChunkUrl: "",
      esmDiscoveryPromise: null,
      esmDiscoveryFailedFor: "",
      esmAccountModuleUrl: "",
      esmResourceFailure: "",
      directOperation: null,
    };

    function isValidGifId(value) {
      return /^[a-zA-Z0-9]{32,}$/.test(String(value || ""));
    }

    function emit(detail) {
      window.dispatchEvent(
        new CustomEvent(events.statusEvent, {
          detail,
        })
      );
    }

    async function discoverEsmUpdater({ reportFailure = true } = {}) {
      if (runtime.esmUpdater) {
        return true;
      }

      if (runtime.esmDiscoveryPromise) {
        return runtime.esmDiscoveryPromise;
      }

      runtime.esmDiscoveryPromise = (async () => {
        runtime.esmResourceFailure = "";
        let candidates;
        try { candidates = getAvatarModuleCandidates(); }
        catch (error) {
          runtime.esmResourceFailure = error?.message === "RESOURCE_ACCOUNT_MODULE_MISSING"
            ? error.message : "RESOURCE_MODULE_DECLARATIONS_INVALID";
          if (reportFailure) emit({ type: "compatibility-error", code: runtime.esmResourceFailure });
          return false;
        }
        const chunkUrls = candidates.styles;
        if (!chunkUrls.length) {
          emit({
            type: reportFailure ? "compatibility-error" : "waiting",
            code: reportFailure ? "MODULE_MISSING" : "MODULE_WAIT",
            message: reportFailure
              ? "启动自检失败：等待后仍未发现主站 chunk-styles 文件。请刷新页面或重新检查。"
              : "SeaTalk 页面仍在加载，正在等待主站更新模块。",
          });
          return false;
        }

        for (const chunkUrl of chunkUrls) {
          let moduleNamespace = null;
          try {
            moduleNamespace = await import(chunkUrl);
          } catch (error) {
            runtime.esmDiscoveryFailedFor = chunkUrl;
            if (reportFailure) {
              emit({
                type: "stage",
                level: "error",
                code: "MODULE_IMPORT_FAILED",
                message: `自检无法导入 ${chunkUrl.split("/").pop() || "chunk-styles"}：${String(error?.message || error).slice(0, 180)}`,
              });
            }
            continue;
          }

          const updater = findAvatarUpdater(moduleNamespace, candidates.declaredBuild);

          if (!updater) {
            runtime.esmDiscoveryFailedFor = chunkUrl;
            continue;
          }

          try {
            await resolveAvatarResourceServices({ chunkUrl, updater, module: moduleNamespace,
              urls: candidates.accounts, bundled: candidates.bundled, loadModule: url => import(url) });
          } catch (error) {
            runtime.esmDiscoveryFailedFor = chunkUrl;
            const code = AVATAR_RESOURCE_DISCOVERY_CODES.includes(error?.message)
              ? error.message : "RESOURCE_SERVICE_MISSING";
            runtime.esmResourceFailure = code;
            // Background checks may run before the account module has loaded.
            // Leave the UI alone until discovery succeeds or a requested update times out.
            if (reportFailure) {
              emit({ type: "compatibility-error", code, chunkName: chunkUrl.split("/").pop() || "",
                message: "启动自检失败：头像资源服务未就绪（" + code + "），未提交头像更新。" });
            }
            return false;
          }
          runtime.esmAccountModuleUrl = candidates.accounts[0];
          runtime.esmUpdater = updater;
          runtime.esmChunkUrl = chunkUrl;
          runtime.esmDiscoveryFailedFor = "";
          emit({
            type: "ready",
            mode: "esm-direct",
            count: 1,
            chunkName: chunkUrl.split("/").pop() || chunkUrl,
          });
          return true;
        }

        const failedChunkName = chunkUrls[0]?.split("/").pop() || "chunk-styles";
        emit({
          type: reportFailure ? "compatibility-error" : "waiting",
          chunkName: failedChunkName,
          code: reportFailure ? "SERVICE_MISSING" : "MODULE_WAIT",
          message: reportFailure
            ? `启动自检失败：${failedChunkName} 中没有识别到用户资料 updateUserInfo 服务。SeaTalk 前端结构可能已变化。`
            : `已发现 ${failedChunkName}，正在等待用户资料服务完成加载。`,
        });
        return false;
      })();

      try {
        return await runtime.esmDiscoveryPromise;
      } finally {
        runtime.esmDiscoveryPromise = null;
      }
    }

    async function waitForEsmUpdater(timeoutMs = 5000) {
      const deadline = Date.now() + timeoutMs;
      emit({
        type: "waiting",
        message: "正在等待 SeaTalk 用户资料更新模块加载，期间无需重复点击。",
      });

      while (Date.now() < deadline) {
        if (runtime.esmUpdater || (await discoverEsmUpdater({ reportFailure: false }))) {
          return true;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 500));
      }

      return discoverEsmUpdater({ reportFailure: false });
    }


    let groupRevision = 0, groupKey = "", groupOperation = null;
    function readGroupEditor() {
      const overlays = document.querySelectorAll(".chat-setting-name-wrapper .avatar-overlay");
      if (overlays.length !== 1) return null;
      const element = overlays[0];
      // The edit overlay is collapsed until hover; the containing editor is
      // the visibility boundary, while overlay presence indicates editability.
      const wrapper = element.closest(".chat-setting-name-wrapper");
      if (!wrapper || !wrapper.getClientRects().length) return null;
      let fiber = element[Object.keys(element).find(key => key.startsWith("__reactFiber$") || key.startsWith("__reactInternalInstance$"))];
      for (; fiber; fiber = fiber.return) {
        const props = fiber.memoizedProps;
        if (props?.info?.type === "group" && Number.isSafeInteger(props.info.id) && props.info.id > 0 &&
            typeof props.info.name === "string" && typeof props.actions?.actionChangeGroupInfo === "function") {
          return { id: props.info.id, name: props.info.name, icons: props.info.icons || [], avatarElement: wrapper.querySelector(".common-avatar"), action: props.actions.actionChangeGroupInfo };
        }
      }
      return null;
    }
    function groupAvatarMatches(editor, gifId) {
      if (editor.icons.length === 1 && editor.icons[0] === gifId) return true;
      // Only inspect the avatar containing this group's edit overlay, never chat GIFs.
      const avatar = editor.avatarElement;
      if (!avatar) return false;
      const urls = [];
      for (const node of [avatar, ...avatar.querySelectorAll("*")]) {
        if (node.tagName === "IMG") urls.push(node.currentSrc || node.src);
        const background = getComputedStyle(node).backgroundImage;
        for (const match of background.matchAll(/url\(["']?([^"')]+)["']?\)/g)) urls.push(match[1]);
      }
      return urls.some(value => {
        try { return new URL(value, location.href).pathname.split("/").some(part => part === gifId || (part.startsWith(gifId + "_") && /^\d+$/.test(part.slice(gifId.length + 1)))); }
        catch (_) { return false; }
      });
    }
    function refreshGroupContext() {
      const editor = readGroupEditor();
      const key = editor ? JSON.stringify([editor.id, editor.name]) : "";
      if (key !== groupKey) {
        groupKey = key; groupRevision++;
        emit({ type: "group-context", context: editor ? { id: editor.id, name: editor.name, revision: groupRevision } : null });
      }
      return editor;
    }
    function applyGroupAvatar(detail) {
      const editor = refreshGroupContext();
      const reject = () => emit({ type: "group-result", requestId: detail.requestId, code: "GROUP_TARGET_CHANGED" });
      if (groupOperation || runtime.directOperation || runtime.avatarCheck || !editor || editor.id !== detail.id || editor.name !== detail.name ||
          groupRevision !== detail.revision || !Number.isSafeInteger(detail.requestId) || detail.requestId <= 0 || !isValidGifId(detail.gifId)) { reject(); return; }
      groupOperation = Object.freeze({ id: editor.id, gifId: detail.gifId, requestId: detail.requestId });
      const operation = groupOperation;
      try { editor.action({ gid: operation.id, info: { i: [operation.gifId] } }); }
      catch (_) { emit({ type: "group-result", requestId: detail.requestId, code: "GROUP_PENDING" }); return; } // A throw does not prove no request was sent.
      const started = Date.now();
      let pendingReported = false;
      const timer = window.setInterval(() => {
        const current = readGroupEditor();
        if (current?.id === operation.id && groupAvatarMatches(current, operation.gifId)) {
          window.clearInterval(timer); groupOperation = null;
          emit({ type: "group-result", requestId: operation.requestId, code: "GROUP_OBSERVED" });
        } else if (!pendingReported && Date.now() - started > 20000) {
          pendingReported = true;
          emit({ type: "group-result", requestId: operation.requestId, code: "GROUP_PENDING" });
        }
      }, 300);
    }
    let groupWatchTimer = null, groupObserver = null;
    function setGroupWatch(watching) {
      if (watching === (groupWatchTimer !== null)) return;
      if (watching) {
        groupWatchTimer = window.setInterval(refreshGroupContext, 400);
        if (typeof MutationObserver !== "undefined") {
          groupObserver = new MutationObserver(refreshGroupContext);
          groupObserver.observe(document.body, { childList: true, subtree: true });
        }
        refreshGroupContext();
      } else {
        window.clearInterval(groupWatchTimer);
        groupWatchTimer = null;
        groupObserver?.disconnect();
        groupObserver = null;
        if (groupKey) {
          groupKey = ""; groupRevision++;
          emit({ type: "group-context", context: null });
        }
      }
    }

    function startDirectAvatar(detail) {
      if (groupOperation) return;
      const operation = Object.freeze({ id: detail.attemptId, gifId: detail.gifId });
      if (runtime.directOperation || runtime.avatarCheck) {
        emit({ type: "request-busy", code: "REQUEST_BUSY", level: "info",
          attemptId: operation.id, gifId: operation.gifId });
        return;
      }
      if (!Number.isSafeInteger(operation.id) || operation.id <= 0 || !isValidGifId(operation.gifId)) {
        emit({ type: "error", attemptId: operation.id, gifId: operation.gifId,
          message: "直接更新已取消：操作编号或 GIF ID 无效。" });
        return;
      }
      // Reserve synchronously, before awaiting discovery or API work. Direct
      // submissions do not use the legacy mutable upload-rewrite configuration.
      runtime.directOperation = operation;
      runtime.enabled = false;
      void applyDirectAvatar(operation);
    }


    async function discoverAvatarResourceServices() {
      const candidates = getAvatarModuleCandidates();
      if (!candidates.styles.includes(runtime.esmChunkUrl) || runtime.esmAccountModuleUrl !== candidates.accounts[0]) {
        throw Error("RESOURCE_MODULE_DECLARATIONS_INVALID");
      }
      const module = await import(runtime.esmChunkUrl);
      return resolveAvatarResourceServices({
        chunkUrl: runtime.esmChunkUrl, updater: runtime.esmUpdater, module,
        urls: candidates.accounts, bundled: candidates.bundled,
        loadModule: url => import(url),
      });
    }

    async function applyDirectAvatar(operation) {
      const report = (detail) => {
        if (runtime.directOperation === operation) {
          emit({ ...detail, attemptId: operation.id, gifId: operation.gifId });
        }
      };
      let result;
      try {
        const ready = await waitForEsmUpdater();
        if (runtime.directOperation !== operation) return;
        if (!ready || !runtime.esmUpdater) {
          const resourceFailure = runtime.esmResourceFailure;
          result = { type: "error", code: resourceFailure || "SERVICE_MISSING", fallbackAvailable: false,
            message: resourceFailure ? "头像资源准备未完成，未提交个人头像更新；请检查诊断流程码。"
              : "直接更新失败：没有找到 SeaTalk 用户资料更新服务。请刷新页面或重新检查。" };
          return;
        }
        const services = await discoverAvatarResourceServices();
        const profile = async id => {
          const info = await runtime.esmUpdater.forceFetchInfo(id);
          const own = info?.find(item => item.userid === id)?.userInfo;
          return own ? { name: own.name, avatar: own.avatar } : null;
        };
        const registered = await applyRegisteredAvatar(operation.gifId, {
          active: () => runtime.directOperation === operation,
          accountId: () => services.session.loggedIn === true ? services.session.userId : 0,
          profile,
          report: code => report({ type: "stage", code }),
          register: gifId => registerAvatarResource(services, gifId),
          sameContent: async (originalId, avatarId) => {
            const read = async id => {
              const response = await fetch(resourceUrl(services.fileUrl, id).href, { signal: AbortSignal.timeout(8000), redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" });
              if (!response.ok) throw Error("RESOURCE_CONTENT_ERROR");
              const declared = Number(response.headers.get("Content-Length"));
              if (declared > 20 * 1024 * 1024) throw Error("RESOURCE_CONTENT_ERROR");
              const reader = response.body.getReader();
              const chunks = []; let size = 0;
              try {
                for (;;) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  size += value.byteLength;
                  if (size > 20 * 1024 * 1024) throw Error("RESOURCE_CONTENT_ERROR");
                  chunks.push(value);
                }
              } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
              if (!size) throw Error("RESOURCE_CONTENT_ERROR");
              const bytes = new Uint8Array(size); let offset = 0;
              for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
              return bytes;
            };
            const a = await read(originalId), b = await read(avatarId);
            return a.length === b.length && a.every((value, index) => value === b[index]);
          },
          update: (id, payload) => Reflect.apply(runtime.esmUpdater.updateUserInfo, runtime.esmUpdater, [id, payload]),
        });
        result = { type: "direct-submitted", avatarResourceId: registered.avatarId,
          chunkName: runtime.esmChunkUrl.split("/").pop() || "" };
      } catch (error) {
        const codes = new Set([...AVATAR_RESOURCE_DISCOVERY_CODES, "RESOURCE_REGISTER_ERROR", "RESOURCE_INVALID",
          "RESOURCE_CONTENT_ERROR", "RESOURCE_PROFILE_MISSING", "RESOURCE_PROFILE_CHANGED",
          "RESOURCE_ACCOUNT_CHANGED", "RESOURCE_OPERATION_CHANGED", "RESOURCE_SERVICE_MISSING"]);
        const code = codes.has(error?.flowCode || error?.message) ? (error.flowCode || error.message) : "API_ERROR";
        result = { type: "error", fallbackAvailable: false, code,
          errorCode: /^-?\d{1,6}$/.test(String(error?.errorCode ?? "")) ? String(error.errorCode) : null,
          message: code === "API_ERROR" ? "SeaTalk 头像更新失败；请检查脱敏错误码，未自动重试。"
            : "头像资源准备未完成，未提交个人头像更新；请检查诊断流程码。" };
      } finally {
        if (runtime.directOperation === operation) {
          // Release BEFORE terminal delivery so an immediate retry is accepted.
          runtime.directOperation = null;
          runtime.enabled = false;
          if (result) emit({ ...result, attemptId: operation.id, gifId: operation.gifId });
        }
      }
    }

    function mainViewVisible() {
      const view = document.querySelector("#root .home-main-window");
      const bounds = view?.getBoundingClientRect();
      return Boolean(bounds?.width > 0 && bounds.height > 0 && (typeof view.checkVisibility !== "function" ||
        view.checkVisibility({ visibilityProperty: true, opacityProperty: true })));
    }

    // Observe from immediately before the read until six seconds after it settles.
    // Two consecutive missing samples allow a brief native remount.
    function observeAvatarRead(read, phase) {
      return new Promise((resolve, reject) => {
        const started = Date.now();
        let result, closed = false, finished = false, completedAt = 0, missingSamples = 0;
        const timer = window.setInterval(() => {
          missingSamples = mainViewVisible() ? 0 : missingSamples + 1;
          if (missingSamples >= 2) end("VIEW_LOST");
          else if (!finished && Date.now() - started >= 12000) end("TIMEOUT");
          else if (finished && !missingSamples && Date.now() - completedAt >= 6000) end();
        }, 250);
        function end(failure) {
          if (closed) return;
          closed = true;
          window.clearInterval(timer);
          if (failure) reject(new Error(phase + "_" + failure));
          else resolve(result);
        }
        Promise.resolve().then(read).then(value => {
          if (closed) return;
          result = value;
          finished = true;
          completedAt = Date.now();
        }, () => end(mainViewVisible() ? "FAILED" : "VIEW_LOST"));
      });
    }

    async function checkPersonalAvatar(checkId) {
      if (!Number.isSafeInteger(checkId) || checkId <= 0) return;
      const report = code => emit({ type: "avatar-check", checkId, code });
      if (runtime.avatarCheck || runtime.directOperation || groupOperation) { report("CHECK_BUSY"); return; }
      if (!mainViewVisible()) { report("CHECK_NO_VIEW"); return; }
      const check = {};
      runtime.avatarCheck = check;
      let phase = "CHECK_MODULES", result;
      try {
        report(phase);
        const { session, userId } = await observeAvatarRead(async () => {
          if (!await waitForEsmUpdater() || runtime.avatarCheck !== check) throw new Error();
          const { session } = await discoverAvatarResourceServices();
          if (!session.loggedIn || !Number.isSafeInteger(session.userId) || session.userId <= 0) throw new Error();
          return { session, userId: session.userId };
        }, phase);
        phase = "CHECK_PROFILE";
        report(phase);
        const sameAccount = () => session.loggedIn === true && session.userId === userId;
        await observeAvatarRead(async () => {
          if (!sameAccount()) throw new Error();
          const profiles = await runtime.esmUpdater.forceFetchInfo(userId);
          const own = profiles?.find(row => row.userid === userId)?.userInfo;
          if (!sameAccount() || typeof own?.name !== "string" || typeof own.avatar !== "string") throw new Error();
        }, phase);
        result = sameAccount() ? "CHECK_OK" : "CHECK_PROFILE_FAILED";
      } catch (error) {
        const allowed = ["FAILED", "TIMEOUT", "VIEW_LOST"].map(suffix => phase + "_" + suffix);
        result = allowed.includes(error?.message) ? error.message : phase + "_FAILED";
      } finally {
        runtime.avatarCheck = null;
        report(result);
      }
    }

    window.addEventListener(events.configEvent, ({ detail }) => {
      switch (detail?.command) {
        case "check-avatar": void checkPersonalAvatar(detail.checkId); break;
        case "watch-group": setGroupWatch(true); break;
        case "unwatch-group": setGroupWatch(false); break;
        case "apply-group": applyGroupAvatar(detail); break;
        case "apply-direct": startDirectAvatar(detail); break;
      }
    });

    window.__seatalkPersonalGifAvatarHookReady = true;
    emit({ type: "hook-started" });
  }


  // Shared by two private page functions. No service object is exposed on window.
  function resourceUrl(fileUrl, id) {
    const url = new URL(fileUrl(id));
    if (url.origin !== "https://f.haiserve.com" || url.username || url.password || url.hash ||
        url.pathname !== "/download/" + id) throw Error("RESOURCE_SERVICE_MISSING");
    return url;
  }
  async function registerAvatarResource(services, gifId, signal) {
    const origin = resourceUrl(services.fileUrl, gifId).origin;
    const url = new URL("/refresh/", origin);
    url.searchParams.set("trace_id", Array.from(crypto.getRandomValues(new Uint32Array(2)),
      value => value.toString(16).padStart(8, "0")).join(""));
    const response = await fetch(url.href, {
      method: "POST", mode: "cors", cache: "no-cache", credentials: "omit",
      headers: { "Content-Type": "application/x-www-form-urlencoded", fid: gifId },
      body: new URLSearchParams({ userid: String(services.session.userId),
        token: services.session.fileServerToken, app: "11", from: "3" }).toString(),
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    });
    let data;
    try {
      data = await response.json();
      if (!data || Array.isArray(data) || typeof data !== 'object') throw Error('INVALID_REPLY');
    } catch (error) {
      if (error?.name === 'AbortError' || error?.name === 'TimeoutError') throw error;
      // Keep the status of non-JSON error pages without retaining the body.
      throw Object.assign(Error('INVALID_REPLY'), { httpStatus: response.status });
    }
    return { httpStatus: response.status, errorCode: data.ErrorCode ?? null, fileName: data.FileName };
  }

  // Collections are run in the page realm, where SeaTalk owns its React state.
  function openCollectionsWorkspace(entry = 'manage', studioProfile = '', studioIntent = null) {
    const hint = document.getElementById('spga-collections-hint');
    try {
      if (typeof unsafeWindow === "undefined" || typeof unsafeWindow.Function !== "function") throw new Error('page-context');
      const presets = LOCAL_GIF_PRESETS.map(({ label, gifId }) => ({ label, gifId }));
      const result = unsafeWindow.Function("presets", "locale", "entry", "studioProfile", "intent", "environment",
        `"use strict"; ${resourceUrl.toString()}\n${registerAvatarResource.toString()}
        ${createStudioDiagnostics.toString()}\n${downloadDiagnosticReport.toString()}
        return (${launchFavoritesGallery.toString()})(JSON.parse(presets), locale, entry, studioProfile, JSON.parse(intent), JSON.parse(environment));`
      )(JSON.stringify(presets), state.locale, entry, studioProfile, JSON.stringify(studioIntent),JSON.stringify(getDiagnosticEnvironment()));
      if (result?.conflict) { offerInstallHelp(true); return; }
      if (studioIntent && !document.getElementById('spga-avatar-workshop')) return;
      document.getElementById(PANEL_ID)?.classList.remove('spga-open');
      if (hint) hint.textContent = '';
    } catch (_) {
      if (hint) hint.textContent = groupText(
        '请先打开聊天输入框旁的表情按钮，切换到爱心收藏页签，再点击「我的表情」。若仍无法打开，请刷新后重试。',
        'Open the sticker picker beside the message composer, select Favorites (heart), then click My stickers. Reload if it still cannot open.'
      );
    }
  }

/* Integrated favorites window. Signed URLs and all workspace state stay in page memory. */
function launchFavoritesGallery(presets = [], initialLocale = 'zh', entry = 'manage', studioProfile = '', studioIntent = null, diagnosticEnvironment = {}) {
// Only fixed artwork from this table is inserted into either panel.
const stickerIconPaths = {
  down: '<path d="m6 9 6 6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
  avatar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M5.5 18a7 6 0 0 1 13 0"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 3 3 4-5 5 6"/>',
  effects: '<path d="M10 4c.7 6 2 7.5 8 8-6 .8-7.2 2.4-8 8-.9-5.7-2.1-7.2-8-8 5.8-.5 7.1-2.1 8-8Z"/><path d="M19 2v6m-3-3h6m-2 12v4m-2-2h4"/>',
  shuffle: '<path d="M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c1.7 0 3-1 4.5-3M14 9c1.7-2 3-3 5-3h2m-3-3 3 3-3 3"/>',
  groups: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18m6-18v18M3 9h18M3 15h18"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  'sort-desc': '<path d="M7 4v16m-4-4 4 4 4-4M13 6h8m-8 5h6m-6 5h4"/>',
  'sort-asc': '<path d="M7 20V4M3 8l4-4 4 4m2 10h8m-8-5h6m-6-5h4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  collect: '<path d="M14 4H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2v3l4-3h5a2 2 0 0 0 2-2v-4m0-10v7m-3.5-3.5h7"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  minimize: '<path d="M5 12h14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.2 1.8c-.9.7-1.7 1.2-1.7 2.7m0 3h.01"/>',
  settings: '<path d="m9.2 4 .5-2h4.6l.5 2 1.6.9 2-.6 2.3 4-1.5 1.5v2.4l1.5 1.5-2.3 4-2-.6-1.6.9-.5 2H9.7l-.5-2-1.6-.9-2 .6-2.3-4 1.5-1.5V9.8L3.3 8.3l2.3-4 2 .6z"/><circle cx="12" cy="11" r="3"/>',
  sliders: '<path d="M3 7h4m5 0h9M3 17h10m5 0h3"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  first: '<path d="M5 5v14m12-14-7 7 7 7"/>',
  prev: '<path d="m15 5-7 7 7 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  last: '<path d="M19 5v14M7 5l7 7-7 7"/>',
  enter: '<path d="M20 5v9H4m5-5-5 5 5 5"/>',
  clear: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
  organize: '<path d="M3 7V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M8 12h8m-8 4h5"/>',
  edit: '<path d="M13 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6m-1-10 3 3L11 16l-4 1 1-4z"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M7.5 10.5h6m-3-3v6"/>',
  selected: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  send: '<path d="m21 3-6 18-4-8-8-4 18-6Zm0 0L11 13"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/>',
  openFile: '<path d="M3 18V5h6l2 2h9v3M3 19l3-8h16l-3 8Z"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4M6 10H4v10h16V10h-2"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
};
function stickerIcon(name) {
  return '<svg class="st-icon" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + stickerIconPaths[name] + '</svg>';
}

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

  const helperStyle = "/* Reused inside both shadow roots and the namespaced avatar panel. */\n:host {\n  --st-brand-size:15px; --st-ink:#18324c; --st-muted:#52677d; --st-blue:#0965bd; --st-mint:#116d60;\n  --st-tint:#ecf5ff; --st-line:#dce6ee; --st-surface:#f4f8fc;\n  --st-shadow:0 12px 40px #17324d24, 0 2px 6px #17324d0d;\n  --st-danger:#c62828; --st-danger-hover:#a72230; --st-radius:14px; --st-control:9px;\n  --st-backdrop:rgb(12 30 51 / .32);\n  color-scheme:light;box-sizing:border-box;\n  font:14px/1.45 -apple-system,BlinkMacSystemFont,\"Segoe UI\",sans-serif;\n  color:var(--st-ink);\n  container-type:inline-size;\n}\n:host .st-topbar {\n  display:flex;align-items:center;flex:none;gap:8px;min-height:50px;\n  padding:8px 12px;background:var(--st-surface);border:0;color:var(--st-ink);\n}\n:host .st-topbar .st-brand {\n  font:650 var(--st-brand-size)/1.35 -apple-system,BlinkMacSystemFont,\"Segoe UI\",sans-serif;\n  color:var(--st-ink);margin:0;overflow:hidden;text-overflow:ellipsis;min-width:0;white-space:nowrap;\n}\n:host .st-seal {display:block;width:28px;height:28px;object-fit:contain;flex:none;pointer-events:none}\n:host .st-controls {display:flex;gap:5px;align-items:center;margin-left:auto;flex:none}\n:host .st-controls button {\n  display:inline-flex;align-items:center;justify-content:center;min-width:32px;\n  width:32px;height:32px;min-height:32px;margin:0;padding:0;border:1px solid transparent;\n  border-radius:var(--st-control);background:transparent;color:var(--st-muted);box-shadow:none;\n}\n:host .st-controls button:hover {background:#e3edf8;color:var(--st-blue)}\n:host .st-controls .st-close {font:400 14px/1.4 system-ui;background:var(--st-danger);border-color:var(--st-danger);color:white}\n:host .st-controls .st-close:hover {background:var(--st-danger-hover);border-color:var(--st-danger-hover);color:white}\n:host .st-icon {display:block;flex:none;pointer-events:none}\n:host .st-tabs {\n  flex:none;display:grid;grid-template-columns:.85fr 1.1fr 1.1fr;\n  background:white;padding:0 10px;margin:0;gap:4px;border-radius:0;\n  box-shadow:inset 0 -1px var(--st-line);\n}\n:host .st-tabs button {\n  display:flex;position:relative;justify-content:center;align-items:center;gap:5px;\n  min-width:0;min-height:40px;margin:0;padding:4px 0;\n  color:var(--st-muted);background:transparent;font:600 13px/1.25 -apple-system,BlinkMacSystemFont,\"Segoe UI\",sans-serif;\n  border:0;border-radius:0;box-shadow:none;white-space:nowrap;cursor:pointer;\n}\n:host .st-tabs button:hover {color:var(--st-blue);background:var(--st-tint)}\n:host .st-tabs button[aria-current=page] {color:var(--st-blue);cursor:default;background:transparent}\n:host .st-tabs button[aria-current=page]::after {\n  content:\"\";position:absolute;inset:auto 6px 0;height:3px;border-radius:3px 3px 0 0;background:currentColor;\n}\n:host .st-tabs button .st-icon {width:16px;height:16px}\n:host :is(button,input,summary,select):focus-visible {outline:2px solid var(--st-blue);outline-offset:-2px}\n@container (max-width:360px) {\n  :host .st-topbar {gap:5px;padding-inline:8px}\n  :host .st-topbar .st-brand {--st-brand-size:14px}\n  :host .st-controls {gap:2px}\n  :host .st-tabs {padding-inline:4px;gap:2px}\n  :host .st-tabs button {font-size:12px;gap:3px}\n}\n@container (max-width:315px) {\n  :host .st-tabs button .st-icon {display:none}\n  :host .st-topbar .st-brand {--st-brand-size:13px}\n}\n:host .st-topbar .st-version {\n  display:inline-flex;flex:none;align-items:center;justify-content:center;\n  min-height:24px;padding:2px 6px;color:var(--st-muted);background:#fff;\n  font:500 11px/1.25 system-ui;border-radius:10px;border:1px solid var(--st-line);\n  cursor:pointer;white-space:nowrap;position:relative\n}\n:host .st-topbar .st-version:hover {color:var(--st-blue);border-color:#a9c9ee}\n:host .st-topbar .st-settings {position:relative;color:var(--st-muted);border:none;background:transparent}\n:host .st-topbar[data-update] .st-version::after {\n  content:'';width:8px;height:8px;border-radius:50%;background:#d12d39;\n  border:1px solid white;position:absolute;inset:-3px -3px auto auto\n}\n@container(max-width:430px) {\n  :host .st-topbar .st-version {display:none}\n  :host .st-topbar[data-update] .st-settings::after {content:'';width:8px;height:8px;border-radius:50%;background:#d12d39;position:absolute;top:1px;right:1px}\n}\n/* The same search field, group rail and tile treatment at either density. */\n:host .search-field input[type=search] {\n  width:100%;min-width:0;height:36px;background:var(--st-surface);border:1px solid var(--st-line);\n  border-radius:10px;color:var(--st-ink);padding:6px 10px 6px 36px;font-size:14px;box-sizing:border-box\n}\n:host .search-field input::placeholder {color:var(--st-muted)}\n:host .search-field>.st-icon {left:10px;top:50%;transform:translateY(-50%);color:var(--st-muted)}\n:host :is(#sort,#toolsToggle) {height:36px;min-width:36px;background:#fff;border:1px solid var(--st-line);border-radius:10px}\n:host :is(#sort,#toolsToggle):hover,:host #toolsToggle[aria-expanded=true] {color:var(--st-blue);background:var(--st-tint)}\n:host #groupTabs {display:flex;align-items:flex-start;gap:4px;--st-group-pad:3px}\n:host #groupTabs[hidden] {display:none}\n:host #groupStrip {display:flex;min-width:0;gap:5px;overflow-x:auto;overscroll-behavior-x:contain;padding:var(--st-group-pad);scrollbar-width:thin;scrollbar-color:#9faebd transparent}\n:host #groupTabs button {\n  flex:none;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;\n  border:1px solid var(--st-line);border-radius:16px;background:#fff;color:var(--st-muted);\n  font:500 12px/1.3 -apple-system,BlinkMacSystemFont,\"Segoe UI\",sans-serif;min-height:29px;padding:4px 10px;\n}\n:host #groupTabs button:hover,:host #groupStrip [aria-pressed=true]{background:var(--st-tint);color:#0757a6;border-color:#a9c9ee}\n:host #groupTabs #allGroups{margin-top:var(--st-group-pad);display:inline-flex;align-items:center;gap:5px;background:#edf7f5;border-color:#acd6cf;color:#176258;font-weight:600}\n:host #allGroups .st-icon{width:15px;height:15px}\n:host #groupTabs #allGroups[aria-pressed=true]{background:var(--st-mint);border-color:var(--st-mint);color:#fff}\n:host :is(.sticker,.card) {border:1px solid var(--st-line);border-radius:11px;background:white;box-shadow:none;color:var(--st-ink)}\n:host .card .preview {background:transparent}\n:host :is(.sticker,.card):hover {border-color:#9fc8ee;background:var(--st-tint)}\n:host .card.chosen,:host .card[aria-pressed=true] {background:var(--st-tint);border-color:var(--st-blue);box-shadow:inset 0 0 0 1px var(--st-blue)}\n:host .card.chosen::after {content:\"\u2713\";position:absolute;top:5px;right:5px;width:18px;height:18px;text-align:center;border-radius:50%;background:var(--st-blue);color:white;font:bold 12px/18px system-ui;pointer-events:none}\n:host .card {position:relative}\n:host .primary {background:var(--st-blue);color:white;border-color:var(--st-blue)}\n";
/* Only authored UI copy is translated; sticker names and share-code data are never translated. */
function createFavoritesLocalizer(initialLocale = 'zh') {
  let locale = initialLocale === 'en' ? 'en' : 'zh';
  const labels = {
    "编辑":"Edit", "分享":"Share", "更多操作":"More actions", "查看完整口令":"Show full code",
    "通用":"General", "数据备份":"Backups", "关于与诊断":"About & diagnostics", "关闭":"Close",
    "分栏暂不可用，已使用浮窗。":"Split view is unavailable here.",
    "每天最多检查一次版本。更新后请保存草稿并刷新 SeaTalk。":"Checks run at most once a day. Save drafts and reload SeaTalk after updating.",
    "前往 Greasy Fork":"Open Greasy Fork", "忽略此版本":"Skip this version",
    "有多个副本？先备份备注和分组，再在油猴中仅启用最新版。":"Multiple copies? Back up notes and groups. Keep only the newest copy enabled in Tampermonkey.",
    "头像诊断":"Avatar diagnostics",
    "从聊天收藏": "Collect from chat",
    "打开「表情快选 → 从聊天收藏」，拖过消息选表情。点工具栏的「预览」核对，可选分组或加关键字，再确认收藏。按 Esc 退出。": "Choose Quick stickers → Collect from chat and drag across messages. Choose Preview in the chat toolbar, optionally pick a group or add keywords, then confirm. Press Esc to exit.",
    "工具": "Tools",
    "生效的筛选条件": "Active filters",
    "收藏分组": "Sticker groups",
    "收藏表情": "Favorite stickers",
    "全部": "All",
    "未分组": "Ungrouped",
    "批量整理": "Organize",
    "整理所选表情": "Organize selected stickers",
    "关闭整理": "Close organizer",
    "移到分组": "Move to group",
    "新分组名称": "New group name",
    "统一显示名称": "Display name for selected stickers",
    "例如「奶龙」，留空保留原名称": "Leave blank to keep names",
    "追加搜索关键字": "Add search keywords",
    "留空保留原备注": "Leave blank to keep existing notes",
    "保存整理": "Save changes",
    "分组与批量整理": "Groups and bulk editing",
    "管理页搜索当前分组。聊天工具栏的「表情快选」默认搜索全部收藏，切换分组后只搜索该组。两处都可以点最左侧的「全部」跨组搜索。": "The manager searches the current group. Quick stickers starts in All. Choose a group to search within it. In either panel, choose All on the left to search across groups.",
    "多选后点「批量整理」，可改名、选分组或追加搜索关键字。重复的关键字会合并。留空可保留原值，覆盖已有名称前会显示数量。": "Use Organize to rename stickers, change their group or add search keywords. Duplicate keywords are merged. Leave fields blank to keep their values. The preview shows how many existing names will be replaced.",
    "单击选一张，Ctrl 或 ⌘ 加单击可增减选择，Shift 加单击可连续选择。从网格空白处拖动可框选，按住 Shift 拖动可追加。选中一张后可放大预览或编辑名称、搜索关键字和分组。在「工具」内可全选本页或筛选。": "Click to select one sticker. Ctrl-click or ⌘-click to add or remove one, or Shift-click for a range. Drag from a gap to select an area. Hold Shift while dragging to add to your selection. Select one sticker to preview it or edit its name, keywords and group. Open Tools to select a page or change filters.",
    "每个口令最多分享 100 张表情。勾选「附带名称和搜索关键字」即可一起分享。": "Each code can contain up to 100 stickers. Select Include names and search keywords to share those details.",
    "含名称、关键字、分组、图片形式和复核状态。导入仅在本机生效。": "Back up names, keywords, groups, formats and review status. Preview imports before updating local settings.",
    "已有备注和分组优先保留，可逐条选择使用备份内容。需复核项默认不勾选。": "Keep existing notes and groups by default, or choose the backup for individual entries. Items needing review start unchecked.",
    "确认导入所选设置": "Import selected settings",
    "Yixin.Zhong × Codex 制作": "Made by Yixin.Zhong × Codex",
    "查看 GitHub 项目": "View GitHub project",
    "设为头像": "Set as avatar",
    "设为我的头像": "Set as my avatar",
    "四季场景": "Seasonal scenes",
    "动态效果": "Motion",
    "自动": "Auto",
    "春": "Spring",
    "夏": "Summer",
    "秋": "Autumn",
    "冬": "Winter",
    "彩灯": "Lights",
    "关": "Off",
    "窗口布局": "Window layout",
    "个人数据": "Personal data",
    "备份与恢复": "Backup and restore",
    "分栏让 SeaTalk 与助手并排显示；浮窗可自由拖动。重置布局恢复默认分栏、位置和大小，不会刷新收藏。": "Split view places SeaTalk and the helper side by side. Floating windows can be dragged freely. Reset layout restores the default split view, position and size without reloading favorites.",
    "重置布局": "Reset layout",
    "恢复默认分栏、窗口位置和大小": "Restore default split view, window position and size",
    "同步收藏": "Sync favorites",
    "收藏自动同步；无需刷新网页。": "Favorites sync automatically; no page reload needed.",
    "收藏同步": "Favorites sync",
    "助手打开时，每 1.5 秒读取 SeaTalk 当前账号的收藏状态，自动同步新增和移除；也可点击「同步收藏」。原生表情面板关闭后仍可同步。这只更新右侧列表，保留备注、筛选和仍在收藏中的勾选，不会刷新网页或重新请求服务器。发送、添加、删除、识别或弹窗打开期间暂停同步，结束后恢复。操作结果不确定时，仍需刷新网页核对服务器保存结果。": "While open, the helper reads the current account’s SeaTalk favorites state every 1.5 seconds to sync additions and removals, even if the native picker is closed. You can also choose Sync favorites. This updates the helper list without reloading or requesting server data, preserving notes, filters and selections still in favorites. Sync pauses during sending, adding, removal, inspection or an open dialog, then resumes. Uncertain operations still require a page reload to verify server persistence.",
    "整理、搜索和分享你的 SeaTalk 收藏表情。": "Organize, search and share your favorite SeaTalk stickers.",
    "语言": "Language",
    "图片形式": "Image format",
    "全部形式": "All formats",
    "未知": "Unknown",
    "备注状态": "Notes",
    "全部备注": "All notes",
    "已备注": "With notes",
    "未备注": "Without notes",
    "需复核": "Needs review",
    "检测状态": "Inspection",
    "全部检测状态": "All results",
    "已识别": "Inspected",
    "识别失败": "Failed",
    "自动识别": "Automatic detection",
    "动图（手动）": "Animated (manual)",
    "静态图（手动）": "Still image (manual)",
    "未知（手动）": "Unknown (manual)",
    "手动标注优先于检测结果；选择「自动识别」可撤销手动标注。未检测或识别失败也能编辑备注。保存备注后将解除「需复核」。": "Manual labels override detection. Select Automatic detection to remove the override. You can edit notes even without a successful inspection. Saving notes clears Needs review.",
    "「图片形式」按生效的动图、静态图或未知筛选；「备注状态」筛选已备注、未备注或需复核；「检测状态」单独查看未检测、已识别或识别失败。可先识别动图，也可在「编辑表情」中手动指定图片形式；手动标注优先，选择「自动识别」可恢复检测结果。未检测或识别失败不影响备注、搜索或分享。": "Image format filters the effective animated, still or unknown value. Note status filters notes or items needing review. Inspection status separately filters uninspected, inspected or failed images. Inspect animations or manually set a format in Edit sticker. Manual labels take priority; Automatic detection removes the override. Inspection is not required to edit, search or share notes.",
    "SeaTalk 表情助手": "SeaTalk Sticker Helper",
    "SeaTalk 表情助手 · 我的表情": "SeaTalk Sticker Helper · My stickers",
    "调整侧栏宽度": "Resize sidebar",
    "拖动此栏移动窗口": "Drag this bar to move the window",
    "使用指南": "Guide",
    "切换分栏与浮窗": "Switch between split view and floating window",
    "分栏": "Split view",
    "浮窗": "Float",
    "恢复默认位置和大小": "Reset window position and size",
    "收起我的表情": "Minimize favorites",
    "收起，保留当前选择": "Minimize and keep selections",
    "关闭批量管理": "Close favorites",
    "✕ 关闭": "✕ Close",
    "助手功能": "Helper tools",
    "头像工坊": "Avatars",
    "选择「我的头像」或「当前群头像」。用「当前头像」给原动图加框或加特效，也可以本地选图、从聊天获取或挑选示例。更换群头像时保持群设置打开，核对预览与群名后再确认。": "Choose My avatar or Group avatar. Use Current avatar to add a frame or effect while keeping the animation, or start from a file, chat sticker or sample. For groups, keep settings open. Check the preview and group name before you confirm.",
    "我的表情": "My stickers",
    "搜索表情名称": "Search sticker names",
    "搜索收藏": "Search favorites",
    "显示范围": "Show",
    "全部收藏": "All favorites",
    "已选择": "Selected",
    "图片类型": "Image type",
    "全部类型": "All types",
    "动图": "Animated",
    "静态图": "Still image",
    "未检测": "Not inspected",
    "未能识别": "Could not identify",
    "识别动图": "Inspect animation",
    "导入口令": "Import code",
    "浏览和分享无需先识别动图。": "You can browse and share without inspecting animation.",
    "停止识别": "Stop inspection",
    "开发工具": "Developer tools",
    "导出已选 JSON": "Export selected JSON",
    "查看全部收藏": "Show all favorites",
    "首页": "First",
    "上一页": "Previous",
    "下一页": "Next",
    "末页": "Last",
    "跳至": "Page",
    "页": "",
    "跳转页码": "Page number",
    "跳转": "Go",
    "已选择 0 个": "0 selected",
    "先选择要分享或删除的表情。": "Select stickers to share or remove.",
    "全选本页": "Select page",
    "查看已选": "Review selected",
    "清空选择": "Clear selection",
    "生成分享口令": "Share code",
    "删除所选表情": "Remove selected",
    "调整窗口大小": "Resize window",
    "拖动调整大小，也可用方向键调整": "Drag to resize, or use the arrow keys",
    "我的表情使用指南": "My stickers guide",
    "关闭使用指南": "Close guide",
    "开始前": "Before you start",
    "点击聊天输入框工具栏的「表情快选」。点击表情可直接发送，点「我的表情」可整理收藏。若收藏尚未载入，先在 SeaTalk 原生表情面板打开一次爱心收藏。": "Choose Quick stickers on the chat toolbar. Click a sticker to send it immediately, or choose My stickers to organize favorites. If your favorites have not loaded yet, open the Favorites heart once in the SeaTalk sticker picker.",
    "选择和查看表情": "Select and preview stickers",
    "点击图片可放大，勾选复选框可选择。「全选本页」只选择当前页；翻页或切换筛选后，之前的选择仍会保留。点击「查看已选」可统一核对。": "Click an image to enlarge it and check its box to select it. Select page affects only the current page. Paging and filtering keep earlier selections. Use Review selected to check them all.",
    "如需只看动图，先点击「识别动图」，再筛选「动图」。浏览和分享无需先识别。识别失败的图片会显示「未能识别」，不会当成静态图。": "To show only animations, first choose Inspect animation, then filter by Animated. Browsing and sharing need no inspection. Failed images appear as Could not identify, rather than still images.",
    "分享给朋友": "Share with friends",
    "选择表情 → 点击「分享」→ 复制完整口令发给朋友。": "Select stickers → Share → Copy the complete code and send it to a friend.",
    "每次最多分享 100 个。表情越多，口令越长。点击名称旁的编辑按钮可修改分享名称，不会修改 SeaTalk 原收藏。": "Share up to 100 stickers per code. More stickers produce a longer code. Edit a name beside a sticker to change its share name; the SeaTalk favorite is not renamed.",
    "添加朋友分享的表情": "Add stickers shared by friends",
    "点击「工具 → 导入口令」→ 粘贴完整口令 → 点击「解析并预览」→ 选择表情 → 确认添加。": "Tools → Import code → Paste the complete code → Parse and preview → Select stickers → Confirm adding them.",
    "已收藏的表情不会重复添加，但可以导入备注。已有备注默认保留，并合并去重关键词；也可逐条选择使用朋友的备注。预览失败的新表情暂时不能添加。": "Existing favorites are not added again, but their notes can be imported. Your notes are kept and keywords merged by default. You can choose a friend's notes for each sticker. New stickers with failed previews cannot be added.",
    "删除不需要的收藏": "Remove unwanted favorites",
    "选择表情 → 点击「···」→ 删除所选表情 → 核对图片和数量 → 确认删除。": "Select stickers → More actions (…) → Remove selected → Check the images and count → Confirm removal.",
    "删除只影响你的收藏，不会删除聊天消息。本助手无法撤销删除，分享口令也不保证能恢复。筛选之外的已选表情也会包括在确认清单中。": "Removal affects only your favorites, not chat messages. The helper cannot undo removal, and a share code does not guarantee recovery. The confirmation includes selected stickers outside the current filter.",
    "收起、关闭和结果核对": "Minimize, close and check results",
    "点击顶栏「−」保留页码、筛选和选择。下次通过「快选 → 我的表情」可以继续整理。宽屏时助手与聊天并排，拖动分隔线可调整宽度；在「设置 → 通用」可切换为浮窗。": "Use − to keep your page, filters and selections. Return through Quick → My stickers. On wide screens, drag the divider to adjust the workspace width. Use Settings → General for a floating window.",
    "操作结果不确定时，先刷新 SeaTalk 核对收藏，再决定是否重试。刷新会清空本次勾选。添加或删除进行中时，停止会等待当前表情的结果，再停止后续操作。": "If a result is uncertain, reload SeaTalk and check favorites before retrying. Reloading clears selections. During add or removal, Stop waits for the current sticker result before stopping later items.",
    "知道了，返回管理": "Got it",
    "表情预览": "Sticker preview",
    "关闭预览": "Close preview",
    "放大预览": "Enlarged preview",
    "返回管理": "Back",
    "分享所选表情": "Share selected stickers",
    "关闭分享": "Close sharing",
    "复制完整口令发给朋友，对方可在「导入口令」中预览并添加。": "Share the code with a friend. They can preview the stickers under Import code.",
    "分享口令": "Share code",
    "复制分享口令": "Copy code",
    "关闭导入": "Close import",
    "粘贴好友的完整口令，先预览并选择，再确认添加。": "Paste the complete code, preview and select stickers, then confirm adding them.",
    "粘贴分享口令": "Paste share code",
    "解析并预览": "Parse and preview",
    "全选可添加": "Select available",
    "取消": "Cancel",
    "停止后续添加": "Stop adding",
    "确认添加所选表情": "Add selected stickers",
    "从我的表情中移除": "Remove from my favorites",
    "关闭删除确认": "Close removal confirmation",
    "删除后无法在本助手撤销。口令不保证能恢复，请核对以下表情。": "The helper cannot undo removal, and a code does not guarantee recovery. Check the stickers below.",
    "停止后续删除": "Stop removal",
    "确认删除": "Confirm removal",
    "开发者导出": "Developer export",
    "关闭导出": "Close export",
    "导出 JSON": "Export JSON",
    "下载 JSON": "Download JSON",
    "复制 JSON": "Copy JSON",
    "请先打开 SeaTalk 表情面板，切换到爱心「收藏」，再打开「我的表情」。": "Open SeaTalk's sticker picker, select the heart Favorites tab, then open My stickers.",
    "请先打开 SeaTalk 爱心收藏面板，再重新操作。": "Open SeaTalk's heart Favorites tab, then try again.",
    "当前账号尚未核对，请稍后重新打开。": "The account has not been verified yet. Reopen favorites shortly.",
    "每次最多分享 100 个，请分批选择。": "Select up to 100 stickers per share code.",
    "翻页和筛选会保留选择。": "Paging and filtering keep your selections.",
    "每次最多分享 100 个": "Share up to 100 stickers per code",
    "先选择表情": "Select stickers first",
    "请先刷新核对上次删除结果": "Reload and check the previous removal result first",
    "删除所有已选表情，下一步核对清单": "Remove all selected stickers after reviewing the list",
    "返回筛选": "Back to filters",
    " · 正在识别": " · Inspecting",
    " · 正在添加": " · Adding",
    " · 正在删除": " · Removing",
    "正在识别图片类型": "Inspecting image types",
    "先识别图片类型，再筛选": "Inspect image types before filtering",
    "当前没有符合条件的已选表情": "No selected stickers match these filters",
    "没有找到符合条件的表情": "No stickers match these filters",
    "识别完成后，这里会显示符合筛选条件的表情。": "Matching stickers will appear here after inspection.",
    "未检测的表情还没有分类。识别只用于区分动图和静态图，浏览和分享不受影响。": "Uninspected stickers are not classified yet. Inspection separates animations from still images; you can browse and share without it.",
    "可以调整搜索或筛选条件。之前在其他页选择的表情仍会保留。": "Try a different search or filter. Your selections on other pages are kept.",
    "正在等待当前结果，随后停止。": "Waiting for the current result before stopping.",
    "放大预览 ": "Preview ",
    "预览加载失败": "Preview could not load",
    "分享名称 ": "Share name: ",
    "编辑分享名称 ": "Edit share name: ",
    "只修改分享名称": "Edit only the share name",
    "保存": "Save",
    "选择此表情": "Select this sticker",
    "选择": "Select",
    "正在停止后续操作，请等待当前结果后关闭。": "Stopping later operations. Wait for the current result before closing.",
    "请先填写已选表情的分享名称。": "Enter a share name for each selected sticker first.",
    "已复制": "Copied",
    "请按 ⌘C / Ctrl+C 复制": "Press ⌘C / Ctrl+C to copy",
    "无法核对当前账号，添加和删除已停用。请刷新 SeaTalk 后重新打开。": "The current account could not be verified. Adding and removal are disabled. Reload SeaTalk and reopen favorites.",
    "已经完成分类，无需重复检测。": "Classification is complete. No need to inspect again.",
    "已停止识别，已完成的分类仍然保留。": "Inspection stopped. Completed classifications are kept.",
    "收藏列表已变化，已停止。": "The favorites list changed. Operation stopped.",
    "本次结果未确认，已停止。": "The result is unconfirmed. Operation stopped.",
    "删除请求未确认，已停止后续操作。": "Removal was not confirmed. Later operations stopped.",
    "已停止后续删除。": "Later removals stopped. ",
    "请先打开 SeaTalk 爱心收藏面板": "Open SeaTalk's heart Favorites tab first",
    "无法生成安全的表情预览": "A safe sticker preview could not be created",
    "未识别当前收藏服务，请登录 SeaTalk 后刷新": "Favorites service unavailable. Sign in to SeaTalk and reload.",
    "SeaTalk 收藏服务结构已变化，请停止操作并反馈": "The SeaTalk favorites service changed. Stop and report the issue.",
    "分享口令已复制，发给朋友即可。": "Share code copied. You can send it to a friend.",
    "请按 ⌘C / Ctrl+C 复制完整口令。": "Press ⌘C / Ctrl+C to copy the complete code.",
    "正在停止后续添加，等待当前表情结果…": "Stopping later additions. Waiting for the current sticker result…",
    "口令已变化，请重新解析预览。": "The code changed. Parse and preview it again.",
    "正在准备预览…": "Preparing previews…",
    "请先登录 SeaTalk": "Sign in to SeaTalk first",
    "添加 ": "Add ",
    "已收藏 · 自动跳过": "Already saved · Skipped",
    "等待预览": "Waiting for preview",
    "预览就绪 · 可添加": "Preview ready · Can add",
    "图片尺寸无效": "Invalid image dimensions",
    "预览不可用 · 不可添加": "Preview unavailable · Cannot add",
    "；请刷新收藏核对后再操作。": " Reload and check favorites before continuing.",
    "已收藏": "Saved",
    "无法核对窗口所属账号，请刷新 SeaTalk 后重新打开。": "The window's account could not be verified. Reload SeaTalk and reopen favorites.",
    "登录账号已变化，已停止操作。请刷新 SeaTalk 后重新打开。": "The signed-in account changed. Operation stopped. Reload SeaTalk and reopen favorites.",
    "请选择 1–100 个表情": "Select 1–100 stickers",
    "口令包含无效的表情或名称": "The code contains an invalid sticker or name",
    "口令过长或无效，最多支持 100 个表情": "The code is too long or invalid. Up to 100 stickers are supported.",
    "请粘贴完整的 STGIF1 分享口令": "Paste the complete STGIF1 share code",
    "分享口令损坏或内容无效，请重新复制": "The code is damaged or invalid. Copy it again.",
    "请先预览并选择可添加的表情": "Preview and select available stickers first",
    "账号或窗口状态已变化，已停止添加": "The account or window changed. Adding stopped.",
    "添加请求未确认，已停止后续操作": "The addition was not confirmed. Later operations stopped.",
    "添加结果尚未确认，已停止。请刷新收藏核对，勿立即重复添加": "The addition is unconfirmed. Operation stopped. Reload favorites and check before adding again.",
    "请刷新 SeaTalk 核对保存结果。": "Reload SeaTalk to check saved results.",
    "设置": "Settings",
    "搜索名称或关键字": "Search names or keywords",
    "发送所选表情": "Send selected",
    "发送": "Send",
    "发送到当前会话": "Send to chat…",
    "附带名称和搜索关键字": "Include names and search keywords",
    "同时导入名称和搜索关键字，默认保留已有名称": "Import names and search keywords. Keep existing names by default",
    "编辑表情": "Edit sticker",
    "关闭表情编辑": "Close sticker editor",
    "表情包名称": "Sticker name",
    "关键词": "Keywords",
    "搜索关键字": "Search keywords",
    "分组": "Group",
    "标记为已复核": "Mark as reviewed",
    "用逗号分隔，例如：工作，上班，打工人": "e.g. work, office, busy",
    "表情文字": "Text on the sticker",
    "私人说明（默认不分享）": "Private note (not shared by default)",
    "保存在当前账号的油猴本地存储中，不会修改 SeaTalk 收藏原名称。": "Saved in Tampermonkey for the current account. SeaTalk favorite names are not changed.",
    "保存到本机": "Save locally",
    "个人备注备份与恢复": "Back up and restore notes",
    "关闭个人设置": "Close settings",
    "备份包含全部备注、关键词、表情文字与私人说明，不含图片、账号或登录凭据。导入只恢复备注，不会添加、删除或发送表情。": "Backups contain all names, keywords, sticker text and private notes, without images, accounts or credentials. Import restores notes only; it does not add, remove or send stickers.",
    "导出备份": "Export backup", "导入文件": "Import file",
    "选择备份或标签文件": "Choose a backup or label file",
    "已有备注默认保留；可逐条选择使用导入备注。AI 需复核项默认不勾选。": "Keep existing notes by default, or choose imported notes individually. AI items needing review are not selected by default.",
    "合并并去重关键词": "Merge and deduplicate keywords",
    "全选（含需复核项）": "Select all (including review items)",
    "选择无需复核项": "Select items not needing review",
    "清空勾选": "Clear selection",
    "确认导入备注": "Confirm importing notes",
    "确认发送表情": "Confirm sticker send",
    "关闭发送确认": "Close send confirmation",
    "切换会话或账号会停止发送。结果未确认时不会自动重发。": "Switching chats or accounts stops sending. Unconfirmed sends are never retried automatically.",
    "停止后续发送": "Stop later sends",
    "确认发送": "Confirm send",
    "备注、备份与发送": "Notes, backups and sending",
    "名称和搜索关键字保存在当前账号的油猴本地存储。个人备份还包含分组、图片形式和复核状态。到「设置 → 数据备份」可以导出备份或预览导入。分享口令可按需附带名称和搜索关键字。发送前请核对目标会话。": "Names and search keywords are saved locally for this account. Personal backups also include groups, image formats and review status. Open Settings → Backups to export a backup or preview an import. Share codes can optionally include names and search keywords. Check the conversation before sending.",
    "每次最多分享 100 个。表情越多，口令越长。点击名称旁的编辑按钮可保存备注、关键词和表情文字，用于搜索，不会修改 SeaTalk 原收藏。": "Share up to 100 stickers per code. More stickers produce longer codes. Edit a sticker to save its name, keywords and visible text for searching. SeaTalk favorites are not renamed.",
    "请粘贴完整的 STGIF3 分享口令": "Paste a complete STGIF3 share code"
};
  const messages = new Map();
  function ui(zh, en) {
    const pair = [zh, en]; messages.set(zh, pair); messages.set(en, pair);
    return pair[locale === 'en' ? 1 : 0];
  }
  function textFor(value, target) {
    const index = target === 'en' ? 1 : 0;
    if (messages.has(value)) return messages.get(value)[index];
    if (Object.hasOwn(labels, value)) return index ? labels[value] : value;
    return value;
  }
  function tr(value) {
    if (Object.hasOwn(labels, value)) return ui(value, labels[value]);
    return textFor(value, locale);
  }
  function bindStatic(root) {
    const bindings = [];
    const visit = node => {
      if (node.nodeType === 3) {
        const value = node.textContent, key = value.trim();
        if (Object.hasOwn(labels, key)) bindings.push(() => { if (node.isConnected) node.textContent = value.replace(key, tr(key)); });
      } else if (node.nodeType === 1 && node.tagName !== 'STYLE') {
        for (const name of ['aria-label', 'title', 'placeholder', 'alt']) {
          const value = node.getAttribute(name);
          if (Object.hasOwn(labels, value)) bindings.push(() => node.setAttribute(name, tr(value)));
        }
        for (const child of node.childNodes) visit(child);
      }
    };
    for (const child of root.childNodes) visit(child);
    return () => bindings.forEach(apply => apply());
  }
  return { ui, tr, textFor, bindStatic, setLocale(value) { locale = value === 'en' ? 'en' : 'zh'; }, get locale() { return locale; } };
}

  const language = createFavoritesLocalizer(initialLocale);
  const { ui, tr } = language;
  const helperVersion = "5.8.0";
/* Metadata only. This module never stores preview URLs, credentials or account identifiers in exports. */
function validMetadataId(id) { return typeof id === 'string' && /^[a-zA-Z0-9]{64}$/.test(id) && ['b0701','b0702','b0705'].includes(id.slice(33,38)); }
function metadataText(value, max, multiline = false) {
  if (typeof value !== 'string' || value.length > max || (multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(value)) throw Error('METADATA_INVALID');
  return value.trim();
}
function mergePersonalKeywords(...lists) {
  const words = new Map();
  for (const list of lists) {
    if (!Array.isArray(list)) throw Error('METADATA_INVALID');
    for (const word of list) {
      const text = metadataText(word,60), key = text.normalize('NFKC').toLocaleLowerCase();
      if (!text) throw Error('METADATA_INVALID');
      if (!words.has(key)) words.set(key,text);
      if (words.size > 30) throw Error('METADATA_KEYWORDS_LIMIT');
    }
  }
  return [...words.values()];
}
function splitPersonalKeywords(text) {
  return mergePersonalKeywords(text.split(/[,，\n]/).map(word => word.trim()).filter(Boolean));
}
function normalizePersonalRecord(row, candidate = false) {
  const allowed = ['gifId','name','keywords','visibleText','note','source','updatedAt','confidence','needsReview','reviewReason','animationOverride', ...(candidate ? ['index'] : [])];
  if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).some(key => !allowed.includes(key)) || !validMetadataId(row.gifId)) throw Error('METADATA_INVALID');
  const name = metadataText(row.name,80), visibleText = metadataText(row.visibleText ?? '',500,true), note = metadataText(row.note ?? '',1000,true);
  const keywords = mergePersonalKeywords(row.keywords);
  const source = candidate ? 'ai' : row.source ?? 'manual';
  if (!['manual','shared','ai'].includes(source) || row.needsReview !== undefined && typeof row.needsReview !== 'boolean') throw Error('METADATA_INVALID');
  const confidence = row.confidence ?? 'high';
  if (!['high','medium','low'].includes(confidence)) throw Error('METADATA_INVALID');
  const animationOverride = row.animationOverride ?? 'auto';
  if (!['auto','unknown','animated','static'].includes(animationOverride)) throw Error('METADATA_INVALID');
  if (!name && (source !== 'manual' || !(keywords.length || visibleText || note || animationOverride !== 'auto'))) throw Error('METADATA_INVALID');
  const reviewReason = metadataText(row.reviewReason ?? '',500,true);
  const updatedAt = row.updatedAt ?? '';
  if (typeof updatedAt !== 'string' || updatedAt.length > 40 || updatedAt && !Number.isFinite(Date.parse(updatedAt))) throw Error('METADATA_INVALID');
  return {gifId:row.gifId,name,keywords,visibleText,note,source,updatedAt,confidence,needsReview:row.needsReview ?? false,reviewReason,...(animationOverride === 'auto' ? {} : {animationOverride})};
}
function applyPersonalRecordEdit(records, gifId, {name,keywords,animationOverride,acceptReview}, now = new Date().toISOString()) {
  const previous = records.get(gifId), oldKeywords = previous?.keywords || [];
  const nextName = metadataText(name,80);
  const sameKeywords = keywords.length === oldKeywords.length && keywords.every((word,index) => word === oldKeywords[index]);
  if (nextName === (previous?.name || '') && sameKeywords && animationOverride === (previous?.animationOverride || 'auto') && !(acceptReview && previous?.needsReview)) return false;
  if (!nextName && !keywords.length && animationOverride === 'auto' && !previous?.visibleText && !previous?.note) {
    return records.delete(gifId);
  }
  records.set(gifId,normalizePersonalRecord({
    ...previous,gifId,name:nextName,keywords,animationOverride,source:'manual',updatedAt:now,needsReview:false,confidence:'high',reviewReason:''
  }));
  return true;
}
function normalizePersonalRows(rows, candidate = false) {
  if (!Array.isArray(rows) || rows.length > 10000) throw Error('METADATA_INVALID');
  const result = [], ids = new Set();
  for (const row of rows) {
    const normalized = normalizePersonalRecord(row,candidate);
    if (ids.has(normalized.gifId)) throw Error('METADATA_DUPLICATE');
    ids.add(normalized.gifId); result.push(normalized);
  }
  return result;
}
const maxPersonalImportChars = 10 * 1024 * 1024;
async function readPersonalImportFile(file) {
  // UTF-8 needs up to three bytes per UTF-16 code unit (two units for supplementary characters).
  if (file.size > 3 * maxPersonalImportChars) throw Error('METADATA_INVALID');
  return parsePersonalImport(await file.text());
}
function parsePersonalImport(text) {
  if (typeof text !== 'string' || text.length > maxPersonalImportChars) throw Error('METADATA_INVALID');
  let doc; try { doc = JSON.parse(text); } catch (_) { throw Error('METADATA_INVALID'); }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw Error('METADATA_INVALID');
  const fields = ['gifId','name','keywords','source','confidence','needsReview','animationOverride'];
  const backup = doc.kind === 'seatalk-personal-settings';
  if (backup) {
    if (doc.schema !== 3 || Object.keys(doc).some(key => !['kind','schema','exportedAt','items','groups'].includes(key))) throw Error('METADATA_INVALID');
  } else {
    if (!doc.metadata || typeof doc.metadata !== 'object' || Array.isArray(doc.metadata) || Object.keys(doc).some(key => !['metadata','items'].includes(key))) throw Error('METADATA_INVALID');
    fields.push('index');
  }
  if (!Array.isArray(doc.items) || doc.items.length > 10000 || doc.items.some(row => !row || typeof row !== 'object' || Object.keys(row).some(key => !fields.includes(key)))) throw Error('METADATA_INVALID');
  const items = normalizePersonalRows(doc.items,!backup);
  return backup ? {kind:'backup',items,groups:normalizePersonalGroups(doc.groups)} : {kind:'candidates',items};
}
function exportPersonalSettings(rows, now = new Date().toISOString(), groups = []) {
  const items = [];
  for (const row of normalizePersonalRows(rows)) {
    const {gifId,name,keywords,source,confidence,needsReview,animationOverride} = row;
    if (name || keywords.length || animationOverride) {
      items.push({gifId,name,keywords,source,confidence,needsReview,...(animationOverride ? {animationOverride} : {})});
    }
  }
  const backup = {kind:'seatalk-personal-settings',schema:3,exportedAt:now,items,groups:normalizePersonalGroups(groups)};
  const readable = JSON.stringify(backup,null,2);
  // Indentation alone can push a valid account snapshot past the text limit for imports.
  if (readable.length <= maxPersonalImportChars) return readable;
  const compact = JSON.stringify(backup);
  if (compact.length > maxPersonalImportChars) throw Error('METADATA_INVALID');
  return compact;
}
function mergePersonalRecord(current, incoming, replace = false, mergeKeywords = true) {
  const next = normalizePersonalRecord(incoming);
  if (!current) return next;
  const previous = normalizePersonalRecord(current);
  const result = replace ? {...next,note:previous.note,visibleText:previous.visibleText} : {...previous};
  if (mergeKeywords) result.keywords = mergePersonalKeywords(previous.keywords,next.keywords);
  return normalizePersonalRecord(result);
}
function mergeSharedPersonalRecord(current, shared, gifId, replace, now = new Date().toISOString()) {
  const incoming = normalizePersonalRecord({
    gifId, name:shared.label, keywords:shared.keywords || [], animationOverride:current?.animationOverride || 'auto',
    source:'shared', updatedAt:now
  });
  const merged = mergePersonalRecord(current,incoming,replace,true);
  if (!merged.name) merged.name = incoming.name;
  return merged;
}
function personalMetadataMatches(row, query) {
  const terms = String(query).normalize('NFKC').toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const searchable = [row.name,...(row.keywords || []),row.visibleText || '',row.note || ''].join(' ').normalize('NFKC').toLocaleLowerCase();
  return terms.every(term=>searchable.includes(term));
}
function personalGroupKey(name) { return name.normalize('NFKC').toLowerCase(); }

function normalizePersonalGroups(groups) {
  if (!Array.isArray(groups) || groups.length > 1000) throw Error('METADATA_INVALID');
  const names = new Set(), ids = new Set();
  return groups.map(group => {
    if (!group || typeof group !== 'object' || Object.keys(group).some(key => !['name','gifIds'].includes(key)) || !Array.isArray(group.gifIds)) throw Error('METADATA_INVALID');
    const name = metadataText(group.name, 60), key = personalGroupKey(name);
    if (!name || names.has(key)) throw Error('METADATA_INVALID');
    names.add(key);
    for (const id of group.gifIds) {
      if (!validMetadataId(id) || ids.has(id) || ids.size >= 10000) throw Error('METADATA_INVALID');
      ids.add(id);
    }
    return {name, gifIds:[...group.gifIds]};
  });
}

function validateSettingsSnapshot(value) {
  if (!value || ![1,2].includes(value.schema) || !Number.isSafeInteger(value.revision) || value.revision < 0) throw Error('METADATA_STORAGE_INVALID');
  const fields = value.schema === 1 ? ['schema','revision','items'] : ['schema','revision','items','groups'];
  if (Object.keys(value).some(key => !fields.includes(key))) throw Error('METADATA_STORAGE_INVALID');
  return {schema:2, revision:value.revision, items:normalizePersonalRows(value.items), groups:value.schema === 1 ? [] : normalizePersonalGroups(value.groups)};
}

function groupMemberships(groups) {
  const membership = new Map();
  for (const group of groups) for (const id of group.gifIds) membership.set(id,group.name);
  return membership;
}

// Preview and save all organization changes against the same settings revision.
function planPersonalOrganization(snapshot, ids, changes, now = new Date().toISOString()) {
  if (!Array.isArray(ids) || !changes || typeof changes !== 'object' ||
      Object.keys(changes).some(key => !['group','name','keywords'].includes(key))) throw Error('METADATA_INVALID');
  const selected = new Set(ids);
  if (selected.size > 10000 || [...selected].some(id => !validMetadataId(id))) throw Error('METADATA_INVALID');
  const {revision,items,groups} = validateSettingsSnapshot(snapshot);
  const name = metadataText(changes.name ?? '',80);
  const keywords = mergePersonalKeywords(changes.keywords === undefined ? [] : changes.keywords);
  let group = changes.group === undefined ? undefined : metadataText(changes.group,60);
  const records = new Map(items.map(row => [row.gifId,row]));
  let movedCount = 0, nameChangedCount = 0, nameOverwriteCount = 0, keywordChangedCount = 0;
  if (group !== undefined && selected.size) {
    const previous = groupMemberships(groups);
    let destination = groups.find(entry => personalGroupKey(entry.name) === personalGroupKey(group));
    if (group && !destination) { destination = {name:group,gifIds:[]}; groups.push(destination); }
    if (destination) group = destination.name;
    const moved = new Set([...selected].filter(id => (previous.get(id) || '') !== group));
    movedCount = moved.size;
    if (movedCount) {
      for (const entry of groups) entry.gifIds = entry.gifIds.filter(id => !moved.has(id));
      if (destination) destination.gifIds.push(...moved);
    }
  }
  if (name || keywords.length) {
    for (const id of selected) {
      const existing = records.get(id);
      const changeName = name && name !== existing?.name;
      const oldKeywords = existing?.keywords || [];
      const combined = keywords.length ? mergePersonalKeywords(oldKeywords, keywords) : oldKeywords;
      const changeKeywords = combined.length !== oldKeywords.length;
      if (!changeName && !changeKeywords) continue;
      const row = existing ? {...existing} : {gifId:id,name:'',keywords:[],source:'manual'};
      if (changeName) {
        if (row.name) nameOverwriteCount++;
        nameChangedCount++;
        row.name = name;
      }
      if (changeKeywords) {
        keywordChangedCount++;
        row.keywords = combined;
      }
      records.set(id,normalizePersonalRecord({...row,updatedAt:now}));
    }
  }
  const result = validateSettingsSnapshot({schema:2,revision,items:[...records.values()],groups});
  return {...result,group,selectedCount:selected.size,movedCount,nameChangedCount,nameOverwriteCount,keywordChangedCount};
}

function personalBackupEntries(parsed, snapshot) {
  const localRecords = new Map(snapshot.items.map(row => [row.gifId,row]));
  const localGroups = groupMemberships(snapshot.groups);
  const incomingGroups = groupMemberships(parsed.groups || []);
  const records = new Map(parsed.items.map(row => [row.gifId,row]));
  const ids = new Set([...records.keys(),...incomingGroups.keys()]);
  const entries = [...ids].map(gifId => {
    const record = records.get(gifId), group = incomingGroups.get(gifId);
    const localRecord = localRecords.get(gifId), localGroup = localGroups.get(gifId);
    const hasConflict = Boolean(record && localRecord || group && localGroup && personalGroupKey(group) !== personalGroupKey(localGroup));
    return {gifId,record,group,localRecord,localGroup,needsReview:!!record?.needsReview,hasConflict};
  });
  for (const group of parsed.groups || []) {
    if (!group.gifIds.length) entries.push({group:group.name,hasConflict:false,needsReview:false});
  }
  return entries;
}

function mergePersonalBackup(snapshot, entries, mergeKeywords) {
  const records = new Map(snapshot.items.map(row => [row.gifId,row]));
  const groups = new Map(snapshot.groups.map(({name,gifIds}) => [personalGroupKey(name),{name,ids:new Set(gifIds)}]));
  const memberships = groupMemberships(snapshot.groups);
  for (const {gifId,record,group,replace} of entries) {
    if (record) records.set(gifId,mergePersonalRecord(records.get(gifId),record,replace,mergeKeywords));
    if (!group) continue;
    const key = personalGroupKey(group), existing = memberships.get(gifId);
    if (existing && personalGroupKey(existing) !== key && !replace) continue;
    if (!groups.has(key)) groups.set(key,{name:group,ids:new Set()});
    if (!gifId) continue;
    if (existing) groups.get(personalGroupKey(existing)).ids.delete(gifId);
    const destination = groups.get(key);
    destination.ids.add(gifId);
    memberships.set(gifId,destination.name);
  }
  return validateSettingsSnapshot({schema:2,revision:snapshot.revision,items:[...records.values()],
    groups:[...groups.values()].map(({name,ids}) => ({name,gifIds:[...ids]}))});
}

async function requestPersonalSettingsBridge(account, request) {
  if (!Number.isSafeInteger(account) || account <= 0) return Promise.reject(Error('METADATA_ACCOUNT_CHANGED'));
  const completed = result => {
    if (request.kind === 'save') window.dispatchEvent(new CustomEvent('spga:personal-settings-changed',{detail:JSON.stringify({account,revision:result.revision})}));
    return result;
  };
  if (globalThis.__SPGA_TEST_MODE__ === true && globalThis.__SPGA_PERSONAL_SETTINGS_FIXTURE__) {
    return completed(validateSettingsSnapshot(await globalThis.__SPGA_PERSONAL_SETTINGS_FIXTURE__.request({...request,account})));
  }
  return new Promise((resolve,reject) => {
    const id = Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    const finish = (error,value) => {
      clearTimeout(timer);
      window.removeEventListener('spga:settings-response',receive);
      if (error) reject(error); else resolve(value);
    };
    const receive = event => {
      if (typeof event.detail !== 'string') return;
      let result; try { result = JSON.parse(event.detail); } catch (_) { return; }
      if (result.id !== id) return;
      if (!result.ok) { finish(Error(result.error)); return; }
      try { finish(null,validateSettingsSnapshot(result.value)); } catch (error) { finish(error); }
    };
    const timer = setTimeout(() => finish(Error('METADATA_SAVE_FAILED')),6000);
    window.addEventListener('spga:settings-response',receive);
    window.dispatchEvent(new CustomEvent('spga:settings-request',{detail:JSON.stringify({...request,id,account})}));
  }).then(completed);
}

/* The caller binds the current account and chat to the confirmed batch or individual quick-picker click. */
async function sendSelectedStickers(selected, adapters) {
  if (!Array.isArray(selected) || !selected.length || selected.length > 100 || selected.some(item=>!validMetadataId(item.gifId))) throw Error('SEND_SELECTION_INVALID');
  const pending = selected.map(item=>Object.freeze({...item}));
  let sent = 0;
  for (const item of pending) {
    adapters.guard();
    if (adapters.stopped()) return {sent,stopped:true};
    const dimensions = await adapters.preview(item); adapters.guard();
    if (!Number.isInteger(dimensions.width) || !Number.isInteger(dimensions.height) || dimensions.width < 1 || dimensions.height < 1 || dimensions.width > 20000 || dimensions.height > 20000) throw Error('SEND_PREVIEW_FAILED');
    if (adapters.stopped()) return {sent,stopped:true};
    adapters.guard();
    let receipt;
    try { receipt = await adapters.send(item,dimensions); }
    catch (_) { throw Error('SEND_UNCONFIRMED'); }
    adapters.guard();
    const result = await adapters.receipt(item,receipt); adapters.guard();
    if (result !== 'confirmed') throw Error(result === 'failed' ? 'SEND_FAILED' : 'SEND_UNCONFIRMED');
    sent++; adapters.report(sent,pending.length);
    if (sent < pending.length) { await adapters.pause(800); adapters.guard(); }
  }
  return {sent,stopped:false};
}
function currentStickerSendTarget(services, editorVisible) {
  const state = services.store.getState(), session = state.messages?.selectedSession;
  if (!editorVisible || !session || !['buddy','group'].includes(session.type) || !Number.isSafeInteger(session.id) || session.id <= 0 || state.messages.currentThreadId) throw Error('SEND_TARGET_UNAVAILABLE');
  // Native buddyInfo stores relationship/settings; display names live in userInfo.
  const info = (session.type === 'group' ? state.contact?.groupInfo : state.contact?.userInfo)?.[session.id];
  const buddy = session.type === 'buddy' ? state.contact?.buddyInfo?.[session.id] : null;
  const name = info?.name || info?.raw?.n || info?.n || buddy?.alias || session.name;
  if (typeof name !== 'string' || !name.trim()) throw Error('SEND_TARGET_UNAVAILABLE');
  return Object.freeze({id:session.id,type:session.type,name:name.slice(0,150)});
}
function sameStickerSendTarget(left,right) { return !!left && !!right && left.id === right.id && left.type === right.type && left.name === right.name; }
function findStickerSendReceipt(messages, before, target, gifId, sender, tag, cid = null) {
  const matches = Object.entries(messages || {}).filter(([key,message])=>key.startsWith(target.type+'-'+target.id+'-') && message.cid && !before.has(String(message.cid)) && (cid === null || String(message.cid) === cid) && message.tag === tag && message.content?.fileId === gifId && Number(message.senderId) === sender);
  if (matches.length !== 1) return {status:matches.length > 1?'ambiguous':'pending',cid};
  const message = matches[0][1], nextCid = String(message.cid);
  if (message.error || message.errorCode) return {status:'failed',cid:nextCid};
  const mid = String(message.mid || '');
  return {status:/^[0-9a-f]{16}$/i.test(mid) && BigInt('0x'+mid)>0n && Number(message.serverTimeStamp)>0 ? 'confirmed' : 'pending',cid:nextCid};
}

/* Versioned, self-contained share codes. Only names and keywords are public metadata. */
function normalizeSharedStickers(value) {
  if (!Array.isArray(value) || !value.length || value.length > 100) throw Error('请选择 1–100 个表情');
  const metadata = Object.hasOwn(value[0] ?? {}, 'keywords');
  const fields = metadata ? ['gifId','label','keywords'] : ['gifId','label'];
  const seen = new Set(), stickers = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        fields.some(key => !Object.hasOwn(item,key)) || Object.keys(item).length !== fields.length ||
        typeof item.gifId !== 'string' || !/^[a-zA-Z0-9]{64}$/.test(item.gifId) ||
        !['b0701','b0702','b0705'].includes(item.gifId.slice(33,38)) ||
        typeof item.label !== 'string' || !item.label.trim() || item.label.length > 80 || /[\u0000-\u001f\u007f]/.test(item.label)) {
      throw Error('口令包含无效的表情或名称');
    }
    const row = {gifId:item.gifId, label:item.label.trim()};
    if (metadata) {
      if (!Array.isArray(item.keywords) || item.keywords.length > 30) throw Error('口令包含无效的表情或名称');
      const keywords = new Map();
      for (const word of item.keywords) {
        if (typeof word !== 'string' || !word.trim() || word.length > 60 || /[\u0000-\u001f\u007f]/.test(word)) {
          throw Error('口令包含无效的表情或名称');
        }
        const text = word.trim(), key = text.normalize('NFKC').toLocaleLowerCase();
        if (!keywords.has(key)) keywords.set(key,text);
      }
      row.keywords = [...keywords.values()];
    }
    if (!seen.has(row.gifId)) { stickers.push(row); seen.add(row.gifId); }
  }
  return stickers;
}
function encodeStickerShare(stickers) {
  const bytes = new TextEncoder().encode(JSON.stringify({v:3, stickers:normalizeSharedStickers(stickers)}));
  return 'STGIF3.' + btoa(Array.from(bytes,byte=>String.fromCharCode(byte)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function decodeStickerShare(text) {
  if (typeof text !== 'string' || text.length > 2097152) throw Error('口令过长或无效，最多支持 100 个表情');
  const code = text.trim(), match = /^STGIF3\.([A-Za-z0-9_-]+)$/.exec(code);
  if (!match) throw Error('请粘贴完整的 STGIF3 分享口令');
  try {
    const raw = match[1].replace(/-/g,'+').replace(/_/g,'/');
    const bytes = Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
    const data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if (!data || data.v !== 3 || Object.keys(data).some(key=>!['v','stickers'].includes(key))) throw Error();
    const stickers = normalizeSharedStickers(data.stickers);
    if (!Object.hasOwn(stickers[0],'keywords') && code.length > 65536) throw Error();
    return stickers;
  } catch (_) { throw Error('分享口令损坏或内容无效，请重新复制'); }
}

/* Injectable mutation workflow: freeze selection and account, skip duplicates, stop on uncertainty. */
async function addSharedStickers(selected, adapters) {
  const pending = selected.map(item => ({ ...item }));
  if (!pending.length || pending.length > 100 || pending.some(item =>
      !Number.isInteger(item.width) || item.width < 1 || item.width > 20000 ||
      !Number.isInteger(item.height) || item.height < 1 || item.height > 20000)) throw Error('请先预览并选择可添加的表情');
  normalizeSharedStickers(pending.map(({ gifId, label }) => ({ gifId, label })));
  const account = adapters.accountId();
  if (!Number.isSafeInteger(account) || account <= 0) throw Error('请先登录 SeaTalk');
  const check = () => {
    if (!adapters.active() || adapters.accountId() !== account) throw Error('账号或窗口状态已变化，已停止添加');
  };
  let added = 0, skipped = 0, stopped = false;
  for (const item of pending) {
    check();
    if (adapters.stopped()) { stopped = true; break; }
    if (adapters.has(item.gifId)) { skipped++; continue; }
    adapters.report(`正在添加 ${added + skipped + 1} / ${pending.length}…`);
    try { await adapters.add(item); } // Native favorite action only; never constructs a chat-send request.
    catch (_) { throw Error('添加请求未确认，已停止后续操作'); }
    check();
    let observed = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      await adapters.pause(500); check();
      if (adapters.has(item.gifId)) { observed = true; break; }
    }
    if (!observed) throw Error('添加结果尚未确认，已停止。请刷新收藏核对，勿立即重复添加');
    added++;
    await adapters.pause(500);
  }
  check();
  return { added, skipped, stopped };
}

/* Bind a collection snapshot once; evaluate the live native account before every mutation. */
function nativeWorkspaceAccountId(services) {
  try {
    const id = typeof services?.accountId === 'function' ? services.accountId()
      : services?.session?.loggedIn === true ? services.session.userId : 0;
    return Number.isSafeInteger(id) && id > 0 ? id : 0;
  } catch (_) { return 0; }
}
function createWorkspaceAccountGuard(services, originalSource, currentSource) {
  const id = nativeWorkspaceAccountId(services);
  if (!id || currentSource() !== originalSource) throw Error('无法核对窗口所属账号，请刷新 SeaTalk 后重新打开。');
  return () => {
    if (nativeWorkspaceAccountId(services) !== id) throw Error('登录账号已变化，已停止操作。请刷新 SeaTalk 后重新打开。');
    return id;
  };
}

// Read only main-page dependencies, never evaluate an entry point or a viewer.
// 3.71 split the session and tags, 3.72 shared db-pure, 3.73 bundles both in styles.
const SEATALK_CHUNK = /^https:\/\/static\.cdn\.haiserve\.com\/seatalk\/fe\/static\/js\/chunk-(styles|src|db-pure)-[A-Za-z0-9_-]+\.js$/;
const SEATALK_VIEWER = 'https://static.cdn.haiserve.com/seatalk/fe/static/js/chunk-src-DcOtnrHP.js';
function readSeaTalkDeclarations() {
  const version = document.documentElement?.getAttribute('data-web-semantic-version') || '';
  const minor = Number(/^3\.(\d+)\./.exec(version)?.[1]);
  const modern = minor >= 72;
  const selector = modern ? 'link[rel~="modulepreload"][href]'
    : 'link[rel~="modulepreload"][href],script[type="module"][src]';
  const styles = new Set(), db = new Set(), src = new Set();
  let viewer = false;
  for (const tag of document.head.querySelectorAll(selector)) {
    const url = tag.href || tag.src;
    const family = typeof url === 'string' && SEATALK_CHUNK.exec(url)?.[1];
    if (family === 'styles') styles.add(url);
    if (family === 'db-pure') db.add(url);
    if (url === SEATALK_VIEWER) viewer = true;
    else if (family === 'src' && !modern) src.add(url);
  }
  const bundled = minor >= 73 && db.size === 0;
  return { styles, db, src, viewer, legacy: minor === 71, modern, bundled };
}
function uniqueSeaTalkModule(urls) {
  if (urls.size !== 1) throw Error('METADATA_ACCOUNT_CHANGED');
  return [...urls][0];
}
function getFavoritesAccountModuleUrl(layout = readSeaTalkDeclarations()) {
  if (layout.bundled) return uniqueSeaTalkModule(layout.styles);
  if (layout.legacy) return uniqueSeaTalkModule(layout.src);
  return uniqueSeaTalkModule(layout.db);
}
function getFavoritesSession(namespace) {
  const sessions = new Set();
  for (const value of Object.values(namespace)) {
    if (value && typeof value === 'object' && 'loggedIn' in value && 'userId' in value &&
        value.loggedIn === true && Number.isSafeInteger(value.userId) && value.userId > 0) sessions.add(value);
  }
  if (sessions.size !== 1) throw Error('METADATA_ACCOUNT_CHANGED');
  return [...sessions][0];
}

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
    #organizeImpact{display:flex;align-items:baseline;flex-wrap:wrap;gap:8px 16px;margin:8px 0;font-size:13px;line-height:1.5}
    #organizeImpact:empty{display:none}
    .impact-metric{display:inline-grid;align-items:baseline;grid-template-columns:1fr auto;gap:3px 6px;font-variant-numeric:tabular-nums}
    .impact-metric:has(.impact-track){min-width:7em}
    .impact-metric strong{color:#344054;font-weight:650}
    .impact-track{display:block;grid-column:1/-1;height:3px;border-radius:2px;overflow:hidden;background:#dce4ee}
    .impact-track>span{display:block;height:100%;background:#2872b8}
    .impact-warning{width:100%;padding:6px 10px;color:#843d0a;background:#fff5e7;border-inline-start:3px solid #c67725;border-radius:4px}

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
    :host([data-overlay]) {pointer-events:none;background:transparent;box-shadow:none;border:0;visibility:hidden}
    :host([data-overlay]) dialog[open] {pointer-events:auto;visibility:visible}
    :host([data-overlay]) .app {display:none}
    .app {background:#fff}
    .st-sr {position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap}
    #dragHandle h1.st-brand {flex:0 1 auto}
    #dragHandle .window-controls {margin-left:auto}
    .grid {grid-template-columns:repeat(auto-fill,minmax(min(108px,100%),1fr))}
    .pagination {gap:5px;padding:4px 12px;border-bottom:1px solid #e6edf2;position:relative}
    .pagination>button[data-icon] {border-color:transparent;min-height:30px;width:32px;color:#435e78}
    #page {font-size:13px;color:var(--st-ink);background:#f3f7fa;border-radius:8px;min-width:62px;display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:4px 8px;min-height:30px;border-color:transparent}
    #page svg,#viewSelected svg{width:14px;height:14px}
    .selection-bar {position:relative;gap:6px;padding:8px 12px;justify-content:flex-end}
    .selection-bar .selection-message{flex:1 1 auto;gap:2px;min-width:0;flex-wrap:nowrap}
    .selection-bar #clear {margin:0;border-color:transparent;color:var(--st-muted)}
    #viewSelected {padding:6px 5px 6px 8px;background:var(--st-tint);display:flex;align-items:center;gap:3px;width:auto;border:none;min-height:32px;color:var(--st-blue);font-size:13px;font-weight:600}
    #viewSelected:not([aria-pressed=true]) svg {transform:rotate(180deg)}
    #selectionHint {flex:1 0 100%;color:#954700;background:#fff5e7;padding:4px 8px;border-radius:5px;font-size:12px}
    .selection-bar>button {font-size:13px;font-weight:600;color:var(--st-ink);border-color:var(--st-line)}
    .selection-bar .st-icon{width:17px;height:17px}
    footer .selection-bar #sendSelected {background:var(--st-blue);color:#fff;border-color:var(--st-blue)}
    .st-flyout {position:absolute;z-index:4;display:flex;gap:6px;background:#fff;border:1px solid var(--st-line);padding:10px;border-radius:12px;box-shadow:var(--st-shadow)}
    #jumpPanel {bottom:100%;left:50%;transform:translateX(-50%)}
    #selectionMenu {bottom:calc(100% - 2px);right:10px;flex-direction:column;padding:5px}
    #selectionMenu button {border:none;justify-content:flex-start;text-align:left;font-size:13px;min-height:36px}
    #selectionMenu .danger {color:#b42318}
    .toolbar {position:relative}
    #toolsPanel {display:block;right:10px;top:140px;width:min(514px,calc(100% - 20px));max-height:min(52dvh,calc(100% - 155px));margin:0;padding:4px 14px 10px;overflow:auto}
    #toolsPanel .status-row:has(span:empty):not(:has(button:not([hidden]))) {display:none}
    #toolsPanel :is(button,select){font-size:13px;padding:5px 7px;min-height:34px}
    #toolsPanel .inline-actions {gap:6px}
    #toolsPanel p {font-size:12px;margin:3px 0}
    #toolsPanel .status-row {margin:4px 0 0}
    #personalSettings {width:min(500px,calc(100vw - 24px))}
    #personalSettings[open]{display:flex;flex-direction:column}
    #personalSettings .dialog-body{overflow:auto;min-height:0;overscroll-behavior:contain}
    #personalSettings .dialog-actions, #personalSettings .dialog-header {flex:none}
    #personalSettings h3 {font-size:14px;margin-top:0}
    #personalSettings p {font-size:13px}
    .scene-title {display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:8px}
    #personalSettings .scene-title h3 {margin:0}
    :is(#sceneMotion,#dockToggle) {display:inline-flex;gap:7px;align-items:center;border:none;padding:3px 0;background:transparent;font-size:12px;color:var(--st-muted);min-height:30px}
    :is(#sceneMotion,#dockToggle) i {display:block;width:30px;height:18px;border-radius:12px;background:#778799;padding:3px}
    :is(#sceneMotion,#dockToggle) i::before {content:"";display:block;width:12px;height:12px;border-radius:50%;background:white}
    :is(#sceneMotion,#dockToggle)[aria-checked=true] i {background:var(--st-blue)}
    :is(#sceneMotion,#dockToggle)[aria-checked=true] i::before {transform:translateX(12px)}
    #winterSettings {display:grid;grid-template-columns:repeat(7,minmax(0,1fr));padding:4px;background:var(--st-surface);border-radius:12px;gap:2px}
    #winterSettings button {display:flex;align-items:center;flex-direction:column;gap:4px;min-width:0;font-size:12px;white-space:nowrap;padding:8px 0 6px;color:var(--st-muted);background:transparent;border:1px solid transparent;border-radius:9px}
    #winterSettings svg {width:20px;height:20px}
    #winterSettings [data-spga-winter-mode=spring] svg{color:#198354}
    #winterSettings [data-spga-winter-mode=summer] svg{color:#07859c}
    #winterSettings [data-spga-winter-mode=autumn] svg{color:#c46022}
    #winterSettings [data-spga-winter-mode=winter] svg{color:#2676c6}
    #winterSettings [data-spga-winter-mode=newyear] svg{color:#ad4e62}
    #winterSettings button:hover {background:var(--st-tint);color:var(--st-blue)}
    #winterSettings [aria-pressed=true] {box-shadow:0 1px 4px #17324c14;background:#fff;color:var(--st-blue);border-color:#95c4f2;font-weight:600}
    #personalSettings #winterHint {margin:7px 0 0;color:var(--st-muted);font-size:12px}
    @media(max-width:470px){#winterSettings{grid-template-columns:repeat(4,minmax(0,1fr))}#winterSettings button:first-child{grid-row:span 2;justify-content:center}}
    .settings-nav{display:flex;gap:3px;background:var(--st-surface);padding:4px;margin:10px 14px 0;border-radius:10px}
    .settings-nav button{flex:1 1 auto;padding:5px;font-size:13px;color:var(--st-muted);border:none;background:transparent;white-space:normal}
    .settings-nav button[aria-pressed=true]{background:#fff;color:var(--st-blue);font-weight:600;box-shadow:0 1px 4px #12293e22}
    .settings-nav [data-update]::after{content:'';display:inline-block;width:7px;height:7px;margin-left:4px;vertical-align:top;border-radius:50%;background:#d12d39}
    #personalSettings .helper-credit-row{display:flex;padding:10px 0 0;margin-top:14px}
    #personalSettings .helper-github {width:34px;height:34px}
    #personalSettings a {color:var(--st-blue)}
    #personalSettings [data-pane=about] .inline-actions{align-items:center}
    #personalSettings #updateListing{display:inline-flex;align-items:center;min-height:36px}
    #personalSettings #updateListing.st-available{background:var(--st-blue);color:white;text-decoration:none;border-radius:8px;padding:6px 12px;font-weight:600}
    #personalSettings #updateListing.st-available:hover{background:#0757a6}
    #personalSettings .backup-copy {margin:0 0 12px}
    #personalSettings .backup-actions {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    #personalSettings .backup-actions button {display:inline-flex;align-items:center;justify-content:center;gap:6px;color:var(--st-blue);font-weight:600;padding:7px 4px}
    #personalSettings .backup-actions svg {flex:none;width:16px;height:16px}
    #personalSettings #personalSettingsStatus {font-size:12px;overflow-wrap:anywhere;color:var(--st-muted);margin:10px 0 0}
    #personalSettings [data-pane=about] .inline-actions {margin-bottom:0}
    #personalSettings #diagnosticsOpen {margin-left:auto}
    #personalSettings .dialog-actions:has(#personalImportConfirm[hidden]){display:none}
    #personalSettings .dialog-actions{justify-content:flex-end}
    .guide details {border-bottom:1px solid var(--st-line)}
    .guide summary,#shareText summary {padding:11px 0;font-weight:600;cursor:pointer;color:var(--st-ink)}
    .guide details[open] summary,#shareText summary {color:var(--st-blue)}
    #shareThumbs {padding:8px 0;max-height:28dvh}
    #shareThumbs img {width:60px;height:60px;object-fit:contain}
    @container(max-width:510px) {
      .selection-bar>button:not([data-icon-only]){padding-inline:7px;gap:4px}
      .selection-bar {padding-inline:8px;gap:4px}
    }
    @container(max-width:464px) {
      #dragHandle.st-topbar {gap:5px;padding-inline:8px}
    }
    @container(min-width:431px) and (max-width:464px) {
      #dragHandle h1.st-brand{--st-brand-size:14px}
    }
    @container(max-width:480px) {
      .selection-bar {padding:6px 8px;gap:4px}
      .selection-bar>button[data-icon] {width:32px;min-height:34px;padding:0}
      .selection-bar>button .control-label {position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
      .selection-bar .selection-message{flex-basis:auto}
      .grid {grid-template-columns:repeat(auto-fill,minmax(min(94px,100%),1fr))}
    }
    @container(max-width:340px) {
      .selection-bar .selection-message{flex-basis:100%}
      .selection-bar #clear{margin-left:auto}
      .selection-bar{justify-content:space-between}
      .pagination{padding:4px 2px;gap:2px}
    }
    dialog {background:white;border:1px solid var(--st-line);border-radius:var(--st-radius);color:var(--st-ink);box-shadow:var(--st-shadow)}
    dialog::backdrop {background:var(--st-backdrop)}
    dialog .dialog-header {padding:10px 14px;background:var(--st-surface);border-color:var(--st-line)}
    dialog .dialog-header h2 {font-size:16px;line-height:1.35;font-weight:650}
    dialog .dialog-header button {display:grid;place-items:center;flex:none;padding:0;border:0;width:32px;min-height:32px;height:32px;line-height:1;font:400 20px/1 system-ui;border-radius:var(--st-control);color:white;background:var(--st-danger)}
    dialog .dialog-header button:hover {background:var(--st-danger-hover)}
    dialog .dialog-actions {border-color:var(--st-line);flex-wrap:wrap;align-items:center}
    dialog .dialog-actions .right-actions {flex-wrap:wrap;justify-content:flex-end;margin-left:auto}
    dialog .dialog-actions button {max-width:100%;white-space:normal;overflow-wrap:anywhere}
    @media(max-width:440px) {
      dialog .dialog-actions {padding:10px 12px;gap:6px}
      dialog .dialog-actions button {font-size:13px;padding:6px 9px}
    }
    dialog :is(button:not(.primary,.danger),select,input,textarea,.file-label) {border-color:var(--st-line)}
    dialog .primary {background:var(--st-blue);border-color:var(--st-blue);border-radius:var(--st-control)}
    #personalSettings .settings-line {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
    #personalSettings .settings-line h3 {margin:0}
    #personalSettings h3 {color:var(--st-ink)}
    #personalSettings .settings-line .inline-actions {gap:14px;align-items:center;margin:0}
    #personalSettings #resetPosition {min-height:30px;font-size:12px;padding:4px 8px;color:var(--st-blue);background:var(--st-tint);border:0}
    #personalSettings #dockHint {flex-basis:100%;color:var(--st-muted);font-size:12px;margin:0}
    #personalSettings .settings-section {border-color:var(--st-line);margin-bottom:12px;padding-bottom:12px}
    #personalSettings .settings-section:last-child{margin:0;padding-bottom:0}
    #personalSettings .workspace-language {background:var(--st-surface);border:0}
    #personalSettings .workspace-language button {min-width:44px;color:var(--st-muted)}
    #personalSettings .workspace-language [aria-pressed=true] {color:var(--st-blue)}
    #toolsPanel {padding:12px}
    #toolsPanel :is(select,button) {border-color:var(--st-line);color:var(--st-ink);background:#fff}
    #toolsPanel select {width:auto;min-width:0;max-width:100%}
    #toolsPanel .filter-toolbar select {width:100%}
    #toolsPanel .filter-toolbar label {min-width:110px;color:var(--st-muted)}
    #toolsPanel .inline-actions {margin:0}
    #toolsPanel .inline-actions button:hover {background:var(--st-tint);color:var(--st-blue)}
    #toolsPanel #summary,#toolsPanel #selectionDetails {color:var(--st-muted);line-height:1.5}
    #toolsPanel #summary {margin-top:9px}
    @media(max-width:370px){
      #personalSettings .dialog-body {padding:12px}
      #personalSettings .settings-nav {margin:8px 10px 0}
      #personalSettings .settings-nav button {font-size:12px}
    }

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

<dialog id="personalEditor" aria-labelledby="personalEditorTitle">
  <div class="dialog-header"><h2 id="personalEditorTitle">编辑表情</h2><button data-close="personalEditor" aria-label="关闭表情编辑">×</button></div>
  <div class="dialog-body metadata-form">
    <label>表情包名称<input id="personalName" maxlength="80"></label>
    <label>搜索关键字<input id="personalKeywords" maxlength="2000" placeholder="用逗号分隔，例如：工作，上班，打工人"></label>
    <label>分组<select id="personalGroup"></select></label>
    <label id="personalNewGroupField" hidden><span id="personalNewGroupLabel">新分组名称</span><input id="personalNewGroupName" maxlength="60"></label>
    <details id="personalFormatOptions"><summary>图片形式</summary>
      <select id="personalAnimation" aria-label="图片形式"><option value="auto">自动识别</option><option value="animated">动图（手动）</option><option value="static">静态图（手动）</option><option value="unknown">未知（手动）</option></select>
      <p id="personalDetectionStatus"></p>
    </details>
    <label id="personalReviewField" class="metadata-choice" hidden><input type="checkbox" id="personalReviewAccept"><span>标记为已复核</span></label>
    <p id="personalEditorStatus" role="status"></p>
  </div>
  <div class="dialog-actions"><button data-close="personalEditor">取消</button><button id="personalSave" class="primary">保存到本机</button></div>
</dialog>
<dialog id="personalSettings" aria-labelledby="personalSettingsTitle">
  <div class="dialog-header"><h2 id="personalSettingsTitle">设置</h2><button data-close="personalSettings" aria-label="关闭个人设置">×</button></div>
  <div class="settings-nav" role="group" aria-label="设置">
    <button data-section="general">通用</button>
    <button data-section="data">数据备份</button>
    <button data-section="about">关于与诊断</button>
  </div>
  <div class="dialog-body">
    <div data-pane="general">
      <section class="settings-section settings-line"><h3>语言</h3>
      <div class="workspace-language" role="group" aria-label="语言"><button data-workspace-locale="zh" aria-pressed="false">中文</button><button data-workspace-locale="en" aria-pressed="false">EN</button></div></section>
      <section class="settings-section" id="seasonSection">
        <div class="scene-title"><h3 id="sceneTitle">四季场景</h3>
          <button type="button" role="switch" aria-checked="true" data-spga-winter-mode="motion" id="sceneMotion"><span>动态效果</span><i aria-hidden="true"></i></button>
        </div>
        <div id="winterSettings" role="group" aria-labelledby="sceneTitle">
          <button type="button" data-spga-winter-mode="auto"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M21 11a9 9 0 1 0-9 10M12 7v5l3 2M18 13q.4 4.6 5 5-4.6.4-5 5-.4-4.6-5-5 4.6-.4 5-5Z"/></svg><span>自动</span></button>
          <button type="button" data-spga-winter-mode="spring"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 16C1 7 12 8 20 3q1 19-13 15M3 21l12-11M9 15l5 .5"/></svg><span>春</span></button>
          <button type="button" data-spga-winter-mode="summer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M7 14a6 6 0 1 1 10 0M12 1v2M2 10h1m18 0h1M4 3l2 2m12 0 2-2M2 17q2.5-2 5 0t5 0 5 0 5 0M2 21q2.5-2 5 0t5 0 5 0 5 0"/></svg><span>夏</span></button>
          <button type="button" data-spga-winter-mode="autumn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 2l2.4 5 3-2-1 6 5-1-1.5 4 2 1-6 3v1l-4-1-4 1v-1l-6-3 2-1-1.5-4 5 1-1-6 3 2Z M12 22v-9"/></svg><span>秋</span></button>
          <button type="button" data-spga-winter-mode="winter"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-1-1-4m12 0-1 4 4 1M3 13l4 1-1 4m12 0-1-4 4-1"/></svg><span>冬</span></button>
          <button type="button" data-spga-winter-mode="newyear"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M2 5q10 9 20 0M5 7v4m7-1v5m7-8v4M7 13a2 2 0 1 1-4 0 2 2 0 1 1 4 0m7 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0m7-4a2 2 0 1 1-4 0 2 2 0 1 1 4 0"/></svg><span>彩灯</span></button>
          <button type="button" data-spga-winter-mode="off"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M6 6l12 12"/></svg><span>关</span></button>
        </div>
        <p id="winterHint" role="status"></p>
      </section>
      <section class="settings-section settings-line"><h3>窗口布局</h3>
        <div class="inline-actions"><button id="dockToggle" role="switch" aria-checked="false" disabled><span>分栏</span><i aria-hidden="true"></i></button><button id="resetPosition" aria-label="重置布局" title="恢复默认分栏、窗口位置和大小">重置布局</button></div>
        <p id="dockHint" hidden>分栏暂不可用，已使用浮窗。</p>
      </section>
    </div>
    <section data-pane="data" hidden>
      <p class="backup-copy">含名称、关键字、分组、图片形式和复核状态。导入仅在本机生效。</p>
      <div class="backup-actions">
        <button type="button" id="personalExport" disabled>导出备份</button>
        <button type="button" id="personalImportButton" title="选择备份或标签文件" disabled>导入文件</button>
        <input id="personalImportFile" type="file" accept=".json,application/json" hidden disabled>
      </div>
      <p id="personalSettingsStatus" role="status"></p><section id="personalImportPanel" hidden><p>已有备注和分组优先保留，可逐条选择使用备份内容。需复核项默认不勾选。</p><label><input id="personalMergeKeywords" type="checkbox" checked> 合并并去重关键词</label><div class="inline-actions"><button id="personalSelectAll">全选（含需复核项）</button><button id="personalSelectSafe">选择无需复核项</button><button id="personalClearImport">清空勾选</button></div><div id="personalImportRows" class="metadata-import-list"></div></section>
    </section>
    <section data-pane="about" hidden>
      <strong id="versionStatus" role="status"></strong>
      <p>每天最多检查一次版本。更新后请保存草稿并刷新 SeaTalk。</p>
      <div class="inline-actions"><a id="updateListing" target="_blank" rel="noopener noreferrer">前往 Greasy Fork</a><button id="skipVersion" hidden>忽略此版本</button><button id="diagnosticsOpen">头像诊断</button></div>
      <div class="helper-credit-row"><button id="helperCredit" class="helper-credit">Yixin.Zhong × Codex 制作</button><a class="helper-github" href="https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper" target="_blank" rel="noopener noreferrer" title="查看 GitHub 项目" aria-label="查看 GitHub 项目"><svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"></path></svg></a></div>
    </section>
  </div>
  <div class="dialog-actions"><button id="personalImportConfirm" class="primary" hidden disabled>确认导入所选设置</button></div>
</dialog>
<dialog id="sendConfirmation" aria-labelledby="sendTitle"><div class="dialog-header"><h2 id="sendTitle">确认发送表情</h2><button id="sendClose" aria-label="关闭发送确认">×</button></div><div class="dialog-body"><p id="sendTarget" class="notice"></p><p id="sendSummary"></p><div id="sendPreview" class="thumb-list"></div><p id="sendStatus" role="status"></p><p>切换会话或账号会停止发送。结果未确认时不会自动重发。</p></div><div class="dialog-actions"><button id="sendCancel">取消</button><div class="right-actions"><button id="sendStop" hidden>停止后续发送</button><button id="sendConfirm" class="primary">确认发送</button></div></div></dialog>
`;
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
  function syncSceneSettings() {
    const html=document.documentElement;
    const selected=html.dataset.spgaSceneMode || 'off';
    const mode=html.dataset.spgaScene;
    for(const button of root.querySelectorAll('#winterSettings button')){
      button.setAttribute('aria-pressed',String(button.dataset.spgaWinterMode===selected));
    }
    const motion=$('#sceneMotion');
    const reduced=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const passive=mode==='newyear' || selected==='off';
    motion.hidden=passive;
    motion.disabled=reduced;
    motion.setAttribute('aria-checked',String(!reduced && !html.hasAttribute('data-spga-scene-still')));
    const scenes={
      spring:ui('柳风纸鸢','Willows & kite'), summer:ui('海风泡泡','Sea bubbles'),
      autumn:ui('金秋枫叶','Maple leaves'), winter:ui('冬日飘雪','Winter snow'),
      newyear:ui('元旦彩灯','New Year lights'),off:ui('已关闭','Off')
    };
    const hint=selected==='auto'?ui('跟随本地时区','Local time')+' · '+scenes[mode]:scenes[mode];
    $('#winterHint').textContent=html.hasAttribute('data-spga-scene-unsaved')
      ? ui('无法保存，仅本页生效。','Could not save. Applies to this tab only.')
      : (hint||'')+(!passive && reduced?ui(' · 系统已减少动态效果',' · Reduce Motion is on'):'');
  }
  window.addEventListener('spga:winter-state',syncSceneSettings);
  function syncChrome() {
    syncSceneSettings();
    paintHelperHeader(chromeBar,language.locale);
    quickView?.updateBar?.();
    const data=document.getElementById('seatalk-personal-gif-avatar-panel')?.dataset || {};
    const latest = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(data.available) ? data.available : '';
    let status=ui('已安装','Installed');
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


  let personalSnapshot = {schema:2,revision:0,items:[],groups:[]}, personalReady = false, personalAccount = null;
  let editorItem = null, editorRevision = 0, personalDraft = null, personalImportGeneration = 0;
  const metadataMessage = code => ({
    METADATA_ACCOUNT_CHANGED: ui('登录账号已变化，未读取或写入其他账号的备注。','The account changed. Notes for other accounts were not accessed.'),
    METADATA_FAVORITE_UNAVAILABLE: ui('请返回收藏列表，核对这张表情是否仍在收藏中。','Return to favorites and check that this sticker is still saved.'),
    METADATA_INVALID: ui('备注文件或字段无效，请检查格式与长度。','The metadata file or fields are invalid. Check the format and length.'),
    METADATA_DUPLICATE: ui('文件包含重复的表情标识，未导入。','The file contains duplicate sticker IDs. Nothing was imported.'),
    METADATA_KEYWORDS_LIMIT: ui('合并后关键词超过 30 个，请取消合并或调整关键词。','Merged keywords exceed 30. Disable merging or edit the keywords.'),
    METADATA_CHANGED: ui('另一窗口已修改备注，请重新打开页面后再操作。','Another window changed the notes. Reload this page before continuing.'),
    METADATA_STORAGE_INVALID: ui('本地备注数据无法读取，已停止写入以保留原数据。','Local notes could not be read. Writes stopped to preserve the existing data.'),
    METADATA_SAVE_FAILED: ui('备注未能保存，请检查油猴状态后重试。','Notes could not be saved. Check Tampermonkey before trying again.'),
  })[code] || ui('备注操作未完成，请刷新后核对。','The notes operation did not complete. Reload and check the result.');
  function personalRecords() { return new Map(personalSnapshot.items.map(row=>[row.gifId,row])); }
  let personalMemberships = new Map();
  function personalGroupNames() { return personalSnapshot.groups.map(group=>group.name); }
  function personalGroupFor(id) { return personalMemberships.get(id) || ''; }
  function previewPersonalOrganization(ids, changes) {
    assertWorkspaceAccount();
    if (!personalReady) throw Error('METADATA_SAVE_FAILED');
    return planPersonalOrganization(personalSnapshot,ids,changes);
  }
  async function savePersonalOrganization(ids,changes,expectedRevision) {
    const plan = previewPersonalOrganization(ids,changes);
    if (plan.revision !== expectedRevision) throw Error('METADATA_CHANGED');
    if (plan.movedCount || plan.nameChangedCount || plan.keywordChangedCount) await savePersonalRows(plan.items,plan.groups);
    return plan;
  }
  function adoptPersonalSnapshot(snapshot) {
    if (snapshot.revision < personalSnapshot.revision) return;
    personalSnapshot = snapshot;
    personalMemberships = groupMemberships(snapshot.groups);
    refreshPersonalLabels();
    quickView?.refreshSettings?.();
  }
  function settingsRequest(kind,rows,groups) {
    assertWorkspaceAccount();
    return requestPersonalSettingsBridge(personalAccount,{kind,revision:personalSnapshot.revision,items:rows,groups});
  }
  function refreshPersonalLabels() {
    const rows = personalRecords();
    for (const item of items) {
      const record = rows.get(item.gifId); item.metadata = record || null;
      item.label = record?.name || item.originalLabel;
      if (record?.name) item.generatedName = null;
    }
    const scroll=$('main').scrollTop; render(); $('main').scrollTop=scroll;
  }
  async function loadPersonalSettings(services) {
    personalAccount=nativeWorkspaceAccountId(services);
    try {
      const snapshot=await settingsRequest('load'); assertWorkspaceAccount();
      personalReady=true;adoptPersonalSnapshot(snapshot);
    } catch(error) {personalReady=false;$('#scanStatus').textContent=metadataMessage(error.message);count();}
  }
  function onPersonalSettingsChanged(event) {
    if (!host.isConnected) {
      window.removeEventListener('spga:personal-settings-changed',onPersonalSettingsChanged);
      return;
    }
    let change;
    try { change=JSON.parse(event.detail); } catch (_) { return; }
    if (!change || change.account !== personalAccount || !Number.isSafeInteger(change.revision)) return;
    const revision = change.revision;
    setTimeout(async()=>{
      if (!host.isConnected || !personalReady || revision <= personalSnapshot.revision) return;
      try {
        const fresh=await settingsRequest('load'); assertWorkspaceAccount();
        if (fresh.revision > personalSnapshot.revision) adoptPersonalSnapshot(fresh);
      } catch (_) { /* Account and revision are checked again on every action. */ }
    },0);
  }
  window.addEventListener('spga:personal-settings-changed',onPersonalSettingsChanged);
  async function savePersonalRows(rows,groups = personalSnapshot.groups) {
    if (!personalReady || metadataSaving) throw Error('METADATA_SAVE_FAILED');
    assertWorkspaceAccount(); const normalized=normalizePersonalRows(rows);
    metadataSaving=true;count();
    try {
      const snapshot=await settingsRequest('save',normalized,groups);assertWorkspaceAccount();
      adoptPersonalSnapshot(snapshot);return snapshot;
    } finally {metadataSaving=false;count();}
  }
  function refreshPersonalGroupChoices(selectedValue = $('#personalGroup').value) {
    populateOrganizationGroups($('#personalGroup'), personalGroupNames(), selectedValue, {includeKeep:false});
  }
  function updatePersonalGroupField() {
    const creating = $('#personalGroup').value === 'new';
    const name = $('#personalNewGroupName');
    $('#personalNewGroupField').hidden = !creating;
    name.required = creating;
    const missing = creating && !name.value.trim();
    $('#personalEditorStatus').textContent = missing ? ui('输入新分组名称。','Enter a name for the new group.') : '';
    $('#personalSave').disabled = metadataSaving || missing;
  }
  $('#personalGroup').onchange = () => {
    updatePersonalGroupField();
    if ($('#personalGroup').value === 'new') $('#personalNewGroupName').focus();
  };
  $('#personalNewGroupName').oninput = updatePersonalGroupField;
  function openPersonalEditor(item) {
    if (busy() || !personalReady || root.querySelector('dialog[open]')) return;
    try { assertWorkspaceAccount(); } catch (_) { $('#scanStatus').textContent = metadataMessage('METADATA_ACCOUNT_CHANGED'); return; }
    editorItem = item;
    editorRevision = personalSnapshot.revision;
    const record = personalRecords().get(item.gifId), group = personalGroupFor(item.gifId);
    const name = $('#personalName'), keywords = $('#personalKeywords');
    name.value = record?.name || '';
    name.placeholder = item.originalLabel || item.label || '';
    keywords.value = keywords.defaultValue = (record?.keywords || []).join(', ');
    $('#personalNewGroupName').value = '';
    refreshPersonalGroupChoices(group ? 'saved:' + group : 'ungrouped');
    updatePersonalGroupField();
    $('#personalFormatOptions').open = false;
    $('#personalAnimation').value = record?.animationOverride || 'auto';
    $('#personalDetectionStatus').textContent = ui('自动检测：','Automatic detection: ') + detectionText(item);
    $('#personalReviewField').hidden = !record?.needsReview;
    $('#personalReviewAccept').checked = false;
    if (openDialog($('#personalEditor'))) name.focus();
  }
  $('#personalEditor').addEventListener('cancel', event => { if (metadataSaving) event.preventDefault(); });
  $('#personalEditor').addEventListener('close', () => { if (!$('#personalEditor').open) editorItem = null; });
  $('#personalSave').onclick = async () => {
    if (!editorItem || !$('#personalEditor').open || $('#personalSave').disabled || metadataSaving) return;
    try {
      assertWorkspaceAccount();
      if (editorRevision !== personalSnapshot.revision) throw Error('METADATA_CHANGED');
      const id = editorItem.gifId;
      const stored = favoritesSyncServices?.store?.getState?.()?.messages?.customStickers;
      const favorites = Array.isArray(stored) ? stored : liveSource(false).list;
      if (editorItem.deleted || !favorites.some(entry => entry?.id === id || entry?.url === id)) throw Error('METADATA_FAVORITE_UNAVAILABLE');
      const select = $('#personalGroup'), group = readOrganizationGroup(select, $('#personalNewGroupName'));
      if (select.value === 'new' && !group) { updatePersonalGroupField(); return; }
      const plan = previewPersonalOrganization([id], {group});
      const records = personalRecords(), field = $('#personalKeywords');
      const keywords = field.value === field.defaultValue ? (records.get(id)?.keywords || []) : splitPersonalKeywords(field.value);
      const edited = applyPersonalRecordEdit(records,id,{
        name:$('#personalName').value, keywords, animationOverride:$('#personalAnimation').value, acceptReview:$('#personalReviewAccept').checked
      });
      if (edited || plan.movedCount) await savePersonalRows([...records.values()], plan.groups);
      closeDialog($('#personalEditor'));
      if (edited || plan.movedCount) notifyAction(ui('表情设置已保存。','Sticker settings saved.'));
    } catch (error) {
      $('#personalEditorStatus').textContent = metadataMessage(error.message);
    }
  };
  function downloadMetadata(text,filename) {
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download=filename;try { document.body.append(link); link.click(); } finally { link.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000); }
  }
  function openSettings(section='general'){
    if(busy() || root.querySelector('dialog[open]'))return;
    if(host.dataset.open!=='true') {
      host.dataset.overlay='true';host.style.display='';
    }
    selectSettingsPane(section);
    syncChrome();
    $('#personalSettingsStatus').textContent=personalReady && workspaceAccountState === 'ready' ? ui(`已为 ${personalSnapshot.items.length} 张表情保存设置，共有 ${personalSnapshot.groups.length} 个分组。`,`Settings saved for ${personalSnapshot.items.length} stickers. Groups: ${personalSnapshot.groups.length}.`) : ui('个人数据暂不可用。你仍可调整语言和窗口布局。','Personal data is unavailable. You can still adjust the language and window layout.');
    if (openDialog($('#personalSettings'))) {
      $('#personalSettings [aria-pressed=true][data-section]').focus();
      updatePersonalImportCount();
    }
  }
  $('#personalExport').insertAdjacentHTML('afterbegin',stickerIcon('download'));
  $('#personalImportButton').insertAdjacentHTML('afterbegin',stickerIcon('openFile'));
  $('#personalImportButton').onclick=()=>$('#personalImportFile').click();
  $('#personalExport').onclick=()=>{
    try{assertWorkspaceAccount();
      const filename='seatalk-personal-settings-'+new Date().toISOString().slice(0,10)+'.json';
      downloadMetadata(exportPersonalSettings(personalSnapshot.items,new Date().toISOString(),personalSnapshot.groups),filename);
      $('#personalSettingsStatus').textContent=ui(`已请求下载备份。请在浏览器下载记录中查看 ${filename}。`,`Backup download requested. Look for ${filename} in your browser downloads.`);
      notifyAction($('#personalSettingsStatus').textContent);
    }
    catch(error){$('#personalSettingsStatus').textContent=metadataMessage(error.message);notifyAction($('#personalSettingsStatus').textContent,'error');}
  };
  const importedFormatText = value => ({animated:ui('动图（手动）','Animated (manual)'),static:ui('静态图（手动）','Still image (manual)'),unknown:ui('未知（手动）','Unknown (manual)')})[value];
  function updatePersonalImportCount() {
    $('#personalImportConfirm').hidden=$('[data-pane=data]').hidden || $('#personalImportPanel').hidden;
    const count=personalDraft?.rows.filter(row=>row.check.checked).length || 0;
    $('#personalImportConfirm').disabled=!count || metadataSaving;
    if(personalDraft)$('#personalSettingsStatus').textContent=ui(`文件共 ${personalDraft.rows.length} 项，已选 ${count} 项；${personalDraft.reviewCount} 项需复核。`,`File: ${personalDraft.rows.length} entries; ${count} selected; ${personalDraft.reviewCount} need review.`);
  }
  $('#personalImportFile').onchange=async()=>{
    if(metadataSaving)return;const generation=++personalImportGeneration;
    const file=$('#personalImportFile').files?.[0];
    $('#personalImportFile').value=''; // Allow retrying the same file after a correction.
    personalDraft=null;$('#personalImportRows').replaceChildren();$('#personalImportPanel').hidden=true;$('#personalImportConfirm').disabled=true;
    $('#personalImportConfirm').hidden=true;
    if(!file)return;
    try{
      assertWorkspaceAccount();
      const parsed=await readPersonalImportFile(file);assertWorkspaceAccount();if(generation!==personalImportGeneration)return;
      const rows = [], localLabels = new Map(items.map(item=>[item.gifId,item.label]));
      let reviewCount = 0;
      const fragment = document.createDocumentFragment();
      for (const entry of personalBackupEntries(parsed,personalSnapshot)) {
        const {record,group,localRecord,localGroup,gifId} = entry;
        const line=document.createElement('div');line.className='metadata-import-row';
        const check=document.createElement('input');check.type='checkbox';check.checked=!entry.needsReview;
        const label=document.createElement('label'),name=document.createElement('span');label.append(check,name);
        const detail=document.createElement('p'),mode=document.createElement('select');
        const keep=document.createElement('option'),replace=document.createElement('option');
        keep.value='keep';replace.value='replace';mode.append(keep,replace);
        mode.disabled=!entry.hasConflict;mode.value=entry.hasConflict?'keep':'replace';check.onchange=updatePersonalImportCount;
        const refreshCopy=()=>{
          const title=record?.name || localLabels.get(gifId) || localRecord?.name || (gifId ? ui('表情 ','Sticker ')+gifId.slice(-8) : group);
          name.textContent=title;
          check.setAttribute('aria-label',ui('导入 ','Import ')+title);mode.setAttribute('aria-label',ui('冲突处理 ','Conflict policy for ')+title);
          keep.textContent=ui('保留本机设置','Keep local settings');replace.textContent=ui('使用导入设置','Use imported settings');
          const fields=[];
          if(record) {
            if(record.name) fields.push(ui('本机：','Local: ')+(localRecord?.name || ui('无名称','No name'))+' → '+record.name);
            if(record.keywords.length) fields.push(record.keywords.join(', '));
            if(record.animationOverride) fields.push(ui('图片形式：','Image format: ')+importedFormatText(record.animationOverride));
            if(record.needsReview) fields.push(tr('需复核'));
          }
          if(group) fields.push(gifId ? ui('分组：','Group: ')+(localGroup || ui('未分组','Ungrouped'))+' → '+group : ui('空分组','Empty group'));
          detail.textContent=fields.join(' · ');
        };
        refreshCopy();line.append(label,detail,mode);fragment.append(line);
        rows.push({...entry,row:{gifId,needsReview:entry.needsReview},check,mode,refreshCopy});
        if(entry.needsReview)reviewCount++;
      }
      $('#personalImportRows').append(fragment);
      personalDraft={rows,reviewCount,revision:personalSnapshot.revision};$('#personalImportPanel').hidden=false;updatePersonalImportCount();
    }catch(error){if(generation===personalImportGeneration)$('#personalSettingsStatus').textContent=metadataMessage(error.message);}
  };
  $('#personalSelectAll').onclick=()=>{if(metadataSaving)return;personalDraft?.rows.forEach(row=>row.check.checked=true);updatePersonalImportCount();};
  $('#personalSelectSafe').onclick=()=>{personalDraft?.rows.forEach(row=>row.check.checked=!row.row.needsReview);updatePersonalImportCount();};
  $('#personalClearImport').onclick=()=>{personalDraft?.rows.forEach(row=>row.check.checked=false);updatePersonalImportCount();};
  $('#personalImportConfirm').onclick=async()=>{
    if(!personalDraft || metadataSaving)return;
    try{
      assertWorkspaceAccount();if(personalDraft.revision!==personalSnapshot.revision)throw Error('METADATA_CHANGED');
      const selected=personalDraft.rows.filter(entry=>entry.check.checked).map(entry=>({...entry,replace:entry.mode.value==='replace'}));
      if(!selected.length)return;
      const merged=mergePersonalBackup(personalSnapshot,selected,$('#personalMergeKeywords').checked);
      const count=selected.length;
      $('#personalImportConfirm').disabled=true;await savePersonalRows(merged.items,merged.groups);personalDraft=null;$('#personalImportPanel').hidden=true;$('#personalImportRows').replaceChildren();
      $('#personalSettingsStatus').textContent=ui(`已恢复 ${count} 项个人设置。`,`Restored ${count} personal settings entries.`);notifyAction($('#personalSettingsStatus').textContent);
    }catch(error){$('#personalSettingsStatus').textContent=metadataMessage(error.message);notifyAction($('#personalSettingsStatus').textContent,'error');}
    finally{updatePersonalImportCount();}
  };

  function showSelectionDetails(selected) {
    const details = $('#selectionDetails');
    details.hidden = selected.length !== 1;
    if (details.hidden) return;
    const item = selected[0];
    const form = ({animated:tr('动图'),static:tr('静态图'),unknown:tr('未知')})[effectiveAnimation(item)];
    const noteState = item.metadata?.needsReview ? tr('需复核') : item.metadata ? tr('已备注') : tr('未备注');
    const manual = item.metadata?.animationOverride && item.metadata.animationOverride !== 'auto';
    const fields = manual
      ? [form + ui('（手动）',' (manual)'), noteState, ui('检测：','Detected: ') + detectionText(item)]
      : [noteState, detectionText(item)];
    details.textContent = [ui('已选','Selected'), ...fields].join(' · ');
  }
  function renderGroupTabs() {
    const active = activeItems(), names = personalGroupNames();
    if (activeGroup && !names.includes(activeGroup)) activeGroup = '';
    const search = $('#search');
    const groupLabel = activeGroup || tr('未分组');
    let scope = activeGroup === null ? ui('搜索全部收藏','Search all favorites')
      : ui('在「' + groupLabel + '」中搜索','Search in ' + groupLabel);
    if ($('#filter').value === 'selected') {
      scope = activeGroup === null ? ui('搜索已选表情','Search selected stickers')
        : ui('搜索「' + groupLabel + '」中的已选表情','Search selected stickers in ' + groupLabel);
    }
    search.placeholder = scope;
    search.setAttribute('aria-label', scope);
    fillGroupTabs($('#allGroups'), $('#groupStrip'), active, names, activeGroup, chooseGroup);
  }
  function fillGroupTabs(all, strip, rows, names, selectedGroup, onChoose) {
    const counts = new Map();
    for (const item of rows) {
      const group = personalGroupFor(item.gifId);
      counts.set(group, (counts.get(group) || 0) + 1);
    }
    all.querySelector('span').textContent = tr('全部') + ' (' + rows.length + ')';
    all.setAttribute('aria-pressed', String(selectedGroup === null));
    const focused = strip.contains(strip.getRootNode().activeElement) ? strip.getRootNode().activeElement.value : null;
    const scrollLeft = strip.scrollLeft;
    const fragment = document.createDocumentFragment();
    for (const group of ['', ...names]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.value = group;
      const label = group || tr('未分组'), total = counts.get(group) || 0;
      button.textContent = label + ' (' + total + ')';
      button.title = button.textContent;
      button.setAttribute('aria-pressed', String(group === selectedGroup));
      button.onclick = () => onChoose(group);
      fragment.append(button);
    }
    strip.replaceChildren(fragment);
    strip.scrollLeft = scrollLeft;
    if (focused !== null) [...strip.children].find(button=>button.value === focused)?.focus({preventScroll:true});
  }
  function chooseGroup(group) {
    if (busy()) return;
    activeGroup = group; selectionAnchor = null;
    if (selectedView) { selectedView = null; $('#filter').value = 'all'; }
    page = 0; render();
    $('#groupTabs [aria-pressed=true]')?.focus({preventScroll:true});
  }
  $('#allGroups').onclick = () => chooseGroup(null);
  function keepGroupFocusVisible(event) {
    const strip = event.currentTarget, button = event.target;
    if (!button.matches('button:focus-visible')) return;
    const bounds = strip.getBoundingClientRect(), tab = button.getBoundingClientRect();
    const inset = 4; // Keep the keyboard focus ring within the scrollable strip.
    if (tab.left < bounds.left + inset) strip.scrollLeft += tab.left - bounds.left - inset;
    else if (tab.right > bounds.right - inset) strip.scrollLeft += tab.right - bounds.right + inset;
  }
  $('#groupStrip').addEventListener('focusin', keepGroupFocusVisible);
  const activeFilters = $('#activeFilters');
  const filterIndicators = ['animation', 'metadataFilter', 'detectionFilter', 'filter'].map(id => {
    const control = $('#' + id), chip = document.createElement('button'), label = document.createElement('span');
    chip.type = 'button';
    chip.dataset.filterId = id;
    chip.innerHTML = stickerIcon('x');
    chip.prepend(label);
    chip.onclick = () => {
      if (busy()) return;
      if (id === 'filter' && selectedView) $('#viewSelected').click();
      else {
        control.value = 'all';
        control.dispatchEvent(new Event('change'));
      }
      (activeFilters.firstElementChild || $('#toolsToggle')).focus({preventScroll:true});
    };
    return {control, chip, label};
  });
  function renderActiveFilters() {
    for (const {control, chip, label} of filterIndicators) {
      if (control.value === 'all') { chip.remove(); continue; }
      const value = control.selectedOptions[0].label;
      label.textContent = value;
      const category = control.getAttribute('aria-label');
      const action = control.id === 'filter' && selectedView ? tr('返回筛选') :
        ui('移除' + category + '筛选「' + value + '」', 'Remove filter (' + category + ' · ' + value + ')');
      chip.title = action;
      chip.setAttribute('aria-label', action);
      if (!chip.isConnected) activeFilters.append(chip);
    }
    const total = activeFilters.childElementCount, badge = $('#toolsCount'), toggle = $('#toolsToggle');
    activeFilters.hidden = badge.hidden = total === 0;
    badge.textContent = total ? String(total) : '';
    const description = total ? ui('工具，' + total + ' 项筛选生效', 'Tools · ' + total + (total === 1 ? ' active filter' : ' active filters')) : tr('工具');
    toggle.title = description;
    toggle.setAttribute('aria-label', description);
  }
  function styleSelection(card, selected) {
    card.classList.toggle('chosen', selected);
    card.setAttribute('aria-pressed', String(selected));
  }
  function commitSelection(ids) {
    for (const item of items) item.selected = !item.deleted && ids.has(item.gifId);
    if ($('#filter').value === 'selected') {
      const scroll = $('main').scrollTop; render(); $('main').scrollTop = scroll;
    } else {
      for (const card of $('.grid').children) styleSelection(card, ids.has(card.dataset.id));
      count();
    }
  }
  function chooseCard(item, event) {
    if (busy()) return;
    const toggle = event.ctrlKey || event.metaKey;
    const ids = toggle ? new Set(selection().map(sticker => sticker.gifId)) : new Set();
    if (event.shiftKey && selectionAnchor) {
      const order = filtered().map(sticker => sticker.gifId);
      const start = order.indexOf(selectionAnchor), end = order.indexOf(item.gifId);
      if (start >= 0 && end >= 0) {
        for (const id of order.slice(Math.min(start,end), Math.max(start,end) + 1)) ids.add(id);
        commitSelection(ids); return;
      }
    }
    if (toggle && ids.has(item.gifId)) ids.delete(item.gifId);
    else ids.add(item.gifId);
    selectionAnchor = item.gifId;
    commitSelection(ids);
  }
  const scroller = $('main');
  function updateBand() {
    const band = rubberBand;
    if (!band) return;
    const rect = scroller.getBoundingClientRect();
    const x = Math.min(rect.width, Math.max(0, band.clientX - rect.left)) + scroller.scrollLeft;
    const y = Math.min(rect.height, Math.max(0, band.clientY - rect.top)) + scroller.scrollTop;
    if (!band.started && Math.hypot(x - band.x, y - band.y) < 4) return;
    band.started = true;
    const left = Math.min(x, band.x), right = Math.max(x, band.x);
    const top = Math.min(y, band.y), bottom = Math.max(y, band.y);
    const overlay = $('#rubberBand'); overlay.hidden = false;
    Object.assign(overlay.style, {left:left+'px',top:top+'px',width:(right-left)+'px',height:(bottom-top)+'px'});
    const ids = new Set(band.base);
    for (const row of band.cards) {
      if (row.right > left && row.left < right && row.bottom > top && row.top < bottom) ids.add(row.card.dataset.id);
      styleSelection(row.card, ids.has(row.card.dataset.id));
    }
    band.ids = ids;
  }
  function updateEdgeScroll() {
    const band = rubberBand;
    if (!band || band.frame || !band.started) return;
    const rect = scroller.getBoundingClientRect();
    const speed = band.clientY > rect.bottom - 20 ? 12 : band.clientY < rect.top + 20 ? -12 : 0;
    if (!speed || (speed > 0 ? scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight : scroller.scrollTop <= 0)) return;
    band.frame = requestAnimationFrame(() => {
      band.frame = 0; scroller.scrollTop += speed; updateBand(); updateEdgeScroll();
    });
  }
  scroller.addEventListener('pointerdown', event => {
    if (busy() || rubberBand || event.button !== 0 || event.pointerType === 'touch' ||
        (event.target !== scroller && event.target !== $('.grid'))) return;
    const rect = scroller.getBoundingClientRect();
    if (event.clientX >= rect.left + scroller.clientWidth || event.clientY >= rect.top + scroller.clientHeight) return;
    const offsetX = scroller.scrollLeft - rect.left, offsetY = scroller.scrollTop - rect.top;
    const base = event.shiftKey ? new Set(selection().map(item => item.gifId)) : new Set();
    const cards = Array.from($('.grid').children, card => {
      const bounds = card.getBoundingClientRect();
      return {card,left:bounds.left+offsetX,right:bounds.right+offsetX,top:bounds.top+offsetY,bottom:bounds.bottom+offsetY};
    });
    rubberBand = {pointerId:event.pointerId,x:event.clientX+offsetX,y:event.clientY+offsetY,
      clientX:event.clientX,clientY:event.clientY,cards,base,ids:base,frame:0,started:false};
    scroller.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  scroller.addEventListener('pointermove', event => {
    if (!rubberBand || rubberBand.pointerId !== event.pointerId) return;
    rubberBand.clientX = event.clientX; rubberBand.clientY = event.clientY;
    updateBand(); updateEdgeScroll();
  });
  scroller.addEventListener('scroll', updateBand, {passive:true});
  function finishBand(commit) {
    const band = rubberBand;
    if (!band) return;
    rubberBand = null;
    cancelAnimationFrame(band.frame); $('#rubberBand').hidden = true;
    if (scroller.hasPointerCapture(band.pointerId)) scroller.releasePointerCapture(band.pointerId);
    if (commit && !busy()) {
      selectionAnchor = null; commitSelection(band.ids);
    } else {
      const ids = new Set(selection().map(item => item.gifId));
      for (const card of $('.grid').children) styleSelection(card, ids.has(card.dataset.id));
    }
  }
  scroller.addEventListener('pointerup', event => {
    if (!rubberBand || rubberBand.pointerId !== event.pointerId) return;
    rubberBand.clientX = event.clientX; rubberBand.clientY = event.clientY;
    updateBand(); finishBand(true);
  });
  for (const type of ['pointercancel','lostpointercapture']) scroller.addEventListener(type, event => {
    if (rubberBand?.pointerId === event.pointerId) finishBand(false);
  });
  host.addEventListener('keydown', event => {
    if (event.key === 'Escape' && rubberBand) { event.stopImmediatePropagation(); finishBand(false); }
  }, {capture:true});

  $('#previewSelected').onclick = () => {
    const selected = selection();
    if (busy() || selected.length !== 1) return;
    zoomItem = selected[0]; $('#zoom img').src = zoomItem.url; $('#zoom p').textContent = zoomItem.label;
    count(); openDialog($('#zoom'));
  };
  $('#editSelected').onclick = () => {
    const selected = selection();
    if (selected.length === 1) openPersonalEditor(selected[0]);
  };
  function populateOrganizationGroups(select, groupNames, selectedValue = '', {includeKeep = true} = {}) {
    select.replaceChildren(new Option(tr('未分组'), 'ungrouped'));
    if (includeKeep) select.prepend(new Option(ui('保持当前分组','Keep current group'), ''));
    if (groupNames.length) {
      const existing = document.createElement('optgroup');
      existing.label = ui('已有分组','Existing groups');
      for (const name of groupNames) existing.append(new Option(name, 'saved:' + name));
      select.append(existing);
    }
    select.append(new Option(ui('新建分组…','Create group…'), 'new'));
    select.value = selectedValue;
    if (select.selectedIndex < 0) select.selectedIndex = 0;
  }
  function readOrganizationGroup(select, newNameInput) {
    if (select.value === 'new') return newNameInput.value.trim();
    if (select.value === 'ungrouped') return '';
    if (select.value.startsWith('saved:')) return select.value.slice(6);
    return undefined;
  }
  function populateGroupChoices(keep = false) {
    const select = $('#organizeGroup');
    populateOrganizationGroups(select, personalGroupNames(), keep ? select.value : '');
    $('#newGroupLabel').hidden = select.value !== 'new';
  }
  function organizationChanges() {
    const changes = {name:$('#batchName').value.trim(), keywords:splitPersonalKeywords($('#batchKeywords').value)};
    const group = readOrganizationGroup($('#organizeGroup'), $('#newGroupName'));
    if (group !== undefined) changes.group = group;
    return changes;
  }
  function organizationImpactMetric(label, value, total) {
    const metric = document.createElement('span'), number = document.createElement('strong');
    metric.className = 'impact-metric';
    number.textContent = String(value);
    metric.append(label + ' ', number);
    if (total) {
      const track = document.createElement('span'), fill = document.createElement('span');
      track.className = 'impact-track';
      track.setAttribute('aria-hidden', 'true');
      fill.style.width = (100 * value / total) + '%';
      track.append(fill);
      metric.append(track);
    }
    return metric;
  }
  function refreshOrganizationImpact() {
    const apply = $('#organizeApply'); apply.disabled = true;
    const impact = $('#organizeImpact');
    impact.dataset.overwrite = 'false';
    apply.textContent = tr('保存整理');
    if (!organizationDraft) return;
    $('#newGroupLabel').hidden = $('#organizeGroup').value !== 'new';
    $('#organizeError').textContent = '';
    try {
      const changes = organizationChanges();
      if ($('#organizeGroup').value === 'new' && !changes.group) {
        impact.textContent = ui('输入新分组名称。','Enter a name for the new group.');
        return;
      }
      const preview = previewPersonalOrganization(organizationDraft.ids, changes);
      if (preview.revision !== organizationDraft.revision) throw Error('METADATA_CHANGED');
      const {selectedCount,movedCount,nameChangedCount,nameOverwriteCount,keywordChangedCount} = preview;
      impact.dataset.overwrite = String(nameOverwriteCount > 0);
      const metrics = [organizationImpactMetric(ui('已选','Selected'), selectedCount)];
      if (changes.name) metrics.push(organizationImpactMetric(ui('改名','Rename'), nameChangedCount, selectedCount));
      if ('group' in changes) metrics.push(organizationImpactMetric(ui('移组','Move'), movedCount, selectedCount));
      if (changes.keywords.length) metrics.push(organizationImpactMetric(ui('加关键字','Add keywords'), keywordChangedCount, selectedCount));
      if (nameOverwriteCount) {
        const warning = document.createElement('span');
        warning.className = 'impact-warning';
        warning.textContent = ui('将覆盖 ' + nameOverwriteCount + ' 个自定义名称',
          'Will replace ' + nameOverwriteCount + (nameOverwriteCount === 1 ? ' custom name' : ' custom names'));
        metrics.push(warning);
        apply.textContent = ui('确认覆盖并保存','Confirm replacement and save');
      } else if (!(nameChangedCount || movedCount || keywordChangedCount)) {
        apply.textContent = ui('完成','Done');
      }
      impact.replaceChildren(...metrics);
      apply.disabled = busy() || !selectedCount;
    } catch (error) {
      impact.replaceChildren();
      $('#organizeError').textContent = metadataMessage(error.message);
    }
  }
  $('#organizeSelected').onclick = () => {
    if (busy() || !personalReady || !selection().length || root.querySelector('dialog[open]')) return;
    try { assertWorkspaceAccount(); } catch (error) { notifyAction(metadataMessage(error.message),'error'); return; }
    const ids = selection().map(item => item.gifId);
    organizationDraft = {ids, revision:personalSnapshot.revision};
    $('#batchName').value = $('#batchKeywords').value = $('#newGroupName').value = '';
    populateGroupChoices(); refreshOrganizationImpact();
    if (openDialog($('#organizeDialog'))) $('#batchName').focus();
  };
  $('#organizeGroup').onchange = () => {
    refreshOrganizationImpact();
    if ($('#organizeGroup').value === 'new') $('#newGroupName').focus();
  };
  $('#newGroupName').oninput = $('#batchName').oninput = $('#batchKeywords').oninput = refreshOrganizationImpact;
  $('#organizeDialog').addEventListener('cancel', event => { if (metadataSaving) event.preventDefault(); });
  $('#organizeDialog').addEventListener('close', () => { if (!$('#organizeDialog').open) organizationDraft = null; });
  $('#organizeApply').onclick = async () => {
    if (busy() || !organizationDraft || !$('#organizeDialog').open || $('#organizeApply').disabled) return;
    refreshOrganizationImpact();
    if ($('#organizeApply').disabled) return;
    $('#organizeApply').disabled = true;
    try {
      const result = await savePersonalOrganization(organizationDraft.ids,organizationChanges(),organizationDraft.revision);
      closeDialog($('#organizeDialog'));
      const summary = [];
      if (result.nameChangedCount) summary.push(ui(result.nameChangedCount + ' 张已改名', result.nameChangedCount + ' renamed'));
      if (result.movedCount) summary.push(ui(result.movedCount + ' 张已移动', result.movedCount + ' moved'));
      if (result.keywordChangedCount) summary.push(ui(result.keywordChangedCount + ' 张已添加关键字', 'Keywords added to ' + result.keywordChangedCount));
      if (summary.length) notifyAction(summary.join(ui('，', ', ')) + ui('。', '.'));
      else notifyAction(ui('已保留所选表情的原设置。','Kept settings for the selected stickers.'));
    } catch (error) {
      $('#organizeError').textContent = metadataMessage(error.message);
      $('#organizeApply').disabled = error.message === 'METADATA_CHANGED';
    }
  };


  let sendDraft=null,sendStopped=false,sendUncertain=false,sendMonitor=null,sendPrepareGeneration=0;
  const sendMessage = code => ({
    SEND_TARGET_UNAVAILABLE:ui('无法核对当前普通会话。请打开单聊或群聊；话题窗口暂不支持发送。','The current conversation could not be verified. Open a direct or group chat; threads are not supported.'),
    SEND_TARGET_CHANGED:ui('账号或目标会话已变化，本次发送已停止。','The account or target conversation changed. This send was stopped.'),
    SEND_SELECTION_INVALID:ui('请选择 1–100 个当前收藏中的表情。','Select 1–100 stickers from your current favorites.'),
    SEND_SERVICE_UNAVAILABLE:ui('当前页面未识别到原生发送入口，请刷新后重试。','The native sticker sender is unavailable. Reload and try again.'),
    SEND_PREVIEW_FAILED:ui('表情预览未能就绪，未发送此表情。','The sticker preview is not ready. This sticker was not sent.'),
    SEND_FAILED:ui('SeaTalk 显示发送失败，已停止后续发送。','SeaTalk reported a send failure. Later sends stopped.'),
    SEND_UNCONFIRMED:ui('发送结果尚未确认，已停止。请核对聊天记录，刷新前不会再次发送。','Sending is unconfirmed and has stopped. Check the conversation. Further sends are disabled until reload.'),
  })[code] || ui('发送流程已停止，请核对聊天记录后再操作。','Sending stopped. Check the conversation before continuing.');
  function stopSendMonitor(){if(sendMonitor){sendMonitor();sendMonitor=null;}}
  function visibleSendEditor(){const editors=[...document.querySelectorAll('.messages-message-editor')].filter(node=>node.getClientRects().length);return editors.length===1;}
  function guardSend(draft){
    if(!draft || draft.invalid)throw Error('SEND_TARGET_CHANGED');
    try{
      assertWorkspaceAccount();
      if(nativeWorkspaceAccountId(draft.services)!==draft.account || !sameStickerSendTarget(draft.target,currentStickerSendTarget(draft.services,visibleSendEditor())))throw Error();
      const stored=draft.services.store.getState()?.messages?.customStickers;
      const list=Array.isArray(stored)?stored:liveSource(false).list;
      if(!draft.items.every(item=>list.some(row=>row.id===item.gifId || row.url===item.gifId)))throw Error();
    }catch(_){draft.invalid=true;throw Error('SEND_TARGET_CHANGED');}
  }
  async function openStickerSend(selected){
    if(busy() || sendUncertain || !selected.length)return;
    if(root.querySelector('dialog[open]') && !$('#zoom').open)return;
    if($('#zoom').open)closeDialog($('#zoom'));
    const generation=++sendPrepareGeneration;sendPreparing=true;count();
    try{
      assertWorkspaceAccount();
      const services=await discoverShareServices();
      if (nativeWorkspaceAccountId(services)!==assertWorkspaceAccount()) throw Error('ACCOUNT_CHANGED');
      if(generation!==sendPrepareGeneration || host.dataset.open!=='true')return;
      if(typeof services.sendSticker!=='function' || typeof services.store.subscribe!=='function')throw Error('SEND_SERVICE_UNAVAILABLE');
      const target=currentStickerSendTarget(services,visibleSendEditor());
      sendDraft={services,target,account:nativeWorkspaceAccountId(services),items:selected.map(item=>Object.freeze({gifId:item.gifId,url:item.url,label:item.label})),invalid:false};
      if(sendDraft.items.length>100)throw Error('SEND_SELECTION_INVALID');guardSend(sendDraft);
      $('#sendTarget').textContent=ui('发送到：','Send to: ')+target.name;
      $('#sendSummary').textContent=ui(`即将逐条发送 ${selected.length} 张表情，请核对。`,`Check the chat and ${selected.length===1?'sticker':selected.length+' stickers'} before sending.`);
      $('#sendStatus').textContent='';$('#sendPreview').replaceChildren();$('#sendConfirm').disabled=false;$('#sendStop').hidden=true;
      for(const item of sendDraft.items){const img=document.createElement('img');img.src=item.url;img.alt=item.label;img.referrerPolicy='no-referrer';$('#sendPreview').append(img);}
      if(!openDialog($('#sendConfirmation')))return;
      const watch=()=>{try{guardSend(sendDraft);}catch(_){$('#sendConfirm').disabled=true;$('#sendStatus').textContent=sendMessage('SEND_TARGET_CHANGED');}};
      const unsubscribe=services.store.subscribe(watch),timer=setInterval(watch,300);
      sendMonitor=()=>{clearInterval(timer);unsubscribe();};$('#sendCancel').focus();
    } catch (error) {
      const message = error.message?.startsWith('SEND_') ? sendMessage(error.message) : favoritesServiceMessage(error.message);
      $('#scanStatus').textContent = message;
      notifyAction(message,'error');
    }
    finally{sendPreparing=false;count();}
  }
  function closeSend(){if(sendingBusy){sendStopped=true;$('#sendStatus').textContent=ui('等待当前发送结果后停止。','Waiting for the current send result before stopping.');return;}stopSendMonitor();closeDialog($('#sendConfirmation'));}
  $('#sendSelected').onclick=()=>openStickerSend(selection());
  $('#sendZoom').onclick=()=>{if(zoomItem)openStickerSend([zoomItem]);};
  $('#sendClose').onclick=$('#sendCancel').onclick=closeSend;
  $('#sendStop').onclick=()=>{sendStopped=true;$('#sendStatus').textContent=ui('等待当前发送结果后停止。','Waiting for the current send result before stopping.');};
  $('#sendConfirmation').addEventListener('cancel',event=>{if(sendingBusy){event.preventDefault();closeSend();}});
  $('#sendConfirmation').addEventListener('close',()=>{if(!$('#sendConfirmation').open)stopSendMonitor();});
  async function transmitStickerDraft(draft, {stopped, beforeIssue = () => {}, progress}) {
    let issued = 0, completed = 0;
    try {
      return await sendSelectedStickers(draft.items,{
        guard:()=>guardSend(draft),stopped,pause:ms=>new Promise(resolve=>setTimeout(resolve,ms)),
        preview:async item=>{
          if(globalThis.__SPGA_TEST_MODE__===true && draft.services.previewDimensions)return draft.services.previewDimensions(item);
          const img=new Image();img.referrerPolicy='no-referrer';img.src=validPreviewUrl(draft.services.fileUrl,item.gifId);
          let timer;try{await Promise.race([img.decode(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('SEND_PREVIEW_FAILED')),10000);})]);return {width:img.naturalWidth,height:img.naturalHeight};}
          catch(_){throw Error('SEND_PREVIEW_FAILED');}finally{clearTimeout(timer);}
        },
        send:(item,dimensions)=>{
          guardSend(draft);beforeIssue();const ticket={before:new Set(Object.values(draft.services.store.getState().messages.messages||{}).map(message=>String(message.cid))),cid:null,rejected:false};
          issued++;
          Promise.resolve(draft.services.sendSticker({session:{id:draft.target.id,type:draft.target.type},customSticker:{n:'',url:item.gifId,w:dimensions.width,h:dimensions.height}})).catch(()=>ticket.rejected=true);
          return ticket;
        },
        receipt:async(item,ticket)=>{
          const deadline=Date.now()+20000;
          while(Date.now()<deadline){
            guardSend(draft);
            const receipt=findStickerSendReceipt(draft.services.store.getState().messages.messages,ticket.before,draft.target,item.gifId,draft.account,draft.services.tag,ticket.cid);
            if(receipt.cid)ticket.cid=receipt.cid;
            if(['confirmed','failed'].includes(receipt.status))return receipt.status;
            if(receipt.status==='ambiguous' || ticket.rejected)return 'pending';
            await new Promise(resolve=>setTimeout(resolve,250));
          }
          return 'pending';
        },
        report:(done,total)=>{ completed=done; progress(done,total); },
      });
    } catch(error) {
      if (issued > completed && error.message !== 'SEND_FAILED') sendUncertain = true;
      throw error;
    }
  }
  $('#sendConfirm').onclick=async()=>{
    const dialog = $('#sendConfirmation');
    if(!dialog.open || $('#sendConfirm').disabled || busy() || sendUncertain || !sendDraft || sendDraft.invalid)return;
    const draft=sendDraft;try{guardSend(draft);}catch(error){$('#sendStatus').textContent=sendMessage(error.message);return;}
    sendingBusy=true;sendStopped=false;$('#sendConfirm').disabled=true;$('#sendStop').hidden=false;render();
    let confirmed = 0, allConfirmed = false, tone = 'info', message;
    try{
      const result=await transmitStickerDraft(draft,{stopped:()=>sendStopped,progress:(done,total)=>{
        confirmed = done;
        const item=items.find(item=>item.gifId===draft.items[done-1].gifId);if(item)item.selected=false;
        $('#sendStatus').textContent=ui(`已观察到 SeaTalk 确认 ${done} / ${total} 张表情。`,`SeaTalk confirmation observed for ${done} / ${total} stickers.`);render();
      }});
      allConfirmed = result.sent === draft.items.length && !result.stopped && !sendStopped;
      if (allConfirmed) {
        message = ui('已发送 ' + result.sent + ' 张表情。', 'Sent ' + result.sent + (result.sent === 1 ? ' sticker.' : ' stickers.'));
        tone = 'success';
      } else {
        message = ui(`已停止，已确认 ${result.sent} / ${draft.items.length} 张。`, `Stopped. Confirmed ${result.sent} of ${draft.items.length}.`);
      }
    } catch (error) {
      tone = 'error';
      message = ui(`已确认 ${confirmed} / ${draft.items.length} 张。`, `Confirmed ${confirmed} of ${draft.items.length}. `) +
        sendMessage(error.message) + (sendUncertain && error.message !== 'SEND_UNCONFIRMED' ? ' ' + sendMessage('SEND_UNCONFIRMED') : '');
    } finally {
      sendingBusy = false;
      if (sendDraft === draft) {
        stopSendMonitor();
        $('#sendStop').hidden = true;
        $('#sendConfirm').disabled = true;
        $('#sendStatus').textContent = message;
        render();
        if (dialog.open) {
          if (allConfirmed) {
            // The send action may disappear with the cleared selection. Return to its sticker or the search field.
            const nextFocus = root.querySelector('.grid [data-id="' + draft.items[0].gifId + '"]') || $('#search');
            focusReturn.set(dialog, nextFocus);
            closeDialog(dialog);
            nextFocus.focus({preventScroll:true});
            sendDraft = null;
          }
          notifyAction(message, tone);
        }
      }
    }
  };

  function quickFavoriteRows(source, records, presetNames, fallbackName) {
    const seenIds = new Set(), rows = [];
    for (const entry of source) {
      const gifId = [entry?.id, entry?.url].find(validMetadataId);
      if (!gifId || seenIds.has(gifId)) continue;
      seenIds.add(gifId);
      const record = records.get(gifId);
      const label = record?.name || presetNames.get(gifId) || entry.name || fallbackName(rows.length + 1);
      rows.push({gifId, label, metadata:record ? {...record,name:label} : {name:label}});
    }
    return rows;
  }
  function filterQuickFavorites(rows, query, newestFirst) {
    const matches = rows.filter(row => !query || personalMetadataMatches(row.metadata,query));
    return newestFirst ? matches : matches.reverse();
  }

  let quickView = null, quickOldestFirst = false;
  function closeQuickPicker(returnFocus = false) {
    if (!quickView) return;
    const view = quickView;
    quickView = null;
    view.unsubscribe?.();
    view.cleanup();
    view.layer.remove();
    view.anchor.setAttribute('aria-expanded','false');
    if (returnFocus && view.anchor.isConnected) view.anchor.focus();
  }
  function currentQuickList(services) {
    const stored = services.store.getState()?.messages?.customStickers;
    if (Array.isArray(stored) && stored.length) return {rows:stored, verified:true};
    try { return {rows:liveSource(false).list, verified:true}; }
    catch (_) { return {rows:[], verified:false}; }
  }
  function acceptQuickStickerClick(event, button, previous) {
    if (!event.isTrusted || event.detail > 1 || !button || button.disabled) return false;
    // A native list refresh can replace the clicked cell between two mouse clicks.
    // Chrome may start a new click count for the replacement under the pointer.
    if (event.detail === 1 && previous && !previous.button.isConnected &&
        event.timeStamp - previous.time < 700 &&
        Math.abs(event.clientX - previous.x) <= 4 && Math.abs(event.clientY - previous.y) <= 4) return false;
    return true;
  }
  function quickTargetMatches(view) {
    try {
      return !!view.services && nativeWorkspaceAccountId(view.services) === view.account &&
        sameStickerSendTarget(view.target,currentStickerSendTarget(view.services,visibleSendEditor()));
    } catch (_) { return false; }
  }
  async function sendQuickSticker(view, item) {
    if (view !== quickView || busy() || sendUncertain || !view.target) return;
    if (!quickTargetMatches(view)) { closeQuickPicker(); return; }
    const draft = {services:view.services, target:view.target, account:view.account, items:[item], invalid:false};
    // Latch even a transient switch away and back, including after the popup closes.
    const watch = () => { if (!quickTargetMatches(view)) draft.invalid = true; };
    const unsubscribe = draft.services.store.subscribe(watch);
    sendingBusy = true;
    count();
    view.status.textContent = ui('正在发送…','Sending…');
    view.grid.setAttribute('aria-busy','true');
    try {
      const result = await transmitStickerDraft(draft, {
        stopped:() => quickView !== view,
        beforeIssue:() => { if (quickView !== view || !quickTargetMatches(view)) throw Error('SEND_TARGET_CHANGED'); },
        progress:() => {},
      });
      if (result.sent && quickView === view) view.status.textContent = ui('已发送','Sent');
    } catch (error) {
      const message = sendMessage(sendUncertain ? 'SEND_UNCONFIRMED' : error.message);
      if (quickView === view) view.status.textContent = message;
      else if (sendUncertain || error.message === 'SEND_FAILED') notifyAction(message,'error');
    } finally {
      unsubscribe();
      sendingBusy = false;
      view.grid.removeAttribute('aria-busy');
      count();
    }
  }
  function openQuickPicker() {
    if (quickView) { closeQuickPicker(true); return; }
    if (busy() || root.querySelector('dialog[open]')) return;
    const anchor = document.getElementById('spga-quick-toggle');
    if (!anchor?.isConnected || !anchor.getClientRects().length) return;
    if (host.dataset.open === 'true' && !hideWorkspace()) return;
    if (!mini.hidden) mini.hidden = true;
    // The chat and our body-mounted overlay may have different CSS zoom or transforms.
    const layer = document.createElement('div');
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483646;margin:0;padding:0;border:0';
    const panel = document.createElement('section');
    panel.id = 'st-quick-stickers';
    panel.lang = language.locale;
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label', ui('表情快选','Quick stickers'));
    const quickRoot = panel.attachShadow({mode:'open'});
    quickRoot.innerHTML = `<style>
      :host{display:block;position:absolute;pointer-events:auto;margin:0;transform-origin:top left;font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#263447}
      *{box-sizing:border-box}.picker{display:flex;flex-direction:column;max-height:inherit;border:1px solid #d7e0ea;border-radius:12px;background:#fff;box-shadow:0 9px 32px #24364d2e;overflow:auto;overscroll-behavior:contain}
      header,.searchbar,footer{flex:none;display:flex;align-items:center;gap:8px;padding:8px 12px}header{background:#f3f6fa}header strong{font-size:15px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#target{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#667085;font-size:12px}
      button,input{font:inherit;color:inherit}button{background:transparent;border:0;border-radius:6px;padding:5px;cursor:pointer}button:hover,button:focus-visible{background:#edf4fd;color:#0866c6}button:focus-visible,input:focus-visible{outline:2px solid #3783cc;outline-offset:1px}
      .icon-action,#collect{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;min-width:34px;min-height:34px}.st-icon{flex:none;pointer-events:none}
      .search-field{position:relative;flex:1;min-width:0}.search-field>.st-icon{position:absolute;inset-inline-start:9px;top:50%;transform:translateY(-50%);color:#667085}
      .search-field input{width:100%;height:34px;border:1px solid #ccd6e2;border-radius:7px;padding:6px 8px;padding-inline-start:35px;background:#fff}#sort{border:1px solid #ccd6e2}
      #groupTabs{flex:none;padding:0 12px 6px}
      main{min-height:0;overflow:auto;overscroll-behavior:contain;padding:3px 10px;scrollbar-gutter:stable}main:has(.sticker){min-height:68px}#stickers{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,60px),1fr));gap:4px}.sticker{min-width:0;aspect-ratio:1;display:grid;place-items:center;touch-action:manipulation}.sticker img{width:100%;height:100%;object-fit:contain;pointer-events:none}
      #status{flex:1;min-width:0;margin:0;color:#53657a;font-size:12px;overflow-wrap:anywhere}footer{flex-wrap:wrap;border-top:1px solid #e8edf2}footer button{color:#0866c6;font-weight:550}#collect{gap:5px}#collect:disabled{opacity:.5;cursor:default}
      ${helperStyle}
      :host .picker {box-shadow:var(--st-shadow);border-radius:14px;border-color:var(--st-line)}
      .searchbar{padding:10px 12px 3px}
      main{border-top:1px solid var(--st-line);padding:10px 12px 2px;margin-bottom:8px}
      #stickers{gap:6px}
      footer{padding:6px 12px}
      .st-topbar:has(#target:not(:empty)){
        display:grid;grid-template-columns:28px minmax(0,max-content) 1fr auto;
        grid-template-rows:20px 15px;gap:0 8px;padding-block:6px
      }
      .st-topbar:has(#target:not(:empty)) .st-seal{grid-row:1/3}
      .st-topbar:has(#target:not(:empty)) .st-brand{grid-area:1/2}
      .st-topbar:has(#target:not(:empty)) .st-version{grid-area:1/3/3/4;justify-self:start}
      .st-topbar:has(#target:not(:empty)) .st-controls{grid-area:1/4/3/5}
      #target{grid-area:2/2;min-width:0;font-size:12px;line-height:1.2;color:var(--st-muted)}
      #target:empty{display:none}
      .st-upgrade-tip {font-size:11px;color:var(--st-blue)}
      :host .st-controls .st-new-settings{background:var(--st-tint);color:var(--st-blue)}
      @container(max-width:422px){.st-upgrade-tip{display:none}}
      @container(max-width:430px){.st-topbar:has(#target:not(:empty)){grid-template-columns:28px minmax(0,1fr) 0 auto;column-gap:6px}}
      #collect{font-size:13px;color:var(--st-blue);background:var(--st-tint);border-radius:9px;padding-inline:9px}
    </style><div class="picker"><header class="st-topbar"><strong class="st-brand"></strong><span id="target"></span><div class="st-controls"><button id="close" class="icon-action st-close" type="button">${stickerIcon('x')}</button></div></header>
    <div class="searchbar"><label class="search-field">${stickerIcon('search')}<input type="search"></label><button id="sort" class="icon-action" type="button"></button></div>
    <div id="groupTabs" role="group" hidden><button id="allGroups" type="button">${stickerIcon('groups')}<span></span></button><div id="groupStrip"></div></div>
    <main><div id="stickers"></div></main><footer><p id="status" role="status" aria-live="polite"></p><button id="collect" type="button">${stickerIcon('collect')}<span></span></button></footer></div>`;
    const el = selector => quickRoot.querySelector(selector);
    const search = el('input'), sort = el('#sort'), grid = el('#stickers'), scroller = el('main'), status = el('#status');
    const groupTabs = el('#groupTabs'), allTab = el('#allGroups'), strip = el('#groupStrip');
    groupTabs.setAttribute('aria-label',tr('收藏分组'));
    function labelAction(button, label) {
      button.title = label;
      button.setAttribute('aria-label', label);
    }
    function renderSort() {
      const label = quickOldestFirst
        ? ui('最早在前，点击切换为最新在前','Oldest first. Switch to newest first')
        : ui('最新在前，点击切换为最早在前','Newest first. Switch to oldest first');
      sort.innerHTML = stickerIcon(quickOldestFirst ? 'sort-asc' : 'sort-desc');
      labelAction(sort, label);
    }
    addHelperSeal(el('header'));
    el('strong').textContent = tr('SeaTalk 表情助手');
    el('header').after(helperNavigation('quick', language.locale));
    search.placeholder = ui('搜索全部收藏','Search all favorites');
    search.setAttribute('aria-label',search.placeholder);
    renderSort();
    labelAction(el('#close'),ui('关闭','Close'));
    el('#manage').title = ui('管理表情','Manage stickers');
    el('#collect span').textContent = ui('从聊天收藏','Collect from chat');
    status.textContent = ui('正在读取收藏…','Loading favorites…');
    const bar=el('header');
    helperHeader(bar,helperVersion,openSettings);
    paintHelperHeader(bar,language.locale);
    const titles = [...document.querySelectorAll('.messages-message-detail-view-header .title-wrap > .title')].filter(node=>node.getClientRects().length);
    const openingTitle = titles.length === 1 ? titles[0] : null;
    const openingText = openingTitle?.textContent.trim() || '';
    const openingServices = favoritesSyncServices;
    let openingTarget = null, openingAccount = 0;
    if (openingServices) {
      try {
        openingTarget = currentStickerSendTarget(openingServices,visibleSendEditor());
        openingAccount = nativeWorkspaceAccountId(openingServices);
      } catch (_) { /* Management remains available without a sendable chat. */ }
    }
    const view = {layer,anchor,toolbar:anchor.parentElement,grid,status,services:null,account:0,target:null,unsubscribe:null,cleanup:()=>{}};
    quickView = view;
    anchor.setAttribute('aria-expanded','true');
    layer.append(panel);
    document.body.append(layer);

    const viewport = window.visualViewport;
    let positionFrame = 0;
    function position() {
      if (!anchor.isConnected || !anchor.getClientRects().length) { closeQuickPicker(); return; }
      const rect = anchor.getBoundingClientRect();
      const frame = layer.getBoundingClientRect();
      const frameScaleX = frame.width / layer.offsetWidth, frameScaleY = frame.height / layer.offsetHeight;
      const scale = rect.width / anchor.offsetWidth;
      if (!(scale > 0 && frameScaleX > 0 && frameScaleY > 0)) return;
      // DOMRects and the visual viewport use layout CSS pixels, even at browser zoom.
      const x = viewport?.offsetLeft ?? 0, y = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? innerWidth, height = viewport?.height ?? innerHeight;
      const margin = 8, gap = 5 * scale;
      const popupWidth = Math.min(456 * scale, Math.max(0, width - 2 * margin));
      const left = Math.max(x + margin, Math.min(rect.left, x + width - popupWidth - margin));
      const above = rect.top - gap - y - margin, below = y + height - margin - rect.bottom - gap;
      const placeAbove = above >= below;
      const edge = placeAbove ? Math.min(rect.top - gap, y + height - margin) : Math.max(rect.bottom + gap, y + margin);
      const room = placeAbove ? edge - y - margin : y + height - margin - edge;
      panel.style.width = popupWidth / scale + 'px';
      panel.style.maxHeight = Math.min(536, Math.max(0, room) / scale) + 'px';
      panel.style.left = (left - frame.left) / frameScaleX + 'px';
      panel.style.top = (edge - frame.top) / frameScaleY + 'px';
      // Translate in local coordinates so async content stays attached above the icon.
      panel.style.transform = 'scale(' + scale / frameScaleX + ',' + scale / frameScaleY + ')' +
        (placeAbove ? ' translateY(-100%)' : '');
    }
    function schedulePosition() {
      if (!positionFrame) positionFrame = requestAnimationFrame(() => {
        positionFrame = 0;
        if (quickView === view) position();
      });
    }
    function outside(event) {
      if (root.querySelector('dialog[open]')) return;
      const path = event.composedPath();
      if (!path.includes(panel) && !path.includes(anchor)) closeQuickPicker();
    }
    function escape(event) {
      if (root.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeQuickPicker(true); }
    }
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('keydown',escape,true);
    window.addEventListener('resize',schedulePosition);
    window.addEventListener('scroll',schedulePosition,true);
    viewport?.addEventListener('resize',schedulePosition);
    viewport?.addEventListener('scroll',schedulePosition);
    const sizeWatch = new ResizeObserver(schedulePosition);
    sizeWatch.observe(anchor); sizeWatch.observe(layer);
    const styleWatch = new MutationObserver(schedulePosition);
    for (let node = anchor; node; node = node.parentElement) styleWatch.observe(node,{attributes:true});
    function onTransitionEnd(event) {
      if (event.target instanceof Element && event.target.contains(anchor)) schedulePosition();
    }
    document.addEventListener('transitionend',onTransitionEnd,true);
    function openingChatChanged() {
      return !anchor.isConnected || anchor.parentElement !== view.toolbar ||
        (openingTitle && (!openingTitle.isConnected || openingTitle.textContent.trim() !== openingText));
    }
    const titleWatch = new MutationObserver(() => { if (!view.target && quickView === view) closeQuickPicker(); });
    if (openingTitle) titleWatch.observe(openingTitle,{characterData:true,childList:true,subtree:true});
    const remount = new MutationObserver(() => { if (!host.isConnected || openingChatChanged()) closeQuickPicker(); });
    remount.observe(document.body,{childList:true,subtree:true});
    view.cleanup = () => {
      document.removeEventListener('pointerdown',outside,true); document.removeEventListener('keydown',escape,true);
      window.removeEventListener('resize',schedulePosition); window.removeEventListener('scroll',schedulePosition,true);
      viewport?.removeEventListener('resize',schedulePosition); viewport?.removeEventListener('scroll',schedulePosition);
      document.removeEventListener('transitionend',onTransitionEnd,true);
      cancelAnimationFrame(positionFrame); sizeWatch.disconnect(); styleWatch.disconnect(); remount.disconnect(); titleWatch.disconnect();
    };
    el('#close').onclick = () => closeQuickPicker(true);
    el('#manage').onclick = () => { if (quickView === view && !busy()) { closeQuickPicker(); revealWorkspace(); } };
    el('#backAvatar').onclick = () => { if (quickView === view && !busy()) { closeQuickPicker(); hideWorkspace(true); } };
    el('#collect').onclick = () => {
      if (busy() || !quickTargetMatches(view)) return;
      closeQuickPicker(); startChatStickerCapture();
    };
    el('#collect').disabled = true;
    position(); search.focus({preventScroll:true});

    let all = [], matches = [], loaded = 0, verified = false, lastSource = null;
    let selectedGroup = null;
    const byId = new Map();
    function chooseQuickGroup(group) {
      if (group === selectedGroup) return;
      selectedGroup = group;
      allTab.setAttribute('aria-pressed',String(group === null));
      for (const button of strip.children) button.setAttribute('aria-pressed',String(button.value === group));
      showMatches();
    }
    allTab.onclick = () => chooseQuickGroup(null);
    strip.addEventListener('focusin',keepGroupFocusVisible);
    function appendPage() {
      const end = Math.min(matches.length, loaded + 50);
      const fragment = document.createDocumentFragment();
      for (; loaded < end; loaded++) {
        const item = matches[loaded], button = document.createElement('button'), image = document.createElement('img');
        button.type = 'button'; button.className = 'sticker'; button.dataset.id = item.gifId;
        button.title = item.label; button.setAttribute('aria-label',item.label);
        image.alt = ''; image.loading = 'lazy'; image.referrerPolicy = 'no-referrer'; image.draggable = false;
        try { image.src = validPreviewUrl(view.services.fileUrl,item.gifId); }
        catch (_) { button.disabled = true; }
        button.append(image); fragment.append(button);
      }
      grid.append(fragment);
    }
    function showMatches() {
      const label = selectedGroup || tr('未分组');
      search.placeholder = selectedGroup === null ? ui('搜索全部收藏','Search all favorites') : ui('在「' + label + '」中搜索','Search in ' + label);
      search.setAttribute('aria-label',search.placeholder);
      const rows = selectedGroup === null ? all : all.filter(row => personalGroupFor(row.gifId) === selectedGroup);
      matches = filterQuickFavorites(rows,search.value,!quickOldestFirst);
      loaded = 0; scroller.scrollTop = 0; grid.replaceChildren(); appendPage();
      if (sendUncertain) status.textContent = sendMessage('SEND_UNCONFIRMED');
      else if (!verified) status.textContent = ui('请在原生表情面板打开一次爱心「收藏」，然后重新打开快选。','Open the Favorites heart in SeaTalk’s sticker picker once, then reopen Quick stickers.');
      else if (!matches.length && selectedGroup !== null) status.textContent = search.value
        ? ui('本组没有匹配的表情','No matching stickers in this group') : ui('这个分组还没有表情','No stickers in this group yet');
      else if (!matches.length) status.textContent = search.value ? ui('没有匹配的表情','No matching stickers') : ui('还没有收藏的表情','No favorites yet');
      else status.textContent = ui('点表情即可发送','Click a sticker to send');
    }
    function refresh(list, settingsChanged = false) {
      const settingsReady = personalReady && personalAccount === view.account;
      const next = quickFavoriteRows(list.rows,settingsReady ? personalRecords() : new Map(),known,n => ui('收藏 ' + n,'Favorite ' + n));
      const unchanged = lastSource && verified === list.verified && next.length === all.length &&
        next.every((row,index) => row.gifId === all[index].gifId && row.label === all[index].label);
      lastSource = list.rows;
      if (unchanged && !settingsChanged) return;
      verified = list.verified; all = next;
      const groups = settingsReady ? personalGroupNames() : [];
      const lostGroup = selectedGroup !== null && (!settingsReady || (selectedGroup !== '' && !groups.includes(selectedGroup)));
      const groupHadFocus = strip.contains(quickRoot.activeElement);
      if (lostGroup) selectedGroup = null;
      groupTabs.hidden = !settingsReady;
      if (settingsReady) fillGroupTabs(allTab, strip, all, groups, selectedGroup, chooseQuickGroup);
      if (lostGroup && groupHadFocus) (settingsReady ? allTab : search).focus({preventScroll:true});
      byId.clear(); for (const row of all) byId.set(row.gifId,row);
      showMatches();
    }
    search.oninput = showMatches;
    sort.onclick = () => { quickOldestFirst = !quickOldestFirst; renderSort(); showMatches(); };
    scroller.onscroll = () => { if (loaded < matches.length && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 90) appendPage(); };
    grid.addEventListener('keydown', event => {
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    let previousClick = null;
    grid.addEventListener('click', event => {
      const button = event.target.closest('button[data-id]');
      if (!acceptQuickStickerClick(event,button,previousClick)) return;
      previousClick = {button,time:event.timeStamp,x:event.clientX,y:event.clientY};
      event.stopPropagation();
      const item = byId.get(button.dataset.id);
      if (item) void sendQuickSticker(view,item);
    });
    view.updateBar = () => paintHelperHeader(bar,language.locale);
    view.translate = () => {
      panel.lang = language.locale;
      el('strong').textContent=tr('SeaTalk 表情助手');
      panel.setAttribute('aria-label',ui('表情快选','Quick stickers'));
      groupTabs.setAttribute('aria-label',tr('收藏分组'));
      for (const updated of helperNavigation('quick',language.locale).children) {
        const current=el('[data-view='+updated.dataset.view+']');
        current.title=updated.title;current.setAttribute('aria-label',updated.title);
        current.lastChild.textContent=updated.textContent;
      }
      labelAction(el('#close'),ui('关闭','Close'));
      el('#collect span').textContent=ui('从聊天收藏','Collect from chat');
      renderSort(); view.updateBar();
      if(view.target) el('#target').title=el('#target').textContent=ui('发给 ','To ')+view.target.name;
      const scroll=scroller.scrollTop;
      view.refreshSettings?.();
      while(loaded<matches.length && scroller.scrollHeight<scroll+scroller.clientHeight) appendPage();
      scroller.scrollTop=scroll;
    };
    ensureWorkspaceReady().then(() => {
      if (view !== quickView) return;
      if (openingChatChanged()) { closeQuickPicker(); return; }
      if (workspaceAccountState !== 'ready') { status.textContent = favoritesServiceMessage(workspaceFailure); return; }
      try { assertWorkspaceAccount(); }
      catch (_) { status.textContent = favoritesServiceMessage('ACCOUNT_CHANGED'); return; }
      const services = favoritesSyncServices;
      if (!services || typeof services.sendSticker !== 'function' || typeof services.store.subscribe !== 'function') throw Error('SEND_SERVICE_UNAVAILABLE');
      view.services = services; view.account = nativeWorkspaceAccountId(services);
      view.target = currentStickerSendTarget(services,visibleSendEditor());
      if (openingServices && (!sameStickerSendTarget(openingTarget,view.target) || openingAccount !== view.account)) { closeQuickPicker(); return; }
      if (!openingServices && !openingText) {
        view.target = null;
        status.textContent = ui('请重新打开快选，核对当前会话。','Reopen Quick stickers to verify the current chat.');
        return;
      }
      titleWatch.disconnect();
      el('#target').textContent = ui('发给 ','To ') + view.target.name;
      el('#target').title = view.target.name; el('#collect').disabled = false;
      view.refreshSettings = () => {
        if (quickView !== view) return;
        if (!quickTargetMatches(view)) { closeQuickPicker(); return; }
        refresh(currentQuickList(services),true);
      };
      refresh(currentQuickList(services));
      view.unsubscribe = services.store.subscribe(() => {
        if (!quickTargetMatches(view)) { closeQuickPicker(); return; }
        const stored = services.store.getState()?.messages?.customStickers;
        if (Array.isArray(stored) && stored !== lastSource && (stored.length || verified)) refresh(currentQuickList(services));
      });
    }).catch(error => {
      if (view === quickView) status.textContent = ['SEND_TARGET_UNAVAILABLE','SEND_SERVICE_UNAVAILABLE'].includes(error.message)
        ? sendMessage(error.message) : favoritesServiceMessage('FAVORITES_INCOMPATIBLE');
    });
  }
  host.__openQuick = openQuickPicker;

  function stickerFromChatRow(row) {
    // An ordinary image, emoji reaction or quoted message is never a sticker selection.
    const selector = row.matches('.messages-message-list-item.sticker_c') ? '.messages-message-list-item-sticker-content img'
      : row.matches('.messages-message-list-item.image_c') ? '.messages-message-list-item-image-content img' : null;
    if (!selector) return null;
    const image = row.querySelector(selector);
    if (!image) return null;
    let url;
    try { url = new URL(image.currentSrc || image.src); } catch (_) { return null; }
    const id = url.pathname.match(/^\/download\/([a-zA-Z0-9]{64})(?:_|$)/)?.[1];
    if (!validMetadataId(id) || !isFavoritePreviewUrl(url,id)) return null;
    const width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height || width > 20000 || height > 20000) return null;
    return {gifId:id, width, height, url:url.href};
  }

  function captureRowsBetween(rows, first, last, bounds) {
    const top = Math.max(bounds.top, Math.min(first, last));
    const bottom = Math.min(bounds.bottom, Math.max(first, last));
    return rows.filter(row => {
      const rect = row.getBoundingClientRect();
      return rect.width && rect.height && rect.bottom >= top && rect.top <= bottom;
    });
  }

  async function startChatStickerCapture() {
    if (busy() || scanning || root.querySelector('dialog[open]')) return;
    await ensureWorkspaceReady();
    if (busy() || !favoritesSyncServices || !personalReady || importNeedsReview) {
      notifyAction(ui('请先载入收藏和个人设置。若上一次添加未确认，请刷新后核对。','Load favorites and personal settings first. After an unconfirmed addition, refresh and check favorites.'),'info');
      return;
    }
    const services = favoritesSyncServices;
    const lists = [...document.querySelectorAll('.messages-message-detail-view .messages-message-list')].filter(list=>list.getClientRects().length);
    const list = lists.length === 1 && lists[0];
    let account, target;
    try {
      account = assertWorkspaceAccount();
      target = currentStickerSendTarget(services, visibleSendEditor());
      if (!list || !Array.isArray(services.store.getState()?.messages?.customStickers)) throw Error();
      if (!services.store.getState().messages.customStickers.length) liveSource(false);
    } catch (_) {
      notifyAction(ui('请打开普通聊天及原生爱心收藏页，再试一次。','Open a direct or group chat and its Favorites tab, then try again.'),'info');
      return;
    }

    const detail = list.closest('.messages-message-detail-view');
    const toolbarLeft = document.getElementById('spga-quick-toggle')?.closest('.toolbar-left');
    const toolbar = toolbarLeft?.parentElement;
    const editor = toolbar?.closest('.messages-message-editor');
    if (!editor || !detail.contains(editor)) {
      notifyAction(ui('请重新打开当前聊天的表情快选。','Reopen Quick stickers in the current chat.'),'info');
      return;
    }
    dismissActionNotice();
    captureActive = true;
    host.dataset.open = host.dataset.managed = 'false';
    host.style.display = 'none'; mini.hidden = true;
    window.dispatchEvent(new CustomEvent('spga:layout-change'));
    const panel = document.createElement('aside');
    panel.id = 'spga-chat-capture';
    const box = panel.attachShadow({mode:'open'});
    box.innerHTML = `<style>
      :host{display:block;min-width:0;max-width:100%;margin:0!important;color:inherit;font:13px/1.4 system-ui,sans-serif}
      *{box-sizing:border-box}[hidden]{display:none!important}
      .bar{display:flex;gap:8px;align-items:center;min-width:0}
      button,input,select,summary{font:inherit;color:inherit}button,summary{cursor:pointer}
      button{border:0;border-radius:7px;background:transparent;min-height:30px;padding:4px 9px;font-weight:550}
      .icon{display:inline-grid;place-items:center;width:30px;flex:none;padding:0}
      button:hover,summary:hover{background:color-mix(in srgb,currentColor 10%,transparent)}
      :focus-visible{outline:2px solid #438ed6;outline-offset:-2px}
      #primary{background:#196c61;color:white;white-space:nowrap}#primary:disabled{opacity:.5;cursor:default}
      #hint{display:inline-flex;align-items:center;gap:6px;flex:1;min-width:0}
      #stats{font-variant-numeric:tabular-nums}
      :host([data-review]){flex:1 1 auto;align-self:stretch;min-height:0;max-height:min(48vh,360px);overflow:auto;overscroll-behavior:contain;padding:6px 10px}
      :host([data-review]) .bar{flex-wrap:wrap;gap:4px 8px}
      .images{display:flex;gap:5px;overflow-x:auto;padding:5px 0}.images img{width:44px;height:44px;object-fit:contain;flex:none}
      details{margin-top:2px}summary{width:max-content;max-width:100%;border-radius:5px;padding:3px}
      .fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:8px;padding:5px 0}
      label{display:grid;gap:3px}input,select{width:100%;min-width:0;padding:4px;border:1px solid color-mix(in srgb,currentColor 35%,transparent);border-radius:5px;background:transparent}
      select option{background:Canvas;color:CanvasText}#impact{margin:3px 0}#impact:empty{display:none}
    </style><section role="region"><div class="bar">
      <button id="back" class="icon" type="button" hidden>${stickerIcon('prev')}</button>
      <span id="hint">${stickerIcon('collect')}<span id="stats" role="status"></span></span>
      <button type="button" id="primary"></button><button id="cancel" class="icon" type="button">${stickerIcon('x')}</button></div>
      <div id="review" hidden><div class="images"></div><details><summary></summary><div class="fields">
      <label><span id="groupLabel"></span><select id="group"></select></label>
      <label id="newGroupField" hidden><span id="newGroupLabel"></span><input id="newGroupName" maxlength="60"></label>
      <label><span id="keywordsLabel"></span><input id="keywords" maxlength="2000"></label></div></details><p id="impact" role="status"></p></div></section>`;
    const el = selector => box.querySelector(selector);
    function nameButton(selector, label) {
      const button = el(selector);
      button.title = label; button.setAttribute('aria-label',label);
    }
    el('section').setAttribute('aria-label',ui('从聊天收藏','Collect from chat'));
    const hint = ui('拖过消息选择表情，点已选表情可取消。最多 100 张。','Drag across stickers to select up to 100. Click a selected sticker to deselect it.');
    el('#hint').title = hint;
    el('section').setAttribute('aria-description',hint);
    nameButton('#cancel',ui('退出收藏 (Esc)','Exit collection (Esc)'));
    nameButton('#back',ui('继续选择','Keep selecting'));
    el('summary').textContent = ui('分组与关键字','Group and keywords');
    el('#groupLabel').textContent = ui('分组','Group');
    el('#newGroupLabel').textContent = tr('新分组名称');
    el('#keywordsLabel').textContent = ui('关键字','Keywords');
    el('#keywords').placeholder = ui('用逗号分隔','Separate with commas');
    toolbarLeft.append(panel);
    const chosen = new Map(), marks = new Map(), listeners = new AbortController();
    const signal = listeners.signal;
    let drag = null, mode = 'select', revision = null, reviewedFresh = new Set();
    let saving = false, stopRequested = false, issued = false, ended = false, unsubscribe;
    function validContext() {
      try { return !ended && list.isConnected && toolbarLeft.isConnected && editor.contains(panel) && detail.contains(editor) && assertWorkspaceAccount() === account &&
        sameStickerSendTarget(target,currentStickerSendTarget(services,visibleSendEditor())); } catch (_) { return false; }
    }
    function finish() {
      if (ended) return;
      ended = true;
      listeners.abort(); unsubscribe?.(); observer.disconnect();
      if (drag && list.hasPointerCapture?.(drag.id)) list.releasePointerCapture(drag.id);
      editor.classList.remove('spga-capture-positioned');
      selectionStyle.remove(); list.classList.remove('spga-capturing');
      for (const row of marks.keys()) row.classList.remove('spga-capture-picked');
      captureActive = false; panel.remove(); count();
      if (validReturnFocus()) document.getElementById('spga-quick-toggle')?.focus({preventScroll:true});
    }
    function validReturnFocus() { return host.isConnected && list.isConnected; }
    function changed() {
      if (!validContext()) {
        if (issued) importNeedsReview=true;
        finish();
        notifyAction(issued ? ui('聊天或账号已切换。已提交的表情可能已收藏，请刷新核对。','The chat or account changed. Submitted stickers may already be saved. Reload and check favorites.')
          : ui('聊天或账号已切换，已退出拖选。','The chat or account changed. Selection closed.'),'info');
      } else if (mode === 'select') paint();
    }
    const selectionStyle = document.createElement('style');
    selectionStyle.textContent = `
      .spga-capturing{cursor:crosshair!important;user-select:none!important}
      .spga-capturing .spga-capture-picked :is(.messages-message-list-item-sticker-content,.messages-message-list-item-image-content){outline:3px solid #1675c9;outline-offset:1px;border-radius:6px}
      .toolbar-left:has(>#spga-chat-capture){flex:1 1 auto;min-width:0}
      .toolbar-left>#spga-chat-capture{width:100%}
      .toolbar:has(>.toolbar-left>#spga-chat-capture)>:not(.toolbar-left),.toolbar-left:has(>#spga-chat-capture)>:not(#spga-chat-capture){display:none!important}
      .spga-capture-positioned{position:relative!important}
      .messages-message-editor:has(>#spga-chat-capture[data-review]){display:flex!important;flex-direction:column!important}
      .messages-message-editor:has(>#spga-chat-capture[data-review])>:not(#spga-chat-capture){position:absolute!important;visibility:hidden!important;pointer-events:none!important}
    `;
    document.head.append(selectionStyle); list.classList.add('spga-capturing');
    const rows = () => [...list.querySelectorAll('.messages-message-list-item')];
    function paint() {
      for (const row of rows()) {
        const record = stickerFromChatRow(row), picked = !!record && chosen.has(record.gifId);
        row.classList.toggle('spga-capture-picked',picked);
        if (picked) marks.set(row,true); else marks.delete(row);
      }
      for (const row of marks.keys()) if (!list.contains(row)) { row.classList.remove('spga-capture-picked'); marks.delete(row); }
    }
    function saved(id) {
      const stored = services.store.getState().messages.customStickers;
      if (!Array.isArray(stored)) throw Error('CAPTURE_NO_FAVORITES');
      const alias = importedResourceIds.get(id);
      const match = stored.find(row=>row.id===id || row.url===id || (alias && (row.id===alias || row.url===alias)));
      return match && [match.id,match.url].find(validMetadataId) || null;
    }
    function idsForPlan() { return [...new Set([...chosen.keys()].map(id=>saved(id)||id))]; }
    function changes() {
      const group = readOrganizationGroup(el('#group'), el('#newGroupName')), keywords = splitPersonalKeywords(el('#keywords').value);
      if (el('#group').value === 'new' && !group) throw Error('GROUP_NAME_REQUIRED');
      return group === undefined ? {keywords} : {group,keywords};
    }
    function update() {
      const total = chosen.size;
      if (mode === 'select') {
        el('#stats').textContent = ui(`已选 ${total}`,`${total} selected`);
        el('#primary').textContent = ui('预览','Preview'); el('#primary').disabled = !total;
        return;
      }
      const freshIds = [...chosen.keys()].filter(id=>!saved(id)), fresh = freshIds.length;
      el('#stats').textContent = ui(`新增 ${fresh} · 已收藏 ${total-fresh}`,`${fresh} new · ${total-fresh} already saved`);
      reviewedFresh = new Set(freshIds);
      el('#newGroupField').hidden = el('#group').value !== 'new';
      try {
        const options = changes(), ids = idsForPlan(), plan = planPersonalOrganization(personalSnapshot,ids,options);
        el('#impact').textContent = options.keywords.length ? ui('将为 ' + plan.keywordChangedCount + ' 张添加关键字。', 'Add keywords to ' + plan.keywordChangedCount + ' stickers.') : '';
        let action = ui('完成','Done');
        if (plan.movedCount || plan.keywordChangedCount) action = fresh ? ui('确认收藏与整理','Add and organize') : tr('保存整理');
        else if (fresh) action = ui('确认收藏','Add to favorites');
        el('#primary').textContent = action;
        el('#primary').disabled = saving || !total;
      } catch (error) {
        el('#impact').textContent = error.message === 'GROUP_NAME_REQUIRED' ? ui('输入新分组名称。','Enter a name for the new group.') : metadataMessage(error.message);
        el('#primary').disabled = true;
      }
    }
    function selectRow(row, removing) {
      const item = stickerFromChatRow(row);
      if (!item) return;
      if (removing) chosen.delete(item.gifId);
      else if (chosen.size < 100) chosen.set(item.gifId,item);
    }
    list.addEventListener('pointerdown',event=>{
      if (mode !== 'select' || event.button !== 0 || !event.isPrimary || !validContext()) return;
      const row = event.target.closest('.messages-message-list-item');
      if (!row || !list.contains(row)) return;
      const item = stickerFromChatRow(row);
      drag = {id:event.pointerId, originY:event.clientY, lastY:event.clientY, moved:false, removing:!!item && chosen.has(item.gifId)};
      list.setPointerCapture(event.pointerId);
      event.preventDefault(); event.stopPropagation();
      // Use the actual event target for a click. Virtualized chat rows can overlap while scrolling.
      selectRow(row,drag.removing);
      paint(); update();
    },{capture:true,signal});
    list.addEventListener('pointermove',event=>{
      if (!drag || drag.id!==event.pointerId || !validContext()) return;
      if (!(event.buttons & 1)) { drag=null; return; }
      if (!drag.moved && Math.abs(event.clientY-drag.originY)<5) return;
      if (drag.lastY===event.clientY) return;
      drag.moved=true;
      for (const row of captureRowsBetween(rows(),drag.lastY,event.clientY,list.getBoundingClientRect())) selectRow(row,drag.removing);
      drag.lastY=event.clientY;
      paint(); update();
    },{capture:true,signal});
    function lift(e) { if(drag?.id===e.pointerId) drag=null; }
    for (const event of ['pointerup','pointercancel','lostpointercapture']) list.addEventListener(event,lift,{signal});
    list.addEventListener('click',e=>{if(mode==='select'){e.preventDefault();e.stopImmediatePropagation();}},{capture:true,signal});
    function review(on) {
      if (!validContext()) { changed(); return; }
      mode = on?'review':'select'; revision = on?personalSnapshot.revision:null;
      el('#review').hidden = el('#back').hidden = on===false;
      panel.toggleAttribute('data-review',on);
      el('#hint').title = on ? '' : hint;
      if (on) {
        if (getComputedStyle(editor).position === 'static') editor.classList.add('spga-capture-positioned');
        editor.prepend(panel);
      } else {
        toolbarLeft.append(panel);
        editor.classList.remove('spga-capture-positioned');
      }
      el('.images').replaceChildren();
      if (on) {
        const select = el('#group');
        populateOrganizationGroups(select, personalGroupNames(), select.value);
        for (const item of chosen.values()) { const img=document.createElement('img');img.alt='';img.referrerPolicy='no-referrer';img.src=item.url;el('.images').append(img); }
      }
      update(); (on ? el('#back') : el('#primary')).focus({preventScroll:true});
    }
    async function confirm() {
      if (saving || !validContext() || !chosen.size || mode!=='review' || el('#primary').disabled) return;
      let stopObserving=()=>{};
      try {
        const options=changes(), before=personalSnapshot;
        if (before.revision!==revision) throw Error('METADATA_CHANGED');
        const pending=[...chosen.values()].filter(item=>!saved(item.gifId)).map((item,i)=>({...item,label:'Sticker '+(i+1)}));
        if (pending.some(item=>!reviewedFresh.has(item.gifId))) { update(); return; }
        saving=true; el('#primary').disabled=true;el('#back').disabled=true;
        nameButton('#cancel',ui('停止后续收藏','Stop remaining'));
        el('#group').disabled=el('#newGroupName').disabled=el('#keywords').disabled=true;
        const requireContext = () => { if (!validContext()) throw Error('CAPTURE_CHANGED'); };
        requireContext();
        const result=pending.length ? await addSharedStickers(pending,{
          accountId:()=>nativeWorkspaceAccountId(services), active:validContext,
          stopped:()=>stopRequested, has:id=>!!saved(id), pause:pauseImport,
          report:text=>{el('#stats').textContent=language.locale==='zh'?text:ui('', 'Adding selected stickers…');},
          add:item=>{
            requireContext(); stopObserving();
            stopObserving=observeImportRefresh(item,{services,active:validContext});
            issued=true;
            return services.actions.actionAddCustomStickerFromMessage({tag:services.tag,content:{fileId:item.gifId,width:item.width,height:item.height}});
          }
        }):{added:0};
        requireContext();
        const exact=[...chosen.keys()].map(saved);
        const canonical=[...new Set(result.stopped ? exact.filter(Boolean) : exact)];
        if (canonical.some(id=>!id)) throw Error('CAPTURE_UNCONFIRMED');
        let metadataUpdated = false;
        if (canonical.length && ('group' in options || options.keywords.length)) {
          const mapped=planPersonalOrganization(before,canonical,options);
          if (mapped.movedCount || mapped.keywordChangedCount) {
            requireContext();
            await savePersonalOrganization(canonical,options,revision);
            requireContext();
            metadataUpdated = true;
          }
        }
        finish();
        if (result.stopped) {
          notifyAction(ui(`已停止后续收藏。已新增 ${result.added} 张，已核对 ${canonical.length} 张。`,`Stopped. Added ${result.added} and verified ${canonical.length} favorites.`),'info');
          return;
        }
        const summary = [];
        if (result.added) summary.push(ui(`已新增 ${result.added} 张`,`Added ${result.added}`));
        if (metadataUpdated) summary.push(ui('已保存整理','Changes saved'));
        if (!summary.length) summary.push(ui('所选表情均已收藏','All selected stickers are already saved'));
        notifyAction(summary.join(ui('，',', ')) + ui('。','.'),'success');
      } catch(error) {
        if (issued) importNeedsReview=true;
        if (ended) return;
        const message=error.message.startsWith('METADATA_')?metadataMessage(error.message):
          ui('结果未确认，请刷新并核对收藏。','Result unconfirmed. Reload and check favorites.');
        finish(); notifyAction(message,'error');
      } finally { stopObserving(); }
    }
    el('#primary').onclick=()=>{if(mode==='select')review(true);else void confirm();};
    el('#back').onclick=()=>review(false);
    const cancel=()=>{
      if (!saving) {finish();return;}
      stopRequested=true; el('#cancel').disabled=true;
      el('#stats').textContent=ui('正在等待当前收藏结果…','Waiting for the current sticker…');
    };
    el('#cancel').onclick=cancel;
    el('#group').onchange = () => {
      update();
      if (el('#group').value === 'new') el('#newGroupName').focus();
    };
    el('#keywords').oninput=el('#newGroupName').oninput=update;
    document.addEventListener('keydown',e=>{if(e.key==='Escape' && !e.isComposing){e.preventDefault();e.stopPropagation();cancel();}},{capture:true,signal});
    const observer=new MutationObserver(changed);
    observer.observe(list,{childList:true,subtree:true});
    for (const node of [detail.parentElement,editor.parentElement,editor,toolbar,toolbarLeft]) {
      if (node) observer.observe(node,{childList:true});
    }
    if(typeof services.store.subscribe==='function') unsubscribe=services.store.subscribe(changed);
    update(); el('#cancel').focus({preventScroll:true});
  }

  async function detect(item) {
    const controller = new AbortController(); activeRequests.add(controller);
    const timer = setTimeout(() => controller.abort(), 10000);
    let decoder, reader;
    try {
      const response = await fetch(item.url, { credentials: 'include', signal: controller.signal });
      if (!response.ok || Number(response.headers.get('content-length')) > 20 * 1024 * 1024) throw Error('unavailable');
      reader = response.body.getReader(); const chunks = []; let length = 0;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        length += value.byteLength; if (length > 20 * 1024 * 1024) throw Error('too large');
        chunks.push(value);
      }
      const bytes = new Uint8Array(length); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      const ascii = (start, end) => String.fromCharCode(...bytes.slice(start, end));
      const type = ascii(0, 3) === 'GIF' ? 'image/gif' : ascii(1, 4) === 'PNG' ? 'image/png' : ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP' ? 'image/webp' : bytes[0] === 255 && bytes[1] === 216 ? 'image/jpeg' : '';
      let frames;
      if (type && typeof window.ImageDecoder === 'function') {
        decoder = new ImageDecoder({ data: bytes, type }); await decoder.tracks.ready;
        frames = decoder.tracks.selectedTrack?.frameCount;
      } else if (type === 'image/gif' && (bytes[6] || bytes[7]) && (bytes[8] || bytes[9])) {
        // The workspace embeds the workshop's full GIF block reader. It
        // requires a trailer, even after a second image descriptor.
        frames = countGifFrames(bytes);
      }
      if (!Number.isInteger(frames) || frames < 1) throw Error('unknown');
      if (!scanCancelled && !controller.signal.aborted) item.animation = frames > 1 ? 'animated' : 'static';
    } catch (_) {
      if (!scanCancelled) item.animation = controller.signal.aborted ? 'unknown' : 'failed';
    } finally {
      clearTimeout(timer); decoder?.close(); activeRequests.delete(controller);
      if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    }
  }
  $('#scanStop').onclick = () => { scanCancelled = true; activeRequests.forEach(controller => controller.abort()); };
  $('#scan').onclick = async () => {
    if (scanning || busy()) return;
    scanning = true; scanCancelled = false; $('#scanStop').hidden = false; count();
    const queue = activeItems().filter(item => ['unknown', 'failed'].includes(item.animation));
    let next = 0, done = 0;
    const status = () => {
      $('#scanStatus').textContent = queue.length ? ui(`正在识别 ${done} / ${queue.length}，筛选条件和选择都会保留。`, `Inspecting ${done} / ${queue.length}. Filters and selections are kept.`) : tr('已经完成分类，无需重复检测。');
      updateSummary();
    };
    status(); renderEmpty();
    const worker = async () => {
      while (!scanCancelled && next < queue.length && host.isConnected) {
        const item = queue[next++]; await detect(item); done++; status();
        if (item.selected) showSelectionDetails(selection());
      }
    };
    try { await Promise.all([worker(), worker(), worker()]); }
    finally {
      scanning = false; $('#scanStop').hidden = true;
      const failures = activeItems().filter(item => item.animation === 'failed').length;
      $('#scanStatus').textContent = scanCancelled ? tr('已停止识别，已完成的分类仍然保留。') : queue.length
        ? ui(`识别完成${failures ? `，${failures} 个未能识别，可再次点击重试` : ''}。`, `Inspection complete.${failures ? ` ${failures} could not be identified. Inspect again to retry.` : ''}`) : tr('已经完成分类，无需重复检测。');
      notifyAction($('#scanStatus').textContent, scanCancelled || failures ? 'info' : 'success');
      updateSummary();
      if ($('#animation').value !== 'all' || $('#detectionFilter').value !== 'all') { const scroll = $('main').scrollTop; render(); $('main').scrollTop = scroll; }
      else { count(); renderEmpty(); }
    }
  };
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  $('#remove').onclick = () => {
    if (busy() || scanning || deleteNeedsReview) return;
    try { assertWorkspaceAccount(); } catch (error) { $('#scanStatus').textContent = tr(error.message); count(); return; }
    pending = selection().map(item => Object.freeze({ gifId: item.gifId, url: item.url, label: item.label }));
    if (!pending.length) return;
    const outside = selectionOutside();
    $('#deleteSummary').textContent = ui(`即将移除 ${pending.length} 个收藏${outside ? `，其中 ${outside} 个不在当前筛选中` : ''}。不会删除聊天消息。`, `Remove ${pending.length} favorites${outside ? `, including ${outside} outside the current filter` : ''}. Chat messages will not be deleted.`);
    $('#deletePreview').replaceChildren();
    for (const item of pending) {
      const image = document.createElement('img'); image.src = item.url; image.alt = item.label; image.loading = 'lazy'; image.referrerPolicy = 'no-referrer';
      $('#deletePreview').append(image);
    }
    $('#deleteProgress').textContent = ''; $('#deleteConfirm').disabled = false; $('#deleteCancel').disabled = false; $('#deleteCancel').textContent = tr('取消');
    if (openDialog($('#deletion'))) $('#deleteCancel').focus();
  };
  $('#deleteCancel').onclick = () => { if (!deleting) closeDialog($('#deletion')); };
  $('#deletion').addEventListener('cancel', event => { if (deleting) { event.preventDefault(); stop = true; $('#deleteProgress').textContent = tr('正在等待当前结果，随后停止。'); } });
  $('#deleteStop').onclick = () => { stop = true; $('#deleteProgress').textContent = tr('正在等待当前结果，随后停止。'); };
  $('#deleteConfirm').onclick = async () => {
    if (deleting || importingBusy || sendingBusy || metadataSaving || !pending.length || deleteNeedsReview) return;
    try { assertWorkspaceAccount(); } catch (error) { deleteNeedsReview = true; $('#deleteProgress').textContent = tr(error.message); count(); return; }
    deleting = true; stop = false; $('#deleteConfirm').disabled = $('#deleteCancel').disabled = true; $('#deleteStop').hidden = false; count();
    let done = 0, error = '';
    try {
      for (const item of pending) {
        if (stop) break;
        assertWorkspaceAccount();
        const current = liveSource();
        if (!current.list.some(sticker => sticker.id === item.gifId)) { error = tr('收藏列表已变化，已停止。'); break; }
        $('#deleteProgress').textContent = ui(`正在移除 ${done + 1} / ${pending.length}…`, `Removing ${done + 1} / ${pending.length}…`);
        assertWorkspaceAccount();
        await current.actions.actionRemoveCustomStickers([item.gifId]);
        assertWorkspaceAccount();
        let absent = false;
        for (let attempt = 0; attempt < 24; attempt++) {
          await pause(500); assertWorkspaceAccount();
          if (!liveSource().list.some(sticker => sticker.id === item.gifId)) { absent = true; break; }
        }
        if (!absent) { error = tr('本次结果未确认，已停止。'); break; }
        const original = items.find(value => value.gifId === item.gifId);
        original.deleted = true; original.selected = false; done++; count();
        await pause(800);
      }
    } catch (_) { error = tr('删除请求未确认，已停止后续操作。'); }
    finally {
      deleting = false; deleteNeedsReview = Boolean(error); $('#deleteStop').hidden = true; $('#deleteCancel').disabled = false;
      $('#deleteCancel').textContent = tr('返回管理');
      $('#deleteProgress').textContent = ui(`页面收藏已观察到移除 ${done} / ${pending.length} 个。${language.textFor(error, 'zh') || (stop ? '已停止后续删除。' : '')}请刷新 SeaTalk 核对保存结果。`, `Removal observed for ${done} / ${pending.length} favorites. ${language.textFor(error, 'en') || (stop ? 'Later removals stopped. ' : '')} Reload SeaTalk to check saved results.`);
      notifyAction($('#deleteProgress').textContent, error ? 'error' : stop ? 'info' : 'success');
      render();
    }
  };

  let dragging = null, resizing = null;
  const dragHandle = $('#dragHandle'), resizeHandle = $('#resizeHandle');
  function clampWindow(left, top) {
    const rect = host.getBoundingClientRect(), margin = 12;
    host.style.transform = 'none'; host.style.right = 'auto';
    host.style.left = Math.max(margin, Math.min(left, innerWidth - rect.width - margin)) + 'px';
    host.style.top = Math.max(margin, Math.min(top, innerHeight - rect.height - margin)) + 'px';
  }
  function resizeWindow(left, top, width, height) {
    const availableWidth = Math.max(1, innerWidth - left - 12), availableHeight = Math.max(1, innerHeight - top - 12);
    host.style.width = Math.min(availableWidth, Math.max(Math.min(360, availableWidth), width)) + 'px';
    host.style.height = Math.min(availableHeight, Math.max(Math.min(400, availableHeight), height)) + 'px';
    geometryCustom = true; clampWindow(left, top);
  }
  dragHandle.addEventListener('pointerdown', event => {
    if (host.dataset.docked === 'true' || event.button !== 0 || event.target.closest('button,input,select,a')) return;
    const rect = host.getBoundingClientRect();
    dragging = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    dragHandle.setPointerCapture?.(event.pointerId); event.preventDefault();
  });
  dragHandle.addEventListener('pointermove', event => {
    if (!dragging || dragging.id !== event.pointerId) return;
    geometryCustom = true; clampWindow(dragging.left + event.clientX - dragging.x, dragging.top + event.clientY - dragging.y);
  });
  const finishDrag = event => {
    if (!dragging || dragging.id !== event.pointerId) return;
    dragging = null;
    if (dragHandle.hasPointerCapture?.(event.pointerId)) dragHandle.releasePointerCapture(event.pointerId);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) dragHandle.addEventListener(type, finishDrag);
  resizeHandle.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const rect = host.getBoundingClientRect();
    resizing = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    resizeHandle.setPointerCapture?.(event.pointerId); event.preventDefault();
  });
  resizeHandle.addEventListener('pointermove', event => {
    if (!resizing || resizing.id !== event.pointerId) return;
    resizeWindow(resizing.left, resizing.top, resizing.width + event.clientX - resizing.x, resizing.height + event.clientY - resizing.y);
  });
  const finishResize = event => {
    if (!resizing || resizing.id !== event.pointerId) return;
    resizing = null;
    if (resizeHandle.hasPointerCapture?.(event.pointerId)) resizeHandle.releasePointerCapture(event.pointerId);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) resizeHandle.addEventListener(type, finishResize);
  resizeHandle.onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const rect = host.getBoundingClientRect();
    resizeWindow(rect.left, rect.top, rect.width + (event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0), rect.height + (event.key === 'ArrowUp' ? -16 : event.key === 'ArrowDown' ? 16 : 0));
  };
  $('#resetPosition').onclick = () => {
    for (const property of ['left', 'right', 'top', 'width', 'height', 'transform']) host.style.removeProperty(property);
    geometryCustom = false; delete host.dataset.dockWidth; host.dataset.layout = 'auto';
    window.dispatchEvent(new CustomEvent('spga:layout-change'));
    notifyAction(ui('已恢复默认布局、窗口位置和大小。收藏列表未重新加载。','Default layout, window position and size restored. Favorites were not reloaded.'), 'info');
  };
  window.addEventListener('resize', () => {
    if (!host.isConnected || host.dataset.open !== 'true' || !geometryCustom) return;
    const rect = host.getBoundingClientRect(); clampWindow(rect.left, rect.top);
  });
  host.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || root.querySelector('dialog[open]')) return;
    hideWorkspace();
  });

  const divider = $('#dockDivider'); let dockDrag = null;
  $('#dockToggle').onclick = () => {
    if ($('#dockToggle').disabled) return;
    host.dataset.layout = host.dataset.layout === 'floating' ? 'auto' : 'floating';
    window.dispatchEvent(new CustomEvent('spga:layout-change'));
    if (host.dataset.open === 'true' && host.dataset.docked !== 'true' && geometryCustom) { const rect = host.getBoundingClientRect(); clampWindow(rect.left, rect.top); }
  };
  divider.addEventListener('pointerdown', event => {
    if (event.button !== 0 || host.dataset.docked !== 'true') return;
    dockDrag = { id: event.pointerId, x: event.clientX, width: host.getBoundingClientRect().width };
    divider.setPointerCapture?.(event.pointerId); event.preventDefault();
  });
  divider.addEventListener('pointermove', event => {
    if (!dockDrag || dockDrag.id !== event.pointerId) return;
    host.dataset.dockWidth = String(dockDrag.width + dockDrag.x - event.clientX);
    window.dispatchEvent(new CustomEvent('spga:layout-change'));
  });
  const endDockDrag = event => {
    if (!dockDrag || dockDrag.id !== event.pointerId) return;
    dockDrag = null;
    if (divider.hasPointerCapture?.(event.pointerId)) divider.releasePointerCapture(event.pointerId);
  };
  for (const type of ['pointerup','pointercancel','lostpointercapture']) divider.addEventListener(type, endDockDrag);
  divider.onkeydown = event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key) || host.dataset.docked !== 'true') return;
    event.preventDefault(); host.dataset.dockWidth = String(host.getBoundingClientRect().width + (event.key === 'ArrowLeft' ? 20 : -20));
    window.dispatchEvent(new CustomEvent('spga:layout-change'));
  };

  let importingBusy = false, importStopped = false, importGeneration = 0, importNeedsReview = false;
  let imported = [], importServices = null, importAccountId = 0;
  const pauseImport = ms => new Promise(resolve => setTimeout(resolve, ms));
  const ownList = () => {
    const list = importServices?.store.getState()?.messages?.customStickers;
    if (!Array.isArray(list)) throw Error(tr('请先打开 SeaTalk 爱心收藏面板'));
    return list;
  };
  const importedResourceIds = new Map();
  function savedStickerId(id) {
    const expected=importedResourceIds.get(id) || id;
    const match=ownList().find(item=>item.id===id || item.url===id || item.id===expected || item.url===expected);
    if (!match) return null;
    return [match.id,match.url].find(value=>validMetadataId(value)) || null;
  }
  const alreadySaved = id => savedStickerId(id) !== null;
  // Observe only the exact resource refresh performed by this confirmed native add.
  // Requests and responses pass through unchanged; no credentials or response bodies are stored.
  function observeImportRefresh(item, capture = null) {
    if (globalThis.__SPGA_TEST_MODE__ === true) return () => {};
    const services=capture?.services || importServices;
    const account=nativeWorkspaceAccountId(services), generation=importGeneration;
    const contextActive=capture?.active || (()=>generation===importGeneration && account===importAccountId);
    const originalFetch=window.fetch;
    const allowedHost=new URL(validPreviewUrl(services.fileUrl,item.gifId)).hostname;
    let active=true;
    const wrapped=function(input,init) {
      let matching=false;
      try {
        const request=input instanceof Request ? input : null;
        const url=new URL(request ? request.url : String(input),location.href);
        const headers=new Headers(init?.headers ?? request?.headers);
        matching=url.protocol==='https:' && url.hostname===allowedHost && url.pathname==='/refresh/' &&
          String(init?.method ?? request?.method ?? 'GET').toUpperCase()==='POST' && headers.get('fid')===item.gifId;
      } catch (_) { /* Leave unrelated requests untouched. */ }
      const response=originalFetch.apply(this,arguments);
      if (!matching) return response;
      return response.then(async result=>{
        if (active && result.ok) {
          try {
            const text=await result.clone().text();
            if(text.length<=65536) {
              const payload=JSON.parse(text);
              if(active && contextActive() &&
                nativeWorkspaceAccountId(services)===account && host.isConnected &&
                (!payload.ErrorCode || Number(payload.ErrorCode)===0) && validMetadataId(payload.FileName)) {
                assertWorkspaceAccount(); importedResourceIds.set(item.gifId,payload.FileName);
              }
            }
          } catch (_) { /* Missing evidence remains unconfirmed. */ }
        }
        return result;
      });
    };
    window.fetch=wrapped;
    return ()=>{active=false;if(window.fetch===wrapped)window.fetch=originalFetch;};
  }
  function validPreviewUrl(fileUrl, id) {
    const url = new URL(fileUrl(id));
    if (url.protocol !== 'https:' || url.hostname !== 'f.haiserve.com' ||
        !url.pathname.startsWith('/download/' + id)) throw Error(tr('无法生成安全的表情预览'));
    return url.href;
  }
  function favoritesServiceMessage(code) {
    if (code === 'ACCOUNT_CHANGED') return ui('账号已变化，请刷新 SeaTalk 后重新打开。','The account changed. Reload SeaTalk and reopen the helper.');
    if (code === 'FAVORITES_MODULES') return ui('收藏服务尚未载入，请稍后重新打开。','Favorites are not ready. Reopen the helper shortly.');
    if (code === 'FAVORITES_INCOMPATIBLE') return ui('无法识别当前版本的收藏服务，请检查助手更新。','This version of SeaTalk is not recognized. Check for a helper update.');
    return ui('无法核对当前账号，请确认已登录后重新打开。','Could not verify the account. Check that you are signed in and reopen the helper.');
  }
  function favoritesModulePlan() {
    const layout = readSeaTalkDeclarations();
    const styles = uniqueSeaTalkModule(layout.styles);
    const tags = layout.bundled ? styles : uniqueSeaTalkModule(layout.db);
    return { styles, tags, account: getFavoritesAccountModuleUrl(layout) };
  }
  async function discoverShareServices() {
    if (globalThis.__SPGA_TEST_MODE__ === true && globalThis.__SPGA_SHARE_FIXTURE_SERVICES__) {
      return globalThis.__SPGA_SHARE_FIXTURE_SERVICES__;
    }
    let module, constants, accountModule;
    try {
      const plan = favoritesModulePlan();
      const urls = [...new Set(Object.values(plan))];
      const loaded = new Map(await Promise.all(urls.map(async url => [url, await import(url)])));
      const current = favoritesModulePlan();
      if (Object.keys(plan).some(key => current[key] !== plan[key])) throw Error();
      module = loaded.get(plan.styles);
      constants = loaded.get(plan.tags);
      accountModule = loaded.get(plan.account);
    } catch (_) { throw Error('FAVORITES_MODULES'); }

    const one = (values, predicate) => {
      const found = values.filter(predicate);
      if (found.length !== 1) throw Error('FAVORITES_INCOMPATIBLE');
      return found[0];
    };
    // The combined bundle has many unrelated exports. Never call their custom toString methods.
    const matches = (fn, words) => {
      if (typeof fn !== 'function') return false;
      const source = Function.prototype.toString.call(fn);
      return words.every(word => source.includes(word));
    };
    const values = [...new Set(Object.values(module))];
    const actions = one(values, value => value && typeof value.actionAddCustomStickerFromMessage === 'function');
    const store = one(values, value => value && typeof value.getState === 'function' && typeof value.dispatch === 'function');
    const fileUrl = one(values, value => matches(value, ['blob:', 'maxWidth', 'gfsToken']));
    const tags = one(constants === module ? values : [...new Set(Object.values(constants))],
      value => value && typeof value === 'object' && typeof value.MESSAGE_CUSTOM_STICKER === 'string');
    const session = getFavoritesSession(accountModule);
    const senders = values.filter(value => matches(value, ['customSticker','MESSAGE_CUSTOM_STICKER','senderId','recipientId','sendMessage']));
    const sendSticker = typeof actions.actionSendStickerMessage === 'function' ? payload => actions.actionSendStickerMessage(payload) : senders.length === 1 ? senders[0] : null;
    const uploadStudioPng = typeof findStudioPngUploader==='function' ? findStudioPngUploader(values) : null;
    return { actions, store, fileUrl, session, sendSticker, uploadStudioPng, tag: tags.MESSAGE_CUSTOM_STICKER,
      accountId: () => {
        try { return getFavoritesSession(accountModule).userId; }
        catch (_) { return 0; }
      } };
  }
  $('#shareOpen').onclick = () => {
    if (busy() || !selection().length || selection().length > 100) return;
    const selected = items.filter(item => item.selected && !item.deleted);
    try {
      if (!$('#sharing').open) $('#shareText').open=false;
      $('#shareThumbs').replaceChildren(...selected.map(item=>{
        const img=document.createElement('img');img.src=item.url;img.alt=item.label;
        img.referrerPolicy='no-referrer';return img;
      }));
      $('#shareCode').value = encodeStickerShare(selected.map((item,index) => $('#shareIncludeMetadata').checked ?
        {gifId:item.gifId,label:item.label,keywords:item.metadata?.keywords || []} : {gifId:item.gifId,label:'Sticker '+(index+1)}));
      $('#shareStatus').textContent = ui(`共 ${selected.length} 个表情${selectionOutside() ? `，其中 ${selectionOutside()} 个不在当前筛选中` : ''}。`, `${selected.length} ${selected.length===1?'sticker':'stickers'}${selectionOutside() ? `, including ${selectionOutside()} outside the current filter` : ''}.`);
      if (openDialog($('#sharing'))) $('#shareCopy').focus();
    } catch (error) { $('#scanStatus').textContent = tr(error.message); notifyAction($('#scanStatus').textContent,'error'); }
  };
  $('#shareIncludeMetadata').onchange = () => $('#shareOpen').onclick();
  $('#shareCopy').onclick = async () => {
    try { await navigator.clipboard.writeText($('#shareCode').value); $('#shareStatus').textContent = tr('分享口令已复制，发给朋友即可。'); notifyAction($('#shareStatus').textContent); }
    catch (_) { $('#shareText').open=true;$('#shareCode').focus(); $('#shareCode').select(); $('#shareStatus').textContent = tr('请按 ⌘C / Ctrl+C 复制完整口令。'); notifyAction($('#shareStatus').textContent, 'info'); }
  };
  $('#shareClose').onclick = () => closeDialog($('#sharing'));
  const hasSharedDetails = item => Array.isArray(item.keywords);
  const importDetails = item => hasSharedDetails(item) && $('#shareImportMetadata').checked;
  const canSelectImport = item => item.saved ? importDetails(item) : item.ready;
  const updateImportButton = () => {
    $('#shareImportMetadata').closest('label').hidden = !imported.some(hasSharedDetails);
    $('#shareImportMetadata').disabled = importingBusy;
    $('#importConfirm').disabled = importingBusy || importNeedsReview || !imported.some(item => item.selected && canSelectImport(item));
  };
  $('#importOpen').onclick = () => {
    if (deleting || importingBusy || scanning) return;
    try { assertWorkspaceAccount(); } catch (error) { $('#scanStatus').textContent = tr(error.message); count(); return; }
    updateImportButton();
    if (openDialog($('#importing'))) $('#importCode').focus();
  };
  function cancelImport() {
    if (importingBusy) { importStopped = true; $('#importStatus').textContent = tr('正在停止后续添加，等待当前表情结果…'); return; }
    importGeneration++; closeDialog($('#importing'));
  }
  $('#importCancel').onclick = cancelImport;
  $('#importing').addEventListener('cancel', event => { event.preventDefault(); cancelImport(); });
  $('#importStop').onclick = () => { importStopped = true; $('#importStatus').textContent = tr('正在停止后续添加，等待当前表情结果…'); };
  $('#importCode').oninput = () => {
    if (importingBusy) return;
    importGeneration++; imported = []; $('#importPreview').replaceChildren();
    $('#importStatus').textContent = tr('口令已变化，请重新解析预览。'); updateImportButton();
  };
  $('#importSelect').onclick = () => {
    if (importingBusy) return;
    imported.forEach(item => { if (item.ready && !item.saved) { item.selected = true; item.check.checked = true; } });
    updateImportButton();
  };
  $('#importParse').onclick = async () => {
    if (importingBusy) return;
    const generation = ++importGeneration;
    importNeedsReview = false;
    imported = []; $('#importPreview').replaceChildren(); updateImportButton();
    try {
      const stickers = decodeStickerShare($('#importCode').value);
      $('#importStatus').textContent = tr('正在准备预览…');
      const found = await discoverShareServices().catch(error => { throw Error(favoritesServiceMessage(error.message)); });
      if (generation !== importGeneration || !$('#importing').open) return;
      importServices = found;
      const account = importServices.session;
      if (account.loggedIn !== true || !Number.isSafeInteger(account.userId) || account.userId <= 0) throw Error(tr('请先登录 SeaTalk'));
      importAccountId = nativeWorkspaceAccountId(importServices);
      if (importAccountId !== assertWorkspaceAccount()) throw Error(favoritesServiceMessage('ACCOUNT_CHANGED'));
      ownList();
      imported = stickers.map(item => ({ ...item, ready: false, selected: false, saved: alreadySaved(item.gifId), metadataPolicy:'keep',
        url: validPreviewUrl(importServices.fileUrl, item.gifId) }));
      updateImportButton();
      for (const item of imported) {
        const card = document.createElement('div'); card.className = 'import-card';
        const image = document.createElement('img'); image.alt = item.label; image.referrerPolicy = 'no-referrer';
        const label = document.createElement('label');
        const check = document.createElement('input'); check.type = 'checkbox'; check.disabled = !canSelectImport(item);
        check.setAttribute('aria-label', tr('添加 ') + item.label); item.check = check;
        const status = document.createElement('p'); status.style.fontSize = '12px';
        const savedStatus = hasSharedDetails(item) ? ui('已收藏 · 可导入名称和关键字','Already saved · Can import name and keywords') : tr('已收藏');
        status.textContent = item.saved ? savedStatus : tr('等待预览'); item.status = status;
        check.onchange = () => { item.selected = check.checked; updateImportButton(); };
        image.onload = () => {
          if (generation !== importGeneration) return;
          item.width = image.naturalWidth; item.height = image.naturalHeight;
          item.ready = item.width > 0 && item.height > 0 && item.width <= 20000 && item.height <= 20000;
          check.disabled = importingBusy || !canSelectImport(item);
          status.textContent = item.saved ? savedStatus : item.ready ? tr('预览就绪 · 可添加') : tr('图片尺寸无效');
          updateImportButton();
        };
        image.onerror = () => {
          if (generation !== importGeneration) return;
          item.ready = false; if (!item.saved) { item.selected = false; check.checked = false; } check.disabled = importingBusy || !canSelectImport(item);
          status.textContent = item.saved ? savedStatus : tr('预览不可用 · 不可添加'); updateImportButton();
        };
        label.append(check, item.label); card.append(image, label, status);
        if (hasSharedDetails(item) && personalRecords().has(savedStickerId(item.gifId) || item.gifId)) {
          const policy = document.createElement('select'); policy.setAttribute('aria-label',ui('重名处理 ','Name conflict for ')+item.label);
          policy.append(new Option(ui('保留我的名称，合并关键字','Keep my name and merge keywords'),'keep'),
            new Option(ui('使用分享名称，合并关键字','Use shared name and merge keywords'),'replace'));
          policy.disabled = !importDetails(item);
          policy.onchange = () => item.metadataPolicy = policy.value;
          item.policy = policy; card.append(policy);
        }
        $('#importPreview').append(card);
        image.src = item.url;
      }
      $('#importStatus').textContent = ui(`共 ${imported.length} 个表情，已收藏 ${imported.filter(item => item.saved).length} 个。请勾选预览成功的表情，确认后添加。`, `${imported.length} ${imported.length===1?'sticker':'stickers'}. Already saved: ${imported.filter(item => item.saved).length}. Select the ready previews, then confirm.`);
    } catch (error) {
      if (generation !== importGeneration) return;
      imported = []; $('#importPreview').replaceChildren();
      $('#importStatus').textContent = tr(error.message); updateImportButton();
    }
  };
  $('#shareImportMetadata').onchange=()=>{
    for(const item of imported){
      item.check.disabled=importingBusy || !canSelectImport(item);
      if(item.check.disabled){item.selected=false;item.check.checked=false;}
      if(item.policy)item.policy.disabled=importingBusy || !importDetails(item);
    }
    updateImportButton();
  };
  $('#importConfirm').onclick = async () => {
    if (importingBusy || deleting || sendingBusy || metadataSaving || scanning || importNeedsReview) return;
    try { assertWorkspaceAccount(); } catch (error) { $('#importStatus').textContent = tr(error.message); return; }
    const selected = imported.filter(item => item.selected && canSelectImport(item));
    if (!selected.length) return;
    const generation = importGeneration;
    const metadataRevision=personalSnapshot.revision,metadataPlan=new Map();
    try{
      if(selected.some(importDetails)){
        const current=personalRecords();
        for(const item of selected.filter(importDetails)){
          const savedId=savedStickerId(item.gifId) || item.gifId;
          const shared={label:item.label,keywords:[...item.keywords]};
          const replace=item.metadataPolicy==='replace', now=new Date().toISOString();
          mergeSharedPersonalRecord(current.get(savedId),shared,savedId,replace,now);
          metadataPlan.set(item.gifId,{shared,replace,now});
        }
      }
    }catch(error){$('#importStatus').textContent=metadataMessage(error.message);return;}
    importingBusy = true; importStopped = false;
    let stopObservingRefresh=()=>{};
    for (const id of ['importCode', 'importParse', 'importSelect', 'importConfirm', 'remove', 'scan']) $('#' + id).disabled = true;
    imported.forEach(item => { item.check.disabled = true; if(item.policy)item.policy.disabled=true; });
    $('#shareImportMetadata').disabled = true;
    $('#importStop').hidden = false; count();
    try {
      const newStickers=selected.filter(item=>!alreadySaved(item.gifId));
      const result = newStickers.length ? await addSharedStickers(newStickers, {
        accountId: () => nativeWorkspaceAccountId(importServices),
        active: () => host.isConnected && importGeneration === generation && nativeWorkspaceAccountId(importServices) === importAccountId,
        stopped: () => importStopped,
        has: alreadySaved, pause: pauseImport,
        report: text => $('#importStatus').textContent = ui(text, text.replace(/^正在添加 (\d+) \/ (\d+)…$/, 'Adding $1 / $2…')),
        add: item => {
          stopObservingRefresh();stopObservingRefresh=observeImportRefresh(item);
          return importServices.actions.actionAddCustomStickerFromMessage({tag:importServices.tag,
            content:{fileId:item.gifId,width:item.width,height:item.height}});
        },
      }) : {added:0,skipped:0,stopped:false};
      let notes=0;
      if(metadataPlan.size && !result.stopped){
        assertWorkspaceAccount();if(personalSnapshot.revision!==metadataRevision)throw Error('METADATA_CHANGED');
        const records=personalRecords();
        for(const [id,plan] of metadataPlan){
          const savedId=savedStickerId(id);
          if(!savedId)continue;
          records.set(savedId,mergeSharedPersonalRecord(records.get(savedId),plan.shared,savedId,plan.replace,plan.now));
          notes++;
        }
        if(notes)await savePersonalRows([...records.values()]);
      }
      const details = notes ? ui('已导入 ' + notes + ' 张表情的名称和关键字。', 'Imported names and keywords for ' + notes + (notes === 1 ? ' sticker. ' : ' stickers. ')) : '';
      $('#importStatus').textContent = details + ui(`页面收藏已观察到添加 ${result.added} 个，跳过 ${result.skipped} 个${result.stopped ? '，已停止后续添加' : ''}。请刷新 SeaTalk 核对保存结果。`, `Addition observed for ${result.added} stickers; ${result.skipped} skipped.${result.stopped ? ' Later additions stopped.' : ''} Reload SeaTalk to check saved results.`); notifyAction($('#importStatus').textContent, result.stopped ? 'info' : 'success');
    } catch (error) { importNeedsReview = true; $('#importStatus').textContent = error.message.startsWith('METADATA_') ? metadataMessage(error.message) : tr(error.message); notifyAction($('#importStatus').textContent, 'error'); }
    finally {
      stopObservingRefresh();
      importingBusy = false; $('#importStop').hidden = true;
      for (const id of ['importCode', 'importParse', 'importSelect', 'remove', 'scan']) $('#' + id).disabled = false;
      for (const item of imported) {
        try { item.saved = alreadySaved(item.gifId); } catch (_) { /* Keep uncertain results unconfirmed. */ }
        if (item.saved) {
          item.selected = false; item.check.checked = false; item.status.textContent = tr('已收藏');
          const canonicalId=savedStickerId(item.gifId);
          const existing = items.find(old => old.gifId === canonicalId);
          if (existing) existing.deleted = false;
          else {
            const native = ownList().find(entry => entry.id === canonicalId || entry.url === canonicalId);
            const number = items.length+1, providedName = known.get(canonicalId) || native?.name;
            const generatedName = providedName ? null : ui('收藏 '+number,'Favorite '+number);
            const originalLabel = String(providedName || generatedName).slice(0,80);
            items.push({gifId:canonicalId,label:originalLabel,originalLabel,generatedName,number,url:validPreviewUrl(importServices.fileUrl,canonicalId),existing:known.has(canonicalId),selected:false,animation:'unknown'});
          }
        }
        item.check.disabled = !canSelectImport(item);
        if(item.policy)item.policy.disabled=!importDetails(item);
      }
      refreshPersonalLabels(); updateImportButton(); render();
    }
  };
  host.addEventListener('keydown', event => {
    if (event.altKey && event.shiftKey && event.code === 'KeyJ') {
      event.preventDefault(); $('#hiddenTools').hidden = !$('#hiddenTools').hidden;
    }
  });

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
const localStudio={};
// Vector art for the square workshop. The only inputs are the local canvas
// and a normalized phase. Frames and foreground effects are independent.
function createStudioThemes({tau,at,paint,line,oval,gradient,gleam,disc,squareRim,edges,pulse,phase,clamp}){
  const paths=new Map();
  function ink(c,d,fill,edge,width){
    // All paths below are fixed artwork. Do not cache interpolated positions.
    if(!paths.has(d))paths.set(d,new Path2D(d));
    const path=paths.get(d);
    if(fill){c.fillStyle=fill;c.fill(path);}
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.lineJoin=c.lineCap='round';c.stroke(path);}
  }
  function mirror(c,draw){
    for(const sign of [-1,1]){
      c.save();c.scale(sign,1);draw(sign);c.restore();
    }
  }
  function box(c,x,y,w,h,r,color,edge,width){
    c.beginPath();c.roundRect(x,y,w,h,r);paint(c,color,edge,width);
  }

  // Sea. The small wave mark and lettering sit inside the lower frame.
  function seaMark(c,x,y,r){
    at(c,x,y,r/50,0,()=>{
      disc(c,0,0,50,'#02017c');c.clip();
      ink(c,'M-52-52H52V33C13 43 -8 14 -52 22Z','#4788f8');
      ink(c,'M-52-52H52V-2C22-6 5 21 -52 7Z','#00dff9');
      ink(c,'M-52-52H52V-14C-7-4 -12-29 -52-24Z','#00ae5e');
      ink(c,'M-52-52H52V-24C15-26 9-17-3-16C-24-19-32-26-52-24Z','#ff7600');
      ink(c,'M-52-52H52V-42C17-49-3-21-52-35Z','#ed272a');
    });
  }
  function seaWordmark(c){
    seaMark(c,-79,0,37);
    const navy='#060979';
    ink(c,'M-27 14Q-10 26 -3 15Q2 6 -15 1Q-32-4 -24-14Q-17-22-3-14',null,navy,11);
    ink(c,'M47 14C32 25 10 19 12-2C14-25 50-25 49 0H14',null,navy,11);
    oval(c,84,0,18,19.5,0,null,navy,11);
    line(c,103,-18,103,19,11,navy);
  }
  function seaFrame(c,t){
    const swell=Math.sin(t*tau),sky=gradient(c,0,0,640,820,['#123bb2','#007ffa','#00c3f9','#224ada']);
    squareRim(c,20,46,sky);squareRim(c,41,8,'#d3fdff');squareRim(c,6,6,'#91eaff');
    // Two bright currents pass one another along the upper and side edges.
    edges(c,k=>{
      if(k===2)return;
      for(let j=0;j<2;j++){
        const f=phase(t+j/2+k*.29),x=80+640*f;
        at(c,x,22,Math.sin(f*Math.PI),0,()=>{
          line(c,-69,0,31,0,11,'#7aefff');
          line(c,49,0,61,0,11,'#fff');
        });
      }
    });
    for(const s of [-1,1]){
      const x=400+s*344;
      gleam(c,x,56,38+13*pulse(2*t+s/4),'#1476d9');
      gleam(c,x,56,31+13*pulse(2*t+s/4),'#fff');
      gleam(c,x-s*53,36,9+8*pulse(t*2),'#abfbff');
    }
    c.beginPath();c.moveTo(-5,815);
    for(let i=-2;i<4;i++){
      const x=(i+t)*400,y=720;
      c.lineTo(x,y);c.bezierCurveTo(x+107,y-80,x+293,y+80,x+400,y);
    }
    c.lineTo(820,820);c.closePath();paint(c,'#0b7dee','#ddffff',13);
    at(c,400,800,1,0,()=>mirror(c,sign=>{
      const f=t+sign*.17,dy=12*Math.sin(tau*f);
      at(c,398+7*Math.sin(tau*f),dy,1,0,()=>{
        ink(c,'M33 45L-455 45V-24C-366-87-225-19-173-90C-121-164-218-183-240-143C-235-221-105-245-50-149Q-22-114 33-115Z',
          gradient(c,0,-202,0,3,['#72f1ff','#08b4fc','#1456ce']),'#e3fdff',12);
        ink(c,'M20 26H-396V-32C-258-30-123-26-98-104C-80-156-144-200-208-163C-158-224-53-161-52-108Q-43-51 16-83Z','#2682f2');
        ink(c,'M19 8H-346C-217-33-97-19-31-94Q-52-53 19-68Z','#0f43ad');
        ink(c,'M-213-171C-128-233-75-177-62-155Q-111-209-170-166Q-195-163-213-171Z','#f9ffff');
        ink(c,'M-312-56Q-258-79-190-54M-139-75Q-107-95-114-127',null,'#8cffff',8);
      });
      for(const [j,x,y,r] of [[0,132,-149,8],[1,175,-133,11],[2,246,-157,9],[3,92,-122,7]]){
        const q=2*f+j*.18;
        oval(c,x+9*Math.sin(tau*q),y-26*pulse(q),r*.8,r,sign*.45,'#d1ffff','#3588e3',3);
      }
    }));
    at(c,400,723+3*swell,1.22,0,()=>{
      box(c,-137,-52,274,105,52,'#fff','#133eab',6);
      seaWordmark(c);
    });
  }
  function reefFish(c,coral,t){
    const edge=coral?'#9f3e1e':'#123b8d',body=coral?'#ff9022':'#16c5ef';
    at(c,-18,0,1,.2*Math.sin(4*tau*t),()=>ink(c,'M5 0L-24-19Q-19-1-24 17Z',body,edge,5));
    ink(c,'M-23 0Q2-40 37 0Q4 41-23 0Z',body,edge,5);
    ink(c,'M2-15Q-7 0 2 15',null,'#fff8d0',8);disc(c,19,-2,4.3,edge);
  }
  function shoal(c,t){
    for(let i=0;i<6;i++){
      const sign=i%2?1:-1,p=phase(t+i*.167);
      const x=400+sign*(277+39*Math.sin(tau*(p*2+i/3))),y=810-820*p;
      at(c,x,y,i%3?.84:1.14,-1.12+.38*Math.sin(tau*p*2),()=>{
        c.globalAlpha=clamp(8*Math.min(p,1-p),0,1);
        reefFish(c,i%3===0,p);
        disc(c,54,-17,6,'#a7eeff');paint(c,null,'#138fe6',3);
        disc(c,69,-5,4,'#f7ffff');
      });
    }
  }

  // New Year. A vermilion paper-cut border, swaying gold cloud scrolls
  // and the lion's blinking eyes all share the same loop clock.
  function scroll(c,x,y,r,angle){
    at(c,x,y,r,angle,()=>{
      ink(c,'M-86 18C-108 15-98-28-63-18C-62-50-18-55-3-29C26-62 75-27 63-7Q91-12 101 20Z',
        '#ffb035','#861732',7);
      ink(c,'M-83 11C-99-4-68-22-61-7Q-53-39-23-31Q5-23-12-8C-26 4-49-11-31-17M-7 8Q15-40 45-22C61-8 37 12 32-3Q29-9 39-11M40 9Q75-10 87 12',
        null,'#fff4ad',7);
    });
  }
  function festival(c,t){
    const cherry='#ae1230',shine=gradient(c,0,0,742,800,['#ffcc50','#fff7b0','#e5891f','#fff0a2','#ffbd43']);
    squareRim(c,22,49,cherry);squareRim(c,21,29,'#f52e29');
    squareRim(c,8,5,shine);squareRim(c,42,9,shine);
    edges(c,k=>{
      for(let i=0;i<10;i++){
        const x=103+i*66,lit=pulse(2*t-(i+10*k)/10)**4;
        at(c,x,23,1,0,()=>{
          ink(c,'M-22 0L0-12L22 0L0 12Z',lit>.5?'#fff7b2':'#ff9226','#ffdf74',3);
          if(lit>.2)gleam(c,0,0,26*lit,'#fffce6');
        });
      }
    });
    for(const s of [-1,1]){
      const swing=.07*Math.sin(2*tau*t+s);
      scroll(c,400+s*311,47,.96,s*.07+swing);
      // Lion faces are inlaid into the bottom corners below the crop.
      at(c,400+s*286,714+3*Math.sin(2*tau*t+s),1.02,s*.06,()=>lion(c,t));
      scroll(c,400+s*321,774,.93,-s*.045+swing);
      scroll(c,400+s*366,737,.48,-s*.1+swing);
      for(const k of [0,1]){
        const x=400+s*(k?289:347),y=k?55:65;
        at(c,x,y,k?.64:1,swing*2,()=>{
          line(c,0,3,0,70,6,cherry);
          for(const dx of [-11,0,11])line(c,dx*.35,58,dx,110-Math.abs(dx),8,'#c91333');
          disc(c,0,42,18,'#a1162a');disc(c,0,42,13,'#ffe168');disc(c,0,42,6,cherry);
          line(c,-7,64,7,64,5,'#ffdb5b');
        });
      }
    }
    // Hand-lettered numerals keep the same widths in both locales.
    at(c,400,731,1,0,()=>{
      ink(c,'M-212 73Q-211 0-148-12Q-131-60-54-47Q0-88 54-47Q131-60 148-12Q211 0 212 73Z','#ac142e','#7d1023',15);
      ink(c,'M-212 73Q-211 0-148-12Q-131-60-54-47Q0-88 54-47Q131-60 148-12Q211 0 212 73Z','#e82722',shine,8);
      const two='M-21-12C-22-35 21-36 21-13Q21-1 4 8Q-17 18-21 31H22';
      const digits=[two,'M0-29C-31-29-31 31 0 31S31-29 0-29Z',two,'M-21-28H23Q-6-2-11 31'];
      digits.forEach((d,i)=>at(c,-97.5+i*65,5,1,0,()=>{
        ink(c,d,null,'#982024',22);ink(c,d,null,gradient(c,0,-28,0,34,['#fffcdc','#ffe678','#ffb72d']),15);
      }));
      for(const s of [-1,1])gleam(c,s*161,19,17+8*pulse(2*t+s/4),'#fff4a6');
    });
  }
  function lion(c,t){
    const red='#ef2526',dark='#6f172c',gold='#ffca37',cream='#fff8d7',coal='#2e1934';
    const blink=1-.9*pulse(t-.45)**100;
    ink(c,'M-39-38Q-80-57-73-3Q-79 39-31 45H31Q79 39 73-3Q80-57 39-38Q0-59-39-38Z',red,dark,5);
    mirror(c,s=>{
      at(c,61,-20,.98,.09*Math.sin(2*tau*t+s),()=>{
        ink(c,'M-5-8Q27-35 25-1Q24 18 0 17Z',gold,dark,5);
        oval(c,13,2,6,10,.52,red);
      });
      oval(c,38,5,30,28,-.16,cream,dark,4);
      oval(c,36,2,24,22,0,gold,red,4);
      at(c,34,2,1,0,()=>{
        c.scale(1,blink);
        disc(c,0,0,19,coal);disc(c,-6,-6,7,'#fff');disc(c,8,5,3,'#fffef7');
      });
      ink(c,'M13-22Q36-50 61-30Q73-19 64-12Q59-8 50-19Q36-31 23-15Z',cream,dark,4);
      ink(c,'M45 29Q60 18 68 28Q72 37 57 40L43 42Z',gold,dark,4);
    });
    disc(c,0,-33,20,dark);disc(c,0,-33,16,gold);disc(c,0,-33,11,'#11bca9');
    gleam(c,0,-34,8,'#fff9b0');
    box(c,-40,20,80,35,16,cream,dark,5);
    box(c,-30,27,60,20,9,dark);
    box(c,-20,39,40,6,3,'#ff7368');
    for(const dx of [-17,0,17])box(c,dx-6,26,12,10,3,'#fffdf3');
    mirror(c,()=>{
      ink(c,'M-1 14Q14 5 29 17Q43 24 52 17Q55 39 24 34L0 26Z',cream,dark,4);
    });
    oval(c,0,13,18,12,0,gold,dark,4);
    oval(c,0,11,9,5,0,'#fc5445');
  }
  function ingot(c){
    oval(c,0,-4,26,20,0,'#ffdd4b','#ae5313',5);
    ink(c,'M-47-19Q0 7 47-19L34 16Q29 29 0 29Q-29 29-34 16Z',
      gradient(c,0,-19,0,29,['#fff490','#ffb713','#ffdb4e']),'#a7481d',5);
    ink(c,'M-33-7Q0 10 33-7',null,'#fff7c0',5);
    gleam(c,-10,-14,12,'#ffffea');
  }
  function fortune(c,t){
    for(let i=0;i<10;i++){
      const f=phase(t+i*.3),x=400+(i%2?1:-1)*(265+43*Math.cos(tau*(f+i*.33))),y=-56+925*f;
      at(c,x,y,i%2?.83:1,.32*Math.sin(tau*f*2),()=>{
        if(i%3===0)ingot(c);
        else{
          c.scale(.43+.57*pulse(3*f),1);
          disc(c,0,0,27,'#ffad14');paint(c,null,'#a84018',5);
          disc(c,0,0,20,'#ffc72f');paint(c,null,'#fff093',4);
          box(c,-7,-7,14,14,2,'#c74417','#ffef8a',3);
        }
        gleam(c,24,-25,6+15*pulse(4*f),'#fff5af');
      });
    }
  }

  // Lamb. The scallops overlap to make a single continuous band of fleece.
  function clover(c){
    mirror(c,()=>{
      for(const sign of [-1,1]){
        c.save();c.scale(1,sign);
        ink(c,'M0 0C-4-15 4-44 21-36Q29-33 26-23C41-27 43-7 25-3Q14 1 0 0Z',
          '#59c868','#176851',4);
        line(c,7,-7,19,-17,3,'#ccf68c');c.restore();
      }
    });
    disc(c,0,0,6,'#ffe979');
  }
  function buttercup(c){
    for(let i=0;i<5;i++){
      c.rotate(tau/5);
      oval(c,0,-16,12,16,0,'#ffe37b','#b7652c',3);
    }
    disc(c,0,0,12,'#e78830');disc(c,0,0,8,'#ffc54c');disc(c,-4,-4,3,'#fffedc');
  }
  function fleece(c,t){
    squareRim(c,21,48,'#559686');
    edges(c,k=>{
      for(const layer of [0,1]){
        for(let i=0;i<11;i++){
          const x=40+72*i,y=12+5*Math.sin(tau*(t*2-i/11-k/4));
          disc(c,x,y,layer?46:51,layer?'#fff9dd':'#559686');
        }
      }
      for(let i=0;i<9;i++){
        const x=112+72*i;
        if(i%2===0)inkCurl(c,x,24,.58,.08*Math.sin(tau*2*t+i));
        else{
          oval(c,x+4,22,15,8,-.48,'#81c9a1');
          oval(c,x-12,16,10,6,.68,'#4c9880');
        }
      }
    });
    squareRim(c,6,10,'#378574');
    edges(c,k=>{
      const swish=.12*Math.sin(tau*(2*t+k*.25));
      at(c,67,60,1,swish,()=>{
        oval(c,35,-14,30,14,-.5,'#86cb75','#3f835a',5);
        oval(c,-20,31,29,14,-1.18,'#a8da78','#3f835a',5);
        at(c,2,2,1.43,.17,()=>buttercup(c));
        gleam(c,43,44,13+8*pulse(2*t+k*.25),'#ffb225');
      });
    });
    // Keep the lamb centred in the scalloped hem, clear of the portrait.
    at(c,400,721+3*Math.sin(2*tau*t),1.23,0,()=>{
      mirror(c,()=>{
        oval(c,103,21,24,11,-.64,'#a8da78','#3f835a',4);
        oval(c,116,29,19,9,.2,'#81c9a1','#3f835a',3);
      });
      lamb(c,t);
    });
  }
  function inkCurl(c,x,y,r,angle){
    at(c,x,y,r,angle,()=>{
      ink(c,'M-25 1C-13-37 33-21 21 8C14 28-18 17-8 0Q-4-6 3-1',null,'#d7a671',7);
    });
  }
  function lamb(c,t){
    const brown='#673d39',milk='#fffde9',apricot='#ffdaa8',wink=pulse(t-.57)**140;
    mirror(c,sign=>{
      at(c,50,-7,1,.18*Math.sin(tau*2*t+.4*sign),()=>{
        ink(c,'M-3-3Q39-13 40 15Q31 37 1 20Z',milk,brown,5);
        oval(c,21,11,13,6,.36,'#ff9d98');
      });
      oval(c,46,-17,24,24,.3,'#e9a763',brown,5);
      ink(c,'M31-29Q55-47 61-22C64-4 40-5 47-20',null,'#944f2b',4);
    });
    const puff='M-50-6Q-62-25-41-32Q-32-53-13-46Q5-61 20-44Q40-45 43-30Q63-23 53-4Q69 8 53 23Q53 38 34 39Q25 55 8 50Q-7 60-22 48Q-40 51-47 36Q-66 32-58 12Q-65 4-50-6Z';
    ink(c,puff,milk,brown,5);
    oval(c,0,9,45,34,0,apricot,brown,4);
    mirror(c,sign=>{
      oval(c,31,15,9,5,0,'#ff927c');
      oval(c,20,5,5.4,8*(1-wink*.8),0,'#442233');
      if(wink<.7)disc(c,18,2,1.8,'#fff');
    });
    ink(c,'M-6 12Q0 10 6 12L0 17Z',brown,brown,2);
    ink(c,'M-10 19Q-5 25 0 17Q5 25 10 19',null,brown,3);
    ink(c,'M-41-18Q-48-30-28-33Q-19-50 0-39Q19-52 30-30Q47-32 42-15Q33-4 20-13Q6 0-8-11Q-20-4-26-15Q-35-8-41-18Z',
      milk,brown,4);
    inkCurl(c,-2,-26,.48,.03);
    at(c,39,-24,.35,-.13,()=>buttercup(c));
  }
  function meadow(c,t){
    for(let i=0;i<10;i++){
      const f=phase(t+i*.29),x=400+(i%2?1:-1)*(261+42*Math.sin(tau*(f+i*.17))),y=884-967*f;
      at(c,x,y,.73+.24*pulse(f*2),tau*f+i,()=>{
        if(i%3===0)clover(c);else buttercup(c);
        gleam(c,42,-13,7+10*pulse(4*f),'#fffbd1');
      });
    }
  }

  function icon(c,id){
    if(id==='shoal')at(c,57,58,1.1,-.36,()=>reefFish(c,true,0));
    if(id==='fortune')at(c,56,54,1.03,-.2,()=>ingot(c));
    if(id==='meadow')at(c,56,56,1.21,.17,()=>clover(c));
  }
  return {icon,
    frames:[['sea','心 Sea 工作','Sea-rious Work',40,seaFrame],['festival','新年如意','New Year',42,festival],['fleece','小羊牧场','Lamb',39,fleece]],
    effects:[['shoal','鱼群','Fish',shoal],['fortune','元宝雨','Fortune',fortune],['meadow','幸运草','Clover',meadow]]};
}

// Shapes are authored at 800 x 800. Keep the face clear and make the
// silhouette readable when the finished avatar is only 32 pixels wide.
function createStudioOrnaments({TAU,clamp,disc,edges,squareRim,heart,faceWeight,berrySprig,sugarCane,cookieTrim,brightSnow,floatingHearts,confetti}){
  const tau=TAU;
  const phase=(n)=>n-Math.floor(n);
  const pulse=n=>.5+.5*Math.cos(tau*n);
  const seasonal=createStudioThemes({tau,at,paint,line,oval,gradient,gleam,disc,squareRim,edges,pulse,phase,clamp});
  const frames=[
    ['plain','无框','None',0],
    ...seasonal.frames,
    ['candy','圣诞糖','Candy',52,sugarCane],
    ['cookie','糖霜饼干','Cookie',63,cookieTrim],
    ['pine','松枝彩灯','Pine lights',54,pine],
    ['gala','流金 2027','Gold 2027',38,gala],
    ['lantern','红灯笼','Lanterns',39,lanterns],
    ['aurora','冰雪极光','Aurora',45,aurora],
    ['sakura','樱花','Sakura',37,blossoms],
    ['wave','海盐浪花','Waves',46,waves],
    ['paws','猫爪','Paws',41,paws],
    ['pixel','像素心','Pixel love',40,arcade],
    ['daisy','雏菊格纹','Daisies',48,gingham],
  ];
  const effects=[
    ['none','无特效','None'],
    ...seasonal.effects,
    ['visible','大雪花','Snow',brightSnow],
    ['bold','特大雪花','Blizzard',brightSnow],
    ['fireworks','烟花','Fireworks',fireworks],
    ['hearts','飘心','Hearts',floatingHearts],
    ['confetti','彩纸','Confetti',confetti],
    ['petals','花瓣','Petals',petals],
    ['bubbles','泡泡','Bubbles',bubbles]
  ];
  const index=list=>Object.fromEntries(list.map(row=>[row[0],row]));
  const border=index(frames),fx=index(effects);
  function at(c,x,y,r,a,fn){
    c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);fn();c.restore();
  }
  function paint(c,fill,edge,width){
    if(fill){c.fillStyle=fill;c.fill();}
    if(edge){c.lineWidth=width;c.strokeStyle=edge;c.lineJoin='round';c.stroke();}
  }
  function line(c,x,y,u,v,w,color){
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineCap='round';paint(c,null,color,w);
  }
  function shape(c,d,fill,color,width){
    c.beginPath();c.moveTo(d[0],d[1]);
    for(let i=2;i<d.length;i+=2)c.lineTo(d[i],d[i+1]);
    c.closePath();paint(c,fill,color,width);
  }
  function oval(c,x,y,a,b,angle,fill,color,width){
    c.beginPath();c.ellipse(x,y,a,b,angle,0,tau);paint(c,fill,color,width);
  }
  function gradient(c,x,y,x2,y2,colors){
    const g=c.createLinearGradient(x,y,x2,y2);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  }
  function gleam(c,x,y,r,color='#fffde3',a=0){
    at(c,x,y,r,a,()=>{
      c.beginPath();c.moveTo(0,-1);
      for(let i=0;i<4;i++){
        const dx=[1,0,-1,0][i],dy=[0,1,0,-1][i];
        c.quadraticCurveTo((dx+dy)*.13,(dy-dx)*.13,dx,dy);
      }
      paint(c,color);
    });
  }
  function corner(c,n,fn){
    for(let k=0;k<4;k+=n)at(c,400,400,1,k*tau/4,()=>{c.translate(-400,-400);fn(k);});
  }
  function pine(c,t){
    squareRim(c,26,59,'#103e41');squareRim(c,52,9,'#ffe191');
    const bulbs=['#ff4a53','#ffe462','#6cffff','#ff825f','#fff2ac'];
    edges(c,k=>{
      for(let i=0;i<22;i++){
        const x=39+i*34,tilt=.13*Math.sin(tau*(t+i/11));
        for(const side of [-1,1]){
          oval(c,x,26+side*12,30,10,.43*side+tilt,(i+k)%2?'#21805b':'#12644c');
          line(c,x-14,26+side*5,x+13,26+side*18,3,'#65b877');
        }
      }
      c.beginPath();c.moveTo(0,21);
      for(let i=0;i<4;i++)c.quadraticCurveTo(100+200*i,65,200+200*i,21);
      paint(c,null,'#093b2a',6);
      for(let i=0;i<8;i++){
        const q=8*k+i,x=i*92+78,y=30+8*Math.sin(tau*i/2+1);
        const light=pulse(t*2-q/4)**1.45;
        const ink=bulbs[q%5],r=13+light*10;
        disc(c,x,y,r+11,ink+'44');disc(c,x,y,r+4,'#0b4536');disc(c,x,y,r+1,ink);
        disc(c,x-3,y-4,4+7*light,'#fffce1');
        if(light>.54)gleam(c,x,y,37*(light-.35),'#fff');
      }
    });
    berrySprig(c,75,73,-.78+.06*Math.sin(tau*t*2));
    berrySprig(c,725,727,2.36+.06*Math.sin(tau*t*2));
  }
  // Gold numerals are paths, not a system font. A mirrored shine crosses
  // the double rule, with an enamel date plaque on the lower edge only.
  function gala(c,t){
    const dx=360*Math.sin(tau*t);
    const gold=gradient(c,dx-130,0,dx+1050,600,['#b37835','#ffde81','#fffbe6','#e59630','#fff1a3','#cd863b','#ffe699']);
    squareRim(c,19,41,'#202046');squareRim(c,7,10,gold);squareRim(c,29,8,gold);
    squareRim(c,39,6,'#fff2ba');
    edges(c,k=>{
      for(let i=0;i<13;i++){
        const v=pulse(2*t-i/13-k*.25)**5;
        gleam(c,100+i*50,19,8+v*18,v>.4?'#fff':'#ffc352');
      }
    });
    for(const [x,y,k] of [[58,56,0],[742,56,1],[53,747,1],[747,747,0]]){
      const v=pulse(t*2+k*.5);
      disc(c,x,y,33,'#181b39');gleam(c,x,y,49+v*13,'#ef9b34',.12);
      gleam(c,x,y,41+v*13,'#ffe474',.12);gleam(c,x,y,19+v*12);
      gleam(c,x+(x>400?-65:65),y,10+v*13,'#fff4b2');
    }
    c.beginPath();c.roundRect(252,700,296,95,34);paint(c,'#1a1c42',gold,10);
    const two=[-17,-16,-12,-24,10,-24,17,-17,17,-8,-17,16,-17,24,18,24];
    const zero=[-17,-14,-9,-24,9,-24,17,-14,17,14,9,24,-9,24,-17,14,-17,-14];
    const seven=[-17,-23,18,-23,-8,24];
    [two,zero,two,seven].forEach((d,i)=>{
      const x=311+i*59;c.beginPath();c.moveTo(x+d[0],748+d[1]);
      for(let j=2;j<d.length;j+=2)c.lineTo(x+d[j],748+d[j+1]);
      c.lineCap='round';paint(c,null,gold,14);
    });
    gleam(c,265,709,11+23*pulse(t*2));gleam(c,531,779,10+19*pulse(t*2+.5));
  }
  function lantern(c,x,y,s,angle){
    at(c,x,y,s,angle,()=>{
      line(c,0,0,0,20,5,'#ffdf7a');
      line(c,0,127,0,161,12,'#fec448');
      for(const dx of [-7,0,7])line(c,dx*.5,148,dx,173-Number(dx===0)*3,6,'#ffcc47');
      oval(c,0,76,57,54,0,'#ea2732','#84122e',8);
      oval(c,0,76,43,54,0,'#f8422e','#ffad3d',5);
      oval(c,0,76,20,54,0,'#ff6844','#ffd066',4);
      for(const yy of [17,123]){
        c.beginPath();c.roundRect(-25,yy,50,14,6);paint(c,'#ffe072','#a83125',4);
      }
      gleam(c,0,75,19,'#fff3a0');disc(c,-32,54,7,'#fff5c0');
    });
  }
  function lanterns(c,t){
    squareRim(c,19,42,'#9b1732');squareRim(c,18,28,'#e43033');squareRim(c,37,7,'#ffca56');
    edges(c,k=>{
      for(let i=0;i<9;i++){
        const x=80+80*i,v=pulse(2*t-i/9-k/2);
        shape(c,[x-15,19,x,6,x+15,19,x,32],v>.72?'#fff2a2':'#ff9e44');
        line(c,x+29,19,x+50,19,4,'#ffd36a');
      }
    });
    for(const side of [-1,1]){
      const tilt=side*.05+Math.sin(tau*t*2+side*.85)*.19;
      lantern(c,400+side*297,9,1.06,tilt);lantern(c,400+side*193,9,.65,tilt*.67);
      const x=400+side*338;
      at(c,x,744,1,0,()=>{
        c.beginPath();c.moveTo(-65,31);c.bezierCurveTo(-74,1,-54,-19,-30,-16);
        c.bezierCurveTo(-25,-57,40,-58,39,-16);c.bezierCurveTo(88,-18,88,43,58,43);
        c.lineTo(-55,43);c.closePath();paint(c,'#ffdc78','#b4351d',5);
        c.beginPath();c.arc(3,-8,19,.45,5.45);paint(c,null,'#f09926',6);
      });
    }
  }
  function crystal(c,x,y,size,angle){
    at(c,x,y,size,angle,()=>{
      for(let i=0;i<6;i++){
        c.rotate(tau/6);
        for(const [ink,w] of [['#467cca',.28],['#fff',.16]]){
          line(c,0,0,0,-.94,w,ink);line(c,-.23,-.73,0,-.49,w,ink);line(c,.23,-.73,0,-.49,w,ink);
        }
      }
      disc(c,0,0,.22,'#aeecff');disc(c,0,0,.11,'#fff');
    });
  }
  function aurora(c,t){
    const u=330*Math.cos(tau*t),v=330*Math.sin(tau*t);
    const g=gradient(c,u,v,800+u,800+v,['#96f7fc','#497cf4','#bc7cf6','#74fff1','#387adf','#cc8bff','#76edfc']);
    squareRim(c,22,49,g);squareRim(c,44,7,'#d6ffff');squareRim(c,5,7,'#ffffff9e');
    edges(c,k=>{
      for(let i=0;i<8;i++){
        const x=103+i*85;
        gleam(c,x,21,11+19*pulse(2*t+i/8+k/4)**2,'#f4fffe',.15);
      }
    });
    corner(c,2,()=>crystal(c,83,83,63,tau*t/6));
    corner(c,2,()=>{gleam(c,741,59,53,'#7bbdea');gleam(c,741,59,43,'#fff');});
  }
  function flower(c,x,y,r,angle,daisy=false){
    const pink='#bd4666',edge=daisy?'#457257':pink;
    at(c,x,y,r,angle,()=>{
      const count=daisy?8:5;
      for(let i=0;i<count;i++){
        c.rotate(tau/count);c.beginPath();
        if(daisy)c.ellipse(0,-.55,.24,.44,0,0,tau);
        else{
          c.moveTo(0,0);c.bezierCurveTo(-.21,-.11,-.61,-.78,-.15,-.97);
          c.lineTo(0,-.84);c.lineTo(.15,-.97);c.bezierCurveTo(.61,-.78,.21,-.11,0,0);
        }
        paint(c,daisy?'#fffef0':'#ffdfeb',edge,.055);
      }
      disc(c,0,0,daisy?.4:.35,daisy?'#ad612c':'#ff89a2');disc(c,0,0,.29,'#ffd259');
      disc(c,-.09,-.08,.095,'#fff5cd');
    });
  }
  function blossoms(c,t){
    squareRim(c,17,41,'#b54974');squareRim(c,20,34,'#ff99b7');squareRim(c,37,6,'#fff2f0');
    edges(c,k=>{
      for(let i=0;i<9;i++){
        const x=86+i*77,v=pulse(t*2+i/9+k/2);
        if(i%3)oval(c,x,20,22,8,.25-.6*v,'#ffebed');
        else flower(c,x,22,23+v*12,tau*t/5);
      }
    });
    corner(c,2,()=>{
      oval(c,139,59,38,15,-.55,'#7baf75','#fff7d3',5);
      oval(c,48,126,31,13,.53,'#94c880','#fff7d3',5);
      flower(c,81,79,69+.9*Math.sin(tau*t),-.12+tau*t/5);
      flower(c,148,35,35,.1-tau*t/5);
    });
    corner(c,2,()=>flower(c,747,54,49,.1-tau*t/5));
  }
  function starfish(c,x,y,r,angle){
    at(c,x,y,r,angle,()=>{
      c.beginPath();c.moveTo(0,-.94);
      for(let j=0;j<5;j++){
        c.bezierCurveTo(.14,-.98,.12,-.51,.23,-.32);
        c.quadraticCurveTo(.33,-.23,.89,-.29);c.rotate(tau/5);
      }
      c.closePath();paint(c,'#ff9142','#9d472d',.13);
      for(let j=0;j<5;j++){disc(c,0,-.48,.085,'#ffe6a2');c.rotate(tau/5);}
      disc(c,0,0,.13,'#ffc466');
    });
  }
  function waves(c,t){
    squareRim(c,22,50,'#1466ae');squareRim(c,29,36,'#26b2ca');
    edges(c,k=>{
      c.beginPath();c.moveTo(-1,-1);c.lineTo(801,-1);c.lineTo(715,85);c.lineTo(85,85);c.closePath();c.clip();
      for(const [y,d,ink] of [[51,12,'#f6fff8'],[42,12,'#8ae6da'],[28,10,'#139dc9'],[14,8,'#2357ad']]){
        c.beginPath();c.moveTo(-100,0);
        for(let i=-2;i<=7;i++){
          const x=(i+t)*800/6;
          c.lineTo(x,y);c.bezierCurveTo(x+43,y+d*2,x+104,y-d*2,x+800/6,y);
        }
        c.lineTo(1000,-1);c.closePath();paint(c,ink);
      }
      for(let i=0;i<13;i++){
        const x=25+i*63;disc(c,x,25+8*Math.cos(tau*(t-i/2)),3+4*pulse(t*2+i/6),'#defcff');
      }
    });
    corner(c,2,()=>starfish(c,69,72,62,.2+.23*Math.sin(tau*2*t)));
    corner(c,2,()=>{disc(c,748,55,27,'#efffff');disc(c,748,55,18,'#85eaf3');disc(c,741,48,7,'#fff');});
  }
  function paw(c,x,y,s,angle,ink){
    at(c,x,y,s,angle,()=>{
      c.beginPath();c.moveTo(0,.72);c.bezierCurveTo(-1.25,1.06,-.64,-.18,0,-.18);
      c.bezierCurveTo(.64,-.18,1.25,1.06,0,.72);paint(c,ink);
      for(const side of [-1,1]){
        oval(c,side*.74,-.12,.22,.3,side*.48,ink);
        oval(c,side*.28,-.61,.23,.31,side*.15,ink);
      }
    });
  }
  function paws(c,t){
    squareRim(c,20,45,'#714030');squareRim(c,21,34,'#ffda9b');squareRim(c,43,5,'#fff5dc');
    edges(c,k=>{
      for(let i=0;i<7;i++){
        const f=pulse(t*2-(i+7*k)/7)**3;
        const x=105+i*98,y=21+(i%2?-3:3);
        paw(c,x,y,16+9*f,1.4+(i%2?.3:-.3),f>.4?'#c84559':'#ae682f');
      }
    });
    for(const d of [-1,1]){
      at(c,400+d*338,62,1,d*(.15+.10*Math.sin(tau*t*2)),()=>{
        disc(c,0,0,62,'#744027');disc(c,0,0,55,'#fffae7');
        paw(c,0,0,46,d*.42,'#ff7a8b');
      });
      at(c,400+d*336,738,1,d*-.4,()=>{
        disc(c,0,0,51,'#744027');disc(c,0,0,45,'#fff3d6');
        paw(c,0,0,37,d*.1,'#b76a36');
      });
    }
  }
  function pixelHeart(c,x,y,s,ink){
    const d=[-4,-2,-3,-2,-3,-3,-1,-3,-1,-2,1,-2,1,-3,3,-3,3,-2,4,-2,4,1,3,1,3,2,2,2,2,3,1,3,1,4,-1,4,-1,3,-2,3,-2,2,-3,2,-3,1,-4,1];
    at(c,x,y,s,0,()=>{
      shape(c,d,ink,'#210e4f',1);
      c.fillStyle='#fffafa';c.fillRect(-2.65,-1.93,1.33,1.28);
    });
  }
  function arcade(c,t){
    squareRim(c,19,43,'#29104e');squareRim(c,5,9,'#ae92fe');squareRim(c,39,6,'#04f3ff');
    edges(c,k=>{
      for(let i=0;i<14;i++){
        const pass=pulse(t*2-i/14-k*.5)**5;
        c.fillStyle=pass>.35?'#ff77df':i%2?'#8060e0':'#c185fe';
        c.fillRect(62+49*i,13,34,16);
        if(pass>.65){c.fillStyle='#fff';c.fillRect(62+49*i,13,34,7);}
      }
    });
    corner(c,2,()=>pixelHeart(c,77,69,13+3*pulse(t*3),'#ff5792'));
    corner(c,2,()=>{
      c.fillStyle='#301156';c.fillRect(713,20,79,79);
      c.fillStyle='#5ceffc';c.fillRect(714,48,74,22);c.fillRect(740,23,22,74);
      c.fillStyle='#fbfdff';c.fillRect(740,48,22,22);
    });
  }
  function gingham(c,t){
    squareRim(c,24,53,'#40816c');squareRim(c,24,43,'#fdf7cf');squareRim(c,50,6,'#fffae6');
    edges(c,k=>{
      c.fillStyle='#4cb98da1';
      for(let i=0;i<16;i++)c.fillRect(7+i*50,3,25,42);
      c.fillRect(0,14,800,20);
      for(let i=0;i<26;i++)line(c,i*30+11,40,i*30+25,40,4,'#fffef3');
      for(let i=0;i<3;i++){
        const x=202+198*i;
        flower(c,x,27,29+5*pulse(i/3+2*t),tau*t/8,true);
      }
    });
    corner(c,1,k=>{
      const a=.25*Math.sin(tau*2*t+k);
      oval(c,129,68,38,17,-.55+a,'#368461','#fff7d5',6);
      flower(c,65,65,62,a,true);
    });
  }
  function fireworks(c,t){
    for(let i=0;i<7;i++){
      const p=phase(2*t+i/7),f=(p-.22)/.78,x=[114,633,188,679,105,587,390][i],y=[214,636,642,232,482,125,695][i];
      const color=['#ffe368','#ff82ad','#75f4ff','#ffc077'][i%4];
      if(f<0){
        const d=y+175*(1-p/.22);
        line(c,x,d,x,d+42,9,'#ffbc58');disc(c,x,d,8,'#fff6ce');continue;
      }
      const r=18+104*(1-(1-f)**3),a=f*f*52;
      at(c,x,y+a,1,i,()=>{
        c.globalAlpha=clamp((1-f)*2.4,0,1);
        if(f<.27)gleam(c,0,0,36*(1-f/.27),'#fff7bd');
        for(let arm=0;arm<12;arm++){
          c.rotate(tau/12);
          const q=r*(arm%2?.72:1),len=(1-f)*.37*q;
          line(c,0,-q+len,0,-q,15,'#70366590');
          line(c,0,-q+len,0,-q,11,color);disc(c,0,-q,5.8,'#ffffe6');
        }
      });
    }
  }
  function petals(c,t,s){
    for(let i=0;i<17;i++){
      const f=phase(t+i*.618),y=-99+1000*f;
      const x=400+(i%2?1:-1)*(234+84*Math.sin(tau*(f+i*.23))+28*Math.cos(tau*2*f));
      const size=27+9*(i%3);
      c.globalAlpha=.12+.88*faceWeight(x,y);
      at(c,x,y,size,(f*2+i)*tau/2,()=>{
        if(i%5===0)return flower(c,0,0,1.25,tau*f/5);
        c.scale(.55+.45*pulse(2*f+i*.7),1);
        c.beginPath();c.moveTo(0,1);c.bezierCurveTo(-.72,.63,-1.05,-.86,-.17,-1);
        c.lineTo(0,-.72);c.lineTo(.17,-1);c.bezierCurveTo(1.05,-.86,.72,.63,0,1);
        paint(c,gradient(c,0,-1,0,1,['#fff6f1','#ff94b3','#ff5e97']),'#b233687f',.1);
      });
    }
  }
  function bubbles(c,t){
    for(let i=0;i<14;i++){
      const p=phase(t+i*.618),x=400+(i%2?1:-1)*(234+81*Math.sin(tau*(p+i*.24)));
      const y=846-p*914,r=(i%3?35:62)*(1-.25*Math.sin(tau*(i+2*p)));
      const a=clamp(8*Math.min(p,1-p),0,1)*(.15+.85*faceWeight(x,y));
      c.globalAlpha=a;
      const g=c.createRadialGradient(x-r*.2,y-r*.28,1,x,y,r);
      g.addColorStop(0,'#baf7ff13');g.addColorStop(.62,'#a6eeff38');g.addColorStop(.88,'#6ad7f4a9');g.addColorStop(1,'#f9bcff');
      disc(c,x,y,r,g);paint(c,null,'#36649b99',9);paint(c,null,'#ddffff',6);
      oval(c,x-r*.37,y-r*.49,r*.26,r*.13,-.59,'#fff');disc(c,x+r*.43,y+r*.51,.12*r,'#ffebfb');
    }
  }
  const drawFrame=(c,id,t)=>border[id]?.[4]?.(c,t);
  const drawEffect=(c,state,t)=>{
    const key=state.fx==='snow'?(state.snowStyle==='bold'?'bold':'visible'):state.fx;
    fx[key]?.[3]?.(c,t,state);
  };
  function effectIcon(c,key){
    c.save();c.scale(c.canvas.width/112,c.canvas.width/112);
    if(key==='none'){
      c.beginPath();c.arc(56,56,40,0,tau);paint(c,null,'#8396ae',7);line(c,28,84,84,28,7,'#8396ae');
    }else if(key==='visible')crystal(c,56,56,43,0);
    else if(key==='bold'){crystal(c,38,61,37,.5);crystal(c,82,28,23,.15);crystal(c,84,86,18,.1);}
    else if(key==='hearts')heart(c,55,59,41,-.18,'#ff527e');
    else if(key==='petals')flower(c,56,55,51,.14);
    else if(key==='bubbles'){
      for(const [x,y,r] of [[39,65,34],[80,26,19],[86,78,14]]){
        disc(c,x,y,r,'#a6e6ff');paint(c,null,'#4e97cc',5);disc(c,x-.28*r,y-.33*r,.24*r,'#ffffff');
      }
    }else if(key==='confetti'){
      shape(c,[11,99,30,38,74,76],'#ffc646','#e68925',5);line(c,28,60,46,83,10,'#f25464');
      gleam(c,77,28,25,'#ad60df');line(c,80,52,98,47,11,'#f8437d');line(c,46,29,39,13,9,'#14c5cf');
    }else if(key==='fireworks')at(c,56,57,1,.18,()=>{
      for(let i=0;i<10;i++){
        c.rotate(tau/10);const color=['#f76c32','#f5a50b','#be55c4','#ef4067'][i%4];
        line(c,0,-14,0,-34,9,color);disc(c,0,-47,5,color);
      }
    });else seasonal.icon(c,key);
    c.restore();
  }
  return {frames,effects,effectIcon,drawFrame,drawEffect,trim:id=>border[id]?.[3]||0};
}

/* The preview, thumbnail and exports share one normalized square scene.
   Progress is cyclic on [0,1). No duplicate end frame or random jumps. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(x,hi));
  const random = (n) => {
    let x = n | 0;
    return () => {
      x = (Math.imul(x,1664525)+1013904223) >>> 0;
      return x / 4294967296;
    };
  };
  const canvas=(w,h=w)=>{
    const node=document.createElement('canvas');
    node.width=w;node.height=h;
    return node;
  };
  function readImage(img, sample=false) {
    const w=img.naturalWidth,h=img.naturalHeight;
    if(!w||!h||w*h>48000000||Math.max(w,h)>16384) throw Error('图片尺寸不合适，请使用 4800 万像素以内的图片。');
    const scale=Math.min(1,1600/Math.max(w,h));
    const layer=canvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
    const ctx=layer.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(img,0,0,layer.width,layer.height);
    const data=ctx.getImageData(0,0,layer.width,layer.height).data;
    // Keep transparent margins in the crop when an effect starts moving.
    let opaque=0,empty=0;
    for(let i=3;i<data.length;i+=4){
      if(data[i]<12)empty++;
      else opaque++;
    }
    if(!opaque)throw Error('这张图片是透明的，请换一张带有可见内容的图片。');
    return {layer,sample,hasTransparency:empty>layer.width*layer.height*.004,
      bounds:[0,0,layer.width,layer.height]};
  }
  const trimSize=s=>decor.trim(s.border);
  const overlayMoves=s=>s.fx!=='none' || !!(s.frameMotion && trimSize(s));
  const isPng=s=>!s.source.motion && !overlayMoves(s);
  function geometry(s) {
    const [, , w,h]=s.source.bounds;
    const trim=trimSize(s);
    const padded=!s.source.motion && s.source.hasTransparency;
    if(s.source.motion || padded){
      // Fit the complete animation inside the trim. A single pan and zoom
      // applies to every frame. Transparent stamps also fit in full, and
      // can be positioned freely rather than filling the entire crop.
      const frame=800-2*trim,size=frame*s.zoom/100,longest=Math.max(w,h);
      const width=size*(w/longest),height=size*(h/longest);
      const maxX=padded?width*.42:Math.max(0,(width-frame)/2);
      const maxY=padded?height*.42:Math.max(0,(height-frame)/2);
      return {frame,width,height,x:clamp(s.x,-maxX,maxX),y:clamp(s.y,-maxY,maxY),anchor:0,maxX,maxY};
    }
    // Fit the whole square crop inside the decorative trim. Switching frames
    // does not zoom the picture behind the trim or mask its four corners.
    const frame=800-2*trim;
    const scale=frame/Math.min(w,h)*s.zoom/100;
    const width=w*scale,height=h*scale;
    const maxX=Math.max(0,(width-frame)/2),maxY=Math.max(0,(height-frame)/2);
    return {frame,width,height,x:clamp(s.x,-maxX,maxX),y:clamp(s.y,-maxY,maxY),anchor:0,maxX,maxY};
  }
  function disc(c,x,y,r,color) {
    c.beginPath(); c.arc(x,y,r,0,TAU);
    if (color) {c.fillStyle=color;c.fill();}
  }
  function base(c,s,layer) {
    const side=c.canvas.width;
    c.save();c.scale(side/800,side/800);
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    const geo=geometry(s);
    const {width,height,x,y}=geo;
    if(!isPng(s)){
      // GIF encoding is opaque. Use the same neutral backing for a photo
      // and for a decoded animation, including partially transparent pixels.
      c.fillStyle='#f5f8fc';c.fillRect(0,0,800,800);
    }
    c.drawImage(layer,...s.source.bounds,400+x-width/2,400+y-height/2,width,height);
    c.restore();
  }
  // All motion is periodic. Keep the central face area clear even when a
  // particle drifts across the image rather than staying at either side.
  function faceWeight(x,y){
    const z=clamp((Math.hypot((x-400)/222,(y-356)/177)-.83)/.63,0,1);
    return z*z*(3-2*z);
  }
  // At 45 CSS pixels, 18 drawing units are one screen pixel. Keep a few
  // readable, staggered flakes near the rim and let the centre breathe.
  const haloSnow = (() => {
    const r=random(5839);
    const pieces=[];
    for(let i=0;i<64;i++) {
      const near=i%5===0;
      const lane=(i*5)%9;
      const baseX=near ? (i%2 ? 660:140)+(r()-.5)*108 : (lane+.2+r()*.6)*800/9;
      pieces.push({near,x:baseX,phase:(i*.61803398875+r()*.068)%1,spin:r(),
        amp:25+r()*36,radius:near?36+9*r():i%3===0?14+5*r():7.5+6*r(),
        alpha:near?.98:.70+.30*r()});
    }
    return pieces;
  })();
  function brightSnow(c,t,s){
    const n=Math.round(15+3.5*(s.density??6));
    const weight=s.snowStyle==='bold'?1.36:1.03;
    for(let i=0;i<n;i++){
      const v=haloSnow[i],p=t+v.spin;
      const f=(t+v.phase)%1;
      const y=-76+952*f;
      const offset=trimSize(s);
      const x=offset+(v.x+v.amp*Math.sin(TAU*p)+9*Math.sin(TAU*(p*2+v.phase)))*(1-offset/400);
      const w=faceWeight(x,y);
      const opacity=(v.near?.018:.07)+(v.near?.982:.93)*w;
      const size=v.radius*(.6+.4*w)*weight;
      c.globalAlpha=v.alpha*opacity;
      if(v.near){
        c.save();c.translate(x,y);c.rotate(TAU*p/6);c.scale(size,size);
        c.lineCap='round';c.lineJoin='round';c.beginPath();
        for(let arm=0;arm<6;arm++){
          // Build vertex coordinates explicitly so Skia, WebKit and native
          // browser Canvas all preserve six separate branches.
          const a=arm*TAU/6,ux=Math.cos(a),uy=Math.sin(a);
          c.moveTo(0,0);c.lineTo(ux,uy);
          c.moveTo(.74*ux-.20*uy,.74*uy+.20*ux);
          c.lineTo(.53*ux,.53*uy);
          c.lineTo(.74*ux+.20*uy,.74*uy-.20*ux);
        }
        c.strokeStyle='#143e6240';c.lineWidth=.27;c.stroke();
        c.strokeStyle='#f9ffff';c.lineWidth=.16;c.stroke();
        disc(c,0,0,.25,'#fff');c.restore();
      } else {
        disc(c,x,y+1.5,size+1.8,'#12415d4c');
        disc(c,x,y,size,'#fff');
      }
    }
  }
  function heart(c,x,y,r,a,color){
    c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);
    c.beginPath();c.moveTo(0,.98);
    c.bezierCurveTo(-.2,.8,-1.08,.32,-1.08,-.34);
    c.bezierCurveTo(-1.08,-.96,-.36,-1.12,0,-.57);
    c.bezierCurveTo(.36,-1.12,1.08,-.96,1.08,-.34);
    c.bezierCurveTo(1.08,.32,.2,.8,0,.98);
    c.lineJoin='round';c.lineWidth=.32;c.strokeStyle='#68203891';c.stroke();
    c.lineWidth=.21;c.strokeStyle='#fff5df';c.stroke();c.fillStyle=color;c.fill();
    c.beginPath();c.moveTo(-.74,-.31);c.quadraticCurveTo(-.73,-.56,-.5,-.58);
    c.lineCap='round';c.lineWidth=.15;c.strokeStyle='#fffbf4';c.stroke();c.restore();
  }
  function floatingHearts(c,t,s){
    const n=5+Math.round((s.density??6)*.85), margin=trimSize(s);
    const palette=['#ff3862','#ff7896','#ff4a52','#ff98b3'];
    for(let i=0;i<n;i++){
      const p=(t+(i+.1*Math.sin(i*4))/n)%1, side=i%2?1:-1;
      const lane=102+((i*67)%115);
      const y=880-960*p;
      const x=400+side*(400-margin-(lane+40*Math.sin(TAU*(p+i*.17))+10*Math.sin(TAU*2*p))*(1-margin/400));
      const w=faceWeight(x,y);
      const expansion=.91+.09*Math.sin(TAU*(3*p+i*.16));
      const size=(i%3===1?29:43)*expansion*(.62+.38*w);
      c.globalAlpha=(.10+.90*w)*clamp(7*Math.min(p,1-p),0,1);
      heart(c,x,y,size,.28*Math.sin(TAU*(2*p+i*.22)),palette[i%4]);
    }
  }
  const ribbonSeeds=(()=>{
    const rnd=random(1239);
    return Array.from({length:48},(_,i)=>({
      x:((i*7)%13+.15+rnd()*.7)*800/13,phase:(i*.381966+rnd()*.12)%1,spin:rnd(),
      depth:.73+.39*rnd(),side:i%2?-1:1,turns:2+Math.floor(rnd()*3)
    }));
  })();
  function confetti(c,t,s){
    const colors=['#ff3861','#53ddf4','#ffc42e','#85ecac','#ff7ed4','#f9ed7b'];
    const n=12+Math.round(2.8*(s.density??6));
    for(let i=0;i<n;i++){
      const v=ribbonSeeds[i],f=(t+v.phase)%1;
      const y=920*f-60;
      const x=v.x+v.side*56*Math.sin(TAU*(f+v.spin));
      const w=faceWeight(x,y);
      c.globalAlpha=.035+.965*w;
      c.save();c.translate(x,y);
      c.rotate(TAU*(v.spin+v.side*f)+.37*Math.sin(TAU*3*f));
      const scale=v.depth*(.62+.38*w);
      c.scale(scale*(.34+.66*Math.abs(Math.cos(TAU*(v.turns*f+v.spin)))),scale);
      c.beginPath();c.moveTo(-15,-31);c.quadraticCurveTo(-7,-5,-16,24);
      c.lineTo(13,33);c.quadraticCurveTo(24,2,14,-25);c.closePath();
      c.strokeStyle='#23144273';c.lineJoin='round';c.lineWidth=8;c.stroke();
      c.strokeStyle='#fff4df';c.lineWidth=4;c.stroke();c.fillStyle=colors[i%colors.length];c.fill();
      c.restore();
    }
  }
  function squareRim(c,inset,width,color){
    c.strokeStyle=color;c.lineWidth=width;c.lineJoin='miter';
    c.strokeRect(inset,inset,800-2*inset,800-2*inset);
  }
  // Draw on a 0..800 coordinate system, rotating the current edge to the top.
  function edges(c,draw){
    for(let i=0;i<4;i++){
      c.save();c.translate(400,400);c.rotate(i*TAU/4);c.translate(-400,-400);
      draw(i);c.restore();
    }
  }
  function berrySprig(c,x,y,angle){
    c.save();c.translate(x,y);c.rotate(angle);c.lineJoin='round';c.lineCap='round';
    for(const k of [1,-1]){
      c.save();c.scale(k,1);
      c.beginPath();c.moveTo(-9,0);c.quadraticCurveTo(12,-41,48,-43);
      c.quadraticCurveTo(46,-20,92,-24);c.quadraticCurveTo(79,4,104,18);
      c.quadraticCurveTo(76,16,59,41);c.quadraticCurveTo(36,20,17,37);c.closePath();
      c.lineWidth=14;c.strokeStyle='#fff3dc';c.stroke();
      c.lineWidth=6;c.strokeStyle='#0a482e';c.stroke();
      c.fillStyle=k===1?'#10804b':'#23a467';c.fill();
      c.beginPath();c.moveTo(3,2);c.quadraticCurveTo(50,-5,85,13);
      c.lineWidth=4;c.strokeStyle='#98db8b';c.stroke();c.restore();
    }
    for(const [bx,by] of [[-22,4],[14,-9],[11,24]]){
      disc(c,bx,by,22,'#82132e');disc(c,bx,by-2,17.5,'#f32741');
      disc(c,bx-5,by-8,5,'#fff7e2');
    }
    c.restore();
  }
  function sugarCane(c,t){
    // The repeat length divides each side evenly, so the stripes flow
    // clockwise through the mitred corners and never jump at the loop.
    squareRim(c,27,57,'#fff4d9');
    const span=800/7;
    edges(c,()=>{
      c.beginPath();c.moveTo(-1,-1);c.lineTo(801,-1);c.lineTo(750,51);c.lineTo(50,51);c.closePath();c.clip();
      c.fillStyle='#fff9ee';c.fillRect(0,0,800,52);
      for(let i=-2;i<9;i++){
        const x=(i+t)*span;
        for(const [off,width,col] of [[0,51,'#e41335'],[63,10,'#ed3351']]){
          c.fillStyle=col;c.beginPath();c.moveTo(x+off,-2);c.lineTo(x+off+width,-2);
          c.lineTo(x+off+width-39,54);c.lineTo(x+off-39,54);c.fill();
        }
      }
      const lacquer=c.createLinearGradient(0,0,0,51);
      for(const [p,k] of [[0,'#7e142631'],[.23,'#fff2d850'],[.49,'#ffffff00'],[.73,'#e4aa6808'],[1,'#810c2c49']])lacquer.addColorStop(p,k);
      c.fillStyle=lacquer;c.fillRect(0,0,800,52);
    });
    squareRim(c,3,6,'#c61c36');
    squareRim(c,50,5,'#a91b32');
    squareRim(c,56,6,'#fff4db');
    squareRim(c,60,2,'#63332078');
    const wiggle=.065*Math.sin(TAU*2*t);
    berrySprig(c,77,77,-Math.PI/4+wiggle);
    berrySprig(c,723,723,Math.PI*.75+wiggle);
  }
  function gingerbread(c,x,y,angle){
    c.save();c.translate(x,y);c.rotate(angle);c.lineJoin='round';c.lineCap='round';
    // One baked silhouette and a continuous icing contour at chat size.
    const limb=(a,b,d,e)=>{c.moveTo(a,b);c.lineTo(d,e);};
    for(const [color,delta] of [['#783719',20],['#fff6dd',12],['#c57631',0]]){
      c.strokeStyle=color;c.lineWidth=34+delta;
      c.beginPath();limb(-51,2,-25,12);limb(-25,12,25,12);limb(25,12,50,-5);
      limb(-21,58,-3,20);limb(21,58,3,20);c.stroke();
      disc(c,0,-32,37+delta/2,color);
    }
    disc(c,-13,-36,5,'#512821');disc(c,13,-36,5,'#512821');
    c.beginPath();c.arc(0,-31,15,.16*Math.PI,.84*Math.PI);c.strokeStyle='#fff5e5';c.lineWidth=4.7;c.stroke();
    for(const k of [1,-1]){
      disc(c,22*k,-27,5.5,'#ff9985');
      c.strokeStyle='#fff2db';c.lineWidth=5;c.beginPath();limb(k*39,-8,k*45,12);limb(k*11,46,k*29,37);c.stroke();
    }
    disc(c,0,12,7,'#e62e3a');disc(c,0,31,6,'#16714b');c.restore();
  }
  // Cache the biscuit separately from the photo so its icing stays above
  // moving effects without repainting the crumbs on every GIF frame.
  function bakedEdge(side){
    const rim=canvas(side),c=rim.getContext('2d');
    c.scale(side/800,side/800);
    squareRim(c,33,69,'#7a3519');
    squareRim(c,32,62,'#cf7631');
    squareRim(c,32,49,'#e6994d');
    const crumb=random(7522);
    edges(c,()=>{
      for(let i=0;i<100;i++)disc(c,crumb()*800,4+crumb()*55,1+crumb()*2.8,i%3?'#a6542180':'#ffdc8880');
      c.lineCap='round';c.lineJoin='round';
      for(const [y,stroke,weight] of [[54,'#90411e',19],[51,'#fff6da',15],[48,'#fffdf3',6]]){
        c.beginPath();c.moveTo(54,y);
        const span=692/10;
        for(let i=0;i<10;i++){
          const x=54+i*span;
          c.bezierCurveTo(x+13,y+19,x+span-13,y+19,x+span,y);
        }
        c.strokeStyle=stroke;c.lineWidth=weight;c.stroke();
      }
      for(let i=0;i<8;i++){
        const x=86+i*88;
        disc(c,x,25,8,'#ac5c2a');disc(c,x,23,6,'#fff2bf');
      }
    });
    squareRim(c,4,5,'#90431c');
    squareRim(c,9,3,'#fad085');
    return rim;
  }
  function cookieTrim(c,t){
    const palette=['#e93844','#168962','#ffc02b','#e8384f','#118965','#fff1c4'];
    edges(c,k=>{
      for(let i=0;i<7;i++){
        const pos=i+7*k;
        const pulse=Math.pow(.5+.5*Math.cos(TAU*(2*t-pos/7)),3);
        const x=118+i*94,y=30+4*pulse,r=12+8*pulse;
        disc(c,x,y+3,r+3,'#913f1d');disc(c,x,y,r+2,'#fff6dd');disc(c,x,y,r-1,palette[pos%palette.length]);
        disc(c,x-r*.27,y-r*.34,r*.23,'#fff9df');
      }
    });
    gingerbread(c,83,92,-.47+.15*Math.sin(TAU*2*t));
    gingerbread(c,718,704,.43-.15*Math.sin(TAU*2*t));
    for(const [x,y,k] of [[735,65,1],[64,735,-1]]){
      heart(c,x,y,39+8*Math.sin(TAU*(3*t+.1*k)),.32*k,'#ec3046');
    }
  }
  const decor=createStudioOrnaments({TAU,clamp,disc,edges,squareRim,heart,faceWeight,berrySprig,sugarCane,cookieTrim,brightSnow,floatingHearts,confetti});
  // Keep the frame on its own transparent surface. A still frame only needs
  // to be painted once, even over a GIF or a moving effect.
  function frameLayer(s,side){
    if(!trimSize(s))return null;
    const layer=canvas(side),c=layer.getContext('2d');
    const rim=s.border==='cookie'?bakedEdge(side):null;
    function paint(t){
      c.clearRect(0,0,side,side);
      if(rim)c.drawImage(rim,0,0);
      c.save();c.scale(side/800,side/800);
      decor.drawFrame(c,s.border,t);
      c.restore();
      return layer;
    }
    if(s.frameMotion)return paint;
    paint(.16);
    return ()=>layer;
  }
  function foreground(c,t,s) {
    if(s.fx==='none')return;
    c.save();c.scale(c.canvas.width/800,c.canvas.height/800);
    decor.drawEffect(c,s,t);
    c.restore();
  }
  function scene(s,side){
    const still=canvas(side);
    const frame=frameLayer(s,side);
    const png=isPng(s);
    const c=still.getContext('2d',{alpha:png});
    const frames=s.source.motion?.frames;
    let current=-1;
    function paint(index){
      base(c,s,frames?frames[index]:s.source.layer);
      current=index;
    }
    if(!frames)paint(0);
    return (target,phase,index=0)=>{
      const t=phase-Math.floor(phase);
      if(frames && current!==index)paint(index);
      if(png)target.clearRect(0,0,side,side);
      target.drawImage(still,0,0);
      foreground(target,t,s);
      if(frame)target.drawImage(frame(t),0,0);
    };
  }
  localStudio.AvatarArt=Object.freeze({readImage,geometry,scene,canvas,decor,overlayMoves,isPng});
})();

/*
 * Offline avatar export. An invocation takes ownership of the supplied RGBA
 * ArrayBuffers (including any other views sharing them). Every pixel is opaque.
 * delay is one value or one per frame, in milliseconds. GIF stores ticks
 * of 10 ms. maxBytes is an optional exclusive limit for size retries.
 * A single self-contained classic worker handles each request.
 */
(function () {
  'use strict';

  localStudio.encodeAvatarGif = async function encodeAvatarGif({
    width, height, frames, delay, maxBytes, onProgress, signal
  }) {
    const abortError = () => signal.reason || new DOMException('Export cancelled', 'AbortError');
    if (signal && signal.aborted) throw abortError();
    if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 65535)) {
      throw new RangeError('GIF dimensions must be integers from 1 to 65535');
    }
    if (!Array.isArray(frames) || !frames.length) throw new TypeError('Missing GIF frames');
    if (Array.isArray(delay) && delay.length !== frames.length) throw new RangeError('Expected one delay per frame');
    for (const ms of Array.isArray(delay) ? delay : [delay]) {
      if (!Number.isInteger(ms) || ms < 0 || Math.round(ms / 10) > 65535) {
        throw new RangeError('Invalid frame delay in milliseconds');
      }
    }
    if (maxBytes !== undefined && (!Number.isSafeInteger(maxBytes) || maxBytes <= 0)) {
      throw new RangeError('Invalid GIF size limit');
    }
    const transfers = new Set();
    for (const frame of frames) {
      if (!(frame instanceof Uint8ClampedArray) || frame.length !== width * height * 4) {
        throw new TypeError('Expected full-size RGBA Uint8ClampedArray frames');
      }
      transfers.add(frame.buffer);
    }
    const report = p => { if (onProgress) onProgress(p); };
    report(0);
    if (signal && signal.aborted) throw abortError();

    const source = [gifLibrary.toString(), '\n(', avatarWorker.toString(), ')();'];
    const url = URL.createObjectURL(new Blob(source, { type: 'text/javascript' }));
    let worker, cancel;
    try {
      worker = new Worker(url);
      return await new Promise((resolve, reject) => {
        cancel = () => reject(abortError());
        if (signal) signal.addEventListener('abort', cancel, { once: true });
        worker.onerror = e => reject(new Error(e.message || 'GIF worker failed'));
        worker.onmessageerror = () => reject(new Error('Cannot read GIF worker response'));
        worker.onmessage = ({ data }) => {
          try {
            if (typeof data === 'number') return report(data);
            if (data.error === 'GIF_TOO_LARGE') throw new RangeError(data.error);
            if (data.error) throw new Error(data.error);
            const result = new Blob([data.bytes], { type: 'image/gif' });
            report(1);
            resolve(result);
          } catch (error) { reject(error); }
        };
        worker.postMessage({ width, height, frames, delay, maxBytes }, Array.from(transfers));
      });
    } finally {
      if (signal && cancel) signal.removeEventListener('abort', cancel);
      if (worker) worker.terminate();
      URL.revokeObjectURL(url);
    }
  };

  function avatarWorker() {
    'use strict';
    const { quantize, GIFEncoder } = gifLibrary();

    // Include the actual portrait and a bounded sample of the moving highlights.
    // Sampling only changed pixels keeps small bright details in the palette.
    function buildPalette(pixels) {
      const base = pixels[0];
      const budget = Math.max(1, Math.floor(32768 / pixels.length));
      const samples = new Uint32Array(base.length + (pixels.length - 1) * budget);
      samples.set(base);
      let count = base.length;
      for (let t = 1; t < pixels.length; ++t) {
        const frame = pixels[t];
        let seen = 0, seed = t;
        for (let i = 0; i < frame.length; ++i) {
          if (frame[i] === base[i]) continue;
          // Deterministic reservoir sampling across the entire image.
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const j = seen < budget ? seen : Math.floor(seed / 4294967296 * (seen + 1));
          if (j < budget) samples[count + j] = frame[i];
          ++seen;
        }
        count += Math.min(seen, budget);
      }
      const colors = new Set();
      for (let i = 0; i < count; ++i) {
        colors.add(samples[i]);
        if (colors.size > 255) {
          return quantize(new Uint8Array(samples.buffer.slice(0, count * 4)), 255);
        }
      }
      // Preserve flat artwork exactly, including colors in the same RGB565 bin.
      return Array.from(colors, c => [c & 255, c >>> 8 & 255, c >>> 16 & 255]);
    }

    // A moving portrait can change completely after frame one. Sample every
    // pose equally and cap the quadratic quantizer's work on busy footage.
    function motionPalette(pixels) {
      const budget = Math.min(pixels[0].length, Math.max(1, Math.floor(131072 / pixels.length)));
      const samples = new Uint32Array(budget * pixels.length);
      const colors = new Set(), bins = new Uint8Array(65536);
      let used = 0, count = 0, seed = 53;
      for (const frame of pixels) {
        if (colors.size <= 255) {
          for (const color of frame) {
            colors.add(color);
            if (colors.size > 255) break;
          }
        }
        const stride = frame.length / budget;
        for (let i = 0; i < budget; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const color = frame[Math.floor((i + seed / 4294967296) * stride)];
          samples[count++] = color;
          const key = (color & 248) << 8 | (color >>> 5 & 2016) | (color >>> 19 & 31);
          if (!bins[key]) { bins[key] = 1; ++used; }
        }
      }
      if (colors.size <= 255) return Array.from(colors, c => [c & 255, c >>> 8 & 255, c >>> 16 & 255]);
      return quantize(new Uint8Array(samples.buffer), 255, {format: used > 8192 ? 'rgb444' : 'rgb565'});
    }

    // A stable, shared lookup prevents identical colors from shimmering.
    // For moving inputs preserve exact palette hits, then use a 256 KiB
    // RGB666 table instead of caching millions of distinct RGB values.
    function indexLookup(palette, moving) {
      const cache = new Map();
      const table = moving ? new Uint8Array(1 << 18) : null;
      if (moving) palette.forEach(([r,g,b],i) => cache.set((r | g << 8 | b << 16 | 0xff000000) >>> 0, i + 1));
      return function indexOf(color) {
        const known = cache.get(color);
        if (known !== undefined) return known;
        let r = color & 255, g = color >>> 8 & 255, b = color >>> 16 & 255, key;
        if (table) {
          key = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2;
          if (table[key]) return table[key];
          r = (r & 252) + 1.5; g = (g & 252) + 1.5; b = (b & 252) + 1.5;
        }
        let best = Infinity, index = 0;
        for (let i = 0; i < palette.length; ++i) {
          const rgb = palette[i];
          const dr = r - rgb[0], dg = g - rgb[1], db = b - rgb[2];
          const distance = dr * dr + dg * dg + db * db;
          if (distance < best) {
            best = distance;
            index = i + 1; // Zero is reserved for unchanged pixels.
            if (!distance) break;
          }
        }
        if (table) table[key] = index;
        else cache.set(color, index);
        return index;
      };
    }

    function encode({ width, height, frames, delay, maxBytes }) {
      const pixels = frames.map(frame => frame.byteOffset % 4
        ? new Uint32Array(frame.slice().buffer)
        : new Uint32Array(frame.buffer, frame.byteOffset, width * height));
      const moving = Array.isArray(delay);
      const palette = moving ? motionPalette(pixels) : buildPalette(pixels);
      const indexOf = indexLookup(palette, moving);
      self.postMessage(0.2);
      const gif = GIFEncoder({ initialCapacity: width * height });
      const previous = new Uint8Array(width * height);
      const delta = new Uint8Array(previous.length);
      for (let t = 0; t < pixels.length; ++t) {
        const frame = pixels[t], old = pixels[t - 1];
        let left = width, top = height, right = -1, bottom = -1;
        delta.fill(0);
        for (let i = 0; i < frame.length; ++i) {
          if (old && frame[i] === old[i]) continue;
          const index = indexOf(frame[i]);
          if (index === previous[i]) continue;
          delta[i] = previous[i] = index;
          const x = i % width, y = Math.floor(i / width);
          if (x < left) left = x;
          if (x > right) right = x;
          if (y < top) top = y;
          bottom = y;
        }
        // A 1x1 transparent no-op preserves the duration of an identical frame.
        if (right < 0) left = top = right = bottom = 0;
        const w = right - left + 1, h = bottom - top + 1;
        if (w !== width || top !== 0) {
          for (let y = 0; y < h; ++y) {
            const start = (top + y) * width + left;
            delta.copyWithin(y * w, start, start + w);
          }
        }
        gif.writeFrame(delta.subarray(0, w * h), w, h, {
          left, top, delay: moving ? delay[t] : delay, repeat: 0, dispose: 1,
          palette: t ? null : [[0, 0, 0], ...palette],
          transparent: t !== 0, transparentIndex: 0
        });
        // Reserve one byte for the trailer and stop before wasting time
        // encoding the rest of a rendition that already exceeds the limit.
        if (maxBytes && gif.bytesView().length + 1 >= maxBytes) throw new RangeError('GIF_TOO_LARGE');
        self.postMessage(0.4 + 0.59 * (t + 1) / pixels.length);
      }
      gif.finish();
      return gif.bytesView();
    }

    self.onmessage = ({ data }) => {
      try {
        const bytes = encode(data);
        self.postMessage({ bytes }, [bytes.buffer]);
      } catch (error) {
        self.postMessage({ error: error.message || String(error) });
      }
    };
  }

  /*
   * gifenc 1.0.3, bundled from npm's dist/gifenc.js with unused exports
   * and palettize helpers omitted. The image descriptor accepts offsets
   * for rectangular deltas. No runtime dependencies or network requests.

The MIT License (MIT)
Copyright (c) 2017 Matt DesLauriers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE
OR OTHER DEALINGS IN THE SOFTWARE.

  */
/*
  LZWEncoder.js
  Authors
  Kevin Weiner (original Java version - kweiner@fmsware.com)
  Thibault Imbert (AS3 version - bytearray.org)
  Johan Nordberg (JS version - code@johan-nordberg.com)
  Acknowledgements
  GIFCOMPR.C - GIF Image compression routines
  Lempel-Ziv compression based on 'compress'. GIF modifications by
  David Rowley (mgardi@watdcsu.waterloo.edu)
  GIF Image compression - modified 'compress'
  Based on: compress.c - File compression ala IEEE Computer, June 1984.
  By Authors: Spencer W. Thomas (decvax!harpo!utah-cs!utah-gr!thomas)
  Jim McKie (decvax!mcvax!jim)
  Steve Davies (decvax!vax135!petsd!peora!srd)
  Ken Turkowski (decvax!decwrl!turtlevax!ken)
  James A. Woods (decvax!ihnp4!ames!jaw)
  Joe Orost (decvax!vax135!petsd!joe)
  Matt DesLauriers (@mattdesl - V8/JS optimizations)
  Mathieu Henri (@p01 - JS optimization)
*/
// Modified from:
// https://github.com/mcychan/PnnQuant.js/blob/master/src/pnnquant.js

/* Fast pairwise nearest neighbor based algorithm for multilevel thresholding
Copyright (C) 2004-2019 Mark Tyler and Dmitry Groshev
Copyright (c) 2018-2021 Miller Cy Chan
* error measure; time used is proportional to number of bins squared - WJ */
  function gifLibrary() {
    // src/constants.js
    var constants_default = {
      signature: "GIF",
      version: "89a",
      trailer: 59,
      extensionIntroducer: 33,
      applicationExtensionLabel: 255,
      graphicControlExtensionLabel: 249,
      imageSeparator: 44,
      signatureSize: 3,
      versionSize: 3,
      globalColorTableFlagMask: 128,
      colorResolutionMask: 112,
      sortFlagMask: 8,
      globalColorTableSizeMask: 7,
      applicationIdentifierSize: 8,
      applicationAuthCodeSize: 3,
      disposalMethodMask: 28,
      userInputFlagMask: 2,
      transparentColorFlagMask: 1,
      localColorTableFlagMask: 128,
      interlaceFlagMask: 64,
      idSortFlagMask: 32,
      localColorTableSizeMask: 7
    };

    // src/stream.js
    function createStream(initialCapacity = 256) {
      let cursor = 0;
      let contents = new Uint8Array(initialCapacity);
      return {
        get buffer() {
          return contents.buffer;
        },
        reset() {
          cursor = 0;
        },
        bytesView() {
          return contents.subarray(0, cursor);
        },
        bytes() {
          return contents.slice(0, cursor);
        },
        writeByte(byte) {
          expand(cursor + 1);
          contents[cursor] = byte;
          cursor++;
        },
        writeBytes(data, offset = 0, byteLength = data.length) {
          expand(cursor + byteLength);
          for (let i = 0; i < byteLength; i++) {
            contents[cursor++] = data[i + offset];
          }
        },
        writeBytesView(data, offset = 0, byteLength = data.byteLength) {
          expand(cursor + byteLength);
          contents.set(data.subarray(offset, offset + byteLength), cursor);
          cursor += byteLength;
        }
      };
      function expand(newCapacity) {
        var prevCapacity = contents.length;
        if (prevCapacity >= newCapacity)
          return;
        var CAPACITY_DOUBLING_MAX = 1024 * 1024;
        newCapacity = Math.max(newCapacity, prevCapacity * (prevCapacity < CAPACITY_DOUBLING_MAX ? 2 : 1.125) >>> 0);
        if (prevCapacity != 0)
          newCapacity = Math.max(newCapacity, 256);
        const oldContents = contents;
        contents = new Uint8Array(newCapacity);
        if (cursor > 0)
          contents.set(oldContents.subarray(0, cursor), 0);
      }
    }

    // src/lzwEncode.js
    var BITS = 12;
    var DEFAULT_HSIZE = 5003;
    var MASKS = [
      0,
      1,
      3,
      7,
      15,
      31,
      63,
      127,
      255,
      511,
      1023,
      2047,
      4095,
      8191,
      16383,
      32767,
      65535
    ];
    function lzwEncode(width, height, pixels, colorDepth, outStream = createStream(512), accum = new Uint8Array(256), htab = new Int32Array(DEFAULT_HSIZE), codetab = new Int32Array(DEFAULT_HSIZE)) {
      const hsize = htab.length;
      const initCodeSize = Math.max(2, colorDepth);
      accum.fill(0);
      codetab.fill(0);
      htab.fill(-1);
      let cur_accum = 0;
      let cur_bits = 0;
      const init_bits = initCodeSize + 1;
      const g_init_bits = init_bits;
      let clear_flg = false;
      let n_bits = g_init_bits;
      let maxcode = (1 << n_bits) - 1;
      const ClearCode = 1 << init_bits - 1;
      const EOFCode = ClearCode + 1;
      let free_ent = ClearCode + 2;
      let a_count = 0;
      let ent = pixels[0];
      let hshift = 0;
      for (let fcode = hsize; fcode < 65536; fcode *= 2) {
        ++hshift;
      }
      hshift = 8 - hshift;
      outStream.writeByte(initCodeSize);
      output(ClearCode);
      const length = pixels.length;
      for (let idx = 1; idx < length; idx++) {
        next_block: {
          const c = pixels[idx];
          const fcode = (c << BITS) + ent;
          let i = c << hshift ^ ent;
          if (htab[i] === fcode) {
            ent = codetab[i];
            break next_block;
          }
          const disp = i === 0 ? 1 : hsize - i;
          while (htab[i] >= 0) {
            i -= disp;
            if (i < 0)
              i += hsize;
            if (htab[i] === fcode) {
              ent = codetab[i];
              break next_block;
            }
          }
          output(ent);
          ent = c;
          if (free_ent < 1 << BITS) {
            codetab[i] = free_ent++;
            htab[i] = fcode;
          } else {
            htab.fill(-1);
            free_ent = ClearCode + 2;
            clear_flg = true;
            output(ClearCode);
          }
        }
      }
      output(ent);
      output(EOFCode);
      outStream.writeByte(0);
      return outStream.bytesView();
      function output(code) {
        cur_accum &= MASKS[cur_bits];
        if (cur_bits > 0)
          cur_accum |= code << cur_bits;
        else
          cur_accum = code;
        cur_bits += n_bits;
        while (cur_bits >= 8) {
          accum[a_count++] = cur_accum & 255;
          if (a_count >= 254) {
            outStream.writeByte(a_count);
            outStream.writeBytesView(accum, 0, a_count);
            a_count = 0;
          }
          cur_accum >>= 8;
          cur_bits -= 8;
        }
        if (free_ent > maxcode || clear_flg) {
          if (clear_flg) {
            n_bits = g_init_bits;
            maxcode = (1 << n_bits) - 1;
            clear_flg = false;
          } else {
            ++n_bits;
            maxcode = n_bits === BITS ? 1 << n_bits : (1 << n_bits) - 1;
          }
        }
        if (code == EOFCode) {
          while (cur_bits > 0) {
            accum[a_count++] = cur_accum & 255;
            if (a_count >= 254) {
              outStream.writeByte(a_count);
              outStream.writeBytesView(accum, 0, a_count);
              a_count = 0;
            }
            cur_accum >>= 8;
            cur_bits -= 8;
          }
          if (a_count > 0) {
            outStream.writeByte(a_count);
            outStream.writeBytesView(accum, 0, a_count);
            a_count = 0;
          }
        }
      }
    }
    var lzwEncode_default = lzwEncode;

    // src/rgb-packing.js
    function rgb888_to_rgb565(r, g, b) {
      return r << 8 & 63488 | g << 2 & 992 | b >> 3;
    }
    function rgba8888_to_rgba4444(r, g, b, a) {
      return r >> 4 | g & 240 | (b & 240) << 4 | (a & 240) << 8;
    }
    function rgb888_to_rgb444(r, g, b) {
      return r >> 4 << 8 | g & 240 | b >> 4;
    }

    // src/pnnquant2.js
    function clamp(value, min, max) {
      return value < min ? min : value > max ? max : value;
    }
    function sqr(value) {
      return value * value;
    }
    function find_nn(bins, idx, hasAlpha) {
      var nn = 0;
      var err = 1e100;
      const bin1 = bins[idx];
      const n1 = bin1.cnt;
      const wa = bin1.ac;
      const wr = bin1.rc;
      const wg = bin1.gc;
      const wb = bin1.bc;
      for (var i = bin1.fw; i != 0; i = bins[i].fw) {
        const bin = bins[i];
        const n2 = bin.cnt;
        const nerr2 = n1 * n2 / (n1 + n2);
        if (nerr2 >= err)
          continue;
        var nerr = 0;
        if (hasAlpha) {
          nerr += nerr2 * sqr(bin.ac - wa);
          if (nerr >= err)
            continue;
        }
        nerr += nerr2 * sqr(bin.rc - wr);
        if (nerr >= err)
          continue;
        nerr += nerr2 * sqr(bin.gc - wg);
        if (nerr >= err)
          continue;
        nerr += nerr2 * sqr(bin.bc - wb);
        if (nerr >= err)
          continue;
        err = nerr;
        nn = i;
      }
      bin1.err = err;
      bin1.nn = nn;
    }
    function create_bin() {
      return {
        ac: 0,
        rc: 0,
        gc: 0,
        bc: 0,
        cnt: 0,
        nn: 0,
        fw: 0,
        bk: 0,
        tm: 0,
        mtm: 0,
        err: 0
      };
    }
    function create_bin_list(data, format) {
      const bincount = format === "rgb444" ? 4096 : 65536;
      const bins = new Array(bincount);
      const size = data.length;
      if (format === "rgba4444") {
        for (let i = 0; i < size; ++i) {
          const color = data[i];
          const a = color >> 24 & 255;
          const b = color >> 16 & 255;
          const g = color >> 8 & 255;
          const r = color & 255;
          const index = rgba8888_to_rgba4444(r, g, b, a);
          let bin = index in bins ? bins[index] : bins[index] = create_bin();
          bin.rc += r;
          bin.gc += g;
          bin.bc += b;
          bin.ac += a;
          bin.cnt++;
        }
      } else if (format === "rgb444") {
        for (let i = 0; i < size; ++i) {
          const color = data[i];
          const b = color >> 16 & 255;
          const g = color >> 8 & 255;
          const r = color & 255;
          const index = rgb888_to_rgb444(r, g, b);
          let bin = index in bins ? bins[index] : bins[index] = create_bin();
          bin.rc += r;
          bin.gc += g;
          bin.bc += b;
          bin.cnt++;
        }
      } else {
        for (let i = 0; i < size; ++i) {
          const color = data[i];
          const b = color >> 16 & 255;
          const g = color >> 8 & 255;
          const r = color & 255;
          const index = rgb888_to_rgb565(r, g, b);
          let bin = index in bins ? bins[index] : bins[index] = create_bin();
          bin.rc += r;
          bin.gc += g;
          bin.bc += b;
          bin.cnt++;
        }
      }
      return bins;
    }
    function quantize(rgba, maxColors, opts = {}) {
      const {
        format = "rgb565",
        clearAlpha = true,
        clearAlphaColor = 0,
        clearAlphaThreshold = 0,
        oneBitAlpha = false
      } = opts;
      if (!rgba || !rgba.buffer) {
        throw new Error("quantize() expected RGBA Uint8Array data");
      }
      if (!(rgba instanceof Uint8Array) && !(rgba instanceof Uint8ClampedArray)) {
        throw new Error("quantize() expected RGBA Uint8Array data");
      }
      const data = new Uint32Array(rgba.buffer);
      let useSqrt = opts.useSqrt !== false;
      const hasAlpha = format === "rgba4444";
      const bins = create_bin_list(data, format);
      const bincount = bins.length;
      const bincountMinusOne = bincount - 1;
      const heap = new Uint32Array(bincount + 1);
      var maxbins = 0;
      for (var i = 0; i < bincount; ++i) {
        const bin = bins[i];
        if (bin != null) {
          var d = 1 / bin.cnt;
          if (hasAlpha)
            bin.ac *= d;
          bin.rc *= d;
          bin.gc *= d;
          bin.bc *= d;
          bins[maxbins++] = bin;
        }
      }
      if (sqr(maxColors) / maxbins < 0.022) {
        useSqrt = false;
      }
      var i = 0;
      for (; i < maxbins - 1; ++i) {
        bins[i].fw = i + 1;
        bins[i + 1].bk = i;
        if (useSqrt)
          bins[i].cnt = Math.sqrt(bins[i].cnt);
      }
      if (useSqrt)
        bins[i].cnt = Math.sqrt(bins[i].cnt);
      var h, l, l2;
      for (i = 0; i < maxbins; ++i) {
        find_nn(bins, i, false);
        var err = bins[i].err;
        for (l = ++heap[0]; l > 1; l = l2) {
          l2 = l >> 1;
          if (bins[h = heap[l2]].err <= err)
            break;
          heap[l] = h;
        }
        heap[l] = i;
      }
      var extbins = maxbins - maxColors;
      for (i = 0; i < extbins; ) {
        var tb;
        for (; ; ) {
          var b1 = heap[1];
          tb = bins[b1];
          if (tb.tm >= tb.mtm && bins[tb.nn].mtm <= tb.tm)
            break;
          if (tb.mtm == bincountMinusOne)
            b1 = heap[1] = heap[heap[0]--];
          else {
            find_nn(bins, b1, false);
            tb.tm = i;
          }
          var err = bins[b1].err;
          for (l = 1; (l2 = l + l) <= heap[0]; l = l2) {
            if (l2 < heap[0] && bins[heap[l2]].err > bins[heap[l2 + 1]].err)
              l2++;
            if (err <= bins[h = heap[l2]].err)
              break;
            heap[l] = h;
          }
          heap[l] = b1;
        }
        var nb = bins[tb.nn];
        var n1 = tb.cnt;
        var n2 = nb.cnt;
        var d = 1 / (n1 + n2);
        if (hasAlpha)
          tb.ac = d * (n1 * tb.ac + n2 * nb.ac);
        tb.rc = d * (n1 * tb.rc + n2 * nb.rc);
        tb.gc = d * (n1 * tb.gc + n2 * nb.gc);
        tb.bc = d * (n1 * tb.bc + n2 * nb.bc);
        tb.cnt += nb.cnt;
        tb.mtm = ++i;
        bins[nb.bk].fw = nb.fw;
        bins[nb.fw].bk = nb.bk;
        nb.mtm = bincountMinusOne;
      }
      let palette = [];
      var k = 0;
      for (i = 0; ; ++k) {
        let r = clamp(Math.round(bins[i].rc), 0, 255);
        let g = clamp(Math.round(bins[i].gc), 0, 255);
        let b = clamp(Math.round(bins[i].bc), 0, 255);
        let a = 255;
        if (hasAlpha) {
          a = clamp(Math.round(bins[i].ac), 0, 255);
          if (oneBitAlpha) {
            const threshold = typeof oneBitAlpha === "number" ? oneBitAlpha : 127;
            a = a <= threshold ? 0 : 255;
          }
          if (clearAlpha && a <= clearAlphaThreshold) {
            r = g = b = clearAlphaColor;
            a = 0;
          }
        }
        const color = hasAlpha ? [r, g, b, a] : [r, g, b];
        const exists = existsInPalette(palette, color);
        if (!exists)
          palette.push(color);
        if ((i = bins[i].fw) == 0)
          break;
      }
      return palette;
    }
    function existsInPalette(palette, color) {
      for (let i = 0; i < palette.length; i++) {
        const p = palette[i];
        let matchesRGB = p[0] === color[0] && p[1] === color[1] && p[2] === color[2];
        let matchesAlpha = p.length >= 4 && color.length >= 4 ? p[3] === color[3] : true;
        if (matchesRGB && matchesAlpha)
          return true;
      }
      return false;
    }

    // src/index.js
    function GIFEncoder(opt = {}) {
      const {initialCapacity = 4096, auto = true} = opt;
      const stream = createStream(initialCapacity);
      const HSIZE = 5003;
      const accum = new Uint8Array(256);
      const htab = new Int32Array(HSIZE);
      const codetab = new Int32Array(HSIZE);
      let hasInit = false;
      return {
        reset() {
          stream.reset();
          hasInit = false;
        },
        finish() {
          stream.writeByte(constants_default.trailer);
        },
        bytes() {
          return stream.bytes();
        },
        bytesView() {
          return stream.bytesView();
        },
        get buffer() {
          return stream.buffer;
        },
        get stream() {
          return stream;
        },
        writeHeader,
        writeFrame(index, width, height, opts = {}) {
          const {
            transparent = false,
            transparentIndex = 0,
            delay = 0,
            palette = null,
            repeat = 0,
            colorDepth = 8,
            dispose = -1
          } = opts;
          let first = false;
          if (auto) {
            if (!hasInit) {
              first = true;
              writeHeader();
              hasInit = true;
            }
          } else {
            first = Boolean(opts.first);
          }
          width = Math.max(0, Math.floor(width));
          height = Math.max(0, Math.floor(height));
          if (first) {
            if (!palette) {
              throw new Error("First frame must include a { palette } option");
            }
            encodeLogicalScreenDescriptor(stream, width, height, palette, colorDepth);
            encodeColorTable(stream, palette);
            if (repeat >= 0) {
              encodeNetscapeExt(stream, repeat);
            }
          }
          const delayTime = Math.round(delay / 10);
          encodeGraphicControlExt(stream, dispose, delayTime, transparent, transparentIndex);
          const useLocalColorTable = Boolean(palette) && !first;
          encodeImageDescriptor(stream, width, height, useLocalColorTable ? palette : null, opts.left, opts.top);
          if (useLocalColorTable)
            encodeColorTable(stream, palette);
          encodePixels(stream, index, width, height, colorDepth, accum, htab, codetab);
        }
      };
      function writeHeader() {
        writeUTFBytes(stream, "GIF89a");
      }
    }
    function encodeGraphicControlExt(stream, dispose, delay, transparent, transparentIndex) {
      stream.writeByte(33);
      stream.writeByte(249);
      stream.writeByte(4);
      if (transparentIndex < 0) {
        transparentIndex = 0;
        transparent = false;
      }
      var transp, disp;
      if (!transparent) {
        transp = 0;
        disp = 0;
      } else {
        transp = 1;
        disp = 2;
      }
      if (dispose >= 0) {
        disp = dispose & 7;
      }
      disp <<= 2;
      const userInput = 0;
      stream.writeByte(0 | disp | userInput | transp);
      writeUInt16(stream, delay);
      stream.writeByte(transparentIndex || 0);
      stream.writeByte(0);
    }
    function encodeLogicalScreenDescriptor(stream, width, height, palette, colorDepth = 8) {
      const globalColorTableFlag = 1;
      const sortFlag = 0;
      const globalColorTableSize = colorTableSize(palette.length) - 1;
      const fields = globalColorTableFlag << 7 | colorDepth - 1 << 4 | sortFlag << 3 | globalColorTableSize;
      const backgroundColorIndex = 0;
      const pixelAspectRatio = 0;
      writeUInt16(stream, width);
      writeUInt16(stream, height);
      stream.writeBytes([fields, backgroundColorIndex, pixelAspectRatio]);
    }
    function encodeNetscapeExt(stream, repeat) {
      stream.writeByte(33);
      stream.writeByte(255);
      stream.writeByte(11);
      writeUTFBytes(stream, "NETSCAPE2.0");
      stream.writeByte(3);
      stream.writeByte(1);
      writeUInt16(stream, repeat);
      stream.writeByte(0);
    }
    function encodeColorTable(stream, palette) {
      const colorTableLength = 1 << colorTableSize(palette.length);
      for (let i = 0; i < colorTableLength; i++) {
        let color = [0, 0, 0];
        if (i < palette.length) {
          color = palette[i];
        }
        stream.writeByte(color[0]);
        stream.writeByte(color[1]);
        stream.writeByte(color[2]);
      }
    }
    function encodeImageDescriptor(stream, width, height, localPalette, left = 0, top = 0) {
      stream.writeByte(44);
      writeUInt16(stream, left);
      writeUInt16(stream, top);
      writeUInt16(stream, width);
      writeUInt16(stream, height);
      if (localPalette) {
        const interlace = 0;
        const sorted = 0;
        const palSize = colorTableSize(localPalette.length) - 1;
        stream.writeByte(128 | interlace | sorted | 0 | palSize);
      } else {
        stream.writeByte(0);
      }
    }
    function encodePixels(stream, index, width, height, colorDepth = 8, accum, htab, codetab) {
      lzwEncode_default(width, height, index, colorDepth, stream, accum, htab, codetab);
    }
    function writeUInt16(stream, short) {
      stream.writeByte(short & 255);
      stream.writeByte(short >> 8 & 255);
    }
    function writeUTFBytes(stream, text) {
      for (var i = 0; i < text.length; i++) {
        stream.writeByte(text.charCodeAt(i));
      }
    }
    function colorTableSize(length) {
      return Math.max(Math.ceil(Math.log2(length)), 1);
    }
    return { GIFEncoder, quantize };
  }
})();

  function readUint32(bytes, offset, littleEndian = false) {
    if (offset < 0 || offset + 4 > bytes.length) {
      return -1;
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4);
    return view.getUint32(0, littleEndian);
  }

  function readAscii(bytes, offset, length) {
    if (offset < 0 || offset + length > bytes.length) {
      return "";
    }
    return String.fromCharCode(...bytes.subarray(offset, offset + length));
  }

  /**
   * 跳过 GIF 中由多个“小数据块”组成的内容。
   * 每段开头的 1 字节表示该段长度，长度为 0 表示结束。
   * @returns {number} 下一段结构的位置；-1 表示文件不完整
   */
  function skipGifSubBlocks(bytes, startOffset) {
    let offset = startOffset;
    while (offset < bytes.length) {
      const blockLength = bytes[offset];
      offset += 1;
      if (blockLength === 0) {
        return offset;
      }
      if (offset + blockLength > bytes.length) {
        return -1;
      }
      offset += blockLength;
    }
    return -1;
  }

  /**
   * 严格解析 GIF 结构并统计真正的图像帧。
   * 不能简单搜索 0x2C，因为压缩数据里也可能碰巧出现同一个字节。
   */
  function countGifFrames(bytes) {
    const signature = readAscii(bytes, 0, 6);
    if (signature !== "GIF87a" && signature !== "GIF89a") {
      return -1;
    }
    if (bytes.length < 13) {
      return -1;
    }

    const logicalScreenPacked = bytes[10];
    let offset = 13;
    if (logicalScreenPacked & 0x80) {
      const globalColorTableLength = 3 * (2 ** ((logicalScreenPacked & 0x07) + 1));
      offset += globalColorTableLength;
    }

    let frameCount = 0;
    while (offset < bytes.length) {
      const marker = bytes[offset];
      offset += 1;

      if (marker === 0x3b) {
        return frameCount;
      }

      if (marker === 0x21) {
        // 扩展块：跳过扩展标签，再跳过后续所有子块。
        if (offset >= bytes.length) {
          return -1;
        }
        offset += 1;
        offset = skipGifSubBlocks(bytes, offset);
        if (offset < 0) {
          return -1;
        }
        continue;
      }

      if (marker === 0x2c) {
        // 图像描述符固定占 9 字节，随后可能有局部颜色表和 LZW 数据。
        if (offset + 9 > bytes.length) {
          return -1;
        }
        const imagePacked = bytes[offset + 8];
        offset += 9;
        if (imagePacked & 0x80) {
          const localColorTableLength = 3 * (2 ** ((imagePacked & 0x07) + 1));
          offset += localColorTableLength;
        }
        if (offset >= bytes.length) {
          return -1;
        }

        // 跳过 LZW 最小码长字节，再跳过压缩图像子块。
        offset += 1;
        offset = skipGifSubBlocks(bytes, offset);
        if (offset < 0) {
          return -1;
        }

        frameCount += 1;

        continue;
      }

      // 出现 GIF 规范之外的结构时不猜测，按“无法确认”处理。
      return -1;
    }

    return -1;
  }

  function countAnimatedWebpFrames(bytes) {
    if (readAscii(bytes, 0, 4) !== "RIFF" || readAscii(bytes, 8, 4) !== "WEBP") {
      return -1;
    }

    let offset = 12;
    let frameCount = 0;
    while (offset + 8 <= bytes.length) {
      const chunkType = readAscii(bytes, offset, 4);
      const chunkLength = readUint32(bytes, offset + 4, true);
      if (chunkLength < 0) {
        return -1;
      }

      const dataStart = offset + 8;
      const nextOffset = dataStart + chunkLength + (chunkLength % 2);
      if (nextOffset > bytes.length) {
        return -1;
      }

      if (chunkType === "ANMF") {
        frameCount += 1;
        if (frameCount >= 2) {
          return frameCount;
        }
      }
      offset = nextOffset;
    }

    return frameCount;
  }

  function countAnimatedPngFrames(bytes) {
    const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (bytes.length < pngSignature.length || !pngSignature.every((value, index) => bytes[index] === value)) {
      return -1;
    }

    let offset = 8;
    while (offset + 12 <= bytes.length) {
      const chunkLength = readUint32(bytes, offset, false);
      const chunkType = readAscii(bytes, offset + 4, 4);
      if (chunkLength < 0 || offset + 12 + chunkLength > bytes.length) {
        return -1;
      }

      if (chunkType === "acTL") {
        if (chunkLength < 8) {
          return -1;
        }
        return readUint32(bytes, offset + 8, false);
      }
      if (chunkType === "IEND") {
        return 0;
      }
      offset += 12 + chunkLength;
    }

    return -1;
  }

  /**
   * 根据文件真实内容识别格式并数帧，而不是相信网址后缀或服务器文件名。
   * @returns {{ verified: boolean, animated: boolean, format: string, frameCount: number }}
   */
  function detectAnimationFromBytes(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || 0);
    let format = "unknown";
    let frameCount = -1;

    const gifSignature = readAscii(bytes, 0, 6);
    if (gifSignature === "GIF87a" || gifSignature === "GIF89a") {
      format = "gif";
      frameCount = countGifFrames(bytes);
    } else if (readAscii(bytes, 0, 4) === "RIFF" && readAscii(bytes, 8, 4) === "WEBP") {
      format = "webp";
      frameCount = countAnimatedWebpFrames(bytes);
    } else {
      const pngFrameCount = countAnimatedPngFrames(bytes);
      if (pngFrameCount >= 0) {
        format = "png";
        frameCount = pngFrameCount;
      }
    }

    return {
      verified: frameCount >= 0,
      animated: frameCount >= 2,
      format,
      frameCount,
    };
  }


// Decode the original logical screen in order. GIF image blocks may contain
// just the changed rectangle. Sampling a playing <img> loses frames and timing.
// GIF_INVALID rejects incomplete animations. GIF_LIMIT rejects sources above
// 20 MiB, 4096 px on either side, 240 frames or 128M logical screen pixels.
// Keep at most 16M pixels of composited output, with a 512 px longest side.
async function decodeStudioGif(bytes,signal){
  const invalid=()=>{throw Error('GIF_INVALID');};
  const limit=()=>{throw Error('GIF_LIMIT');};
  const check=()=>{if(signal?.aborted)throw signal.reason || new DOMException('Cancelled','AbortError');};
  check();
  if(!ArrayBuffer.isView(bytes) || bytes.BYTES_PER_ELEMENT!==1 || bytes.length<14)invalid();
  if(bytes.length>20*1024*1024)limit();
  const data=new Uint8Array(bytes);
  if(!['GIF87a','GIF89a'].includes(String.fromCharCode(...data.subarray(0,6))))invalid();
  let pos=6;
  function take(n){
    const start=pos;
    pos+=n;
    if(pos>data.length)invalid();
    return start;
  }
  const byte=()=>data[take(1)];
  const word=()=>byte()+256*byte();
  const screenW=word(),screenH=word(),area=screenW*screenH;
  if(!area)invalid();
  if(screenW>4096 || screenH>4096)limit();
  function colors(flags){
    if(!(flags&128))return null;
    const palette=new Uint32Array(2<<(flags&7));
    const rgba=new Uint8Array(palette.buffer);
    for(let i=0;i<rgba.length;i+=4){
      rgba[i]=byte();rgba[i+1]=byte();rgba[i+2]=byte();rgba[i+3]=255;
    }
    return palette;
  }
  function skipBlocks(){
    for(let size=byte();size;size=byte())take(size);
  }
  const flags=byte();take(2);
  const globalTable=colors(flags),images=[];
  let control;
  // Check every descriptor and the aggregate work budget before allocating
  // a canvas. A plain-text rendering block cannot safely stand in for a frame.
  for(;;){
    const marker=byte();
    if(marker===0x3b)break;
    if(marker===0x21){
      const kind=byte();
      if(kind===0xf9){
        if(control || byte()!==4)invalid();
        const options=byte(),ticks=word(),index=byte();
        const disposal=(options>>2)&7;
        if(byte()!==0 || disposal>3 || (options&0xe0))invalid();
        // GIF uses hundredths of a second. Browsers treat 0/1 as 100 ms.
        control={delay:ticks<2?100:ticks*10,transparent:options&1?index:-1,disposal};
      }else{
        if(kind===0x01)invalid();
        skipBlocks();
      }
      continue;
    }
    if(marker!==0x2c)invalid();
    if(images.length>=240 || area*(images.length+1)>128000000)limit();
    const left=word(),top=word(),w=word(),h=word(),packed=byte();
    if(!w || !h || left+w>screenW || top+h>screenH || (packed&0x18))invalid();
    const table=colors(packed)||globalTable;
    const depth=byte(),start=pos;
    if(!table || depth<2 || depth>8 || !data[start])invalid();
    skipBlocks();
    images.push({left,top,w,h,interlaced:!!(packed&64),table,depth,start,
      ...(control || {delay:100,transparent:-1,disposal:0})});
    control=null;
  }
  if(pos!==data.length || control || images.length<2)invalid();

  // A 12-bit GIF LZW dictionary. Reads stop at this image's sub-block
  // terminator. Both short rasters and surplus pixels invalidate the image.
  const scratch=new Uint8Array(Math.max(...images.map(i=>i.w*i.h)));
  const prefix=new Uint16Array(4096),suffix=new Uint8Array(4096),stack=new Uint8Array(4097);
  let lastYield=performance.now();
  async function pause(){
    await new Promise(resolve=>setTimeout(resolve,0));
    check();lastYield=performance.now();
  }
  async function unpack({start,depth,w,h}){
    const raster=scratch.subarray(0,w*h),clear=1<<depth,end=clear+1;
    let p=start,remaining=0,bits=0,available=0,written=0,budget=0;
    let width=depth+1,next=end+1,last=-1,first=0;
    for(;;){
      while(available<width){
        if(!remaining){
          remaining=data[p++];
          if(!remaining)invalid();
        }
        bits|=data[p++]<<available;
        remaining--;available+=8;
      }
      const code=bits&((1<<width)-1);
      bits>>>=width;available-=width;
      if(++budget>=131072){
        budget=0;
        if(performance.now()-lastYield>=12)await pause();
      }
      if(code===clear){
        width=depth+1;next=end+1;last=-1;
        continue;
      }
      if(code===end){
        if(written!==raster.length)invalid();
        return raster;
      }
      if(code>next || (code===next && last<0))invalid();
      let value=code,n=0;
      if(code===next){stack[n++]=first;value=last;}
      while(value>end){stack[n++]=suffix[value];value=prefix[value];}
      first=value;stack[n++]=first;
      if(written+n>raster.length)invalid();
      budget+=n;
      while(n)raster[written++]=stack[--n];
      if(last>=0 && next<4096){
        prefix[next]=last;suffix[next++]=first;
        if(next===(1<<width) && width<12)width++;
      }
      last=code;
    }
  }

  const scale=Math.min(1,512/Math.max(screenW,screenH),Math.sqrt(16000000/(area*images.length)));
  const width=Math.max(1,Math.floor(screenW*scale)),height=Math.max(1,Math.floor(screenH*scale));
  function canvas(w,h){
    const node=document.createElement('canvas');
    node.width=w;node.height=h;
    return node;
  }
  const screen=canvas(screenW,screenH),frames=[],delays=[];
  let opaque=0,hasTransparency=false,duration=0;
  try{
    const ctx=screen.getContext('2d',{willReadFrequently:true});
    if(!ctx)limit();
    const surface=ctx.createImageData(screenW,screenH);
    const pixels=new Uint32Array(surface.data.buffer);
    // Disposal 3 only needs the old pixels underneath the changed rectangle.
    const previous=new Uint32Array(Math.max(...images.map(i=>i.disposal===3?i.w*i.h:0)));
    for(const image of images){
      check();
      const indices=await unpack(image);
      check();
      const {left,top,w,h,interlaced,table,transparent,disposal,delay}=image;
      const previousCount=opaque;
      const passes=interlaced?[[0,8],[4,8],[2,4],[1,2]]:[[0,1]];
      let offset=0;
      for(const [start,step] of passes){
        for(let y=start;y<h;y+=step){
          let i=(top+y)*screenW+left;
          if(disposal===3)previous.set(pixels.subarray(i,i+w),y*w);
          for(let x=0;x<w;x++,i++){
            const index=indices[offset++];
            if(index===transparent)continue;
            if(index>=table.length)invalid();
            if(!pixels[i])opaque++;
            pixels[i]=table[index];
          }
        }
      }
      ctx.putImageData(surface,0,0);
      const frame=canvas(width,height),out=frame.getContext('2d');
      frames.push(frame);
      if(!out)limit();
      out.imageSmoothingQuality='high';
      out.drawImage(screen,0,0,width,height);
      delays.push(delay);duration+=delay;
      if(opaque<area)hasTransparency=true;
      // Apply disposal only after copying the displayed frame. Clearing leaves
      // transparent pixels, just like a browser rendering GIF over a web page.
      if(disposal===2){
        for(let y=top;y<top+h;y++){
          const start=y*screenW+left;
          for(let i=start;i<start+w;i++)if(pixels[i])opaque--;
          pixels.fill(0,start,start+w);
        }
      }else if(disposal===3){
        for(let y=0;y<h;y++)pixels.set(previous.subarray(y*w,(y+1)*w),(top+y)*screenW+left);
        opaque=previousCount;
      }
      if(performance.now()-lastYield>=12)await pause();
    }
    check();
    return {frames,delays,duration,width,height,hasTransparency};
  }catch(error){
    for(const frame of frames)frame.width=0;
    throw error;
  }finally{screen.width=0;}
}

// All frames share one logical screen, including transparent padding.
// Trimming each frame independently would cancel motion and cause jitter.
function studioMotionSource(decoded) {
  const {width,height,frames,delays,duration,hasTransparency}=decoded;
  if(!Array.isArray(frames) || frames.length<2 || frames.length>240 ||
     !Array.isArray(delays) || delays.length!==frames.length ||
     ![width,height].every(n=>Number.isInteger(n) && n>0 && n<=4096))throw Error('GIF_SOURCE');
  let total=0;
  for(let i=0;i<frames.length;i++){
    const ms=delays[i];
    if(frames[i]?.width!==width || frames[i]?.height!==height ||
       !Number.isInteger(ms) || ms<20 || ms>655350 || ms%10)throw Error('GIF_SOURCE');
    total+=ms;
  }
  if(total!==duration)throw Error('GIF_SOURCE');
  return {layer:frames[0],bounds:[0,0,width,height],hasTransparency:!!hasTransparency,motion:decoded};
}

// Keep every original frame boundary. For moving effects, repeat a short
// animation a whole number of times and subdivide holds in centiseconds.
// Never round the source to a fixed frame rate or stretch its playback.
function studioMotionPlan(source,fx) {
  const {delays,duration:period}=source.motion;
  const active=fx!=='none';
  const budget=Math.max(96,delays.length);
  const loops=active?Math.min(Math.floor(budget/delays.length),Math.max(1,Math.round(4320/period))):1;
  const duration=period*loops;
  const parts=delays.map(()=>1);
  let count=delays.length;
  while(active && (count+1)*loops<=budget){
    // Give the next sample to the longest hold, aiming for ~60 ms.
    let next=-1,longest=0;
    for(let i=0;i<delays.length;i++){
      const hold=delays[i]/parts[i];
      if(hold>longest && parts[i]<Math.round(delays[i]/60)){next=i;longest=hold;}
    }
    if(next<0)break;
    ++parts[next];++count;
  }
  const cycles=Math.max(1,Math.min(Math.round(duration/4320),Math.floor(count*loops/32)));
  const steps=[];
  let elapsed=0;
  for(let loop=0;loop<loops;loop++){
    for(let index=0;index<delays.length;index++){
      const ticks=delays[index]/10,n=parts[index];
      for(let part=0;part<n;part++){
        const delay=10*(Math.round((part+1)*ticks/n)-Math.round(part*ticks/n));
        steps.push({index,phase:(elapsed*cycles%duration)/duration,delay});
        elapsed+=delay;
      }
    }
  }
  return {steps,duration};
}

// A look describes decoration only. Use the picker IDs (visible / bold for
// snow) so it can be applied to a different image, crop, size and locale.
function createStudioLooks(decor){
  const limit=12;
  const ids=rows=>new Set(rows.map(([id])=>id));
  const borders=ids(decor.frames),effects=ids(decor.effects);
  const look=(border,fx,frameMotion=false)=>({border,fx,frameMotion});
  function pick(value){
    if(!value || typeof value!=='object' || Array.isArray(value) ||
       !['border','fx','frameMotion'].every(key=>Object.hasOwn(value,key)))return null;
    const {border,fx,frameMotion}=value;
    if(!borders.has(border) || !effects.has(fx) || typeof frameMotion!=='boolean' ||
       (border==='plain' && frameMotion))return null;
    return look(border,fx,frameMotion);
  }
  const same=(a,b)=>!!a && !!b && a.border===b.border && a.fx===b.fx && a.frameMotion===b.frameMotion;
  function read(raw){
    if(typeof raw!=='string' || raw.length>4096)return [];
    let values;
    try{values=JSON.parse(raw);}catch(_){return [];}
    if(!Array.isArray(values))return [];
    const saved=[];
    for(const entry of values){
      // Read favorites stored by the first local preview. All new writes
      // are plain decoration objects, with no image or crop information.
      let value=entry;
      if(typeof entry==='string'){
        const old=/^STLOOK1\.([a-z]+)\.([a-z]+)\.([01])$/.exec(entry);
        if(!old)continue;
        value=look(old[1],old[2],old[3]==='1');
      }
      const item=pick(value);
      if(item && !saved.some(a=>same(a,item)))saved.push(item);
      if(saved.length===limit)break;
    }
    return saved;
  }
  const curated=[
    look('sea','shoal',true),look('festival','fortune'),look('fleece','meadow'),
    look('daisy','none'),look('aurora','visible',true),look('pixel','none')
  ];
  function shuffle(previous=curated,random=Math.random){
    const batch=Array.isArray(previous)?previous.slice(0,curated.length):curated;
    const seen=new Set(batch.map(item=>item?.border));
    const frames=Array.from(borders).filter(id=>id!=='plain' && id!=='sakura' && !seen.has(id));
    const overlays=Array.from(effects).filter(id=>id!=='none');
    // Draw without replacement. Each row includes a still option and two
    // animated options. Never retry random draws in search of a new frame.
    function draw(list){
      const index=Math.floor(random()*list.length);
      return list.splice(index>=0 && index<list.length?index:0,1)[0];
    }
    const result=[];
    for(let row=0;row<2;row++){
      const styles=[['none',false],[draw(overlays),false],[draw(overlays),true]];
      while(styles.length)result.push(look(draw(frames),...draw(styles)));
    }
    return result;
  }
  return {pick,same,curated,shuffle,read,limit};
}

// Save only the decoration settings that apply across different images.
function createStudioLookPanel({$,t,art,enabled,current,apply}){
  const model=createStudioLooks(art.decor);
  const storageKey='seatalk-studio-looks-v1';
  const langIndex=t(1,2);
  const editing=$('#editing');
  const el=id=>$('#looks'+id);
  const paths={
    sparkle:'M9 3q1 7 7 8-6 1-7 9-1-8-7-9 6-1 7-8Z M18 3v5m-2.5-2.5h5M18 15v5m-2.5-2.5h5',
    adjust:'M3 7h5m5 0h8M3 17h9m5 0h4M8 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m4 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
    heart:'M12 21C8 18 2 14 2 8.4A5.3 5.3 0 0 1 12 6a5.3 5.3 0 0 1 10 2.4C22 14 16 18 12 21Z',
    shuffle:'M19 9a8 8 0 0 0-14-2L3 10m0-6v6h6m-4 5a8 8 0 0 0 14 2l2-3m0 6v-6h-6',
    check:'m5 12 4 4L19 6',
    undo:'M3 5v6h6M4 10C10 0 22 6 20 14q-1 6-9 6',
  };
  const icon=name=>`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  const btn=(id,name,label,visible=true)=>`<button type="button" id="looks${id}" title="${label}" aria-label="${label}">${name?icon(name):''}${visible?'<span>'+label+'</span>':''}</button>`;
  const host=el('Host');
  host.innerHTML=`
    <div class="lookBar">
      <div class="lookTabs" role="group" aria-label="${t('搭配方式','Styling mode')}">
        ${btn('Open','sparkle',t('试衣间','Looks'))}
        ${btn('Back','adjust',t('自由搭配','Customize'))}
      </div>
      <div class="lookActions">
        ${btn('Star','heart',t('喜欢这套','Save look'))}
      </div>
    </div>
    <div id="looksGallery" hidden>
      <div class="lookStrip">
        ${btn('Picks','',t('推荐','For you'))}
        ${btn('Mine','',t('喜欢','Saved'))}
        ${btn('Undo','undo',t('上一个搭配','Previous look'),false)}
        ${btn('Next','shuffle',t('换一批','Shuffle'))}
      </div>
      <div id="looksGrid" role="group" aria-label="${t('搭配预览','Look previews')}"></div>
      <div id="looksEmpty" hidden>${icon('heart')}<b>${t('还没有喜欢的搭配','No saved looks yet')}</b>
        <span>${t('点爱心保存搭配，不存照片。','Tap the heart to save a look without the photo.')}</span>
        ${btn('Explore','',t('去挑一套','Explore looks'))}</div>
    </div>
    <div id="looksMessage" role="status" aria-live="polite" hidden></div>`;
  $('.preview').append(el('Message'));
  let page='edit',mine=false,picks=model.curated,saved=[],memoryOnly=false,previous=null;
  let messageTimer,paintTimer,previewKey='',inFlight=0;
  const pressed=(node,on)=>node.setAttribute('aria-pressed',String(on));
  const active=()=>enabled() && current() && !editing.hidden;
  const items=()=>mine?saved:picks;
  function readSaved(){
    if(memoryOnly)return;
    try{saved=model.read(localStorage.getItem(storageKey));}
    catch(_){memoryOnly=true;}
  }
  function message(value=''){
    clearTimeout(messageTimer);
    el('Message').textContent=value;
    el('Message').hidden=!value;
    if(value)messageTimer=setTimeout(()=>message(),3200);
  }
  const label=(rows,id)=>rows.find(row=>row[0]===id)[langIndex];
  const labels=look=>({frame:label(art.decor.frames,look.border),effect:label(art.decor.effects,look.fx)});
  const titles=[
    t('心 Sea 工作','Sea-rious Work'),t('新年暴富','Good Fortune'),t('小羊踏青','Lucky Lamb'),
    t('雏菊晴天','Sunny Daisy'),t('极光初雪','First Snow'),t('像素心动','Pixel Crush')
  ];
  function describe(look){
    const l=labels(look);
    return l.frame+' · '+l.effect+(look.frameMotion?' · '+t('动态边框','Animated frame'):'');
  }
  // The normalized crop follows trim changes just like manual frame selection.
  function sample(look,base){
    const s={source:base.source,x:base.x,y:base.y,zoom:base.zoom,density:6,...look};
    const old=art.geometry(base),next=art.geometry(s);
    s.x*=next.width/old.width;s.y*=next.height/old.height;
    s.snowStyle=s.fx==='bold'?'bold':'visible';
    if(s.fx==='bold'||s.fx==='visible')s.fx='snow';
    return s;
  }
  function paint(c,s,phase=.17){
    art.scene(s,c.width)(c.getContext('2d'),phase,0);
  }
  function stopHover(){
    cancelAnimationFrame(inFlight);inFlight=0;
  }
  function over(tile,item){
    stopHover();
    if(!active() || page!=='grid' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
    const s=sample(item,current());
    if(art.isPng(s))return;
    const canvas=tile.querySelector('canvas'),scene=art.scene(s,canvas.width),ctx=canvas.getContext('2d');
    const plan=s.source.motion?studioMotionPlan(s.source,art.overlayMoves(s)?'animated':'none'):null;
    let last=-100;
    const start=performance.now();
    const tick=now=>{
      if(!active() || page!=='grid' || !tile.isConnected || !tile.matches(':hover') || document.hidden)return;
      if(now-last>=66){
        last=now;
        let phase=.17+(now-start)/4320,index=0;
        if(plan){
          let elapsed=(now-start)%plan.duration;
          const step=plan.steps.find(a=>(elapsed-=a.delay)<0)||plan.steps[0];
          phase=step.phase;index=step.index;
        }
        scene(ctx,phase,index);
      }
      inFlight=requestAnimationFrame(tick);
    };
    inFlight=requestAnimationFrame(tick);
  }
  function paintGrid(){
    if(!active()||page!=='grid')return;
    const base=current();
    const key=[base.zoom,base.x,base.y,base.border].join('/');
    if(key===previewKey)return;
    previewKey=key;
    const list=items();
    for(const [i,tile] of Array.from(el('Grid').children).entries()){
      paint(tile.querySelector('canvas'),sample(list[i],base));
    }
  }
  function refresh(){
    if(!current())return;
    const selected=current(),liked=saved.some(x=>model.same(x,selected));
    pressed(el('Star'),liked);
    el('Star').querySelector('span').textContent=liked?t('已喜欢','Saved'):t('喜欢这套','Save look');
    el('Star').title=liked?t('取消喜欢','Remove from saved'):t('喜欢这套搭配','Save this look');
    el('Star').setAttribute('aria-label',el('Star').title);
    el('Mine').querySelector('span').textContent=t('喜欢','Saved')+(saved.length?' '+saved.length:'');
    el('Undo').disabled=!previous || model.same(previous,selected);
    const list=items();
    for(const [i,tile] of Array.from(el('Grid').children).entries()){
      pressed(tile,model.same(list[i],selected));
      tile.toggleAttribute('data-liked',saved.some(x=>model.same(x,list[i])));
    }
  }
  function buildGrid(){
    stopHover();
    previewKey='';
    const grid=el('Grid'),list=items();
    grid.replaceChildren();
    pressed(el('Mine'),mine);pressed(el('Picks'),!mine);
    el('Next').hidden=mine;
    el('Empty').hidden=!!list.length;
    grid.hidden=!list.length;
    grid.scrollTop=0;
    for(const item of list){
      const tile=document.createElement('button'),title=describe(item),l=labels(item);
      const name=titles[model.curated.findIndex(x=>model.same(x,item))]||(item.border==='plain'?(item.fx==='none'?t('原图','Original'):l.effect):l.frame);
      tile.type='button';tile.dataset.look=item.border;tile.title=title;
      tile.setAttribute('aria-label',name+' · '+title);
      tile.innerHTML=`<div class="lookShot"><canvas width="240" height="240" aria-hidden="true"></canvas>
        <i class="lookCheck">${icon('check')}</i><i class="lookLiked">${icon('heart')}</i></div><span></span>`;
      tile.querySelector('span').textContent=name;
      tile.onclick=()=>{if(active()&&page==='grid')tryOn(item);};
      tile.onpointerenter=e=>{if(e.pointerType==='mouse')over(tile,item);};
      tile.onpointerleave=()=>{
        stopHover();
        if(page==='grid'&&active()&&tile.isConnected)paint(tile.querySelector('canvas'),sample(item,current()));
      };
      grid.append(tile);
    }
    refresh();paintGrid();
  }
  function tryOn(look){
    if(!active()||!look)return;
    message();
    stopHover();
    const before=model.pick(current());
    if(!model.same(before,look)){
      previous=before;
      apply(look);
    }
    refresh();
  }
  function star(){
    if(!active())return;
    const selected=model.pick(current()),remove=el('Star').getAttribute('aria-pressed')==='true';
    if(!selected)return;
    // Keep the intent of this click if another tab changed the same look.
    readSaved();
    const other=saved.filter(x=>!model.same(x,selected));
    if(!remove && other.length>=model.limit){
      if(mine && page==='grid')buildGrid();else refresh();
      message(t('已喜欢 12 套，先取消一套再添加。','12 looks saved. Remove one first.'));return;
    }
    saved=remove?other:[selected,...other];
    if(!memoryOnly){
      try{localStorage.setItem(storageKey,JSON.stringify(saved));}
      catch(_){memoryOnly=true;}
    }
    if(mine && page==='grid')buildGrid();else refresh();
    message(memoryOnly?t('无法写入浏览器，这次调整仅在本次工坊生效。','Storage unavailable. Changes last for this session only.'):
      remove?t('已取消喜欢','Removed from saved'):
      t('搭配已保存在此浏览器，不含照片。','Saved in this browser without your photo.'));
  }
  function switchTo(next){
    if(!active())return;
    stopHover();message();
    page=next;
    const grid=page==='grid';
    editing.dataset.looks=page;
    el('Gallery').hidden=!grid;
    pressed(el('Back'),!grid);pressed(el('Open'),grid);
    readSaved();
    if(grid)buildGrid();
    else{el('Grid').replaceChildren();refresh();}
  }
  el('Star').onclick=star;
  el('Open').onclick=()=>{mine=false;switchTo('grid');};
  el('Back').onclick=()=>switchTo('edit');
  el('Next').onclick=()=>{
    if(!active()||page!=='grid'||mine)return;
    picks=model.shuffle(picks);buildGrid();message();
  };
  el('Mine').onclick=()=>{mine=true;switchTo('grid');};
  el('Picks').onclick=el('Explore').onclick=()=>{mine=false;switchTo('grid');};
  el('Undo').onclick=()=>tryOn(previous);
  function sync(){
    if(!active())return;
    if(!editing.dataset.looks)return switchTo('edit');
    refresh();stopHover();clearTimeout(paintTimer);
    if(page==='grid')paintTimer=setTimeout(paintGrid,115);
  }
  function reset(){
    clearTimeout(paintTimer);stopHover();message();
    page='edit';mine=false;picks=model.curated;previous=null;previewKey='';
    el('Grid').replaceChildren();el('Gallery').hidden=true;
    delete editing.dataset.looks;
  }
  return {sync,reset,open:()=>switchTo('grid')};
}

// The workshop decodes the preview separately. Accept only the static RGB(A)
// PNG layout produced by its canvas, never a renamed GIF, APNG or trailer.
function validStudioStill(bytes){
  try{
    if(!(bytes instanceof Uint8Array) || bytes.length<57 || bytes.length>=2000000 ||
       ![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return false;
    const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const crc=new Uint32Array(256);
    for(let n=0;n<256;n++){
      let v=n;
      for(let k=0;k<8;k++)v=(v>>>1)^((v&1)?0xedb88320:0);
      crc[n]=v;
    }
    let size=0,chunks=0,minData=0;
    const seen=new Set();
    for(let i=8;i+12<=bytes.length;){
      const length=data.getUint32(i),start=i+8,end=start+length;
      if(++chunks>4096 || end+4>bytes.length)return false;
      const tag=String.fromCharCode(...bytes.subarray(i+4,start));
      let check=0xffffffff;
      for(let j=i+4;j<end;j++)check=(check>>>8)^crc[(bytes[j]^check)&255];
      if((~check>>>0)!==data.getUint32(end))return false;
      if(i===8){
        if(tag!=='IHDR' || length!==13)return false;
        const side=data.getUint32(start);
        if(![512,640].includes(side) || side!==data.getUint32(start+4) ||
           bytes[start+8]!==8 || ![2,6].includes(bytes[start+9]) ||
           bytes[start+10] || bytes[start+11] || bytes[start+12])return false;
        // Every scanline has one filter byte. Even a maximum-length DEFLATE
        // copy (258 bytes) needs at least one length bit and one distance bit.
        const raw=side*(1+side*(bytes[start+9]===2?3:4));
        minData=6+Math.ceil(raw/(258*4));
      }else if(tag==='IDAT'){
        if(!size){
          const header=data.getUint16(start);
          if(length<3 || (bytes[start]&15)!==8 || (bytes[start]>>>4)>7 ||
             header%31 || (header&32) || (bytes[start+2]&6)===6)return false;
        }
        size+=length;
      }else if(tag==='IEND'){
        return size>=minData && length===0 && end+4===bytes.length;
      }else{
        // Chromium and WebKit can include different color/profile chunks.
        // An allowlist also excludes all three animation chunk types.
        if(size || seen.has(tag) || !['sRGB','eXIf','gAMA','cHRM','iCCP','pHYs','cICP'].includes(tag))return false;
        seen.add(tag);
      }
      i=end+4;
    }
  }catch(_){}
  return false;
}

// Use the site's own single-image upload. It resolves with that upload's ID,
// independent of other uploads on the page. Never probe functions by invoking
// them, and never take a destination or source URL from the DOM or a file.
function findStudioPngUploader(values){
  const matches=values.filter(fn=>{
    if(typeof fn!=='function')return false;
    const raw=Function.prototype.toString.call(fn);
    if(raw.length>850 || !raw.includes('recipient') || !raw.includes('filename'))return false;
    const s=raw.replace(/\s+/g,'');
    return /^asyncfunction[$\w]*\([$\w]+\)\{/.test(s) && s.includes('image\\/\\w+') &&
      /\{filename:[$\w]+\}=awaitnew[$\w]+\(\)\.upload\([$\w]+,\{recipient:0,from:[$\w]+\(null,[$\w]+\([$\w]+\.type\)\),type:0,filename:void0\}\)/.test(s);
  });
  return matches.length===1?matches[0]:null;
}

function studioStillBusy(services){
  return services.store.getState()?.contact?.updatingUserInfo===true;
}

function studioStillId(id){
  return typeof id==='string' && /^[a-zA-Z0-9]{33}b030[12][a-zA-Z0-9]{26}$/.test(id);
}

// The upload and the profile update are distinct. Before a write, check the
// exact file returned by this call, the same account, and the same target.
async function applyStudioStill({services,client,group,profile,bytes,ctx,stage,still,sameProfile}){
  const check=()=>{
    requireStudioContext(ctx);
    if(studioStillBusy(services) || (group && !still.current()))throw Error('CONTEXT');
  };
  check();
  if(!validStudioStill(bytes))throw Error('IMAGE');
  const upload=services.uploadStudioPng;
  if(typeof upload!=='function')throw Error('SERVICE');
  stage('upload');
  const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
  const release=()=>URL.revokeObjectURL(url);
  let id;
  try{
    check();
    ctx.signal.addEventListener('abort',release,{once:true});
    try{id=await upload(url);}
    catch(error){
      if(ctx.active())ctx.trace?.('PNG_UPLOAD_FAILED');
      throw error;
    }
  }finally{
    ctx.signal.removeEventListener('abort',release);
    release();
  }
  check();
  if(!studioStillId(id)){ctx.trace?.('PNG_UPLOAD_FAILED');throw Error('MEDIA');}
  stage('verifyPng');
  try{
    const image=await studioReadOriginal(services,id,ctx,true);
    if(!sameStudioBytes(bytes,image))throw Error('MEDIA');
  }catch(error){
    if(ctx.active())ctx.trace?.('PNG_VERIFY_FAILED',error?.httpStatus);
    throw error;
  }
  check();
  await sameProfile(ctx);
  check();
  if(group)return group.applyStill(id,ctx,stage,still);
  if(profile.avatar===id)return true;
  stage('submitting');
  check();
  stage('request');
  let outcome;
  try{outcome=await client.updater.updateUserInfo(ctx.account,{avatar:id});}
  catch(error){
    if(ctx.active())ctx.trace?.('UPDATE_REPLY',null,error?.errorCode??error?.ErrorCode);
    throw error;
  }
  requireStudioContext(ctx);
  const code=outcome?.errorCode??outcome?.ErrorCode;
  ctx.trace?.('UPDATE_REPLY',null,code);
  if(outcome===false || outcome?.success===false || outcome?.error ||
     (code!=null && Number(code)!==0))throw Error('UNCONFIRMED');
  stage('checking');
  for(const delay of [0,550,1100,2200]){
    if(delay)await new Promise(ok=>setTimeout(ok,delay));
    const next=await fetchStudioProfile(client,ctx.account,ctx);
    if(next.name!==profile.name)break;
    if(next.avatar===id)return true;
    if(next.avatar!==profile.avatar)break;
  }
  throw Error('UNCONFIRMED');
}

// Keep the native input handoff for earlier clients without the independent
// uploader. Never initiate it as a retry after an upload or profile change.
// Bind at the trusted click. Hand off to the native editor once. A rebuilt
// group control can be rebound within the same verified drawer before handoff.
function bindStudioStill({group,cardName}={}){
  const only=(parent,selector)=>{
    const matches=parent?.querySelectorAll(selector);
    return matches?.length===1?matches[0]:null;
  };
  const visible=node=>{
    if(!node?.isConnected || !node.getClientRects().length ||
       (node.checkVisibility && !node.checkVisibility({opacityProperty:true,visibilityProperty:true})))return false;
    const r=node.getBoundingClientRect();
    return r.width>0 && r.height>0 && r.bottom>0 && r.right>0 && r.top<innerHeight && r.left<innerWidth;
  };
  const forbidden='.messages-message-editor,.messages-message-item,.messages-stickers-panel,.sealabs-stickers-panel,'+
    '.add-sticker-button-container,.ant-upload-disabled,[aria-disabled=true],[aria-hidden=true],[inert]';
  function identify(initial){
    let root,owner,label,badge,name;
    if(group){
      if(group.current()!==true || !Number.isSafeInteger(group.id) || group.id<=0)return null;
      root=group.row;
      if(!visible(root) || !root.matches('.contact-chat-setting-drawer.ant-drawer-open:not(.hide) '+
         '.chat-setting-group-wrapper .chat-setting-group-normal > .chat-setting-name-wrapper'))return null;
      owner=only(root,':scope > .avatar-upload');
      label=only(owner,'.avatar-overlay');
      name=only(root,'.chat-setting-name .username');
      if(!label || label!==group.overlay || !name || label.closest(forbidden))return null;
    }else{
      if(typeof cardName!=='string' || !cardName.trim())return null;
      const cards=[...document.querySelectorAll('.seatalk-profile-panel-container')].filter(visible);
      const badges=[...document.querySelectorAll('.seatalk-popover-wrapped-children .avatar-box img.avatar-badge')].filter(node=>{
        if(!visible(node) || node.closest(forbidden+',.seatalk-profile-panel-container'))return false;
        const r=node.getBoundingClientRect();
        return r.width>=32 && r.width<=96 && r.height>=32 && r.height<=96 && r.top<innerHeight*.35 && r.left<innerWidth*.35;
      });
      if(cards.length!==1 || badges.length!==1)return null;
      root=cards[0];badge=badges[0];
      const top=only(root,':scope > .seatalk-profile-panel-top-container');
      const slot=only(top,':scope > .seatalk-profile-panel-top-left-container > .seatalk-profile-panel-icons');
      // The opener may be unmounted when the modal receives its first click.
      if(!slot || (initial && !only(slot,':scope > button[data-spga-avatar-studio]')))return null;
      owner=only(top,':scope > .seatalk-profile-panel-avatar');
      label=only(owner,'label');
      name=only(root,'.seatalk-profile-panel-name');
      if(!label || !name || name.textContent.trim()!==cardName.trim())return null;
    }
    const input=only(owner,group?'input[type=file]':'label > input[type=file]');
    if(!input || input!==only(root,'input[type=file]') || input.ownerDocument!==document || !input.isConnected ||
       input.multiple || input.disabled || input.matches(':disabled,[webkitdirectory],[directory]') ||
       input.closest(forbidden) || input.parentElement.closest('[hidden]') || input.form)return null;
    const types=input.accept.trim().toLowerCase().split(',').map(t=>t.trim()).sort().join(',');
    const png=types==='' || types.split(',').some(type=>type==='.png'||type==='image/png'||type==='image/*');
    if(group?!png:types!=='.jpeg,.jpg,.png')return null;
    // The group binding checks the current displayed name, ID, icon and
    // edit action on every read. A name-only repaint must not retire the
    // still-valid upload control. Personal cards retain the exact name node.
    return {input,root,owner,name:group?undefined:name,label,badge};
  }

  let bound,observer,closed=false;
  const watched=new Set();
  function close(){closed=true;observer?.disconnect();watched.clear();}
  // Ant Upload can remount the whole control. An isolated file-input
  // replacement, detached drawer or a changed group never qualifies.
  function rebind(){
    if(!group || closed || !bound || bound.label.isConnected || bound.input.isConnected)return false;
    const next=identify(false);
    if(!next || next.label===bound.label || next.input===bound.input || next.input.files?.length!==0)return false;
    observe(next);return true;
  }
  function inspect(changes){
    if(closed)return;
    if(group && changes.length && !bound.label.isConnected){
      try{if(rebind())return;}catch(_){}
      close();return;
    }
    for(const change of changes){
      if(change.type!=='childList' || change.target===bound.name ||
         [...change.removedNodes].some(node=>watched.has(node))){close();break;}
    }
  }
  function matches(file){
    if(closed || !bound)return false;
    try{
      inspect(observer.takeRecords());
      if(closed)return false;
      const live=identify(false);
      if(live && Object.keys(bound).every(key=>live[key]===bound[key])){
        const list=live.input.files;
        if(list && (file?list.length===1 && list[0]===file:list.length===0))return true;
      }
    }catch(_){}
    close();return false;
  }
  function observe(next){
      observer?.disconnect();watched.clear();bound=next;
      observer=new MutationObserver(inspect);
      // Watch direct parents only, so even detach/reinsert in one turn
      // invalidates this preview without observing the chat subtree.
      for(const part of Object.values(bound)){
        for(let node=part;node && !watched.has(node);node=node.parentElement){
          watched.add(node);
          observer.observe(node,{childList:true,attributes:true,
            attributeFilter:['accept','type','multiple','disabled','hidden','inert','aria-hidden','aria-disabled','webkitdirectory']});
        }
      }
      if(bound.name)observer.observe(bound.name,{subtree:true,childList:true,characterData:true});
  }
  try{
    const first=identify(true);
    if(first && first.input.files?.length===0)observe(first);
    else close();
  }catch(_){close();}
  function handoff(bytes){
    if(!matches() || !validStudioStill(bytes))return false;
    const input=bound.input;
    let file,dispatched=false;
    try{
      const transfer=new DataTransfer();
      file=new File([bytes],'Workshop-Avatar.png',{type:'image/png'});
      transfer.items.add(file);
      if(!matches())return false;
      input.files=transfer.files;
      if(!matches(file))return false;
      // Latch before dispatch. A native handler may clear the input, open
      // the cropper, or reenter synchronously. No additional action follows.
      close();
      dispatched=true;
      input.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    }catch(_){return false;}
    finally{
      close();
      try{if(!dispatched && file && input.files?.[0]===file)input.value='';}catch(_){}
    }
  }
  return Object.freeze({current:()=>matches(),handoff,close});
}

// The editor renders a local preview before allowing any upload.
// The session interface deliberately offers no chat or message operations.
function createStudioDialog({session,fromFavorite=false,group=false,locale='zh',onClose,reviewing=false,onReview,onFavorites,diagnostics,diagnosticEnvironment}){
  const t=(zh,en)=>locale==='en'?en:zh;
  const trace=diagnostics.record;
  const layer=document.createElement('section');
  layer.id='spga-avatar-workshop';
  const dom=layer.attachShadow({mode:'closed'});
  const label=group?(reviewing?t('核对群头像','Review group avatar'):t('群头像工坊','Group avatar workshop')):reviewing?t('核对新收藏','Review new favorite'):t('头像工坊','Avatar workshop');
  const action=group?t('更换群头像','Change group avatar'):t('确认更换','Confirm change');
  const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" width="23" height="23"><path d="M10 4c.7 6 2 7.5 8 8-6 .8-7.2 2.4-8 8-.9-5.7-2.1-7.2-8-8 5.8-.5 7.1-2.1 8-8Z"/><path d="M19 2v6m-3-3h6m-2 12v4m-2-2h4"/></svg>';
  const art=localStudio.AvatarArt;
  const buttons=(items,kind)=>items.map(([key,zh,en])=>{
    const name=t(zh,en);
    const swatch='<canvas width="112" height="112" aria-hidden="true"></canvas>';
    return '<button type="button" data-'+kind+'="'+key+'" aria-pressed="false" title="'+name+'">'+
      swatch+'<span>'+name+'</span></button>';
  }).join('');
  const borders=buttons(art.decor.frames,'border'), effects=buttons(art.decor.effects,'fx');
  const sizes=[32,40,45,48];
  const small=sizes.map(n=>'<div><span class="mini" style="width:'+n+'px;height:'+n+'px"><canvas width="'+(n*2)+'" height="'+(n*2)+'"></canvas><img hidden alt=""></span>'+n+' px</div>').join('');
  const closeText=t('关闭','Close');
  // WebKit may reuse stale viewport units across separate shadow roots.
  // Include the layout size so reopening after resize gets a fresh sheet.
  dom.innerHTML=`<style>/* region ${innerWidth} ${innerHeight} */:host {
  --st-brand-size:15px; --st-ink:#18324c; --st-muted:#52677d; --st-blue:#0965bd; --st-mint:#116d60;
  --st-tint:#ecf5ff; --st-line:#dce6ee; --st-surface:#f4f8fc;
  --st-shadow:0 12px 40px #17324d24, 0 2px 6px #17324d0d;
  --st-danger:#c62828; --st-danger-hover:#a72230; --st-radius:14px; --st-control:9px;
  --st-backdrop:rgb(12 30 51 / .32);
}
*{box-sizing:border-box}
:host{all:initial;color-scheme:light}
[hidden]{display:none!important}
button,input,a{font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
button,a{cursor:pointer}
button{background:transparent;padding:0;border:0}
button:disabled{cursor:default;opacity:.52}
:focus-visible{outline:3px solid #71b7ff;outline-offset:2px}
dialog,.dock{font:14px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif;color:var(--st-ink);background:#fff;border:1px solid var(--st-line);box-shadow:var(--st-shadow);overflow-wrap:anywhere}
dialog{border-radius:var(--st-radius);max-height:calc(100dvh - 24px);padding:0;width:min(452px,calc(100vw - 24px));max-width:none;margin:auto;overscroll-behavior:contain;scrollbar-width:thin}
dialog::backdrop{background:var(--st-backdrop)}
header,footer,.row,.links,.dock,.sizes>div,.controls,.choice,.avatar-title{display:flex;align-items:center}
header{gap:10px;padding:10px 16px;position:sticky;top:0;z-index:2;background:var(--st-surface);border-bottom:1px solid var(--st-line);margin-bottom:12px}
h2{font-size:16px;line-height:1.35;font-weight:650;margin:0}
#account{max-width:275px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;color:var(--st-muted);display:block;margin-top:2px;unicode-bidi:plaintext}
.mark{display:grid;place-items:center;width:36px;height:36px;border-radius:12px;background:var(--st-tint);color:var(--st-blue);flex:none}
.close{width:32px;height:32px;border-radius:var(--st-control);font:400 20px/1 system-ui;display:grid;place-items:center;margin-left:auto;color:white;background:var(--st-danger);flex:none}
.close:hover{background:var(--st-danger-hover)}
main{padding:0 19px}
.preview{display:flex;align-items:center;justify-content:center;gap:22px;border-radius:15px;min-height:180px;background:linear-gradient(120deg,#eaf4ff 0%,#f1f7ff 65%,#e9f3ff);padding:15px 10px}
#frame{position:relative;width:min(200px,53%);aspect-ratio:1;border-radius:12px;overflow:hidden;background:#dceafb;box-shadow:0 0 0 4px #fff,0 7px 16px #0e427f1a}
#frame[tabindex="0"]{cursor:grab;touch-action:none}
#frame[tabindex="0"]:active{cursor:grabbing}
img,canvas{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none;user-select:none}
#frame>img,.mini>img{position:absolute;inset:0}
.sizes{display:grid;gap:7px;min-width:102px;justify-items:start}
.sizes>div{display:grid;grid-template-columns:48px auto;gap:8px;color:#506c89;font-size:12px;justify-items:center}
.mini{display:block;border-radius:4px;overflow:hidden;position:relative;box-shadow:0 0 0 2px #fff;background:#dceafb}
.links{min-height:27px;gap:12px;color:var(--st-blue);font-size:13px}
.links button,.links a,.dock button{color:var(--st-blue);text-decoration:none;white-space:nowrap}
.links a:hover,.links button:hover{text-decoration:underline}
#info{margin-left:auto;font-size:12px;color:var(--st-muted);text-align:right}
progress{display:block;appearance:none;border:0;border-radius:5px;width:100%;height:3px;overflow:hidden;accent-color:#1882e3;background:#e2edfa}
progress::-webkit-progress-bar{background:#e2edfa}
progress::-webkit-progress-value{background:#1882e3}
#status{font-size:13px;line-height:1.5;margin:9px 0 0;color:var(--st-muted)}
#status[data-tone="warn"]{color:#a94426}
#status[data-tone="ok"]{color:#05795a;font-weight:600}
#diagnosticTools{margin-top:8px;font-size:12px;color:#546e86}
.diagnosticRow{display:flex;align-items:center;flex-wrap:wrap;gap:4px 12px}
.diagnosticRow span{margin-right:auto}
.diagnosticRow button{color:#0867b9;font-weight:600;min-height:29px}
.diagnosticRow button:hover{text-decoration:underline}
#logFeedback{color:#126955}
#manualLog{width:100%;height:90px;border:1px solid #ccdbea;border-radius:7px;padding:7px;font:11px/1.5 ui-monospace,monospace}
footer{gap:12px;padding:14px 19px 16px;position:sticky;bottom:0;background:white}
.guidance{font-size:12px;line-height:1.5;color:#546e86;flex:1;min-width:0}
#myStickers{display:block;color:var(--st-blue);padding:3px 0}
#myStickers:hover{text-decoration:underline}
#apply{user-select:none;padding:10px 19px;border-radius:10px;color:white;background:var(--st-blue);font-size:14px;font-weight:640;min-height:41px;min-width:110px}
#apply:not(:disabled):hover{background:#0465c1}
.dock{position:fixed;top:18px;right:18px;z-index:2147483647;width:min(337px,calc(100vw - 36px));padding:13px 15px;border-radius:14px;gap:12px;font-size:13px}
.dock p{margin:0 0 4px}
#dockImg{width:44px;height:44px;border-radius:4px}
#sources{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:4px 0 12px}
#sources button{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:5px;padding:21px 4px;border:1px solid #dbe7f3;border-radius:14px;background:#f6faff;min-width:0;color:#194e79}
#sources button:not(:disabled):hover{background:#edf6ff;border-color:#91c7ff}
#sources button[aria-pressed=true]{background:var(--st-tint);color:var(--st-blue);border-color:#b1d9ff}
#sources svg{width:28px;height:28px;margin-bottom:3px;fill:none;stroke:var(--st-blue);stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
#sources strong{font-size:14px;font-weight:620}
#sources small{color:#516b84;font-size:12px}
#sources.compact{margin-top:0}
#sources.compact button{flex-direction:row;border-radius:9px;padding:6px;gap:6px}
#sources.compact svg{width:17px;height:17px;margin:0}
#sources.compact strong{font-size:13px}
#sources.compact small{display:none}
.links:has(#save:not([hidden])) #format{display:none}
#format{font-size:12px;font-weight:600;color:#176b60}
.links:not(:has(#format:not(:empty),#info:not(:empty),a:not([hidden]))){display:none}
main:last-of-type:has(+footer[hidden]){padding-bottom:10px}
@media(max-width:385px){
 #sources{gap:6px}
 #sources.compact button{gap:3px;padding:6px 2px}
 #sources.compact strong,#sources small{font-size:11px}
}
@media(max-height:620px){#sources.compact{margin-bottom:7px}#sources.compact button{padding-block:4px}}
/* The image and controls stay side by side on desktop. The preview column
   collapses back to the original compact chooser until there is a photo. */
.traynav,.workbench:not(:has(#editing:not([hidden]))) .adjust{display:none}
.photo,#editing,.tray{min-width:0}
.key{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;min-height:22px;font-size:13px;color:#24435f}
.key strong{font-weight:650}
.key button{display:flex;gap:7px;align-items:center;font-size:12px;color:#4a647e;min-height:23px}
.key button i{display:block;width:30px;height:18px;background:#778799;border-radius:20px;position:relative}
.key button i::after{content:"";position:absolute;width:12px;height:12px;left:3px;top:3px;border-radius:50%;background:white;box-shadow:0 1px 3px #133b6333}
.key button[aria-checked=true] i{background:var(--st-blue)}
.key button[aria-checked=true] i::after{left:15px}
.key button[aria-checked=true]{color:#0465c1}
.tray+.tray{margin-top:9px}
.choice{display:grid;gap:6px}
.choice button{border-radius:10px;font-size:12px;color:#39546e;min-width:0;line-height:16px;font-weight:500;display:flex;align-items:center;justify-content:center;gap:3px;border:1px solid #e0eaf4;background:#f8fbff;padding:6px 1px}
.choice button>span{min-width:0}
.choice button[aria-pressed=true]{background:var(--st-tint);color:var(--st-blue);border-color:var(--st-blue);box-shadow:inset 0 0 0 .5px var(--st-blue);font-weight:650}
.choice button:not([aria-pressed=true]):hover{background:#f0f7ff;border-color:#88beef}
.borders{grid-template-columns:repeat(5,1fr)}
/* Reserve the width of longer names so bold selection never shifts a column. */
dialog:lang(zh) .borders [data-border=sea]{min-width:6em}
.borders [data-border=gala]{min-width:5.25em}
dialog:lang(en) .borders [data-border=sea]{min-width:8.3em}
dialog:lang(en) .borders [data-border=pixel]{min-width:4.8em}
.motion{grid-template-columns:.84fr repeat(5,minmax(0,1fr));align-items:stretch}
.motion [data-fx=none]{grid-row:span 2}
.motion button{flex-direction:column;padding-block:3px;gap:1px}
.borders button{flex-direction:column;padding-block:4px}
.borders canvas{width:min(48px,100%);height:auto;aspect-ratio:1;border-radius:4px;background:#ddeafb;box-shadow:0 1px 3px #22476b18}
.motion canvas{width:18px;height:18px}
dialog[lang=en] :is(.borders,.motion) button{font-size:11px;letter-spacing:-.15px}
dialog[lang=en] .motion canvas{width:17px;height:17px}
.row{gap:8px;font-size:12px;color:#526b85;padding:9px 0 3px}
.row input{display:block;flex:1;min-width:40px;height:18px;accent-color:var(--st-blue);cursor:pointer;margin:0}
.row label{min-width:33px}
#scale{width:37px;text-align:right;font-variant-numeric:tabular-nums}
#reset{font-size:18px;line-height:24px;width:24px;background:#eff5fa;border-radius:8px;color:#547392}
#reset:hover{background:#e0eefb;color:var(--st-blue)}
dialog[data-target=group] #account{white-space:normal;overflow-wrap:anywhere;color:#0d6270;font-weight:600;max-width:none}
header>div{min-width:0}
dialog:has(#editing:not([hidden])) #account{max-width:none}
dialog:has(#editing:not([hidden])) .links{margin-top:9px;min-height:30px;border-top:1px solid #e7eef5;padding:9px 0 0}
dialog:has(#editing:not([hidden])) footer{padding-top:10px;z-index:1}
dialog:has(#editing:not([hidden])) progress{position:absolute;left:19px;right:19px;width:auto}
@media(min-width:725px){
  dialog:lang(en) .borders [data-border=gala]{min-width:5.6em}
  dialog:lang(en) .borders [data-border=pixel]{min-width:5.1em}
  dialog:has(#editing:not([hidden])){width:min(816px,calc(100vw - 32px))}
  .workbench:has(#editing:not([hidden])){display:grid;grid-template-columns:minmax(0,.86fr) minmax(0,1fr);align-items:start;gap:20px}
  .workbench:has(#editing:not([hidden])) .preview{flex-direction:column;gap:13px;padding:16px 8px 10px}
  .workbench:has(#editing:not([hidden])) .sizes{width:94%;display:grid;grid-template-columns:repeat(4,1fr);align-items:end;gap:3px}
  .workbench:has(#editing:not([hidden])) .sizes>div{grid-template-columns:auto;gap:4px;font-size:11px}
  .workbench:has(#editing:not([hidden])) #frame{width:clamp(200px,min(89%,31vh),244px)}
  .workbench:has(#editing:not([hidden])) #sources{margin-bottom:10px}
  .workbench:has(#editing:not([hidden])) .photo{position:sticky;top:74px}
  dialog:has(#editing:not([hidden])) #apply{min-width:144px}
}
@media(min-width:725px) and (max-height:789px){
  .borders canvas{width:40px}.choice{gap:4px}.borders button{padding-block:3px}
  .tray+.tray{margin-top:6px}
  .workbench:has(#editing:not([hidden])) .preview{gap:9px;padding:10px 6px 5px}
  .workbench:has(#editing:not([hidden])) #frame{width:clamp(182px,29vh,215px)}
  .key{margin-bottom:4px}
}
@media(min-width:725px) and (max-height:715px){
  header{padding-block:10px}
  dialog:has(#editing:not([hidden])) footer{padding-block:8px}
  .motion button{padding-block:2px}
  .workbench:has(#editing:not([hidden])) .photo{top:64px}
}
@media(min-width:725px) and (max-height:599px){
  .workbench:has(#editing:not([hidden])) #frame{width:158px}
}
@media(max-width:724px),(max-height:599px){
  .traynav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));background:var(--st-surface);border-radius:10px;padding:3px;gap:4px;margin-bottom:6px}
  .traynav button{min-height:30px;border-radius:8px;font-size:12px;font-weight:550;color:#456079}
  .traynav button[aria-pressed=true]{background:white;color:#066ac9;box-shadow:0 1px 4px #12386421}
  .traynav button[data-active]::after{content:"";width:5px;height:5px;background:var(--st-blue);display:inline-block;margin-left:5px;vertical-align:middle;border-radius:50%}
  .workbench:not([data-tray=borders]) .tray:has(.borders),
  .workbench:not([data-tray=motion]) .tray:has(.motion),
  .tray .key strong,.tray .key:not(:has(button)){display:none}
  .tray .key{justify-content:flex-end;margin-bottom:5px}
}
@media(max-width:724px){
  dialog:has(#editing:not([hidden])){width:min(488px,calc(100vw - 18px))}
  .workbench:has(#editing:not([hidden])) #frame{width:min(51%,24vh,180px)}
  .workbench:has(#editing:not([hidden])) .preview{min-height:0;gap:12px;padding:11px 7px}
  .workbench:has(#editing:not([hidden])) .sizes{grid-template-columns:1fr 1fr;align-items:end;gap:8px}
  .workbench:has(#editing:not([hidden])) .sizes>div{font-size:10.5px;display:flex;flex-direction:column;gap:2px}
  #editing{margin-top:7px}
  .motion button{padding:10px 0}
  .choice{gap:4px}
  .choice button{font-size:11px;padding:4px 0;gap:2px;line-height:14px}
  .borders canvas{width:min(40px,90%)}
  .tray+.tray{margin-top:5px}.key{margin-bottom:4px}
  .motion button,dialog[lang=en] .motion button{min-height:31px;font-size:11px}
  .motion canvas{height:15px;width:15px}
  .row{padding-block:5px 0}
}
@media(max-width:420px){
  .borders canvas{width:35px}
  .choice button{font-size:11px}
  .motion{grid-template-columns:repeat(4,minmax(0,1fr))}
}
@media(max-width:724px) and (max-height:824px){
  header{padding-block:9px}
  dialog:has(#editing:not([hidden])) footer{padding-block:8px}
  dialog:has(#editing:not([hidden])) .links{padding-top:5px;margin-top:5px;min-height:24px}
  .workbench:has(#editing:not([hidden])) #frame{width:min(49%,19vh,154px)}
  #sources.compact{margin-bottom:8px}
  .workbench:has(#editing:not([hidden])) .preview{padding:9px 6px}
  .workbench:has(#editing:not([hidden])) .sizes{gap:4px}
  .borders button{padding-block:3px}
}
@media(max-width:395px){main{padding:0 12px}header,footer{padding:12px}.preview{gap:11px}.sizes{min-width:91px}.sizes>div{gap:4px}.row{gap:6px}.links{gap:8px;flex-wrap:wrap}#info{font-size:11px}#account{max-width:190px}#apply{min-width:90px;padding:9px 12px}}
@media(max-width:350px){
  .links{font-size:12px}
  .borders{column-gap:2px;margin-inline:-6px}
  dialog:lang(en) .borders button{letter-spacing:-.35px}
  dialog:lang(en) .borders [data-border=sea]{min-width:8em}
}
@media(max-height:740px){header{margin-bottom:7px;padding-block:7px}}
@media(max-height:570px){.preview{min-height:130px;padding-block:10px}.sizes{gap:3px}#frame{max-width:142px}header,footer{padding-block:9px}}

/* Looks share the existing preview. Only the editor rail changes modes. */
#editing[data-looks=grid]>:is(.traynav,.tray){display:none}
#looksHost{position:relative;font-size:13px;--ink:var(--st-ink);--blue:var(--st-blue);--line:var(--st-line);--ice:var(--st-tint);color:var(--ink)}
#looksHost button,.lookBar,.lookTabs,.lookActions,.lookStrip{display:flex;align-items:center;gap:5px}
#looksHost button{justify-content:center;min-height:32px;white-space:nowrap;font-size:inherit;line-height:1.25;border-radius:9px;padding:0 8px;font-weight:580;text-decoration:none}
#looksHost button:not(:disabled):hover{background:var(--ice);color:var(--blue)}
#looksHost button[aria-pressed=true]{color:var(--blue)}
#looksHost svg{display:block;flex:none}
.lookBar{justify-content:space-between;margin-bottom:10px;gap:4px}
.lookTabs{background:var(--st-surface);border-radius:12px;padding:3px;gap:2px}
#looksHost .lookTabs button{padding:0 10px}
#looksHost .lookTabs button[aria-pressed=true]{background:white;box-shadow:0 2px 5px #1d406513;color:var(--blue);font-weight:680}
.lookActions{gap:2px}
#looksHost .lookActions button{font-size:12px;padding:0 7px;color:var(--ink)}
#looksHost .lookActions button[aria-pressed=true]{background:var(--ice);color:var(--blue)}
#looksHost #looksStar{min-width:88px;padding:0 9px;border:1px solid var(--line);border-radius:10px}
#looksHost #looksStar[aria-pressed=true]{border-color:#fbd2db}
#looksHost #looksStar[aria-pressed=true]{background:#fff0f2;color:#c42549}
#looksStar[aria-pressed=true] svg,.lookLiked svg{fill:currentColor}
#looksStar svg{width:19px;height:19px}
#looksHost #looksUndo{margin-left:auto;padding:0;width:28px}
#looksHost #looksNext{color:var(--blue);padding:0 9px;background:var(--ice)}
#looksHost #looksNext:hover{background:#e1efff}
.lookStrip{margin-bottom:9px;min-height:30px;font-size:12px}
#looksHost .lookStrip button[aria-pressed=true]{background:var(--ice)}
#looksHost #looksGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;overflow:auto;max-height:clamp(230px,44vh,344px);padding:2px;scrollbar-width:thin;overscroll-behavior:contain}
#looksGrid button[data-look]{display:flex;flex-direction:column;padding:6px 5px 7px;gap:6px;overflow:hidden;background:#f7faff;border:1px solid var(--line);border-radius:13px;min-width:0;position:relative;transition:background .18s,border-color .18s}
#looksGrid button[data-look]:focus-visible{outline-offset:-3px}
#looksGrid button[data-look] span{font-size:12px;max-width:100%;overflow:hidden;text-overflow:ellipsis}
#looksGrid button[data-look]:hover{border-color:#95c7f8}
#looksGrid button[data-look][aria-pressed=true]{border-color:var(--st-blue);box-shadow:inset 0 0 0 1px var(--st-blue);background:#eaf4ff}
.lookShot{position:relative;width:min(100%,clamp(66px,15vh,111px))}
.lookShot canvas{border-radius:8px;aspect-ratio:1;background:#dcecf8}
.lookCheck,.lookLiked{display:none;align-items:center;justify-content:center;width:20px;height:20px;border:2px solid #fff;position:absolute;top:-3px;box-shadow:0 1px 4px #0a39551c;border-radius:50%}
.lookCheck{right:-3px;color:white;background:var(--st-blue)}
.lookLiked{left:-3px;color:#c42549;background:white}
#looksHost .lookCheck svg{stroke-width:3;width:14px}
#looksHost .lookLiked svg{width:13px}
[data-look][aria-pressed=true] .lookCheck,[data-look][data-liked] .lookLiked{display:flex}
#looksEmpty{display:flex;align-items:center;justify-content:center;gap:12px;background:#f5f9fe;border-radius:16px;padding:16px;min-width:0}
#looksEmpty{flex-direction:column;min-height:230px;text-align:center}
#looksEmpty span{font-size:12px;color:#4d6982}
#looksEmpty>svg{width:34px;height:34px;color:#fc7e8e;fill:#ffe6e8}
#looksHost #looksExplore{background:var(--st-blue);color:white;padding:9px 14px;font-weight:630}
#looksHost #looksExplore:hover:not(:disabled){background:#0664c0;color:#fff}
.preview{position:relative}
#looksMessage{position:absolute;top:10px;left:50%;transform:translateX(-50%);text-align:center;width:max-content;max-width:calc(100% - 18px);padding:7px 12px;border-radius:9px;background:#173b58;color:white;font-size:12px;line-height:1.5;box-shadow:0 4px 18px #123b6126;z-index:4;pointer-events:none}
@media(max-width:860px){
 #looksHost .lookActions button{padding:0 6px}
 #looksHost .lookActions button svg{height:18px;width:18px}
 #looksHost .lookTabs button{padding:0 9px}
 #looksHost #looksGrid{gap:6px}
 dialog:lang(en) #looksGrid button[data-look] span{font-size:11px}
}
@media(max-height:740px),(max-width:724px){
 #looksHost .lookBar{margin-bottom:5px}
 #looksHost .lookStrip{margin-bottom:4px}
 .lookShot{width:min(100%,clamp(65px,12vh,98px))}
 #looksGrid button[data-look]{padding:5px 4px;gap:4px}
 #looksHost #looksGrid{max-height:clamp(210px,38vh,278px)}
}
@media(max-width:395px){
 #looksHost .lookTabs button{font-size:12px;padding:0 6px}
 #looksHost #looksGrid{gap:4px}
 #looksHost .lookTabs svg{display:none}
 #looksHost .lookActions button{padding:0 5px}
 #looksGrid button[data-look] span{font-size:11px}
 dialog:lang(en) #looksGrid button[data-look] span{font-size:10px;letter-spacing:-.28px}
}
@media(prefers-reduced-motion:reduce){#looksGrid button[data-look]{transition:none}}
</style>
    <dialog aria-labelledby="heading" aria-describedby="account note" lang="${locale==='en'?'en':'zh-CN'}" data-target="${group?'group':'personal'}">
      <header><span class="mark">${icon}</span><div><h2 id="heading">${label}</h2><span id="account"></span></div>
        <button type="button" class="close" id="close" aria-label="${closeText}">×</button></header>
      <main>
        <div class="workbench" data-tray="borders"><div class="photo">
        <div id="sources" role="group" aria-label="${t('图片来源','Image source')}">
          <button id="current" type="button" disabled>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M5.5 18a7 6 0 0 1 13 0"/></svg>
            <strong>${t('当前头像','Current avatar')}</strong>
            <small>${t('给原来的动图加特效','Keep the original motion')}</small>
          </button>
          <button id="again" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 3 3 4-5 5 6"/></svg>
            <strong>${t('本地选图','Choose file')}</strong>
            <small>JPG · PNG · WebP · GIF</small>
          </button>
        </div>
        <section class="preview" hidden>
          <div id="frame" role="group" aria-label="${t('方形头像预览','Square avatar preview')}">
            <canvas width="512" height="512"></canvas><img hidden alt="${t('生成效果','Avatar preview')}">
          </div>
          <div class="sizes">${small}</div>
        </section>
        <div class="adjust">
          <div class="row">
            <label for="zoom">${t('缩放','Zoom')}</label>
            <input id="zoom" type="range" min="100" max="260" value="100" step="1">
            <span id="scale">100%</span><button id="reset" aria-label="${t('重置构图','Reset crop')}" title="${t('重置构图','Reset crop')}">↺</button>
          </div>
        </div>
        </div>
        <section id="editing" hidden>
          <div id="looksHost"></div>
          <div class="traynav" role="group" aria-label="${t('编辑工具','Editing tools')}">
            <button type="button" aria-pressed="true" data-tool="borders">${t('边框','Frames')}</button>
            <button type="button" aria-pressed="false" data-tool="motion">${t('特效','Effects')}</button>
          </div>
          <div class="tray">
            <div class="key"><strong>${t('边框','Frames')}</strong><button type="button" role="switch" id="frameMotion" aria-checked="false" disabled>${t('动态边框','Animate frame')}<i aria-hidden="true"></i></button></div>
            <div class="choice borders" role="group" aria-label="${t('边框','Frames')}">${borders}</div>
          </div>
          <div class="tray">
            <div class="key"><strong>${t('特效','Effects')}</strong></div>
            <div class="choice motion" role="group" aria-label="${t('特效','Effects')}">${effects}</div>
          </div>
        </section>
        </div>
        <div class="links">
          <span id="format"></span>
          <a id="save" hidden download="Winter-Avatar.gif">${t('保存 GIF','Save GIF')}</a>
          <span id="info"></span></div>
        <progress hidden max="1" value="0" aria-label="${t('生成进度','Rendering')}"></progress>
        <div id="status" role="status" aria-live="polite" hidden></div>
        <section id="diagnosticTools" hidden aria-label="${t('本次工坊诊断','Workshop diagnostics')}">
          <div class="diagnosticRow">
            <span>${t('仅本次 · 不含账号或图片','This attempt only · No account or images')}</span>
            <button type="button" id="copyLog">${t('复制诊断','Copy report')}</button>
            <button type="button" id="saveLog">${t('导出日志','Export JSON')}</button>
          </div>
          <div id="logFeedback" role="status"></div>
          <textarea id="manualLog" readonly hidden aria-label="${t('脱敏诊断','Sanitized report')}"></textarea>
        </section>
      </main>
      <footer hidden><div class="guidance"><span id="note"></span>
        <button id="myStickers" type="button" hidden>${t('打开我的表情','Open My stickers')}</button>
      </div><button id="apply" type="button" disabled>${action}</button></footer>
    </dialog>
    <aside class="dock" hidden>
      <img id="dockImg" alt=""><div><p>${t('作品保留 3 分钟。打开 SeaTalk 表情栏的 ♥ 收藏并滑到顶部，核对好后自动返回。','Draft kept for 3 minutes. Open ♥ Favorites in SeaTalk and scroll to the top. The preview will return when ready.')}</p>
      <button id="resume">${t('返回预览','Back to preview')}</button></div>
      <button class="close" id="discard" aria-label="${t('放弃草稿','Discard draft')}">×</button>
    </aside>`;
  const $=q=>dom.querySelector(q), all=q=>Array.from(dom.querySelectorAll(q));
  const dlg=$('dialog'),frame=$('#frame'),canvas=$('#frame canvas'),result=$('#frame img'),button=$('#apply');
  const note=$('#note'),info=$('#info'),save=$('#save'),account=$('#account'),progress=$('progress'),status=$('#status');
  const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp,image/gif';
  input.hidden=true;dom.append(input);
  document.body.append(layer);
  const checkImage=(bytes,direct)=>{
    const d=detectAnimationFromBytes(bytes);
    const w=bytes[6]+256*bytes[7],h=bytes[8]+256*bytes[9];
    if(!w || !h || w*h>16777216 || !d.verified || !d.animated || d.format!=='gif' ||
       bytes[bytes.length-1]!==0x3b || (!direct && (w!==h || bytes.length>=2000000)))throw Error('IMAGE');
  };
  let serial=0,delay,renderJob,raf,watcher,parked=false,returnTimer,deadline,disposed=false,terminal=false;
  let draft,preview,prepared=false,preparing,submitting=false,drag,effect='none',border='plain',readyMode='';
  let nextStep,unlockTimer,showFavorites=false;
  const canEdit=()=>!disposed && !terminal && !reviewing && !submitting && !nextStep;
  const sources=$('#sources'),current=$('#current'),choose=$('#again'),footer=$('footer');
  const sourceChoice=hasImage=>{
    sources.hidden=fromFavorite;
    sources.classList.toggle('compact',hasImage);
    $('.preview').hidden=footer.hidden=!hasImage;
    current.disabled=!prepared || submitting || terminal;
    choose.disabled=submitting || terminal;
    current.setAttribute('aria-pressed',String(draft?.origin==='current'));
    choose.setAttribute('aria-pressed',String(draft?.origin==='file'));
  };
  const guard=k=>k===serial && !disposed && !terminal;
  const tools=$('#diagnosticTools'),feedback=$('#logFeedback'),manualLog=$('#manualLog');
  let logRequest=0;
  async function exportLog(event){
    if(!event.isTrusted || event.detail>1 || tools.hidden || disposed || !dlg.open || !layer.isConnected)return;
    const request=++logRequest;
    const report=JSON.stringify({schema:2,environment:diagnosticEnvironment,workshop:diagnostics.snapshots(locale!=='en')},null,2);
    const download=event.currentTarget===$('#saveLog');
    const active=()=>request===logRequest && !disposed && dlg.open && !tools.hidden;
    manualLog.hidden=true;manualLog.value='';feedback.textContent='';
    try{
      if(download)downloadDiagnosticReport(report);
      else await navigator.clipboard.writeText(report);
      if(active())feedback.textContent=download?t('已请求下载 JSON','Download requested'):t('已复制诊断','Report copied');
    }catch(_){
      if(!active())return;
      feedback.textContent=t('请手动复制下方诊断。','Copy the report below manually.');
      manualLog.hidden=false;manualLog.value=report;manualLog.focus();manualLog.select();
    }
  }
  $('#copyLog').onclick=$('#saveLog').onclick=exportLog;
  const notify=(msg='',tone='',code='')=>{
    status.hidden=!msg;status.textContent=msg;status.dataset.tone=tone;
    if(code)status.dataset.code=code;else delete status.dataset.code;
    ++logRequest;tools.hidden=tone!=='warn';feedback.textContent='';
    manualLog.hidden=true;manualLog.value='';
  };
  const details=()=>{
    if(preview?.unchanged)return !draft?.source.motion?t('试试边框或特效。','Try a frame or effect.'):t('可加边框或特效，原动画会保留。','Add a frame or effect and keep the original motion.');
    if(preview?.type==='image/png' || (!preview && draft && art.isPng(draft)))return group?
      t('PNG 不加入收藏。群成员可能收到通知。','No sticker added. Members may be notified.'):
      t('直接使用这张 PNG，不加入收藏。','Applies this PNG without adding a sticker.');
    if(group){
      return reviewing?
        t('动图与原文件不同。确认后群成员可见，表情会保留。','Different GIF. Visible to group members after confirmation. The sticker stays in Favorites.'):
        t('群成员可见，可能有群通知。群头像引用这张表情，收藏会保留。','Visible to members. SeaTalk may notify the group. The linked sticker stays in Favorites.');
    }
    if(reviewing)return t('动图与原文件不同，确认后保留此收藏。','Different GIF. This sticker stays in Favorites.');
    if(fromFavorite && !preview?.edited)return t('只更换个人头像，保留原收藏。','Your existing favorite will be kept.');
    return t('临时加入收藏，核对成功才移除。不发消息。','Adds to Favorites. Removes the sticker only after verification. No messages.');
  };
  note.textContent=details();
  sourceChoice(false);
  function cancelWork(){
    ++serial;clearTimeout(delay);renderJob?.abort();renderJob=null;
    cancelAnimationFrame(raf);raf=0;progress.hidden=true;
  }
  function releasePreview(){
    for(const el of [...all('.preview img'),$('#dockImg')]){el.hidden=true;el.removeAttribute('src');}
    for(const el of all('.preview canvas'))el.hidden=false;
    save.hidden=true;save.removeAttribute('href');
    if(preview)URL.revokeObjectURL(preview.url);
    preview=null;readyMode='';button.disabled=true;info.textContent='';$('#format').textContent='';
  }
  function close(){
    if(disposed)return;
    if(submitting && !terminal)trace('CANCELLED');
    nextStep=null;clearTimeout(unlockTimer);
    disposed=true;cancelWork();clearInterval(watcher);clearTimeout(returnTimer);clearTimeout(deadline);
    session.close();releasePreview();releaseDraft();
    window.removeEventListener('pagehide',close);
    if(dlg.open)dlg.close();layer.remove();onClose(submitting,!terminal);
  }
  function invalidate(){
    if(disposed || terminal)return;
    trace('TARGET_CHANGED');
    if(!layer.isConnected)return close();
    const writing=submitting;
    nextStep=null;clearTimeout(unlockTimer);
    $('#myStickers').hidden=true;
    submitting=false;terminal=true;cancelWork();releasePreview();clearInterval(watcher);clearTimeout(returnTimer);
    if(parked)resume();
    if(!dlg.open && layer.isConnected)dlg.showModal();
    session.close();account.textContent='';account.removeAttribute('title');releaseDraft();
    for(const c of all('canvas'))c.width=c.width;
    note.textContent='';$('#editing').hidden=sources.hidden=$('.preview').hidden=true;footer.hidden=false;
    notify(group?t('群、权限或账号已变化，已停止。请核对群头像和收藏。','Group, permissions or account changed. Check the group avatar and Favorites.'):writing?t('账号状态变化，已停止后续操作。请核对收藏和当前头像。','Account changed. Check Favorites and your avatar.'):
      t('账号状态变化，请重新打开工坊。','Account changed. Reopen the workshop.'),'warn');
    button.disabled=false;button.textContent=closeText;
  }
  function show(){
    if(disposed || !layer.isConnected || parked)return;
    if(!dlg.open)dlg.showModal();
  }
  function park(){
    if(disposed || submitting || terminal || !preview || !prepared)return;
    parked=true;dlg.close();$('.dock').hidden=false;
    $('#dockImg').src=preview.url;$('#dockImg').hidden=false;
    returnTimer=setTimeout(close,180000);
  }
  function resume(){
    if(!parked || disposed)return;
    clearTimeout(returnTimer);parked=false;readyMode='';$('.dock').hidden=true;
    $('#dockImg').removeAttribute('src');show();sync();
  }
  // Record blocked states on transition, never at every polling tick. A user
  // who cannot reach Confirm still has a useful report to export.
  const gateCodes={
    'no-editor':'EDITOR_UNAVAILABLE',busy:'PROFILE_BUSY',missing:'FAVORITE_MISSING',
    list:'INVENTORY_LOADING','list-row':'INVENTORY_ROW','list-conflict':'INVENTORY_CONFLICT',
    'list-duplicate':'INVENTORY_DUPLICATE',picker:'PICKER_REQUIRED',review:'REVIEW_REQUIRED'
  };
  let lastGate='';
  function sync(){
    if(terminal || disposed || submitting || nextStep)return;
    if(!prepared || !preview){button.disabled=true;return;}
    if(preview.unchanged){
      note.textContent=details();button.disabled=true;return;
    }
    const ready=session.availability(preview.type,preview.edited);
    if(parked && !['ready','account','missing'].includes(ready))return;
    if(readyMode===ready && !parked)return;
    const gate=gateCodes[ready]||'';
    if(gate!==lastGate || (gate && !readyMode)){
      if(gate)trace(gate);
      else if(['ready','automatic','native'].includes(ready))trace('READY');
      lastGate=gate;
    }
    if(ready==='no-editor' || ready.startsWith('list'))notify('','warn');
    readyMode=ready;
    button.disabled=true;button.textContent=action;note.textContent=details();
    if(ready==='account')return invalidate();
    if(ready==='review'){
      note.textContent=t('上次结果未确认。请先核对头像和收藏，避免重复提交。','Check your avatar and Favorites for the previous attempt first.');
      button.textContent=t('我已核对','Reviewed');button.disabled=false;return;
    }
    if(ready==='busy'){
      note.textContent=t('SeaTalk 正在更新资料，请稍候。','SeaTalk is updating your profile. Please wait.');
      return;
    }
    if(ready==='native'){
      note.textContent=group?t('将 PNG 交给 SeaTalk，群成员可能收到通知。','Send the PNG to SeaTalk. Members may be notified.'):
        t('在 SeaTalk 中完成裁剪并保存，不加入收藏。','Finish cropping and save in SeaTalk. No sticker is added.');
      button.textContent=group?action:t('去裁剪','Crop in SeaTalk');button.disabled=false;
      return;
    }
    if(ready==='no-editor'){
      note.textContent=t('暂时无法核对上传入口。可先保存 PNG，未上传。','Upload unavailable. You can still save the PNG. Nothing was uploaded.');
      return;
    }
    if(ready==='missing'){
      notify(t('表情已不在收藏中，请重新选择。','This sticker is no longer in Favorites.'),'warn');return;
    }
    if(ready.startsWith('list')){
      note.textContent=ready==='list-conflict'?
        t('有一条收藏的标识不一致。可先保存 GIF，再核对收藏。','A favorite has conflicting IDs. Save the GIF and check Favorites.'):
        ready==='list-duplicate'?t('收藏里有重复记录。可先保存 GIF，再核对收藏。','Duplicate favorites found. Save the GIF and check Favorites.'):
        ready==='list-row'?t('有收藏暂时无法识别。可先保存 GIF，再核对收藏。','A favorite could not be identified. Save the GIF and check Favorites.'):
        t('收藏尚未加载。打开 ♥ 收藏后会自动返回，作品会保留。','Favorites not loaded. Open ♥ Favorites to return with your draft.');
      button.textContent=t('去核对收藏','Check Favorites');button.disabled=false;return;
    }
    if(ready==='picker'){
      note.textContent=t('首次使用需打开一次 ♥ 收藏，作品会保留。','Open ♥ Favorites once. Your draft will be kept.');
      button.textContent=t('去打开收藏','Show how');button.disabled=false;return;
    }
    if(!['ready','automatic'].includes(ready))return;
    if(prepared)notify();
    if(ready==='automatic' && !group)note.textContent=t('将切到 ♥ 收藏，核对头像成功后自动移除临时 GIF。不发消息。','Opens Favorites and removes the temporary GIF after verification. No messages.');
    if(parked){readyMode='';resume();return;}
    button.disabled=false;
  }
  async function prepare(){
    account.textContent=group?t('正在核对目标群…','Checking the group…'):t('正在核对个人资料…','Checking your profile…');
    try{
      const data=await session.prepare();
      if(disposed || terminal)return;
      trace('TARGET_READY');
      account.textContent=(group?t('目标群 · ','Group · '):t('我的头像 · ','My avatar · '))+data.name;
      account.title=account.textContent;prepared=true;
      current.disabled=false;
      if(fromFavorite){
        if(reviewing){trace('SOURCE_FAVORITE');sourceChoice(true);await display(data.bytes,serial,'image/gif',{direct:true});}
        else await loadSource('favorite',data.bytes);
      }
      sync();
    }catch(error){
      if(disposed || terminal)return;
      trace('TARGET_FAILED',error?.httpStatus);
      account.textContent=t('暂时无法应用','Cannot apply yet');
      if(group && ['SERVICE','TIMEOUT'].includes(error?.message)){
        notify(t('SeaTalk 尚未就绪。可先保存图片，刷新后再打开群设置。','SeaTalk is not ready. Save the image, reload, and reopen group settings.'),'warn');
        return;
      }
      if(group && error?.message==='ACCOUNT'){
        notify(t('无法核对登录账号。请确认登录后重新打开群设置。','Check your sign-in and reopen group settings.'),'warn');
        return;
      }
      if(group){
        if(fromFavorite)$('.preview').hidden=true;
        notify(t('无法核对原群或编辑权限，请从群设置重新打开。','Could not verify the group or edit access. Reopen from group settings.'),'warn');
      }else if(fromFavorite){
        $('.preview').hidden=true;
        notify(t('无法确认这是收藏中的动态 GIF，请返回重选。','Cannot verify this favorite as an animated GIF. Choose another.'),'warn');
      }else{
        notify(t('当前个人资料无法核对。仍可保存图片，未上传。','Could not verify your profile. You can still save the image. Nothing was uploaded.'),'warn');
      }
    }
  }
  function startSession(){
    show();
    if(!preparing)preparing=prepare();
    if(!watcher)watcher=setInterval(()=>{
      if(!layer.isConnected || (!dlg.open && !parked))return close();
      if(prepared && !submitting && !terminal && preview)sync();
    },450);
  }
  async function display(bytes,k,type='image/gif',{direct=false,unchanged=false,edited=false}={}){
    if(!guard(k))return;
    if(type==='image/png'){
      if(fromFavorite || !draft || !art.isPng(draft) || !validStudioStill(bytes))throw Error('IMAGE');
    }else if(type==='image/gif')checkImage(bytes,direct || unchanged);
    else throw Error('IMAGE');
    const url=URL.createObjectURL(new Blob([bytes],{type}));
    const loaded=new Image();
    try{
      loaded.src=url;await loaded.decode();
      if(!guard(k)){URL.revokeObjectURL(url);return;}
      if(!loaded.complete || !loaded.naturalWidth || !loaded.naturalHeight)throw Error('IMAGE');
      for(const img of all('.preview img'))img.src=url;
      await result.decode();
      if(!guard(k)){URL.revokeObjectURL(url);return;}
      if(!result.complete || result.naturalWidth!==loaded.naturalWidth || result.naturalHeight!==loaded.naturalHeight)throw Error('IMAGE');
      cancelAnimationFrame(raf);raf=0;
      for(const el of all('.preview canvas'))el.hidden=true;
      for(const img of all('.preview img'))img.hidden=false;
      preview={bytes,url,k,type,edited,unchanged};
      trace(type==='image/png'?'PNG_READY':'GIF_READY');
      $('#format').textContent=type==='image/png'?'PNG':t('动态 GIF','Animated GIF');
      info.textContent=loaded.naturalWidth+' × '+loaded.naturalHeight+' · '+Math.ceil(bytes.length/1000)+' KB';
      progress.hidden=true;
      if(edited && draft && !unchanged){
        const format=type==='image/png'?'PNG':'GIF';
        save.href=url;save.download='Winter-Avatar.'+format.toLowerCase();
        save.textContent=t('保存 ','Save ')+format;save.hidden=false;
      }
      if(prepared)notify();
      sync();
    }catch(e){URL.revokeObjectURL(url);throw e;}
  }
  // Preview the same square composition while preparing an exact PNG or GIF.
// Each edit invalidates the previous preview, including an active Worker.
const MAX_BYTES=2000000, PERIOD=4320;
const sleep=()=>new Promise(resolve=>setTimeout(resolve,0));
async function validate(file) {
  if(!file||file.size>24*1024*1024)throw Error('请选择小于 24 MB 的图片。');
  const a=new Uint8Array(await file.slice(0,32).arrayBuffer());
  const type=String.fromCharCode(...a);
  const png=type.startsWith('\x89PNG\r\n\x1A\n');
  const jpg=a[0]===255&&a[1]===216&&a[2]===255;
  const webp=type.startsWith('RIFF')&&type.slice(8,12)==='WEBP';
  if(!jpg&&!png&&!webp)throw Error('请用 JPG、PNG 或 WebP 图片。');
  if(png&&a.length>=24){
    const h=new DataView(a.buffer);
    if(h.getUint32(16)*h.getUint32(20)>48000000)throw Error('图片太大，请先缩小到 4800 万像素以内。');
  }
  return file.slice(0,file.size,jpg?'image/jpeg':png?'image/png':'image/webp');
}
function snapshot(scene,side,t) {
  const canvas=art.canvas(side);
  scene(canvas.getContext('2d'),t);
  return canvas;
}
const check=signal=>{if(signal.aborted)throw signal.reason||new DOMException('Cancelled','AbortError');};
async function makeGif(s,signal,progress,plan) {
  const profiles=plan
    ? [512,448,384,320,256,208,160,128,96,80].filter(side=>side*side*plan.steps.length<=16777216)
      .map(side=>[side,plan.steps.length])
    : [[512,72],[448,54],[384,48],[320,36],[256,27],[208,24]];
  for(const [side,count] of profiles){
    check(signal);
    if(side!==profiles[0][0])progress(0,'compress');
    const render=art.scene(s,side);
    const surface=art.canvas(side);
    const c=surface.getContext('2d',{alpha:false,willReadFrequently:true});
    const frames=[];
    try{
      for(let k=0;k<count;k++){
        check(signal);
        const step=plan?.steps[k];
        render(c,step?.phase??k/count,step?.index);
        frames.push(c.getImageData(0,0,side,side).data);
        if(k%4===0){progress(.43*k/count);await sleep();}
      }
      const blob=await localStudio.encodeAvatarGif({width:side,height:side,frames,
        delay:plan?plan.steps.map(step=>step.delay):PERIOD/count,signal,maxBytes:MAX_BYTES,
        onProgress:p=>progress(.43+.57*p)});
      check(signal);
      if(blob.size>0&&blob.size<MAX_BYTES)return {blob,side,count};
    }catch(error){
      if(error.message!=='GIF_TOO_LARGE')throw error;
    }finally{surface.width=0;}
  }
  throw Error('GIF_TOO_LARGE');
}
async function makePng(s,signal,progress) {
  check(signal);
  progress(.3,'生成 PNG');
  const side=640;
  const canvas=snapshot(art.scene(s,side),side,0);
  const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
  check(signal);
  if(!blob||blob.type!=='image/png'||!blob.size||blob.size>=MAX_BYTES)throw Error('PNG 生成失败，请更换图片后重试。');
  return {blob,side};
}
const ctx=canvas.getContext('2d');
const thumb=all('.mini canvas');
function releaseDraft(){
  wardrobe.reset();
  if(draft){
    const source=draft.source;
    for(const layer of source.motion?.frames||[source.layer])layer.width=0;
  }
  draft=drag=null;
  swatchKey='';clearTimeout(swatchTimer);
  for(const thumb of all('.borders canvas'))thumb.width=thumb.width;
}
function redraw(){
  if(!canEdit() || !draft)return;
  cancelWork();releasePreview();
  if(prepared)notify();
  const k=serial;
  draft.border=border;
  draft.fx=['visible','bold'].includes(effect)?'snow':effect;
  draft.snowStyle=effect==='bold'?'bold':'visible';
  const geom=art.geometry(draft);
  draft.x=geom.x;draft.y=geom.y;
  const motion=draft.source.motion;
  const still=art.isPng(draft);
  syncTools();
  if(!swatchKey)renderBorderChoices();
  else{clearTimeout(swatchTimer);swatchTimer=setTimeout(renderBorderChoices,160);}
  const original=effect==='none' && border==='plain' && draft.zoom===100 && !draft.x && !draft.y;
  const unchanged=original && ['current','sticker'].includes(draft.origin);
  const reuse=original && motion && (unchanged || fromFavorite || draft.direct);
  note.textContent=details();
  button.textContent=action;
  for(const x of all('[data-border]'))x.setAttribute('aria-pressed',String(x.dataset.border===border));
  for(const x of all('[data-fx]'))x.setAttribute('aria-pressed',String(x.dataset.fx===effect));
  $('#zoom').min=draft.source.hasTransparency && !motion?'50':'100';$('#zoom').value=draft.zoom;
  $('#scale').textContent=draft.zoom+'%';
  $('#editing').hidden=false;
  wardrobe.sync();
  frame.tabIndex=0;frame.title=t('拖动或按方向键调整构图','Drag or use arrow keys to frame the photo');
  const plan=motion?studioMotionPlan(draft.source,art.overlayMoves(draft)?'animated':'none'):null;
  const scene=art.scene({...draft},canvas.width);
  let last=-100;
  const start=performance.now();
  function render(now){
    if(!guard(k) || preview)return;
    if(now-last>=(plan?16:49)){
      last=now;
      if(plan){
        let elapsed=(now-start)%plan.duration;
        const step=plan.steps.find(part=>(elapsed-=part.delay)<0)||plan.steps[0];
        scene(ctx,step.phase,step.index);
      }else scene(ctx,(now%PERIOD)/PERIOD);
      for(const c of thumb){
        const mini=c.getContext('2d');
        if(still)mini.clearRect(0,0,c.width,c.height);
        mini.imageSmoothingQuality='high';mini.drawImage(canvas,0,0,c.width,c.height);
      }
    }
    if(!still)raf=requestAnimationFrame(render);
  }
  render(start);
  info.textContent=t('正在准备预览…','Preparing preview…');
  progress.value=0;progress.hidden=false;
  if(drag)return;
  delay=setTimeout(async()=>{
    if(!guard(k))return;
    const job=renderJob=new AbortController();
    try{
      if(reuse){
        // Switching back to the original must not add a second sticker or
        // re-encode an unchanged GIF. A current avatar is preview-only.
        await display(draft.bytes,k,'image/gif',{direct:fromFavorite,unchanged});
        return;
      }
      const {blob}=await (still?makePng:makeGif)({...draft},job.signal,(v,stage)=>{
        if(!guard(k))return;
        progress.value=v;
        if(stage==='compress')info.textContent=t('正在压缩至 2 MB 以内…','Fitting the GIF under 2 MB…');
      },plan);
      if(!guard(k))return;
      const bytes=new Uint8Array(await blob.arrayBuffer());
      await display(bytes,k,still?'image/png':'image/gif',{edited:true,unchanged});
    }catch(error){
      if(job.signal.aborted || !guard(k))return;
      trace(error?.message==='GIF_TOO_LARGE'?'TOO_LARGE':'RENDER_FAILED');
      progress.hidden=true;info.textContent='';
      notify(error?.message==='GIF_TOO_LARGE'?
        t('动图仍超过 2 MB，请换一段更短的 GIF。','The result is still over 2 MB. Choose a shorter GIF.'):
        still?t('图片生成失败，请重新选择。','Could not create the PNG. Choose a photo again.'):
        t('动图生成失败，请调整特效或换张图片。','Could not render a GIF. Change the effect or photo.'),'warn');
    }finally{if(renderJob===job)renderJob=null;}
  },reuse?0:still?75:220);
}
function pickFile(){
  if(!canEdit() || fromFavorite)return;
  try{input.value='';input.click();}
  catch(_){show();notify(t('请点「本地选图」选择照片。','Choose an image from your device.'),'warn');}
}
function currentSourceWarning(error,received){
  if(error?.message==='GROUP_MOSAIC')return t(
    '群头像是多张图片的拼图。请点「本地选图」选择一张原图。',
    'This group avatar is a collage. Choose a single image from your device.');
  if(error?.message==='NO_ORIGINAL')return t(
    '暂时无法核对群头像。请等头像加载后重试，或点「本地选图」。',
    'Could not verify the group avatar. Wait for it to load and try again, or choose a file.');
  if(received)return t(
    '无法解析头像。请在「本地选图」中选择静态 JPG、PNG、WebP 或动态 GIF。',
    'Could not open this avatar. Choose a still JPG, PNG, WebP or an animated GIF.');
  return t('头像原图读取失败。请重试，或点「本地选图」。',
    'Could not load the original avatar. Try again or choose a file.');
}
async function loadSource(origin,value){
  if(!canEdit() || (fromFavorite && origin!=='favorite'))return;
  trace({file:'SOURCE_FILE',current:'SOURCE_CURRENT',sticker:'SOURCE_STICKER',favorite:'SOURCE_FAVORITE'}[origin]);
  cancelWork();releasePreview();releaseDraft();
  const job=renderJob=new AbortController(),k=serial;
  if(prepared)notify();
  sourceChoice(false);
  current.disabled=true;
  $('#editing').hidden=true;
  frame.removeAttribute('tabindex');frame.removeAttribute('title');
  info.textContent=t('正在读取原图…','Loading original…');
  for(const c of all('.preview canvas'))c.getContext('2d').clearRect(0,0,c.width,c.height);
  let url;
  try{
    if(origin==='current' || origin==='sticker'){
      await preparing;
      if(!guard(k) || !prepared)return;
      let timeout;
      try{
        value=await Promise.race([session.readArtwork(origin,job.signal),new Promise((_,reject)=>{
          timeout=setTimeout(()=>reject(Error('READ_TIMEOUT')),16000);
        })]);
      }finally{clearTimeout(timeout);}
    }
    if(!guard(k))return;
    const file=origin==='file'?value:new Blob([value]);
    if(!file?.size || file.size>24*1024*1024)throw Error('SIZE');
    const signature=String.fromCharCode(...new Uint8Array(await file.slice(0,6).arrayBuffer()));
    if(!guard(k))return;
    if(signature==='GIF89a' || signature==='GIF87a'){
      if(file.size>20*1024*1024)throw Error('GIF_LIMIT');
      const bytes=origin==='file'?new Uint8Array(await file.arrayBuffer()):value;
      if(!guard(k))return;
      const direct=bytes.length<MAX_BYTES && bytes[6]===bytes[8] && bytes[7]===bytes[9];
      let motion;
      try{
        motion=await decodeStudioGif(bytes,job.signal);
      }catch(error){
        // A long but compact ready-made GIF can still use its original bytes.
        // The legacy path validates the full file and native image decode.
        if(error.message!=='GIF_LIMIT' || !guard(k) || !direct ||
            !['file','favorite'].includes(origin) || bytes[6]+256*bytes[7]>1024)throw error;
        checkImage(bytes,false);
        sourceChoice(true);
        await display(bytes,k,'image/gif',{direct:fromFavorite});
        if(guard(k))notify(t('动图帧数较多，仅可原样使用。','Too many frames to edit. You can use the original GIF.'),'warn');
        return;
      }
      if(!guard(k)){for(const img of motion.frames)img.width=0;return;}
      draft={source:studioMotionSource(motion),origin,bytes,direct,density:6,zoom:100,x:0,y:0};
    }else{
      if(origin==='favorite' || origin==='sticker')throw Error('GIF_INVALID');
      const blob=await validate(file);
      if(!guard(k))return;
      if(blob.type!=='image/jpeg' && detectAnimationFromBytes(new Uint8Array(await blob.arrayBuffer())).animated)throw Error('FORMAT');
      if(!guard(k))return;
      const img=new Image();
      img.src=url=URL.createObjectURL(blob);
      await img.decode();
      if(!guard(k))return;
      const source=art.readImage(img);
      draft={source,origin,density:6,zoom:100,x:0,y:0};
    }
    // Every new selection starts clean. A previous photo's effect must
    // never turn a new local still into a GIF or add it to Favorites.
    effect='none';border='plain';draft.frameMotion=false;setTray('borders');
    sourceChoice(true);
    renderJob=null;
    redraw();
  }catch(error){
    if(job.signal.aborted || !guard(k))return;
    trace('SOURCE_FAILED',error?.httpStatus);
    sourceChoice(false);info.textContent='';
    notify(error?.message==='GIF_LIMIT'?
      t('这张 GIF 太大或帧数太多。请用更短、更小的动图。','This GIF is too large or has too many frames. Try a smaller, shorter one.'):
      origin==='current'?currentSourceWarning(error,!!value):
      origin==='favorite'?t('无法读取这张动态 GIF，请返回重选。','Could not read an animated GIF. Choose another sticker.'):
      origin==='sticker'?t('无法读取这张表情的 GIF 原图，请重新选择。','Could not load the original GIF. Choose a different sticker.'):
      t('请选择静态 JPG、PNG、WebP 或动态 GIF。','Choose a still JPG, PNG, WebP or an animated GIF.'),'warn');
  }finally{
    if(url)URL.revokeObjectURL(url);
    if(renderJob===job){renderJob=null;job.abort();}
    if(guard(k))current.disabled=!prepared;
  }
}
input.onchange=()=>{
  const file=input.files?.[0];input.value='';
  if(file && !fromFavorite)void loadSource('file',file);
};
choose.onclick=pickFile;
current.onclick=()=>{if(!current.disabled && !fromFavorite && draft?.origin!=='current')void loadSource('current');};
for(const x of all('[data-border]'))x.onclick=()=>{
  if(!canEdit() || !draft || border===x.dataset.border)return;
  const old=art.geometry(draft);
  border=x.dataset.border;
  if(border==='plain')draft.frameMotion=false;
  const next=art.geometry({...draft,border});
  draft.x*=next.width/old.width;draft.y*=next.height/old.height;
  redraw();
};
for(const x of all('[data-fx]'))x.onclick=()=>{
  if(!canEdit() || !draft || effect===x.dataset.fx)return;
  effect=x.dataset.fx;redraw();
};
$('#zoom').oninput=e=>{
  if(!canEdit() || !draft)return;
  const zoom=Number(e.target.value);
  draft.x*=zoom/draft.zoom;draft.y*=zoom/draft.zoom;draft.zoom=zoom;redraw();
};
$('#reset').onclick=()=>{
  if(!canEdit() || !draft)return;
  draft.x=draft.y=0;draft.zoom=100;redraw();
};
const move=(x,y)=>{
  if(!canEdit() || !draft)return;
  const g=art.geometry({...draft,x,y});
  if(draft.x===g.x && draft.y===g.y)return;
  draft.x=g.x;draft.y=g.y;redraw();
};
// Preview buttons render local pixels only. They never start workers, animate
// independently, or duplicate decoded GIFs. Cache the gallery between edits.
const frameMotion=$('#frameMotion');
let swatchKey='',swatchTimer;
function renderBorderChoices(){
  clearTimeout(swatchTimer);
  if(!draft || !canEdit())return;
  const {source,zoom,x,y}=draft;
  const thumbKey=[zoom,x,y].join('/');
  if(swatchKey===thumbKey)return;
  swatchKey=thumbKey;
  const old=art.geometry(draft);
  for(const b of all('[data-border]')){
    const thumb=b.querySelector('canvas');
    const s={source,border:b.dataset.border,fx:'none',frameMotion:false,x,y,zoom};
    const geo=art.geometry(s);
    s.x*=geo.width/old.width;s.y*=geo.height/old.height;
    const render=art.scene(s,thumb.width);
    render(thumb.getContext('2d'),.16,0);
  }
}
for(const b of all('[data-fx]')){
  const thumb=b.querySelector('canvas');
  art.decor.effectIcon(thumb.getContext('2d'),b.dataset.fx);
}
function setTray(name){
  $('.workbench').dataset.tray=name;
  for(const b of all('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===name));
}
for(const b of all('[data-tool]'))b.onclick=()=>setTray(b.dataset.tool);
function syncTools(){
  $('[data-tool=borders]').toggleAttribute('data-active',border!=='plain');
  $('[data-tool=motion]').toggleAttribute('data-active',effect!=='none');
  frameMotion.disabled=border==='plain';
  frameMotion.setAttribute('aria-checked',String(!frameMotion.disabled && !!draft.frameMotion));
}
frameMotion.onclick=()=>{
  if(!canEdit() || !draft || border==='plain')return;
  draft.frameMotion=!draft.frameMotion;redraw();
};

// The entire preview is one crop target. Keep the drag in logical image units.
frame.onpointerdown=e=>{
  if(e.button!==0 || drag || !canEdit() || !draft)return;
  const {width,height}=frame.getBoundingClientRect();
  if(!width || !height)return;
  frame.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:draft.x,top:draft.y,width,height};
};
frame.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  move(drag.left+(e.clientX-drag.x)*800/drag.width,
       drag.top+(e.clientY-drag.y)*800/drag.height);
};
frame.onpointercancel=frame.onlostpointercapture=frame.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return;
  drag=null;
  if(draft && canEdit() && !preview && !renderJob)redraw();
};
frame.onkeydown=e=>{
  if(!canEdit() || !draft || drag || e.altKey || e.ctrlKey || e.metaKey)return;
  const step=e.shiftKey?16:4;
  const delta={ArrowUp:[0,-step],ArrowDown:[0,step],ArrowLeft:[-step,0],ArrowRight:[step,0]}[e.key];
  if(!delta)return;
  e.preventDefault();e.stopPropagation();
  move(draft.x+delta[0],draft.y+delta[1]);
};

const wardrobe=createStudioLookPanel({
  $,t,art,enabled:()=>canEdit() && !drag,
  current:()=>draft && ({source:draft.source,zoom:draft.zoom,x:draft.x,y:draft.y,border,fx:effect,frameMotion:!!draft.frameMotion}),
  apply(look){
    if(!canEdit() || !draft || drag)return;
    const old=art.geometry(draft);
    border=look.border;effect=look.fx;draft.frameMotion=look.frameMotion;
    const next=art.geometry({...draft,border});
    draft.x*=next.width/old.width;draft.y*=next.height/old.height;
    redraw();
  }
});

  let reviewOffer=null;
  const previewVisible=()=>!!preview && !preview.unchanged && dlg.open && !parked && preview.k===serial &&
    result.complete && result.naturalWidth>0 && result.src===preview.url && !result.hidden && layer.isConnected;
  function explain(reason){
    const messages={
      sync:t('收藏尚未同步，头像未更换。','Favorites have not synced yet. Your avatar is unchanged.'),
      original:t('已看到新收藏，暂时读不到原图。头像未更换。','The new favorite is visible, but its GIF could not be read. Your avatar is unchanged.'),
      registration:t('动图已收藏，SeaTalk 未能准备头像。','The GIF is in Favorites. SeaTalk could not prepare the avatar.'),
      copy:t('动图已收藏，暂时读不到头像副本。头像未更换。','The GIF is in Favorites, but the avatar copy could not be read. Your avatar is unchanged.'),
      denied:t('SeaTalk 拒绝了图片读取请求，头像未更换。','SeaTalk denied access to the image. Your avatar is unchanged.'),
      limited:t('图片读取过于频繁，请稍后再核对。头像未更换。','Image requests are limited. Check again later. Your avatar is unchanged.'),
      'list-changed':t('收藏列表有变化，头像未更换。','Favorites changed. Your avatar is unchanged.'),
      ambiguous:t('无法确定哪张是刚加入的动图，头像未更换。','Could not identify a single new GIF. Your avatar is unchanged.'),
      different:t('读取到的图片与预览不同，头像未更换。','The image differs from the preview. Your avatar is unchanged.'),
      unsupported:t('无法验证动图格式，头像未更换。','Could not verify the file format. Your avatar is unchanged.'),
      target:t('无法核对原账号、头像或收藏，已停止。','Could not verify the original profile or favorite. Stopped.'),
      expired:t('核对已超时，头像未更换。','The check expired. Your avatar is unchanged.')
    };
    if(Object.hasOwn(messages,reason))notify(messages[reason],'warn',reason);
    else notify(t('未提交头像更换，请核对收藏。','No avatar change submitted. Check Favorites.'),'warn','unverified');
  }
  function offerNext(outcome){
    nextStep=outcome.next;
    const matched=outcome.status==='matched';
    $('#myStickers').hidden=matched || !onFavorites;
    if(matched){
      notify(t('已核对，收藏中的动图与预览完全一致。','The GIF in Favorites matches your preview.'),'ok','matched');
      note.textContent=t('确认后只更换头像，保留这张收藏。','Confirm to change your avatar and keep this favorite.');
    }else{
      explain(outcome.reason);
      note.textContent=t('核对时不会重复收藏，也不会换头像。','Checking will not add a sticker or change your avatar.');
    }
    button.textContent=matched?action:t('重新核对收藏','Recheck Favorites');
    // Ignore the second half of a double-click even if a fast read has
    // already turned the check button into a confirmation button.
    unlockTimer=setTimeout(()=>{if(nextStep===outcome.next)button.disabled=false;},matched?650:260);
    returnTimer=setTimeout(()=>{
      if(nextStep!==outcome.next || disposed || terminal)return;
      nextStep=null;terminal=true;clearInterval(watcher);session.close();$('#myStickers').hidden=true;
      trace('EXPIRED');
      explain('expired');note.textContent='';button.textContent=t('完成','Done');button.disabled=false;
    },outcome.remaining);
  }
  function reportReturn(){
    if(disposed || !terminal || !dlg.open || !layer.isConnected)return false;
    clearTimeout(deadline);
    notify(t('个人头像已更换。临时表情又出现在收藏中，助手不会再次移除。','Avatar updated. The temporary sticker reappeared in Favorites. The helper won’t remove it again.'),'warn');
    return true;
  }
  async function confirm(event){
    if(!event.isTrusted || event.detail>1 || button.disabled || disposed || submitting)return;
    if(terminal){
      const selected=reviewOffer;reviewOffer=null;
      close();
      if(selected)onReview?.(selected);
      else if(showFavorites)onFavorites?.();
      return;
    }
    if(!prepared || !previewVisible())return;
    const step=nextStep;
    if(step){
      trace(status.dataset.code==='matched'?'CONFIRM_AGAIN':'RECHECK');
      nextStep=null;clearTimeout(returnTimer);clearTimeout(unlockTimer);
    }else{
      const state=session.availability(preview.type,preview.edited);
      if(state==='review' && state===readyMode){
        session.acknowledge();button.disabled=true;
        deadline=setTimeout(()=>{if(!disposed && !terminal)sync();},650);return;
      }
      if(state!==readyMode)return sync();
      if(state==='picker' || state.startsWith('list'))return park();
      if(!['ready','automatic','native'].includes(state))return sync();
      trace(preview.type==='image/png'?'CONFIRM_PNG':'CONFIRM_GIF');
    }
    submitting=true;button.disabled=true;button.textContent=t('处理中…','Working…');note.textContent='';$('#myStickers').hidden=true;
    frame.removeAttribute('tabindex');drag=null;
    $('#editing').hidden=sources.hidden=true;
    const mode=preview.type;
    const labels={
      opening:t('正在打开收藏…','Opening Favorites…'),
      validate:t('检查动图…','Checking animation…'),snapshot:t('核对账号和收藏…','Checking account and favorites…'),
      add:t('正在加入收藏…','Adding to Favorites…'),wait:t('等待收藏同步…','Waiting for Favorites…'),
      verify:t('正在核对原图…','Verifying the GIF…'),recheck:t('正在核对头像…','Checking your profile…'),
      upload:t('正在上传 PNG…','Uploading PNG…'),verifyPng:t('正在核对上传的图片…','Verifying the uploaded PNG…'),
      apply:t('正在准备头像…','Preparing avatar…'),submitting:t('正在更换头像…','Updating avatar…'),
      verifyCopy:t('正在核对头像副本…','Checking the avatar copy…'),
      checking:t('核对更换结果…','Checking the result…'),
      cleanup:t('头像已更换，正在核对临时表情，请稍候…','Avatar updated. Checking the temporary sticker in Favorites…')
    };
    let outcome;
    try{
      outcome=step?await step():await session.submit(preview.bytes,stage=>{if(!disposed && !terminal)notify(labels[stage]);},mode,preview.edited);
    }catch(_){outcome={status:'stop',applyAttempted:true};}
    if(disposed || terminal)return;
    if(outcome.status==='applied'){
      trace(mode==='image/png' && !outcome.applyAttempted?'UNCHANGED':'UPDATED');
      const cleanup={returned:'RETURNED',skipped:'SKIPPED',unconfirmed:'REMOVE_UNKNOWN',removed:'REMOVED',absent:'ABSENT',linked:'LINKED',kept:'KEPT'};
      if(cleanup[outcome.cleanup])trace(cleanup[outcome.cleanup]);
      else if(mode==='image/gif' && fromFavorite)trace('KEPT');
    }else if(outcome.status==='handoff')trace('NATIVE_EDITOR');
    else if(outcome.status==='assist')trace('ASSIST');
    else if(outcome.status==='matched')trace('MATCHED');
    else if(outcome.applyAttempted)trace('UPDATE_UNKNOWN');
    else{
      const stopped={sync:'SYNC_DELAYED',original:'ORIGINAL_FAILED',registration:'REGISTER_FAILED',copy:'COPY_FAILED',
        'list-changed':'LIST_CHANGED',ambiguous:'AMBIGUOUS',different:'DIFFERENT',unsupported:'UNSUPPORTED',
        target:'TARGET_CHANGED',expired:'EXPIRED',denied:'READ_DENIED',limited:'RATE_LIMITED'};
      trace(stopped[outcome.reason]||'STOPPED');
    }
    if(outcome.status==='handoff' && mode==='image/png'){
      submitting=false;close();return;
    }
    if(outcome.status==='assist'){
      submitting=false;$('#editing').hidden=!draft;sources.hidden=fromFavorite;
      if(draft){frame.tabIndex=0;syncTools();}
      readyMode='';notify();sync();park();return;
    }
    if(outcome.next && (outcome.status==='recover' || outcome.status==='matched')){
      submitting=false;
      return offerNext(outcome);
    }
    submitting=false;terminal=true;clearInterval(watcher);session.close();note.textContent='';
    button.textContent=t('完成','Done');button.disabled=false;
    if(mode==='image/png'){
      if(outcome.status==='applied'){
        notify(!outcome.applyAttempted?t('当前头像已是这张图，无需再次更换。','This picture is already in use.'):
          group?t('群头像已更换。','Group avatar updated.'):t('个人头像已更换。','Avatar updated.'),'ok');
        deadline=setTimeout(close,2100);
      }else if(outcome.applyAttempted){
        notify(group?t('更换结果未确认。请核对群头像，没有自动重试。','Update unconfirmed. Check the group avatar. No automatic retry.'):
          t('更换结果未确认。请核对个人头像，没有自动重试。','Update unconfirmed. Check your avatar. No automatic retry.'),'warn');
      }else notify(t('未能核对图片或目标，未提交头像更换。可先保存 PNG。','Could not verify the image or target. No change submitted. You can still save the PNG.'),'warn');
      return;
    }
    if(outcome.status==='applied'){
      if(outcome.cleanup==='returned'){
        reportReturn();
        return;
      }
      if(outcome.cleanup==='unconfirmed' || outcome.cleanup==='skipped'){
        notify(outcome.cleanup==='skipped'?
          t('个人头像已更换。未能安全核对临时表情，未自动移除。','Avatar updated. The helper could not verify that removal was safe, so it skipped this step.'):
          t('头像已更换，临时表情移除结果未确认。请核对收藏，无需再次更换。','Avatar updated. Removal unconfirmed. Check Favorites without resubmitting.'),'warn');
        return;
      }
      notify(group?
        t('已看到新群头像。群头像仍在使用这张表情，已保留在收藏中。','New group avatar observed. Its sticker stays in Favorites because the group uses it.'):
        outcome.cleanup==='removed'?t('个人头像已更换。已核对当前收藏，临时表情已移除。','Avatar updated. Temporary sticker removed from the current Favorites list.'):
        outcome.cleanup==='absent'?t('个人头像已更换。临时表情已不在当前收藏中。','Avatar updated. The temporary sticker is no longer in the current Favorites list.'):
        t('个人头像已更换，这张收藏已保留。','Avatar updated. The sticker stays in Favorites.'),'ok');
      deadline=setTimeout(close,2100);
    }
    else if(outcome.review && onReview){
      reviewOffer=outcome.review;
      button.textContent=t('查看新收藏','Review sticker');
      notify(t('有一张新收藏与原文件不同。头像未更换。','One new favorite differs from the original. Your avatar was not changed.'),'warn');
    }
    else if(group)notify(outcome.applyAttempted?
      t('群头像更换结果未确认，请核对目标群。没有自动重试。','Group update unconfirmed. Check the group before trying again.'):
      t('未提交群头像更换。请核对群设置和收藏。','No group update submitted. Check group settings and Favorites.'),'warn');
    else if(outcome.applyAttempted)notify(t('更换结果未确认，请先核对当前头像。没有自动重试。','Update unconfirmed. Check your avatar before retrying.'),'warn');
    else if(outcome.addAttempted){
      explain(outcome.reason);
      if(onFavorites && outcome.reason!=='target'){
        showFavorites=true;
        note.textContent=t('选中动图后点「设为头像」。','Select the GIF and choose Set as avatar.');
        button.textContent=t('打开我的表情','Open My stickers');
      }
    }
    else if(fromFavorite && ['registration','copy','denied','limited','different','unsupported'].includes(outcome.reason))explain(outcome.reason);
    else notify(t('当前资料或收藏无法核对，已停止，未提交头像。','Could not verify the profile or sticker. No avatar change submitted.'),'warn');
  }
  button.onclick=confirm;
  $('#myStickers').onclick=event=>{
    if(!event.isTrusted || event.detail>1 || !nextStep || submitting || disposed || terminal ||
       $('#myStickers').hidden || !previewVisible())return;
    terminal=true;close();onFavorites?.();
  };
  button.onkeydown=event=>{if(event.repeat && (event.key==='Enter' || event.key===' '))event.preventDefault();};
  $('#close').onclick=$('#discard').onclick=close;
  $('#resume').onclick=resume;
  dlg.addEventListener('cancel',e=>{e.preventDefault();close();});
  dlg.addEventListener('close',()=>{if(!parked && !dlg.open)close();});
  window.addEventListener('pagehide',close,{once:true});
  const active=()=>layer.isConnected && (dlg.open || parked && !submitting) && (!(submitting || nextStep) || previewVisible());
  return {start:kind=>{
    startSession();
    if(!fromFavorite && kind){
      if(kind==='file')pickFile();
      else void loadSource(kind);
    }
  },close,invalidate,active,reportReturn};
}

// One receipt per confirmed preview. No automatic start, retries or cleanup
// writes. The host must bind active() to this specific preview/account epoch,
// cancel on changes, and independently guard every delayed native/API write.
function createAvatarReceipt(adapters, { timeoutMs = 30000 } = {}) {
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

/* Discover only observed SeaTalk modules; never guess a build hash or an account. */
const AVATAR_RESOURCE_DISCOVERY_CODES = [
  'RESOURCE_FILE_URL_MISSING', 'RESOURCE_FILE_URL_AMBIGUOUS',
  'RESOURCE_PROFILE_SERVICE_MISSING', 'RESOURCE_MODULE_DECLARATIONS_INVALID', 'RESOURCE_ACCOUNT_MODULE_MISSING',
  'RESOURCE_ACCOUNT_MODULE_IMPORT_FAILED', 'ACCOUNT_MISSING', 'ACCOUNT_AMBIGUOUS',
];

function getAvatarModuleCandidates() {
  const layout = readSeaTalkDeclarations();
  const { styles, modern: declaredBuild, viewer: viewerDeclared } = layout;
  const accounts = layout.bundled ? new Set(styles) : new Set([...layout.db, ...layout.src]);
  if ((declaredBuild && styles.size !== 1) || styles.size > 1 ||
      (!accounts.size && (declaredBuild || viewerDeclared))) throw Error('RESOURCE_MODULE_DECLARATIONS_INVALID');
  if (styles.size && !accounts.size && typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
    // On other builds, accept only an actual script dependency from the narrow
    // db-pure family. Fetch, preload and historical chunk-src entries are not
    // evidence that the main app evaluated them.
    for (const entry of performance.getEntriesByType('resource')) {
      if (entry.initiatorType === 'script' && SEATALK_CHUNK.exec(entry.name)?.[1] === 'db-pure') accounts.add(entry.name);
    }
  }
  if (styles.size && !accounts.size) throw Error('RESOURCE_ACCOUNT_MODULE_MISSING');
  if (accounts.size > 1) throw Error('RESOURCE_MODULE_DECLARATIONS_INVALID');
  return { styles: [...styles], accounts: [...accounts], declaredBuild, bundled: layout.bundled };
}

function findAvatarUpdater(module, declaredBuild) {
  return Object.values(module).find(value => {
    if (!value || (typeof value !== 'object' && typeof value !== 'function')) return false;
    // In this build ContactService stores its dispatcher as an own data field.
    // Looking up arbitrary method names first can touch unrelated lazy exports.
    if (declaredBuild && !Object.getOwnPropertyDescriptor(value, 'onUserInfoChanged')?.value) return false;
    return typeof value.updateUserInfo === 'function' && (value.onUserInfoChanged || value.onUserInfosChanged);
  });
}

async function resolveAvatarResourceServices({ chunkUrl, updater, module, urls, loadModule, bundled = false }) {
  const fileUrls = [...new Set(Object.values(module))].filter(value => {
    if (typeof value !== 'function') return false;
    const source = Function.prototype.toString.call(value);
    return source.includes('maxWidth') && source.includes('gfsToken') && source.includes('blob:');
  });
  if (!fileUrls.length) throw Error('RESOURCE_FILE_URL_MISSING');
  if (fileUrls.length !== 1) throw Error('RESOURCE_FILE_URL_AMBIGUOUS');
  if (typeof updater?.forceFetchInfo !== 'function') throw Error('RESOURCE_PROFILE_SERVICE_MISSING');

  if (SEATALK_CHUNK.exec(chunkUrl)?.[1] !== 'styles') throw Error('RESOURCE_MODULE_DECLARATIONS_INVALID');
  const sessions = new Set();
  let accountModule;
  if (bundled) {
    if (urls.length !== 1 || urls[0] !== chunkUrl) throw Error('RESOURCE_MODULE_DECLARATIONS_INVALID');
    accountModule = module;
  } else {
    const candidates = new Set(urls.filter(url => url !== SEATALK_VIEWER &&
      ['src', 'db-pure'].includes(SEATALK_CHUNK.exec(url)?.[1])));
    if (!candidates.size) throw Error('RESOURCE_ACCOUNT_MODULE_MISSING');
    if (candidates.size !== 1) throw Error('RESOURCE_MODULE_DECLARATIONS_INVALID');
    try { accountModule = await loadModule([...candidates][0]); }
    catch (_) { throw Error('RESOURCE_ACCOUNT_MODULE_IMPORT_FAILED'); }
  }
  for (const value of Object.values(accountModule)) {
    if (value && typeof value === 'object' && value.loggedIn === true &&
        Number.isSafeInteger(value.userId) && value.userId > 0 &&
        typeof value.fileServerToken === 'string' && value.fileServerToken.length > 0) {
      sessions.add(value);
    }
  }
  if (!sessions.size) throw Error('ACCOUNT_MISSING');
  if (sessions.size !== 1) throw Error('ACCOUNT_AMBIGUOUS');
  return { session: [...sessions][0], fileUrl: fileUrls[0] };
}

/* Register the selected sticker for avatar use before updating personal info. */
async function applyRegisteredAvatar(gifId, adapters) {
  const fail = (code, errorCode = null) => {
    const error = new Error(code); error.flowCode = code; error.errorCode = errorCode; throw error;
  };
  const check = () => {
    if (!adapters.active()) fail('RESOURCE_OPERATION_CHANGED');
  };
  if (!/^[A-Za-z0-9]{64}$/.test(gifId) || !['b0701', 'b0705'].includes(gifId.slice(33, 38))) {
    fail('RESOURCE_INVALID');
  }
  const userId = adapters.accountId();
  if (!Number.isSafeInteger(userId) || userId <= 0) fail('ACCOUNT_MISSING');
  const accountCheck = () => { check(); if (adapters.accountId() !== userId) fail('RESOURCE_ACCOUNT_CHANGED'); };
  accountCheck();
  const profile = await adapters.profile(userId);
  accountCheck();
  if (!profile || typeof profile.name !== 'string' || typeof profile.avatar !== 'string') fail('RESOURCE_PROFILE_MISSING');
  adapters.report('RESOURCE_REGISTER_START');
  let registration;
  try { registration = await adapters.register(gifId); }
  catch (_) { fail('RESOURCE_REGISTER_ERROR'); }
  accountCheck();
  const code = registration?.errorCode;
  if (!registration || !Number.isInteger(registration.httpStatus) ||
      registration.httpStatus < 200 || registration.httpStatus >= 300 ||
      (code !== null && code !== undefined && Number(code) !== 0)) fail('RESOURCE_REGISTER_ERROR', code);
  const avatarId = registration.fileName;
  const expectedType = 'b03' + gifId.slice(33, 38).slice(3);
  if (typeof avatarId !== 'string' || !/^[A-Za-z0-9]{64}$/.test(avatarId) ||
      avatarId.slice(33, 38) !== expectedType) fail('RESOURCE_INVALID');
  adapters.report('RESOURCE_REGISTERED');
  let matches = false;
  try { matches = await adapters.sameContent(gifId, avatarId); }
  catch (_) { fail('RESOURCE_CONTENT_ERROR'); }
  accountCheck();
  if (!matches) fail('RESOURCE_CONTENT_ERROR');
  adapters.report('RESOURCE_CONTENT_VERIFIED');
  const latest = await adapters.profile(userId);
  accountCheck();
  if (latest?.name !== profile.name || latest?.avatar !== profile.avatar) fail('RESOURCE_PROFILE_CHANGED');
  adapters.report('API_PENDING');
  await adapters.update(userId, { name: profile.name, avatar: avatarId });
  accountCheck();
  return { avatarId };
}

// All functions in this module run inside the existing private gallery closure.
// Work with the native favorites control only. A hidden but mounted control
// still belongs to the picker. A generic composer attachment never qualifies.
function nativeFavoriteInput() {
  const matches = document.querySelectorAll('.messages-stickers-panel .add-sticker-button-container .ant-upload input[type="file"][multiple]');
  if(matches.length!==1)return null;
  const input=matches[0],types=input.accept.toLowerCase().split(',').map(s=>s.trim());
  if(!input.isConnected || input.disabled || input.matches(':disabled') || !input.multiple ||
     input.closest('.ant-upload-disabled,[aria-disabled="true"]') || input.files?.length ||
     !types.includes('image/gif') || !types.includes('image/png') ||
     !(types.includes('image/jpeg')||types.includes('image/jpg')))return null;
  return input;
}
function addNativeFavorite(bytes,ctx,expectedInput,onIssue) {
  const input=nativeFavoriteInput();
  if(!ctx.active() || !input || input!==expectedInput)throw Error('PICKER');
  const transfer=new DataTransfer();
  transfer.items.add(new File([bytes],'Winter-Avatar.gif',{type:'image/gif'}));
  if(!ctx.active() || nativeFavoriteInput()!==input)throw Error('PICKER');
  input.files=transfer.files;
  if(input.files?.length!==1 || input.files[0]?.size!==bytes.length ||
     input.files[0].type!=='image/gif' || !input.isConnected || !ctx.active()){
    input.value='';throw Error('PICKER');
  }
  // React's upload widget owns and clears the file selection from here.
  onIssue();
  input.dispatchEvent(new Event('change',{bubbles:true}));
  return true;
}
// A collection is an inventory, not a list of upload candidates. Older
// stickers may have a different file type or only a native preview URL.
// Keep their stable IDs in the before/after comparison, but never treat a
// reconstructed or unsupported ID as a new GIF, a source, or a deletion.
function studioInventoryEntry(row){
  const bare=value=>typeof value==='string' && /^[a-zA-Z0-9]{32,128}$/.test(value);
  const raw=[row?.id,row?.url].filter(bare);
  const eligible=raw.filter(validMetadataId);
  let preview;
  if(typeof row?.url==='string' && row.url.startsWith('https://f.haiserve.com/')){
    try{
      const url=new URL(row.url);
      if(url.origin==='https://f.haiserve.com' && !url.username && !url.password && !url.hash){
        preview=/^\/download\/([a-zA-Z0-9]{32,128})(?:_[a-zA-Z0-9_-]+)?$/.exec(url.pathname)?.[1];
      }
    }catch(_){}
  }
  // A row may have a local record ID as well as its canonical file ID.
  // Two distinct canonical IDs in one row are ambiguous, never pick one.
  const canonical=preview && validMetadataId(preview)?[...eligible,preview]:eligible;
  const ids=canonical.length?canonical:preview?[...raw,preview]:raw;
  if(!ids.length)throw Error('LIST_ROW');
  if(ids.some(id=>id!==ids[0]))throw Error('LIST_CONFLICT');
  return {id:ids[0],readOnly:!eligible.length};
}
function studioList(services) {
  let {rows,verified}=currentQuickList(services);
  if(!verified || !rows?.length){
    // On the first visit there may be a + input but no sticker tile or
    // grid. Verify the mounted custom tab itself. A cold [] is not proof.
    const input=nativeFavoriteInput();
    if(input){
      try{
        const source=studioCleanupSource(input,input.closest('.messages-stickers-panel'));
        if(Array.isArray(source.list)){rows=source.list;verified=true;}
      }catch(_){}
    }
    if(!rows?.length){
      const stored=services.store.getState()?.messages?.customStickers;
      if(!Array.isArray(stored) || stored.length)throw Error('LIST');
    }
  }
  if(!verified || !Array.isArray(rows))throw Error('LIST');
  const readOnly=new Set();
  const ids=Array.from(rows,row=>{
    const item=studioInventoryEntry(row);
    if(item.readOnly)readOnly.add(item.id);
    return item.id;
  });
  if(new Set(ids).size!==ids.length)throw Error('LIST_DUPLICATE');
  return {ids,complete:true,readOnly};
}
function studioHas(services,id){
  const list=studioList(services);
  return !list.readOnly.has(id) && list.ids.includes(id);
}
function studioSupported(id) {
  return validMetadataId(id) && ['b0701','b0705'].includes(id.slice(33,38));
}
function requireStudioContext(ctx) {
  if(!ctx.active() || ctx.signal.aborted)throw Error('CONTEXT');
}
// The Favorites row and the downloadable file can become visible on
// different ticks. Only retry GETs for a freshly issued file, never writes.
async function studioReadPending(services,id,ctx,check,trace=()=>{},copy=false){
  for(const pause of [0,350,900,1800]){
    if(pause)await new Promise(ok=>setTimeout(ok,pause));
    requireStudioContext(ctx);
    check();
    if(pause)trace(copy?'COPY_RETRY':'ORIGINAL_RETRY');
    try{
      const bytes=await studioReadOriginal(services,id,ctx);
      requireStudioContext(ctx);
      check();
      return bytes;
    }catch(error){
      if(ctx.active() && !ctx.signal.aborted){
        if(error?.name==='TimeoutError')trace('READ_TIMEOUT');
        else if(error?.name==='TypeError')trace('READ_UNAVAILABLE');
        trace(copy?'COPY_FAILED':'ORIGINAL_FAILED',error?.httpStatus);
      }
      if(error?.message!=='MEDIA_PENDING')throw error;
      requireStudioContext(ctx);
    }
  }
  throw Error('MEDIA_PENDING');
}
async function waitStudioDelta(services,prior,ctx,original,cache,observe=()=>{},trace=()=>{}) {
  const before=new Set(prior),start=performance.now();
  let last=null,since=0,firstChange=0,incompleteSince;
  const warming=()=>{
    const now=performance.now();
    incompleteSince??=now;
    last=null;
    return now-incompleteSince<2100 && now-start<15000;
  };
  for(;;){
    requireStudioContext(ctx);
    let rows;
    try{rows=studioList(services);}
    catch(error){
      // A placeholder may not have an ID yet. Never treat it as a
      // favorite or use a thumbnail URL as an original.
      if(error?.message==='LIST_ROW' && warming()){
        await new Promise(ok=>setTimeout(ok,140));
        continue;
      }
      // After the *first* verified add, the + control is briefly busy and
      // the store can still be empty. Wait for that one upload only. This
      // is not an empty baseline or permission to repeat the file change.
      const stored=services.store.getState()?.messages?.customStickers;
      if(error?.message!=='LIST' || before.size || firstChange || !Array.isArray(stored) ||
         stored.length || performance.now()-start>15000)throw error;
      await new Promise(ok=>setTimeout(ok,140));
      continue;
    }
    const added=rows.ids.filter(id=>!before.has(id)).sort();
    const key=added.join(' ');
    observe(added,rows.ids.length===before.size+added.length);
    if(added.length>6 || rows.ids.length!==before.size+added.length)throw Error('CHANGED');
    if(added.some(id=>rows.readOnly.has(id))){
      if(!warming())throw Error('CHANGED');
      await new Promise(ok=>setTimeout(ok,140));
      continue;
    }
    if(key && !firstChange)firstChange=performance.now();
    if(key!==last){last=key;since=performance.now();}
    if(key && performance.now()-since>=420){
      // An unrelated addition may finish ahead of this GIF. Do not return
      // just because it appeared first. Never fetch a prior favorite here.
      let match=false;
      for(const id of added.filter(studioSupported)){
        requireStudioContext(ctx);
        if(!cache.has(id)){
          if(cache.size>=6)throw Error('CHANGED');
          trace('CHECK_ORIGINAL');
          const raw=await studioReadPending(services,id,ctx,()=>{
            if(!studioHas(services,id))throw Error('CHANGED');
          },trace);
          if(raw.length>=2000000)throw Error('UNEXPECTED_MEDIA');
          cache.set(id,raw);
        }
        if(sameStudioBytes(original,cache.get(id)))match=true;
      }
      requireStudioContext(ctx);
      const current=studioList(services);
      const stable=current.ids.length===rows.ids.length && !added.some(id=>current.readOnly.has(id)) &&
        current.ids.filter(id=>!before.has(id)).sort().join(' ')===key;
      if(stable && (match || performance.now()-firstChange>=5000))return current;
    }
    if(performance.now()-start>15000)throw Error('UNCONFIRMED');
    await new Promise(ok=>setTimeout(ok,140));
  }
}
function validatedStudioUrl(fileUrl,id,current=false){
  const formats=current ? ['b0301','b0302','b0305','b0701','b0702','b0705'] : ['b0301','b0305','b0701','b0705'];
  if(typeof id!=='string' || !/^[A-Za-z0-9]{64}$/.test(id) || !formats.includes(id.slice(33,38)))throw Error('MEDIA');
  const url=new URL(fileUrl(id));
  if(url.origin!=='https://f.haiserve.com' || url.username || url.password ||
     url.pathname!=='/download/'+id || url.hash)throw Error('MEDIA');
  return url;
}
async function studioReadOriginal(services,id,ctx,current=false){
  requireStudioContext(ctx);
  const url=validatedStudioUrl(services.fileUrl,id,current);
  const signal=AbortSignal.any([ctx.signal,AbortSignal.timeout(9000)]);
  const response=await fetch(url.href,{signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
  const limit=20*1024*1024;
  if(!response.ok || response.redirected || !response.body || Number(response.headers.get('Content-Length'))>limit){
    await response.body?.cancel().catch(()=>{});
    const fail=code=>Object.assign(Error(code),{httpStatus:response.status});
    if(!response.redirected){
      if([401,403].includes(response.status))throw fail('MEDIA_DENIED');
      if(response.status===429)throw fail('MEDIA_LIMITED');
      if([404,408,425,500,502,503,504].includes(response.status))throw fail('MEDIA_PENDING');
    }
    throw fail('MEDIA');
  }
  const reader=response.body.getReader(),parts=[];
  let size=0;
  try{
    for(;;){
      requireStudioContext(ctx);
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit)throw Error('MEDIA');
      parts.push(value);
    }
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  requireStudioContext(ctx);
  if(!size)throw Error('MEDIA');
  const out=new Uint8Array(size);
  let cursor=0;for(const part of parts){out.set(part,cursor);cursor+=part.byteLength;}
  return out;
}
// Resolve the same declared module and account as the installed profile flow.
// No account, token or media link leaves the page via UI events.
async function bindStudioClient(services,account,ctx){
  requireStudioContext(ctx);
  const candidates=getAvatarModuleCandidates();
  const chunkUrl=candidates.styles[0];
  if(!chunkUrl || candidates.styles.length!==1)throw Error('SERVICE');
  const module=await import(chunkUrl);
  requireStudioContext(ctx);
  const updater=findAvatarUpdater(module,candidates.declaredBuild);
  const api=await resolveAvatarResourceServices({chunkUrl,updater,module,urls:candidates.accounts,
    bundled:candidates.bundled,loadModule:url=>import(url)});
  requireStudioContext(ctx);
  const check=()=>{
    const plan=getAvatarModuleCandidates();
    return services.session===api.session && api.session.loggedIn===true && api.session.userId===account &&
      nativeWorkspaceAccountId(services)===account && api.fileUrl===services.fileUrl &&
      plan.styles[0]===chunkUrl && plan.accounts[0]===candidates.accounts[0] && plan.bundled===candidates.bundled;
  };
  if(!check())throw Error('ACCOUNT');
  return {updater,check};
}
async function fetchStudioProfile(client,account,ctx){
  requireStudioContext(ctx);
  if(!client.check())throw Error('ACCOUNT');
  const rows=await client.updater.forceFetchInfo(account);
  requireStudioContext(ctx);
  const matches=rows?.filter(row=>row.userid===account);
  const own=matches?.length===1 && matches[0].userInfo;
  if(!client.check() || typeof own?.name!=='string' || !own.name.trim() || typeof own.avatar!=='string')throw Error('PROFILE');
  return Object.freeze({name:own.name,avatar:own.avatar});
}
const studioSameProfile=(one,two)=>one?.name===two?.name && one?.avatar===two?.avatar;
const sameStudioBytes=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i]);
function studioMatchesName(card,actual){
  const normalize=s=>s.normalize('NFKC').replace(/\s*\((?:您|你|我|me|you)\)\s*$/i,'').replace(/\s+/g,' ').trim();
  return typeof card==='string' && typeof actual==='string' && !!normalize(card) && normalize(card)===normalize(actual);
}
async function applyStudioPersonal({services,client,profile,bytes,id,ctx,onStage,onVerified,resource={},checkFavorite,trace=()=>{}}){
  const account=ctx.account;
  let registration;
  const guard=()=>{
    requireStudioContext(ctx);
    if(!client.check() || !studioSupported(id) || !studioHas(services,id))throw Error('CONTEXT');
    checkFavorite?.();
  };
  const readProfile=async()=>{
    guard();
    const p=await fetchStudioProfile(client,account,ctx);
    if(!studioSameProfile(profile,p))throw Error('PROFILE_CHANGED');
    return p;
  };
  const result=await applyRegisteredAvatar(id,{
    active:()=>ctx.active() && client.check(),
    accountId:()=>nativeWorkspaceAccountId(services),
    profile:readProfile,
    report:code=>{
      if(code==='RESOURCE_REGISTERED')onStage('verifyCopy');
      if(code==='RESOURCE_CONTENT_VERIFIED')trace('COPY_MATCHED');
    },
    register:async gifId=>{
      guard();
      validatedStudioUrl(services.fileUrl,gifId);
      if(resource.id===gifId && resource.registration){trace('REGISTER_REUSED');return resource.registration;}
      trace('REGISTER_START');
      try{registration=await registerAvatarResource(services,gifId,ctx.signal);}
      catch(error){
        if(ctx.active()){
          if(error?.message==='INVALID_REPLY')trace('REGISTER_INVALID_REPLY',error.httpStatus);
          else trace(error?.name==='TimeoutError'?'REGISTER_TIMEOUT':'REGISTER_UNAVAILABLE');
        }
        throw error;
      }
      requireStudioContext(ctx);
      trace('REGISTER_REPLY',registration?.httpStatus,registration?.errorCode);
      return registration;
    },
    sameContent:async(originalId,avatarId)=>{
      guard();
      // applyRegisteredAvatar has already validated this registration.
      // Retain only this session's receipt so a late copy needs no new POST.
      if(registration){
        resource.id=id;
        resource.registration=Object.freeze({...registration});
      }
      try{
        const registered=await studioReadPending(services,avatarId,ctx,guard,trace,true);
        resource.failure=originalId===id && sameStudioBytes(bytes,registered)?'':'different';
        return !resource.failure;
      }catch(error){
        resource.failure=studioStopReason(error,'copy');
        throw error;
      }
    },
    update:async(userId,payload)=>{
      guard();
      if(userId!==account || payload.name!==profile.name)throw Error('ACCOUNT');
      onStage('submitting');
      let value;
      onStage('request');
      try{value=await Reflect.apply(client.updater.updateUserInfo,client.updater,[userId,payload]);}
      catch(error){
        if(ctx.active())trace('UPDATE_REPLY',null,error?.errorCode??error?.ErrorCode);
        throw error;
      }
      requireStudioContext(ctx);
      const code=value?.errorCode??value?.ErrorCode;
      trace('UPDATE_REPLY',null,code);
      if(value===false || value?.success===false || value?.error || (code!=null && Number(code)!==0))throw Error('UNCONFIRMED');
    }
  });
  // The native picker can drop a temporary row immediately after the write.
  // The independent avatar receipt is checked against the account, not the
  // continued presence of the old sticker. Cleanup rechecks the whole list.
  requireStudioContext(ctx);
  // A resolved write still needs a fresh same-account profile read.
  onStage('checking');
  for(let i=0;i<3;i++){
    if(i)await new Promise(ok=>setTimeout(ok,550*i));
    const p=await fetchStudioProfile(client,account,ctx);
    if(p.avatar===result.avatarId && p.name===profile.name){
      requireStudioContext(ctx);
      onVerified?.(result.avatarId);
      return true;
    }
    if(!studioSameProfile(p,profile))break;
  }
  throw Error('UNCONFIRMED');
}

// Do not infer the target from icon order. The native UI renders its heart
// as a CSS data-image. Only recognize the exact observed icon (light/dark
// variants or future builds may fall back to the visible assisted flow).
function isFavoritesTab(node){
  const label=(node.getAttribute('aria-label')||node.getAttribute('title')||'').trim();
  if(label)return /^(收藏|我的表情|收藏表情|favorites|favourites)$/i.test(label);
  const bg=getComputedStyle(node).backgroundImage;
  if(bg.length!==4013 || !bg.startsWith('url("data:image/png;base64,'))return false;
  let signature=2166136261;
  for(const ch of bg)signature=Math.imul(signature^ch.charCodeAt(0),16777619)>>>0;
  return signature===2181865610;
}
function findNativeSmile(){
  const seals=document.querySelectorAll('.messages-message-editor > .toolbar > .toolbar-left > #spga-quick-toggle');
  if(seals.length!==1 || !seals[0].getClientRects().length)return null;
  const outer=seals[0].previousElementSibling;
  if(!outer?.matches('span.icon-container') || outer.children.length!==1 || outer.querySelector('input,a,button'))return null;
  const inner=outer.firstElementChild;
  if(!inner.matches('div.common-icon') || !inner.getClientRects().length || inner.children.length!==1)return null;
  const svg=inner.firstElementChild;
  if(svg.localName!=='svg' || svg.getAttribute('viewBox')!=='0 0 32 32' || svg.children.length!==4 ||
     !svg.querySelector('circle[cx="16"][cy="16"][r="9"]') ||
     !svg.querySelector('rect[x="18"][y="13"][width="2"][height="2"]') ||
     !svg.querySelector('rect[x="12"][y="13"][width="2"][height="2"]'))return null;
  const mouth=svg.querySelector('path')?.getAttribute('d')||'';
  return mouth.length===77 && mouth.replace(/[^a-z]/gi,'')==='MCC' ? inner : null;
}
function nativeFavoritesPlan(){
  // Existing inputs that are ambiguous, busy or disabled are never replaced.
  if(document.querySelector('.messages-stickers-panel .add-sticker-button-container input'))return null;
  const panels=document.querySelectorAll('.messages-stickers-panel');
  const seal=document.getElementById('spga-quick-toggle');
  const view=seal?.closest('.message-list-container-for-drawer');
  if(!view || !seal.getClientRects().length)return null;
  if(!panels.length){
    const smile=findNativeSmile();
    return smile?{view,smile}:null;
  }
  if(panels.length!==1 || !view.contains(panels[0]))return null;
  const panel=panels[0],tabs=panel.querySelectorAll('.tabs .sticker-nav-content > .tab');
  const selected=[...tabs].filter(x=>x.classList.contains('selected'));
  const matches=[...tabs].filter(isFavoritesTab);
  if(selected.length!==1 || matches.length!==1 ||
     matches[0].matches('[aria-disabled="true"],[disabled]') ||
     matches[0].querySelector('a,button,input') || matches[0].parentElement!==selected[0].parentElement)return null;
  if(matches[0]===selected[0]){
    const grids=panel.querySelectorAll('.sealabs-stickers-panel .ReactVirtualized__Grid__innerScrollContainer');
    const grid=grids.length===1 && grids[0].parentElement;
    if(!grid || !grid.matches('.ReactVirtualized__Grid,[role="grid"]') || grid.scrollTop<=0)return null;
    return {view,panel,heart:matches[0],grid};
  }
  return {view,panel,heart:matches[0],previous:selected[0]};
}
// Only invoked from the trusted confirmation handler. Never touch another
// chat, the generic upload control, a sticker tile or the profile Edit input.
async function revealStudioFavorites(ctx,remember){
  let plan=nativeFavoritesPlan();
  if(!plan)return null;
  const view=plan.view;
  const live=()=>ctx.active() && !ctx.signal.aborted && view.isConnected && view.contains(document.getElementById('spga-quick-toggle'));
  const undo=[];
  remember(()=>{
    if(!live())return;
    for(const fn of undo.reverse()){try{if(live())fn();}catch(_){}}
  });
  const wait=async fn=>{
    for(let n=0;n<24 && live();n++){
      const value=fn();if(value)return value;
      await new Promise(ok=>setTimeout(ok,70));
    }
    return null;
  };
  if(plan.smile){
    const smile=plan.smile;
    if(!live() || smile!==findNativeSmile())return null;
    smile.click();
    const panel=await wait(()=>view.querySelector('.messages-stickers-panel'));
    if(!panel || !live())return null;
    undo.push(()=>{
      if(panel.isConnected && view.contains(panel) && findNativeSmile()===smile &&
        panel.parentElement?.matches('.messages-message-editor-helper-panel:not(.stickerPanelHidden)'))smile.click();
    });
    const active=nativeFavoriteInput();
    if(active && panel.contains(active))return active;
    plan=await wait(()=>{const p=nativeFavoritesPlan();return p?.panel===panel?p:null;});
  }
  if(!plan?.heart || !live() || plan.view!==view)return null;
  const {heart,previous,panel}=plan;
  if(!heart.isConnected || !panel.contains(heart) || !isFavoritesTab(heart))return null;
  if(plan.grid){
    const grid=plan.grid,oldTop=grid.scrollTop;
    if(!panel.contains(grid) || !heart.classList.contains('selected'))return null;
    grid.scrollTop=0;
    undo.push(()=>{
      if(grid.isConnected && view.contains(grid) && panel.contains(heart) && heart.classList.contains('selected') &&
          isFavoritesTab(heart) && Math.abs(grid.scrollTop)<1)grid.scrollTop=oldTop;
    });
    return wait(()=>{
      const input=nativeFavoriteInput();
      return input && grid.contains(input) && heart.classList.contains('selected')?input:null;
    });
  }
  heart.click();
  undo.push(()=>{
    if(!panel.isConnected || !view.contains(panel) || !panel.contains(previous) || !panel.contains(heart) ||
       previous.parentElement!==heart.parentElement || !previous.matches('.tab:not(.selected)') ||
       !heart.matches('.tab.selected') || !isFavoritesTab(heart) || previous.querySelector('a,button,input'))return;
    previous.click();
  });
  return wait(()=>{
    const found=nativeFavoriteInput();
    return found && panel.contains(found) && heart.classList.contains('selected')?found:null;
  });
}

// The quick picker may serve a nonempty store while the mounted tab is a
// commit ahead. Never infer ownership from that single snapshot: a delayed
// sync of an existing favorite can look just like a successful upload.
// Old formats are only inventory markers. Count each one in every view,
// but an inferred ID (including one parsed from a URL) cannot be removed.
function studioCleanupPrior(snapshot){
  if(snapshot?.complete!==true || !Array.isArray(snapshot.ids))throw Error('LIST');
  const prior=new Set(snapshot.ids);
  if(prior.size!==snapshot.ids.length)throw Error('LIST');
  for(const id of prior){
    if(!validMetadataId(id) && !(snapshot.readOnly?.has(id) &&
       typeof id==='string' && /^[a-zA-Z0-9]{32,128}$/.test(id)))throw Error('LIST');
  }
  return prior;
}
function studioCleanupIds(rows,temporaryId){
  if(!Array.isArray(rows))throw Error('LIST');
  return Array.from(rows,row=>{
    const {id,readOnly}=studioInventoryEntry(row);
    if(temporaryId===id && readOnly)throw Error('READ_ONLY');
    return id;
  });
}
function studioCleanupSource(input,panel){
  const grid=panel.querySelector('.sealabs-stickers-panel');
  let source;
  for(const node of [input,grid?.querySelector('.sealabs-sticker,.sticker-wrapper'),grid,panel]){
    if(!node || node.closest('.messages-stickers-panel')!==panel)continue;
    try{source=readSource(node,false);if(source.actions?.actionRemoveCustomStickers)break;}catch(_){}
  }
  if(!source)throw Error('PICKER');
  return source;
}
function studioCleanupBaseline(services,snapshot,input,panel){
  try{
    if(!panel?.isConnected || !input || nativeFavoriteInput()!==input ||
       input.closest('.messages-stickers-panel')!==panel)return false;
    const before=studioCleanupPrior(snapshot);
    const matches=rows=>{
      const ids=studioCleanupIds(rows);
      return ids.length===before.size && new Set(ids).size===before.size && ids.every(id=>before.has(id));
    };
    return matches(services.store.getState().messages.customStickers) &&
      matches(studioCleanupSource(input,panel).list);
  }catch(_){return false;}
}
// Only an exact-match upload receipt may supply this session-local snapshot.
// Consume it at most once, including when a native operation times out.
const studioCleanupReceipts=new WeakSet();
async function cleanupStudioSticker({services,id,avatarId,bytes,snapshot,issued,verifiedBefore,input,panel,ctx,verifyTarget,trace=()=>{}}={}){
  let sent=false,returned=false,stop,timer,unsubscribe;
  const unknown=()=>returned?'returned':sent?'unconfirmed':'skipped';
  try{
    if(issued!==true || verifiedBefore!==true || !studioSupported(id) || typeof avatarId!=='string' ||
       !/^[A-Za-z0-9]{64}$/.test(avatarId) || avatarId===id ||
       avatarId.slice(33,38)!=='b03'+id.slice(36,38) ||
       !(bytes instanceof Uint8Array) || !bytes.length || bytes.length>=2000000 ||
       !input || !panel || typeof verifyTarget!=='function' ||
       snapshot?.complete!==true || !Array.isArray(snapshot.ids) || studioCleanupReceipts.has(snapshot))return 'skipped';
    const prior=studioCleanupPrior(snapshot);
    if(prior.has(id) || snapshot.readOnly?.has(id))return 'skipped';
    studioCleanupReceipts.add(snapshot);
    const expected=Uint8Array.from(bytes),account=ctx.account;
    if(!Number.isSafeInteger(account) || account<=0 || ctx.signal.aborted)return 'skipped';

    stop=new AbortController();
    const signal=AbortSignal.any([ctx.signal,stop.signal]);
    const limit=12000,deadline=performance.now()+limit;
    const active=()=>!signal.aborted && performance.now()<deadline && ctx.active()===true &&
      nativeWorkspaceAccountId(services)===account && assertWorkspaceAccount()===account;
    const scope=Object.freeze({...ctx,account,active,signal});
    const check=()=>requireStudioContext(scope);
    // A second upload, a missing old item, or a duplicate ID invalidates
    // ownership. A reordered list is fine. Never search for a substitute.
    const presence=ids=>{
      const seen=new Set(ids),present=seen.has(id);
      if(seen.size!==ids.length || seen.size!==prior.size+Number(present) ||
         [...prior].some(key=>!seen.has(key)))throw Error('CHANGED');
      return present;
    };
    const fromRows=rows=>presence(studioCleanupIds(rows,id));
    const stored=()=>fromRows(services.store.getState().messages.customStickers);
    function observe(){
      check();
      const current=nativeFavoriteInput(),origin=input.closest('.messages-stickers-panel');
      // React can replace the input after upload, but the owning panel must
      // remain mounted. Never fall back to another picker or a global action.
      if(!current || !panel.isConnected || current.closest('.messages-stickers-panel')!==panel ||
         (origin && origin!==panel) || (input!==current && input.isConnected))throw Error('PICKER');
      const source=studioCleanupSource(current,panel);
      const present=fromRows(source.list);
      // Empty stores are meaningful only when the same mounted native tab
      // independently reports the complete empty list.
      if(present!==stored())return null;
      if(present || prior.size){
        const list=studioList(services);
        if(list.readOnly?.has(id))throw Error('READ_ONLY');
        if(list.complete!==true || presence(list.ids)!==present)return null;
      }
      check();
      return {present,actions:source.actions};
    }
    const exact=async key=>{
      check();
      const raw=await studioReadOriginal(services,key,scope);
      check();
      return raw instanceof Uint8Array && sameStudioBytes(expected,raw);
    };
    async function intact(checkSticker=false){
      const files=checkSticker?[id,avatarId]:[avatarId];
      if(!(await Promise.all(files.map(exact))).every(Boolean)){trace('CLEANUP_CONTENT_CHANGED');return false;}
      check();
      const ok=await verifyTarget(scope);
      check();
      if(ok!==true)trace('CLEANUP_TARGET_CHANGED');
      return ok===true;
    }
    async function run(){
      const first=observe();
      if(!first){trace('CLEANUP_LIST_CHANGED');return 'skipped';}
      if(first.present && typeof first.actions?.actionRemoveCustomStickers!=='function'){
        trace('CLEANUP_NO_ACTION');return 'skipped';
      }
      // The store can optimistically drop the sticker and restore it before
      // the next paint. Latch that rollback, even between two observations.
      let gone=!first.present;
      unsubscribe=services.store.subscribe(()=>{
        try{
          if(!active())return stop.abort();
          const present=stored();
          if(!sent && first.present){
            if(!present)stop.abort();
          }else if(!present)gone=true;
          else if(gone){returned=true;stop.abort();}
        }catch(_){stop.abort();}
      });
      if(first.present){
        if(!await intact(true))return 'skipped';
        const current=observe();
        if(!current?.present || typeof current.actions?.actionRemoveCustomStickers!=='function')return 'skipped';
        check();
        sent=true;
        trace('CLEANUP_SENT');
        let result;
        try{result=await current.actions.actionRemoveCustomStickers([id]);}
        catch(error){
          if(active())trace('CLEANUP_REPLY',null,error?.errorCode??error?.ErrorCode);
          throw error;
        }
        check();
        const code=result?.errorCode??result?.ErrorCode;
        trace('CLEANUP_REPLY',null,code);
        if(result===false || result?.success===false || result?.error || (code!=null && Number(code)!==0))return 'unconfirmed';
      }
      // Allow 4.8 s for both views to catch up, then require another 2.1 s
      // of continuous absence. Only read after the one native dispatch.
      const maxWait=32,steadyTicks=14;
      let absent=0;
      for(let i=0;i<maxWait+steadyTicks;i++){
        await new Promise(ok=>setTimeout(ok,150));
        check();
        const state=observe();
        if(state?.present!==false){
          if(gone && state?.present)return 'returned';
          if(absent || i+1>=maxWait)return 'unconfirmed';
          continue;
        }
        gone=true;
        if(++absent<=steadyTicks)continue;
        if(!await intact())return unknown();
        const last=observe();
        if(last?.present)return 'returned';
        if(last?.present!==false)return unknown();
        return sent?'removed':'absent';
      }
      return 'unconfirmed';
    }
    const cancelled=new Promise(resolve=>{
      signal.addEventListener('abort',()=>resolve(unknown()),{once:true});
      timer=setTimeout(()=>stop.abort(),limit);
    });
    return await Promise.race([run(),cancelled]);
  }catch(_){return unknown();}
  finally{
    clearTimeout(timer);
    stop?.abort();
    try{unsubscribe?.();}catch(_){}
  }
}

// A late sync can restore a sticker after the workshop closes. Keep only the
// last verified account and file ID in memory, never a retry or a file copy.
let stopStudioWatch=null;
function watchStudioRemoval(services,account,id,trace=()=>{}){
  stopStudioWatch?.();
  const duration=30000,until=performance.now()+duration;
  let unsubscribe,timer;
  function stop(){
    if(stopStudioWatch!==stop)return;
    stopStudioWatch=null;
    clearTimeout(timer);
    window.removeEventListener('pagehide',stop);
    try{unsubscribe?.();}catch(_){}
  }
  function inspect(){
    if(stopStudioWatch!==stop)return;
    try{
      if(performance.now()>=until || !host.isConnected || favoritesSyncServices!==services ||
         workspaceAccountState!=='ready' || nativeWorkspaceAccountId(services)!==account ||
         assertWorkspaceAccount()!==account)return stop();
      const rows=services.store.getState()?.messages?.customStickers;
      if(!Array.isArray(rows))return stop();
      if(!rows.some(row=>(row?.id===id || typeof row?.url==='string' && row.url.includes(id)) &&
          studioInventoryEntry(row).id===id))return;
      stop();
      trace('RETURNED');
      if(!studioView?.ui?.reportReturn())notifyAction(ui(
        '刚才的头像表情又出现在收藏中。助手不会再次移除，请核对收藏。',
        'The avatar sticker reappeared in Favorites. Check your list. The helper won’t remove it again.'),'info');
    }catch(_){stop();}
  }
  stopStudioWatch=stop;
  try{
    window.addEventListener('pagehide',stop,{once:true});
    timer=setTimeout(stop,duration);
    unsubscribe=services.store.subscribe(inspect);
    if(stopStudioWatch!==stop)unsubscribe?.();
  }catch(_){stop();}
}

    function groupAvatarMatches(editor, gifId) {
      if (editor.icons.length === 1 && editor.icons[0] === gifId) return true;
      // Only inspect the avatar containing this group's edit overlay, never chat GIFs.
      const avatar = editor.avatarElement;
      if (!avatar) return false;
      const urls = [];
      for (const node of [avatar, ...avatar.querySelectorAll("*")]) {
        if (node.tagName === "IMG") urls.push(node.currentSrc || node.src);
        const background = getComputedStyle(node).backgroundImage;
        for (const match of background.matchAll(/url\(["']?([^"')]+)["']?\)/g)) urls.push(match[1]);
      }
      return urls.some(value => {
        try { return new URL(value, location.href).pathname.split("/").some(part => part === gifId || (part.startsWith(gifId + "_") && /^\d+$/.test(part.slice(gifId.length + 1)))); }
        catch (_) { return false; }
      });
    }

// Use exactly the same native controls for the launcher and for revalidation.
// The edit overlay itself is normally hidden until the avatar is hovered.
function studioGroupControls(){
  const area='.contact-chat-setting-drawer.ant-drawer-open:not(.hide)';
  const selector=area+' .chat-setting-group-wrapper .chat-setting-group-normal > .chat-setting-name-wrapper';
  const rows=[...document.querySelectorAll(selector)].filter(row=>{
    if(!row.isConnected || !row.getClientRects().length ||
       row.closest('[hidden],[inert],[aria-hidden="true"]') ||
       (row.checkVisibility && !row.checkVisibility({visibilityProperty:true})))return false;
    const box=row.getBoundingClientRect();
    return box.width>0 && box.height>0 && box.right>0 && box.bottom>0 &&
      box.top<innerHeight && box.left<innerWidth;
  });
  if(rows.length!==1)return null;
  const row=rows[0],drawer=row.closest(area);
  const only=(scope,query)=>{
    const nodes=scope?.querySelectorAll(query);
    return nodes?.length===1?nodes[0]:null;
  };
  const upload=only(row,':scope > .avatar-upload');
  const overlay=only(upload,'.avatar-overlay'),input=only(upload,'input[type=file]');
  const nameNode=only(row,'.chat-setting-name .username');
  const avatarElement=only(row,':scope > .common-avatar');
  const blocked='.ant-upload-disabled,[aria-disabled=true],[aria-hidden=true],[inert]';
  if(!overlay || overlay!==only(row,'.avatar-overlay') || !input || input.multiple ||
     input.matches(':disabled,[webkitdirectory],[directory]') || overlay.closest(blocked) ||
     input.closest(blocked) || upload.closest('[hidden]') || !avatarElement || !nameNode?.textContent?.trim())return null;
  return {row,drawer,upload,overlay,input,avatarElement,nameNode};
}

// React may reuse an unchanged subtree after a parent commits. Both upward
// links can then lead to the previous root. Resolve the committed child at each
// shared level, staying on the ancestry of this one visible editor.
function studioGroupProps(overlay,name){
  const key=Object.keys(overlay).find(k=>k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
  const leaf=key && overlay[key];
  if(!leaf)return null;
  const pathOf=first=>{
    const path=[];
    for(let n=first;n && path.length<160;n=n.return)path.push(n);
    return path;
  };
  const paths=[pathOf(leaf)];
  if(leaf.alternate)paths.push(pathOf(leaf.alternate));
  const normalize=s=>s.normalize('NFKC').replace(/\s+/g,' ').trim();
  const read=path=>{
    for(const node of path){
      const p=node.memoizedProps,info=p?.info;
      if(info?.type!=='group')continue;
      if(typeof p.actions?.actionChangeGroupInfo!=='function')continue;
      const icons=info.icons??[];
      if(!Number.isSafeInteger(info.id) || info.id<=0 || typeof info.name!=='string' ||
         !normalize(info.name) || normalize(info.name)!==normalize(name) ||
         !Array.isArray(icons) || icons.some(icon=>typeof icon!=='string'))return null;
      return {id:info.id,name:info.name,icons:[...icons],actions:p.actions,
        profile:Object.freeze({name:info.name,avatar:JSON.stringify(icons)})};
    }
    return null;
  };
  const rootOf=path=>path[path.length-1];
  const committed=paths.filter(path=>rootOf(path).stateNode?.current===rootOf(path));
  // A single unambiguous current chain is the common case.
  if(committed.length===1)return read(committed[0]);
  if(paths.length===1 && !rootOf(paths[0]).stateNode?.current)return read(paths[0]);
  for(const path of paths){
    const root=rootOf(path),current=root.stateNode?.current;
    if(!current || (current!==root && current!==root.alternate && current.alternate!==root))continue;
    let parent=current;
    const live=[parent];
    for(let i=path.length-2;i>=0;i--){
      const wanted=path[i];
      let child=parent.child,scanned=0;
      while(child && child!==wanted && child!==wanted.alternate && ++scanned<256)child=child.sibling;
      if(!child || (child!==wanted && child!==wanted.alternate))break;
      live.push(child);parent=child;
    }
    if(live.length===path.length)return read(live.reverse());
  }
  // Some renderers expose neither a usable root nor child lists. We still
  // have a live, editable control. Accept it only if both branches identify
  // the very same group and original icon. Never choose between two targets.
  if(paths.length!==2 || paths.some(path=>rootOf(path).stateNode?.current?.child))return null;
  const [a,b]=paths.map(read);
  if(!a || !b || a.id!==b.id || !studioSameProfile(a.profile,b.profile))return null;
  return a;
}
function studioGroupEditor(){
  const controls=studioGroupControls();
  if(!controls)return null;
  const group=studioGroupProps(controls.overlay,controls.nameNode.textContent);
  return group && {...controls,...group};
}
// The settings panel can render one full-size GIF while info.icons also
// contains a second image. Never choose by array position or fetch a DOM URL.
function studioGroupOriginal({icons,avatarElement}){
  if(!icons.length)throw Error('NO_ORIGINAL');
  const images=avatarElement.querySelectorAll('img');
  if(images.length>1)throw Error('GROUP_MOSAIC');
  if(!images.length && icons.length===1)return icons[0];
  const image=images[0];
  if(!image || image.parentElement!==avatarElement || avatarElement.childElementCount!==1 ||
     !image.complete || !image.naturalWidth || !image.naturalHeight ||
     (image.checkVisibility && !image.checkVisibility({visibilityProperty:true,opacityProperty:true})))throw Error('NO_ORIGINAL');
  const box=avatarElement.getBoundingClientRect(),rect=image.getBoundingClientRect();
  if(box.width<=0 || box.height<=0 ||
     ['top','left','right','bottom'].some(side=>Math.abs(rect[side]-box[side])>1))throw Error('NO_ORIGINAL');
  const resource=src=>{
    let url;
    try{url=new URL(src);}catch(_){return '';}
    if(url.origin!=='https://f.haiserve.com' || url.username || url.password || url.hash)return '';
    return /^\/download\/([A-Za-z0-9]{64})(?:_[1-9]\d{0,4})?$/.exec(url.pathname)?.[1] || '';
  };
  const id=resource(image.currentSrc||image.src);
  if(!id || !icons.includes(id) || (image.src && resource(image.src)!==id))throw Error('NO_ORIGINAL');
  return id;
}
function bindStudioGroup(){
  let live=studioGroupEditor();
  if(!live)return null;
  const {id,name,profile,drawer}=live;
  let invalid=false,submitted='',originalId='',closed=false,monitor;
  function read(){
    if(invalid || closed)return null;
    let next;
    try{
      next=studioGroupEditor();
      // Changing the displayed image need not change the array of IDs.
      if(next && originalId && !submitted && studioGroupOriginal(next)!==originalId)next=null;
    }catch(_){next=null;}
    // Replacing React nodes inside the same drawer is normal. A different
    // group with the same name, a different drawer, or a revoked edit is not.
    // After dispatch only observe the result, never issue another write.
    if(!next || next.id!==id || next.name!==name || next.drawer!==drawer ||
       (!submitted && !studioSameProfile(next.profile,profile))){
      invalid=true;return null;
    }
    live=next;return live;
  }
  function original(){
    const editor=read();
    if(!editor)throw Error('GROUP');
    originalId=studioGroupOriginal(editor);
    return originalId;
  }
  function listen(stop){
    monitor?.disconnect();
    monitor=new MutationObserver(changes=>{
      if(closed)return;
      for(const c of changes){
        if(c.type!=='attributes')continue;
        const node=c.target,attr=c.attributeName;
        const inUpload=node===live.input || node===live.upload || node===live.overlay ||
          (live.upload.contains(node) && (node.contains(live.input)||node.contains(live.overlay)));
        if(node===drawer && attr==='class'){
          const classes=(c.oldValue||'').split(/\s+/);
          if(!classes.includes('ant-drawer-open') || classes.includes('hide'))invalid=true;
        }
        if(node!==drawer && node!==live.row && !inUpload)continue;
        if((attr==='disabled' && node===live.input && c.oldValue!==null) ||
           ((attr==='aria-hidden'||attr==='aria-disabled') && c.oldValue==='true') ||
           ((attr==='inert'||attr==='hidden') && node!==live.input && c.oldValue!==null) ||
           (attr==='class' && inUpload && (c.oldValue||'').split(/\s+/).includes('ant-upload-disabled')))invalid=true;
      }
      if(!read())stop();
    });
    monitor.observe(drawer,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,
      attributeFilter:['class','disabled','aria-disabled','hidden','inert','aria-hidden','multiple','type','src','srcset']});
    if(drawer.parentElement)monitor.observe(drawer.parentElement,{childList:true});
  }
  function matchesStill(editor,key){
    // During a repaint, metadata and thumbnails need not settle at once.
    try{return studioGroupOriginal(editor)===key;}catch(_){return false;}
  }
  function applyStill(key,ctx,stage,still){
    if(!studioStillId(key))throw Error('IMAGE');
    return commit(key,ctx,stage,()=>still.current(),matchesStill,true);
  }
  function apply(sticker,ctx,services,stage){
    if(!studioSupported(sticker))throw Error('GROUP');
    return commit(sticker,ctx,stage,()=>studioHas(services,sticker),groupAvatarMatches,false);
  }
  async function commit(key,ctx,stage,allowed,matches,allowSame){
    requireStudioContext(ctx);
    if(submitted || !allowed())throw Error('GROUP');
    const editor=read();
    if(!editor || !studioSameProfile(editor.profile,profile))throw Error('GROUP');
    if(matches(editor,key)){
      if(allowSame)return true;
      throw Error('GROUP');
    }
    stage('submitting');
    requireStudioContext(ctx);
    const current=read();
    if(!current || !studioSameProfile(current.profile,profile) || !allowed())throw Error('GROUP');
    // The action may throw after sending. Latch before calling it.
    submitted=key;
    stage('request');
    let outcome;
    try{outcome=await current.actions.actionChangeGroupInfo({gid:id,info:{i:[key]}});}
    catch(error){
      if(ctx.active())stage('reply',error?.errorCode??error?.ErrorCode);
      throw error;
    }
    requireStudioContext(ctx);
    const code=outcome?.errorCode??outcome?.ErrorCode;
    stage('reply',code);
    if(outcome===false || outcome?.success===false || outcome?.error || (code!=null && Number(code)!==0))throw Error('UNCONFIRMED');
    stage('checking');
    for(let i=0;i<72;i++){
      requireStudioContext(ctx);
      const observed=read();
      if(!observed)throw Error('GROUP');
      if(matches(observed,key))return true;
      await new Promise(ok=>setTimeout(ok,240));
    }
    throw Error('UNCONFIRMED');
  }
  return Object.freeze({id,name,profile,drawer,listen,apply,original,applyStill,
    get row(){return live.row;},get overlay(){return live.overlay;},
    current:()=>!!read(),close:()=>{closed=true;monitor?.disconnect();}});
}

// One preview, at most one native add and at most one avatar write. All
// identifiers and decoded bytes stay in the current workshop session.
let studioNeedsReview='';
// Only short, known failure categories cross the session/dialog boundary.
// Never display a native exception, file identifier, or request URL.
function studioStopReason(error,fallback){
  switch(error?.message){
    case 'LIST_ROW':case 'LIST':case 'UNCONFIRMED':return 'sync';
    case 'LIST_DUPLICATE':case 'LIST_CONFLICT':case 'AMBIGUOUS':return 'ambiguous';
    case 'CHANGED':return 'list-changed';
    case 'MEDIA_PENDING':case 'MEDIA':return fallback==='copy'?'copy':'original';
    case 'MEDIA_DENIED':return 'denied';
    case 'MEDIA_LIMITED':return 'limited';
    case 'PROFILE_CHANGED':case 'NOT_FAVORITE':case 'CONTEXT':case 'ACCOUNT':return 'target';
    case 'DIFFERENT':return 'different';
    case 'UNEXPECTED_MEDIA':return 'unsupported';
    default:return fallback;
  }
}
function makeStudioSession({favoriteId,cardName,group,stickerId,isCurrent,onInvalid,onRemoved,trace=()=>{}}){
  const controller=new AbortController();
  // Freeze the real avatar input synchronously, before any file chooser opens.
  const still=favoriteId?null:bindStudioStill({group,cardName});
  let services,account,client,profile,unsubscribe,receipt,consumed=false,invalid=false,disposed=false;
  let deadline,timer,undoPicker,manual=false;
  function restorePicker(){
    const undo=undoPicker;undoPicker=null;
    try{undo?.();}catch(_){}
  }
  const accountValid=()=>{
    try{
      return !disposed && !invalid && isCurrent() && host.isConnected && !controller.signal.aborted &&
        !!account && assertWorkspaceAccount()===account && nativeWorkspaceAccountId(services)===account &&
        (!client || client.check()) && (!group || group.current()) && (!deadline || performance.now()<deadline);
    }catch(_){return false;}
  };
  function close(){
    if(disposed)return;
    restorePicker();
    disposed=true;clearTimeout(timer);unsubscribe?.();controller.abort();receipt?.cancel();still?.close();group?.close();
  }
  function invalidate(){
    if(invalid || disposed)return;
    invalid=true;close();onInvalid();
  }
  const ctx=()=>Object.freeze({account,profile,active:accountValid,signal:controller.signal,trace});
  async function bounded(work,ms){
    let timeout;
    try{
      return await Promise.race([work(),new Promise((_,fail)=>{
        timeout=setTimeout(()=>{close();fail(Error('TIMEOUT'));},ms);
      })]);
    }finally{clearTimeout(timeout);}
  }
  const prepare=()=>bounded(readTarget,16000);
  async function readTarget(){
    if(group && !group.current())throw Error('GROUP');
    group?.listen(invalidate);
    await ensureWorkspaceReady();
    if(disposed || !isCurrent() || workspaceAccountState!=='ready' || !favoritesSyncServices)throw Error('SERVICE');
    if(group && !group.current())throw Error('GROUP');
    services=favoritesSyncServices;account=assertWorkspaceAccount();
    if(!accountValid())throw Error('ACCOUNT');
    unsubscribe=services.store.subscribe(()=>{if(!accountValid())invalidate();});
    if(group)profile=group.profile;
    else{
      client=await bindStudioClient(services,account,ctx());
      profile=await fetchStudioProfile(client,account,ctx());
      if(cardName && !studioMatchesName(cardName,profile.name))throw Error('ACCOUNT');
    }
    if(favoriteId && (!studioSupported(favoriteId) || !studioHas(services,favoriteId)))throw Error('NOT_FAVORITE');
    const bytes=favoriteId ? await studioReadOriginal(services,favoriteId,ctx()) : null;
    if(!accountValid())throw Error('ACCOUNT');
    return {name:profile.name,bytes};
  }
  // Only a deliberate choice reads the verified profile's original. A group
  // mosaic has no single original. Never guess a member's image or a URL.
  async function readArtwork(kind,signal){
    const context={...ctx(),signal:AbortSignal.any([controller.signal,signal])};
    requireStudioContext(context);
    let id;
    if(kind==='current'){
      if(!group){
        const current=await fetchStudioProfile(client,account,context);
        if(!studioSameProfile(profile,current)){invalidate();throw Error('PROFILE_CHANGED');}
        id=current.avatar;
      }else id=group.original();
    }else if(kind==='sticker' && studioSupported(stickerId))id=stickerId;
    else throw Error('NO_ORIGINAL');
    requireStudioContext(context);
    return studioReadOriginal(services,id,context,kind==='current');
  }
  function availability(type='image/gif',edited=false){
    const direct=favoriteId && !edited;
    if(!profile || !accountValid())return 'account';
    if(consumed)return 'done';
    if(studioNeedsReview && !((direct || type==='image/png') && studioNeedsReview==='add'))return 'review';
    if(type==='image/png'){
      if(favoriteId)return 'no-editor';
      if(studioStillBusy(services))return 'busy';
      if(group && !still?.current())return 'no-editor';
      if(services.uploadStudioPng)return 'ready';
      return still?.current()?'native':'no-editor';
    }
    if(type!=='image/gif')return 'no-editor';
    if(!direct && !nativeFavoriteInput())return !manual && nativeFavoritesPlan()?'automatic':'picker';
    try{
      const list=studioList(services);
      if(favoriteId && (list.readOnly?.has(favoriteId) || !list.ids.includes(favoriteId)))return 'missing';
    }catch(error){
      if(error?.message==='LIST_CONFLICT')return 'list-conflict';
      if(error?.message==='LIST_DUPLICATE')return 'list-duplicate';
      return error?.message==='LIST_ROW'?'list-row':'list';
    }
    return 'ready';
  }
  async function submit(source,onStage,type='image/gif',edited=false){
    const route=availability(type,edited);
    if(!['ready','automatic','native'].includes(route))return {status:'stop',reason:'context-changed'};
    const direct=favoriteId && !edited;
    let input=type==='image/png'||direct?null:nativeFavoriteInput();
    consumed=true;
    const bytes=source.slice();
    let issued=false,updating=false;
    const stages={opening:'OPEN_PICKER',snapshot:'SNAPSHOT',wait:'WAIT_SYNC',verify:'CHECK_BYTES',
      recheck:'CHECK_PROFILE',upload:'PNG_UPLOAD',verifyPng:'PNG_VERIFY',apply:'PREPARE_AVATAR',
      verifyCopy:'CHECK_COPY',checking:'VERIFY_AVATAR',cleanup:'CLEANUP_CHECK'};
    const stage=(value,errorCode)=>{
      // A progress label can be painted before the final guard. Count only
      // calls that actually reached the one-shot native action.
      if(value==='request'){updating=true;studioNeedsReview='update';trace('SUBMIT');return;}
      if(value==='reply'){trace('UPDATE_REPLY',null,errorCode);return;}
      if(stages[value])trace(stages[value]);
      onStage(value);
    };
    const sameProfile=async context=>{
      requireStudioContext(context);
      const current=group?group.profile:await fetchStudioProfile(client,account,context);
      if(!studioSameProfile(profile,current))throw Error('PROFILE_CHANGED');
      if(favoriteId && !studioHas(services,favoriteId))throw Error('NOT_FAVORITE');
      return current;
    };
    let snapshot,reviewId,avatarId,panel,verifiedBefore=false;
    let candidate,uncertain=false,failure='',recovering=false,expires;
    const resource={};
    // Remember a candidate even if its first download fails. Once the
    // inventory is ambiguous, a later sync cannot authorize removal.
    const observe=(added,intact)=>{
      if(!intact)verifiedBefore=false;
      if(added.length>1 || (candidate && added[0]!==candidate)){
        uncertain=true;verifiedBefore=false;
      }
      if(added.length===1 && !candidate){candidate=added[0];trace('FAVORITE_SEEN');}
    };
    const applyAvatar=async(id,context,checkFavorite)=>{
      if(group)return group.apply(id,context,services,stage);
      try{
        return await applyStudioPersonal({services,client,profile,bytes,id,ctx:context,resource,checkFavorite,trace,
          onStage:stage,onVerified:value=>{avatarId=value;}});
      }catch(error){
        if(!updating){
          if(error?.flowCode==='RESOURCE_REGISTER_ERROR')failure='registration';
          else if(error?.flowCode==='RESOURCE_INVALID')failure='unsupported';
          else if(error?.flowCode==='RESOURCE_CONTENT_ERROR')failure=resource.failure || 'copy';
          else failure=studioStopReason(error,'target');
        }
        throw error;
      }
    };
    async function finish(id){
      studioNeedsReview='';
      // A group points at the sticker itself. Only the independent,
      // verified personal avatar can authorize a one-shot cleanup.
      if(group)return {status:'applied',cleanup:'linked'};
      // A delayed sync or a manual re-add can produce the same ID and
      // bytes. Recovery verifies the picture but cannot prove ownership.
      if(recovering)return {status:'applied',cleanup:'kept'};
      if(!verifiedBefore){
        trace('CLEANUP_BASELINE_UNVERIFIED');
        return {status:'applied',cleanup:'skipped'};
      }
      let cleanup='skipped';
      try{
        stage('cleanup');
        cleanup=await cleanupStudioSticker({services,id,avatarId,bytes,snapshot,issued,verifiedBefore,input,panel,ctx:ctx(),trace,
          verifyTarget:async scope=>{
            const p=await fetchStudioProfile(client,account,scope);
            return p.avatar===avatarId && p.name===profile.name;
          }});
      }catch(_){cleanup='unconfirmed';}
      if((cleanup==='removed' || cleanup==='absent') && accountValid()){
        try{onRemoved?.(services,account,id,trace);}catch(_){}
      }
      return {status:'applied',cleanup};
    }
    const stopped=reason=>({status:'stop',reason,addAttempted:issued,applyAttempted:updating});
    // Reconciliation is read-only. The second, separate action repeats
    // every check and can only apply this exact GIF. It cannot add a file.
    function offer(reason,confirmedList=null){
      if(!issued || updating || group || !snapshot || !accountValid() || uncertain ||
         !['sync','original','registration','copy','list-changed','denied','limited','matched'].includes(reason))return stopped(reason);
      expires??=performance.now()+180000;
      const remaining=expires-performance.now();
      if(remaining<=0)return stopped('expired');
      recovering=true;
      let used=false;
      return {status:confirmedList?'matched':'recover',reason,remaining,
        async next(){
          if(used || !accountValid() || performance.now()>=expires)return stopped('expired');
          used=true;
          failure='';
          try{
            return await bounded(()=>resume(confirmedList),confirmedList?45000:20000);
          }catch(error){
            const cause=failure || studioStopReason(error,'target');
            return cause==='list-changed'?stopped(cause):offer(cause);
          }
        }};
    }
    async function resume(confirmedList){
      const context=ctx(),prior=new Set(snapshot.ids);
      const inspect=()=>{
        requireStudioContext(context);
        const rows=studioList(services);
        const added=rows.ids.filter(id=>!prior.has(id));
        const missing=prior.size+added.length-rows.ids.length;
        if(!added.length && !candidate && !missing)throw Error('UNCONFIRMED');
        observe(added,missing===0);
        if(uncertain || added.length!==1 || missing>1)throw Error('AMBIGUOUS');
        if(rows.readOnly.has(candidate))throw Error('UNCONFIRMED');
        if(!studioSupported(candidate))throw Error('UNEXPECTED_MEDIA');
        return rows.ids.slice().sort().join(' ');
      };
      stage('verify');
      const key=inspect();
      const check=()=>{if(inspect()!==key)throw Error('CHANGED');};
      if(confirmedList && key!==confirmedList)throw Error('CHANGED');
      await sameProfile(context);
      check();
      const matches=async(id,kind)=>{
        try{
          const raw=await studioReadPending(services,id,context,check,trace,kind==='copy');
          if(!sameStudioBytes(bytes,raw))throw Error('DIFFERENT');
        }catch(error){failure=studioStopReason(error,kind);throw error;}
      };
      await matches(candidate,'original');
      // If the original attempt already registered a copy, make sure it
      // can be verified now before offering a new confirmation.
      if(!confirmedList && resource.id===candidate && resource.registration){
        stage('verifyCopy');
        await matches(resource.registration.fileName,'copy');
      }
      await sameProfile(context);
      check();
      if(!confirmedList)return offer('matched',key);
      stage('apply');
      const ok=await applyAvatar(candidate,context,check);
      if(ok!==true || !accountValid())return stopped('unconfirmed');
      return finish(candidate);
    }
    const media=new Map();
    try{
      if(type==='image/png'){
        if(favoriteId || !validStudioStill(bytes))return {status:'stop',reason:'invalid-image'};
        stage('recheck');
        await bounded(()=>sameProfile(ctx()),11000);
        if(!accountValid() || studioStillBusy(services))throw Error('CONTEXT');
        if(route==='native'){
          // Only if chosen before the click. Never fall back after a write.
          return still.handoff(bytes)?{status:'handoff'}:{status:'stop',reason:'no-editor'};
        }
        const priorReview=studioNeedsReview;
        const applied=await bounded(()=>applyStudioStill({
          services,client,group,profile,bytes,ctx:ctx(),stage,still,sameProfile
        }),42000);
        if(applied===true)studioNeedsReview=priorReview;
        return {status:applied===true?'applied':'stop',applyAttempted:updating};
      }
      if(direct){
        deadline=performance.now()+35000;
        const context=ctx();
        stage('verify');
        const result=await Promise.race([
          (async()=>{
            await sameProfile(context);
            requireStudioContext(context);
            if(!studioHas(services,favoriteId))throw Error('NOT_FAVORITE');
            const raw=await studioReadOriginal(services,favoriteId,context);
            if(!sameStudioBytes(bytes,raw))throw Error('CHANGED');
            requireStudioContext(context);
            stage('apply');
            return applyAvatar(favoriteId,context);
          })(),
          new Promise((_,fail)=>{timer=setTimeout(()=>{controller.abort();fail(Error('TIMEOUT'));},35000);})
        ]);
        if(result===true)studioNeedsReview='';
        return {status:result===true?'applied':'stop',applyAttempted:updating};
      }
      if(!input){
        stage('opening');
        await bounded(()=>sameProfile(ctx()),11000);
        if(!accountValid())throw Error('ACCOUNT');
        input=nativeFavoriteInput() || await revealStudioFavorites(ctx(),undo=>{undoPicker=undo;});
        if(!accountValid())throw Error('ACCOUNT');
        if(!input){
          manual=true;consumed=false;
          return {status:'assist'};
        }
      }
      // Auto-opening the picker can reveal its input before its data.
      // No upload has been issued. Keep this exact draft for a new click.
      try{studioList(services);}
      catch(_){manual=true;consumed=false;return {status:'assist'};}
      receipt=createAvatarReceipt({
        accountId:()=>nativeWorkspaceAccountId(services),active:accountValid,
        detect:detectAnimationFromBytes,profile:sameProfile,
        favorites:()=>{
          snapshot=studioList(services);
          if(!group){
            panel=input?.closest('.messages-stickers-panel');
            verifiedBefore=studioCleanupBaseline(services,snapshot,input,panel);
          }
          return snapshot;
        },
        addGif:(data,context)=>{
          const check=studioList(services);
          if(snapshot.ids.length!==check.ids.length || snapshot.ids.some((id,i)=>check.ids[i]!==id))throw Error('LIST');
          if(group)panel=input?.closest('.messages-stickers-panel');
          if(!panel?.isConnected || input.closest('.messages-stickers-panel')!==panel)throw Error('PICKER');
          // A recheck can only revoke cleanup. Later sync cannot turn an
          // uncertain pre-upload snapshot into permission to remove anything.
          verifiedBefore=verifiedBefore && studioCleanupBaseline(services,snapshot,input,panel);
          issued=addNativeFavorite(data,context,input,()=>{studioNeedsReview='add';issued=true;trace('ADD_SENT');});
          return issued;
        },
        afterFavorites:async(before,context)=>{
          let after;
          try{after=await waitStudioDelta(services,before,context,bytes,media,observe,trace);}
          catch(error){failure=studioStopReason(error,candidate?'original':'sync');throw error;}
          const old=new Set(before);
          const changed=after.ids.filter(id=>!old.has(id));
          if(changed.length===1 && studioSupported(changed[0]))reviewId=changed[0];
          else{
            if(changed.length===1)failure='unsupported';
            verifiedBefore=false;
          }
          return after;
        },
        readOriginal:(id,context)=>media.get(id)||studioReadOriginal(services,id,context),
        applyAvatar,onStage:stage
      },{timeoutMs:40000});
      const result=await receipt.start({confirmed:true,account,original:bytes});
      if(result.status==='applied')return await finish(result.id);
      // A different file is never silently substituted. Only a separate
      // trusted action may open the one new favorite for a fresh preview.
      const review=result.reason==='not-found' && reviewId && accountValid() &&
        media.has(reviewId) && detectAnimationFromBytes(media.get(reviewId)).animated ?
        Object.freeze({id:reviewId,account,target:group?{id:group.id,drawer:group.drawer,profile}:null}) : null;
      if(review)return {...stopped('different'),review};
      if(result.stage==='wait' && result.reason==='timeout')failure=candidate?'original':'sync';
      if(result.stage==='recheck')failure='target';
      return offer(uncertain?'ambiguous':failure || result.reason);
    }catch(_){
      return stopped(failure || 'unconfirmed');
    }finally{
      media.clear();if(!recovering)restorePicker();clearTimeout(timer);deadline=0;
    }
  }
  const acknowledge=()=>{if(accountValid() && !consumed)studioNeedsReview='';};
  return {prepare,readArtwork,availability,submit,close,acknowledge};
}
// Keep the editor separate from the gallery layout so it also works before
// the user has ever opened the quick picker.
function openAvatarStudio(cardName='',favoriteId='',review=null,groupMode=false,intent=null){
  if(!navigator.userActivation?.isActive || !host.isConnected || busy() || scanning ||
     root.querySelector('dialog[open]') || quickView || document.querySelector('#spga-avatar-workshop'))return;
  if(favoriteId && !studioSupported(favoriteId))return;
  const group=groupMode?bindStudioGroup():null;
  if(groupMode && (!group || (intent && (intent.groupId!==group.id || intent.groupName!==group.name)) || (review && (!review.target || review.target.id!==group.id ||
      review.target.drawer!==group.drawer || !studioSameProfile(review.target.profile,group.profile))))){
    notifyAction(ui('无法确认原群或编辑权限。请重新打开目标群设置。','Could not verify group or permissions. Reopen group settings.'),'error');
    return;
  }
  if(review?.target && !group)return;
  if(review){
    try{
      if(review.id!==favoriteId || assertWorkspaceAccount()!==review.account ||
         !studioHas(favoritesSyncServices,review.id))throw Error('CONTEXT');
    }catch(_){
      notifyAction(ui('账号或收藏已变化，请重新选择。','Account or favorites changed. Choose again.'),'error');return;
    }
  }else if(favoriteId && (selection().length!==1 || selection()[0]?.gifId!==favoriteId))return;
  if(intent && (!['file','current','sticker'].includes(intent.kind) ||
    (intent.kind==='sticker' && !studioSupported(intent.id))))return;
  if(!favoriteId && !cardName && !group && !intent)return;
  stopStudioWatch?.();
  const current={};
  studioView=current;
  const release=(interrupted=false,cancelled=false)=>{
    if(studioView!==current)return;
    studioView=null;
    count();
    if(host.dataset.open==='true')syncFavorites();
    if(intent && cancelled && !interrupted && host.isConnected)window.dispatchEvent(new Event('spga:collections-back'));
    if(interrupted && studioNeedsReview)notifyAction(ui('已停止后续操作。上次请求可能已经生效，请先核对头像和收藏。','Stopped further actions. Check your avatar and Favorites before trying again.'),'error');
  };
  try{
    const diagnostics=createStudioDiagnostics(detail=>queueMicrotask(()=>{
      // Never run page listeners between a write guard and its action.
      try{window.dispatchEvent(new CustomEvent('spga:workshop-step',{detail}));}catch(_){}
    }));
    diagnostics.record(group?'OPEN_GROUP':'OPEN_PERSONAL');
    const session=makeStudioSession({favoriteId,cardName,group,stickerId:intent?.id,onRemoved:watchStudioRemoval,trace:diagnostics.record,
      isCurrent:()=>studioView===current && current.ui?.active()===true,onInvalid:()=>current.ui?.invalidate()});
    current.ui=createStudioDialog({session,fromFavorite:!!favoriteId,group:!!group,locale:language.locale,onClose:release,
      diagnostics,diagnosticEnvironment,
      reviewing:!!review,onReview:item=>openAvatarStudio('',item.id,item,!!group),
      onFavorites:()=>{if(host.isConnected && !busy())revealWorkspace();}});
    count();
    current.ui.start(intent?.kind);
  }catch(_){current.ui?.close();release();}
}
host.__openStudio=(name,groupMode=false,intent=null)=>openAvatarStudio(name,'',null,groupMode,intent);
$('#avatarSelected').onclick=event=>{
  if(!event.isTrusted || busy() || scanning)return;
  const selected=selection();
  if(selected.length===1 && studioSupported(selected[0].gifId))openAvatarStudio('',selected[0].gifId);
};

  syncChrome();
  render();
  if (workshop) openAvatarStudio(studioProfile, '', null, entry === 'group-workshop', studioIntent);
  else if (entry === 'quick') void openQuickPicker();
  else void ensureWorkspaceReady();
  window.dispatchEvent(new CustomEvent('spga:layout-change'));
  return { sourceCount: source.length, uniqueCount: items.length, existingCount: items.filter(item => item.existing).length };
}

function installHelperLayout() {
/* CSS-only side-by-side layout; native React nodes, zoom and chat content are untouched. */
function planHelperSplit(viewportWidth, kind, preferredWidth, nativeAvailable = true) {
  if (!nativeAvailable || !['favorites', 'avatar'].includes(kind) || !Number.isFinite(viewportWidth)) return null;
  const nativeMin = 900, gap = 36, min = kind === 'favorites' ? 460 : 340;
  const max = Math.min(kind === 'favorites' ? 800 : 460, viewportWidth - nativeMin - gap);
  if (max < min) return null;
  const fallback = kind === 'favorites' ? Math.min(760, viewportWidth * 0.38) : 390;
  const width = Math.round(Math.max(min, Math.min(max, Number.isFinite(preferredWidth) ? preferredWidth : fallback)));
  return { width, nativeWidth: viewportWidth - width - gap, min, max };
}

  if (window.__spgaHelperLayout) { window.__spgaHelperLayout.refresh(); return window.__spgaHelperLayout; }
  const root = document.documentElement, style = document.createElement('style');
  style.id = 'spga-helper-split-layout';
  style.textContent = `html[data-spga-dock-kind] #root .home-main-window {
    position:fixed!important;left:12px!important;top:12px!important;right:auto!important;bottom:auto!important;
    width:calc(100vw - var(--spga-dock-width) - 36px)!important;height:calc(100dvh - 24px)!important;
    min-width:0!important;max-width:none!important;max-height:none!important;margin:0!important;transform:none!important;border-radius:7px!important;}
    html[data-spga-dock-kind="favorites"] #st-favorites-curator,
    html[data-spga-dock-kind="avatar"] #seatalk-personal-gif-avatar-panel {
      position:fixed!important;left:auto!important;right:12px!important;top:12px!important;bottom:auto!important;
      width:var(--spga-dock-width)!important;height:calc(100dvh - 24px)!important;max-height:calc(100dvh - 24px)!important;
      max-width:calc(100vw - 24px)!important;transform:none!important;margin:0!important;}
    html[data-spga-dock-kind="avatar"] #seatalk-personal-gif-avatar-panel:has(.spga-body) {height:auto!important;}`;
  document.head.append(style);
  let frame = 0, last = '';
  const nativeAvailable = () => {
    const nodes = document.querySelectorAll('#root .home-main-window');
    if (nodes.length !== 1) return false;
    const rect = nodes[0].getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && getComputedStyle(nodes[0]).display !== 'none';
  };
  function refresh() {
    const favorites = document.getElementById('st-favorites-curator'), avatar = document.getElementById('seatalk-personal-gif-avatar-panel');
    const kind = favorites?.dataset.open === 'true' ? 'favorites' : favorites?.dataset.managed !== 'true' && avatar?.classList.contains('spga-open') ? 'avatar' : null;
    const host = kind === 'favorites' ? favorites : avatar;
    const available = nativeAvailable();
    const preferred = host?.dataset.dockWidth ? Number(host.dataset.dockWidth) : undefined;
    const plan = planHelperSplit(innerWidth, kind, preferred, available);
    const preferSplit = (favorites || avatar)?.dataset.layout !== 'floating';
    const docked = Boolean(plan && preferSplit);
    const stateKey = `${kind}|${innerWidth}|${innerHeight}|${plan?.width}|${docked}`;
    if (stateKey !== last) {
      last = stateKey;
      if (docked) { root.dataset.spgaDockKind = kind; root.style.setProperty('--spga-dock-width', plan.width + 'px'); }
      else { delete root.dataset.spgaDockKind; root.style.removeProperty('--spga-dock-width'); }
    }
    for (const node of [favorites, avatar].filter(Boolean)) {
      const next = String(docked && node === host);
      if (node.dataset.docked !== next) node.dataset.docked = next;
    }
    if (favorites) {
      const text = (zh, en) => favorites.dataset.locale === 'en' ? en : zh;
      const button = favorites.shadowRoot?.getElementById('dockToggle'), divider = favorites.shadowRoot?.getElementById('dockDivider');
      if (button) {
        button.disabled = !planHelperSplit(innerWidth, kind || 'favorites', preferred, available);
        button.setAttribute('aria-checked',String(preferSplit && !button.disabled));
        const hint = favorites.shadowRoot.getElementById('dockHint');
        if (hint) hint.hidden = !button.disabled;
        button.title = button.disabled ? text('当前页面或窗口宽度不适合分栏，将使用浮窗', 'Split view is unavailable at this window size or on this page; using a floating window') : preferSplit && !button.disabled ? text('切换为可拖动浮窗', 'Switch to a draggable floating window') : text('在右侧分栏，SeaTalk 使用左侧空间', 'Open a sidebar on the right, with SeaTalk on the left');
      }
      if (divider) {
        divider.hidden = !(docked && kind === 'favorites');
        if (plan) { divider.setAttribute('aria-valuemin', String(plan.min)); divider.setAttribute('aria-valuemax', String(Math.floor(plan.max))); divider.setAttribute('aria-valuenow', String(plan.width)); }
      }
    }
    return { kind, docked, plan };
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; refresh(); }); };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'data-open', 'data-managed', 'data-layout', 'data-dock-width'] });
  window.addEventListener('resize', schedule);
  window.addEventListener('spga:layout-change', refresh);
  const api = { refresh, dispose() {
    observer.disconnect(); if (frame) cancelAnimationFrame(frame);
    window.removeEventListener('resize', schedule); window.removeEventListener('spga:layout-change', refresh);
    delete root.dataset.spgaDockKind; root.style.removeProperty('--spga-dock-width'); style.remove(); delete window.__spgaHelperLayout;
  } };
  window.__spgaHelperLayout = api; refresh(); return api;
}

/* Mount beside the native sticker control only while a conversation has a composer. */
function installQuickPickerToolbar(onOpen, getLocale, greeting) {
  const toolbarSelector = ':scope > .toolbar > .toolbar-left';
  const buttonId = 'spga-quick-toggle';
  const button = document.createElement('button');
  button.type = 'button';
  button.id = buttonId;
  button.dataset.helperVersion=SCRIPT_VERSION;
  let conflict = false;
  function checkCopies() {
    if (conflict) return true;
    const duplicate = [...document.querySelectorAll('#spga-quick-toggle')].some(el => el !== button);
    if (!duplicate && !document.getElementById(TOGGLE_ID)) return false;
    conflict = true;
    button.remove();removeTip();
    window.dispatchEvent(new Event('spga:legacy-conflict'));
    offerInstallHelp(true);
    return true;
  }
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.className = 'icon-container';
  const mascot = document.createElement('img');
  mascot.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAADAFBMVEVMaXGU7bOU7LP57dz7796T7LL77t3779367t3679347Nvz8tuT7LPa19f67tz7sJr6+PMABCUwGRr/9+WT67P7l4WS6bH369qe+73///AACSn68N4AASP/++gCDSyS6rEBCyr/9eL//ekAACEABScABib79eYFDy6S7LIKFjL//+388eAACCqa9bmc+bsIEzH//+778+IGES+Y8rf57NoAAB7//OuW77X89+f/++r//+r7rJcyGxwNGTT/8+E2Hh8RHjgVIjuDh4P98+L58eEsFhj/9+dYXWw+RVkkDQ+DhIv7qZQcJT8wOU96fIZMf3Hg1Mb5lYPIx77MycH3798qM0uAOzc3P1Tz6tvx5tbs59vs59khCgzy7eBkaHW9u7fIxL5WjXqPkJSMe3QlLkY8JifY08rz7d/NysPq4tSO465fnIOF1aYnRU7Y0sjr5desqqkqExWHQDzazb8nDxHx692AzaEwUlei/8AXKz+sqqX59eZOVGVfY3FYREJ0d4EcBwobBQj48+Rzu5UiPEnv6dzj39T48uTl4dQhKkPp5dje2s9vcn3/n43CvrnQxLdOOTidjYXm28yXhn4cM0OIipD28OP949D17uBFTF//moj07d/9tJ/r39CK3qrOv7Ho4tVFc2rUz8b98N5CLCseCgxhTUu1p5xoq408ZmPu6dvv6dyysbD8vKegoaLHuK1OKSji3tH708Dz7d776dejX1Z2Y16xo5lBbGY4X15uspIZAQRSWGjf2s6Wl5vx7N64trNYMjATAAFyNzRrWFSFcmxlpYl6xZzh2tCfnZ7r5tmlpKRJUGL07uD7xrLv6tvv6tzpi3vBtKi7bWH7y7d8a2Y0Wlvh3dDh3dLT0MqZmJuun5b818TYf3Gllo6RVk9DIiKjlIzj3NC1sa6TlJny7uCbnJ/17d7y697728jzkoK7raJobHerm5Jqbnvx697alYP/79vm4NTz7N6/hXZCWGBkfHsTBhVVWGb/+ef//+///ev/+ur//e3///P99eXnJiKaAAAA+XRSTlMA/v7+/v7+/v7+/gL+Af7+A/7+/v7+/v7++/7+/v7+/v7+/v7+/vv+/v77/v7+/v7+/v7+/v78/v77/v7+/v7+/v4F/v3++/7+/v7+/v7+/v7+ERz+/v7+/v78gf78/v7+/v7+/v7+w/7+/v7+/iZ5/v7+/v67/v7+/gvt/v7+/v7++v7+mP3mUv5p/v7+/v7+/v7+/v7Z/vP+/tH+/v7+Xv7+/v7+/v7+/ouS/v7+/v5L/sr+/v7+/v7+/f4w/p7+/v79/v7+/jb+cP7+3/7spP7+/v7+/kM+/v7+/v7+/v7+Rf7+tf7nqf7+/v7+/q/+/key/f3+/v3UYFkMAAAACXBIWXMAAAsSAAALEgHS3X78AAAWJ0lEQVRo3q1ad0BT9/YPuZfk3gCReNMss6cJCUkYIQHDkI2sKhREZIm4QLHiqhsV995b665Wa22r1dbXPV73fp2vu33v9e3fP0mI/M73ewPF1Wf73hfIuCHnfM/5nP29HM7drfh4eBg55sLvV87e91bd7t11b+2bvXLGhTEj4XJMDOe/XHHxcRzO6AtnLu4OhFy9TF+u2+3OZXqDIWb3xZWrR0f+4b8iP/Lr3/3QGwzk5hZ4bDaPCpbHJrcV5CYEwoEfVn40Ev7pN9OPieOMXrvPG+7L9dl8VW3PfF+ypGHRoob1JZ+cfbCWkfty3UHvxcMjf6ui4GujZ/zgCrh9tqrJLYXV2WpDamoq+ks1aP2tT5VsrLX5EgK9+1bjrfx67XDiD78R7Mu1mZvKy5zKVIPR31qz56nCwoV7ytZYRYZUg6VsSZPXBixmP/3rhYAvPD0p7E2w1Z4rchoMijULS76ZPIVkmADDMMO2Tu5cUpSjMCidezrNtrxQ94yRnF+HRAxn5LjuUJ68tqXaaFBUr//mAKNXMZl8Ai8yk1Hp3ZWvLvSLROqib3oL8oKzx/wqDvGc6ZOCbp/51WqTwbqwc6w+kEkICIKiaZoPvxRBCASUTtX34JJSo0ld2GbLc636+u45gPpXLwi5XU1FCoO1sEmnSpAKKD6fT5Ow+HjBE0UIKEa/tTxbYcr+RFXgNa/l3KVLxMVwZnjNvu5yq1K9sCnAEJg60OdHFuJCoffAIze9rVCrVRTW+czhGXcnQ1xc3Mpgnm1yjUhU3ckwKQIgRrF7JkEGPn5A3BBbkpLqAq/laBVlH9vyguM4d2FL4LpvB82uc9nKpPV1KkLA56GtAk2a4pGILsmn+kWBtyRJEOltRQptTqMLcYi/C/o/Bs3eJQrRmm/0CQJWI1j3iBjJxxj8zAHe07RUV9WgsFjPuvLCa/8TB9D/28GC7kKTac86lZTAyqZpvFc6sn0eTfNoCtRG9X9ICkhVidriPJueZ77wHzjEcM4EC8a/LlI0VGVK+TQPSPMwZQr+aAABEQSVUXQEdgpzpoj0FrXav9HTt2r6L+IQz5kRLhi/R6QoDwwTIGzB8hExrBOawmzQNWxIfMSeFY+kBOktWnVpW0FoEoTXX6C/2ms2LxRpS1QEwWqYAglgiySNRcFcMCosbXLAcIFDiUJRM74g+NCdRYjhTF/Q52kwKcr1AoJVAsVDOwbLRJJELlGsoyGGQBg+wGYgJFQNClODJ8/80Z04xHEeuNhr22E0/U1FCHkUDzaPcKQoHo8NEaynUQhmzA9DD5Dz8BNBVhVpta/Zei/eSUnxnIdctrMW00I3TVBCCi3YPX7BEseXKBqZDo2AwS/4dIQPLdC15ShK1xUE7+DRMZyPun09a0TVPZkCdqsgAcljzQSFIdZ+WGRpVlXsVda9aVKa/qrCtMjWt2rM7UQABe3r9RWKrI2MFMlMISUjiycpZJ8srv3qp/rdA0tHQqQVAFIkwTxlsjR6XA/dToR4zjiX7TWtqUQvpfk8HkWxwiMTpagBgxwIp/2xAgUSIlfP6BMIYKB7MNtUZO5bMP1WEeLAgnrrWpU1VZQwYj10JKLRGGyw+kiEAAAGXoOeSCJQOeGJLQcY4CBNLzcpOm23EyGG87uwrVyU1BgQgAEhooAjRbNI40cesifWD6j+y8hUCWbTxPripZsrgQOVOWWNqMgcuBUFyMDdqrYcZYNKgPfPRgRMSohjDt4zMthIpBby+KydCkl6cXHWiKz6xYAFKdXvMKnP2ly/v1kEEMBl+5sy50Edgelhb6JxqMYRAT/yIiiQGCNMHwlwKH8orBFd7waQCD2lhoW+W3wBfHh3qC1buV4vxdEgomPkujxs+YMW2CMbhRBXihZ4LnWNQAyKt6ULSFKQvkTpn6zK+8ON7gw+FpaXK7ORADyK+lnz2OEQKcjyUoLHwo2VD09CJK1A9ZeZLIMJ6VI+JLjJfmW5LXjmBh2BD+wM1bUaFgUENP46a/F44zxMPyVXr9LrBDzegL74lICEMoakdJVZ+VhFX0ECSWBymT2G6vGhnQ/cFEUD8nMKC5gQKEiIVUPhMIaYwa7BErdM+KoykILdl0JWzCNVxFaCEdJE4Il6ADl/aKUuoJJWVuqvgbOlg45ugODtoG9hak0V61j9FQQYDYW9jQh8mlXfVZ/1aSCFZh2OTyUQ2zYf23xIRxCZBzYvndlVvy097y8vTMwfOmudX7lEDul5sIZGv+Fal6MsSZfS9KCE3v9GEHh3Zn7WiBEzwVBSeKyKBKpty/JHXP3AJSWFurETTpy45KlcfHXiE1tOjtXtMdR0ByfdGOb65OdMziZGgKBDWuHxIjUcgpiXubgrC9ScVbxYJ+ThKoNKUU1YNrM+/zwDljNsbDjB7WUObf7rWJU+INWXKP0fB8HXBoehsK0htaz2qBBlAQwyj41mWEG6WUAeWcrQrEqdkC8AkHhUQu22E09s0kkpaeasiS9CZUkmMGEmEFD59M8kmc7ZvBcGS/Dv4PgyQ4NeigICUjzyBbpfUYLAeexKaB0CnJkEIUplCYxryiw9k+m+/sWyiQcyKdL92K4D734FOqorNayXQ1YYZKRvBNv8om9VUooGL+CxrgBhGEcemmDOs/sHMTYxhPvQ1qNScAtCNXbxzAmHtlZ+NXHZC5kEzXt/yP4/Hu/Kv7rNVZT6ui/49mA3Hu86q9Y2MgLQP2vqFC510TPk/cwDE9lokD/xABk4ufQJF7QJ+r7zm7vy6wH8ruLFBzKJhDdHZQz5x//949CmrSFQd90glDHG3xpy2jIJ8CoEMvpBtRyqi+AZWzpCoP4DgPCDpVkvnt90fsuJmcVfPv8I2H8WBAmpe9eoIUOG7H94//5/5gHKOT3BNwZhfDggL0+tnnIUYgFSD38AYLZQJHRbj9WPGDGi+FilTsocyurq6ppZXH986CP33X//fc/f98jxCYEU96OIAayM96tUn5icbaG6QQx+H/Y0pNaghMvjsw9YOZBvhZANKUiFs04MnZm/eBaEfCEza3H+iKysL599/v777gMW9wMDVYr7swxMfz8wCLxmskzWjx9spUFfYWqRjkC7x1UEbJ1ExRRxFHoyCJ8pud5NJzfl6SBpkdLrW+q/RHu/jxUAGGxTSYc9xgowZNSjeYFOhaVJ330LAwYziAQ7SLACCHBjKw9tEpIUmbcLVsowKOABkUtdWUD+8ffeeeedz9+7H1T0hV7AAx0hGUbtTyECnVpgUDW4IEUMajKFLH2cHPlEQujApSeOdV2dOUtHP/ZmxqhRo/b/KU+IrHbTzBHP//HzvXv33nPP3g1/fvzL+pMh8Gfy0f2jRmU8vGuYQHVO4XxQXzsYg5AHOTJfiD0Y5wKh7sCEiVeLN3+w5S8C8rGHMYIZGY/mgRlkbj1WfP+9e++Fdc899+6955Hi85BoSXC0P322i07gQR0syl4XemuwFfWCFZWuyyRwCMX711VOfO7Ytll0SM/w3W9GLGTIkF0kKIw5seyPG4B4ZB0bCuDzSJJHut0JPB6UFutTW+uC+wb5wR/65J+ILBsZAVYRhlq39cSWsSodIchU9T22PyNCP+NRt5AW6Lctexb2zpLf+04WBAohKv3AR3E1m/l6ahF0zjckZNfGJFMLLrlwNAVVJQQCCbWkyj3r5NZdGQMM3nfzIDscys/6fG+EwYbPixfnCtlSHtXJfOHRKZAb5a4zA/TjOSP3BaHmWsikoEgRSQdCQkqHxv518cznLv1zVITBfpAAQCCHLV76eL+ONjz+3ItQS/U3IshpNjpFLXJo11gA4nBCC8kbDNltOgBBSOF4Dy8CtVsmXp344nlpyoCKhuzKE0IhEdqy9Nl+DDY8v/SSXgpqFSIPAh4CfbnI2ZRe9Uqk54t/ZcaPk37Ic3Vqoe+Q0jzWD6ChCJzffPXYF2P1jND9WUSEUW8mgJIhz2+dWPweFuFegAAnCbZaQz0cWVtmKBvfi7M+9NyrJ3W7gkFXSG8uM63pyRSyuQYaR/0XV/O31YZIaV9Ax38/Y1RGRsaoN8HRgD8p8ExY9uyfEcz3bnh82QuMkC3ssZ8KVJ1a0xJb8Hc4EYz5e2/IJjf3TG5qqrumNa5HKYfGkSJF9ekLs/QJUlp16MS2wLA/PQzrMzAU3DpBCXrsOFgqcoRnl54EDbGFJK6Z3EVGZ5OndzXS0PSdQZ+vcX1Njt/qz2n1O5OeCUmJSJvH61PpBAJ31YTjXX9lBG43LyXBjV0QkAT5Thbnv7cBQXx8M6R9KlJtUpQ0/XuFYqEvgDU0clLQ1va6RalUioxGkVJttZQ2wmSFrdD5RAohzK194bkTlQEo93gkZAq26kZ9LKGasHTE43/e+15W/aWAlGJTOSWkU3TrctTqRhs7VFjr8jXliOzZHUeapzVXzJ2vUFjUP9UxUirSAVNkwgvPvehm8DgEFRpsGITGCl71Tag//siz+cs+ANOj2DoNMgft3qP9uYu6GBpfZvJXtCcnouU4+FKHWi2qfjAgxf0NWEvm2M0TVLSAwt4dSdSorURFH818urnr+NAXBRA8+JGClhDo15sspT0FkanIeNdGrfHIvGSxRCLRaDRpMsep+VpFThMjjZTpUJugjhOXimy5jZtaXHEQkPTfvTSLIYW4eoIwCwE+vcSUpD1rC+wcjav3qvRGtbEiURIVHR0bzeVyNVzZ1Ll2bWmbTsB2kzzhUULIRie2jMGVPFt5Q9t6NKBiCCFb4iMDpVUlJqd6hysPTAgX72+FenJEHWmaaLyiYEmSk5+0a2tqaalUQKCqQkjREXJY/Xj6QeFf1PtD7dLfj1NCGOr8ZLImOSd7QisjzcHbLk+hyHIFiRDFjcJLk5Y8F/zEpUpXZQoI1O7xsAeRrNL6O3E8ihrospCXSWk0lrKoraJy28DU6F9e20aLdoU4SszF++fCj9hxMEftf/W1a98cUKF5VL/t8JBlRdjw2QlhfwcBFi3gq6pashXGFc1+0R4feHGkvZkUti0SaS8nasSIOiuFZN4phVWtNGhL108BtNkiaWDIxbKgKba/x8EXFJWgquqsUYgslyUHsxVl46HmijRoF7wFPWu06maZRszlYgHSuMmS0xajdft2pxEslgEsEAA8rAcYreBqA0U0Ek8paCghjzKqKa8WaZX2FVcSHe3AoDZ48efWMmhrTLJYmmVREqQiWFHJc5XOI3OmTn35dJKpekpAzxwlpACmUEhF2pJI9wyzWRi56VSqsY3rWxVK+/ZpaYkSxxWnoqggPDsiATQeO3tt57QW9ZFkh0QDEnDFsmajc9o8R1qaQ1ahTSot/KSpVpcONfRRPgHSwIJH+KWPZjKB9ADR9tpP1RalKKljmiSRqxHLjthRJF3Z3wFC+73AKz+XpFZ0vJyYmCYWS6KmzjdWzANmsZo0R4dWbTRZW58qf3XjurEkk56uR8cTen16uiqh9sDkzh2LyrJNBqV6/uXlaaADcWzy1PkW9UZb+PBAixnP+Ve319ZYalJbn7wy1SFLnHdF65+TLEZogzBKf7ZdZFAqFc7s6qKnGpaU7GhpadlRUv5T4Z6yUmQJSqV1xeVTUxMdXIk4miuRVdgVRd4bBgnxnK8X9Np6FqmVRvX8uadPfzjfvl0cFc0yuGL3nzp1pGO+U2tUAjGDUmRCy6iEQwqDyK7OWXF62ssSJLoGvsHVOF62OrXPDNIQy+HpnSGv65nCbKfFaFAandrtEpYBV3bK6J8zD4Lgy6eaL3/YsWJ+tt8Ky5+ds71j7umKacvboyFERkkkXGzf4jTJCrWowYWGOTE3dIAP/Lu36vrHa9T2+Udeap+msM5xSFgJKpTbp0ZLxGmORJnMETX14MH2ObDa2w9OlSQnyhIdydEQJLlcHGbAPhKftKtb6wpuni9D3twXkJ/1250VByFoH8wRXZ4nFqdxJY6p85WnHZLo6OEQaSXiqLS0tGS84EWUBsff6Nio2KioaOSjXA0A4ExqtPXue+DGOUgc5ztwBr8oZ7ksTaKRJFYYwS1kDse8qLlqy3KHZvhwFGpBIPFwxEmjGa4RR4ujh0dHoZ9Y+BDtP1oia7ZbTddc7u5Xbh6DrA371pUac15OlMCXYtPEHUrL3FNz5ry0QquuQPSHD49FGgOSiBhasbHR7EVEG65xubES2TQU524dj4OCVgXMe0zW5YmS2Fj4kjj54FyjUuv3ay1W53IZ0hDwxeSHY+rAEP+xhsBFXGLFQN9iFS3ydF+/eZgWD8Nw+TWTvUIGtgA7i43SJKe91GFJMpoMSU4/cOBGD9AVw7OYZYAuIdXHoo/BgxH9Qq/5+o9Qat0sAIwCjSs0UWK0F5AeYve8udqkwpLv1yiSrC9BHAQyLINoRA3THh6LxYWvwEeaqMRmtdVUaDYHv7sJYNz/yVtM6mmJEqxa+OOK5zXbtUUe2/XJa7ROdXNilAYwxAxiWUaxrDhgQQBzLFeSlnzE7jQ1wP5nP3DrOHNSuLtMBL7VnzfF4nnTLEnqjZ7uPNu6MpPVeDktGSVtsCAkYLSGVU/0AOISh+RDu1O0xIPpx9wyLIXOwIISP/5nrhg8qNniFO1w9a1aEPDVvS6yGjvaEyXi6EEL2w0XnhArSWL7CnuSosVlvv73W/ePJ107RFYwd4BPrBEny9o/1DpF6z3m8OpXFvQWmP8mctpzrshAzyhZsDYay+ZvUJhYo5Eth0rO3ynvDq4cGRdz6zh5bVC+yJAzFVwsOgrqr/aKbLVWvQPEhYHV0zvhNOpakjpJXQHpop8BMjbWQmH7aY7mJIupdbLcHB53uxNZwDgoLxRltyc6HMni9peezLZrRdWNNjMMDeE4cMx3QbO8qRWA6JgjE2tQTgVTxbIgbsMliVOftCeJXq/zeLsP3/YYEFTUKy8xWOd/ePr03BXZkF5MpSV1Nq93BkILDkwf8nhtdYUmp9Y/zQFCoJjAjYpmGUiiZMu32y3acm9BeNVHtz8yADdY0NtTnQrlNfwoTdaalilyX/CNC+x28JlmuMDzrVXrtM9tl3ExEsjDIHZKHLEVkApzOuXm65PueBQbw1l5vaBnSVFraWlrTeG3k83y0PXuh0b3/3scPpU1y+HY0Wr3N6clajQsBzB+2fIVdgucttm84TMP3PHwDNL+pOs+ubmup6euWy4PBsO7V07nDLIG6EDHmXs93eVJWqcR1SVQ4AC4UMQeSbJorTu8vvCCw7904A4czuwOX0crGPTunr12zE3n89DkfrQzWCBvKhM51eon58gg/XIT06bNtyeZaprk3uCk6b98ygu7HXP4zI+zZ/8d3YsR6WtvOlwevdLrs3WXWE1Ou/XyHIcs7VSH1qLw7+j29Zr/81n7Dd5x27sw4mM4X+8MeuUfL1QA2Na5R1ao1WrFwo/BHPa9cjd3C8TFx8fAio+/k6hIiIfMIZ/nbJlJa9Ha1WpTdafHE+4e9wDnt9+0cfM9Cq9MCoOeztU4TUp1a8t4eW/4t9zs8EuKHAl3WXjk5qbvrz0zXh4K7jwcx/mvbmu53X0i41bBUMAF9hb+Ycbo/+H2fzaA0Wu/e6uq6q3Za0ffzS0z/w+AnyPsvb/rNAAAAABJRU5ErkJggg==';
  mascot.alt = '';
  mascot.setAttribute('aria-hidden', 'true');
  mascot.draggable = false;
  mascot.width = mascot.height = 28;
  mascot.style.cssText = 'display:block;object-fit:contain;pointer-events:none';
  button.append(mascot);
  const title = () => getLocale() === 'en' ? 'Quick stickers' : '表情快选';
  const homeCopy = () => getLocale() === 'en'
    ? 'Sticker Helper loaded · Find this icon beside the chat input'
    : '表情助手已加载 · 入口在聊天输入框旁';
  const homeSelector = '#root .home-main-window';
  const chatTitleSelector = '.messages-message-detail-view-header .title-wrap > .title';
  const homeHintKey = 'spga:quick-picker:home-hint-seen';
  function readHomeHintSeen() {
    try { return GM_getValue(homeHintKey, false) === true; } catch (_) { return false; }
  }
  function updateLocale() {
    button.title = title();
    button.setAttribute('aria-label', title());
    if (tip?.isConnected) tip.lastChild.textContent = tip.dataset.hint === 'home' ? homeCopy() : title();
  }
  let tip = null, tipTimer = 0, tipShown = false, pending = false;
  let homeTimer = 0, homeHintSeen = readHomeHintSeen();
  function removeTip() {
    clearTimeout(tipTimer);
    tip?.remove();
    tip = null;
  }
  function showTip(kind, position, duration) {
    removeTip();
    tip = document.createElement('span');
    tip.dataset.hint = kind;
    tip.setAttribute('role', 'status');
    if (kind === 'home') {
      const icon = mascot.cloneNode(false);
      icon.style.flex = 'none';
      tip.append(festiveBadge(icon));
    }
    tip.append(document.createTextNode(kind === 'home' ? homeCopy() : title()));
    tip.style.cssText = 'position:fixed;z-index:2147483645;pointer-events:none;padding:6px 10px;border-radius:7px;background:#24364d;color:white;font:13px/1.4 system-ui,sans-serif;box-shadow:0 3px 12px #17203322;' + position;
    document.body.append(tip);
    tipTimer = setTimeout(removeTip, duration);
  }
  function onScreen(node) {
    if (!node || (node.checkVisibility && !node.checkVisibility({opacityProperty:true,visibilityProperty:true}))) return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
  }
  function clearHomeTimer() { clearTimeout(homeTimer); homeTimer = 0; }
  function isIdleHome(home) {
    return !document.hidden && !tipShown && onScreen(home) &&
      ![...home.querySelectorAll('.messages-message-editor,' + chatTitleSelector)].some(onScreen);
  }
  function updateHomeTip(home) {
    if (!isIdleHome(home)) {
      clearHomeTimer();
      if (tip?.dataset.hint === 'home') removeTip();
    } else if (!homeHintSeen && !homeTimer) {
      // Give a conversation restored on startup time to mount before offering a home hint.
      homeTimer = setTimeout(() => {
        homeTimer = 0;
        if (!isIdleHome(document.querySelector(homeSelector))) return;
        homeHintSeen = true;
        if (readHomeHintSeen()) return;
        showTip('home','display:flex;align-items:center;gap:8px;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);width:max-content;max-width:calc(100vw - 28px);box-sizing:border-box;',4000);
        try { GM_setValue(homeHintKey, true); } catch (_) { /* This document still shows the hint only once. */ }
      }, 550);
    }
  }
  const sizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  const observed = new Set();
  function mount() {
    pending = false;
    if (checkCopies()) return;
    const composers = [...document.querySelectorAll('.messages-message-editor')];
    const toolbars = composers.map(editor => editor.querySelector(toolbarSelector)).filter(Boolean);
    const home = !homeHintSeen || tip?.dataset.hint === 'home' || greeting?.pending()
      ? document.querySelector(homeSelector) : null;
    // Reuse the existing mount and visibility checks, even before the first chat.
    // Resume the short toolbar hint only when the card has been dismissed.
    const celebrating = greeting?.offer(onScreen(home) ? home : null);
    if (celebrating) { clearHomeTimer(); removeTip(); }
    const sizeTargets = home ? [...toolbars, home] : toolbars;
    for (const item of observed) if (!sizeTargets.includes(item)) { sizeObserver?.unobserve(item); observed.delete(item); }
    for (const item of sizeTargets) if (!observed.has(item)) { sizeObserver?.observe(item); observed.add(item); }
    const visible = toolbars.filter(item => item.getClientRects().length);
    const toolbar = visible.length === 1 ? visible[0] : null;
    if (!toolbar || !toolbar.getClientRects().length) {
      if (button.isConnected) button.remove();
      if (tip?.dataset.hint === 'toolbar') removeTip();
      if (!celebrating) updateHomeTip(home);
      return;
    }
    clearHomeTimer();
    if (tip?.dataset.hint === 'home' || document.hidden) removeTip();
    if (button.parentElement !== toolbar) {
      const native = toolbar.querySelector(':scope > .icon-container');
      if (native) native.after(button);
      else toolbar.prepend(button);
    }
    if (celebrating || tipShown || document.hidden || !onScreen(button)) return;
    const rect = button.getBoundingClientRect();
    tipShown = true;
    const left = Math.max(4, Math.min(innerWidth - 108, rect.left)), top = Math.max(4, rect.top - 35);
    showTip('toolbar','white-space:nowrap;left:' + left + 'px;top:' + top + 'px;',3000);
  }
  function schedule() { if (!pending) { pending = true; queueMicrotask(mount); } }
  button.addEventListener('click', event => {
    event.stopPropagation();
    tipShown = true;
    removeTip();
    if (!checkCopies()) onOpen();
  });
  updateLocale();
  window.addEventListener('spga:locale-change', updateLocale);
  if (greeting) {
    const ready = event => {
      if (event.type === 'fullscreenchange' || event.target?.matches?.(homeSelector)) schedule();
    };
    const readyEvents = ['fullscreenchange', 'transitionend', 'animationend'];
    for (const event of readyEvents) document.addEventListener(event, ready);
    window.addEventListener('spga:greeting-closed', () => {
      for (const event of readyEvents) document.removeEventListener(event, ready);
      schedule();
    }, {once:true});
  }
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', schedule);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && tip) removeTip(); });
  // Reconcile native view mounts without polling or inspecting messages.
  const editorParts = '#seatalk-personal-gif-avatar-toggle,#spga-quick-toggle,.home-main-window,.messages-message-editor,.messages-message-detail-view-header,.toolbar,.toolbar-left';
  const hasEditorPart = node => node === button || node.nodeType === 1 && (node.matches(editorParts) || !!node.querySelector(editorParts));
  new MutationObserver(records => {
    if (records.some(record => record.target === button.parentNode || [...record.addedNodes, ...record.removedNodes].some(hasEditorPart))) schedule();
  }).observe(document.body, {childList:true, subtree:true});
  // Also covers a mounted toolbar becoming visible without a child-list mutation.
  if (typeof IntersectionObserver === 'function') {
    const canTrackVisibility = typeof IntersectionObserverEntry !== 'undefined' && 'isVisible' in IntersectionObserverEntry.prototype;
    const visibility = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) schedule();
    }, canTrackVisibility ? {trackVisibility:true, delay:100} : {});
    visibility.observe(button);
  }
  mount();
}

/* Metadata only. This module never stores preview URLs, credentials or account identifiers in exports. */
function validMetadataId(id) { return typeof id === 'string' && /^[a-zA-Z0-9]{64}$/.test(id) && ['b0701','b0702','b0705'].includes(id.slice(33,38)); }
function metadataText(value, max, multiline = false) {
  if (typeof value !== 'string' || value.length > max || (multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(value)) throw Error('METADATA_INVALID');
  return value.trim();
}
function mergePersonalKeywords(...lists) {
  const words = new Map();
  for (const list of lists) {
    if (!Array.isArray(list)) throw Error('METADATA_INVALID');
    for (const word of list) {
      const text = metadataText(word,60), key = text.normalize('NFKC').toLocaleLowerCase();
      if (!text) throw Error('METADATA_INVALID');
      if (!words.has(key)) words.set(key,text);
      if (words.size > 30) throw Error('METADATA_KEYWORDS_LIMIT');
    }
  }
  return [...words.values()];
}
function splitPersonalKeywords(text) {
  return mergePersonalKeywords(text.split(/[,，\n]/).map(word => word.trim()).filter(Boolean));
}
function normalizePersonalRecord(row, candidate = false) {
  const allowed = ['gifId','name','keywords','visibleText','note','source','updatedAt','confidence','needsReview','reviewReason','animationOverride', ...(candidate ? ['index'] : [])];
  if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).some(key => !allowed.includes(key)) || !validMetadataId(row.gifId)) throw Error('METADATA_INVALID');
  const name = metadataText(row.name,80), visibleText = metadataText(row.visibleText ?? '',500,true), note = metadataText(row.note ?? '',1000,true);
  const keywords = mergePersonalKeywords(row.keywords);
  const source = candidate ? 'ai' : row.source ?? 'manual';
  if (!['manual','shared','ai'].includes(source) || row.needsReview !== undefined && typeof row.needsReview !== 'boolean') throw Error('METADATA_INVALID');
  const confidence = row.confidence ?? 'high';
  if (!['high','medium','low'].includes(confidence)) throw Error('METADATA_INVALID');
  const animationOverride = row.animationOverride ?? 'auto';
  if (!['auto','unknown','animated','static'].includes(animationOverride)) throw Error('METADATA_INVALID');
  if (!name && (source !== 'manual' || !(keywords.length || visibleText || note || animationOverride !== 'auto'))) throw Error('METADATA_INVALID');
  const reviewReason = metadataText(row.reviewReason ?? '',500,true);
  const updatedAt = row.updatedAt ?? '';
  if (typeof updatedAt !== 'string' || updatedAt.length > 40 || updatedAt && !Number.isFinite(Date.parse(updatedAt))) throw Error('METADATA_INVALID');
  return {gifId:row.gifId,name,keywords,visibleText,note,source,updatedAt,confidence,needsReview:row.needsReview ?? false,reviewReason,...(animationOverride === 'auto' ? {} : {animationOverride})};
}
function applyPersonalRecordEdit(records, gifId, {name,keywords,animationOverride,acceptReview}, now = new Date().toISOString()) {
  const previous = records.get(gifId), oldKeywords = previous?.keywords || [];
  const nextName = metadataText(name,80);
  const sameKeywords = keywords.length === oldKeywords.length && keywords.every((word,index) => word === oldKeywords[index]);
  if (nextName === (previous?.name || '') && sameKeywords && animationOverride === (previous?.animationOverride || 'auto') && !(acceptReview && previous?.needsReview)) return false;
  if (!nextName && !keywords.length && animationOverride === 'auto' && !previous?.visibleText && !previous?.note) {
    return records.delete(gifId);
  }
  records.set(gifId,normalizePersonalRecord({
    ...previous,gifId,name:nextName,keywords,animationOverride,source:'manual',updatedAt:now,needsReview:false,confidence:'high',reviewReason:''
  }));
  return true;
}
function normalizePersonalRows(rows, candidate = false) {
  if (!Array.isArray(rows) || rows.length > 10000) throw Error('METADATA_INVALID');
  const result = [], ids = new Set();
  for (const row of rows) {
    const normalized = normalizePersonalRecord(row,candidate);
    if (ids.has(normalized.gifId)) throw Error('METADATA_DUPLICATE');
    ids.add(normalized.gifId); result.push(normalized);
  }
  return result;
}
const maxPersonalImportChars = 10 * 1024 * 1024;
async function readPersonalImportFile(file) {
  // UTF-8 needs up to three bytes per UTF-16 code unit (two units for supplementary characters).
  if (file.size > 3 * maxPersonalImportChars) throw Error('METADATA_INVALID');
  return parsePersonalImport(await file.text());
}
function parsePersonalImport(text) {
  if (typeof text !== 'string' || text.length > maxPersonalImportChars) throw Error('METADATA_INVALID');
  let doc; try { doc = JSON.parse(text); } catch (_) { throw Error('METADATA_INVALID'); }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw Error('METADATA_INVALID');
  const fields = ['gifId','name','keywords','source','confidence','needsReview','animationOverride'];
  const backup = doc.kind === 'seatalk-personal-settings';
  if (backup) {
    if (doc.schema !== 3 || Object.keys(doc).some(key => !['kind','schema','exportedAt','items','groups'].includes(key))) throw Error('METADATA_INVALID');
  } else {
    if (!doc.metadata || typeof doc.metadata !== 'object' || Array.isArray(doc.metadata) || Object.keys(doc).some(key => !['metadata','items'].includes(key))) throw Error('METADATA_INVALID');
    fields.push('index');
  }
  if (!Array.isArray(doc.items) || doc.items.length > 10000 || doc.items.some(row => !row || typeof row !== 'object' || Object.keys(row).some(key => !fields.includes(key)))) throw Error('METADATA_INVALID');
  const items = normalizePersonalRows(doc.items,!backup);
  return backup ? {kind:'backup',items,groups:normalizePersonalGroups(doc.groups)} : {kind:'candidates',items};
}
function exportPersonalSettings(rows, now = new Date().toISOString(), groups = []) {
  const items = [];
  for (const row of normalizePersonalRows(rows)) {
    const {gifId,name,keywords,source,confidence,needsReview,animationOverride} = row;
    if (name || keywords.length || animationOverride) {
      items.push({gifId,name,keywords,source,confidence,needsReview,...(animationOverride ? {animationOverride} : {})});
    }
  }
  const backup = {kind:'seatalk-personal-settings',schema:3,exportedAt:now,items,groups:normalizePersonalGroups(groups)};
  const readable = JSON.stringify(backup,null,2);
  // Indentation alone can push a valid account snapshot past the text limit for imports.
  if (readable.length <= maxPersonalImportChars) return readable;
  const compact = JSON.stringify(backup);
  if (compact.length > maxPersonalImportChars) throw Error('METADATA_INVALID');
  return compact;
}
function mergePersonalRecord(current, incoming, replace = false, mergeKeywords = true) {
  const next = normalizePersonalRecord(incoming);
  if (!current) return next;
  const previous = normalizePersonalRecord(current);
  const result = replace ? {...next,note:previous.note,visibleText:previous.visibleText} : {...previous};
  if (mergeKeywords) result.keywords = mergePersonalKeywords(previous.keywords,next.keywords);
  return normalizePersonalRecord(result);
}
function mergeSharedPersonalRecord(current, shared, gifId, replace, now = new Date().toISOString()) {
  const incoming = normalizePersonalRecord({
    gifId, name:shared.label, keywords:shared.keywords || [], animationOverride:current?.animationOverride || 'auto',
    source:'shared', updatedAt:now
  });
  const merged = mergePersonalRecord(current,incoming,replace,true);
  if (!merged.name) merged.name = incoming.name;
  return merged;
}
function personalMetadataMatches(row, query) {
  const terms = String(query).normalize('NFKC').toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const searchable = [row.name,...(row.keywords || []),row.visibleText || '',row.note || ''].join(' ').normalize('NFKC').toLocaleLowerCase();
  return terms.every(term=>searchable.includes(term));
}
function personalGroupKey(name) { return name.normalize('NFKC').toLowerCase(); }

function normalizePersonalGroups(groups) {
  if (!Array.isArray(groups) || groups.length > 1000) throw Error('METADATA_INVALID');
  const names = new Set(), ids = new Set();
  return groups.map(group => {
    if (!group || typeof group !== 'object' || Object.keys(group).some(key => !['name','gifIds'].includes(key)) || !Array.isArray(group.gifIds)) throw Error('METADATA_INVALID');
    const name = metadataText(group.name, 60), key = personalGroupKey(name);
    if (!name || names.has(key)) throw Error('METADATA_INVALID');
    names.add(key);
    for (const id of group.gifIds) {
      if (!validMetadataId(id) || ids.has(id) || ids.size >= 10000) throw Error('METADATA_INVALID');
      ids.add(id);
    }
    return {name, gifIds:[...group.gifIds]};
  });
}

function validateSettingsSnapshot(value) {
  if (!value || ![1,2].includes(value.schema) || !Number.isSafeInteger(value.revision) || value.revision < 0) throw Error('METADATA_STORAGE_INVALID');
  const fields = value.schema === 1 ? ['schema','revision','items'] : ['schema','revision','items','groups'];
  if (Object.keys(value).some(key => !fields.includes(key))) throw Error('METADATA_STORAGE_INVALID');
  return {schema:2, revision:value.revision, items:normalizePersonalRows(value.items), groups:value.schema === 1 ? [] : normalizePersonalGroups(value.groups)};
}

function groupMemberships(groups) {
  const membership = new Map();
  for (const group of groups) for (const id of group.gifIds) membership.set(id,group.name);
  return membership;
}

// Preview and save all organization changes against the same settings revision.
function planPersonalOrganization(snapshot, ids, changes, now = new Date().toISOString()) {
  if (!Array.isArray(ids) || !changes || typeof changes !== 'object' ||
      Object.keys(changes).some(key => !['group','name','keywords'].includes(key))) throw Error('METADATA_INVALID');
  const selected = new Set(ids);
  if (selected.size > 10000 || [...selected].some(id => !validMetadataId(id))) throw Error('METADATA_INVALID');
  const {revision,items,groups} = validateSettingsSnapshot(snapshot);
  const name = metadataText(changes.name ?? '',80);
  const keywords = mergePersonalKeywords(changes.keywords === undefined ? [] : changes.keywords);
  let group = changes.group === undefined ? undefined : metadataText(changes.group,60);
  const records = new Map(items.map(row => [row.gifId,row]));
  let movedCount = 0, nameChangedCount = 0, nameOverwriteCount = 0, keywordChangedCount = 0;
  if (group !== undefined && selected.size) {
    const previous = groupMemberships(groups);
    let destination = groups.find(entry => personalGroupKey(entry.name) === personalGroupKey(group));
    if (group && !destination) { destination = {name:group,gifIds:[]}; groups.push(destination); }
    if (destination) group = destination.name;
    const moved = new Set([...selected].filter(id => (previous.get(id) || '') !== group));
    movedCount = moved.size;
    if (movedCount) {
      for (const entry of groups) entry.gifIds = entry.gifIds.filter(id => !moved.has(id));
      if (destination) destination.gifIds.push(...moved);
    }
  }
  if (name || keywords.length) {
    for (const id of selected) {
      const existing = records.get(id);
      const changeName = name && name !== existing?.name;
      const oldKeywords = existing?.keywords || [];
      const combined = keywords.length ? mergePersonalKeywords(oldKeywords, keywords) : oldKeywords;
      const changeKeywords = combined.length !== oldKeywords.length;
      if (!changeName && !changeKeywords) continue;
      const row = existing ? {...existing} : {gifId:id,name:'',keywords:[],source:'manual'};
      if (changeName) {
        if (row.name) nameOverwriteCount++;
        nameChangedCount++;
        row.name = name;
      }
      if (changeKeywords) {
        keywordChangedCount++;
        row.keywords = combined;
      }
      records.set(id,normalizePersonalRecord({...row,updatedAt:now}));
    }
  }
  const result = validateSettingsSnapshot({schema:2,revision,items:[...records.values()],groups});
  return {...result,group,selectedCount:selected.size,movedCount,nameChangedCount,nameOverwriteCount,keywordChangedCount};
}

function personalBackupEntries(parsed, snapshot) {
  const localRecords = new Map(snapshot.items.map(row => [row.gifId,row]));
  const localGroups = groupMemberships(snapshot.groups);
  const incomingGroups = groupMemberships(parsed.groups || []);
  const records = new Map(parsed.items.map(row => [row.gifId,row]));
  const ids = new Set([...records.keys(),...incomingGroups.keys()]);
  const entries = [...ids].map(gifId => {
    const record = records.get(gifId), group = incomingGroups.get(gifId);
    const localRecord = localRecords.get(gifId), localGroup = localGroups.get(gifId);
    const hasConflict = Boolean(record && localRecord || group && localGroup && personalGroupKey(group) !== personalGroupKey(localGroup));
    return {gifId,record,group,localRecord,localGroup,needsReview:!!record?.needsReview,hasConflict};
  });
  for (const group of parsed.groups || []) {
    if (!group.gifIds.length) entries.push({group:group.name,hasConflict:false,needsReview:false});
  }
  return entries;
}

function mergePersonalBackup(snapshot, entries, mergeKeywords) {
  const records = new Map(snapshot.items.map(row => [row.gifId,row]));
  const groups = new Map(snapshot.groups.map(({name,gifIds}) => [personalGroupKey(name),{name,ids:new Set(gifIds)}]));
  const memberships = groupMemberships(snapshot.groups);
  for (const {gifId,record,group,replace} of entries) {
    if (record) records.set(gifId,mergePersonalRecord(records.get(gifId),record,replace,mergeKeywords));
    if (!group) continue;
    const key = personalGroupKey(group), existing = memberships.get(gifId);
    if (existing && personalGroupKey(existing) !== key && !replace) continue;
    if (!groups.has(key)) groups.set(key,{name:group,ids:new Set()});
    if (!gifId) continue;
    if (existing) groups.get(personalGroupKey(existing)).ids.delete(gifId);
    const destination = groups.get(key);
    destination.ids.add(gifId);
    memberships.set(gifId,destination.name);
  }
  return validateSettingsSnapshot({schema:2,revision:snapshot.revision,items:[...records.values()],
    groups:[...groups.values()].map(({name,ids}) => ({name,gifIds:[...ids]}))});
}

async function requestPersonalSettingsBridge(account, request) {
  if (!Number.isSafeInteger(account) || account <= 0) return Promise.reject(Error('METADATA_ACCOUNT_CHANGED'));
  const completed = result => {
    if (request.kind === 'save') window.dispatchEvent(new CustomEvent('spga:personal-settings-changed',{detail:JSON.stringify({account,revision:result.revision})}));
    return result;
  };
  if (globalThis.__SPGA_TEST_MODE__ === true && globalThis.__SPGA_PERSONAL_SETTINGS_FIXTURE__) {
    return completed(validateSettingsSnapshot(await globalThis.__SPGA_PERSONAL_SETTINGS_FIXTURE__.request({...request,account})));
  }
  return new Promise((resolve,reject) => {
    const id = Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    const finish = (error,value) => {
      clearTimeout(timer);
      window.removeEventListener('spga:settings-response',receive);
      if (error) reject(error); else resolve(value);
    };
    const receive = event => {
      if (typeof event.detail !== 'string') return;
      let result; try { result = JSON.parse(event.detail); } catch (_) { return; }
      if (result.id !== id) return;
      if (!result.ok) { finish(Error(result.error)); return; }
      try { finish(null,validateSettingsSnapshot(result.value)); } catch (error) { finish(error); }
    };
    const timer = setTimeout(() => finish(Error('METADATA_SAVE_FAILED')),6000);
    window.addEventListener('spga:settings-response',receive);
    window.dispatchEvent(new CustomEvent('spga:settings-request',{detail:JSON.stringify({...request,id,account})}));
  }).then(completed);
}

async function discoverPersonalSettingsAccount() {
// Read only main-page dependencies, never evaluate an entry point or a viewer.
// 3.71 split the session and tags, 3.72 shared db-pure, 3.73 bundles both in styles.
const SEATALK_CHUNK = /^https:\/\/static\.cdn\.haiserve\.com\/seatalk\/fe\/static\/js\/chunk-(styles|src|db-pure)-[A-Za-z0-9_-]+\.js$/;
const SEATALK_VIEWER = 'https://static.cdn.haiserve.com/seatalk/fe/static/js/chunk-src-DcOtnrHP.js';
function readSeaTalkDeclarations() {
  const version = document.documentElement?.getAttribute('data-web-semantic-version') || '';
  const minor = Number(/^3\.(\d+)\./.exec(version)?.[1]);
  const modern = minor >= 72;
  const selector = modern ? 'link[rel~="modulepreload"][href]'
    : 'link[rel~="modulepreload"][href],script[type="module"][src]';
  const styles = new Set(), db = new Set(), src = new Set();
  let viewer = false;
  for (const tag of document.head.querySelectorAll(selector)) {
    const url = tag.href || tag.src;
    const family = typeof url === 'string' && SEATALK_CHUNK.exec(url)?.[1];
    if (family === 'styles') styles.add(url);
    if (family === 'db-pure') db.add(url);
    if (url === SEATALK_VIEWER) viewer = true;
    else if (family === 'src' && !modern) src.add(url);
  }
  const bundled = minor >= 73 && db.size === 0;
  return { styles, db, src, viewer, legacy: minor === 71, modern, bundled };
}
function uniqueSeaTalkModule(urls) {
  if (urls.size !== 1) throw Error('METADATA_ACCOUNT_CHANGED');
  return [...urls][0];
}
function getFavoritesAccountModuleUrl(layout = readSeaTalkDeclarations()) {
  if (layout.bundled) return uniqueSeaTalkModule(layout.styles);
  if (layout.legacy) return uniqueSeaTalkModule(layout.src);
  return uniqueSeaTalkModule(layout.db);
}
function getFavoritesSession(namespace) {
  const sessions = new Set();
  for (const value of Object.values(namespace)) {
    if (value && typeof value === 'object' && 'loggedIn' in value && 'userId' in value &&
        value.loggedIn === true && Number.isSafeInteger(value.userId) && value.userId > 0) sessions.add(value);
  }
  if (sessions.size !== 1) throw Error('METADATA_ACCOUNT_CHANGED');
  return [...sessions][0];
}

  const url = getFavoritesAccountModuleUrl();
  const module = await import(url);
  if (url !== getFavoritesAccountModuleUrl()) throw Error('METADATA_ACCOUNT_CHANGED');
  return getFavoritesSession(module).userId;
}
function installPersonalSettingsBridge() {
  if (window.__spgaSettingsBridgeInstalled) return;
  window.__spgaSettingsBridgeInstalled = true;
  window.addEventListener('spga:settings-request', async event => {
    let request;
    try {
      if (typeof event.detail !== 'string' || event.detail.length > 10 * 1024 * 1024) return;
      request = JSON.parse(event.detail);
      if (!request || !/^[a-z0-9-]{8,80}$/i.test(request.id) || !Number.isSafeInteger(request.account) || request.account <= 0 || !['load','save'].includes(request.kind)) return;
      const key = 'seatalk-personal-sticker-settings-v1:' + request.account;
      const deadline = Date.now() + 5000;
      const transact = async () => {
        // Verify the live account inside the lock, immediately before reading the account's storage.
        const currentAccount = await unsafeWindow.Function(`return (${discoverPersonalSettingsAccount.toString()})();`)();
        if (currentAccount !== request.account) throw Error('METADATA_ACCOUNT_CHANGED');
        if (Date.now() >= deadline) throw Error('METADATA_SAVE_FAILED');
        const current = validateSettingsSnapshot(GM_getValue(key,{schema:1,revision:0,items:[]}));
        if (request.kind === 'load') return current;
        if (current.revision !== request.revision) throw Error('METADATA_CHANGED');
        const updated = validateSettingsSnapshot({schema:2,revision:current.revision+1,items:request.items,
          groups:request.groups === undefined ? current.groups : request.groups});
        GM_setValue(key,updated);
        return updated;
      };
      const locks = globalThis.navigator?.locks;
      const result = request.kind === 'save' && locks ? await locks.request(key,{ifAvailable:true},lock=>{
        if (!lock) throw Error('METADATA_CHANGED');
        return transact();
      }) : await transact();
      window.dispatchEvent(new CustomEvent('spga:settings-response',{detail:JSON.stringify({id:request.id,ok:true,value:result})}));
    } catch (error) {
      if (request?.id) window.dispatchEvent(new CustomEvent('spga:settings-response',{detail:JSON.stringify({id:request.id,ok:false,error:['METADATA_ACCOUNT_CHANGED','METADATA_CHANGED','METADATA_STORAGE_INVALID','METADATA_INVALID','METADATA_DUPLICATE','METADATA_KEYWORDS_LIMIT'].includes(error.message)?error.message:'METADATA_SAVE_FAILED'})}));
    }
  });
}

  function installStudioProfile(activate) {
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

function createAvatarStudioMount({ isOwnProfile, onOpen } = {}) {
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

// This adapter lives in the userscript sandbox. Only a click on the personal
// badge enables the observer. It never changes the native Edit label or input.
function watchOwnProfile(activate) {
  const card = '.seatalk-profile-panel-container';
  const badgeSelector = '.seatalk-popover-wrapped-children .avatar-box img.avatar-badge';
  let source, current, observer, resize, opening, scheduled, expiry;
  const visible = node => {
    if (!node?.isConnected || !node.getClientRects().length) return false;
    if (node.checkVisibility && !node.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false;
    const r=node.getBoundingClientRect();
    return r.bottom>0 && r.right>0 && r.top<innerHeight && r.left<innerWidth;
  };
  function ownBadge() {
    const badges=[...document.querySelectorAll(badgeSelector)].filter(node=>{
      if (!visible(node) || node.closest('.messages-message-editor,.messages-message-item,.seatalk-profile-panel-container')) return false;
      const r=node.getBoundingClientRect();
      return r.width>=32 && r.width<=96 && r.height>=32 && r.height<=96 && r.top<innerHeight*.35 && r.left<innerWidth*.35;
    });
    return badges.length===1 ? badges[0] : null;
  }
  const profileName = panel => panel?.querySelector('.seatalk-profile-panel-name')?.textContent?.trim() || '';
  function own(panel) {
    if(!source || !visible(panel) || source!==ownBadge() || !profileName(panel)) return false;
    const input=panel.querySelector('.seatalk-profile-panel-avatar label > input[type=file]');
    const types=(input?.getAttribute('accept')||'').toLowerCase().split(',').map(s=>s.trim());
    return !!input && !input.disabled && !input.multiple && types.includes('.png') &&
      (types.includes('.jpg')||types.includes('.jpeg')) && !types.includes('.gif');
  }
  const mount=createAvatarStudioMount({
    isOwnProfile:own,
    onOpen:()=>{
      if (!current || !own(current)) return;
      const name=profileName(current);
      if (state.requestPending || state.scanInProgress || avatarCheck.active || groupUI.pending ||
          groupUI.dialog || personalDialog || document.getElementById('st-quick-stickers')) return;
      activate();
      openCollectionsWorkspace('workshop',name);
    }
  });
  function disconnect() {
    if(scheduled)cancelAnimationFrame(scheduled);
    scheduled=0;
    clearTimeout(expiry);observer?.disconnect();resize?.disconnect();mount.dispose();
    window.removeEventListener('resize',schedule);
    source=current=observer=resize=null;
  }
  function update(){
    scheduled=0;
    if(!source || source!==ownBadge())return disconnect();
    const cards=[...document.querySelectorAll(card)].filter(visible);
    if(cards.length!==1 || !own(cards[0])){
      if(current || cards.length>1)return disconnect();
      if(performance.now()-opening<700) schedule();
      return;
    }
    if(current && current!==cards[0])return disconnect();
    if(!current){
      current=cards[0];clearTimeout(expiry);
      if(typeof ResizeObserver==='function'){
        resize=new ResizeObserver(schedule);
        resize.observe(current);
        const slot=current.querySelector('.seatalk-profile-panel-icons');
        if(slot)resize.observe(slot);
      }
    }
    const layout=mount.refresh(current);
    const button=current.querySelector('[data-spga-avatar-studio]');
    if(button && state.locale==='en'){
      button.title='Avatar workshop · Made locally';
      button.setAttribute('aria-label','Avatar workshop');
      button.textContent=layout==='full'?'✦ Studio':'✦';
    }
  }
  function schedule(){if(!scheduled && source)scheduled=requestAnimationFrame(update)}
  function watchClick(event){
    if(!event.isTrusted)return;
    if(current?.contains(event.target))return;
    const clicked=event.target?.closest?.('.seatalk-popover-wrapped-children');
    if(source)disconnect();
    if(!clicked)return;
    const badge=ownBadge();
    if(!badge || !clicked.contains(badge))return;
    source=badge;opening=performance.now();
    observer=new MutationObserver(changes=>{
      if(current && !current.isConnected)return disconnect();
      if(changes.some(change=>{
        if(change.target?.closest?.('[data-spga-avatar-studio]'))return false;
        if(current && (current===change.target || current.contains(change.target)))return true;
        return [...change.addedNodes,...change.removedNodes].some(n=>n.nodeType===1 && (n.matches(card)||n.querySelector(card)));
      }))schedule();
    });
    observer.observe(document.body,{childList:true,subtree:true});
    expiry=setTimeout(disconnect,3500);
    window.addEventListener('resize',schedule);schedule();
  }
  document.addEventListener('click',watchClick,true);
  window.addEventListener('spga:locale-change',schedule);
  window.addEventListener('spga:legacy-conflict',()=>{
    disconnect();
    document.removeEventListener('click',watchClick,true);
    window.removeEventListener('spga:locale-change',schedule);
    window.removeEventListener('pagehide',disconnect);
  },{once:true});
  window.addEventListener('pagehide',disconnect);
}

function studioGroupControls(){
  const area='.contact-chat-setting-drawer.ant-drawer-open:not(.hide)';
  const selector=area+' .chat-setting-group-wrapper .chat-setting-group-normal > .chat-setting-name-wrapper';
  const rows=[...document.querySelectorAll(selector)].filter(row=>{
    if(!row.isConnected || !row.getClientRects().length ||
       row.closest('[hidden],[inert],[aria-hidden="true"]') ||
       (row.checkVisibility && !row.checkVisibility({visibilityProperty:true})))return false;
    const box=row.getBoundingClientRect();
    return box.width>0 && box.height>0 && box.right>0 && box.bottom>0 &&
      box.top<innerHeight && box.left<innerWidth;
  });
  if(rows.length!==1)return null;
  const row=rows[0],drawer=row.closest(area);
  const only=(scope,query)=>{
    const nodes=scope?.querySelectorAll(query);
    return nodes?.length===1?nodes[0]:null;
  };
  const upload=only(row,':scope > .avatar-upload');
  const overlay=only(upload,'.avatar-overlay'),input=only(upload,'input[type=file]');
  const nameNode=only(row,'.chat-setting-name .username');
  const avatarElement=only(row,':scope > .common-avatar');
  const blocked='.ant-upload-disabled,[aria-disabled=true],[aria-hidden=true],[inert]';
  if(!overlay || overlay!==only(row,'.avatar-overlay') || !input || input.multiple ||
     input.matches(':disabled,[webkitdirectory],[directory]') || overlay.closest(blocked) ||
     input.closest(blocked) || upload.closest('[hidden]') || !avatarElement || !nameNode?.textContent?.trim())return null;
  return {row,drawer,upload,overlay,input,avatarElement,nameNode};
}


// The editable overlay itself appears only on hover. Keep the workshop
// beside the name row, outside the native file label and the rename target.
function watchGroupStudio(activate){
  const marker='data-spga-group-studio';
  let button,frame,stopped=false;
  const find=()=>studioGroupControls()?.row||null;
  const remove=()=>{button?.remove();button=null;};
  function update(){
    frame=0;
    if(stopped)return;
    const row=find();
    if(!row)return remove();
    if(button?.previousElementSibling!==row)remove();
    if(!button){
      if(row.nextElementSibling?.hasAttribute(marker))return;
      button=document.createElement('button');
      button.type='button';button.setAttribute(marker,'');button.setAttribute('aria-haspopup','dialog');
      button.style.cssText='box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:5px;min-height:28px;max-width:calc(100% - 52px);margin:0 0 0 52px;padding:3px 10px;border:1px solid #a6cff7;border-radius:7px;cursor:pointer;background:#e7f2ff;color:#145bb3;font:500 13px/20px -apple-system,system-ui,sans-serif';
      button.addEventListener('click',e=>{
        if(!e.isTrusted || e.currentTarget!==button || e.detail>1)return;
        e.preventDefault();e.stopPropagation();
        // React may replace a row in place, leaving our sibling button
        // mounted. Bind only when clicked and never reuse the old row.
        const current=find();
        if(!current || button.previousElementSibling!==current)return remove();
        if(state.requestPending || state.scanInProgress || avatarCheck.active || groupUI.pending || groupUI.dialog ||
           personalDialog || document.querySelector('#st-quick-stickers,#spga-avatar-workshop'))return;
        activate();
        openCollectionsWorkspace('group-workshop');
      });
      row.after(button);
    }
    const label=state.locale==='en'?'Group avatar workshop':'群头像工坊';
    if(button.title!==label){button.title=label;button.setAttribute('aria-label',label);}
    const text=state.locale==='en'?'✦ Avatar workshop':'✦ 头像工坊';
    if(button.textContent!==text)button.textContent=text;
  }
  const schedule=()=>{if(!stopped && !frame)frame=requestAnimationFrame(update);};
  const watch='.contact-chat-setting-drawer,.chat-setting-group-normal,.chat-setting-name-wrapper,.avatar-upload,.avatar-overlay,.chat-setting-name,.username';
  const observer=new MutationObserver(records=>{
    if(records.some(record=>{
      if(record.type==='attributes')return record.target.matches('.contact-chat-setting-drawer,.chat-setting-group-normal,.chat-setting-name-wrapper,.avatar-upload,.avatar-overlay,.avatar-upload *');
      if(record.target.nodeType===1 && record.target.closest('.chat-setting-name-wrapper'))return true;
      return [...record.addedNodes,...record.removedNodes].some(n=>n.nodeType===1 &&
        (n===button || n.matches(watch) || n.querySelector(watch)));
    }))schedule();
  });
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','disabled','aria-disabled','hidden','aria-hidden','inert','multiple','type']});
  const finished=e=>{if(e.target?.closest?.('.contact-chat-setting-drawer'))schedule();};
  // A drawer can restore its previous scroll position before the name
  // becomes visible. Avoid polling or scheduling work for chat scrolls.
  const onScroll=e=>{if(!button && !stopped)finished(e);};
  document.addEventListener('scroll',onScroll,{capture:true,passive:true});
  document.addEventListener('transitionend',finished,true);
  window.addEventListener('spga:locale-change',schedule);
  window.addEventListener('resize',schedule);
  window.addEventListener('pageshow',schedule);
  const stop=()=>{
    stopped=true;document.removeEventListener('transitionend',finished,true);
    document.removeEventListener('scroll',onScroll,true);
    window.removeEventListener('spga:locale-change',schedule);
    window.removeEventListener('resize',schedule);
    window.removeEventListener('pageshow',schedule);
    observer.disconnect();cancelAnimationFrame(frame);remove();
  };
  window.addEventListener('spga:legacy-conflict',stop,{once:true});
  window.addEventListener('pagehide',event=>{if(!event.persisted)stop();});
  schedule();
}

    watchOwnProfile(activate);
    watchGroupStudio(activate);
  }
// Use the browser's local calendar. A time-zone city approximates a hemisphere,
// not a location. Fixed offsets and unknown zones use northern seasons.
function southernZone(zone){
  if(typeof zone!=='string')return false;
  const [area,city]=zone.split('/');
  if(area==='Australia' || area==='Antarctica')return true;
  const south={
    Africa:'Blantyre Brazzaville Bujumbura Dar_es_Salaam Gaborone Harare Johannesburg Kigali Kinshasa Luanda Lubumbashi Lusaka Maputo Maseru Mbabane Nairobi Windhoek',
    America:'Araguaina Argentina Asuncion Bahia Belem Buenos_Aires Campo_Grande Catamarca Cordoba Coyhaique Cuiaba Eirunepe Fortaleza Guayaquil Jujuy La_Paz Lima Maceio Manaus Mendoza Montevideo Noronha Porto_Acre Porto_Velho Punta_Arenas Recife Rio_Branco Rosario Santarem Santiago Sao_Paulo',
    Asia:'Dili Jakarta Jayapura Makassar Pontianak Ujung_Pandang',
    Atlantic:'South_Georgia St_Helena Stanley',
    Indian:'Antananarivo Chagos Christmas Cocos Comoro Kerguelen Mahe Mauritius Mayotte Reunion',
    Pacific:'Apia Auckland Bougainville Chatham Easter Efate Enderbury Fakaofo Fiji Funafuti Galapagos Gambier Guadalcanal Kanton Marquesas Nauru Niue Norfolk Noumea Pago_Pago Pitcairn Port_Moresby Rarotonga Samoa Tahiti Tongatapu Wallis',
    Brazil:'Acre DeNoronha East West', Chile:'Continental EasterIsland'
  };
  return area==='NZ' || area==='NZ-CHAT' ||
    (Object.hasOwn(south,area) && south[area].split(' ').includes(city));
}
function localSeason(date,zone){
  if(zone===undefined){
    try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone;}catch(_){}
  }
  const quarter=Math.floor((date.getMonth()+1)/3);
  return ['winter','spring','summer','autumn'][(quarter+(southernZone(zone)?2:0))%4];
}
function scenePreference(value){
  // Older versions stored a single Christmas mode. Keep intentional choices
  // without ever rewriting them when a window opens or the date changes.
  if(value==='still')return {choice:'winter',still:true};
  if(value==='snow-after-2026')return {choice:'winter',still:false};
  const item=typeof value==='string' && /^(still:)?(auto|spring|summer|autumn|winter|newyear|off)$/.exec(value);
  return {choice:item?item[2]:'auto',still:!!item?.[1]};
}
function resolveScene(preference,date=new Date(Date.now()),zone){
  const scene=preference.choice==='auto'?localSeason(date,zone):preference.choice;
  const christmas=scene==='winter' && date.getMonth()===11;
  return {scene,hat:scene==='newyear'?'newyear':christmas?(preference.still?'still':'snow'):'off'};
}

// A decorative, inert layer. No changes to native layout or chat contents.
function installHolidayScene({getMode,saveMode,container='#root .home-main-window',onMode}){
  const html=document.documentElement;
  const choices=['auto','spring','summer','autumn','winter','newyear','off'];
  let saved,active,observer,pending=0,stopped=false,clock=0,unsaved=false;
  try{saved=getMode?.();}catch(_){}
  const preferenceState=scenePreference(saved);
  let mode,hat;
  const style=document.createElement('style');
  style.textContent="html[data-spga-christmas=\"snow\"],html[data-spga-christmas=\"still\"]{--spga-hat:url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%20-18%2096%20114%22%3E%0A%20%20%3Cg%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M10%2010Q19-22%2048-11Q61-9%2076%208L22%2031Q20%2014%2021%208L14%2015Z%22%20fill%3D%22%23e82139%22%20stroke%3D%22%23fff9ed%22%20stroke-width%3D%226%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M10%2010Q19-22%2048-11Q61-9%2076%208L22%2031Q20%2014%2021%208L14%2015Z%22%20fill%3D%22%23ec2336%22%20stroke%3D%22%23582335%22%20stroke-width%3D%222.8%22%2F%3E%0A%20%20%20%20%3Cpath%20fill%3D%22%23be112c%22%20d%3D%22M21%207Q32%200%2038%204Q25%205%2025%2017L22%2023Z%22%2F%3E%0A%20%20%20%20%3Cpath%20fill%3D%22none%22%20stroke%3D%22%23ff9382%22%20stroke-width%3D%223.7%22%20d%3D%22M34-7Q46-9%2056-1%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M15%2025C25%2011%2048-1%2071%201C81%202%2085%2013%2076%2016Q46%2016%2025%2037C18%2043%208%2034%2015%2025Z%22%20fill%3D%22%23fffbee%22%20stroke%3D%22%23492431%22%20stroke-width%3D%223%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M20%2031Q41%2010%2074%209%22%20fill%3D%22none%22%20stroke%3D%22white%22%20stroke-width%3D%225%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2211%22%20cy%3D%2212%22%20r%3D%229.2%22%20fill%3D%22%23fff8e9%22%20stroke%3D%22%23512b37%22%20stroke-width%3D%222.7%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%228%22%20cy%3D%2210%22%20r%3D%224.3%22%20fill%3D%22white%22%2F%3E%0A%20%20%3C%2Fg%3E%0A%3C%2Fsvg%3E\")}\nhtml[data-spga-christmas]:not([data-spga-christmas=\"off\"]) #spga-quick-toggle{position:relative;overflow:visible}\nhtml[data-spga-christmas]:not([data-spga-christmas=\"off\"]) #spga-quick-toggle::before{content:\"\";display:block;position:absolute;z-index:1;left:6.25%;top:-10.15625%;width:87.5%;height:103.90625%;pointer-events:none;background:var(--spga-hat) center/contain no-repeat}\n#spga-quick-toggle[data-update]::after{z-index:2}\n@media print{#spga-winter{display:none!important}}\nhtml[data-spga-christmas=\"newyear\"]{--spga-hat:url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%20-18%2096%20114%22%3E%0A%20%20%3Cg%20transform%3D%22rotate(-11%2045%2014)%22%20stroke%3D%22%235f3322%22%20stroke-width%3D%223%22%20stroke-linejoin%3D%22round%22%3E%0A%20%20%20%20%3Cpath%20d%3D%22M17%201L34%2010%2047-10%2059%209%2078-2%2071%2022%2024%2024Z%22%20stroke%3D%22%23fff9df%22%20stroke-width%3D%227%22%20fill%3D%22%23ffdc42%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M17%201L34%2010%2047-10%2059%209%2078-2%2071%2022%2024%2024Z%22%20fill%3D%22%23ffca33%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2221%22%20y%3D%2218%22%20width%3D%2254%22%20height%3D%228%22%20rx%3D%224%22%20fill%3D%22%23ffe779%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2217%22%20cy%3D%221%22%20r%3D%224%22%20fill%3D%22%23fff194%22%2F%3E%3Ccircle%20cx%3D%2247%22%20cy%3D%22-10%22%20r%3D%224.6%22%20fill%3D%22%23fff194%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2278%22%20cy%3D%22-2%22%20r%3D%224%22%20fill%3D%22%23fff194%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M47%203L53%209%2047%2015%2041%209Z%22%20stroke%3D%22%23ab2246%22%20stroke-width%3D%221.8%22%20fill%3D%22%23ff5051%22%2F%3E%0A%20%20%3C%2Fg%3E%0A%3C%2Fsvg%3E\")}\n";
  document.head.append(style);
  const root=document.createElement('div');
  root.id='spga-winter';root.inert=true;root.setAttribute('aria-hidden','true');
  root.style.cssText='position:fixed;inset:0;z-index:750;isolation:isolate;pointer-events:none!important;user-select:none;overflow:hidden;contain:strict';
  const shade=root.attachShadow({mode:'open'});
  shade.innerHTML="<style>\n:host,*{pointer-events:none!important;user-select:none!important}\n[hidden],:host([hidden]){display:none!important}\n.cap,.festoon{position:absolute;filter:drop-shadow(0 1px 1px #0c416429)}\n.field{position:absolute;inset:0;overflow:hidden}\ni{position:absolute;background:#fff;box-shadow:inset 0 -.45px .8px #cdeaff,0 0 1.8px #6997b8bf;top:-14px;border-radius:50%;animation:spga-fall linear infinite}\ni:nth-child(7n+1){box-shadow:none;background:transparent url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2016%2016%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M8%202V14M2.8%205L13.2%2011M2.8%2011L13.2%205M6.1%203.1L8%205L9.9%203.1M6.1%2012.9L8%2011L9.9%2012.9%22%20stroke%3D%22%23719cbd%22%20stroke-opacity%3D%22.73%22%20stroke-width%3D%223.1%22%2F%3E%3Cpath%20d%3D%22M8%202V14M2.8%205L13.2%2011M2.8%2011L13.2%205M6.1%203.1L8%205L9.9%203.1M6.1%2012.9L8%2011L9.9%2012.9%22%20stroke%3D%22white%22%20stroke-width%3D%221.65%22%2F%3E%3C%2Fsvg%3E\") center/contain no-repeat}\n@keyframes spga-fall{\n 0%{transform:translate3d(0,0,0)}\n 24%{transform:translate3d(var(--drift),25vh,0)}\n 52%{transform:translate3d(0,53vh,0)}\n 74%{transform:translate3d(calc(-.55 * var(--drift)),75vh,0)}\n 100%{transform:translate3d(0,calc(100vh + 29px),0)}\n}\n@media (prefers-reduced-motion:reduce){.field{display:none}i{animation:none}}\n@media print{.cap,.field{display:none}}\n</style>\n<div class=\"field\" hidden></div>\n<svg class=\"cap\" viewBox=\"0 0 1024 32\" preserveAspectRatio=\"none\" aria-hidden=\"true\">\n<defs><linearGradient id=\"ice\" x1=\"0\" x2=\"0\" y1=\"0\" y2=\"1\"><stop stop-color=\"#fff\"/><stop offset=\".67\" stop-color=\"#fbfdff\"/><stop offset=\"1\" stop-color=\"#cee7f8\"/></linearGradient></defs>\n<path d=\"M1 27Q5 15 24 16Q41 2 75 10Q90 4 106 12Q127 7 147 15Q158 20 188 17Q211 12 237 16Q252 14 277 19C324 24 329 7 366 12Q390 -3 430 8Q455 6 468 14C504 20 521 11 565 17Q606 24 642 16C670 11 690 16 717 13Q737 4 756 12Q773 12 788 16Q819 19 840 15Q855 7 878 11Q912 -2 939 10C951 14 954 9 969 14C1005 18 1011 12 1023 26Q1017 29 1001 28L976 28Q956 31 940 28L865 28Q852 27 842 29Q831 32 814 28L696 28Q670 26 649 29C625 33 615 26 589 28L505 28Q475 26 450 30Q431 33 410 28L361 28Q324 31 305 28L199 28Q172 25 156 29Q139 32 126 28L53 28Q30 27 16 29Q6 30 1 27Z\" fill=\"url(#ice)\" stroke=\"#aacbe0\" stroke-width=\".75\"/>\n<g fill=\"none\" stroke=\"#daebfb\" stroke-width=\"2\" stroke-linecap=\"round\"><path d=\"M21 20Q37 12 55 13M90 14Q107 16 115 20M359 17Q387 8 404 10M688 20Q715 17 724 20M887 13Q904 7 920 10\"/></g>\n<g fill=\"#fff\" stroke=\"#cfdfed\" stroke-width=\".7\"><circle cx=\"169\" cy=\"12\" r=\"3.2\"/><circle cx=\"178\" cy=\"8\" r=\"1.6\"/><circle cx=\"528\" cy=\"13\" r=\"2.2\"/><circle cx=\"863\" cy=\"7.5\" r=\"2.1\"/><circle cx=\"973\" cy=\"9.5\" r=\"3\"/></g>\n</svg>\n<svg class=\"festoon\" hidden viewBox=\"0 0 1024 32\" preserveAspectRatio=\"none\" aria-hidden=\"true\">\n <defs>\n   <pattern id=\"cord\" width=\"128\" height=\"32\" patternUnits=\"userSpaceOnUse\" viewBox=\"0 0 128 32\">\n     <path d=\"M0 4Q64 46 128 4\" fill=\"none\" stroke=\"#af5b28\" stroke-width=\"2.5\"/>\n     <path d=\"M0 3Q64 45 128 3\" fill=\"none\" stroke=\"#ffde72\" stroke-width=\"1.5\"/>\n     <g stroke=\"#e99032\" stroke-width=\"1\"><circle cx=\"32\" cy=\"20\" r=\"5\" fill=\"#ffdf66\"/>\n       <circle cx=\"96\" cy=\"20\" r=\"5\" fill=\"#ffdf66\"/><circle cx=\"64\" cy=\"25\" r=\"4\" fill=\"#ff4d4f\"/></g>\n     <path d=\"M0 0Q0 4 6 5Q1 6 0 11Q-1 6-6 5Q-1 5 0 0\" fill=\"#ffb632\"/>\n   </pattern>\n </defs>\n <rect width=\"1024\" height=\"32\" fill=\"url(#cord)\"/>\n</svg>\n<style>\n.terrace,.kite{position:absolute;pointer-events:none}\n.terrace{overflow:hidden}\n.terrace svg{display:none;position:absolute;bottom:0;height:100%;max-width:49%}\n.terrace .west{left:0}\n.terrace .east{right:0;transform:scaleX(-1)}\n:host([data-scene=spring]) .willow,:host([data-scene=summer]) .swell,:host([data-scene=autumn]) .grove{display:block}\n.kite{filter:drop-shadow(0 2px 3px #153c4f19);transform-origin:50% 29%}\n:host(:not([data-still])) .kite{animation:spga-hover 7s ease-in-out infinite alternate}\n:host([data-scene=spring]) i,:host([data-scene=summer]) i,:host([data-scene=autumn]) i{top:-32px;box-shadow:none;border-radius:0;background:none}\n:host([data-scene=spring]) i{animation-name:spga-breeze}\n:host([data-scene=spring]) i::before{\n  content:\"\";position:absolute;inset:33% 0;border-radius:100% 0;transform:rotate(-18deg);\n  background:linear-gradient(165deg,#79bd52 8%,#8fcf4e 46%,#eaffae 49%,#51ae78 58%,#328671);\n}\n:host([data-scene=spring]) i:nth-child(3n)::before{background:linear-gradient(165deg,#cfe45d 20%,#8abc40 47%,#eff7aa 49%,#62ba61 59%)}\n:host([data-scene=summer]) i{\n  top:100%;animation-name:spga-rise;border-radius:50%;border:1.2px solid #399fd08c;\n  background:radial-gradient(ellipse 16% 10% at 30% 21%,white 40%,transparent 90%),\n    radial-gradient(circle at 50% 42%,transparent 41%,#6fd9f566 60%,#91e9d8b0 70%,#fff 72%);\n  box-shadow:inset 1px 1px 3px #fff,0 1px 2px #429fce29\n}\n:host([data-scene=summer]) i:nth-child(3n){border-color:#2caba284}\n:host([data-scene=autumn]) i{\n  animation-name:spga-tumble;background:linear-gradient(70deg,#e25a29,#ffc33e);\n  clip-path:polygon(50% 0,59% 24%,74% 13%,69% 43%,82% 34%,83% 43%,100% 39%,93% 55%,99% 59%,72% 74%,78% 84%,52% 79%,52% 100%,46% 100%,48% 79%,20% 85%,25% 74%,0 57%,7% 53%,0 38%,17% 43%,17% 32%,31% 43%,26% 12%,41% 24%)\n}\n:host([data-scene=autumn]) i:nth-child(3n+1){background:linear-gradient(60deg,#c73026,#fb7340)}\n:host([data-scene=autumn]) i:nth-child(3n+2){background:linear-gradient(80deg,#ed8f18,#ffd76b)}\n:host([data-scene=autumn]) i::before{content:\"\";position:absolute;left:48%;top:21%;height:60%;width:5%;background:#fff8c08a}\n@keyframes spga-hover{\n  from{transform:translate(-2px,2px) rotate(-11deg)}\n  56%{transform:translate(5px,-8px) rotate(-4deg)}\n  to{transform:translate(-1px,-4px) rotate(-7deg)}\n}\n@keyframes spga-breeze{\n  0%{transform:translate3d(calc(-1 * var(--drift)),0,0) rotate(5deg)}\n  25%{transform:translate3d(calc(.18 * var(--drift)),23vh,0) rotate(88deg) rotateX(54deg)}\n  46%{transform:translate3d(0,47vh,0) rotate(-23deg) rotateX(6deg)}\n  67%{transform:translate3d(var(--drift),68vh,0) rotate(120deg) rotateX(28deg)}\n  84%{transform:translate3d(calc(.75 * var(--drift)),85vh,0) rotate(195deg) rotateX(59deg)}\n  100%{transform:translate3d(calc(1.5 * var(--drift)),calc(100vh + 64px),0) rotate(273deg)}\n}\n@keyframes spga-rise{\n  0%{transform:translate3d(0,0,0) scale(.68)}\n  27%{transform:translate3d(var(--drift),-26vh,0) scale(.82)}\n  57%{transform:translate3d(0,-59vh,0) scale(.89)}\n  85%{transform:translate3d(calc(-.65 * var(--drift)),-87vh,0)}\n  100%{transform:translate3d(0,calc(-100vh - 34px),0)}\n}\n@keyframes spga-tumble{\n  0%{transform:translate3d(0,0,0) rotate(10deg)}\n  20%{transform:translate3d(var(--drift),21vh,0) rotate(113deg) rotateY(60deg)}\n  44%{transform:translate3d(0,44vh,0) rotate(197deg) rotateY(160deg)}\n  72%{transform:translate3d(calc(-1 * var(--drift)),74vh,0) rotate(305deg) rotateY(210deg)}\n  100%{transform:translate3d(0,calc(100vh + 64px),0) rotate(396deg) rotateY(360deg)}\n}\n@media(prefers-reduced-motion:reduce){.kite,i{animation:none!important}}\n</style>\n<svg width=\"0\" height=\"0\" style=\"position:absolute\" aria-hidden=\"true\">\n <defs>\n  <g id=\"willow-spray\">\n   <path d=\"M0 43Q38 5 106 17T245 9M59 19Q89 12 116 4M110 17Q154 14 191 35\" stroke=\"#649352\" fill=\"none\" stroke-width=\"1.8\" stroke-linecap=\"round\"/>\n   <g fill=\"#70ba64\">\n    <path d=\"M8 35Q8 14 30 3Q23 23 8 35M43 23Q42 7 64 0Q59 13 43 23M76 16Q85 0 108 3Q98 10 76 16M112 18Q126 2 155 7Q142 16 112 18M171 19Q187 2 206 5Q195 16 171 19M215 15Q235 0 262 4Q244 12 215 15\"/>\n    <path d=\"M10 35Q25 25 49 39Q26 43 10 35M55 19Q78 14 96 36Q77 33 55 19M96 16Q117 19 137 40Q108 32 96 16M174 27Q196 24 211 40Q193 39 174 27M207 17Q227 16 248 31Q222 30 207 17\"/>\n   </g>\n   <path fill=\"#a4cf58\" d=\"M26 27Q53 24 67 40Q41 37 26 27M80 16Q97 16 111 29Q88 26 80 16M145 21Q165 21 177 39Q156 35 145 21M118 17Q141 6 168 12Q140 18 118 17M225 14Q250 13 265 23Q248 22 225 14\"/>\n  </g>\n  <g id=\"wave-crest\">\n   <path d=\"M0 44C22 43 31 1 66 7Q49 11 55 24C68 52 93 15 116 22C144 32 148 42 184 29Q200 22 223 33Q239 40 284 44\" fill=\"#8ce6db\"/>\n   <path d=\"M0 44Q21 38 35 21Q32 49 89 33T180 38Q217 34 251 44\" fill=\"#50b9e7\"/>\n   <path d=\"M4 41Q23 36 33 17Q48 2 66 7Q39 19 60 31Q76 39 99 26Q116 17 132 28\" stroke=\"white\" stroke-width=\"3\" fill=\"none\" stroke-linecap=\"round\"/>\n   <g fill=\"#60c4e7\" stroke=\"white\" stroke-width=\"1.5\"><circle cx=\"83\" cy=\"13\" r=\"6\"/><circle cx=\"96\" cy=\"5\" r=\"3\"/><circle cx=\"15\" cy=\"18\" r=\"4\"/><circle cx=\"153\" cy=\"19\" r=\"4\"/></g>\n   <path d=\"M211 5Q212 15 219 15Q212 15 211 24Q210 15 203 15Q210 15 211 5\" fill=\"#ffbf43\"/>\n  </g>\n  <path id=\"maple\" d=\"M0-15 3-8 7-10 5-2 10-6 10-3 15-4 12 2 15 3 5 8 7 11 1 9 0 15-1 15-1 9-8 11-6 8-15 3-12 1-15-4-10-3-10-6-5-2-7-10-3-8Z\"/>\n  <g id=\"maple-branch\">\n   <path d=\"M3 43Q59 15 136 28T249 24M52 29L77 9M100 25L138 11M145 29L174 16M23 35L31 18\" fill=\"none\" stroke=\"#b46839\" stroke-width=\"1.8\"/>\n   <use href=\"#maple\" transform=\"translate(26 20) rotate(-29) scale(1.2)\" fill=\"#f26d38\"/>\n   <use href=\"#maple\" transform=\"translate(74 12) rotate(27) scale(.83)\" fill=\"#f3ac2d\"/>\n   <use href=\"#maple\" transform=\"translate(61 30) rotate(-20) scale(.95)\" fill=\"#de4433\"/>\n   <use href=\"#maple\" transform=\"translate(102 28) rotate(32)\" fill=\"#ff9941\"/>\n   <use href=\"#maple\" transform=\"translate(132 13) rotate(12) scale(.86)\" fill=\"#ef6b36\"/>\n   <use href=\"#maple\" transform=\"translate(169 22) rotate(28) scale(1.15)\" fill=\"#e44839\"/>\n   <use href=\"#maple\" transform=\"translate(209 31) rotate(-20) scale(.8)\" fill=\"#ffc038\"/>\n   <use href=\"#maple\" transform=\"translate(247 22) rotate(55) scale(.64)\" fill=\"#f57c48\"/>\n  </g>\n </defs>\n</svg>\n<div class=\"terrace\" hidden>\n <svg class=\"willow west\" viewBox=\"0 0 268 44\"><use href=\"#willow-spray\"/></svg>\n <svg class=\"willow east\" viewBox=\"0 0 268 44\"><use href=\"#willow-spray\"/></svg>\n <svg class=\"swell west\" viewBox=\"0 0 288 44\"><use href=\"#wave-crest\"/></svg>\n <svg class=\"swell east\" viewBox=\"0 0 288 44\"><use href=\"#wave-crest\"/></svg>\n <svg class=\"grove west\" viewBox=\"0 0 265 44\"><use href=\"#maple-branch\"/></svg>\n <svg class=\"grove east\" viewBox=\"0 0 265 44\"><use href=\"#maple-branch\"/></svg>\n</div>\n<svg class=\"kite\" viewBox=\"0 0 108 168\" aria-hidden=\"true\" hidden>\n <g stroke-linecap=\"round\" stroke-linejoin=\"round\">\n  <path d=\"M57 54Q60 98 36 120Q15 139 5 165\" fill=\"none\" stroke=\"#728c87\" stroke-width=\".9\" opacity=\".56\"/>\n  <path d=\"M34 76Q46 96 22 104T16 141M75 77Q84 98 64 109T61 139\" fill=\"none\" stroke=\"#e46445\" stroke-width=\"2.5\"/>\n  <path d=\"m15 106 6-6 6 7-7 5Zm48 2 9-4-2 9-8 1Z\" fill=\"#ffd166\"/>\n  <path d=\"M54 21C44 1 35 20 40 32Q18 13 3 5Q2 42 27 53L14 61 37 65 30 88 54 70 79 88 71 65 94 61 81 53Q106 42 105 5Q81 16 68 32C73 20 64 1 54 21Z\" fill=\"#ffedc2\" stroke=\"#204a58\" stroke-width=\"2\"/>\n  <path d=\"M5 10Q9 38 30 48L43 39ZM103 10Q99 38 78 48L65 39Z\" fill=\"#218e8c\"/>\n  <path d=\"M10 20 31 34 18 26 36 38 31 42ZM98 20 77 34 90 26 72 38 77 42Z\" fill=\"#ffd165\"/>\n  <path d=\"M20 60 43 46Q54 67 65 46L88 60 67 63 76 81 54 66 32 81 41 63Z\" fill=\"#e84d39\"/>\n  <path d=\"M36 32Q54 48 72 32Q69 50 54 57Q39 50 36 32\" fill=\"#204a58\"/>\n  <circle cx=\"54\" cy=\"30\" r=\"14\" fill=\"#eb5339\" stroke=\"#254a54\" stroke-width=\"1.6\"/>\n  <path d=\"M43 26Q47 21 51 28Q49 37 43 33ZM65 26Q61 21 57 28Q59 37 65 33Z\" fill=\"#fff5c7\"/>\n  <g fill=\"#204a58\"><circle cx=\"48\" cy=\"29\" r=\"2.8\"/><circle cx=\"60\" cy=\"29\" r=\"2.8\"/></g>\n  <path d=\"m50 34 4-4 4 4-4 5Z\" fill=\"#ffce48\"/>\n  <circle cx=\"54\" cy=\"57\" r=\"6\" fill=\"#ffcc4e\" stroke=\"#fff3bb\" stroke-width=\"2\"/>\n </g>\n</svg>\n";
  const cap=shade.querySelector('.cap'),festoon=shade.querySelector('.festoon');
  const terrace=shade.querySelector('.terrace'),kite=shade.querySelector('.kite'),field=shade.querySelector('.field');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let particles='';
  function setCount(count){
    const key=mode+':'+count;
    if(key===particles)return;
    particles=key;
    const leaves=document.createDocumentFragment();
    let seed=13067;
    const next=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
    for(let i=0;i<count;i++){
      const flake=document.createElement('i');
      const left=100*((i+.45)*.61803398875%1);
      const near=i%7===0;
      const winter=mode==='winter',spring=mode==='spring',summer=mode==='summer';
      const r=winter?(near?9.5+next()*3:1.6+next()*2.05):
        summer?8+next()*17:spring?13+next()*11:10+next()*9;
      const duration=(winter?(near?14:22):summer?16:spring?17:19)+next()*11;
      const drift=winter?18+next()*39:summer?20+next()*28:spring?65+next()*75:38+next()*48;
      const opacity=winter?(near?.83:.36+next()*.42):.48+next()*.38;
      const sign=spring?1:i%2?-1:1;
      flake.style.cssText='left:'+left.toFixed(2)+'%;width:'+r.toFixed(1)+'px;height:'+r.toFixed(1)+'px;opacity:'+
        opacity.toFixed(2)+';--drift:'+(sign*drift).toFixed(1)+'px;animation-duration:'+duration.toFixed(2)+'s;animation-delay:-'+
        (next()*duration).toFixed(2)+'s';
      leaves.append(flake);
    }
    field.replaceChildren(leaves);
  }
  const size=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
  function update(){
    pending=0;if(stopped)return;
    const home=mode==='off' ? null : document.querySelector(container);
    if(active!==home || refreshObservers){
      active=home;observeFrame(home);
    }
    const r=home?.getBoundingClientRect();
    if(!home || mode==='off' || !r || r.width<250 || r.height<170 || r.bottom<=0 || r.right<=0 || r.top>=innerHeight || r.left>=innerWidth ||
       (home.checkVisibility && !home.checkVisibility({visibilityProperty:true,opacityProperty:true}))){
      root.remove();setCount(0);return;
    }
    if(!root.isConnected)document.body.append(root);
    const x=Math.round(r.left),y=Math.round(r.top);
    const width=Math.round(r.width),height=Math.round(r.height);
    // Most of the cap sits above the frame. At maximum zoom the top edge
    // becomes a 5px dusting so it cannot cover any native header action.
    const capHeight=Math.round(Math.min(30,Math.max(6,y+5),Math.max(15,width*.03)));
    root.dataset.scene=mode;
    cap.toggleAttribute('hidden',mode!=='winter');
    festoon.toggleAttribute('hidden',mode!=='newyear');
    terrace.hidden=!['spring','summer','autumn'].includes(mode) || y<9;
    const rim=mode==='newyear'?festoon:mode==='winter'?cap:terrace;
    const top=rim===terrace?Math.min(44,y+2):capHeight;
    rim.style.cssText='left:'+x+'px;top:'+Math.max(0,y-top+(rim===terrace?2:5))+'px;width:'+width+'px;height:'+top+'px';
    // A kite only uses spare space outside the chat. A side panel can occupy
    // the right margin, so prefer free space to the left of the home window.
    const room=Math.max(0,Math.min(108,x-26));
    kite.toggleAttribute('hidden',mode!=='spring'||room<48);
    kite.style.cssText='width:'+room+'px;left:'+Math.round((x-room)/2)+'px;top:'+Math.round(Math.max(14,y+height*.08))+'px';
    // A feathered mask lets the margins carry the color. Keep text legible
    // even when the chat fills the entire viewport.
    const safe='radial-gradient(ellipse '+Math.round(width*.77)+'px '+Math.round(height*.84)+'px at '+
      Math.round(r.left+width/2)+'px '+Math.round(r.top+height/2)+'px,#0002 0%,#0003 49%,#0007 70%,#000 99%)';
    field.style.maskImage=safe;field.style.webkitMaskImage=safe;
    const motion=mode!=='newyear' && !preferenceState.still && !reduced.matches && !document.hidden && !document.fullscreenElement;
    root.hidden=!!document.fullscreenElement || document.hidden;
    root.toggleAttribute('data-still',!motion);
    const pixels=innerWidth*innerHeight;
    const count=mode==='winter'?Math.max(26,Math.min(116,Math.round(pixels/14700))):
      Math.max(10,Math.min(50,Math.round(pixels/(mode==='summer'?32000:42000))));
    setCount(motion?count:0);
    field.hidden=!motion;
  }
  function schedule(){if(!stopped && !pending && (mode!=='off' || refreshObservers))pending=requestAnimationFrame(update);}
  function publish(){
    html.dataset.spgaChristmas=hat;
    html.dataset.spgaScene=mode;
    html.dataset.spgaSceneMode=preferenceState.choice;
    html.toggleAttribute('data-spga-scene-still',preferenceState.still);
    html.toggleAttribute('data-spga-scene-unsaved',unsaved);
    if(mode==='off' || preferenceState.still || reduced.matches){
      field.hidden=true;setCount(0);root.setAttribute('data-still','');
    }
    if(mode==='off')root.remove();
    onMode?.(mode,preferenceState);
    window.dispatchEvent(new Event('spga:winter-state'));
    schedule();
  }
  function checkClock(force=false){
    if(stopped)return;
    clearTimeout(clock);
    const now=new Date(Date.now());
    const next=resolveScene(preferenceState,now);
    // A single bounded timer covers midnight, daylight saving and a time-zone
    // change in a foreground tab. Background tabs resume on visibilitychange.
    if(!document.hidden && ['auto','winter'].includes(preferenceState.choice)){
      const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
      clock=setTimeout(checkClock,Math.max(1,Math.min(3600000,midnight-now)));
    }
    if(force!==true && mode===next.scene && hat===next.hat)return;
    mode=next.scene;hat=next.hat;refreshObservers=true;
    publish();
  }
  function select(next){
    if(stopped)return;
    if(next==='motion'){
      if(mode==='off' || mode==='newyear' || reduced.matches)return;
      preferenceState.still=!preferenceState.still;
    }else{
      if(!choices.includes(next) || next===preferenceState.choice)return;
      preferenceState.choice=next;
    }
    try{
      saveMode?.((preferenceState.still?'still:':'')+preferenceState.choice);
      unsaved=false;
    }catch(_){unsaved=true;}
    checkClock(true);
  }
  function preference(e){
    if(!e.isTrusted)return;
    const path=e.composedPath();
    const button=path.find(n=>n?.matches?.('button[data-spga-winter-mode]'));
    if(!button || button.disabled || !button.closest('dialog[open] [data-pane=general]:not([hidden])') ||
       button.getRootNode().host!==document.getElementById('st-favorites-curator'))return;
    select(button.dataset.spgaWinterMode);
  }
  const events=['resize','pageshow','spga:layout-change','scroll'];
  const docEvents=['visibilitychange','fullscreenchange'];
  for(const key of events)window.addEventListener(key,schedule,{passive:true});
  function visibility(){
    checkClock();
    // A background tab can suspend requestAnimationFrame before the next
    // callback. Stop the CSS animation while this event is still executing.
    if(document.hidden || document.fullscreenElement){
      root.hidden=true;field.hidden=true;setCount(0);
    }else schedule();
  }
  for(const key of docEvents)document.addEventListener(key,visibility);
  document.addEventListener('click',preference,true);
  window.addEventListener('focus',checkClock);
  window.addEventListener('pageshow',checkClock);
  function motionChanged(){
    publish();
  }
  reduced.addEventListener('change',motionChanged);
  window.visualViewport?.addEventListener('resize',schedule);
  // Once mounted, watch only the window and its ancestors. No mutation
  // records are allocated for messages, the composer or animated stickers.
  let refreshObservers=true;
  function observeFrame(home){
    refreshObservers=false;observer.disconnect();size?.disconnect();
    if(mode==='off')return;
    if(!home){
      observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','id']});
      return;
    }
    size?.observe(home);if(home.parentElement)size?.observe(home.parentElement);
    for(let node=home;node;node=node.parentElement){
      observer.observe(node,{childList:node!==home,attributes:true,
        attributeFilter:['style','class','hidden','id','data-spga-dock-kind']});
    }
  }
  observer=new MutationObserver(records=>{
    if(stopped || mode==='off')return;
    if(active){
      if(records.some(record=>record.type==='childList'))refreshObservers=true;
      schedule();return;
    }
    // Perform discovery only for nodes that could introduce the frame.
    for(const record of records){
      const nodes=record.type==='attributes'?[record.target]:record.addedNodes;
      for(const node of nodes){
        if(node.nodeType===1 && (node.matches(container) || node.querySelector(container))){
          schedule();return;
        }
      }
    }
  });
  const dispose=()=>{
    if(stopped)return;
    stopped=true;cancelAnimationFrame(pending);clearTimeout(clock);
    window.removeEventListener('focus',checkClock);
    window.removeEventListener('pageshow',checkClock);
    root.remove();style.remove();size?.disconnect();observer.disconnect();
    reduced.removeEventListener('change',motionChanged);
    for(const key of events)window.removeEventListener(key,schedule);
    for(const key of docEvents)document.removeEventListener(key,visibility);
    window.visualViewport?.removeEventListener('resize',schedule);
    document.removeEventListener('click',preference,true);
    window.removeEventListener('spga:legacy-conflict',dispose);
    window.removeEventListener('pagehide',pageLeaving);
    delete html.dataset.spgaChristmas;
    delete html.dataset.spgaScene;
    delete html.dataset.spgaSceneMode;
    delete html.dataset.spgaSceneStill;
    delete html.dataset.spgaSceneUnsaved;
  };
  window.addEventListener('spga:legacy-conflict',dispose,{once:true});
  function pageLeaving(e){if(!e.persisted)dispose();}
  window.addEventListener('pagehide',pageLeaving);
  checkClock(true);
  return {select,dispose};
}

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
    root.innerHTML = "<style>\n:host{all:initial;color-scheme:light}\n*{box-sizing:border-box}\ndialog{position:fixed;inset:0;margin:auto;padding:0;border:0;width:min(378px,calc(100vw - 28px));max-width:none;max-height:calc(100vh - 24px);overflow:auto;overscroll-behavior:contain;border-radius:25px;text-align:center;background:#fffaf0;color:#153e3c;box-shadow:0 26px 84px #051b3457,0 4px 20px #0d30402b;font:15px/1.55 system-ui,-apple-system,\"PingFang SC\",\"Microsoft YaHei\",sans-serif}\ndialog::backdrop{background:#092f4380;backdrop-filter:blur(3px)}\n.card{position:relative;isolation:isolate;overflow:hidden}\n.scene{position:relative;width:100%;aspect-ratio:378/222;overflow:hidden;background:radial-gradient(ellipse at 50% 78%,#79c9ba 0%,#238180 45%,#0a525c 77%,#093f50 100%)}\n.land,.flurries,.lights{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none}\n.seal{position:absolute;left:50%;height:86%;bottom:2.4%;transform:translateX(-50%);transform-origin:50% 93%}\n.seal svg{display:block;height:100%;width:auto;filter:drop-shadow(0 4px 0 #083a3f19)}\n.flurries i{position:absolute;top:-8px;left:50%;width:var(--r);height:var(--r);border-radius:50%;background:#fff;opacity:.84;box-shadow:0 0 4px #effffd80}\n.glint{transform-box:fill-box;transform-origin:center}\nsection{padding:2px 25px 21px;background:#fffaf0}\nh2{margin:0;color:#144840;line-height:1.33;letter-spacing:1px;font-size:31px;font-weight:850;text-wrap:balance}\n:lang(en) h2{font:700 clamp(24px,8.4vw,34px)/1.28 Georgia,\"Times New Roman\",serif;letter-spacing:-1px}\np{color:#48615b;margin:9px auto 17px;max-width:285px;font-size:15px;line-height:1.65;text-wrap:balance}\n:lang(zh) p{max-width:18em}\nh2:lang(zh){text-indent:.46em}\nbutton{cursor:pointer;border:none;font:inherit;display:inline-flex;align-items:center;justify-content:center;user-select:none;color:white;touch-action:manipulation}\nbutton:focus-visible{outline:2px solid #187866;outline-offset:5px}\n.accept{background:#c82f3e;box-shadow:0 3px 0 #961d2d;padding:10px 26px;min-width:178px;gap:8px;border-radius:14px;font-size:16px;font-weight:700}\n.accept:hover{background:#b62031}\n.accept:active{transform:translateY(2px);box-shadow:0 1px 0 #961d2d}\n.close{position:absolute;right:12px;top:12px;width:32px;height:32px;border-radius:50%;background:#043844bc;border:1px solid #fff9}\n.close:hover{background:#992f3c}\n.close:focus-visible{outline-color:white}\n.signature{font-size:12px;line-height:18px;letter-spacing:.2px;color:#5d7068;margin-top:17px}\n.card:after{display:block;content:\"\";height:8px;background:repeating-linear-gradient(-55deg,#c82f3e 0 9px,#fffaf0 9px 16px,#177262 16px 25px,#fffaf0 25px 32px)}\n@media(prefers-reduced-motion:no-preference){\n  dialog[open]:not(.still){animation:unfold .4s cubic-bezier(.2,.83,.28,1.06) both}\n  dialog:not(.still) .seal{animation:hug .82s .08s cubic-bezier(.2,.9,.35,1) both}\n  dialog:not(.still) .flurries i{animation-name:drift;animation-iteration-count:infinite;animation-timing-function:linear}\n  dialog:not(.still) .glint{animation:twinkle 2.7s ease-in-out infinite alternate}\n  dialog:not(.still) .glint:nth-child(even){animation-delay:-2.4s}\n}\n@keyframes unfold{from{opacity:0;transform:scale(.93) translateY(12px)}to{opacity:1;transform:none}}\n@keyframes hug{0%{transform:translate(-50%,16%) scale(.84) rotate(-6deg)}62%{transform:translate(-50%,-3%) scale(1.03) rotate(3deg)}100%{transform:translateX(-50%)}}\n@keyframes drift{0%{transform:translate(0,0);opacity:0}13%{opacity:.85}55%{transform:translate(13px,122px)}93%{opacity:.75}100%{transform:translate(-4px,230px);opacity:0}}\n@keyframes twinkle{0%{opacity:.43;transform:scale(.7)}55%,100%{opacity:1;transform:scale(1.04)}}\n@media(max-height:465px){.scene{height:clamp(80px,calc(100vh - 224px),153px);aspect-ratio:auto}section{padding-bottom:12px}p{font-size:14px;margin:4px auto 10px}.signature{margin-top:10px}h2,:lang(en) h2{font-size:24px}}\n@media(max-width:330px){section{padding-inline:16px}h2{font-size:26px}p{font-size:14px}}\n@media(forced-colors:active){button{border:1px solid ButtonText}}\n.new-sky{position:absolute;inset:0;display:none;width:100%;height:100%}\n.newyear .land{opacity:0}\n.newyear .new-sky,.newyear .regalia{display:block}\n.newyear .santa{display:none}\n.newyear .scene{background:radial-gradient(ellipse at 55% 86%,#ff9b77 0%,#a05693 27%,#4b3e95 53%,#191a50 89%)}\n.newyear .flurries i{background:#ffdc76;box-shadow:none;height:calc(var(--r) * 1.9);border-radius:1px}\n.newyear .flurries i:nth-child(3n){background:#ff788b}\n.newyear .flurries i:nth-child(3n+1){background:#75ece5}\n.newyear .burst{transform-origin:center;transform-box:fill-box}\n.newyear .seal{height:91%}\n.newyear .close{background:#171853a1}\n.newyear h2{color:#2e295c}\n.newyear:lang(zh) p{white-space:pre-line;text-wrap:wrap}\n.newyear p,.newyear .signature{color:#61567e}\n.newyear .card:after{background:repeating-linear-gradient(-55deg,#2e2a6a 0 11px,#ffdd86 11px 15px,#c93451 15px 26px,#ffdd86 26px 30px)}\n@media(prefers-reduced-motion:no-preference){\n  .newyear:not(.still) .burst{animation:burst 2.8s ease-out infinite}\n  .newyear:not(.still) .late{animation-delay:-1.3s}\n  .newyear:not(.still) .last{animation-delay:-2s}\n}\n@keyframes burst{0%{transform:scale(.12);opacity:0}12%{opacity:1}48%{transform:scale(.94);opacity:.98}84%,100%{transform:scale(1.13) translateY(8px);opacity:0}}\n</style>\n<dialog aria-labelledby=\"wish\" aria-describedby=\"note\">\n  <div class=\"card\">\n    <div class=\"scene\" aria-hidden=\"true\">\n      <svg class=\"land\" viewBox=\"0 0 378 222\" preserveAspectRatio=\"none\" fill=\"none\">\n        <defs>\n          <g id=\"fir\">\n            <path d=\"M0 0L-19 34L-12 33L-28 57L-19 56L-38 86Q-11 94 0 89Q19 95 38 86L20 56L28 57L12 33L19 34Z\" fill=\"#14645e\"/>\n            <path d=\"M0 0L-20 34Q-11 39 -5 32Q3 40 10 33Q16 37 21 34Z M-14 39L-29 57Q-17 65 -8 55Q0 66 12 55Q22 64 29 57L15 38Q4 52 -14 39 M-22 62L-39 86Q-29 96 -15 86Q-1 98 9 86Q19 94 25 87Q33 93 39 86L22 62Q16 73 5 68Q-5 77 -22 62\" fill=\"#e1f6ef\"/>\n            <path d=\"M-13 24L0 1L4 10L-3 20L-3 16Z\" fill=\"white\"/>\n          </g>\n          <path id=\"star\" d=\"M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10\" fill=\"#ffe99a\"/>\n        </defs>\n        <path d=\"M0 137L42 99L79 139L111 103L155 151L212 128L271 92L305 132L341 105L378 130V222H0Z\" fill=\"#80c5bb\" opacity=\".55\"/>\n        <path d=\"M0 145Q45 130 105 166Q202 198 288 150Q330 133 378 139V222H0Z\" fill=\"#daece2\"/>\n        <g opacity=\".72\"><use href=\"#fir\" transform=\"translate(79 106) scale(.71)\"/><use href=\"#fir\" transform=\"translate(283 116) scale(.6)\"/></g>\n        <use href=\"#fir\" transform=\"translate(31 68) scale(1.27)\"/><use href=\"#fir\" transform=\"translate(350 81) scale(1.1)\"/>\n        <use href=\"#fir\" transform=\"translate(74 135) scale(.58)\"/><use href=\"#fir\" transform=\"translate(309 112) scale(.86)\"/>\n        <path d=\"M-10 162Q41 168 79 184Q167 209 260 183Q321 151 398 163V226H-10Z\" fill=\"#cce8e2\"/>\n        <path d=\"M-10 172Q61 169 124 191Q217 208 285 179Q340 160 389 170V226H-10Z\" fill=\"#fffaf0\"/>\n        <ellipse cx=\"189\" cy=\"210\" rx=\"73\" ry=\"7\" fill=\"#e5e5cd\"/>\n        <g fill=\"#e0fbf6\"><circle cx=\"18\" cy=\"28\" r=\"1.7\"/><circle cx=\"124\" cy=\"25\" r=\"2.1\"/><circle cx=\"59\" cy=\"73\" r=\"1.7\"/><circle cx=\"198\" cy=\"19\" r=\"1.4\"/><circle cx=\"288\" cy=\"40\" r=\"1.7\"/><circle cx=\"160\" cy=\"55\" r=\"1.6\"/><circle cx=\"265\" cy=\"100\" r=\"1.5\"/><circle cx=\"335\" cy=\"57\" r=\"1.6\"/><circle cx=\"95\" cy=\"111\" r=\"2\"/></g>\n        <path d=\"M-1 3Q72 66 151-5M220-6Q286 47 378 4\" stroke=\"#0c464b\" stroke-width=\"2\"/>\n        <g fill=\"#ffdf8f\" stroke=\"#f7ae58\" stroke-width=\".7\">\n          <ellipse cx=\"18\" cy=\"21\" rx=\"3.2\" ry=\"5\"/><ellipse cx=\"66\" cy=\"36\" rx=\"3.7\" ry=\"5.5\"/><ellipse cx=\"115\" cy=\"24\" rx=\"3.4\" ry=\"5\"/>\n          <ellipse cx=\"249\" cy=\"14\" rx=\"3.3\" ry=\"5\"/><ellipse cx=\"296\" cy=\"23\" rx=\"3.8\" ry=\"5.6\"/>\n          <g fill=\"#ff8377\" stroke=\"#ff9e88\"><ellipse cx=\"41\" cy=\"31\" rx=\"3.5\" ry=\"5\"/><ellipse cx=\"92\" cy=\"33\" rx=\"3.4\" ry=\"5\"/><ellipse cx=\"271\" cy=\"21\" rx=\"3.3\" ry=\"5\"/><ellipse cx=\"319\" cy=\"23\" rx=\"3.4\" ry=\"5\"/></g>\n        </g>\n      </svg>\n      <svg class=\"new-sky\" viewBox=\"0 0 378 222\" preserveAspectRatio=\"none\" fill=\"none\" aria-hidden=\"true\">\n        <defs>\n          <g id=\"burst\" stroke-linecap=\"round\">\n            <path stroke=\"#ffda77\" stroke-width=\"2.9\" d=\"M0 -9V-38M0 9V38M9 0H38M-9 0H-38M6 6L27 27M-6 6L-27 27M6-6L27-27M-6-6L-27-27\"/>\n            <path stroke=\"#ffa078\" stroke-width=\"3\" d=\"M6-15L12-29M15-6L29-12M15 6L29 12M6 15L12 29M-6 15L-12 29M-15 6L-29 12M-15-6L-29-12M-6-15L-12-29\"/>\n            <circle r=\"44\" stroke=\"#fff0a8\" stroke-dasharray=\".2 17.08\" stroke-width=\"3.3\"/>\n          </g>\n        </defs>\n        <path d=\"M0 146L45 128L80 138L135 124L193 161L280 148L349 116L378 132V222H0Z\" fill=\"#464379\"/>\n        <path d=\"M0 177V145H20V119H42V163H56V138H78V155H91V134H110V163H149V190H198V170H256V136H268V113L278 99L288 113V152H307V126H326V141H344V102H371V136H378V221H0\" fill=\"#28275e\"/>\n        <path stroke=\"#ffd984\" stroke-width=\"3\" stroke-dasharray=\"4 4\" d=\"M24 126H40M24 134H40M24 142H40M58 147H74M58 155H74M269 121H288M269 129H288M269 137H288M310 135H325M349 110H368M349 118H368M349 126H368M349 134H368\"/>\n        <g transform=\"translate(64 71)\"><use class=\"burst\" href=\"#burst\"/></g>\n        <g transform=\"translate(293 58) scale(.78)\"><use class=\"burst late\" href=\"#burst\"/></g>\n        <g transform=\"translate(338 96) scale(.5)\"><use class=\"burst last\" href=\"#burst\"/></g>\n        <path d=\"M-5 162Q189 204 383 162V223H-5Z\" fill=\"#e9a655\"/>\n        <path d=\"M-5 167Q189 209 383 167V223H-5Z\" fill=\"#fffaf0\"/>\n        <ellipse cx=\"189\" cy=\"209\" rx=\"77\" ry=\"6\" fill=\"#f0e1cc\"/>\n      </svg>\n      <div class=\"flurries\"></div>\n      <div class=\"seal\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 850\" width=\"1200\" height=\"1275\" fill=\"none\" stroke=\"#422a2a\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n  <defs>\n    <radialGradient id=\"fur\" cx=\".43\" cy=\".28\" r=\".79\"><stop stop-color=\"#fffef5\"/><stop offset=\".73\" stop-color=\"#fff5df\"/><stop offset=\"1\" stop-color=\"#edcfb8\"/></radialGradient>\n    <linearGradient id=\"cap\" x2=\".9\" y2=\".6\"><stop stop-color=\"#ff6553\"/><stop offset=\".7\" stop-color=\"#e83b32\"/><stop offset=\"1\" stop-color=\"#a5152d\"/></linearGradient>\n    <linearGradient id=\"scarf\" x2=\".84\" y2=\".6\"><stop stop-color=\"#85d9ad\"/><stop offset=\".68\" stop-color=\"#40b692\"/><stop offset=\"1\" stop-color=\"#179078\"/></linearGradient>\n    <linearGradient id=\"gold\" x1=\".2\" y1=\"0\" x2=\".65\" y2=\"1\"><stop stop-color=\"#fff1a9\"/><stop offset=\".45\" stop-color=\"#ffcf53\"/><stop offset=\"1\" stop-color=\"#f99736\"/></linearGradient>\n    <g id=\"eye\">\n      <ellipse cy=\"0\" rx=\"23\" ry=\"30\" fill=\"#352126\" stroke=\"none\"/>\n      <ellipse cx=\"2\" cy=\"15\" rx=\"14\" ry=\"9\" fill=\"#7a4336\" stroke=\"none\"/>\n      <circle cx=\"-7\" cy=\"-10\" r=\"8.5\" fill=\"white\" stroke=\"none\"/><circle cx=\"9\" cy=\"5\" r=\"4\" fill=\"#fff6cd\" stroke=\"none\"/>\n    </g>\n    <g id=\"sparkle\" fill=\"#ffe39c\" stroke=\"none\"><path d=\"M0-25Q3-3 19 0Q3 3 0 25Q-3 3-19 0Q-3-3 0-25Z\"/></g>\n  </defs>\n  <path d=\"M222 760C166 676 222 544 278 481L535 471C589 499 661 635 592 760C543 853 278 853 222 760Z\" fill=\"url(#fur)\"/>\n  <path d=\"M553 553Q642 578 690 680L607 706L540 590Z\" fill=\"#329c80\"/>\n  <path d=\"M565 588Q618 634 638 682M597 593Q641 637 664 677\" stroke=\"#7ee0b1\" stroke-width=\"10\"/>\n  <path d=\"M619 703l4 17m18-23 6 18m16-25 7 18m14-24 8 15\" stroke=\"#fff2cd\" stroke-width=\"11\"/>\n  <path d=\"M214 453C143 503 206 593 353 604C514 616 646 552 592 461Z\" fill=\"url(#scarf)\"/>\n  <path d=\"M238 479C179 550 294 590 391 582C495 578 561 543 575 513\" stroke=\"#b6f1ce\" stroke-width=\"11\"/>\n  <path d=\"M249 520l-10 24m51-9-8 25m48-16-2 23m46-21 1 24m43-26 4 21m42-29 5 22m35-33 7 21m31-32 7 16\" stroke-width=\"8\" stroke=\"#197766\"/>\n  <g transform=\"rotate(-6 400 374)\">\n    <path d=\"M159 395C151 247 233 149 397 146C553 144 635 244 641 384C661 505 527 553 402 555C248 558 136 496 159 395Z\" fill=\"url(#fur)\"/>\n    <path d=\"M176 369Q178 253 290 218Q281 281 186 312M625 392Q632 306 592 250Q542 269 625 392\" stroke=\"none\" fill=\"#f3d7bd\" opacity=\".6\"/>\n    <ellipse cx=\"257\" cy=\"417\" rx=\"48\" ry=\"29\" fill=\"#ffa38e\" opacity=\".82\" stroke=\"none\"/>\n    <ellipse cx=\"542\" cy=\"417\" rx=\"48\" ry=\"29\" fill=\"#ffa38e\" opacity=\".82\" stroke=\"none\"/>\n    <path d=\"M230 421l8-11m9 14 9-13m267 12 9-13m8 14 9-13\" stroke=\"#ffdfc2\" stroke-width=\"5\"/>\n    <use href=\"#eye\" x=\"310\" y=\"376\"/><use href=\"#eye\" x=\"490\" y=\"376\"/>\n    <path d=\"M293 322q13-10 30-7m152 0q13-3 26 7\" stroke=\"#714839\" stroke-width=\"7\"/>\n    <ellipse cx=\"400\" cy=\"428\" rx=\"75\" ry=\"56\" fill=\"#fffef6\" stroke=\"none\"/>\n    <path d=\"M362 417Q398 408 438 417C429 499 374 498 362 417Z\" fill=\"#612739\" stroke-width=\"7\"/>\n    <path d=\"M374 452Q401 429 427 451C412 490 389 490 374 452Z\" fill=\"#ff9685\" stroke-width=\"5\"/>\n    <path d=\"M335 408Q360 435 400 399Q436 432 465 408\" fill=\"#fffef6\" stroke-width=\"8\"/>\n    <path d=\"M384 388C385 374 416 374 417 387C417 398 403 404 400 404C395 404 383 397 384 388Z\" stroke=\"none\" fill=\"#382527\"/>\n    <path d=\"M194 412l-64-12m65 38-73 9m85 13-50 26m447-74 63-12m-62 38 72 9m-83 13 50 26\" stroke-width=\"7\"/>\n    <g class=\"santa\">\n    <path d=\"M173 290C182 169 262 64 391 64C544 64 661 146 652 238Q617 272 566 201L601 285Z\" fill=\"url(#cap)\"/>\n    <path d=\"M529 159Q562 164 584 221L596 253L516 225Q510 180 529 159Z\" stroke=\"none\" fill=\"#a71d28\"/>\n    <path d=\"M530 154Q584 162 603 233\" stroke-width=\"8\"/>\n    <path d=\"M257 174Q303 103 402 105M238 203l4-9\" stroke=\"#ff9580\" stroke-width=\"13\"/>\n    <path d=\"M280 191l13 11 11-14m36-31 13 11 11-14m59-14 13 12 11-13m33 28 9 12 13-10\" stroke-width=\"8\" stroke=\"#ffe1b2\" opacity=\".85\"/>\n    <path d=\"M138 264C126 232 173 213 211 210C230 186 274 180 302 187C331 163 382 168 405 175C446 160 487 169 506 182C556 177 576 194 582 203C641 199 670 252 645 278C657 321 611 340 578 319C521 325 492 298 489 299C457 310 428 302 406 295C376 309 334 304 314 299C282 319 247 310 232 313C184 349 120 321 138 264Z\" fill=\"url(#fur)\"/>\n    <path d=\"M166 263q0-18 27-22m64-10 10-3m133-20q23-11 48-5m144 27q16 0 24 17\" stroke=\"#fff\" stroke-width=\"13\"/>\n    <path d=\"M645 194C677 176 710 197 709 222C741 241 719 278 698 282C690 313 640 308 631 289C597 292 582 241 607 226C600 200 631 186 645 194Z\" fill=\"url(#fur)\"/>\n    <path d=\"M630 220q14-13 24-10\" stroke=\"#fff\" stroke-width=\"10\"/>\n    <g transform=\"translate(524 242) rotate(10)\">\n      <path fill=\"#379471\" d=\"M-7-2Q-15-46 25-43Q33-13 4 4M4 1Q40-29 52 2Q38 26 3 12Z\" stroke-width=\"6\"/>\n      <circle cx=\"-11\" cy=\"8\" r=\"15\" fill=\"#ee443c\" stroke-width=\"6\"/><circle cx=\"14\" cy=\"20\" r=\"14\" fill=\"#df3634\" stroke-width=\"6\"/>\n    </g>\n    </g>\n    <g class=\"regalia\" display=\"none\" transform=\"translate(392 156) rotate(-5)\">\n      <path d=\"M-156-28L-77 12 0-102 77 12 156-28 124 76Q0 43-124 76Z\" fill=\"url(#gold)\" stroke-width=\"12\"/>\n      <path d=\"M-124 57Q0 22 124 57\" stroke=\"#fff1a7\" stroke-width=\"12\"/>\n      <circle cx=\"-156\" cy=\"-30\" r=\"21\" fill=\"url(#gold)\"/><circle cy=\"-100\" r=\"22\" fill=\"url(#gold)\"/><circle cx=\"156\" cy=\"-30\" r=\"21\" fill=\"url(#gold)\"/>\n      <path d=\"M0-51L34-9 0 31-34-9Z\" fill=\"#fc5060\" stroke=\"#9b2636\"/>\n      <path d=\"M-10-13L1-26\" stroke=\"#ffcfcb\" stroke-width=\"9\"/>\n      <circle cx=\"-89\" cy=\"24\" r=\"12\" fill=\"#5ee0bd\" stroke-width=\"7\"/><circle cx=\"89\" cy=\"24\" r=\"12\" fill=\"#5ee0bd\" stroke-width=\"7\"/>\n      <path d=\"M-116 85Q-3 50 116 85\" stroke-width=\"36\" stroke=\"#402527\"/>\n      <path d=\"M-116 85Q-3 50 116 85\" stroke-width=\"18\" stroke=\"#ffce52\"/>\n    </g>\n  </g>\n  <path d=\"M374 572Q400 522 426 572L450 613L502 622Q553 628 514 667L477 702L483 752Q488 797 449 776L400 753L351 776Q312 797 317 752L323 702L286 667Q247 628 298 622L350 613Z\" fill=\"url(#gold)\" stroke-width=\"8\"/>\n  <path d=\"M297 647l66-14 29-51\" stroke=\"#fff5c9\" stroke-width=\"12\"/>\n  <path d=\"M371 669v10m58-10v10m-37 3q8 11 16 0\" stroke-width=\"7\"/>\n  <path d=\"M193 586C117 703 275 781 329 697C347 658 290 607 238 632\" fill=\"url(#fur)\"/>\n  <path d=\"M605 586C688 708 526 775 477 697C450 656 524 605 560 630\" fill=\"url(#fur)\"/>\n  <path d=\"M286 687l9-10m-43-6 10-11m251 27-9-10m45-6-11-11\" stroke=\"#b98269\" stroke-width=\"6\"/>\n  <path d=\"M232 731Q197 723 175 754C157 779 191 818 237 823C293 830 324 800 290 759Q271 736 232 731Z\" fill=\"url(#fur)\"/>\n  <path d=\"M568 731Q603 723 625 754C643 779 609 818 563 823C507 830 476 800 510 759Q529 736 568 731Z\" fill=\"url(#fur)\"/>\n  <path d=\"M213 748l-8 11m38-5-5 12m350-18 8 11m-38-5 5 12\" stroke=\"#be8367\" stroke-width=\"6\"/>\n  <use href=\"#sparkle\" x=\"151\" y=\"569\"/><use href=\"#sparkle\" x=\"653\" y=\"436\"/>\n</svg></div>\n      <svg class=\"lights\" viewBox=\"0 0 378 222\" preserveAspectRatio=\"none\">\n        <use href=\"#star\" class=\"glint\" x=\"86\" y=\"75\"/><use href=\"#star\" class=\"glint\" x=\"293\" y=\"64\"/>\n        <use href=\"#star\" class=\"glint\" x=\"118\" y=\"150\"/><use href=\"#star\" class=\"glint\" x=\"262\" y=\"137\"/>\n        <use href=\"#star\" class=\"glint\" x=\"31\" y=\"65\"/><use href=\"#star\" class=\"glint\" x=\"350\" y=\"78\"/>\n      </svg>\n    </div>\n    <section>\n      <h2 id=\"wish\"></h2><p id=\"note\"></p>\n      <button type=\"button\" class=\"accept\" autofocus><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"8\" width=\"18\" height=\"5\" rx=\"1.4\"/><path d=\"M5 13v8h14v-8M12 8v13M12 8C3 9 4 2 7 2q3 0 5 6C21 9 20 2 17 2q-3 0-5 6\"/></svg><span></span></button>\n      <div class=\"signature\"></div>\n    </section>\n    <button type=\"button\" class=\"close\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 20 20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" aria-hidden=\"true\"><path d=\"M5 5L15 15M15 5L5 15\"/></svg></button>\n  </div>\n</dialog>\n";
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

  function setHelperLocale(locale) {
    if (locale !== "zh" && locale !== "en") return;
    state.locale = locale;
    saveState();
    if (document.getElementById(PANEL_ID)?.classList.contains("spga-open")) renderPanel();
    window.dispatchEvent(new CustomEvent("spga:locale-change", {detail:locale}));
  }
  if (typeof window !== "undefined") window.addEventListener("spga:locale-request", event => setHelperLocale(event.detail));
  function startHelperLayout() {
    try {
      if (typeof unsafeWindow !== "undefined" && typeof unsafeWindow.Function === "function") {
        unsafeWindow.Function(`return (${installHelperLayout.toString()})();`)();
      }
    } catch (_) { /* Keep the ordinary floating helper if layout setup is unavailable. */ }
  }
  function init() {
    readSavedState();
    if (!claimHelperPage()) return;
    window.addEventListener('spga:workshop-step',event=>workshopDiagnostics.receive(event.detail));
    window.visualViewport?.addEventListener("resize", positionPanelNearToggle);
    window.visualViewport?.addEventListener("scroll", positionPanelNearToggle);
    window.addEventListener('spga:collections-back', openAvatarPanel);
    window.addEventListener('spga:avatar-diagnostics',()=>{
      if(state.scanInProgress || state.requestPending || avatarCheck.active || groupUI.pending || personalDialog || groupUI.dialog)return;
      state.diagnosticsOpen=true;
      openAvatarPanel();
      document.querySelector('.spga-open .spga-disclosure-status > summary')?.focus();
    });
    window.addEventListener('spga:version-status',()=>{
      const bar=document.querySelector('.spga-open .st-topbar');
      if(bar?.querySelector('.st-version'))paintHelperHeader(bar,state.locale);
    });
    injectStyles();
    createPanel({ renderContents: false });
    const panel = document.getElementById(PANEL_ID);
    panel.dataset.helperVersion=SCRIPT_VERSION;
    window.addEventListener('spga:skip-release', () => {
      const version=panel.dataset.update;
      if (!stableVersion(version)) return;
      try {
        if (readCheck()?.version !== version || !newerStableRelease(version,SCRIPT_VERSION)) return;
        GM_setValue(UPDATE_SKIP_KEY,version);
        publishVersionState();
      } catch (_) {}
    });
    window.addEventListener('spga:legacy-conflict', () => {
      panel.classList.remove('spga-open');
      window.removeEventListener('spga:collections-back',openAvatarPanel);
    });
    let activated = false;
    const activateHelper = () => {
      if (!activated) {
        installPersonalSettingsBridge();
        startHelperLayout();
        bindPanelEvents();
        activated = true;
      }
    };
    installStudioProfile(activateHelper);
    let greeting;
    try {
      greeting = startHolidayEdition(() => state.locale);
    } catch (_) { /* The optional theme never blocks the toolbar. */ }
    installQuickPickerToolbar(() => {
      activateHelper();
      openCollectionsWorkspace('quick');
      startVersionNotice();
      showUpdateNoticeIfNeeded();
    }, () => state.locale, greeting);
  }

  // 仅供本地自动测试读取纯解析函数。正常安装时没有这个标记，不会暴露任何接口。
  if (globalThis.__SPGA_TEST_MODE__ === true) {
    globalThis.__SPGA_TEST_API__ = {
      newerStableRelease, readReleaseMetadata, refreshRelease, publishVersionState,
      installHelperLayout, launchFavoritesGallery, openCollectionsWorkspace, init, groupUI, bindGroupStatus, confirmGroupAvatar, bindPanelEvents, injectStyles,
      localizeDiagnosticMessage, panelViewport, bindPanelDrag, positionPanelNearToggle,
      sanitizeDiagnosticText,
      getDiagnosticEnvironment,
      buildDiagnosticReport,
      addDiagnostic,
      copyDiagnosticReport,
      showManualDiagnosticReport,
      createPanel,
      renderPanel,
      bindHookStatusEvents,
      startAvatarCheck,
      startAvatarApply,
      startAvatarVerification,
      showSuccessCelebration, showUpdateNotice,
      state,
      countGifFrames,
      countAnimatedWebpFrames,
      countAnimatedPngFrames,
      detectAnimationFromBytes,
      sortRecentCandidates,
      isStickerPickerContextText,
      shouldShowUpdateNotice,
    };
    return;
  }

  if (document.body) {
    init();
  } else {
    window.addEventListener("DOMContentLoaded", init, { once: true });
  }
})();
