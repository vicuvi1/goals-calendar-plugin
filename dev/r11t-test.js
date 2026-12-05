// Round 11 T (tasks): T1 rename in place, T2 repeat (incl. no doubles), T3 sub-tasks in a fold, T4 notes on a row,
// T5 search (Ctrl+K), T6 trash, T7 select many on the goal page and the calendar (delete, sub-goal).
// usage: node r11t-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
// The calendar part picks today's task and the ones 2 and 3 days ahead in one month view: in the last 3 days of a month
// the whole test runs as if it were 4 days earlier (the clock here and in the page), so it passes on any date.
const dateBack = (() => { const n = new Date(), last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(); return n.getDate() > last - 3 ? 4 * 86400000 : 0; })();
const shiftDate = B => dateBack ? class extends B { constructor(...a) { if (a.length) super(...a); else super(B.now() - dateBack); } static now() { return B.now() - dateBack; } } : B;
global.Date = shiftDate(Date);
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'g1', tagIds: [], subTaskIds: [], created: 1, notes: '' }, o);
let tasks = [
  T('a', 'Grammar unit 4', { dueDay: day(0), timeEstimate: 45 * 60000, notes: 'pages 30-34, see https://example.com/grammar/unit4.' }),
  T('b', 'Listening', { dueDay: day(0), timeEstimate: 30 * 60000 }),
  T('c', 'Old vocabulary', { dueDay: day(1), timeEstimate: 20 * 60000 }),
  T('p', 'Essay', { dueDay: day(0), subTaskIds: ['s1', 's2', 's3'] }),
  T('s1', 'Outline', { parentId: 'p', timeEstimate: 15 * 60000 }), T('s2', 'Draft', { parentId: 'p', timeEstimate: 40 * 60000 }), T('s3', 'Proofread', { parentId: 'p', isDone: true, doneOn: Date.now() }),
  T('r', 'Daily flashcards', { dueDay: day(0), repeatCfgId: 'rc1' }),
  T('m1', 'Maths sheet 3', { projectId: 'g2', dueDay: day(2), timeEstimate: 60 * 60000 }),
  T('m2', 'Maths sheet 4', { projectId: 'g2', dueDay: day(3), timeEstimate: 60 * 60000 }),
  T('i1', 'Español oral practice', { projectId: 'INBOX_PROJECT', dueDay: day(0) }),
  T('done1', 'Finished thing', { isDone: true, doneOn: Date.now(), dueDay: day(0) }),
];
const archived = [T('ar', 'Archived one', { isDone: true, doneOn: Date.now() - 9 * 86400000, dueDay: day(-9) })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'g1', title: 'Spanish B1', theme: { primary: '#3f51b5' } }, { id: 'g2', title: 'Maths AM', theme: { primary: '#e91e63' } }];
const store = {
  settings: JSON.stringify({ dayLimits: [600, 600, 600, 600, 600, 600, 600], weekStart: 1, lastReviewDay: day(-1) }),
  goal_g1: JSON.stringify({ startDay: day(-20), deadline: day(40), milestones: [{ id: 'ms1', title: 'Unit 4 done', date: day(10) }, { id: 'ms2', title: 'Mock exam', date: day(30) }], taskMs: { a: 'ms1', r: 'ms1' }, measure: { type: 'hours', total: 30, weekly: 3 },
    comments: [{ id: 'c1', at: Date.now() - 86400000, text: 'Felt good about the listening today' }], notes: 'Teacher said: focus on the subjunctive' }),
  goal_g2: JSON.stringify({ startDay: day(-5), deadline: day(30), milestones: [{ id: 'mx', title: 'Sheets 1-5', date: day(12) }], taskMs: {}, measure: { type: 'tasks', total: 0 } }),
};
const cfgs = { rc1: { id: 'rc1', quickSetting: 'DAILY', repeatCycle: 'DAILY', repeatEvery: 1, isPaused: false } };
let n = 0, nc = 1; const calls = { upd: [], add: [], del: [], addRep: [], updRep: [], reorder: [], persist: [] };
const api = {
  getTasks: async () => tasks.map(t => ({ ...t, subTaskIds: (t.subTaskIds || []).slice() })), getArchivedTasks: async () => archived.map(t => ({ ...t })), getAllProjects: async () => projects.map(p => ({ ...p })),
  getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => { if (k === 'trash' && api.trashBroken) throw new Error('offline'); return store[k] || null; },
  persistDataSynced: async (s, k) => { calls.persist.push(k); store[k] = s; },
  updateTask: async (id, u) => { calls.upd.push([id, JSON.parse(JSON.stringify(u))]); const t = tasks.find(x => x.id === id); if (!t) throw new Error('no task'); Object.assign(t, u); },
  addTask: async o => {
    const id = 'n' + (++n); calls.add.push(Object.assign({ id }, o));
    const t = T(id, o.title, { projectId: o.projectId || null, timeEstimate: o.timeEstimate || 0, dueDay: o.dueDay || null, notes: o.notes || '', isDone: !!o.isDone, tagIds: o.tagIds || [], created: 100 + n });
    if (o.parentId) { t.parentId = o.parentId; const p = tasks.find(x => x.id === o.parentId); if (p) p.subTaskIds = (p.subTaskIds || []).concat([id]); }
    tasks.push(t); return id;
  },
  deleteTask: async id => { calls.del.push(id); const t = tasks.find(x => x.id === id); const kids = t ? t.subTaskIds || [] : []; tasks = tasks.filter(x => x.id !== id && kids.indexOf(x.id) < 0); tasks.forEach(x => { if (x.subTaskIds) x.subTaskIds = x.subTaskIds.filter(k => k !== id); }); },
  getAppState: async () => ({ taskRepeatCfgs: JSON.parse(JSON.stringify(cfgs)) }),
  // like the app: a task that already repeats is refused
  addTaskRepeatCfg: async (taskId, s) => { calls.addRep.push([taskId, JSON.parse(JSON.stringify(s))]); const t = tasks.find(x => x.id === taskId); if (!t || t.repeatCfgId || t.parentId) throw new Error('refused'); const id = 'rc' + (++nc); cfgs[id] = Object.assign({ id, isPaused: false, repeatCycle: 'DAILY', repeatEvery: 1 }, s); t.repeatCfgId = id; return id; },
  updateTaskRepeatCfg: async (id, s) => { calls.updRep.push([id, JSON.parse(JSON.stringify(s))]); if (!cfgs[id]) throw new Error('no cfg'); Object.assign(cfgs[id], s); },
  reorderTasks: async (ids, ctx, type) => { calls.reorder.push([ids.slice(), ctx, type]); const p = tasks.find(x => x.id === ctx); if (p && type === 'task') p.subTaskIds = ids.slice(); },
  startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.Date = shiftDate(w.Date); w.PluginAPI = api; w.scrollTo = () => {}; } });
  await wait(500);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const G = k => JSON.parse(store[k]), task = id => tasks.find(t => t.id === id), R = w.__gcTest.r11t;
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const key = (el, k, o) => { const e = new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})); el.dispatchEvent(e); return e; };
  // the task two days ahead is in the next month on the last days of a month: the calendar then moves on to it
  const tab = async t => { q('[data-tab=' + t + ']').click(); await wait(80); if (t === 'calendar' && !q('.chip[data-task="m1"]') && q('[data-act=next]')) { q('[data-act=next]').click(); await wait(80); } };
  const ck = id => qa('input[data-done]').find(x => x.dataset.done === id);
  const row = id => { const c = ck(id); return c && c.parentElement; };
  const title = id => row(id) && row(id).querySelector(':scope > .t, :scope > .sg-rt');
  const toastBtn = () => q('#toast-root button');
  const undo = async () => { const b = toastBtn(); if (b) b.click(); await wait(250); await R.wait(); };
  const submit = f => f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  const openGoal = async pid => { await tab('goals'); q('.goal-card[data-id=' + pid + '] h3, [data-act=open-goal][data-id=' + pid + ']').click(); await wait(150); };
  const trash = () => store.trash ? JSON.parse(store.trash).items : [];

  // ================= T1: rename in place =================
  await tab('today');
  ok('r0 a task title is focusable and says it can be renamed', title('b') && title('b').getAttribute('tabindex') === '0' && /rename/i.test(title('b').title));
  title('b').click(); await wait(20);
  let inp = q('.r11-ren');
  ok('r1 a click on the title puts a box in its place, with the title, focused', !!inp && inp.value === 'Listening' && doc.activeElement === inp && title('b').style.display === 'none');
  inp.value = 'Listening: podcast 12'; const u0 = calls.upd.length;
  key(inp, 'Enter'); await wait(250);
  const ru = calls.upd.slice(u0);
  ok('r2 Enter saves with one update (title only)', ru.length === 1 && ru[0][0] === 'b' && JSON.stringify(ru[0][1]) === JSON.stringify({ title: 'Listening: podcast 12' }), JSON.stringify(ru));
  ok('r2 the row shows the new title, the box is gone, a toast with Undo', task('b').title === 'Listening: podcast 12' && !q('.r11-ren') && /Listening: podcast 12/.test(txt(title('b'))) && /Renamed/.test(txt(q('#toast-root'))) && !!toastBtn());
  ok('r2 the focus goes back to the title', doc.activeElement === title('b'));
  await undo(); ok('r3 Undo puts the old title back', task('b').title === 'Listening');
  title('b').click(); await wait(20); q('.r11-ren').value = 'Something else'; const u1 = calls.upd.length;
  key(q('.r11-ren'), 'Escape'); await wait(80);
  ok('r4 Escape cancels: no update, the title is back', calls.upd.length === u1 && !q('.r11-ren') && title('b').style.display === '' && task('b').title === 'Listening');
  title('b').click(); await wait(20); q('.r11-ren').value = '   '; key(q('.r11-ren'), 'Enter'); await wait(80);
  ok('r5 an empty title is refused, nothing saved', calls.upd.length === u1 && task('b').title === 'Listening' && /needs a title/.test(txt(q('#toast-root'))));
  title('b').click(); await wait(20); q('.r11-ren').value = 'Listening (blur)'; q('.r11-ren').blur(); await wait(250);
  ok('r6 leaving the box saves too', task('b').title === 'Listening (blur)');
  await R.ren('b'); q('.r11-ren').value = 'Listening'; key(q('.r11-ren'), 'Enter'); await wait(250);
  ck('i1').focus(); key(ck('i1'), 'F2'); await wait(20);
  ok('r7 F2 on a focused row renames that task', !!q('.r11-ren') && q('.r11-ren').value === 'Español oral practice');
  key(q('.r11-ren'), 'Escape'); await wait(30);
  title('i1').focus(); key(title('i1'), 'Enter'); await wait(20);
  ok('r8 Enter on a focused title opens the box (keyboard only)', !!q('.r11-ren') && q('.r11-ren').value === 'Español oral practice');
  key(q('.r11-ren'), 'Escape'); await wait(30);
  // no modal opened by the Enter
  ok('r8 …and opens no dialog', !q('#modal-root .modal'));
  // calendar chip: too small in jsdom (width 0) -> the small Edit dialog
  await tab('calendar'); const chip = q('.chip[data-task="m1"]'); chip.focus(); key(chip, 'F2'); await wait(80);
  ok('r9 F2 on a narrow calendar chip opens the small Edit with the title focused', !!q('#r10-t') && doc.activeElement === q('#r10-t'));
  q('#modal-root [data-x]').click(); await wait(30);
  // goal page and sub-goal cards
  await openGoal('g1');
  const gpT = qa('.pl-plan .task > .t').find(x => /Old vocabulary/.test(x.textContent));
  gpT.click(); await wait(20); ok('r10 the goal page list renames in place', !!q('.r11-ren') && q('.r11-ren').value === 'Old vocabulary'); key(q('.r11-ren'), 'Escape'); await wait(30);
  const sgBtn = q('.sg[data-sg=ms1] [data-act=sg-tasks]'); if (sgBtn) { sgBtn.click(); await wait(80); }
  const sgT = q('.sg[data-sg=ms1] .sg-row .sg-rt'); sgT.click(); await wait(20);
  ok('r11 a sub-goal card row renames in place', !!q('.r11-ren') && q('.sg[data-sg=ms1] .r11-ren') && q('.r11-ren').value === 'Grammar unit 4');
  q('.r11-ren').value = 'Grammar unit 4A'; key(q('.r11-ren'), 'Enter'); await wait(250);
  ok('r11 …and saves', task('a').title === 'Grammar unit 4A'); await undo();

  // ================= T2: repeat =================
  ok('p1 the app config reads as a short sign', R.repOf({ quickSetting: 'DAILY' }) === 'daily' && R.repOf({ quickSetting: 'MONDAY_TO_FRIDAY' }) === 'weekdays' && R.repOf({ quickSetting: 'CUSTOM', repeatCycle: 'DAILY', repeatEvery: 3 }) === 'n:3' &&
    R.repOf({ quickSetting: 'CUSTOM', repeatCycle: 'WEEKLY', repeatEvery: 1, monday: true, wednesday: true }) === 'w:1,3' && R.repOf({ quickSetting: 'MONTHLY_CURRENT_DATE' }) === 'monthly' && R.repOf({ quickSetting: 'DAILY', isPaused: true }) === 'none' && R.repOf({ quickSetting: 'YEARLY_CURRENT_DATE' }) === 'other');
  const sw = R.sched('w:1,5', day(0), day(40));
  ok('p1 a sign becomes the app schedule', sw.quickSetting === 'CUSTOM' && sw.repeatCycle === 'WEEKLY' && sw.monday && sw.friday && !sw.tuesday && sw.startDate === day(0) && sw.repeatUntilDay === day(40) && R.sched('n:3', day(0)).repeatEvery === 3 && R.sched('daily', day(0)).quickSetting === 'DAILY');
  const editRep = async (id, setFn) => { w.__gcTest.r10.edit(id); await wait(120); const box = q('#modal-root [data-r11rep]'); if (box && setFn) setFn(box); return box; };
  const save = async () => { submit(q('#r10-ef')); await wait(350); };
  let box = await editRep('b');
  ok('p2 Edit has a Repeat field with the six choices', !!box && [...box.querySelectorAll('.r11-rs option')].map(o => o.value).join() === 'none,daily,weekdays,n,w,monthly' && box.querySelector('.r11-rs').value === 'none');
  box.querySelector('.r11-rs').value = 'w'; fire(box.querySelector('.r11-rs'), 'change');
  ok('p2 Weekly shows the days, with the task\'s weekday ticked', !box.querySelector('.r11-rw').hidden && box.querySelectorAll('[data-r11wd]:checked').length === 1 && box.querySelector('.r11-rn').hidden);
  box.querySelectorAll('[data-r11wd]').forEach(c => { c.checked = false; });
  await save(); ok('p2 Weekly with no day is refused in place', /at least one day/.test(txt(q('#r10-err'))) && calls.addRep.length === 0);
  box.querySelector('.r11-rs').value = 'daily'; fire(box.querySelector('.r11-rs'), 'change'); await save();
  ok('p3 Every day: addTaskRepeatCfg once, from today, until the goal deadline', calls.addRep.length === 1 && calls.addRep[0][0] === 'b' && calls.addRep[0][1].quickSetting === 'DAILY' && calls.addRep[0][1].startDate === day(0) && calls.addRep[0][1].repeatUntilDay === day(40), JSON.stringify(calls.addRep));
  ok('p3 the toast says so, with Undo', /Repeats every day/.test(txt(q('#toast-root'))) && !!toastBtn() && !!task('b').repeatCfgId);
  const cidB = task('b').repeatCfgId;
  box = await editRep('b'); await wait(60);
  ok('p4 Edit shows the current repeat (read from the app)', box.dataset.orig === 'daily' && box.querySelector('.r11-rs').value === 'daily' && !box.querySelector('.r11-rs').disabled);
  const a0 = calls.addRep.length, u2 = calls.updRep.length, t0 = calls.upd.length; await save();
  ok('p5 saving again without a change makes no call (no doubles)', calls.addRep.length === a0 && calls.updRep.length === u2 && calls.upd.length === t0 && !q('#r10-ef'));
  box = await editRep('b'); await wait(60); box.querySelector('.r11-rs').value = 'w'; fire(box.querySelector('.r11-rs'), 'change');
  box.querySelectorAll('[data-r11wd]').forEach(c => { c.checked = c.dataset.r11wd === '1' || c.dataset.r11wd === '3'; }); await save();
  const ur = calls.updRep.slice(u2);
  ok('p6 changing it changes the same repeat (update, never a second add)', calls.addRep.length === a0 && ur.length === 1 && ur[0][0] === cidB && ur[0][1].repeatCycle === 'WEEKLY' && ur[0][1].monday && ur[0][1].wednesday && !ur[0][1].friday && ur[0][1].isPaused === false, JSON.stringify(ur));
  await undo(); ok('p6 Undo puts the old repeat back', cfgs[cidB].quickSetting === 'DAILY');
  box = await editRep('b'); await wait(60); box.querySelector('.r11-rs').value = 'n'; fire(box.querySelector('.r11-rs'), 'change');
  ok('p7 Every N days shows the number', !box.querySelector('.r11-rn').hidden); box.querySelector('.r11-rni').value = '3'; await save();
  ok('p7 every 3 days', cfgs[cidB].repeatCycle === 'DAILY' && cfgs[cidB].repeatEvery === 3 && cfgs[cidB].quickSetting === 'CUSTOM');
  box = await editRep('b'); await wait(60); box.querySelector('.r11-rs').value = 'none'; fire(box.querySelector('.r11-rs'), 'change'); await save();
  ok('p8 "Does not repeat" pauses the app\'s repeat', cfgs[cidB].isPaused === true && /no longer repeats/.test(txt(q('#toast-root'))));
  // idempotency across devices: the dialog was opened before another device set up the repeat
  box = await editRep('c'); ok('p9 a task without a repeat starts at none', box.dataset.orig === 'none');
  cfgs.rcX = { id: 'rcX', quickSetting: 'DAILY', isPaused: false }; task('c').repeatCfgId = 'rcX';
  box.querySelector('.r11-rs').value = 'daily'; fire(box.querySelector('.r11-rs'), 'change');
  const a1 = calls.addRep.length, u3 = calls.updRep.length; await save();
  ok('p9 another device already made it repeat daily: nothing is added or changed', calls.addRep.length === a1 && calls.updRep.length === u3);
  w.__gcTest.reload(); await wait(80);
  task('m1').repeatCfgId = ''; box = await editRep('m1'); cfgs.rcY = { id: 'rcY', quickSetting: 'DAILY', isPaused: false }; task('m1').repeatCfgId = 'rcY';
  box.querySelector('.r11-rs').value = 'weekdays'; fire(box.querySelector('.r11-rs'), 'change'); await save();
  ok('p10 …and when it differs, that repeat is changed, not a second one added', calls.addRep.length === a1 && calls.updRep.length === u3 + 1 && calls.updRep[u3][0] === 'rcY' && calls.updRep[u3][1].quickSetting === 'MONDAY_TO_FRIDAY');
  // a double click on Save makes one repeat
  box = await editRep('done1'); box.querySelector('.r11-rs').value = 'monthly'; fire(box.querySelector('.r11-rs'), 'change');
  const a2 = calls.addRep.length; submit(q('#r10-ef')); submit(q('#r10-ef')); await wait(400);
  ok('p11 two quick saves make one repeat', calls.addRep.length === a2 + 1 && calls.addRep[a2][1].quickSetting === 'MONTHLY_CURRENT_DATE', JSON.stringify(calls.addRep.slice(a2)));
  if (q('#modal-root [data-x]')) q('#modal-root [data-x]').click(); await wait(30);
  w.__gcTest.r10.edit('s1'); await wait(80); ok('p12 a sub-task has no Repeat field (it follows its parent)', !!q('#r10-ef') && !q('#modal-root [data-r11rep]')); q('#modal-root [data-x]').click(); await wait(20);
  // the goal page add form
  await openGoal('g1');
  const qaBox = q('#qa [data-r11rep]'); ok('p13 the goal page add form has Repeat', !!qaBox);
  q('#qa-title').value = 'Speaking club'; qaBox.querySelector('.r11-rs').value = 'weekdays'; fire(qaBox.querySelector('.r11-rs'), 'change');
  const a3 = calls.addRep.length, ad0 = calls.add.length; submit(q('#qa')); await wait(400);
  const made = calls.add[ad0];
  ok('p13 adding with Weekdays makes the task, then its repeat', !!made && made.title === 'Speaking club' && calls.addRep.length === a3 + 1 && calls.addRep[a3][0] === made.id && calls.addRep[a3][1].quickSetting === 'MONDAY_TO_FRIDAY' && /Repeats on weekdays/.test(txt(q('#toast-root'))));
  ok('p13 the form is back to "Does not repeat"', q('#qa [data-r11rep] .r11-rs').value === 'none');
  const sgB = q('.sg[data-sg=ms1] [data-act=sg-tasks]'); if (sgB && sgB.getAttribute('aria-expanded') !== 'true') { sgB.click(); await wait(80); }
  ok('p14 …and in the goal page list (round 2 mark)', qa('.pl-plan .task').some(x => /Daily flashcards/.test(x.textContent) && x.querySelector('[title="Repeating task"]')));
  await tab('calendar'); if (!q('.chip[data-task="r"]') && q('[data-act=cal-today]')) { q('[data-act=cal-today]').click(); await wait(80); } // today's task: back to this month
  ok('p14 …and on a calendar chip', !!q('.chip[data-task="r"].r11-rp'));
  const keepAdd = api.addTaskRepeatCfg; delete api.addTaskRepeatCfg;
  w.__gcTest.r10.edit('c'); await wait(80); ok('p15 an app without repeat support shows no Repeat field', !q('#modal-root [data-r11rep]')); q('#modal-root [data-x]').click(); await wait(20);
  api.addTaskRepeatCfg = keepAdd;

  // ================= T3: sub-tasks =================
  await tab('today');
  let fold = q('.r11-fold[data-r11p="p"]');
  ok('s1 a task with sub-tasks has a fold, open, with all its sub-tasks (done too)', !!fold && fold.querySelector('.r11-ft').getAttribute('aria-expanded') === 'true' && [...fold.querySelectorAll('.r11-sr')].map(x => x.dataset.r11sub).join() === 's1,s2,s3' && /Sub-tasks 1\/3/.test(txt(fold.querySelector('.r11-ft'))));
  ok('s1 no second (old) list of sub-tasks', qa('.task.sub').filter(x => /Outline/.test(x.textContent)).length === 1);
  fold.querySelector('.r11-ft').click(); await wait(60);
  ok('s2 the fold closes and remembers', q('.r11-fold[data-r11p="p"] .r11-ft').getAttribute('aria-expanded') === 'false' && !q('.r11-fold[data-r11p="p"] .r11-sr'));
  q('.r11-fold[data-r11p="p"] .r11-ft').click(); await wait(60);
  const u4 = calls.upd.length; ck('s1').checked = true; fire(ck('s1'), 'change'); await wait(250);
  ok('s3 ticking a sub-task marks it done', calls.upd.slice(u4).some(c => c[0] === 's1' && c[1].isDone === true) && task('s1').isDone);
  ck('s1').checked = false; fire(ck('s1'), 'change'); await wait(250);
  const sin = q('.r11-sadd[data-r11add="p"] .r11-sin'); sin.value = 'Bibliography'; const ad1 = calls.add.length;
  submit(q('.r11-sadd[data-r11add="p"]')); await wait(300);
  const sa = calls.add[ad1];
  ok('s4 adding a sub-task: addTask with the parent and its goal', !!sa && sa.title === 'Bibliography' && sa.parentId === 'p' && sa.projectId === 'g1' && [...q('.r11-fold[data-r11p="p"]').querySelectorAll('.r11-sr')].length === 4);
  ok('s4 the add box keeps the focus for the next one', doc.activeElement === q('.r11-sadd[data-r11add="p"] .r11-sin'));
  const ord0 = JSON.stringify(G('settings').todayOrder || null), rr = calls.reorder.length;
  ck('s1').focus(); const ke = key(ck('s1'), 'ArrowDown', { altKey: true }); await wait(250);
  ok('s5 Alt+↓ on a sub-task moves it down (reorderTasks for the parent)', calls.reorder.length === rr + 1 && calls.reorder[rr][1] === 'p' && calls.reorder[rr][2] === 'task' && calls.reorder[rr][0].join() === 's2,s1,s3,' + sa.id && ke.defaultPrevented, JSON.stringify(calls.reorder.slice(rr)));
  ok('s5 the list shows the new order, the moved one keeps the focus', [...q('.r11-fold[data-r11p="p"]').querySelectorAll('.r11-sr')].map(x => x.dataset.r11sub).slice(0, 2).join() === 's2,s1' && doc.activeElement === ck('s1'));
  ok('s5 Today\'s own order of tasks is not touched', JSON.stringify(G('settings').todayOrder || null) === ord0);
  key(ck('s1'), 'ArrowUp', { altKey: true }); await wait(250);
  ok('s6 Alt+↑ moves it back', task('p').subTaskIds.slice(0, 2).join() === 's1,s2');
  // drag
  const dragEv = (el, type, y) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); e.clientY = y || 0; e.dataTransfer = { setData() {}, effectAllowed: '', dropEffect: '' }; el.dispatchEvent(e); return e; };
  const srow = id => q('.r11-sr[data-r11sub="' + id + '"]');
  const rr2 = calls.reorder.length;
  dragEv(srow('s3'), 'dragstart'); dragEv(srow('s1'), 'dragover', -5); const de = dragEv(srow('s1'), 'drop', -5); await wait(250);
  ok('s7 dragging a sub-task above another reorders them', calls.reorder.length === rr2 + 1 && calls.reorder[rr2][0].slice(0, 3).join() === 's3,s1,s2' && de.defaultPrevented, JSON.stringify(calls.reorder.slice(rr2)));
  srow('s1').querySelector('.t').click(); await wait(20);
  ok('s8 a sub-task title renames in place too', !!q('.r11-sr .r11-ren') && q('.r11-ren').value === 'Outline'); key(q('.r11-ren'), 'Escape'); await wait(30);
  await openGoal('g1'); ok('s9 the goal page shows the same fold', !!q('.pl-plan .r11-fold[data-r11p="p"] .r11-sr'));
  const keepRe = api.reorderTasks; delete api.reorderTasks; w.__gcTest.reload(); await wait(80);
  ok('s10 without reorderTasks in the app there is no drag handle', !q('.r11-fold .r11-grip') && !q('.r11-sr[draggable="true"]'));
  api.reorderTasks = keepRe; await w.__gcTest.reload(); await wait(60);

  // ================= T4: notes =================
  const nh = R.notesHtml('see https://example.com/grammar/unit4. and [Docs](https://docs.example.org/a/b) <b>x</b> javascript:alert(1)\nline 2');
  ok('n1 links become short names, the full link in the tooltip', /<a href="https:\/\/example.com\/grammar\/unit4"[^>]*target="_blank" rel="noopener noreferrer" title="https:\/\/example.com\/grammar\/unit4">[^]*?<\/svg> example\.com\/grammar\/unit4<\/a>/.test(nh) && /<\/svg> Docs<\/a>/.test(nh), nh);
  ok('n1 a long link is shortened', /<\/svg> example\.org\/…[^<]*<\/a>/.test(R.notesHtml('https://www.example.org/some/very/long/path/to/a/page')));
  ok('n1 the trailing full stop is text, not part of the link', /<\/a>\. and/.test(nh));
  ok('n1 everything else is plain text (no html, no script links), new lines kept', /&lt;b&gt;x&lt;\/b&gt;/.test(nh) && !/href="javascript/.test(nh) && /<br>line 2/.test(nh));
  await tab('today');
  ok('n2 a row with notes has a small note icon, one without has none', !!row('a').querySelector('.r11-nb') && !row('b').querySelector('.r11-nb'));
  row('a').querySelector('.r11-nb').click(); await wait(30);
  const pop = q('.r11-npop');
  ok('n3 a click opens a calm popover with the notes and a short link', !!pop && /pages 30-34/.test(txt(pop)) && !!pop.querySelector('.r11-nt a[href="https://example.com/grammar/unit4"]'));
  pop.querySelector('[data-r11e]').click(); await wait(20);
  const ta = q('.r11-npop textarea'); ok('n4 Edit shows the notes in a box, focused', !!ta && ta.value === task('a').notes && doc.activeElement === ta);
  ta.value = 'pages 30-40'; const u5 = calls.upd.length; q('.r11-npop [data-r11s]').click(); await wait(250);
  ok('n5 Save = one update of the notes, with Undo', calls.upd.slice(u5).length === 1 && calls.upd[u5][0] === 'a' && calls.upd[u5][1].notes === 'pages 30-40' && !q('.r11-npop') && /Notes saved/.test(txt(q('#toast-root'))));
  await undo(); ok('n5 Undo puts the old notes back', /pages 30-34/.test(task('a').notes));
  row('a').querySelector('.r11-nb').click(); await wait(30); key(doc.activeElement, 'Escape'); await wait(20); ok('n6 Escape closes it', !q('.r11-npop'));

  // ================= T5: search =================
  const grp = r => [...new Set(r.map(x => x.grp))];
  let res = R.search('grammar');
  ok('f1 a task by its title (open tasks)', res.some(x => x.grp === 'Open tasks' && x.id === 'a'));
  res = R.search('unit 4');
  ok('f2 all words count; sub-goals and tasks, sub-goals first', res[0].grp === 'Sub-goals' && res[0].id === 'ms1' && res.some(x => x.id === 'a'));
  ok('f3 done and archived tasks', R.search('finished').some(x => x.grp === 'Done tasks' && x.id === 'done1') && R.search('archived one').some(x => x.grp === 'Done tasks' && x.id === 'ar'));
  ok('f4 a goal by its name', R.search('spanish')[0].grp === 'Goals' && R.search('spanish')[0].pid === 'g1');
  ok('f5 notes: task notes and goal notes', R.search('pages 30').some(x => x.grp === 'Notes' && x.kind === 'tnote' && x.id === 'a') && R.search('subjunctive').some(x => x.grp === 'Notes' && x.kind === 'gnote' && x.pid === 'g1'));
  ok('f6 diary entries (comments)', R.search('felt good').some(x => x.grp === 'Diary' && x.pid === 'g1'));
  ok('f7 accents do not matter', R.search('espanol').some(x => x.id === 'i1'));
  ok('f8 the groups come in a fixed order', JSON.stringify(grp(R.search('a'))) === JSON.stringify(['Actions', 'Go to', 'Goals', 'Sub-goals', 'Open tasks', 'Done tasks', 'Notes', 'Diary'].filter(g => grp(R.search('a')).indexOf(g) >= 0)));
  key(doc.body, 'k', { ctrlKey: true }); await wait(60);
  const sq = q('#r11-q'); ok('f9 Ctrl+K opens the search with the box focused', !!sq && doc.activeElement === sq);
  sq.value = 'grammar'; fire(sq, 'input'); await wait(20);
  ok('f9 results are grouped with headings', qa('#r11-res .r11-sg').length >= 1 && qa('#r11-res .r11-so').length >= 1 && q('#r11-res .r11-so.on'));
  sq.value = 'unit'; fire(sq, 'input'); await wait(20);
  const opts = qa('#r11-res .r11-so'); key(sq, 'ArrowDown'); await wait(10);
  ok('f10 arrow keys move the choice', opts.length > 1 && opts[1].classList.contains('on') && sq.getAttribute('aria-activedescendant') === opts[1].id);
  sq.value = 'grammar'; fire(sq, 'input'); await wait(20); key(sq, 'Enter'); await wait(200);
  ok('f11 Enter on a task opens its goal page, the row flashes', !q('#r11-q') && w.__gcTest.r10 && q('.pl-plan') && row('a') && row('a').classList.contains('r11-flash'));
  R.searchDialog('mock exam'); await wait(40); key(q('#r11-q'), 'Enter'); await wait(200);
  ok('f12 a sub-goal opens the goal page at its card', !!q('.sg[data-sg=ms2].r11-flash'));
  R.searchDialog('espanol'); await wait(40); key(q('#r11-q'), 'Enter'); await wait(200);
  ok('f13 an Inbox task opens Today', q('[data-tab=today]').classList.contains('active') && row('i1') && row('i1').classList.contains('r11-flash'));
  R.searchDialog('felt good'); await wait(40); key(q('#r11-q'), 'Enter'); await wait(200);
  ok('f14 a diary entry opens the goal page at the diary', !!q('[data-gp="diary"].r11-flash, [data-gp="comments"].r11-flash'));
  await tab('today'); ok('f15 a search button on Today', !!q('.hero-close [data-act="r11-search"]'));
  q('.hero-close [data-act="r11-search"]').click(); await wait(60); ok('f15 …opens the search', !!q('#r11-q')); key(q('#r11-q'), 'Escape'); await wait(20);

  // ================= T6: trash =================
  await tab('today');
  ok('x0 the trash is empty at first', !store.trash);
  await w.__gcTest.r10.del('c'); await wait(250); await R.wait();
  ok('x1 a deleted task goes to the trash (synced key "trash")', trash().length === 1 && trash()[0].kind === 'task' && trash()[0].title === 'Old vocabulary' && trash()[0].pid === 'g1' && trash()[0].data.main.timeEstimate === 20 * 60000);
  await undo(); ok('x2 its Undo brings it back and takes it out of the trash', trash().length === 0 && tasks.some(t => t.title === 'Old vocabulary'));
  const cNew = tasks.find(t => t.title === 'Old vocabulary').id;
  await w.__gcTest.reload(); await w.__gcTest.r10.del(cNew); await wait(250); await R.wait();
  await tab('settings'); const trBtn = q('[data-act="r11-trash"]');
  ok('x3 Settings has a Trash link', !!trBtn);
  trBtn.click(); await wait(120);
  ok('x3 the Trash lists the deleted task with its goal and days left', /Old vocabulary/.test(txt(q('#modal-root'))) && /Spanish B1/.test(txt(q('#modal-root'))) && /30 days left/.test(txt(q('#modal-root'))));
  const ad2 = calls.add.length; q('#modal-root [data-r11rs]').click(); await wait(400); await R.wait();
  ok('x4 Restore makes the task again with the same fields', calls.add.length === ad2 + 1 && calls.add[ad2].title === 'Old vocabulary' && calls.add[ad2].projectId === 'g1' && calls.add[ad2].timeEstimate === 20 * 60000 && calls.add[ad2].dueDay === day(1));
  ok('x4 …and it leaves the trash', trash().length === 0);
  if (q('#modal-root [data-x]')) q('#modal-root [data-x]').click(); await wait(20);
  // a sub-goal
  await openGoal('g1');
  q('.sg[data-sg=ms1] [data-act=ms-del]').click(); await wait(250); await R.wait();
  ok('x5 a deleted sub-goal goes to the trash with its task links', trash().length === 1 && trash()[0].kind === 'subgoal' && trash()[0].data.m.id === 'ms1' && trash()[0].data.links.a === 'ms1' && !G('goal_g1').milestones.some(m => m.id === 'ms1'));
  await R.trashDialog(); await wait(60); q('#modal-root [data-r11rs]').click(); await wait(300); await R.wait();
  ok('x6 Restore brings the sub-goal and its links back', G('goal_g1').milestones.some(m => m.id === 'ms1') && G('goal_g1').taskMs.a === 'ms1' && trash().length === 0);
  if (q('#modal-root [data-x]')) q('#modal-root [data-x]').click(); await wait(20);
  // keeping rules
  const old = Date.now() - 31 * 86400000, many = []; for (let i = 0; i < 230; i++) many.push({ id: 't' + i, kind: 'task', at: Date.now() - i * 1000, title: 'x' + i, pid: '', data: { main: {} } });
  const nm = R.trashNorm(JSON.stringify({ v: 1, items: many.concat([{ id: 'old', kind: 'task', at: old, title: 'old', data: {} }, { id: 'bad', kind: 'nope', at: Date.now(), data: {} }, null]) }));
  ok('x7 at most 200 items, newest first; older than 30 days and broken ones are dropped', nm.items.length === 200 && nm.items[0].id === 't0' && !nm.items.some(x => x.id === 'old' || x.id === 'bad'));
  ok('x7 bad data reads as an empty trash', R.trashNorm('{nope').items.length === 0 && R.trashNorm(null).items.length === 0);
  await w.__gcTest.r10.del(cNew === tasks.find(t => t.title === 'Old vocabulary').id ? cNew : tasks.find(t => t.title === 'Old vocabulary').id); await wait(250); await R.wait();
  const before = store.trash; api.trashBroken = true; await w.__gcTest.reload(); await w.__gcTest.r10.del('done1'); await wait(250); await R.wait(); api.trashBroken = false;
  ok('x8 if the trash cannot be read, it is not overwritten', store.trash === before);
  await undo(); await w.__gcTest.reload();
  await R.trashDialog(); await wait(60); q('#modal-root [data-r11empty]').click(); await wait(60);
  ok('x9 Empty asks first', /Empty the trash\?/.test(txt(q('#modal-root h3'))));
  q('#modal-root [data-y]').click(); await wait(150); await R.wait();
  ok('x9 Yes empties it', trash().length === 0);

  // ================= T7: select many =================
  await openGoal('g1');
  const selB = q('.pl-plan > h4 [data-act="sel-on"]'); ok('m1 the goal page plan has Select', !!selB);
  selB.click(); await wait(80);
  const sck = id => qa('.pl-plan .sel-ck input[data-sel]').find(x => x.dataset.sel === id);
  ok('m1 Select puts a tick box on each task row; the bar is there', !!sck('a') && !!sck('b') && !!q('.sel-bar') && q('.pl-plan > h4 [data-act="sel-off"]'));
  sck('a').checked = true; fire(sck('a'), 'change'); sck('b').checked = true; fire(sck('b'), 'change'); await wait(30);
  ok('m2 the bar counts them and has Sub-goal… and Delete', /2 selected/.test(txt(q('.sel-bar'))) && q('.sel-bar [data-act="r11-sel-sg"]') && !q('.sel-bar [data-act="r11-sel-sg"]').disabled && q('.sel-bar [data-act="r11-sel-del"]'));
  q('.sel-bar [data-act="r11-sel-sg"]').click(); await wait(60);
  q('#r11-ssg').value = 'ms2'; q('#modal-root [data-go]').click(); await wait(250);
  ok('m3 Sub-goal… links all selected tasks in one save', G('goal_g1').taskMs.a === 'ms2' && G('goal_g1').taskMs.b === 'ms2' && /2 tasks linked to "Mock exam"/.test(txt(q('#toast-root'))));
  await undo(); ok('m3 one Undo puts both back', G('goal_g1').taskMs.a === 'ms1' && !G('goal_g1').taskMs.b);
  q('.pl-plan > h4 [data-act="sel-on"]').click(); await wait(60);
  sck('a').checked = true; fire(sck('a'), 'change'); sck('b').checked = true; fire(sck('b'), 'change'); await wait(30);
  q('.sel-bar [data-act="sel-move"]').click(); await wait(40); q('#modal-root [data-mv="' + day(1) + '"]').click(); await wait(300);
  ok('m4 Move to… Tomorrow moves both (existing batch move works on the goal page)', task('a').dueDay === day(1) && task('b').dueDay === day(1));
  await undo(); ok('m4 one Undo', task('a').dueDay === day(0) && task('b').dueDay === day(0));
  q('.pl-plan > h4 [data-act="sel-on"]').click(); await wait(60);
  sck('a').checked = true; fire(sck('a'), 'change'); sck('b').checked = true; fire(sck('b'), 'change'); await wait(30);
  const dl0 = calls.del.length; q('.sel-bar [data-act="r11-sel-del"]').click(); await wait(400); await R.wait();
  ok('m5 Delete deletes both, no question asked (Undo + trash)', calls.del.slice(dl0).sort().join() === 'a,b' && !task('a') && !task('b') && !q('#modal-root .modal'));
  ok('m5 both are in the trash, one toast with Undo', trash().length === 2 && /2 tasks deleted/.test(txt(q('#toast-root'))) && !!toastBtn());
  const ad3 = calls.add.length; await undo(); await wait(200); await R.wait();
  ok('m6 one Undo makes both again and empties those trash items', calls.add.slice(ad3).map(c => c.title).sort().join() === 'Grammar unit 4,Listening' && trash().length === 0);
  ok('m6 the sub-goal link comes back too', Object.keys(G('goal_g1').taskMs).some(k => G('goal_g1').taskMs[k] === 'ms1' && tasks.find(t => t.id === k && t.title === 'Grammar unit 4')));
  // a parent and its sub-task selected: the sub-task goes with the parent (one delete)
  await w.__gcTest.reload(); await wait(60);
  const dl1 = calls.del.length; await R.batchDelete(['p', 's1']); await wait(300); await R.wait();
  ok('m7 a selected parent takes its sub-tasks along (one delete call)', calls.del.slice(dl1).join() === 'p' && !task('s1') && trash().length === 1 && trash()[0].data.kids.length >= 3);
  await undo(); await wait(200);
  // calendar
  await tab('calendar'); q('[data-act="sel-on"]').click(); await wait(60);
  q('.chip[data-task="m1"]').click(); q('.chip[data-task="m2"]').click(); await wait(30);
  ok('m8 Calendar: chips are picked, the bar has Delete and Sub-goal…', /2 selected/.test(txt(q('.sel-bar'))) && !!q('.sel-bar [data-act="r11-sel-del"]') && !!q('.sel-bar [data-act="r11-sel-sg"]'));
  q('.sel-bar [data-act="r11-sel-sg"]').click(); await wait(60); q('#r11-ssg').value = 'mx'; q('#modal-root [data-go]').click(); await wait(250);
  ok('m8 both linked to the Maths sub-goal', G('goal_g2').taskMs.m1 === 'mx' && G('goal_g2').taskMs.m2 === 'mx');
  q('[data-act="sel-on"]').click(); await wait(60); q('.chip[data-task="m1"]').click(); q('.chip[data-task="r"]').click(); await wait(30);
  ok('m9 tasks of two goals: Sub-goal… is off', q('.sel-bar [data-act="r11-sel-sg"]').disabled);
  q('.sel-bar [data-act="sel-off"]').click(); await wait(30);
  await tab('today'); q('[data-act="sel-on"]').click(); await wait(40); ok('m10 Today\'s bar has Delete too', !!q('.sel-bar [data-act="r11-sel-del"]')); q('.sel-bar [data-act="sel-off"]').click(); await wait(30);
  title('i1').click(); await wait(20); ok('m11 out of Select mode a click renames again', !!q('.r11-ren')); key(q('.r11-ren'), 'Escape'); await wait(20);
  q('[data-act="sel-on"]').click(); await wait(40); const tt = row('i1').querySelector('.t'); tt.click(); await wait(20); ok('m11 in Select mode a click on a title does not rename', !q('.r11-ren')); q('.sel-bar [data-act="sel-off"]').click(); await wait(30);

  // help
  key(doc.body, '?'); await wait(40); ok('h1 the keyboard list names F2 and Ctrl+K', /F2/.test(txt(q('#modal-root'))) && /Search tasks, goals/.test(txt(q('#modal-root')))); q('#modal-root [data-x]').click();
  ok('privacy: nothing new is logged (no console calls with titles in the block)', !/console\.(log|info)\([^)]*title/.test(html.slice(html.indexOf('round 11 T ='), html.indexOf('end of round 11 T'))));
  ok('no errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
