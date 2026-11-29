// Round 7: a finished task's planned time counts for its goal. usage: node r7-donetime-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const M = 60000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 30 * M, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1, dueDay: day(0) }, o);
const tasks = [
  T('e1', 'Read chapter 3'),                                                              // estimate, no time: counts
  T('e2', 'Listening', { timeSpent: 10 * M, timeSpentOnDay: { [day(0)]: 10 * M } }),      // tracked already: left alone
  T('e3', 'Buy milk', { projectId: 'INBOX_PROJECT' }),                                     // not a goal
  T('par', 'Essay', { timeEstimate: 0, subTaskIds: ['e4'] }),
  T('e4', 'Outline', { projectId: null, parentId: 'par', timeEstimate: 20 * M, dueDay: null }), // sub-task of a goal task
  T('e5', 'Vocabulary', { timeEstimate: 45 * M }),                                         // finished while the view was closed
  T('e6', 'No estimate', { timeEstimate: 0 }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [], measure: { type: 'hours', total: 50, weekly: 5 } }),
};
const calls = [], hooks = {};
const api = {
  getTasks: async () => tasks.map(t => ({ ...t, timeSpentOnDay: t.timeSpentOnDay ? { ...t.timeSpentOnDay } : undefined })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.push([id, JSON.parse(JSON.stringify(u))]); Object.assign(tasks.find(t => t.id === id), JSON.parse(JSON.stringify(u))); },
  addTask: async () => 'x', startTracking: async () => {}, registerHook: (n, fn) => { hooks[n] = fn; return Promise.resolve(); }, Hooks: {},
};
const timeCalls = id => calls.filter(c => c[0] === id && 'timeSpent' in c[1]);
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), txt = s => (q(s) ? q(s).textContent.replace(/\s+/g, ' ') : '');
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  const task = id => tasks.find(t => t.id === id);
  await wait(400);
  ok('the view listens to the app\'s taskComplete hook', typeof hooks.taskComplete === 'function');
  const snap = JSON.parse(w.localStorage.getItem('gc_r7_open') || '{}');
  ok('it remembers which goal tasks were open with planned time and no time (per device)', snap.e1 && snap.e5 && snap.e4 && !snap.e2 && !snap.e3 && !snap.e6 && !snap.par, JSON.stringify(snap));

  // 1. our own checkbox on Today
  q('[data-tab=today]').click(); await wait(60);
  let cb = q('input[data-done=e1]');
  ok('Today shows the task with a checkbox', !!cb && !cb.disabled);
  cb.checked = true; ev(cb, 'change'); await wait(120);
  ok('ticking it marks it done', task('e1').isDone === true);
  ok('and records its 30 min as time spent today', task('e1').timeSpent === 30 * M && (task('e1').timeSpentOnDay || {})[day(0)] === 30 * M, JSON.stringify(task('e1')));
  ok('one calm toast says so, with Undo', /Done: "Read chapter 3"\. 30 min added to "Spanish B2"\./.test(txt('.toast')) && /Undo/.test(txt('.toast')), txt('.toast'));
  // the app fires taskComplete for that same change (sometimes twice)
  hooks.taskComplete({ taskId: 'e1', task: { ...task('e1'), timeSpent: 0, timeSpentOnDay: {} } });
  hooks.taskComplete({ taskId: 'e1', task: { ...task('e1') } }); await wait(400);
  ok('the hook firing (twice) does not count it again', timeCalls('e1').length === 1, JSON.stringify(timeCalls('e1')));
  const st = w.__gcTest.status('p1');
  ok('the goal (hours) now counts the 30 min', Math.abs(st.value - 0.5 - 10 / 60) < 1e-9, st.value);
  q('.toast button').click(); await wait(150);
  ok('Undo takes the time away and opens the task again', task('e1').isDone === false && task('e1').timeSpent === 0 && !(task('e1').timeSpentOnDay || {})[day(0)], JSON.stringify(task('e1')));
  cb = q('input[data-done=e1]'); cb.checked = true; ev(cb, 'change'); await wait(120);
  ok('after Undo, finishing it again counts again (the time was undone)', task('e1').timeSpent === 30 * M && timeCalls('e1').length === 3);
  // re-open and re-do without undoing the time: no second count
  cb = q('input[data-done=e1]'); cb.checked = false; ev(cb, 'change'); await wait(120);
  ok('re-opening keeps the counted time', task('e1').isDone === false && task('e1').timeSpent === 30 * M);
  cb = q('input[data-done=e1]'); cb.checked = true; ev(cb, 'change'); await wait(120);
  ok('re-doing it does not add it a second time', task('e1').timeSpent === 30 * M && timeCalls('e1').length === 3 && !/added/.test(txt('.toast')), txt('.toast'));

  // 2. tracked time is the truth
  cb = q('input[data-done=e2]'); cb.checked = true; ev(cb, 'change'); await wait(120);
  ok('a task with tracked time keeps its tracked time', task('e2').isDone && task('e2').timeSpent === 10 * M && !timeCalls('e2').length && !/added/.test(txt('.toast')));

  // 3. finished in the app (hook), a sub-task of a goal task
  task('e4').isDone = true; task('e4').doneOn = Date.now();
  hooks.taskComplete({ taskId: 'e4', task: { ...task('e4') } }); await wait(400);
  ok('a sub-task finished in the app counts for the parent\'s goal', task('e4').timeSpent === 20 * M && (task('e4').timeSpentOnDay || {})[day(0)] === 20 * M);
  ok('toast "20 min added to Spanish B2 · Undo"', /20 min added to "Spanish B2"/.test(txt('.toast')) && /Undo/.test(txt('.toast')), txt('.toast'));
  hooks.taskComplete({ taskId: 'e4', task: { ...task('e4'), timeSpent: 0, timeSpentOnDay: {} } }); await wait(300);
  ok('a late second hook (stale task in it) does not count it twice', timeCalls('e4').length === 1);
  q('.toast button').click(); await wait(150);
  ok('Undo from the hook toast removes only the time', task('e4').timeSpent === 0 && task('e4').isDone === true);

  // 4. not a goal, no estimate, parent tasks
  task('e3').isDone = true; hooks.taskComplete({ taskId: 'e3', task: { ...task('e3') } });
  task('e6').isDone = true; hooks.taskComplete({ taskId: 'e6', task: { ...task('e6') } }); await wait(300);
  ok('Inbox tasks and tasks without planned time are left alone', !timeCalls('e3').length && !timeCalls('e6').length);

  // 5. finished while the view was closed: the next look counts it, on the day it was finished
  task('e5').isDone = true; task('e5').doneOn = Date.now() - 86400000;
  await w.__gcTest.reload(); const n = await w.__gcTest.r7.sweep(); await wait(300);
  ok('a task finished while the view was closed counts on the day it was finished', n === true && (task('e5').timeSpentOnDay || {})[day(-1)] === 45 * M && task('e5').timeSpent === 45 * M, JSON.stringify(task('e5')));
  await w.__gcTest.r7.sweep(); await wait(100);
  ok('the next look does not count it again', timeCalls('e5').length === 1);

  // 6. the setting
  q('[data-tab=settings]').click(); await wait(60);
  const de = q('#set-de');
  ok('setting is there and on by default', !!de && de.checked && /count the planned time/.test(de.parentNode.textContent));
  de.checked = false; q('[data-act=save-settings]').click(); await wait(100);
  ok('turning it off is saved', JSON.parse(store.settings).doneEst === false);
  tasks.push(T('e7', 'Flashcards'));
  await w.__gcTest.reload(); await w.__gcTest.r7.sweep();
  task('e7').isDone = true; hooks.taskComplete({ taskId: 'e7', task: { ...task('e7') } }); await wait(300);
  ok('with it off nothing is counted', !timeCalls('e7').length);
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
