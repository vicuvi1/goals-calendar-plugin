// Round 16: J1 work shifts (Settings card, limitFor, week strip and calendar marks, planners, AI lines, the app's byDay),
// C4 Save a report (Week review, Progress, goal More → Export; one printable page), P3 My lines (Today, off by default,
// focus screen only when ticked), Q3 focus trap and names, Q1 the faster day total and time added by hand.
// usage: node r16-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const ld = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return ld(x); };
const M = 60000, H = 3600000, T0 = day(0), WD0 = d.getDay();
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'gM', tagIds: [], subTaskIds: [], created: 1 }, o);
const doneAt = n => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(12, 0, 0, 0); return x.getTime(); };
// the week of today (Monday start)
const wkA = (() => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return ld(x); })();
const wkDay = i => { const x = new Date(wkA + 'T12:00:00'); x.setDate(x.getDate() + i); return ld(x); };
const tasks = [
  T('m1', 'Analiza: seria 3', { isDone: true, doneOn: doneAt(0), timeEstimate: 40 * M, timeSpent: 60 * M, timeSpentOnDay: { [T0]: 60 * M } }),
  T('m2', 'Analiza: limite', { isDone: true, doneOn: doneAt(0), timeEstimate: 40 * M, timeSpent: 150 * M, timeSpentOnDay: { [wkA]: 150 * M } }),
  T('m3', 'Old one', { isDone: true, doneOn: doneAt(-40), timeSpent: 60 * M, timeSpentOnDay: { [day(-40)]: 60 * M } }),
  T('big', 'Integrale, capitolul 5', { timeEstimate: 90 * M, created: 2 }),
  T('s1', 'Vocabular unitatea 1', { projectId: 'gS', isDone: true, doneOn: doneAt(0), timeEstimate: 30 * M, timeSpent: 45 * M, timeSpentOnDay: { [T0]: 45 * M } }),
  T('sOpen', 'Lectura capitolul 2', { projectId: 'gS', timeEstimate: 30 * M, created: 4 }),
  T('j1', 'Apeluri clienti lista A', { projectId: 'gJ', created: 5 }),
  T('i1', 'Cumpără pâine', { projectId: 'INBOX_PROJECT', timeSpent: 20 * M, timeSpentOnDay: { [T0]: 20 * M }, created: 10 }),
];
const P = (id, title, c) => ({ id, title, theme: { primary: c || '#3f51b5' } });
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, P('gM', 'Matematica: trec AM și ALGA', '#3f51b5'), P('gS', 'Spaniolă B1', '#e91e63'), P('gJ', 'Al doilea job (apeluri)', '#009688')];
const mk = ts => 'focusLog_' + new Date(ts).getFullYear() + '-' + String(new Date(ts).getMonth() + 1).padStart(2, '0');
const store = {
  settings: JSON.stringify({ dayLimits: [300, 300, 300, 300, 300, 300, 300], dailyLimitMin: 300, weekendLimitMin: 300, weekStart: 1, lastReviewDay: T0, reviewNotes: { [wkA]: { good: 'Two chapters done', next: 'More listening' } } }),
  goal_gM: JSON.stringify({ startDay: day(-60), deadline: day(60), milestones: [{ id: 'ms1', title: 'Seria 3 gata', date: T0, done: T0 }, { id: 'ms2', title: 'Later', date: day(20) }], measure: { type: 'hours', total: 100, weekly: 7 }, priority: 1, category: 'Study' }),
  goal_gS: JSON.stringify({ startDay: day(-30), deadline: day(90), milestones: [], measure: { type: 'tasks', total: 0, weekly: 3 }, priority: 2 }),
  goal_gJ: JSON.stringify({ startDay: day(-30), milestones: [], measure: { type: 'count', total: 200, unit: 'calls', weekly: 0 }, priority: 3, ongoing: true }),
};
store[mk(Date.now())] = JSON.stringify([{ id: 'man1', start: doneAt(0) - 3 * H, end: doneAt(0) - 2 * H, durationMs: H, taskId: 'm1', projectId: 'gM', mode: 'manual' }, { id: 'f1', start: doneAt(0) - 5 * H, end: doneAt(0) - 4 * H, durationMs: H, taskId: 'm1', projectId: 'gM', mode: 'Pomodoro' }]);
const api = {
  getTasks: async () => tasks.map(t => JSON.parse(JSON.stringify(t))), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: T0, startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { const t = tasks.find(x => x.id === id); if (t) Object.assign(t, JSON.parse(JSON.stringify(u))); },
  addTask: async () => 'x', deleteTask: async () => {}, startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const files = [];
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.PluginAPI = api; w.scrollTo = () => {};
    w.Blob = function (parts) { this.parts = parts; }; w.URL.createObjectURL = b => { files.push(b.parts.join('')); return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function () { files[files.length - 1] = { name: this.download, text: files[files.length - 1] }; };
  } });
  await wait(600);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (typeof el === 'string' ? (q(el) ? q(el).textContent : '') : el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const R = w.__gcTest.r16, SET = () => JSON.parse(store.settings);
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const tab = async t => { const b = q('.tab[data-tab=' + t + ']'); if (b) b.click(); else { await tab('goals'); q('#view [data-act=go-tab][data-t=' + t + ']').click(); } await wait(80); };
  const host = () => JSON.parse(w.localStorage.getItem('gcHostData') || '{}');

  // ---------- J1: shifts ----------
  ok('J1 no shifts: the limit is the weekday limit', R.limitFor(T0) === 300 && R.shiftsOn(T0).length === 0);
  ok('J1 old data: junk shift data reads as no shifts', (() => { const n = R.norm({ weekly: [{ wd: 9, from: '17:00', to: '21:00' }, { wd: 1, from: 'x', to: '21:00' }, null], once: [{ day: 'nope', from: '1:00', to: '2:00' }], rule: 'other' }); return n.weekly.length === 0 && n.once.length === 0 && n.rule === 'minus' && n.cap === 60; })());
  R.set('shifts', { weekly: [{ wd: WD0, from: '17:00', to: '21:00' }], once: [{ day: day(2), from: '18:00', to: '20:00' }, { day: day(3), from: '22:00', to: '02:00' }] });
  ok('J1 weekly shift: limit minus the shift (300 − 240 = 60)', R.limitFor(T0) === 60, R.limitFor(T0));
  ok('J1 the same weekday next week too', R.limitFor(day(7)) === 60);
  ok('J1 one-off shift (2h)', R.limitFor(day(2)) === 180, R.limitFor(day(2)));
  ok('J1 a night shift 22–02 counts 4h', R.limitFor(day(3)) === 60, R.limitFor(day(3)));
  ok('J1 other days unchanged', R.limitFor(day(1)) === 300 && R.limitFor(day(4)) === 300);
  ok('J1 shift text', R.shiftText(T0) === 'shift 17–21' && R.shiftText(day(2)) === 'shift 18–20', [R.shiftText(T0), R.shiftText(day(2))]);
  R.set('shifts', { weekly: [{ wd: WD0, from: '17:00', to: '21:00' }], once: [{ day: day(2), from: '18:00', to: '20:00' }], rule: 'cap', cap: 60 });
  ok('J1 "after a shift: at most 1h"', R.limitFor(T0) === 60 && R.limitFor(day(2)) === 60 && R.limitFor(day(1)) === 300);
  R.set('shifts', { weekly: [{ wd: WD0, from: '17:00', to: '21:00' }], once: [{ day: day(2), from: '18:00', to: '20:00' }] });
  ok('J1 the planner keeps a 90 min task off a 60 min shift day', (() => { const p = w.__gcTest.r3.makePlan(['big'], T0, day(10)); return p.length === 1 && p[0].day !== T0 && !p[0].over; })(), w.__gcTest.r3.makePlan(['big'], T0, day(10)));
  ok('J1 AI free-time lines use the smaller day and say why', (() => { const L = R.freeLines(7); return L.some(l => l.indexOf(T0) >= 0 && /60 min free/.test(l) && /work shift 17–21/.test(l)) && L.some(l => l.indexOf(day(1)) >= 0 && /300 min free/.test(l) && !/shift/.test(l)); })(), R.freeLines(3));
  ok('J1 AI facts name the shift pattern', R.facts().some(l => /second job/.test(l) && /17:00–21:00/.test(l)), R.facts());
  ok('J1 the app planner gets the shift days in limits.byDay', R.hostByDay()[T0] === 60 && R.hostByDay()[day(2)] === 180 && R.hostByDay()[day(1)] === undefined);
  // save through the Settings card and look at the pages
  await tab('settings');
  ok('J1 Settings has a Work shifts card', !!q('.r16-shc') && /Every/.test(txt('.r16-shc')), txt('.r16-shc').slice(0, 200));
  const f = q('#r16-sh-form'); q('#r16-sh-wd').value = 'once'; fire(q('#r16-sh-wd'), 'change');
  ok('J1 "One date…" shows the date field', !q('#r16-sh-dw').hidden);
  q('#r16-sh-day').value = day(5); q('#r16-sh-from').value = '09:00'; q('#r16-sh-to').value = '12:30';
  fire(f, 'submit'); await wait(60);
  ok('J1 adding a one-off shift saves it', (SET().shifts || { once: [] }).once.some(s => s.day === day(5) && s.from === '09:00' && s.to === '12:30'), SET().shifts);
  ok('J1 the list shows the new shift', /9:00–12:30|09:00–12:30/.test(txt('.r16-shc')));
  q('#r16-sh-wd').value = String((WD0 + 1) % 7); fire(q('#r16-sh-wd'), 'change'); q('#r16-sh-from').value = '17:00'; q('#r16-sh-to').value = '21:00';
  fire(q('#r16-sh-form'), 'submit'); await wait(60);
  ok('J1 adding a weekly shift saves it', SET().shifts.weekly.length === 2 && R.limitFor(day(1)) === 60, SET().shifts);
  const del = q('.r16-shc [data-act=r16-sh-del][data-k=w][aria-label*="' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][(WD0 + 1) % 7] + '"]');
  ok('J1 each shift has a remove button with a name', !!del);
  del.click(); await wait(60);
  ok('J1 removing a shift saves', SET().shifts.weekly.length === 1 && R.limitFor(day(1)) === 300, SET().shifts);
  q('#r16-sh-rule').value = 'cap'; fire(q('#r16-sh-rule'), 'change'); await wait(60);
  ok('J1 the rule saves (cap, 1:00 by default)', SET().shifts.rule === 'cap' && SET().shifts.cap === 60 && R.limitFor(day(5)) === 60);
  q('#r16-sh-cap').value = '1:30'; fire(q('#r16-sh-cap'), 'change'); await wait(60);
  ok('J1 the cap saves', SET().shifts.cap === 90 && R.limitFor(T0) === 90, SET().shifts);
  q('#r16-sh-rule').value = 'minus'; fire(q('#r16-sh-rule'), 'change'); await wait(60);
  ok('J1 back to "take the hours off"', SET().shifts.rule === 'minus' && R.limitFor(T0) === 60);
  await tab('today');
  const wk = q('.wk-d[data-day="' + T0 + '"]');
  ok('J1 Today: the week strip marks the shift day', wk && txt(wk.querySelector('.r16-sh')) === 'shift 17–21' && /work shift 17–21/.test(wk.getAttribute('aria-label')), wk && wk.outerHTML.slice(0, 300));
  ok('J1 Today: only shift days are marked', qa('.wk-strip .r16-sh').length === qa('.wk-d[data-day]').filter(e => R.shiftsOn(e.dataset.day).length).length);
  ok('J1 Today: the limit line says why', /limit 1h today \(shift 17–21\)/.test(txt(".hero-load")), txt('.hero-load'));
  ok('J1 the app gets today\'s smaller limit', host().limits && host().limits.today === 60 && host().limits.byDay[T0] === 60, host().limits);
  await tab('calendar');
  const cd = q('.grid .day[data-day="' + T0 + '"]');
  ok('J1 Calendar: the day shows the shift', cd && txt(cd.querySelector('.r16-sh')) === 'shift 17–21', cd && cd.outerHTML.slice(0, 300));
  const cm = q('[data-act=cal-mode][data-m=month], [data-cm=month], [data-act=cal-month]'); if (cm) { cm.click(); await wait(60); }
  ok('J1 Calendar: one mark per shift day', qa('.grid .day[data-day="' + T0 + '"] .r16-sh').length === 1);
  ok('J1 Calendar: past shift days are not marked', !q('.grid .day[data-day="' + day(-7) + '"] .r16-sh') && (!q('.grid .day[data-day="' + day(7) + '"]') || !!q('.grid .day[data-day="' + day(7) + '"] .r16-sh')));

  // ---------- P3: my lines ----------
  await tab('today');
  ok('P3 off by default: no line on Today', !q('.r16-line'));
  ok('P3 off by default: nothing for the focus screen', host().line === undefined);
  await tab('settings');
  ok('P3 Settings has My lines (off)', !!q('.r16-lc') && !q('#r16-lines-on').checked && q('#r16-lines-focus').disabled);
  q('#r16-lines').value = 'Small steps every day.\n\n  Why I started: freedom.  \nOne page is enough.'; fire(q('#r16-lines'), 'change'); await wait(40);
  q('#r16-lines-on').checked = true; fire(q('#r16-lines-on'), 'change'); await wait(40);
  ok('P3 lines and the switch save (empty rows dropped, trimmed)', JSON.stringify(SET().myLines) === JSON.stringify({ on: true, focus: false, lines: ['Small steps every day.', 'Why I started: freedom.', 'One page is enough.'] }), SET().myLines);
  ok('P3 one line a day, the same all day, cycling', R.lineOf(T0) !== R.lineOf(day(1)) && R.lineOf(T0) === R.lineOf(day(3)) && [0, 1, 2].map(i => R.lineOf(day(i))).sort().join('|') === ['One page is enough.', 'Small steps every day.', 'Why I started: freedom.'].join('|'));
  await tab('today');
  ok('P3 Today shows the line under the date', txt('.hero-main .r16-line') === R.lineOf(T0) && q('.hero-main h1').nextElementSibling === q('.r16-line'));
  ok('P3 still not on the focus screen', host().line === undefined);
  await tab('settings'); q('#r16-lines-focus').checked = true; fire(q('#r16-lines-focus'), 'change'); await wait(40); await tab('today');
  ok('P3 focus screen only when ticked', host().line === R.lineOf(T0) && SET().myLines.focus === true);
  await tab('settings'); q('#r16-lines-on').checked = false; fire(q('#r16-lines-on'), 'change'); await wait(40); await tab('today');
  ok('P3 turning it off hides both', !q('.r16-line') && host().line === undefined && SET().myLines.focus === false);

  // ---------- C4: report ----------
  const wr = [wkA, wkDay(6)];
  const rd = R.reportData(wr[0], wr[1], ['gM', 'gS', 'gJ'], false), gm = rd.gs.find(x => x.id === 'gM');
  ok('C4 time per goal = the goal\'s time (manual records on tasks included)', gm.ms === 210 * M && rd.gs.find(x => x.id === 'gS').ms === 45 * M && rd.totMs === 255 * M, rd);
  ok('C4 tasks and sub-goals done in the period', gm.tasks === 2 && gm.sg === 1 && rd.gs.find(x => x.id === 'gS').tasks === 1);
  ok('C4 target: hours a week × weeks', gm.target === 7 && Math.abs(gm.val - 3.5) < 1e-9, gm);
  ok('C4 best day', rd.best === (T0 === wkA ? T0 : wkA), rd.best);
  const rh = R.reportHtml(wr[0], wr[1], ['gM', 'gS'], false);
  ok('C4 the page: title, totals, chart with a text alternative, a table row per goal', /<h1>Report · /.test(rh) && /4h 15m/.test(rh) && /<svg class="chart"[^>]*role="img" aria-label="Hours per day: /.test(rh) && (rh.match(/<tr><td>/g) || []).length === 2, rh.slice(0, 400));
  ok('C4 against target: 3h 30m of 7h (50%)', /3h 30m of 7h \(50%\)/.test(rh));
  ok('C4 tasks done and sub-goals listed', /Analiza: limite/.test(rh) && /Seria 3 gata/.test(rh) && !/Old one/.test(rh));
  ok('C4 notes are left out unless ticked', !/Two chapters done/.test(rh) && /Two chapters done/.test(R.reportHtml(wr[0], wr[1], ['gM'], true)));
  ok('C4 calm print style: black on white, A4', /@page\{size:A4/.test(rh) && /color:#111;background:#fff/.test(rh));
  ok('C4 a month gets one bar a day, a year one bar a week', (R.reportHtml(day(-29), T0, ['gM']).match(/<rect /g) || []).length === 30 && (R.reportHtml(day(-364), T0, ['gM']).match(/<rect /g) || []).length <= 54);
  await tab('review');
  ok('C4 Week review has "Save a report"', !!q('.r9-head [data-act=r16-report]'));
  q('.r9-head [data-act=r16-report]').click(); await wait(60);
  ok('C4 the dialog: period, goals, notes off', !!q('.modal.r16-rm') && q('input[name=r16-per][value=week]').checked && !q('#r16-rp-notes').checked && qa('[data-r16g]').length >= 3);
  q('input[name=r16-per][value=custom]').checked = true; fire(q('input[name=r16-per][value=custom]'), 'change');
  ok('C4 other dates show two date fields', !q('.r16-cust').hidden);
  q('#r16-rp-a').value = day(-6); q('#r16-rp-b').value = T0; qa('[data-r16g]').forEach(c => { c.checked = c.dataset.r16g === 'gM'; });
  q('[data-r16dl]').click(); await wait(30);
  const lastF = files[files.length - 1];
  ok('C4 saving downloads one HTML file named by the dates', lastF && lastF.name === 'Report ' + day(-6) + ' to ' + T0 + '.html' && /Matematica/.test(lastF.text) && !/Spaniolă B1<\/td>/.test(lastF.text), lastF && lastF.name);
  ok('C4 the dialog closes after saving', !q('.modal'));
  await tab('progress');
  ok('C4 Progress has "Save a report"', !!q('.pg-head [data-act=r16-report]'));
  await tab('goals'); q('.goal-card[data-id=gS]').click(); await wait(80);
  q('[data-act=goal-menu]').click(); await wait(60);
  const rep = q('.r11g-mi[data-k=r16rep]');
  ok('C4 goal More → Export has "Save a report"', !!rep && /Save a report/.test(txt(rep)) && rep.closest('.r11g-grp').getAttribute('aria-label') === 'Export');
  rep.click(); await wait(60);
  ok('C4 from a goal page only that goal is ticked', qa('[data-r16g]:checked').map(c => c.dataset.r16g).join() === 'gS');
  // Q3: Tab stays in the dialog
  const fo = [...q('.modal').querySelectorAll('button,input:not([type=hidden])')].filter(e => !e.closest('[hidden]'));
  const last = fo[fo.length - 1]; last.focus();
  last.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  ok('Q3 Tab from the last field goes to the first', doc.activeElement === fo[0], doc.activeElement && doc.activeElement.outerHTML.slice(0, 80));
  fo[0].dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  ok('Q3 Shift+Tab from the first goes to the last', doc.activeElement === last);
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await wait(40);
  ok('Q3 Escape closes and focus goes back', !q('.modal'));

  // ---------- Q1 ----------
  ok('Q1 one day\'s total = the range way', R.workMs(T0, T0) === R.workMs(day(-1), T0) - R.workMs(day(-1), day(-1)) && R.workMs(T0, T0) === (60 + 45 + 20 + (wkA === T0 ? 150 : 0)) * M, R.workMs(T0, T0)); // on a Monday m2's day (wkA) is today too
  const mr1 = R.manualRecs('gM'), mr2 = R.manualRecs('gM');
  ok('Q1 time added by hand: same records, copies', mr1.length === 1 && mr1[0].id === 'man1' && mr1[0] !== mr2[0] && R.manualRecs().length === 1);

  ok('no errors', !errs.length, errs);
  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
