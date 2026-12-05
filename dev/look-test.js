// 2.48.0: colour and size, Now and Next card, the small Today panel, undo history, pages and commands in search. usage: node look-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 30 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1, dueDay: day(0) }, o);
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Exams', theme: {} }, { id: 'p2', title: 'Spanish', theme: {} }];
async function boot(set, list0) {
  const store = { settings: JSON.stringify(Object.assign({ weekStart: 1 }, set || {})),
    goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [], taskMs: {}, measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2 }),
    goal_p2: JSON.stringify({ deadline: day(90), startDay: day(-10), milestones: [], taskMs: {}, measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }) };
  const list = (list0 || []).map(t => ({ ...t })); let tracked = '';
  const api = {
    getTasks: async () => list.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, u) => { Object.assign(list.find(t => t.id === id), u); }, addTask: async o => { const id = 'n' + list.length; list.push(T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay })); return id; }, addProject: async () => 'np', updateProject: async () => {},
    startTracking: async id => { tracked = id; }, registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.PluginAPI = api; w.scrollTo = () => {}; w.innerWidth = 1300;
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  } });
  const w = dom.window; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  await new Promise(r => setTimeout(r, 400));
  return { w, doc: w.document, store, list, tracked: () => tracked, errs };
}
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let fail = 0; const ok = (name, cond, got) => { if (!cond) fail++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  got: ' + JSON.stringify(got))); };
  const txt = (doc, s) => { const e = doc.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const tasks = [T('a', 'Read chapter 7', { projectId: 'p1' }), T('b', 'Flashcards', { projectId: 'p2' }), T('c', 'Essay', { projectId: 'p1', dueDay: day(3) })];
  let A = await boot({}, tasks); const { doc, w } = A;
  // Now and Next
  ok('Now and Next: a card at the top of Today', !!doc.querySelector('.nn-card'));
  ok('Now: the most important goal\'s task first (Spanish has priority 1)', /Flashcards/.test(txt(doc, '.nn-card .nn-t')), txt(doc, '.nn-card'));
  ok('Next: the task after it', /Next:\s*Read chapter 7/.test(txt(doc, '.nn-next')), txt(doc, '.nn-next'));
  doc.querySelector('.nn-card [data-act=track]').click(); await wait(80);
  ok('Start starts the timer on that task', A.tracked() === 'b', A.tracked());
  const ck = doc.querySelector('.nn-card input[data-nndone]'); ck.checked = true; ck.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(700);
  ok('ticking it moves Now to the next task', A.list.find(t => t.id === 'b').isDone && /Read chapter 7/.test(txt(doc, '.nn-card .nn-t')), txt(doc, '.nn-card'));
  ok('the last one says so', /last task planned for today/.test(txt(doc, '.nn-card')), txt(doc, '.nn-card'));
  // undo history
  ok('the toast offers Undo', /Undo/.test(txt(doc, '.toast')));
  w.eval("window.__gcUndoFake = true");
  // Today panel on other pages
  doc.querySelector('[data-tab=goals]').click(); await wait(100);
  const mini = doc.getElementById('gc-mini');
  ok('Today panel: shows on other pages with the next task and today\'s time', mini && !mini.hidden && /Read chapter 7/.test(mini.textContent) && /Next today/.test(mini.textContent), mini && mini.textContent);
  doc.querySelector('[data-tab=today]').click(); await wait(100);
  ok('Today panel: not on Today itself', mini.hidden);
  doc.querySelector('[data-tab=goals]').click(); await wait(100);
  mini.querySelector('[data-act=mini-x]').click(); await wait(150);
  ok('Today panel: X hides it and remembers that', mini.hidden && JSON.parse(A.store.settings).mini === false);
  // colour and size
  doc.querySelector('[data-tab=settings]').click(); await wait(120);
  ok('Look card with colours and sizes in Settings', doc.querySelectorAll('.look-card .look-b').length === 7 && !!doc.getElementById('set-size'));
  ok('the Today panel switch shows it is off', doc.getElementById('set-mini').checked === false);
  doc.querySelector('.look-b[data-c="#1e7f53"]').click(); await wait(150);
  ok('picking Green changes the main colour right away and saves it', doc.documentElement.style.getPropertyValue('--pri') === '#1e7f53' && JSON.parse(A.store.settings).accent === '#1e7f53' && doc.querySelector('.look-b.on').dataset.c === '#1e7f53');
  const sz = doc.getElementById('set-size'); sz.value = 'compact'; sz.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(150);
  ok('Compact makes the page smaller right away and saves it', doc.documentElement.dataset.size === 'compact' && JSON.parse(A.store.settings).size === 'compact');
  doc.querySelector('.look-b[data-c=""]').click(); await wait(150);
  ok('"Follow the app" goes back to the app\'s colour', !doc.documentElement.style.getPropertyValue('--pri') && !('accent' in JSON.parse(A.store.settings)));
  const mc = doc.getElementById('set-mini'); mc.checked = true; mc.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(150);
  ok('the Today panel can be turned back on', !('mini' in JSON.parse(A.store.settings)));
  // undo history dialog
  doc.querySelector('[data-act=undo-hist]').click(); await wait(80);
  ok('Undo history lists the changes, newest first', doc.querySelectorAll('.modal .uh-r').length >= 2 && /Today panel hidden|Done/.test(txt(doc, '.modal .uh-r')), txt(doc, '.modal'));
  const nUh = doc.querySelectorAll('.modal .uh-r').length, last = [...doc.querySelectorAll('.modal .uh-r')].pop();
  last.querySelector('[data-uh]').click(); await wait(500);
  ok('undoing an older change works (the ticked task is open again)', !A.list.find(t => t.id === 'b').isDone, A.list.find(t => t.id === 'b'));
  doc.querySelector('[data-act=undo-hist]').click(); await wait(80);
  ok('and it leaves the list', doc.querySelectorAll('.modal .uh-r').length === nUh - 1);
  doc.querySelector('.modal [data-x]').click(); await wait(50);
  // search: pages and commands
  w.eval("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))"); await wait(80);
  const q = doc.getElementById('r11-q'); ok('Ctrl+K opens search', !!q);
  q.value = 'calendar'; q.dispatchEvent(new w.Event('input')); await wait(30);
  ok('search finds pages ("Go to")', /Go to/.test(txt(doc, '#r11-res')) && /Calendar/.test(txt(doc, '#r11-res .r11-so')), txt(doc, '#r11-res'));
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter' })); await wait(100);
  ok('Enter goes to that page', doc.querySelector('.tab.active').dataset.tab === 'calendar');
  w.eval("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))"); await wait(80);
  const q2 = doc.getElementById('r11-q'); q2.value = 'new goal'; q2.dispatchEvent(new w.Event('input')); await wait(30);
  ok('search finds actions', /Actions/.test(txt(doc, '#r11-res')) && /New goal/.test(txt(doc, '#r11-res .r11-so')), txt(doc, '#r11-res'));
  q2.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter' })); await wait(100);
  ok('and runs it (the new goal window opens)', /goal/i.test(txt(doc, '.modal h3')), txt(doc, '.modal h3'));
  ok('no script errors', !A.errs.length, A.errs);
  console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
})();
