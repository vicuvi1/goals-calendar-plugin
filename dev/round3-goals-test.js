// Checks round 3 on the goal side: page blocks and their order (v6, x4), own templates (x1), "does not fit" (o1),
// try another deadline (o2), results (o3), diary (o4), look back (o5), ongoing goals (o6), print (o8).
// usage: node round3-goals-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const longDays = {}; for (let i = 1; i <= 20; i++) longDays[day(-i)] = (i === 1 ? 1 : 0.1) * H;
const tasks = [
  T('a', 'Unit 1', { dueDay: day(0), timeSpentOnDay: longDays, timeSpent: Object.values(longDays).reduce((a, b) => a + b, 0) }),
  T('b', 'Old unit', { isDone: true, doneOn: Date.now() - 86400000 }),
  T('c', 'Read chapter 1', { projectId: 'p2', created: 2 }),
  T('d', 'Solve test A', { projectId: 'p2', timeEstimate: 30 * 60000, created: 3 }),
  T('e', 'Buy the book', { projectId: 'p2', isDone: true, doneOn: Date.now() - 2 * 86400000, created: 1 }),
  T('f', 'Run', { projectId: 'p3', timeSpentOnDay: { [day(0)]: 2 * H }, timeSpent: 2 * H }),
  T('g', 'Lesson 1', { projectId: 'p5', isDone: true, doneOn: Date.now() - 86400000, timeSpentOnDay: { [day(-1)]: 1.5 * H }, timeSpent: 1.5 * H }),
  T('g2', 'Lesson 2', { projectId: 'p5', timeEstimate: 30 * 60000 }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Pass the exam', theme: {} }, { id: 'p3', title: 'Stay fit', theme: {} }, { id: 'p5', title: 'Short course', theme: {} }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 60, weekendLimitMin: 60, weekStart: 1, cards: { size: 'detailed' } /* round 9 G2: full card */ }),
  // old data: none of the new fields
  goal_p1: JSON.stringify({ deadline: day(14), startDay: day(-20), milestones: [], measure: { type: 'hours', total: 100, weekly: 6 }, priority: 2 }),
  goal_p2: JSON.stringify({ deadline: day(30), startDay: day(-10), notes: 'Room 12, bring the ID card', category: 'Study', priority: 1,
    milestones: [{ id: 'm1', title: 'Mock exam', date: day(10), note: 'at school' }, { id: 'm2', title: 'Final', date: day(20) }], taskMs: { c: 'm1' },
    measure: { type: 'tasks', total: 0, weekly: 0 }, details: [{ id: 'd1', label: 'Teacher', type: 'text', value: 'Ms Pop' }],
    comments: [{ id: 'k1', at: Date.now() - 2 * 86400000, text: 'Seminar 3 was hard' }] }),
  goal_p3: JSON.stringify({ ongoing: true, startDay: day(-20), milestones: [], measure: { type: 'hours', total: 0, weekly: 5 }, priority: 2 }),
  goal_p5: JSON.stringify({ deadline: day(5), startDay: day(-5), milestones: [], measure: { type: 'hours', total: 6, weekly: 0 }, priority: 3 }),
};
store['focusLog_' + day(-1).slice(0, 7)] = JSON.stringify([{ id: 'mr1', start: new Date(day(-1) + 'T12:00:00').getTime(), end: 0, durationMs: 30 * 60000, taskId: 'a', projectId: 'p1', mode: 'manual', completed: true, note: 'on the bus' }]);
let seq = 0, pseq = 0;
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); },
  addTask: async o => { const id = 'n' + (++seq); tasks.push(T(id, o.title, { projectId: o.projectId, timeEstimate: o.timeEstimate || 0, dueDay: o.dueDay || undefined, parentId: o.parentId || undefined, created: 100 + seq })); if (o.parentId) tasks.find(t => t.id === o.parentId).subTaskIds.push(id); return id; },
  addProject: async o => { const id = 'np' + (++pseq); projects.push({ id, title: o.title, theme: {} }); return id; },
  updateProject: async (id, u) => { Object.assign(projects.find(p => p.id === id), u); },
  notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.print = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  const G = pid => JSON.parse(store['goal_' + pid]), SET = () => JSON.parse(store.settings), TPL = () => JSON.parse(store.templates || '[]');
  const toastTxt = () => qa('.toast').map(x => x.textContent).join(' | ');
  const txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
  const card = pid => q('.goal-card[data-id=' + pid + ']');
  const goList = async () => { q('.tab[data-tab=goals]').click(); await wait(40); const b = q('[data-act=back]'); if (b) { b.click(); await wait(40); } };
  const openGoal = async pid => { await goList(); card(pid).click(); await wait(60); };
  const t = w.__gcTest;
  await wait(300);
  await goList();

  // ---------- o1: does not fit ----------
  const c1 = card('p1');
  ok('o1 card says plainly that the goal does not fit', /This does not fit in your week: needs [\d.]+ h, you have 7 h\./.test(txt(c1.querySelector('.gc-fit'))), txt(c1).slice(0, 400));
  ok('o1 the numbers are right (need = hours left / weeks left; have = 7 daily limits)', (() => { const n = t.needAt('p1'), f = t.fitInfo('p1'); return t.weekRoomMin() === 420 && Math.abs(n.per - n.left / (15 / 7)) < 1e-9 && f.have === 7 && f.need === Math.round(n.per * 10) / 10; })());
  ok('o1 two buttons: Move the deadline, Lower the target', !!c1.querySelector('[data-act=fit-dl]') && !!c1.querySelector('[data-act=fit-target]') && /Move the deadline/.test(txt(c1)) && /Lower the target/.test(txt(c1)));
  ok('o1 a goal that fits has no such line', !card('p2').querySelector('.gc-fit') && !card('p5').querySelector('.gc-fit') && t.fitInfo('p2') === null);
  ok('o1 one clear line: never "Aim for" and "Add … this week" together', qa('.goal-card').every(c => c.querySelectorAll('.gc-aim, .gc-slip, .gc-fit').length <= 1), qa('.goal-card').map(c => c.querySelectorAll('.gc-aim, .gc-slip, .gc-fit').length).join(','));
  ok('o1 the early warning alone is kept where it applies', !!card('p5').querySelector('.gc-slip') && !card('p5').querySelector('.gc-aim') && /this week to stay on course/.test(txt(card('p5'))), txt(card('p5')).slice(0, 300));
  c1.querySelector('[data-act=fit-target]').click(); await wait(50);
  ok('o1 "Lower the target" opens with a target that fits', !!q('#lt-v') && +q('#lt-v').value < 100 && /Fits in your week/.test(txt(q('#lt-out'))), q('#lt-v') && q('#lt-v').value + ' ' + txt(q('#lt-out')));
  q('#lt-v').value = '90'; ev(q('#lt-v'), 'input');
  ok('o1 the dialog recalculates while typing', /Does not fit in your week/.test(txt(q('#lt-out'))), txt(q('#lt-out')));
  q('#lt-v').value = '12'; ev(q('#lt-form'), 'submit'); await wait(80);
  ok('o1 the lower target is saved, with undo', G('p1').measure.total === 12 && /Undo/.test(toastTxt()), store.goal_p1);
  q('.toast button').click(); await wait(80);
  ok('o1 undo brings the target back', G('p1').measure.total === 100);

  // ---------- o2: try another deadline ----------
  card('p1').querySelector('[data-act=fit-dl]').click(); await wait(50);
  ok('o2 "Move the deadline" opens the slider on the first date that fits', !!q('#wi-r') && q('#wi-r').type === 'range' && /Fits in your week/.test(txt(q('#wi-out'))) && q('#wi-d').value === t.fitDay('p1'), txt(q('#wi-out')));
  const need1 = () => +(/Needs ([\d.]+) h per week/.exec(txt(q('#wi-out'))) || [])[1];
  q('#wi-r').value = '20'; ev(q('#wi-r'), 'input');
  const nA = need1();
  ok('o2 live text "needs N h per week" follows the slider', Math.abs(nA - Math.round(t.needAt('p1', day(20)).per * 10) / 10) < 0.01 && q('#wi-d').value === day(20) && /Does not fit/.test(txt(q('#wi-out'))), txt(q('#wi-out')));
  q('#wi-r').value = '200'; ev(q('#wi-r'), 'input');
  ok('o2 a later date needs less', need1() < nA && /later than now/.test(txt(q('#wi-n'))), txt(q('#wi-out')) + txt(q('#wi-n')));
  q('.modal [data-x]').click(); await wait(40);
  ok('o2 Cancel changes nothing', G('p1').deadline === day(14) && !q('.modal'));
  card('p1').querySelector('[data-act=card-dl]').click(); await wait(40);
  ok('o2 the deadline popover offers it too', !!q('.pop [data-wi]'));
  q('.pop [data-wi]').click(); await wait(50);
  q('#wi-d').value = day(300); ev(q('#wi-d'), 'change');
  ok('o2 a typed date moves the slider', q('#wi-r').value === '300');
  q('.modal [data-s]').click(); await wait(80);
  ok('o2 Apply saves the new deadline, with undo', G('p1').deadline === day(300) && /Deadline:/.test(toastTxt()) && /Undo/.test(toastTxt()), store.goal_p1 + toastTxt());
  q('.toast button').click(); await wait(80);
  ok('o2 undo restores the deadline', G('p1').deadline === day(14));

  // ---------- o6: ongoing goals ----------
  const c3 = card('p3');
  ok('o6 ongoing card: this week against the weekly target, no deadline talk', /2 \/ 5 h/.test(txt(c3)) && /this week/.test(txt(c3)) && /Ongoing/.test(txt(c3)) && !/No deadline yet|overdue|Forecast/i.test(txt(c3)) /* r11 G4: On track / Behind now follow the weekly target (it depends on the weekday), see r11g-test */ && !c3.querySelector('.fc, .reasons, .gc-fit, .gc-aim'), txt(c3));
  ok('o6 status is never behind and has no forecast', (() => { const s = t.status('p3'); return s.state === 'ok' && s.fc === null && s.pct === 40; })(), JSON.stringify(t.status('p3')));
  q('#goal-sort').value = 'deadline'; ev(q('#goal-sort'), 'change'); await wait(60);
  ok('o6 sorting by deadline puts it last', qa('.goal-card').map(c => c.dataset.id).pop() === 'p3', qa('.goal-card').map(c => c.dataset.id).join(','));
  q('.tab[data-tab=year]').click(); await wait(60);
  ok('o6 the Year page does not complain that it has no deadline', !/Not on the roadmap because they have no deadline[^.]*Stay fit/.test(txt(q('#view'))) && !errs.length, errs.join('|'));
  q('.tab[data-tab=today]').click(); await wait(60);
  ok('o6 Today still renders with an ongoing goal', !errs.length && txt(q('#view')).length > 50, errs.join('|'));
  await openGoal('p3');
  ok('o6 goal page: ongoing box ticked, no forecast box, no "days left"', q('#g-ongoing') && q('#g-ongoing').checked && !q('.fc') && !q('.gh-days') && /→ ongoing/.test(txt(q('.gq-dt'))) /* r7: the days box is gone; the dates text says ongoing */ && /no forecast/.test(txt(q('#g-summary2'))), txt(q('#g-summary2')));
  await openGoal('p5');
  q('#g-ongoing').checked = true; ev(q('#g-ongoing'), 'change'); await wait(100);
  ok('o6 ticking "Ongoing" removes the deadline and saves', G('p5').ongoing === true && G('p5').deadline === '' && q('#g-ongoing').checked, store.goal_p5);
  q('.toast button').click(); await wait(100);
  ok('o6 undo brings the deadline back', G('p5').ongoing === false && G('p5').deadline === day(5), store.goal_p5);
  await goList();
  card('p3').querySelector('[data-act=card-dl]').click(); await wait(40);
  q('.pop [data-dl]').value = day(50); ev(q('.pop form'), 'submit'); await wait(100);
  ok('o6 setting a deadline ends "ongoing"', G('p3').deadline === day(50) && G('p3').ongoing === false, store.goal_p3);
  q('.toast button').click(); await wait(100);
  ok('o6 and undo makes it ongoing again', G('p3').ongoing === true && G('p3').deadline === '', store.goal_p3);
  q('[data-act=new-goal]').click(); await wait(50);
  ok('o6 the new-goal dialog offers "Ongoing"', !!q('#ng-ongoing') && !!q('.modal [data-mytpl]'));
  q('#ng-deadline').value = day(9); q('#ng-ongoing').checked = true; ev(q('#ng-ongoing'), 'change');
  ok('o6 ticking it clears and locks the deadline field', q('#ng-deadline').value === '' && q('#ng-deadline').disabled);
  q('.modal [data-x]').click(); await wait(30);

  // ---------- v6 + x4: blocks of the goal page ----------
  await openGoal('p2');
  const keys = () => qa('.detail .gp-b').map(b => b.dataset.gp);
  ok('x4 the page is built from 12 blocks', keys().length === 12 && ['sg', 'add', 'plan', 'progress', 'results', 'details', 'manual', 'comments', 'diary', 'notes', 'days', 'settings'].every(k => keys().indexOf(k) >= 0), keys().join(','));
  ok('v6 two columns plus a place under the plan for cards that would leave a gap', !!q('.detail > .d-main > .d-more') && !!q('.detail > .d-side') && q('.d-main .gp-plan') && q('.d-side .gp-progress') && /\.d-more\s*\{[^}]*grid/.test(html));
  ok('x4 one "Arrange this page" button', qa('[data-act=gp-arrange]').length === 1);
  q('[data-act=gp-arrange]').click(); await wait(50);
  ok('x4 dialog: a tick box and up/down buttons for every block, plus Reset', qa('#gp-list input[type=checkbox]').length === 12 && qa('#gp-list [data-mv="-1"]').length === 12 && qa('#gp-list [data-mv="1"]').length === 12 && !!q('.modal [data-r]'));
  const cb = q('#gp-list input[data-k=days]'); cb.checked = false; ev(cb, 'change');
  q('#gp-list [data-k=diary][data-mv="-1"]').click(); q('#gp-list [data-k=diary][data-mv="-1"]').click();
  ok('x4 up moves the row in the dialog', qa('#gp-list .gp-row').map(r => r.dataset.k).indexOf('diary') === 6 && !q('#gp-list input[data-k=days]').checked, qa('#gp-list .gp-row').map(r => r.dataset.k).join(','));
  q('.modal [data-s]').click(); await wait(80);
  ok('x4 saved once in the settings (goalPage.hide / order)', SET().goalPage && SET().goalPage.hide.days === true && SET().goalPage.order.indexOf('diary') === 6 && SET().goalPage.order.indexOf('manual') === 7, store.settings);
  ok('x4 the hidden block is gone and the order changed', !q('.gp-days') && keys().length === 11 && +q('.gp-diary').dataset.o < +q('.gp-manual').dataset.o, keys().join(','));
  ok('x4 other settings are untouched', SET().dailyLimitMin === 60 && SET().weekStart === 1);
  await openGoal('p1');
  ok('x4 the same layout is used for every goal', !q('.gp-days') && +q('.gp-diary').dataset.o < +q('.gp-manual').dataset.o);
  q('[data-act=gp-arrange]').click(); await wait(50);
  ['add', 'plan'].forEach(k => { const c = q('#gp-list input[data-k=' + k + ']'); c.checked = false; ev(c, 'change'); });
  q('.modal [data-s]').click(); await wait(80);
  ok('v6 with the plan hidden the other cards use the full width', q('.detail').classList.contains('no-main') && !q('.gp-plan') && !q('#qa'));
  q('[data-act=gp-arrange]').click(); await wait(50);
  q('.modal [data-r]').click(); await wait(80);
  ok('x4 Reset brings the standard page back', Object.keys(SET().goalPage.hide).length === 0 && SET().goalPage.order.length === 0 && !!q('.gp-days') && !!q('.gp-plan') && keys().length === 12, store.settings);

  // ---------- o4: diary ----------
  const dd = t.diaryDays('p1');
  ok('o4 diary merges time worked and time added by hand, newest first', dd[0].day === day(-1) && dd[0].ms === H && dd[0].manual.length === 1 && dd[0].done.indexOf('Old unit') >= 0 && dd.every((x, i) => !i || x.day < dd[i - 1].day), JSON.stringify(dd[0]));
  ok('o4 card shows the latest 14 days and "Show more"', qa('.dy-card .dy-day').length === 14 && dd.length === 20 && /Show more \(6 older days\)/.test(txt(q('[data-act=dy-more]'))), qa('.dy-card .dy-day').length + ' ' + dd.length);
  ok('o4 a day reads: worked, by hand with its note, finished task', /Worked 1h/.test(txt(q('.dy-day'))) && /30m added by hand: on the bus/.test(txt(q('.dy-day'))) && /Finished: Old unit/.test(txt(q('.dy-day'))), txt(q('.dy-day')));
  q('[data-act=dy-more]').click(); await wait(50);
  ok('o4 "Show more" shows the older days', qa('.dy-card .dy-day').length === 20 && !q('[data-act=dy-more]'));
  ok('o4 the diary is read-only', !q('.dy-card input, .dy-card textarea, .dy-card [data-act]:not([data-act=dy-more]):not([data-act=r11a-rec])')); // round 11 A4: "Time records" opens a dialog, the diary itself stays read-only

  // ---------- o3: results ----------
  await openGoal('p2');
  ok('o3 Results card, empty at first, no chart', !!q('.rs-card') && !q('.rs-chart') && !q('.rs-card .mt-row') && G('p2').results === undefined);
  const addRes = async (v, m, l, dy) => { q('.rs-card [data-act=rs-edit][data-id=""]').click(); await wait(40); q('#rs-v').value = v; q('#rs-m').value = m; q('#rs-l').value = l; if (dy) q('#rs-d').value = dy; ev(q('#rs-form'), 'submit'); await wait(80); };
  await addRes('abc', '', 'x');
  ok('o3 a result must be a number', !!q('#rs-form') && !(G('p2').results || []).length && /number/.test(toastTxt()), toastTxt());
  q('.modal [data-x]').click(); await wait(30);
  await addRes('7,5', '10', 'Mock exam', day(-3));
  let rs = G('p2').results;
  ok('o3 entry saved in the goal: date, value, max, label', rs.length === 1 && rs[0].value === 7.5 && rs[0].max === 10 && rs[0].label === 'Mock exam' && rs[0].date === day(-3), store.goal_p2);
  ok('o3 one value: listed, still no chart', /7\.5 \/ 10/.test(txt(q('.rs-card .mt-row'))) && /Mock exam/.test(txt(q('.rs-card'))) && !q('.rs-chart'));
  await addRes('9', '10', 'Second mock');
  ok('o3 two values: a small line chart appears', !!q('.rs-card svg polyline.rs-line') && qa('.rs-chart svg circle').length === 2 && q('.rs-chart svg').getAttribute('role') === 'img');
  ok('o3 newest first', /9 \/ 10/.test(txt(qa('.rs-card .mt-row')[0])) && /7\.5 \/ 10/.test(txt(qa('.rs-card .mt-row')[1])));
  await addRes('64', '', '<b>weight</b>', day(-1));
  ok('o3 max is optional, text is escaped', G('p2').results[2].max === undefined && !q('.rs-card b b') && /<b>weight<\/b>/.test(txt(q('.rs-card'))));
  qa('.rs-card .mt-row')[1].querySelector('[data-act=rs-edit]').click(); await wait(40);
  ok('o3 edit opens with the saved values', q('#rs-v').value === '64' && q('#rs-l').value === '<b>weight</b>');
  q('#rs-v').value = '8'; q('#rs-m').value = '10'; q('#rs-l').value = 'Quiz'; ev(q('#rs-form'), 'submit'); await wait(80);
  ok('o3 edit is saved', G('p2').results.length === 3 && G('p2').results.some(x => x.value === 8 && x.max === 10 && x.label === 'Quiz' && x.date === day(-1)), store.goal_p2);
  qa('.rs-card .mt-row')[1].querySelector('[data-act=rs-del]').click(); await wait(80);
  ok('o3 delete removes it, with undo', G('p2').results.length === 2 && /Undo/.test(toastTxt()));
  q('.toast button').click(); await wait(80);
  ok('o3 undo brings it back', G('p2').results.length === 3);
  ok('o4 diary shows results, comments and finished tasks by day', (() => { const days = qa('.dy-card .dy-day'), by = dy => txt(days.find(x => x.dataset.day === dy));
    return /Result: 9 \/ 10 · Second mock/.test(by(day(0))) && /Result: 7\.5 \/ 10 · Mock exam/.test(by(day(-3))) && /Seminar 3 was hard/.test(by(day(-2))) && /Finished: Buy the book/.test(by(day(-2))) && days[0].dataset.day === day(0); })(), txt(q('.dy-card')));

  // ---------- x1: own templates ----------
  ok('x1 "Save as template" is on the goal page and in the goal menu', !!q('[data-act=tpl-save]'));
  q('[data-act=tpl-save]').click(); await wait(50);
  q('#tp-name').value = 'Exam plan'; ev(q('#tp-form'), 'submit'); await wait(100);
  const tp = TPL()[0];
  ok('x1 template stored in synced data key "templates"', TPL().length === 1 && tp.name === 'Exam plan' && /saved/.test(toastTxt()), store.templates);
  ok('x1 sub-goals kept as days after the start, no dates anywhere', tp.milestones.length === 2 && tp.milestones[0].title === 'Mock exam' && tp.milestones[0].off === 20 && tp.milestones[1].off === 30 && tp.days === 40 && !/\d{4}-\d{2}-\d{2}/.test(store.templates), store.templates);
  ok('x1 open tasks with estimate and sub-goal link (done ones left out)', tp.tasks.length === 2 && tp.tasks[0].title === 'Read chapter 1' && tp.tasks[0].min === 60 && tp.tasks[0].ms === 0 && tp.tasks[1].min === 30 && tp.tasks[1].ms === -1, JSON.stringify(tp.tasks));
  ok('x1 measure, category, priority, detail names but not their values', tp.measure.type === 'tasks' && tp.category === 'Study' && tp.priority === 1 && tp.details.length === 1 && tp.details[0].label === 'Teacher' && !/Ms Pop|Seminar|Room 12|Mock exam.*7\.5/.test(store.templates), store.templates);
  await goList();
  q('[data-act=new-goal]').click(); await wait(50);
  q('.modal [data-mytpl]').click(); await wait(80);
  ok('x1 new goal: "Start from my template" lists it', qa('.tp-row').length === 1 && /Exam plan/.test(txt(q('.tp-row'))) && /2 sub-goals · 2 tasks/.test(txt(q('.tp-row'))), txt(q('.modal')));
  q('.tp-row [data-rn]').click(); await wait(50);
  q('#tp-rn').value = 'Exam plan 2'; ev(q('.modal form'), 'submit'); await wait(100);
  ok('x1 rename in the same picker', TPL()[0].name === 'Exam plan 2' && /Exam plan 2/.test(txt(q('.tp-row'))), store.templates);
  q('.tp-row [data-use]').click(); await wait(50);
  ok('x1 "Use" asks for a name and a start day and proposes the deadline', q('#tu-title').value === 'Exam plan 2' && q('#tu-start').value === day(0) && q('#tu-dl').value === day(40));
  q('#tu-title').value = 'Exam in June'; q('#tu-start').value = day(2); ev(q('#tu-start'), 'change');
  ok('x1 the deadline follows the start day', q('#tu-dl').value === day(42));
  ev(q('#tu-form'), 'submit'); await wait(400);
  const np = projects.find(p => p.title === 'Exam in June'), ng = np ? G(np.id) : null;
  ok('x1 goal created from the template', !!np && !!ng && ng.startDay === day(2) && ng.deadline === day(42) && ng.category === 'Study' && ng.priority === 1 && ng.measure.type === 'tasks', np && store['goal_' + np.id]);
  ok('x1 its sub-goals are built with shifted dates', !!ng && ng.milestones.length === 2 && ng.milestones[0].title === 'Mock exam' && ng.milestones[0].date === day(22) && ng.milestones[0].note === 'at school' && ng.milestones[1].date === day(32));
  const nts = np ? tasks.filter(x => x.projectId === np.id) : [];
  ok('x1 its tasks are built with estimates and the sub-goal link', nts.length === 2 && nts[0].title === 'Read chapter 1' && nts[0].timeEstimate === H && nts[1].timeEstimate === H / 2 && !nts[0].dueDay && ng.taskMs[nts[0].id] === ng.milestones[0].id && !ng.taskMs[nts[1].id], JSON.stringify(nts) + JSON.stringify(ng && ng.taskMs));
  ok('x1 details come with their names and empty values; nothing personal is copied', !!ng && ng.details.length === 1 && ng.details[0].label === 'Teacher' && ng.details[0].value === '' && !ng.notes && !ng.comments.length && !(ng.results || []).length);
  ok('x1 the new goal opens', /Exam in June/.test(txt(q('#g-summary'))) && /created from/.test(toastTxt()), toastTxt());
  await goList();
  q('[data-act=new-goal]').click(); await wait(50); q('.modal [data-mytpl]').click(); await wait(80);
  q('.tp-row [data-del]').click(); await wait(120);
  ok('x1 delete in the picker, with undo', TPL().length === 0 && !q('.tp-row') && /Undo/.test(toastTxt()), store.templates + toastTxt());
  q('.toast button').click(); await wait(120);
  ok('x1 undo brings the template back', TPL().length === 1 && TPL()[0].name === 'Exam plan 2');
  if (q('.modal [data-x]')) q('.modal [data-x]').click(); await wait(30);
  store.templates = '{broken';
  await openGoal('p1'); q('[data-act=tpl-save]').click(); await wait(50); ev(q('#tp-form'), 'submit'); await wait(100);
  ok('x1 a broken template list is never overwritten', store.templates === '{broken' && /nothing was saved/.test(toastTxt()), toastTxt());
  store.templates = '[]';

  // ---------- o8: print ----------
  await openGoal('p2');
  let printed = 0; w.print = () => { printed++; };
  q('[data-act=goal-print]').click(); await wait(50);
  const pr = txt(q('#print-root'));
  ok('o8 Print calls the print window with a tidy summary', printed === 1 && /Pass the exam/.test(pr) && /Deadline/.test(pr) && /Progress/.test(pr), pr.slice(0, 300));
  ok('o8 summary has sub-goals with status, open tasks, results, notes', /Sub-goals \(0 of 2 done\)/.test(pr) && /Mock exam/.test(pr) && /Next/.test(pr) && /Open tasks \(2\)/.test(pr) && /Read chapter 1/.test(pr) && /Results/.test(pr) && /9 \/ 10/.test(pr) && /Room 12, bring the ID card/.test(pr), pr);
  ok('o8 print stylesheet hides everything but the summary', /@media print\s*\{[^@]*body > \*:not\(#print-root\)\s*\{\s*display:\s*none/.test(html) && /#print-root\s*\{\s*display:\s*none/.test(html));
  ok('o8 the summary leaves out buttons and fields', !q('#print-root button, #print-root input, #print-root textarea'));
  let opened = '', blob = null; w.URL.createObjectURL = b => { blob = b; return 'blob:test'; }; w.URL.revokeObjectURL = () => {};
  w.print = () => { throw new Error('blocked'); }; w.open = u => { opened = u; return {}; };
  q('[data-act=goal-print]').click(); await wait(50);
  ok('o8 print blocked: the same page opens in a new window, with a note', opened === 'blob:test' && !!blob && /new window/.test(toastTxt()), opened + toastTxt());
  w.open = () => null;
  q('[data-act=goal-print]').click(); await wait(50);
  ok('o8 both blocked: a toast says so, no error', /Could not open the print page/.test(toastTxt()) && !errs.length, toastTxt() + errs.join('|'));
  w.print = () => { printed++; };
  await goList(); card('p2').querySelector('[data-act=goal-menu]').click(); await wait(50);
  ok('o8/x1/o2 the goal menu has Print, Save as template, Try another deadline', !!q('.modal [data-k=print]') && !!q('.modal [data-k=tpl]') && !!q('.modal [data-k=whatif]'));
  q('.modal [data-k=whatif]').click(); await wait(50);
  ok('o2 a tasks goal shows tasks per week', /Needs [\d.]+ tasks per week|Needs 1 task every \d+ weeks/.test(txt(q('#wi-out'))) && /h per week/.test(txt(q('#wi-out'))), txt(q('#wi-out')));
  q('.modal [data-x]').click(); await wait(30);

  // ---------- o5: look back ----------
  await openGoal('p2');
  q('#g-summary [data-act=goal-done]').click(); await wait(100);
  ok('o5 completing asks two optional questions', G('p2').completed === true && !!q('#lb-form') && /What worked\?/.test(txt(q('.modal'))) && /What would you change\?/.test(txt(q('.modal'))) && !q('#lb-w').required && !q('#lb-c').required);
  ok('o5 the final numbers are already saved', (() => { const lb = G('p2').lookBack; return lb && lb.finishedOn === day(0) && lb.tasksDone === 1 && lb.days === 11 && lb.hours === 0 && lb.worked === ''; })(), store.goal_p2);
  q('#lb-w').value = 'Studying every morning'; q('#lb-c').value = 'Start the <mock> exams earlier'; ev(q('#lb-form'), 'submit'); await wait(100);
  ok('o5 answers saved with the goal', G('p2').lookBack.worked === 'Studying every morning' && G('p2').lookBack.change === 'Start the <mock> exams earlier' && G('p2').lookBack.tasksDone === 1, store.goal_p2);
  ok('o5 shown on the completed goal page', !!q('.lb-card') && /Studying every morning/.test(txt(q('.lb-card'))) && /Start the <mock> exams earlier/.test(txt(q('.lb-card'))) && /1\s*task done/.test(txt(q('.lb-card'))) && /11\s*days/.test(txt(q('.lb-card'))), txt(q('.lb-card')));
  q('.lb-card [data-act=lb-edit]').click(); await wait(50);
  ok('o5 it can be edited later', q('#lb-w').value === 'Studying every morning');
  q('.modal [data-x]').click(); await wait(30);
  await goList();
  ok('o5 shown on the completed goal in the list', /What worked: Studying every morning/.test(txt(card('p2').querySelector('.gc-lb'))) && /finished/.test(txt(card('p2').querySelector('.gc-lb'))), txt(card('p2')));
  await openGoal('p5');
  q('#g-summary [data-act=goal-done]').click(); await wait(100);
  q('.modal [data-x]').click(); await wait(60);
  ok('o5 Skip keeps the goal completed with its numbers and no answers', G('p5').completed === true && G('p5').lookBack.hours === 1.5 && G('p5').lookBack.worked === '' && /Not answered/.test(txt(q('.lb-card'))), store.goal_p5);
  q('#g-summary [data-act=archive-goal]').click(); await wait(80);
  ok('o5 shown in the list of archived completed goals', /Short course/.test(txt(q('.arch'))) && /finished .* 1\.5 h · 1 task done/.test(txt(q('.arch'))), txt(q('.arch')));
  await openGoal('p1');
  ok('old goal data without the new fields still opens', !!q('.rs-card') && !!q('.dy-card') && !q('.lb-card') && !q('#g-ongoing').checked);

  console.log('ERRORS', JSON.stringify(errs));
  console.log(fail || errs.length ? 'FAILED (' + fail + ')' : 'ALL PASS');
  process.exit(fail || errs.length ? 1 : 0);
})();
