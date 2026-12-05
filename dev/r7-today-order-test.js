// Round 7 part C: change the order of Today's list. usage: node r7-today-order-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const at = (hh, mm) => { const x = new Date(d); x.setHours(hh, mm, 0, 0); return x.getTime(); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 30 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1, dueDay: day(0) }, o);
const mk = () => [
  T('A', 'Class', { dueDay: null, dueWithTime: at(23, 0) }),
  T('C', 'Seminar', { dueDay: null, dueWithTime: at(23, 40), created: 3 }),
  T('B', 'Tutor call', { dueDay: null, dueWithTime: at(23, 20), created: 2 }),
  T('U1', 'Grammar unit', { created: 4 }),
  T('U2', 'Vocabulary', { created: 5 }),
  T('X', 'Finished one', { isDone: true, doneOn: Date.now(), created: 6, timeSpent: 60000, timeSpentOnDay: { [day(0)]: 60000 } }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish', theme: { primary: '#e91e63' } }];
const store = { settings: JSON.stringify({ dailyLimitMin: 600, weekendLimitMin: 600, weekStart: 1 }), goal_p1: JSON.stringify({ deadline: day(30), startDay: day(-5), milestones: [], measure: { type: 'tasks' } }) };
async function open(tasks, calls) {
  const api = {
    getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { calls.push(['persist', k]); store[k] = s; },
    updateTask: async (id, u) => { calls.push(['update', id, u]); Object.assign(tasks.find(t => t.id === id), u); },
    addTask: async () => 'x', startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  await new Promise(r => setTimeout(r, 350));
  w.document.querySelector('[data-tab=today]').click(); await new Promise(r => setTimeout(r, 60));
  return { w, doc: w.document, errs };
}
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  const tasks = mk(), calls = [];
  const { w, doc, errs } = await open(tasks, calls);
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => (q(s) ? q(s).textContent.replace(/\s+/g, ' ') : '');
  const order = () => qa('.r7-tdl .tl-row').map(r => r.dataset.kid).join(',');
  const row = id => qa('.r7-tdl .tl-row').find(r => r.dataset.kid === id);
  const alt = (id, k) => row(id).querySelector('input[data-done]').dispatchEvent(new w.KeyboardEvent('keydown', { key: k, altKey: true, bubbles: true, cancelable: true }));
  const saves = () => calls.filter(c => c[0] === 'persist' && c[1] === 'settings').length;
  const S0 = () => JSON.parse(store.settings).todayOrder;

  ok('usual order: fixed times in time order, then the rest, finished last', order() === 'A,B,C,U1,U2,X', order());
  ok('a grip only on rows without a fixed time', !!row('U1').querySelector('.r7-grip') && !row('A').querySelector('.r7-grip') && row('U1').getAttribute('draggable') === 'true' && row('A').getAttribute('draggable') !== 'true');
  ok('a fixed time says why it does not move', /fixed time/.test(row('A').querySelector('.tl-time').title));

  // keyboard: Alt+↑ on the focused row, one save per burst
  let s0 = saves();
  alt('U2', 'ArrowUp'); await wait(30);
  ok('Alt+↑ moves the row up at once', order() === 'A,B,C,U2,U1,X', order());
  ok('focus stays on the moved row', doc.activeElement && doc.activeElement.dataset.done === 'U2');
  alt('U2', 'ArrowUp'); await wait(30); alt('U2', 'ArrowUp'); await wait(30);
  ok('it can go between fixed-time tasks', order() === 'A,U2,B,C,U1,X', order());
  ok('nothing saved while keys are still being pressed', saves() === s0);
  await wait(900);
  ok('then one save for the whole burst', saves() === s0 + 1 && S0() && S0().day === day(0) && S0().ids.join(',') === 'A,U2,B,C,U1', JSON.stringify(S0()));
  ok('toast with Undo', /Order changed/.test(txt('.toast')) && /Undo/.test(txt('.toast')));
  ok('no task was changed (times stay as they are)', !calls.some(c => c[0] === 'update'));
  q('.toast button').click(); await wait(80);
  ok('Undo goes back to the usual order', order() === 'A,B,C,U1,U2,X' && !S0(), order());

  // a fixed-time task does not move
  s0 = saves();
  alt('B', 'ArrowDown'); await wait(900);
  ok('Alt+↓ on a fixed-time task explains, moves nothing, saves nothing', order() === 'A,B,C,U1,U2,X' && saves() === s0 && /fixed time/.test(txt('.toast')), txt('.toast'));

  // drag: U1 dropped onto the top half of A
  s0 = saves();
  const dt = { effectAllowed: '', setData() {}, getData() { return ''; } };
  const dEv = (el, type) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); e.dataTransfer = dt; e.clientY = 0; el.dispatchEvent(e); return e; };
  dEv(row('U1'), 'dragstart');
  ok('dragging dims the row', row('U1').classList.contains('r7-dragging'));
  const over = dEv(row('A').querySelector('.tl-body'), 'dragover');
  ok('the row under it shows where it lands', over.defaultPrevented && row('A').classList.contains('r7-ot'));
  dEv(row('A').querySelector('.tl-body'), 'drop'); dEv(doc.body.querySelector('#view'), 'dragend'); await wait(60);
  ok('drop puts it there and saves once', order() === 'U1,A,B,C,U2,X' && saves() === s0 + 1, order());
  // dropping onto a finished task does nothing
  dEv(row('U2'), 'dragstart'); const o2 = dEv(row('X'), 'dragover'); dEv(row('X'), 'drop'); dEv(q('#view'), 'dragend'); await wait(60);
  ok('finished tasks are not a drop place', !o2.defaultPrevented && order() === 'U1,A,B,C,U2,X');
  ok('no script errors', !errs.length, errs.join(' | '));

  // the order is kept (settings, synced) and new tasks keep their usual place
  tasks.push(T('U3', 'New one', { created: 9 }));
  const second = await open(tasks, []);
  const order2 = () => [...second.doc.querySelectorAll('.r7-tdl .tl-row')].map(r => r.dataset.kid).join(',');
  ok('order kept after reopening; a new task joins in its usual place', order2() === 'U1,A,B,C,U2,U3,X', order2());
  // the saved order is for one day only
  const s = JSON.parse(store.settings); s.todayOrder.day = day(-1); store.settings = JSON.stringify(s);
  const third = await open(tasks, []);
  const order3 = [...third.doc.querySelectorAll('.r7-tdl .tl-row')].map(r => r.dataset.kid).join(',');
  ok('yesterday\'s order is ignored today', order3 === 'A,B,C,U1,U2,U3,X', order3);
  ok('no script errors (reopened)', !second.errs.length && !third.errs.length, second.errs.concat(third.errs).join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
