# Facebook Manager

Plan posts for several Facebook Pages in one desktop workspace. Write a single draft, prepare a CSV campaign or preview media from assigned folders. The queue shows which Page will receive each post and when it is due.

**Start with local drafts.** You can try the complete planning workflow without a Facebook login, a Page token or any media utilities. Publishing is a separate action that requires Page authorization and a confirmation for each run.

[How to use](docs/HOW-TO-USE.md) · [Roman Urdu quick start](docs/QUICKSTART-UR.md) · [Privacy and security](SECURITY.md) · [Changes](CHANGELOG.md) · [Development](CONTRIBUTING.md)

## 50-second demo

[![Play the Facebook Manager demo: a reel in the dark-mode preview window](docs/demo/preview.jpg)](docs/demo/Facebook-Manager-Demo.mp4)

[Watch or download the MP4](docs/demo/Facebook-Manager-Demo.mp4) · 1080p · Stereo sound · 12 chapters

Follow two captions from [campaign.csv](examples/campaign.csv) into the queue. A watched folder adds a reel as the third draft. The demo ends with **three local drafts and zero pending publications**. It uses fictional Pages and shows integration settings offline.

- **0:04** — Group Pages, set daily limits and switch between light and dark themes.
- **0:11** — Open Quick Composer, search commands and import the CSV.
- **0:21** — Edit a draft and preview a schedule with four hours between posts.
- **0:30** — Explore channel and download settings, watch a folder and preview the reel.
- **0:42** — Check reports, choose alerts and export a planning backup.

## Run from source on Windows

Use a supported 64-bit [Node.js](https://nodejs.org/) release with npm. The project requires Node 22.16 or later; the Windows checks use Node 26.12.0. The first installation and first launch may download dependencies and the Electron runtime.

1. Extract the complete project into a writable folder.
2. Open the folder containing `package.json` and `package-lock.json`.
3. Double-click **`start.cmd`**. The `start.bat` launcher calls the same script. Keep its terminal open during development.

Or run these commands in PowerShell from the same folder:

```powershell
npm.cmd ci
npm.cmd run dev
```

After a dependency update, run `npm.cmd ci` again. To quit completely, use **Quit Application** in the tray menu. Closing the window normally hides it in the tray.

## Try two drafts

1. In **Local Profiles**, add a profile called `Practice`.
2. In **Add Facebook Page**, register `Sample Garden` with numeric ID `90123` under that profile. This is a fictional example for local use only. Leave it disconnected.
3. In **Bulk CSV Dispatch**, choose **Import CSV** and open [examples/campaign.csv](examples/campaign.csv). Check that the second caption spans two lines.
4. Click **Queue (2)**. In a fresh workspace, **Automation Pipeline** should show two local drafts and zero pending publications. Start is disabled.

You can now edit a caption, export a planning backup or remove the two rows. The [usage guide](docs/HOW-TO-USE.md) covers each step, scheduling and recovery.

## What's included

| Area                  | What you can do                                                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Profiles and Pages    | Group Pages locally, identify each by numeric ID, change categories, pause entries and export the directory.                                  |
| Command Studio        | Create text, photo, video and Reel drafts. Preview a batch with captions and per-Page timing before saving.                                   |
| Campaigns             | Import UTF-8 CSV, map Pages, edit modes and calculate times. Quoted commas, line breaks and time-zone offsets are supported.                  |
| Queue                 | Filter, reorder, review conflicts, set local limits and authorize a run. Interrupted submissions stay available for manual review.            |
| Reports               | Filter history by Page ID, see confirmed publication counts and export history or logs.                                                       |
| Local tools           | Detect installed browsers, watch selected folders for new videos and keep daily planning backups.                                             |
| Optional integrations | Publish through Meta's Graph API, check a managed TikTok channel, import permitted media with yt-dlp, or send alerts to Telegram and Discord. |

## Scope and verification

- **Windows x64:** local checks cover a clean install, the ten desktop views, storage, queue behavior, media preview, packaging and unpacked startup. Edge and Chrome were detected and launched with blank pages on Windows 11. Other browsers, macOS and Linux need separate validation.
- **Scheduling runs on this computer.** Keep the app open, the computer awake and the Page connected. A new run after a restart requires confirmation. Missed times can be due immediately.
- **External services:** publishing, notifications, channel checks and downloader responses were tested with fixtures. Live provider behavior, app review, account permissions and delivery remain unverified. Test on a Page you control before relying on the integration.
- **Distribution:** Windows setup, upgrade, uninstall and rollback still need end-to-end testing. The local test build is unsigned. The source tree contains no installer or bundled browser, FFmpeg or yt-dlp binaries.

Workspace data is kept in the current user's application data folder. Source runs and installed builds use separate workspaces. Use **System Preferences → Storage & Backup** to find the active folder. Backup ZIPs contain private planning data and local paths; keep them out of Git.

## Checks and Windows builds

```powershell
npm.cmd run check
npm.cmd run build:win
npm.cmd run test:ui
npm.cmd run test:package
```

`check` runs both TypeScript checks, the regression suite and ESLint with zero warnings allowed. `build:win` compiles the app and writes the installer and unpacked app under `dist/`. For a UI-only check, run `npm.cmd run build` before `npm.cmd run test:ui`. See [CONTRIBUTING.md](CONTRIBUTING.md) for test isolation and packaging details.

## Project status

This independent project is maintained by [TopiTAP](https://github.com/TopiTAP). The source code and written guides are available under the [MIT License](LICENSE). See [credits and media rights](NOTICE.md) for artwork, demo footage, sound effects, dependencies and trademarks. Use only Pages and content you have permission to manage.
