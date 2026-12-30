[简体中文](README.md) · **English**

# SeaTalk Sticker Helper

[First-time setup](#install-or-update) · [Update](https://greasyfork.org/en/scripts/588931) · [Avatar workshop](#avatar-workshop) · [Use a sticker](#use-a-sticker-as-a-gif-avatar) · [Quick](#start-in-a-chat) · [Release notes](docs/release-notes-5.8.0.md) · [Report an issue](https://github.com/Candle-Git/seatalk-personal-gif-avatar-helper/issues)

![The seal in a mint-green scarf helps you find, send and organize favorite stickers](docs/images/seatalk-sticker-helper-banner.en.svg)

Use **14 frames and 10 effects** on your own avatar or a group avatar. Pair Sea-rious Work with Fish, try Lamb on its own, or just crop a photo. [Open the workshop](#avatar-workshop) · [Seasonal scenes](#seasonal-scenes)

**New in 5.8.0**　Preview six looks with your own image. Let your chat follow the seasons or keep your favorite scene all year.

## Install or update

**Where will the seal appear?** In a chat on [SeaTalk Web](https://seatalkweb.com/) in your desktop browser. The script’s icon won’t appear in the SeaTalk desktop or mobile app.

You need two things the first time. **Tampermonkey** lets the browser run scripts. **SeaTalk Sticker Helper** adds the seal to the chat toolbar. Use the same browser profile you use for SeaTalk. The illustrations show Chrome. Click any of them to zoom in.

**Already using the helper?** Save any drafts, open the [original listing](https://greasyfork.org/en/scripts/588931), follow step 3 to confirm the update, then reload SeaTalk. Updating in place keeps your groups and notes. To restore a 5.2 backup, read [Older backups](#older-backups) before updating.

### Step 1 · Install Tampermonkey

- **Chrome** – Open [Tampermonkey in the Chrome Web Store](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo?hl=en). Click **Add to Chrome → Add extension**.
- **Edge** – Open [Tampermonkey in Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/iikmkjmpaadaobahmlepeloendndfphd). Click **Get → Add extension**.

**Is this the right extension?** Look for Tampermonkey’s black square with two white dots. The store links above go straight to the extension. If you see **Remove from Chrome** or **Remove**, it’s already installed. Go to step 2.

![Choose Add to Chrome on the Tampermonkey store page, then Add extension in the prompt](docs/images/setup-1-extension.en.svg)

### Step 2 · Turn on Allow User Scripts

1. Click **+** to open a new tab. Paste `chrome://extensions/` into the **address bar** and press Enter. In Edge, use `edge://extensions/`.
2. Find **Tampermonkey** in the list. Make sure it’s enabled, then click **Details**.
3. Scroll down and switch on **Allow User Scripts**. This is a separate switch from the one that enables the extension.

![Open Details on the Tampermonkey card, then turn on Allow User Scripts on its details page](docs/images/setup-2-permission.en.svg)

**Can’t find the switch?** In Chrome 138 or later, check that you’re on Tampermonkey’s details page. For Chrome 137 or earlier, or Edge without this option, follow [Tampermonkey’s instructions](https://www.tampermonkey.net/faq.php?locale=en&q=Q209) to enable **Developer mode** on the extensions page. If your organization locks the setting, contact your administrator.

### Step 3 · Install SeaTalk Sticker Helper

1. Open [SeaTalk Sticker Helper on Greasy Fork](https://greasyfork.org/en/scripts/588931) and click the green **Install this script** button.
2. In the Tampermonkey tab, check the script name and the site `seatalkweb.com`. Click **Install**, or **Update** if you already have the script.

**If the listing still shows an older version**, open the [5.8.0 script on GitHub](https://raw.githubusercontent.com/Candle-Git/seatalk-personal-gif-avatar-helper/v5.8.0/SeaTalk-Personal-GIF-Avatar-Helper.user.js) after installing Tampermonkey. Check the version before confirming. Use one installation source and keep only one copy enabled.

![Click Install this script on Greasy Fork, then Install on the Tampermonkey confirmation page](docs/images/setup-3-script.en.svg)

**Did it install?** Click the puzzle piece in the top-right corner of your browser, then **Tampermonkey → Dashboard**. Under **Installed Userscripts**, find **SeaTalk Sticker Helper** and check that its switch is on. Seeing Tampermonkey in the browser’s extension list only confirms you finished step 1.

![Open the Tampermonkey Dashboard and check that SeaTalk Sticker Helper is enabled under Installed Userscripts](docs/images/check-script.en.svg)

**No row for the helper?** Repeat step 3 and make sure you click the second **Install** button on the Tampermonkey page. If you opened the link from a chat, check that it opened in the same browser as SeaTalk.

### Step 4 · Reload and find the seal in a chat

1. Go back to [SeaTalk Web](https://seatalkweb.com/) and sign in. If it’s already open, save your drafts and reload that tab with **Ctrl + R** (**⌘ + R** on Mac).
2. Wait for the chat list to load. Open a direct or group chat where you can type a message. **The seal only appears when there’s a message box.**
3. Look at the toolbar just above the message box. Click the **seal in a mint-green scarf** next to the smiley.

![Click the seal beside the smiley on the chat toolbar to see Quick, My stickers and Avatars](docs/images/setup-4-seal.en.svg)

**If Quick opens, you’re all set.** Just checking? Close it with the × at the top right. **Clicking a sticker in Quick sends it immediately.** To change your picture, choose [Avatars](#avatar-workshop) at the top.

### Troubleshooting installation

| What you see | What to try |
| --- | --- |
| Code, a downloaded file or no installation prompt | No need to copy any code. Check both switches in step 2, reload Greasy Fork and click **Install this script** again. |
| The script is enabled, but there’s no seal | Check for `seatalkweb.com` in the address bar and a message box in the chat. In Tampermonkey’s extension details from step 2, check **Allow User Scripts** and site access for SeaTalk, then reload the SeaTalk tab. |
| The seal appears but the picker is empty | Click SeaTalk’s own sticker button and open the heart-shaped **Favorites** tab once. Reopen Quick. If it’s still empty, see [When favorites don’t appear](#when-favorites-dont-appear). |
| The old panel still appears | Back up your groups and notes. In the Tampermonkey dashboard, disable older copies, leave the latest one enabled and reload SeaTalk. |

[Installation checklist](docs/images/install-sticker-helper.en.png) · [Find the permission from the toolbar icon](docs/images/allow-user-scripts.dark.en.png)

## Avatar workshop

Click the **seal → Avatars → My avatar → Current avatar** to add effects to GIF avatars and keep their original motion. You can also click **Choose file** to start with a photo.

![The Looks panel with six options and Sea-rious Work shown at four chat sizes.](docs/images/workshop.en.png)

**Looks**　Pick an image, then open **Looks** to compare six styles. Hover to preview motion or click **Shuffle** for six more. Select a look and switch to **Customize** to fine-tune it without losing your crop.

**Save look**　Click the heart to keep up to 12 looks under **Saved**. The browser stores only the frame, effect and frame motion. It keeps no photos or crop positions. SeaTalk accounts in the same browser profile share these looks. Sticker backups exclude them.

**Changing a group picture?** Open a group you can edit. Click **…** at the top right and keep group settings open. Choose **seal → Avatars → Group avatar** and check the full group name. Members can see the change and may receive a notification.

### Pick an image

| Start with | What to choose |
| --- | --- |
| Your current picture or the group’s | Click **Current avatar**. The workshop won’t pick a member’s picture from a group mosaic. For a mosaic or an unavailable original, use **Choose file**. |
| A photo or GIF on your computer | Click **Choose file**. Select a still JPG, PNG or WebP, or an animated GIF. Rectangular images work too. |
| A sticker or sample | Click **[Get from chat](#use-a-sticker-as-a-gif-avatar)** or **Random GIF**. Click the change button to review the original, or choose **Add effects** in the preview to edit it first. |

**You can also start from your profile or group settings.** Click your picture at the top left of SeaTalk and choose **✦ Studio** (**✦** if space is tight). In group settings, click **✦ Avatar workshop** below the group name. Both shortcuts open the same editor with the destination selected. Pick **Current avatar** or **Choose file**. SeaTalk’s own **Edit** button still works as usual.

### Try a frame or an effect

**Just want to crop a photo?** Each time you choose a local photo the decorations reset. Drag the image or press the arrow keys to position it. Use **Zoom** to resize the image or **↺** to reset the crop. You can apply the photo as soon as the crop looks right.

1. **Pick a frame.** Try Sea-rious Work, New Year or Lamb. Turn on **Animate frame** to add motion. The **frame stays on top** so its details stay visible.
2. **Choose an effect.** Try Fish, Fortune or Clover. Choose **None** under **Frames** for the effect alone, or **None** under **Effects** for just the frame.
3. **Check the small previews** at 32, 40, 45 and 48 pixels. **Save PNG** or **Save GIF** downloads the result. Previewing and downloading leave your avatar unchanged and don’t upload the image.

**Which format will I get?** A still photo with no effect and **Animate frame** off saves as a PNG with transparency. Adding motion creates a looping GIF. A source GIF keeps its original animation and timing, even with a static frame. To change your current avatar, edit it first.

The workshop creates square files under 2 MB. For editing, source GIFs can be up to 20 MiB, 4,096 pixels on the longest side and 240 frames, with a total of up to 128 million pixels across all frames. If you reach a limit, try a shorter GIF or a lower resolution.

### Apply your avatar when ready

| Workshop result | What to do | What happens in Favorites |
| --- | --- | --- |
| Still PNG | In the workshop, check the preview and your name, then click **Confirm change**. For a group, check the full group name and click **Change group avatar**. | The workshop uses SeaTalk’s built-in avatar uploader. No sticker is added. |
| Personal GIF | Check your name and the animation, then choose **Confirm change**. | The workshop adds the GIF to Favorites. After a normal update, it removes the sticker only if your avatar has its own copy and the single new favorite matches the finished GIF. |
| Group GIF | Check the full group name and the animation, choose **Change group avatar**, then check the result in group settings. | The group avatar uses the sticker directly, so it stays in Favorites. |

**The workshop sends no messages.** Here’s what to do if you see a prompt.

- **Seeing “Crop in SeaTalk” for your profile picture?** Click it to finish cropping and save in SeaTalk. If uploading is unavailable, choose **Save PNG** to keep the file on your computer.
- **Check Favorites / Show how** – Before uploading, click **Save GIF** to keep a copy. Follow the prompt, open SeaTalk’s smiley above the message box, choose **♥ Favorites** and scroll to the **+** at the top. The workshop keeps your draft for **3 minutes**. Once it verifies the list, the preview reopens for confirmation. If you see duplicate or conflicting entries, wait for the list to load correctly.
- **Recheck Favorites** – If this button appears for a personal GIF, you have **3 minutes** to recheck and confirm. The check won’t add another sticker or change your avatar. Once the GIF in Favorites matches your preview, click **Confirm change**. **The sticker stays in Favorites** after this step.
- **Open My stickers** – If the workshop can’t finish checking, use this button to select the saved GIF and choose **Set as avatar**. If you see **Review sticker**, the new GIF differs from the original. Review it before deciding whether to use it.
- **Update unconfirmed** – Check your profile or group settings and Favorites before trying again. If you see **Reviewed**, click it only after checking.

**Avatar updated but the sticker is still there?** If removal was skipped or unconfirmed, check **♥ Favorites**. You don’t need to change your avatar again. After verifying removal, the workshop watches this page for up to 30 seconds. If the sticker reappears, you get one alert and the workshop leaves it in place.

**Need help?** If the workshop shows a warning, use **Copy report** or **Export JSON** to save the current session. Under **Settings → About & diagnostics → Avatar diagnostics**, view **Latest workshop steps**, export up to three recent workshop sessions or choose **Clear log**. Reloading clears the workshop history, so export first.

Reports include versions, system details, steps, timings and error codes. They exclude account details, chat content, images and image URLs. The helper never sends reports automatically. Review them before sharing.

## Use a sticker as a GIF avatar

Suppose someone just sent an animated star and you want it as your profile picture (DP). **You can use the sticker right in that chat.** No need to download it or ask them to send it again.

### 1. Bring the sticker into view

1. Open that conversation in [SeaTalk Web](https://seatalkweb.com/). Scroll until you can see the sticker in the message history. Close SeaTalk’s sticker picker and keep the message on screen.
2. Click the **seal** above the message box. At the top of the panel, choose **Avatars → My avatar**. Choose **My avatar** even if you found the sticker in a group.
3. Click **Get from chat** just below **Current avatar** and **Choose file**. Wait for **Finding…** to finish. The helper checks animated stickers visible in the chat.

![Keep the star on screen, open Avatars, select My avatar and click Get from chat](docs/images/avatar-1-scan.en.svg)

**Already in Favorites?** Click the seal, open **My stickers**, select one supported animated GIF and click **Set as avatar**. Add a frame or effect if you like. Check your name and the preview, then click **Confirm change**. Your original favorite stays in place, and using it as is adds no duplicate. No need to send it first.

### 2. Check the square preview

The helper picks the most recent match first. If you see a cloud but want the star, find **GIFs found in this chat** and click **Use** beside the star. Check that the square preview now shows the star. Your profile picture hasn’t changed yet.

![Choose Use beside the star, check the square preview, then find Change my avatar at the bottom](docs/images/avatar-2-choose.en.svg)

**Missing a sticker?** Each scan shows up to three matching stickers. Scroll until the one you want is near the bottom of the chat and click **Get from chat** again. This button finds animated stickers only. For a GIF sent as an image or attachment, download the original and use **Choose file**.

### 3. Use the original or add effects

Want snow around the star? Click **Add effects** in the preview and [try a frame or an effect](#try-a-frame-or-an-effect). To use the original, follow these two steps.

1. Click the blue **Change my avatar…** button at the bottom. In the **Change my avatar?** dialog, check the image and the words **My personal avatar**. Just trying it out? Click **Cancel** to leave your avatar unchanged.
2. To apply it, wait for the preview to load and click **Confirm change**. When you see **GIF applied!**, click **Love it!** to close the message. If the old picture lingers, reload and check before trying again.

![Check My personal avatar and the star, click Confirm change and look for GIF applied!](docs/images/avatar-3-confirm.en.svg)

**Confirm change is greyed out?** Wait for the preview. If it fails to load, click **Cancel** and choose another sticker. For a compatibility check, open **Settings → About & diagnostics → Avatar diagnostics** in **My avatar** and select **Check without changing avatar**.

<details>
<summary>I want to change a group avatar</summary>

You’ll need permission to edit the group avatar. Open the target group, click **…** at the top right and keep the group settings open. Choose **Avatars → Group avatar** and check the group name. Pick a sticker, click **Review group avatar**, then double-check the group name and image before you click **Confirm change**. Group members may receive a notification.

</details>

## Start in a chat

Click the **seal** beside the chat input to switch between **Quick**, **My stickers** and **Avatars**. The compact and expanded panels share the same navigation.

| I want to… | How |
| --- | --- |
| Send one sticker | Search by name or keyword, such as “laugh.” Check the chat name at the top. **Clicking a sticker sends it immediately.** |
| Save several stickers | Choose **Collect from chat** and drag across messages. Choose **Preview** in the toolbar, add a group or keywords if you like, then confirm. Duplicates count once. Press Esc to exit. |
| Send a batch | Open **My stickers**, select up to 100 stickers and choose **Send**. Check the chat, stickers and count before confirming. |

**Quick starts on All. The manager starts on Ungrouped.** Search applies to the selected group. Choose **All** on the far left to search every group.

## Seasonal scenes

Open **Seal → Settings → General → Seasonal scenes**. Try willows and a kite in spring, waves and bubbles in summer, maple leaves in autumn or snow in winter. Only you see the scene.

![Seasonal scene controls with illustrations of spring, summer, autumn and winter](docs/images/seasons.en.png)

- **Auto** uses the browser’s local time zone and month without requesting location access. Spring starts in March, summer in June, autumn in September and winter in December. Recognized Southern Hemisphere time zones reverse the seasons. Time zones are approximate, so you can always choose a season yourself.
- **Choose a scene** to keep it year-round. **Lights** turns on New Year lights. **Off** clears the scene. Turn off **Motion** to keep only still decorations. The system’s Reduce Motion setting also pauses movement.
- **New Year card** appears at most once per browser profile when you open SeaTalk Web while signed in on January 1–3, 2027. Choosing **Off** hides the card too.

## Versions and settings

Use the gear in any view for language, layout and backups. Active filters stay visible below search after you close Tools.

After you open the helper, it checks the public Greasy Fork version at most once every 24 hours. This request omits account details, chat content, image URLs and cookies. A red dot means an update is available. Open **About & diagnostics** to view or skip it. If the seal is missing, open **Sticker Helper · Version and updates** from the Tampermonkey menu.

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

Tampermonkey stores settings for each account in this browser. The helper reads only `STGIF3` share codes and version 3 personal backups (`schema: 3`). Restore a 5.2 backup in 5.2 before updating in place. Generate fresh codes after upgrading, and export a new backup before moving to another computer.

Previously saved sticker text and private notes remain searchable in the original browser. New backups and share codes omit those two fields. Keep your 5.2 backup if you need an archive.
