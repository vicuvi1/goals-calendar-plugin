// Regression checks for the bugs found in the 2.17.2 QA pass (Romanian owner data). usage: node qa-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'pM', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [
  T('a', 'Seminar 3 integrale', { dueDay: day(0) }),
  T('par', 'Pregătire examen ALGA', { dueDay: day(10), timeEstimate: 0, subTaskIds: ['s1', 's2'], created: 2 }),
  T('s1', 'Forme pătratice', { parentId: 'par', dueDay: day(11), created: 3 }),
  T('s2', 'Conice', { parentId: 'par', created: 4 }),
  T('j1', 'Sun la recrutor', { projectId: 'pJ', dueDay: day(1) }),
  T('t1', 'Task azi', { projectId: 'pT', dueDay: day(0) }), T('t2', 'Task gata', { projectId: 'pT', isDone: true, doneOn: Date.now() - 86400000 }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'pM', title: 'Matematica: trec AM și ALGA', theme: { primary: '#3f51b5' } },
  { id: 'pJ', title: 'Al doilea job (apeluri)', theme: {} }, { id: 'pS', title: 'Spaniolă B1, etapa 1: baza', theme: {} }, { id: 'pT', title: 'Deadline azi', theme: {} }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 240, weekendLimitMin: 240, weekStart: 1 }),
  goal_pM: JSON.stringify({ deadline: day(58), startDay: day(-57), milestones: [{ id: 'mEL', title: 'Examen ALGA', date: day(49) }, { id: 'mAA', title: 'Atestare AM', date: day(8) }], taskMs: { par: 'mEL', a: 'mAA' }, measure: { type: 'hours', total: 110, weekly: 10 }, priority: 1 }),
  goal_pJ: JSON.stringify({ deadline: day(34), startDay: day(-17), milestones: [], measure: { type: 'tasks', total: 0, weekly: 3 }, priority: 2 }),
  goal_pS: JSON.stringify({ deadline: day(44), startDay: day(-26), milestones: [], measure: { type: 'hours', total: 30, weekly: 3 }, priority: 2 }),
  goal_pT: JSON.stringify({ deadline: day(0), startDay: day(-10), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2 }),
};
const calls = []; const hooks = {};
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.push(['update', id, u]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { const id = 'n' + tasks.length; tasks.push(T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay || null, timeEstimate: o.timeEstimate || 0, created: 50 + tasks.length })); calls.push(['add', o]); return id; },
  addProject: async () => 'x', updateProject: async () => {},
  startTracking: async () => {}, notify: async () => {}, registerHook: (n, fn) => { (hooks[n] = hooks[n] || []).push(fn); return Promise.resolve(); }, Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => (q(s) ? q(s).textContent.replace(/\s+/g, ' ') : '');
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
  const G = id => JSON.parse(store['goal_' + id]);
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);
  const P = t => w.__gcTest.parseQuick(t);

  // 1. one-line add: diacritics in #goal, Romanian day words, Romanian titles kept
  let r = P('Exerciții seminar #spaniola mâine 45m');
  ok('q1 #spaniola finds "Spaniolă", "mâine" is tomorrow', r.pid === 'pS' && r.day === day(1) && r.min === 45 && r.title === 'Exerciții seminar', JSON.stringify(r));
  r = P('Vocabular #SPANIOLĂ');
  ok('q2 #SPANIOLĂ (upper case, diacritic)', r.pid === 'pS', JSON.stringify(r));
  r = P('Sun la bancă');
  ok('q3 "Sun la bancă" keeps its title and today (Sun = I call, not Sunday)', r.title === 'Sun la bancă' && r.day === day(0), JSON.stringify(r));
  r = P('Sun la recrutor #job 15m');
  ok('q4 "Sun la recrutor #job 15m"', r.title === 'Sun la recrutor' && r.pid === 'pJ' && r.min === 15 && r.day === day(0), JSON.stringify(r));
  r = P('Recapitulare #matematica vineri 1h 30m');
  ok('q5 Romanian weekday "vineri"', r.pid === 'pM' && new Date(r.day + 'T12:00').getDay() === 5 && r.min === 90 && r.title === 'Recapitulare', JSON.stringify(r));
  r = P('Teme azi');
  ok('q6 "azi" is today', r.day === day(0) && r.title === 'Teme', JSON.stringify(r));
  r = P('Lecția 4 ser vs estar fri');
  ok('q7 English short weekday at the end still works', new Date(r.day + 'T12:00').getDay() === 5 && r.title === 'Lecția 4 ser vs estar', JSON.stringify(r));
  r = P('Dentist sat with Ana');
  ok('q8 short weekday in the middle stays in the title', r.title === 'Dentist sat with Ana' && r.day === day(0), JSON.stringify(r));
  r = P('Grammar unit 4 #spaniola tomorrow 45m');
  ok('q9 full English words still read anywhere', r.day === day(1) && r.title === 'Grammar unit 4', JSON.stringify(r));

  // 2. AI plan whose Romanian text uses „ ” quotes inside valid JSON; smart-quoted JSON still accepted
  let pl = null; try { pl = w.__gcTest.parseAiPlan('Plan:\n```json\n{"title":"Trec „examenul” de AM","measure":{"type":"hours","total":40}}\n```'); } catch (e) { pl = { err: e.message }; }
  ok('a1 AI plan with „ ” inside strings is read with the exact title', pl && pl.title === 'Trec „examenul” de AM', JSON.stringify(pl));
  try { pl = w.__gcTest.parseAiPlan('{“title”: “Spaniolă”}'); } catch (e) { pl = { err: e.message }; }
  ok('a2 smart-quoted JSON still accepted', pl && pl.title === 'Spaniolă', JSON.stringify(pl));

  // 3. host footer hidden outside the app (CSS [hidden] was overridden by display:flex)
  ok('h1 footer links hidden when not hosted', q('#host-foot').hidden && w.getComputedStyle(q('#host-foot')).display === 'none', w.getComputedStyle(q('#host-foot')).display);

  // 4. Today card of a goal due today and behind says "Behind", not "Too early to tell"
  // round 9 A1: one status everywhere (goal cards moved from Today to Goals)
  ok('b1 deadline-today goal is Behind (one status, never "Too early to tell")', w.__gcTest.r9.status('pT').label === 'Behind', JSON.stringify(w.__gcTest.r9.status('pT')));

  // 5. refresh still happens while the empty one-line box has focus, and the focus stays there
  q('#ql-text').focus();
  tasks.find(t => t.id === 'a').title = 'Seminar 3 integrale (schimbat)';
  (hooks.anyTaskUpdate || []).forEach(fn => fn()); await wait(900);
  ok('r1 view refreshes while the empty quick-add box is focused', /schimbat/.test(txt('#view')));
  ok('r2 focus stays in the quick-add box', doc.activeElement && doc.activeElement.id === 'ql-text');
  q('#ql-text').value = 'scriu'; tasks.find(t => t.id === 'a').title = 'Seminar 3 integrale (iar)';
  (hooks.anyTaskUpdate || []).forEach(fn => fn()); await wait(900);
  ok('r3 but not while something is typed in it', !/iar\)/.test(txt('#view')) && q('#ql-text').value === 'scriu');
  q('#ql-text').value = ''; q('#ql-text').blur();

  // 6. goal page: a subtask shows its parent's sub-goal in the select
  q('[data-tab=goals]').click(); await wait(60);
  q('.goal-card[data-id=pM] h3').click(); await wait(80);
  const sel = q('select[data-ms="s1"]');
  ok('s1 subtask select shows the parent\'s sub-goal', sel && sel.value === 'mEL', sel && sel.value);

  // 7. number fields in forms accept any minute value (step="5" blocked 12 minutes natively)
  ok('n1 time fields take hours and any minute', ['#qa-min'].every(s => q(s) && q(s).closest('[data-hm]') && q(s).closest('[data-hm]').querySelector('.hm-h')) && !/type="number"[^>]*step="5"/.test(html));
  { const w = q('#qa-min').closest('[data-hm]'), hh = w.querySelector('.hm-h'), mm = w.querySelector('.hm-m'), win = hh.ownerDocument.defaultView;
    hh.value = '2'; hh.dispatchEvent(new win.Event('input', { bubbles: true })); mm.value = '15'; mm.dispatchEvent(new win.Event('input', { bubbles: true }));
    ok('n2 2 h 15 min is saved as 135 minutes', q('#qa-min').value === '135', q('#qa-min').value); }

  // 8. paste a list: "1h 30m" at the end is read as 90 minutes
  q('[data-act=bulk]').click(); await wait(40);
  q('#bk').value = '1. Șiruri recurente 45m\n- Integrale duble 1h 30m\n• Ecuații 2h\nSerii Fourier'; q('#bk-plan').checked = false;
  q('#modal-root [data-ok]').click(); await wait(400);
  const by = t => tasks.find(x => x.title === t);
  ok('p1 paste list reads 45m, 1h 30m, 2h and none', by('Șiruri recurente') && by('Șiruri recurente').timeEstimate === 45 * 60000 && by('Integrale duble') && by('Integrale duble').timeEstimate === 90 * 60000 && by('Ecuații') && by('Ecuații').timeEstimate === 120 * 60000 && by('Serii Fourier') && by('Serii Fourier').timeEstimate === 0,
    tasks.slice(-4).map(t => t.title + ':' + t.timeEstimate / 60000).join(' | '));

  // 9. details: a link typed without https and a number with a comma are saved (native url/number checks blocked them)
  q('[data-act=dt-edit][data-id=""]').click(); await wait(40);
  q('#dt-l').value = 'Curs online'; q('#dt-t').value = 'link'; ev(q('#dt-t'), 'change'); q('#dt-v').value = 'moodle.unibuc.ro/curs';
  ok('d1 link value box is not type=url', q('#dt-v').type === 'text' && q('#dt-form').noValidate);
  ev(q('#dt-form'), 'submit'); await wait(100);
  ok('d2 link without https saved as https://', G('pM').details.some(x => x.type === 'link' && x.value === 'https://moodle.unibuc.ro/curs'), JSON.stringify(G('pM').details));
  q('[data-act=dt-edit][data-id=""]').click(); await wait(40);
  q('#dt-l').value = 'Nota țintă'; q('#dt-t').value = 'number'; ev(q('#dt-t'), 'change'); q('#dt-v').value = '9,5';
  ev(q('#dt-form'), 'submit'); await wait(100);
  ok('d3 number "9,5" saved as 9.5', G('pM').details.some(x => x.type === 'number' && x.value === '9.5'), JSON.stringify(G('pM').details));

  // 10. goal menu (More…): deadline before the start date is refused; a first deadline sets the start
  q('[data-act=back]').click(); await wait(60);
  q('.goal-card[data-id=pJ] [data-act=goal-menu]').click(); await wait(40);
  q('#gm-dl').value = day(-30); ev(q('#gm-form'), 'submit'); await wait(80);
  ok('m1 deadline before start refused in the goal menu', G('pJ').deadline === day(34) && /before the start/.test(txt('#toast-root')), G('pJ').deadline);
  if (q('#modal-root [data-x]')) q('#modal-root [data-x]').click();
  store.goal_pS = JSON.stringify(Object.assign(G('pS'), { deadline: '', startDay: '' })); await w.__gcTest.reload(); await wait(50);
  // reload data: the hook path reads synced data
  (hooks.persistedDataChanged || []).forEach(fn => fn()); await wait(900);
  q('.goal-card[data-id=pS] [data-act=goal-menu]').click(); await wait(40);
  q('#gm-dl').value = day(30); ev(q('#gm-form'), 'submit'); await wait(80);
  ok('m2 first deadline from the goal menu also sets the start date', G('pS').deadline === day(30) && G('pS').startDay === day(0), JSON.stringify([G('pS').deadline, G('pS').startDay]));

  // 11. goal card buttons wrap instead of overlapping; long sub-goal date line is clamped
  ok('c1 goal card action row wraps', /\.goal-card \.gd-acts \{ gap: 6px; flex-wrap: wrap; \}/.test(html) && /\.goal-card \.gd-acts > button \{ flex-shrink: 0; \}/.test(html));
  ok('c2 long sub-goal line on cards is clamped', /\.gc-near \{[^}]*line-clamp: 2/.test(html));

  // 12. plugin.js must not register its own menu entry: the app adds one for iFrame plugins (duplicate error on every start)
  const pjs = fs.readFileSync(require('path').join(require('path').dirname(process.argv[2]), 'plugin.js'), 'utf8');
  const reg = []; new Function('PluginAPI', 'module', 'localStorage', pjs)({ registerHeaderButton: c => reg.push('header:' + c.label), registerMenuEntry: c => reg.push('menu:' + c.label) }, { exports: {} }, { getItem() { return null; }, setItem() {} });
  ok('e1 plugin.js registers the header button only, no menu entry', reg.join() === 'header:Goals & Calendar', reg.join());

  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
