# Development and verification

The application uses Electron, TypeScript, React, electron-vite and Tailwind CSS. Start from a clean working copy and synthetic data. Check with the maintainer before submitting changes that need permission to redistribute code, brand assets or media.

## Local setup

Use Node.js 26.12.0 with npm on Windows x64 to reproduce the local checks. Keep the committed npm lockfile. From the project root:

```powershell
npm.cmd ci
npm.cmd run dev
```

The development server defaults to port 39572. Vite tries another port when it is occupied. `npm.cmd start` previews a compiled app; run `npm.cmd run build` first. Development processes use the current OS user's development workspace. Multiple source checkouts can share it. Use a disposable OS account for manual testing if you already use the app.

| Location                                | Responsibility                                                     |
| --------------------------------------- | ------------------------------------------------------------------ |
| `src/main/db`                           | Workspace paths, validation, storage and rollback                  |
| `src/main/services`                     | Queue, scheduling, Page API, optional providers, media and backups |
| `src/main/automation/browser-finder.ts` | Browser discovery and external links                               |
| `src/main/ipc`, `src/preload`           | Main-process handlers and the typed renderer bridge                |
| `src/renderer/src`                      | React screens, shortcuts and desktop UI                            |
| `src/shared`                            | Cross-process types and shared calculations                        |
| `build`, `resources`                    | Required packaging inputs and application icon                     |

## Run the checks

```powershell
npm.cmd run check
npm.cmd run build
npm.cmd run test:ui
```

- `check` runs Node and renderer type checks, Node's test runner and ESLint. Add a regression test for each behavior change. A simulated Telegram rejection in the provider failure test is expected.
- `test:ui` loads `out/main/index.js`. Rebuild after editing the app. The harness creates a temporary workspace, replaces dialogs and blocks HTTP(S) in the renderer. The save rollback test intentionally logs a `Simulated replacement failure` before retrying. Provider calls must be stubbed in the main process. Keep all tests free of live credentials or posting.
- With FFmpeg and libvpx available, the smoke test generates a short silent WebM fixture and verifies playback. Without FFmpeg it uses a header fixture and skips real playback. Set `MANAGER_SMOKE_MINIMAL=1` for the Windows test with empty browser locations and a reduced tool search path.
- Use `npm.cmd run format` in a clean working tree and inspect the diff. Run `npm.cmd audit` separately when online. Review transitive deprecation notices, install scripts and overrides when updating the lockfile.

## Package verification

```powershell
npm.cmd run build:win
npm.cmd run test:package
```

`build:win` also compiles the production app. Run `test:package` before starting the development server again. The check compares the app archive to the compiled files and runtime package list, then uses the locked Windows build toolchain's 7-Zip to compare the extracted NSIS application payload with `dist/win-unpacked`. It never installs the app. `build:unpack` builds only the unpacked app. The macOS and Linux scripts are unverified.

[Windows CI](.github/workflows/windows.yml) runs these checks on a clean checkout. It publishes no artifacts. For a binary release, separately verify the publisher, license, asset rights and required notices. Use a clean VM to test install, upgrade, uninstall and recovery. Check signatures and generate hashes from the final signed files.

## Change checklist

- Document the user-visible change, the original failure and the tests run. Include OS and Node versions for environment-specific behavior.
- Keep the renderer isolated and sandboxed. Validate inputs in the main process. Test disk failure, cancellation, stale Page IDs and partial provider responses.
- Preserve local drafts, explicit authorization, source media and manual review for uncertain outcomes. Run the [sample campaign](examples/campaign.csv) after changing import or queue behavior.
- Review the complete file list including dotfiles. Exclude personal workspaces, logs, credentials, original media, local utilities, `node_modules`, `dist` and `out`. See [SECURITY.md](SECURITY.md) before reporting a sensitive problem.
