// Phase 6 tests: What-If simulator slider + applying target/deadline, Ctrl+K command bar
// natural language add & log, Time-blocked Week Hours view with repeating ghosts, and Monthly Report Card.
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
  let nextId = 200;
  const projects = [
    { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} },
    { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } },
  ];
  const at10am = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 10, 0, 0).getTime();
  const tasks = [
    { id: 't1', title: 'Tutor call', projectId: 'p1', isDone: false, dueDay: day(0), dueWithTime: at10am, timeEstimate: 60 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    { id: 't2', title: 'Completed drill', projectId: 'p1', isDone: true, doneOn: Date.now(), timeEstimate: 60 * 60000, timeSpent: 2 * 3600000, timeSpentOnDay: { [day(0)]: 2 * 3600000 }, subTaskIds: [] },
  ];
  const repeatCfgs = {
    entities: {
      r1: { id: 'r1', projectId: 'p1', title: 'Daily Anki', isPaused: false, repeatCycle: 'DAILY', repeatEvery: 1, startDate: day(1), defaultEstimate: 30 * 60000 },
    },
  };
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
    goal_p1: JSON.stringify({
      deadline: day(40), startDay: day(-10),
      measure: { type: 'hours', total: 50, unit: '', weekly: 5 },
      milestones: [{ id: 'm1', title: 'B1 complete', date: day(0), done: day(0) }],
      log: {},
    }),
  };

  const api = {
    getTasks: async () => tasks.map(t => ({ ...t, timeSpentOnDay: { ...(t.timeSpentOnDay || {}) } })),
    getArchivedTasks: async () => [],
    getAllProjects: async () => projects.map(p => ({ ...p })),
    getAppState: async () => ({ taskRepeatCfgs: repeatCfgs }),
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

  // 1. What-If Simulator math & live UI
  const wi1 = w.__gcTest.simulateWhatIf('p1', 7, 0);   // 48h remaining @ 1h/day => 48 days
  const wi2 = w.__gcTest.simulateWhatIf('p1', 14, 7);  // 48h remaining @ 2h/day => 24 + 7 = 31 days (onTime!)
  ok('simulateWhatIf computes accurate finish dates with pace & break days',
    wi1.days === 48 && wi1.onTime === false && wi2.days === 31 && wi2.onTime === true,
    JSON.stringify({ wi1, wi2 }));
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc.querySelector('.goal-card[data-id="p1"]').click();
  await wait(40);
  doc.querySelector('[data-act="what-if"]').click();
  await wait(40);
  const rSlider = doc.querySelector('#wi-rate');
  rSlider.value = '14';
  rSlider.dispatchEvent(new w.Event('input', { bubbles: true }));
  await wait(20);
  ok('What-If slider updates live projection to early finish',
    doc.querySelector('#wi-res').textContent.includes('14 h/week') && doc.querySelector('#wi-res').textContent.includes('early'));
  doc.querySelector('[data-wi-wk]').click();
  await wait(60);
  ok('What-If Apply weekly target saves 14 h/wk', JSON.parse(store.goal_p1).measure.weekly === 14);

  // 2. Ctrl+K Quick Command Bar (add task + log time)
  const pAdd = w.__gcTest.parseCommandInput('add Mock exam 90m tomorrow #spanish');
  const pLog = w.__gcTest.parseCommandInput('log 30m spanish');
  ok('parseCommandInput parses natural-language add & log commands',
    pAdd && pAdd.kind === 'add' && pAdd.title === 'Mock exam' && pAdd.mins === 90 && pAdd.dueDay === day(1) && pAdd.pid === 'p1' &&
    pLog && pLog.kind === 'log' && pLog.mins === 30 && pLog.pid === 'p1',
    JSON.stringify({ pAdd, pLog }));
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
  await wait(40);
  const cmdIn = doc.querySelector('#cmd-in');
  ok('Ctrl+K opens Quick Command modal', !!cmdIn);
  cmdIn.value = 'add Listening test 45m tomorrow #spanish';
  cmdIn.dispatchEvent(new w.Event('input', { bubbles: true }));
  await wait(20);
  cmdIn.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await wait(120);
  ok('Pressing Enter in Ctrl+K creates parsed task in Spanish B2 for tomorrow',
    tasks.some(x => x.title === 'Listening test' && x.projectId === 'p1' && x.dueDay === day(1) && x.timeEstimate === 45 * 60000));

  // 3. Time-Blocked Week Hours view on Calendar
  doc.querySelector('.tab[data-tab="calendar"]').click();
  await wait(40);
  doc.querySelector('[data-act="mode"][data-mode="timeweek"]').click();
  await wait(40);
  const tw = doc.querySelector('.tw-grid');
  ok('Calendar Hours mode renders .tw-grid with timed task at 10:00',
    !!tw && !!tw.querySelector('.tw-cell[data-hour="10"] .chip[data-id="t1"]'));
  doc.querySelector('[data-act="next"]').click();
  await wait(40);
  const twNext = doc.querySelector('.tw-grid');
  ok('Calendar Hours mode shows future repeating study block ghosts',
    !!twNext && twNext.textContent.includes('Daily Anki'));

  // 4. Monthly Report Card
  const mr = w.__gcTest.monthlyReportData(day(0).slice(0, 7));
  ok('monthlyReportData aggregates hours, done tasks, and reached milestones',
    mr.totHours === 2 && mr.totDone === 1 && mr.msHit === 1 && !!mr.bestDay,
    JSON.stringify(mr));
  doc.querySelector('.tab[data-tab="review"]').click();
  await wait(40);
  doc.querySelector('[data-act="month-report"]').click();
  await wait(40);
  ok('Monthly report modal renders totals and Spanish B2 breakdown',
    doc.querySelector('#modal-root .modal').textContent.includes('2h') && doc.querySelector('#modal-root .modal').textContent.includes('Spanish B2'));
}

run().then(() => {
  if (fail) { console.error(fail + ' FAILED'); process.exit(1); }
  console.log('ALL PHASE 6 CHECKS PASSED');
}).catch(err => { console.error(err); process.exit(1); });
