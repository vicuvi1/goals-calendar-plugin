// Checks round 6 "plan": undo stack + Ctrl+Z (E1), late sub-goal question (E2), drag onto a day (E3), tomorrow's three (E4),
// move all dates (E6), copy last week (E8), time from the past (E9), partly done (E15), minimum day (H5), weekly reset (H6),
// a way back when behind (H7), mistakes notebook (H10), real time factor (H11), "I have 40 minutes" (H14),
// year file (L4), goal document (L5), yearly tidy-up (L14).
// usage: node r6-plan-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const M = 60000, H = 3600000;
const ws = (() => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; })();
const wsDay = n => { const x = new Date(ws); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const done = (n, spent, est) => ({ isDone: true, doneOn: Date.now() - n * 86400000, timeSpent: spent, timeEstimate: est || 0, timeSpentOnDay: { [day(-n)]: spent } });
let tasks, store, added;
const setup = () => {
  added = [];
  tasks = [
    T('s2', 'Seminar 2 exercises', done(9, 60 * M, 40 * M)), T('s3', 'Seminar 3 exercises', done(8, 70 * M, 50 * M)), T('s1', 'Read lecture notes', done(7, 30 * M, 20 * M)),
    T('a', 'Integrals practice', { dueDay: day(0), timeEstimate: 30 * M }), T('a2', 'Limits worksheet', { dueDay: day(0), timeEstimate: 60 * M }), T('a3', 'Formula cards', { dueDay: day(0), timeEstimate: 15 * M }),
    T('b', 'Grammar unit 4', { projectId: 'p2', dueDay: day(0), timeEstimate: 45 * M }), T('b2', 'Oral prep', { projectId: 'p2', dueDay: day(3), timeEstimate: 30 * M }),
    T('lw1', 'Vocabulary list', { projectId: 'p2', dueDay: wsDay(-6), isDone: true, doneOn: Date.now() - 6 * 86400000, timeEstimate: 25 * M }),
    T('lw2', 'Listening test', { projectId: 'p2', dueDay: wsDay(-4), timeEstimate: 20 * M }),
    T('c1', 'Chapter 1', { projectId: 'p3', ...done(3, 30 * M) }), T('c2', 'Chapter 2', { projectId: 'p3', ...done(10, 30 * M) }),
    ...[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(i => T('c' + i, 'Chapter ' + i, { projectId: 'p3', timeEstimate: 30 * M })),
    T('f1', 'Old run', { projectId: 'p5', ...done(200, 30 * M) }),
  ];
  store = {
    settings: JSON.stringify({ dailyLimitMin: 240, weekendLimitMin: 240, dayLimits: [240, 240, 240, 240, 240, 240, 240], weekStart: 1 }),
    goal_p1: JSON.stringify({ deadline: day(40), startDay: day(-20), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1, category: 'Study' }),
    goal_p2: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [{ id: 'm1', title: 'Test oral', date: day(-2) }, { id: 'm2', title: 'Final', date: day(30) }], taskMs: { b2: 'm1' }, measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2 }),
    goal_p3: JSON.stringify({ deadline: day(5), startDay: day(-30), milestones: [{ id: 'k1', title: 'Part one', date: day(2) }, { id: 'k2', title: 'Part two', date: day(5) }], taskMs: { c3: 'k1', c4: 'k1', c5: 'k2', c6: 'k2', c7: 'k2' }, measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 3 }),
    goal_p5: JSON.stringify({ paused: true, startDay: day(-300), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 } }),
  };
};
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Maths', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Spanish B1', theme: { primary: '#2196f3' } }, { id: 'p3', title: 'Read the book', theme: { primary: '#4caf50' } }, { id: 'p4', title: 'Empty one', theme: {} }, { id: 'p5', title: 'Running', theme: {} }];
const mkApi = () => ({
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, ch) => { const t = tasks.find(x => x.id === id); if (t) { Object.assign(t, ch); if (ch.isDone) t.doneOn = Date.now(); } },
  addTask: async o => { const id = 'n' + (added.length + 1); added.push(id); tasks.push(T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay, timeEstimate: o.timeEstimate || 0 })); return id; },
  deleteTask: async id => { tasks = tasks.filter(t => t.id !== id); },
  startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
});
const boot = async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = mkApi(); w.scrollTo = () => {}; w.print = () => {}; } });
  await new Promise(r => setTimeout(r, 300)); return dom;
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  setup();
  let dom = await boot(); let w = dom.window, doc = w.document; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
  const SET = () => JSON.parse(store.settings), G = k => JSON.parse(store['goal_' + k] || '{}'), task = id => tasks.find(t => t.id === id);
  const t = w.__gcTest, r6 = t.r6;
  const tab = async n => { q('.tab[data-tab=' + n + ']').click(); await wait(40); };
  const openGoal = async id => { await tab('goals'); const c = q('.goal-card[data-id=' + id + ']'); if (c) c.click(); else { t.reload(); } await wait(80); };
  const ctrlZ = async () => { doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); await wait(250); };

  // ---------- E1: undo stack, toast stays 10 s, Ctrl+Z ----------
  await tab('today');
  ok('E1 a page loads without errors', !!q('.td-left') && !errs.length, errs.join(' | '));
  const cb = q('input[data-done="a3"]'); ok('E1 checkbox for a task on Today', !!cb);
  cb.checked = true; cb.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(150);
  ok('E1 ticking a task offers Undo', task('a3').isDone && /Undo/.test(txt(q('.toast'))) && r6.undoCount() >= 1, txt(q('.toast')));
  await ctrlZ();
  ok('E1 Ctrl+Z undoes the last change (task open again)', task('a3').isDone === false);
  ok('E1 Ctrl+Z is ignored while typing', (() => { const i = q('#ql-text'); const n = r6.undoCount(); i.focus(); i.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); return r6.undoCount() === n; })());
  q('[data-act=mv][data-id=b]').click(); await wait(150);
  ok('E1 rescheduling (Tomorrow button) offers Undo', task('b').dueDay === day(1) && /Undo/.test(txt(q('.toast'))), txt(q('.toast')));
  q('.toast button').click(); await wait(200);
  ok('E1 the toast Undo moves it back', task('b').dueDay === day(0));
  ok('E1 the toast keeps Undo for 10 seconds', /action \? 10000 : 4500/.test(html));

  // ---------- H14: I have 40 minutes ----------
  // round 9 T5: folded behind "I have time…" until opened
  ok('H14 Today shows a small "I have time…" button, the chips folded away', !q('.r6-wn') && !!q('[data-act=r9-wn]'));
  q('[data-act=r9-wn]').click(); await wait(40);
  ok('H14 the box is on Today', !!q('.r6-wn') && qa('.r6-wn [data-act=r6-what]').length === 5);
  q('.r6-wn [data-act=r6-what][data-n="40"]').click(); await wait(60);
  const wl = r6.whatList(40);
  ok('H14 picks a task that fits in 40 minutes, of the goal that is behind first', wl.length && wl[0].id === 'c3' && /fits in 40m/.test(wl[0].why.join()) && /behind/.test(wl[0].why.join()), JSON.stringify(wl.slice(0, 3)));
  ok('H14 a task longer than the time comes last', wl[wl.length - 1].id === 'a2' || r6.whatList(15).slice(-1)[0].id === 'a2', JSON.stringify(wl.slice(-2)));
  ok('H14 shows one task with Start and Another', !!q('.r6-pick [data-act=track]') && !!q('.r6-pick [data-act=r6-what-next]'));
  const first = txt(q('.r6-pick-t')); q('[data-act=r6-what-next]').click(); await wait(60);
  ok('H14 Another shows a different task', txt(q('.r6-pick-t')) !== first);

  // ---------- E9 + H11: time from the past, real time factor ----------
  const gs = r6.guess('Seminar 4 exercises', 'p1');
  ok('E9 similar past tasks give the real time (median of 60 and 70 min)', gs && gs.min === 70 && gs.n === 2, JSON.stringify(gs));
  ok('E9 unrelated title gives no guess', r6.guess('Buy bread', 'p1') === null);
  const ql = q('#ql-text'); ql.value = 'Seminar 5 exercises #maths'; ql.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(400);
  ok('E9 a hint under the one-line add box', /Similar tasks took about/.test(txt(q('.r6-guess'))), txt(q('.r6-guess')));
  q('.r6-guess [data-r6use]').click(); await wait(20);
  ok('E9 Use puts the time into the line', /70m$/.test(ql.value), ql.value);
  ql.value = ''; ql.blur();
  await tab('progress');
  ok('H11 Progress says how long Maths really takes', /Maths usually takes 1\.5× your estimate/.test(txt(q('.r6-fac'))), txt(q('.r6-fac')));
  ok('H11 the hint toggle is on by default', q('#r6-fac-on') && q('#r6-fac-on').checked);

  // ---------- E2: late sub-goal ----------
  await openGoal('p2');
  const late = q('.sg[data-sg=m1] .r6-late');
  ok('E2 a late sub-goal asks what to do', !!late && !!late.querySelector('[data-act=r6-late-move]') && !!late.querySelector('[data-act=ms-done]') && !!late.querySelector('[data-act=ms-del]'));
  ok('E2 "date passed" instead of counting days late', /date passed/.test(txt(q('.sg[data-sg=m1] .sg-date'))) && !/days late/.test(txt(q('.sg[data-sg=m1] .sg-date'))), txt(q('.sg[data-sg=m1] .sg-date')));
  late.querySelector('[data-act=r6-late-move]').click(); await wait(40);
  ok('E2 New date opens a small picker', !!q('.pop [data-d]'));
  q('.pop [data-d]').click(); await wait(150);
  ok('E2 the sub-goal moves to the new date', G('p2').milestones.find(m => m.id === 'm1').date === day(3), JSON.stringify(G('p2').milestones));
  await ctrlZ();
  ok('E2 undo brings the old date back', G('p2').milestones.find(m => m.id === 'm1').date === day(-2));
  q('.sg[data-sg=m1] [data-act=r6-late-keep]').click(); await wait(150);
  ok('E2 Keep the date: asked once only', G('p2').milestones.find(m => m.id === 'm1').lateOk === day(-2) && !q('.sg[data-sg=m1] .r6-late'));

  // ---------- E3: drag a task from the goal page onto a day ----------
  await openGoal('p1');
  const row = q('.pl-plan .task[data-drag]');
  ok('E3 tasks on the goal page can be dragged', !!row);
  if (row) {
    const ev = new w.Event('dragstart', { bubbles: true }); ev.dataTransfer = { setData() {}, effectAllowed: '' }; row.dispatchEvent(ev); await wait(30);
    const dc = q('#r6-dropcal'); ok('E3 a two-week calendar shows while dragging', !!dc && qa('#r6-dropcal [data-r6day]').length >= 7);
    const id = row.dataset.drag, cell = q('#r6-dropcal [data-r6day="' + day(2) + '"]');
    const dv = new w.Event('drop', { bubbles: true }); dv.dataTransfer = {}; cell.dispatchEvent(dv); await wait(200);
    ok('E3 dropping on a day plans the task there (with Undo)', task(id).dueDay === day(2) && !q('#r6-dropcal') && /Undo/.test(txt(q('.toast'))), task(id).dueDay);
    await ctrlZ();
  }

  // ---------- H10: mistakes notebook ----------
  ok('H10 the goal page has a mistakes notebook', !!q('#r6-mist') && !!q('#r6-mk-add'));
  q('#r6-mk-what').value = 'Forgot the chain rule'; q('#r6-mk-fix').value = 'Multiply by the inner derivative';
  q('#r6-mk-add').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(150);
  const mk = (G('p1').mistakes || [])[0];
  ok('H10 a mistake is saved, due tomorrow', mk && mk.what === 'Forgot the chain rule' && mk.due === day(1) && mk.step === 0, JSON.stringify(mk));
  // make it due today, then revise it on Today
  const g1 = G('p1'); g1.mistakes[0].due = day(0); store.goal_p1 = JSON.stringify(g1); t.reload(); await wait(50);
  dom.window.close(); dom = await boot(); w = dom.window; doc = w.document; w.addEventListener('error', e => errs.push(e.message));
  await (async () => { doc.querySelector('.tab[data-tab=today]').click(); await wait(60); })();
  ok('H10 a due mistake comes back on Today', /Revise mistakes/.test(txt(doc.querySelector('.r6-mist-today'))) && /chain rule/.test(txt(doc.querySelector('.r6-mist-today'))));
  doc.querySelector('.r6-mist-today [data-act=r6-mk-got]').click(); await wait(150);
  ok('H10 Got it right: next revision in 3 days', G('p1').mistakes[0].step === 1 && G('p1').mistakes[0].due === day(3), JSON.stringify(G('p1').mistakes[0]));

  // ---------- H5: minimum day ----------
  const qd = s => doc.querySelector(s), td = id => tasks.find(x => x.id === id);
  ok('H5 a Bad day button on Today', !!qd('[data-act=r6-bad]'));
  qd('[data-act=r6-bad]').click(); await wait(300);
  ok('H5 only the smallest task of each top goal stays today', td('a3').dueDay === day(0) && td('b').dueDay === day(0) && td('a').dueDay === day(1) && td('a2').dueDay === day(1), [td('a').dueDay, td('a2').dueDay, td('a3').dueDay, td('b').dueDay].join());
  ok('H5 today is stored as a minimum day', (SET().minDays || []).indexOf(day(0)) >= 0 && dom.window.__gcTest.r6.isMinDay(day(0)));
  ok('H5 pace skips it like a day off', dom.window.__gcTest.r3.offDays(day(0), day(0)) === 1);
  ok('H5 Today says Minimum day', /Minimum day/.test(txt(qd('.hero-close'))));
  doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); await wait(350);
  ok('H5 undo: tasks back and a normal day', td('a').dueDay === day(0) && td('a2').dueDay === day(0) && (SET().minDays || []).indexOf(day(0)) < 0, [td('a').dueDay, JSON.stringify(SET().minDays)].join());

  // ---------- E15: partly done ----------
  dom.window.__gcTest.reload(); await wait(80);
  doc.querySelector('[data-act=move][data-id=a2]').click(); await wait(60);
  const pb = qd('.modal [data-r6part]'); ok('E15 the task dialog has Partly done', !!pb);
  pb.click(); await wait(60);
  qd('#r6-p-a').value = '3'; qd('#r6-p-b').value = '5'; qd('#r6-p-a').dispatchEvent(new w.Event('input', { bubbles: true })); await wait(20);
  ok('E15 "Did 3 of 5" sets the rest to 2/5 of the estimate (25 min)', qd('#r6-p-min').value === '25' && /rest: 2 of 5/.test(qd('#r6-p-t').value), qd('#r6-p-min').value + ' ' + qd('#r6-p-t').value);
  qd('.modal [data-ok]').click(); await wait(300);
  const rest = tasks.find(x => /Limits worksheet \(rest/.test(x.title));
  ok('E15 the task is done and a new task keeps the rest for tomorrow', td('a2').isDone && rest && rest.timeEstimate === 25 * M && rest.dueDay === day(1) && rest.projectId === 'p1', JSON.stringify(rest));
  doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); await wait(350);
  ok('E15 undo removes the new task and reopens the old one', !td('a2').isDone && !tasks.some(x => /\(rest/.test(x.title)));

  // ---------- E4: tomorrow's first three ----------
  qd('[data-act=close-day]').click(); await wait(60);
  ok('E4 Close the day asks for three tasks', !!qd('#cd-first') && !!qd('#cd-first2') && !!qd('#cd-first3'));
  const picks = ['#cd-first', '#cd-first2', '#cd-first3'].map(s => qd(s).value);
  ok('E4 three different tasks are suggested', picks.every(Boolean) && new Set(picks).size === 3, picks.join());
  qd('.modal [data-ok]').click(); await wait(400);
  const ft = SET().firstTasks;
  ok('E4 saved as tomorrow\'s first tasks, all planned for tomorrow', ft && ft.day === day(1) && ft.ids.length === 3 && ft.ids.every(id => td(id).dueDay === day(1)) && SET().firstTask.id === ft.ids[0], JSON.stringify(ft));
  // the next morning
  const s2 = SET(); s2.firstTasks.day = day(0); store.settings = JSON.stringify(s2); ft.ids.forEach(id => { td(id).dueDay = day(0); td(id).isDone = false; });
  dom.window.close(); dom = await boot(); w = dom.window; doc = w.document; doc.querySelector('.tab[data-tab=today]').click(); await wait(60);
  ok('E4 Today starts with the three picks', doc.querySelectorAll('.r6-start .r6-st').length === 3 && doc.querySelectorAll('.start-card').length === 1);

  // ---------- E6: move all dates ----------
  const q2 = s => doc.querySelector(s);
  q2('.tab[data-tab=goals]').click(); await wait(40); q2('.goal-card[data-id=p2]').click(); await wait(80);
  ok('E6 the goal page has a More button', !!q2('.gp-top [data-act=goal-menu]'));
  q2('.gp-top [data-act=goal-menu]').click(); await wait(40);
  q2('.modal [data-k=r6shift]').click(); await wait(40);
  q2('#r6-sh-n').value = '3'; q2('#r6-sh-t').checked = true; q2('#r6-sh-dl').checked = true; q2('#r6-sh-n').dispatchEvent(new w.Event('input', { bubbles: true })); await wait(20);
  ok('E6 a preview lists the new dates', /Test oral/.test(txt(q2('#r6-sh-pv'))) && /Deadline/.test(txt(q2('#r6-sh-pv'))));
  q2('.modal [data-ok]').click(); await wait(300);
  const g2 = G('p2');
  ok('E6 sub-goals, task days and the deadline all move 3 days', g2.milestones.find(m => m.id === 'm2').date === day(33) && g2.milestones.find(m => m.id === 'm1').date === day(1) && g2.deadline === day(63) && tasks.find(x => x.id === 'b2').dueDay === day(6), JSON.stringify([g2.milestones, g2.deadline, tasks.find(x => x.id === 'b2').dueDay]));
  doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); await wait(350);
  ok('E6 undo puts every date back', G('p2').deadline === day(60) && G('p2').milestones.find(m => m.id === 'm2').date === day(30) && tasks.find(x => x.id === 'b2').dueDay === day(3));

  // ---------- L5: goal document ----------
  const gd = w.__gcTest.r6.goalDoc('p1');
  ok('L5 the goal document has the goal, its tasks and the mistakes', /<h1>Maths<\/h1>/.test(gd) && /Integrals practice/.test(gd) && /chain rule/.test(gd) && /Seminar 3 exercises/.test(gd));
  ok('L5 menu entry Save as a document', (() => { q2('.gp-top [data-act=goal-menu]').click(); const b = !!q2('.modal [data-k=r6doc]'); doc.querySelector('.modal [data-x]').click(); return b; })());

  // ---------- H7: three ways back ----------
  const rm = w.__gcTest.r6.recoverMore('p3');
  ok('H7 a behind goal with sub-goals gets "drop a sub-goal"', rm.some(o => o.k === 'sgdrop'), JSON.stringify(rm));
  q2('.tab[data-tab=goals]').click(); await wait(40); q2('.goal-card[data-id=p3]').click(); await wait(80);
  const bc = q2('.r6-behind');
  ok('H7 the goal page shows up to 3 choices with numbers', !!bc && bc.querySelectorAll('.r6-rc').length >= 2 && bc.querySelectorAll('.r6-rc').length <= 3, bc ? bc.querySelectorAll('.r6-rc').length : 'none');
  const di = [...bc.querySelectorAll('[data-act=r6-rc]')].find(b => /Drop/.test(b.textContent));
  ok('H7 one choice drops a sub-goal', !!di);
  if (di) {
    di.click(); await wait(400);
    const g3 = G('p3'), dropped = ['k1', 'k2'].find(k => !g3.milestones.some(m => m.id === k));
    ok('H7 the sub-goal is gone and its open tasks went to the Inbox', !!dropped && Object.keys(g3.taskMs).every(k => g3.taskMs[k] !== dropped) && tasks.filter(x => x.projectId === 'INBOX_PROJECT').length >= 2, JSON.stringify(g3.milestones.map(m => m.id)));
    doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); await wait(400);
    ok('H7 undo brings the sub-goal and its tasks back', G('p3').milestones.length === 2 && !tasks.some(x => x.projectId === 'INBOX_PROJECT'));
  }

  // ---------- E8: copy last week ----------
  tasks.find(x => x.id === 'lw2').dueDay = wsDay(-4); await w.__gcTest.reload(); await wait(60); // Close the day moved it
  const ci = w.__gcTest.r6.copyItems();
  ok('E8 last week: the done task is copied, the open one moves, same weekday', ci.some(x => x.id === 'lw1' && !x.move) && ci.some(x => x.id === 'lw2' && x.move), JSON.stringify(ci));
  q2('.tab[data-tab=review]').click(); await wait(60);
  ok('E8 the Week page has Copy last week\'s plan and Weekly reset', !!q2('[data-act=r6-copy-week]') && !!q2('.r6-wk [data-act=r6-reset]'));
  q2('[data-act=r6-copy-week]').click(); await wait(60);
  ok('E8 a preview with ticks', doc.querySelectorAll('.modal [data-r6c]').length === ci.length);
  q2('.modal [data-ok]').click(); await wait(400);
  const copy = tasks.find(x => x.title === 'Vocabulary list' && x.id !== 'lw1');
  ok('E8 new copy this week and the open task moved', copy && copy.projectId === 'p2' && copy.timeEstimate === 25 * M && copy.dueDay >= day(0) && tasks.find(x => x.id === 'lw2').dueDay >= wsDay(0), JSON.stringify(copy));
  doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); await wait(400);
  ok('E8 undo deletes the copy and moves the task back', !tasks.some(x => x.title === 'Vocabulary list' && x.id !== 'lw1') && tasks.find(x => x.id === 'lw2').dueDay === wsDay(-4));

  // ---------- H6: weekly reset ----------
  q2('.r6-wk [data-act=r6-reset]').click(); await wait(40);
  ok('H6 step 1 is the Inbox', /Empty the Inbox/.test(txt(q2('.modal'))));
  q2('.modal [data-r6n]').click(); await wait(30); ok('H6 step 2 deadlines', /Deadlines up to/.test(txt(q2('.modal'))));
  q2('.modal [data-r6n]').click(); await wait(30); ok('H6 step 3 three results', doc.querySelectorAll('.modal [data-r6res]').length === 3);
  doc.querySelectorAll('.modal [data-r6res]')[0].value = 'Finish chapter 3';
  q2('.modal [data-r6n]').click(); await wait(30); ok('H6 step 4 does the plan fit', /Does the plan fit/.test(txt(q2('.modal'))) && doc.querySelectorAll('.modal .r6-fit .bar').length === 7);
  q2('.modal [data-r6f]').click(); await wait(200);
  const wr = SET().weekReset, key = Object.keys(wr.picks || {})[0];
  ok('H6 saved: done for the week, with the results', wr.done === key && wr.picks[key][0] === 'Finish chapter 3', JSON.stringify(wr));

  // ---------- L14 + L4 ----------
  ok('L14 tidy-up finds the empty goal and the long-parked one', (() => { const x = w.__gcTest.r6.tidyItems(); return x.indexOf('p4') >= 0 && x.indexOf('p5') >= 0 && x.indexOf('p1') < 0; })(), JSON.stringify(w.__gcTest.r6.tidyItems()));
  q2('.tab[data-tab=settings]').click(); await wait(40);
  ok('L14 Settings has Yearly tidy-up', !!q2('[data-act=r6-tidy]'));
  q2('[data-act=r6-tidy]').click(); await wait(40);
  doc.querySelector('.modal [data-pid=p4] [data-tk=arch]').click(); await wait(150);
  ok('L14 Archive works (and can be undone)', G('p4').archived === true && /Undo/.test(txt(q2('.toast'))));
  doc.querySelector('.modal [data-x]').click(); await wait(150);
  ok('L14 closing marks the tidy-up as done this year', SET().tidyLast === day(0));
  const y = day(-8).slice(0, 4), yd = w.__gcTest.r6.yearDoc(y); // the year of the finished tasks (8 days ago: last year in the first days of January)
  ok('L4 the year file lists goals, hours and tasks done', /My year /.test(yd) && /Maths/.test(yd) && /Seminar 3 exercises/.test(yd) && /tasks done/.test(yd));
  ok('L4 History offers Save <year>', (() => { const b = doc.createElement('button'); b.dataset.act = 'go-tab'; b.dataset.t = 'history'; doc.getElementById('view').appendChild(b); b.click(); return !!doc.querySelector('[data-act=r6-year][data-y="' + y + '"]'); })());

  ok('no errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
