// Bug hunt B: numbers and charts (Goals page, goal page, Progress, Year, Week review, History, report).
// Each check computes the expected value by hand from a known dataset. usage: node bug-B-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const at = (n, hh) => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(hh || 12, 0, 0, 0); return x.getTime(); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

const mkWorld = () => {
  const tasks = [
    // pT: a tasks goal with a daily repeating task done every day (repeat instances must not count as goal progress)
    T('t1', 'Chapter 1', { projectId: 'pT', isDone: true, doneOn: at(-3) }),
    T('t2', 'Chapter 2', { projectId: 'pT', isDone: true, doneOn: at(-10) }),
    T('t3', 'Chapter 3', { projectId: 'pT' }),
    T('t4', 'Chapter 4', { projectId: 'pT' }),
  ];
  for (let i = 0; i < 20; i++) tasks.push(T('r' + i, 'Daily flashcards', { projectId: 'pT', repeatCfgId: 'rc1', isDone: true, doneOn: at(-i) }));
  const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'pT', title: 'Read the book', theme: { primary: '#2196f3' } }];
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 120, weekStart: 1 }),
    goal_pT: JSON.stringify({ deadline: day(30), startDay: day(-30), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
  };
  return { tasks, projects, store };
};
const boot = async W => {
  const api = {
    getTasks: async () => W.tasks.map(t => ({ ...t })), getArchivedTasks: async () => (W.archived || []).map(t => ({ ...t })), getAllProjects: async () => W.projects.map(p => ({ ...p })),
    getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => W.store[k] || null, persistDataSynced: async (s, k) => { W.store[k] = s; },
    updateTask: async (id, ch) => { Object.assign(W.tasks.find(t => t.id === id), ch); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
    addTask: async () => 'x', updateProject: async () => {}, startTracking: async () => {},
  };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.print = () => {}; } });
  await new Promise(r => setTimeout(r, 300)); return dom;
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const near = (a, b, e) => Math.abs(a - b) < (e || 1e-6);

  // ---------- 1. a tasks goal: repeating tasks are not progress, so they must not feed the pace numbers either ----------
  {
    const W = mkWorld(); const dom = await boot(W); const w = dom.window, t = w.__gcTest; const errs = []; w.addEventListener('error', e => errs.push(e.message));
    const st = t.r4.status('pT');
    ok('tasks goal: value 2 of 4 (the 20 repeat instances do not count)', st.value === 2 && st.total === 4, JSON.stringify([st.value, st.total]));
    // this week: only t1 (3 days ago) can be in this week; count by hand
    const ws = (() => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); x.setHours(0, 0, 0, 0); return x.getTime(); })();
    const expWk = [at(-3), at(-10)].filter(x => x >= ws).length;
    ok('tasks goal: "this week" counts goal tasks only, not repeat instances', st.weekVal === expWk, st.weekVal + ' vs ' + expWk);
    const pl = t.planLineData('pT');
    ok('tasks goal: the plan chart\'s real line ends at the goal value (2)', near(pl.real[pl.real.length - 1][1], 2), JSON.stringify(pl.real.slice(-1)));
    // forecast rate over the last 28 days: 2 tasks done in 28 days -> 0.5 per week
    ok('tasks goal: forecast pace = 2 tasks in 28 days (0.5 a week)', st.fc && near(st.fc.perWeek, 2 / 28 * 7), st.fc && st.fc.perWeek);
    ok('no script errors (1)', !errs.length, errs.join(' | '));
    dom.window.close();
  }
  {
    // ...but an ongoing tasks goal (a habit) counts its repeating task in its week
    const W = mkWorld(); W.store.goal_pT = JSON.stringify({ ongoing: true, startDay: day(-30), milestones: [], measure: { type: 'tasks', total: 0, weekly: 7 } });
    const dom = await boot(W); const t = dom.window.__gcTest;
    ok('ongoing tasks goal: this week counts the repeating task done today', t.r4.status('pT').weekVal >= 1, t.r4.status('pT').weekVal);
    dom.window.close();
  }

  // ---------- 2. junk dates in old saved data must not crash the Progress page or show NaN ----------
  {
    const W = mkWorld();
    W.projects.push({ id: 'pJ', title: 'Junk dates', theme: {} });
    W.store.goal_pJ = JSON.stringify({ deadline: 'garbage', startDay: 42, milestones: [{ id: 'jm', title: 'Soon', date: 'soon' }], measure: { type: 'hours', total: 10 } });
    W.projects.push({ id: 'pJ2', title: 'Junk finish day', theme: {} });
    W.store.goal_pJ2 = JSON.stringify({ completed: true, completedOn: 5, measure: { type: 'tasks' } });
    W.store.settings = JSON.stringify({ weekStart: 1, progress: { pid: 'pJ', period: '4w' } });
    const dom = await boot(W); const w = dom.window, doc = w.document, t = w.__gcTest; const errs = []; w.addEventListener('error', e => errs.push(e.message));
    const q = s => doc.querySelector(s);
    const st = t.r4.status('pJ');
    ok('junk deadline / start read as "no date"', st.g.deadline === '' && st.g.startDay === '' && st.g.milestones[0].date === '', JSON.stringify([st.g.deadline, st.g.startDay, st.g.milestones[0].date]));
    ok('a junk finish day (a number) is dropped', t.r4.status('pJ2').g.completedOn === undefined, t.r4.status('pJ2').g.completedOn);
    let crash = '';
    try { q('[data-tab=progress]').click(); await wait(60); } catch (e) { crash = e.message; }
    ok('Progress page with that goal renders', !crash && !!q('.pl-card') && !/NaN/.test(q('#view').innerHTML), crash);
    q('[data-tab=goals]').click(); await wait(60);
    ok('Goals page shows no NaN for it', !/NaN|Invalid Date/.test(q('#view').textContent));
    q('[data-act=open-goal][data-id=pJ]').click(); await wait(80);
    ok('its goal page shows no NaN', !/NaN|Invalid Date/.test(q('#view').innerHTML));
    ok('no script errors (2)', !errs.length, errs.join(' | '));
    dom.window.close();
  }

  // ---------- 3. an ongoing habit measured in "times a week": the ring and bar follow the same week number as the text ----------
  {
    const W = mkWorld();
    W.projects.push({ id: 'pH', title: 'Run', theme: { primary: '#4caf50' } });
    W.store.goal_pH = JSON.stringify({ ongoing: true, startDay: day(-30), measure: { type: 'tasks', total: 0, weekly: 0 }, weekTimes: { n: 4, title: 'Run', minutes: 30 } });
    // two runs today (today is always in this week), one 8 days ago (never in this week)
    W.tasks.push(T('h1', 'Run', { projectId: 'pH', isDone: true, doneOn: at(0, 8) }), T('h2', 'Run', { projectId: 'pH', isDone: true, doneOn: at(0, 18) }), T('h3', 'Run', { projectId: 'pH', isDone: true, doneOn: at(-8) }));
    const dom = await boot(W); const w = dom.window, doc = w.document, t = w.__gcTest; const errs = []; w.addEventListener('error', e => errs.push(e.message));
    const q = s => doc.querySelector(s);
    const st = t.status('pH');
    ok('habit 2 of 4 times this week: status pct is 50', st.pct === 50, st.pct);
    q('[data-tab=goals]').click(); await wait(60);
    const card = q('.goal-card[data-id=pH]');
    ok('habit with a times-a-week target: no "Set N tasks a week?" suggestion', t.r11a.wk('pH') === null, JSON.stringify(t.r11a.wk('pH')));
    ok('habit card: text says 2 / 4 times and the ring says 50%', !!card && /This week 2 \/ 4 times/.test(card.textContent) && /50%/.test(card.querySelector('.ring').textContent), card && card.textContent.replace(/\s+/g, ' ').slice(0, 160));
    ok('no script errors (3)', !errs.length, errs.join(' | '));
    dom.window.close();
  }

  // ---------- 4. "Needs attention first" puts a goal whose badge says Behind before goals that say On track ----------
  {
    const W = { tasks: [], projects: [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'pA', title: 'Calm count', theme: {} }, { id: 'pB', title: 'Risky hours', theme: {} }], store: {} };
    const tsd = {}; for (let i = 0; i < 28; i++) tsd[day(-i)] = H; // 1 h a day for the last 28 days = 28 h
    W.tasks.push(T('b1', 'Study', { projectId: 'pB', timeSpentOnDay: tsd, timeSpent: 28 * H }));
    W.store.settings = JSON.stringify({ weekStart: 1, cards: { sort: 'attention' } });
    W.store.goal_pA = JSON.stringify({ measure: { type: 'count', total: 5 }, log: { [day(-1)]: 1 }, priority: 2 });
    // 72 h left in 60 days = 8.4 h a week needed; the real pace is 7 h a week: forecast "risk" (badge Behind), no pace reason
    W.store.goal_pB = JSON.stringify({ deadline: day(59), startDay: day(-28), measure: { type: 'hours', total: 100 }, priority: 2 });
    const dom = await boot(W); const w = dom.window, doc = w.document, t = w.__gcTest; const errs = []; w.addEventListener('error', e => errs.push(e.message));
    const q = s => doc.querySelector(s);
    ok('setup: B is Behind (forecast risk), A is On track', t.r9.status('pB').k === 'behind' && t.r9.status('pA').k === 'ok', t.r9.status('pB').k + ' ' + t.r9.status('pA').k);
    q('[data-tab=goals]').click(); await wait(60);
    const ids = [...doc.querySelectorAll('.goals-grid .goal-card')].map(c => c.dataset.id);
    ok('attention sort: the Behind goal comes first', ids[0] === 'pB', ids.join());
    ok('no script errors (4)', !errs.length, errs.join(' | '));
    dom.window.close();
  }

  // ---------- 5. Copy goal keeps the goal's settings: ongoing, second measure, times a week, sub-goal targets and weights ----------
  {
    const W = mkWorld(); let np = 0;
    W.projects.push({ id: 'pK', title: 'Habit with parts', theme: { primary: '#9c27b0' } });
    W.store.goal_pK = JSON.stringify({ ongoing: true, startDay: day(-10), measure: { type: 'count', total: 0, unit: 'pages', weekly: 50 }, measure2: { type: 'hours', total: 30, weekly: 3 }, log2: { [day(-1)]: 2 },
      weekTimes: { n: 3, title: 'Read', minutes: 30 }, area: 'Home',
      milestones: [{ id: 'k1', title: 'Part one', date: day(5), hours: 4, weight: 2 }, { id: 'k2', title: 'Part two', date: day(9), count: { total: 10, unit: 'pages', log: { [day(-1)]: 3 } }, weekTimes: { n: 2, title: 'Review' } }] });
    const dom = await boot(W); const w = dom.window, t = w.__gcTest; const errs = []; w.addEventListener('error', e => errs.push(e.message));
    const api = w.PluginAPI; api.addProject = async o => { np++; const id = 'new' + np; W.projects.push({ id, title: o.title, theme: {} }); return id; };
    const nid = await t.copyGoal('pK', 'Copy', false, false); await wait(80);
    const c = nid && JSON.parse(W.store['goal_' + nid] || '{}');
    ok('copy: the copy exists', !!c && !!c.measure, nid);
    ok('copy: an ongoing goal stays ongoing', c.ongoing === true, c.ongoing);
    ok('copy: the second measure (target, not its log) is copied', c.measure2 && c.measure2.type === 'hours' && c.measure2.total === 30 && c.measure2.weekly === 3 && !(c.log2 && Object.keys(c.log2).length), JSON.stringify([c.measure2, c.log2]));
    ok('copy: "times a week" is copied', c.weekTimes && c.weekTimes.n === 3 && c.weekTimes.title === 'Read', JSON.stringify(c.weekTimes));
    const k1 = (c.milestones || [])[0] || {}, k2 = (c.milestones || [])[1] || {};
    ok('copy: sub-goal hours target and weight are copied', k1.hours === 4 && k1.weight === 2, JSON.stringify(k1));
    ok('copy: sub-goal count target is copied without its log, and its times a week', k2.count && k2.count.total === 10 && k2.count.unit === 'pages' && !Object.keys(k2.count.log || {}).length && k2.weekTimes && k2.weekTimes.n === 2, JSON.stringify(k2));
    ok('no script errors (5)', !errs.length, errs.join(' | '));
    dom.window.close();
  }

  // ---------- 6. a junk "last review" day in old settings must not blank the Week review ----------
  {
    const W = mkWorld();
    W.store.settings = JSON.stringify({ weekStart: 1, lastReviewDay: 5, lastCloseDay: { x: 1 } });
    const dom = await boot(W); const w = dom.window, doc = w.document; const errs = []; w.addEventListener('error', e => errs.push(e.message));
    const q = s => doc.querySelector(s);
    let crash = '';
    try { q('[data-tab=review]').click(); await wait(80); } catch (e) { crash = e.message; }
    ok('Week review renders with a junk lastReviewDay', !crash && !!q('#view .wr') && !/NaN|Invalid Date/.test(q('#view').textContent), crash);
    ok('no script errors (6)', !errs.length, errs.join(' | '));
    dom.window.close();
  }

  // ---------- 7. Week review: the charts' header does not call Inbox time "on your goals" ----------
  {
    const W = mkWorld();
    W.tasks.push(T('g1', 'Goal work', { projectId: 'pT', timeSpentOnDay: { [day(0)]: 2 * H }, timeSpent: 2 * H }), T('i1', 'Inbox work', { projectId: 'INBOX_PROJECT', timeSpentOnDay: { [day(0)]: 0.5 * H }, timeSpent: 0.5 * H }));
    const dom = await boot(W); const w = dom.window, doc = w.document; const errs = []; w.addEventListener('error', e => errs.push(e.message));
    const q = s => doc.querySelector(s), txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
    q('[data-tab=review]').click(); await wait(80);
    ok('week report: 2h 30m worked, 2h on goals', /2h 30m ?worked · 2h on goals/.test(txt(q('.wr'))), txt(q('.wr')).slice(0, 200));
    const head = txt(q('.wc .tc-head'));
    ok('week charts header: never "2h 30m on your goals"', !/2h 30m on your goals/.test(head), head);
    ok('no script errors (7)', !errs.length, errs.join(' | '));
    dom.window.close();
  }

  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
