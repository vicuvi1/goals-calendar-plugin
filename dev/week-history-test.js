// Checks round 5: "This week in charts" on the Week review (time per day with the limit, share per goal, focus sessions,
// time of day, next to the usual week) and the History page (finished goals year by year, snapshot kept at completion,
// approximate dates for older goals, parked and archived on request).
// usage: node week-history-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000, M = 60000;
// this week starts on Monday (weekStart 1)
const mon = (() => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return Math.round((new Date(x.getFullYear(), x.getMonth(), x.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000); })();
const at = (n, hr) => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(hr, 0, 0, 0); return x.getTime(); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
// p1 this week: 2h on Monday, 1h today (if today is not Monday); four weeks before: 2h each Monday
const p1Days = { [day(mon)]: 2 * H, [day(mon - 7)]: 2 * H, [day(mon - 14)]: 2 * H, [day(mon - 21)]: 2 * H, [day(mon - 28)]: 2 * H };
if (mon !== 0) p1Days[day(0)] = 1 * H;
const tasks = [
  T('a', 'Grammar', { timeSpentOnDay: p1Days, timeSpent: sum(p1Days) }),
  T('a2', 'Listening', { isDone: true, doneOn: at(0, 10), timeSpentOnDay: { [day(0)]: 0.5 * H }, timeSpent: 0.5 * H }),
  T('b', 'Read', { projectId: 'p2', timeSpentOnDay: { [day(mon)]: 1 * H }, timeSpent: 1 * H }),
  // finished goal p3: its tasks are gone from the active list (archived); its look back keeps the numbers
  // old finished goal p4: no finish date and no look back saved
  T('d', 'Old task', { projectId: 'p4', isDone: true, doneOn: new Date(2024, 4, 10, 12).getTime(), timeSpentOnDay: { '2024-05-10': 3 * H, '2024-03-02': 1 * H }, timeSpent: 4 * H }),
  T('e', 'Parked work', { projectId: 'p5', timeSpentOnDay: { [day(-40)]: 1 * H }, timeSpent: 1 * H }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Read 12 books', theme: { primary: '#2196f3' } },
  { id: 'p3', title: 'Run a half marathon', theme: { primary: '#4caf50' } }, { id: 'p4', title: 'Driving licence', theme: { primary: '#ff9800' }, isArchived: true }, { id: 'p5', title: 'Learn guitar', theme: { primary: '#9c27b0' } },
  { id: 'p6', title: 'Old archived goal', theme: { primary: '#607d8b' } }];
const ym = s => s.slice(0, 7);
const focus = {};
const addRec = (ts, min, mode) => { const k = 'focusLog_' + ym(day(Math.round((new Date(ts).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000))); (focus[k] = focus[k] || []).push(Object.assign({ start: ts, end: ts + min * M, durationMs: min * M, projectId: 'p1' }, mode ? { mode } : {})); };
addRec(at(mon, 9), 60); addRec(at(mon, 14), 30); addRec(at(mon, 20), 30, 'manual');
addRec(at(mon - 7, 9), 40); addRec(at(mon - 14, 9), 40);
const store = {
  settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 60, weekStart: 1, daysOff: [{ from: day(mon + 5), to: day(mon + 5), label: 'Trip' }] }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-40), milestones: [{ id: 'm1', title: 'Unit 1', date: day(10), done: day(-1) }, { id: 'm2', title: 'Unit 2', date: day(30) }], measure: { type: 'hours', total: 40, weekly: 5 }, why: 'Move to Madrid' }),
  goal_p2: JSON.stringify({ deadline: day(90), startDay: day(-10), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 } }),
  goal_p3: JSON.stringify({ deadline: '2025-10-12', startDay: '2025-06-01', completed: true, completedOn: '2025-10-12', category: 'Health', why: 'Feel strong again', milestones: [{ id: 'x', title: '10 km', date: '2025-08-01', done: '2025-07-30' }],
    results: [{ id: 'r', date: '2025-10-12', value: 2.1, label: 'hours, finish time' }], comments: [{ id: 'c', at: new Date(2025, 9, 13).getTime(), text: 'Crossed the line smiling' }],
    lookBack: { worked: 'Running with a friend', change: 'Start earlier', hours: 86.5, tasksDone: 40, days: 134, finishedOn: '2025-10-12', value: 86.5, total: 80, unit: 'h', sgDone: 1, sgTotal: 1 } }),
  goal_p4: JSON.stringify({ completed: true, category: 'Personal', milestones: [], measure: { type: 'tasks', total: 0 } }),
  goal_p5: JSON.stringify({ paused: true, startDay: day(-60), milestones: [], measure: { type: 'hours', total: 20 } }),
  goal_p6: JSON.stringify({ archived: true, milestones: [], measure: { type: 'tasks', total: 0 } }),
};
Object.keys(focus).forEach(k => { store[k] = JSON.stringify(focus[k]); });
const mkApi = () => ({
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
});
const boot = async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = mkApi(); w.scrollTo = () => {}; w.print = () => {}; } });
  await new Promise(r => setTimeout(r, 400)); return dom;
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let dom = await boot(); let w = dom.window, doc = w.document; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
  let t = w.__gcTest;
  const tab = async n => { q('.tab[data-tab=' + n + ']').click(); await wait(50); };

  // ---------- w1: this week in charts ----------
  await tab('review');
  const wc = q('.wc');
  ok('w1 the Week review has one "This week in charts" card', !!wc && qa('.wc').length === 1 && /This week in charts/.test(txt(wc)));
  ok('w1 it comes after "this week next to last week"', !!q('.wp-card') && (q('.wp-card').compareDocumentPosition(wc) & 4) > 0);
  ok('w1 seven day columns', qa('.wc .wc-c').length === 7);
  const D = t.weekChartsData();
  ok('w1 Monday has 3h (2h Spanish + 1h Read)' + (mon === 0 ? ' and today 0.5h more' : ''), Math.abs(D.days[0].ms - (mon === 0 ? 3.5 : 3) * H) < 1, D.days[0].ms / H);
  ok('w1 Monday bar has two goal colours', qa('.wc .wc-c')[0].querySelectorAll('.wc-s i').length === 2 && /e91e63/.test(qa('.wc .wc-c')[0].innerHTML) && /2196f3/.test(qa('.wc .wc-c')[0].innerHTML));
  ok('w1 limit tick on working days, none on the day off', !!qa('.wc .wc-c')[0].querySelector('.wc-lim') && qa('.wc .wc-c')[5].classList.contains('off') && !qa('.wc .wc-c')[5].querySelector('.wc-lim'));
  ok('w1 Monday is above its 2h limit and the caption says so', /Above the limit on [^.]*Monday/.test(txt(wc)), txt(q('.wc-days .wc-cap')));
  ok('w1 tasks done per day: 1 today', D.days[-mon].done === 1 && /✓ 1/.test(txt(qa('.wc .wc-x > span')[-mon])));
  ok('w1 time by goal: Spanish first with its share', D.goals[0].p.id === 'p1' && qa('.wc .wc-share:not(.wc-parts) i').length === 2 && /%/.test(txt(q('.wc .wc-sl'))));
  ok('w1 focus sessions: 2 timer sessions (the manual one is not a session), 45m on average, 1h longest', D.focus.n === 2 && D.focus.ms === 90 * M && D.focus.longest === 60 * M && /45m/.test(txt(wc)));
  ok('w1 time of day from start times: morning 60m, afternoon 30m, evening 30m (manual counts)', D.parts[0] === 60 * M && D.parts[1] === 30 * M && D.parts[2] === 30 * M);
  ok('w1 time of day legend shows 50% morning', /Morning 50%/.test(txt(q('.wc .wc-pl'))));
  // each of the 4 weeks before has 2h on its Monday, which is always inside the "same weekday" cut
  ok('w1 usual week: average of the 4 weeks before is 2h (by the same weekday)', Math.abs(D.avg.ms - 2 * H) < 1, D.avg.ms / H);
  ok('w1 usual week: focus average is 2 sessions over 4 weeks = 0.5', Math.abs(D.avg.focus - 0.5) < 1e-9, D.avg.focus);
  ok('w1 three comparison rows with a legend', qa('.wc .wc-cr').length === 3 && /Average of the 4 weeks before/.test(txt(wc)));
  ok('w1 accessible: role=img with text on the day chart and the share bar', !!q('.wc .wc-p[role=img][aria-label*="Time per day"]') && !!q('.wc .wc-share[role=img]'));
  ok('w1 no streaks, scores or points', !/streak|score|points|badge earned/i.test(txt(wc)));
  q('[data-act=rv-prev]').click(); await wait(50);
  ok('w1 an earlier week says "That week in charts"', /That week in charts/.test(txt(q('.wc'))));
  q('[data-act=rv-today]').click(); await wait(50);

  // ---------- h1: the History page ----------
  ok('h1 HOST_TABS knows history and the host footer links it', /HOST_TABS = \[[^\]]*'history'/.test(html) && !!q('#host-foot [data-tab=history]'));
  await tab('goals');
  ok('h1 the Goals page header has a History button', !!q('#view [data-act=go-tab][data-t=history]'));
  q('#view [data-act=go-tab][data-t=history]').click(); await wait(50);
  ok('h1 it opens the History page', q('#view').className === 'v-history' && /^History\??$/.test(txt(q('#view h1'))));
  const items = t.historyItems('done');
  ok('h1 finished goals only by default: the half marathon and the licence (archived project too)', items.length === 2 && items.map(x => x.pid).join() === 'p3,p4', items.map(x => x.pid).join());
  const hm = items[0];
  ok('h1 snapshot numbers are kept although the tasks are gone', hm.hours === 86.5 && hm.tasks === 40 && hm.sgDone === 1 && hm.sgTotal === 1 && hm.days === 134, JSON.stringify([hm.hours, hm.tasks, hm.sgDone, hm.days]));
  ok('h1 exact finish date, not approximate', hm.fin === '2025-10-12' && !hm.approx && hm.start === '2025-06-01');
  const lic = items[1];
  ok('h1 an old goal without a finish date uses the last day with work and says "about"', lic.fin === '2024-05-10' && lic.approx && lic.start === '2024-03-02' && lic.hours === 4 && lic.tasks === 1, JSON.stringify([lic.fin, lic.approx, lic.start, lic.hours]));
  ok('h1 grouped by year, newest first', qa('.hs-yr').map(s => s.id).join() === 'hs-y-2025,hs-y-2024');
  const e1 = q('#hs-y-2025 .hs-e');
  ok('h1 an entry shows title, category, dates, how long, hours, tasks, sub-goals', /Run a half marathon/.test(txt(e1)) && /Health/.test(txt(e1)) && /→/.test(txt(e1)) && /4 months/.test(txt(e1)) && /86h 30m recorded/.test(txt(e1)) && /40 tasks done/.test(txt(e1)) && /1 of 1 sub-goals/.test(txt(e1)), txt(e1));
  ok('h1 ... and the why, results, look back and last note', /Why: Feel strong again/.test(txt(e1)) && /Results: 2.1 hours, finish time/.test(txt(e1)) && /What worked: Running with a friend/.test(txt(e1)) && /Next time: Start earlier/.test(txt(e1)) && /Last note: Crossed the line smiling/.test(txt(e1)), txt(e1));
  ok('h1 the approximate date is marked', /about /.test(txt(q('#hs-y-2024 .hs-e .hs-d'))) && !!q('#hs-y-2024 .hs-ap'));
  ok('h1 totals: 2 finished, 90h 30m, 41 tasks, year chips', /2\s*goals finished/.test(txt(q('.hs-top'))) && /90h 30m/.test(txt(q('.hs-top'))) && /41\s*tasks done/.test(txt(q('.hs-top'))) && qa('.hs-top .hs-y').length === 2, txt(q('.hs-top')));
  ok('h1 a goal with no look back offers to write one', !!q('#hs-y-2024 [data-act=lb-edit][data-id=p4]') && !q('#hs-y-2025 [data-act=lb-edit]'));
  q('[data-act=hist-show][data-s=all]').click(); await wait(50);
  const all = t.historyItems('all');
  ok('h1 "Also parked and archived" adds the parked and the archived goal', all.length === 4 && qa('.hs-e').length === 4 && /Parked/.test(txt(q('#view'))) && /Archived/.test(txt(q('#view'))));
  ok('h1 a goal with no date at all goes under "No date", last', qa('.hs-yr').pop().id === 'hs-y-Nodate');
  await tab('year');
  ok('h1 the Year page header links History too', !!q('#view .cal-head [data-act=go-tab][data-t=history]'));

  // ---------- completing a goal stores the finish date and the snapshot ----------
  await tab('goals'); q('.goal-card[data-id=p1]').click(); await wait(60);
  q('[data-act=goal-done][data-id=p1]').click(); await wait(80);
  const skip = q('#lb-form [data-x]'); if (skip) { skip.click(); await wait(40); }
  const g1 = JSON.parse(store.goal_p1);
  ok('c1 completing stores completedOn = today', g1.completed === true && g1.completedOn === day(0));
  ok('c1 ... and a snapshot with hours, tasks and sub-goals', g1.lookBack && g1.lookBack.finishedOn === day(0) && g1.lookBack.sgDone === 1 && g1.lookBack.sgTotal === 2 && g1.lookBack.tasksDone === 1 && Math.abs(g1.lookBack.hours - Math.round((sum(p1Days) + 0.5 * H) / H * 10) / 10) < 1e-9, JSON.stringify(g1.lookBack));
  dom.window.close();
  dom = await boot(); w = dom.window; doc = w.document; t = w.__gcTest; w.addEventListener('error', e => errs.push(e.message));
  ok('c1 after a reload the snapshot is read back (sub-goal counts kept)', (() => { const x = t.historyItems('done').find(i => i.pid === 'p1'); return x && x.fin === day(0) && x.sgDone === 1 && x.sgTotal === 2; })());
  ok('c1 old look backs without sub-goal counts still load', (() => { const x = t.historyItems('done').find(i => i.pid === 'p4'); return x && x.sgTotal === 0; })());
  ok('h1 spanText', t.spanText(1) === '1 day' && t.spanText(20) === '3 weeks' && t.spanText(134) === '4 months' && t.spanText(400) === '1 year 1 month');
  q('.tab[data-tab=goals]').click(); await wait(40); q('#view [data-act=go-tab][data-t=history]').click(); await wait(50);
  ok('h1 the newly finished goal is first, under this year', qa('.hs-yr')[0].id === 'hs-y-' + day(0).slice(0, 4) && /Spanish B2/.test(txt(qa('.hs-e')[0])));
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
