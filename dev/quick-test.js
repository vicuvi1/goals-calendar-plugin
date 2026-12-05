// Checks the 2.14.0 additions: one-line add, Inbox line, "Plan today", steps. usage: node quick-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [T('a', 'Unit 1', {}), T('b', 'Unit 2', { created: 2 }), T('c', 'Apply to 3 jobs', { projectId: 'p2' }), T('i', 'Buy notebook', { projectId: 'INBOX_PROJECT' })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Reach B2 level in Spanish', theme: {} }, { id: 'p2', title: 'Second job', theme: {} }];
const store = {
  goal_p1: JSON.stringify({ deadline: day(40), startDay: day(-2), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2 }),
  goal_p2: JSON.stringify({ deadline: day(10), startDay: day(-2), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
};
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.push(['update', id, JSON.stringify(u)]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { const id = 'n' + tasks.length; const t = T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay, timeEstimate: o.timeEstimate || 0 }); if (o.parentId) { t.parentId = o.parentId; tasks.find(x => x.id === o.parentId).subTaskIds.push(id); } tasks.push(t); calls.push(['add', o.title, o.projectId, o.dueDay, o.timeEstimate || 0, o.parentId || '']); return id; },
  startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s);
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
  await wait(300);
  const P = (t, dd) => w.__gcTest.parseQuick(t, dd);
  let r = P('Grammar unit 4 #spanish tomorrow 45m');
  ok('goal, day and minutes are read', r.title === 'Grammar unit 4' && r.pid === 'p1' && r.day === day(1) && r.min === 45, JSON.stringify(r));
  r = P('Send CV #second 1h 30m');
  ok('hours and minutes, default day is today', r.title === 'Send CV' && r.pid === 'p2' && r.day === day(0) && r.min === 90, JSON.stringify(r));
  r = P('Read chapter 5 mock exam someday 2h');
  ok('a number inside the title is left alone, someday means no day', r.title === 'Read chapter 5 mock exam' && r.day === null && r.min === 120 && r.pid === null, JSON.stringify(r));
  r = P('Essay #nothinglikethis');
  ok('unknown goal is reported, not guessed', r.pid === null && r.unknown === 'nothinglikethis', JSON.stringify(r));
  r = P('Dentist ' + day(9));
  ok('a full date is read', r.day === day(9) && r.title === 'Dentist', JSON.stringify(r));
  ok('tabs stay visible outside the host app', doc.documentElement.dataset.host !== '1' && q('#host-foot').hidden);
  ok('Inbox line shows one waiting task', /1 task is waiting in your Inbox/.test(q('#view').textContent));
  ok('empty Today offers to plan from goals', !!q('[data-act=plan-today]'));
  q('#ql-text').value = 'Listening practice #spanish 30m';
  q('#ql').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(250);
  ok('one-line add creates the task in the goal, today', calls.some(c => c[0] === 'add' && c[1] === 'Listening practice' && c[2] === 'p1' && c[3] === day(0) && c[4] === 30 * 60000), JSON.stringify(calls));
  calls.length = 0;
  q('[data-act=inbox-today]').click(); await wait(250);
  ok('Inbox task moved to today', calls.some(c => c[0] === 'update' && c[1] === 'i' && c[2].includes(day(0))), JSON.stringify(calls));
  // plan today: undo the two tasks of today first so the empty state is back
  tasks.forEach(t => { if (t.dueDay) t.dueDay = null; }); tasks.find(t => t.id === 'i').isDone = true;
  await w.__gcTest.reload(); await wait(100); calls.length = 0;
  q('[data-act=plan-today]').click(); await wait(300);
  const planned = calls.filter(c => c[0] === 'update' && c[2].includes(day(0))).map(c => c[1]);
  ok('Plan today takes the next task of each goal, within the limit', planned.includes('c') && planned.includes('a') && planned.length <= 3, planned.join(','));
  // steps
  q('[data-act=move][data-id=a]').click(); await wait(50);
  ok('task dialog has a steps box', !!q('#st-add'));
  q('#st-title').value = 'Read the examples'; q('#st-add').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(300);
  ok('a step is added under the task', calls.some(c => c[0] === 'add' && c[1] === 'Read the examples' && c[5] === 'a'), JSON.stringify(calls.filter(c => c[0] === 'add')));
  ok('dialog reopens with the step listed', !!q('#modal-root [data-st]') && /Read the examples/.test(q('#modal-root').textContent));
  const cb = q('#modal-root [data-st]'); cb.checked = true; cb.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(300);
  ok('ticking a step marks it done', tasks.some(t => t.title === 'Read the examples' && t.isDone) && /1 of 1 done/.test(q('#modal-root').textContent));
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
