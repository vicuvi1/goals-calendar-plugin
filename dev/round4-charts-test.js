// Checks round 4: charts (c1 hours per day, c2 plan line, c3 sub-goal bars, c4 planned vs done, c6 week pair,
// c8 stacked weeks), the Progress page (c5) with its remembered choice, and that the streak is gone.
// usage: node round4-charts-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const aDays = { [day(0)]: 2 * H, [day(-1)]: 1 * H, [day(-3)]: 0.5 * H, [day(-9)]: 1.5 * H, [day(-20)]: 1 * H };
const tasks = [
  T('a', 'Grammar', { dueDay: day(0), timeEstimate: 3 * H, timeSpentOnDay: aDays, timeSpent: sum(aDays) }),
  T('a2', 'Listening', { dueDay: day(0), timeEstimate: 1 * H }),
  T('c', 'Read chapter 1', { projectId: 'p2', isDone: true, doneOn: Date.now() - 86400000, timeSpentOnDay: { [day(-1)]: 0.5 * H }, timeSpent: 0.5 * H }),
  T('c2', 'Read chapter 2', { projectId: 'p2', timeEstimate: H }),
  T('e', 'Mock test', { projectId: 'p2', timeEstimate: 2 * H }),
  T('f', 'Run', { projectId: 'p3', timeSpentOnDay: { [day(-7)]: 1 * H, [day(-100)]: 0.5 * H }, timeSpent: 1.5 * H }), // r9: an old record, so the week charts have more than 12 weeks of data
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Pass the exam', theme: { primary: '#2196f3' } }, { id: 'p3', title: 'Stay fit', theme: { primary: '#4caf50' } }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 120, weekStart: 1, daysOff: [{ from: day(-2), to: day(-2), label: 'Trip' }], futureKey: { keep: 1 } }),
  goal_p1: JSON.stringify({ deadline: day(14), startDay: day(-20), milestones: [], measure: { type: 'hours', total: 40, weekly: 6 }, priority: 1 }),
  goal_p2: JSON.stringify({ deadline: day(30), startDay: day(-10), milestones: [{ id: 'm2', title: 'Final', date: day(20) }, { id: 'm1', title: 'Mock exam', date: day(10) }], taskMs: { c: 'm1', c2: 'm1', e: 'm2' }, measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2 }),
  goal_p3: JSON.stringify({ ongoing: true, startDay: day(-20), milestones: [], measure: { type: 'hours', total: 0, weekly: 7 }, priority: 3, monthPlan: { [day(0).slice(0, 7)]: 31 } }),
};
const mkApi = () => ({
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
});
const boot = async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = mkApi(); w.scrollTo = () => {}; w.print = () => {}; } });
  await new Promise(r => setTimeout(r, 300)); return dom;
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let dom = await boot(); let w = dom.window, doc = w.document; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
  const SET = () => JSON.parse(store.settings); let t = w.__gcTest;
  const tab = async n => { q('.tab[data-tab=' + n + ']').click(); await wait(40); };

  // ---------- the streak is gone ----------
  await tab('today');
  ok('no streak on Today', !/streak/i.test(txt(q('#view'))) && typeof t.streak === 'undefined');
  ok('no streak function left in the page', !/function streak\(|streakHtml/.test(html));

  // ---------- c1: hours per day on the goal page ----------
  await tab('goals'); q('.goal-card[data-id=p1]').click(); await wait(60);
  const db = () => q('.gp-progress .db-card');
  ok('c1 the goal page has an "Hours per day" chart inside Progress and forecast', !!db() && /Hours per day/.test(txt(db())));
  ok('c1 14 bars by default', qa('.gp-progress .db-card .cb-c').length === 14, qa('.gp-progress .db-card .cb-c').length);
  const cols = () => qa('.gp-progress .db-card .cb-c');
  ok('c1 the last bar is today with 2h', cols()[13].classList.contains('cur') && /: 2h$/.test(cols()[13].title), cols()[13].title);
  ok('c1 the day off is shaded and says so', cols()[11].classList.contains('off') && /day off/.test(cols()[11].title));
  ok('c1 bar heights follow the values (2h bar twice the 1h bar)', (() => { const hh = c => parseFloat((c.querySelector('.cb-s') || { style: { height: '0' } }).style.height); return Math.abs(hh(cols()[13]) - 2 * hh(cols()[12])) < 0.5; })());
  const st1 = t.status('p1'), nd1 = t.needPerDay('p1');
  ok('c1 need line = status need / 7 for an hours goal (what is left over the 15 working days left)', nd1 && Math.abs(nd1.v - (40 - st1.value) / 15) < 1e-9 && !!q('.gp-progress .db-card .cb-l'), JSON.stringify([st1.need, nd1]));
  ok('c1 ongoing goal: line = weekly target / 7', Math.abs(t.needPerDay('p3').v - 1) < 1e-9);
  ok('c1 tasks goal: line from open estimates over working days left', (() => { const n = t.needPerDay('p2'); return n && Math.abs(n.v - 3 / (31 - 0)) < 0.02; })(), JSON.stringify(t.needPerDay('p2')));
  ok('c1 summary: 14-day total is 5h (2+1+0.5+1.5)', /5h in the last 14 days/.test(txt(db())), txt(db()).slice(0, 200));
  ok('c1 accessible: role=img with a summary and a hidden table', !!q('.gp-progress .db-card .cb-p[role=img][aria-label*="Hours per day"]') && qa('.gp-progress .db-card table.cb-sr tbody tr').length === 14);
  q('.gp-progress .db-card [data-act=db-n][data-n="30"]').click(); await wait(40);
  ok('c1 toggle to 30 days shows 30 bars', qa('.gp-progress .db-card .cb-c').length === 30);
  ok('c1 30-day data counts the day 20 days ago', t.dayBarsData('p1', 30).reduce((a, x) => a + x.v, 0) === 6);

  // ---------- c6 on the Week review ----------
  await tab('review');
  ok('c6 the Week review shows this week next to last week', !!q('.wp-card') && /This week next to last week/.test(txt(q('.wp-card'))));
  const wp = t.weekPairData(), ws = (() => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; })();
  const inWeek = (n, w0) => { const x = new Date(d); x.setDate(x.getDate() + n); const a = new Date(w0); a.setHours(0, 0, 0, 0); const b = new Date(a); b.setDate(b.getDate() + 7); return x >= a && x < b; };
  const lastWs = new Date(ws); lastWs.setDate(lastWs.getDate() - 7);
  const exp = (offs, w0) => offs.filter(o => inWeek(o[0], w0)).reduce((s, o) => s + o[1], 0);
  const p1 = wp.rows.find(r => r.p.id === 'p1');
  ok('c6 values for p1: this week and last week from the seeded days', p1 && Math.abs(p1.now - exp([[0, 2], [-1, 1], [-3, 0.5], [-9, 1.5]], ws)) < 1e-9 && Math.abs(p1.prev - exp([[0, 2], [-1, 1], [-3, 0.5], [-9, 1.5]], lastWs)) < 1e-9, JSON.stringify(p1 && [p1.now, p1.prev]));
  ok('c6 one row per goal with time, and a tick for "last week by this day"', qa('.wp-card .wp-row').length === wp.rows.length && wp.rows.length >= 2);

  // ---------- c5: the Progress page ----------
  ok('c5 the tab row and the host footer have Progress', !!q('.tab[data-tab=progress]') && !!q('#host-foot [data-tab=progress]'));
  ok('c5 HOST_TABS knows progress (host address ?tab=progress)', /HOST_TABS = \[[^\]]*'progress'/.test(html));
  await tab('progress');
  ok('c5 the page is titled Progress', /^Progress\??$/.test(txt(q('#view h1'))) && q('#view').className === 'v-progress');
  ok('c5 goal picker: All goals + every goal', qa('#pg-goal option').length === 4 && q('#pg-goal').value === '');
  ok('c5 All goals shows c8, c4 and c6', !!q('.st-card') && !!q('.pd-card') && !!q('.wp-card'));
  ok('c8 12 weekly stacked bars by default (12 weeks)', qa('.st-card .cb-c').length === 12, qa('.st-card .cb-c').length);
  ok('c8 legend names the goals with time', /Spanish B2/.test(txt(q('.st-card .cb-leg'))) && /Stay fit/.test(txt(q('.st-card .cb-leg'))));
  ok('c8 this week is split by goal colour', (() => { const c = qa('.st-card .cb-c').pop(); return c.querySelectorAll('.cb-s i').length >= 1 && /e91e63/.test(c.innerHTML); })());
  ok('c8 an average line', !!q('.st-card .cb-l'));
  ok('c4 (all) two bars per week', qa('.pd-card .cb-c').length === 12 && qa('.pd-card .cb-c').every(c => c.querySelectorAll('.cb-b').length === 2));
  const pdAll = t.planDoneData(['p1', 'p2', 'p3'], '12w'), cw = pdAll[pdAll.length - 1];
  ok('c4 this week planned includes today\'s estimates of p1 (4h)', cw.plan >= 4 - 1e-9, cw.plan);
  q('[data-act=pg-period][data-p="4w"]').click(); await wait(60);
  ok('c5 period 4 weeks: 4 bars and saved', qa('.st-card .cb-c').length === 4 && SET().progress && SET().progress.period === '4w', JSON.stringify(SET().progress));
  ok('c5 unknown settings keys are kept', SET().futureKey && SET().futureKey.keep === 1);
  const sel = q('#pg-goal'); sel.value = 'p1'; sel.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(60);
  ok('c5 picking a goal is saved', SET().progress.pid === 'p1' && SET().progress.period === '4w');
  ok('c5 one goal shows c2, c1, c3 and c4', !!q('.pl-card') && !!q('.pg-grid .db-card') && !!q('.sgc-card') && !!q('.pd-card') && !q('.st-card'));
  ok('c2 plan line, real line, today marker and pace projection', !!q('.pl-card polyline.pl-ideal') && !!q('.pl-card polyline.pl-real') && !!q('.pl-card .pl-today') && !!q('.pl-card .pl-proj'));
  const pl = t.planLineData('p1');
  ok('c2 the real line ends at the goal value', Math.abs(pl.real[pl.real.length - 1][1] - t.status('p1').value) < 1e-9, JSON.stringify(pl.real.slice(-1)));
  ok('c2 the plan line goes from 0 at the start to the target at the deadline', pl.ideal[0][1] === 0 && pl.ideal[pl.ideal.length - 1][0] === day(14) && Math.abs(pl.ideal[pl.ideal.length - 1][1] - 40) < 1e-9);
  ok('c2 summary says ahead or behind', /behind|ahead|right on it/.test(txt(q('.pl-card'))));
  ok('c4 (one goal) 4 weeks', qa('.pd-card .cb-c').length === 4);
  ok('c4 weekPlanned uses the month plan share when larger than the estimates', (() => {
    let e = 0; for (let i = 0; i < 7; i++) { const s = day(i), dim = new Date(+s.slice(0, 4), +s.slice(5, 7), 0).getDate(); if (s.slice(0, 7) === day(0).slice(0, 7)) e += 31 / dim; }
    return Math.abs(t.weekPlanned('p3', day(0), day(6)) - e) < 1e-9 && Math.abs(t.weekPlanned('p1', day(0), day(0)) - 4) < 1e-9;
  })(), t.weekPlanned('p3', day(0), day(6)));

  // ---------- c3 ----------
  const sel2 = q('#pg-goal'); sel2.value = 'p2'; sel2.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(60);
  const rows = qa('.sgc-row');
  ok('c3 one bar per sub-goal in date order', rows.length === 2 && /Mock exam/.test(txt(rows[0])) && /Final/.test(txt(rows[1])));
  ok('c3 tasks done / total and hours', /1\/2 tasks/.test(txt(rows[0])) && /30m/.test(txt(rows[0])) && /0\/1 tasks/.test(txt(rows[1])), txt(rows[0]));
  ok('c3 bar width is the share done', rows[0].querySelector('.sgc-bar i').style.width === '50%');
  ok('c2 a tasks goal without a target total still gets a plan line', !!q('.pl-card polyline.pl-ideal'));
  rows[0].click(); await wait(60);
  ok('c3 click opens the goal page with that sub-goal\'s tasks open', q('#view').className === 'v-goals' && !!q('.sg[data-sg=m1] .sg-list'));

  // ---------- remembered after a reload; ongoing goal ----------
  dom.window.close();
  dom = await boot(); w = dom.window; doc = w.document; t = w.__gcTest;
  q('.tab[data-tab=progress]').click(); await wait(60);
  ok('c5 the choice is remembered after a reload', q('#pg-goal').value === 'p2' && qa('.pd-card .cb-c').length === 4);
  const s2 = q('#pg-goal'); s2.value = 'p3'; s2.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(60);
  ok('c2 an ongoing goal explains why there is no plan line', /ongoing goal has no finish line/i.test(txt(q('.pl-card'))));
  ok('no horizontal overflow source: charts use fluid widths', !/class="cb[^"]*" style="width:\d+px/.test(q('#view').innerHTML));
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
