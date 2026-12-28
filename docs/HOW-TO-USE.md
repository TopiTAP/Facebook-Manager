# Using Facebook Manager

[Setup](../README.md) · [Roman Urdu](QUICKSTART-UR.md) · [Security](../SECURITY.md)

## First session: prepare a post without sending it

1. Open **Local Profiles** (`Ctrl+4`). Enter `Practice` and choose **Add profile**. A profile groups Page records on this computer. It has no Facebook login of its own.
2. Open **Add Facebook Page** (`Ctrl+6`). Select `Practice`, enter `Sample Garden` and numeric ID `90123`, then choose **Add Page**. These example values are only for local practice. Leave the Page disconnected.
3. Open **Command Studio** (`Ctrl+1`) → **Quick Composer**. Choose the example Page, select **Text Post**, write a caption and click **Add local draft to queue**.
4. In **Automation Pipeline** (`Ctrl+8`), use the pencil to edit the caption and hashtags. Leave **Save as Draft** selected and click **Save Changes**. A draft counts toward the queue total and stays out of pending publications.
5. Quit from the tray, reopen the same build and check that the draft is still there. Remove the practice row before removing its Page.

For a second exercise, import [the example CSV](../examples/campaign.csv) into **Bulk CSV Dispatch** (`Ctrl+7`) and click **Queue (2)**. You should get two additional text drafts. The quoted line break in the second caption belongs to one post.

## Set up your workspace

### Browser and optional programs

Open **System Preferences** (`Ctrl+0`). Under **Browser for external links**, choose **Auto** or a specific browser, then **Save Changes**. Unsaved preferences survive navigation within the current window. Save them before quitting or restoring data.

- **Auto** checks standard installation locations. On Windows it prefers Edge, then Chrome, Brave and the other detected options. This does not change the Windows default browser.
- **Rescan** refreshes the list. **Choose file** lets you select a trusted, installed browser executable in a custom location. If a selected executable moves, choose the new file or return to **Auto**. A missing explicit selection blocks external links.
- Detection checks the file. It cannot confirm a browser is running, that the user is signed in, or that the executable is trustworthy. Local drafting works without a detected browser.
- The same panel shows FFmpeg, FFprobe and yt-dlp separately. For optional media imports, install [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [FFmpeg with FFprobe](https://ffmpeg.org/download.html) from trusted sources. Put their directories on your user `PATH`, restart the app and check the indicators. Some providers also require a supported JavaScript runtime such as Node.js. These tools are separate downloads.

### Real Pages

1. Create or choose a local profile. **Open Business Suite** opens your normal browser. Complete any sign-in or Page creation there.
2. Use **Add Facebook Page** to register a Page you manage. Provide a numeric Page ID or an HTTPS `business.facebook.com` URL with a single, unambiguous numeric `asset_id` or `page_id`. A business ID alone is insufficient.
3. Set the **Studio category** to **Reels**, **Videos** or **Images**. Match the numeric ID when two Pages have the same name. Each ID can be registered once across the workspace.
4. Under **Facebook Pages** (`Ctrl+5`), search, filter, edit or pause records. Check the selected count before a bulk action: selections can include rows outside the active filter. Remove or reassign linked work before deleting a Page. Removing local records leaves Facebook unchanged.

## Prepare content

### Individual posts and folder batches

**Quick Composer** accepts a **Reel**, **Video**, **Photo** or **Text Post**. Choose the type before picking files; changing type clears the selection. Each media file becomes a separate draft. For text, enter a nonempty caption. Keep media at its original path until the queue has finished with it.

For a batch, open the matching dispatcher in **Command Studio**. Assign the video or image folder for each Page. Select the intended Pages, set the interval and choose **Scan Media & Preview**. Check every Page, file, caption and time. The first scheduled post is one interval from the scan. **Add All to Queue** saves the batch. **Add & Review Start** also requests authorization for that batch.

- A UTF-8 `titles.txt` or `captions.txt` in the folder can supply one nonempty line per file in natural filename order. Check the preview before saving. An explicitly assigned titles file takes priority.
- Local media checks recognize MP4, MOV, MKV, AVI, WebM, JPG/JPEG, PNG, WebP and GIF. Use regular local files of at least 1 KiB. The checks inspect file headers and size. Playback depends on the codec; Meta applies its own format and size rules.
- Review duplicate warnings. **Remove Duplicates** changes the preview. It leaves the source files in place. The app cannot detect every prior publication, especially work published elsewhere.

### CSV campaigns

**Export CSV** saves the editable campaign. Export before importing another campaign or quitting. **Import CSV** replaces the current table on successful import. Use UTF-8, a comma separator and a header row. Columns are case-insensitive. Double embedded quotes and put fields containing commas or newlines inside double quotes. The file limit is 16 MiB.

| Column                              | Rules                                                                                                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ID`                                | Optional unique row identifier. Blank IDs are generated. Importing a campaign again can create new posts.                                                                     |
| `PostType`                          | Required: `text`, `image`, `video` or `reel`.                                                                                                                                 |
| `PublishMode`                       | Required: `draft`, `now` or `schedule`.                                                                                                                                       |
| `TargetPageId`                      | Required to queue. Use the numeric ID of an enabled Page. Preserve it as text when using a spreadsheet.                                                                       |
| `TargetPageName`, `TargetProfileId` | Optional consistency checks. If stale, reselect the correct Page.                                                                                                             |
| `Caption`                           | Required for text. Quoting preserves whitespace and line breaks.                                                                                                              |
| `FilePath`, `FileName`              | Media needs an absolute local `FilePath` on the current machine. `FileName` is a display label. Leave the path empty for text.                                                |
| `Hashtags`, `Tags`                  | Separate hashtags with spaces or commas. Separate tags with commas. Tags are organizational metadata.                                                                         |
| `ScheduleDateTime`                  | For `schedule`, enter a future ISO date and time, e.g. `2030-04-15T09:30:15+05:00`. Without a zone, the time is local. Use an explicit offset around daylight-saving changes. |
| `CrossPostInstagram`                | Leave empty or set to `false`. Imported `true` values must be cleared before queueing.                                                                                        |

You can also load a **Reel folder**, **Image folder** or **Text file**. The video type selector switches between Reels and videos. **Set Page** and **Apply Mode to All** affect every row. Applying a mode clears Instagram cross-posting. Caption templates support `{filename}`, `{title}`, `{index}` and `{number}`. **Auto-Date** applies the start time and interval to scheduled rows only.

For **Auto-Date**, use a future local start and whole intervals of 1 to 72 hours. Calculated times export in UTC. The table displays local time. If you see **Reselect Page**, check the Page ID and profile before choosing the destination again. Import errors count the header as row 1; queue errors count the first item in the table as row 1.

**Queue** validates and saves the whole selection. Any invalid row stops the batch. **Queue & Review Start** saves first and offers to start the new eligible rows. Canceling the prompt leaves the saved rows in the queue. Inspect the queue before importing or submitting again.

Campaign exports preserve entered content, including leading formula characters. Treat files from others as untrusted and import cells as text in spreadsheets. Reports and campaigns have different formats.

## Connect and publish deliberately

Live publishing is unverified. Use only a Page you administer, with authorization provided through your approved Meta integration. Check the [Pages API documentation](https://developers.facebook.com/docs/pages-api/) for current permissions, app review, Page tasks and media requirements. The client targets Graph API `v24.0`. It does not issue tokens or provide a login flow.

1. In **Local Profiles**, locate the correct Page ID. Enter the authorized **Page access token** and choose **Connect Page**. The app verifies the returned Page identity. Publication may still fail if permission is missing or expires.
2. In **Automation Pipeline**, use the pencil to choose a mode, then **Save Changes**:

   | Mode                        | Behavior                                                      |
   | --------------------------- | ------------------------------------------------------------- |
   | Save as Draft               | Kept on this computer and skipped by every start.             |
   | Publish on authorized start | Eligible as soon as you confirm a run.                        |
   | Schedule for Later          | Eligible at or after the saved time during an authorized run. |

3. Review the entire queue. **Start Queue Automation** includes all eligible pending rows across Pages, including filtered-out rows. The confirmation shows a count and at most 12 items. Use the send icon on one row to authorize just that item in its saved mode. For a large batch, check every row before starting.
4. Choose **Cancel** if anything is unclear. **Authorize publishing** can send real posts. Newly added rows need another start. Publishing is sequential, so due times are earliest send times.
5. Keep the computer awake and connected. Schedules run locally. If the app stays open during sleep, overdue work may run after wake. After quitting, reconnect the Page, inspect any overdue times and authorize a new run. **Disconnect Page** clears that connection from memory. Quitting clears all Page connections.

Instagram cross-posting, Stories, custom covers, remote Facebook drafts and server-side scheduling are outside this workflow. Use Business Suite for those operations. Browser sign-in alone does not authorize the publishing client.

### Queue controls and recovery

- Stop the run before editing, reordering or retrying. **Interleave Pages** alternates pending posts across Pages while preserving draft and held positions. It keeps scheduled times intact.
- **Peak Hours** proposes local slots for scheduled rows. **Fix Conflicts** adjusts close timings for the same Page. The confirmation shows up to 12 changes in local time. The default schedule gap is two hours; the default local daily publication limit is five per Page. These local controls cannot track unrelated activity on Facebook.
- **Pause** holds subsequent work; an in-flight submission may finish. **Resume Queue** continues the authorized run. **Stop** and **Emergency Stop** request cancellation of the publishing queue. They cannot recall a request that Meta already received. Cancel downloads separately.
- **Failed:** check the error, connection, Page access, limits and file path. **Retry** or **Retry Failed** returns failed items to the queue for another authorized start. After three consecutive failures by default, the circuit breaker blocks further work. Fix the cause before resetting. **Reset Breaker & Resume Queue** continues a paused run immediately.
- **Review:** a receipt, timeout, interrupted upload or local storage error left the outcome uncertain. Open **View receipt** if available, then check the correct Page in Business Suite. Wait for media processing to finish. The app will not retry this row automatically. Save the receipt separately. Remove the row individually only after resolving the outcome; recreate it only if you have confirmed it was never published. Bulk queue clearing is blocked while review items remain.
- **Audit Logs & History** (`Ctrl+9`) retains up to 200 history rows and 500 log entries. Publication totals count confirmed results in retained history. A submission receipt alone may not qualify. Filter by Page ID and export the displayed history or logs before clearing them. These are local records, not a complete Facebook activity feed.

## Optional background features

| Feature                        | How to use it                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Watch video folders            | In **System Preferences → Queue & media**, check a folder assigned to a Page, then save. Pick one Page per folder. New stable video files become drafts while the app is open. Files present at startup are skipped. Uncheck and save before changing a watched folder.                                                                                                                |
| Daily folder scan              | **Replenish Media** in the pipeline checks assigned folders now and adds drafts up to the local allowance. **Daily folder scan** checks for a change of local date while the app remains open.                                                                                                                                                                                         |
| Archive copies                 | Enable the `_Used` preference to copy media after confirmed publication when no queued row still references it. Originals remain. Existing copies are never overwritten. Check logs if the copy was skipped.                                                                                                                                                                           |
| Bulk Downloader (`Ctrl+3`)     | Paste permitted HTTPS video links, one per line, for TikTok, Instagram or YouTube. Select quality and a writable destination. For **Auto-Queue After Download**, select a Page and a video format. Only successful videos become drafts. Audio stays outside the queue. Links run sequentially; check individual results before retrying.                                              |
| Auto-Pilot Channels (`Ctrl+2`) | Choose **Add TikTok Channel**, look up a channel you manage, confirm its identity, select a target Page, daily quota and mode. Start with **Save local draft**. **Sync All Channels** checks enabled channels for their latest clip. Scheduled checks are optional in **Queue & media**. Manual and scheduled checks share the quota. New rows still require authorization to publish. |
| Alerts                         | In **System Preferences → Alerts & Logs**, choose desktop notifications, sounds or a remote destination. **Test Telegram** and **Test Discord** send immediately, before saving. Check which events will be sent, then save. A Discord weekly report is optional; the app checks hourly on the selected local weekday while open. Clear a destination and save to disconnect.          |

Use only content you have permission to download and republish. Check service terms. Provider availability, supported formats and permission requirements can change.

## Back up, restore or reset

Open **System Preferences → Storage & Backup → Open in Explorer** to locate the current data root. The usual Windows base is `%APPDATA%\facebook-manager`. Source runs use `Development\Data`; packaged builds use `Workspace\Data`. Existing project-local `Data` folders are separate. To move between current builds, use a planning ZIP and copy your media separately.

1. **Export Backup (.ZIP)** saves local profiles, Pages, queue, history, counts, media hashes and selected preferences. The ZIP contains file paths and captions in readable form. Media, login data, Page connections, integration settings, channels and logs are excluded. Store it privately.
2. Daily backups are enabled by default. The app checks at launch and hourly, keeping five daily files by default in `Backups`. **Queue & media** shows the last automatic backup date. Keep independent copies outside this folder.
3. To restore, stop publishing, cancel or finish downloads and export the current workspace first. Select **Restore Backup (.ZIP)**, choose a trusted backup from this format and confirm replacement. The app validates the archive and makes a `before-change-…zip` checkpoint. Restore replaces local planning records and reloads the app. Verify file paths, schedules, Page IDs and prior results before reconnecting. Restoring an old queue can bring back posts published since that backup.
4. **Clean backup temp files** removes old incomplete backup files. **Reset database** replaces local records and settings after confirmation and a planning checkpoint. Original media and existing backups remain. A planning checkpoint cannot recover excluded settings or logs.

## Troubleshooting

| Symptom                              | What to check                                                                                                                                                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Launcher exits                       | Check `node -v` and `npm.cmd -v`. Extract the complete folder. Run `npm.cmd ci` in the directory with the lockfile. Check network access for the initial Electron download.                                                                                                                                         |
| Window disappeared                   | Double-click the tray icon. Use **Quit Application** for a full exit, or change **Keep running in the tray on close**.                                                                                                                                                                                              |
| Start unavailable                    | Look for drafts, a tripped breaker or an existing run. Editing a draft's caption alone keeps its mode unchanged.                                                                                                                                                                                                    |
| Page rejected                        | Check the enabled Page, numeric ID, name and profile. Use **Set Page** to replace stale IDs from another workspace.                                                                                                                                                                                                 |
| File rejected or preview unavailable | Verify the original file still exists, opens locally and matches the selected type. Rebuild the row if its path changed. A recognized container may contain an unsupported codec.                                                                                                                                   |
| Save or backup failed                | Check free space, write access and OS key storage. Retry after fixing the cause. If this happened during publishing, check Meta first.                                                                                                                                                                              |
| Workspace unavailable at launch      | Quit fully. Preserve a private copy of the entire data folder before any recovery. Check permissions and the original OS account. If the store is damaged, set the damaged file aside with the app closed, reopen to create an empty workspace, then restore a trusted planning ZIP. Never overwrite the only copy. |

Press `F1` for shortcuts, `Ctrl+K` for the command palette, `Ctrl+Space` for queue start/pause/resume and `Ctrl+Shift+E` to request an emergency queue stop. Use the dedicated cancellation control for a download.
