[简体中文](https://greasyfork.org/zh-CN/scripts/588931) · **English**

# SeaTalk Sticker Helper · v5.5.1 Christmas edition

![Find, send and organize your favorite stickers in a chat](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/seatalk-sticker-helper-banner.en.png)

**Merry Christmas!** The seal has a Santa hat. You can now crop, preview and apply a still photo in the workshop. The workshop also recognizes group photos it previously mistook for mosaics. Update the existing script and reload [SeaTalk Web](https://seatalkweb.com/) to keep your groups and notes. [First time? Follow the illustrated guide](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/README.en.md#install-or-update).

## Avatar workshop

**Want snow on your current GIF?** Above the message box, click the **seal → Avatars → My avatar → Current avatar**. Choose **Effect → Snow**. Your animation keeps moving. For a group you can edit, keep its settings open and choose **Group avatar** under **Avatars**.

![Choose Current avatar and try Candy and Snow on an animated seal. Check the small previews before confirming.](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/workshop.en.png)

- **Use a file.** Click **Choose file** for a still JPG, PNG or WebP, or an animated GIF. The workshop won’t pick a member’s picture from a group mosaic. For a mosaic or an unavailable original, use **Choose file**.
- **Use a sticker from a chat.** Click **Get from chat** for animated stickers visible in the conversation, or try **Random GIF**. Click the change button to review the original, or choose **Add effects** in the preview to edit it first. For an attachment, download the original and use **Choose file**.
- **Use a favorite.** In **My stickers**, select one supported animated GIF and choose **Set as avatar**. Using it as your personal avatar adds no new sticker. You can also edit it first. Both options keep your original favorite.

**✦ Studio** (or **✦**) on your profile card and **✦ Avatar workshop** below a group name open the same editor. Both shortcuts take you straight to **Current avatar** or **Choose file**.

### Preview and apply

1. **Crop or add a frame.** Each time you choose a still image from your computer, **Frame** and **Effect** reset to **None**. Drag and zoom to crop, or add just a **Candy** or **Cookie** frame. The resulting PNG keeps the transparent areas.
2. **Want a moving photo?** Try **Snow**, **Blizzard**, **Hearts** or **Confetti**. GIF avatars keep their original motion and timing even with **Effect** set to **None**.
3. **Just want the file?** Click **Save PNG** or **Save GIF**. Previewing and downloading don’t upload your image. The workshop creates square files under 2 MB. For editing, source GIFs can be rectangular, up to 20 MiB, 4,096 pixels on the longest side and 240 frames, with up to 128 million pixels across all frames.
4. **Ready to apply?** In the workshop, check the preview and your name, then click **Confirm change**. For a group, check the full group name and click **Change group avatar**. You can’t resubmit an unchanged current avatar.

The workshop uses SeaTalk’s built-in avatar uploader for PNGs. No sticker is added. The workshop adds a newly made personal GIF to Favorites temporarily. It removes it only after verifying that the avatar has its own copy and the single newly added sticker matches the finished GIF. A group GIF avatar uses the sticker directly, so it stays in Favorites. Group members may receive a notification.

If the result is unconfirmed, check the actual picture on your profile or in group settings before trying again. For a GIF, check Favorites too. To check compatibility, open **Settings → About & diagnostics → Avatar diagnostics** in **My avatar** and choose **Check without changing avatar**.

## Christmas decorations

During the holidays, a Christmas card appears once when you open SeaTalk Web while signed in. You can dismiss it. If you’ve seen it in this browser, updating won’t show it again. Click the seal and open **Settings → General → Christmas edition** for **Snowfall**, **Still** and **Off**. Snowfall pauses when Reduce Motion is on.

From **January 1, 2027 at 00:00** in your browser’s local time, the greeting no longer appears. Snowfall and decorations are off by default. If you chose **Still** or **Off**, that choice stays in place. You can turn snowfall back on anytime. Your exported avatars stay the same.

## Find the seal in a chat

Click the seal in a mint-green scarf above the message box to switch between **Quick**, **My stickers** and **Avatars**.

- **Send one.** In Quick, search by name or keyword and check the chat name at the top. **Clicking a sticker sends it immediately.**
- **Save several.** Choose **Collect from chat** and drag across messages. Choose **Preview** in the toolbar, add a group or keywords if you like, then confirm. Press Esc to exit.
- **Send a batch.** Open **My stickers**, select up to 100 stickers and choose **Send**. Check the chat and stickers before confirming.

Quick starts on **All**. The manager starts on **Ungrouped**. Search applies to the selected group. Choose **All** on the far left to search every group.

## Versions and settings

Use the gear in any view for language, layout and backups. Active filters stay visible below search after you close Tools.

After you open the helper, it checks the public Greasy Fork version at most once every 24 hours. This request omits account details, chat content, image URLs and cookies. A red dot means an update is available. Open **About & diagnostics** to view or skip it. If the seal is missing, open **Sticker Helper · Version and updates** from the Tampermonkey menu.

If an older copy has no update notice, use the [original listing](https://greasyfork.org/en/scripts/588931). Back up notes and groups before disabling duplicate copies. Keep only the latest one enabled, save drafts and reload SeaTalk.

## Organize, share and back up

- Ctrl-click or ⌘-click individual stickers, Shift-click a range, or drag from empty space. Choose **Organize** to rename stickers, move them to a group or add keywords.
- Create a share code for 1–100 stickers. Names and keywords are included by default. Uncheck that option to leave them out. Your friend can preview the code under **Tools → Import code**. When importing notes, the helper keeps your friend’s names by default and combines keywords without duplicates.
- Export or restore groups, names and keywords under **Settings → Backups**. Tampermonkey stores settings for each account in this browser.

## Install or update

1. Install [Tampermonkey](https://www.tampermonkey.net/). Enable **Allow User Scripts** in the extension details in Chrome or Edge. If the switch is unavailable, enable **Developer mode** on the extensions page.
2. Click the install or update button at the top of this page and confirm in Tampermonkey. To restore a 5.2 backup, import it in 5.2 before upgrading.
3. Reload SeaTalk Web and open a direct or group chat. If SeaTalk is still signing you in, reopen Quick once it’s ready. If prompted, open the heart-shaped **Favorites** tab in SeaTalk’s own sticker picker once.

**Upgrading from 5.2?** Version 5.5 reads only `STGIF3` codes and version 3 personal backups. Generate fresh codes and export a new backup after upgrading. Previously saved sticker text and private notes remain searchable in the original browser. New backups and codes omit these two fields.

[Full user guide](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/README.en.md) · [5.5.1 release notes](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/docs/release-notes-5.5.1.md)

![Three steps to install the script](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/install-sticker-helper.en.png)

![Where to enable Allow User Scripts](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/allow-user-scripts.dark.en.png)
