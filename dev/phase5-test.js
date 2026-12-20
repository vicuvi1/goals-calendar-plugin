// Phase 5 tests: Focus on ONE thing mode (timer, brain dump, mark done), Morning check-in,
// Rescue My Day (priority-preserving split + undo), and Procrastination Detector (3x postpone + shrink).
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

const htmlPath = process.argv[2] || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const d = new Date();
const day = n => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
};
const wait = ms => new Promise(r => setTimeout(r, ms));

let fail = 0;
const ok = (name, cond, extra) => {
  if (!cond) fail++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
};

async function run() {
  let nextId = 80;
  const projects = [
    { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} },
    { id: 'p_hi', title: 'Exam Prep', theme: { primary: '#e91e63' } },
    { id: 'p_lo', title: 'Side Reading', theme: { primary: '#607d8b' } },
  ];
  const tasks = [
    { id: 't1', title: 'Solve past paper', projectId: 'p_hi', isDone: false, dueDay: day(0), timeEstimate: 60 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    { id: 't2', title: 'Optional essay notes', projectId: 'p_lo', isDone: false, dueDay: day(0), timeEstimate: 60 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    { id: 't3', title: 'Scary big chapter', projectId: 'p_hi', isDone: false, dueDay: day(0), timeEstimate: 90 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
  ];
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1, postponeCounts: { t3: 2 } }),
    goal_p_hi: JSON.stringify({ deadline: day(20), startDay: day(-5), priority: 1, why: 'Get a 10', measure: { type: 'tasks', total: 0, unit: '', weekly: 4 } }),
    goal_p_lo: JSON.stringify({ deadline: day(60), startDay: day(-5), priority: 3, measure: { type: 'tasks', total: 0, unit: '', weekly: 2 } }),
  };

  const api = {
    getTasks: async () => tasks.map(t => ({ ...t, timeSpentOnDay: { ...(t.timeSpentOnDay || {}) } })),
    getArchivedTasks: async () => [],
    getAllProjects: async () => projects.map(p => ({ ...p })),
    getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null,
    persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, patch) => { const t = tasks.find(x => x.id === id); if (t) Object.assign(t, patch); },
    addTask: async o => {
      const id = 't_' + (++nextId);
      tasks.push({ id, title: o.title, projectId: o.projectId || null, isDone: false, dueDay: o.dueDay || null, timeEstimate: o.timeEstimate || 0, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] });
      return id;
    },
    registerHook: () => Promise.resolve(),
    Hooks: {},
  };

  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'http://localhost/',
    beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; },
  });
  const w = dom.window, doc = w.document;
  await wait(300);

  // 1. Morning Check-In
  const mcBtn = doc.querySelector('[data-act="morning-checkin"]');
  ok('Today shows Morning check-in button before check-in', !!mcBtn);
  mcBtn.click();
  await wait(40);
  doc.querySelector('[data-mc-m="90"]').click();
  doc.querySelector('#mc-first').value = 't1';
  doc.querySelector('#modal-root [data-ok]').click();
  await wait(120);
  const set1 = JSON.parse(store.settings);
  ok('Morning check-in saves lastCheckInDay, Light day 90m override, and Must-Win firstTask t1',
    set1.lastCheckInDay === day(0) && set1.dayLimitOverride && set1.dayLimitOverride.min === 90 && set1.firstTask && set1.firstTask.id === 't1',
    JSON.stringify({ ci: set1.lastCheckInDay, ov: set1.dayLimitOverride, ft: set1.firstTask }));
  ok('Morning check-in button hides after check-in', !doc.querySelector('[data-act="morning-checkin"]'));

  // 2. Rescue My Day
  const sp = w.__gcTest.rescueSplit(90);
  ok('rescueSplit(90m) keeps high-priority Must-Win t1 and moves t2/t3 overflow',
    sp.keep.length === 1 && sp.keep[0].id === 't1' && sp.move.length === 2,
    JSON.stringify({ keep: sp.keep.map(x => x.id), move: sp.move.map(x => x.id) }));
  doc.querySelector('[data-act="rescue-day"]').click();
  await wait(40);
  doc.querySelector('#modal-root [data-rs-m="90"]').click();
  await wait(20);
  doc.querySelector('#modal-root [data-ok]').click();
  await wait(140);
  ok('Rescue My Day moves overflow tasks t2 & t3 to tomorrow and keeps t1 today',
    tasks.find(x => x.id === 't1').dueDay === day(0) && tasks.find(x => x.id === 't2').dueDay === day(1) && tasks.find(x => x.id === 't3').dueDay === day(1));

  // 3. Procrastination Detector: push t3 forward a 3rd time (day 1 -> day 2)
  // First move t3 via Tomorrow/Move dialog so quiet=false increments postponeCounts to 3
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc.querySelector('.goal-card[data-id="p_hi"]').click();
  await wait(40);
  const schedT3 = doc.querySelector('input[data-sched="t3"]');
  schedT3.value = day(2);
  schedT3.dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(80);
  ok('Pushing t3 forward a 3rd time increments postponeCounts to 3 and shows Unstick chip',
    JSON.parse(store.settings).postponeCounts.t3 === 3 && !!doc.querySelector('.stuck-tag[data-id="t3"]'));
  doc.querySelector('.stuck-tag[data-id="t3"]').click();
  await wait(40);
  doc.querySelector('[data-un="shrink"]').click();
  await wait(140);
  ok('Unstick -> Shrink creates a 15-minute starter step for today and resets nudge',
    tasks.some(x => x.title === 'First 15 min: Scary big chapter' && x.dueDay === day(0) && x.timeEstimate === 15 * 60000) && !JSON.parse(store.settings).postponeCounts.t3);

  // 4. Focus on ONE thing mode (brain dump + mark done)
  doc.querySelector('.tab[data-tab="today"]').click();
  await wait(40);
  doc.querySelector('[data-act="focus"][data-id="t1"]').click();
  await wait(40);
  ok('Focus modal opens showing task title, goal why, and live clock',
    !!doc.querySelector('.focus-modal') && doc.querySelector('.focus-modal').textContent.includes('Solve past paper') && doc.querySelector('.focus-modal').textContent.includes('Get a 10') && !!doc.querySelector('#fc-clock'));
  doc.querySelector('#fc-dump').value = 'Check dentist appointment';
  doc.querySelector('#fc-dump-form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await wait(80);
  ok('Brain dump parks distracting thought into Inbox without closing Focus mode',
    tasks.some(x => x.title === 'Check dentist appointment' && x.projectId === null) && !!doc.querySelector('.focus-modal'));
  doc.querySelector('[data-fx-done]').click();
  await wait(80);
  ok('Focus -> Mark done completes t1 and exits Focus mode',
    tasks.find(x => x.id === 't1').isDone === true && !doc.querySelector('.focus-modal'));
}

run().then(() => {
  if (fail) { console.error(fail + ' FAILED'); process.exit(1); }
  console.log('ALL PHASE 5 CHECKS PASSED');
}).catch(err => { console.error(err); process.exit(1); });
