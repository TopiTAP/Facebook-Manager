# Reproduce the 50-second demo

[Watch with English captions](https://topitap.github.io/Facebook-Manager/#demo) · [Setup](../README.md#run-from-source-on-windows) · [Roman Urdu](QUICKSTART-UR.md)

The film uses an isolated Windows workspace, fictional Pages and an original flower clip. You can repeat the workflow with your own short video. All of the steps below work without a Facebook connection, browser sign-in, tokens or publishing permission. Use a fresh workspace so the counts match. Existing users can use a separate Windows account for practice.

## 1. Make a practice profile

In **Local Profiles** (`Ctrl+4`), add `Practice`. In **Add Facebook Page** (`Ctrl+6`), select it and register `Sample Garden`, ID `90123`. Leave the Page disconnected. To match the directory in the film, add `Urban Bloom`, ID `90124`, to the same profile. It receives no posts.

Open **Facebook Pages** (`Ctrl+5`). The entries in this directory are local records. Press `Ctrl+T` twice to compare the two themes.

| [Dark](screens/dark.webp)                                                 | [Light](screens/light.webp)                             |
| ------------------------------------------------------------------------- | ------------------------------------------------------- |
| ![Sample Garden and Urban Bloom in the dark directory](screens/dark.webp) | ![The same directory in light mode](screens/light.webp) |

## 2. Import two local drafts

To explore the composer, choose **Command Studio → Quick Composer → Text Post**. Type a caption and leave it unsaved so it does not change the count. Press `Ctrl+K` and search for **Bulk CSV Dispatch**, or press `Ctrl+7`.

1. Select **Import CSV** and open [examples/campaign.csv](../examples/campaign.csv) from the extracted source tree.
2. Check the destination ID `90123` and both **Draft** selectors. The comma in the first caption and the line break in the second are intentional. The table should contain exactly two items.
3. Select **Queue (2)**. In **Automation Pipeline** (`Ctrl+8`), expect **2 local drafts** and **0 pending publications**.
4. Choose the pencil on the second item. Change its hashtags to `garden, basil`, keep **Save as Draft**, then **Save Changes**. Reopen the editor to check the saved value.

| [CSV rows](screens/campaign.webp)                      | [Draft editor](screens/edit.webp)                            |
| ------------------------------------------------------ | ------------------------------------------------------------ |
| ![The two rows before queueing](screens/campaign.webp) | ![The second caption before adding basil](screens/edit.webp) |

## 3. Preview a schedule separately

Return to Bulk CSV Dispatch. Load the same example again if the grid is empty. Choose a future date at **09:00** local time and interval **4** hours. Set the rows to **Schedule**, then click **Auto-Date**. Expect the second time to be **13:00** on the same day. This is a preview in the editor. Leave without queueing this batch. The original two drafts stay unchanged.

[See the schedule preview](screens/schedule.webp) · [Date and time rules](HOW-TO-USE.md#csv-campaigns)

## 4. Add a Reel from a watched folder

1. Make an empty folder. Under **Command Studio → Reels Dispatcher**, assign it to Sample Garden. Keep the folder exclusive to that Page.
2. In **System Preferences → Queue & media**, enable the assigned folder under **Watch video folders** and save changes.
3. With the app still open, copy one new, playable video you own into that folder. Wait for it to finish copying. Existing files at startup are skipped.
4. Return to the queue. Select the eye icon to preview the Reel. The filename and image will reflect your clip. Check that its destination is Sample Garden and its mode is Draft.

![The finished practice queue with three drafts and no pending publications](screens/queue.webp)

**Expected result:** three local drafts, zero pending publications. The two captions came from the CSV. The third item came from the watched folder. No content has been sent to Meta. Disable the folder watch and save before cleaning up the practice entries.

## 5. Verify the saved data

Use **System Preferences → Storage & Backup → Export Backup (.ZIP)**. Keep the file private. Media files stay outside that ZIP. Quit via the tray, reopen the same build, and verify all three drafts are still in the queue. You can also inspect [the desktop tests](../tests/electron-smoke.cjs) and [Windows check results](https://github.com/TopiTAP/Facebook-Manager/actions/workflows/windows.yml).

The film briefly shows settings for channels, downloads, notifications and reports. No external account was connected. See the [full guide](HOW-TO-USE.md#optional-background-features) for provider requirements and [troubleshooting](HOW-TO-USE.md#troubleshooting) for common setup problems.
