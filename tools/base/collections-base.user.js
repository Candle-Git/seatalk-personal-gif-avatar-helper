// ==UserScript==
// @name         SeaTalk 表情助手
// @name:en      SeaTalk Sticker Helper
// @namespace    https://seatalkweb.com/
// @version      4.1.0-beta.1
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
  const SCRIPT_VERSION = "4.1.0-beta.1";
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
      title: "SeaTalk GIF 头像助手",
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
      updateTitle: "头像助手 + 我的收藏",
      updateSubtitle: "收藏整合测试版：在 SeaTalk Web 内筛选表情，准备你的市场候选清单。",
      updateHighlightOne: "新增「我的收藏」，与个人／群头像助手切换使用",
      updateHighlightTwo: "动图检测、类型筛选、搜索和页码快速跳转",
      updateHighlightThree: "勾选、命名并导出候选 JSON，切换功能保留当前选择",
      updateHighlightFour: "收藏删除有预览和二次确认；表情市场将后续验证",
      updateClose: "知道了，去试试！",
      toggleLabel: "语言",
      helperToggle: "GIF头像助手",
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
      title: "SeaTalk GIF Avatar",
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
      updateTitle: "Avatar helper + My favorites",
      updateSubtitle: "Collections beta: curate stickers in SeaTalk Web for the next market experiment.",
      updateHighlightOne: "Switch between avatar tools and My favorites",
      updateHighlightTwo: "Detect animation, filter stickers and jump to any page",
      updateHighlightThree: "Name and export selected candidates; switching preserves selections",
      updateHighlightFour: "Deletion requires preview and confirmation; the market comes later",
      updateClose: "Got it — let me try!",
      toggleLabel: "Language",
      helperToggle: "GIF Avatar",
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

  /* WORKSHOP_DIAGNOSTICS */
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
      console.warn("[SeaTalk GIF Avatar Helper] 读取本地设置失败：", error);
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
      console.warn("[SeaTalk GIF Avatar Helper] 保存本地设置失败：", error);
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
      /* AVATAR_PANEL_STYLE */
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

  /* AVATAR_CONTROLS */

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
        title: `SeaTalk GIF Avatar Helper v${SCRIPT_VERSION}`,
        "aria-label": `SeaTalk GIF Avatar Helper version ${SCRIPT_VERSION}`,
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

  function startAvatarVerification(operation) {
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
      const containsGifId = currentUrls.some((url) => url.includes(operation.gifId));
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
          state.locale = locale;
          saveState();
          renderPanel();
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
        startAvatarVerification(state.activeOperation);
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

    const runtime = {
      enabled: false,
      esmUpdater: null,
      esmSessionInfo: null,
      esmChunkUrl: "",
      esmDiscoveryPromise: null,
      esmDiscoveryFailedFor: "",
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

    function getMainChunkStylesUrls() {
      const urls = Array.from(document.querySelectorAll("link[href], script[src]"))
        .map((element) => element.href || element.src || "")
        .filter((url) => /\/chunk-styles-[^/]+\.js(?:[?#]|$)/i.test(url));

      return Array.from(new Set(urls)).sort((left, right) => {
        const leftIsMain = /\/seatalk\/fe\/static\/js\/chunk-styles-/i.test(left) ? 0 : 1;
        const rightIsMain = /\/seatalk\/fe\/static\/js\/chunk-styles-/i.test(right) ? 0 : 1;
        return leftIsMain - rightIsMain;
      });
    }

    function findCurrentUserId() {
      const sessionUserId = runtime.esmSessionInfo?.userId;
      if (/^\d+$/.test(String(sessionUserId || ""))) {
        return Number(sessionUserId);
      }

      const candidateUrls = [];
      for (const image of Array.from(document.images)) {
        if (image.currentSrc || image.src) {
          candidateUrls.push(image.currentSrc || image.src);
        }
      }

      try {
        for (const entry of performance.getEntriesByType("resource")) {
          if (entry?.name) {
            candidateUrls.push(entry.name);
          }
        }
      } catch (_error) {
        // 浏览器禁止读取资源列表时，继续使用 DOM 图片地址。
      }

      for (const candidateUrl of candidateUrls) {
        if (!/haiserve\.com\/download\//i.test(candidateUrl)) {
          continue;
        }

        try {
          const userId = new URL(candidateUrl, location.href).searchParams.get("userid");
          if (/^\d+$/.test(String(userId || ""))) {
            return Number(userId);
          }
        } catch (_error) {
          const match = String(candidateUrl).match(/[?&]userid=(\d+)/i);
          if (match) {
            return Number(match[1]);
          }
        }
      }

      return 0;
    }

    async function discoverEsmUpdater({ reportFailure = true } = {}) {
      if (runtime.esmUpdater) {
        return true;
      }

      if (runtime.esmDiscoveryPromise) {
        return runtime.esmDiscoveryPromise;
      }

      runtime.esmDiscoveryPromise = (async () => {
        const chunkUrls = getMainChunkStylesUrls();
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

          let updater = null;
          let sessionInfo = null;
          for (const value of Object.values(moduleNamespace)) {
            if (!value || (typeof value !== "object" && typeof value !== "function")) {
              continue;
            }

            if (
              !updater &&
              typeof value.updateUserInfo === "function" &&
              (value.onUserInfoChanged || value.onUserInfosChanged)
            ) {
              updater = value;
            }

            if (!sessionInfo && /^\d+$/.test(String(value.userId || ""))) {
              sessionInfo = value;
            }
          }

          if (!updater) {
            runtime.esmDiscoveryFailedFor = chunkUrl;
            continue;
          }

          runtime.esmUpdater = updater;
          runtime.esmSessionInfo = sessionInfo;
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
          result = { type: "error", code: "SERVICE_MISSING", fallbackAvailable: false,
            message: "直接更新失败：没有找到 SeaTalk 用户资料更新服务。请刷新页面或重新检查。" };
          return;
        }
        const userId = findCurrentUserId();
        if (!userId) {
          result = { type: "error", code: "ACCOUNT_MISSING", fallbackAvailable: false,
            message: "直接更新失败：没有识别到当前账号 ID。请刷新页面后重试。" };
          return;
        }
        report({ type: "stage", code: "API_PENDING",
          message: "当前账号已识别，正在提交 ContactUpdateUserInfo。" });
        await Reflect.apply(runtime.esmUpdater.updateUserInfo, runtime.esmUpdater, [
          userId, { avatar: operation.gifId },
        ]);
        result = { type: "direct-submitted", chunkName: runtime.esmChunkUrl.split("/").pop() || runtime.esmChunkUrl };
      } catch (error) {
        result = { type: "error", fallbackAvailable: false, code: "API_ERROR",
          errorCode: /^-?\d{1,6}$/.test(String(error?.errorCode ?? "")) ? String(error.errorCode) : null,
          message: `SeaTalk 直接更新失败：${String(error?.message || error || "未知错误").slice(0, 240)}` };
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
        '请先打开聊天输入框旁的表情按钮，切换到爱心收藏页签，再点击「我的收藏」。若仍无法打开，请刷新后重试。',
        'Open the sticker picker beside the message composer, select Favorites (heart), then click My favorites. Reload if it still cannot open.'
      );
    }
  }

function launchFavoritesGallery(presets = []) {
  const existing = document.getElementById('st-favorites-curator');
  if (existing) { existing.style.display = ''; return { reopened: true }; }
  const seed = document.querySelector('.sealabs-stickers-panel .sealabs-sticker, .sealabs-stickers-panel .sticker-wrapper');
  if (!seed) throw new Error('请先打开聊天输入框旁的表情按钮，再切换到爱心收藏页签，然后点击「我的收藏」。');
  let fiber = seed[Object.keys(seed).find(k => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'))];
  let source;
  for (let n = 0; fiber && n < 24; n++, fiber = fiber.return) {
    const p = fiber.memoizedProps;
    if (p?.isCustomTab === true && Array.isArray(p.stickers)) { source = p.stickers; break; }
  }
  if (!source) throw new Error('未识别收藏列表，请切换到爱心收藏页签');
  function liveSource() {
    const e = document.querySelector('.sealabs-stickers-panel .sealabs-sticker, .sealabs-stickers-panel .sticker-wrapper');
    if (!e) throw new Error('收藏面板已关闭，请重新打开收藏后再操作');
    let f = e[Object.keys(e).find(k => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'))];
    let list, actions;
    for (let n = 0; f && n < 24; n++, f = f.return) {
      const p = f.memoizedProps;
      if (p?.isCustomTab === true && Array.isArray(p.stickers)) list = p.stickers;
      if (p?.actions?.actionRemoveCustomStickers) actions = p.actions;
    }
    if (!list || !actions) throw new Error('无法识别当前收藏操作，已停止');
    return { list, actions };
  }
  const known = new Map(presets.map(p => [p.gifId, p.label]));
  const seen = new Set();
  const items = [];
  for (const s of source) {
    const id = s.id;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9]{32,}$/.test(id) || seen.has(id)) continue;
    let url;
    try { url = new URL(s.url); } catch { continue; }
    if (url.protocol !== 'https:' || url.hostname !== 'f.haiserve.com' || !url.pathname.startsWith('/download/' + id + '_')) continue;
    seen.add(id);
    items.push({ gifId: id, url: url.href, label: known.get(id) || s.name || `收藏 ${items.length + 1}`, existing: known.has(id), selected: false, animation: 'unknown' });
  }
  const host = document.createElement('div'); host.id = 'st-favorites-curator';
  host.style.cssText = 'position:fixed;inset:16px;z-index:2147483647;background:white;border-radius:18px;box-shadow:0 16px 100px #0006;';
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
  *{box-sizing:border-box} :host{font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#223043}
  .app{height:100%;display:flex;flex-direction:column;background:#f6f8fb;border-radius:18px;overflow:hidden}
  header{padding:22px 26px 14px;background:white;border-bottom:1px solid #e1e7ef}h1{font-size:23px;margin:0 0 8px}p{color:#687589;margin:7px 0;line-height:1.5}
  .bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:15px}button,input,select{font:inherit;border:1px solid #d7dfeb;border-radius:8px;padding:9px 12px;background:white;color:#24354c}button{cursor:pointer}button:hover{border-color:#0866c6}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #ada8ff}button:disabled{opacity:.4;cursor:default}.primary{background:#0866c6;color:white;border-color:#0866c6}.spacer{flex:1}input[type=search]{min-width:220px}
  main{overflow:auto;flex:1;padding:20px 26px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:15px}.card{background:white;border:1px solid #dfe5ed;border-radius:12px;padding:12px}.card.chosen{border-color:#0866c6;box-shadow:0 0 0 2px #0866c622}.preview{width:100%;height:140px;display:block;border:0;background:repeating-conic-gradient(#f2f4f7 0% 25%,white 0% 50%) 50%/16px 16px}.preview img{width:100%;height:100%;object-fit:contain}.name{width:100%;margin:10px 0 6px}.meta{font-size:11px;color:#748095;overflow-wrap:anywhere;margin:6px 0}.badge{color:#6253bc;font-size:12px}label{display:flex;gap:7px;align-items:center}footer{padding:13px 26px;background:white;display:flex;gap:12px;align-items:center;border-top:1px solid #e1e7ef}dialog{border:0;border-radius:14px;max-width:90vw;max-height:90vh;box-shadow:0 10px 80px #0005}dialog::backdrop{background:#17203399}dialog img{display:block;max-width:75vw;max-height:65vh;min-width:250px;object-fit:contain;margin:10px auto}textarea{width:70vw;height:45vh;font:13px monospace;display:block;margin:15px 0}
  </style><section class="app"><header><nav class="bar" aria-label="助手功能"><button id="backAvatar">头像助手</button><button aria-current="page" class="primary">我的收藏</button></nav><h1 style="margin-top:14px">我的收藏</h1><p id="summary"></p><p>点击图片放大预览，勾选并填写名称后导出。先检测图片，再按动图或静态图筛选；未验证项不会归入静态图。头像兼容性需另行验证。</p><div class="bar"><input id="search" type="search" placeholder="搜索名称或资源 ID" aria-label="搜索收藏"><select id="filter" aria-label="筛选"><option value="all">全部收藏</option><option value="new">未在随机库</option><option value="existing">已有随机库</option><option value="selected">已勾选</option></select><select id="animation" aria-label="图片类型"><option value="all">全部类型</option><option value="animated">动图（GIF 等）</option><option value="static">静态图</option><option value="unknown">未验证</option></select><button id="scan">检测全部</button><button id="scanStop" hidden>停止检测</button><span id="scanStatus" role="status"></span><button id="selectPage">全选本页</button><button id="clear">清空勾选</button><span class="spacer"></span><button class="primary" id="export">导出已选 JSON</button><button id="remove" style="color:#b42318">删除所选表情</button><button id="close">关闭</button></div></header><main><div class="grid"></div></main><footer><button id="prev">上一页</button><span id="page"></span><button id="next">下一页</button><label>跳至 <input id="jump" type="number" min="1" step="1" value="1" aria-label="跳转页码" style="width:80px"> 页</label><button id="jumpGo">跳转</button><span class="spacer"></span><span id="count"></span></footer></section><dialog id="deletion"><h2>从我的收藏中移除</h2><p id="deleteSummary"></p><p>删除后不能在本工具撤销。建议先导出 ID 清单；清单不等于可恢复备份。</p><div id="deletePreview" style="display:flex;flex-wrap:wrap;max-height:40vh;overflow:auto;gap:8px"></div><p><button id="deleteConfirm" style="color:#b42318">确认删除</button> <button id="deleteCancel">取消</button> <button id="deleteStop" hidden>停止后续删除</button></p><p id="deleteProgress" role="status"></p></dialog><dialog id="zoom"><button id="zoomClose">关闭预览</button><img alt="放大预览"><p></p></dialog><dialog id="output"><h2>已选预设</h2><p>仅包含 label 和 gifId，不包含预览链接或签名。</p><textarea readonly aria-label="导出 JSON"></textarea><button id="copy">复制 JSON</button> <button id="download">下载 JSON</button> <button id="outputClose">返回筛选</button><p id="message"></p></dialog>`;
  const $ = s => root.querySelector(s);
  $('#summary').textContent = `已读取收藏 ${source.length} 条 · 去重后有效资源 ${items.length} 个 · 已有随机库 ${items.filter(i => i.existing).length} 个`;
  let page = 0; const size = 48;
  const filtered = () => items.filter(i => {
    if (i.deleted) return false;
    const q = $('#search').value.trim().toLowerCase(), f = $('#filter').value;
    const a = $('#animation').value;
    if (a !== 'all' && i.animation !== a) return false;
    return (!q || (i.label + i.gifId).toLowerCase().includes(q)) && (f === 'all' || f === 'new' && !i.existing || f === 'existing' && i.existing || f === 'selected' && i.selected);
  });
  const badgeText = i => `${i.existing ? '已有随机库' : '候选表情'} · ${{animated:'动图',static:'静态图',unknown:'未验证'}[i.animation]}`;
  function count() { $('#count').textContent = `已勾选 ${items.filter(i => i.selected && !i.deleted).length} 个`; }
  function render() {
    const list = filtered(); page = Math.max(0, Math.min(page, Math.ceil(list.length / size) - 1));
    $('.grid').replaceChildren();
    for (const i of list.slice(page * size, (page + 1) * size)) {
      const card = document.createElement('article'); card.className = 'card' + (i.selected ? ' chosen' : '');
      const preview = document.createElement('button'); preview.className = 'preview'; preview.title = '放大预览';
      const img = document.createElement('img'); img.src = i.url; img.alt = i.label; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; preview.append(img);
      img.onerror = () => { img.alt = '预览加载失败，收藏链接可能已过期'; };
      preview.onclick = () => { $('#zoom img').src = i.url; $('#zoom p').textContent = i.label; $('#zoom').showModal(); };
      const name = document.createElement('input'); name.className = 'name'; name.value = i.label; name.setAttribute('aria-label', '名称 ' + i.gifId); name.maxLength = 80; name.oninput = () => { i.label = name.value; };
      const badge = document.createElement('div'); badge.className = 'badge'; badge.dataset.id = i.gifId; badge.textContent = badgeText(i);
      const meta = document.createElement('div'); meta.className = 'meta'; meta.textContent = i.gifId;
      const label = document.createElement('label'), check = document.createElement('input'); check.type = 'checkbox'; check.checked = i.selected; check.onchange = () => { i.selected = check.checked; card.classList.toggle('chosen', i.selected); count(); }; label.append(check, '加入候选');
      card.append(preview, name, badge, meta, label); $('.grid').append(card);
    }
    $('#page').textContent = `${page + 1} / ${Math.max(1, Math.ceil(list.length / size))} 页 · ${list.length} 个`;
    $('#jump').max = Math.max(1, Math.ceil(list.length / size)); $('#jump').value = page + 1;
    $('#prev').disabled = page === 0; $('#next').disabled = (page + 1) * size >= list.length;
    $('main').scrollTop = 0; count();
  }
  $('#search').oninput = $('#filter').onchange = $('#animation').onchange = () => { page = 0; render(); };
  $('#prev').onclick = () => { page--; render(); }; $('#next').onclick = () => { page++; render(); };
  function jumpToPage() {
    const value = Number($('#jump').value), max = Math.max(1, Math.ceil(filtered().length / size));
    if (!Number.isInteger(value) || value < 1 || value > max) {
      $('#count').textContent = `请输入 1–${max} 的整数页码`; return;
    }
    page = value - 1; render();
  }
  $('#jumpGo').onclick = jumpToPage;
  $('#jump').onkeydown = e => { if (e.key === 'Enter') jumpToPage(); };
  $('#selectPage').onclick = () => { filtered().slice(page * size, (page + 1) * size).forEach(i => { i.selected = true; }); render(); };
  $('#clear').onclick = () => { items.forEach(i => i.selected = false); render(); };
  function hideWorkspace() {
    host.style.display = 'none';
    window.dispatchEvent(new CustomEvent('spga:collections-back'));
  }
  $('#close').onclick = hideWorkspace;
  $('#backAvatar').onclick = hideWorkspace;
  $('#zoomClose').onclick = () => { $('#zoom').close(); $('#zoom img').removeAttribute('src'); };
  $('#outputClose').onclick = () => $('#output').close();
  $('#export').onclick = () => {
    const selected = items.filter(i => i.selected && !i.deleted);
    if (selected.some(i => !i.label.trim())) { $('#count').textContent = '请先为已选表情填写名称'; return; }
    $('#output textarea').value = JSON.stringify(selected.map(i => ({ label: i.label.trim(), gifId: i.gifId })), null, 2);
    $('#message').textContent = `共 ${selected.length} 个，请保留文件用于后续入库。`; $('#output').showModal();
  };
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText($('#output textarea').value); $('#message').textContent = '已复制'; } catch { $('#output textarea').select(); $('#message').textContent = '请按 ⌘C / Ctrl+C 复制'; } };
  $('#download').onclick = () => { const url = URL.createObjectURL(new Blob([$('#output textarea').value], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'seatalk-selected-presets.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  let scanning = false, scanCancelled = false;
  const activeRequests = new Set();
  async function detect(item) {
    const controller = new AbortController(); activeRequests.add(controller);
    const timer = setTimeout(() => controller.abort(), 10000);
    let decoder;
    try {
      const res = await fetch(item.url, { credentials: 'include', signal: controller.signal });
      if (!res.ok || Number(res.headers.get('content-length')) > 20 * 1024 * 1024) throw Error('unavailable');
      const reader = res.body.getReader(), chunks = []; let length = 0;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        length += value.byteLength;
        if (length > 20 * 1024 * 1024) { await reader.cancel(); throw Error('too large'); }
        chunks.push(value);
      }
      const bytes = new Uint8Array(length); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      const ascii = (start, end) => String.fromCharCode(...bytes.slice(start, end));
      const type = ascii(0, 3) === 'GIF' ? 'image/gif' : ascii(1, 4) === 'PNG' ? 'image/png' : ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP' ? 'image/webp' : bytes[0] === 255 && bytes[1] === 216 ? 'image/jpeg' : '';
      if (!type || !('ImageDecoder' in window)) throw Error('unsupported');
      decoder = new ImageDecoder({ data: bytes, type });
      await decoder.tracks.ready;
      const frames = decoder.tracks.selectedTrack?.frameCount;
      if (!Number.isInteger(frames) || frames < 1) throw Error('unknown frames');
      if (!scanCancelled) item.animation = frames > 1 ? 'animated' : 'static';
    } catch (_) { /* Unknown includes unsupported, expired and inaccessible images. */ }
    finally { clearTimeout(timer); decoder?.close(); activeRequests.delete(controller); }
  }
  $('#scanStop').onclick = () => { scanCancelled = true; activeRequests.forEach(c => c.abort()); };
  $('#scan').onclick = async () => {
    if (scanning || deleting) return;
    scanning = true; scanCancelled = false;
    $('#scan').disabled = true; $('#remove').disabled = true; $('#scanStop').hidden = false;
    const queue = items.filter(i => !i.deleted && i.animation === 'unknown'); let next = 0, done = 0;
    const status = () => {
      const active = items.filter(i => !i.deleted);
      $('#scanStatus').textContent = `${done}/${queue.length} · 动图 ${active.filter(i => i.animation === 'animated').length} · 静态 ${active.filter(i => i.animation === 'static').length} · 未验证 ${active.filter(i => i.animation === 'unknown').length}`;
    };
    const worker = async () => {
      while (!scanCancelled && next < queue.length && host.isConnected) {
        const item = queue[next++]; await detect(item); done++; status();
        const badge = [...root.querySelectorAll('.badge')].find(b => b.dataset.id === item.gifId);
        if (badge) badge.textContent = badgeText(item);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    scanning = false; $('#scan').disabled = false; $('#remove').disabled = false; $('#scanStop').hidden = true;
    $('#scanStatus').textContent += scanCancelled ? ' · 已停止' : ' · 检测结束';
    if ($('#animation').value !== 'all') render();
  };
  let deleting = false, stop = false, pending = [];
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  $('#remove').onclick = () => {
    pending = items.filter(i => i.selected && !i.deleted);
    if (!pending.length) { $('#count').textContent = '请先勾选要删除的收藏'; return; }
    $('#deleteSummary').textContent = `即将删除 ${pending.length} 个收藏（不会删除聊天里的表情）`;
    $('#deletePreview').replaceChildren();
    for (const item of pending) {
      const img = document.createElement('img'); img.src = item.url; img.alt = item.label;
      img.style.cssText = 'width:72px;height:72px;min-width:0;margin:0;object-fit:contain';
      $('#deletePreview').append(img);
    }
    $('#deleteProgress').textContent = '';
    $('#deleteConfirm').disabled = false; $('#deleteCancel').disabled = false;
    $('#deletion').showModal();
  };
  $('#deleteCancel').onclick = () => $('#deletion').close();
  $('#deletion').addEventListener('cancel', e => { if (deleting) { e.preventDefault(); stop = true; } });
  $('#deleteStop').onclick = () => { stop = true; $('#deleteProgress').textContent += ' · 正在停止'; };
  $('#deleteConfirm').onclick = async () => {
    if (deleting) return;
    deleting = true; stop = false; $('#scan').disabled = true;
    $('#deleteConfirm').disabled = true; $('#deleteCancel').disabled = true; $('#deleteStop').hidden = false;
    let done = 0, error = '';
    try {
      for (const item of pending) {
        if (stop) break;
        const current = liveSource();
        if (!current.list.some(s => s.id === item.gifId)) throw new Error('收藏列表已变化，请重新核对选择');
        $('#deleteProgress').textContent = `正在移除 ${done + 1} / ${pending.length}`;
        current.actions.actionRemoveCustomStickers([item.gifId]);
        let absent = false;
        for (let t = 0; t < 24; t++) {
          await pause(500);
          if (!liveSource().list.some(s => s.id === item.gifId)) { absent = true; break; }
        }
        if (!absent) throw new Error('12 秒内未观察到收藏移除，已停止；请刷新核对后再重试');
        item.deleted = true; item.selected = false; done++;
        await pause(800);
      }
    } catch (e) { error = e.message; }
    finally {
      deleting = false; $('#scan').disabled = false; $('#deleteStop').hidden = true; $('#deleteCancel').disabled = false;
      $('#deleteCancel').textContent = '返回管理';
      $('#deleteProgress').textContent = `页面列表已移除 ${done} / ${pending.length} 个。${error || (stop ? '已停止。' : '')}请刷新 SeaTalk 核对持久保存结果。`;
      render();
    }
  };
  const onEscape = e => {
    if (e.key !== 'Escape' || root.querySelector('dialog[open]')) return;
    hideWorkspace();
  };
  host.addEventListener('keydown', onEscape);
  render();
  return { sourceCount: source.length, uniqueCount: items.length, existingCount: items.filter(i => i.existing).length };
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
      launchFavoritesGallery, openCollectionsWorkspace, init, groupUI, bindGroupStatus, confirmGroupAvatar, bindPanelEvents, injectStyles,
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
