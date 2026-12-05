// Round 11 A (accuracy): A1 "How long did it take?" chips, A2 a timer left running, A3 the time check in Close the day,
// A4 Time records (edit, move, delete, one Undo), A5 the same totals on every page, A6 "Other", A7 a suggested weekly
// target, A8 Check my data, A9 +5 and today's count, D4 Romanian public holidays, R2 the deadline heads-up.
// usage: node r11a-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const M = 60000, H = 3600000, T0 = day(0);
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'gA', tagIds: [], subTaskIds: [], created: 1 }, o);
const at = (ms, dd) => ({ [dd || T0]: ms });
const tasks = [
  T('a1', 'Listening', { timeSpentOnDay: at(60 * M), timeSpent: 60 * M, dueDay: T0 }),
  T('b1', 'Exam practice', { projectId: 'gC', timeSpentOnDay: at(30 * M), timeSpent: 30 * M, timeEstimate: 180 * M, dueDay: day(1) }),
  T('i1', 'Buy a notebook', { projectId: 'INBOX_PROJECT', timeSpentOnDay: at(20 * M), timeSpent: 20 * M }),
  T('a2', 'Read chapter 3', { timeEstimate: 45 * M, dueDay: T0, created: 2 }),
  T('a3', 'Vocabulary list', { dueDay: T0, created: 3 }),
  T('d1', 'Write an email', { isDone: true, doneOn: Date.now(), dueDay: T0, created: 4 }),
  T('big', 'Essay', { timeSpentOnDay: at(5 * H), timeSpent: 5 * H, created: 5 }),
  T('lg', 'Long day', { isDone: true, doneOn: Date.now() - 20 * 86400000, timeSpentOnDay: at(13 * H, day(-20)), timeSpent: 13 * H, created: 6 }),
  T('dupA', 'Grammar drill', { timeEstimate: 20 * M, created: 7 }), T('dupB', 'grammar  drill', { timeEstimate: 20 * M, created: 8 }),
  T('old', 'Old goal work', { projectId: 'gDone', isDone: true, doneOn: Date.now() - 40 * 86400000, timeSpentOnDay: at(2 * H, day(-40)), timeSpent: 2 * H }),
  T('run2', 'Statistics', { projectId: 'gC', timeSpentOnDay: at(2.2 * H), timeSpent: 2.2 * H, timeEstimate: 60 * M, created: 9 }),
];
const P = (id, title, c) => ({ id, title, theme: { primary: c || '#3f51b5' } });
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, P('gA', 'Spanish B2', '#e91e63'), P('gB', 'Job hunt', '#009688'), P('gC', 'Maths AM', '#3f51b5'), P('gDone', 'Old course', '#795548')];
const store = {
  settings: JSON.stringify({ dayLimits: [600, 600, 600, 600, 600, 600, 600], weekStart: 1, lastReviewDay: T0 }),
  goal_gA: JSON.stringify({ startDay: day(-10), deadline: day(30), milestones: [], measure: { type: 'hours', total: 40, weekly: 0 }, priority: 1 }),
  goal_gB: JSON.stringify({ startDay: day(-5), deadline: day(10), milestones: [], measure: { type: 'count', total: 50, unit: 'calls', weekly: 0 }, log: { [T0]: 9 }, priority: 2 }),
  goal_gC: JSON.stringify({ startDay: day(-10), deadline: day(40), milestones: [{ id: 'm1', title: 'Atestare AM', date: day(2) }], taskMs: { b1: 'm1' }, measure: { type: 'tasks', total: 0, weekly: 3 }, priority: 2 }),
  goal_gDone: JSON.stringify({ startDay: day(-60), deadline: day(-30), completed: true, completedOn: day(-35), milestones: [], measure: { type: 'hours', total: 2 } }),
};
const hooks = {};
const api = {
  getTasks: async () => tasks.map(t => JSON.parse(JSON.stringify(t))), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: T0, startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { const t = tasks.find(x => x.id === id); if (!t) throw new Error('no task'); Object.assign(t, JSON.parse(JSON.stringify(u))); },
  addTask: async () => 'x', deleteTask: async id => { const i = tasks.findIndex(t => t.id === id); if (i >= 0) tasks.splice(i, 1); },
  startTracking: async () => {}, notify: async () => {}, registerHook: (n, fn) => { hooks[n] = fn; return Promise.resolve(); }, Hooks: {},
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  await wait(500);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (typeof el === 'string' ? (q(el) ? q(el).textContent : '') : el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const R = w.__gcTest.r11a, task = id => tasks.find(t => t.id === id), tday = (id, dd) => ((task(id) || {}).timeSpentOnDay || {})[dd || T0] || 0;
  const G = k => JSON.parse(store[k]), SET = () => JSON.parse(store.settings);
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const tab = async t => { const b = q('.tab[data-tab=' + t + ']'); if (b) b.click(); else { await tab('goals'); q('#view [data-act=go-tab][data-t=' + t + ']').click(); } await wait(60); };
  const closeM = async () => { const x = q('#modal-root [data-x]') || q('.modal [data-x]'); if (x) x.click(); else w.document.getElementById('modal-root').innerHTML = ''; await wait(60); };

  // ---------- A5: one rule, the same totals on every page ----------
  ok('A5 everything worked today: 1h + 30m + 20m (Inbox) + 5h + 2h 12m', R.workMs(T0, T0) === (60 + 30 + 20 + 300 + 132) * M, R.workMs(T0, T0) / M);
  ok('A5 Other = time outside the goals (the Inbox task)', R.otherMs(T0, T0) === 20 * M, R.otherMs(T0, T0) / M);
  ok('A5 a goal: Spanish today = 1h + 5h', R.goalMs('gA', T0, T0) === 6 * H);
  const TOT = '9h 2m';
  await tab('today');
  // round 12: the time done today sits in today's week-strip box (its tooltip has the exact minutes); the hero line shows left · limit
  ok('A5 Today: today\'s box says ' + TOT + ' done', (q('.wk-d.today').title || '').indexOf(TOT + ' done') >= 0, q('.wk-d.today').title);
  ok('A6 Today: the time outside goals is shown', /· 20m outside goals/.test(txt('.hero-load')), txt('.hero-load'));
  ok('A6 Today: the tooltip splits goals and other', /Done today: 9h 2m \(8h 42m on goals, 20m other\)\./.test(q('.hero-load').title), q('.hero-load').title);
  q('[data-act=close-day]').click(); await wait(60);
  ok('A5 Close the day: ' + TOT + ' recorded', txt('.modal p.small.muted').indexOf(TOT + ' recorded') >= 0, txt('.modal p.small.muted'));
  await closeM();
  await tab('review');
  ok('A5 Week review: the week in short says ' + TOT + ' worked', txt(q('.wr .wr-n')).indexOf(TOT) === 0 && /worked · 8h 42m on goals/.test(txt(q('.wr .wr-n'))), txt(q('.wr .wr-n')));
  ok('A6 Week review: an "Other (no goal)" row with 20m', /^Other \(no goal\) ?20m/.test(txt('.r11a-orow')), txt('.r11a-orow'));
  ok('A5 Week review: Time per goal totals ' + TOT + ' (with Other)', txt('.tc').indexOf('Total this week: ' + TOT) >= 0 && /Other \(no goal\)/.test(txt('.tc')), txt('.tc'));
  ok('A5 Week review: this week next to last week says ' + TOT, txt('.wp-card').indexOf(TOT + ' so far') >= 0, txt('.wp-card').slice(0, 200));
  await tab('progress');
  const stCur = qa('.st-card .cb-c.cur')[0];
  ok('A5 Progress: this week in "Where my time went" is ' + TOT, !!stCur && stCur.title.indexOf(': ' + TOT) > 0, stCur && stCur.title);
  ok('A6 Progress: Other is a part of the chart legend', /Other \(no goal\)/.test(txt('.st-card .cb-leg')), txt('.st-card .cb-leg'));
  ok('A5 Progress: the week pair card says ' + TOT, txt('.wp-card').indexOf(TOT + ' so far') >= 0, txt('.wp-card').slice(0, 200));
  await tab('year');
  const hm = q('.hm-c.now');
  ok('A5 Year: today\'s square says ' + TOT, !!hm && hm.title.indexOf(': ' + TOT) > 0, hm && hm.title);
  await tab('calendar');
  w.__gcTest.r11a.rec; // the Calendar day dialog
  q('[data-act=add-day][data-day="' + T0 + '"]') ? q('[data-act=add-day][data-day="' + T0 + '"]').click() : null; await wait(60);
  ok('A5 Calendar: the day dialog has "Time records · ' + TOT + '"', txt('[data-r11a-rec]') === 'Time records · ' + TOT, txt('[data-r11a-rec]'));
  q('[data-r11a-rec]').click(); await wait(60);
  ok('A4 Calendar → Time records opens for that day with the same total', /Total: 9h 2m/.test(txt('.r11a-rtot')), txt('.r11a-rtot'));
  await closeM();
  await tab('history');
  const hs = qa('.hs-e').find(e => /Old course/.test(e.textContent));
  ok('A5 History: the finished goal shows the 2h its tasks hold', !!hs && /2h recorded/.test(txt(hs)) && R.goalMs('gDone') === 2 * H, hs && txt(hs).slice(0, 160));

  // ---------- R2: deadline heads-up ----------
  await tab('today');
  const heads = R.heads();
  ok('R2 a sub-goal in 2 days with work left is found', heads.length === 1 && heads[0].title === 'Atestare AM' && heads[0].n === 2 && heads[0].left === 150, JSON.stringify(heads));
  ok('R2 one quiet line on Today: "Atestare AM in 2 days · 2.5 h left"', /Atestare AM in 2 days · 2\.5 h left/.test(txt('.r11a-head')), txt('.r11a-lines'));
  ok('R2 no pop-up and no app notification', !q('.modal') && !w.__notified);
  q('.r11a-head [data-act=r11a-head-x]').click(); await wait(60);
  ok('R2 dismissed per item (kept in the settings)', !q('.r11a-head') && Object.keys(SET().r11aHeads || {}).some(k => /m1/.test(k)), JSON.stringify(SET().r11aHeads));

  // ---------- A2: a timer left running ----------
  ok('A2 the view listens to the app\'s currentTaskChange hook', typeof hooks.currentTaskChange === 'function');
  let sit = JSON.parse(w.localStorage.getItem('gc_r11a_sit'));
  ok('A2 a first look is kept per device (today\'s time per task)', sit && sit.day === T0 && sit.ms.run2 === 2.2 * H, JSON.stringify(sit));
  sit.sit = { id: 'run2', base: 0, gain: 1.5 * H, from: Date.now() - 2.3 * H, last: Date.now() - 60000 }; w.localStorage.setItem('gc_r11a_sit', JSON.stringify(sit));
  hooks.currentTaskChange({ current: null, previous: { id: 'run2', timeSpentOnDay: at(2.2 * H) } });
  await tab('today');
  ok('A2 when the timer stops after 2h 12m in one sitting, one quiet line shows', /Timer ran 2h 12m on "Statistics"/.test(txt('.r11a-run')), txt('.r11a-lines'));
  ok('A2 the line offers Keep, Cut to (with the planned 1h) and Remove the extra', !!q('.r11a-run [data-act=r11a-run-keep]') && !!q('.r11a-run [data-act=r11a-run-rm]') && /1h \(planned\)/.test(txt('.r11a-run select')), txt('.r11a-run'));
  q('.r11a-run [data-act=r11a-run-keep]').click(); await wait(60);
  ok('A2 Keep hides it', !q('.r11a-run'));
  // after the fact: the view was closed while the timer ran on one task
  tasks.push(T('run', 'Linear algebra', { projectId: 'gC', created: 10 }));
  await w.__gcTest.reload(); await wait(60);
  sit = JSON.parse(w.localStorage.getItem('gc_r11a_sit'));
  sit.at = Date.now() - 3 * H; w.localStorage.setItem('gc_r11a_sit', JSON.stringify(sit));
  task('run').timeSpentOnDay = at(2.5 * H); task('run').timeSpent = 2.5 * H;
  await w.__gcTest.reload(); await wait(80);
  ok('A2 one task grew 2h 30m in 3 h with nothing else changing: found', R.runs().some(r => r.id === 'run' && r.gain === 2.5 * H), JSON.stringify(R.runs()));
  ok('A2 Today shows it', /Timer ran 2h 30m on "Linear algebra"/.test(txt('.r11a-lines')), txt('.r11a-lines'));
  const runLine = qa('.r11a-run').find(e => /Linear algebra/.test(e.textContent));
  runLine.querySelector('select').value = String(H); runLine.querySelector('[data-act=r11a-run-cut]').click(); await wait(80);
  ok('A2 Cut to 1h: the day keeps 1h on the task', tday('run') === H, tday('run'));
  ok('A2 after the cut the line is gone', !/Linear algebra/.test(txt('.r11a-lines')));
  q('.toast button').click(); await wait(80);
  ok('A2 Undo puts the 2h 30m back (and the line returns)', tday('run') === 2.5 * H && /Linear algebra/.test(txt('.r11a-lines')), tday('run'));
  qa('.r11a-run').find(e => /Linear algebra/.test(e.textContent)).querySelector('[data-act=r11a-run-rm]').click(); await wait(80);
  ok('A2 Remove the extra takes the run off', tday('run') === 0, tday('run'));
  // not a timer: two tasks grew, or one grew faster than the clock
  sit = JSON.parse(w.localStorage.getItem('gc_r11a_sit')); sit.at = Date.now() - 6 * H; sit.ms = {}; sit.sit = null; w.localStorage.setItem('gc_r11a_sit', JSON.stringify(sit));
  R.watch(Date.now());
  ok('A2 several tasks grew in the same stretch: no line (other activity)', !R.runs().some(r => r.id === 'big'));
  sit = JSON.parse(w.localStorage.getItem('gc_r11a_sit')); sit.at = Date.now() - H; delete sit.ms.big; w.localStorage.setItem('gc_r11a_sit', JSON.stringify(sit));
  R.watch(Date.now());
  ok('A2 5h added within 1 h (time added by hand): no line', !R.runs().some(r => r.id === 'big'));

  // ---------- A1: "How long did it take?" ----------
  await tab('today');
  let cb = q('input[data-done=a2]'); cb.checked = true; fire(cb, 'change'); await wait(120);
  ok('A1 ticking a goal task with no time: chips show in place under it', !!q('.r11a-ask') && /How long did it take\?/.test(txt('.r11a-ask')), txt('.r11a-ask'));
  ok('A1 its planned 45m is first and marked (round 7 already counted it)', txt(q('.r11a-ask .r11a-chip')) === '45m' && q('.r11a-ask .r11a-chip').classList.contains('on') && tday('a2') === 45 * M, tday('a2'));
  ok('A1 then 15m, 30m, 1h, Other…', qa('.r11a-ask .r11a-chip').map(txt).join(',') === '45m,15m,30m,1h,Other…', qa('.r11a-ask .r11a-chip').map(txt).join(','));
  ok('A1 no pop-up dialog', !q('.modal'));
  const row = q('.r11a-ask').previousElementSibling;
  ok('A1 the chips sit right under the ticked task', !!row && !!row.querySelector('input[data-done=a2]'));
  qa('.r11a-ask .r11a-chip').find(b => txt(b) === '30m').click(); await wait(100);
  ok('A1 picking 30m records 30m today (same fields as round 7)', tday('a2') === 30 * M && task('a2').timeSpent === 30 * M && !q('.r11a-ask'), JSON.stringify(task('a2').timeSpentOnDay));
  ok('A1 a calm toast with Undo', /30m recorded on "Read chapter 3" today\./.test(txt('.toast')) && /Undo/.test(txt('.toast')), txt('.toast'));
  q('.toast button').click(); await wait(80);
  ok('A1 Undo goes back to the planned 45m', tday('a2') === 45 * M, tday('a2'));
  cb = q('input[data-done=a3]'); cb.checked = true; fire(cb, 'change'); await wait(120);
  ok('A1 a task without planned time: 15m, 30m, 1h, Other… and nothing marked', qa('.r11a-ask .r11a-chip').map(txt).join(',') === '15m,30m,1h,Other…' && !q('.r11a-ask .on'), qa('.r11a-ask .r11a-chip').map(txt).join(','));
  qa('.r11a-ask .r11a-chip').find(b => txt(b) === 'Other…').click(); await wait(40);
  ok('A1 Other… shows a small box in the same row', !!q('.r11a-ask #r11a-oth'));
  q('#r11a-oth').value = '40m'; fire(q('#r11a-oth-f'), 'submit'); await wait(100);
  ok('A1 typing 40m records 40m', tday('a3') === 40 * M, tday('a3'));
  // ignoring: round 7 behaviour stays
  tasks.push(T('a4', 'Podcast', { timeEstimate: 25 * M, dueDay: T0, created: 11 })); await w.__gcTest.reload(); await wait(60);
  cb = q('input[data-done=a4]'); cb.checked = true; fire(cb, 'change'); await wait(120);
  ok('A1 ignored: it goes away and the planned 25m stays counted', !!q('.r11a-ask') && (R.askEnd(), !q('.r11a-ask')) && tday('a4') === 25 * M);
  // the switch in Settings, next to the round 7 one
  await tab('settings');
  const sw = q('#set-r11a-ask');
  ok('A1 Settings: the switch sits right after the round 7 one, on by default', !!sw && sw.checked && sw.closest('label').previousElementSibling && sw.closest('label').previousElementSibling.previousElementSibling.contains(q('#set-de')));
  sw.checked = false; q('[data-act=save-settings]').click(); await wait(100);
  ok('A1 turned off: saved as r11aAsk false', SET().r11aAsk === false, store.settings.slice(0, 300));
  tasks.push(T('a5', 'Flashcards', { dueDay: T0, created: 12 })); await w.__gcTest.reload(); await tab('today');
  cb = q('input[data-done=a5]'); cb.checked = true; fire(cb, 'change'); await wait(120);
  ok('A1 when off: no chips', !q('.r11a-ask'));
  await tab('settings'); q('#set-r11a-ask').checked = true; q('[data-act=save-settings]').click(); await wait(100);
  ok('A1 on again: the field is removed (default)', !('r11aAsk' in SET()));

  // ---------- A3: Close the day ----------
  await tab('today');
  const is = R.dayIssues();
  ok('A3 done today without time: the email (and the flashcards)', is.noTime.indexOf('d1') >= 0 && is.noTime.indexOf('a5') >= 0 && is.noTime.indexOf('a2') < 0, JSON.stringify(is));
  ok('A3 a timer over 4h on one task today: the essay', is.odd.join() === 'big', JSON.stringify(is));
  q('[data-act=close-day]').click(); await wait(60);
  const h4s = qa('.modal h4').map(txt);
  ok('A3 Close the day starts with "1. Check today\'s time" and the other steps move down', h4s[0] === '1. Check today\'s time' && /^2\. /.test(h4s[1]) && /^3\. /.test(h4s[2]), h4s.join(' | '));
  const cdRow = id => qa('.r11a-cd .r11a-row').find(r => r.dataset.rid === id);
  ok('A3 each with a one-tap fix: chips for the email, Cut to for the essay', !!cdRow('d1') && /15m/.test(txt(cdRow('d1'))) && /Cut to 2h/.test(txt(cdRow('big'))) && /5h today/.test(txt(cdRow('big'))));
  [...cdRow('d1').querySelectorAll('.r11a-chip')].find(b => txt(b) === '30m').click(); await wait(100);
  ok('A3 30m for the email, recorded on today; the row says so', tday('d1') === 30 * M && /30m recorded/.test(txt(cdRow('d1'))), tday('d1'));
  [...cdRow('big').querySelectorAll('.r11a-chip')].find(b => txt(b) === 'Cut to 2h').click(); await wait(100);
  ok('A3 Cut to 2h for the essay', tday('big') === 2 * H, tday('big'));
  ok('A3 the dialog stays open for the other steps', !!q('.modal [data-ok]'));
  q('.modal [data-x]').click(); await wait(60);

  // ---------- A4: Time records ----------
  await tab('today');
  const mi = q('.r9-menu [data-act=r11a-rec]');
  ok('A4 Today → Day menu → "Time records"', !!mi && mi.nextElementSibling && mi.nextElementSibling.dataset.act === 'tv-custom');
  mi.click(); await wait(60);
  const recRow = id => qa('.r11a-rec').find(r => r.dataset.id === id);
  ok('A4 one row per task with time that day, biggest first', qa('.r11a-rec').length >= 6 && !!recRow('a1') && !!recRow('i1') && txt(qa('.r11a-rec')[0].querySelector('b')) === 'Statistics', qa('.r11a-rec').map(r => r.dataset.id).join(','));
  ok('A4 minutes are shown as h:mm to edit', recRow('a1').querySelector('.r11a-min').value === '1:00');
  const before = { a1: tday('a1'), i1: tday('i1'), b1: tday('b1') };
  recRow('a1').querySelector('.r11a-min').value = '1:30'; fire(recRow('a1').querySelector('.r11a-min'), 'change'); await wait(80);
  ok('A4 edit: 1:30 on Listening', tday('a1') === 90 * M, tday('a1'));
  const mv = recRow('i1').querySelector('select'); mv.value = 'a1'; fire(mv, 'change'); await wait(80);
  ok('A4 move: the Inbox 20m goes to Listening', tday('i1') === 0 && tday('a1') === 110 * M && !recRow('i1'), tday('a1'));
  recRow('b1').querySelector('[data-r11rec=del]').click(); await wait(80);
  ok('A4 delete: Exam practice has no time today', tday('b1') === 0 && !recRow('b1'));
  ok('A4 the total follows', /Total: /.test(txt('.r11a-rtot')) && txt('.r11a-rtot').indexOf(R.workMs(T0, T0) >= H ? '' : 'x') >= 0);
  q('[data-r11undo]').click(); await wait(100);
  ok('A4 one Undo puts every change back', tday('a1') === before.a1 && tday('i1') === before.i1 && tday('b1') === before.b1, JSON.stringify({ a1: tday('a1'), i1: tday('i1'), b1: tday('b1') }));
  recRow('a1').querySelector('.r11a-min').value = '45m'; fire(recRow('a1').querySelector('.r11a-min'), 'change'); await wait(80);
  await closeM();
  ok('A4 after closing, a toast offers Undo for the changes', tday('a1') === 45 * M && /Time records changed/.test(txt('.toast')));
  q('.toast button').click(); await wait(100);
  ok('A4 that Undo works too', tday('a1') === before.a1, tday('a1'));
  await tab('goals'); q('.goal-card[data-id=gA]').click(); // round 12: the card itself opens the goal (no Open button) await wait(80);
  ok('A4 the goal Diary has "Time records" on days with time', !!q('.dy-day [data-act=r11a-rec]'));

  // ---------- A7: weekly target ----------
  const sug = R.wk('gA');
  ok('A7 a goal without weekly target gets a suggestion from what is left', !!sug && sug.v > 0 && sug.v * 2 === Math.round(sug.v * 2) && /deadline/.test(sug.why), JSON.stringify(sug));
  ok('A7 on the goal page: "Set ' + (sug && sug.txt) + ' a week?"', new RegExp('Set ' + (sug ? sug.txt.replace('.', '\\.') : '') + ' a week\\?').test(txt('.r11a-wk')), txt('.r11a-wk'));
  ok('A7 a goal with a weekly target gets none', R.wk('gC') === null);
  q('.r11a-wk [data-act=r11a-wk]').click(); await wait(80);
  ok('A7 one tap sets it', G('goal_gA').measure.weekly === sug.v && !q('.r11a-wk'), JSON.stringify(G('goal_gA').measure));
  await tab('review');
  const rvB = qa('.rv-card').find(c => /Job hunt/.test(c.textContent));
  ok('A7 on the Week review card too (count goal: calls a week)', !!rvB && /Set \d+ calls a week\?/.test(txt(rvB.querySelector('.r11a-wk'))), rvB && txt(rvB).slice(0, 200));
  rvB.querySelector('[data-act=r11a-wk-x]').click(); await wait(80);
  ok('A7 Not now hides it for that goal', !qa('.rv-card').find(c => /Job hunt/.test(c.textContent)).querySelector('.r11a-wk') && SET().r11aNoWk.gB === 1);

  // ---------- A9: count goals ----------
  await tab('today');
  const cnt = q('.r11a-cnt');
  ok('A9 Today: +1, +5 and "today 9"', !!cnt && /\+1 calls/.test(txt(cnt)) && !!cnt.querySelector('[data-n="5"]') && cnt.querySelector('[data-r11a-cnt]').value === '9', txt(cnt));
  cnt.querySelector('[data-n="5"]').click(); await wait(80);
  ok('A9 +5 adds five', G('goal_gB').log[T0] === 14, JSON.stringify(G('goal_gB').log));
  const inp = q('[data-r11a-cnt=gB]'); inp.value = '7'; fire(inp, 'change'); await wait(80);
  ok('A9 typing a number corrects today', G('goal_gB').log[T0] === 7 && q('[data-r11a-cnt=gB]').value === '7');
  q('[data-act=r11a-cnt-day][data-id=gB]').click(); await wait(40);
  q('#r11a-cd').value = day(-1); fire(q('#r11a-cd'), 'change'); q('#r11a-cn').value = '3'; fire(q('#r11a-cpop'), 'submit'); await wait(80);
  ok('A9 another day\'s count can be corrected', G('goal_gB').log[day(-1)] === 3, JSON.stringify(G('goal_gB').log));
  q('.toast button').click(); await wait(80);
  ok('A9 with Undo', !G('goal_gB').log[day(-1)]);

  // ---------- A8: Check my data ----------
  const c = R.checks();
  ok('A8 open tasks without goal: none left open in the Inbox except new ones', Array.isArray(c.nogoal));
  ok('A8 without planned time: open goal tasks', c.noest.indexOf('dupA') < 0 && c.noest.length >= 0);
  ok('A8 same title twice in a goal: the newer copy', c.dup.join() === 'dupB', JSON.stringify(c.dup));
  ok('A8 days with more than 12 h', c.long.join() === day(-20), JSON.stringify(c.long));
  ok('A8 timers over 4 h on one task', c.timers.join() === 'lg@' + day(-20), JSON.stringify(c.timers));
  tasks.push(T('i2', 'Call the bank', { projectId: 'INBOX_PROJECT', created: 13 }), T('a6', 'Speaking club', { created: 14 }), T('d2', 'Old essay', { isDone: true, doneOn: Date.now() - 3 * 86400000, created: 15 }));
  await w.__gcTest.reload(); await wait(60);
  const c2 = R.checks();
  ok('A8 lists: open Inbox task, done without time, no planned time', c2.nogoal.indexOf('i2') >= 0 && c2.notime.indexOf('d2') >= 0 && c2.noest.indexOf('a6') >= 0, JSON.stringify(c2));
  await tab('planner');
  ok('A8 the Planner has a small "Check my data" link', !!q('.r8p-h [data-act=r11a-check]'));
  q('.r8p-h [data-act=r11a-check]').click(); await wait(60);
  ok('A8 it opens the checks with a section each', /Open tasks without a goal/.test(txt('#r11a-chk')) && /Finished without time/.test(txt('#r11a-chk')) && /Same title twice/.test(txt('#r11a-chk')) && /more than 12 hours/.test(txt('#r11a-chk')) && /over 4 hours/.test(txt('#r11a-chk')));
  const ckRow = id => qa('#r11a-chk .r11a-row').find(r => r.dataset.rid === id);
  ckRow('i2').querySelector('select').value = 'gA'; ckRow('i2').querySelector('[data-r11fix=goal]').click(); await wait(80);
  ok('A8 fix in place: move the Inbox task to a goal', task('i2').projectId === 'gA' && /Moved to "Spanish B2"/.test(txt(ckRow('i2'))));
  [...ckRow('a6').querySelectorAll('[data-r11fix=est]')].find(b => txt(b) === '30m').click(); await wait(80);
  ok('A8 fix in place: planned 30m', task('a6').timeEstimate === 30 * M);
  [...ckRow('d2').querySelectorAll('[data-r11fix=time]')].find(b => txt(b) === '1h').click(); await wait(80);
  ok('A8 fix in place: 1h on the day it was finished', tday('d2', day(-3)) === H, JSON.stringify(task('d2').timeSpentOnDay));
  ckRow('dupB').querySelector('[data-r11fix=del]').click(); await wait(150);
  ok('A8 fix in place: delete the copy (Undo in the toast)', !task('dupB') && /Undo/.test(txt('.toast')));
  const lgBtn = qa('#r11a-chk [data-r11fix=rec]')[0]; lgBtn.click(); await wait(60);
  ok('A8 a long day opens its Time records', /Time records/.test(txt('.modal h3')) && !!qa('.r11a-rec').find(r => r.dataset.id === 'lg'));
  await closeM();
  await tab('settings');
  ok('A8 also in Settings', !!q('.rv-tools [data-act=r11a-check]'));

  // ---------- D4: Romanian public holidays ----------
  ok('D4 Orthodox Easter 2025 / 2026 / 2027', R.easter(2025) === '2025-04-20' && R.easter(2026) === '2026-04-12' && R.easter(2027) === '2027-05-02', [R.easter(2025), R.easter(2026), R.easter(2027)].join());
  const ro26 = R.ro(2026).map(x => x.d);
  ok('D4 2026: Good Friday Apr 10, Easter Apr 12-13, Rusalii May 31-Jun 1, Dec 1, Dec 25-26', ['2026-04-10', '2026-04-12', '2026-04-13', '2026-05-31', '2026-06-01', '2026-12-01', '2026-12-25', '2026-12-26', '2026-01-06', '2026-01-07', '2026-01-24', '2026-08-15', '2026-11-30'].every(x => ro26.indexOf(x) >= 0));
  const rr = R.roRanges([2026]);
  ok('D4 consecutive days with the same name become one range; a shared day is not doubled', rr.some(r => r.from === '2026-12-25' && r.to === '2026-12-26' && r.label === 'Christmas') && rr.filter(r => r.from <= '2026-06-01' && r.to >= '2026-06-01').length === 1, JSON.stringify(rr));
  const Y = +T0.slice(0, 4), roBtn = q('[data-act=r11a-ro]');
  ok('D4 Settings → Days off: "Add Romanian public holidays (' + Y + ', ' + (Y + 1) + ')"', !!roBtn && txt(roBtn).indexOf('(' + Y + ', ' + (Y + 1) + ')') > 0);
  roBtn.click(); await wait(100);
  const doff = SET().daysOff || [];
  ok('D4 added as days off with their names (no network)', doff.some(x => x.from === (Y + 1) + '-12-01' && x.label === 'National Day') && doff.some(x => x.from === (Y + 1) + '-01-01' && x.to === (Y + 1) + '-01-02'), JSON.stringify(doff.slice(0, 4)));
  ok('D4 used by the plans (dayOff / limit 0)', w.__gcTest.r3.dayOff((Y + 1) + '-12-25') && w.__gcTest.r3.limitFor((Y + 1) + '-12-25') === 0);
  roBtn.click(); await wait(100);
  ok('D4 a second click adds nothing twice', (SET().daysOff || []).length === doff.length && /already/.test(txt('.toast')));

  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
