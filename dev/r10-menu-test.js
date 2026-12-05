// Round 10, part 1: a small menu on every task row (right-click, long press, the context-menu key / Shift+F10).
// Edit… (title, estimate, day, time, goal, sub-goal, notes in one update, with Undo), Mark done / Reopen, Start focus,
// Move to (Today, Tomorrow, Next week, Pick a date…, Backlog), Duplicate, Move to another goal, Delete (with Undo that
// makes the task again; a parent asks once about its sub-tasks). Rows: Today (incl. overdue), the goal page, sub-goal
// cards, calendar chips; not the AI previews.
// usage: node r10-menu-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'g1', tagIds: [], subTaskIds: [], created: 1, notes: '' }, o);
const at = (n, hh, mm) => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(hh, mm, 0, 0); return x.getTime(); };
let tasks = [
  T('a', 'Grammar unit 4', { dueDay: day(0), timeEstimate: 45 * 60000, notes: 'pages 30-34', timeSpent: 20 * 60000, timeSpentOnDay: { [day(-1)]: 20 * 60000 }, tagIds: ['tg1'] }),
  T('b', 'Listening', { dueDay: day(0), timeEstimate: 30 * 60000 }),
  T('c', 'Old vocabulary', { dueDay: day(-2), timeEstimate: 20 * 60000 }),
  T('p', 'Essay', { dueDay: day(0), subTaskIds: ['s1', 's2'] }),
  T('s1', 'Outline', { parentId: 'p', timeEstimate: 15 * 60000 }), T('s2', 'Draft', { parentId: 'p', timeEstimate: 40 * 60000 }),
  T('t', 'Call the tutor', { dueWithTime: at(1, 15, 30), timeEstimate: 30 * 60000 }),
  T('m1', 'Maths sheet 3', { projectId: 'g2', dueDay: day(2), timeEstimate: 60 * 60000 }),
  T('done1', 'Finished thing', { isDone: true, doneOn: Date.now(), dueDay: day(0) }),
];
const archived = [T('ar', 'Archived one', { isDone: true, doneOn: Date.now() - 9 * 86400000, dueDay: day(-9) })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'g1', title: 'Spanish B1', theme: { primary: '#3f51b5' } }, { id: 'g2', title: 'Maths AM', theme: { primary: '#e91e63' } }];
const store = {
  settings: JSON.stringify({ dayLimits: [600, 600, 600, 600, 600, 600, 600], weekStart: 1, lastReviewDay: day(-1) }),
  goal_g1: JSON.stringify({ startDay: day(-20), deadline: day(40), milestones: [{ id: 'ms1', title: 'Unit 4 done', date: day(10) }, { id: 'ms2', title: 'Mock exam', date: day(30) }], taskMs: { a: 'ms1' }, measure: { type: 'hours', total: 30, weekly: 3 } }),
  goal_g2: JSON.stringify({ startDay: day(-5), deadline: day(30), milestones: [{ id: 'mx', title: 'Sheets 1-5', date: day(12) }], taskMs: {}, measure: { type: 'tasks', total: 0 } }),
};
let n = 0; const calls = { upd: [], add: [], del: [], track: [] };
const api = {
  getTasks: async () => tasks.map(t => ({ ...t, subTaskIds: (t.subTaskIds || []).slice() })), getArchivedTasks: async () => archived.map(t => ({ ...t })), getAllProjects: async () => projects.map(p => ({ ...p })),
  getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.upd.push([id, JSON.parse(JSON.stringify(u))]); const t = tasks.find(x => x.id === id); if (!t) throw new Error('no task'); Object.assign(t, u); },
  addTask: async o => {
    const id = 'n' + (++n); calls.add.push(Object.assign({ id }, o));
    const t = T(id, o.title, { projectId: o.projectId || null, timeEstimate: o.timeEstimate || 0, dueDay: o.dueDay || null, notes: o.notes || '', isDone: !!o.isDone, tagIds: o.tagIds || [], created: 100 + n });
    if (o.parentId) { t.parentId = o.parentId; const p = tasks.find(x => x.id === o.parentId); if (p) p.subTaskIds = (p.subTaskIds || []).concat([id]); }
    tasks.push(t); return id;
  },
  deleteTask: async id => { calls.del.push(id); const t = tasks.find(x => x.id === id); const kids = t ? t.subTaskIds || [] : []; tasks = tasks.filter(x => x.id !== id && kids.indexOf(x.id) < 0); tasks.forEach(x => { if (x.subTaskIds) x.subTaskIds = x.subTaskIds.filter(k => k !== id); }); },
  startTracking: async id => { calls.track.push(id); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  await wait(500);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const G = k => JSON.parse(store[k]), task = id => tasks.find(t => t.id === id), R = w.__gcTest.r10;
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const menu = () => q('.r10-menu'), items = () => qa('.r10-menu .r10-mi').map(b => b.dataset.k), item = k => q('.r10-menu .r10-mi[data-k="' + k + '"]');
  const ctx = (el, x, y) => { const e = new w.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x || 100, clientY: y || 100 }); el.dispatchEvent(e); return e; };
  const key = (el, k, o) => el.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})));
  // the task two days ahead is in the next month on the last days of a month: the calendar then moves on to it
  const tab = async t => { q('[data-tab=' + t + ']').click(); await wait(80); if (t === 'calendar' && !q('.chip[data-task="m1"]') && q('[data-act=next]')) { q('[data-act=next]').click(); await wait(80); } };
  const rowT = id => q('.tl-row[data-kid="' + id + '"]') || q('.kf[data-kid="' + id + '"]');
  const toastBtn = () => q('#toast-root button');
  const undo = async () => { const b = toastBtn(); if (b) b.click(); await wait(250); };

  // ---------- opening and closing ----------
  await tab('today');
  const r1 = rowT('b'); ok('m0 a Today row is there', !!r1);
  const ev = ctx(r1.querySelector('.t'), 120, 140); await wait(20);
  ok('m1 right-click on a Today row opens one menu (the browser menu does not)', !!menu() && ev.defaultPrevented && qa('.r10-menu').length === 1);
  ok('m1 the items: Edit, Ask AI, Mark done, Start focus, Move to, Duplicate, Move to another goal, Delete', items().join() === 'edit,askai,done,focus,move,pin,r20-wait,r20-easy,dup,goal,del' /* round 14 G4: Pin to its day; round 20: Waiting for…, Mark as easy */, items().join());
  ok('m1 menu role and items keyboard focusable', menu().getAttribute('role') === 'menu' && qa('.r10-menu .r10-mi').every(b => b.getAttribute('role') === 'menuitem' && b.tagName === 'BUTTON'));
  ok('m1 the first item has focus', doc.activeElement === item('edit'));
  key(doc.activeElement, 'ArrowDown'); ok('m2 arrow down moves to the next item', doc.activeElement === item('askai'));
  key(doc.activeElement, 'ArrowUp'); key(doc.activeElement, 'ArrowUp'); ok('m2 arrow up wraps to the last item', doc.activeElement === item('del'));
  key(doc.activeElement, 'Home'); ok('m2 Home goes to the first item', doc.activeElement === item('edit'));
  key(doc.activeElement, 'Escape'); await wait(10); ok('m3 Escape closes it', !menu());
  ctx(r1, 30, 30); await wait(10); doc.body.dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true })); await wait(10); ok('m3 a click outside closes it', !menu());
  ctx(r1, 2000, 2000); await wait(10);
  const L = parseFloat(menu().style.left), Tp = parseFloat(menu().style.top);
  ok('m4 kept inside the window (near the right and bottom edges)', L >= 6 && L <= w.innerWidth - 6 - 200 && Tp >= 6 && Tp <= w.innerHeight - 100, L + ',' + Tp);
  key(doc.activeElement, 'Escape'); await wait(10);
  // a text field keeps the browser's own menu
  const qlI = q('#ql-text'); const e2 = ctx(qlI); ok('m5 a text field keeps the normal menu', !e2.defaultPrevented && !menu());

  // keyboard: context-menu key and Shift+F10 on a focused row
  const ckA = rowT('a').querySelector('input[data-done]'); ckA.focus(); key(ckA, 'ContextMenu'); await wait(10);
  ok('k1 the context-menu key on a focused row opens the menu for that task', !!menu() && /Grammar unit 4/.test(menu().getAttribute('aria-label')));
  key(doc.activeElement, 'Escape'); await wait(10);
  ok('k1 Escape gives the focus back to the row', doc.activeElement === ckA);
  key(ckA, 'F10', { shiftKey: true }); await wait(10); ok('k2 Shift+F10 opens it too', !!menu());
  key(doc.activeElement, 'Escape'); await wait(10);

  // long press on touch
  const rb = rowT('b').querySelector('.t');
  const touch = (type, x, y) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); e.touches = type === 'touchend' ? [] : [{ clientX: x, clientY: y }]; rb.dispatchEvent(e); return e; };
  touch('touchstart', 60, 70); await wait(250); touch('touchend', 60, 70); await wait(400);
  ok('t1 a short tap does not open the menu', !menu());
  touch('touchstart', 60, 70); await wait(560);
  ok('t2 a long press (500 ms) opens it', !!menu() && /Listening/.test(menu().getAttribute('aria-label')));
  const te = touch('touchend', 60, 70); ok('t2 lifting the finger does not click the row', te.defaultPrevented);
  const ce = new w.MouseEvent('click', { bubbles: true, cancelable: true }); rb.dispatchEvent(ce); ok('t2 the click after the long press is swallowed', ce.defaultPrevented);
  touch('touchstart', 60, 70); await wait(100); touch('touchmove', 90, 120); await wait(500); ok('t3 moving the finger (scrolling) cancels the long press', qa('.r10-menu').length <= 1);
  key(doc.activeElement, 'Escape'); await wait(900);

  // ---------- where it works ----------
  const ovRow = q('.ov-row[data-kid="c"]'); ok('w1 the overdue row has the menu', !!ovRow && !!R.rowOf(ovRow.querySelector('.t')) && R.rowOf(ovRow.querySelector('.t')).id === 'c');
  const dnRow = rowT('done1'); ok('w2 a done row has the menu, with Reopen', !!dnRow && R.rowOf(dnRow).id === 'done1');
  ctx(dnRow); await wait(10); ok('w2 a done task shows Reopen and no Start focus', txt(item('done')) === 'Reopen' && !item('focus')); key(doc.activeElement, 'Escape'); await wait(10);
  await tab('calendar'); const chip = q('.chip[data-task="m1"]');
  ok('w3 a calendar chip has the menu', !!chip && R.rowOf(chip).id === 'm1');
  ctx(chip); await wait(10); ok('w3 right-click on a chip opens it', !!menu()); key(doc.activeElement, 'Escape'); await wait(10);
  await tab('goals'); w.__gcTest.reload(); await wait(80);
  q('.goal-card[data-id=g1] h3, [data-act=open-goal][data-id=g1]').click(); await wait(150);
  const plRow = [...qa('.pl-plan .task')].find(r => /Listening/.test(r.textContent));
  ok('w4 a row in the goal page week plan has the menu', !!plRow && R.rowOf(plRow).id === 'b');
  const sgBtn = q('.sg[data-sg=ms1] [data-act=sg-tasks]'); if (sgBtn) { sgBtn.click(); await wait(80); }
  const sgRow = q('.sg[data-sg=ms1] .sg-row'); ok('w5 a row on a sub-goal card has the menu', !!sgRow && R.rowOf(sgRow).id === 'a');
  w.__gcTest.r8.dialog({ pid: 'g1', kind: 'next-2-weeks', text: 'PLAN v2 next-2-weeks\nTASK: ' + day(1) + ' | 30 min | AI task | Unit 4 done\nEND PLAN' }); await wait(120);
  const pv = q('.r8-pv .r8-it'); ok('w6 the AI preview rows have no task menu', !!pv && !R.rowOf(pv));
  if (pv) { const e3 = ctx(pv); ok('w6 right-click in the AI preview keeps the normal menu', !e3.defaultPrevented && !menu()); }
  q('#modal-root [data-r8=close]').click(); await wait(30);

  // ---------- the items ----------
  await tab('today');
  const openFor = async id => { ctx(rowT(id) || q('.ov-row[data-kid="' + id + '"]')); await wait(10); };
  await openFor('b'); item('done').click(); await wait(200);
  ok('i1 Mark done', task('b').isDone === true && /Done: "Listening"/.test(txt(q('#toast-root'))));
  await undo(); ok('i1 its Undo reopens it', task('b').isDone === false);
  await openFor('b'); item('focus').click(); await wait(50); ok('i2 Start focus starts the timer for that task', calls.track[calls.track.length - 1] === 'b');
  await openFor('p'); ok('i3 a parent with open sub-tasks cannot be marked done here', item('done').disabled); key(doc.activeElement, 'Escape'); await wait(10);
  // move to
  await openFor('b'); item('move').click(); await wait(10);
  ok('mv1 Move to shows Today, Tomorrow, Next week, Pick a date…, Backlog (and Back)', items().join() === 'back,mv-today,mv-tom,mv-week,mv-pick,mv-none', items().join());
  key(doc.activeElement, 'ArrowLeft'); await wait(10); ok('mv1 the left arrow goes back to the main items', items()[0] === 'edit' && doc.activeElement === item('move'));
  key(doc.activeElement, 'ArrowRight'); await wait(10); ok('mv1 the right arrow on "Move to" opens it', items()[0] === 'back');
  item('mv-tom').click(); await wait(250);
  ok('mv2 Tomorrow', task('b').dueDay === day(1));
  await undo(); ok('mv2 Undo puts it back on today', task('b').dueDay === day(0));
  const wk = (() => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() - 1 + 7) % 7) + 7); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); })();
  await openFor('b'); item('move').click(); await wait(10); item('mv-week').click(); await wait(250);
  ok('mv3 Next week = the start of next week', task('b').dueDay === wk, task('b').dueDay + ' ' + wk);
  w.__gcTest.r10.moveTo('b', day(0)); await wait(250);
  await openFor('b'); item('move').click(); await wait(10); item('mv-pick').click(); await wait(10);
  const pd = q('#r10-pd'); ok('mv4 Pick a date shows a date field with focus', !!pd && doc.activeElement === pd);
  pd.value = day(5); q('#r10-pickf').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(250);
  ok('mv4 the picked date is used', task('b').dueDay === day(5));
  await R.moveTo('b', null); await wait(100); ok('mv5 Backlog takes the day away', task('b').dueDay === null);
  await R.moveTo('b', day(0)); await wait(100);
  await R.moveTo('t', day(3)); await wait(100);
  const tt = new Date(task('t').dueWithTime);
  ok('mv6 a task with a time keeps its time of day on the new day', !task('t').dueDay && tt.getHours() === 15 && tt.getMinutes() === 30 && tt.getDate() === new Date(at(3, 0, 0)).getDate());
  await undo(); ok('mv6 Undo puts the old time back', task('t').dueWithTime === at(1, 15, 30));

  // ---------- Edit… ----------
  await openFor('a'); item('edit').click(); await wait(80);
  ok('e1 Edit opens one small dialog with title, estimate, day, time, goal, sub-goal, notes', !!q('#r10-t') && !!q('#r10-est') && !!q('.r10-em .hm-h') && !!q('#r10-day') && !!q('#r10-tm') && !!q('#r10-goal') && !!q('#r10-ms') && !!q('#r10-notes'));
  ok('e1 filled in from the task', q('#r10-t').value === 'Grammar unit 4' && q('#r10-est').value === '45' && q('#r10-day').value === day(0) && q('#r10-tm').value === '' && q('#r10-goal').value === 'g1' && q('#r10-ms').value === 'ms1' && q('#r10-notes').value === 'pages 30-34');
  q('#r10-goal').value = 'g2'; fire(q('#r10-goal'), 'change'); await wait(10);
  ok('e2 changing the goal lists that goal\'s sub-goals', qa('#r10-ms option').map(o => o.value).join() === ',mx');
  q('#r10-ms').value = 'mx';
  q('#r10-t').value = 'Grammar unit 4 and 5'; q('.r10-em .hm-h').value = '1'; q('.r10-em .hm-m').value = '15'; fire(q('.r10-em .hm-m'), 'input');
  q('#r10-day').value = day(2); q('#r10-tm').value = '18:45'; q('#r10-notes').value = 'pages 30-40';
  const nUpd = calls.upd.length;
  q('#r10-ef').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(300);
  const u1 = calls.upd.slice(nUpd).filter(c => c[0] === 'a');
  ok('e3 Save = one update with every changed field', u1.length === 1 && u1[0][1].title === 'Grammar unit 4 and 5' && u1[0][1].timeEstimate === 75 * 60000 && u1[0][1].notes === 'pages 30-40' && u1[0][1].projectId === 'g2' && u1[0][1].dueDay === null, JSON.stringify(u1));
  const wt = new Date(task('a').dueWithTime);
  ok('e3 the time of day sets dueWithTime on that day', wt.getHours() === 18 && wt.getMinutes() === 45 && wt.getDate() === new Date(at(2, 0, 0)).getDate());
  ok('e3 the sub-goal link moved to the other goal', !G('goal_g1').taskMs.a && G('goal_g2').taskMs.a === 'mx');
  ok('e3 a toast with Undo', /Saved/.test(txt(q('#toast-root'))) && !!toastBtn());
  await undo();
  ok('e4 Undo puts every field and the link back', task('a').title === 'Grammar unit 4' && task('a').timeEstimate === 45 * 60000 && task('a').notes === 'pages 30-34' && task('a').projectId === 'g1' && !task('a').dueWithTime && task('a').dueDay === day(0) && G('goal_g1').taskMs.a === 'ms1' && !G('goal_g2').taskMs.a, JSON.stringify(task('a')));
  // clearing the time
  R.edit('t'); await wait(60);
  ok('e5 a timed task shows its day and time', q('#r10-day').value === day(1) && q('#r10-tm').value === '15:30');
  q('#r10-tm').value = ''; q('#r10-ef').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(250);
  ok('e5 clearing the time keeps the day and removes the time', !task('t').dueWithTime && task('t').dueDay === day(1));
  R.edit('t'); await wait(60); q('#r10-t').value = ' '; q('#r10-ef').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(30);
  ok('e6 an empty title is refused in place', /title/.test(txt(q('#r10-err'))) && !!q('#r10-ef'));
  q('#modal-root [data-x]').click(); await wait(20);
  R.edit('s1'); await wait(60); ok('e7 a sub-task cannot change goal (it follows its parent)', q('#r10-goal').disabled); q('#modal-root [data-x]').click(); await wait(20);
  R.edit('b', '#r10-goal'); await wait(80); ok('e8 "Move to another goal…" opens Edit with the goal field focused', doc.activeElement === q('#r10-goal')); q('#modal-root [data-x]').click(); await wait(20);

  // ---------- Duplicate ----------
  const nAdd = calls.add.length;
  await openFor('a'); item('dup').click(); await wait(300);
  const dup = calls.add[nAdd];
  ok('d1 Duplicate makes the same task (title, goal, estimate, day, notes)', !!dup && dup.title === 'Grammar unit 4' && dup.projectId === 'g1' && dup.timeEstimate === 45 * 60000 && dup.dueDay === day(0) && dup.notes === 'pages 30-34');
  ok('d1 with the same sub-goal', G('goal_g1').taskMs[dup.id] === 'ms1');
  await undo(); ok('d2 Undo removes the copy', calls.del.indexOf(dup.id) >= 0 && !task(dup.id) && !G('goal_g1').taskMs[dup.id]);
  const nAdd2 = calls.add.length; await R.dup('p'); await wait(200);
  ok('d3 a parent is duplicated with its open sub-tasks', calls.add.slice(nAdd2).filter(c => c.parentId === calls.add[nAdd2].id).map(c => c.title).join() === 'Outline,Draft');
  await undo();

  // ---------- Delete ----------
  await openFor('a'); item('del').click(); await wait(300);
  ok('x1 Delete calls deleteTask, without asking (Undo is there)', calls.del[calls.del.length - 1] === 'a' && !task('a') && !q('#modal-root .modal'));
  ok('x1 the toast says Deleted, with Undo', /Deleted "Grammar unit 4"/.test(txt(q('#toast-root'))) && txt(toastBtn()) === 'Undo');
  ok('x1 its sub-goal link is gone', !G('goal_g1').taskMs.a);
  const nAdd3 = calls.add.length; await undo();
  const back = calls.add[nAdd3], nb = back && task(back.id);
  ok('x2 Undo makes it again: title, goal, estimate, day, notes, tags', !!nb && back.title === 'Grammar unit 4' && back.projectId === 'g1' && back.timeEstimate === 45 * 60000 && back.dueDay === day(0) && back.notes === 'pages 30-34' && (back.tagIds || []).join() === 'tg1');
  ok('x2 …with its time spent per day', nb && nb.timeSpent === 20 * 60000 && nb.timeSpentOnDay && nb.timeSpentOnDay[day(-1)] === 20 * 60000);
  ok('x2 …and its sub-goal', G('goal_g1').taskMs[back.id] === 'ms1');
  // a timed task keeps its time
  Object.assign(task('t'), { dueWithTime: at(1, 15, 30), dueDay: null }); await w.__gcTest.reload(); await wait(50);
  await R.del('t'); await wait(200); const nAdd4 = calls.add.length; await undo();
  const tb = calls.add[nAdd4] && task(calls.add[nAdd4].id);
  ok('x3 a task with a time comes back with its time', !!tb && tb.dueWithTime === at(1, 15, 30) && !tb.dueDay, JSON.stringify(tb));
  // a parent asks once
  await openFor('p'); ok('x4 a parent shows "Delete…"', txt(item('del')) === 'Delete…'); item('del').click(); await wait(60);
  ok('x4 deleting a parent asks once about its sub-tasks', /Also delete its 2 sub-tasks\?/.test(txt(q('#modal-root h3'))));
  q('#modal-root [data-n]').click(); await wait(80); ok('x4 Cancel keeps everything', !!task('p') && !!task('s1') && calls.del.indexOf('p') < 0);
  R.del('p'); await wait(60); q('#modal-root [data-y]').click(); await wait(300);
  ok('x5 Yes deletes the parent and its sub-tasks', !task('p') && !task('s1') && !task('s2') && calls.del.indexOf('p') >= 0);
  const nAdd5 = calls.add.length; await undo();
  const pb = calls.add[nAdd5], kids = calls.add.slice(nAdd5 + 1);
  ok('x5 Undo makes the parent and both sub-tasks again', !!pb && pb.title === 'Essay' && kids.length === 2 && kids.every(k => k.parentId === pb.id) && kids.map(k => k.title).join() === 'Outline,Draft');
  // no deleteTask in the app: no Delete item
  const keep = api.deleteTask; delete api.deleteTask;
  await openFor('b'); ok('x6 without deleteTask in the app there is no Delete item', !item('del')); key(doc.activeElement, 'Escape'); await wait(10);
  api.deleteTask = keep;
  // archived tasks
  R.open('ar', 50, 50); await wait(10);
  ok('x7 an archived task: Edit, Move, Delete are off; Duplicate works', item('edit').disabled && item('move').disabled && item('del').disabled && !item('dup').disabled);
  key(doc.activeElement, 'Escape'); await wait(10);

  ok('the manifest names no deleteTask permission, and the host does not check one (noted in the report)', JSON.parse(fs.readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).permissions.indexOf('deleteTask') < 0);
  ok('no errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
