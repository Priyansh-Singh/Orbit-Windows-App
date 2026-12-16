# Orbit for Windows

Orbit's calm, dark ADHD planner as a Windows app. It has the same plan, to-do lists, streaks, milestone orbs, focus timer and brain dump as the iPhone app, and it syncs with it through your private GitHub data repository.

## Install

1. Open this repository's **Releases** page and download `Orbit-Setup.exe` from the newest `build-N` release.
2. Run it. The installer isn't signed, so Windows may say it protected your PC. Choose **More info**, then **Run anyway**.
3. Orbit installs for your Windows account only, so it doesn't ask for admin rights.

Every push to `main` builds a new release with GitHub Actions. Pull requests build the installer too, as a download on the workflow run.

## Sync with your iPhone

On the first screen choose **Sync with GitHub** and enter:

- **Repository**: your data repository, for example `you/Orbit-data`.
- **Access token**: a fine-grained personal access token that can only reach that repository, with **Contents: Read and write**. You can make a new one just for this PC.

Orbit reads what the iPhone saved and shows your plan. From then on each device writes only its own file (`Orbit-<device id>.json`) and reads everyone else's, using the same rules as the iPhone app ([sync format v2](https://github.com/Priyansh-Singh/Orbit/blob/main/docs/sync-v2.md)). Orbit saves 5 seconds after you stop editing, at most every 20 seconds, and checks for changes from other devices every 30 seconds.

The token is kept in Windows Credential Manager, never in a file.

## Using it

- **Plan**: day, week and month views. Click a task to finish it, double-click to skip it, right-click for more.
- **Quick add**: press Ctrl + Alt + Space anywhere in Windows. You can change the shortcut in Settings.
- **Tray**: Orbit keeps running in the tray when you close the window, so reminders and the focus timer keep working. Click the tray icon for today's tasks.
- **Focus**: the timer in the side menu, or its floating window, which stays on top of other apps.

Your data lives in `%APPDATA%\app.orbit.windows`.

## Develop

Needs Node 22 and Rust.

```sh
npm install
npm test            # sync, merge and brain dump logic, ported from the iPhone app's tests
npm run dev         # the app in a browser at http://localhost:1420 (data in localStorage)
npx tauri dev       # the real Windows app
npx tauri build     # the installer, in src-tauri/target/release/bundle
```

The app is a [Tauri 2](https://tauri.app) shell (`src-tauri`) around a Preact front end (`src`). `src/sync` is a line-by-line port of the iPhone app's `SyncV2.swift`, `SyncMerge.swift` and `SyncStorage.swift`, so both apps merge the same data the same way.
