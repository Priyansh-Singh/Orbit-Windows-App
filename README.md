# Orbit for Windows

Orbit's calm, dark ADHD planner as a Windows app. It has the same plan, to-do lists, streaks, milestones, focus timer and brain dump as the iPhone app, and it syncs with it through your private GitHub data repository.

## Install

1. Open this repository's **Releases** page and download `Orbit-Setup.exe` from the newest `build-N` release.
2. Run it. The installer isn't signed, so Windows may say it protected your PC. Choose **More info**, then **Run anyway**.
3. Orbit installs for your Windows account only, so it doesn't ask for admin rights.

Every push to `main` builds a new release with GitHub Actions. Pull requests and branches that start with `claude/` build a test installer too, as a download on the workflow run.

## Sync with your iPhone

On the first screen choose **Sync with GitHub** and enter:

- **Repository**: your data repository, for example `you/Orbit-data`.
- **Access token**: a fine-grained personal access token that can only reach that repository, with **Contents: Read and write**. You can make a new one just for this PC.

Orbit reads what the iPhone saved and shows your plan. From then on each device writes only its own file (`Orbit-<device id>.json`) and reads everyone else's, using the same rules as the iPhone app ([sync format v2](https://github.com/Priyansh-Singh/Orbit/blob/main/docs/sync-v2.md)). Orbit saves 5 seconds after you stop editing, at most every 20 seconds, and checks for changes from other devices every 30 seconds.

The token is kept in Windows Credential Manager, never in a file.

## Using it

- **Plan**: day, week and month views, with the week along the top of each day. Click a task's circle to finish it and double-click it to skip. Click the task to start it, skip it, reschedule it, move it to a list, or see its tiny steps and notes. Right-click it for more.
- **Move things around**: drag a task to another place, another part of the day, another day in the strip on top, or another time in the week. With the keyboard, use Alt + Up or Down. When a repeating task gets a new time, Orbit asks whether that's just today or every time.
- **Leftovers**: things you didn't get to come back as one card. Move each to today or tomorrow, mark it done, or let it go. Repeating tasks never pile up there.
- **Tags**: add them to any task or to-do, then filter the plan by one from the ••• menu.
- **Calendars**: Settings › Calendars shows Google, Outlook, iCloud and other calendars in your plan. See below.
- **Routines**: tasks that repeat on two or more days a week fold into one card each for the morning, afternoon and night, so the rest of the day is easy to find. Click a card to open it. To turn this off, use **Group routines** in Settings.
- **To-do lists**: High, Medium, Low and To-do, with ideas for each kind of list. Click an item to give it a length, steps and notes, or to put it on a day.
- **Points and planets**: every task is worth 1 to 10 points for what it takes out of you, and a day's bar says when it was a good day. A long goal is a planet that grows as the goal gets done, its big steps are moons, and good days send probes that bring something back for good. The rules are in [docs/game.md](docs/game.md).
- **Ask Claude**: Claude can be the game master, with a planner skill in your own Claude account that works on the sync repository. It prices new tasks, sets tomorrow's bar, judges how far your goals are and writes a short check-in, when you ask or every night as a scheduled task. Orbit never needs it to go on.
- **Focus**: pick a task, drag the ring to set 1 to 60 minutes, and choose brown, pink or white noise. While it runs, the ring fills up around your task and you can add a minute, pause, or turn the end-of-session alert off. Steps can have their own minutes, and then the timer goes through them one by one. A task can also start its timer by itself at its time. **Float** keeps the timer on top of your other windows.
- **Progress**: streaks, eight animated milestones (Spark to Full Orbit) that tint the screen as you reach them, your week, and a reflection for any day.
- **Brain dump**: type or press **Speak**, which opens Windows voice typing (Windows + H). With Gemini on, **Photo** (or paste) turns a picture of a list, a letter or a whiteboard into tasks.
- **Gemini (optional)**: with your own free Google key, **Plan with Gemini** turns a brain dump into tasks with times, lengths, tags and timed steps, and **Break it down for me** on a task suggests tiny steps. See below.
- **Look and sound**: dark or light, Lexend or OpenDyslexic letters, a sound when you finish something, nine app icons, any colour, and about 1,900 emoji.
- **Quick add**: press Ctrl + N in Orbit, or click any dashed slot, then type or press **Speak**. **•••** opens the full page. Press Ctrl + Alt + Space to add from anywhere in Windows. You can change the shortcut in Settings.
- **Tray**: Orbit keeps running in the tray when you close the window, so reminders and the focus timer keep working. Click the tray icon for today's tasks. To make the close button quit instead, turn this off in Settings.
- **Keys**: Ctrl + N new task, Ctrl + F search, D / W / M day, week or month, T today, and the arrow keys to move.

When your GitHub token expires, make a new one and paste it in Settings › Sync › **Change**. Nothing is lost.

Two things from the iPhone app aren't here: syncing through an iCloud Drive folder (use GitHub), and haptics. Widgets, Siri and Apple Reminders are iPhone only.

Your data lives in `%APPDATA%\app.orbit.windows`.

## Gemini

Set it up in **Settings › Planning help**, or from the brain dump: make a key at [Google AI Studio](https://aistudio.google.com/apikey) (free, no card) and paste it in Orbit. The key is kept in Windows Credential Manager and isn't synced, so paste it on your iPhone too.

- Orbit sends only what you ask about: the brain dump or photo to plan, with the names of your tags; the name, length and steps of a task you break down; the name of a goal it drafts; and what you wrote about a task you did part of. If you let it guess points for new tasks, it also gets their names and lengths, and Claude's short guide to your prices. It never sends the rest of your planner.
- On Google's free tier, what you send can be used to improve its products, and people there may read it. Leave out anything private.
- Orbit asks `gemini-3.8-flash` first, then `gemini-3.6-flash` and `gemini-3.5-flash-lite` if that one is busy or its free requests are used up. If none can answer, or you're offline, the built-in rules make the plan and Orbit says so.

The instructions and limits are in `src/model/gemini.ts`, and in `Orbit/Model/Gemini.swift` in the iPhone app. Keep the two in step.

## Calendars

Orbit reads the private iCal address that Google, Outlook, iCloud and most other calendars can give out. Settings › Calendars says where to find it. Events show in the day, week and month. Click one to turn it into a task or hide it.

- Orbit only reads: it never changes a calendar.
- Anyone with the address can read that calendar. Orbit keeps it, and the last copy of the calendar, in `calendars.json` on this PC. Neither is synced.
- It reads them again every 15 minutes. The other side can be slower: Google may take hours to put a change in its iCal address.

## Develop

Needs Node 22 and Rust.

```sh
npm install
npm test            # sync, merge and brain dump logic, ported from the iPhone app's tests
npm run dev         # the app in a browser at http://localhost:1420 (data in localStorage)
npx tauri dev       # the real Windows app
npx tauri build     # the installer, in src-tauri/target/release/bundle
node tests/windows/smoke.mjs   # Windows only: uses the built app with the real mouse and keyboard
```

The last one runs on every build, so an installer whose buttons don't work never gets published. It replaces Orbit's data, so on your own PC it stops if there is any.

Windows may only be made off the main thread. A plain (non-`async`) Tauri command or a tray event that makes one freezes the whole app on Windows, although it works everywhere else; see `open_small_window` in `src-tauri/src/lib.rs`.

The app is a [Tauri 2](https://tauri.app) shell (`src-tauri`) around a Preact front end (`src`). `src/sync` is a line-by-line port of the iPhone app's `SyncV2.swift`, `SyncMerge.swift` and `SyncStorage.swift`, so both apps merge the same data the same way.
