// Phase 1 tests: tidy vs behind status, pause-aware pace, sticky refresh, archive caching,
// orphan cleanup, late-night plugin.js dayContext, and 1,500 archived tasks scale test.
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

const htmlPath = process.argv[2] || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const pluginSrc = fs.readFileSync(path.join(__dirname, '..', 'plugin.js'), 'utf8');

const d = new Date();
const day = n => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
};

let fail = 0;
const ok = (name, cond, extra) => {
  if (!cond) fail++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
};

async function runCoreChecks() {
  // 1. plugin.js late-night getDayContext + nonGoalIds
  const mod = { exports: {} };
  new Function('PluginAPI', 'module', 'localStorage', pluginSrc)(
    { registerHeaderButton() {}, registerMenuEntry() {} },
    mod,
    { getItem() { return null; }, setItem() {} }
  );
  const decide = mod.exports.decide;
  const lateNight = new Date(2026, 10, 27, 20, 15);
  const set = { reminders: { on: true, morning: '09:00', evening: '20:00' }, lastReviewDay: '2026-11-25', nonGoalIds: { chores: true } };
  const rLate = decide(lateNight, set, [
    { id: '1', title: 'Study', isDone: true, doneOn: new Date(2026, 10, 27, 1, 0).getTime(), projectId: 'p1', subTaskIds: [] },
    { id: '2', title: 'Wash dishes', isDone: false, dueDay: '2026-11-26', projectId: 'chores', subTaskIds: [] },
  ], {}, { todayStr: '2026-11-26', startOfNextDayDiffMs: 3 * 3600000 });
  ok('plugin.js honors logical day offset and skips nonGoalIds', rLate.length === 0, JSON.stringify(rLate));

  // 2. tidy vs behind, pause-aware pace, parent+subtask hours no double-count, sticky fullPending & focus cache
  let archCalls = 0;
  const tasks = [
    // Goal p1: on pace (60% done, 50% time elapsed), ONLY has 1 small overdue task -> state must be 'tidy', NOT 'behind'
    { id: 't1', title: 'Done work', projectId: 'p1', isDone: true, doneOn: Date.now() - 86400000, timeEstimate: 60 * 60000, timeSpent: 60 * 3600000, timeSpentOnDay: { [day(-1)]: 60 * 3600000 }, subTaskIds: [] },
    { id: 't2', title: 'Tiny overdue', projectId: 'p1', isDone: false, dueDay: day(-1), timeEstimate: 15 * 60000, timeSpent: 0, subTaskIds: [] },
    // Goal p2: parent + subtask hours check (parent holds sum = 4h, subtasks hold 2h + 2h -> total must be 4h, NOT 8h)
    { id: 'par', title: 'Parent', projectId: 'p2', isDone: false, timeEstimate: 240 * 60000, timeSpent: 4 * 3600000, timeSpentOnDay: { [day(-1)]: 4 * 3600000 }, subTaskIds: ['s1', 's2'] },
    { id: 's1', title: 'Sub 1', parentId: 'par', projectId: null, isDone: true, doneOn: Date.now() - 86400000, timeEstimate: 120 * 60000, timeSpent: 2 * 3600000, timeSpentOnDay: { [day(-1)]: 2 * 3600000 }, subTaskIds: [] },
    { id: 's2', title: 'Sub 2', parentId: 'par', projectId: null, isDone: true, doneOn: Date.now() - 86400000, timeEstimate: 120 * 60000, timeSpent: 2 * 3600000, timeSpentOnDay: { [day(-1)]: 2 * 3600000 }, subTaskIds: [] },
  ];
  const projects = [
    { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} },
    { id: 'p1', title: 'Healthy With Overdue', theme: { primary: '#4caf50' } },
    { id: 'p2', title: 'Paused Goal', theme: { primary: '#2196f3' } },
  ];
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
    goal_p1: JSON.stringify({ deadline: day(20), startDay: day(-20), measure: { type: 'hours', total: 100, unit: '', weekly: 10 }, milestones: [], taskMs: {}, log: {} }),
    // p2 started 20 days ago, deadline in 20 days (40-day window), was parked for 15 days -> active span = 25 days, active elapsed = 5 days -> expected = 20% (instead of 50%)
    goal_p2: JSON.stringify({ deadline: day(20), startDay: day(-20), paused: false, pausedDays: 15, measure: { type: 'hours', total: 20, unit: '', weekly: 5 }, milestones: [], taskMs: {}, log: {} }),
    goal_orphan: JSON.stringify({ deadline: day(5) }),
  };
  const api = {
    getTasks: async () => tasks.map(t => ({ ...t })),
    getArchivedTasks: async () => { archCalls++; return []; },
    getAllProjects: async () => projects.map(p => ({ ...p })),
    getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null,
    persistDataSynced: async (s, k) => { if (!s) delete store[k]; else store[k] = s; },
    listSyncedDataKeys: async prefix => Object.keys(store).filter(k => store[k] && (!prefix || k.startsWith(prefix))),
    updateTask: async () => {},
    addTask: async () => 'x',
    registerHook: () => Promise.resolve(),
    Hooks: {},
  };

  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; },
  });
  const w = dom.window, doc = w.document;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await wait(300);

  const st1 = w.__gcTest.status('p1');
  ok('On-pace goal with 1 overdue task is state "tidy", not "behind"', st1.state === 'tidy' && st1.overdueCount === 1 && st1.paceReasons.length === 0, st1.state);

  const st2 = w.__gcTest.status('p2');
  ok('Parent + subtask hours are NOT double-counted (4h, not 8h)', Math.abs(st2.value - 4) < 0.01, String(st2.value));
  ok('Paused days reduce expected % fairly (20% instead of 50%)', st2.expected === 20 && st2.state === 'ok', 'expected=' + st2.expected + ' state=' + st2.state);

  // Focus should NOT reload archive
  const archBeforeFocus = archCalls;
  w.dispatchEvent(new w.Event('focus'));
  await wait(650);
  ok('Window focus does not reload archived tasks', archCalls === archBeforeFocus, archBeforeFocus + ' -> ' + archCalls);

  // Sticky fullPending: full:true followed immediately by normal refresh must STILL reload archive once
  w.__gcTest.scheduleRefresh({ full: true });
  w.__gcTest.scheduleRefresh();
  await wait(650);
  ok('Sticky fullPending survives subsequent debounced dataChanged', archCalls === archBeforeFocus + 1, archBeforeFocus + ' -> ' + archCalls);

  // Diagnostics orphan cleanup removes deleted project key
  doc.querySelector('[data-tab=settings]').click(); await wait(40);
  doc.querySelector('[data-act=diagnostics]').click(); await wait(80);
  const cleanBtn = doc.querySelector('[data-clean-orphans]');
  ok('Diagnostics shows Clean up button for orphaned goal key', !!cleanBtn);
  cleanBtn.click(); await wait(60);
  doc.querySelector('.modal [data-y]').click(); await wait(120);
  ok('Orphan key removed after confirmation', !store.goal_orphan);
}

async function runScaleBenchmark() {
  const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }];
  const store = { settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 120, weekStart: 1 }) };
  const active = [];
  const archived = [];
  for (let g = 1; g <= 8; g++) {
    const pid = 'g' + g;
    projects.push({ id: pid, title: 'Goal ' + g, theme: { primary: '#3f51b5' } });
    store['goal_' + pid] = JSON.stringify({
      deadline: day(40 + g * 10), startDay: day(-60),
      measure: { type: g % 2 ? 'hours' : 'tasks', total: g % 2 ? 120 : 0, unit: '', weekly: 6 },
      milestones: [{ id: 'm' + g, title: 'Milestone ' + g, date: day(15 + g) }],
      taskMs: {}, log: {}, priority: (g % 3) + 1, category: g % 2 ? 'Study' : 'Career',
    });
    for (let k = 0; k < 5; k++) {
      active.push({ id: 'a_' + g + '_' + k, title: 'Active ' + g + '-' + k, projectId: pid, isDone: false, dueDay: k < 2 ? day(k) : null, timeEstimate: 45 * 60000, timeSpent: 0, subTaskIds: [], created: k });
    }
  }
  for (let i = 0; i < 1500; i++) {
    const pid = 'g' + ((i % 8) + 1);
    const dStr = day(-(i % 180));
    archived.push({ id: 'ar_' + i, title: 'Archived ' + i, projectId: pid, isDone: true, dueDay: dStr, doneOn: Date.now() - (i % 180) * 86400000, timeEstimate: 30 * 60000, timeSpent: 30 * 60000, timeSpentOnDay: { [dStr]: 30 * 60000 }, subTaskIds: [] });
  }
  const api = {
    getTasks: async () => active,
    getArchivedTasks: async () => archived,
    getAllProjects: async () => projects,
    getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null,
    persistDataSynced: async (s, k) => { store[k] = s; },
    registerHook: () => Promise.resolve(),
    Hooks: {},
  };
  const t0 = Date.now();
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; },
  });
  await new Promise(r => setTimeout(r, 250));
  const doc = dom.window.document;
  const tabs = ['goals', 'calendar', 'year', 'review', 'today'];
  const swStart = Date.now();
  for (const t of tabs) { doc.querySelector('[data-tab=' + t + ']').click(); }
  const swMs = Date.now() - swStart;
  const totalMs = Date.now() - t0;
  ok('1-year scale test (8 goals, 1,500 archived tasks) renders all 5 tabs fast', swMs < 1500, 'tab-switch=' + swMs + 'ms total=' + totalMs + 'ms');
}

(async () => {
  await runCoreChecks();
  await runScaleBenchmark();
  console.log(fail ? fail + ' FAILED' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
