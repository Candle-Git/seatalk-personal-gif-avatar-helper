[简体中文](README.md) · **English**

# SeaTalk Sticker Helper · v5.4.1

[Install or update](https://greasyfork.org/en/scripts/588931) · [Release notes](docs/release-notes-5.4.1.md) · [Report an issue](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/issues)

![The seal in a mint-green scarf helps you find, send and organize favorite stickers](docs/images/seatalk-sticker-helper-banner.en.svg)

> **Click the seal beside the chat input to switch between Quick, My stickers and GIF avatars.** The compact picker and expanded panel use the same navigation. Update the existing script and reload [SeaTalk Web](https://seatalkweb.com/). Your groups and notes stay in place.

## Start in a chat

Click the **seal in a mint-green scarf** next to the chat input to open **Quick**.

| I want to… | How |
| --- | --- |
| Send one sticker | Search by name or keyword, such as “laugh.” Check the chat name at the top. **Clicking a sticker sends it immediately.** |
| Save several stickers | Choose **Collect from chat** and drag across messages. Choose **Preview** in the toolbar, add a group or keywords if you like, then confirm. Duplicates count once. Press Esc to exit. |
| Send a batch | Open **My stickers**, select up to 100 stickers and choose **Send**. Check the chat, stickers and count before confirming. |

**Quick starts on All. The manager starts on Ungrouped.** Search applies to the selected group. Choose **All** on the far left to search every group.

## Versions and settings

Use the gear in any view for language, layout and backups. Active filters stay visible below search after you close Tools.

After you open the helper, it checks the public Greasy Fork version at most once every 24 hours. This request omits account details, chat content, image URLs and cookies. A red dot means an update is available. Open **About & diagnostics** to view or skip it. A new Tampermonkey menu command, **Sticker Helper · Version and updates**, works even when the seal is missing.

If an older copy has no update notice, use the [original listing](https://greasyfork.org/en/scripts/588931). Back up notes and groups before disabling duplicate copies. Keep only the latest one enabled, save drafts and reload SeaTalk.

## Use a sticker as a GIF avatar

1. Open **GIF avatars** and choose **My avatar** or **Group avatar**. For a group, you need permission to edit its avatar. Keep that group’s settings open.
2. Choose **Get from chat** to find animated stickers loaded in the current conversation, or choose **Random GIF** for a sample. Regular image attachments won’t work.
3. Review the circular preview and click the change button. Check the destination before confirming. Group changes may trigger a notification.

The confirmation button stays disabled until the preview loads. If it fails, cancel and choose another GIF. For a compatibility check, open **Settings → About & diagnostics → Avatar diagnostics** in **My avatar**, then choose **Check without changing avatar**.

## Install or update

1. Install [Tampermonkey](https://www.tampermonkey.net/). Enable **Allow User Scripts** in the extension details in Chrome or Edge. If you don’t see the switch, enable **Developer mode** on the extensions page.
2. Open the [original Greasy Fork listing](https://greasyfork.org/en/scripts/588931) and confirm the installation or update in Tampermonkey. To restore a 5.2 backup, read [Older backups](#older-backups) first.
3. Reload [SeaTalk Web](https://seatalkweb.com/) and open a direct or group chat. Look for the seal on the chat toolbar.

<details>
<summary>Show installation steps and browser permissions</summary>

![Three steps to install the script](docs/images/install-sticker-helper.en.png)

![Where to enable Allow User Scripts](docs/images/allow-user-scripts.dark.en.png)

</details>

## Manage your favorites

**Clicking a card in the manager selects it.** Ctrl-click or ⌘-click to add or remove individual stickers, Shift-click a range, or drag from empty space to select an area. Selections persist across pages and filters. Click the selection count to review the batch or the page number to jump. Choose **Edit** for one sticker or **Organize** for several. Find removal under **More actions** and review before confirming.

- **Organize.** Choose **Organize** to rename stickers, move them to a group or add keywords. Blank fields keep existing values. You’ll see how many names would change before you replace them.
- **Share.** Select 1–100 stickers and choose **Share**. Names and keywords are included by default. Uncheck that option to leave them out. Your friend can preview the code under **Tools → Import code**. The helper skips existing favorites. When importing notes, it keeps your friend’s names by default and combines keywords without duplicates.
- **Back up.** Export a JSON file under **Settings → Backups**. On another computer, sign in to the same account, choose the file, review it and confirm. The backup includes names, keywords, groups, manual image formats and review status. SeaTalk supplies the images.

## When favorites don’t appear

- **Just signed in?** Wait for the chat list to load, then close and reopen Quick. If prompted, open the heart-shaped **Favorites** tab in SeaTalk’s own sticker picker once.
- **Just added a sticker?** The manager syncs automatically. Choose **Tools → Sync favorites** to read the list from the current page immediately. This action makes no new server request.
- **Switched accounts?** Reload the page and reopen the helper. If the helper couldn’t confirm a send, check the chat before trying again.

- **Still seeing the old panel?** Check the Tampermonkey dashboard for duplicate installations. Disable the older copy, keep the current helper enabled and reload the page.

## Older backups

Tampermonkey stores settings for each account in this browser. Version 5.4 reads only `STGIF3` share codes and version 3 personal backups (`schema: 3`). Restore a 5.2 backup in 5.2 before updating in place. Generate fresh codes after upgrading, and export a new backup before moving to another computer.

Previously saved sticker text and private notes remain searchable in the original browser. New backups and share codes omit those two fields. Keep your 5.2 backup if you need an archive.
