// Checks r5 (app 5th round): a focus session the app gave a sub-goal (record.milestoneId) counts in that
// sub-goal's hours when its task has no sub-goal; a task with a sub-goal is not counted twice.
// usage: node focus-subgoal-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000, M = 60000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: H, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [
  T('free', 'Just focus', { timeSpent: 30 * M, timeSpentOnDay: { [day(0)]: 30 * M } }),
  T('mapped', 'Grammar unit', { timeSpent: H, timeSpentOnDay: { [day(0)]: H } }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B1', theme: { primary: '#e91e63' } }];
const at = hh => { const x = new Date(d); x.setHours(hh, 0, 0, 0); return x.getTime(); };
const rec = (id, taskId, min, mid) => ({ id, start: at(9), end: at(9) + min * M, durationMs: min * M, taskId, projectId: 'p1', mode: 'Countdown', completed: true, milestoneId: mid });
const monthKey = 'focusLog_' + day(0).slice(0, 7);
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [{ id: 'm1', title: 'Grammar' }, { id: 'm2', title: 'Speaking' }], taskMs: { mapped: 'm1' }, measure: { type: 'hours', total: 50, weekly: 6 }, priority: 2 }),
  [monthKey]: JSON.stringify([rec('r1', 'free', 30, 'm2'), rec('r2', 'mapped', 60, 'm1'), rec('r3', 'mapped', 10, 'm2')]),
};
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async () => {}, addTask: async () => 'x', notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(400);
  const r4 = w.__gcTest && w.__gcTest.r4;
  ok('test hook is there', !!(r4 && r4.sgInfo));
  const m1 = r4.sgInfo('p1', 'm1'), m2 = r4.sgInfo('p1', 'm2');
  ok('a mapped task counts once in its own sub-goal (1 h)', m1.ms === H, String(m1.ms));
  ok('a focus session on a task without a sub-goal counts in the chosen one (30 min)', m2.ms === 30 * M, String(m2.ms));
  ok('a session on a mapped task is not counted again in another sub-goal', m2.ms !== 40 * M);
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? 'FAILED ' + fail : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
