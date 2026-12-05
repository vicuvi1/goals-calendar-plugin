// A goal measured in tasks: sub-goals marked done move its % even when they have no tasks. usage: node subgoal-progress-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
// 16 open tasks on 4 sub-goals (4 each), 8 more sub-goals with no tasks, 3 of them marked done
const tasks = [], taskMs = {}, ms = [];
for (let i = 0; i < 12; i++) ms.push({ id: 'm' + i, title: 'Exam ' + i, date: day(10 + i), done: i >= 9 ? day(-1) : '' });
for (let i = 0; i < 16; i++) { tasks.push(T('t' + i, 'Study ' + i)); taskMs['t' + i] = 'm' + (i % 4); }
tasks.push(T('q1', 'Other goal task', { projectId: 'p2', isDone: true, doneOn: Date.now() }));
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Exams', theme: {} }, { id: 'p2', title: 'Plain', theme: {} }];
const store = {
  settings: JSON.stringify({ weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: ms, taskMs, measure: { type: 'tasks', total: 0, weekly: 0 } }),
  goal_p2: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 } }),
};
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async () => 'x', addProject: async () => 'np', updateProject: async () => {},
  startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), txt = s => { const e = typeof s === 'string' ? q(s) : s; return e ? e.textContent.replace(/\s+/g, ' ') : ''; };
  let fail = 0; const ok = (name, cond, got) => { if (!cond) fail++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  got: ' + JSON.stringify(got))); };
  await wait(400); q('[data-tab=goals]').click(); await wait(80);
  ok('the goal card shows 13%, not 0%', /13\s*%/.test(txt('.goal-card[data-id=p1]')), txt('.goal-card[data-id=p1]'));
  ok('the card says steps too', /3 \/ 24 steps/.test(txt('.goal-card[data-id=p1]')), txt('.goal-card[data-id=p1]'));
  q('.goal-card[data-id=p1]').click(); await wait(150);
  const page = txt('#main') || txt(doc.body);
  ok('header counts steps: 3 / 24', /3 \/ 24 steps/.test(page), page.match(/Done so far.{0,80}/));
  ok('and says what they are', /16 tasks \+ 8 sub-goals without tasks/.test(page), page.match(/Done so far.{0,120}/));
  // finishing a sub-goal that has open tasks counts its tasks as done
  const g = JSON.parse(store.goal_p1); g.milestones[0].done = day(0); store.goal_p1 = JSON.stringify(g);
  const dom2 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w2) { w2.PluginAPI = api; w2.scrollTo = () => {}; } });
  await wait(400); const d2 = dom2.window.document; d2.querySelector('[data-tab=goals]').click(); await wait(80);
  const c2 = d2.querySelector('.goal-card[data-id=p1]').textContent.replace(/\s+/g, ' ');
  ok('a done sub-goal with 4 open tasks adds 4: 7 of 24 = 29%', /29\s*%/.test(c2), c2);
  const c3 = txt('.goal-card[data-id=p2]');
  ok('a goal without sub-goals is unchanged', /100\s*%/.test(c3) || !/steps/.test(c3), c3);
  ok('no errors', !errs.length, errs);
  console.log(fail ? fail + ' FAILED' : 'all ok'); process.exit(fail ? 1 : 0);
})();
