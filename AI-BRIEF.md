You are a senior product designer and JavaScript engineer. I want you to understand my project in depth, analyze it honestly, and suggest new features. Read everything below before answering. If I attach `index.html` and `plugin.js`, read them too and rely on the code over this summary where they disagree.

# The project: "Goals & Calendar", a plugin for Super Productivity

**What it is:** a plugin (version 2.13.0, id `goals-calendar`) for Super Productivity, an open-source to-do and time-tracking app (Angular + Electron, MIT licence; I run version 20.1.0 on Windows 11 as a personal build). The plugin turns big life goals into what I do each day. My real goals are, for example: reach B2 level in Spanish, get a second job by December, pass my exams with a 10.

**Core idea:** every Super Productivity *project* is a *goal*. The plugin adds deadlines, measurable targets, pace checks, forecasts, milestones, planning and reviews on top of the app's normal tasks.

## Technical setup
- `manifest.json`: `iFrame: true`, `uiKit: false`, `sidePanel: false`, minimum app version 14.0.0. Hooks used: `dataChanged`, `anyTaskUpdate`, `projectListUpdate`, `dayChange`, `finishDay`, `persistedDataChanged`. Permissions: getTasks, getArchivedTasks, getAllProjects, addProject, updateProject, addTask, updateTask, addTaskRepeatCfg, startTracking, persistDataSynced, loadSyncedData, showIndexHtmlAsView, notify, showSnack.
- `plugin.js` (about 76 lines, runs on the host side): adds a header button and a menu entry that open the view, plus **reminders** that also work while the view is closed: a morning message (tasks planned today and overdue), an evening message ("nothing recorded today" or "press Close the day"), and a weekly-review nudge after 7 days. Each fires at most once a day within a 90-minute window and is checked every minute.
- `index.html` (about 2,400 lines): the whole UI and logic in one file, with inline CSS and vanilla JavaScript and no framework or build step. It runs in an iframe and talks to the app through `window.PluginAPI`. The styling uses the host's theme CSS variables (`--card-bg`, `--text-color`, `--c-primary`, …), so it follows light and dark themes. Icons are inline SVG and there are no emoji.
- **Storage:** `persistDataSynced` with one key per goal (`goal_<projectId>`) plus a `settings` key, so data syncs with the app's own sync. If loading fails, saving is refused so that no data is wiped. Dates are local `YYYY-MM-DD` strings.
- **Goal data model:** `{ deadline, why, startDay, milestones[], taskMs (task to milestone), measure: { type: 'tasks'|'hours'|'count', total, unit, weekly }, log (per-day counts), completed, completedOn, paused, archived, category (Study/Career/Health/Money/Personal or custom), priority 1-3, monthPlan }`.
- **Settings:** daily time limit, separate weekend limit, week start, Today view options, reminders (on, morning time, evening time), lastReviewDay, weekly review notes, lastCloseDay, firstTask ("Start here" for tomorrow).
- **Refresh:** the app's hooks trigger a debounced reload. The view only re-renders when the shown data actually changed, and it waits while a dialog, a drag or a focused field is active.
- **Dev tools:** a jsdom smoke test with a mock PluginAPI, unit tests for reminders, "get back on course" and Today, a preview harness that takes headless-Chrome screenshots in light and dark themes, and a small Chrome DevTools Protocol client for installing into the running app.

## How progress is measured
- **Three measure types:** tasks completed (subtasks count as the units; instances of repeating tasks are excluded), hours tracked (from the app's time tracking, plus manual time logs), or a manual count with +1 / −1 buttons, logged per day.
- **Pace:** the expected % rises in a straight line from the start day to the deadline. A goal is **Behind** if it is more than 10 points under that line, has overdue tasks, has a milestone whose date passed with open tasks, or has a passed deadline. The other statuses are On track, Needs a plan, Paused and Achieved. Only I can set Achieved.
- **Forecast ("Will I reach it?"):** uses my real rate over the last 28 days, and only after 7 days of history. It projects a finish date and says yes, at risk, or no, plus "idle for N days".
- **Weekly need:** what is left, spread over the days left and shown per week. It also tracks a streak of active days, estimate vs actual accuracy, and elapsed time.

## Screens (tabs)
1. **Today:** the full width is used. The left side shows the plan by hour (a timeline). The right side shows the next deadlines and a progress card per goal with actions (Goal completed, add a task, log time, more). There is also a "Start here" card, overdue tasks with Today / Tomorrow / Pick a day / Move all / Spread over this week, a timer start button, weekly targets, goals with nothing planned, view options, and **Close the day** (tick what you did, move the rest, choose tomorrow's first task).
2. **Goals:** compact goal cards with a progress ring, status pill, days left, pace marker, weekly bar, next task, stalled warning and forecast box. You can filter and sort by category and priority, see an 8-week history, start from templates, create a new goal, and park, archive or complete a goal.
   - **Goal page:** a week-by-week plan, summary, settings saved in place, milestones (delete has undo), quick add, paste a list (it understands "45m" and "2h"), a repeating block (weekly on chosen weekdays until the deadline), "Plan it for me" (spreads the open tasks over the days within the daily limit, with a preview and undo), and tasks grouped by milestone.
   - **Get back on course:** when a goal is at risk, it offers three worked-out options based on my real pace: give it more time (a new deadline), make it smaller (a lower target or fewer tasks), or work more per week.
   - **Plan a goal with AI:** copies a coaching prompt for any AI chat. I paste the AI's JSON answer back, see a preview, and it creates the project, milestones and tasks.
3. **Calendar:** month and week views, drag to reschedule, a sidebar of unscheduled tasks, click a day to add a task, deadline and milestone markers, and minutes per day against the limit. On phone-sized screens it shows a week list with tap dialogs.
4. **Year:** a roadmap of goals across the year, a quarter focus, a month plan per goal, and an activity heatmap.
5. **Week (review):** per goal, the weekly target, hours, tasks done and slipped tasks. It also has "Move slipped tasks to next week", review notes per week, and "Review done".
6. **Guide:** explains what it takes to reach a goal, laid out in two columns, with shortcuts into the app.
7. **Settings:** grouped settings for limits, week start, reminders and display.

## Known limits
- Tasks that have a fixed time (`dueWithTime`) cannot be rescheduled from the plugin. Archived tasks are read-only.
- Plugin iframes cannot register header buttons or menus themselves; that is why `plugin.js` exists.
- Not verified in the real app yet: creating goals with `addProject`, repeating blocks, the timer button, and the AI-plan copy button. Everything else was checked with a mock.
- Reminders only fire while the app is running.
- It is a single 2,400-line HTML file with no framework. It is easy to ship but getting harder to maintain.
- I am **not a developer**. I want plain-language answers, and changes must stay simple to install: a zip containing manifest.json, plugin.js, index.html and icon.svg.

# What I want from you
1. **Summary:** in 5 lines, explain how you understand the plugin, so I know you got it.
2. **Honest analysis:** what is strong, what is weak or confusing for a real user, where the logic could be wrong (pace, forecast, status rules, planning), and what will break or annoy me over months of use. Be specific and direct, without flattery.
3. **UX review:** go screen by screen. Point out what is cluttered, what is missing and what is redundant.
4. **New features:** give 15 to 25 ideas, grouped as quick wins, medium-sized features and big bets. For each idea, say what it is, why it helps someone reach big goals, how hard it is (S/M/L), and whether the current Plugin API allows it.
   - Think about: habit and consistency mechanics, smarter auto-planning, motivation without gimmicks, better reviews and reflection, exam and language-learning specifics, job-search tracking, AI coaching inside the flow, data export and backup, phone use, energy and time-of-day planning, and dependencies between tasks.
5. **Top 3 to build next:** explain why you chose them and give a short plan for each.
6. **Code health:** suggest refactors or tests worth adding without making installation harder.

Ask me questions if something important is unclear, such as my deadlines or the hours I have per week. Otherwise go ahead.
