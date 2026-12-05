// 2.49.0: goal picture, goal path, resize tasks in the week, the month report page. usage: node p49-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 30 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1, dueDay: day(0) }, o);
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Exams', theme: {} }, { id: 'p2', title: 'Spanish', theme: {} }];
const PIC = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ';
async function boot(list0) {
  const store = { settings: JSON.stringify({ weekStart: 1 }),
    goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), pic: PIC, taskMs: {}, measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2,
      milestones: [{ id: 'm1', title: 'Mock test', date: day(-2), done: day(0) }, { id: 'm2', title: 'Second test', date: day(12) }, { id: 'm3', title: 'Final exam', date: day(40) }] }),
    goal_p2: JSON.stringify({ deadline: day(90), startDay: day(-10), milestones: [], taskMs: {}, measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }) };
  const list = (list0 || []).map(t => ({ ...t }));
  const api = {
    getTasks: async () => list.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, u) => { Object.assign(list.find(t => t.id === id), u); }, updateProject: async () => {}, addTask: async o => { const id = 'n' + list.length; list.push(T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay })); return id; },
    registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.PluginAPI = api; w.scrollTo = () => {}; w.innerWidth = 1300; w.print = () => { w.__printed = (w.__printed || 0) + 1; };
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  } });
  const w = dom.window; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  await new Promise(r => setTimeout(r, 400));
  return { w, doc: w.document, store, list, errs };
}
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let fail = 0; const ok = (name, cond, got) => { if (!cond) fail++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  got: ' + JSON.stringify(got))); };
  const txt = (doc, s) => { const e = doc.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const tasks = [T('a', 'Read chapter 7', { timeSpentOnDay: { [day(0)]: 90 * 60000 } }), T('b', 'Flashcards', { projectId: 'p2' }), T('c', 'Done one', { isDone: true, doneOn: Date.now() - 1000 })];
  const A = await boot(tasks); const { doc, w } = A;
  // goal picture on the card
  doc.querySelector('[data-tab=goals]').click(); await wait(120);
  const card = doc.querySelector('.r9-card[data-id=p1]');
  ok('goal picture: a banner on the goal card', card && card.querySelector('.gc-pic') && /data:image\/jpeg/.test(card.querySelector('.gc-pic').getAttribute('style')));
  ok('a goal without a picture has no banner', !doc.querySelector('.r9-card[data-id=p2] .gc-pic'));
  card.click(); await wait(150);
  const cv = doc.querySelector('.gc-cover');
  ok('goal picture: the goal page header shows it, white text on a dark shade', cv && cv.classList.contains('cv-pic') && cv.classList.contains('cv-band') && /data:image\/jpeg/.test(cv.getAttribute('style')), cv && cv.outerHTML.slice(0, 200));
  // goal path
  const road = doc.querySelector('.gp-road');
  ok('goal path: start, three stops and the finish', road && road.querySelectorAll('.gp-s').length === 5, road && road.textContent);
  ok('goal path: the done stop has a tick, the next one is marked', road.querySelector('.gp-s.gp-done .gp-dot .ic') && /Second test/.test(txt(doc, '.gp-next .gp-t')));
  const kids = [...road.children].map(li => li.className);
  ok('goal path: "You are here" sits after the done stop, before the next', kids[2] === 'gp-here' && /gp-next/.test(kids[3]), kids);
  road.querySelector('.gp-next .gp-dot').click(); await wait(60);
  ok('clicking a stop points at its sub-goal card', doc.querySelector('.sg[data-sg=m2]').classList.contains('gp-flash'));
  // the look dialog: remove the picture
  doc.querySelector('.cv-edit').click(); await wait(80);
  ok('the look dialog has a Picture row with a preview', !!doc.getElementById('pic-file') && doc.getElementById('pic-prev').classList.contains('on') && !doc.getElementById('pic-rm').hidden);
  doc.getElementById('pic-rm').click(); await wait(30);
  ok('Remove clears the preview', !doc.getElementById('pic-prev').classList.contains('on') && doc.getElementById('pic-rm').hidden && /Choose a picture/.test(doc.getElementById('pic-lbl').textContent));
  doc.querySelector('.modal [data-ok]').click(); await wait(250);
  ok('Save removes the picture from the goal', !('pic' in JSON.parse(A.store.goal_p1)) && !doc.querySelector('.gc-cover.cv-pic'), JSON.parse(A.store.goal_p1).pic);
  // resize in the week
  doc.querySelector('[data-tab=calendar]').click(); await wait(100);
  const wb = doc.querySelector('[data-act=mode][data-mode=week]'); if (wb) { wb.click(); await wait(120); }
  const chip = doc.querySelector('.grid.week .chip[data-task=a]');
  ok('week: an open task has a resize edge and shows its time', chip && chip.querySelector('.chip-rz') && /30m/.test(txt(doc, '.grid.week .chip[data-task=a] .chip-m')), chip && chip.innerHTML);
  ok('week: a done task has no resize edge', !doc.querySelector('.grid.week .chip.done .chip-rz'));
  chip.focus(); chip.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true, bubbles: true })); await wait(300);
  ok('Shift + arrow down gives the task 15 minutes more', A.list.find(t => t.id === 'a').timeEstimate === 45 * 60000, A.list.find(t => t.id === 'a').timeEstimate / 60000);
  ok('it says so, with Undo', /now 45m/.test(txt(doc, '.toast')) && /Undo/.test(txt(doc, '.toast')), txt(doc, '.toast'));
  ok('the chip shows the new time', /45m/.test(txt(doc, '.grid.week .chip[data-task=a] .chip-m')));
  const ub = [...doc.querySelectorAll('.toast button')].pop(); ub.click(); await wait(300);
  ok('Undo puts the old time back', A.list.find(t => t.id === 'a').timeEstimate === 30 * 60000);
  if (w.PointerEvent || w.MouseEvent) {
    const c2 = doc.querySelector('.grid.week .chip[data-task=a]'), rz = c2.querySelector('.chip-rz');
    const PE = w.PointerEvent || w.MouseEvent;
    rz.dispatchEvent(new PE('pointerdown', { bubbles: true, clientY: 100 }));
    doc.dispatchEvent(new PE('pointermove', { bubbles: true, clientY: 148 }));
    ok('dragging the edge down shows the new time while dragging', /1h 30m/.test(c2.querySelector('.chip-m').textContent), c2.querySelector('.chip-m').textContent);
    doc.dispatchEvent(new PE('pointerup', { bubbles: true, clientY: 148 })); await wait(300);
    ok('letting go saves it (4 steps of 15 min)', A.list.find(t => t.id === 'a').timeEstimate === 90 * 60000, A.list.find(t => t.id === 'a').timeEstimate / 60000);
    ok('letting go does not open the move dialog', !doc.querySelector('.modal'));
  }
  // month report
  doc.querySelector('[data-tab=review]').click(); await wait(150);
  const mb = doc.querySelector('[data-act=mr-open]');
  ok('the Week page has a Month report button', !!mb);
  mb.click(); await wait(150);
  const mp = doc.querySelector('.mr-page');
  ok('the month page opens, named after the month', mp && new RegExp(d.toLocaleDateString(undefined, { month: 'long' })).test(txt(doc, '.mr-head h2')), txt(doc, '.mr-head'));
  ok('tiles: time, tasks done, sub-goals, goals finished, days, best day', doc.querySelectorAll('.mr-tile').length === 6 && /1h 30m/.test(txt(doc, '.mr-tiles')), txt(doc, '.mr-tiles'));
  ok('one sub-goal reached this month', /1\s*sub-goal reached/.test(txt(doc, '.mr-tiles')));
  ok('the month as squares, today marked', doc.querySelectorAll('.mr-c:not(.out)').length >= 28 && !!doc.querySelector('.mr-c.now'));
  ok('goals list: Exams with its time', /Exams/.test(txt(doc, '.mr-gs')) && /1h 30m/.test(txt(doc, '.mr-g')), txt(doc, '.mr-gs'));
  ok('wins: the sub-goal reached', /Mock test/.test(txt(doc, '.mr-wins')), txt(doc, '.mr-wins'));
  ok('next month is off for the current month', doc.querySelector('[data-act=mr-next]').disabled);
  doc.querySelector('[data-act=mr-prev]').click(); await wait(120);
  ok('previous month works and offers "This month"', !!doc.querySelector('[data-act=mr-now]') && !/Mock test/.test(txt(doc, '.mr-wins')));
  doc.querySelector('[data-act=mr-now]').click(); await wait(120);
  doc.querySelector('[data-act=mr-print]').click(); await wait(50);
  ok('Print prints the month page', w.__printed === 1 && !!doc.querySelector('#print-root .mr-page'));
  // search
  w.eval("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))"); await wait(80);
  const q = doc.getElementById('r11-q'); q.value = 'month'; q.dispatchEvent(new w.Event('input')); await wait(30);
  ok('search finds the Month report page', /Month report/.test(txt(doc, '#r11-res')), txt(doc, '#r11-res'));
  ok('no script errors', !A.errs.length, A.errs);
  console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST FAIL', e); process.exit(1); });
