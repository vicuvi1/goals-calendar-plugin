// Checks the goal card work: inline priority/deadline/category, own order, Not started, Start here,
// today's focus, early pace warning, card size/customize, Today blocks on/off, exam countdown.
// usage: node cards-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [
  T('a', 'Integrale cap. 3', { dueDay: day(0) }), T('a2', 'Old done', { isDone: true, doneOn: Date.now() - 86400000 }),
  T('s1', 'Lecția 1', { projectId: 'p2', timeSpent: 3600000, timeSpentOnDay: { [day(-1)]: 3600000 }, isDone: true, doneOn: Date.now() - 86400000 }),
  T('s2', 'Lecția 2', { projectId: 'p2', created: 2 }), T('s3', 'Lecția 3', { projectId: 'p2', created: 3 }), T('s4', 'Lecția 4', { projectId: 'p2', created: 4 }),
  T('c1', 'Supă de legume', { projectId: 'p3', dueDay: day(0), timeEstimate: 30 * 60000 }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Matematica: trec AM și ALGA', theme: { primary: '#009688' } },
  { id: 'p2', title: 'Spaniolă B1, etapa 1: baza', theme: { primary: '#9c27b0' } }, { id: 'p3', title: 'Învăț să gătesc', theme: { primary: '#2196f3' } }];
const store = {
  // round 9 G2: Compact and Normal are the calm card now; this test checks the full card, so it starts in Detailed
  settings: JSON.stringify({ cards: { size: 'detailed' } }),
  goal_p1: JSON.stringify({ deadline: day(30), startDay: day(-2), category: 'Study', priority: 1, milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 } }),
  // hours goal, 3 days in, 1 h of 30 done, expected 10%: slipping, no forecast yet
  goal_p2: JSON.stringify({ deadline: day(27), startDay: day(-3), category: 'Study', priority: 2, milestones: [], measure: { type: 'hours', total: 30, weekly: 0 } }),
  goal_p3: JSON.stringify({ deadline: day(100), startDay: day(0), priority: 3, why: 'Să mănânc mai sănătos.', milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 } }),
};
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.push(['update', id, JSON.stringify(u)]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { const id = 'n' + tasks.length; tasks.push(T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay })); return id; },
  startTracking: async id => { calls.push(['track', id]); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  const submit = f => f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
  const G = k => JSON.parse(store[k]), SET = () => JSON.parse(store.settings || '{}');
  const card = pid => q('.goal-card[data-id=' + pid + ']');
  await wait(300);
  // i3 (round 9 T2: exam countdown and next deadlines are one list) deadlines on Today, nearest first
  ok('i3 the deadlines list shows the final deadlines, nearest first', qa('.r9-dl .r9-dr').map(x => x.dataset.id).join(',') === 'p2,p1,p3', qa('.r9-dl .r9-dr').map(x => x.dataset.id).join(','));
  ok('i3 big number is the days left', q('.r9-dl .r9-dr .r9-dn b').textContent === '27');
  q('[data-tab=goals]').click(); await wait(50);
  // c11
  ok('c11 goal without any work shows Not started', /Not started/.test(card('p3').querySelector('.badge').textContent));
  ok('c11 goal with a finished task is not "Not started"', !/Not started/.test(card('p1').querySelector('.badge').textContent), card('p1').querySelector('.badge').textContent);
  // c6
  ok('c6 no grey forecast box while there is no forecast', !card('p3').querySelector('.fc') && /Aim for/.test(card('p3').querySelector('.gc-aim').textContent));
  // f1
  const sl = q('.start-line');
  ok('f1 Start here shows the high priority goal\'s next task', sl && /Integrale cap\. 3/.test(sl.textContent) && /Matematica/.test(sl.textContent), sl && sl.textContent);
  sl.querySelector('[data-act=track]').click(); await wait(50);
  ok('f1 Start starts the timer on that task', calls.some(c => c[0] === 'track' && c[1] === 'a'));
  // f5
  const slip = card('p2').querySelector('.gc-slip');
  ok('f5 slipping goal shows one line with the hours to add', slip && /Add 2 h this week to stay on course/.test(slip.textContent), slip && slip.textContent);
  ok('f5 no warning on goals that are fine', !card('p3').querySelector('.gc-slip'));
  slip.querySelector('[data-act=slip-plan]').click(); await wait(50);
  ok('f5 Plan it opens a plan for this week', /Stay on course/.test(q('#modal-root').textContent));
  calls.length = 0; q('#modal-root [data-ok]').click(); await wait(300);
  const wEnd = (() => { const x = new Date(d); x.setDate(x.getDate() + ((7 - ((x.getDay() + 6) % 7)) - 1)); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); })();
  const moved = calls.filter(c => c[0] === 'update');
  ok('f5 two backlog tasks planned within this week', moved.length === 2 && moved.every(c => { const v = JSON.parse(c[2]).dueDay; return v >= day(0) && v <= wEnd; }), JSON.stringify(moved));
  ok('f5 line gone once the work is planned', !card('p2').querySelector('.gc-slip'));
  // c1
  card('p3').querySelector('[data-act=card-pri]').click(); await wait(30);
  ok('c1 priority pill opens a small chooser', !!q('.pop [data-k="1"]'));
  q('.pop [data-k="1"]').click(); await wait(100);
  ok('c1 priority saved in place', G('goal_p3').priority === 1 && !q('.pop') && /High/.test(card('p3').querySelector('.pri').textContent));
  q('.toast button').click(); await wait(100);
  ok('c1 undo restores the priority', G('goal_p3').priority === 3);
  // c2
  card('p3').querySelector('[data-act=card-dl]').click(); await wait(30);
  q('.pop [data-dl]').value = day(50); submit(q('.pop form')); await wait(100);
  ok('c2 deadline changed from the card', G('goal_p3').deadline === day(50) && /50 days left/.test(card('p3').querySelector('.gc-days').textContent), G('goal_p3').deadline);
  // c3
  card('p3').querySelector('[data-act=card-cat]').click(); await wait(30);
  q('.pop input[type=text]').value = 'Gătit'; submit(q('.pop form')); await wait(100);
  ok('c3 new category typed on the card', G('goal_p3').category === 'Gătit' && /Gătit/.test(card('p3').querySelector('.cat').textContent));
  card('p3').querySelector('[data-act=card-cat]').click(); await wait(30);
  q('.pop [data-c="Study"]').click(); await wait(100);
  ok('c3 pick an existing category', G('goal_p3').category === 'Study');
  // c4: More menu move, then drag
  const order = () => qa('.goals-grid .goal-card').map(c => c.dataset.id);
  const before = order(), last = before[before.length - 1];
  card(last).querySelector('[data-act=goal-menu]').click(); await wait(30);
  q('#modal-root [data-k=mvl]').click(); await wait(100);
  const after = order();
  ok('c4 Move earlier swaps the goal with the one before it', after.indexOf(last) === before.length - 2, before.join(',') + ' -> ' + after.join(','));
  ok('c4 order saved and sort switched to My order', SET().cards.sort === 'mine' && SET().cards.order.join(',') === after.join(',') && q('#goal-sort').value === 'mine');
  q('#goal-sort').value = 'priority'; q('#goal-sort').dispatchEvent(new w.Event('change', { bubbles: true })); await wait(60);
  ok('c4 sort choice is saved', SET().cards.sort === 'priority');
  const cur = order(), from = cur[cur.length - 1], to = cur[0];
  const dev = (type, el) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); e.dataTransfer = { setData() {}, effectAllowed: '', dropEffect: '' }; Object.defineProperty(e, 'clientX', { value: -5 }); Object.defineProperty(e, 'clientY', { value: -5 }); el.dispatchEvent(e); };
  dev('dragstart', card(from)); dev('dragover', card(to)); dev('drop', card(to)); await wait(100);
  ok('c4 dragging a card before the first one puts it first', order()[0] === from && SET().cards.sort === 'mine', order().join(','));
  // f4 on the Goals page
  card('p3').querySelector('[data-act=focus]').click(); await wait(100);
  ok('f4 focus saved with today\'s date', SET().focus.pid === 'p3' && SET().focus.day === day(0));
  ok('f4 focused card is highlighted', card('p3').classList.contains('is-focus') && /Today's focus/.test(card('p3').textContent));
  ok('f4 Start here now picks the focus goal', /Supă de legume/.test(q('.start-line').textContent));
  // c8 / c9
  q('[data-act=card-size][data-k=detailed]').click(); await wait(80);
  ok('c8 card size saved', SET().cards.size === 'detailed' && q('.goals-grid').classList.contains('sz-detailed'));
  ok('c6 (round 9 G3) no 8-week chart before 2 weeks have data', !card('p3').querySelector('.hist') && !card('p2').querySelector('.hist'));
  ok('c9 detailed shows the why text', /mănânc/.test(card('p3').textContent));
  q('[data-act=card-custom]').click(); await wait(30);
  q('#modal-root [data-k=why]').checked = false; q('#modal-root [data-s]').click(); await wait(100);
  ok('c9 unticking hides the why text and is saved as an override', SET().cards.show.why === false && !/mănânc/.test(card('p3').textContent));
  q('[data-act=card-size][data-k=compact]').click(); await wait(80);
  ok('c8 compact cards: no forecast, no week target', SET().cards.size === 'compact' && !q('.goal-card .fc') && JSON.stringify(SET().cards.show) === '{}');
  // f4 on Today
  q('[data-tab=today]').click(); await wait(50);
  ok('f4 (round 9 T1) Today has no goal cards', !q('.gd'));
  ok('f4 Today: the focus goal\'s task is listed first', /Supă de legume/.test(q('.tl-row').textContent), q('.tl-row').textContent);
  // k7
  q('[data-act=tv-custom]').click(); await wait(30);
  ['stalled', 'dl'].forEach(k => { q('#modal-root [data-h=' + k + ']').checked = false; });
  q('#modal-root [data-s]').click(); await wait(100);
  const hide = SET().todayView.hide;
  ok('k7 choices saved', hide.stalled === true && hide.dl === true && hide.inbox === false, JSON.stringify(hide));
  ok('k7 hidden blocks are gone from Today', !q('.r9-dl') && !/Nothing planned this week/.test(q('#view').textContent));
  ok('k7 dialog lists every Today block', ['start', 'review', 'overdue', 'inbox', 'weekly', 'stalled', 'dl'].every(k => { q('[data-act=tv-custom]').click(); const r = !!q('#modal-root [data-h=' + k + ']'); return r; }));
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
