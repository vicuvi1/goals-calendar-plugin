// Phase 2 tests: non-goal projects, native host integrations (shortcut, project button,
// context menus, TaskDetailBlock embed), Light day override, quick-log rough-day minimum,
// Compact Goals toggle, Calendar lock icons, sidebar milestone chips, and milestone-date warning.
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
const wait = ms => new Promise(r => setTimeout(r, ms));

let fail = 0;
const ok = (name, cond, extra) => {
  if (!cond) fail++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
};

async function runHostPluginTests() {
  const reg = { header: [], menu: [], shortcut: [], wcHeader: [], taskMenu: [], detailBlock: [] };
  const ls = {};
  const synced = {};
  let opened = 0, snacks = [];
  const fakeLS = {
    getItem: k => (k in ls ? ls[k] : null),
    setItem: (k, v) => { ls[k] = String(v); },
    removeItem: k => { delete ls[k]; },
  };
  const fakeApi = {
    registerHeaderButton: o => reg.header.push(o),
    registerMenuEntry: o => reg.menu.push(o),
    registerShortcut: o => reg.shortcut.push(o),
    registerWorkContextHeaderButton: o => reg.wcHeader.push(o),
    registerTaskContextMenuEntry: o => reg.taskMenu.push(o),
    registerTaskDetailBlock: o => reg.detailBlock.push(o),
    showIndexHtmlAsView: () => { opened++; },
    showSnack: o => snacks.push(o),
    getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    getTasks: async () => [{ id: 't1', title: 'Read', projectId: 'p1' }],
    loadSyncedData: async k => synced[k] || null,
    persistDataSynced: async (v, k) => { synced[k] = v; },
  };
  const mod = { exports: {} };
  new Function('PluginAPI', 'module', 'localStorage', pluginSrc)(fakeApi, mod, fakeLS);

  ok('plugin.js registers shortcut, project header button, detail block, and 2 task menu actions',
    reg.shortcut.length === 1 && reg.wcHeader.length === 1 && reg.detailBlock.length === 1 && reg.taskMenu.length === 2,
    JSON.stringify({ s: reg.shortcut.length, wc: reg.wcHeader.length, db: reg.detailBlock.length, tm: reg.taskMenu.length }));

  reg.wcHeader[0].onClick({ activeId: 'p1' });
  const nav1 = JSON.parse(ls.gc_nav_intent || '{}');
  ok('Project header button writes gc_nav_intent and opens view', nav1.goalId === 'p1' && opened === 1, JSON.stringify(nav1));

  const startHere = reg.taskMenu.find(x => x.id === 'gc-start-here');
  await startHere.onClick({ taskId: 't1' });
  const savedSet = JSON.parse(synced.settings || '{}');
  ok('Task context menu "Start here" saves firstTask for logical today',
    savedSet.firstTask && savedSet.firstTask.id === 't1' && savedSet.firstTask.day === day(0),
    JSON.stringify(savedSet.firstTask));
}

async function runUiTests() {
  const projects = [
    { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} },
    { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } },
    { id: 'chores', title: 'House Chores', theme: { primary: '#607d8b' } },
  ];
  const tasks = [
    { id: 't1', title: 'Listening drill', projectId: 'p1', isDone: false, dueDay: day(0), timeEstimate: 45 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    { id: 't2', title: 'Essay draft', projectId: 'p1', isDone: false, dueDay: null, timeEstimate: 60 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    { id: 't3', title: 'Live tutor call', projectId: 'p1', isDone: false, dueDay: day(1), dueWithTime: Date.now() + 86400000, timeEstimate: 30 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    { id: 'c1', title: 'Buy groceries', projectId: 'chores', isDone: false, dueDay: day(0), timeEstimate: 30 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    { id: 'c2', title: 'Clean desk', projectId: 'chores', isDone: false, dueDay: null, timeEstimate: 20 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
  ];
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1, nonGoalIds: { chores: true } }),
    goal_p1: JSON.stringify({
      deadline: day(40), startDay: day(-10), minDay: 20,
      why: 'Speak comfortably at work',
      measure: { type: 'hours', total: 50, unit: '', weekly: 5 },
      milestones: [{ id: 'm1', title: 'First mock exam', date: day(10) }],
      taskMs: { t1: 'm1', t2: 'm1' },
      log: {},
    }),
  };
  let openedProj = null;
  const api = {
    getTasks: async () => tasks.map(t => ({ ...t, timeSpentOnDay: { ...(t.timeSpentOnDay || {}) } })),
    getArchivedTasks: async () => [],
    getAllProjects: async () => projects.map(p => ({ ...p })),
    getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null,
    persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, patch) => {
      const t = tasks.find(x => x.id === id);
      if (t) Object.assign(t, patch);
    },
    addTask: async () => 'x',
    openProject: async id => { openedProj = id; },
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

  // 1. Guide tab demoted to compact icon button
  const guideTab = doc.querySelector('.tab[data-tab="guide"]');
  ok('Guide tab is compact icon button (.tab-ic)', !!guideTab && guideTab.classList.contains('tab-ic'));

  // 2. Non-goal project hidden from Goals/Today cards, but tasks still count in dayLoad(today)
  const todayText = doc.querySelector('#view').textContent;
  ok('Non-goal project excluded from Today goal cards',
    doc.querySelectorAll('.gd').length === 1 && !doc.querySelector('.gd[data-id="chores"]'));
  ok('Non-goal tasks still count toward Today load (45m + 30m = 75m)',
    todayText.includes('1h 15m') && todayText.includes('Buy groceries'));

  // 3. Light day override changes today only, leaves tomorrow & base limit intact
  doc.querySelector('[data-act="day-limit"]').click();
  await wait(40);
  const btn60 = doc.querySelector('[data-dl-m="60"]');
  ok('Light day modal opens with 1h preset', !!btn60);
  btn60.click();
  await wait(60);
  const setAfterOv = JSON.parse(store.settings);
  ok('Light day sets today override to 60m without changing dailyLimitMin',
    setAfterOv.dayLimitOverride && setAfterOv.dayLimitOverride.day === day(0) && setAfterOv.dayLimitOverride.min === 60 && setAfterOv.dailyLimitMin === 180,
    JSON.stringify(setAfterOv.dayLimitOverride));
  ok('Today hero displays 1h limit and Adjusted button',
    doc.querySelector('.hero-load').textContent.includes('of 1h limit') && doc.querySelector('[data-act="day-limit"]').textContent.trim() === 'Adjusted');
  // Reset back to normal
  doc.querySelector('[data-act="day-limit"]').click();
  await wait(40);
  doc.querySelector('[data-dl-reset]').click();
  await wait(60);
  ok('Light day reset restores normal limit', !JSON.parse(store.settings).dayLimitOverride);

  // 4. Quick-log rough-day minimum (+20m)
  const qlBtn = doc.querySelector('[data-act="quick-log"][data-id="p1"]');
  ok('Today card renders +20m quick-log button from goal minDay', !!qlBtn && qlBtn.textContent.trim() === '+20m');
  qlBtn.click();
  await wait(120);
  ok('Quick-log adds 20m to active task t1',
    Math.round(tasks[0].timeSpent / 60000) === 20 && Math.round((tasks[0].timeSpentOnDay[day(0)] || 0) / 60000) === 20,
    String(tasks[0].timeSpent));

  // 5. Compact Goals view toggle + Open project in app
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  ok('Goals list hides non-goal project', doc.querySelectorAll('.goal-card').length === 1);
  doc.querySelector('[data-act="goals-compact"]').click();
  await wait(60);
  ok('Goals Compact toggle adds .compact and persists',
    !!doc.querySelector('.goals-grid.compact') && JSON.parse(store.settings).goalsCompact === true);

  // Open goal detail -> test Open project in app + minDay input
  doc.querySelector('.goal-card[data-id="p1"]').click();
  await wait(40);
  const openProjBtn = doc.querySelector('[data-act="open-project"][data-id="p1"]');
  ok('Goal detail shows Open project in app when API.openProject exists', !!openProjBtn);
  openProjBtn.click();
  await wait(40);
  ok('Open project in app invokes API.openProject(pid)', openedProj === 'p1');
  ok('Goal settings shows Rough-day minimum input', !!doc.querySelector('#g-minday') && doc.querySelector('#g-minday').value === '20');

  // 6. Calendar: lock icon on dueWithTime chip, milestone label on sidebar chip, non-goal excluded from sidebar, milestone date warning
  doc.querySelector('.tab[data-tab="calendar"]').click();
  await wait(40);
  const timedChip = doc.querySelector('.chip[data-id="t3"]');
  ok('Fixed-time Calendar chip shows lock icon and is non-draggable',
    !!timedChip && timedChip.getAttribute('draggable') === 'false' && !!timedChip.querySelector('.ic'));
  const sideChip = doc.querySelector('.sidebar .chip[data-id="t2"]');
  ok('Unscheduled sidebar chip shows milestone badge',
    !!sideChip && !!sideChip.querySelector('.chip-ms') && sideChip.querySelector('.chip-ms').textContent.includes('First mock exam'));
  ok('Non-goal unscheduled task excluded from Calendar sidebar',
    !doc.querySelector('.sidebar .chip[data-id="c2"]'));

  // Scheduling t2 past milestone date (day(10)) -> triggers confirmBox
  sideChip.click();
  await wait(40);
  doc.querySelector('#mv-date').value = day(15);
  doc.querySelector('[data-go]').click();
  await wait(40);
  const warnModal = doc.querySelector('#modal-root .modal');
  ok('Scheduling past milestone date opens confirmation warning',
    !!warnModal && warnModal.textContent.includes('After milestone date') && warnModal.textContent.includes('First mock exam'));
  // Cancel -> task stays unscheduled
  warnModal.querySelector('[data-n]').click();
  await wait(60);
  ok('Canceling milestone warning keeps task unscheduled', tasks.find(x => x.id === 't2').dueDay === null);

  // 7. Settings: Projects tracked as goals + Default calendar view
  doc.querySelector('.tab[data-tab="settings"]').click();
  await wait(40);
  const choresCb = doc.querySelector('[data-goal-proj="chores"]');
  const calSel = doc.querySelector('#set-calmode');
  ok('Settings renders goal-project checkboxes and calendar mode select', !!choresCb && !choresCb.checked && !!calSel);
  choresCb.checked = true;
  choresCb.dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(60);
  ok('Ticking project in Settings brings it back as a goal', !JSON.parse(store.settings).nonGoalIds.chores);
  calSel.value = 'week';
  doc.querySelector('[data-act="save-settings"]').click();
  await wait(60);
  doc.querySelector('.tab[data-tab="calendar"]').click();
  await wait(40);
  ok('Saving Default calendar view = week opens Calendar in week mode', !!doc.querySelector('.grid.week'));

  // 8. Boot with gc_nav_intent opens specific goal directly
  const domNav = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'http://localhost/',
    beforeParse(w2) {
      w2.PluginAPI = api;
      w2.scrollTo = () => {};
      w2.localStorage.setItem('gc_nav_intent', JSON.stringify({ tab: 'goals', goalId: 'p1', at: Date.now() }));
    },
  });
  await wait(250);
  ok('gc_nav_intent navigates straight to target goal detail on boot',
    !!domNav.window.document.querySelector('#qa-title') && domNav.window.document.querySelector('#view').textContent.includes('Spanish B2'));

  // 9. Boot in TaskDetailBlock embed mode renders compact goal/milestone strip
  const domTd = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'http://localhost/',
    beforeParse(w3) {
      w3.PluginAPI = Object.assign({}, api, { cfg: { taskDetail: { blockId: 'goal-context', taskId: 't1' } } });
      w3.scrollTo = () => {};
    },
  });
  await wait(250);
  const tdText = domTd.window.document.querySelector('#view').textContent;
  ok('TaskDetailBlock embed mode renders goal, milestone, and why strip',
    domTd.window.document.body.classList.contains('td-embed') && tdText.includes('Spanish B2') && tdText.includes('First mock exam') && tdText.includes('Speak comfortably at work'),
    tdText);
}

(async () => {
  await runHostPluginTests();
  await runUiTests();
  if (fail) { console.error(fail + ' FAILED'); process.exit(1); }
  console.log('ALL PHASE 2 CHECKS PASSED');
})().catch(err => { console.error(err); process.exit(1); });
