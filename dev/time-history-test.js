// Time history: "today" next to a goal's time (goal page, cards, Today, gcHostData), a goal's Time history page and the
// one for everything, Edit → Time records of that goal, CSV, and the same minutes on every page.
// usage: node time-history-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const ld = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return ld(x); };
const at = (n, hr, mi) => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(hr, mi || 0, 0, 0); return x.getTime(); };
const M = 60000, H = 3600000, T0 = day(0), Y = day(-1);
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'gA', tagIds: [], subTaskIds: [], created: 1 }, o);
const tos = o => ({ timeSpentOnDay: o, timeSpent: Object.values(o).reduce((s, v) => s + (typeof v === 'number' && v > 0 ? v : 0), 0) });
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'gA', title: 'Spaniolă B1', theme: { primary: '#e91e63' } }, { id: 'gB', title: 'Matematica AM', theme: { primary: '#3f51b5' } }, { id: 'gZ', title: 'Old goal', theme: { primary: '#795548' } }];
const tasks = [
  T('a', 'Gramatica', Object.assign({ dueDay: T0 }, tos({ [T0]: 30 * M, [Y]: 45 * M }))),
  T('b', 'Flashcards', Object.assign({ isDone: true, doneOn: at(0, 9), timeEstimate: 25 * M }, tos({ [T0]: 25 * M }))),
  T('c', 'Seria 4', Object.assign({ projectId: 'gB', isDone: true, doneOn: at(0, 10) }, tos({ [T0]: 15 * M }))),
  T('d', 'Limite', Object.assign({ projectId: 'gB', subTaskIds: ['d1'] }, tos({ [T0]: 35 * M }))),
  T('d1', 'Limite: pasul 1', Object.assign({ projectId: null, parentId: 'd' }, tos({ [T0]: 35 * M }))),
  T('e', 'Plătește chiria', Object.assign({ projectId: 'INBOX_PROJECT' }, tos({ [T0]: 10 * M }))),
  T('f', 'Old work', Object.assign({ projectId: 'gZ' }, tos({ [day(-3)]: 20 * M }))),
  T('g', 'Listening', Object.assign({}, tos({ [day(-10)]: 2 * H }))),
  T('j', 'Junk', { projectId: 'gB', timeSpentOnDay: { bad: 5 * M, [T0]: -3 * M, [Y]: 'x', [day(-2)]: null }, timeSpent: 0 }),
];
const archived = [T('h', 'Old listening', Object.assign({ isDone: true, doneOn: at(-40, 12) }, tos({ [day(-40)]: H })))];
const mon = day(0).slice(0, 7), monY = Y.slice(0, 7);
const focus = {};
const rec = (k, r) => { (focus[k] = focus[k] || []).push(r); };
rec(mon, { start: at(0, 8, 15), end: at(0, 8, 35), durationMs: 20 * M, projectId: 'gA', taskId: 'a' });
rec(monY, { id: 'm1', start: at(-1, 18), end: at(-1, 18, 45), durationMs: 45 * M, projectId: 'gA', taskId: 'a', mode: 'manual', completed: true });
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 120, weekStart: 1, csvSep: ';' }),
  goal_gA: JSON.stringify({ deadline: day(60), startDay: day(-30), milestones: [], measure: { type: 'hours', total: 40, weekly: 5 }, priority: 2 }),
  goal_gB: JSON.stringify({ deadline: day(30), startDay: day(-30), milestones: [], measure: { type: 'tasks', total: 0, weekly: 3 }, priority: 1 }),
  goal_gZ: JSON.stringify({ archived: true, milestones: [], measure: { type: 'tasks' } }),
};
Object.keys(focus).forEach(k => { store['focusLog_' + k] = JSON.stringify(focus[k]); });
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => archived.map(t => ({ ...t })), getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: T0, startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.push(['update', id, u]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async () => 'x', addProject: async () => 'np', updateProject: async () => {}, deleteTask: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://x.test/', beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => { const e = typeof s === 'string' ? q(s) : s; return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);
  const TH = w.__gcTest.th, A = w.__gcTest.r11a;
  const tab = async t => { q('[data-tab=' + t + ']').click(); await wait(60); };
  const openGoal = async id => { await tab('goals'); q('[data-act=open-goal][data-id=' + id + ']').click(); await wait(80); };
  const fm = ms => { const m = Math.round(ms / 60000); if (m <= 0) return '0m'; const hh = Math.floor(m / 60), r = m % 60; return hh ? hh + 'h' + (r ? ' ' + r + 'm' : '') : r + 'm'; };
  const ALL = ['0000-00-00', '9999-12-31'], R7 = [day(-6), T0], R30 = [day(-29), T0];

  // ----- the numbers: one rule (round 11 A) -----
  [['7 days', R7], ['30 days', R30], ['all', ALL], ['today', [T0, T0]]].forEach(([nm, r]) => {
    ok('everything, ' + nm + ': the history total is r11aWorkMs', TH.data('', r[0], r[1]).ms === A.workMs(r[0], r[1]), TH.data('', r[0], r[1]).ms + ' vs ' + A.workMs(r[0], r[1]));
    ok('Other, ' + nm + ': the history total is r11aOtherMs', TH.data('__other__', r[0], r[1]).ms === A.otherMs(r[0], r[1]));
    ['gA', 'gB'].forEach(pid => ok(pid + ', ' + nm + ': the history total is spentMs', TH.data(pid, r[0], r[1]).ms === A.goalMs(pid, r[0], r[1]), TH.data(pid, r[0], r[1]).ms + ' vs ' + A.goalMs(pid, r[0], r[1])));
  });
  ok('gA: 1h 40m in 7 days, 3h 40m in 30, 4h 40m in all (archived task counts)', TH.data('gA', ...R7).ms === 100 * M && TH.data('gA', ...R30).ms === 220 * M && TH.data('gA', ...ALL).ms === 280 * M);
  ok('a parent with a step counts once; junk values are ignored', TH.data('gB', T0, T0).ms === 50 * M && TH.data('gB', ...ALL).ms === 50 * M);
  ok('an archived goal and the Inbox are Other', TH.data('__other__', ...ALL).ms === 30 * M);
  ok('days come newest first', TH.data('gA', ...ALL).days.map(x => x.d).join() === [T0, Y, day(-10), day(-40)].join());

  // ----- where the time came from -----
  const P = (id, dd) => TH.parts(id, dd).map(x => (x.k || '?') + ':' + Math.round(x.ms / M)).join(',');
  ok('timer session: 20m of the 30m, the rest unknown', P('a', T0) === 'timer:20,?:10', P('a', T0));
  ok('added by hand (manual record)', P('a', Y) === 'hand:45', P('a', Y));
  ok('ticked done without a timer: planned time counted', P('b', T0) === 'plan:25', P('b', T0));
  ok('"How long did it take?" chip value', P('c', T0) === 'ask:15', P('c', T0));
  ok('time on a task that is not done: not guessed', P('d1', T0) === '?:35', P('d1', T0));
  ok('the timer start is kept', TH.parts('a', T0)[0].starts[0] === at(0, 8, 15));

  // ----- T1: today next to a goal's time -----
  await openGoal('gA');
  const wk = qa('.gh-tiles .gh-tile').find(t => /^This week/.test(txt(t)));
  ok('goal page: the This week box has "Today 55m"', !!wk && /Today 55m/.test(txt(wk)), wk && txt(wk));
  ok('goal page: still four boxes', qa('.gh-tiles .gh-tile').length === 4);
  ok('Progress and forecast: "Time spent: today 55m ·" first', /Time spent: today 55m · /.test(txt('.facts')), txt('.facts'));
  const top = q('.gp-top'), btns = [...top.querySelectorAll('button')].map(b => b.dataset.act);
  ok('History sits right after Notes in the goal toolbar', btns.indexOf('th-goal') === btns.indexOf('r11g-notes') + 1, btns.join(','));
  await tab('goals');
  ok('goal cards: "today 55m" and "today 50m" on the progress line', /today 55m/.test(txt('.goal-card[data-id=gA]')) && /today 50m/.test(txt('.goal-card[data-id=gB]')));
  await tab('today');
  const row = q('.hero .th-today');
  ok('Today: a "Today by goal" row in the hero', !!row && /Today by goal/.test(txt(row)));
  ok('…with only goals with time today, the most first', !!row && qa('.th-today .th-gc').map(b => b.dataset.id).join() === 'gA,gB' && /55m/.test(txt('.th-today .th-gc')), row && txt(row));
  const host = TH.host();
  ok('gcHostData: progress[pid].todayMin', host && host.progress.gA.todayMin === 55 && host.progress.gB.todayMin === 50, JSON.stringify(host && host.progress));

  // ----- T2: a goal's history -----
  await openGoal('gA'); q('.gp-top [data-act=th-goal]').click(); await wait(80);
  ok('History opens "Time history · Spaniolă B1"', /Time history · Spaniolă B1/.test(txt('.th-h')), txt('.th-h'));
  ok('Last 7 days by default: total 1h 40m, today 55m, 2 days', /Total, last 7 days 1h 40m/.test(txt('.th-boxes')) && /Today 55m/.test(txt('.th-boxes')) && /Days with time 2/.test(txt('.th-boxes')), txt('.th-boxes'));
  ok('newest day first, each with a total', txt(qa('.th-day')[0].querySelector('.th-dn')) === 'Today' && txt(qa('.th-day')[0].querySelector('.th-dt')) === '55m' && txt(qa('.th-day')[1].querySelector('.th-dn')) === 'Yesterday');
  const r0 = txt(qa('.th-day')[0]);
  ok('rows per task with their source', /Gramatica.*timer \d\d:\d\d · 20m.*30m/.test(r0) && /Flashcards.*planned time counted.*25m/.test(r0), r0);
  ok('one source for all of it: no repeated minutes', /added by hand(?! ·)/.test(txt(qa('.th-day')[1])), txt(qa('.th-day')[1]));
  q('[data-act=th-range][data-r="30"]').click(); await wait(60);
  ok('Last 30 days: 3h 40m', /Total, last 30 days 3h 40m/.test(txt('.th-boxes')));
  q('[data-act=th-range][data-r="0"]').click(); await wait(60);
  ok('All: 4h 40m, 4 days (archived tasks too)', /Total, all time 4h 40m/.test(txt('.th-boxes')) && qa('.th-day').length === 4 && /archived/.test(txt(qa('.th-day')[3])));
  // CSV
  const csv = TH.csv('gA');
  ok('CSV: BOM, the separator from Settings, a source column', csv.charCodeAt(0) === 0xFEFF && csv.split('\r\n')[0] === '\uFEFFdate;goal;task;minutes;source', csv.split('\r\n')[0]);
  ok('CSV: one line per source, oldest first', csv.indexOf(T0 + ';Spaniolă B1;Gramatica;20;timer') > 0 && csv.indexOf(T0 + ';Spaniolă B1;Gramatica;10;tracked') > 0 && csv.indexOf(Y + ';Spaniolă B1;Gramatica;45;added by hand') > 0 && csv.indexOf(day(-40)) < csv.indexOf(T0), csv);
  ok('CSV minutes add up to the page total', csv.trim().split('\r\n').slice(1).reduce((s, l) => s + +l.split(';')[3], 0) === 280);
  ok('CSV file name names the goal and range', TH.csvName('gA') === 'Time history Spaniolă B1 all.csv', TH.csvName('gA'));
  let saved = null; w.URL.createObjectURL = () => 'blob:x'; const B0 = w.Blob; w.Blob = function (parts) { saved = parts.join(''); return new B0(parts); };
  q('[data-act=th-csv]').click(); await wait(40);
  ok('Save as CSV downloads that text', saved === csv && /Saved "Time history Spaniolă B1 all\.csv"/.test(txt('.toast')));
  w.Blob = B0;
  // Edit → Time records of the goal
  q('[data-act=th-range][data-r="7"]').click(); await wait(60);
  qa('.th-day')[0].querySelector('[data-act=th-edit]').click(); await wait(60);
  ok('Edit opens Time records of that day', /Time records/.test(txt('.modal h3')));
  ok('…showing only this goal', /Only Spaniolă B1: 55m/.test(txt('.modal .th-rf')) && qa('.modal .r11a-rec').map(r => r.dataset.id).sort().join() === 'a,b', qa('.modal .r11a-rec').map(r => r.dataset.id).join());
  ok('Time records total is the same as the history (everything today)', new RegExp('Total: ' + fm(TH.data('', T0, T0).ms)).test(txt('.modal .r11a-rtot')), txt('.modal .r11a-rtot'));
  q('.modal [data-th-all]').click(); await wait(30);
  ok('"Show all tasks" shows every task of the day', !q('.modal .th-rf') && qa('.modal .r11a-rec').length === 5, qa('.modal .r11a-rec').length);
  q('.modal [data-x]').click(); await wait(80);
  ok('closing Time records keeps the history page', !!q('.th-page'));
  q('[data-act=th-back]').click(); await wait(60);
  ok('Back to the goal', !q('.th-page') && !!q('.gh-tiles'));
  // the More menu
  q('.gp-top [data-act=goal-menu]').click(); await wait(60);
  const mi = q('.modal .r11g-mi[data-k=th]');
  ok('More menu: "Time history" right under Notes', !!mi && mi.previousElementSibling && mi.previousElementSibling.dataset.k === 'notes');
  mi.click(); await wait(80);
  ok('…which opens the goal history', !q('.modal') && /Spaniolă B1/.test(txt('.th-h')));
  await tab('goals');
  ok('a tab leaves the history page', !q('.th-page') && !!q('.goal-card'));

  // ----- T3: the history of everything -----
  await tab('progress');
  ok('Progress header has "Time history"', !!q('.pg-head [data-act=th-all]'));
  await tab('today');
  const dm = q('.r9-day .r9-menu [data-act=th-all]');
  ok('Today Day menu has "Time history" next to Time records', !!dm && dm.nextElementSibling && dm.nextElementSibling.dataset.act === 'r11a-rec');
  dm.click(); await wait(80);
  ok('it opens Time history for everything', !!q('.th-page') && /^Time history$/.test(txt('.th-h')));
  ok('total of everything (7 days) = r11aWorkMs', new RegExp('Total, last 7 days ' + fm(A.workMs(...R7))).test(txt('.th-boxes')), txt('.th-boxes'));
  ok('a goal chip per goal plus Other', qa('.th-split .th-gc').map(b => b.dataset.id).join() === 'gA,gB,__other__', qa('.th-split .th-gc').map(b => b.dataset.id).join());
  const sel = q('#th-goal');
  ok('goal filter: All, each goal, Other (no archived goal)', [...sel.options].map(o => o.value).join() === ',gA,gB,__other__', [...sel.options].map(o => o.value).join());
  sel.value = '__other__'; sel.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(60);
  ok('Other: Inbox and the archived goal, 30m in 7 days', /Total, last 7 days 30m/.test(txt('.th-boxes')) && /Plătește chiria/.test(txt('.th-days')) && /Old work/.test(txt('.th-days')));
  q('[data-act=th-back]').click(); await wait(60);
  ok('Back goes to Today', !q('.th-page') && !!q('.hero'));

  // ----- one number everywhere (a fixed dataset) -----
  const ws = (() => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return ld(x); })(), we = (() => { const x = new Date(ws + 'T12:00'); x.setDate(x.getDate() + 6); return ld(x); })();
  await tab('review');
  const wrRows = qa('.wr-row').filter(r => r.querySelector('.wr-t'));
  const byT = {}; wrRows.forEach(r => { byT[txt(r.querySelector('.wr-t'))] = txt(r.querySelector('.wr-v .muted.small') || r.querySelector('.wr-v')); });
  ok('Week review shows the same minutes per goal', ['gA', 'gB'].every(pid => (byT[projects.find(p => p.id === pid).title] || '').indexOf(fm(TH.data(pid, ws, we).ms)) === 0), JSON.stringify(byT) + ' ' + fm(TH.data('gA', ws, we).ms));
  ok('Week review "worked" total is the history total of the week', new RegExp('^' + fm(TH.data('', ws, we).ms)).test(txt(q('.wr-nums .wr-n'))), txt(q('.wr-nums .wr-n')));
  await tab('progress');
  const wp = {}; qa('.wp-row').forEach(r => { wp[txt(r.querySelector('.wp-l'))] = txt(r.querySelector('.wp-v b')); });
  ok('Progress (this week next to last week) shows the same minutes', ['gA', 'gB'].every(pid => wp[projects.find(p => p.id === pid).title] === fm(TH.data(pid, ws, T0).ms)) && wp['Other (no goal)'] === fm(TH.data('__other__', ws, T0).ms), JSON.stringify(wp));

  // ----- nothing today: no row, no "today" on cards -----
  tasks.forEach(t => { const o = Object.assign({}, t.timeSpentOnDay || {}); delete o[T0]; t.timeSpentOnDay = o; });
  await w.__gcTest.reload(); await wait(60); await tab('today');
  ok('no "Today by goal" row when nothing is recorded today', !q('.th-today'));
  await tab('goals');
  ok('no "today" on cards when it is 0', !q('.th-ct'));
  await openGoal('gA');
  ok('the goal page still says Today 0m', /Today 0m/.test(txt(qa('.gh-tiles .gh-tile')[1])));
  ok('todayMin 0 for the app', TH.host().progress.gA.todayMin === 0);
  ok('no errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
