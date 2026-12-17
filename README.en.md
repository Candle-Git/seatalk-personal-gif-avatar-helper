[简体中文](README.md) · **English**

# SeaTalk Sticker Helper · v5.4.1

[First-time setup](#install-or-update) · [Update](https://greasyfork.org/en/scripts/588931) · [How to use](#start-in-a-chat) · [Release notes](docs/release-notes-5.4.1.md) · [Report an issue](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/issues)

![The seal in a mint-green scarf helps you find, send and organize favorite stickers](docs/images/seatalk-sticker-helper-banner.en.svg)

## Install or update

Use the **same desktop browser and profile** you use for SeaTalk. First install Tampermonkey so your browser can run scripts, then install the helper. The illustrations show Chrome.

**Already using the helper?** Save any drafts, open the [original listing](https://greasyfork.org/en/scripts/588931), follow step 3 to confirm the update, then reload SeaTalk. Updating in place keeps your groups and notes. To restore a 5.2 backup, read [Older backups](#older-backups) before updating.

### Step 1 · Install Tampermonkey

- **Chrome** – Open [Tampermonkey in the Chrome Web Store](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo?hl=en). Click **Add to Chrome → Add extension**.
- **Edge** – Open [Tampermonkey in Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/iikmkjmpaadaobahmlepeloendndfphd). Click **Get → Add extension**.

If the button says **Remove from Chrome** or **Remove**, Tampermonkey is already installed. Go to step 2.

![Choose Add to Chrome on the Tampermonkey store page, then Add extension in the prompt](docs/images/setup-1-extension.en.svg)

### Step 2 · Turn on Allow User Scripts

1. Open a new tab. Paste `chrome://extensions/` into the **address bar** and press Enter. In Edge, use `edge://extensions/`.
2. Find **Tampermonkey** in the list. Make sure it’s enabled, then click **Details**.
3. Scroll down and switch on **Allow User Scripts**. This is a separate switch from the one that enables the extension.

![Open Details on the Tampermonkey card, then turn on Allow User Scripts on its details page](docs/images/setup-2-permission.en.svg)

**Can’t find the switch?** In Chrome 138 or later, check that you’re on Tampermonkey’s details page. For Chrome 137 or earlier, or Edge without this option, follow [Tampermonkey’s instructions](https://www.tampermonkey.net/faq.php?locale=en&q=Q209) to enable **Developer mode** on the extensions page. If your organization locks the setting, contact your administrator.

### Step 3 · Install SeaTalk Sticker Helper

1. Open [SeaTalk Sticker Helper on Greasy Fork](https://greasyfork.org/en/scripts/588931) and click the green **Install this script** button.
2. In the Tampermonkey tab, check the script name and the site `seatalkweb.com`. Click **Install**, or **Update** if you already have the script.

![Click Install this script on Greasy Fork, then Install on the Tampermonkey confirmation page](docs/images/setup-3-script.en.svg)

### Step 4 · Find the seal

Sign in to [SeaTalk Web](https://seatalkweb.com/). If it’s already open, save any drafts and reload the page. Open a direct or group chat where you can type a message. Click the **seal in a mint-green scarf** on the toolbar above the message box.

![Click the seal beside the smiley on the chat toolbar to see Quick, My stickers and GIF avatars](docs/images/setup-4-seal.en.svg)

**If Quick opens, you’re all set.** Close it with the × at the top right. **Clicking a sticker in Quick sends it immediately.**

### Troubleshooting installation

| What you see | What to try |
| --- | --- |
| Code, a downloaded file or no installation prompt | No need to copy any code. Check both switches in step 2, reload Greasy Fork and click **Install this script** again. |
| No seal after reloading | Click the puzzle icon in the browser toolbar → **Tampermonkey → Dashboard**. Check that SeaTalk Sticker Helper is enabled and Tampermonkey has site access to `seatalkweb.com`. Reload and open a chat with a message box. |
| The seal appears but the picker is empty | Click SeaTalk’s own sticker button and open the heart-shaped **Favorites** tab once. Reopen Quick. If it’s still empty, see [When favorites don’t appear](#when-favorites-dont-appear). |
| The old panel still appears | Back up your groups and notes. In the Tampermonkey dashboard, disable older copies, leave the latest one enabled and reload SeaTalk. |

[Installation checklist](docs/images/install-sticker-helper.en.png) · [Find the permission from the toolbar icon](docs/images/allow-user-scripts.dark.en.png)

## Start in a chat

Click the **seal** beside the chat input to switch between **Quick**, **My stickers** and **GIF avatars**. The compact and expanded panels share the same navigation.

| I want to… | How |
| --- | --- |
| Send one sticker | Search by name or keyword, such as “laugh.” Check the chat name at the top. **Clicking a sticker sends it immediately.** |
| Save several stickers | Choose **Collect from chat** and drag across messages. Choose **Preview** in the toolbar, add a group or keywords if you like, then confirm. Duplicates count once. Press Esc to exit. |
| Send a batch | Open **My stickers**, select up to 100 stickers and choose **Send**. Check the chat, stickers and count before confirming. |

**Quick starts on All. The manager starts on Ungrouped.** Search applies to the selected group. Choose **All** on the far left to search every group.

## Versions and settings

Use the gear in any view for language, layout and backups. Active filters stay visible below search after you close Tools.

After you open the helper, it checks the public Greasy Fork version at most once every 24 hours. This request omits account details, chat content, image URLs and cookies. A red dot means an update is available. Open **About & diagnostics** to view or skip it. A new Tampermonkey menu command, **Sticker Helper · Version and updates**, works even when the seal is missing.

## Use a sticker as a GIF avatar

1. Open **GIF avatars** and choose **My avatar** or **Group avatar**. For a group, you need permission to edit its avatar. Keep that group’s settings open.
2. Choose **Get from chat** to find animated stickers loaded in the current conversation, or choose **Random GIF** for a sample. Regular image attachments won’t work.
3. Review the circular preview and click the change button. Check the destination before confirming. Group changes may trigger a notification.

The confirmation button stays disabled until the preview loads. If it fails, cancel and choose another GIF. For a compatibility check, open **Settings → About & diagnostics → Avatar diagnostics** in **My avatar**, then choose **Check without changing avatar**.

## Manage your favorites

**Clicking a card in the manager selects it.** Ctrl-click or ⌘-click to add or remove individual stickers, Shift-click a range, or drag from empty space to select an area. Selections persist across pages and filters. Click the selection count to review the batch or the page number to jump. Choose **Edit** for one sticker or **Organize** for several. Find removal under **More actions** and review before confirming.

- **Organize.** Choose **Organize** to rename stickers, move them to a group or add keywords. Blank fields keep existing values. You’ll see how many names would change before you replace them.
- **Share.** Select 1–100 stickers and choose **Share**. Names and keywords are included by default. Uncheck that option to leave them out. Your friend can preview the code under **Tools → Import code**. The helper skips existing favorites. When importing notes, it keeps your friend’s names by default and combines keywords without duplicates.
- **Back up.** Export a JSON file under **Settings → Backups**. On another computer, sign in to the same account, choose the file, review it and confirm. The backup includes names, keywords, groups, manual image formats and review status. SeaTalk supplies the images.

## When favorites don’t appear

- **Just signed in?** Wait for the chat list to load, then close and reopen Quick. If prompted, open the heart-shaped **Favorites** tab in SeaTalk’s own sticker picker once.
- **Just added a sticker?** The manager syncs automatically. Choose **Tools → Sync favorites** to read the list from the current page immediately. This action makes no new server request.
- **Switched accounts?** Reload the page and reopen the helper. If the helper couldn’t confirm a send, check the chat before trying again.

## Older backups

Tampermonkey stores settings for each account in this browser. Version 5.4 reads only `STGIF3` share codes and version 3 personal backups (`schema: 3`). Restore a 5.2 backup in 5.2 before updating in place. Generate fresh codes after upgrading, and export a new backup before moving to another computer.

Previously saved sticker text and private notes remain searchable in the original browser. New backups and share codes omit those two fields. Keep your 5.2 backup if you need an archive.
