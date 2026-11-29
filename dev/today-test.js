// Checks the Today page actions added in 2.11.0 (round 9: deadlines list on Today, goal actions on the Goals cards). usage: node today-test.js <index.html>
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
  // round 9 T1/T2: Today has no goal cards; the right side is one deadlines list with ticks.
  // The goal actions (Goal completed, More menu, Add time) are checked on the Goals page cards.
  const rows = () => qa('.r9-dl .r9-dr');
  ok('Today shows no goal cards', !q('.gd') && !q('.gd-grid'));
  ok('deadlines list: sub-goal, then the two final deadlines, nearest first', rows().map(r => r.dataset.id).join(',') === 'p1,p2,p1' && /Test AM/.test(rows()[0].textContent), rows().map(r => r.textContent).join(' | '));
  ok('deadlines list: a sub-goal has a tick, a final deadline has a Goal completed tick', !!rows()[0].querySelector('[data-act=ms-done]') && !!rows()[1].querySelector('[data-act=goal-done]'));
  rows()[0].querySelector('[data-act=ms-done]').click(); await wait(60);
  ok('milestone ticked and removed from the list', G('goal_p1').milestones[0].done === day(0) && rows().length === 2);
  rows()[0].querySelector('[data-act=goal-done]').click(); await wait(60);
  ok('the tick on a final deadline completes the goal, with the date', G('goal_p2').completed === true && G('goal_p2').completedOn === day(0) && rows().length === 1);
  q('#toast-root button').click(); await wait(60);
  ok('undo brings it back', G('goal_p2').completed === false && rows().length === 2);

  // Goals page: calm cards with one row of buttons
  q('[data-tab=goals]').click(); await wait(60);
  const card = pid => q('.goal-card[data-id=' + pid + ']');
  // round 12 G6: the card itself (ring, title) opens the goal; no separate Open button
  ok('each card has Goal completed and More in one row, the card opens the goal', ['p1', 'p2'].every(pid => ['goal-done', 'goal-menu'].every(a => !!card(pid).querySelector('.r9-acts [data-act=' + a + ']')) && card(pid).dataset.act === 'open-goal' && !card(pid).querySelector('.r9-acts [data-act=open-goal]')));
  card('p2').querySelector('[data-act=goal-done]').click(); await wait(60);
  ok('goal completed from its card', G('goal_p2').completed === true);
  card('p2').querySelector('[data-act=toggle-complete]').click(); await wait(60);
  ok('Reopen from the card', G('goal_p2').completed === false && !G('goal_p2').completedOn);

  // more menu: change deadline + priority, add checkpoint, add time, park
  card('p1').querySelector('[data-act=goal-menu]').click(); await wait(60);
  q('#gm-dl').value = day(50); q('#gm-pri').value = '1'; q('#gm-week').value = '20'; ev(q('#gm-form'), 'submit'); await wait(80);
  ok('deadline, priority, weekly saved', G('goal_p1').deadline === day(50) && G('goal_p1').priority === 1 && G('goal_p1').measure.weekly === 20 && G('goal_p1').measure.total === 110);
  card('p1').querySelector('[data-act=goal-menu]').click(); await wait(60);
  q('#gm-ms-t').value = 'Mock exam'; q('#gm-ms-d').value = day(6); ev(q('#gm-ms'), 'submit'); await wait(80);
  ok('checkpoint added', G('goal_p1').milestones.length === 2);
  card('p1').querySelector('[data-act=goal-menu]').click(); await wait(60);
  q('#modal-root [data-k=log]').click(); await wait(60);
  ok('add time dialog lists the goal tasks', !!q('#mt-task option[value=a]'));
  q('#mt-task').value = 'a'; ev(q('#mt-task'), 'change');
  q('[data-m="45"]').click(); ev(q('#mt-form'), 'submit'); await wait(150);
  ok('45 min logged', tasks.find(t => t.id === 'a').timeSpent === 45 * 60000, String(tasks.find(t => t.id === 'a').timeSpent));
  ok('progress shows hours on the card', /0\.8 \/ 110 h/.test(card('p1').textContent), card('p1').textContent);
  card('p1').querySelector('[data-act=goal-menu]').click(); await wait(60);
  q('[data-k=park]').click(); await wait(80);
  ok('park from menu: the badge says Paused', G('goal_p1').paused === true && /Paused/.test(card('p1').querySelector('.badge').textContent));
  card('p1').querySelector('[data-act=goal-menu]').click(); await wait(60);
  q('[data-k=park]').click(); await wait(80);
  ok('resume', G('goal_p1').paused === false);

  // Today: the new checkpoint is in the list; customize can hide the list
  q('[data-tab=today]').click(); await wait(60);
  ok('checkpoint shown in the deadlines list', /Mock exam/.test(q('.r9-dl').textContent));
  q('[data-act=tv-custom]').click(); await wait(60);
  q('[data-h=dl]').checked = false; q('[data-s]').click(); await wait(80);
  ok('deadlines hidden', !q('.r9-dl') && G('settings').todayView.hide.dl === true);
  q('[data-act=tv-custom]').click(); await wait(60);
  q('[data-h=dl]').checked = true; q('[data-s]').click(); await wait(80);
  // clicking a deadline row opens the goal
  q('.r9-dl .r9-dr[data-id=p1] .r9-dm').click(); await wait(60);
  ok('deadline row click opens the goal page', !!q('#g-summary'));
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
