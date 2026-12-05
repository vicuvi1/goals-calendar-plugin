// Start date: visible on cards and the goal page, editable, future start shows "Starts in". usage: node start-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 3600000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [T('a', 'Unit 1'), T('b', 'Apply', { projectId: 'p2' })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish', theme: {} }, { id: 'p2', title: 'Job', theme: {} }];
const store = {
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
  goal_p2: JSON.stringify({ deadline: day(90), startDay: day(14), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2 }),
};
const api = { getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; }, updateTask: async () => {}, addTask: async () => 'n', addProject: async () => 'p9', updateProject: async () => {}, startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {} };
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  let fail = 0; const ok = (n, c, x) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
  await wait(300);
  doc.querySelector('[data-tab=goals]').click(); await wait(80);
  const txt = doc.querySelector('#view').textContent;
  ok('running goal card shows its deadline line (round 9 G2: one date line)', /Deadline in \d+ days/.test(txt), '');
  ok('future goal card says when it starts', /Starts .* in 14 days/.test(txt));
  ok('future goal badge says Not started (round 9 A1: one status)', /Not started/.test(txt));
  ok('future goal is not Behind', ![...doc.querySelectorAll('.badge')].some(b => /Behind/.test(b.textContent) && b.closest('[data-id=p2], .goal-card') && b.closest('.goal-card') && b.closest('.goal-card').textContent.includes('Job')));
  // change start date from the card popover
  doc.querySelector('[data-act=card-dl][data-id=p1]').click(); await wait(50);
  const sd = doc.querySelector('[data-sd]'); ok('popover has a start date field', !!sd && sd.value === day(-10));
  sd.value = day(-20); doc.querySelector('.pop-f').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(200);
  ok('start date saved from the card', JSON.parse(store.goal_p1).startDay === day(-20));
  // goal page header has Start
  doc.querySelector('[data-act=open-goal][data-id=p1], .goal-card[data-id=p1]') && doc.querySelector('[data-act=open-goal][data-id=p1], .goal-card[data-id=p1]').click(); await wait(100);
  const gs = doc.getElementById('g-start'); ok('goal page shows Start next to Deadline', !!gs && !!gs.closest('.gq') && gs.value === day(-20));
  ok('Start appears only once on the goal page', doc.querySelectorAll('#g-start').length === 1);
  gs.value = day(3); gs.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(200);
  ok('start date changed on the goal page (future start allowed)', JSON.parse(store.goal_p1).startDay === day(3));
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
