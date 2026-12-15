**简体中文** · [English](https://greasyfork.org/en/scripts/588931)

# SeaTalk 表情助手 · v5.3.2

![从聊天里查找、发送和整理收藏表情](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/seatalk-sticker-helper-banner.zh.png)

**小海豹还在，快选却空了？** 5.3.2 已适配 SeaTalk Web 3.73，修复收藏无法载入、同步按钮变灰和发送不可用的问题。直接更新原脚本，再刷新一次 [SeaTalk Web](https://seatalkweb.com/)。原有分组和备注会保留，无需新增权限。

## 在聊天里找小海豹

- **发一张**　点输入框旁戴薄荷绿围巾的小海豹，按名称或关键字搜索。核对顶部的会话名，**点表情就会直接发出**。
- **收几张**　点「从聊天收藏」，拖过消息。在工具栏点「预览」，可选分组或加关键字，再确认收藏。按 Esc 可退出。
- **发一组**　点「管理表情」，选中多张后点「发送所选表情」。核对会话和图片，再确认发送。每批最多 100 张。

快选默认搜「全部」，管理页默认打开「未分组」。切换分组后只搜当前组，点最左侧的「全部」可跨组搜索。

## 整理、分享和备份

- 在管理页按住 Ctrl 或 ⌘ 逐张点选，用 Shift 连选，或从空白处拖动框选。点「批量整理」一起改名、移组或追加关键字。
- 选 1–100 张生成分享口令。默认附带名称和关键字，可取消勾选。朋友在「工具 → 导入口令」预览后确认。导入备注时默认保留对方已有名称，关键字合并去重。
- 「设置 → 个人数据」可以导出和恢复分组、名称、关键字等设置。设置按账号保存在当前浏览器的 Tampermonkey 中。

## 安装和更新

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)，在 Chrome 或 Edge 的扩展详情页开启「允许用户脚本」。若没有此项，可在扩展管理页开启「开发者模式」。
2. 点击本页上方的安装或更新按钮，在 Tampermonkey 中确认。若要恢复 5.2 旧备份，请先在 5.2 中导入。
3. 刷新 SeaTalk Web，打开单聊或群聊。若登录还没完成，稍后重新打开快选。若提示收藏尚未载入，请先在 SeaTalk 原生表情面板打开一次爱心「收藏」。

**从 5.2 升级**　5.3 系列只读取 `STGIF3` 口令和第 3 版个人备份。升级后请重新生成口令和备份。旧的「表情文字」和「私人说明」仍可在原浏览器搜索，新备份和口令均省略这两项。

[完整使用说明](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/README.md) · [5.3.2 发布说明](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/docs/release-notes-5.3.2.md)

![安装脚本的三个步骤](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/install-sticker-helper.zh.png)

![允许用户脚本开关的位置](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/allow-user-scripts.dark.zh.png)
