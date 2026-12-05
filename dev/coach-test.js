// Checks 2.19.0: entries typed to the Telegram coach are taken in from localStorage 'gcCoachInbox'.
// usage: node coach-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [T('a', 'Refă exercițiile din seminar', { dueDay: day(0) }), T('c', 'Apply to 3 jobs', { projectId: 'p2' })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Admitere Matematică', theme: {} }, { id: 'p2', title: 'Second job', theme: {} }];
const store = { settings: JSON.stringify({}), goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [{ id: 'm1', title: 'Analiză' }], measure: { type: 'hours', total: 100, weekly: 6 } }), goal_p2: JSON.stringify({ deadline: day(30), milestones: [], measure: { type: 'tasks' } }) };
let seq = 0;
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); },
  addTask: async o => { const id = 'n' + (++seq); tasks.push(T(id, o.title, { projectId: o.projectId })); return id; },
  notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);
  w.localStorage.setItem('gcCoachInbox', JSON.stringify([
    { id: 1, kind: 'time', minutes: 10, target: 'matematica', day: day(0) },
    { id: 2, kind: 'time', minutes: 25, target: 'exercitiile din seminar', day: day(-1) },
    { id: 3, kind: 'comment', target: 'second job', body: 'sent two CVs', day: day(0) },
    { id: 4, kind: 'time', minutes: 30, target: 'nothing like this', day: day(0) },
    { id: 5, kind: 'time', minutes: 15, target: 'matematica', day: day(0) },
    { id: 6, kind: 'comment', target: 'analiza', body: 'greu', day: day(0) },
  ]));
  await wait(6500);
  const done = JSON.parse(w.localStorage.getItem('gcCoachDone') || '[]');
  ok('all six reported back', done.length === 6, JSON.stringify(done));
  ok('five applied, the unknown one refused', done.filter(x => x.ok).length === 5 && done.find(x => x.id === 4).ok === false, JSON.stringify(done));
  ok('inbox emptied', w.localStorage.getItem('gcCoachInbox') === null);
  const tg = tasks.filter(t => t.title === 'Time added from Telegram');
  ok('goal time goes on one reusable task (10 + 15 min)', tg.length === 1 && tg[0].projectId === 'p1' && tg[0].timeSpent === 25 * 60000 && tg[0].isDone === false, JSON.stringify(tg));
  ok('task matched by name without diacritics, on yesterday', (tasks.find(t => t.id === 'a').timeSpentOnDay || {})[day(-1)] === 25 * 60000);
  ok('comment on the goal', JSON.parse(store.goal_p2).comments.some(c => c.text === 'sent two CVs'));
  ok('comment on a sub-goal found by name', (JSON.parse(store.goal_p1).milestones[0].comments || []).some(c => c.text === 'greu'), store.goal_p1);
  const recs = Object.keys(store).filter(k => k.startsWith('focusLog_')).reduce((a, k) => a.concat(JSON.parse(store[k])), []);
  ok('three manual records with the Telegram note', recs.filter(r => r.mode === 'manual' && r.note === 'From Telegram').length === 3, String(recs.length));
  // the same items again must not be applied twice
  w.localStorage.setItem('gcCoachInbox', JSON.stringify([{ id: 1, kind: 'time', minutes: 10, target: 'matematica', day: day(0) }]));
  await wait(5000);
  ok('an entry already done is not added twice', tasks.find(t => t.title === 'Time added from Telegram').timeSpent === 25 * 60000);
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
