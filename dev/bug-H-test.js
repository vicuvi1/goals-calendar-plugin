// Bug hunt H: regression tests (dates that will come, old saved data, numbers). usage: node bug-H-test.js <index.html>
// Every block that depends on the date pins the clock (at: 'YYYY-MM-DD'), so this file gives the same result on any day.
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const H = 3600000;
const pad = n => String(n).padStart(2, '0');
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  got: ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
process.on('uncaughtException', e => { fail++; console.log('FAIL uncaught error: ' + e.message); });

// boots the plugin with the given data on a pinned day (o.at, noon); returns helpers. B.day(n) = that day + n.
async function boot(o) {
  const at = o.at || '2026-12-03', p0 = at.split('-').map(Number), base = new Date(p0[0], p0[1] - 1, p0[2], o.hour == null ? 12 : o.hour, 0, 0).getTime();
  const day = n => { const x = new Date(p0[0], p0[1] - 1, p0[2] + n, 12); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
  const mk = typeof o.data === 'function' ? o.data(day, base) : o;
  const tasks = mk.tasks || [], archived = mk.archived || [], projects = mk.projects || [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Exams', theme: {} }], store = mk.store || {};
  const saves = [], updates = [];
  const api = {
    getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => archived.map(t => ({ ...t })), getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: at, startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] == null ? null : store[k], persistDataSynced: async (s, k) => { saves.push(k); store[k] = s; },
    updateTask: async (id, u) => { updates.push([id, u]); const t = tasks.find(t => t.id === id); if (t) Object.assign(t, u); },
    addTask: async x => { const id = 'n' + tasks.length; tasks.push(T(id, x.title, { projectId: x.projectId, parentId: x.parentId, dueDay: x.dueDay || null, timeEstimate: x.timeEstimate || 0 })); return id; },
    addProject: async x => { const id = 'np' + projects.length; projects.push({ id, title: x.title, theme: {} }); return id; }, updateProject: async () => {}, deleteTask: async id => { const i = tasks.findIndex(t => t.id === id); if (i >= 0) tasks.splice(i, 1); },
    startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    const B0 = w.Date, t0 = B0.now(); // the pinned clock still ticks, so timers and "a moment later" work
    w.Date = class extends B0 { constructor(...a) { if (a.length) super(...a); else super(base + (B0.now() - t0)); } static now() { return base + (B0.now() - t0); } };
    w.PluginAPI = api; w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    if (o.before) o.before(w);
  } });
  const w = dom.window, doc = w.document, errs = [];
  w.addEventListener('error', e => errs.push(e.message)); w.addEventListener('unhandledrejection', e => errs.push(String(e.reason && e.reason.message || e.reason)));
  await wait(o.waitMs || 350);
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => { const e = typeof s === 'string' ? q(s) : s; return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const tab = async t => { (q('.tabs [data-tab=' + t + ']') || q('[data-tab=' + t + ']')).click(); await wait(40); };
  const openGoal = async pid => { await tab('goals'); const c = q('[data-act=open-goal][data-id="' + pid + '"]') || q('.goal-card[data-id="' + pid + '"]'); c.click(); await wait(80); };
  const errLog = () => { try { return JSON.parse(w.localStorage.getItem('gcErrLog') || '[]'); } catch (e) { return []; } };
  return { w, doc, q, qa, txt, tab, openGoal, errs, errLog, store, saves, updates, tasks, projects, api, day, base, G: w.__gcTest };
}

(async () => {
  // TESTS
  // ---------- 1. one-line add after a leap day: "29.2" / "29 feb" is not a date this year or next, so it is not moved to 1 March ----------
  {
    const B = await boot({ at: '2028-03-05' });
    const a = B.G.parseQuick('Read 29.2', null), b = B.G.parseQuick('Read 29 feb', null), c = B.G.parseQuick('Read 1.3', null), e = B.G.parseQuick('Read 28.2', null);
    ok('1 "29.2" typed after 29 Feb 2028 is not turned into 1 March 2029', a.day !== '2029-03-01' && a.day == null && /29\.2/.test(a.title), a);
    ok('1 "29 feb" the same', b.day !== '2029-03-01' && b.day == null && /29 feb/.test(b.title), b);
    ok('1 real dates still roll to next year ("1.3" → 2029-03-01, "28.2" → 2029-02-28)', c.day === '2029-03-01' && e.day === '2029-02-28', [c.day, e.day]);
    const B2 = await boot({ at: '2028-02-10' });
    ok('1 before the leap day it is 29 Feb 2028', B2.G.parseQuick('Read 29.2', null).day === '2028-02-29' && B2.G.parseQuick('Read 29 feb', null).day === '2028-02-29');
  }


  // ---------- 2. a sub-goal that repeats every month from the 31st stays at the month's end (it slid to the 28th after February) ----------
  {
    const mkStore = ms => ({ settings: JSON.stringify({ weekStart: 1 }), goal_p1: JSON.stringify({ deadline: '2027-12-31', startDay: '2027-01-01', milestones: ms, measure: { type: 'hours', total: 10 } }) });
    const dates = B => JSON.parse(B.store.goal_p1).milestones.map(m => m.date).sort();
    let B = await boot({ at: '2027-05-03', store: mkStore([{ id: 'm1', title: 'Mock test', date: '2027-01-31', repeat: { unit: 'm', n: 1 } }]) });
    ok('2 monthly from 31 Jan: 28 Feb, 31 Mar, 30 Apr, 31 May', dates(B).join(' ') === '2027-01-31 2027-02-28 2027-03-31 2027-04-30 2027-05-31', dates(B));
    B = await boot({ at: '2027-04-03', store: mkStore([{ id: 'm1', title: 'Mock test', date: '2027-01-30', repeat: { unit: 'm', n: 1 } }]) });
    ok('2 monthly from 30 Jan: 28 Feb, then the 30th again', dates(B).join(' ') === '2027-01-30 2027-02-28 2027-03-30 2027-04-30', dates(B));
    // a date the owner moved by hand is followed (the 20th is not a month end, so nothing is "put back")
    B = await boot({ at: '2027-04-03', store: mkStore([{ id: 'm1', title: 'Mock test', date: '2027-01-31', series: 'm1', done: '2027-01-31' }, { id: 'm2', title: 'Mock test', date: '2027-02-20', series: 'm1', repeat: { unit: 'm', n: 1 } }]) });
    ok('2 a date moved by hand is followed (20 Feb → 20 Mar, 20 Apr)', dates(B).join(' ') === '2027-01-31 2027-02-20 2027-03-20 2027-04-20', dates(B));
    // marking one done gives the next one the same way
    B = await boot({ at: '2027-02-10', store: mkStore([{ id: 'm1', title: 'Mock test', date: '2027-01-31', series: 'm1', done: '2027-01-31' }, { id: 'm2', title: 'Mock test', date: '2027-02-28', series: 'm1', repeat: { unit: 'm', n: 1 } }]) });
    await B.openGoal('p1'); B.q('[data-act=ms-done][data-id=m2]').click(); await wait(200);
    ok('2 marking the 28 Feb one done adds 31 Mar', dates(B).join(' ') === '2027-01-31 2027-02-28 2027-03-31', dates(B));
    ok('2 no errors', !B.errs.length, B.errs);
  }

  // ---------- 3. the yearly tidy-up line still shows when the saved "last tidy" day is not a day (old or damaged settings) ----------
  {
    const mk = set => ({ at: '2026-12-03', projects: [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Exams', theme: {} }, { id: 'p2', title: 'Quiet', theme: {} }],
      tasks: [T('a', 'A', { dueDay: '2026-12-04' })], store: { settings: JSON.stringify(Object.assign({ weekStart: 1 }, set)), goal_p1: JSON.stringify({ deadline: '2027-03-01' }), goal_p2: JSON.stringify({}) } });
    for (const [name, set] of [['a number', { tidyLast: 20251203 }], ['a word', { tidyLast: 'last year' }], ['"keep" with a number', { tidyKeep: { p2: 5 } }]]) {
      const B = await boot(mk(set)); await B.tab('goals');
      ok('3 tidy-up line shows, "last tidy" is ' + name, !!B.q('.r6-tidy') && !B.errs.length && !B.errLog().length, [B.errs, B.errLog().map(e => e.msg || e.m || e)]);
    }
    const B = await boot(mk({ tidyLast: '2026-06-01' })); await B.tab('goals');
    ok('3 a real day less than a year ago still hides it', !B.q('.r6-tidy'));
  }

  // ---------- 4. "Save as template" and "Colour and icon" open for a goal whose name is missing or whose colour is not text ----------
  {
    const B = await boot({ at: '2026-12-03', projects: [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: null, theme: { primary: 123456 } }],
      tasks: [T('a', 'A', { dueDay: '2026-12-04' })], store: { settings: JSON.stringify({ weekStart: 1 }), goal_p1: JSON.stringify({ deadline: '2027-03-01' }) } });
    await B.tab('goals');
    const act = async a => { const b = B.doc.createElement('button'); b.dataset.act = a; b.dataset.id = 'p1'; B.q('#view').appendChild(b); b.click(); await wait(80); b.remove(); };
    const closeAll = async () => { const x = B.q('.modal [data-x]'); if (x) x.click(); await wait(40); };
    await act('tpl-save');
    ok('4 "Save as template" opens for a goal without a name', !!B.q('#tp-name') && B.q('#tp-name').value === '' && !B.errs.length, B.errs);
    await closeAll();
    await act('goal-look');
    ok('4 "Colour and icon" opens when the saved colour is not text (it shows the default colour)', !!B.q('#ci-custom') && B.q('#ci-custom').value === '#607d8b' && !B.errs.length, B.errs);
    ok('4 nothing in the error log', !B.errLog().length, B.errLog().length);
    ok('4 the app gets a colour it can use', (() => { const c = JSON.parse(B.w.localStorage.getItem('gcHostData')).progress.p1.color; return typeof c === 'string' && /^#/.test(c); })());
  }

  // ---------- 5. sub-goals that are done are not sent to the app's planner as dates still to come ----------
  {
    const B = await boot({ at: '2026-12-03', tasks: [T('a', 'A', { dueDay: '2026-12-04' })], store: { settings: JSON.stringify({ weekStart: 1 }),
      goal_p1: JSON.stringify({ deadline: '2027-03-01', milestones: [{ id: 'm1', title: 'Done one', date: '2026-12-10', done: '2026-12-01' }, { id: 'm2', title: 'Open one', date: '2026-12-12' }, { id: 'm3', title: 'Old done', date: '2026-12-14', done: true }] }) } });
    const mk = () => JSON.parse(B.w.localStorage.getItem('gcHostData')).markers;
    ok('5 the open sub-goal and the deadline are sent', (mk()['2026-12-12'] || []).length === 1 && (mk()['2027-03-01'] || []).length === 1, mk());
    ok('5 the done sub-goals are left out (also one saved as done by a very old version)', !mk()['2026-12-10'] && !mk()['2026-12-14'], Object.keys(mk()));
  }

  // ---------- 6. deleting a sub-goal while the data cannot be saved leaves it on the page (it vanished until the next reload) ----------
  {
    const B = await boot({ at: '2026-12-03', tasks: [T('a', 'A', { dueDay: '2026-12-04' }), T('b', 'B', { dueDay: '2026-12-05' })], store: { settings: JSON.stringify({ weekStart: 1 }),
      goal_p1: JSON.stringify({ deadline: '2027-03-01', milestones: [{ id: 'm1', title: 'Part one', date: '2026-12-10' }, { id: 'm2', title: 'Part two', date: '2026-12-20' }], taskMs: { a: 'm1' } }) } });
    await B.openGoal('p1');
    const load = B.api.loadSyncedData; B.api.loadSyncedData = async () => { throw new Error('app busy'); };
    try { await B.G.r20.reloadData(); } catch (e) { /* the failed read is the point: saves are off now */ } await wait(150);
    const del = B.q('[data-act=ms-del][data-id=m1]') || (() => { const b = B.doc.createElement('button'); b.dataset.act = 'ms-del'; b.dataset.id = 'm1'; B.q('#view').appendChild(b); return b; })();
    del.click(); await wait(150);
    ok('6 nothing was saved', !B.saves.includes('goal_p1') && JSON.parse(B.store.goal_p1).milestones.length === 2, B.saves);
    B.api.loadSyncedData = load;
    await B.tab('today'); await B.openGoal('p1');
    ok('6 the sub-goal is still on the goal page', B.qa('[data-act=ms-done][data-id=m1]').length > 0, B.txt('#view').slice(0, 200));
    // the next save of this goal must not write the half-done delete
    await B.G.r20.reloadData(); await wait(200);
    await B.openGoal('p1'); const d2 = B.q('[data-act=ms-done][data-id=m2]'); if (d2) d2.click(); await wait(200);
    const sv = JSON.parse(B.store.goal_p1);
    ok('6 after the data is back, the sub-goal and its task link are still saved', sv.milestones.some(m => m.id === 'm1') && sv.taskMs.a === 'm1', sv);
  }

  // ---------- 7. a goal counted in "steps" (tasks plus sub-goals without tasks) says "steps" in the status explanation too ----------
  {
    const mk = ms => ({ at: '2026-12-03', tasks: [T('a', 'A', { dueDay: '2026-12-04' }), T('b', 'B', { dueDay: '2026-12-05' })], store: { settings: JSON.stringify({ weekStart: 1 }),
      goal_p1: JSON.stringify({ deadline: '2027-03-01', startDay: '2026-11-01', measure: { type: 'tasks' }, milestones: ms }) } });
    let B = await boot(mk([{ id: 'm1', title: 'Part one', date: '2026-12-20' }])); await B.tab('goals');
    const card = B.txt('.goal-card[data-id=p1], [data-act=open-goal][data-id=p1]'), num = B.G.r9.num('p1');
    ok('7 the goal card counts 3 steps', /0 \/ 3 steps/.test(card), card.slice(0, 200));
    ok('7 the status explanation says "3 steps", not "3 tasks"', /Needs 3 steps more/.test(num) && !/tasks/.test(num), num);
    B = await boot(mk([])); await B.tab('goals');
    ok('7 without such sub-goals it stays "tasks"', /Needs 2 tasks more/.test(B.G.r9.num('p1')), B.G.r9.num('p1'));
  }

  // ---------- 8. old data: a task that is done but has no day it was done on (and a sub-goal saved as done without a day) ----------
  // It counts in the goal's total (it IS done), and in no week: there is no day to put it on, and "today" or "this week"
  // would show work that was not done then. This block keeps both halves of that rule in place.
  {
    const B = await boot({ at: '2026-12-03', tasks: [T('a', 'A', { isDone: true }), T('b', 'B', { isDone: true, doneOn: new Date(2026, 11, 2, 12).getTime() }), T('c', 'C', { dueDay: '2026-12-05' })],
      store: { settings: JSON.stringify({ weekStart: 1 }), goal_p1: JSON.stringify({ deadline: '2027-03-01', startDay: '2026-11-01', measure: { type: 'tasks' }, milestones: [{ id: 'm1', title: 'Old part', date: '2026-11-20', done: true }] }) } });
    const st = B.G.r4.status('p1');
    ok('8 the total counts them: 3 of 4 steps done', st.value === 3 && st.total === 4, [st.value, st.total]);
    ok('8 this week counts only the task with a day (1), never more than the total', st.weekVal === 1 && st.weekVal <= st.value, st.weekVal);
    ok('8 no errors', !B.errs.length && !B.errLog().length, B.errs);
  }

  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
