# SeaTalk 表情助手 5.6.2 · 个人 GIF 头像换好后，核对临时表情

[安装或更新原脚本](https://greasyfork.org/zh-CN/scripts/588931) · [图解教程](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/README.md#头像工坊)

- **修复漏清理**　收藏里有部分旧格式表情时，工坊以前会跳过清理。现在仍会核对原有收藏，只在确认头像已独立保存、且唯一新增的表情与成品一致时移除它。
- **等收藏同步**　工坊会等当前页面的收藏列表稳定，再核对头像和移除结果。随后最多 30 秒内，如果这张表情重新出现，工坊会提醒一次，不会重复删除。
- **保留原有收藏**　直接使用已有收藏时会保留原图。群 GIF 头像直接使用关联表情，也会保留。升级不会追删历史收藏。

如果头像已换好但移除结果未确认，请保存聊天草稿，刷新 SeaTalk 网页后查看 **♥ 收藏**。无需重复换头像。原地更新保留分组和备注，无需新增权限。

# SeaTalk Sticker Helper 5.6.2 · Checking Favorites after a personal GIF avatar change

[Install or update the original script](https://greasyfork.org/en/scripts/588931) · [Illustrated guide](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/README.en.md#avatar-workshop)

- **Fixed skipped cleanup.** Some older favorites could prevent cleanup. The workshop checks that the avatar has its own copy and that exactly one new sticker matches the finished GIF before removing it.
- **Wait for Favorites to sync.** The workshop waits for the list on this page to settle, then checks the avatar and the removal result. If the sticker reappears within the next 30 seconds, the workshop alerts you once and leaves it alone.
- **Keep existing stickers.** Using a saved sticker as your avatar keeps the original. Group GIF avatars use their stickers directly, so those stay too. Updating the script leaves earlier favorites untouched.

If the avatar changed but removal is unconfirmed, save your chat draft, reload SeaTalk Web and check **♥ Favorites**. You don’t need to change the avatar again. Updating in place keeps groups and notes and requires no new permissions.
