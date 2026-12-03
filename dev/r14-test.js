// Round 14: the autopilot. One engine (apRun → preview → apply → one undo → log) and the features on it:
// D1 What now, D2 tomorrow's draft, D3 times, D5 best hours, D6 roll-over, W2 fair share, W3 week shapes, W4 buffer day,
// W6 kept alive, R1 missed day, R2 sick today, R4 must-do week, R5 pushed three times, L2 real capacity, L4 learned moves,
// L5 AI prompt lines, G1–G7 (preview + untick, undo per run, why, pins, level, no reshuffling, log).
// usage: node r14-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const ld = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return ld(x); };
const nwStart = (() => { for (let i = 1; i <= 7; i++) { const x = new Date(d); x.setDate(x.getDate() + i); if (x.getDay() === 1) return ld(x); } })();
const wdOf = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).getDay();
const M = 60000, T0 = day(0), T1 = day(1);
const at = (n, hh, mm) => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(hh, mm || 0, 0, 0); return x.getTime(); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 30 * M, timeSpent: 0, isDone: false, projectId: 'gM', tagIds: [], subTaskIds: [], created: 1 }, o);
const P = (id, title, c) => ({ id, title, theme: { primary: c || '#3f51b5' } });
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, P('gM', 'Matematica AM', '#3f51b5'), P('gS', 'Spaniolă B1', '#e91e63'), P('gJ', 'Al doilea job', '#009688'), P('gQ', 'Citit', '#795548'), P('gE', 'Examen ALGA', '#ff9800')];
// L2: Mondays had 60 minutes tracked for the last 8 weeks (a finished Spanish task carries the time)
const mon = {}; { let x = new Date(d); x.setDate(x.getDate() - 1); while (x.getDay() !== 1) x.setDate(x.getDate() - 1); for (let i = 0; i < 8; i++) { mon[ld(x)] = 60 * M; x.setDate(x.getDate() - 7); } }
const baseTasks = () => [
  T('ov1', 'Vocabular 3', { projectId: 'gS', dueDay: day(-1) }),
  T('ov2', 'Analiza seria 4', { projectId: 'gM', dueDay: day(-2), timeEstimate: 60 * M }),
  T('pin1', 'Pinned reading', { projectId: 'gS', dueDay: day(-1) }),
  T('ex1', 'Examen partial AM', { projectId: 'gM', dueDay: day(-1) }),
  T('fx1', 'Seminar', { projectId: 'gM', dueWithTime: at(1, 10), timeEstimate: 60 * M }),
  T('td1', 'Listening', { projectId: 'gS', dueDay: T0, timeEstimate: 45 * M }),
  T('td2', 'Apeluri lista A', { projectId: 'gJ', dueDay: T0 }),
  T('nd1', 'ALGA seminar sheet', { projectId: 'gE', dueDay: T0 }),
  T('b1', 'Integrale', { projectId: 'gM', timeEstimate: 60 * M, created: 5 }),
  T('b2', 'Gramatica', { projectId: 'gS', created: 6 }),
  T('b3', 'Apeluri lista B', { projectId: 'gJ', created: 7 }),
  T('q1', 'Citit 20 pagini', { projectId: 'gQ', timeEstimate: 20 * M, created: 8 }),
  T('tm1', 'Derivate grele', { projectId: 'gM', dueDay: T1, timeEstimate: 60 * M }),
  T('tm2', 'Email', { projectId: 'gJ', dueDay: T1 }),
  T('old', 'Done Spanish', { projectId: 'gS', isDone: true, doneOn: Date.now() - 30 * 86400000, timeEstimate: 60 * M, timeSpent: 480 * M, timeSpentOnDay: mon }),
];
const baseStore = (set) => ({
  settings: JSON.stringify(Object.assign({ dayLimits: [180, 180, 180, 180, 180, 180, 180], weekStart: 1, lastReviewDay: T0, ap: { pin: { pin1: 1 } } }, set || {})),
  goal_gM: JSON.stringify({ startDay: day(-30), deadline: day(60), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1, category: 'Study' }),
  goal_gS: JSON.stringify({ startDay: day(-30), deadline: day(90), milestones: [], measure: { type: 'hours', total: 80, weekly: 4 }, priority: 2 }),
  goal_gJ: JSON.stringify({ startDay: day(-30), milestones: [], measure: { type: 'count', total: 200, unit: 'calls', weekly: 0 }, priority: 3, ongoing: true }),
  goal_gQ: JSON.stringify({ startDay: day(-30), deadline: day(120), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2 }),
  goal_gE: JSON.stringify({ startDay: day(-30), deadline: day(3), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
});
let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function boot(set, mut) {
  const tasks = baseTasks(); if (mut) mut(tasks);
  const store = baseStore(set), updates = [], added = [], tracked = [];
  const api = {
    getTasks: async () => tasks.map(t => JSON.parse(JSON.stringify(t))), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: T0, startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, u) => { updates.push([id, JSON.parse(JSON.stringify(u))]); const t = tasks.find(x => x.id === id); if (!t) throw new Error('no task'); Object.assign(t, JSON.parse(JSON.stringify(u))); },
    addTask: async o => { const id = 'new' + (added.length + 1); added.push(o); tasks.push(T(id, o.title, { projectId: o.projectId, timeEstimate: o.timeEstimate, dueDay: o.dueDay, created: 100 + added.length })); return id; },
    deleteTask: async id => { const i = tasks.findIndex(x => x.id === id); if (i >= 0) tasks.splice(i, 1); }, startTracking: async id => { tracked.push(id); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  await wait(700);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => (q(s) ? q(s).textContent : '').replace(/\s+/g, ' ').trim();
  const R = w.__gcTest.r14, dayOf = id => { const t = tasks.find(x => x.id === id); return t ? t.dueDay || null : undefined; };
  const key = k => doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true }));
  const tab = async t => { const b = q('.tab[data-tab=' + t + ']'); b.click(); await wait(80); };
  return { w, doc, q, qa, txt, R, tasks, store, updates, added, tracked, dayOf, key, tab, errs, SET: () => JSON.parse(store.settings) };
}

(async () => {
  // ---------- engine rules ----------
  let E = await boot({ ap: { pin: { pin1: 1 }, level: 'off' } });
  const { R } = E;
  ok('G4 locks: pinned, fixed time, exam; a normal task is free', R.lock('pin1') === 'pinned' && R.lock('fx1') === 'fixed time' && R.lock('ex1') === 'exam' && R.lock('ov1') === '', [R.lock('pin1'), R.lock('fx1'), R.lock('ex1'), R.lock('ov1')]);
  let p = R.run('repair');
  const ids = p.rows.map(r => r.id);
  ok('R1 repair proposes the missed tasks (ov1, ov2)', ids.indexOf('ov1') >= 0 && ids.indexOf('ov2') >= 0, ids);
  ok('G4 pinned, fixed and exam tasks are never in a proposal', ['pin1', 'ex1', 'fx1'].every(x => ids.indexOf(x) < 0));
  ok('R1 every move goes to today or later', p.rows.every(r => r.to >= T0), p.rows);
  ok('G3 every row has a why ("needed", "had room")', p.rows.every(r => /needed/.test(r.why) && /room|least full/.test(r.why)), p.rows.map(r => r.why));
  ['sick', 'rollover', 'must', 'tomorrow', 'week'].forEach(k => { const pr = R.run(k); ok('G4 ' + k + ': no pinned, fixed or exam task moves', pr.rows.every(r => ['pin1', 'ex1', 'fx1'].indexOf(r.id) < 0), pr.rows.map(r => r.id)); });
  // L2 real capacity
  const nextMon = (() => { for (let i = 1; i <= 7; i++) if (wdOf(day(i)) === 1) return day(i); })();
  ok('L2 Monday capacity = tracked average × 1.15 (70 min), other days unknown', R.realCap(1) === 70 && R.realCap(3) === null, [R.realCap(1), R.realCap(3)]);
  ok('L2 cap(next Monday) = min(limit 180, 70)', R.cap(nextMon, false) === 70, R.cap(nextMon, false));
  R.cfg().real = false; ok('L2 off: the limit again', R.cap(nextMon, false) === 180); delete R.cfg().real;
  // W4 buffer day
  // only the buffer day is tested here: when it falls on a Monday, that day's small real capacity (L2, 70 min) would send the second slip elsewhere
  R.cfg().real = false;
  const bufDay = day(2), bufWd = wdOf(bufDay); R.cfg().buf = bufWd;
  ok('W4 the buffer day holds nothing for normal plans, full limit for slips', R.cap(bufDay, false) === 0 && R.cap(bufDay, true) > 0, [R.cap(bufDay, false), R.cap(bufDay, true)]);
  p = R.run('repair');
  ok('W4 slipped tasks land on the buffer day first', p.rows.length && p.rows.every(r => wdOf(r.to) === bufWd && /buffer day/.test(r.why)), p.rows);
  ok('W4 next week\'s draft leaves the buffer day empty', R.run('week').rows.every(r => wdOf(r.to) !== bufWd));
  delete R.cfg().real;
  delete R.cfg().buf;
  // W2 fair share
  const fair = R.fair(), sum = Object.values(fair).reduce((a, b) => a + b, 0);
  ok('W2 default shares add up to 100% (targets and priorities)', Math.abs(sum - 1) < 1e-6 && fair.gS > fair.gJ && fair.gM > fair.gJ, fair);
  E.w.close();

  // W2: a loud goal is held to its share (four 1-hour job tasks left over)
  E = await boot({ ap: { level: 'off', fair: { gM: 40, gS: 40, gJ: 5, gQ: 10, gE: 5 } } }, ts => { for (let i = 0; i < 4; i++) ts.push(T('jj' + i, 'Calls ' + i, { projectId: 'gJ', dueDay: day(-1), timeEstimate: 60 * M, created: 20 + i })); });
  p = E.R.run('repair');
  const pushed = p.rows.filter(r => /^jj/.test(r.id) && /fair share/.test(r.why));
  ok('W2 the job goal over its 5% share goes to the next week', pushed.length >= 1 && pushed.every(r => r.to >= nwStart), p.rows.filter(r => /^jj/.test(r.id)));
  E.R.cfg().fairOn = false;
  ok('W2 switched off: no fair-share moves', !E.R.run('repair').rows.some(r => /fair share/.test(r.why)));
  E.w.close();

  // ---------- L4 learned moves, R5 pushed three times, undo detection ----------
  E = await boot({ ap: { level: 'off' } }, ts => { ['l1', 'l2', 'l3'].forEach((id, i) => ts.push(T(id, 'Spanish ' + i, { projectId: 'gS', created: 30 + i }))); });
  const wed = (() => { for (let i = 1; i <= 7; i++) if (wdOf(day(i)) === 3) return day(i); })();
  for (const id of ['l1', 'l2', 'l3']) await E.R.sched(id, wed);
  ok('L4 three moves of Spanish to a Wednesday are learned', E.R.learnWd('gS') === 3, E.R.cfg().learn);
  p = E.R.run('week');
  const sp = p.rows.filter(r => r.id === 'b2')[0];
  ok('L4 the next Spanish task goes to a Wednesday, "learned from your moves"', sp && wdOf(sp.to) === 3 && /learned from your moves/.test(sp.why), sp);
  await E.R.sched('b3', day(1)); await E.R.sched('b3', day(2)); await E.R.sched('b3', day(3));
  ok('R5 two pushes later than before count (first move from no day does not)', E.R.cfg().mv.b3 === 2, E.R.cfg().mv);
  await E.R.sched('b3', day(5));
  ok('R5 the third push is counted', E.R.cfg().mv.b3 === 3 && E.R.r5() === 'b3', E.R.cfg().mv);
  await E.R.sched('b3', day(3));
  ok('R5 an Undo right after a move takes the count back', E.R.cfg().mv.b3 === 2, E.R.cfg().mv);
  await E.R.sched('b3', day(6));
  await E.tab('today');
  ok('R5 one calm card offers split / smaller / time / drop / keep', !!E.q('.r14-r5') && ['split', 'small', 'time', 'drop', 'keep'].every(k => E.q('.r14-r5 [data-k=' + k + ']')), E.txt('.r14-r5'));
  E.q('.r14-r5 [data-k=small]').click(); await wait(200);
  const b3 = E.tasks.find(t => t.id === 'b3');
  ok('R5 "Make it smaller" halves the estimate and the card goes', b3.timeEstimate === 15 * M && !E.q('.r14-r5') && E.R.cfg().r5.b3 === true, [b3.timeEstimate, E.R.cfg().r5]);
  await wait(800);
  ok('R5 counts and learned moves are saved in the plugin data', E.SET().ap.mv.b3 >= 3 && Array.isArray(E.SET().ap.learn.gS));
  E.w.close();

  // ---------- G1 preview + untick, G2 one undo, G6, G7 log ----------
  E = await boot({ ap: { pin: { pin1: 1 }, level: 'off' } });
  E.w.localStorage.setItem('gcApLog', JSON.stringify([{ id: 'oldrun', at: Date.now() - 20 * 86400000, kind: 'repair', rows: [] }, { id: 'recent', at: Date.now() - 3 * 86400000, kind: 'repair', rows: [] }]));
  p = E.R.run('repair');
  E.R.preview(p, { title: 'Missed day' });
  await wait(50);
  const boxes = E.qa('.r14-pm [data-r14r]');
  ok('G1 the preview lists every move with a tick, before → after and why', boxes.length === p.rows.length && E.qa('.r14-pm .r14-mv').every(x => /→/.test(x.textContent)) && E.qa('.r14-pm .r14-why').length === p.rows.length);
  ok('G1 nothing changed while the preview is open', E.updates.length === 0);
  const un = p.rows.findIndex(r => r.id === 'ov1'); boxes[un].checked = false; boxes[un].dispatchEvent(new E.w.Event('change', { bubbles: true }));
  ok('G1 the count follows the ticks', /1 of 2|of 2/.test(E.txt('#r14-cnt')), E.txt('#r14-cnt'));
  E.q('.r14-pm [data-ok]').click(); await wait(300);
  ok('G1 only the ticked row moved (ov2 yes, ov1 no)', E.dayOf('ov2') >= T0 && E.dayOf('ov1') === day(-1), [E.dayOf('ov1'), E.dayOf('ov2')]);
  ok('G2 the toast says Moved 1 task · See · Undo', /Moved 1 task/.test(E.txt('#toast-root')) && !!E.q('#toast-root [data-undo]') && !!E.q('#toast-root [data-see]'), E.txt('#toast-root'));
  const log = E.R.log();
  ok('G7 the log keeps 14 days (the 20-day-old run is gone) and has the new run', !log.some(x => x.id === 'oldrun') && log.some(x => x.id === 'recent') && log[log.length - 1].kind === 'repair' && log[log.length - 1].rows.length === 1, log.map(x => x.id));
  ok('G7 the log holds ids and reasons, no titles', !/Analiza|Vocabular/.test(E.w.localStorage.getItem('gcApLog')));
  ok('G6 the changed days are remembered for today', E.SET().ap.touched.day === T0 && E.SET().ap.touched.days.indexOf(day(-2)) >= 0);
  const touchedTo = E.SET().ap.touched.days.filter(x => x >= T0);
  const autoP = E.R.run('repair', { auto: true });
  ok('G6 an automatic run does not change those days again', autoP.rows.every(r => touchedTo.indexOf(r.to) < 0), [touchedTo, autoP.rows]);
  ok('G6 a run by hand may', E.R.run('repair', { manual: true }).rows.length >= 1);
  E.q('#toast-root [data-see]').click(); await wait(60);
  ok('G7 "See" opens the Autopilot log at this run', !!E.q('.r14-lg.on') && /Missed day repaired/.test(E.txt('.r14-lg.on')) && /Analiza/.test(E.txt('.r14-lg.on')), E.txt('.r14-log'));
  E.q('.r14-lg.on [data-r14undo]').click(); await wait(300);
  ok('G2 one Undo puts the task back', E.dayOf('ov2') === day(-2), E.dayOf('ov2'));
  ok('G2 the run shows "undone" in the log', E.R.log().slice(-1)[0].undone === true);
  // undo of several rows plus times in one step
  const marks = []; E.w.__gcMotion = { mark: ids => marks.push(ids.slice()) };
  p = E.R.run('repair'); let res = await E.R.apply(p, p.rows);
  ok('G2 a run of ' + res.n + ' moves', res.n === 2 && E.dayOf('ov1') >= T0 && E.dayOf('ov2') >= T0);
  await E.R.undo(res.logId); await wait(100);
  ok('motion: moved ids are marked on apply and on Undo (round 15 hook)', marks.length === 2 && marks[0].indexOf('ov1') >= 0 && marks[1].indexOf('ov2') >= 0, marks);
  ok('G2 one undo brings all of them back', E.dayOf('ov1') === day(-1) && E.dayOf('ov2') === day(-2), [E.dayOf('ov1'), E.dayOf('ov2')]);
  E.w.close();

  // ---------- D3 times + D5 ----------
  E = await boot({ ap: { level: 'off' } });
  p = E.R.run('times', { manual: true, day: T1 });
  ok('D5 no best hours yet: the preview asks morning or evening once', p.askPart === true);
  E.R.cfg().part = 'morning';
  p = E.R.run('times', { manual: true, day: T1 });
  const mins = r => +r.toAt.slice(0, 2) * 60 + +r.toAt.slice(3);
  const fxs = 10 * 60, fxe = 11 * 60;
  ok('D3 flexible tasks of tomorrow get times (tm1, tm2)', p.rows.length === 2 && p.rows.every(r => /^\d\d:\d\d$/.test(r.toAt)), p.rows);
  ok('D3 the fixed 10:00 task stays, nothing within 10 minutes of it', p.rows.every(r => mins(r) + r.min + 10 <= fxs || mins(r) >= fxe + 10) && p.rows.every(r => r.id !== 'fx1'), p.rows);
  const srt = p.rows.slice().sort((a, b) => mins(a) - mins(b));
  ok('D3 10-minute breaks between placed tasks', srt.every((r, i) => !i || mins(r) >= mins(srt[i - 1]) + srt[i - 1].min + 10), srt);
  res = await E.R.apply(p, p.rows);
  const t1 = E.tasks.find(t => t.id === 'tm1');
  ok('D3 applied: the task has a start time on that day', !!t1.dueWithTime && ld(new Date(t1.dueWithTime)) === T1 && !t1.dueDay, t1);
  await E.R.undo(res.logId); await wait(80);
  ok('D3 undo takes the time away and puts the day back', !E.tasks.find(t => t.id === 'tm1').dueWithTime && E.dayOf('tm1') === T1, E.tasks.find(t => t.id === 'tm1'));
  E.w.close();

  // ---------- D1 What now ----------
  E = await boot({ ap: { level: 'off' } });
  await E.tab('today');
  const nx = E.R.next();
  ok('D1 the pick is an id and minutes only', nx && Object.keys(nx).join() === 'id,minutes' && typeof nx.id === 'string', nx);
  const hd = JSON.parse(E.w.localStorage.getItem('gcHostData'));
  ok('D4 publishToHost: summary.nextTask = { id, minutes }, no title', hd.summary.nextTask && hd.summary.nextTask.id === nx.id && !/Listening|Vocabular|Analiza/.test(JSON.stringify(hd.summary)), hd.summary.nextTask);
  ok('D1 a "What now?" button on Today', !!E.q('.hero-close [data-act=ap-now]'));
  E.key('w'); await wait(60);
  ok('D1 W opens one task with one reason', !!E.q('.r14-nowm .r14-nt') && E.txt('.r14-nowm .r14-nr').length > 4, E.txt('.r14-nowm'));
  E.q('.r14-nowm [data-go]').click(); await wait(80);
  ok('D1 Start timer uses the app\'s start path', E.tracked.length === 1, E.tracked);
  E.w.close();

  // ---------- D2 tomorrow's draft, Proposed banner, Accept ----------
  E = await boot({ ap: { pin: { pin1: 1 }, level: 'off', real: false } }); // real hours off: tomorrow may be a Monday (70 min)
  ok('D2 the draft is made', E.R.draft() === true);
  const dr = E.R.cfg().draft;
  const capT = E.R.cap(T1, false), load1 = 60 + 30; // fx1 60m and tm1 + tm2 are already there
  ok('D2 the draft is for tomorrow and nothing changed yet', dr.for === T1 && dr.rows.length >= 1 && E.updates.length === 0, dr);
  ok('D2 the draft fits tomorrow\'s limit', dr.rows.reduce((s, r) => s + r.min, 0) + 60 + 30 + 60 <= capT + 1, [dr.rows, capT, load1]);
  E.R.cfg().draft.for = T0; // next morning
  await E.tab('goals'); await E.tab('today');
  ok('D2 next morning: a "Proposed" banner with Accept / Change', /Proposed/.test(E.txt('.r14-prop')) && !!E.q('.r14-prop [data-act=ap-accept]') && !!E.q('.r14-prop [data-act=ap-change]'), E.txt('.r14-top'));
  const drIds = E.R.draftRows().map(r => r.id);
  E.key('a'); await wait(300);
  ok('D2 one key (A) accepts: the drafted tasks are on today', drIds.length && drIds.every(id => E.dayOf(id) === T0), drIds.map(E.dayOf));
  ok('D2 the banner is gone after accepting', !E.q('.r14-prop') && !E.R.cfg().draft);
  E.w.close();

  // ---------- R2 sick or off today ----------
  E = await boot({ ap: { pin: { pin1: 1 }, level: 'off' } }, ts => { ts.push(T('pinT', 'Pinned today', { projectId: 'gS', dueDay: T0 })); });
  E.R.cfg().pin.pinT = 1;
  await E.tab('today');
  ok('R2 the Day menu has "Sick or off today", Roll over, Draft tomorrow, Times, Must-do week', ['ap-sick', 'ap-roll', 'ap-draft', 'ap-times', 'ap-must'].every(k => E.q('.r9-day .r9-menu [data-act=' + k + ']')));
  E.q('.r9-day [data-act=ap-sick]').click(); await wait(60);
  ok('R2 a preview first', !!E.q('.r14-pm') && /Sick or off today/.test(E.txt('.r14-pm h3')));
  E.q('.r14-pm [data-ok]').click(); await wait(300);
  const offs = E.SET().daysOff || [];
  ok('R2 today is a day off', offs.some(x => x.from <= T0 && x.to >= T0), offs);
  ok('R2 today\'s tasks moved to later free days', ['td1', 'td2', 'nd1'].every(id => E.dayOf(id) > T0), ['td1', 'td2', 'nd1'].map(E.dayOf));
  ok('R2 a pinned task stays', E.dayOf('pinT') === T0);
  ok('R2 forecasts update (status reads the new day off)', E.w.__gcTest.r3.dayOff(T0) !== null && !!E.w.__gcTest.r3.dayOff(T0));
  E.q('#toast-root [data-undo]').click(); await wait(300);
  ok('R2 Undo: not a day off, the tasks back on today', !(E.SET().daysOff || []).some(x => x.from <= T0 && x.to >= T0) && E.dayOf('td1') === T0, [E.SET().daysOff, E.dayOf('td1')]);
  E.w.close();

  // ---------- R4 must-do week ----------
  E = await boot({ ap: { level: 'off' } });
  p = E.R.run('must');
  const mids = p.rows.map(r => r.id), nw = nwStart;
  ok('R4 keeps the near deadline (nd1, goal due in 3 days), parks the rest of this week', mids.indexOf('nd1') < 0 && mids.indexOf('td1') >= 0 && mids.indexOf('td2') >= 0, mids);
  ok('R4 parked tasks go to next week or later', p.rows.every(r => r.to >= nw), p.rows.map(r => r.to));
  await E.tab('today');
  E.q('.r9-day [data-act=ap-must]').click(); await wait(60); E.q('.r14-pm [data-ok]').click(); await wait(300);
  ok('R4 on: the week is listed as must-do, reversible', E.R.mustOn() && /Must-do week/.test(E.txt('.r14-top')) && !!E.q('[data-act=ap-must-back]'), E.txt('.r14-top'));
  await E.R.mustBack(); await wait(200);
  ok('R4 Bring back: the tasks return to their days', !E.R.mustOn() && E.dayOf('td1') === T0 && E.dayOf('td2') === T0, [E.dayOf('td1'), E.dayOf('td2')]);
  E.w.close();

  // ---------- W3 week shapes, W6 kept alive ----------
  E = await boot({ ap: { level: 'off' } });
  const sh = E.R.shapeOfWeek();
  ok('W3 the shape of this week: minutes per weekday and its goals', Array.isArray(sh.min) && sh.min.length === 7 && sh.goals.indexOf('gS') >= 0, sh);
  p = E.R.run('week', { manual: true, shape: { id: 's', name: 'Exam week', min: [0, 60, 60, 0, 0, 0, 0], goals: ['gM'] } });
  const S_M = ['b1']; const per = {}; p.rows.forEach(r => { per[r.to] = (per[r.to] || 0) + r.min; });
  const plain = {}; p.rows.forEach(r => { if (!/kept alive, |^No time/.test(r.why) || r.id === 'b1') plain[r.to] = (plain[r.to] || 0) + (r.id === 'b1' || !r.alive ? r.min : 0); });
  ok('W3 next week follows the shape: its goal (plus kept-alive), only Mon/Tue, within 60 min', p.rows.some(r => r.id === 'b1') && p.rows.every(r => (r.id === 'b1' || r.alive) && [1, 2].indexOf(wdOf(r.to)) >= 0) && Object.keys(plain).every(k => plain[k] <= 60), p.rows);
  ok('W6 the quiet goal (no time for 7 days) is found', E.R.quiet().indexOf('gQ') >= 0, E.R.quiet());
  p = E.R.run('week');
  const al = p.rows.find(r => r.id === 'q1');
  ok('W6 next week\'s draft holds one small task for it, marked kept alive', al && al.alive && /kept alive/.test(al.why), p.rows);
  await E.tab('planner');
  ok('W3 the Planner card: level, Draft next week, Autopilot log, shapes, fair share, must-do', !!E.q('.r14-ap .r14-seg') && !!E.q('.r14-ap [data-act=ap-week]') && !!E.q('.r14-ap [data-act=ap-log]') && !!E.q('.r14-ap .r14-shf') && !!E.q('.r14-ap [data-apfair]') && !!E.q('#r14-must'));
  E.q('#r14-shname').value = 'Exam week'; E.q('.r14-shf').dispatchEvent(new E.w.Event('submit', { bubbles: true, cancelable: true })); await wait(150);
  ok('W3 Save this week keeps the shape (saved in settings)', (E.SET().ap.shapes || []).some(x => x.name === 'Exam week' && x.min.length === 7));
  const sel = E.q('.r14-ap [data-apset=buf]'); sel.value = '3'; sel.dispatchEvent(new E.w.Event('change', { bubbles: true })); await wait(80);
  ok('W4 the buffer day is chosen on the Planner card', E.SET().ap.buf === 3);
  const fi = E.q('.r14-ap [data-apfair=gJ]'); fi.value = '10'; fi.dispatchEvent(new E.w.Event('change', { bubbles: true })); await wait(80);
  ok('W2 a share typed for a goal is saved', E.SET().ap.fair.gJ === 10);
  E.w.close();

  // ---------- L5 AI prompt ----------
  E = await boot({ ap: { level: 'off', mv: { b1: 3, b2: 2 } } });
  let ai = E.R.ai().join('\n');
  ok('L5 the prompt gets the real capacity per weekday (Mon 70 min)', /Time I really work per weekday[^\n]*Mon 70 min/.test(ai), ai);
  ok('L5 often-pushed work as numbers, no titles by default', /Often pushed: 2 open tasks/.test(ai) && !/Integrale|Gramatica/.test(ai), ai);
  E.R.cfg().aiTitles = true; ai = E.R.ai().join('\n');
  ok('L5 titles only when allowed', /"Integrale"/.test(ai));
  ok('L5 the lines are in the AI base facts', E.w.__gcTest.r13.facts().join('\n').indexOf('Time I really work') >= 0);
  E.w.close();

  // ---------- G5 levels and the automatic runs (R1 on open, D6 at the end time) ----------
  E = await boot({ ap: { pin: { pin1: 1 } } });
  await E.tab('today'); await wait(100);
  ok('G5 default Suggest: R1 asks first, nothing moved', E.updates.length === 0 && /from earlier days/.test(E.txt('.r14-top')) && !!E.q('[data-act=ap-repair]'), E.txt('.r14-top'));
  E.q('[data-act=ap-repair]').click(); await wait(60);
  ok('R1 "See moves" opens the preview', !!E.q('.r14-pm [data-r14r]'));
  E.q('.r14-pm [data-ok]').click(); await wait(300);
  ok('R1 applied: the card goes and the day is marked answered', !E.q('[data-act=ap-repair]') && E.SET().ap.seen === T0 && E.dayOf('ov1') >= T0);
  E.w.close();
  E = await boot({ ap: { pin: { pin1: 1 }, level: 'apply' } });
  await wait(400);
  ok('G5 Apply: R1 moves on open and says so ("Autopilot moved")', E.dayOf('ov1') >= T0 && E.dayOf('ov2') >= T0 && /Autopilot moved 2 tasks/.test(E.txt('#toast-root')), [E.dayOf('ov1'), E.txt('#toast-root')]);
  ok('G5 Apply: pinned and exam tasks stay', E.dayOf('pin1') === day(-1) && E.dayOf('ex1') === day(-1));
  ok('G7 the automatic run is in the log', E.R.log().some(x => x.kind === 'repair' && x.auto));
  await E.tab('today');
  ok('R1 one card lists which tasks moved where, with Undo', /Missed day repaired/.test(E.txt('.r14-top')) && E.qa('.r14-top .r14-r').length === 2 && !!E.q('.r14-top [data-act=ap-undo]'), E.txt('.r14-top'));
  E.q('.r14-top [data-act=ap-undo]').click(); await wait(300);
  ok('R1 Undo on the card puts them back', E.dayOf('ov1') === day(-1) && E.dayOf('ov2') === day(-2));
  E.w.close();
  E = await boot({ ap: { pin: { pin1: 1 }, level: 'off', endAt: '00:00' } });
  await E.tab('today'); await wait(150);
  ok('G5 Off: nothing automatic (no card, no moves)', !E.q('.r14-top') && E.updates.length === 0);
  E.R.cfg().level = 'suggest'; await E.tab('goals'); await E.tab('today'); await wait(200); await E.tab('goals'); await E.tab('today');
  ok('D6 at the end time: one line "Day\'s end … Roll over"', /Day's end/.test(E.txt('.r14-top')) && !!E.q('[data-act=ap-roll]'), E.txt('.r14-top'));
  E.q('[data-act=ap-roll]').click(); await wait(60);
  ok('D6 Roll over shows the list first', !!E.q('.r14-pm') && /Roll over/.test(E.txt('.r14-pm h3')));
  E.q('.r14-pm [data-ok]').click(); await wait(300);
  ok('D6 unfinished tasks of today went to later days', ['td1', 'td2'].every(id => E.dayOf(id) > T0) && E.SET().ap.rolled === T0, ['td1', 'td2'].map(E.dayOf));
  // G4 key P pins the marked task
  E.key('j'); await wait(30);
  const mk = E.w.__gcTest && E.doc.querySelector('.kb-on');
  const mkId = mk && (mk.dataset.kid || '');
  if (mkId) {
    const was = !!(E.SET().ap.pin || {})[mkId]; E.key('p'); await wait(200);
    ok('G4 key P pins / unpins the marked task', !!E.SET().ap.pin[mkId] === !was, [mkId, E.SET().ap.pin]);
    if (was) { E.key('p'); await wait(200); }
  }
  else ok('G4 key P pins the marked task (a marked task exists)', false);
  await E.tab('goals'); await E.tab('today');
  ok('G4 a pinned task shows a small pin', E.qa('.r14-pin').length >= 1);
  ok('no script errors', !E.errs.length, E.errs);
  E.w.close();

  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
