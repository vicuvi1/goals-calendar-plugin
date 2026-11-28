// Reminders when the app is closed (2.18.0). usage: node push-test.js <index.html>
// 1. The view publishes reminder times and counts-only summary to gcHostData (same rules as decide()).
// 2. plugin.js stays silent while PERSONAL_PUSH_ON is '1' (the server sends them then).
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const htmlPath = process.argv[2] || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 30 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

const tasks = [
  T('a', 'Due today', { dueDay: day(0) }),
  T('b', 'Also today', { dueDay: day(0) }),
  T('c', 'Overdue', { dueDay: day(-2) }),
  T('par', 'Parent', { dueDay: day(0), subTaskIds: ['s1'] }), // parent: not counted
  T('s1', 'Sub', { parentId: 'par' }),
  T('pk', 'Parked goal task', { projectId: 'p2', dueDay: day(0) }), // parked goal: not counted
  T('dn', 'Done today', { isDone: true, dueDay: day(0), doneOn: Date.now() }),
  T('fut', 'Later', { dueDay: day(3) }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Secret goal name', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Parked', theme: {} }];
const store = {
  settings: JSON.stringify({ reminders: { on: true, morning: '07:45', evening: '21:30' }, lastReviewDay: day(-9) }),
  goal_p1: JSON.stringify({ deadline: day(40), startDay: day(-2), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
  goal_p2: JSON.stringify({ deadline: day(40), startDay: day(-2), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2, paused: true }),
};
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })),
  getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async () => {}, addTask: async () => 'n', startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};

(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  await wait(400);
  const raw = w.localStorage.getItem('gcHostData');
  const data = JSON.parse(raw || '{}');
  ok('reminders published', JSON.stringify(data.reminders) === JSON.stringify({ on: true, morning: '07:45', evening: '21:30' }), JSON.stringify(data.reminders));
  const s = data.summary || {};
  ok('summary day is today', s.day === day(0), s.day);
  ok('dueToday counts open leaf tasks of visible goals', s.dueToday === 2, String(s.dueToday));
  ok('overdue counted', s.overdue === 1, String(s.overdue));
  ok('worked today (a task done today)', s.workedToday === true);
  ok('lastReviewDay passed through', s.lastReviewDay === day(-9), s.lastReviewDay);
  ok('summary carries counts only, no titles', !/Due today|Overdue|Sub|Parked goal task/.test(JSON.stringify(Object.values(s))));

  // same rules as decide(): compare against plugin.js
  const src = fs.readFileSync(path.join(__dirname, '..', 'plugin.js'), 'utf8');
  const notified = []; let lsVal = null;
  const ls = { getItem: k => (k === 'PERSONAL_PUSH_ON' ? lsVal : null), setItem() {} };
  const pApi = { registerHeaderButton() {}, notify: o => notified.push(o), showSnack() {}, getTasks: async () => tasks.map(t => ({ ...t })), loadSyncedData: async k => store[k] || null };
  const mod = { exports: {} };
  new Function('PluginAPI', 'module', 'localStorage', src)(pApi, mod, ls);
  const set = JSON.parse(store.settings);
  const [mh, mm] = set.reminders.morning.split(':').map(Number);
  const morning = mod.exports.decide(new Date(d.getFullYear(), d.getMonth(), d.getDate(), mh, mm + 5), set, tasks, { p2: 1 });
  ok('decide() morning matches the published counts', morning.length === 1 && morning[0].title.indexOf(s.dueToday + ' tasks planned') >= 0 && morning[0].body.indexOf(s.overdue + ' task overdue') === 0, JSON.stringify(morning));

  // settings: worked false when nothing was done or tracked today
  tasks.splice(tasks.findIndex(t => t.id === 'dn'), 1);
  tasks.find(t => t.id === 'a').timeSpentOnDay = { [day(-1)]: 600000 };
  await w.__gcTest.reload(); await wait(200);
  ok('workedToday false without time or done today', JSON.parse(w.localStorage.getItem('gcHostData')).summary.workedToday === false);
  tasks.find(t => t.id === 'a').timeSpentOnDay = { [day(0)]: 600000 };
  await w.__gcTest.reload(); await wait(200);
  ok('workedToday true with time today', JSON.parse(w.localStorage.getItem('gcHostData')).summary.workedToday === true);

  // saving the reminder settings republishes
  w.location.hash = ''; const setTab = doc.querySelector('[data-tab=settings], [data-act=tab][data-tab=settings]');
  if (setTab) { setTab.click(); await wait(80); }
  const remM = doc.getElementById('set-rem-m');
  ok('settings tab open', !!remM);
  if (remM) {
    ok('closed-app note shown on the web', /Reminders when the app is closed/.test(doc.body.textContent));
    remM.value = '06:30'; doc.getElementById('set-rem').value = '0';
    doc.querySelector('[data-act=save-settings]').click(); await wait(80);
    const r2 = JSON.parse(w.localStorage.getItem('gcHostData')).reminders;
    ok('saved times republished', r2.morning === '06:30' && r2.on === false, JSON.stringify(r2));
  }

  // plugin.js: no local reminder while push is on (reminders back on, as at the start)
  store.settings = JSON.stringify(set);
  ok('pushOn false without the flag', mod.exports.pushOn() === false);
  lsVal = '1';
  ok('pushOn true with PERSONAL_PUSH_ON=1', mod.exports.pushOn() === true);
  const RealDate = Date;
  global.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(d.getFullYear(), d.getMonth(), d.getDate(), mh, mm + 5); } static now() { return new RealDate(d.getFullYear(), d.getMonth(), d.getDate(), mh, mm + 5).getTime(); } };
  await mod.exports.tick();
  ok('tick() silent while push is on', notified.length === 0, JSON.stringify(notified));
  lsVal = null;
  await mod.exports.tick();
  ok('tick() notifies again once push is off', notified.length === 1, JSON.stringify(notified));
  global.Date = RealDate;

  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
