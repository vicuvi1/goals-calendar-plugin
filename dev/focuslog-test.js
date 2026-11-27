// Checks the 2.16.0 additions: Start opens the app's focus timer (setting), focus sessions in the
// Week review and on the goal page's "Days you worked". usage: node focuslog-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const at = (n, hh) => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(hh, 0, 0, 0); return x.getTime(); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [T('a', 'Unit 1', { dueDay: day(0), timeSpent: 3600000, timeSpentOnDay: { [day(0)]: 3600000 } }), T('c', 'Apply to 3 jobs', { projectId: 'p2', dueDay: day(0) })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Second job', theme: {} }];
const rec = (id, start, pid, min) => ({ id, start, end: start + min * 60000, durationMs: min * 60000, taskId: 'a', projectId: pid, mode: 'Countdown', completed: true });
const monthKey = ts => 'focusLog_' + new Date(ts).getFullYear() + '-' + String(new Date(ts).getMonth() + 1).padStart(2, '0');
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [], measure: { type: 'hours', total: 100, weekly: 6 }, priority: 2 }),
  goal_p2: JSON.stringify({ deadline: day(30), startDay: day(-2), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
};
// today: two sessions on p1 and one on p2; one more on p1 an hour later
const recs = [rec('r1', at(0, 9), 'p1', 25), rec('r2', at(0, 10), 'p1', 25), rec('r3', at(0, 11), 'p2', 45)];
recs.forEach(r => { const k = monthKey(r.start); store[k] = JSON.stringify((JSON.parse(store[k] || '[]')).concat([r])); });
store['focusLog_bad'] = 'not json';
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => { calls.push(['load', k]); return store[k] || null; }, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async () => {}, addTask: async () => 'x',
  startTracking: async id => { calls.push(['track', id]); },
  dispatchAction: async a => { calls.push(['dispatch', a.type]); },
  notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), txt = s => (q(s) ? q(s).textContent.replace(/\s+/g, ' ') : '');
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);

  ok('the focus log months are read with loadSyncedData', calls.some(c => c[0] === 'load' && c[1] === monthKey(Date.now())));

  // (a) Start opens the focus timer
  calls.length = 0;
  const btn = q('[data-act=track]');
  ok('Today has a Start button', !!btn);
  btn.click(); await wait(80);
  ok('Start starts the timer', calls.some(c => c[0] === 'track'), JSON.stringify(calls));
  ok('Start opens the focus screen (default on)', calls.some(c => c[0] === 'dispatch' && c[1] === '[FocusMode] Show Overlay'), JSON.stringify(calls));
  ok('no "Timer started" toast when the focus screen opens', !/Timer started/.test(txt('#toast-root')));

  q('[data-tab=settings]').click(); await wait(40);
  ok('Settings has the focus timer choice, on by default', q('#set-ft') && q('#set-ft').value === '1');
  q('#set-ft').value = '0'; q('[data-act=save-settings]').click(); await wait(80);
  ok('the choice is saved', JSON.parse(store.settings).focusTimer === false);
  q('[data-tab=today]').click(); await wait(40);
  calls.length = 0; q('[data-act=track]').click(); await wait(80);
  ok('off: Start only starts the timer', calls.some(c => c[0] === 'track') && !calls.some(c => c[0] === 'dispatch'), JSON.stringify(calls));
  ok('off: the usual toast is shown', /Timer started/.test(txt('#toast-root')));

  // older app without dispatchAction: falls back to the timer only
  q('[data-tab=settings]').click(); await wait(40);
  q('#set-ft').value = '1'; q('[data-act=save-settings]').click(); await wait(80);
  const keep = api.dispatchAction; delete api.dispatchAction;
  q('[data-tab=today]').click(); await wait(40);
  calls.length = 0; q('[data-act=track]').click(); await wait(80);
  ok('no dispatchAction: timer starts, toast shown', calls.some(c => c[0] === 'track') && /Timer started/.test(txt('#toast-root')));
  api.dispatchAction = async () => { throw new Error('not allowed'); };
  calls.length = 0; q('[data-act=track]').click(); await wait(80);
  ok('dispatchAction refused: timer still starts, toast shown', calls.some(c => c[0] === 'track') && /Timer started/.test(txt('#toast-root')));
  api.dispatchAction = keep;

  // (b) Week review
  q('[data-tab=review]').click(); await wait(60);
  ok('Week review shows the focus sessions and best day', /3\s*focus sessions · best/.test(txt('.wr')), txt('.wr').slice(0, 300));

  // goal page: days worked
  q('[data-tab=goals]').click(); await wait(40);
  q('[data-act=open-goal][data-id=p1]').click(); await wait(60);
  const cell = [...doc.querySelectorAll('.wm-c.now')][0];
  ok('Days you worked: today\'s tooltip counts this goal\'s sessions', cell && /2 focus sessions/.test(cell.getAttribute('title')), cell && cell.getAttribute('title'));
  ok('Days you worked: month line counts the sessions', /2 focus sessions\./.test(txt('.wm')), txt('.wm').slice(-200));

  // a new session written by the app shows up on the next refresh
  const k = monthKey(Date.now());
  store[k] = JSON.stringify(JSON.parse(store[k]).concat([rec('r4', at(0, 12), 'p1', 30)]));
  await w.__gcTest.reload(); await wait(50);
  q('[data-tab=review]').click(); await wait(60);
  ok('a new record is picked up after a reload of the view data', /4\s*focus sessions/.test(txt('.wr')), txt('.wr').slice(0, 300));

  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? 'FAILED ' + fail : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
