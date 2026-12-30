[简体中文](https://greasyfork.org/zh-CN/scripts/588931) · **English**

# SeaTalk Sticker Helper

![Find, send and organize your favorite stickers in a chat](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/seatalk-sticker-helper-banner.en.png)

Use **14 frames and 10 effects** on your own avatar or a group avatar. Pair Sea-rious Work with Fish, try Lamb on its own, or just crop a photo. Update the existing script and reload [SeaTalk Web](https://seatalkweb.com/) to keep your groups and notes. [First time? Follow the illustrated guide](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/README.en.md#install-or-update).

**New in 5.8.0**　Preview six looks with your own image. Let your chat follow the seasons or keep your favorite scene all year.

## Avatar workshop

Click the **seal → Avatars → My avatar → Current avatar** to add effects to GIF avatars and keep their original motion. You can also click **Choose file** to start with a photo. For a group you can edit, keep its settings open, select **Group avatar** and check the full group name.

![The Looks panel with six options and Sea-rious Work shown at four chat sizes.](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/workshop.en.png)

**Looks**　Pick an image, then open **Looks** to compare six styles. Hover to preview motion or click **Shuffle** for six more. Select a look and switch to **Customize** to fine-tune it without losing your crop.

**Save look**　Click the heart to keep up to 12 looks under **Saved**. The browser stores only the frame, effect and frame motion. It keeps no photos or crop positions. SeaTalk accounts in the same browser profile share these looks. Sticker backups exclude them.

- **Use a file.** Click **Choose file** for a still JPG, PNG or WebP, or an animated GIF. The workshop won’t pick a member’s picture from a group mosaic. For a mosaic or an unavailable original, use **Choose file**.
- **Use a sticker from a chat.** Click **Get from chat** for animated stickers visible in the conversation, or try **Random GIF**. Click the change button to review the original, or choose **Add effects** in the preview to edit it first. For an attachment, download the original and use **Choose file**.
- **Use a favorite.** In **My stickers**, select one supported animated GIF and choose **Set as avatar**. Using it as your personal avatar adds no new sticker. You can also edit it first. Both options keep your original favorite.

**✦ Studio** (or **✦**) on your profile card and **✦ Avatar workshop** below a group name open the same editor. Both shortcuts take you straight to **Current avatar** or **Choose file**.

**Mix and match.** Try the Lamb frame with the Fish effect. Choose **None** under **Frames** to keep the effect alone, or **None** under **Effects** for just the frame. The **frame stays on top**.

### Preview and apply

1. **Want a still picture?** Drag the photo to position it and adjust **Zoom** to crop it. Choose **None** under **Effects** and switch off **Animate frame** to save a still photo as a PNG with transparency.
2. **Want some motion?** Turn on **Animate frame** or choose an effect like Fish, Fortune or Clover. A source GIF keeps its original motion and timing.
3. **Just want the file?** Click **Save PNG** or **Save GIF**. Previewing and downloading don’t upload your image. The workshop creates square files under 2 MB. For editing, source GIFs can be rectangular, up to 20 MiB, 4,096 pixels on the longest side and 240 frames, with up to 128 million pixels across all frames.
4. **Ready to apply?** In the workshop, check the preview and your name, then click **Confirm change**. For a group, check the full group name and click **Change group avatar**. You can’t resubmit an unchanged current avatar.

SeaTalk uploads PNGs without adding a sticker. A newly made personal GIF goes into Favorites first. After a normal update, the workshop removes it only if your avatar has its own copy and the single new favorite matches the finished GIF. Group GIF avatars use the sticker directly, so it stays in Favorites. Members may receive a notification.

- **Check Favorites / Show how** – Before uploading, click **Save GIF** to keep a copy. Follow the prompt, open SeaTalk’s smiley → **♥ Favorites** and scroll to the **+** at the top. The workshop keeps your draft for **3 minutes** and returns to the preview for confirmation once it verifies the list.
- **Recheck Favorites** – If this button appears for a personal GIF, you have **3 minutes** to recheck and confirm. The check won’t add another sticker or change your avatar. Once the GIF matches, click **Confirm change**. The sticker stays in Favorites.
- **Result unconfirmed** – Check your profile or group picture and Favorites before trying again. If your avatar changed but the sticker remains, don’t resubmit. After verifying removal, the workshop watches for up to 30 seconds. If the sticker returns, you get an alert and the workshop leaves it in place.

**Diagnostics** – If you see a warning, use **Copy report** or **Export JSON** for this session. Under **Settings → About & diagnostics → Avatar diagnostics**, export up to three recent workshop sessions or choose **Clear log**. Export before reloading. Reports exclude account details, chats, images and image URLs. The helper never sends them automatically. In **My avatar**, you can also choose **Check without changing avatar**.

## Seasonal scenes

Open **Seal → Settings → General → Seasonal scenes**. Try willows and a kite in spring, waves and bubbles in summer, maple leaves in autumn or snow in winter. Only you see the scene.

![Seasonal scene controls with illustrations of spring, summer, autumn and winter](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/seasons.en.png)

- **Auto** uses the browser’s local time zone and month without requesting location access. Spring starts in March, summer in June, autumn in September and winter in December. Recognized Southern Hemisphere time zones reverse the seasons. Time zones are approximate, so you can always choose a season yourself.
- **Choose a scene** to keep it year-round. **Lights** turns on New Year lights. **Off** clears the scene. Turn off **Motion** to keep only still decorations. The system’s Reduce Motion setting also pauses movement.
- **New Year card** appears at most once per browser profile when you open SeaTalk Web while signed in on January 1–3, 2027. Choosing **Off** hides the card too.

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

**Upgrading from 5.2?** The helper reads only `STGIF3` codes and version 3 personal backups. Generate fresh codes and export a new backup after upgrading. Previously saved sticker text and private notes remain searchable in the original browser. New backups and codes omit these two fields.

[Full user guide](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/README.en.md) · [5.8.0 release notes](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/blob/main/docs/release-notes-5.8.0.md)

![Three steps to install the script](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/install-sticker-helper.en.png)

![Where to enable Allow User Scripts](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/main/docs/images/allow-user-scripts.dark.en.png)
