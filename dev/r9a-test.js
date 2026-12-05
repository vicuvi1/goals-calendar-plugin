// Round 9 A: one status everywhere (r9Status), the number behind it (badge popover), the Goals attention line,
// calm goal cards, Today with deadlines only (one merged list), Day menu, quiet weekly line, "I have time…",
// the quarter advice with "Got it", short names published for the app, one rule for planned minutes.
// usage: node r9a-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'gOk', tagIds: [], subTaskIds: [], created: 1 }, o);
const spread = (from, to, h) => { const o = {}; for (let i = from; i <= to; i++) o[day(i)] = h * H; return o; };
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const okT = spread(-13, 0, 6 / 14), riskT = spread(-27, 0, 10 / 28), noT = { [day(-20)]: H }, overT = { [day(-10)]: 2 * H }, gapT = { [day(-1)]: 10 * H };
const tasks = [
  T('ok1', 'Ok work', { timeSpent: sum(okT), timeSpentOnDay: okT, dueDay: day(1), timeEstimate: 90 * 60000 }),
  T('ok2', 'Ok more', { dueDay: day(1), timeEstimate: 30 * 60000, timeSpent: 10 * 60000 }),
  T('ok3', 'Ok done', { dueDay: day(1), timeEstimate: 20 * 60000, isDone: true, doneOn: Date.now() }),
  T('r1', 'Risk work', { projectId: 'gRisk', timeSpent: sum(riskT), timeSpentOnDay: riskT, dueDay: day(3) }),
  T('n1', 'No work', { projectId: 'gNo', timeSpent: H, timeSpentOnDay: noT, dueDay: day(2) }),
  T('o1', 'Over work', { projectId: 'gOver', timeSpent: 2 * H, timeSpentOnDay: overT }),
  T('d1', 'Overdue task', { projectId: 'gOd', dueDay: day(-1) }), T('d2', 'Done task', { projectId: 'gOd', isDone: true, doneOn: Date.now() - 86400000 }),
  T('d3', 'Later task', { projectId: 'gOd', dueDay: day(5) }),
  T('g1', 'Gap work', { projectId: 'gGap', timeSpent: 10 * H, timeSpentOnDay: gapT, dueDay: day(1) }),
  T('s1', 'Fresh task', { projectId: 'gNew', dueDay: day(0), timeEstimate: 45 * 60000 }),
];
const P = (id, title) => ({ id, title, theme: { primary: '#3f51b5' } });
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, P('gOk', 'Ok goal'), P('gRisk', 'Risk goal'), P('gNo', 'Slow goal'), P('gOver', 'Late goal'), P('gOd', 'Overdue goal'),
  P('gGap', 'Gap goal'), P('gNew', 'Fresh goal'), P('gPlan', 'Future goal'), P('gReach', 'Reached goal'), P('gOngo', 'Ongoing goal'), P('gDone', 'Done goal'), P('gPause', 'Paused goal')];
const hrs = (total, o) => JSON.stringify(Object.assign({ milestones: [], measure: { type: 'hours', total, weekly: 0 }, priority: 2 }, o));
const store = {
  settings: JSON.stringify({ dayLimits: [600, 600, 600, 600, 600, 600, 600], weekStart: 1, lastReviewDay: day(-8) }),
  goal_gOk: hrs(10, { startDay: day(-14), deadline: day(14), short: 'OK', milestones: [{ id: 'm1', title: 'Examen AM', date: day(3) }, { id: 'm2', title: 'Old quiz', date: day(-2) }, { id: 'm3', title: 'Far step', date: day(9) }] }),
  goal_gRisk: hrs(16, { startDay: day(-28), deadline: day(14) }),
  goal_gNo: hrs(100, { startDay: day(-30), deadline: day(30) }),
  goal_gOver: hrs(10, { startDay: day(-30), deadline: day(-2) }),
  goal_gOd: JSON.stringify({ startDay: day(-3), deadline: day(30), milestones: [], measure: { type: 'tasks', total: 0 }, priority: 2 }),
  goal_gGap: hrs(100, { startDay: day(-5), deadline: day(5) }),
  goal_gNew: hrs(10, { startDay: day(-3), deadline: day(40) }),
  goal_gPlan: hrs(10, { startDay: day(5), deadline: day(40) }),
  goal_gReach: JSON.stringify({ startDay: day(-10), deadline: day(10), milestones: [], measure: { type: 'count', total: 5, unit: 'calls' }, log: { [day(-1)]: 5 }, priority: 2 }),
  goal_gOngo: JSON.stringify({ startDay: day(-10), ongoing: true, milestones: [], measure: { type: 'count', total: 0, unit: 'runs', weekly: 3 }, log: { [day(0)]: 3 }, priority: 3 }), // r11 G4: the weekly target is met, so On track on any weekday
  goal_gDone: hrs(10, { startDay: day(-60), deadline: day(-5), completed: true, completedOn: day(-6) }),
  goal_gPause: hrs(10, { startDay: day(-60), deadline: day(20), paused: true }),
};
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id), u); }, addTask: async () => 'x', startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  await wait(500);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const R = w.__gcTest.r9, G = k => JSON.parse(store[k]), SET = () => JSON.parse(store.settings);
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));

  // ---------- A1: the status rule, one case each ----------
  const st = pid => R.status(pid);
  const want = { gDone: 'Done', gPause: 'Paused', gPlan: 'Not started', gOver: 'Off course', gNo: 'Off course', gNew: 'Not started', gReach: 'On track', gOngo: 'On track', gRisk: 'Behind', gOd: 'Behind', gGap: 'Behind', gOk: 'On track' };
  const why = { gDone: 'completed', gPause: 'paused', gPlan: 'start day ahead', gOver: 'deadline passed', gNo: 'forecast says no', gNew: 'nothing recorded yet', gReach: 'target reached', gOngo: 'ongoing goal', gRisk: 'forecast says at risk', gOd: 'a task is overdue', gGap: 'more than 10% under the pace', gOk: 'everything fine' };
  Object.keys(want).forEach(pid => ok('A1 ' + why[pid] + ' → ' + want[pid], st(pid).label === want[pid], pid + ': ' + JSON.stringify(st(pid)) + ' fc=' + JSON.stringify(w.__gcTest.status(pid).fc)));
  ok('A1 "Too early to tell" is never a status', Object.keys(want).every(pid => !/early/i.test(st(pid).label)));

  // ---------- A2 + G2 on Goals ----------
  q('.tab[data-tab=goals]').click(); await wait(60);
  const card = pid => q('.goal-card[data-id=' + pid + ']');
  ok('A1 every card badge uses the same word', Object.keys(want).filter(pid => card(pid)).every(pid => txt(card(pid).querySelector('.badge')) === want[pid]), Object.keys(want).map(pid => card(pid) ? pid + ':' + txt(card(pid).querySelector('.badge')) : pid + ':-').join(' '));
  ok('A2 no counter chips', !q('.tiles'));
  ok('A2 one short attention line: "3 behind · 2 off course"', txt(q('.r9-attn')) === '3 behind · 2 off course', txt(q('.r9-attn')));
  ok('G2 calm cards: at most one warning each, buttons Goal completed / More in one row (round 12: the card opens the goal)', qa('.r9-card').length >= 8 && qa('.r9-card').every(c => c.querySelectorAll('.r9-warn').length <= 1 && ['goal-done', 'goal-menu'].every(a => c.querySelector('.r9-acts [data-act=' + a + ']')) || c.querySelector('[data-act=toggle-complete]')));
  ok('G2 the card shows the next sub-goal when it comes before the deadline', /Examen AM in 3 days/.test(txt(card('gOk').querySelector('.gc-days'))), txt(card('gOk').querySelector('.gc-days')));
  ok('G3 no "last 8 weeks" chart before 2 weeks have data', !card('gGap').querySelector('.hist') && !card('gNew').querySelector('.hist'));

  // ---------- A3: the number behind the badge ----------
  card('gOk').querySelector('.badge').click(); await wait(30);
  ok('A3 badge click opens a popover with the number', /^Needs 3\.8 h more by .+; you do about 2\.8 h a week\.$/.test(txt(q('.pop .r9-pn'))), txt(q('.pop')));
  ok('A3 On track has no fix button', !q('.pop [data-r9=fix]'));
  fire(doc.body, 'mousedown'); await wait(20);
  card('gRisk').querySelector('.badge').click(); await wait(30);
  ok('A3 Behind: number plus the weekly need', /Needs .* more by .*; you do about 2\.5 h a week\. That is .* a week from now on\./.test(txt(q('.pop'))), txt(q('.pop')));
  q('.pop [data-r9=fix]').click(); await wait(40);
  ok('A3 "Get back on course" opens the existing recover dialog', /Get back on course/.test(txt(q('#modal-root h3'))));
  q('#modal-root [data-x]').click(); await wait(20);
  ok('A3 badge is keyboard reachable (a button)', card('gOk').querySelector('.badge').tagName === 'BUTTON');

  // ---------- G1: quarter advice, Got it ----------
  ok('G1 the advice shows once on Goals', qa('.r9-many').length === 1 && /goals active this quarter, more than three/.test(txt(q('.r9-many'))));
  q('.r9-many [data-act=r9-q-ok]').click(); await wait(60);
  ok('G1 Got it hides it for this quarter (saved as an optional setting)', !q('.r9-many') && /^\d{4}-Q[1-4]$/.test(SET().r9QuarterOk) && R.tooMany(20) === false);

  // ---------- G4: short name, published ----------
  q('.goal-card[data-id=gNo] h3').click(); await wait(60);
  ok('A1 goal page header uses the same badge', txt(q('.gq .badge')) === 'Off course');
  const sh = q('#r9-short'); ok('G4 short name field in Goal settings', !!sh && sh.maxLength === 6);
  sh.value = 'SLOWGOAL'; fire(sh, 'change'); await wait(60);
  ok('G4 saved, cut to 6 characters', G('goal_gNo').short === 'SLOWGO', G('goal_gNo').short);
  const hd = JSON.parse(w.localStorage.getItem('gcHostData'));
  ok('G4 publishToHost: progress[pid].short', hd.progress.gNo.short === 'SLOWGO' && hd.progress.gOk.short === 'OK' && !('short' in hd.progress.gRisk));
  ok('A1 publishToHost: progress[pid].status and label', hd.progress.gNo.status === 'off' && hd.progress.gNo.label === 'Off course' && hd.progress.gRisk.status === 'behind' && hd.progress.gDone.status === 'done' && hd.progress.gNew.status === 'notstarted');
  sh.value = ''; fire(sh, 'change'); await wait(60);
  ok('G4 empty removes the field', !('short' in G('goal_gNo')));

  // ---------- Today ----------
  q('.tab[data-tab=today]').click(); await wait(60);
  ok('T1 no goal cards on Today', !q('.gd') && !q('.gd-grid'));
  ok('T1 the right side holds only the deadlines list', [...q('.td-right').children].every(c => c.matches('.sec-h, .r9-dl')) && !!q('.td-right .r9-dl'));
  const rows = () => qa('.r9-dl .r9-dr');
  ok('T2 one list, nearest first: the late sub-goal on top, max 5, then Show all', rows().length === 5 && /Old quiz/.test(txt(rows()[0])) && rows()[0].classList.contains('late') && /Show all \d+/.test(txt(q('.r9-dl .dl-more'))), rows().map(txt).join(' | '));
  ok('T2 days left and the goal colour', /^3\s*days left/.test(txt(rows().find(r => /Examen AM/.test(txt(r))).querySelector('.r9-dn'))) && /--gc:/.test(rows()[0].getAttribute('style')));
  const exR = rows().find(r => /Examen AM/.test(txt(r)));
  ok('T2 an exam is marked, the short name is used for the goal', /exam/.test(txt(rows().find(r => /Examen AM/.test(txt(r))))) && / · OK$/.test(txt(exR.querySelector('.r9-dm > span'))), txt(exR));
  const dl = R.dl(); ok('T2 items sorted by date', dl.every((x, i) => !i || dl[i - 1].day <= x.day));
  q('.r9-dl .dl-more').click(); await wait(40);
  ok('T2 Show all lists every deadline', rows().length === dl.length);
  rows()[0].querySelector('[data-act=ms-done]').click(); await wait(60);
  ok('T2 tick completes the sub-goal', !!G('goal_gOk').milestones.find(m => m.id === 'm2').done);
  ok('T3 one Day menu holds Close the day and Plan my week with AI', !!q('.hero-close .r9-day [data-act=close-day]') && !q('.hero-close > button'));
  ok('T5 "I have time…" is a small button; the chips are folded', !q('.r6-wn') && !!q('[data-act=r9-wn]'));
  q('[data-act=r9-wn]').click(); await wait(40);
  ok('T5 it opens the chips; × folds them again', !!q('.r6-wn [data-act=r6-what]') && !!q('[data-act=r9-wn-x]'));
  q('[data-act=r9-wn-x]').click(); await wait(40);
  ok('T5 folded again', !q('.r6-wn'));
  ok('T1 goals with nothing planned this week: one compact line', qa('.r9-line').filter(l => /Nothing planned this week/.test(txt(l))).length <= 1 && !/Goals with nothing planned this week/.test(txt(q('#view'))));
  ok('N1 the add box example sits in a "?" next to the title', !q('.quick-hint') && !!q('#ql').closest('.card').querySelector('h4 .r9-q'));
  // T4: only on the review day
  const S = w.__gcTest.r3.set(); S.reviewWd = d.getDay(); q('.tab[data-tab=goals]').click(); q('.tab[data-tab=today]').click(); await wait(40);
  ok('T4 on the review day: one quiet line with Start and ×', qa('.r9-week').length === 1 && !!q('.r9-week [data-act=go-review]') && !!q('.r9-week [data-act=r6-reset-skip]') && !q('.r6-reset') && !q('.rv-line .btn-primary[data-act=go-review]'));
  S.reviewWd = (d.getDay() + 1) % 7; q('.tab[data-tab=goals]').click(); q('.tab[data-tab=today]').click(); await wait(40);
  ok('T4 not on other days, even when the review is due', !q('.r9-week'));
  S.reviewWd = d.getDay(); q('.r9-week') || (q('.tab[data-tab=goals]').click(), q('.tab[data-tab=today]').click()); await wait(40);
  q('.r9-week [data-act=r6-reset-skip]').click(); await wait(60);
  ok('T4 × dismisses it for this week', !q('.r9-week'));

  // ---------- A4: planned minutes, one rule ----------
  ok('A4 plannedMinOn: estimate left of open tasks on that day (30 − 10 min; a task already over its estimate adds 0)', Math.round(R.plannedMinOn(day(1), 'gOk')) === 20, R.plannedMinOn(day(1), 'gOk'));
  ok('A4 opt.all also counts the estimate of tasks done that day (+20)', Math.round(R.plannedMinOn(day(1), 'gOk', { all: true })) === 40);
  ok('A4 the week strip shows the same minutes for today', Math.round(R.plannedMinOn(day(0))) === 45 && /45m/.test(txt(q('.hero-load .hero-num'))));
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? 'FAILED (' + fail + ')' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
