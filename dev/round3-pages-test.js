// Checks round 3, pages part: x2 day limits, x3 days off, e2 limits for the app, x5 Today order, x8 own review questions,
// v9 roadmap zoom, e4 keyboard, e7 move several tasks, m7 time table, o7 sub-goals in the morning reminder, e6 search data.
// usage: node round3-pages-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const wdOf = s => { const p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).getDay(); };
const nextWd = k => { for (let i = 1; i < 9; i++) if (wdOf(day(i)) === k) return day(i); };
const MIN = 60000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 30 * MIN, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const mk = dd => 'focusLog_' + dd.slice(0, 7);
const at = (dd, hh) => { const p = dd.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], hh, 0).getTime(); };
let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); };

function world(tasks, projects, store) {
  let seq = 0;
  const api = {
    getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); },
    addTask: async o => { const id = 'n' + (++seq); tasks.push(T(id, o.title, { projectId: o.projectId, timeEstimate: o.timeEstimate || 0, dueDay: o.dueDay })); return id; },
    notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = function () {}; } });
  return dom;
}

(async () => {
  // ================= main world =================
  const tasks = [
    T('a', 'Unit 1', { dueDay: day(0), timeSpentOnDay: { [day(-1)]: 90 * MIN, [day(0)]: 50 * MIN }, timeSpent: 140 * MIN }),
    T('b', 'Unit 2', { dueDay: day(0) }),
    T('c', 'Învăț "verbe"; partea 2', { projectId: 'p2', dueDay: day(0), timeSpentOnDay: { [day(0)]: 15 * MIN }, timeSpent: 15 * MIN }),
    T('d', 'Old overdue', { dueDay: day(-2) }),
    T('e', 'Backlog one', { projectId: 'p2' }),
    T('f', 'Tomorrow thing', { dueDay: day(1) }),
    T('par', 'Parent with steps', { subTaskIds: ['s1'], timeSpentOnDay: { [day(0)]: 10 * MIN }, timeSpent: 10 * MIN }),
    T('s1', 'Step one', { parentId: 'par', timeSpentOnDay: { [day(0)]: 10 * MIN }, timeSpent: 10 * MIN }),
  ];
  const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Second job', theme: {} }];
  const longText = 'word '.repeat(120);
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 60, weekStart: 1, goalPage: { keep: 'me' } }),
    goal_p1: JSON.stringify({ deadline: day(20), startDay: day(-10), measure: { type: 'hours', total: 100, weekly: 6 }, priority: 2, notes: 'Line one\nSecret note ăîșț',
      milestones: [{ id: 'm1', title: 'Mock exam', date: day(2), note: 'bring the ID card', comments: [{ id: 'k2', at: 5, text: 'sub comment here' }] }, { id: 'm2', title: 'Far away', date: day(10) }, { id: 'm3', title: 'Done one', date: day(1), done: true }],
      comments: [{ id: 'k1', at: 9, text: longText }], details: [{ id: 'x1', label: 'Teacher', value: 'Ana', type: 'text' }] }),
    goal_p2: JSON.stringify({ deadline: day(30), startDay: day(-2), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
  };
  store[mk(day(-1))] = JSON.stringify([{ id: 'mm1', start: at(day(-1), 12), end: at(day(-1), 13), durationMs: 60 * MIN, taskId: 'a', projectId: 'p1', mode: 'manual', completed: true }]);
  store[mk(day(0))] = JSON.stringify(JSON.parse(store[mk(day(0))] || '[]').concat([{ id: 'r1', start: at(day(0), 0) + 5 * MIN, end: at(day(0), 0) + 35 * MIN, durationMs: 30 * MIN, taskId: 'a', projectId: 'p1', mode: 'Countdown', completed: true }]));
  const dom = world(tasks, projects, store);
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
  const key = (k, target) => { const e = new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }); (target || doc.body).dispatchEvent(e); return e; };
  const SET = () => JSON.parse(store.settings), HOSTD = () => JSON.parse(w.localStorage.getItem('gcHostData'));
  const task = id => tasks.find(t => t.id === id);
  const toastTxt = () => qa('.toast').map(x => x.textContent).join(' | ');
  const tab = async t => { q('[data-tab=' + t + ']').click(); await wait(60); };
  const undo = async () => { q('.toast button').click(); await wait(200); };
  await wait(350);
  const R = w.__gcTest.r3;

  // ---------- x2: a limit for each weekday ----------
  ok('x2 old settings are spread over the 7 days', JSON.stringify(R.set().dayLimits) === '[60,120,120,120,120,120,60]', R.set().dayLimits);
  ok('x2 limitFor reads the weekday', R.limitFor(nextWd(1)) === 120 && R.limitFor(nextWd(6)) === 60 && R.limitFor(nextWd(0)) === 60);
  ok('x2 parseDur reads minutes, h:mm and hours', R.parseDur('90') === 90 && R.parseDur('1:30') === 90 && R.parseDur('2h') === 120 && R.parseDur('2h 15m') === 135 && R.parseDur('0') === 0 && R.parseDur('abc') === null && R.parseDur('1:75') === null);
  await tab('settings');
  ok('x2 Settings shows 7 day inputs, Monday first', qa('.lim-grid input').length === 7 && qa('.lim-grid input')[0].id === 'set-lim-1' && qa('.lim-grid input')[6].id === 'set-lim-0' && !q('#set-limit') && !q('#set-wlimit'));
  ok('x2 inputs show hours:minutes', q('#set-lim-1').value === '2:00' && q('#set-lim-6').value === '1:00', q('#set-lim-1').value);
  q('#set-lim-3').value = 'lots'; q('[data-act=save-settings]').click(); await wait(80);
  ok('x2 a limit that cannot be read is not saved', /could not read the limit for wednesday/i.test(toastTxt()) && !SET().dayLimits, toastTxt());
  q('#set-lim-3').value = '1:30'; q('#set-lim-0').value = '45'; q('#set-lim-1').value = '200';
  q('[data-act=save-settings]').click(); await wait(120);
  ok('x2 saved: dayLimits [sun..sat] in minutes', JSON.stringify(SET().dayLimits) === '[45,200,120,90,120,120,60]', SET().dayLimits);
  ok('x2 the two old fields follow Monday and Saturday', SET().dailyLimitMin === 200 && SET().weekendLimitMin === 60);
  ok('x2 unknown settings keys are kept (goalPage)', SET().goalPage && SET().goalPage.keep === 'me');
  ok('x2 limitFor uses the new numbers', R.limitFor(nextWd(3)) === 90 && R.limitFor(nextWd(0)) === 45 && R.limitFor(nextWd(1)) === 200);
  ok('x2 the old fields are only written, never read, outside the limit code', (html.match(/S\.set\.(dailyLimitMin|weekendLimitMin)(?!\s*=[^=])/g) || []).length === 0, html.match(/.{60}S\.set\.(dailyLimitMin|weekendLimitMin)(?!\s*=[^=]).{40}/g));

  // ---------- e2: limits for the app ----------
  let hd = HOSTD();
  ok('e2 gcHostData.limits has today, byWeekday[7], daysOff[]', hd.limits && hd.limits.today === SET().dayLimits[wdOf(day(0))] && JSON.stringify(hd.limits.byWeekday) === '[45,200,120,90,120,120,60]' && Array.isArray(hd.limits.daysOff) && hd.limits.daysOff.length === 0, hd.limits);
  ok('e2 older fields are still published', hd.day === day(0) && !!hd.progress && !!hd.markers && !!hd.reminders && !!hd.summary && 'focus' in hd);

  // ---------- x3: days off ----------
  const exp0 = R.status('p1').expected, need0 = R.status('p1').need;
  ok('x3 pace before days off: 10 of 30 days', exp0 === 33, exp0);
  q('#set-lim-2').value = '77'; // typed but not saved: adding a day off must not lose it
  q('#doff-from').value = day(5); q('#doff-to').value = day(7); q('#doff-label').value = 'Trip';
  ev(q('#doff-form'), 'submit'); await wait(120);
  ok('x3 a range with a name is saved', JSON.stringify(SET().daysOff) === JSON.stringify([{ from: day(5), to: day(7), label: 'Trip' }]), SET().daysOff);
  ok('x3 the list shows it with a remove button', qa('.doff-row').length === 1 && /Trip/.test(q('.doff-row').textContent) && /3 days/.test(q('.doff-row').textContent) && !!q('[data-act=doff-del]'));
  ok('x3 unsaved typing in Settings survives adding a day off', q('#set-lim-2').value === '77');
  ok('x3 limitFor is 0 on a day off, normal around it', R.limitFor(day(5)) === 0 && R.limitFor(day(6)) === 0 && R.limitFor(day(7)) === 0 && R.limitFor(day(4)) > 0 && R.limitFor(day(8)) > 0);
  ok('x3 offDays counts the days inside a range', R.offDays(day(0), day(20)) === 3 && R.offDays(day(6), day(6)) === 1 && R.offDays(day(8), day(20)) === 0);
  let plan = R.makePlan(['e'], day(5), day(9));
  ok('x3 "Plan it for me" skips the days off', plan.length === 1 && plan[0].day === day(8) && !plan[0].over, plan);
  plan = R.makePlan(['e'], day(5), day(7));
  ok('x3 when every day in reach is off, the task goes to the first working day after', plan[0].day === day(8), plan);
  const need1 = R.status('p1').need;
  ok('x3 "needed per week" leaves out future days off', Math.abs(need1 / need0 - 21 / 18) < 0.001, [need0, need1]);
  q('#doff-from').value = day(-4); q('#doff-to').value = day(-3); q('#doff-label').value = '';
  ev(q('#doff-form'), 'submit'); await wait(120);
  ok('x3 pace leaves out past days off: 8 of 25 days', R.status('p1').expected === Math.round(8 / 25 * 100), R.status('p1').expected);
  q('#doff-from').value = day(3); q('#doff-to').value = day(1); ev(q('#doff-form'), 'submit'); await wait(80);
  ok('x3 an end before the start is refused', /before the first day/.test(toastTxt()) && SET().daysOff.length === 2, toastTxt());
  hd = HOSTD();
  ok('e2 limits.daysOff carries the ranges', hd.limits.daysOff.some(x => x.from === day(5) && x.to === day(7) && x.label === 'Trip'), hd.limits.daysOff);
  // remove the past one, with undo
  const delBtn = qa('[data-act=doff-del]').find(b => /day off/.test(b.getAttribute('aria-label')) && b.dataset.i === '0'); delBtn.click(); await wait(120);
  ok('x3 remove works', SET().daysOff.length === 1 && SET().daysOff[0].from === day(5) && /removed/.test(toastTxt()));
  await undo();
  ok('x3 remove can be undone', SET().daysOff.length === 2);
  qa('[data-act=doff-del]').find(b => b.dataset.i === '0').click(); await wait(120);
  // calendar: mark today as a day off
  await tab('calendar');
  q('.grid .day[data-day="' + day(0) + '"]').click(); await wait(60);
  ok('x3 the day dialog offers "Mark as day off"', !!q('#modal-root [data-off]') && /Mark as day off/.test(q('#modal-root [data-off]').textContent));
  q('#modal-root [data-off]').click(); await wait(150);
  ok('x3 marking saves a one-day range', SET().daysOff.some(x => x.from === day(0) && x.to === day(0)) && !!R.dayOff(day(0)));
  ok('x3 the calendar shows the day softly, not red', !!q('.grid .day.off[data-day="' + day(0) + '"]') && !q('.grid .day.over[data-day="' + day(0) + '"]') && /Day off/.test(q('.grid .day.off[data-day="' + day(0) + '"]').textContent));
  ok('x3 limits.today is 0 and summary.dayOff is true on a day off', HOSTD().limits.today === 0 && HOSTD().summary.dayOff === true);
  await tab('today');
  ok('x3 Today says it is a day off instead of a red limit', /today is a day off/.test(q('.hero-load').textContent) && !q('.hero-num.danger'), q('.hero-load').textContent);
  // round 4: the streak is gone (calm rules); a day off still does not nag
  ok('x3 a day off does not nag (and no streak is shown)', typeof R.streak === 'undefined' && !/streak|nothing recorded today/i.test(q('.hero').textContent));
  // unmark through the same dialog (opened from Today)
  q('[data-act=add-day][data-day="' + day(0) + '"]').click(); await wait(60);
  ok('x3 the dialog now offers "Not a day off"', /Not a day off/.test(q('#modal-root [data-off]').textContent) && /Day off/.test(q('#modal-root').textContent));
  q('#modal-root [data-off]').click(); await wait(150);
  ok('x3 unmarked again', !R.dayOff(day(0)) && HOSTD().limits.today > 0 && HOSTD().summary.dayOff === false);
  // unmarking one day in the middle of a range splits it
  q('[data-act=add-day][data-day="' + day(0) + '"]').click(); await wait(60); q('#modal-root [data-x]').click(); await wait(30);
  ok('x3 split check setup', SET().daysOff.length === 1 && SET().daysOff[0].from === day(5));

  // ---------- o7 + days off in plugin.js ----------
  const src = fs.readFileSync(path.join(path.dirname(process.argv[2]), 'plugin.js'), 'utf8');
  const mod = { exports: {} };
  new Function('PluginAPI', 'module', 'localStorage', src)({ registerHeaderButton() {}, registerMenuEntry() {} }, mod, { getItem() { return null; }, setItem() {} });
  const decide = mod.exports.decide, D = '2026-11-26', atT = (hh, mm) => new Date(2026, 10, 26, hh, mm);
  const rset = { reminders: { on: true, morning: '09:00', evening: '20:00' }, lastReviewDay: '2026-11-24' };
  const PT = o => Object.assign({ id: Math.random(), title: 'Task', isDone: false, projectId: 'p1', subTaskIds: [] }, o);
  const G = ms => ({ p1: { milestones: ms } });
  let r = decide(atT(9, 5), rset, [PT({ dueDay: D, title: 'Unit 4' })], {}, G([{ id: 'm', title: 'Mock exam', date: '2026-11-29' }, { id: 'n', title: 'Later', date: '2026-11-30' }]));
  ok('o7 morning names the nearest sub-goal within 3 days', r.length === 1 && /First: Unit 4\. Mock exam in 3 days\./.test(r[0].body), r);
  r = decide(atT(9, 5), rset, [PT({ dueDay: D })], {}, G([{ id: 'm', title: 'Mock exam', date: '2026-11-27' }]));
  ok('o7 "is tomorrow" wording', /Mock exam is tomorrow\./.test(r[0].body), r);
  r = decide(atT(9, 5), rset, [PT({ dueDay: D })], {}, G([{ id: 'm', title: 'Mock exam', date: D }]));
  ok('o7 "is today" wording', /Mock exam is today\./.test(r[0].body), r);
  r = decide(atT(9, 5), rset, [PT({ dueDay: D })], {}, G([{ id: 'm', title: 'Mock exam', date: '2026-11-30' }, { id: 'o', title: 'Done', date: '2026-11-27', done: true }, { id: 'p', title: 'Past', date: '2026-11-20' }]));
  ok('o7 sub-goals further away, done or past are not mentioned', r.length === 1 && !/Mock|Done|Past/.test(r[0].body), r);
  r = decide(atT(9, 5), rset, [PT({ dueDay: D })], { p1: 1 }, G([{ id: 'm', title: 'Mock exam', date: '2026-11-27' }]));
  ok('o7 parked goals stay silent', r.length === 0, r);
  r = decide(atT(9, 5), rset, [PT({})], {}, G([{ id: 'm', title: 'Mock exam', date: '2026-11-28' }]));
  ok('o7 a close sub-goal alone is worth a morning reminder', r.length === 1 && /Mock exam in 2 days\./.test(r[0].body) && !/overdue/.test(r[0].body), r);
  ok('o7 decide still works without goals (old callers)', decide(atT(9, 5), rset, [PT({ dueDay: D, title: 'Unit 4' })], {}).length === 1);
  const offSet = Object.assign({}, rset, { daysOff: [{ from: '2026-11-25', to: '2026-11-27', label: 'Trip' }] });
  r = decide(atT(20, 10), offSet, [PT({ dueDay: '2026-11-30' })], {});
  ok('x3 no "Nothing recorded" nudge on a day off', r.length === 0, r);
  r = decide(atT(20, 10), rset, [PT({ dueDay: '2026-11-30' })], {});
  ok('x3 the nudge still comes on a normal day', r.length === 1 && /Nothing recorded/.test(r[0].title), r);
  r = decide(atT(9, 5), offSet, [PT({ dueDay: '2026-11-20' })], {});
  ok('x3 no "move an overdue task" in the morning of a day off', r.length === 0, r);
  // summary: a count only
  const sum = HOSTD().summary;
  ok('o7 summary.subSoon counts open sub-goals due within 3 days', sum.subSoon === 1, sum);
  ok('o7 the summary holds no names', !/Mock|exam|Spanish|Unit|Trip/i.test(JSON.stringify(sum)) && Object.keys(sum).every(k => typeof sum[k] !== 'object' || (k === 'nextTask' && (sum[k] === null || Object.keys(sum[k]).join() === 'id,minutes'))), sum); // round 14: nextTask = { id, minutes }

  // ---------- e6: search data ----------
  const se = HOSTD().search;
  const has = (type, pid, f, v) => se.some(x => x.type === type && x.pid === pid && x[f] === v);
  ok('e6 goals and sub-goals are listed', has('goal', 'p1', 'title', 'Spanish B2') && has('goal', 'p2', 'title', 'Second job') && has('sub', 'p1', 'title', 'Mock exam') && has('sub', 'p1', 'title', 'Done one'), se.slice(0, 8));
  ok('e6 notes, details and comments are listed', has('note', 'p1', 'text', 'Secret note ăîșț') && has('note', 'p1', 'text', 'Line one') && has('note', 'p1', 'text', 'bring the ID card') && has('detail', 'p1', 'text', 'Teacher: Ana') && has('comment', 'p1', 'text', 'sub comment here'), se.filter(x => x.type !== 'goal'));
  ok('e6 text is cut at 200 characters', se.filter(x => x.type === 'comment').some(x => x.text.length === 200) && se.every(x => (x.text || x.title || '').length <= 200));
  ok('e6 every entry has only type, pid and title or text', se.every(x => ['goal', 'sub', 'note', 'comment', 'detail'].indexOf(x.type) >= 0 && typeof x.pid === 'string' && Object.keys(x).length === 3 && (x.type === 'goal' || x.type === 'sub' ? typeof x.title === 'string' : typeof x.text === 'string')));
  ok('e6 the Inbox is not a goal', !se.some(x => x.pid === 'INBOX_PROJECT'));

  // ---------- x5: Today in your own order ----------
  const before = (a, b) => !!(q(a).compareDocumentPosition(q(b)) & 4); // a comes before b
  // round 9 T1: the left side has 5 blocks, the right side only the deadlines list
  ok('x5 normal order: overdue above the task list, deadlines on the right', before('.td-left .alert-card', '#ql') && !!q('.td-right .r9-dl') && !q('.gd-grid'));
  q('[data-act=tv-custom]').click(); await wait(60);
  ok('x5 the dialog lists the 6 blocks with up/down buttons', qa('#modal-root .ob-row').length === 6 && qa('#modal-root .ob-row [data-up]').length === 6 && qa('#modal-root .ob-list[data-col=left] .ob-row').length === 5);
  ok('x5 first block cannot go up, last cannot go down', q('#modal-root .ob-list[data-col=left] .ob-row [data-up]').disabled && qa('#modal-root .ob-list[data-col=left] .ob-row [data-down]')[4].disabled);
  q('#modal-root .ob-row[data-ob=plan] [data-up]').click(); q('#modal-root .ob-row[data-ob=plan] [data-up]').click();
  q('#modal-root [data-s]').click(); await wait(120);
  ok('x5 the order is saved', JSON.stringify(SET().todayView.order) === JSON.stringify({ left: ['plan', 'overdue', 'inbox', 'weekly', 'stalled'], right: ['dl'] }), SET().todayView.order);
  ok('x5 the page follows it', before('#ql', '.td-left .alert-card'));
  w.__gcTest.reload(); await wait(200);
  ok('x5 the order survives a reload', before('#ql', '.td-left .alert-card'));
  q('[data-act=tv-custom]').click(); await wait(60);
  ok('x5 the dialog opens in the saved order', q('#modal-root .ob-list[data-col=left] .ob-row').dataset.ob === 'plan');
  q('#modal-root [data-h=dl]').checked = false; q('#modal-root [data-s]').click(); await wait(100);
  ok('x5 hiding still works with an own order', !q('.r9-dl') && SET().todayView.hide.dl === true);
  q('[data-act=tv-custom]').click(); await wait(60); q('#modal-root [data-reset]').click(); await wait(120);
  ok('x5 Reset: everything shown, normal order', !SET().todayView.order && !SET().todayView.hide.dl && before('.td-left .alert-card', '#ql') && !!q('.r9-dl'), SET().todayView);

  // ---------- e4: keyboard ----------
  ok('e4 no marker before a key is pressed', !q('.kb-on'));
  key('ArrowDown');
  const first = q('.kb-on');
  ok('e4 Arrow Down marks the first task row', !!first && first.classList.contains('kf') && qa('.kb-on').length === 1 && first.dataset.kid === 'd', first && first.outerHTML.slice(0, 80));
  key('j');
  const second = q('.kb-on').dataset.kid;
  ok('e4 j moves down, k / Arrow Up move back', second && second !== 'd' && (key('k'), q('.kb-on').dataset.kid === 'd') && (key('j'), key('ArrowUp'), q('.kb-on').dataset.kid === 'd'));
  key('ArrowDown');
  w.__gcTest.reload(); await wait(200);
  ok('e4 the marker survives a redraw', qa('.kb-on').length === 1 && q('.kb-on').dataset.kid === second, q('.kb-on') && q('.kb-on').dataset.kid);
  const sp = key(' ');
  ok('e4 Space does nothing here (it belongs to the app)', !sp.defaultPrevented && !task(second).isDone && !q('#modal-root').innerHTML);
  key('Enter'); await wait(60);
  ok('e4 Enter opens the task', /Unit|verbe/.test((q('#modal-root h3') || {}).textContent || ''), q('#modal-root').textContent.slice(0, 60));
  key('ArrowDown'); key('x'); await wait(60);
  ok('e4 keys do nothing while a window is open', !task(second).isDone && !!q('#modal-root').innerHTML);
  key('Escape'); await wait(40);
  ok('e4 Escape closes it', !q('#modal-root').innerHTML);
  q('#ql-text').focus(); key('x', q('#ql-text')); key('ArrowDown', q('#ql-text')); await wait(60);
  ok('e4 keys do nothing while typing in a box', !task(second).isDone && q('.kb-on').dataset.kid === second);
  q('#ql-text').blur();
  key('t'); await wait(150);
  ok('e4 t moves the task to tomorrow, with undo', task(second).dueDay === day(1) && /moved to tomorrow/.test(toastTxt()), [task(second).dueDay, toastTxt()]);
  await undo();
  ok('e4 undo puts it back on today', task(second).dueDay === day(0));
  key('ArrowUp'); key('ArrowUp'); key('ArrowUp'); key('ArrowDown'); // back to a today row
  const xid = q('.kb-on').dataset.kid;
  key('x'); await wait(150);
  ok('e4 x marks the task done, with undo', task(xid).isDone === true && /Done:/.test(toastTxt()), [xid, toastTxt()]);
  ok('e4 after x the marker is on another task', !!q('.kb-on') && q('.kb-on').dataset.kid !== xid);
  await undo();
  ok('e4 undo reopens it', task(xid).isDone === false);
  for (let i = 0; i < 12 && !(q('.kb-on') && q('.kb-on').classList.contains('r9-dr')); i++) key('ArrowDown');
  ok('e4 the marker reaches the deadlines (round 9 T1: they replace the goal cards)', !!q('.r9-dr.kb-on'));
  const gpid = q('.r9-dr.kb-on').dataset.id;
  key('l'); await wait(80);
  ok('e4 l opens "Add time" for the marked goal', !!q('#modal-root #mt-title') || !!q('#modal-root #mt-form'), q('#modal-root').textContent.slice(0, 80));
  key('Escape'); await wait(40);
  key('n'); await wait(40);
  ok('e4 n puts the cursor in the quick-add box', doc.activeElement && doc.activeElement.id === 'ql-text');
  q('#ql-text').blur();
  key('?'); await wait(40);
  ok('e4 ? shows the list of keys', /Keyboard/.test((q('#modal-root h3') || {}).textContent || '') && qa('#modal-root .kb-row').length >= 7 && !/Space/.test(q('#modal-root').textContent));
  key('Escape'); await wait(40);
  key('Enter'); await wait(80);
  ok('e4 Enter opens the marked goal', !q('.r9-dl') && !q('#ql') && !!q('[data-act=back]'), gpid);
  await tab('goals');
  key('ArrowDown');
  ok('e4 goals list: Arrow Down marks a goal card', !!q('.goal-card.kb-on'));
  await tab('calendar');
  ok('e4 the marker does not jump to another page by itself', !q('.kb-on'));
  key('ArrowDown');
  ok('e4 calendar: Arrow Down marks a task', !!q('.grid .chip.kb-on'));
  const calId = q('.grid .chip.kb-on').dataset.task;
  key('Enter'); await wait(60);
  ok('e4 calendar: Enter opens that task', q('#modal-root h3') && q('#modal-root h3').textContent === task(calId).title);
  key('Escape'); await wait(40);
  await tab('settings');
  ok('e4 Settings has a "Keyboard shortcuts" button', !!q('[data-act=kb-help]'));

  // ---------- e7: move several tasks at once ----------
  await tab('today');
  ok('e7 Today has a Select button, no tick boxes before', !!q('[data-act=sel-on]') && !q('[data-sel]') && !q('.sel-bar'));
  q('[data-act=sel-on]').click(); await wait(60);
  ok('e7 Select mode: a tick box on every task row and a bar', qa('[data-sel]').length === qa('.kf[data-kid]').length && qa('[data-sel]').length >= 4 && !!q('.sel-bar') && q('.sel-bar [data-act=sel-move]').disabled);
  const tick = id => { const c = q('[data-sel="' + id + '"]'); c.checked = true; ev(c, 'change'); };
  tick('a'); tick('b');
  ok('e7 the bar counts the ticks', /2 selected/.test(q('.sel-bar').textContent) && !q('.sel-bar [data-act=sel-move]').disabled && ['sel-move', 'sel-goal', 'sel-done', 'sel-off'].every(a => !!q('.sel-bar [data-act=' + a + ']')));
  w.__gcTest.reload(); await wait(200);
  ok('e7 ticks survive a redraw', q('[data-sel=a]').checked && q('[data-sel=b]').checked && /2 selected/.test(q('.sel-bar').textContent));
  q('[data-act=sel-move]').click(); await wait(60);
  ok('e7 "Move to…" offers today, tomorrow and a date', !!q('#modal-root [data-mv="' + day(0) + '"]') && !!q('#modal-root [data-mv="' + day(1) + '"]') && !!q('#modal-root #sel-date'));
  q('#modal-root [data-mv="' + day(1) + '"]').click(); await wait(300);
  ok('e7 both tasks moved to tomorrow', task('a').dueDay === day(1) && task('b').dueDay === day(1));
  ok('e7 one toast with Undo, select mode ends', /2 tasks moved to tomorrow/.test(toastTxt()) && !!q('.toast button') && !q('.sel-bar') && !q('[data-sel]'), toastTxt());
  await undo();
  ok('e7 one undo brings both back', task('a').dueDay === day(0) && task('b').dueDay === day(0));
  q('[data-act=sel-on]').click(); await wait(60); tick('a'); tick('d');
  q('[data-act=sel-move]').click(); await wait(60);
  q('#modal-root #sel-date').value = day(4); q('#modal-root [data-go]').click(); await wait(300);
  ok('e7 pick a day works (also for an overdue task)', task('a').dueDay === day(4) && task('d').dueDay === day(4));
  await undo();
  ok('e7 undo restores each task to its own old day', task('a').dueDay === day(0) && task('d').dueDay === day(-2));
  q('[data-act=sel-on]').click(); await wait(60); tick('a'); tick('b');
  q('[data-act=sel-goal]').click(); await wait(60);
  q('#modal-root #sel-goal').value = 'p2'; q('#modal-root [data-go]').click(); await wait(300);
  ok('e7 "Move to goal…" changes the goal of both', task('a').projectId === 'p2' && task('b').projectId === 'p2' && /2 tasks moved to "Second job"/.test(toastTxt()), toastTxt());
  await undo();
  ok('e7 undo puts them back in their goal', task('a').projectId === 'p1' && task('b').projectId === 'p1');
  q('[data-act=sel-on]').click(); await wait(60); tick('b'); tick('c');
  q('[data-act=sel-done]').click(); await wait(300);
  ok('e7 "Mark done" finishes both', task('b').isDone === true && task('c').isDone === true && /2 tasks marked done/.test(toastTxt()), toastTxt());
  await undo();
  ok('e7 undo reopens both', task('b').isDone === false && task('c').isDone === false);
  q('[data-act=sel-on]').click(); await wait(60); tick('a'); q('.sel-bar [data-act=sel-off]').click(); await wait(60);
  ok('e7 Cancel leaves select mode and changes nothing', !q('.sel-bar') && !q('[data-sel]') && task('a').dueDay === day(0));
  await tab('calendar');
  q('[data-act=sel-on]').click(); await wait(60);
  const chipA = q('.grid .chip[data-task=a]'); chipA.click(); await wait(40);
  ok('e7 calendar: a click picks the task instead of opening it', !q('#modal-root').innerHTML && q('.grid .chip[data-task=a]').classList.contains('sel') && /1 selected/.test(q('.sel-bar').textContent));
  q('.grid .chip[data-task=b]').click(); await wait(40);
  q('[data-act=sel-move]').click(); await wait(60); q('#modal-root [data-mv="' + day(1) + '"]').click(); await wait(300);
  ok('e7 calendar: the picked tasks move together', task('a').dueDay === day(1) && task('b').dueDay === day(1) && !q('.sel-bar'));
  await undo();
  ok('e7 calendar: undo', task('a').dueDay === day(0) && task('b').dueDay === day(0));
  q('.grid .chip[data-task=a]').click(); await wait(60);
  ok('e7 after select mode a click opens the task again', !!q('#modal-root').innerHTML);
  key('Escape'); await wait(40);
  ok('e7 batch on a step or a fixed-time task is refused kindly', (await R.batchGoal(['zzz'], 'p2')) === 0);

  // ---------- x8: own review questions ----------
  await tab('settings');
  ok('x8 Settings has 5 question boxes', qa('.rq-in').length === 5);
  q('#set-rq-0').value = 'Did I sleep enough?'; q('#set-rq-1').value = 'What made me proud?';
  q('[data-act=save-settings]').click(); await wait(120);
  const qs = SET().reviewQs;
  ok('x8 questions are saved with an id', qs.length === 2 && qs[0].q === 'Did I sleep enough?' && !!qs[0].id && qs[0].id !== qs[1].id, qs);
  await tab('review');
  ok('x8 the review shows a box for each question, next to the notes', qa('textarea[data-rq]').length === 2 && qa('textarea[data-rn]').length === 3 && /Did I sleep enough\?/.test(q('textarea[data-rq="' + qs[0].id + '"]').closest('label').textContent));
  const ta = q('textarea[data-rq="' + qs[0].id + '"]'); ta.value = 'Mostly yes'; ev(ta, 'change'); await wait(100);
  const wk = Object.keys(SET().reviewNotes)[0];
  ok('x8 the answer is saved in that week', SET().reviewNotes[wk].own[qs[0].id].a === 'Mostly yes' && SET().reviewNotes[wk].own[qs[0].id].q === 'Did I sleep enough?', SET().reviewNotes);
  const gd = q('textarea[data-rn=good]'); gd.value = 'Kept going'; ev(gd, 'change'); await wait(100);
  ok('x8 the old notes and the answers live together', SET().reviewNotes[wk].good === 'Kept going' && SET().reviewNotes[wk].own[qs[0].id].a === 'Mostly yes');
  gd.value = ''; ev(q('textarea[data-rn=good]'), 'change'); await wait(100);
  q('textarea[data-rn=good]').value = ''; ev(q('textarea[data-rn=good]'), 'change'); await wait(100);
  ok('x8 emptying the notes keeps the week while an answer exists', !!SET().reviewNotes[wk] && SET().reviewNotes[wk].own[qs[0].id].a === 'Mostly yes');
  q('[data-act=rv-prev]').click(); await wait(60);
  ok('x8 another week starts empty', qa('textarea[data-rq]').length === 2 && qa('textarea[data-rq]').every(x => x.value === ''));
  q('[data-act=rv-today]').click(); await wait(60);
  ok('x8 back on the week, the answer is there', q('textarea[data-rq="' + qs[0].id + '"]').value === 'Mostly yes');
  await tab('settings');
  q('#set-rq-0').value = ''; q('[data-act=save-settings]').click(); await wait(120);
  ok('x8 an empty line removes the question', SET().reviewQs.length === 1 && SET().reviewQs[0].q === 'What made me proud?' && SET().reviewQs[0].id === qs[1].id);
  await tab('review');
  ok('x8 an old answer stays readable after its question is removed', qa('textarea[data-rq]').length === 2 && q('textarea[data-rq="' + qs[0].id + '"]').value === 'Mostly yes' && /Did I sleep enough\?/.test(q('textarea[data-rq="' + qs[0].id + '"]').closest('label').textContent));
  q('[data-act=rv-prev]').click(); await wait(60);
  ok('x8 other weeks only show the questions that still exist', qa('textarea[data-rq]').length === 1);
  q('[data-act=rv-today]').click(); await wait(60);

  // ---------- m7: time as a table ----------
  const rowsAll = R.timeRows('', '');
  const row = (dd, tsk, s) => rowsAll.find(x => x.date === dd && x.task === tsk && x.source === s);
  ok('m7 time added by hand, timer and tracked are split per day', row(day(-1), 'Unit 1', 'added by hand').minutes === 60 && row(day(-1), 'Unit 1', 'tracked').minutes === 30 && row(day(0), 'Unit 1', 'timer').minutes === 30 && row(day(0), 'Unit 1', 'tracked').minutes === 20, rowsAll);
  ok('m7 goal names and steps', row(day(0), 'Unit 1', 'timer').goal === 'Spanish B2' && !!row(day(0), 'Parent with steps › Step one', 'tracked') && !rowsAll.some(x => x.task === 'Parent with steps'), rowsAll.map(x => x.task));
  ok('m7 minutes add up to the tasks\' time', rowsAll.reduce((s, x) => s + x.minutes, 0) === 140 + 15 + 10, rowsAll.reduce((s, x) => s + x.minutes, 0));
  ok('m7 a range filters by day', R.timeRows(day(0), day(0)).every(x => x.date === day(0)) && R.timeRows(day(0), day(0)).length === 4);
  const csv = R.timeTable(rowsAll, ';');
  ok('m7 CSV starts with the UTF-8 mark and the header', csv.charCodeAt(0) === 0xFEFF && csv.slice(1).split('\r\n')[0] === 'date;goal;task;minutes;source');
  ok('m7 Romanian letters stay, quotes and separators are escaped', csv.indexOf(';"Învăț ""verbe""; partea 2";15;tracked') > 0, csv);
  ok('m7 comma version quotes commas', R.timeTable([{ date: day(0), goal: 'A, B', task: '=SUM(1)', minutes: 5, source: 'timer' }], ',').indexOf(day(0) + ',"A, B",\'=SUM(1),5,timer') > 0);
  ok('m7 Review has the button', !!q('[data-act=csv]') && /Download my time \(table\)/.test(q('[data-act=csv]').textContent));
  q('[data-act=csv]').click(); await wait(60);
  ok('m7 the dialog offers this week, this month, everything', qa('#modal-root #csv-range option').map(o => o.value).join() === 'week,month,all' && /row/.test(q('#csv-info').textContent));
  q('#csv-range').value = 'all'; ev(q('#csv-range'), 'change');
  ok('m7 the dialog counts rows and time', new RegExp('^' + rowsAll.length + ' rows').test(q('#csv-info').textContent), q('#csv-info').textContent);
  q('#modal-root [data-dl]').click(); await wait(40); // jsdom cannot make a download link: the fallback must show
  ok('m7 when the download cannot start, the table is shown as text', !q('#csv-out').hidden && /could not start/.test(q('#csv-msg').textContent) && q('#csv-text').value.split('\n')[0] === 'date\tgoal\ttask\tminutes\tsource' && q('#csv-text').value.indexOf('Învăț "verbe"; partea 2') > 0, q('#csv-msg').textContent);
  let copied = null; Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { copied = t; } }, configurable: true });
  q('#modal-root [data-copy]').click(); await wait(40);
  ok('m7 Copy puts the table on the clipboard', copied === q('#csv-text').value && /Copied/.test(toastTxt()));
  let blob = null, dlName = null; w.URL.createObjectURL = b => { blob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = function () { dlName = this.download; };
  q('#csv-sep').value = ','; ev(q('#csv-sep'), 'change'); await wait(60);
  q('#modal-root [data-dl]').click(); await wait(40);
  ok('m7 the download is a .csv file made from a Blob', dlName === 'my-time-all.csv' && blob && /text\/csv/.test(blob.type) && blob.size > 100 && /Downloads/.test(q('#csv-msg').textContent), [dlName, blob && blob.type]);
  ok('m7 the chosen kind of file is remembered', SET().csvSep === ',');
  q('#modal-root [data-x]').click(); await wait(40);

  // ---------- v9: roadmap zoom ----------
  await tab('year');
  // since the Year page polish the roadmap first fits the goals when they do not span the year; Year is one click away
  ok('v9 the roadmap has a Fit / Year / 6 months / 3 months switch, Fit chosen at first', qa('[data-act=road-zoom]').map(b => b.textContent).join('|') === 'Fit|Year|6 months|3 months' && q('[data-act=road-zoom][data-z=fit]').getAttribute('aria-pressed') === 'true');
  q('[data-act=road-zoom][data-z=year]').click(); await wait(100);
  const barW = () => parseFloat(q('.rm-row[data-id=p1] .rm-bar').style.width);
  const wYear = barW();
  ok('v9 year view: 12 months and the today line', qa('.rm-months span').length === 12 && !!q('.rm-today') && !q('[data-act=road-prev]'));
  q('[data-act=road-zoom][data-z="3m"]').click(); await wait(100);
  const w3 = barW();
  ok('v9 3 months: 3 month columns, today in view', qa('.rm-months span').length === 3 && !!q('.rm-today') && parseFloat(q('.rm-today').style.left) > 20 && parseFloat(q('.rm-today').style.left) < 80, q('.rm-today') && q('.rm-today').style.left);
  ok('v9 a short goal is much wider when zoomed in', w3 > wYear * 2.5, [wYear, w3]);
  ok('v9 the choice is remembered', SET().roadZoom === '3m');
  const range0 = q('.rm-range').textContent;
  q('[data-act=road-next]').click(); await wait(60);
  const range1 = q('.rm-range').textContent;
  ok('v9 next moves by one window', range1 !== range0 && !q('.rm-today') && qa('.rm-months span').length === 3, [range0, range1]);
  q('[data-act=road-prev]').click(); await wait(60);
  ok('v9 previous comes back', q('.rm-range').textContent === range0 && !!q('.rm-today'));
  q('[data-act=road-zoom][data-z="6m"]').click(); await wait(100);
  ok('v9 6 months: 6 columns, bar between the two sizes', qa('.rm-months span').length === 6 && barW() > wYear * 1.5 && barW() < w3 && !!q('.rm-today'), barW());
  await tab('today'); await tab('year');
  ok('v9 the zoom is kept when you come back', qa('.rm-months span').length === 6);
  q('[data-act=road-zoom][data-z=year]').click(); await wait(100);
  ok('v9 back to the year', qa('.rm-months span').length === 12 && SET().roadZoom === 'year' && Math.abs(barW() - wYear) < 0.01);

  ok('no script errors (main)', errs.length === 0, errs);
  dom.window.close();

  // ================= second world: an older version changed the old limit fields; many goals =================
  const projects2 = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }]; for (let i = 0; i < 650; i++) projects2.push({ id: 'g' + i, title: 'Goal ' + i, theme: {} });
  const store2 = { settings: JSON.stringify({ dailyLimitMin: 150, weekendLimitMin: 30, dayLimits: [60, 120, 90, 120, 120, 120, 60], weekStart: 1, daysOff: [{ from: 'bad' }, { from: day(2), to: day(1) }, { from: day(3), to: day(5), label: 'A' }, { from: day(4), to: day(8), label: 'B' }], reviewQs: 'nonsense', roadZoom: 'week' }) };
  const dom2 = world([T('z', 'Only one', { projectId: 'g0', dueDay: day(0) })], projects2, store2);
  const errs2 = []; dom2.window.addEventListener('error', e => errs2.push(e.message));
  await new Promise(r => setTimeout(r, 1500));
  const R2 = dom2.window.__gcTest.r3, set2 = R2.set();
  ok('x2 a change made by an older version of the view is followed', JSON.stringify(set2.dayLimits) === '[30,150,150,150,150,150,30]', set2.dayLimits);
  ok('x3 broken days off are dropped, overlapping ones joined', JSON.stringify(set2.daysOff) === JSON.stringify([{ from: day(2), to: day(2), label: '' }, { from: day(3), to: day(8), label: 'A' }]), set2.daysOff);
  ok('x8/v9 broken settings fall back to defaults', Array.isArray(set2.reviewQs) && set2.reviewQs.length === 0 && set2.roadZoom === 'year');
  const hd2 = JSON.parse(dom2.window.localStorage.getItem('gcHostData'));
  ok('e6 the search list stops at 600 entries', hd2.search.length === 600, hd2.search.length);
  ok('no script errors (second)', errs2.length === 0, errs2);
  dom2.window.close();

  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
