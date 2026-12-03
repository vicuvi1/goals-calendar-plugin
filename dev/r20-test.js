// Round 20: Waiting for (D2), Low energy (D3), goals that start after another (G1), hours for next week (G2), the "why" when
// a goal falls behind (G3), Compare months (I2), Your year (I3), Export to a spreadsheet (X1), Compact (C2), the icon for
// the app (C1). usage: node r20-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const ld = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return ld(x); };
const monKey = back => { const x = new Date(d.getFullYear(), d.getMonth() - back, 1); return ld(x).slice(0, 7); };
const M = 60000, H = 3600000, T0 = day(0);
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * M, timeSpent: 0, isDone: false, projectId: 'gM', tagIds: [], subTaskIds: [], created: 1 }, o);
const P = (id, title, c, o) => Object.assign({ id, title, theme: { primary: c || '#3f51b5' } }, o || {});
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, P('gM', 'Matematica AM', '#3f51b5', { icon: 'calculate' }), P('gS', 'Spaniolă B1', '#e91e63'), P('gJ', 'Al doilea job', '#009688'), P('gN', 'Spaniolă B2', '#ff9800'), P('gF', 'Licența', '#795548')];
const lastMonthDay = monKey(1) + '-10';
const tasks = [
  T('a', 'Cere notițele de la Ana', { dueDay: T0, timeEstimate: 15 * M }),
  T('b', 'Analiza seria 4', { dueDay: T0, timeEstimate: 60 * M }),
  T('c', 'Răspunde la email', { projectId: 'gS', dueDay: day(2), timeEstimate: 20 * M }),
  T('d', 'Flashcards', { projectId: 'gS', timeEstimate: 0 }),
  T('e', 'Recitește formulele', { dueDay: day(1), timeEstimate: 8 * M }),
  T('f', 'Plătește chiria', { projectId: 'INBOX_PROJECT', dueDay: T0, timeEstimate: 10 * M }),
  T('g', 'Gramatica B2: subjonctiv', { projectId: 'gN', dueDay: T0, timeEstimate: 30 * M }),
  T('h', 'Apeluri lista B', { projectId: 'gJ', timeEstimate: 25 * M }),
  T('j', 'Vocabular 3', { projectId: 'gS', isDone: true, doneOn: new Date(d.getFullYear(), d.getMonth() - 1, 10, 12).getTime(), timeSpent: 2 * H, timeSpentOnDay: { [lastMonthDay]: 2 * H } }),
  T('k', 'Listening', { projectId: 'gS', timeSpent: 3 * H, timeSpentOnDay: { [day(-1)]: 1 * H, [day(-8)]: 2 * H } }),
  T('l', 'Teorema lui Rolle', { timeSpent: 90 * M, timeSpentOnDay: { [lastMonthDay]: 90 * M } }),
];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 120, weekStart: 1, csvSep: ';' }),
  goal_gM: JSON.stringify({ deadline: day(40), startDay: day(-20), milestones: [], measure: { type: 'tasks', total: 0, weekly: 3 }, priority: 1, category: 'Study' }),
  goal_gS: JSON.stringify({ deadline: day(5), startDay: day(-60), why: 'Vreau să vorbesc cu bunica în spaniolă.', milestones: [{ id: 's1', title: 'Unitatea 5', date: day(-3) }], measure: { type: 'hours', total: 80, weekly: 4 }, priority: 2 }),
  goal_gJ: JSON.stringify({ deadline: day(30), startDay: day(-10), milestones: [], measure: { type: 'hours', total: 20, weekly: 2 }, priority: 2 }),
  goal_gN: JSON.stringify({ deadline: day(120), startDay: day(10), milestones: [{ id: 'n1', title: 'Unitatea 1', date: day(20) }, { id: 'n2', title: 'Old done', date: day(-5), done: day(-5) }], measure: { type: 'hours', total: 50, weekly: 3 }, priority: 2 }),
  goal_gF: JSON.stringify({ completed: true, completedOn: day(-2), deadline: day(-30), startDay: day(-200), milestones: [], measure: { type: 'tasks' }, lookBack: { result: 'Nota 9 la licență', finishedOn: day(-2), hours: 120 } }),
};
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: T0, startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.push(['update', id, u]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async () => 'x', addProject: async () => 'np', updateProject: async () => {}, deleteTask: async () => {},
  startTracking: async id => { calls.push(['track', id]); }, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://x.test/', beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => { const e = typeof s === 'string' ? q(s) : s; return e ? e.textContent.replace(/\s+/g, ' ') : ''; };
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
  const G = id => JSON.parse(store['goal_' + id]), SET = () => JSON.parse(store.settings);
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);
  const R = w.__gcTest.r20, A = w.__gcTest.r14;
  const tab = async t => { q('[data-tab=' + t + ']').click(); await wait(60); };
  const openGoal = async id => { await tab('goals'); q('[data-act=open-goal][data-id=' + id + ']').click(); await wait(80); };
  const undo = async () => { const b = q('.toast button'); if (b) { b.click(); await wait(80); } };
  const ctx = el => { const r = { clientX: 20, clientY: 20, bubbles: true, cancelable: true }; el.dispatchEvent(new w.MouseEvent('contextmenu', r)); };
  const todayRow = id => q('.tl-row[data-kid=' + id + ']');

  // ----- D2 waiting for -----
  await tab('today');
  ok('Today has no Waiting card when nothing waits', !q('.r20-wait'));
  ctx(todayRow('a')); await wait(30);
  let mi = qa('.r10-menu .r10-mi').map(b => b.dataset.k);
  ok('the task menu has "Waiting for…" and "Mark as easy"', mi.indexOf('r20-wait') >= 0 && mi.indexOf('r20-easy') >= 0, mi.join(','));
  q('.r10-menu [data-k=r20-wait]').click(); await wait(60);
  ok('it opens the Waiting for dialog with today as the day asked', !!q('.modal #r20-wf') && q('.modal [data-r20w=asked]').value === T0);
  ev(q('.modal #r20-wf'), 'submit'); await wait(30);
  ok('an empty "who" is refused with a calm line', /Write who or what/.test(txt('#r20-werr')) && !!q('.modal'));
  q('.modal [data-r20w=who]').value = 'Ana'; q('.modal [data-r20w=follow]').value = day(2);
  ev(q('.modal #r20-wf'), 'submit'); await wait(120);
  ok('saved in the goal data (waiting map by task id)', JSON.stringify(G('gM').waiting) === JSON.stringify({ a: { who: 'Ana', asked: T0, follow: day(2) } }), store.goal_gM);
  ok('the task left Today\'s plan', !todayRow('a') && !!todayRow('b'));
  ok('a Waiting for card on Today with the task, who and day asked', !!q('.r20-wait') && /Cere notițele de la Ana/.test(txt('.r20-wait')) && /Ana · asked today/.test(txt('.r20-wait')));
  ok('no follow-up line before the follow-up day', !q('.r20-wait .r20-fu'));
  ok('the autopilot leaves it alone (lock + no draft row)', A.lock('a') === 'waiting' && !A.run('tomorrow').rows.some(r => r.id === 'a') && A.nowList().indexOf('a') < 0);
  // an Inbox task waits in settings
  await R.put('waiting', 'f', { who: 'Landlord', asked: day(-4), follow: day(-1) }, 'x'); await wait(60);
  ok('an Inbox task waits in settings', SET().waiting && SET().waiting.f.who === 'Landlord' && !G('gM').waiting.f);
  ok('the follow-up line shows from the follow-up day, quietly', /Follow up · since/.test(txt('.r20-wait')));
  ok('the follow-up one comes first', q('.r20-wait .r20-wr .r20-wt').textContent === 'Plătește chiria');
  q('.r20-wait [data-act=r20-got][data-id=f]').click(); await wait(100);
  ok('"Got it" clears it and it is back in the plan', !(SET().waiting || {}).f && !!todayRow('f'));
  await undo();
  ok('Undo brings the mark back', !!(SET().waiting || {}).f && !todayRow('f'));
  q('.r20-wait [data-act=r20-got][data-id=f]').click(); await wait(100);
  // the edit dialog: a "Waiting for…" part
  ctx(todayRow('b')); await wait(30); q('.r10-menu [data-k=edit]').click(); await wait(60);
  ok('Edit task has a closed "Waiting for…" part', !!q('.modal details.r20-wd') && !q('.modal details.r20-wd').open);
  q('.modal [data-r20w=who]').value = 'Profesorul'; q('#r10-t').value = 'Analiza seria 4 (b)';
  await q('#r10-ef').onsubmit({ preventDefault() {} }); await wait(120);
  ok('saving the task also saves the waiting mark', G('gM').waiting.b && G('gM').waiting.b.who === 'Profesorul' && tasks.find(t => t.id === 'b').title === 'Analiza seria 4 (b)');
  // edit again: clearing "who" ends the waiting
  await w.__gcTest.r20.put('waiting', 'b', null, 'x'); await wait(60);
  ok('a cleared mark is removed from the goal data', !G('gM').waiting.b);
  // goal page: the card and the tag
  await openGoal('gM');
  ok('the goal page shows its own Waiting for card', !!q('.r20-wait') && /Cere notițele/.test(txt('.r20-wait')) && !/chiria/.test(txt('.r20-wait')));
  ok('the task row in the plan says "waiting"', !!q('.pl-plan .r20-wtag'));
  // junk in saved data does not break anything
  ok('junk marks read as nothing', R.wait('zzz') === null && (() => { w.__gcTest; return true; })());

  // ----- D3 low energy -----
  await tab('today');
  const dm = q('.r9-day .r9-menu [data-act=r20-low]');
  ok('"Low energy" is in the Day menu', !!dm);
  dm.click(); await wait(60);
  ok('the Low energy card opens on Today', !!q('.r20-low'));
  const low = R.low();
  ok('short tasks of a normal goal are in (≤ 25 min)', low.indexOf('c') >= 0 && low.indexOf('h') >= 0, low.join(','));
  ok('a hard goal\'s task only when tiny (8 min yes, 15 / 60 min no)', low.indexOf('e') >= 0 && low.indexOf('b') < 0, low.join(','));
  ok('waiting tasks are not offered', low.indexOf('a') < 0);
  ok('no estimate: only when marked easy', low.indexOf('d') < 0);
  await R.put('easy', 'd', 1, 'x'); await wait(60);
  ok('marked easy: offered', R.low().indexOf('d') >= 0 && G('gS').easy.d === 1);
  ok('closest deadline first (sub-goal / deadline / day)', R.low()[0] === 'c' || R.low().indexOf('c') < R.low().indexOf('h'), R.low().join(','));
  const go = q('.r20-low .r20-go');
  ok('one tap starts focus', !!go && go.dataset.act === 'track');
  go.click(); await wait(40);
  ok('...the timer starts on that task', calls.some(c => c[0] === 'track'));
  q('.r20-low [data-act=r20-low]').click(); await wait(40);
  ok('× closes it', !q('.r20-low'));

  // ----- G1 starts after -----
  await openGoal('gN');
  const sel = q('#r20-after');
  ok('Goal settings has "Starts after"', !!sel);
  sel.value = 'gS'; ev(sel, 'change'); await wait(80);
  ok('saved as goal.after', G('gN').after === 'gS');
  ok('it waits for Spaniolă B1', R.blocked('gN') === 'gS');
  ok('cycles cannot be picked (B1 cannot start after B2)', R.choices('gS').indexOf('gN') < 0 && R.choices('gN').indexOf('gS') >= 0);
  await tab('today');
  ok('its tasks stay out of Today', !todayRow('g'));
  await tab('goals');
  const cN = q('.goal-card[data-id=gN]');
  ok('its card says "Starts after Spaniolă B1"', !!cN && /Starts after Spaniolă B1/.test(txt(cN)));
  ok('its status reads Waiting, not Behind / Off course', /Waiting/.test(txt(cN.querySelector('.gc-head') || cN)) && !/Behind|Off course/.test(txt(cN.querySelector('.gc-head') || cN)), txt(cN.querySelector('.gc-head')));
  ok('the autopilot fair share leaves it out', !('gN' in A.fair()));
  // the goal before finishes 10 days late: the offer
  const gS0 = store.goal_gS, gS = JSON.parse(gS0); gS.completed = true; gS.completedOn = day(15); gS.deadline = day(5); store.goal_gS = JSON.stringify(gS);
  await R.reloadData(); await tab('goals');
  ok('no longer waiting once it is completed', R.blocked('gN') === '');
  const sh = R.shift('gN');
  ok('offer: finished 10 days late, move by 10 days', !!sh && sh.n === 10 && /finished 10 days late/.test(txt('.goal-card[data-id=gN] .r20-shift')));
  ok('the preview lists start, open sub-goals and deadline (not the done one)', sh.list.map(x => x.k).join(',') === 'start,ms,dl');
  q('.goal-card[data-id=gN] [data-act=r20-shift]').click(); await wait(40);
  ok('a preview dialog with the new dates', !!q('.modal .r20-sl') && q('.modal .r20-sl').children.length === 3);
  q('.modal [data-ok]').click(); await wait(100);
  let gN = G('gN');
  ok('dates moved by 10 days, offer done', gN.deadline === day(130) && gN.startDay === day(20) && gN.milestones.find(m => m.id === 'n1').date === day(30) && gN.milestones.find(m => m.id === 'n2').date === day(-5) && gN.afterShift === 'gS:' + day(15));
  ok('the offer is not shown again', !R.shift('gN') && !q('.goal-card[data-id=gN] .r20-shift'));
  await undo(); gN = G('gN');
  ok('Undo puts the dates back', gN.deadline === day(120) && gN.milestones.find(m => m.id === 'n1').date === day(20) && !gN.afterShift);
  q('.goal-card[data-id=gN] [data-act=r20-shift-no]').click(); await wait(100);
  ok('"No" keeps the dates and ends the offer', G('gN').deadline === day(120) && !!G('gN').afterShift && !R.shift('gN'));
  store.goal_gS = gS0; await R.reloadData(); await wait(40);

  // ----- G3 the why when behind -----
  await tab('goals');
  const cS = q('.goal-card[data-id=gS]');
  ok('a Behind / Off course goal shows its why, quoted', R.whyShow('gS') && !!cS.querySelector('.r20-why') && /“Vreau să vorbesc/.test(txt(cS.querySelector('.r20-why'))));
  ok('a goal without why shows nothing', !q('.goal-card[data-id=gJ] .r20-why'));
  await openGoal('gS');
  ok('the goal page shows it quoted too (once)', qa('.g-hero .r20-why').length === 1 && !q('.g-hero .gh-main > .why'));
  q('.g-hero [data-act=r20-why-x]').click(); await wait(80);
  ok('× hides it for this week (settings)', !q('.r20-why') && !!SET().r20WhyOff && !!SET().r20WhyOff.gS && !R.whyShow('gS'));

  // ----- G2 hours for next week -----
  await tab('planner');
  const bd = q('.r20-board');
  ok('the Planner page has the Hours for next week board', !!bd && qa('.r20-board .r20-br').length >= 3, txt(bd));
  ok('one row per active goal (not the waiting B2)', !q('.r20-board [data-r20n=gN]') && !!q('.r20-board [data-r20n=gS]'));
  // the fixture has 1 h yesterday, 2 h eight days ago and 2 h on the 10th of last month: what falls in the full week before this one depends on the day
  const lwH = (() => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7) - 7); const a = ld(x); x.setDate(x.getDate() + 6); const b = ld(x); return [[day(-1), 1], [day(-8), 2], [lastMonthDay, 2]].reduce((s, e) => s + (e[0] >= a && e[0] <= b ? e[1] : 0), 0); })();
  ok('last week\'s real hours next to each row (the full week before this one)', txt(q('[data-r20n=gS]').closest('.r20-br').querySelector('.r20-bl')) === (lwH ? lwH + 'h' : '–'), [lwH, txt(q('[data-r20n=gS]').closest('.r20-br'))]);
  ok('defaults: weekly hours target', q('[data-r20n=gS]').value === '4' && q('[data-r20n=gJ]').value === '2');
  const rng = q('[data-r20h=gJ]'); rng.value = '6'; ev(rng, 'input'); await wait(10);
  ok('the slider moves the number and the total', q('[data-r20n=gJ]').value === '6' && /of/.test(txt('.r20-btot')) && /\d+ h<\/b> of|h of/.test(q('.r20-btot').innerHTML));
  q('.r20-board [data-act=r20-bsave]').click(); await wait(80);
  const nx = SET().r20Next;
  ok('saved for next week (settings r20Next)', nx && nx.h.gJ === 6 && nx.h.gS === 4 && nx.week > T0);
  R.R20.apKind = 'week'; const sh2 = R.shares(); R.R20.apKind = '';
  ok('the autopilot fair share for next week follows it', sh2.gJ > sh2.gS && Math.abs(sh2.gJ - 6 / (6 + 4 + (nx.h.gM || 0))) < 1e-9, JSON.stringify(sh2));
  await tab('review');
  ok('Week review has "Plan next week" with the board', !!q('.r20-rvb .r20-board') && /Plan next week/.test(txt('.r20-rvb')));

  // ----- I2 compare months -----
  await tab('progress');
  q('.pg-head [data-act=r20-cmp]').click(); await wait(60);
  ok('Compare months opens with last month and this month', !!q('.r20-cmp') && q('#r20-ma').value === monKey(1) && q('#r20-mb').value === monKey(0));
  const mA = R.month(monKey(1));
  const inLast = o => Object.keys(o).filter(k => k.slice(0, 7) === monKey(1)).reduce((s, k) => s + o[k], 0);
  const expS = inLast(tasks.find(t => t.id === 'j').timeSpentOnDay) + inLast(tasks.find(t => t.id === 'k').timeSpentOnDay);
  ok('hours per goal from the shared totals', mA.gs.gS === expS && Math.round(mA.gs.gM / M) === 90 && mA.tot === expS + 90 * M, JSON.stringify(mA.gs));
  ok('tasks done and best day', mA.tasks === 1 && mA.best === lastMonthDay);
  ok('a paired bar chart and a table', qa('.r20-cmp svg rect').length >= 4 && /Total/.test(txt('.r20-cmp table')) && /Focus sessions/.test(txt('.r20-cmp table')));
  q('#r20-ma').value = monKey(2); ev(q('#r20-ma'), 'change'); await wait(60);
  ok('picking a month redraws it', q('#r20-ma').value === monKey(2));

  // ----- I3 your year -----
  await tab('goals'); q('#view [data-act=go-tab][data-t=history]').click(); await wait(60);
  q('.pg-head [data-act=r20-year]').click(); await wait(60);
  ok('History → Your year opens a calm page of the year', !!q('.r20-year') && /Your year/.test(txt('.pg-head')));
  const yr = R.year(+T0.slice(0, 4));
  ok('finished goals with their result line', yr.fin.length === (day(-2).slice(0, 4) === T0.slice(0, 4) ? 1 : 0) && (!yr.fin.length || yr.fin[0].res === 'Nota 9 la licență'));
  const yrT = R.year(+lastMonthDay.slice(0, 4)); // the year that holds last month's time of two goals (in January that is last year)
  ok('total hours, hours per goal, best month', yrT.tot > 0 && Object.keys(yrT.gs).length >= 2 && !!yrT.bestM);
  const file = R.yearFile(+T0.slice(0, 4));
  ok('Save as a file: a printable page', /^<!doctype html>/.test(file) && /@page/.test(file) && /My year in goals/.test(file));
  q('.pg-head [data-act=r20-year][data-y=""]').click(); await wait(40);
  ok('back to History', !q('.r20-year'));

  // ----- X1 export -----
  await tab('settings');
  ok('Settings has Export to a spreadsheet with four buttons', qa('.r20-csv [data-act=r20-csv]').length === 4);
  const tc = R.csv('tasks');
  ok('tasks.csv: BOM, header, diacritics, ; separator', tc.charCodeAt(0) === 0xfeff && /^﻿title;goal;sub-goal;estimate \(min\);time spent \(min\);done;due day;done day/.test(tc) && /Răspunde la email;Spaniolă B1/.test(tc));
  const tm = R.csv('time');
  ok('time.csv: date, task, goal, minutes', /^﻿date;task;goal;minutes\r\n/.test(tm) && tm.indexOf(lastMonthDay + ';Vocabular 3;Spaniolă B1;120') >= 0);
  ok('goals.csv and subgoals.csv', /^﻿goal;status/.test(R.csv('goals')) && /Spaniolă B1;Unitatea 5/.test(R.csv('subgoals')));
  let dl = null; w.URL.createObjectURL = b => { dl = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
  q('.r20-csv [data-k=goals]').click(); await wait(30);
  ok('a button downloads the file', !!dl && /Saved "goals.csv"/.test(txt('.toast')));

  // ----- C2 compact -----
  const ck = q('#r20-compact');
  ok('Settings → Goals look → Compact', !!ck && !ck.checked && !doc.body.classList.contains('r20-compact'));
  ck.checked = true; ev(ck, 'change'); await wait(20);
  ok('it tightens every page (body class) and is kept on this device', doc.body.classList.contains('r20-compact') && w.localStorage.getItem('gcCompact') === '1');
  ck.checked = false; ev(ck, 'change');

  // ----- C1 icon -----
  const hd = JSON.parse(w.localStorage.getItem('gcHostData'));
  ok('the goal icon goes to the app (progress[pid].icon)', hd.progress.gM.icon === 'calculate' && !('icon' in hd.progress.gS) && hd.progress.gM.color === '#3f51b5');
  await tab('calendar');
  ok('calendar chips use the goal colour', qa('.chip[data-task]').some(c => /--gc:#3f51b5/.test(c.getAttribute('style') || '')));

  // ----- old and junk data -----
  const gJ = JSON.parse(store.goal_gJ); gJ.waiting = 'x'; gJ.easy = [1]; gJ.after = 5; gJ.afterShift = {}; store.goal_gJ = JSON.stringify(gJ);
  const gM2 = JSON.parse(store.goal_gM); gM2.waiting = { a: 'junk', b: { who: 7 }, zz: { who: 'Nobody', asked: 'soon' } }; store.goal_gM = JSON.stringify(gM2);
  const st0 = SET(); st0.r20Next = { week: 'bad', h: 3 }; st0.r20WhyOff = 'x'; st0.waiting = []; store.settings = JSON.stringify(st0);
  await R.reloadData();
  for (const t of ['today', 'goals', 'planner', 'review', 'progress', 'settings']) await tab(t);
  ok('junk round 20 fields load and every page draws', !q('.gc-crash') && R.blocked('gJ') === '' && R.wait('a') === null, [!!q('.gc-crash'), R.blocked('gJ'), JSON.stringify(R.wait('a'))].join());
  await tab('today'); ok('...a junk mark does not hide a task', !!todayRow('a'));
  await tab('goals'); q('[data-act=open-goal][data-id=gJ]').click(); await wait(80);
  ok('...the goal page too', !q('.gc-crash') && !!q('#r20-after'));
  ok('no errors', !errs.length && !w.__gcTest.safe.errLog().some(x => /r20/.test(x.where)), errs.join(' | ') + JSON.stringify(w.__gcTest.safe.errLog().slice(-3)));
  console.log(fail ? fail + ' failed' : 'all passed'); process.exit(fail ? 1 : 0);
})();
