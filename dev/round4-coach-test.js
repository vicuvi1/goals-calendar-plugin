// Checks round 4 (Telegram coach): the counts-only summary in localStorage 'gcHostData' has the new number fields,
// never a name, and the Week review shows the coach check-ins from 'gcCoachCheckins' as one small line.
// usage: node round4-coach-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
// week starts on Monday (weekStart 1): how many days back is Monday?
const back = (d.getDay() + 6) % 7, monday = day(-back);
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const aDays = { [day(0)]: 1 * H, [day(-1)]: 0.5 * H, [day(-9)]: 2 * H };
const tasks = [
  T('a', 'SECRET task one', { dueDay: day(0), timeEstimate: 2 * H, timeSpentOnDay: aDays, timeSpent: 3.5 * H }),
  T('b', 'SECRET task two', { dueDay: day(-2), timeEstimate: H, projectId: 'p2' }),
  T('c', 'SECRET task three', { dueDay: day(0), projectId: 'p2' }),
  T('f', 'SECRET parked work', { projectId: 'p3', timeSpentOnDay: { [day(0)]: 5 * H }, timeSpent: 5 * H }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'SECRET goal A', theme: {} }, { id: 'p2', title: 'SECRET goal B', theme: {} }, { id: 'p3', title: 'SECRET parked goal', theme: {} }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(5), startDay: day(-20), milestones: [{ id: 'm1', title: 'SECRET sub', date: day(2) }, { id: 'm0', title: 'SECRET done sub', date: day(1), done: true }], measure: { type: 'hours', total: 40, weekly: 6 } }),
  goal_p2: JSON.stringify({ deadline: day(20), startDay: day(-10), milestones: [], measure: { type: 'tasks' } }),
  goal_p3: JSON.stringify({ deadline: day(1), paused: true, milestones: [{ id: 'm3', title: 'SECRET parked sub', date: day(0) }], measure: { type: 'hours', total: 10, weekly: 10 } }),
};
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.print = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  await wait(400);
  const host = JSON.parse(w.localStorage.getItem('gcHostData') || '{}'), s = host.summary || {};
  const weekH = Object.keys(aDays).filter(k => k >= monday && k <= day(0)).reduce((a, k) => a + aDays[k], 0) / H;
  ok('hoursWeek = hours recorded this week (parked goal left out), 1 decimal', s.hoursWeek === Math.round(weekH * 10) / 10, JSON.stringify(s));
  ok('targetWeekH = weekly targets of active hour goals (parked left out)', s.targetWeekH === 6, s.targetWeekH);
  ok('nearestDeadlineDays = 5 (parked goal\'s deadline left out)', s.nearestDeadlineDays === 5, s.nearestDeadlineDays);
  ok('nearestSubDays = 2 (done and parked sub-goals left out)', s.nearestSubDays === 2, s.nearestSubDays);
  ok('idleDays = 0 (worked today)', s.idleDays === 0, s.idleDays);
  const behind = ['p1', 'p2', 'p3'].filter(p => /^(behind|off)$/.test(w.__gcTest.r9.status(p).k)).length; // round 9 A1: Behind or Off course
  ok('behindCount matches the goals marked behind', s.behindCount === behind && behind >= 1, s.behindCount + ' vs ' + behind);
  ok('openToday = open tasks planned for today', typeof s.openToday === 'number' && s.openToday >= 2, s.openToday);
  ok('todayLeftMin = limit 180 - 60 recorded = 120', s.todayLeftMin === 120, s.todayLeftMin);
  ok('daysWorkedWeek counts days with work this week', s.daysWorkedWeek === Object.keys(aDays).filter(k => k >= monday && k <= day(0)).length, s.daysWorkedWeek);
  ok('dayOff and subSoon still there', s.dayOff === false && typeof s.subSoon === 'number');
  const allowed = ['day', 'dueToday', 'overdue', 'workedToday', 'lastReviewDay', 'subSoon', 'dayOff', 'hoursWeek', 'targetWeekH', 'nearestDeadlineDays', 'nearestSubDays', 'idleDays', 'behindCount', 'openToday', 'todayLeftMin', 'daysWorkedWeek', 'weekStart', 'reviewWd', 'planNeed' /* r8 Part P: a count for the Planner dot */, 'nextTask' /* round 14 D1/D4: { id, minutes } only, never a title; the app's coach whitelist drops it */];
  ok('summary has only known fields', Object.keys(s).every(k => allowed.includes(k)), Object.keys(s).join());
  ok('summary values are numbers, booleans, null or dates only', Object.entries(s).every(([k, v]) => (k === 'nextTask' && (v === null || (Object.keys(v).join() === 'id,minutes' && typeof v.minutes === 'number' && typeof v.id === 'string'))) || typeof v === 'number' || typeof v === 'boolean' || v === null || (typeof v === 'string' && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v)))));
  ok('no name in the summary', !JSON.stringify(s).includes('SECRET'));
  // idle: a fresh boot where the last work was 4 days ago
  {
    const t2 = tasks.map(t => ({ ...t, timeSpentOnDay: t.id === 'a' ? { [day(-4)]: H } : t.id === 'f' ? {} : t.timeSpentOnDay }));
    const dom2 = new JSDOM(html, { url: 'http://localhost:8001/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(x) { x.PluginAPI = { ...api, getTasks: async () => t2.map(t => ({ ...t })) }; x.scrollTo = () => {}; x.print = () => {}; } });
    await wait(400);
    const s2 = JSON.parse(dom2.window.localStorage.getItem('gcHostData') || '{}').summary || {};
    ok('idleDays = 4 when the last work was 4 days ago', s2.idleDays === 4, s2.idleDays);
    ok('todayLeftMin = 180 with nothing today', s2.todayLeftMin === 180, s2.todayLeftMin);
    dom2.window.close();
  }
  // k4: check-ins line in the Week review
  const ci = { [day(0)]: 'yes', [day(-40)]: 'no', bogus: 'yes', [day(-1)]: 'constructor' };
  if (back >= 1) ci[day(-1)] = 'partly';
  w.localStorage.setItem('gcCoachCheckins', JSON.stringify(ci));
  doc.querySelector('[data-tab=review]').click(); await wait(80);
  const line = doc.querySelector('.coach-ci');
  ok('Week review shows the coach check-ins of this week', !!line && line.textContent === 'Coach check-ins: 1 yes · ' + (back >= 1 ? 1 : 0) + ' partly · 0 no', line && line.textContent);
  w.localStorage.removeItem('gcCoachCheckins');
  doc.querySelector('[data-tab=today]').click(); await wait(40); doc.querySelector('[data-tab=review]').click(); await wait(80);
  ok('no line without check-ins', !doc.querySelector('.coach-ci'));
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
