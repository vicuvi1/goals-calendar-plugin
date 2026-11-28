// Checks the Today page actions added in 2.11.0. usage: node today-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [T('a', 'Maths ex 1', { dueDay: day(0) }), T('b', 'Maths ex 2', { dueDay: day(2) }), T('e', 'Call friend', { projectId: 'p2', dueDay: day(1) }), T('e2', 'Old', { projectId: 'p2', isDone: true, doneOn: Date.now() })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Maths', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Second job', theme: { primary: '#ff9800' } }];
const store = {
  goal_p1: JSON.stringify({ deadline: day(40), startDay: day(-2), milestones: [{ id: 'm1', title: 'Test AM', date: day(4) }], measure: { type: 'hours', total: 110, weekly: 18 }, priority: 2 }),
  goal_p2: JSON.stringify({ deadline: day(10), startDay: day(-2), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
};
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { calls.push(['persist', k]); store[k] = s; },
  updateTask: async (id, u) => { calls.push(['update', id, JSON.stringify(u)]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { const id = 'n' + tasks.length; tasks.push(T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay, timeEstimate: o.timeEstimate })); calls.push(['add', o.title, o.projectId, o.dueDay]); return id; },
  startTracking: async id => { calls.push(['track', id]); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  const ev = (el, t) => el.dispatchEvent(new w.Event(t, { bubbles: true, cancelable: true }));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
  const G = k => JSON.parse(store[k]);
  await wait(300);
  const titles = () => qa('.gd .gd-title').map(x => x.textContent);
  ok('two goal cards, high priority first', titles().join('|') === 'Second job|Maths', titles().join('|'));
  ok('each card has Goal completed', qa('.gd [data-act=goal-done]').length === 2);
  ok('every goal card has Add time', qa('.gd [data-act=goal-log]').length === 2);

  // sort by deadline / progress is saved
  q('[data-act=tv-sort][data-k=progress]').click(); await wait(40);
  ok('sort saved', G('settings').todayView.sort === 'progress' && !!q('[data-act=tv-sort][data-k=progress].on'));
  q('[data-act=tv-compact]').click(); await wait(40);
  ok('compact on', !!q('.gd-grid.compact') && G('settings').todayView.compact === true);

  // tick the next task from the card: stays on Today, does not open the goal
  q('.gd [data-act=task-done][data-id=e]').click(); await wait(60);
  ok('task ticked from card', tasks.find(t => t.id === 'e').isDone === true && !!q('.gd-grid'));
  ok('tasks goal now shows target reached', /Target reached/.test(q('.gd[data-id=p2]').textContent) && !!q('.gd[data-id=p2] .btn-primary[data-act=goal-done]'));

  // start timer from card
  q('.gd[data-id=p1] [data-act=track]').click(); await wait(30);
  ok('timer started on next maths task', calls.some(c => c[0] === 'track' && c[1] === 'a'));

  // goal completed + undo + again
  q('.gd[data-id=p2] [data-act=goal-done]').click(); await wait(60);
  ok('goal completed saved with date', G('goal_p2').completed === true && G('goal_p2').completedOn === day(0));
  ok('card gone, listed as completed', !q('.gd[data-id=p2]') && /Second job/.test((q('.ach') || {}).textContent || ''));
  q('#toast-root button').click(); await wait(60);
  ok('undo brings it back', G('goal_p2').completed === false && !!q('.gd[data-id=p2]'));
  q('.gd[data-id=p2] [data-act=goal-done]').click(); await wait(60);
  q('.ach [data-act=toggle-complete]').click(); await wait(60);
  ok('Reopen from the completed list', G('goal_p2').completed === false && !G('goal_p2').completedOn);

  // milestone tick
  ok('milestone in deadlines strip', qa('.dl').length === 3 && !!q('.dl-ok'), 'cards ' + qa('.dl').length);
  q('.dl-ok').click(); await wait(60);
  ok('milestone ticked and removed from strip', G('goal_p1').milestones[0].done === day(0) && qa('.dl').length === 2);

  // add task for a goal from its card
  q('.gd[data-id=p1] [data-act=add-day]').click(); await wait(60);
  ok('add-task dialog preselects the goal', q('#ad-goal').value === 'p1');
  q('#ad-title').value = 'Extra maths'; ev(q('#ad-form'), 'submit'); await wait(150);
  ok('task added to that goal today', calls.some(c => c[0] === 'add' && c[1] === 'Extra maths' && c[2] === 'p1' && c[3] === day(0)));

  // log time
  q('.gd[data-id=p1] [data-act=goal-log]').click(); await wait(60);
  ok('add time dialog lists the goal tasks', !!q('#mt-task option[value=a]'));
  q('#mt-task').value = 'a'; ev(q('#mt-task'), 'change');
  q('[data-m="45"]').click(); ev(q('#mt-form'), 'submit'); await wait(150);
  ok('45 min logged', tasks.find(t => t.id === 'a').timeSpent === 45 * 60000, String(tasks.find(t => t.id === 'a').timeSpent));
  ok('progress shows hours', /0\.8 \/ 110 h/.test(q('.gd[data-id=p1]').textContent), q('.gd[data-id=p1] .gd-line').textContent);

  // more menu: change deadline + priority, add checkpoint
  q('.gd[data-id=p1] [data-act=goal-menu]').click(); await wait(60);
  q('#gm-dl').value = day(50); q('#gm-pri').value = '1'; q('#gm-week').value = '20'; ev(q('#gm-form'), 'submit'); await wait(80);
  ok('deadline, priority, weekly saved', G('goal_p1').deadline === day(50) && G('goal_p1').priority === 1 && G('goal_p1').measure.weekly === 20 && G('goal_p1').measure.total === 110);
  q('.gd[data-id=p1] [data-act=goal-menu]').click(); await wait(60);
  q('#gm-ms-t').value = 'Mock exam'; q('#gm-ms-d').value = day(6); ev(q('#gm-ms'), 'submit'); await wait(80);
  ok('checkpoint added and shown', G('goal_p1').milestones.length === 2 && /Mock exam/.test(q('.dl-strip').textContent));
  q('.gd[data-id=p1] [data-act=goal-menu]').click(); await wait(60);
  q('[data-k=park]').click(); await wait(80);
  ok('park from menu, shown as parked with Resume', G('goal_p1').paused === true && !q('.gd[data-id=p1]') && !!q('.ach [data-act=toggle-park]'));
  q('.ach [data-act=toggle-park]').click(); await wait(80);
  ok('resume', G('goal_p1').paused === false && !!q('.gd[data-id=p1]'));

  // customize: hide deadlines
  q('[data-act=tv-custom]').click(); await wait(60);
  q('[data-h=dl]').checked = false; q('[data-s]').click(); await wait(80);
  ok('deadlines hidden', !q('.dl-strip') && G('settings').todayView.hide.dl === true);

  // clicking the card body still opens the goal
  q('.gd[data-id=p1] .gd-pct').click(); await wait(60);
  ok('card click opens goal page', !!q('#g-summary'));
  ok('milestone tick visible on goal page', !!q('.ms-done-on'));
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
