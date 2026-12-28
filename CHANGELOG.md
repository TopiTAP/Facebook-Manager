# Changelog

## 1.0.0-preview.1 · Source preview

The desktop manifest reports `1.0.0`. This preview distributes source code, the sample campaign and a [reproducible walkthrough](docs/WALKTHROUGH.md). Windows builds have no automatic update feed. The [MIT License](LICENSE) covers original code and written guides; see [media and dependency notices](NOTICE.md).

### Workspace and editing

- Added local profiles and numeric Page registration, explicit activation controls and validated bulk changes across profiles.
- Added a browser selector, rescan and independent detection of FFmpeg, FFprobe and yt-dlp.
- Added draft creation from Quick Composer, folder watching and successful video imports. Original media stays in place; optional archival makes a copy in `_Used`.
- Corrected multiline CSV parsing, post types, mode handling, local dates and timestamp precision. Added a [practice campaign](examples/campaign.csv).

### Publishing and recovery

- Added Page-specific Graph API connections retained for the current app process. Each run requires confirmation. Drafts and newly added rows are excluded from an active run.
- Separated failed requests from uncertain submissions. Interrupted work requires manual review. Confirmed results, daily counts and media hashes are saved together.
- Added checked workspace replacement, rollback after failed saves, daily planning backups and checkpoints before reset or restore.
- Corrected Page grouping, filtered exports and publication statistics. Added notification preferences and an optional Discord weekly report.

### Distribution and compatibility

- Updated Electron to 45.8.2, narrowed the package file list and added regression, desktop UI and Windows package checks.
- Source and packaged builds have separate per-user workspaces. Use a trusted planning ZIP to transfer current planning records and keep separate copies of original media. Existing project folders are left in place.
- Browser links use a regular installed browser. Bulk credential imports, browser session transfer, anti-detection tools and automatic Page creation are excluded. Use Facebook's own browser interface for account access and Page creation.
- Live provider acceptance, signed distribution, Windows installer lifecycle testing and macOS/Linux verification remain open.
