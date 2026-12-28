# Facebook Manager

[![Windows checks](https://github.com/TopiTAP/Facebook-Manager/actions/workflows/windows.yml/badge.svg?branch=main)](https://github.com/TopiTAP/Facebook-Manager/actions/workflows/windows.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-3b67ca.svg)](LICENSE)
[![Node.js 22.16 or later](https://img.shields.io/badge/Node.js-22.16%2B-357a49.svg)](https://nodejs.org/)

Plan posts for multiple Facebook Pages on Windows. Write captions, import a CSV or preview a folder of Reels. Review each Page, file and time in one queue before authorizing a run.

**[Watch the demo](https://topitap.github.io/Facebook-Manager/#demo)** · **[Download source ZIP](https://github.com/TopiTAP/Facebook-Manager/archive/refs/tags/v1.0.0-preview.1.zip)** · [Setup](#run-from-source-on-windows) · [User guide](docs/HOW-TO-USE.md) · [Roman Urdu](docs/QUICKSTART-UR.md)

[v1.0.0-preview.1 release notes](https://github.com/TopiTAP/Facebook-Manager/releases/tag/v1.0.0-preview.1) · [Tested revision](https://github.com/TopiTAP/Facebook-Manager/actions/runs/52374607572) · [Wiki](https://github.com/TopiTAP/Facebook-Manager/wiki) · [Discussions](https://github.com/TopiTAP/Facebook-Manager/discussions/1)

## 50-second demo

[![Open the demo player: a Reel in the dark-mode preview window](docs/demo/preview.jpg)](https://topitap.github.io/Facebook-Manager/#demo)

[Play with English captions](https://topitap.github.io/Facebook-Manager/#demo) · [Download MP4](https://raw.githubusercontent.com/TopiTAP/Facebook-Manager/main/docs/demo/Facebook-Manager-Demo.mp4) · 1080p · Stereo · 12 chapters

Follow two captions from [campaign.csv](examples/campaign.csv) into the queue. A watched folder adds a reel as the third draft. The demo ends with **three local drafts and zero pending publications**. It uses fictional Pages and shows integration settings offline.

[00:04 Pages](https://topitap.github.io/Facebook-Manager/?t=4#demo) · [00:08 Themes](https://topitap.github.io/Facebook-Manager/?t=8#demo) · [00:15 CSV](https://topitap.github.io/Facebook-Manager/?t=15#demo) · [00:26 Schedule](https://topitap.github.io/Facebook-Manager/?t=26#demo) · [00:34 Folder watch](https://topitap.github.io/Facebook-Manager/?t=34#demo) · [00:39 Reel](https://topitap.github.io/Facebook-Manager/?t=39#demo) · [00:45 Backup](https://topitap.github.io/Facebook-Manager/?t=45.5#demo)

## Run from source on Windows

Use a supported 64-bit [Node.js](https://nodejs.org/) release with npm. The project requires Node 22.16 or later; the Windows checks use Node 26.12.0. The first installation and first launch may download dependencies and the Electron runtime.

1. [Download the source](https://github.com/TopiTAP/Facebook-Manager/archive/refs/tags/v1.0.0-preview.1.zip) and extract the complete project into a writable folder. This source preview includes the code, guides and demo. It contains no prebuilt installer.
2. Open the folder containing `package.json` and `package-lock.json`.
3. Double-click **`start.cmd`**. The `start.bat` launcher calls the same script. Keep its terminal open during development.

Or clone the project with Git and run these commands in PowerShell:

```powershell
git clone --branch v1.0.0-preview.1 https://github.com/TopiTAP/Facebook-Manager.git
cd Facebook-Manager
npm.cmd ci
npm.cmd run dev
```

After a dependency update, run `npm.cmd ci` again. To quit completely, use **Quit Application** in the tray menu. Closing the window normally hides it in the tray.

## Try two drafts

This exercise works without a Facebook login, Page token or media tools. Leave the sample Page disconnected.

1. In **Local Profiles**, add a profile called `Practice`.
2. In **Add Facebook Page**, register `Sample Garden` with numeric ID `90123` under that profile. This is a fictional example for local use only. Leave it disconnected.
3. In **Bulk CSV Dispatch**, choose **Import CSV** and open [examples/campaign.csv](examples/campaign.csv). Check that the second caption spans two lines.
4. Click **Queue (2)**. In a fresh workspace, **Automation Pipeline** should show two local drafts and zero pending publications. Start is disabled.

You can now edit a caption, export a planning backup or remove the two rows. The [usage guide](docs/HOW-TO-USE.md) covers each step, scheduling and recovery.

| [Import a campaign](docs/screens/campaign.webp)                    | [Review the queue](docs/screens/queue.webp)                                             |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| ![Two imported captions in Draft mode](docs/screens/campaign.webp) | ![The two CSV entries and a third draft from a watched folder](docs/screens/queue.webp) |

[Repeat the full demo](docs/WALKTHROUGH.md) · [Explore all eight screenshots](https://topitap.github.io/Facebook-Manager/#tour) · [Troubleshooting](docs/HOW-TO-USE.md#troubleshooting)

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

- **Windows x64:** [GitHub Actions](https://github.com/TopiTAP/Facebook-Manager/actions/workflows/windows.yml) runs type checks, regression tests, lint, a production build, two UI runs and a package comparison. [See the results for Preview 1](https://github.com/TopiTAP/Facebook-Manager/actions/runs/52374607572). Local tests also opened Edge and Chrome to blank pages on Windows 11. Other browsers, macOS and Linux need separate validation.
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

## Help and contributions

Read the [user guide](docs/HOW-TO-USE.md) or [Roman Urdu quick start](docs/QUICKSTART-UR.md). For a reproducible problem or feature request, [open an issue](https://github.com/TopiTAP/Facebook-Manager/issues/new/choose). Use fictional examples and keep private data out of screenshots. [Report a security concern privately](https://github.com/TopiTAP/Facebook-Manager/security/advisories/new).

[Contributing](CONTRIBUTING.md) · [Changes](CHANGELOG.md) · [Privacy and security](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Support](SUPPORT.md)

## License and credits

This independent project is maintained by [TopiTAP](https://github.com/TopiTAP). The source code and written guides are available under the [MIT License](LICENSE). See [credits and media rights](NOTICE.md) for artwork, demo footage, sound effects, dependencies and trademarks. Use only Pages and content you have permission to manage.
