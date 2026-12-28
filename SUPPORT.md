# Get help

For a first run, use the [Windows setup](README.md#run-from-source-on-windows) or the [Roman Urdu guide](docs/QUICKSTART-UR.md). To compare your results with the video, [repeat the sample campaign](docs/WALKTHROUGH.md) without connecting a Page.

| What happened?                          | Where to start                                                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `start.cmd` closes or no window appears | Check the [launcher and tray](docs/HOW-TO-USE.md#troubleshooting). Run `node -v` and `npm.cmd -v` from the extracted project folder.        |
| The CSV has unexpected rows or dates    | Compare [column names, quoting and time zones](docs/HOW-TO-USE.md#csv-campaigns) with the [sample](examples/campaign.csv).                  |
| Start is disabled                       | Look for **Draft** rows, pending items or a paused run. [Review queue modes](docs/HOW-TO-USE.md#connect-and-publish-deliberately).          |
| An interrupted post says **Review**     | Check the intended Page in Business Suite before recreating the post. [See recovery steps](docs/HOW-TO-USE.md#queue-controls-and-recovery). |
| A backup appears to be missing media    | Planning ZIPs leave original media on disk. [Read the backup guide](docs/HOW-TO-USE.md#back-up-restore-or-reset) before restoring.          |

## Public reports

Search [existing issues](https://github.com/TopiTAP/Facebook-Manager/issues) first. To [report a bug or request a feature](https://github.com/TopiTAP/Facebook-Manager/issues/new/choose), include a small example using fictional data, your version and the steps you took. Remove private paths, real Pages, account details and personal media. Keep workspace files, backup archives, raw logs and access tokens private.

## Sensitive problems

For a security concern, [submit a private report](https://github.com/TopiTAP/Facebook-Manager/security/advisories/new). Follow the [privacy and recovery guide](SECURITY.md) if you shared a secret accidentally. The project cannot recover Facebook accounts or approve Meta permissions.
