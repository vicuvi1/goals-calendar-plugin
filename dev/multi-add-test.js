// The "Add on the line" box takes several names for one date ("+", Enter, paste) and adds them in one save. usage: node multi-add-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const H = 3600000;
const tasks = [
  T('a', 'Grammar unit', { dueDay: day(1), timeSpent: 2 * H, timeSpentOnDay: { [day(-1)]: 2 * H } }),
  T('b', 'Listening', { dueDay: day(2) }),
  T('c', 'Old essay', { isDone: true, doneOn: Date.now() - 86400000 }),
  T('d', 'AM: simulare de atestare cu cronometru, 90 de minute, fără notițe, apoi corectează tot cu baremul', { dueDay: day(3), dueWithTime: new Date(new Date().setHours(0,0,0,0) + 3 * 86400000 + 10 * 3600000).getTime() }),
  T('e', 'Cere colegilor variante vechi', { isDone: true, doneOn: Date.now() - 2 * 86400000, dueDay: day(-2) }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Ongoing reading', theme: {} }];
// old data: no tlNotes, no tlStages
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-40), milestones: [
    { id: 'm0', title: 'A2 recap', date: day(-20), done: day(-21) },
    { id: 'mL', title: 'Late listening block', date: day(-3) },
    { id: 'm1', title: 'A very long sub-goal name that has to wrap onto two lines without being cut', date: day(12), hours: 4 },
    { id: 'm2', title: 'Mock exam', date: day(30) }],
    taskMs: { a: 'm1', b: 'm1', d: 'm1', e: 'm1' }, measure: { type: 'hours', total: 100, weekly: 5 }, priority: 2 }),
  goal_p2: JSON.stringify({ ongoing: true, startDay: day(-10), milestones: [], measure: { type: 'hours', total: 0, weekly: 3 } }),
};
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.push(['update', id, u]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async () => 'x', addProject: async () => 'np', updateProject: async () => {},
  startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => { const e = typeof s === 'string' ? q(s) : s; return e ? e.textContent.replace(/\s+/g, ' ') : ''; };
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const key = (el, k, o = {}) => el.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true }, o)));
  const G = id => JSON.parse(store['goal_' + id]);
  let fail = 0; const ok = (name, cond, got) => { if (!cond) fail++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  got: ' + JSON.stringify(got))); };
  await wait(400); q('[data-tab=goals]').click(); await wait(80);
  q('.goal-card[data-id=p1]').click(); await wait(120);
  const before = G('p1').milestones.length;
  q('[data-act=r7-add]').click(); await wait(30);
  ok('one name row with a "+" button', qa('.pop .r7-name').length === 1 && !!q('.pop .r7-name [data-x=add]'));
  const first = q('.pop [data-k=t]'); first.value = 'Atestare AM'; ev(first, 'input');
  key(first, 'Enter'); await wait(10);
  ok('Enter after a name adds a second row and moves there', qa('.pop .r7-name').length === 2 && doc.activeElement === qa('.pop [data-k=t]')[1]);
  qa('.pop [data-k=t]')[1].value = 'Atestare ALGA'; ev(qa('.pop [data-k=t]')[1], 'input');
  q('.pop .r7-name:last-child [data-x=add]').click(); await wait(10);
  ok('"+" adds a third row', qa('.pop .r7-name').length === 3);
  ok('the button counts them', /Add 2 sub-goals/.test(txt('.pop [data-x=sub]')), txt('.pop [data-x=sub]'));
  const third = qa('.pop [data-k=t]')[2];
  const pe = new w.Event('paste', { bubbles: true, cancelable: true }); pe.clipboardData = { getData: () => '- Test TP\n- Test Cripto\n' }; third.dispatchEvent(pe); await wait(10);
  ok('pasting two lines fills two rows', qa('.pop [data-k=t]').map(i => i.value).join('|') === 'Atestare AM|Atestare ALGA|Test TP|Test Cripto', qa('.pop [data-k=t]').map(i => i.value));
  const rm = q('.pop .r7-name:last-child [data-x=rm]'); rm.click(); await wait(10);
  ok('× removes a row', qa('.pop .r7-name').length === 3);
  q('.pop [data-k=d]').value = day(20);
  ev(q('.pop form'), 'submit'); await wait(120);
  const ms = G('p1').milestones;
  ok('all three are added on that date in one save', ms.length === before + 3 && ['Atestare AM', 'Atestare ALGA', 'Test TP'].every(t => ms.some(m => m.title === t && m.date === day(20))), ms.map(m => m.title + '@' + m.date));
  ok('the toast says how many', /3 sub-goals added/.test(txt('.toast')), txt('.toast'));
  q('.toast button').click(); await wait(120);
  ok('one Undo takes all three back', G('p1').milestones.length === before, G('p1').milestones.length);
  // notes
  q('[data-act=r7-add]').click(); await wait(30);
  q('.pop [data-k=t]').value = 'exam booked'; key(q('.pop [data-k=t]'), 'Enter'); await wait(10);
  qa('.pop [data-k=t]')[1].value = 'trip'; ev(qa('.pop [data-k=t]')[1], 'input');
  q('.pop [data-x=note]').click(); await wait(120);
  const notes = G('p1').tlNotes || [];
  ok('"Add 2 notes" adds both as notes', notes.length === 2 && notes.some(n => n.text === 'exam booked') && notes.some(n => n.text === 'trip'), notes);
  // single name still works as before
  q('[data-act=r7-add]').click(); await wait(30);
  q('.pop [data-k=t]').value = 'Solo'; ev(q('.pop form'), 'submit'); await wait(120);
  ok('one name still adds one sub-goal', G('p1').milestones.some(m => m.title === 'Solo'));
  ok('no script errors', errs.length === 0, errs);
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
