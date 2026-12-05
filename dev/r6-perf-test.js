// Round 6 (L3, "fast even after years"): boots the view with a realistic 3-year data set
// (40 goals, ~8000 finished tasks in the archive, 400 active tasks, 36 months of focus
// records) and times the start and every page. Fails when a budget is exceeded.
// usage: node r6-perf-test.js <index.html> [--quiet]
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const QUIET = process.argv.includes('--quiet');
const DAY = 86400000, H = 3600000;
const now = new Date(); now.setHours(12, 0, 0, 0);
const ds = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const day = n => ds(new Date(now.getTime() + n * DAY));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];

// ---------- 3 years of data ----------
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }];
const store = { settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 120, weekStart: 1, reviewNotes: {} }) };
for (let g = 0; g < 40; g++) {
  const id = 'g' + g, active = g >= 30; // 30 finished goals over the years, 10 running now
  projects.push({ id, title: 'Goal ' + g, theme: { primary: '#' + (0x334455 + g * 0x0a0b0c).toString(16).slice(-6) } });
  const start = active ? day(-60 - g) : day(-1095 + g * 30), end = active ? day(30 + g * 5) : day(-1095 + g * 30 + 90);
  store['goal_' + id] = JSON.stringify({
    deadline: end, startDay: start, priority: (g % 3) + 1, completed: !active, completedOn: active ? undefined : end,
    milestones: Array.from({ length: 6 }, (_, i) => ({ id: 'm' + i, title: 'Step ' + i, date: day(-1095 + g * 30 + i * 12) })),
    measure: { type: g % 2 ? 'hours' : 'tasks', total: 40, weekly: 5 }, why: 'Because ' + g,
  });
}
const T = (id, o) => Object.assign({ id, title: 'Task ' + id, timeEstimate: 30 * 60000, timeSpent: 0, isDone: false, projectId: 'g0', tagIds: [], subTaskIds: [], created: 1 }, o);
const archived = [];
const ARCH_N = +(process.env.ARCH_N || 8000); // ARCH_N=20000 for a very heavy user
for (let i = 0; i < ARCH_N; i++) {
  const back = Math.floor(rnd() * 1095) + 22, g = Math.min(29, Math.floor((1095 - back) / 37));
  const d1 = day(-back), spent = Math.round((0.25 + rnd() * 1.5) * H);
  archived.push(T('a' + i, { projectId: 'g' + g, isDone: true, doneOn: now.getTime() - back * DAY, timeSpentOnDay: { [d1]: spent }, timeSpent: spent, dueDay: d1 }));
}
const tasks = [];
for (let i = 0; i < 400; i++) {
  const g = 30 + (i % 10), back = Math.floor(rnd() * 21), isDone = rnd() < 0.4, spent = isDone ? Math.round(rnd() * H) : 0;
  tasks.push(T('t' + i, { projectId: 'g' + g, isDone, doneOn: isDone ? now.getTime() - back * DAY : undefined, dueDay: isDone ? day(-back) : day(Math.floor(rnd() * 40) - 5), timeSpentOnDay: spent ? { [day(-back)]: spent } : {}, timeSpent: spent }));
}
let focusN = 0;
for (let m = 0; m < 36; m++) {
  const first = new Date(now.getFullYear(), now.getMonth() - m, 1), key = 'focusLog_' + ds(first).slice(0, 7), arr = [];
  for (let k = 0; k < 120; k++) {
    const start = first.getTime() + Math.floor(rnd() * 28) * DAY + (8 + Math.floor(rnd() * 10)) * H, dur = (15 + Math.floor(rnd() * 45)) * 60000;
    arr.push({ id: 'f' + m + '_' + k, start, end: start + dur, durationMs: dur, taskId: null, projectId: 'g' + (m < 3 ? 30 + (k % 10) : Math.min(29, Math.floor((35 - m) * 30 / 36))), mode: pick(['Pomodoro', 'Flowtime', 'Countdown']), completed: true });
    focusN++;
  }
  store[key] = JSON.stringify(arr);
}
let loads = 0, loadedKeys = new Set();
const mkApi = () => ({
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => archived.map(t => ({ ...t })), getAllProjects: async () => projects.map(p => ({ ...p })),
  getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => { loads++; loadedKeys.add(k); return store[k] || null; }, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
});

(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const t0 = Date.now();
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = mkApi(); w.scrollTo = () => {}; w.print = () => {}; } });
  const w = dom.window, doc = w.document; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const view = () => doc.querySelector('#view');
  while (Date.now() - t0 < 20000 && (!view() || /Loading…/.test(view().textContent) || !view().textContent.trim())) await wait(10);
  const bootMs = Date.now() - t0;
  if (!QUIET) console.log(`data: ${projects.length - 1} goals, ${archived.length} archived + ${tasks.length} active tasks, ${focusN} focus records in 36 months`);
  ok('boots with 3 years of data', bootMs < 6000 && !errs.length, `${bootMs} ms, ${loads} data reads, focus months read at start: ${[...loadedKeys].filter(k => k.startsWith('focusLog_')).length}`);
  const timeTab = async tab => {
    const b = doc.querySelector('.tab[data-tab=' + tab + ']'); if (!b) return null; // not a tab outside the app
    const s = Date.now(); b.click(); await wait(0); return Date.now() - s;
  };
  const times = {};
  for (const tab of ['today', 'goals', 'calendar', 'year', 'progress', 'review', 'history', 'guide', 'settings']) {
    times[tab] = await timeTab(tab);
    await wait(30);
  }
  const g = doc.querySelector('[data-tab=goals]'); if (g) { g.click(); await wait(20); }
  const card = doc.querySelector('.goal-card[data-id=g31]');
  let gp = -1; if (card) { const s = Date.now(); card.click(); await wait(0); gp = Date.now() - s; }
  times['goal page'] = gp;
  for (const [k, v] of Object.entries(times)) { if (v === null) { if (!QUIET) console.log(`--   page "${k}" is only a tab inside the app`); continue; } ok(`page "${k}" renders`, v >= 0 && v < 1500, `${v} ms`); }
  ok('no errors', !errs.length, errs.slice(0, 3).join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
