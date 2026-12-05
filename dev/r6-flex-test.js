// Checks round 6 "flex": own categories (F1), week start + review day (F2), higher limit for exam weeks (F3),
// pause until a date (F5), periods (F6), the "Behind" gap (F7), the "too many goals" number (F8), repeating sub-goals (F9),
// own words in the add box (F10), areas (F11), kind of work (F12), day templates (F14) and the Settings sections.
// usage: node r6-flex-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
let tasks, store, added, tags;
const reset = () => {
  added = []; tags = [{ id: 'tg1', title: 'Exam' }];
  tasks = [
    T('a', 'Grammar', { dueDay: day(0), timeEstimate: H, timeSpentOnDay: { [day(0)]: 2 * H, [day(-1)]: H }, timeSpent: 3 * H }),
    T('b', 'Essay', { dueDay: day(1), timeEstimate: H, timeSpentOnDay: { [day(-1)]: H }, timeSpent: H }),
    T('c', 'Read chapter', { projectId: 'p2', timeEstimate: H }),
    T('e', 'Run', { projectId: 'p3', timeEstimate: H }),
  ];
  store = {
    settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 120, weekStart: 1, futureKey: { keep: 1 }, cards: { size: 'detailed' } /* round 9 G2: the full card has the category pill */ }),
    goal_p1: JSON.stringify({ deadline: day(30), startDay: day(-30), milestones: [{ id: 'm1', title: 'Monthly mock test', date: day(-3), repeat: { unit: 'm', n: 1 } }, { id: 'm2', title: 'Weekly quiz', date: day(4), repeat: { unit: 'w', n: 1 } }], measure: { type: 'hours', total: 40, weekly: 6 }, priority: 1, category: 'Study' }),
    goal_p2: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2, category: 'Study' }),
    goal_p3: JSON.stringify({ deadline: day(90), startDay: day(-5), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 3, paused: true, pausedUntil: day(0) }),
  };
};
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Analiza matematica', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Spanish B1', theme: { primary: '#2196f3' } }, { id: 'p3', title: 'Stay fit', theme: { primary: '#4caf50' } }];
const mkApi = () => ({
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  addTask: async o => { const id = 'n' + (added.length + 1); added.push(Object.assign({ id }, o)); tasks.push(T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay, timeEstimate: o.timeEstimate })); return id; },
  deleteTask: async id => { tasks = tasks.filter(t => t.id !== id); },
  getAllTags: async () => tags.slice(), addTag: async o => { const id = 'tg' + (tags.length + 1); tags.push({ id, title: o.title }); return id; },
});
const boot = async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = mkApi(); w.scrollTo = () => {}; w.print = () => {}; } });
  await new Promise(r => setTimeout(r, 400)); return dom;
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  reset();
  let dom = await boot(), w = dom.window, doc = w.document; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
  const SET = () => JSON.parse(store.settings), G = pid => JSON.parse(store['goal_' + pid]);
  let t = w.__gcTest, fx = t.fx;
  const tab = async n => { q('.tab[data-tab=' + n + ']').click(); await wait(50); };
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const setVal = async (el, v, type) => { el.value = v; ev(el, type || 'change'); await wait(80); };

  // ---------- old data and defaults ----------
  ok('old settings load: unknown keys kept, defaults for the new ones', SET().futureKey && SET().futureKey.keep === 1 && fx.behindPct() === 10 && fx.set().maxGoals === undefined);

  // ---------- F5: paused until today comes back by itself (sweep on load) ----------
  ok('F5 a goal paused until today is back after loading', G('p3').paused === false && G('p3').pausedUntil === undefined, store.goal_p3);

  // ---------- F9: repeating sub-goal whose date passed: the next one appears ----------
  const g1 = G('p1'), mock = g1.milestones.filter(m => m.title === 'Monthly mock test');
  ok('F9 a passed monthly sub-goal adds the next one, a month later', mock.length === 2 && mock.some(m => m.date === fx.addMonths(day(-3), 1) && m.repeat && m.repeat.unit === 'm') && !mock.find(m => m.id === 'm1').repeat, JSON.stringify(mock));
  ok('F9 both share one series', mock[0].series && mock[0].series === mock[1].series);
  ok('F9 month maths: Jan 31 + 1 month = Feb 28', fx.addMonths('2027-01-31', 1) === '2027-02-28');
  await tab('goals'); q('.goal-card[data-id=p1]').click(); await wait(80);
  ok('F9 the sub-goal card shows the series', /every month · 2 of 2/.test(txt(q('#view'))) || /every month · 1 of 2/.test(txt(q('#view'))), txt(q('.sg-sec')).slice(0, 300));
  // mark the weekly quiz done: the next one is a week later
  const quizCard = qa('[data-sg]').find(x => /Weekly quiz/.test(x.textContent));
  quizCard.querySelector('[data-act=ms-done]').click(); await wait(150);
  const quiz = G('p1').milestones.filter(m => m.title === 'Weekly quiz');
  ok('F9 marking a repeating sub-goal done adds the next one', quiz.length === 2 && quiz.some(m => m.date === day(11) && m.repeat) && quiz.some(m => m.done && !m.repeat), JSON.stringify(quiz));
  // repeat button on a plain sub-goal
  ok('F9 the repeat button is on the sub-goal cards', qa('[data-act=fx-sg-rep]').length >= 1);

  // ---------- F11: area under the title, totals on the Goals page ----------
  await setVal(q('#g-area'), 'University');
  ok('F11 area saved on the goal', G('p1').area === 'University');
  await tab('goals');
  ok('F11 Goals page shows area totals with "Other"', qa('.fx-area').length === 2 && /University/.test(txt(q('.fx-areas'))) && /Other/.test(txt(q('.fx-areas'))) && /this week/.test(txt(q('.fx-area'))));
  const wkH = new Date(day(0) + 'T00:00:00').getDay() === 1 ? 2 : 4;
  ok('F11 University: hours this week', new RegExp(wkH + 'h this week').test(txt(qa('.fx-area').find(x => /University/.test(x.textContent)))), txt(q('.fx-areas')));
  qa('.fx-area').find(x => /University/.test(x.textContent)).click(); await wait(50);
  ok('F11 clicking an area shows only its goals', qa('.goal-card').length === 1 && !!q('.goal-card[data-id=p1]'));
  q('.fx-area.on').click(); await wait(50);
  ok('F11 clicking again shows all', qa('.goal-card').length === 3);

  // ---------- F8: too many goals ----------
  ok('F8 three goals: no warning with the default of 3', !/more than three/.test(txt(q('#view'))));

  // ---------- Settings: sections ----------
  await tab('settings');
  ok('Settings are grouped in sections with a jump row', qa('.fx-sec').length === 4 && qa('.fx-snav [data-act=fx-goto]').length === 4);
  ok('Settings: time per day follows the week start (Monday first)', q('.lim-grid input').id === 'set-lim-1');

  // ---------- F1: categories ----------
  const catRow = name => qa('#set-cats .fx-lrow').find(r => r.querySelector('.fx-cn').value === name);
  ok('F1 Categories card lists the built-in ones', !!catRow('Study') && !!catRow('Health'));
  await setVal(catRow('Study').querySelector('.fx-cn'), 'Exams');
  ok('F1 renaming renames it on every goal', G('p1').category === 'Exams' && G('p2').category === 'Exams', [G('p1').category, G('p2').category]);
  ok('F1 the list is saved', SET().cats.some(c => c.name === 'Exams') && !SET().cats.some(c => c.name === 'Study'));
  await setVal(catRow('Exams').querySelector('.fx-cc'), '#ff9800');
  ok('F1 colour saved', SET().cats.find(c => c.name === 'Exams').color === '#ff9800');
  q('#fx-cat-new').value = 'Languages'; ev(q('#fx-cat-add'), 'submit'); await wait(80);
  ok('F1 new category added', SET().cats.some(c => c.name === 'Languages'));
  await tab('goals');
  const catBtn = q('.goal-card[data-id=p1] .cat');
  ok('F1 the goal card shows the category in its colour', catBtn && /Exams/.test(catBtn.textContent) && /--cc:#ff9800/.test(catBtn.getAttribute('style') || ''));

  // ---------- F7 + F8 + F2 (review day): saved with Save ----------
  await tab('settings');
  q('#set-behind').value = '15'; q('#set-maxg').value = '2'; q('#set-rwd').value = String(new Date(day(0) + 'T00:00:00').getDay()); q('#set-ws').value = '0';
  q('[data-act=save-settings]').click(); await wait(100);
  ok('F7 F8 F2 saved: behind 15%, max 2 goals, review day, week starts Sunday', SET().behindPct === 15 && SET().maxGoals === 2 && SET().reviewWd === new Date(day(0) + 'T00:00:00').getDay() && SET().weekStart === 0, store.settings.slice(0, 400));
  ok('F2 time per day now starts with Sunday', q('.lim-grid input').id === 'set-lim-0');
  ok('F2 the week starts on Sunday in the app data', JSON.parse(w.localStorage.getItem('gcHostData')).weekStart === 0 && JSON.parse(w.localStorage.getItem('gcHostData')).summary.weekStart === 0);
  ok('F2 review is due today (its weekday, never done)', fx.reviewDue() === true);
  await tab('goals');
  ok('F8 the note uses the number (3 goals > 2) and can be dismissed (round 9 G1)', /more than two/.test(txt(q('.r9-many'))) && !!q('.r9-many [data-act=r9-q-ok]'));
  await tab('year');
  // round 9: the advice line is shown once, on Goals; the Year page's quarter card no longer repeats it
  ok('F8 the Year page does not repeat the warning (r9)', !q('.yr-note') && !/goals are active this quarter/.test(txt(q('#view'))));
  // round 9 G1: the Goals note says the number can be changed in Settings (in its "?"), no link; open Settings directly
  await tab('settings');
  ok('F8 the number is in Settings', !!q('#set-sec-goals'));

  // ---------- F3 + F6: periods ----------
  q('[data-act=fx-period][data-k=exam]').click(); await wait(60);
  ok('F3 "Higher limit for exam weeks" opens with 6 h ticked', q('#fx-plon').checked && q('#fx-pl').value === '360');
  q('#fx-pa').value = day(0); q('#fx-pb').value = day(13);
  q('.modal [data-pg=p2]').checked = true;
  q('.modal [data-wd="' + new Date(day(2) + 'T00:00:00').getDay() + '"]').checked = true;
  ev(q('#fx-pf'), 'submit'); await wait(200);
  const per = SET().periods;
  ok('F6 period saved with limit, day off and paused goal', per.length === 1 && per[0].limit === 360 && per[0].pause[0] === 'p2' && per[0].offWd.length === 1 && per[0].applied === true, JSON.stringify(per));
  ok('F3 limitFor(day) uses the period limit inside it, the usual one after', t.r3.limitFor(day(1)) === 360 && t.r3.limitFor(day(20)) === 120, [t.r3.limitFor(day(1)), t.r3.limitFor(day(20))]);
  ok('F6 its weekday off is a day off', !!t.r3.dayOff(day(2)) && t.r3.limitFor(day(2)) === 0);
  ok('F6 it pauses the chosen goal until the day after it ends', G('p2').paused === true && G('p2').pausedUntil === day(14) && G('p2').pausedBy === per[0].id, store.goal_p2);
  const hd = JSON.parse(w.localStorage.getItem('gcHostData'));
  ok('F3 gcHostData.limits: today 6h, byDay has the period days, its day off in daysOff', hd.limits.today === 360 && hd.limits.byDay[day(1)] === 360 && !hd.limits.byDay[day(2)] && hd.limits.daysOff.some(x => x.from === day(2)), JSON.stringify(hd.limits).slice(0, 300));
  ok('F6 paused goal shows as paused for the app', hd.progress.p2.state === 'parked');
  await tab('today');
  ok('F3 Today says which period sets the limit', /limit 6h a day \(Exam weeks\)/.test(txt(q('.hero-load'))) /* round 9: done · left · limit */, txt(q('.hero-load')));
  // a day after the period: back to normal (simulate by moving the period into the past)
  await tab('settings'); q('#set-periods [data-act=fx-period][data-id]').click(); await wait(60);
  q('#fx-pa').value = day(-20); q('#fx-pb').value = day(-1); ev(q('#fx-pf'), 'submit'); await wait(200);
  ok('F6 a period that ended gives the goal back', G('p2').paused === false && !G('p2').pausedUntil, store.goal_p2);
  q('#set-periods [data-act=fx-period][data-id]').click(); await wait(60); q('.modal [data-del]').click(); await wait(150);
  ok('F6 delete a period', SET().periods.length === 0);

  // ---------- F5: Pause until… on the goal page ----------
  await tab('goals'); q('.goal-card[data-id=p2]').click(); await wait(60);
  q('[data-act=fx-pause]').click(); await wait(60);
  q('.modal [data-d="' + day(7) + '"]').click(); ev(q('#fx-pause'), 'submit'); await wait(120);
  ok('F5 pause until a date saved', G('p2').paused === true && G('p2').pausedUntil === day(7));
  q('.gq .r9-st').click(); await wait(30);
  ok('F5 badge says Paused; its popover says until when (round 9 A3)', /Paused/.test(txt(q('.gq .r9-st'))) && /Paused until/.test(txt(q('.pop'))));
  q('.gq .r9-st').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(20);
  q('[data-act=toggle-park]').click(); await wait(100);
  ok('F5 Resume clears the date', G('p2').paused === false && !G('p2').pausedUntil);

  // ---------- F7: the gap ----------
  ok('F7 behindPct follows the setting', fx.behindPct() === 15);

  // ---------- F12: kind of work ----------
  q('.goal-card') || await tab('goals');
  await tab('goals'); q('.goal-card[data-id=p1]').click(); await wait(60);
  const ks = q('select[data-kind=a]');
  ok('F12 tasks on the goal page have a kind select', !!ks);
  await setVal(ks, 'practise');
  ok('F12 kind saved in the goal (taskKind)', G('p1').taskKind && G('p1').taskKind.a === 'practise');
  const kd = fx.kindData(['p1'], day(-30), day(0));
  ok('F12 time splits by kind', kd.practise === 3 * H && kd.none === H, JSON.stringify(kd));
  await tab('progress');
  ok('F12 Progress shows "Time by kind of work"', /Time by kind of work/.test(txt(q('.fx-kind-card'))) && /Practise/.test(txt(q('.fx-kind-card'))) && /75%/.test(txt(q('.fx-kind-card'))), txt(q('.fx-kind-card')));

  // ---------- F10: own words ----------
  await tab('settings');
  q('#fx-w').value = 'am'; q('#fx-wk').value = 'goal'; q('#fx-wg').value = 'p1'; ev(q('#fx-word-add'), 'submit'); await wait(80);
  q('#fx-w').value = '!exam'; await setVal(q('#fx-wk'), 'tag'); q('#fx-wt').value = 'Exam'; ev(q('#fx-word-add'), 'submit'); await wait(80);
  q('#fx-w').value = '!new'; await setVal(q('#fx-wk'), 'tag'); q('#fx-wt').value = 'Brand new'; ev(q('#fx-word-add'), 'submit'); await wait(80);
  ok('F10 words saved', SET().words.length === 3 && SET().words[0].w === 'am' && SET().words[1].kind === 'tag');
  const pq = t.parseQuick('Limits exercises am !exam tomorrow 45m');
  ok('F10 parseQuick: "am" = the maths goal, "!exam" = tag, rest as before', pq.pid === 'p1' && pq.tags[0] === 'Exam' && pq.title === 'Limits exercises' && pq.min === 45 && pq.day === day(1), JSON.stringify(pq));
  ok('F10 a #goal typed by hand wins', t.parseQuick('Read #spanish am').pid === 'p2');
  ok('F10 "am" inside a word is left alone', t.parseQuick('Camera fix').title === 'Camera fix' && !t.parseQuick('Camera fix').pid);
  await tab('today');
  ok('F10 hints for the add box (round 9 N1: in the "?" next to the title)', /Your words: am Analiza matematica/.test(q('#ql').closest('.card').querySelector('h4 .r9-q').getAttribute('data-r9tip')));
  q('#ql-text').value = 'Mock exam !exam !new am'; ev(q('#ql'), 'submit'); await wait(200);
  const last = added[added.length - 1];
  ok('F10 add box creates the task in the goal with the tags (existing one reused, new one made)', last && last.title === 'Mock exam' && last.projectId === 'p1' && last.tagIds && last.tagIds[0] === 'tg1' && last.tagIds.length === 2 && tags.some(x => x.title === 'Brand new'), JSON.stringify(last));

  // ---------- F14: day templates ----------
  await tab('settings');
  q('#set-dtpl [data-act=fx-tpl]:not([data-id])').click(); await wait(60);
  q('#fx-tn').value = 'Study day';
  const rows = qa('.modal [data-row]');
  rows[0].querySelector('[data-tt]').value = 'Analysis exercises'; rows[0].querySelector('[data-tp]').value = 'p1'; rows[0].querySelector('[data-tm]').value = '90'; rows[0].querySelector('[data-at]').value = '10:00';
  rows[1].querySelector('[data-tt]').value = 'Spanish listening'; rows[1].querySelector('[data-tp]').value = 'p2'; rows[1].querySelector('[data-tm]').value = '30'; rows[1].querySelector('[data-at]').value = '08:30';
  ev(q('#fx-tf'), 'submit'); await wait(100);
  const tp = SET().dayTpls;
  ok('F14 day template saved with its blocks', tp.length === 1 && tp[0].name === 'Study day' && tp[0].blocks.length === 2 && tp[0].blocks[0].min === 90);
  await tab('calendar');
  const before = added.length;
  await tab('today');
  ok('F14 Today offers the template', !!q('.fx-trow [data-dtpl]'));
  q('.fx-trow [data-dtpl]').click(); await wait(250);
  const made = added.slice(before);
  ok('F14 one click creates the tasks for the day, in time order, with goal and minutes', made.length === 2 && made[0].title === 'Spanish listening' && made[0].projectId === 'p2' && made[1].timeEstimate === 90 * 60000 && made.every(x => x.dueDay === day(0)), JSON.stringify(made));
  ok('F14 Undo is offered', /Undo/.test(txt(q('#toast-root'))));
  q('#toast-root button').click(); await wait(200);
  ok('F14 Undo removes them', !tasks.some(x => made.some(m => m.id === x.id)));

  // ---------- reload keeps everything; no errors ----------
  dom = await boot(); w = dom.window; doc = w.document; t = w.__gcTest; fx = t.fx;
  ok('reload: settings still there', fx.set().behindPct === 15 && fx.set().words.length === 3 && fx.set().dayTpls.length === 1 && fx.set().cats.length > 0);
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
