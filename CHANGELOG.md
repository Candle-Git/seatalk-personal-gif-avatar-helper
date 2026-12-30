# 更新日志 / Changelog

## 5.8.0 - 2026-12-30

- 头像试衣间支持一次预览六套搭配、换一批和本机收藏。可回到自由搭配继续编辑。
- 四季场景按浏览器本地时间切换，可固定季节、只保留静态装饰或关闭。
- 统一快选、我的表情和头像工坊的导航与设置。精简双语备份操作，修复窄窗预览按钮被截断的问题。没有 ImageDecoder 的浏览器也能在收藏中识别 GIF 帧数。
- Try six avatar looks, shuffle the set and save up to 12 styles locally. Switch to Customize to keep editing.
- Seasonal scenes follow your local calendar. Pick a season, keep still decorations or turn them off.
- Quick, My stickers and Avatars share the same controls. Backup actions follow the selected language. Preview buttons fit narrow windows, and GIF inspection works without ImageDecoder.

[发布说明 / Release notes](docs/release-notes-5.8.0.md)

## 5.7.0 - 2026-12-29

- 个人和群头像现在可自由搭配 14 款边框和 10 种特效，边框动画可单独开关。新增「心 Sea 工作」「新年如意」「小羊牧场」及鱼群、元宝雨、幸运草。移除工坊配饰，保留聊天节日装饰。
- 个人 GIF 头像遇到收藏同步延迟时可按提示重新核对。匹配后需再次确认，恢复流程不会重复添加或删除收藏。
- 新增头像工坊诊断，可在刷新前导出本次或最近 3 次记录。
- Mix 14 frames and 10 effects for personal and group avatars. Animate the frame independently. New choices include Sea-rious Work, New Year, Lamb, Fish, Fortune and Clover. Workshop accessories have been removed. Chat decorations remain available.
- Recheck Favorites when prompted during a delayed personal GIF change. Confirm the match before applying it. Recovery never adds the sticker again or removes it.
- Export the current avatar workshop report or the last three sessions before reloading.

[发布说明 / Release notes](docs/release-notes-5.7.0.md)

## 5.6.2 - 2026-12-23

- 修复部分旧格式收藏导致工坊跳过个人 GIF 头像临时表情清理的问题。原有收藏和群头像关联表情仍会保留。
- 工坊会等待收藏列表稳定，再确认移除结果。临时表情在随后 30 秒内重新出现时，工坊会在当前页面提醒一次，不会重复删除。
- Fixed older favorites causing the workshop to skip temporary sticker cleanup after a personal GIF avatar change. Existing favorites and stickers linked to group avatars stay in place.
- The workshop waits for Favorites to settle before confirming removal. If the sticker reappears on the same page within the next 30 seconds, the workshop alerts you once and leaves it alone.

[发布说明 / Release notes](docs/release-notes-5.6.2.md)

## 5.6.1 - 2026-12-23

- 圣诞帽、小皇冠和蝴蝶结可以拖到四边和四角，支持 0–360° 旋转、顺时针转 90°、左右翻转、上下翻转和重置。
- 头像工坊的 11 款边框始终显示在贴饰和特效之上。预览、导出的 PNG 和 GIF 使用相同的图层顺序。
- Drag a Santa hat, crown or bow to any edge or corner. Rotate it through 360°, turn it clockwise by 90°, flip it horizontally or vertically, or reset it.
- All 11 frames stay above accessories and effects in the preview and in exported PNGs and GIFs.

[发布说明 / Release notes](docs/release-notes-5.6.1.md)

## 5.6.0 - 2026-12-23

- 头像工坊现有 11 款边框、7 种动效和 3 款可拖动、缩放及旋转的贴饰。边框动画和贴饰飘动可以分别开关。
- 修复部分空收藏和旧格式表情阻塞 GIF 更换的问题。需要核对收藏时保留草稿 3 分钟，核对后仍需确认。
- 新增可选的元旦彩灯和一次性元旦贺卡。修复更新后将过时缓存显示为公开版本的问题。
- The avatar workshop now has 11 frames, 7 effects and 3 movable, resizable and rotatable accessories. Animate frames and accessories independently.
- Fixed some empty Favorites lists and older stickers blocking GIF updates. The workshop keeps your draft for 3 minutes while you check Favorites and waits for confirmation when you return.
- Added optional New Year lights and a one-time New Year card. Fixed outdated cached versions appearing as the public release after an update.

[发布说明 / Release notes](docs/release-notes-5.6.0.md)

## 5.5.1 - 2026-12-22

- 静态图片每次从本地选取时都默认无框、无特效。可以直接裁剪或只加边框，PNG 成品保留透明区域。
- 在头像工坊核对预览和姓名或群名后，可直接更换个人或群头像。静态 PNG 使用 SeaTalk 自带的头像上传功能，不加入收藏。
- 修复了部分单张群头像被误认成多人拼图的问题。遇到真正的多人拼图时，请用「本地选图」。
- Choosing a still image from your computer resets Frame and Effect to None. Crop it or add just a frame. The resulting PNG preserves transparency.
- Check the preview and your name or the group name, then apply the picture in the workshop. PNGs use SeaTalk’s built-in avatar uploader and add no sticker to Favorites.
- Fixed a bug that misidentified some single-image group avatars as mosaics. For an actual mosaic, use Choose file.

[发布说明 / Release notes](docs/release-notes-5.5.1.md)

## 5.5.0 - 2026-12-22

- 圣诞特别版新增一次性祝福、小海豹圣诞帽、窗沿积雪和可关闭的飘雪。浏览器当地时间 2027 年 1 月 1 日零时起，网页默认关闭飘雪和装饰。
- 从「小海豹 → 头像工坊」更换个人或群头像。可用当前头像、本地图片、聊天表情或随机示例。资料卡和群设置里的快捷入口打开同一编辑器。
- GIF 头像可叠加边框和动效，保留原动画和播放节奏。静态照片只加边框生成 PNG。也可在「我的表情」直接使用或先编辑已收藏的 GIF，原收藏会保留。
- The Christmas edition adds a one-time greeting, a Santa hat for the seal, a snowy window edge and optional snowfall. Decorations and snowfall switch off by default at the start of January 1, 2027 in your browser’s local time.
- Click the seal and open Avatars for your profile or a group. Start with your current picture, a local file, a chat sticker or a sample. Shortcuts on your profile card and in group settings open the same editor.
- Add frames and effects to GIF avatars while keeping the original motion and timing. A still photo with just a frame produces a PNG. Use or edit a GIF in My stickers without losing the original favorite.

[发布说明 / Release notes](docs/release-notes-5.5.0.md)

## 5.4.1 - 2026-12-17

- 统一设置入口，扩大快选，修复分组对齐。精简分页和选择操作，支持查看版本与忽略更新。
- 头像选择仅在当前页面保留。预览失败时禁用确认。
- Shared settings, a roomier picker, aligned group tabs, compact selection controls and optional update notices.
- Avatar choices stay on the current page. Confirmation requires a loaded preview.

[发布说明 / Release notes](docs/release-notes-5.4.1.md)

## 5.4.0 - 2026-12-17

- 快选、我的表情和 GIF 头像共用顶部导航。小窗与展开面板统一了搜索、分组、选中状态和关闭按钮。
- 支持预览并确认更换个人和群 GIF 头像。群目标变化时取消确认，避免误改。
- Quick, My stickers and GIF avatars now share navigation and controls at compact and expanded sizes.
- Preview and confirm a personal or group GIF avatar. A change of group cancels the pending confirmation.

[发布说明 / Release notes](docs/release-notes-5.4.0.md)

## 5.3.2 - 2026-12-15

- 适配 SeaTalk Web 3.73，修复快选空白、同步收藏按钮变灰、单张和批量发送不可用的问题。
- 首次打开时若账号尚未就绪，稍后重新打开即可重试。加载失败时会说明原因，避免误报发送中止。
- Restored Quick stickers, favorites sync, single sends and batch sends on SeaTalk Web 3.73.
- Reopening the helper retries an incomplete sign-in check. Loading errors now explain why favorites are unavailable.

[发布说明 / Release notes](docs/release-notes-5.3.2.md)

## 5.3.1

- 「从聊天收藏」改用输入框工具栏。拖选时可以看清消息，点「预览」后再选分组或加关键字。
- **Collect from chat** now uses the chat toolbar, keeping messages visible as you select. Choose **Preview** to add a group or keywords before saving.

[发布说明 / Release notes](docs/release-notes-5.3.1.md)

## 5.3.0

- 在聊天工具栏打开「表情快选」，默认显示「全部」，也可切到「未分组」或自己的分组，在组内搜索并单击表情发送。从聊天中拖选表情可一次收藏多张。
- 管理页支持分组、框选、批量改名和追加搜索关键字。「全部」固定在可横滚分组栏的最左侧。批量发送前可核对接收人和全部图片。
- 分享口令改用 `STGIF3`，个人备份改用第 3 版。需要恢复 5.2 备份时，请先在 5.2 中导入，再原地升级。
- Quick stickers opens on **All** beside the chat input. Choose **Ungrouped** or one of your groups to search within it. Click a sticker to send it, or drag across chat messages to collect several at once.
- In Manage stickers, organize groups, drag to select, rename a batch or add search keywords. All stays pinned on the left. Check the recipient and selected stickers before a batch send.
- Sharing now uses `STGIF3` codes and backups use format version 3. Restore any 5.2 backup in 5.2 before updating in place.

[升级说明 / Upgrade guide](docs/release-notes-5.3.0.md)

## 5.2.2 - 2026-11-23

- 打开助手直接进入「我的表情」。首次使用时，界面提示如何打开 SeaTalk 的爱心收藏页。
- 修复 SeaTalk Web 3.72 中打开助手或页面静置后偶发的空白，统一中英文安装名称。
- The helper opens directly to My stickers and shows how to find Favorites in SeaTalk's sticker picker.
- Fixed an intermittent blank page in SeaTalk Web 3.72. The installation name now matches the helper in both languages.

## 5.2.1 - 2026-10-23

- 修复打开助手后原生表情面板被隐藏形成黑色空白的问题。
- 我的表情每 1.5 秒同步当前账号的 SeaTalk 收藏状态；支持主动同步，保留备注、筛选和仍在收藏中的勾选。同步只读取页面状态，不主动请求服务器，操作或弹窗期间暂停。
- 导出、复制、同步、识别、添加、删除、发送及备注导入增加结果提示；导出提示包含条数和文件名，无变化的主动同步也有反馈。
- 我的表情顶栏精简为使用指南、设置、收起与关闭；设置按语言、窗口布局、个人数据分组。
- 布局恢复入口明确命名为重置布局；两模块底栏统一作者、构建版本和 GitHub 入口。
- Fixed the hidden native sticker panel, added local favorites synchronization and explicit action feedback, grouped settings, and aligned footer details across modules.

## 5.2.0 - 2026-10-23

助手更名为 SeaTalk 表情助手，新增收藏表情的整理、搜索、分享和发送。

## 革新功能 / What’s new

- **备注与关键词搜索 / Searchable notes**：名称、关键词、表情文字、私人说明本地保存；搜索快速定位。
- **确认后发送 / Confirmed sending**：单张预览或多选，先核对目标会话与图片，再逐条发送；切换会话停止，结果不确定不自动重发。
- **带备注分享 / Sharing with metadata**：STGIF2 携带名称、关键词与文字；保留自己的备注并合并关键词，不分享私人说明。
- **备份与恢复 / Personal backups**：个人备注及手动图片形式可导出恢复，导入先预览、选择和处理冲突。
- **独立筛选 / Clear filters**：图片形式、备注状态、检测状态分开；未识别也能备注，支持动图／静态图手动标注。
- **统一中英文界面 / Shared language settings**：收藏窗口和最小化入口使用相同的名称与语言。
- 修复首次预览发送入口置灰、备注导入后无法单选，以及原生资源 ID 刷新导致添加结果误判的问题。


## 5.0.0 - 2026-10-22

### 中文

- 正式加入「我的收藏」批量管理：搜索、放大预览、识别动图、跨页选择、查看已选、首页／末页和跳页。
- 用分享口令分享 1–100 个表情；导入先预览和选择，再确认添加，重新检查并跳过已有收藏。JSON 导出不作为用户操作入口。
- 批量删除展示所有已选图片和数量，包括当前筛选之外的选择；结果不确定时停止后续操作，提示刷新核对。删除无法在助手撤销。
- 统一窗口配色和顶栏，加入红色关闭、收起恢复、浮窗拖动／缩放和分段使用指南。无选择时禁用分享和删除，重复识别不再累计状态文案。
- 宽屏打开时自动将 SeaTalk 与助手左右分栏，分隔线可调宽；收起／关闭恢复原布局，空间不足使用浮窗。
- 5.0.0 的收藏管理界面提供中文标签。
- 预览验收含 76 项自动化检查、99 项模拟浏览器断言及响应式操作检查。完整正式安装包账号流程与跨账号导入仍需验证，详见 [发布验证记录](docs/RELEASE_5.0.0.md)。

### English

- Add **My favorites** batch management: search, enlarged previews, animation inspection, selections across pages, selected-item review, first/last page and page jumps.
- Share 1–100 stickers per code. Import previews and selects before confirmation, rechecks favorites and skips existing entries. JSON export is hidden from normal use.
- Removal confirms all selected images and count, including items outside the current filter. Uncertain results stop later operations and request a reload to verify. Removal cannot be undone in the helper.
- Unify colors and title bars with red close buttons, minimize/restore, floating-window dragging/resizing and a structured guide. Disable share/removal when empty and prevent repeated scan messages from accumulating.
- Automatically place SeaTalk and the helper side by side on wide screens, with a resizable divider. Minimize/close restores the original layout; smaller screens use a floating window.
- The favorites workspace in 5.0.0 uses Chinese labels.
- Preview acceptance included 76 automated checks, 99 simulated browser assertions and responsive interaction checks. Full packaged account workflows and cross-account imports still need validation; see the [release validation record](docs/RELEASE_5.0.0.md).

## 4.0.1 - 2026-09-30

- 修复英文自检日志混入中文，保留启动模块信息。
- 支持拖动标题栏；小窗口与缩放时内容可滚动，底部按钮保持可见。
- 新增右下角 GitHub 图标，中英文提示，新标签页打开项目主页。
- 日常控件使用蓝色，更新和成功弹窗用少量渐变点缀；成功保留绿色对勾。

- Fix mixed-language English startup diagnostics while retaining module information.
- Drag the header; scroll content in small or zoomed windows while keeping primary actions visible.
- Open the GitHub project in a new tab from the footer icon, with bilingual labels.
- Blue everyday controls, subtle gradient accents in update/success dialogs, and a green success check.

## 4.0.0 - 2026-09-29

- 缩小了助手窗口，合并素材选择入口，展开时隐藏悬浮按钮。
- The compact panel combines the selection controls and hides the floating button while open.

## 3.0.5 - 2026-09-28

- 新增环境信息：助手版本、SeaTalk 页面版本/构建号、浏览器和脚本管理器版本；未知值明确显示 unknown。
- 记录各阶段的状态，附操作编号和相对耗时，最多保留当前页面会话的 60 条记录。
- 新增一键复制脱敏 JSON 报告；剪贴板不可用时显示只读文本供手动复制。导出仅包含允许的环境字段和固定流程码，不导出原始异常、账号、聊天内容、GIF ID 或图片地址。
- 合入已验证的 CSP 兼容修复，使用页面上下文启动 Hook；升级后请确认新增权限并刷新 SeaTalk。
- 固定每次提交的操作编号；慢请求尚未返回时阻止重复提交，隔离迟到回报。
- 手动复制报告使用独立对话框，后台刷新不打断内容、焦点和选区。
- 已在 SeaTalk 3.70.1、Chrome 153、Tampermonkey 5.5.0 验证诊断复制；异常分支由本地自动化测试覆盖，详见验收记录。

- Add environment versions, per-attempt stage codes and timings, and a 60-event in-memory limit.
- Copy an allowlisted diagnostic JSON report, with a manual-copy fallback. Raw errors, accounts, chats and image URLs are excluded.
- Include the verified CSP-compatible page hook startup. Accept the updated userscript permissions and reload SeaTalk.
- Capture the attempt number per request; block concurrent retries and isolate late results.
- Keep manual reports in an independent dialog so background updates preserve focus and selection.
- Diagnostic copying verified on SeaTalk 3.70.1, Chrome 153 and Tampermonkey 5.5.0; failure branches covered by local automated tests. See the acceptance record.

## 3.0.4 - 2026-09-28（本地验证版本 / Local validation build）

- 修复 SeaTalk Web 3.70.1 的 CSP 阻止内联页面 Hook 的兼容性问题：使用 Tampermonkey 的 `unsafeWindow` 页面上下文，仍遵守页面的脚本求值策略。
- 增加 Hook 启动确认；失败时立即显示错误码，缩短错误反馈时间。
- 英文诊断保留原始技术详情，避免所有故障都显示为同一句泛化提示。
- 升级需授权新增的 `unsafeWindow` 权限并刷新 SeaTalk。该版本已在用户浏览器验证，修复随 3.0.5 对外发布。

- Replace inline hook injection with Tampermonkey's `unsafeWindow` page context, subject to the page's script evaluation policy.
- Detect missing hook startup immediately and show a diagnostic code.
- Preserve original technical details in English diagnostics.
- Approve the new `unsafeWindow` grant and reload SeaTalk after updating. This local build was verified in the user’s browser; its fix is included in the public 3.0.5 release.

## 3.0.3 - 2026-08-12

### 中文

- 修复部分 GIF 表情在个人私聊中无法抓取的问题，并统一个人私聊、群聊和聊天分支的抓取逻辑。
- 读取候选图片的真实文件内容与帧数：双帧 GIF 可以正常识别，单帧 GIF、普通 PNG/JPG 和其他静态图片会被过滤。
- 修复带有 Reaction、emoji 或 emoticon 结构的正常聊天消息被误判为表情选择面板的问题。
- 按聊天位置和消息先后展示最近 3 个 GIF，不再让尺寸较大的旧图片挤掉新图片。
- 增加一次性新版更新提示，并在助手底部显示 `v3.0.3`，方便用户区分版本和反馈故障。

### English

- Fixed GIF stickers that could not be captured in some private chats, with one capture flow shared by private chats, groups, and chat branches.
- Added real file and frame-count verification: two-frame GIFs are accepted while one-frame GIFs, regular PNG/JPG files, and other still images are rejected.
- Fixed normal chat messages with Reaction, emoji, or emoticon structures being mistaken for picker panels.
- Kept the latest 3 GIFs in chat and message order so older large images cannot displace newer results.
- Added a one-time update notice and a visible `v3.0.3` label at the bottom of the helper for easier troubleshooting.

## 3.0.2 - 2026-07-30

### 中文

- 将浮动按钮默认上移，避免在全屏或缩放页面中遮挡 SeaTalk 发送区域。
- 支持鼠标和触控拖动浮动按钮，并在刷新后恢复用户保存的位置。
- 只抓取聊天消息中的 SeaTalk 自定义 GIF 表情，自动忽略普通 GIF 图片文件。
- 页面更新模块尚未加载时自动等待最多 5 秒，不再因为首次点击过早而反复打开个人资料卡。
- 加载失败时提供醒目提示和一键重新检查，不再要求用户手动上传普通 PNG/JPG 图片。
- 更新中英文提示、使用说明和调试信息。

### English

- Moved the floating button upward by default so it does not cover SeaTalk's send area in full-screen or zoomed layouts.
- Added mouse and touch dragging with saved position restoration after refresh.
- Limited chat capture to SeaTalk custom GIF stickers and ignored regular GIF image files.
- Added an automatic wait of up to 5 seconds when SeaTalk's update module is still loading, preventing premature profile-card actions on the first click.
- Added a prominent retry message when loading fails, with no manual PNG/JPG upload step required.
- Updated Chinese and English guidance and diagnostics.

## 3.0.1 - 2026-07-30

- 修复失效的聊天资源链接在面板中显示破图的问题。
- Prevented expired chat resource URLs from showing broken preview images in the panel.

## 3.0.0 - 2026-07-30

- 新增中英文界面、随机示例、运行诊断和成功提醒。
- Added bilingual controls, sample images, diagnostics and success notifications.
