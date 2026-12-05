// Round 23: the goal timeline on a phone (X1) and Plan tomorrow (N1). usage: node r23-test.js <index.html>
// X1: under 600 px the timeline is a List for every goal (phase groups, weekday dates, done checks, a progress strip, "+ Add
//     sub-goal"); the Line/List choice is stored for wide screens only; a resize across 600 px draws it again.
// N1: one screen for tomorrow: date, limit, planned tasks and load, suggestions with Add, order, first task, undo.
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const wdLong = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.toLocaleDateString(undefined, { weekday: 'long' }); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, timeSpentOnDay: {}, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const at = (n, hh) => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(hh, 0, 0, 0); return x.getTime(); };
const TITLES = ['Maths ex 1', 'Old job task', 'Read chapter', 'Fixed call', 'Inbox idea', 'Solve problems set'];
function mkTasks() {
  return [
    T('a', TITLES[0], { dueDay: day(0), timeEstimate: 60 * 60000 }),
    T('ad', 'Done today', { dueDay: day(0), isDone: true, doneOn: Date.now() }),
    T('o', TITLES[1], { projectId: 'p2', dueDay: day(-2), timeEstimate: 30 * 60000 }),
    T('t1', TITLES[2], { dueDay: day(1), timeEstimate: 45 * 60000 }),
    T('tt', TITLES[3], { projectId: 'p2', dueDay: day(1), dueWithTime: at(1, 15), timeEstimate: 30 * 60000 }),
    T('i1', TITLES[4], { projectId: 'INBOX_PROJECT', timeEstimate: 20 * 60000 }),
    T('g1', TITLES[5], { projectId: 'p3', timeEstimate: 50 * 60000, created: 2 }),
    T('g2', 'Later problems', { projectId: 'p3', timeEstimate: 50 * 60000, created: 3 }),
  ];
}
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Sesiune', theme: {} }, { id: 'p2', title: 'Small', theme: {} }, { id: 'p3', title: 'Algebra', theme: {} }];
const names = ['Atestare PC', 'Atestare Cripto', 'Atestare Etica', 'Atestari gata', 'Examen Engleza', 'Examen ALGA', 'Examen TP', 'Examen Cripto'];
function mkStore(setExtra) {
  const ms = names.map((t, i) => ({ id: 'm' + i, title: t, date: day(-6 + i * 7), done: i < 2 ? day(-6 + i * 7) : '' }));
  return {
    settings: JSON.stringify(Object.assign({ weekStart: 1, dayLimits: [120, 120, 120, 120, 120, 120, 120], dailyLimitMin: 120, weekendLimitMin: 120 }, setExtra || {})),
    goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: ms, taskMs: {}, measure: { type: 'parts', total: 0, weekly: 0 }, tlStages: { m3: 'Atestari' } }),
    goal_p2: JSON.stringify({ deadline: day(30), startDay: day(-5), milestones: [{ id: 's1', title: 'One', date: day(5) }, { id: 's2', title: 'Two', date: day(15) }], taskMs: {}, measure: { type: 'parts' } }),
    goal_p3: JSON.stringify({ deadline: day(40), startDay: day(-3), milestones: [{ id: 'x1', title: 'Test ALGA', date: day(3) }], taskMs: { g1: 'x1' }, measure: { type: 'tasks', total: 0, weekly: 0 } }),
  };
}
let fail = 0; const ok = (name, cond, got) => { if (!cond) fail++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  got: ' + JSON.stringify(got))); };
async function boot(o = {}) {
  const tasks = o.tasks || mkTasks(), store = o.store || mkStore(o.set), calls = [], logs = [];
  const api = {
    getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { calls.push(['persist', k]); store[k] = s; },
    updateTask: async (id, u) => { calls.push(['update', id, u]); Object.assign(tasks.find(t => t.id === id), u); }, addTask: async () => 'x', addProject: async () => 'np', updateProject: async () => {},
    startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) {
    w.PluginAPI = api; w.scrollTo = () => {};
    if (o.width) Object.defineProperty(w, 'innerWidth', { configurable: true, value: o.width });
    ['log', 'warn', 'error', 'info'].forEach(k => { const f = w.console[k]; w.console[k] = (...a) => { logs.push(a.map(String).join(' ')); }; });
  } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)), errs = []; w.addEventListener('error', e => errs.push(e.message));
  await wait(400);
  const E = { w, doc, wait, errs, tasks, store, calls, logs, q: s => doc.querySelector(s), qa: s => [...doc.querySelectorAll(s)],
    S: () => JSON.parse(store.settings), G: k => JSON.parse(store['goal_' + k]) };
  // the width as the code reads it: the frame (innerWidth) and the view (clientWidth)
  E.width = async px => { Object.defineProperty(w, 'innerWidth', { configurable: true, value: px }); Object.defineProperty(doc.getElementById('view'), 'clientWidth', { configurable: true, get: () => px - 32 }); w.dispatchEvent(new w.Event('resize')); await wait(220); };
  E.openGoal = async pid => { E.q('[data-tab=goals]').click(); await wait(60); E.q('.goal-card[data-id=' + pid + ']').click(); await wait(150); };
  E.key = (el, key, o2) => el.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key, bubbles: true, cancelable: true }, o2 || {})));
  return E;
}
(async () => {
  // ================= X1 =================
  let E = await boot(); const { q, qa, wait } = E;
  await E.openGoal('p1');
  ok('wide: the line is drawn', !!q('.mt') && !q('.r23-pl') && !q('.r18-list'));
  ok('wide: the box knows it was drawn wide', q('.mt-box').dataset.nw === '0');
  q('[data-act=r18-view][data-v=list]').click(); await wait(80);
  ok('wide: List chosen by hand shows the round 18 list and is stored', !!q('.r18-list') && JSON.parse(E.w.localStorage.getItem('gc_r18_tl')).p1.v === 'list');
  q('[data-act=r18-view][data-v=line]').click(); await wait(80);
  ok('wide: Line chosen by hand is stored', !!q('.mt') && JSON.parse(E.w.localStorage.getItem('gc_r18_tl')).p1.v === 'line');
  // narrow, by resizing the open page: drawn again as the phone list (the stored Line is for wide screens)
  await E.width(390);
  ok('narrow (resize): the List replaces the line without a reload', !!q('.r23-pl') && !q('.mt') && q('.mt-box').dataset.nw === '1', q('.mt-box') && q('.mt-box').className);
  ok('narrow: the stored wide choice is not changed', JSON.parse(E.w.localStorage.getItem('gc_r18_tl')).p1.v === 'line');
  const phs = qa('.r23-grp');
  ok('phases: one group per phase, with its colour', phs.length === 2 && phs.every(x => !!x.style.getPropertyValue('--ph')) && phs[0].style.getPropertyValue('--ph') !== phs[1].style.getPropertyValue('--ph'), phs.length);
  ok('phases: "Atestari · 2 of 4 done", then "Then · 0 of 4 done"', /Atestari/.test(phs[0].textContent) && /2 of 4 done/.test(phs[0].querySelector('.r23-phc').textContent) && /Then/.test(phs[1].querySelector('.r23-phn').textContent) && /0 of 4 done/.test(phs[1].textContent), phs.map(x => x.querySelector('.r23-ph').textContent));
  const rows = qa('.r23-r');
  ok('every sub-goal is a row with a done check and its name', rows.length === 8 && rows.every(r => r.querySelector('.r23-ok[data-act=ms-done]') && r.querySelector('.r23-rn[data-act=r7-ms] b')), rows.length);
  ok('rows show the date with its weekday', rows.every(r => /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b,/.test(r.querySelector('.r23-rn span').textContent)), rows.map(r => r.querySelector('.r23-rn span').textContent));
  ok('rows show "in N days" or done', rows.slice(0, 2).every(r => /done/.test(r.textContent)) && rows.slice(3).some(r => /in \d+ days/.test(r.textContent)));
  const css = E.doc.head.innerHTML;
  ok('tap targets: rows 44 px, the check and the name 40 px', /\.r23-r\{[^}]*min-height:44px/.test(css) && /\.r23-r \.r23-ok\{[^}]*width:40px;height:40px/.test(css) && /\.r23-rn\{[^}]*min-height:40px/.test(css));
  const strip = q('.r23-strip');
  ok('a progress strip above the list: a dot per dated sub-goal, today, no labels', !!strip && strip.compareDocumentPosition(q('.r23-grp')) & 4 && qa('.r23-strip .r23-dot').length === 8 && qa('.r23-strip .r23-dot.r23-done').length === 2 && !!q('.r23-st-today') && strip.textContent.trim() === '' && /2 of 8/.test(strip.getAttribute('aria-label')));
  ok('the header has no "Add to the line" on a phone (the list has its own button)', /\.mt-box\.r23-nw \.mt-hd \[data-act=r7-add\]\{display:none\}/.test(css) && q('.mt-box').classList.contains('r23-nw'));
  // tap the done check
  qa('.r23-r')[2].querySelector('.r23-ok').click(); await wait(150);
  ok('the done check marks the sub-goal done', !!E.G('p1').milestones.find(m => m.id === 'm2').done);
  ok('...and the phase now says 3 of 4 done', /3 of 4 done/.test(q('.r23-grp .r23-phc').textContent));
  q('#toast-root button') && q('#toast-root button').click(); await wait(150);
  ok('...undo takes it back', !E.G('p1').milestones.find(m => m.id === 'm2').done);
  // "+ Add sub-goal": the round 7 card with a date field and several names, as a sheet
  q('.r23-add').click(); await wait(60);
  const pop = q('.pop');
  ok('+ Add sub-goal opens the add card as a full-width sheet with a date field', !!pop && pop.classList.contains('r17-sheet') && !!pop.querySelector('input[type=date][data-k=d]') && !!pop.querySelector('.r7-names'));
  pop.querySelector('[data-k=t]').value = 'Mock AM'; pop.querySelector('[data-x=add]').click(); await wait(20);
  const ins = pop.querySelectorAll('[data-k=t]'); ins[1].value = 'Mock ALGA'; ins[1].dispatchEvent(new E.w.Event('input', { bubbles: true }));
  pop.querySelector('[data-k=d]').value = day(9);
  pop.querySelector('form').dispatchEvent(new E.w.Event('submit', { bubbles: true, cancelable: true })); await wait(200);
  ok('two names on one date add two sub-goals', E.G('p1').milestones.filter(m => /^Mock/.test(m.title) && m.date === day(9)).length === 2);
  ok('...and they are rows in the list', qa('.r23-r').length === 10);
  q('#toast-root button').click(); await wait(200);
  ok('...one Undo takes both back', E.G('p1').milestones.length === 8 && qa('.r23-r').length === 8);
  // a sub-goal card at 360 px
  await E.width(360);
  q('.r23-rn[data-id=m4]').click(); await wait(60);
  ok('the sub-goal card at 360 px: a full-width sheet that scrolls', q('.pop').classList.contains('r17-sheet') && /\.pop\.r17-pop\.r17-sheet\{[^}]*left:0;right:0;[^}]*max-height:85vh;overflow:auto/.test(css));
  ok('...its fields go in one column on a phone', /@media \(max-width:599px\)\{\.pop\.r17-pop \.r17-grid\{grid-template-columns:minmax\(0,1fr\)\}/.test(css));
  E.key(q('.pop [data-k=t]'), 'Escape'); await wait(20);
  // the switch on a phone: Line for this visit only
  q('[data-act=r18-view][data-v=line]').click(); await wait(80);
  ok('narrow: tapping Line shows the line for this visit', !!q('.mt') && !q('.r23-pl'));
  ok('...without touching the stored choice', JSON.parse(E.w.localStorage.getItem('gc_r18_tl')).p1.v === 'line');
  q('[data-act=r18-view][data-v=list]').click(); await wait(80);
  ok('...and List again', !!q('.r23-pl'));
  // a small goal on a phone gets the list (and the switch)
  await E.openGoal('p2');
  ok('narrow: a small goal also opens as a List, no phases: This week / Later', !!q('.r23-pl') && !q('.r23-grp') && qa('.r23-r').length === 2 && /Later|This week/.test(q('.r23-pl').textContent) && !!q('[data-act=r18-view]'));
  // back to wide: the stored choice again
  await E.width(1100);
  ok('wide again (resize): the line, as stored', !!q('.mt') && !q('.r23-pl') && q('.mt-box').dataset.nw === '0');
  await E.openGoal('p1');
  ok('wide: the goal where Line was stored is on Line', !!q('.mt'));
  E.w.__gcTest.r18.state.mem = {}; E.w.localStorage.setItem('gc_r18_tl', JSON.stringify({ p1: { v: 'list' } }));
  await E.openGoal('p1');
  ok('wide: a stored List is respected', !!q('.r18-list') && !q('.r23-pl'));
  ok('X1: no script errors', !E.errs.length, E.errs);

  // ================= N1 =================
  E = await boot();
  const Q = E.q, QA = E.qa, tm = day(1);
  ok('Today: a row under the list with tomorrow and "Plan tomorrow"', !!Q('.r23-tmr [data-act=r23-plan]') && /2 tasks/.test(Q('.r23-tmr').textContent) && /1h 15m of 2h/.test(Q('.r23-tmr').textContent), Q('.r23-tmr') && Q('.r23-tmr').textContent);
  const dm = QA('.r9-day .r9-menu .r9-mi').map(b => b.dataset.act);
  ok('Day menu: "Plan tomorrow" right after Close the day', dm.indexOf('r23-plan') === dm.indexOf('close-day') + 1, dm);
  Q('.r9-day .r9-menu [data-act=r23-plan]').click(); await E.wait(60);
  const M = () => Q('.modal');
  ok('opens one screen: Plan tomorrow', !!M() && M().classList.contains('r23-mod') && /Plan tomorrow/.test(M().querySelector('h3').textContent));
  ok('tomorrow\'s date with its weekday, and its limit', new RegExp(wdLong(1)).test(Q('.r23-sub').textContent) && /limit 2h/.test(Q('.r23-sub').textContent), Q('.r23-sub').textContent);
  ok('what is planned: the task and the fixed-time one, with the load', QA('.r23-pr').map(r => r.dataset.id).sort().join() === 't1,tt' && /1h 15m of 2h planned/.test(Q('.r23-lt').textContent) && !Q('.r23-load.over'), Q('.r23-lt').textContent);
  ok('the fixed-time task cannot be moved (no arrows)', !Q('.r23-pr[data-id=tt] [data-r23=up]') && !!Q('.r23-pr[data-id=tt] .r23-fx'));
  const sg = E.w.__gcTest.r23.suggest();
  ok('suggestions: today\'s unfinished, overdue, the goal\'s next task (sub-goal due soon), Inbox', sg.today.join() === 'a' && sg.overdue.join() === 'o' && sg.goals[0] === 'g1' && sg.inbox.join() === 'i1', sg);
  ok('done and already planned tasks are not suggested', ['ad', 't1', 'tt'].every(id => !Object.keys(sg).some(k => sg[k].indexOf(id) >= 0)));
  ok('each suggestion has a one-tap "Add to tomorrow"', QA('.r23-sr').length >= 4 && QA('.r23-sr').every(r => r.querySelector('[data-r23=add]')));
  // add today's task: over the limit
  Q('.r23-sg[data-g=today] [data-r23=add]').click(); await E.wait(150);
  ok('Add moves it to tomorrow (scheduleUnit: one updateTask)', E.tasks.find(t => t.id === 'a').dueDay === tm && E.calls.some(c => c[0] === 'update' && c[1] === 'a' && c[2].dueDay === tm));
  ok('the load bar updates live and warns over the limit', /2h 15m of 2h planned/.test(Q('.r23-lt').textContent) && /15m over your limit/.test(Q('.r23-lt').textContent) && !!Q('.r23-load.over'), Q('.r23-lt').textContent);
  ok('the planned list has it', QA('.r23-pr').some(r => r.dataset.id === 'a'));
  ok('the toast says so and offers Undo', /Added/.test(Q('#toast-root').textContent) && /above your 2h limit/.test(Q('#toast-root').textContent) && /Undo/.test(Q('#toast-root button').textContent));
  ok('focus stays in the screen (on the next Add or Done)', M().contains(E.doc.activeElement));
  Q('#toast-root button').click(); await E.wait(200);
  ok('Undo puts it back on today', E.tasks.find(t => t.id === 'a').dueDay === day(0) && !QA('.r23-pr').some(r => r.dataset.id === 'a') && /1h 15m of 2h/.test(Q('.r23-lt').textContent));
  // add two, reorder with the arrows and the keyboard
  Q('.r23-sg[data-g=overdue] [data-r23=add]').click(); await E.wait(150);
  Q('.r23-sg[data-g=inbox] [data-r23=add]').click(); await E.wait(150);
  ok('overdue and Inbox tasks added', E.tasks.find(t => t.id === 'o').dueDay === tm && E.tasks.find(t => t.id === 'i1').dueDay === tm);
  const ordNow = () => QA('.r23-pr:not(.timed)').map(r => r.dataset.id);
  const o0 = ordNow();
  Q('.r23-pr[data-id="' + o0[0] + '"] [data-r23=down]').click(); await E.wait(120);
  const o1 = ordNow();
  ok('↓ moves a row down and saves the order for tomorrow (settings nextOrder)', o1[1] === o0[0] && o1[0] === o0[1] && E.S().nextOrder && E.S().nextOrder.day === tm && E.S().nextOrder.ids.join() === o1.join(), [o0, o1, E.S().nextOrder]);
  ok('...the first row\'s ↑ and the last row\'s ↓ are off', Q('.r23-pr[data-id="' + o1[0] + '"] [data-r23=up]').disabled && Q('.r23-pr[data-id="' + o1[o1.length - 1] + '"] [data-r23=down]').disabled);
  ok('...focus follows the moved row', E.doc.activeElement && E.doc.activeElement.dataset.id === o0[0]);
  E.key(Q('.r23-pr[data-id="' + o1[2] + '"] [data-r23=first]'), 'ArrowUp', { altKey: true }); await E.wait(120);
  const o2 = ordNow();
  ok('Alt+↑ moves a row up', o2[1] === o1[2] && E.S().nextOrder.ids.join() === o2.join(), o2);
  Q('#toast-root button').click(); await E.wait(200);
  ok('Undo puts the order back', E.S().nextOrder.ids.join() === o1.join(), E.S().nextOrder);
  ok('rows can be dragged (draggable, the fixed-time one not)', QA('.r23-pr:not(.timed)').every(r => r.getAttribute('draggable') === 'true') && !Q('.r23-pr.timed[draggable]'));
  // first task
  Q('.r23-pr[data-id=t1] [data-r23=first]').click(); await E.wait(150);
  ok('the star picks the first task: S.set.firstTask for tomorrow, as Close the day', E.S().firstTask && E.S().firstTask.day === tm && E.S().firstTask.id === 't1' && Q('.r23-pr[data-id=t1] [data-r23=first]').getAttribute('aria-pressed') === 'true');
  Q('#toast-root button').click(); await E.wait(200);
  ok('Undo unpicks it', !E.S().firstTask);
  // remove: back where it came from
  Q('.r23-pr[data-id=o] [data-r23=rm]').click(); await E.wait(150);
  ok('"Not tomorrow" puts an added task back on its day', E.tasks.find(t => t.id === 'o').dueDay === day(-2) && !QA('.r23-pr').some(r => r.dataset.id === 'o'));
  // Done closes; Today shows the new numbers
  Q('[data-r23x=done]').click(); await E.wait(60);
  ok('Done closes the screen; Today\'s row has the new count', !M() && /3 tasks/.test(Q('.r23-tmr').textContent), Q('.r23-tmr') && Q('.r23-tmr').textContent);
  // the order is used on Today the next day: nextOrder for today, when Today has no order of its own
  ok('N1: no script errors', !E.errs.length, E.errs);
  ok('privacy: nothing logged with a task title', !E.logs.some(l => TITLES.some(t => l.indexOf(t) >= 0)), E.logs.filter(l => TITLES.some(t => l.indexOf(t) >= 0)));

  // Close the day: the last step
  E = await boot();
  E.q('[data-act=close-day]').click(); await E.wait(60);
  const steps = E.qa('.modal h4').map(x => x.textContent);
  ok('Close the day has "Plan tomorrow" as the step before the last ("Empty your head before sleep"), numbered in order', /^\d+\. Plan tomorrow/.test(steps[steps.length - 2]) && /Empty your head/.test(steps[steps.length - 1]) && steps.every((x, i) => x.indexOf((i + 1) + '.') === 0), steps);
  E.q('[data-r23cd]').click(); await E.wait(400);
  ok('"Close the day and plan tomorrow" closes the day, then opens Plan tomorrow', E.S().lastCloseDay === day(0) && !!E.q('.modal.r23-mod'));
  ok('...Close the day\'s first pick is shown as tomorrow\'s first task', !E.S().firstTask || !!E.q('.r23-pr.first'));
  ok('close step: no script errors', !E.errs.length, E.errs);

  // the order picked last night is Today's order on the day (round 7 order), unless Today has its own
  E = await boot({ tasks: [T('x1', 'First made', { dueDay: day(0), created: 1 }), T('x2', 'Second made', { dueDay: day(0), created: 2 })], set: { nextOrder: { day: day(0), ids: ['x2', 'x1'] } } });
  ok('Today uses the order picked for it last night', E.qa('.r7-tdl .tl-row').map(r => r.dataset.kid).join() === 'x2,x1', E.qa('.r7-tdl .tl-row').map(r => r.dataset.kid));
  E = await boot({ tasks: [T('x1', 'First made', { dueDay: day(0), created: 1 }), T('x2', 'Second made', { dueDay: day(0), created: 2 })], set: { nextOrder: { day: day(0), ids: ['x2', 'x1'] }, todayOrder: { day: day(0), ids: ['x1', 'x2'] } } });
  ok('...Today\'s own order wins', E.qa('.r7-tdl .tl-row').map(r => r.dataset.kid).join() === 'x1,x2');
  // old / junk data
  E = await boot({ set: { nextOrder: 'junk' } });
  ok('a junk nextOrder is dropped on load; the page works', !!E.q('.r23-tmr') && E.w.__gcTest.r23.planned().length === 2 && !E.errs.length, E.errs);
  // a day off tomorrow
  E = await boot({ set: { daysOff: [{ from: day(1), to: day(1), label: 'Rest' }] } });
  E.q('.r23-tmr [data-act=r23-plan]').click(); await E.wait(60);
  ok('a day off: the screen says so, with the label, and warns about what is planned', /day off/.test(E.q('.r23-sub').textContent) && /Tomorrow is a day off \(Rest\)/.test(E.q('.r23-lt').textContent) && !!E.q('.r23-load.over'), E.q('.r23-lt').textContent);
  ok('...Today\'s row says day off', /day off/.test(E.q('.r23-tmr').textContent));
  // a phone: 360 px wide
  E = await boot({ width: 360 });
  E.q('.r23-tmr [data-act=r23-plan]').click(); await E.wait(60);
  ok('360 px: the screen opens; narrow rules exist (padding, stacked Add)', !!E.q('.modal.r23-mod') && /@media \(max-width:599px\)\{\.modal\.r23-mod\{padding:16px 14px\}/.test(E.doc.head.innerHTML) && E.w.__gcTest.r23.narrow());
  ok('360 px: tap targets 40 px (arrows, star, Add)', /\.r23-ib\{width:38px;height:40px/.test(E.doc.head.innerHTML) && /\.r23-addt\{min-height:40px/.test(E.doc.head.innerHTML));
  ok('reduced motion: the load bar does not animate', /prefers-reduced-motion:reduce\)\{\.r23-load \.fill\{transition:none\}/.test(E.doc.head.innerHTML));
  E.key(E.doc.activeElement || E.doc.body, 'Escape'); await E.wait(30);
  ok('Escape closes it', !E.q('.modal'));
  ok('phone: no script errors', !E.errs.length, E.errs);
  console.log(fail ? fail + ' FAILED' : 'all ok'); process.exit(fail ? 1 : 0);
})();
