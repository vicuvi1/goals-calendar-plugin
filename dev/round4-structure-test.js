// Checks round 4 on the goal side: sub-goal hours (a1), next-checkpoint pace (a2), a second measure (a3),
// sub-goal weights (a4), a number inside a sub-goal (a5), a start number (a6), "your tasks add up to" (a7),
// numbered tasks (b1), set time on many tasks (b2), sessions from hours (b3), N times a week (b4), a pasted plan (b5).
// usage: node round4-structure-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [
  // p1: hours goal. 2 h on a, 3 h on c (sub-goal m1), 1 h added by hand on "man" (sub-goal m1)
  T('a', 'Unit 1', { timeEstimate: 3 * H, timeSpentOnDay: { [day(-1)]: 2 * H }, timeSpent: 2 * H }),
  T('b', 'Unit 2', { timeEstimate: 4 * H }),
  T('c', 'Mock test prep', { timeEstimate: 4 * H, timeSpentOnDay: { [day(-2)]: 3 * H }, timeSpent: 3 * H }),
  T('man', 'Studied on the phone', { timeEstimate: 0, timeSpentOnDay: { [day(-1)]: 1 * H }, timeSpent: 1 * H }),
  T('s1', 'Speaking practice', { timeEstimate: 0, isDone: true, doneOn: Date.now() - 60000 }),
  T('s2', 'speaking practice ', { timeEstimate: 0, isDone: true, doneOn: Date.now() - 120000 }),
  // p2: parts goal (weighted) with a second measure
  T('e1', 'Read chapter 1', { projectId: 'p2', isDone: true, doneOn: Date.now() - 86400000, timeEstimate: 30 * 60000 }),
  // p3: old data, a plain hours goal
  T('o1', 'Old task', { projectId: 'p3', timeSpentOnDay: { [day(-3)]: 2 * H }, timeSpent: 2 * H }),
  // p4: for making tasks; a 50 min task fills day(3) (limit 60)
  T('f1', 'Full day', { projectId: 'p4', timeEstimate: 50 * 60000, dueDay: day(3) }),
  T('t1', 'Today one', { projectId: 'p4', timeEstimate: 20 * 60000, dueDay: day(0) }),
  T('t2', 'Today two', { projectId: 'p4', timeEstimate: 10 * 60000, dueDay: day(0) }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Pass the exam', theme: {} }, { id: 'p3', title: 'Old goal', theme: {} }, { id: 'p4', title: 'Admitere', theme: {} }];
const oldP3 = { deadline: day(20), startDay: day(-5), milestones: [{ id: 'mo', title: 'Part one', date: day(4) }], measure: { type: 'hours', total: 10, weekly: 2 }, priority: 2 };
const store = {
  settings: JSON.stringify({ dailyLimitMin: 60, weekendLimitMin: 60, weekStart: 1, cards: { size: 'detailed' } /* round 9 G2: full card */, daysOff: [{ from: day(1), to: day(1), label: 'Trip' }] }),
  goal_p1: JSON.stringify({ deadline: day(30), startDay: day(-10), measure: { type: 'hours', total: 50, weekly: 6, start: 10 }, priority: 1,
    milestones: [{ id: 'm1', title: 'Mock exam', date: day(5), hours: 10 }, { id: 'm2', title: 'Final', date: day(20), count: { total: 50, unit: 'exercises', log: { [day(-1)]: 30 } } }],
    taskMs: { c: 'm1', man: 'm1' }, weekTimes: { n: 3, title: 'Speaking practice', minutes: 30 } }),
  goal_p2: JSON.stringify({ deadline: day(40), startDay: day(-10), measure: { type: 'parts', total: 0, weekly: 0 }, priority: 2,
    milestones: [{ id: 'm3', title: 'Chapter A', date: day(-1), weight: 3, done: day(-1) }, { id: 'm4', title: 'Chapter B', date: day(10) }], taskMs: { e1: 'm3' },
    measure2: { type: 'count', total: 20, unit: 'pages', weekly: 0, start: 5 }, log2: { [day(-1)]: 5 } }),
  goal_p3: JSON.stringify(oldP3),
  goal_p4: JSON.stringify({ deadline: day(60), startDay: day(-2), measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2, milestones: [{ id: 'm5', title: 'Grammar', date: day(10), hours: 5 }] }),
};
store['focusLog_' + day(-1).slice(0, 7)] = JSON.stringify([{ id: 'mr1', start: new Date(day(-1) + 'T12:00:00').getTime(), end: 0, durationMs: H, taskId: 'man', projectId: 'p1', mode: 'manual', completed: true }]);
let seq = 0; const deleted = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); },
  addTask: async o => { const id = 'n' + (++seq); tasks.push(T(id, o.title, { projectId: o.projectId, timeEstimate: o.timeEstimate || 0, dueDay: o.dueDay || undefined, created: 100 + seq })); return id; },
  deleteTask: async id => { const i = tasks.findIndex(t => t.id === id); if (i >= 0) { tasks.splice(i, 1); deleted.push(id); } },
  notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.print = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  const G = pid => JSON.parse(store['goal_' + pid]);
  const toastTxt = () => qa('.toast').map(x => x.textContent).join(' | ');
  const txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
  const task = id => tasks.find(t => t.id === id);
  const card = pid => q('.goal-card[data-id=' + pid + ']');
  const goList = async () => { q('.tab[data-tab=goals]').click(); await wait(40); const b = q('[data-act=back]'); if (b) { b.click(); await wait(40); } };
  const openGoal = async pid => { await goList(); card(pid).click(); await wait(80); };
  const sgCard = id => q('.sg[data-sg=' + id + ']');
  const undo = async () => { const b = qa('.toast button').pop(); b.click(); await wait(400); };
  await wait(300);
  const r4 = w.__gcTest.r4;
  ok('r4 test hook is there', !!r4);

  // ---------- old data: nothing new appears, numbers as before ----------
  const s3 = r4.status('p3');
  ok('old goal: hours value and % unchanged (2 of 10 h = 20%)', s3.value === 2 && s3.total === 10 && s3.pct === 20 && s3.pct1 === 20 && s3.m2 === null);
  const g3 = r4.goal('p3');
  ok('old goal: no new fields are added when read', !('measure2' in g3) && !('weekTimes' in g3) && !('start' in g3.measure) && !('log2' in g3) && Object.keys(g3.milestones[0]).sort().join() === 'date,id,title', JSON.stringify(g3));
  ok('old goal: no checkpoint line without a target or open tasks', r4.cpInfo('p3') === null);

  // ---------- b1 spreading days (before anything else lands on these days) ----------
  ok('b1 spread skips the day off and a full day', (() => { const ds = r4.spreadDays(3, 45, day(1), '1'); return ds[0] === day(2) && ds[1] === day(4) && ds[2] === day(5); })(), JSON.stringify(r4.spreadDays(3, 45, day(1), '1')));
  ok('b1 "every second day"', (() => { const ds = r4.spreadDays(3, 20, day(2), '2'); return ds.join() === [day(2), day(4), day(6)].join(); })(), JSON.stringify(r4.spreadDays(3, 20, day(2), '2')));
  ok('b1 "as many as fit": 20 min tasks, 60 min limit, today has 30 min', (() => { const ds = r4.spreadDays(4, 20, day(0), 'fit'); return ds.join() === [day(0), day(2), day(2), day(2)].join(); })(), JSON.stringify(r4.spreadDays(4, 20, day(0), 'fit')));

  // ---------- a6 start number ----------
  const s1 = r4.status('p1');
  ok('a6 start number is added: 6 h tracked + 10 h before = 16 of 50 h (32%)', Math.abs(s1.value - 16) < 1e-9 && s1.total === 50 && s1.pct === 32, s1.value + ' ' + s1.pct);

  // ---------- a1 hours per sub-goal (time on its tasks, also the time added by hand) ----------
  const i1 = r4.sgInfo('p1', 'm1');
  ok('a1 sub-goal hours = 3 h tracked + 1 h added by hand', Math.abs(i1.ms / H - 4) < 1e-9);
  ok('a1 the sub-goal progress follows its hours (4 of 10 = 40%)', Math.abs(i1.frac - 0.4) < 1e-9);

  // ---------- a5 a number inside a sub-goal ----------
  ok('a5 sub-goal progress follows its number (30 of 50)', Math.abs(r4.sgInfo('p1', 'm2').frac - 0.6) < 1e-9);

  // ---------- a2 next checkpoint ----------
  const cp = r4.cpInfo('p1');
  ok('a2 next checkpoint is the nearest dated open sub-goal', cp && cp.m.id === 'm1' && cp.n === 5);
  ok('a2 needs 6 h more in 5 days; the day off is left out: 4 work days = 1.5 h a day', cp && Math.abs(cp.need - 6) < 1e-9 && cp.days === 4 && Math.abs(cp.perDay - 1.5) < 1e-9, JSON.stringify(cp));
  ok('a2 behind: last 2 weeks were 6 h / 14 days', cp && Math.abs(cp.rate - 6 / 14) < 1e-9 && cp.ok === false);
  ok('a2 the final-deadline numbers stay as before', s1.need != null && Math.abs(s1.need - (50 - 16) / (31 - 1) * 7) < 1e-6, s1.need);

  // ---------- a7 tasks add up ----------
  const ts = r4.taskSum('p1');
  ok('a7 16 h done + 6 h left in open tasks = 22 of 50 h, 28 h short', ts && Math.abs(ts.done - 16) < 1e-9 && Math.abs(ts.open - 6) < 1e-9 && Math.abs(ts.have - 22) < 1e-9 && Math.abs(ts.short - 28) < 1e-9, JSON.stringify(ts));

  // ---------- a4 weights + a3 second measure ----------
  const s2 = r4.status('p2');
  ok('a4 weighted parts: Chapter A (weight 3, done) = 75% of 2 sub-goals', Math.abs(s2.value - 1.5) < 1e-9 && s2.total === 2 && s2.pct1 === 75, s2.value + ' ' + s2.pct1);
  ok('a3 second measure: 5 before + 5 counted = 10 of 20 pages (50%)', s2.m2 && s2.m2.value === 10 && s2.m2.total === 20 && s2.m2.pct === 50);
  ok('a3 overall = average of both (75 and 50 → 63%)', s2.pct === 63, s2.pct);
  ok('a3/a4 weekly value uses the weights too', Math.abs(r4.valueIn('p2', day(-1), day(-1)) - 1.5) < 1e-9);

  // ---------- b4 times a week ----------
  ok('b4 2 of 3 this week (finished tasks with that name, any case)', (() => { const x = r4.wtInfo('p1'); return x.done === 2 && x.n === 3 && !x.today; })());

  // ---------- goal page p1 ----------
  await openGoal('p1');
  const prog = txt(q('#g-summary2'));
  ok('a2 page: "Next checkpoint: Mock exam in 5 days: needs 6 h more, 1.5 h a day. Sub-goal late at this pace" (round 9 A1: not the goal status word)', /Next checkpoint: Mock exam in 5 days: needs 6 h more, 1\.5 h a day\. Sub-goal late at this pace/.test(prog), prog.slice(0, 600));
  ok('a2 page: the final-deadline pace and forecast are still there', /Forecast/.test(prog) || /per week/.test(prog));
  ok('a7 page: "Your tasks add up to 22 of the 50 h you want" and a hint', /Your tasks add up to 22 of the 50 h you want/.test(prog) && /Add tasks for about 28 h more/.test(prog), prog.slice(0, 900));
  ok('b4 page: "Speaking practice: 2 of 3 this week" with a button', /Speaking practice: 2 of 3 this week/.test(prog) && !!q('#g-summary2 [data-act=wt-add]'));
  ok('a1 card: "4 of 10 h" on the sub-goal', /4 of 10 h/.test(txt(sgCard('m1'))), txt(sgCard('m1')));
  ok('a5 card: "30 of 50 exercises" with +1', /30 of 50 exercises/.test(txt(sgCard('m2'))) && !!sgCard('m2').querySelector('[data-act=sg-count][data-n="1"]'));
  ok('a4 no "counts" line when the goal is not measured by sub-goals', !/Counts \d+% of the goal/.test(txt(q('.sg-sec'))));
  ok('a7 settings: the same line in Goal settings', /Your tasks add up to 22 of the 50 h/.test(txt(q('#r4-fit'))));
  ok('a6 settings: "Already done before" shows 10', q('#r4-start') && q('#r4-start').value === '10');
  sgCard('m2').querySelector('[data-act=sg-count][data-n="1"]').click(); await wait(80);
  ok('a5 +1 saves on today', G('p1').milestones.find(m => m.id === 'm2').count.log[day(0)] === 1 && /31 of 50 exercises/.test(txt(sgCard('m2'))));
  sgCard('m2').querySelector('[data-act=sg-count][data-n="-1"]').click(); await wait(80);
  ok('a5 −1 takes it off again', !G('p1').milestones.find(m => m.id === 'm2').count.log[day(0)] && /30 of 50 exercises/.test(txt(sgCard('m2'))));

  // a6 change the start number
  q('#r4-start').value = '15'; ev(q('#r4-start'), 'change'); await wait(80);
  ok('a6 new start number is saved and counted', G('p1').measure.start === 15 && Math.abs(r4.status('p1').value - 21) < 1e-9);
  q('#r4-start').value = '10'; ev(q('#r4-start'), 'change'); await wait(80);

  // a3 add a second measure from the settings
  q('#r4-m2type').value = 'count'; ev(q('#r4-m2type'), 'change'); await wait(100);
  ok('a3 second measure type saved; its fields appear', G('p1').measure2 && G('p1').measure2.type === 'count' && !!q('#r4-m2total') && !!q('#r4-m2unit'));
  q('#r4-m2total').value = '40'; ev(q('#r4-m2total'), 'change'); await wait(60);
  q('#r4-m2unit').value = 'texts'; ev(q('#r4-m2unit'), 'change'); await wait(60);
  ok('a3 target and unit saved', G('p1').measure2.total === 40 && G('p1').measure2.unit === 'texts');
  ok('a3 the page shows the second measure and how the average works', /Second measure: 0 \/ 40 texts/.test(txt(q('#g-summary2'))) && /average of both measures/.test(txt(q('#g-summary2'))), txt(q('#g-summary2')).slice(0, 500));
  q('#g-summary2 [data-act=log2][data-n="1"]').click(); await wait(80);
  ok('a3 +1 on the second measure is stored in log2', G('p1').log2[day(0)] === 1);
  q('#r4-m2type').value = ''; ev(q('#r4-m2type'), 'change'); await wait(100);
  ok('a3 "None" removes the second measure; single measure exactly as before', !G('p1').measure2 && r4.status('p1').m2 === null && r4.status('p1').pct === r4.status('p1').pct1);

  // b4 add one to today
  q('#g-summary2 [data-act=wt-add]').click(); await wait(400);
  const wtTask = tasks.find(t => t.title === 'Speaking practice' && !t.isDone);
  ok('b4 "Add one to today" makes the task for today with its minutes', wtTask && wtTask.dueDay === day(0) && wtTask.timeEstimate === 30 * 60000 && wtTask.projectId === 'p1');
  ok('b4 then the line says one is on today (no second button)', /One is on today/.test(txt(q('#g-summary2'))) && !q('#g-summary2 [data-act=wt-add]'));

  // targets dialog on a sub-goal
  sgCard('m1').querySelector('[data-act=sg-targets]').click(); await wait(60);
  ok('targets dialog opens with the hours', q('#sgt-h') && q('#sgt-h').value === '10' && !q('#sgt-w'));
  q('#sgt-h').value = '12'; q('#sgt-wn').value = '2'; q('#sgt-wt').value = 'Mock test'; q('#sgt-wm').value = '90'; ev(q('#sgt'), 'submit'); await wait(100);
  const m1 = G('p1').milestones.find(m => m.id === 'm1');
  ok('a1/b4 targets saved on the sub-goal, with undo', m1.hours === 12 && m1.weekTimes && m1.weekTimes.n === 2 && m1.weekTimes.title === 'Mock test' && m1.weekTimes.minutes === 90 && /Undo/.test(toastTxt()));
  ok('b4 sub-goal shows "Mock test: 0 of 2 this week"', /Mock test: 0 of 2 this week/.test(txt(sgCard('m1'))));

  // ---------- goal page p2 (weights + second measure) ----------
  await openGoal('p2');
  q('[data-act=sg-done-open]').click(); await wait(60);
  ok('a4 sub-goals say how much they count (75% / 25%)', /Counts 75% of the goal/.test(txt(q('.sg-sec'))) && /Counts 25% of the goal/.test(txt(q('.sg-sec'))), txt(q('.sg-sec')).slice(0, 400));
  ok('a3 goal page tiles show the second measure', /also 10 \/ 20 pages/.test(txt(q('.gh-tiles'))) /* r7: folded into Done so far */);
  sgCard('m4').querySelector('[data-act=sg-targets]').click(); await wait(60);
  ok('a4 the weight field is there for a sub-goal goal', !!q('#sgt-w') && q('#sgt-w').value === '1');
  q('#sgt-w').value = '1'; ev(q('#sgt'), 'submit'); await wait(80);
  ok('a4 weight 1 is not stored (default)', !('weight' in G('p2').milestones.find(m => m.id === 'm4')));
  await goList();
  ok('a3 card shows both numbers', /1\.5 \/ 2 sub-goals/.test(txt(card('p2'))) && /10 \/ 20 pages/.test(txt(card('p2'))) && /second measure/.test(txt(card('p2'))), txt(card('p2')).slice(0, 400));
  ok('a2 card: short checkpoint line for p1', /Mock exam in 5 days: needs 8 h more, 2 h a day\. sub-goal late/.test(txt(card('p1'))), txt(card('p1')).slice(0, 600));
  ok('old goal card has no new lines', !/second measure|checkpoint|needs .* more/i.test(txt(card('p3'))));

  // ---------- b1 numbered tasks ----------
  await openGoal('p4');
  q('[data-act=numbered]').click(); await wait(60);
  ok('b1 dialog opens from the add-tasks card', !!q('#nt-name') && !!q('#nt-from') && !!q('#nt-to') && !!q('#nt-min') && !!q('#nt-ms') && !!q('#nt-day') && !!q('#nt-spread'));
  q('#nt-name').value = 'Chapter'; q('#nt-from').value = '1'; q('#nt-to').value = '4'; q('#nt-min').value = '45'; q('#nt-ms').value = 'm5'; q('#nt-day').value = day(1); ev(q('#nt-day'), 'input');
  ok('b1 the dialog says what it will make', /4 tasks: "Chapter 1" to "Chapter 4", 3h in total/.test(txt(q('#nt-sum'))), txt(q('#nt-sum')));
  const before = tasks.length;
  ev(q('#nt'), 'submit'); await wait(600);
  const ch = tasks.slice(before);
  ok('b1 four tasks made with names, minutes and days', ch.length === 4 && ch.map(t => t.title).join() === 'Chapter 1,Chapter 2,Chapter 3,Chapter 4' && ch.every(t => t.timeEstimate === 45 * 60000) && ch.map(t => t.dueDay).join() === [day(2), day(4), day(5), day(6)].join(), JSON.stringify(ch.map(t => [t.title, t.dueDay])));
  ok('b1 all linked to the sub-goal', ch.every(t => G('p4').taskMs[t.id] === 'm5'));
  ok('b1 one toast with undo', /4 tasks made/.test(toastTxt()) && !!q('.toast button'), toastTxt());
  await undo();
  ok('b1 one undo removes all four', ch.every(t => !task(t.id)) && ch.every(t => !G('p4').taskMs[t.id]));

  // ---------- b3 sessions ----------
  const su = r4.sessionUnits('p4', 'm5', 60);
  ok('b3 5 h missing → 5 sessions of 60 min before the date, not on the day off or a full day', su && Math.abs(su.missing - 5) < 1e-9 && su.n === 5 && su.days.every(x => x < day(10) && x !== day(1) && x !== day(3) && x !== day(0)) && new Set(su.days).size === 5 && su.over === 0, JSON.stringify(su));
  ok('b3 longer sessions → fewer', r4.sessionUnits('p4', 'm5', 90).n === 4);
  await openGoal('p4');
  ok('b3 "Plan sessions" on a sub-goal with hours and a date', !!sgCard('m5').querySelector('[data-act=sg-sessions]'));
  sgCard('m5').querySelector('[data-act=sg-sessions]').click(); await wait(60);
  ok('b3 preview before creating', /Missing: 5 h/.test(txt(q('#ss-out'))) && /5 sessions of 1h/.test(txt(q('#ss-out'))) && /Create 5 sessions/.test(q('#ss-ok').textContent), txt(q('#ss-out')));
  const b3 = tasks.length;
  ev(q('#ss'), 'submit'); await wait(700);
  const ss = tasks.slice(b3);
  ok('b3 five session tasks made, on the planned days, in the sub-goal', ss.length === 5 && ss.every(t => t.timeEstimate === H && G('p4').taskMs[t.id] === 'm5') && ss.map(t => t.dueDay).join() === su.days.join() && ss[0].title === 'Grammar · session 1', JSON.stringify(ss.map(t => [t.title, t.dueDay])));
  ok('b3 now nothing is missing', r4.sessionUnits('p4', 'm5', 60).n === 0);
  await undo();
  ok('b3 one undo removes them', ss.every(t => !task(t.id)));

  // ---------- b5 a pasted plan with sub-goals ----------
  const pb = r4.parseBulk('Loose task 20m\nMock exam:\n- Practice test 2h\n2. Review 1h 30m\nFinal:\nRead notes 45m');
  ok('b5 parse: headings ending with ":" become sub-goals, lines under them their tasks', pb.sgs.join('|') === 'Mock exam|Final' && pb.tasks.map(t => t.title + '/' + t.minutes + '/' + t.sg).join('|') === 'Loose task/20/-1|Practice test/120/0|Review/90/0|Read notes/45/1', JSON.stringify(pb));
  ok('b5 plain lists work as before (no sub-goals)', (() => { const p = r4.parseBulk('Vocab 45m\nPlain'); return !p.sgs.length && p.tasks.length === 2 && p.tasks[0].minutes === 45 && p.tasks[1].sg === -1; })());
  await openGoal('p4');
  q('[data-act=bulk]').click(); await wait(60);
  q('#bk').value = 'Loose task 20m\nMock exam:\n- Practice test 2h\n2. Review 1h 30m\nGrammar:\nRead notes 45m'; ev(q('#bk'), 'input');
  ok('b5 preview counts before creating', /4 tasks · 2 sub-goals · 4h 35m in total/.test(txt(q('#bk-sum'))), txt(q('#bk-sum')));
  q('#bk-plan').checked = false; const b5 = tasks.length; q('.modal [data-ok]').click(); await wait(700);
  const made = tasks.slice(b5), g4 = G('p4'), mock = g4.milestones.find(m => m.title === 'Mock exam');
  ok('b5 one new sub-goal; the heading that matches "Grammar" reuses it', g4.milestones.length === 2 && !!mock && g4.milestones.filter(m => m.title === 'Grammar').length === 1);
  ok('b5 tasks linked to their sub-goal, loose line without', made.length === 4 && !g4.taskMs[made[0].id] && g4.taskMs[made[1].id] === mock.id && g4.taskMs[made[2].id] === mock.id && g4.taskMs[made[3].id] === 'm5' && made[2].timeEstimate === 90 * 60000);
  ok('b5 toast with undo', /4 tasks added, 1 new sub-goal/.test(toastTxt()) && !!q('.toast button'), toastTxt());
  await undo();
  ok('b5 undo removes the tasks and the new sub-goal', made.every(t => !task(t.id)) && G('p4').milestones.length === 1);

  // ---------- b2 set time on many tasks ----------
  q('.tab[data-tab=today]').click(); await wait(60);
  q('[data-act=sel-on]').click(); await wait(60);
  ok('b2 select bar has "Set time…"', !!q('.sel-bar [data-act=sel-time]') && q('.sel-bar [data-act=sel-time]').disabled);
  const tick = id => { const c = q('[data-sel="' + id + '"]'); if (c) { c.checked = true; ev(c, 'change'); } return !!c; };
  const ticked = tick('t1') && tick('t2');
  q('.sel-bar [data-act=sel-time]').click(); await wait(60);
  ok('b2 dialog asks for minutes', ticked && !!q('#stm-min'));
  q('#stm-min').value = '25'; ev(q('#stm'), 'submit'); await wait(400);
  ok('b2 both tasks now 25 min, one toast with undo', task('t1').timeEstimate === 25 * 60000 && task('t2').timeEstimate === 25 * 60000 && /2 tasks now 25m each/.test(toastTxt()), toastTxt());
  await undo();
  ok('b2 undo gives each its own old time back', task('t1').timeEstimate === 20 * 60000 && task('t2').timeEstimate === 10 * 60000);

  // ---------- stored data stays readable ----------
  ok('stored goals parse and keep their old fields', ['p1', 'p2', 'p3', 'p4'].every(p => { const g = G(p); return g.measure && Array.isArray(g.milestones); }) && G('p3').measure.total === 10);
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
