// Checks round 6 "look": U1 calm amber instead of red, U2 one warning per goal card, U4 no "any time" on Today,
// U6 goal colour published for the app, U7 week strip on Today, U8 empty pages with one button, U11 date style and clock,
// U12 chart patterns.
// usage: node r6-look-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const at = (n, hr, mi) => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(hr, mi, 0, 0); return x.getTime(); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const mkWorld = () => {
  const tasks = [
    T('a', 'Grammar', { dueDay: day(0), timeEstimate: H, timeSpentOnDay: { [day(-1)]: H, [day(-8)]: H }, timeSpent: 2 * H }),
    T('b', 'Timed call', { dueDay: day(0), dueWithTime: at(0, 23, 30), timeEstimate: 0.5 * H }),
    T('c', 'Old essay', { projectId: 'p2', dueDay: day(-3), timeEstimate: H }),
    T('c2', 'Chapter 2', { projectId: 'p2', timeEstimate: H, timeSpentOnDay: { [day(-2)]: 0.5 * H }, timeSpent: 0.5 * H }),
    T('e', 'Run', { projectId: 'p3', dueDay: day(1), timeEstimate: H, timeSpentOnDay: { [day(-1)]: 0.5 * H, [day(-9)]: 0.5 * H }, timeSpent: H }),
  ];
  const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Pass the exam', theme: { primary: '#2196f3' } }, { id: 'p3', title: 'Stay fit', theme: { primary: '#4caf50' } }];
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 120, weekStart: 1 }),
    goal_p1: JSON.stringify({ deadline: day(40), startDay: day(-20), milestones: [], measure: { type: 'hours', total: 40, weekly: 6 }, priority: 1 }),
    // late sub-goal + an overdue task + a soon deadline: several problems at once
    goal_p2: JSON.stringify({ category: 'Study', deadline: day(30), startDay: day(-10), milestones: [{ id: 'm0', title: 'Lab report', date: day(-2) }, { id: 'm1', title: 'Midterm', date: day(2) }, { id: 'm2', title: 'Final', date: day(6) }], taskMs: { c: 'm0', c2: 'm1' }, measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2 }),
    goal_p3: JSON.stringify({ deadline: day(60), startDay: day(-20), milestones: [], measure: { type: 'hours', total: 20, weekly: 2 }, priority: 3 }),
  };
  const api = {
    getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {}, startTracking: async () => {}, addTask: async () => 'x',
  };
  return { tasks, projects, store, api };
};
const boot = async api => {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.print = () => {}; } });
  await new Promise(r => setTimeout(r, 300)); return dom;
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const W = mkWorld();
  const dom = await boot(W.api); const w = dom.window, doc = w.document; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
  const t = w.__gcTest;
  const tab = async n => { q('.tab[data-tab=' + n + ']').click(); await wait(40); };

  // ---------- U11: dates the way you write them ----------
  const dt = new Date(2026, 10, 28, 14, 5);
  ok('U11 default: the browser style as before (Sat, Nov 28 in en-US)', t.fmtDate(dt, { weekday: 'short', month: 'short', day: 'numeric' }) === dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
  ok('U11 default clock is 24-hour', t.fmtTime(dt) === '14:05', t.fmtTime(dt));
  await tab('settings');
  ok('U11 Settings has a Dates and times card with both choices', /Dates and times/.test(txt(q('#view'))) && !!q('#set-datefmt') && !!q('#set-clock'));
  q('#set-datefmt').value = 'dmy-dot'; q('#set-clock').value = '12';
  q('[data-act=save-settings]').click(); await wait(80);
  const set = JSON.parse(W.store.settings);
  ok('U11 Save stores dateFmt and clock in settings', set.dateFmt === 'dmy-dot' && set.clock === 12, JSON.stringify([set.dateFmt, set.clock]));
  ok('U11 28.11 style', t.fmtDate(dt, { month: 'short', day: 'numeric' }) === '28.11' && t.fmtDate(dt, { month: 'short', day: 'numeric', year: 'numeric' }) === '28.11.2026', t.fmtDate(dt, { month: 'short', day: 'numeric' }));
  ok('U11 weekday is kept in front', /^\S+, 28\.11$/.test(t.fmtDate(dt, { weekday: 'short', month: 'short', day: 'numeric' })), t.fmtDate(dt, { weekday: 'short', month: 'short', day: 'numeric' }));
  ok('U11 12-hour clock', t.fmtTime(dt) === '2:05 pm' && t.fmtTime(new Date(2026, 0, 1, 0, 30)) === '12:30 am', t.fmtTime(dt));
  const hd = () => JSON.parse(w.localStorage.getItem('gcHostData') || '{}');
  ok('U11 the choice is published for the app', hd().fmt && hd().fmt.date === 'dmy-dot' && hd().fmt.clock === 12, JSON.stringify(hd().fmt));
  await tab('today');
  ok('U11 Today uses the style (heading and timed row)', /\b\d{1,2}\.\d{2}\b/.test(txt(q('.hero h1'))) && /11:30 pm/.test(txt(q('.tl-row:not(.nt) .tl-time'))), txt(q('.hero h1')) + ' / ' + txt(q('.tl-row:not(.nt) .tl-time')));
  w.eval('void 0'); // keep the realm alive
  // switch to "Nov 28" and 24 h for the rest
  await tab('settings'); q('#set-datefmt').value = 'mon-d'; q('#set-clock').value = '24'; q('[data-act=save-settings]').click(); await wait(80);
  ok('U11 Nov 28 style with year', /^\S+ 28, 2026$/.test(t.fmtDate(dt, { month: 'short', day: 'numeric', year: 'numeric' })), t.fmtDate(dt, { month: 'short', day: 'numeric', year: 'numeric' }));
  q('#set-datefmt').value = ''; q('[data-act=save-settings]').click(); await wait(80);
  ok('U11 back to the browser style removes the field', !('dateFmt' in JSON.parse(W.store.settings)) && hd().fmt.date === 'auto');

  // ---------- U4: no "any time" ----------
  await tab('today');
  ok('U4 rows without a time say nothing in the time column', !/any time/.test(txt(q('#view'))) && qa('.tl-row.nt').length >= 1 && qa('.tl-row.nt .tl-time')[0].textContent.trim() === '');
  ok('U4 a timed row keeps its time', /23:30/.test(txt(q('.tl-row:not(.nt) .tl-time'))));

  // ---------- U7: week strip ----------
  const days = qa('.wk-strip .wk-d');
  ok('U7 seven days at the top of Today', days.length === 7);
  ok('U7 today is marked and shows the time done today; planned left is in its tooltip (round 9)', !!q('.wk-d.today') && q('.wk-d.today').dataset.day === day(0) && /done/.test(txt(q('.wk-d.today'))) && /30m left/.test(q('.wk-d.today').title), q('.wk-d.today').title);
  ok('U7 the day limit shows on today (tooltip) and future days', /limit 2h/.test(q('.wk-d.today').title), q('.wk-d.today').title);
  const fut = days.find(b => b.dataset.day > day(0));
  if (fut) { fut.click(); await wait(40); ok('U7 a click opens that day', !!q('.modal') && /Planned:/.test(txt(q('.modal')))); doc.querySelector('.modal [data-x]').click(); await wait(20); }
  else ok('U7 (today is the last day of the week, click checked on today)', (q('.wk-d.today').click(), !!q('.modal')));
  if (q('.modal [data-x]')) q('.modal [data-x]').click();

  // ---------- U1: red only within 2 days ----------
  const dlN = qa('.r9-dl .r9-dr'); // round 9 T2: one deadlines list
  ok('U1 a deadline in 2 days is red (soon)', dlN.some(x => x.classList.contains('soon') && /^2\s*days left/.test(txt(x.querySelector('.r9-dn')).trim())));
  ok('U1 a deadline in 6 days is not red', dlN.some(x => /^6\s*days left/.test(txt(x.querySelector('.r9-dn')).trim())) && !dlN.some(x => x.classList.contains('soon') && /^6\s*days/.test(txt(x.querySelector('.r9-dn')).trim())));
  ok('U1 overdue is amber in the hero and on the task', !!q('.hero .lt') && !q('.hero .danger') && !!q('.task .lt'));
  ok('U1 the CSS maps behind / late to the calm amber', /\.badge\.behind, \.badge\.fc-no, \.badge\.fc-risk \{[^}]*var\(--late/.test(html) && /\.alert-card \{ border-color: color-mix\(in srgb, var\(--late\)/.test(html));
  ok('U1 no red text on Today goal cards', !qa('.gd .danger').length);

  // ---------- U2: one warning per card ----------
  ok('U2 the exam goal has several problems but one picked', t.lkIssue('p2') === 'sglate' || t.lkIssue('p2') === 'fit' || t.lkIssue('p2').length > 0, t.lkIssue('p2'));
  const warnSel = '.gc-fit, .fc.fc-s.no, .fc.fc-s.risk, .gc-slip, .reasons, .hint, .lt';
  await tab('goals');
  const cards = qa('.goal-card');
  ok('U2 every Goals card shows at most one warning line', cards.every(c => c.querySelectorAll('.gc-fit, .fc.fc-s.no, .fc.fc-s.risk, .gc-slip, .reasons, .hint').length <= 1), cards.map(c => c.dataset.id + ':' + c.querySelectorAll('.gc-fit, .fc.fc-s.no, .fc.fc-s.risk, .gc-slip, .reasons, .hint').length).join(' '));
  const c2 = q('.goal-card[data-id=p2]');
  ok('U2 the late sub-goal is coloured once, not twice', c2.querySelectorAll('.lt').length <= 1, c2.querySelectorAll('.lt').length);
  ok('U2 no red on Goals cards for late or behind', !c2.querySelector('.danger'));
  await tab('today');
  ok('U2 Today goal cards: at most one coloured warning', qa('.gd').every(c => c.querySelectorAll('.lt, .gd-fc.lt').length <= 1));
  await tab('goals'); q('.goal-card[data-id=p2]').click(); await wait(60);
  const hero = q('.g-hero');
  ok('U2 the goal page header shows one warning line', hero.querySelectorAll('.gc-fit, .fc.fc-s, .gc-slip, .reasons, .hint').length <= 1, hero.querySelectorAll('.gc-fit, .fc.fc-s, .gc-slip, .reasons, .hint').length);
  ok('U2 the priority order is written down in a comment', /one warning per goal card[\s\S]{0,200}Priority order/.test(html));

  // ---------- U6: goal colour ----------
  ok('U6 the goal colour is published for the app (timer ring)', hd().progress && hd().progress.p1 && hd().progress.p1.color === '#e91e63', JSON.stringify(hd().progress && hd().progress.p1));
  q('[data-act=back]').click(); await wait(40); q('.goal-card[data-id=p1]').click(); await wait(60);
  ok('U6 the 8-week bars use the goal colour', !!q('.hist[style*="#e91e63"]'));

  // ---------- U12: patterns in the stacked chart ----------
  await tab('progress');
  const segs = qa('.st-card .cb-s i');
  ok('U12 the stacked chart gives the second goal a pattern', segs.some(i => /lk-p1/.test(i.className)), segs.map(i => i.className).join(','));
  ok('U12 the legend shows the same pattern', !!q('.st-card .cb-leg i.lk-p1'));
  ok('U12 planned bars are hatched (CSS)', /\.cb-b\.pl \.cb-s i, \.cb-leg i\.pl \{ background-image: repeating-linear-gradient/.test(html));

  ok('no script errors', !errs.length, errs.join(' | '));

  // ---------- U8: empty pages ----------
  const E = { store: { settings: JSON.stringify({ weekStart: 1 }) } };
  const eapi = { getTasks: async () => [], getArchivedTasks: async () => [], getAllProjects: async () => [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }], getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => E.store[k] || null, persistDataSynced: async (s, k) => { E.store[k] = s; }, updateTask: async () => {}, registerHook: () => Promise.resolve(), Hooks: {} };
  const d2 = await boot(eapi), q2 = s => d2.window.document.querySelector(s);
  const tab2 = async n => {
    if (q2('.tab[data-tab=' + n + ']')) q2('.tab[data-tab=' + n + ']').click();
    else { q2('#view').insertAdjacentHTML('beforeend', '<button data-act="go-tab" data-t="' + n + '" id="lk-go">go</button>'); q2('#lk-go').click(); }
    await wait(40);
  };
  for (const [n, re] of [['progress', /nothing to chart/], ['review', /No active goals/], ['history', /No finished goals yet/]]) {
    await tab2(n);
    const v = q2('#view');
    ok('U8 ' + n + ': one plain sentence and one button', re.test(v.textContent) && v.querySelectorAll('.btn-primary').length >= 1, v.textContent.slice(0, 120));
  }
  await tab2('today');
  ok('U8 today with nothing planned offers "Add a task"', /Nothing planned for today/.test(q2('#view').textContent) && !!q2('#view .state [data-act=add-day]'));

  console.log(fail ? 'FAILED (' + fail + ')' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
