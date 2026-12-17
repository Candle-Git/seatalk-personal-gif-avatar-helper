[简体中文](https://greasyfork.org/zh-CN/scripts/588931) · **English**

# SeaTalk Sticker Helper · v5.4.1

![Find, send and organize your favorite stickers in a chat](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/seatalk-sticker-helper-banner.en.png)

**Click the seal beside the chat input to switch between Quick, My stickers and GIF avatars.** The compact picker and expanded panel use the same navigation. Update the existing script and reload [SeaTalk Web](https://seatalkweb.com/). Your groups and notes stay in place.

## Find the seal in a chat

- **Send one.** Click the seal in a mint-green scarf next to the chat input. Search by name or keyword and check the chat name at the top. **Clicking a sticker sends it immediately.**
- **Save several.** Choose **Collect from chat** and drag across messages. Choose **Preview** in the toolbar, add a group or keywords if you like, then confirm. Press Esc to exit.
- **Send a batch.** Open **My stickers**, select up to 100 stickers and choose **Send**. Check the chat and stickers before confirming.

Quick starts on **All**. The manager starts on **Ungrouped**. Search applies to the selected group. Choose **All** on the far left to search every group.

## Versions and settings

Use the gear in any view for language, layout and backups. Active filters stay visible below search after you close Tools.

After you open the helper, it checks the public Greasy Fork version at most once every 24 hours. This request omits account details, chat content, image URLs and cookies. A red dot means an update is available. Open **About & diagnostics** to view or skip it. A new Tampermonkey menu command, **Sticker Helper · Version and updates**, works even when the seal is missing.

If an older copy has no update notice, use the [original listing](https://greasyfork.org/en/scripts/588931). Back up notes and groups before disabling duplicate copies. Keep only the latest one enabled, save drafts and reload SeaTalk.

## Use a sticker as a GIF avatar

1. Open **GIF avatars** and choose **My avatar** or **Group avatar**. For a group, you need permission to edit its avatar. Keep that group’s settings open.
2. Choose **Get from chat** to find animated stickers loaded in the current conversation, or choose **Random GIF** for a sample. Regular image attachments won’t work.
3. Review the circular preview and click the change button. Check the destination before confirming. Group changes may trigger a notification.

The confirmation button stays disabled until the preview loads. If it fails, cancel and choose another GIF. For a compatibility check, open **Settings → About & diagnostics → Avatar diagnostics** in **My avatar**, then choose **Check without changing avatar**.

## Organize, share and back up

- Ctrl-click or ⌘-click individual stickers, Shift-click a range, or drag from empty space. Choose **Organize** to rename stickers, move them to a group or add keywords.
- Create a share code for 1–100 stickers. Names and keywords are included by default. Uncheck that option to leave them out. Your friend can preview the code under **Tools → Import code**. When importing notes, the helper keeps your friend’s names by default and combines keywords without duplicates.
- Export or restore groups, names and keywords under **Settings → Backups**. Tampermonkey stores settings for each account in this browser.

## Install or update

1. Install [Tampermonkey](https://www.tampermonkey.net/). Enable **Allow User Scripts** in the extension details in Chrome or Edge. If the switch is unavailable, enable **Developer mode** on the extensions page.
2. Click the install or update button at the top of this page and confirm in Tampermonkey. To restore a 5.2 backup, import it in 5.2 before upgrading.
3. Reload SeaTalk Web and open a direct or group chat. If SeaTalk is still signing you in, reopen Quick once it’s ready. If prompted, open the heart-shaped **Favorites** tab in SeaTalk’s own sticker picker once.

**Upgrading from 5.2?** Version 5.4 reads only `STGIF3` codes and version 3 personal backups. Generate fresh codes and export a new backup after upgrading. Previously saved sticker text and private notes remain searchable in the original browser. New backups and codes omit these two fields.

[Full user guide](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/README.en.md) · [5.4.1 release notes](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/docs/release-notes-5.4.1.md)

![Three steps to install the script](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/install-sticker-helper.en.png)

![Where to enable Allow User Scripts](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/allow-user-scripts.dark.en.png)
