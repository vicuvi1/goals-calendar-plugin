# Handoff: Goals & Calendar plugin for Super Productivity

You are continuing work started in another Claude Code session. Read this fully before doing anything.

## Who the user is and what they want

The user is not a developer. They write casually and with typos; answer in plain language, short, no jargon. They want a system that turns big goals into what they do each day. Their real goals, in their words: reach B2 level in Spanish, get a second job by December, pass exams with a 10. They have not yet given deadlines, exam names, or hours per week available. Ask for these when it is useful; with them you can set up the three goals with milestones and weekly targets.

## What exists

- **Super Productivity 20.1.0** (open source, MIT, Angular + Electron) is installed on this Windows 11 PC via winget at `C:\Users\victo\AppData\Local\Programs\Super Productivity\Super Productivity.exe`, with a desktop shortcut.
- **A plugin I wrote, "Goals & Calendar"** (id `goals-calendar`), source in `C:\Users\victo\goals-calendar-plugin\`:
  - `manifest.json` (version 2.1.0, `iFrame: true`, `sidePanel: false`, `uiKit: false`)
  - `plugin.js` (host side: registers a header button with a flag icon and a menu entry; both call `PluginAPI.showIndexHtmlAsView()`)
  - `index.html` (all UI and logic: one file, inline CSS and vanilla JS, runs in an iframe using `window.PluginAPI`)
  - `icon.svg`
  - `preview\*.png` (screenshots of the current design)
  - `dev\` (test and preview tools, see below)
- Packed build: `C:\Users\victo\Desktop\goals-calendar-plugin.zip` (flat zip, `manifest.json` at top level). Currently holds **2.1.0**.
- Reference clone of the app (sparse, shallow, read-only): `C:\Users\victo\src-ref\sp`. Key files: `docs\plugin-development.md`, `packages\plugin-api\src\types.ts`, `src\app\plugins\` (host implementation; `util\plugin-iframe.util.ts` lists what the iframe API exposes), `src\styles\_css-variables.scss`.

## Install state (important)

- UPDATE 2026-11-26 (latest): The user now runs a PERSONAL BUILD of the app from `C:\Users\victo\Projects\my-super-productivity` (tag v20.1.0; donate/help/rate UI removed via `IS_DONATION_UI_RESTRICTED = true`; restyle in `src/styles/personal-theme.scss`; build with `npx ng build --configuration production`, `npm run removeWOFF1`, `npx electron-builder --win dir --x64 --publish never`; shortcut "My Productivity" on Desktop and Start menu; shares data with the official app, so only one can run; test with `--user-data-dir=.tmp\test-profile --remote-debugging-port=9444`). Plugin **2.4.0** (categories, priorities, filters/sort, 8-week history, starter templates, two-column Today) is in the Desktop zip but **NOT installed yet**; 2.3.0 is installed.
- UPDATE 2026-11-26 (2.9.0, installed and pushed): "Get back on course" (`recoverOptions()` / `recoverDialog()`, button inside the forecast box when a goal is at risk or off course; tested by `dev/recover-test.js`) and "Close the day" (`closeDayDialog()`, button in the Today hero; stores `S.set.lastCloseDay` and `S.set.firstTask`, shown as a "Start here" card the next day). `window.__gcTest` is a small test hook.
- UPDATE 2026-11-26 (2.7.0 + 2.8.0, installed): Guide tab; weekly review notes (`S.set.reviewNotes[weekStart]`); archive a goal (`g.archived`, `archivedHtml()`); "Move to next week" (`planOverdueNextWeek`); reminders in `plugin.js` (`decide()` is unit tested by `dev/reminder-test.js`; settings in `S.set.reminders`; they need the app running). Start with Windows: Startup shortcut -> `%LOCALAPPDATA%\MyProductivity\start-with-windows.vbs` (source in `drive-kit\`), which waits for G: and runs the Drive launcher. As of this note the user had NOT yet done the first start from the Drive shortcut (no `Data\stamp.json`), so plugin installs went into the old profile `%APPDATA%\superProductivity`, which the launcher copies on first start. `drive-kit\start-with-windows.vbs` is committed locally in the app repo but not pushed (push needs the user's OK for `--no-verify`).
- UPDATE 2026-11-26 (in-app update + GitHub): the app shows a corner notice when `App\version.txt` in the Drive folder differs from the local one ("Update now" / "Later"), plus "Check for updates" in the Settings footer. Code: `src/app/core/personal/personal-update.service.ts`, IPC `PERSONAL_UPDATE_INFO` / `PERSONAL_UPDATE_APPLY` in `electron/ipc-handlers/app-control.ts`, env vars `MYPROD_ROOT` / `MYPROD_LOCAL` set by the launcher, which restarts itself when `update-requested.flag` exists. Drive holds version 2026-11-26.3. GitHub (private, account vicuvi1): `goals-calendar-plugin` is pushed; `my-productivity` (Actions disabled) is pushed: local branch `personal` tracks `mine/main`. History was rebuilt on a fresh root commit because the local clone is shallow. The repo's pre-push hook runs `test:affected`, and upstream time-zone tests fail on Windows even on unchanged code (Chrome ignores TZ there); the user approved `git push --no-verify` for this upload on 2026-11-26 (ask again for later pushes). Local branch `master` was created at the upstream tag only as the hook's comparison base.
- UPDATE 2026-11-26 (planner upgrade + Drive): plugin is at **2.6.0** (installed; git repo in this folder, one commit per phase: 2.5.0 parking/elapsed/time totals/estimate accuracy/manual log/quarter focus, 2.6.0 Year tab with roadmap/month plan/heatmap). The app now lives in `G:\My Drive\Apps\My Productivity` (App\, Data\, Backups\, launcher.ps1, restore.ps1, "Open My Productivity.vbs", settings.txt); source of those tools is `my-super-productivity\drive-kit\`. The launcher copies App\ to `%LOCALAPPDATA%\MyProductivity\app` when `App\version.txt` changes (this is the auto-update: to ship a version, mirror the new build into App\ and change version.txt), runs the app with `--user-data-dir=%LOCALAPPDATA%\MyProductivity\data`, pulls/pushes that folder to `Data\profile` around each run (stamp.json + open.lock), and keeps 14 daily zips. Desktop/Start shortcuts point at the .vbs. App source is committed on local branch `personal`. Tests: `kit-test.ps1`-style self test via `launcher.ps1 -SelfTest -LocalRoot <dir>`.
- UPDATE 2026-11-26 (motion + sound): animations in `src/styles/personal-motion.scss` (registered in angular.json); click sounds + confetti in `src/app/core/personal/ui-delight.service.ts` (started from startup.service; follows Settings → Sound volume; Ctrl+Alt+M toggles the click sounds). The app is now packaged to `.tmp/app-builds-b` and both shortcuts point there; when the user's app is open, package to whichever of `app-builds` / `app-builds-b` is not running (`-c.directories.output=...`) and repoint the shortcuts.
- UPDATE 2026-11-26 (themes): the personal build now ships six own looks in Settings → General → Appearance → Theme: Aurora (default), Ocean, Sunset, Graphite (dark), Paper, Mint (light). Files: `src/assets/themes/my-*.css`, registered at the top of `BUILT_IN_THEMES` in `src/app/core/theme/custom-theme.service.ts`; shared structure and text size stay in `src/styles/personal-theme.scss`. User chose Aurora after first picking Paper. Plugin 2.4.0 IS installed (the note above saying it is not is outdated).
- UPDATE 2026-11-26 (later): **2.3.0 is installed and enabled** and is in the Desktop zip. It adds "Plan a goal with AI" (`aiPrompt()`, `parseAiPlan()`, `createAiGoal()`, `aiDialog()`; button on Goals and on the empty Today card): copy a coaching prompt for any AI chat, paste the AI's final JSON back, preview, create goal + milestones + tasks. Tested with the mock only; the copy button and `addProject` are not yet verified in the real app.
- UPDATE 2026-11-26: 2.2.0 was installed first (2.1.0 redesign plus an honest forecast: `forecast()`, `activeDays()`, `streak()`, `fcBox()` in `index.html`; "Will I reach my goals?" card on Today; forecast box on goal cards; a goal is "Behind" when the forecast is off course). The Desktop zip holds 2.2.0. The lines below describe the older state.
- (Old) The app had plugin version **2.0.0** installed and enabled. **2.1.0 (the visual redesign) was built but not installed.**
- The user was offered two ways to install 2.1.0: upload the zip themselves (Settings → Plugins → Choose Plugin File → Install Plugin; same id replaces the old version and keeps data), or close the app and ask the assistant to do it.
- How the assistant installed it before: start the app with `--remote-debugging-port=9333`, then drive it over the Chrome DevTools Protocol with `dev\cdp.js` (go to `#/config`, click the Plugins tab, `DOM.setFileInputFiles` on `plugin-management input[type=file]`, click "Install Plugin" in the confirm dialog, check the `[role=switch]` is on). The user explicitly approved this after closing the app themselves. **Do not kill or restart the user's running app on your own** (an attempt to do so was blocked by the permission system); ask them to close it first. After such an install, tell them to restart the app normally so the debugging port is gone.

## Web app (added 2026-11-27, cloud session)

The user asked for the system to sync across all devices and chose a web app over Super Productivity's own sync. It lives in `web\` and reuses the plugin view unchanged as its screens.

- **How it is put together**: `web\build.js` cuts `index.html` (the plugin view) into style, markup and script and wraps them in a shell (`web\src\shell.html`, `shell.css`). `web\src\app.js` provides `window.PluginAPI` on top of Supabase, so the view does not know it left Super Productivity. `plugin.js` is loaded as `reminders.js` for the reminders. Output goes to `web\dist` (not committed).
- **What the shell adds** (things the desktop app used to supply): sign-in, storage and sync, a timer in the top bar, repeating tasks, notifications, light/dark look, backup download, offline copy (service worker + local cache with an outbox).
- **Web-only UI in `index.html`**: guarded by `const WEB = API.isWeb`. Task dialog gets Edit / Delete task / Stop repeating; goal page gets Rename and Delete. Inside Super Productivity none of this shows.
- **Data**: Supabase project `personal_CV_page` (the free plan's two projects were both taken, so the user agreed to share this one). One table, `public.goals_items` (`user_id, kind, id, data jsonb, deleted, updated_at`), `kind` is `task`, `project`, `kv` (what `persistDataSynced` stores) or `repeat`. Row-level security: a signed-in user sees only their own rows. Deletes are soft (`deleted = true`) so other devices learn about them. Realtime is on for the table; the app also re-reads on focus and every two minutes.
- **Hosting**: Vercel project `goals-calendar`, root directory `web`, build `node build.js`, output `dist`.
- **Sign-in**: the user did not want email accounts. The app shows a PIN box and signs in to one fixed account (`account` in `web\src\config.js`) with the password `gc-pin-<PIN>`; the account was created directly in the database. The PIN is not in the code. New sign-ups are still open in Supabase (the CV project may or may not need them).
- **Tests**: `cd web; npm i; npm run build; GC_TEST_A=<email> GC_TEST_B=<email> GC_TEST_PIN=<pin> node test/e2e.js`. It needs two throwaway accounts with the password `gc-pin-<pin>` and runs against the real database (it empties account A first, so never use the real account). On 2026-11-27 all 18 checks passed; the throwaway accounts were deleted afterwards.
- **Not done**: moving existing data out of Super Productivity into the web app; subtasks and tasks with a fixed clock time cannot be created in the web app; reminders only fire while the app is open.

## What the plugin does (v2.x)

Every Super Productivity project is a goal. Tabs: Today, Goals, Calendar, Week (review), Settings.

- **Goals**: cards with progress ring, status pill (On track / Behind / Needs a plan / Achieved), days left, pace marker, weekly bar, next task, stalled warning. "New goal" creates the project via `addProject` then sets its colour via `updateProject`.
- **Measure types per goal**: tasks completed; hours tracked (from task `timeSpent` / `timeSpentOnDay`); a manual count with +1 / −1 (stored as a per-day log).
- **Pace**: expected % = linear from `startDay` to `deadline`; "Behind" if more than 10 points under, or overdue tasks, or a passed milestone with open tasks, or deadline passed. "Achieved" is only set by the user.
- **Goal detail**: summary, goal settings (saved in place, no full redraw), milestones (delete has undo), quick add, paste a list (parses "45m"/"2h"), repeating block (`addTaskRepeatCfg` with `quickSetting: 'CUSTOM'`, weekly, weekday flags, `repeatUntilDay` = deadline), "Plan it for me" (spreads backlog over days within the daily limit, preview + undo), tasks grouped by milestone, done tasks collapsed.
- **Today**: overdue at top with Today / Tomorrow / pick a day, "Move all to today", "Spread over this week"; today's tasks by goal; timer start button (`startTracking`); weekly targets; goals with nothing planned.
- **Calendar**: month/week, drag to reschedule (sets `dueDay` via `updateTask`), unscheduled sidebar, click a day to add, deadline and milestone markers, per-day minutes vs limit (separate weekday and weekend limits). On narrow screens: week list by default, dots in month cells, tap dialog instead of drag.
- **Week review**: per-goal weekly target, hours tracked, tasks done, slipped tasks, "Review done" stores `lastReviewDay`.

## Design decisions worth knowing

- **Data**: stored with `persistDataSynced(json, key)`, one key per goal (`goal_<projectId>`) plus `settings`. A legacy single blob `goals-calendar-v1` is migrated if present. If loading fails, saving is refused (guards against wiping data). Calendar dates are local `YYYY-MM-DD` strings.
- **"Units"**: the schedulable thing is a task without subtasks, a subtask with its own day, or a parent standing in for its subtasks that have no day. Progress counts leaf tasks; repeating-task instances are excluded from the task count but count toward hours.
- **Archived tasks** are read-only. Tasks with `dueWithTime` cannot be rescheduled from the plugin.
- **Refresh**: hooks (`dataChanged`, `anyTaskUpdate`, `projectListUpdate`, `dayChange`, `finishDay`, `persistedDataChanged`) trigger a debounced reload; it only re-renders when a signature of displayed fields changed, and waits while a modal, drag, or focused field is active.
- **Styling**: `uiKit` is off; the plugin owns all CSS and uses the host theme variables (`--card-bg`, `--text-color`, `--c-primary`, `--divider-color`, …) with fallbacks. Icons are inline SVG via `ic(name)`; no emoji in the UI. `data-dark` on `<html>` is set from `--is-dark-theme`.
- Plugin iframes cannot call `registerHeaderButton` / `registerMenuEntry`; those live in `plugin.js`.

## How to test and preview (tools in `dev\`)

- `smoke2.js`: behaviour test with jsdom and a mock PluginAPI. Needs `npm i jsdom` in the folder you run it from. Run: `node smoke2.js C:/Users/victo/goals-calendar-plugin/index.html`. Expect `ERRORS []` and the FAIL-LOAD line saying the store is untouched.
- `harness.js` + `mock-api.js` + `shots.ps1`: builds a standalone preview page (theme variables taken from the app's scss, sample goals) and takes screenshots with headless Chrome into `dev\shots\`. Run `& .\dev\shots.ps1` (optionally `-Only today-light,goals-dark`), then Read the PNGs to look at them. The preview's colours are an approximation of the real app theme.
- `cdp.js`: tiny CDP client (`node cdp.js eval "<js>"`, `node cdp.js setfile "<css selector>" "<path>"`) for a running app started with `--remote-debugging-port=9333`.
- Repack after changes: zip `manifest.json`, `plugin.js`, `index.html`, `icon.svg` flat into `C:\Users\victo\Desktop\goals-calendar-plugin.zip` and bump `version` in the manifest.

## What was verified, and what was not

- Verified with the mock: every screen and action, data-loss guard, undo paths.
- Verified in the real app (on 2.0.0): the view loads; a temporary task confirmed that `updateTask({dueDay: null})` unschedules and `updateTask({isDone: true})` sets `doneOn`; the task was deleted afterwards.
- **Not verified in the real app**: creating a goal (`addProject`), repeating blocks, the timer button, and the 2.1.0 design with the user's real theme.

## History in brief

1. Installed Super Productivity; told the user it covers about 70% of their original "Goals planner" spec (written for their own Next.js app, "Life OS", which is a separate thing and was not touched).
2. Built plugin v1 (progress bars, on track/behind, milestones, calendar) and installed it.
3. User said the system did not fit big outcome goals. Built v2: Today tab, new-goal flow, measurable targets, pace check, weekly targets, plus fixes from a review (data-loss guard, per-goal storage, refresh storm, archived tasks, subtask days, date typing, repeating tasks, status logic, remaining time) and extras (plan it for me, bulk add, repeating blocks, weekly review, phone layout).
4. User said the UI looked poor. Built v2.1: full visual redesign (pill tabs, SVG icons, progress rings, two-column goal page, softer calendar, own buttons and fields). Awaiting install and the user's reaction.

## Likely next steps

1. Get 2.1.0 installed (see Install state) and ask the user how it looks in their real theme; adjust what bothers them.
2. Check the three unverified features in the real app.
3. Collect the user's deadlines, exams and weekly hours, then help set up the three goals.
