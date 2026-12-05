// Round 13: F1 type tasks the way you talk (Romanian and English in the add boxes, a live chip preview), F2 the Inbox sorts
// itself (a suggested goal, Move / ✕), K1 your best hours (focus log map, planners, AI line), K2 estimates that learn
// ("Plan with my real times"), K3 one insight a week in the Week review.
// usage: node r13-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const ld = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return ld(x); };
const M = 60000, H = 3600000, T0 = day(0);
const nextWd = t => { for (let i = 1; i <= 7; i++) { const x = new Date(d); x.setDate(x.getDate() + i); if (x.getDay() === t) return ld(x); } };
const nextDate = (dd, mm) => { let x = new Date(d.getFullYear(), mm, dd); if (ld(x) < T0) x = new Date(d.getFullYear() + 1, mm, dd); return ld(x); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'gM', tagIds: [], subTaskIds: [], created: 1 }, o);
const doneAgo = n => Date.now() - n * 86400000;
const tasks = [
  // Matematica: three finished "Analiza" tasks that took 1.5× the estimate
  T('m1', 'Analiza: seria 3', { isDone: true, doneOn: doneAgo(10), timeEstimate: 40 * M, timeSpent: 60 * M, timeSpentOnDay: { [day(-10)]: 60 * M } }),
  T('m2', 'Analiza: limite', { isDone: true, doneOn: doneAgo(9), timeEstimate: 40 * M, timeSpent: 60 * M, timeSpentOnDay: { [day(-9)]: 60 * M } }),
  T('m3', 'Analiza: derivate', { isDone: true, doneOn: doneAgo(8), timeEstimate: 40 * M, timeSpent: 60 * M, timeSpentOnDay: { [day(-8)]: 60 * M } }),
  T('mOpen', 'Integrale', { timeEstimate: 60 * M, created: 2 }),
  // Spaniolă: two finished with both numbers (5 in all: "Plan with my real times" turns on by itself), 6 h this week
  T('s1', 'Vocabular unitatea 1', { projectId: 'gS', isDone: true, doneOn: doneAgo(3), timeEstimate: 30 * M, timeSpent: 30 * M }),
  T('s2', 'Gramatica: ser y estar', { projectId: 'gS', isDone: true, doneOn: Date.now(), timeEstimate: 30 * M, timeSpent: 30 * M }),
  T('sWork', 'Listening practice', { projectId: 'gS', timeSpent: 6 * H, timeSpentOnDay: { [T0]: 6 * H }, created: 3 }),
  T('sOpen', 'Lectura capitolul 2', { projectId: 'gS', timeEstimate: 30 * M, created: 4 }),
  T('j1', 'Apeluri clienti lista A', { projectId: 'gJ', created: 5 }),
  // Inbox
  T('i1', 'Vocabular spaniolă capitolul 2', { projectId: 'INBOX_PROJECT', created: 10 }),
  T('i2', 'Exerciții analiza seria 5', { projectId: null, created: 11 }),
  T('i3', 'Cumpără pâine', { projectId: 'INBOX_PROJECT', created: 12 }),
  T('i4', 'Spaniolă: podcast', { projectId: 'INBOX_PROJECT', created: 13 }),
];
const P = (id, title, c) => ({ id, title, theme: { primary: c || '#3f51b5' } });
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, P('gM', 'Matematica: trec AM și ALGA', '#3f51b5'), P('gS', 'Spaniolă B1, etapa 1: baza', '#e91e63'), P('gJ', 'Al doilea job (apeluri)', '#009688'), P('gE', 'Trec restul examenelor', '#795548')];
// focus sessions: Tuesday, Wednesday and Thursday 10:00–11:30 for the last 5 weeks, one short Monday evening session
const recs = [];
for (let i = 1; i <= 35; i++) {
  const x = new Date(d); x.setDate(x.getDate() - i);
  if ([2, 3, 4].indexOf(x.getDay()) >= 0) { x.setHours(10, 0, 0, 0); recs.push({ id: 'f' + i, start: x.getTime(), end: x.getTime() + 90 * M, durationMs: 90 * M, taskId: 'm1', projectId: 'gM', mode: 'Pomodoro' }); }
  if (x.getDay() === 1) { x.setHours(20, 0, 0, 0); recs.push({ id: 'g' + i, start: x.getTime(), end: x.getTime() + 20 * M, durationMs: 20 * M, taskId: 's1', projectId: 'gS', mode: 'Pomodoro' }); }
}
const mk = ts => 'focusLog_' + new Date(ts).getFullYear() + '-' + String(new Date(ts).getMonth() + 1).padStart(2, '0');
const store = {
  settings: JSON.stringify({ dayLimits: [180, 180, 180, 180, 180, 180, 180], weekStart: 1, lastReviewDay: T0, r13Dis: { i4: 'gS' } }),
  goal_gM: JSON.stringify({ startDay: day(-30), deadline: day(60), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1, category: 'Study', short: 'AM' }),
  goal_gS: JSON.stringify({ startDay: day(-30), deadline: day(90), milestones: [], measure: { type: 'hours', total: 80, weekly: 4 }, priority: 2, category: 'Languages' }),
  goal_gJ: JSON.stringify({ startDay: day(-30), milestones: [], measure: { type: 'count', total: 200, unit: 'calls', weekly: 0 }, priority: 3, ongoing: true }),
  goal_gE: JSON.stringify({ startDay: day(-30), deadline: day(40), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2 }),
};
recs.forEach(r => { const k = mk(r.start); store[k] = JSON.stringify(JSON.parse(store[k] || '[]').concat([r])); });
const added = [], updates = [];
const api = {
  getTasks: async () => tasks.map(t => JSON.parse(JSON.stringify(t))), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: T0, startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { updates.push([id, JSON.parse(JSON.stringify(u))]); const t = tasks.find(x => x.id === id); if (!t) throw new Error('no task'); Object.assign(t, JSON.parse(JSON.stringify(u))); },
  addTask: async o => { const id = 'new' + (added.length + 1); added.push(o); tasks.push(T(id, o.title, { projectId: o.projectId, timeEstimate: o.timeEstimate, dueDay: o.dueDay, created: 100 + added.length })); return id; },
  deleteTask: async () => {}, startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  await wait(600);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (typeof el === 'string' ? (q(el) ? q(el).textContent : '') : el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const R = w.__gcTest.r13, PQ = w.__gcTest.parseQuick, SET = () => JSON.parse(store.settings), G = k => JSON.parse(store[k]);
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const tab = async t => { const b = q('.tab[data-tab=' + t + ']'); if (b) b.click(); else { await tab('goals'); q('#view [data-act=go-tab][data-t=' + t + ']').click(); } await wait(80); };
  const type = async (sel, v) => { const i = q(sel); i.value = v; fire(i, 'input'); await wait(20); };

  // ---------- F1: the parser ----------
  const P1 = (s, exp) => {
    const r = PQ(s), bad = Object.keys(exp).filter(k => (r[k] == null ? null : r[k]) !== exp[k]);
    ok('F1 "' + s + '"', !bad.length, { got: { title: r.title, pid: r.pid, day: r.day, min: r.min, at: r.at }, bad });
  };
  // durations
  P1('Citește capitolul 3 30m', { title: 'Citește capitolul 3', min: 30, day: T0 });
  P1('Teme 1h30', { title: 'Teme', min: 90 });
  P1('Teme 1h 30m', { title: 'Teme', min: 90 });
  P1('Lectură 1,5 ore', { title: 'Lectură', min: 90 });
  P1('Citit o oră', { title: 'Citit', min: 60 });
  P1('Vocabular jumătate de oră', { title: 'Vocabular', min: 30 });
  P1('Recapitulare 90 min', { title: 'Recapitulare', min: 90 });
  P1('Eseu o oră și jumătate', { title: 'Eseu', min: 90 });
  P1('Apeluri 2 ore', { title: 'Apeluri', min: 120 });
  P1('Apeluri două ore', { title: 'Apeluri', min: 120 });
  P1('Gramatică 45 de minute', { title: 'Gramatică', min: 45 });
  P1('Pauză un sfert de oră', { title: 'Pauză', min: 15 });
  P1('Read 1.5h', { title: 'Read', min: 90 });
  P1('Read half an hour', { title: 'Read', min: 30 });
  P1('Write an hour', { title: 'Write', min: 60 });
  // days
  P1('Teme azi', { title: 'Teme', day: T0 });
  P1('Teme mâine', { title: 'Teme', day: day(1) });
  P1('Teme maine', { title: 'Teme', day: day(1) });
  P1('Teme poimâine', { title: 'Teme', day: day(2) });
  P1('Teme vineri', { title: 'Teme', day: nextWd(5) });
  P1('Teme duminică', { title: 'Teme', day: nextWd(0) });
  P1('Teme luni', { title: 'Teme', day: nextWd(1) });
  P1('Seminar luni la 18', { title: 'Seminar', day: nextWd(1), at: '18:00' });
  P1('Seminar lunea', { title: 'Seminar', day: nextWd(1) });
  P1('3 luni de practică', { title: '3 luni de practică', day: T0, at: '' });
  P1('Proiect săptămâna viitoare', { title: 'Proiect', day: day(7) });
  P1('Proiect saptamana viitoare', { title: 'Proiect', day: day(7) });
  P1('Proiect peste 3 zile', { title: 'Proiect', day: day(3) });
  P1('Essay tomorrow', { title: 'Essay', day: day(1) });
  P1('Essay next friday', { title: 'Essay', day: nextWd(5) });
  P1('Essay Fri', { title: 'Essay', day: nextWd(5) });
  P1('Cadouri 26.12', { title: 'Cadouri', day: nextDate(26, 11) });
  P1('Cadouri 26 dec', { title: 'Cadouri', day: nextDate(26, 11) });
  P1('Cadouri 26 decembrie', { title: 'Cadouri', day: nextDate(26, 11) });
  P1('Gifts Dec 26', { title: 'Gifts', day: nextDate(26, 11) });
  P1('Examen 3 februarie', { title: 'Examen', day: nextDate(3, 1) });
  P1('Fă 2 mai multe exerciții', { title: 'Fă 2 mai multe exerciții', day: T0 });
  // times
  P1('Citit seara', { title: 'Citit', at: '19:00', day: T0 });
  P1('Citit mâine seara', { title: 'Citit', at: '19:00', day: day(1) });
  P1('Alergat dimineața', { title: 'Alergat', at: '09:00' });
  P1('Alergat dimineata', { title: 'Alergat', at: '09:00' });
  P1('Masă cu Ana la prânz', { title: 'Masă cu Ana', at: '13:00' });
  P1('Bibliotecă după-amiază', { title: 'Bibliotecă', at: '15:00' });
  P1('Bibliotecă dupa amiaza', { title: 'Bibliotecă', at: '15:00' });
  P1('Sun la bancă la 18', { title: 'Sun la bancă', at: '18:00' });
  P1('Sun la bancă la ora 18:30', { title: 'Sun la bancă', at: '18:30' });
  P1('Curs 18:30', { title: 'Curs', at: '18:30' });
  P1('Curs la 18h', { title: 'Curs', at: '18:00' });
  P1('Gym la 6 dimineața', { title: 'Gym', at: '06:00' });
  P1('Gym la 6', { title: 'Gym', at: '18:00' });
  P1('Film diseară', { title: 'Film', at: '19:00', day: T0 });
  P1('Call Anna tomorrow 3pm', { title: 'Call Anna', at: '15:00', day: day(1) });
  P1('Call Anna at 6pm', { title: 'Call Anna', at: '18:00' });
  P1('Call Anna tomorrow morning', { title: 'Call Anna', at: '09:00', day: day(1) });
  P1('Call Anna 10am', { title: 'Call Anna', at: '10:00' });
  P1('Morning pages', { title: 'Morning pages', at: '' });
  // goal by word, accents ignored; unknown words stay in the title
  P1('Exerciții spaniolă', { title: 'Exerciții spaniolă', pid: 'gS', by: 'word' });
  P1('exercitii SPANIOLA 20m', { title: 'exercitii SPANIOLA', pid: 'gS', min: 20 });
  P1('Seminar AM mâine', { title: 'Seminar AM', pid: 'gM', day: day(1) });
  P1('Analiza seria 6', { title: 'Analiza seria 6', pid: 'gM' });
  P1('Mate: integrale', { pid: 'gM' });
  P1('Am de citit ceva', { pid: null, title: 'Am de citit ceva' });
  P1('Cumpără pâine', { pid: null, title: 'Cumpără pâine' });
  P1('Podcast #spaniola', { title: 'Podcast', pid: 'gS', by: 'hash' });
  P1('Lista #nimic', { pid: null, unknown: 'nimic' });
  P1('Gramatică spaniolă mâine seara 45m', { title: 'Gramatică spaniolă', pid: 'gS', day: day(1), at: '19:00', min: 45 });
  P1('Apel nou apeluri vineri la 17', { pid: 'gJ', day: nextWd(5), at: '17:00' });
  P1('Grammar unit 4 #spanish tomorrow 45m', { title: 'Grammar unit 4 #spanish', day: day(1), min: 45, unknown: 'spanish' });
  ok('F1 the goal page box reads time and day but never a goal', (() => { const r = R.formParse('Spaniolă capitol 4 mâine la 18 1h30', null); return r.title === 'Spaniolă capitol 4' && r.day === day(1) && r.at === '18:00' && r.min === 90; })(), R.formParse('Spaniolă capitol 4 mâine la 18 1h30', null));

  // ---------- F1: the live preview and adding ----------
  await tab('today');
  await type('#ql-text', 'Gramatică spaniolă mâine seara 45m');
  let pv = q('.r13-pv[data-for=ql]');
  ok('F1 Today: a chip row under the box', !!pv);
  ok('F1 preview: goal · day · time · duration', !!pv && /Spaniolă B1/.test(txt(pv)) && /Tomorrow/.test(txt(pv)) && /19:00/.test(txt(pv)) && /45m/.test(txt(pv)), txt(pv));
  ok('F1 preview: the title that stays', !!pv && txt(pv.querySelector('.r13-t')) === 'Gramatică spaniolă', pv && txt(pv.querySelector('.r13-t')));
  await type('#ql-text', 'Analiza seria 6 40m');
  pv = q('.r13-pv[data-for=ql]');
  ok('K2 preview: "≈ 1h for you" from the goal\'s 1.5× (40m planned)', !!pv && /40m ≈ 1h for you/.test(txt(pv)), txt(pv));
  ok('F1 a goal found from a word has ✕', !!(pv && pv.querySelector('[data-r13nw]')));
  pv.querySelector('[data-r13nw]').click(); await wait(20);
  pv = q('.r13-pv[data-for=ql]');
  ok('F1 ✕ keeps it in the Inbox', !!pv && /Inbox/.test(txt(pv)) && !/Matematica/.test(txt(pv)), txt(pv));
  q('#ql').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(150);
  ok('F1 Enter adds it without the goal (✕ was clicked), 40m', added.length === 1 && added[0].projectId === null && added[0].title === 'Analiza seria 6' && added[0].timeEstimate === 40 * M, added[0]);
  ok('F1 the preview is gone after adding', !q('.r13-pv[data-for=ql]'));
  await type('#ql-text', 'Sun la bancă mâine la 18');
  q('#ql').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(150);
  const nu = updates.find(u => u[0] === 'new2');
  const at18 = (() => { const x = new Date(d); x.setDate(x.getDate() + 1); x.setHours(18, 0, 0, 0); return x.getTime(); })();
  ok('F1 a time sets the task\'s time (tomorrow 18:00)', added[1] && added[1].title === 'Sun la bancă' && !!nu && nu[1].dueWithTime === at18 && nu[1].dueDay === null, { a: added[1], u: nu });
  ok('F1 the toast says the time', /at 18:00/.test(txt('#toast-root')), txt('#toast-root'));
  await type('#ql-text', 'Cumpără pâine');
  ok('F1 nothing recognised: no chip row (calm)', !q('.r13-pv[data-for=ql]'));
  await type('#ql-text', '');

  // ---------- F2: Inbox suggestions ----------
  const ib = R.inbox();
  ok('F2 suggestions: Spaniolă for "Vocabular spaniolă…", Matematica for "Exerciții analiza…"', ib.some(x => x.id === 'i1' && x.pid === 'gS') && ib.some(x => x.id === 'i2' && x.pid === 'gM'), ib);
  ok('F2 nothing for "Cumpără pâine"; a dismissed one stays dismissed', !ib.some(x => x.id === 'i3') && !ib.some(x => x.id === 'i4'), ib);
  ok('F2 the score uses past task words ("analiza" only in Matematica tasks)', R.score('analiza')[0] && R.score('analiza')[0].pid === 'gM', R.score('analiza'));
  await tab('today');
  let card = q('.r13-ib');
  ok('F2 Today: a small card under the Inbox line', !!card && !!card.previousElementSibling && !!card.previousElementSibling.querySelector('[data-act=inbox-today]'));
  ok('F2 Today: "→ Spaniolă B1…?" with Move and ✕', !!card && /→ Spaniolă B1, etapa 1: baza\?/.test(txt(card)) && !!card.querySelector('[data-r13mv][data-id=i1]') && !!card.querySelector('[data-r13dis][data-id=i1]'), txt(card));
  ok('F2 nothing moved by itself', tasks.find(t => t.id === 'i1').projectId === 'INBOX_PROJECT');
  card.querySelector('[data-r13mv][data-id=i1]').click(); await wait(150);
  ok('F2 Move: the task is in Spaniolă', tasks.find(t => t.id === 'i1').projectId === 'gS');
  ok('F2 Move: a toast with Undo', /moved to "Spaniolă B1/.test(txt('#toast-root')) && /Undo/.test(txt('#toast-root')), txt('#toast-root'));
  card = q('.r13-ib');
  card.querySelector('[data-r13dis][data-id=i2]').click(); await wait(80);
  ok('F2 ✕: remembered in settings, the row is gone', SET().r13Dis && SET().r13Dis.i2 === 'gM' && !q('[data-r13dis][data-id=i2]'), SET().r13Dis);
  ok('F2 ✕: the next suggestion list leaves it out', !R.inbox().some(x => x.id === 'i2'));
  // Check my data: the suggested goal is picked
  R.set('r13Dis', { i4: 'gS' });
  await tab('review');
  w.__gcTest.r11a.check(); await wait(80);
  const row = qa('.modal .r11a-row').find(r => r.querySelector('[data-r11fix=goal][data-id=i2]'));
  ok('F2 Check my data: the suggestion is picked in the goal list', !!row && row.querySelector('select[data-r11goal]').value === 'gM' && /Suggested →/.test(txt(row)), row && txt(row));
  ok('F2 Check my data: ✕ next to Move', !!row && !!row.querySelector('[data-r13dis][data-id=i2]'));
  if (row) { row.querySelector('[data-r13dis]').click(); await wait(60); }
  ok('F2 Check my data: ✕ clears the pick', !!row && row.querySelector('select[data-r11goal]').value === '' && !row.querySelector('[data-r13sg]'));
  const x0 = q('.modal [data-x]'); if (x0) x0.click(); await wait(60);

  // ---------- K1: best hours ----------
  const b = R.best();
  ok('K1 best days Tue–Thu from the focus log', !!b && b.days.join() === '2,3,4', b && b.days);
  ok('K1 best hours 10–12', !!b && b.from === 10 && b.to === 12, b && [b.from, b.to]);
  ok('K1 the short text', R.bestText() === 'Tue–Thu 10–12', R.bestText());
  ok('K1 hard work: high priority / Study yes, others no', R.hard('gM') === true && R.hard('gS') === false);
  await tab('progress');
  const bc = q('.r13-bc');
  ok('K1 Progress: "When you focus" card', !!bc && /Your best hours: Tue–Thu 10–12/.test(txt(bc)), bc && txt(bc).slice(0, 120));
  ok('K1 Progress: a weekday × hour map, 7 rows', !!bc && qa('.r13-bc .r13-hd').length === 7 && qa('.r13-bc .r13-cell').length % 7 === 0 && qa('.r13-bc .r13-cell').length >= 7 * 5);
  ok('K1 Progress: the card comes after "Planned and real time"', !!bc && !!bc.previousElementSibling && bc.previousElementSibling.classList.contains('r6-fac'));
  // planners: from a Saturday, a hard task waits for Tuesday (3 days), an ordinary one takes Saturday
  const sat = nextWd(6), tue = (() => { const x = new Date(sat + 'T12:00'); x.setDate(x.getDate() + 3); return ld(x); })();
  const mp = w.__gcTest.r3.makePlan(['mOpen', 'sOpen'], sat, day(40));
  ok('K1 makePlan: hard goal → Tuesday, Spanish → Saturday', mp[0] && mp[0].day === tue && mp[1] && mp[1].day === sat, mp);
  ok('K1 AI prompts: one line with the best hours and the hard goals', R.facts().some(l => /^- My best focus hours: Tue–Thu 10–12\. Put the hardest work there \(Matematica: trec AM și ALGA\)\./.test(l)), R.facts());
  q('#r13-best-on').checked = false; fire(q('#r13-best-on'), 'change'); await wait(60);
  ok('K1 the switch is saved (off)', SET().r13BestPlan === false);
  const mp2 = w.__gcTest.r3.makePlan(['mOpen'], sat, day(40));
  ok('K1 switched off: the earliest day again', mp2[0] && mp2[0].day === sat, mp2);
  R.set('r13BestPlan', true);

  // ---------- K2: real times ----------
  ok('K2 "Plan with my real times" is on by itself (5 finished tasks with both numbers)', R.both() === 5 && R.realOn() === true, [R.both(), R.realOn()]);
  ok('K2 the real time of a 60m Matematica task is 1h 30m', R.real('gM', 60) === 90);
  ok('K2 Spanish has no factor yet (2 tasks): unchanged', R.real('gS', 30) === 30);
  const need1 = R.needAt('gM');
  ok('K2 "needed per week" uses the real time (90m of open work in hours)', !!need1 && Math.abs(need1.hours * need1.weeks - 1.5) < 0.01, need1);
  await tab('progress');
  ok('K2 Progress: the switch in "Planned and real time"', !!q('.r6-fac #r13-real-on') && q('#r13-real-on').checked);
  q('#r13-real-on').checked = false; fire(q('#r13-real-on'), 'change'); await wait(80);
  ok('K2 off: saved, plans use the estimate', SET().realTimes === false && R.realOn() === false && R.real('gM', 60) === 60);
  const need2 = R.needAt('gM');
  ok('K2 off: "needed per week" from the estimate (1 h)', !!need2 && Math.abs(need2.hours * need2.weeks - 1) < 0.01, need2);
  R.set('realTimes', undefined);
  // goal page: the factor and the hard work switch
  q('[data-tab=goals]').click(); await wait(80);
  q('.goal-card[data-id="gM"]').click(); await wait(150);
  const gl = q('.r13-gl');
  ok('K2 goal page: the factor (facts line) and what plans do with it', !!gl && /Plans and "needed per week" count this real time\./.test(txt(gl)) && /took 1\.5× your estimate/.test(txt('.facts')), gl && txt(gl));
  ok('K1 goal page: a "hard work" switch (automatic, on)', !!gl && !!gl.querySelector('[data-r13hard=gM]') && gl.querySelector('[data-r13hard=gM]').checked && /automatic/.test(txt(gl)));
  const hk = gl.querySelector('[data-r13hard=gM]'); hk.checked = false; fire(hk, 'change'); await wait(60);
  ok('K1 goal page: switched off is saved on the goal', G('goal_gM').hard === false && R.hard('gM') === false);

  // ---------- K3: one insight a week ----------
  const ins = w.__gcTest.r13.insights();
  ok('K3 candidates, best first, each with a sentence', ins.length >= 2 && ins.every((x, i) => !i || ins[i - 1].s >= x.s) && ins.every(x => /\.$/.test(x.text)), ins);
  ok('K3 a goal over its weekly target is a candidate', ins.some(x => x.k === 'hi:gS' && /Spaniolă B1, etapa 1: baza got 6 h this week, more than its weekly target of 4\./.test(x.text)), ins.map(x => x.text));
  ok('K3 never shaming words', ins.every(x => !/\b(only|failed|missed|bad|lazy|streak)\b/i.test(x.text)));
  await tab('review');
  const box = q('.r13-ins');
  ok('K3 the Week review opens with one sentence', !!box && !!box.previousElementSibling && box.previousElementSibling.classList.contains('r9-head') && txt(box.querySelector('.r13-it')) === ins[0].text, box && txt(box));
  await wait(60);
  const wk = Object.keys(SET().r13Ins || {})[0];
  ok('K3 the pick is stored for this week', !!wk && SET().r13Ins[wk] === ins[0].k, SET().r13Ins);
  box.querySelector('[data-r13ins]').click(); await wait(60);
  ok('K3 "Show another" shows the next one and stores it', txt('.r13-ins .r13-it') === ins[1].text && SET().r13Ins[wk] === ins[1].k, [txt('.r13-ins .r13-it'), SET().r13Ins]);
  await tab('today'); await tab('review');
  ok('K3 it stays the same when you come back', txt('.r13-ins .r13-it') === ins[1].text);

  // ---------- old data ----------
  ok('old settings without the new fields load (Today renders)', (await (async () => { store.settings = JSON.stringify({ dayLimits: [180, 180, 180, 180, 180, 180, 180] }); await w.__gcTest.reload(); await tab('today'); return !!q('#ql-text'); })()));
  ok('no errors', !errs.length, errs);
  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST FAIL', e && e.stack); process.exit(1); });
