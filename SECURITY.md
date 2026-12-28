# Security and privacy

## Report a security concern

Use GitHub's [private vulnerability reporting form](https://github.com/TopiTAP/Facebook-Manager/security/advisories/new). Sign in and choose **Report a vulnerability** on the Security tab. Keep security details out of public issues and discussions. Do not attach a real workspace, credentials, a browser profile or unredacted network traffic.

Include the app version, OS, whether you used a source or installed build, the affected screen, expected behavior and a minimal example using fictional data. Replace names, Page IDs, personal paths, messages and URLs with placeholders. There is no published support window or guaranteed response time.

## What stays on the device

- **Workspace:** Electron's per-user application data folder contains profiles, Page IDs, captions, media paths, queue records, history, logs, preferences and optional downloads. See **System Preferences → Storage & Backup** for the exact location. Most workspace data is readable by the current OS user. Protect the account, device and backups accordingly.
- **Page authorization:** the app keeps each connected Page token in process memory. Disconnect or quit fully to clear it. Closing to the tray keeps the process alive. Disconnecting locally does not revoke the token at Meta. Never enter Facebook passwords, one-time codes or browser cookies.
- **Remote alerts:** Telegram bot tokens and Discord webhook URLs are protected on disk using Electron `safeStorage`. Saving secrets requires an available OS key store. A Telegram chat ID and ordinary preferences are readable. OS-backed protection does not isolate secrets from other software running as the same user.
- **Exports:** planning ZIPs are unencrypted. They include captions, IDs, file locations, queue/history records, media hashes, counts and selected preferences. They exclude media files, logs, Page tokens and integration configuration. Free text can still contain anything you typed. Checksums help detect damage; restore only archives you created and trust.
- **Campaigns and reports:** CSV and text exports can reveal private content. Page and history reports quote cells and prefix common formula characters. Campaign CSV preserves original content. Import untrusted data as plain text and review all rows before using it. Never put credentials in captions or spreadsheets.

## When data leaves the device

| Action                       | Destination and information                                                                                                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open an external link        | The selected system browser receives the URL and uses its normal browser state.                                                                                                                                                 |
| Connect or publish           | Meta receives the authorized request. Publishing can send the Page ID, message, hashtags and selected media. A successful API submission can create a real public post.                                                         |
| Download or sync a creator   | The requested service and its media hosts receive requests through the local downloader. Enabled scheduled checks continue while the app is open. Remote images may be requested from TikTok or Meta content delivery hosts.    |
| Test or enable alerts        | Telegram or Discord receives the configured messages. These can include Page names, file names, caption excerpts, errors and queue statistics. Test buttons send immediately. Desktop alerts may be visible on a shared screen. |
| Install or build from source | npm and build tools retrieve packages, Electron and packaging components. Review the lockfile and installation scripts before running a checkout.                                                                               |

Use trusted browser and media-tool installations. A successful executable check does not establish the publisher's identity. Keep installed software updated. Avoid shared writable tool directories, public export folders and media that may change during a scheduled run.

## If something goes wrong

1. Stop the publishing queue. Disable channel checks and folder watches, cancel active downloads, and quit from the tray.
2. If a token or webhook may have been disclosed, revoke or rotate it at the provider. Review destination permissions and recent Page activity. Removing a file or deleting a commit alone does not contain an exposed secret.
3. Preserve a private copy of the workspace for recovery. Check any **Review** item against Meta before recreating it. An interrupted local request may already have reached the service.
4. Share only a sanitized reproduction. Keep `Data/`, `bin/`, browser data, backups, logs, credentials, media, installer outputs and signing material out of source control.

See [How to use](docs/HOW-TO-USE.md) for backup, reset and recovery behavior.
