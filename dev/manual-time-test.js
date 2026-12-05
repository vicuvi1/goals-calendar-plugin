// Checks 2.19.0: time added by hand to a goal (typed entry or existing task, any past day, edit, delete, undo).
// usage: node manual-time-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [T('a', 'Unit 1', { dueDay: day(0) }), T('b', 'Old unit', { isDone: true, doneOn: Date.now() - 86400000 }), T('c', 'Apply to 3 jobs', { projectId: 'p2', dueDay: day(0) })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Second job', theme: {} }];
const mk = dd => 'focusLog_' + dd.slice(0, 7);
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1, cards: { size: 'detailed' } }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [{ id: 'm1', title: 'Grammar' }], measure: { type: 'hours', total: 100, weekly: 6 }, priority: 2 }),
  goal_p2: JSON.stringify({ deadline: day(30), startDay: day(-2), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
};
// one real focus session today, which must stay untouched
const real = { id: 'r1', start: Date.now() - 3600000, end: Date.now() - 1800000, durationMs: 1800000, taskId: 'a', projectId: 'p1', mode: 'Countdown', completed: true };
store[mk(day(0))] = JSON.stringify([real]);
let seq = 0;
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); },
  addTask: async o => { const id = 'n' + (++seq); tasks.push(T(id, o.title, { projectId: o.projectId, timeEstimate: o.timeEstimate || 0, dueDay: o.dueDay })); return id; },
  notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  const recs = dd => JSON.parse(store[mk(dd)] || '[]'), manual = dd => recs(dd).filter(r => r.mode === 'manual');
  const task = id => tasks.find(t => t.id === id);
  const toastTxt = () => qa('.toast').map(x => x.textContent).join(' | ');
  await wait(300);
  // round 9 T1: goal cards left Today; the Goals page (Detailed cards) has the Add time button
  q('[data-tab=goals]').click(); await wait(80);

  ok('both goals offer Add time (also the tasks goal)', qa('.goal-card [data-act=goal-log]').length === 2);
  const open = async pid => { q('.goal-card[data-id=' + pid + '] [data-act=goal-log]').click(); await wait(60); };

  // (a) typed entry for yesterday, 1h 30m, with sub-goal, note and start time
  await open('p1');
  ok('dialog has the entry field, day, hours, minutes', !!q('#mt-title') && !!q('#mt-day') && !!q('#mt-h') && !!q('#mt-m'));
  ok('day defaults to today and cannot be in the future', q('#mt-day').value === day(0) && q('#mt-day').max === day(0));
  q('#mt-title').value = 'Read chapter 3 on the phone';
  q('[data-d="' + day(-1) + '"]').click();
  q('[data-m="90"]').click();
  ok('preset fills hours and minutes', q('#mt-h').value === '1' && q('#mt-m').value === '30');
  q('#mt-ms').value = 'm1'; q('#mt-start').value = '18:15'; q('#mt-note').value = 'on the bus';
  ev(q('#mt-form'), 'submit'); await wait(250);
  const n1 = tasks.find(t => t.title === 'Read chapter 3 on the phone');
  ok('a task was created under the goal', !!n1 && n1.projectId === 'p1');
  ok('time is on yesterday', !!n1 && (n1.timeSpentOnDay || {})[day(-1)] === 90 * 60000 && n1.timeSpent === 90 * 60000, JSON.stringify(n1 && n1.timeSpentOnDay));
  ok('entry marked done', !!n1 && n1.isDone === true);
  ok('entry linked to the sub-goal', !!n1 && JSON.parse(store.goal_p1).taskMs[n1.id] === 'm1', store.goal_p1);
  const m1 = manual(day(-1))[0];
  ok('a manual record is saved in that month', !!m1 && m1.durationMs === 90 * 60000 && m1.projectId === 'p1' && m1.taskId === n1.id && m1.note === 'on the bus' && m1.completed === true, JSON.stringify(m1));
  ok('record starts at the typed time', !!m1 && new Date(m1.start).getHours() === 18 && new Date(m1.start).getMinutes() === 15 && m1.end - m1.start === 90 * 60000);
  ok('the real focus session is untouched', recs(day(0)).some(r => r.id === 'r1' && r.mode === 'Countdown'));
  ok('goal hours moved', /1\.5 \/ 100 h/.test(q('.goal-card[data-id=p1]').textContent), q('.goal-card[data-id=p1]').textContent.replace(/\s+/g, ' ').slice(0, 160));
  ok('toast offers Undo', /added to "Spanish B2"/.test(toastTxt()), toastTxt());

  // (b) existing task, today, typed 0h 20m
  await open('p1');
  q('#mt-task').value = 'a'; ev(q('#mt-task'), 'change');
  ok('picking a task turns the typed entry off', q('#mt-title').disabled === true && q('#mt-new').style.display === 'none');
  q('#mt-m').value = '20'; ev(q('#mt-form'), 'submit'); await wait(200);
  ok('20 min on the existing task today', (task('a').timeSpentOnDay || {})[day(0)] === 20 * 60000 && task('a').isDone === false);
  ok('existing task not duplicated', tasks.filter(t => t.projectId === 'p1').length === 3);
  const m2 = manual(day(0)).find(r => r.taskId === 'a');
  ok('today without a start time ends about now', !!m2 && Math.abs(m2.end - Date.now()) < 5000 + (m2.end - m2.start) && m2.start <= Date.now() && !m2.hasStart);

  // (c) undo removes time and record
  const undo = qa('.toast button').find(b => /Undo/.test(b.textContent));
  ok('undo button present', !!undo);
  if (undo) { undo.click(); await wait(200); }
  ok('undo took the time off the task', !((task('a').timeSpentOnDay || {})[day(0)]) && task('a').timeSpent === 0, JSON.stringify(task('a').timeSpentOnDay));
  ok('undo removed the record', !manual(day(0)).some(r => r.taskId === 'a'));

  // (d) guards
  await open('p1');
  q('#mt-title').value = 'Nothing'; ev(q('#mt-form'), 'submit'); await wait(80);
  ok('zero minutes refused, dialog stays', !!q('#mt-form') && !tasks.some(t => t.title === 'Nothing'));
  q('#mt-m').value = '30'; q('#mt-day').value = day(2); ev(q('#mt-form'), 'submit'); await wait(80);
  ok('future day refused', !!q('#mt-form') && !tasks.some(t => t.title === 'Nothing'));
  q('#mt-day').value = day(0); q('#mt-title').value = '   '; ev(q('#mt-form'), 'submit'); await wait(80);
  ok('empty entry refused', !!q('#mt-form') && tasks.filter(t => t.projectId === 'p1').length === 3);
  q('[data-x]').click(); await wait(40);

  // (e) goal page list: edit and delete
  q('.goal-card[data-id=p1] h3').click(); await wait(150);
  if (!q('.mt-card')) { const b = q('[data-act=open-goal][data-id=p1]'); if (b) { b.click(); await wait(150); } }
  ok('goal page shows "Time added by hand" with the entry', !!q('.mt-card') && qa('.mt-row').length === 1 && /1h 30m/.test(q('.mt-row').textContent) && /on the bus/.test(q('.mt-row').textContent), q('.mt-card') ? q('.mt-card').textContent : 'no card');
  q('[data-act=mt-edit]').click(); await wait(60);
  ok('edit box is prefilled', q('#mt-h').value === '1' && q('#mt-m').value === '30' && q('#mt-day').value === day(-1) && q('#mt-start').value === '18:15' && q('#mt-note').value === 'on the bus');
  q('#mt-h').value = '0'; q('#mt-m').value = '40'; q('#mt-day').value = day(-2); ev(q('#mt-form'), 'submit'); await wait(300);
  ok('edit moved the time to the new day with the new length', !((n1.timeSpentOnDay || {})[day(-1)]) && n1.timeSpentOnDay[day(-2)] === 40 * 60000 && n1.timeSpent === 40 * 60000, JSON.stringify(n1.timeSpentOnDay));
  const all = () => [day(0), day(-1), day(-2)].map(mk).filter((k, i, a) => a.indexOf(k) === i).reduce((a, k) => a.concat(JSON.parse(store[k] || '[]')), []).filter(r => r.mode === 'manual');
  ok('still one record, same id, new length', all().length === 1 && all()[0].id === m1.id && all()[0].durationMs === 40 * 60000, JSON.stringify(all()));
  q('[data-act=mt-del]').click(); await wait(60);
  const yes = qa('#modal-root button, .modal button').find(b => /^(Yes|OK|Remove|Confirm)/i.test(b.textContent.trim())) || qa('button.btn-primary').find(b => b.closest('#modal-root, .modal'));
  ok('delete asks first', !!yes);
  if (yes) { yes.click(); await wait(250); }
  ok('delete took the time off and removed the record', n1.timeSpent === 0 && all().length === 0, JSON.stringify(n1.timeSpentOnDay) + ' ' + all().length);
  ok('real focus session still there', recs(day(0)).some(r => r.id === 'r1'));
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
